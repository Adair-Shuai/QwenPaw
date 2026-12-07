// ── URLs ──────────────────────────────────────────────────────────────────

export { DESKTOP_UPDATE_MANIFEST_URL } from "../distribution";

export const GITHUB_URL = "https://github.com/agentscope-ai/QwenPaw" as const; // 上游仓库地址，换标后保留以跟踪上游更新

// ── Timing ────────────────────────────────────────────────────────────────

// ── URL helpers ───────────────────────────────────────────────────────────

export const getWebsiteLang = (lang: string): string =>
  lang.startsWith("zh") ? "zh" : "en";

export const getDocsUrl = (lang: string): string =>
  `/api/ugsci/docs/?lang=${getWebsiteLang(lang)}`;

export const getFaqUrl = (lang: string): string =>
  `https://qwenpaw.agentscope.io/docs/faq?lang=${getWebsiteLang(lang)}`;

export const getReleaseNotesUrl = (lang: string): string =>
  `https://qwenpaw.agentscope.io/release-notes?lang=${getWebsiteLang(lang)}`;

export const getFeatureDemosUrl = (lang: string): string =>
  `https://qwenpaw.agentscope.io/docs/functiondemo?lang=${getWebsiteLang(
    lang,
  )}`;

// ── Version helpers ────────────────────────────────────────────────────────

// Filter out pre-release versions; post-releases are treated as stable.
// PEP 440 pre-release suffixes: aN / bN / rcN (or cN) / devN.
export const isStableVersion = (v: string): boolean =>
  !/(\d)(?:[-.]?)(a|alpha|b|beta|rc|c|dev)[.-]?\d*/i.test(v);

export { compareVersions } from "../utils/compareVersions";

// ── Update markdown ───────────────────────────────────────────────────────
export const UPDATE_MD: Record<string, string> = {
  zh: `### UGSci 桌面端更新

1. 打开 UGSci 桌面应用，点击左上角的版本号。
2. 如有可用更新，查看目标版本和更新内容，点击“现在更新”。
3. 按提示完成下载、安装与重启。重启后如有组件更新，请继续按提示完成。

若提示“当前已是最新版本”，无需更新。`,

  ru: `### Обновление UGSci для компьютера

1. Откройте настольное приложение UGSci и нажмите номер версии в левом верхнем углу.
2. Если доступно обновление, проверьте новую версию и список изменений, затем нажмите «Обновить сейчас».
3. Следуйте подсказкам для загрузки, установки и перезапуска. Если после перезапуска доступны обновления компонентов, следуйте дальнейшим подсказкам.

Если приложение сообщает, что установлена последняя версия, обновление не требуется.`,

  en: `### Updating UGSci

1. Open the UGSci desktop app and click the version number in the upper-left corner.
2. If an update is available, review the target version and release notes, then click “Update now”.
3. Follow the prompts to download, install, and restart. If component updates are available after restarting, follow the remaining prompts.

If the app says “You're up to date”, no update is needed.`,
};
