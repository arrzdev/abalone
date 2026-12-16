import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

//`pnpm build`: bundles the Worker without deploying it (wrangler deploy
//--dry-run) into dist/, with the esbuild metafile check-password-bundle.ts
//reads. CLOUDFLARE_ENV picks the [env.<name>] block, production when unset.
//
//a script rather than `--env ${CLOUDFLARE_ENV:-production}` in package.json:
//pnpm runs scripts with cmd.exe on Windows, which has no such default syntax.
//wrangler runs straight from its own bin file under this node, so no shell and
//no .cmd shim is involved on any platform.

const require = createRequire(import.meta.url)
const wranglerPackage = require.resolve("wrangler/package.json")
const { bin } = require("wrangler/package.json") as {
  bin: Record<string, string>
}
const wranglerBin = join(dirname(wranglerPackage), bin.wrangler)

const target = process.env.CLOUDFLARE_ENV || "production"

const result = spawnSync(
  process.execPath,
  [
    wranglerBin,
    "deploy",
    "--dry-run",
    "--env",
    target,
    "--outdir",
    "dist",
    "--metafile",
  ],
  { stdio: "inherit" },
)

if (result.error) {
  console.error(`could not start wrangler: ${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 1)
