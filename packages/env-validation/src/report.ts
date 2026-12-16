import type { EnvValidationItem } from "#env-validation/src/core"
import { envCheckValidEmoji } from "#env-validation/src/core"

export type EnvTableRow = {
  Variable: string
  Type: "Required" | "Optional"
  Valid: "✅" | "❌"
  Message?: string
}

function typeOf(item: EnvValidationItem): EnvTableRow["Type"] {
  return item.required ? "Required" : "Optional"
}

// The rows `console.table` prints. A value that was given but failed its schema
// carries Zod's message; a missing one does not (the ❌ says it all).
export function envTableRows(items: EnvValidationItem[]): EnvTableRow[] {
  return items.map((item) => ({
    Variable: item.name,
    Type: typeOf(item),
    Valid: envCheckValidEmoji(item),
    ...(item.valuePassed && item.error ? { Message: item.error } : {}),
  }))
}

// The same table, as Markdown, for the GitHub job summary (without messages).
export function envSummaryMarkdown(items: EnvValidationItem[]): string {
  const lines = [
    "### 🔐 Environment Check",
    "",
    "| (index) | Variable | Type | Valid |",
    "| --- | --- | --- | --- |",
    ...items.map(
      (item, index) =>
        `| ${index} | \`${item.name}\` | ${typeOf(item)} | ${envCheckValidEmoji(item)} |`,
    ),
  ]
  return `${lines.join("\n")}\n\n`
}
