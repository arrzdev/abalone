import { appendFileSync } from "node:fs"
import { join } from "node:path"
import type { z } from "zod"
import type { EnvValidationItem } from "#env-validation/src/core"
import { isEnvValid, validateEnv } from "#env-validation/src/core"
import { parseEnvFile } from "#env-validation/src/parser"
import {
  envSummaryMarkdown,
  envTableRows,
} from "#env-validation/src/report"

export type RunEnvCheckOptions = {
  schema: z.ZodObject<z.ZodRawShape>
  appDir: string
  // the process environment, which wins over `env/.env`. Defaults to
  // process.env; tests pass their own.
  processEnv?: Record<string, string | undefined>
}

export type EnvCheckResult = {
  reports: EnvValidationItem[]
  valid: boolean
}

// Validates the app's committed schema against `<appDir>/env/.env` (the file
// `wrangler dev --env-file` loads, Vite reads through `envDir: "env"`, and the
// deploy writes from the GitHub Environment and uploads as Worker secrets),
// overlaid with the process environment.
export async function checkEnv({
  schema,
  appDir,
  processEnv = process.env,
}: RunEnvCheckOptions): Promise<EnvCheckResult> {
  const localEnv = await parseEnvFile(join(appDir, "env", ".env"))
  const reports = validateEnv(schema, { ...localEnv, ...processEnv })
  return { reports, valid: isEnvValid(reports) }
}

// `pnpm check:env`: prints the table, adds it to the GitHub job summary when
// there is one, and fails the process when a required variable is missing or
// invalid. The exit code is set rather than forced, so the table is fully
// written before the process ends even when stdout is a pipe (CI).
export async function runEnvCheck(
  options: RunEnvCheckOptions,
): Promise<EnvCheckResult> {
  const result = await checkEnv(options)
  const processEnv = options.processEnv ?? process.env

  if (result.reports.length > 0) {
    console.table(envTableRows(result.reports))
    const summaryPath = processEnv.GITHUB_STEP_SUMMARY
    if (summaryPath) {
      appendFileSync(summaryPath, envSummaryMarkdown(result.reports))
    }
  }

  if (!result.valid) process.exitCode = 1
  return result
}
