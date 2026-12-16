import { describe, expect, it } from "vitest"
import { z } from "zod"
import { createEnvRegistry } from "#env-validation/src/registry-factory"

const schema = z.object({
  API_URL: z.string(),
  LEVEL: z.string().optional(),
})

describe("createEnvRegistry", () => {
  //the Worker path: bindings arrive per request, so the registry starts empty
  //and the fetch entrypoint seeds it before anything reads it
  it("throws when read before setEnv", () => {
    const registry = createEnvRegistry({
      schema,
      internals: { DEV: false },
    })
    expect(() => registry.env.API_URL).toThrow(/not initialized/)
  })

  it("returns what setEnv was given, bindings included, unparsed", () => {
    const db = { prepare() {} }
    const registry = createEnvRegistry<typeof schema, { DB: typeof db }>({
      schema,
      internals: { DEV: false },
    })
    registry.setEnv({ API_URL: "https://a.example", DB: db })
    expect(registry.env.API_URL).toBe("https://a.example")
    expect(registry.env.DB).toBe(db)
    expect(registry.env.LEVEL).toBeUndefined()
  })

  it("merges a later setEnv over the earlier one", () => {
    const registry = createEnvRegistry({
      schema,
      internals: { DEV: false },
    })
    registry.setEnv({ API_URL: "one", LEVEL: "info" })
    registry.setEnv({ API_URL: "two" })
    expect(registry.env.API_URL).toBe("two")
    expect(registry.env.LEVEL).toBe("info")
  })

  //the Vite path: the values the build inlined are there at module load
  it("is readable at once when given an initial env", () => {
    const registry = createEnvRegistry({
      schema,
      initialEnv: { API_URL: "https://inlined.example" },
      internals: { DEV: true },
    })
    expect(registry.env.API_URL).toBe("https://inlined.example")
  })

  it("serves frozen internals even before setEnv", () => {
    const registry = createEnvRegistry({
      schema,
      internals: { DEV: true },
    })
    expect(registry.env.internals).toEqual({ DEV: true })
    expect(Object.isFrozen(registry.env.internals)).toBe(true)
  })
})
