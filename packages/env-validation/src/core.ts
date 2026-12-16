import type { z } from "zod"

export type EnvValidationItem = {
  name: string
  required: boolean
  valid: boolean
  valuePassed: boolean
  error?: string
}

// Optional means the field accepts no value at all: `.optional()`, a
// `.default()`, or a type that takes undefined. This is exactly what Zod's own
// `isOptional()` checks, through the one method every Zod type has.
function isOptionalField(field: z.ZodType): boolean {
  return field.safeParse(undefined).success
}

// An empty string counts as absent: `KEY=` in a .env is how a value is left
// unset.
function isPresent(raw: Record<string, unknown>, key: string): boolean {
  return (
    Object.hasOwn(raw, key) && raw[key] !== undefined && raw[key] !== ""
  )
}

// Zod's messages per top-level key, joined.
function errorsByKey(
  schema: z.ZodObject<z.ZodRawShape>,
  raw: Record<string, unknown>,
): Map<string, string> {
  const messages = new Map<string, string[]>()
  const parsed = schema.safeParse(raw)
  if (parsed.success) return new Map()
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0])
    messages.set(key, [...(messages.get(key) ?? []), issue.message])
  }
  return new Map(
    [...messages].map(([key, list]) => [key, list.join("; ")]),
  )
}

// One report per key the schema declares, in declaration order. A required key
// blocks when it is missing or fails its schema. An optional key never blocks:
// absent is fine, and present but invalid is reported (❌ in the table) without
// failing the check.
export function validateEnv<T extends z.ZodObject<z.ZodRawShape>>(
  schema: T,
  raw: Record<string, unknown>,
): EnvValidationItem[] {
  const errors = errorsByKey(schema, raw)

  return Object.entries(schema.shape).map(([name, field]) => {
    const required = !isOptionalField(field as z.ZodType)
    if (!isPresent(raw, name)) {
      return required
        ? {
            name,
            required,
            valid: false,
            valuePassed: false,
            error: "Missing required variable",
          }
        : { name, required, valid: true, valuePassed: false }
    }
    const error = errors.get(name)
    if (error) {
      return { name, required, valid: !required, valuePassed: true, error }
    }
    return { name, required, valid: true, valuePassed: true }
  })
}

export function isEnvValid(items: EnvValidationItem[]): boolean {
  return items.every((item) => !item.required || item.valid)
}

/** CLI table: ✅ value present and passes schema, otherwise ❌ */
export function envCheckValidEmoji(item: EnvValidationItem): "✅" | "❌" {
  return item.valuePassed && !item.error ? "✅" : "❌"
}
