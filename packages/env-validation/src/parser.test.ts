import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import {
  parseEnvContent,
  parseEnvFile,
  resolveEnvFile,
} from "#env-validation/src/parser"

const dir = mkdtempSync(join(tmpdir(), "env-parser-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function writeEnv(contents: string): string {
  const path = join(dir, `${Math.random().toString(36).slice(2)}.env`)
  writeFileSync(path, contents)
  return path
}

describe("parseEnvFile", () => {
  it("parses simple KEY=value pairs", async () => {
    const path = writeEnv("FOO=bar\nBAZ=qux\n")
    expect(await parseEnvFile(path)).toEqual({ FOO: "bar", BAZ: "qux" })
  })

  it("skips blank lines and # comments", async () => {
    const path = writeEnv("# comment\n\nFOO=bar\n  # indented\n")
    expect(await parseEnvFile(path)).toEqual({ FOO: "bar" })
  })

  it("strips matching single or double quotes", async () => {
    const path = writeEnv(`A="quoted"\nB='single'\n`)
    expect(await parseEnvFile(path)).toEqual({ A: "quoted", B: "single" })
  })

  it("keeps '=' characters inside the value", async () => {
    const path = writeEnv("URL=postgres://u:p@h/db?x=1\n")
    expect(await parseEnvFile(path)).toEqual({
      URL: "postgres://u:p@h/db?x=1",
    })
  })

  it("returns an empty object for a missing file", async () => {
    expect(await parseEnvFile(join(dir, "nope.env"))).toEqual({})
  })
})

describe("parseEnvContent", () => {
  //what an editor on Windows writes: CRLF line ends and a byte-order mark
  it("reads a CRLF file with a byte-order mark", () => {
    expect(parseEnvContent("﻿FOO=bar\r\nBAZ=qux\r\n")).toEqual({
      FOO: "bar",
      BAZ: "qux",
    })
  })

  //as dotenv does, the parser behind `wrangler dev --env-file` and Vite
  it("drops an inline comment after an unquoted value", () => {
    expect(parseEnvContent("LEVEL=debug # local only\n")).toEqual({
      LEVEL: "debug",
    })
  })

  it("keeps a # inside quotes", () => {
    expect(parseEnvContent(`A="x # y" # note\nB='#1'\n`)).toEqual({
      A: "x # y",
      B: "#1",
    })
  })

  it("accepts an `export` prefix and spaces around =", () => {
    expect(parseEnvContent("export FOO = bar\n")).toEqual({ FOO: "bar" })
  })

  it("turns \\n into a line break inside double quotes only", () => {
    expect(parseEnvContent(`A="a\\nb"\nB='a\\nb'\n`)).toEqual({
      A: "a\nb",
      B: "a\\nb",
    })
  })

  it("reads an empty value as an empty string", () => {
    expect(parseEnvContent("EMPTY=\n")).toEqual({ EMPTY: "" })
  })

  it("lets a later key win", () => {
    expect(parseEnvContent("A=1\nA=2\n")).toEqual({ A: "2" })
  })

  it("skips lines that are not assignments", () => {
    expect(parseEnvContent("just text\n=nokey\nA=1\n")).toEqual({ A: "1" })
  })
})

describe("resolveEnvFile", () => {
  it("reads <dir>/.env and says so", async () => {
    const appDir = mkdtempSync(join(dir, "app-"))
    writeFileSync(join(appDir, ".env"), "A=1\n")
    expect(await resolveEnvFile(appDir)).toEqual({
      record: { A: "1" },
      source: ".env",
    })
  })

  it("reports no source when there is no .env", async () => {
    const appDir = mkdtempSync(join(dir, "app-"))
    expect(await resolveEnvFile(appDir)).toEqual({
      record: {},
      source: null,
    })
  })
})

describe("parseEnvFile errors", () => {
  it("throws on a read failure other than a missing file", async () => {
    await expect(parseEnvFile(dir)).rejects.toThrow()
  })
})
