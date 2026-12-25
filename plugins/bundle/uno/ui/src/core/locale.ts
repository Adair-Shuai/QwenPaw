import { getHost } from "./runtime";

export function useTranslation() {
  const language =
    getHost().useLocale?.() || document.documentElement.lang || "zh";
  return { i18n: { language } };
}
