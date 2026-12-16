import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

//mirror the app's own "@/" alias (tsconfig paths) so tests use the same
//specifier the source does instead of brittle relative paths (core-imports)
const rootDir = fileURLToPath(new URL(".", import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\/env\//, replacement: `${rootDir}env/` },
      { find: /^@\//, replacement: `${rootDir}src/` },
    ],
  },
  test: {
    //v8 here, istanbul in the backend: the backend runs in the workers pool,
    //which cannot use v8. this suite runs in plain node, so v8 works. report
    //only, no thresholds: coverage informs, it does not fail the build.
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/**/*.gen.ts"],
      reporter: ["text", "json-summary"],
    },
    //happy-dom because this app's data layer is written for a browser: the
    //backend client reads window.location to resolve its host, and the realtime
    //client wants a WebSocket global to exist. hook tests will want it too.
    environment: "happy-dom",
    //node 25+ has a localStorage global of its own (undefined without
    //--localstorage-file) that shadows happy-dom's; turn it off so the tests
    //get happy-dom's, on every node from 22 (.nvmrc) up
    execArgv: ["--no-experimental-webstorage"],
    //the env registry hydrates from import.meta.env at module scope, so the
    //declared keys have to be there or importing anything under src/data throws
    //before a single test runs. a literal, not a .env file — a suite that only
    //passes on a machine with local env is not a suite.
    env: {
      VITE_BACKEND_URL: "http://localhost:8181",
    },
  },
})
