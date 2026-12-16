import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"
import { checkEnv, runEnvCheck } from "#env-validation/src/cli-runner"

//`pnpm check:env` as the deploy runs it: env/.env written from the GitHub
//Environment, the table on stdout, the same table in the job summary, and a
//failing exit code when a required var is missing

const root = mkdtempSync(join(tmpdir(), "env-check-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
afterEach(() => {
  vi.restoreAllMocks()
  process.exitCode = undefined
})

const schema = z.object({
  API_URL: z.url(),
  SECRET: z.string().min(8),
  LEVEL: z.enum(["info", "debug"]).default("info"),
})

async function appWithEnv(contents: string | null): Promise<string> {
  const appDir = mkdtempSync(join(root, "app-"))
  await mkdir(join(appDir, "env"))
  if (contents !== null)
    writeFileSync(join(appDir, "env", ".env"), contents)
  return appDir
}

describe("checkEnv", () => {
  it("reads env/.env, not a .env beside it", async () => {
    const appDir = await appWithEnv(
      "API_URL=https://a.example\nSECRET=12345678\n",
    )
    writeFileSync(join(appDir, ".env"), "API_URL=not-a-url\n")
    const { valid } = await checkEnv({ schema, appDir, processEnv: {} })
    expect(valid).toBe(true)
  })

  it("lets the process environment win over env/.env", async () => {
    const appDir = await appWithEnv("API_URL=not-a-url\nSECRET=12345678\n")
    const { valid } = await checkEnv({
      schema,
      appDir,
      processEnv: { API_URL: "https://ci.example" },
    })
    expect(valid).toBe(true)
  })

  it("fails a fresh clone with no env/.env when a var is required", async () => {
    const appDir = await appWithEnv(null)
    const { valid, reports } = await checkEnv({
      schema,
      appDir,
      processEnv: {},
    })
    expect(valid).toBe(false)
    expect(reports.map((r) => r.name)).toEqual([
      "API_URL",
      "SECRET",
      "LEVEL",
    ])
  })
})

describe("runEnvCheck", () => {
  it("prints the table, writes the job summary and fails the process", async () => {
    const table = vi.spyOn(console, "table").mockImplementation(() => {})
    const appDir = await appWithEnv("API_URL=not-a-url\n")
    const summary = join(appDir, "summary.md")
    writeFileSync(summary, "")

    const result = await runEnvCheck({
      schema,
      appDir,
      processEnv: { GITHUB_STEP_SUMMARY: summary },
    })

    expect(result.valid).toBe(false)
    expect(process.exitCode).toBe(1)
    expect(table).toHaveBeenCalledWith([
      {
        Variable: "API_URL",
        Type: "Required",
        Valid: "❌",
        Message: expect.any(String),
      },
      { Variable: "SECRET", Type: "Required", Valid: "❌" },
      { Variable: "LEVEL", Type: "Optional", Valid: "❌" },
    ])
    expect(readFileSync(summary, "utf8")).toBe(
      [
        "### 🔐 Environment Check",
        "",
        "| (index) | Variable | Type | Valid |",
        "| --- | --- | --- | --- |",
        "| 0 | `API_URL` | Required | ❌ |",
        "| 1 | `SECRET` | Required | ❌ |",
        "| 2 | `LEVEL` | Optional | ❌ |",
        "",
        "",
      ].join("\n"),
    )
  })

  it("passes, without a summary outside GitHub Actions", async () => {
    const table = vi.spyOn(console, "table").mockImplementation(() => {})
    const appDir = await appWithEnv(
      "API_URL=https://a.example\nSECRET=12345678\nLEVEL=debug\n",
    )
    const result = await runEnvCheck({ schema, appDir, processEnv: {} })
    expect(result.valid).toBe(true)
    expect(process.exitCode).toBeUndefined()
    expect(table).toHaveBeenCalledWith([
      { Variable: "API_URL", Type: "Required", Valid: "✅" },
      { Variable: "SECRET", Type: "Required", Valid: "✅" },
      { Variable: "LEVEL", Type: "Optional", Valid: "✅" },
    ])
  })

  it("prints nothing for an empty schema", async () => {
    const table = vi.spyOn(console, "table").mockImplementation(() => {})
    const appDir = await appWithEnv(null)
    const result = await runEnvCheck({
      schema: z.object({}),
      appDir,
      processEnv: {},
    })
    expect(result.valid).toBe(true)
    expect(table).not.toHaveBeenCalled()
  })
})
