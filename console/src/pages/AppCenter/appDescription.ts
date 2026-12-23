import type { AppCardData } from "./AppCard";
export const CURATED_APP_DESCRIPTIONS: Record<
  string,
  Record<string, string>
> = {
  "agent-kanban": {
    zh: "一个看板应用：创建任务并分配给智能体，由指定智能体自动执行，并实时查看其输出流。",
  },
};

// Catalog metadata sometimes repeats the tagline in the same field, or
// prefixes it with the app name already shown in the heading.
export function cleanAppDescription(value: string, name: string): string {
  let text = value.trim();
  if (name && text.startsWith(name)) {
    const remainder = text.slice(name.length);
    if (/^\s*(?:[:：|｜—]|-\s)/.test(remainder))
      text = remainder.replace(/^\s*(?:[:：|｜—]|-\s)\s*/, "") || text;
  }
  const parts = text.split(/(?<=[。！？])\s*|(?<=[.!?])\s+|\n+/);
  const seen = new Set<string>();
  return (
    parts
      .filter((part) => {
        const key = part.trim().replace(/[。！？.!?]+$/, "");
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .join(" ")
      .replace(/([。！？]) /g, "$1") || text
  );
}

export function localizedAppDescription(
  descriptions: Record<string, string> | undefined,
  language: string,
): string {
  if (!descriptions) return "";
  const prefix = language.split("-")[0].toLowerCase();
  const match = Object.entries(descriptions).find(
    ([key, value]) =>
      key.split("-")[0].toLowerCase() === prefix && value?.trim(),
  );
  return descriptions[language]?.trim() || match?.[1]?.trim() || "";
}

export function pickAppDescription(app: AppCardData, language: string): string {
  const prefix = language.split("-")[0].toLowerCase();
  const description =
    localizedAppDescription(app.description_i18n, language) ||
    CURATED_APP_DESCRIPTIONS[app.id]?.[prefix] ||
    localizedAppDescription(app.description_i18n, "en") ||
    app.description?.trim() ||
    Object.values(app.description_i18n ?? {}).find((value) => value?.trim()) ||
    "";
  return cleanAppDescription(description, app.name);
}
