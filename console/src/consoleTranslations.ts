import type { i18n, ResourceLanguage } from "i18next";
import resources from "./consoleLocales.json";

// These strings are only used by the served console. The embedded desktop
// bootstrap continues to load its existing, signed locale files.
export const consoleLocales = resources;
const resourcesByLanguage: Record<string, ResourceLanguage> = resources;

export function registerConsoleTranslations(instance: i18n) {
  const registered = new Set<string>();
  const registerLoadedTranslations = () => {
    for (const language of instance.languages) {
      const resource =
        resourcesByLanguage[language === "pt" ? "pt-BR" : language];
      if (
        resource &&
        !registered.has(language) &&
        instance.hasResourceBundle(language, "translation")
      ) {
        instance.addResourceBundle(
          language,
          "translation",
          resource,
          true,
          true,
        );
        registered.add(language);
      }
    }
  };
  registerLoadedTranslations();
  instance.on("languageChanged", registerLoadedTranslations);
}
