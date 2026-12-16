import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  cloudflareTest,
  readD1Migrations,
} from "@cloudflare/vitest-plugin"
import { defineConfig } from "vitest/config"

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      {
        find: "@/entrypoint",
        replacement: path.resolve(rootDir, "entrypoint/worker.ts"),
      },
      { find: "@/env", replacement: path.resolve(rootDir, "env") },
      { find: "@", replacement: path.resolve(rootDir, "src") },
    ],
  },
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations(
        path.join(rootDir, "src/database/migrations"),
      )

      return {
        //the top-level (dev) block: local D1 and a local R2 bucket, so the suite
        //needs no network and no Cloudflare account
        wrangler: { configPath: path.join(rootDir, "wrangler.toml") },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            RATE_LIMIT_ALLOW_TEST_BYPASS: "true",
            //public origins on purpose: neither is private, so
            //allowsPrivateOrigins() is false and the tests exercise the
            //production network policy rather than the dev one. two of them
            //because production serves the game on more than one domain, and a
            //single-entry list would never exercise the split.
            FRONTEND_URLS: "http://example.com,http://second.example.com",
            BETTER_AUTH_SECRET: "test-secret-at-least-16-characters",
            BETTER_AUTH_URL: "http://example.com",
            AVATAR_PUBLIC_URL: "https://cdn.example.com",
          },
        },
      }
    }),
  ],
  test: {
    include: ["src/**/*.test.ts", "env/**/*.test.ts"],
    setupFiles: ["./src/test-support/apply-migrations.ts"],
    //istanbul because the Workers runtime has no V8 inspector for v8 coverage
    coverage: {
      provider: "istanbul",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/test-support/**",
        "src/database/**",
      ],
      reporter: ["text", "json-summary"],
      //floors are the measured 99.6% lines / 95.9% branches rounded down, so
      //a change that ships untested code fails. the CI gate runs this script,
      //so a local test:coverage fails the same way
      thresholds: { lines: 99, branches: 95 },
    },
  },
})
