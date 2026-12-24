// Only unwrap messages that can round-trip without losing other fields.
export function taskText(input: unknown): string | null {
  if (typeof input === "string") return input;
  if (!Array.isArray(input) || input.length !== 1) return null;
  const entry = input[0];
  if (
    entry?.role !== "user" ||
    Object.keys(entry).some((key) => !["role", "content"].includes(key)) ||
    !Array.isArray(entry.content) ||
    entry.content.length !== 1
  )
    return null;
  const block = entry.content[0];
  return block?.type === "text" &&
    typeof block.text === "string" &&
    Object.keys(block).every((key) => ["type", "text"].includes(key))
    ? block.text
    : null;
}
