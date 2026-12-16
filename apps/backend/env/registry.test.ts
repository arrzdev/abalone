import { env } from "cloudflare:workers"
import { isEnvValid, validateEnv } from "@repo/env-validation/core"
import { parseEnvContent } from "@repo/env-validation/parser"
import { describe, expect, it } from "vitest"
import worker from "@/entrypoint"
import dotenvExample from "@/env/.env.example?raw"
import { envRegistry } from "@/env/registry"
import { envSchema } from "@/env/schema"

//the runtime path: on Workers the env arrives with each request, not at module
//load, and the schema does not run there. These pin both halves.
describe("env registry on Workers", () => {
  it("is seeded by the fetch entrypoint from the request's bindings", async () => {
    const bindings = { ...env, FRONTEND_URLS: "https://seeded.example" }
    await worker.fetch(
      new Request("http://localhost/api/v1/health"),
      bindings,
      {
        waitUntil() {},
        passThroughOnException() {},
      } as unknown as ExecutionContext,
    )
    expect(envRegistry.env.FRONTEND_URLS).toBe("https://seeded.example")
    expect(envRegistry.env.DB).toBe(env.DB)
  })

  it("serves the values as they were set, unparsed by the schema", () => {
    envRegistry.setEnv({ FRONTEND_URLS: " https://a.example/path " })
    expect(envRegistry.env.FRONTEND_URLS).toBe(" https://a.example/path ")
    //other suites may share this registry: put the test Worker's env back
    envRegistry.setEnv(env as unknown as Record<string, unknown>)
  })

  it("has bindings that satisfy the schema in the test Worker", () => {
    expect(isEnvValid(validateEnv(envSchema, env))).toBe(true)
  })
})

//CI and the gate build from env/.env.example copied to env/.env, without
//running check:env; the placeholders still have to satisfy the schema
describe("env/.env.example", () => {
  const example = parseEnvContent(dotenvExample)

  it("satisfies the schema", () => {
    const reports = validateEnv(envSchema, example)
    expect(reports.filter((report) => report.error)).toEqual([])
    expect(isEnvValid(reports)).toBe(true)
  })

  it("lists only declared vars, and every required one", () => {
    const declared = Object.keys(envSchema.shape)
    const required = Object.entries(envSchema.shape)
      .filter(([, field]) => !field.safeParse(undefined).success)
      .map(([key]) => key)
    for (const key of Object.keys(example)) expect(declared).toContain(key)
    for (const key of required) expect(Object.keys(example)).toContain(key)
  })
})
