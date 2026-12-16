import { readFile } from "node:fs/promises"
import { join } from "node:path"

// One `KEY=value` line, read the way dotenv reads it — the parser behind both
// `wrangler dev --env-file` and Vite's `envDir` — so check:env validates the
// value the app will actually get:
//   - an optional `export ` prefix;
//   - a value in matching '…', "…" or `…` quotes is taken whole (a # inside is
//     kept), and in "…" the escapes \n and \r become line breaks;
//   - an unquoted value ends at the first #, and is trimmed.
const LINE =
  /^\s*(?:export\s+)?([\w.-]+)\s*=\s*('(?:\\'|[^'])*'|"(?:\\"|[^"])*"|`(?:\\`|[^`])*`|[^#]*)?\s*(?:#.*)?$/

function unquote(raw: string): string {
  const value = raw.trim()
  const quote = value[0]
  if (
    value.length < 2 ||
    !`'"\``.includes(quote) ||
    value.at(-1) !== quote
  ) {
    return value
  }
  const inner = value.slice(1, -1)
  return quote === '"'
    ? inner.replace(/\\n/g, "\n").replace(/\\r/g, "\r")
    : inner
}

// Parses .env text. Tolerates what an editor on Windows writes: CRLF line
// ends and a leading byte-order mark. Lines that are not assignments (blank,
// comments, junk) are skipped; a later key wins.
export function parseEnvContent(content: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of content.replace(/^﻿/, "").split(/\r?\n/)) {
    const match = LINE.exec(line)
    if (!match) continue
    out[match[1]] = unquote(match[2] ?? "")
  }
  return out
}

// A missing file is an empty env (a fresh clone has no .env); any other read
// failure (permissions, a directory in the way) is a real error and throws.
export async function parseEnvFile(
  path: string,
): Promise<Record<string, string>> {
  try {
    return parseEnvContent(await readFile(path, "utf-8"))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {}
    throw error
  }
}

// `<dir>/.env`, and whether there was one.
export async function resolveEnvFile(appDir: string): Promise<{
  record: Record<string, string>
  source: ".env" | null
}> {
  try {
    const raw = await readFile(join(appDir, ".env"), "utf-8")
    return { record: parseEnvContent(raw), source: ".env" }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { record: {}, source: null }
    }
    throw error
  }
}
