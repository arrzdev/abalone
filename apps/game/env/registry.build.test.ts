// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { checkEnv } from "@repo/env-validation/cli-runner"
import { parseEnvContent } from "@repo/env-validation/parser"
import type { Rolldown } from "vite"
import { build } from "vite"
import { afterAll, describe, expect, it } from "vitest"
import { envSchema } from "@/env/schema"

const envDir = import.meta.dirname
const appDir = join(envDir, "..")
const scratch = mkdtempSync(join(tmpdir(), "frontend-env-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

//builds a one-line entry that reads the registry, with `.env` holding the given
//text, and returns the emitted JavaScript
async function buildReading(dotenv: string): Promise<string> {
  const dir = mkdtempSync(join(scratch, "build-"))
  writeFileSync(join(dir, ".env"), dotenv)
  const entry = join(dir, "entry.ts")
  writeFileSync(
    entry,
    `import { env } from "@/env/registry"\nconsole.log(env.VITE_CF_WEB_ANALYTICS_TOKEN)\n`,
  )
  const output = (await build({
    configFile: false,
    root: appDir,
    envDir: dir,
    logLevel: "silent",
    resolve: { alias: { "@/env": envDir } },
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: entry },
    },
  })) as Rolldown.RolldownOutput
  return output.output
    .filter((file) => file.type === "chunk")
    .map((file) => file.code)
    .join("\n")
}

describe("env registry in a Vite build", () => {
  //Vite replaces only the literal `import.meta.env` token. If registry.ts ever
  //reaches it another way (`const meta = import.meta; meta.env`), the bundle
  //ships an empty registry and every read is undefined: this build catches it.
  it("inlines a VITE_ value from env/.env into the bundle", async () => {
    const code = await buildReading(
      "VITE_CF_WEB_ANALYTICS_TOKEN=https://inlined.example\n",
    )
    expect(code).toContain("https://inlined.example")
    expect(code).not.toContain("import.meta.env")
  })

  it("leaves an unset optional var out, without breaking the build", async () => {
    const code = await buildReading("")
    expect(code).not.toContain("inlined.example")
  })
})

//CI and the gate build from env/.env.example copied to env/.env, without
//running check:env; the placeholders still have to satisfy the schema
describe("env/.env.example", () => {
  it("satisfies the schema", async () => {
    const example = parseEnvContent(
      readFileSync(join(envDir, ".env.example"), "utf8"),
    )
    const { valid, reports } = await checkEnv({
      schema: envSchema,
      appDir: scratch,
      processEnv: example,
    })
    expect(reports.filter((report) => report.error)).toEqual([])
    expect(valid).toBe(true)
  })

  it("lists only declared vars, and every required one", () => {
    const example = parseEnvContent(
      readFileSync(join(envDir, ".env.example"), "utf8"),
    )
    const declared = Object.keys(envSchema.shape)
    const required = Object.entries(envSchema.shape)
      .filter(([, field]) => !field.safeParse(undefined).success)
      .map(([key]) => key)
    for (const key of Object.keys(example)) expect(declared).toContain(key)
    for (const key of required) expect(Object.keys(example)).toContain(key)
  })
})
