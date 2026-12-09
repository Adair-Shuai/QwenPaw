import { useAutoSave } from "@/hooks/useAutoSave";
import {
  App,
  Button,
  ColorPicker,
  Input,
  Grid,
  Tabs,
  Segmented,
  Select,
  Switch,
} from "antd";
import {
  Monitor,
  Palette,
  Sun,
  Moon,
  ChevronRight,
  PanelRight,
  SlidersHorizontal,
  MessageSquareText,
} from "lucide-react";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useSearchParams } from "react-router-dom";

import { LANGUAGE_LIST } from "@/constants/languageList";
import { useTheme, type ThemeMode } from "@/contexts/ThemeContext";
import { useIsMobile } from "@/hooks/useIsMobile";
import type { ThemeConfig } from "@/api/modules/theme";
import { isTauriRuntime } from "@/tauri/backendRuntime";
import {
  clearRememberedCloseAction,
  getRememberedCloseAction,
  setRememberedCloseAction,
  type CloseAction,
} from "@/tauri/closeWindowPreference";
import { applyLanguagePreference } from "@/utils/languagePreference";
import { getOsRootHref } from "@/utils/navigationMode";
import {
  CHAT_WIDE_MODE_CHANGE_EVENT,
  getChatWideModePreference,
  setChatWideModePreference,
} from "@/utils/chatLayoutPreference";
import {
  getUiFontSize,
  setUiFontSize,
  subscribeUiFontSize,
  UI_FONT_SIZE_MAX,
  UI_FONT_SIZE_MIN,
} from "@/utils/uiFontSizePreference";
import {
  subscribeChatDisplayPreference,
  getAssistantMessageDisplayPreference,
  getShowThinkingPreference,
  getToolDisplayPreference,
  setAssistantMessageDisplayPreference,
  setShowThinkingPreference,
  setToolDisplayPreference,
  type AssistantMessageDisplayPreference,
  type ToolDisplayPreference,
} from "@/utils/chatDisplayPreference";
import {
  applyThemePreset,
  DEFAULT_THEME_PRESET,
  getThemePresetId,
  THEME_PRESETS,
  type ThemePreset,
} from "./themePresets";
import { NumberStepper } from "@/components/interaction/NumberStepper";
import { useNavigationPreferences } from "@/hooks/useNavigationPreferences";
import NavigationSettings from "./NavigationSettings";
import baseStyles from "./index.module.less";
import polish from "./GeneralSettings.module.less";
import { LayoutGroup } from "motion/react";
import { SharedModal } from "@/components/interaction/SharedModal";
import BottomSheet from "@/components/interaction/BottomSheet";
import NotificationSettings from "@/notifications/NotificationSettings";

const styles = { ...baseStyles, ...polish };

type CloseBehavior = "ask" | CloseAction;
type ContentWidth = "standard" | "wide";

const LANGUAGES = LANGUAGE_LIST.map(({ key, label }) => ({
  value: key,
  label,
}));

function subscribeReadingPreferences(notify: () => void) {
  const unsubscribe = subscribeChatDisplayPreference(notify);
  window.addEventListener(CHAT_WIDE_MODE_CHANGE_EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    unsubscribe();
    window.removeEventListener(CHAT_WIDE_MODE_CHANGE_EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

function ReadingPreference<T extends string>({
  mobile,
  label,
  value,
  options,
  onChange,
}: {
  mobile: boolean;
  label: string;
  value: T;
  options: { label: string; value: T }[];
  onChange: (value: T) => void;
}) {
  const props = { "aria-label": label, value, options, onChange };
  return mobile ? (
    <Segmented<T> {...props} vertical className={styles.segmentedControl} />
  ) : (
    <Select<T> {...props} className={styles.settingControl} />
  );
}

function ThemePresetLabel({ preset }: { preset: ThemePreset }) {
  const { isDark } = useTheme();

  return (
    <span className={styles.themePresetOption}>
      <span
        aria-hidden="true"
        className={styles.themePresetSwatch}
        style={{
          background: isDark
            ? preset.theme.dark?.surface ?? "#1f1f1f"
            : "#ffffff",
          color: isDark
            ? preset.theme.dark?.accent ?? preset.theme.accent
            : preset.theme.accent,
        }}
      >
        Aa
      </span>
      <span>{preset.name}</span>
    </span>
  );
}

export default function GeneralSettings() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const section = params.get("section") ?? "appearance";
  const activeSection = ["sidebar", "notifications", "desktop"].includes(
    section,
  )
    ? section
    : "appearance";
  const changeSection = (key: string) => {
    const next = new URLSearchParams(params);
    next.set("section", key);
    setParams(next, {
      replace: true,
      state: { ...location.state, settingsSearchTarget: null },
    });
  };
  const {
    themeMode,
    setThemeMode,
    userTheme,
    previewTheme,
    setThemePreview,
    saveUserTheme,
    resetUserTheme,
    interfaceStyle = "classic",
    setInterfaceStyle,
  } = useTheme();
  const { message } = App.useApp();
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewView, setPreviewView] = useState<"chat" | "tools">("chat");
  const screens = Grid.useBreakpoint();
  const viewportIsMobile = useIsMobile();
  const mobile =
    screens.md === false || (screens.md === undefined && viewportIsMobile);
  const surfaceId = useId();
  const languageLabelId = useId();

  const closeEditor = () => {
    void flushTheme();
    setEditorOpen(false);
  };
  const [draftTheme, setDraftTheme] = useState<ThemeConfig>(previewTheme);
  const [savingTheme, setSavingTheme] = useState(false);
  const { chat, sidebar } = useNavigationPreferences();
  const wideMode = useSyncExternalStore(
    subscribeReadingPreferences,
    getChatWideModePreference,
  );
  const toolDisplayMode = useSyncExternalStore(
    subscribeReadingPreferences,
    getToolDisplayPreference,
  );
  const assistantDisplayMode = useSyncExternalStore(
    subscribeReadingPreferences,
    getAssistantMessageDisplayPreference,
  );
  const showThinking = useSyncExternalStore(
    subscribeReadingPreferences,
    getShowThinkingPreference,
  );
  const uiFontSize = useSyncExternalStore(subscribeUiFontSize, getUiFontSize);
  const rawLanguage = i18n.resolvedLanguage || i18n.language || "en";
  const currentLanguage = LANGUAGES.some(
    (language) => language.value === rawLanguage,
  )
    ? rawLanguage
    : rawLanguage.split("-")[0];
  const [savingCloseBehavior, setSavingCloseBehavior] = useState(false);
  const [closeBehavior, setCloseBehavior] = useState<CloseBehavior>("ask");
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    void getRememberedCloseAction()
      .then((action) => {
        if (!disposed) setCloseBehavior(action ?? "ask");
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    setDraftTheme(previewTheme);
  }, [previewTheme]);

  const updateDraftTheme = (patch: Partial<ThemeConfig>) => {
    if (interfaceStyle !== "classic") setInterfaceStyle("classic");
    const next = { ...draftTheme, ...patch };
    setDraftTheme(next);
    setThemePreview(next);
    scheduleTheme();
  };

  const updateDarkTheme = (patch: NonNullable<ThemeConfig["dark"]>) => {
    updateDraftTheme({ dark: { ...draftTheme.dark, ...patch } });
  };

  const selectThemePreset = (presetId: string) => {
    if (interfaceStyle !== "classic") setInterfaceStyle("classic");
    const next = applyThemePreset(draftTheme, presetId);
    setDraftTheme(next);
    setThemePreview(next);
    scheduleTheme();
  };

  const { schedule: scheduleTheme, flush: flushTheme } = useAutoSave(
    async () => {
      await saveUserTheme(draftTheme);
    },
  );

  const resetTheme = async () => {
    await flushTheme();
    setSavingTheme(true);
    try {
      await resetUserTheme();
      setDraftTheme({});
      message.success(t("settingsCenter.themeReset", "Theme reset"));
    } catch {
      setThemePreview(userTheme);
      setDraftTheme(userTheme);
      message.error(
        t("settingsCenter.themeSaveFailed", "Failed to save theme"),
      );
    } finally {
      setSavingTheme(false);
    }
  };

  const changeLanguage = (language: string) => {
    applyLanguagePreference(i18n, language, {
      onPersistError: () => message.error(t("agentConfig.languageSaveFailed")),
    });
  };

  const changeCloseBehavior = async (value: CloseBehavior) => {
    setSavingCloseBehavior(true);
    try {
      if (value === "ask") await clearRememberedCloseAction();
      else await setRememberedCloseAction(value);
      setCloseBehavior((await getRememberedCloseAction()) ?? "ask");
    } catch (error) {
      message.error(String(error));
    } finally {
      setSavingCloseBehavior(false);
    }
  };

  const changeContentWidth = (width: ContentWidth) => {
    setChatWideModePreference(width === "wide");
  };

  const changeUiFontSize = (value: number | null) => {
    if (value === null) return;
    setUiFontSize(value);
  };

  const themeEditor = (
    <div className={styles.themeEditor}>
      <div className={styles.themeEditorHeader}>
        <span className={styles.settingIcon}>
          <Palette size={18} />
        </span>
        <span className={styles.settingCopy}>
          <strong>{t("settingsCenter.customTheme", "Custom theme")}</strong>
        </span>
        <div className={styles.themeActions}>
          <Button onClick={() => void resetTheme()} disabled={savingTheme}>
            {t("common.reset", "Reset")}
          </Button>
        </div>
      </div>
      <div className={styles.themeFields}>
        <label
          data-settings-target="settingsCenter.themePalette"
          className={`${styles.themeField} ${styles.themePresetField}`}
        >
          <span>{t("settingsCenter.themePalette", "Theme palette")}</span>
          <Select
            aria-label={t("settingsCenter.themePalette", "Theme palette")}
            getPopupContainer={(trigger) => trigger.parentElement!}
            value={getThemePresetId(draftTheme)}
            placeholder={t("settingsCenter.customTheme", "Custom theme")}
            options={THEME_PRESETS.map((preset) => ({
              value: preset.id,
              label: <ThemePresetLabel preset={preset} />,
            }))}
            onChange={selectThemePreset}
          />
        </label>
        <label
          data-settings-target="settingsCenter.accentColor"
          className={styles.themeField}
        >
          <span>{t("settingsCenter.accentColor", "Accent color")}</span>
          <ColorPicker
            getPopupContainer={(trigger) => trigger.parentElement!}
            value={draftTheme.accent ?? DEFAULT_THEME_PRESET.theme.accent}
            showText
            onChange={(_, hex) => updateDraftTheme({ accent: hex })}
          />
        </label>
        <label
          data-settings-target="settingsCenter.accentHover"
          className={styles.themeField}
        >
          <span>{t("settingsCenter.accentHover", "Accent hover")}</span>
          <ColorPicker
            getPopupContainer={(trigger) => trigger.parentElement!}
            value={
              draftTheme.accent_hover ?? DEFAULT_THEME_PRESET.theme.accent_hover
            }
            showText
            onChange={(_, hex) => updateDraftTheme({ accent_hover: hex })}
          />
        </label>
        <label
          data-settings-target="settingsCenter.accentBackground"
          className={styles.themeField}
        >
          <span>
            {t("settingsCenter.accentBackground", "Accent background")}
          </span>
          <Input
            value={
              draftTheme.accent_bg ?? DEFAULT_THEME_PRESET.theme.accent_bg ?? ""
            }
            placeholder="rgba(255, 127, 22, 0.1)"
            onChange={(event) =>
              updateDraftTheme({
                accent_bg: event.target.value || undefined,
              })
            }
          />
        </label>
        <label
          data-settings-target="settingsCenter.cornerRadius"
          className={styles.themeField}
        >
          <span>{t("settingsCenter.cornerRadius", "Corner radius")}</span>
          <NumberStepper
            aria-label={t("settingsCenter.cornerRadius", "Corner radius")}
            min={0}
            max={20}
            step={1}
            precision={0}
            suffix="px"
            value={Number.parseFloat(draftTheme.radius ?? "8")}
            onChange={(value) => {
              if (typeof value === "number") {
                updateDraftTheme({ radius: `${value}px` });
              }
            }}
            style={{ width: "100%" }}
          />
        </label>
        <label
          data-settings-target="settingsCenter.darkAccentColor"
          className={styles.themeField}
        >
          <span>{t("settingsCenter.darkAccentColor", "Dark accent")}</span>
          <ColorPicker
            getPopupContainer={(trigger) => trigger.parentElement!}
            value={
              draftTheme.dark?.accent ?? DEFAULT_THEME_PRESET.theme.dark?.accent
            }
            showText
            onChange={(_, hex) => updateDarkTheme({ accent: hex })}
          />
        </label>
        <label
          data-settings-target="settingsCenter.darkSurface"
          className={styles.themeField}
        >
          <span>{t("settingsCenter.darkSurface", "Dark surface")}</span>
          <Input
            value={
              draftTheme.dark?.surface ??
              DEFAULT_THEME_PRESET.theme.dark?.surface ??
              ""
            }
            placeholder="#1a1a1a"
            onChange={(event) =>
              updateDarkTheme({
                surface: event.target.value || undefined,
              })
            }
          />
        </label>
      </div>
    </div>
  );

  const preset = THEME_PRESETS.find(
    (item) => item.id === getThemePresetId(draftTheme),
  );
  const paletteName =
    preset?.name ?? t("settingsCenter.customTheme", "Custom theme");
  const appearancePanel = (
    <div className={styles.appearancePanel}>
      <div className={styles.fieldsColumn}>
        <section className={styles.settingsSection}>
          <h3 className={styles.sectionTitle}>
            {t("settingsCenter.appearance", "Appearance")}
          </h3>
          <div className={styles.settingsCard}>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong>{t("sidebar.settings.theme")}</strong>
                <small>{t("settingsCenter.themeHint")}</small>
              </span>
              <div
                className={styles.appearanceChoices}
                role="group"
                aria-label={t("sidebar.settings.theme")}
              >
                {(["light", "dark", "system"] as ThemeMode[]).map((mode) => {
                  const Icon =
                    mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;
                  return (
                    <button
                      key={mode}
                      type="button"
                      className={styles.appearanceChoice}
                      aria-pressed={themeMode === mode}
                      onClick={() => setThemeMode(mode)}
                    >
                      <Icon size={14} />
                      {t(`theme.${mode}`)}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong>{t("settingsCenter.themePalette")}</strong>
                <small>{t("settingsCenter.customThemeHint")}</small>
              </span>
              <button
                type="button"
                className={styles.customButton}
                data-settings-open="theme"
                onClick={() => setEditorOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={editorOpen}
                aria-label={t("settingsCenter.customTheme")}
              >
                <span aria-hidden="true" className={styles.paletteDots}>
                  <i />
                  <i />
                  <i />
                </span>
                {paletteName}
                <ChevronRight size={15} />
              </button>
            </div>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong id="settingsUiFontSizeLabel">
                  {t("settingsCenter.uiFontSize", "Console font size")}
                </strong>
                <small>
                  {t(
                    "settingsCenter.uiFontSizeHint",
                    "Set the base font size for the console and login pages.",
                  )}
                </small>
              </span>
              <div className={styles.fontSizeControl}>
                <NumberStepper
                  rootClassName={styles.fontStepper}
                  min={UI_FONT_SIZE_MIN}
                  max={UI_FONT_SIZE_MAX}
                  step={1}
                  value={uiFontSize}
                  onChange={changeUiFontSize}
                  aria-labelledby="settingsUiFontSizeLabel"
                />
                <span aria-hidden="true">px</span>
              </div>
            </div>
          </div>
        </section>
        <section className={styles.settingsSection}>
          <h3 className={styles.sectionTitle}>
            {t("settingsCenter.languageRegion", "Language and region")}
          </h3>
          <div className={styles.settingsCard}>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong id={languageLabelId}>
                  {t("sidebar.settings.language")}
                </strong>
                <small>
                  {t(
                    "settingsCenter.languageHint",
                    "Changes the interface language on this device.",
                  )}
                </small>
              </span>
              <Select
                className={styles.settingControl}
                aria-labelledby={languageLabelId}
                value={currentLanguage}
                options={LANGUAGES}
                onChange={changeLanguage}
              />
            </div>
          </div>
        </section>
        <section className={styles.settingsSection}>
          <h3 className={styles.sectionTitle}>
            {t("settingsCenter.chatDisplay", "Message display")}
          </h3>
          <div className={styles.settingsCard}>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong>
                  {t("settingsCenter.contentWidth", "Message width")}
                </strong>
                <small>
                  {t(
                    "settingsCenter.contentWidthHint",
                    "Choose the standard or wide conversation width.",
                  )}
                </small>
              </span>
              <Segmented<ContentWidth>
                className={styles.segmentedControl}
                vertical={mobile}
                aria-label={t("settingsCenter.contentWidth", "Message width")}
                value={wideMode ? "wide" : "standard"}
                options={[
                  {
                    value: "standard",
                    label: t("settingsCenter.contentWidthStandard", "Standard"),
                  },
                  {
                    value: "wide",
                    label: t("settingsCenter.contentWidthWide", "Wide"),
                  },
                ]}
                onChange={changeContentWidth}
              />
            </div>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong>
                  {t("settingsCenter.thinkingDisplay", "Show thinking")}
                </strong>
                <small>
                  {t(
                    "settingsCenter.thinkingDisplayHint",
                    "Show model reasoning in conversations without changing model behavior.",
                  )}
                </small>
              </span>
              <Switch
                aria-label={t(
                  "settingsCenter.thinkingDisplay",
                  "Show thinking",
                )}
                checked={showThinking}
                onChange={setShowThinkingPreference}
              />
            </div>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong>
                  {t(
                    "settingsCenter.assistantDisplay",
                    "Assistant message collapse",
                  )}
                </strong>
                <small>
                  {t(
                    "settingsCenter.assistantDisplayHint",
                    "Control how intermediate text, reasoning and tools collapse.",
                  )}
                </small>
              </span>
              <ReadingPreference<AssistantMessageDisplayPreference>
                mobile={mobile}
                label={t("settingsCenter.assistantDisplay")}
                value={assistantDisplayMode}
                options={[
                  {
                    value: "expanded",
                    label: t("settingsCenter.displayExpanded", "Expanded"),
                  },
                  {
                    value: "process-collapsed",
                    label: t(
                      "settingsCenter.displayProcessCollapsed",
                      "Collapse process",
                    ),
                  },
                  {
                    value: "result-collapsed",
                    label: t(
                      "settingsCenter.displayResultCollapsed",
                      "Collapse results",
                    ),
                  },
                ]}
                onChange={setAssistantMessageDisplayPreference}
              />
            </div>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong>
                  {t("settingsCenter.toolDisplay", "Tool display")}
                </strong>
                <small>
                  {t(
                    "settingsCenter.toolDisplayHint",
                    "Choose what appears after opening a tool card.",
                  )}
                </small>
              </span>
              <ReadingPreference<ToolDisplayPreference>
                mobile={mobile}
                label={t("settingsCenter.toolDisplay")}
                value={toolDisplayMode}
                options={[
                  {
                    value: "current",
                    label: t("settingsCenter.toolDisplayCurrent", "Card view"),
                  },
                  {
                    value: "raw-input-output",
                    label: t("settingsCenter.toolDisplayRaw", "Raw parameters"),
                  },
                ]}
                onChange={setToolDisplayPreference}
              />
            </div>
          </div>
        </section>
      </div>
      <aside
        className={styles.preview}
        aria-label={t("settingsCenter.effectPreview", "Live preview")}
      >
        <h3>
          <PanelRight size={16} />
          {t("settingsCenter.effectPreview", "Live preview")}
        </h3>
        <div className={styles.previewCard}>
          <div className={styles.previewToolbar}>
            <strong>{t("settingsCenter.chatDisplay")}</strong>
            <Segmented<"chat" | "tools">
              size="small"
              aria-label={t("settingsCenter.effectPreview")}
              value={previewView}
              onChange={setPreviewView}
              options={[
                { value: "chat", label: t("nav.chat") },
                { value: "tools", label: t("nav.tools") },
              ]}
            />
          </div>
          {previewView === "tools" ? (
            <div className={styles.previewWindow}>
              <header>
                <SlidersHorizontal size={15} />
                {t("settingsCenter.toolDisplay")}
              </header>
              {toolDisplayMode === "raw-input-output" ? (
                <pre className={styles.preferencesJson}>
                  {JSON.stringify(
                    {
                      toolDisplayMode,
                      assistantDisplayMode,
                      showThinking,
                    },
                    null,
                    2,
                  )}
                </pre>
              ) : (
                <dl className={styles.preferencesSample}>
                  <div>
                    <dt>{t("settingsCenter.toolDisplay")}</dt>
                    <dd>{t("settingsCenter.toolDisplayCurrent")}</dd>
                  </div>
                  <div>
                    <dt>{t("settingsCenter.thinkingDisplay")}</dt>
                    <dd>
                      {t(showThinking ? "common.enabled" : "common.disabled")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("settingsCenter.assistantDisplay")}</dt>
                    <dd>
                      {t(
                        {
                          expanded: "settingsCenter.displayExpanded",
                          "process-collapsed":
                            "settingsCenter.displayProcessCollapsed",
                          "result-collapsed":
                            "settingsCenter.displayResultCollapsed",
                        }[assistantDisplayMode],
                      )}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          ) : (
            <div className={styles.previewWindow}>
              <header>
                <MessageSquareText size={15} />
                {t("chat.newTask")}
              </header>
              <div className={styles.previewTranscript} data-wide={wideMode}>
                <p className={styles.previewPrompt}>
                  {t(
                    "settingsCenter.previewPrompt",
                    "Preview my reading style",
                  )}
                </p>
                <p className={styles.previewReply}>
                  {t(
                    "settingsCenter.previewResponse",
                    "This text shows the current font size, theme colors and conversation width.",
                  )}
                </p>
              </div>
            </div>
          )}
          <dl>
            <div>
              <dt>{t("sidebar.settings.theme")}</dt>
              <dd>{t(`theme.${themeMode}`)}</dd>
            </div>
            <div>
              <dt>{t("settingsCenter.uiFontSize")}</dt>
              <dd>{uiFontSize} px</dd>
            </div>
            <div>
              <dt>{t("settingsCenter.themePalette")}</dt>
              <dd>{paletteName}</dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
  const tabs = [
    {
      key: "appearance",
      label: t("settingsCenter.appearanceAndLanguage"),
      children: appearancePanel,
    },
    {
      key: "sidebar",
      label: t("settingsCenter.chatAndSidebar"),
      children: (
        <>
          <section className={styles.settingsSection}>
            <h3 className={styles.sectionTitle}>
              {t("settingsCenter.chatAndSidebar", "Chat and sidebar")}
            </h3>
            <div className={styles.settingsCard}>
              <div
                className={styles.settingRow}
                data-setting-block
                data-settings-target="settingsCenter.chatNavigation"
              >
                <span className={styles.settingCopy}>
                  <strong>{chat.label}</strong>
                </span>
                <Segmented
                  className={styles.segmentedControl}
                  vertical={mobile}
                  name={`chat-navigation-${surfaceId}`}
                  aria-label={chat.label}
                  value={chat.value}
                  options={chat.options.map(({ value, label }) => ({
                    value,
                    label: <span data-chat-mode={value}>{label}</span>,
                  }))}
                  onClick={(event) => {
                    // An explicit click on the checked mode also overrides a preview URL.
                    const input = event.target;
                    if (
                      input instanceof HTMLInputElement &&
                      input
                        .closest("label")
                        ?.querySelector("[data-chat-mode]")
                        ?.getAttribute("data-chat-mode") === chat.value
                    ) {
                      chat.set(chat.value);
                    }
                  }}
                  onChange={chat.set}
                />
              </div>
              <div
                className={styles.settingRow}
                data-setting-block
                data-settings-target="settingsCenter.sidebarDensity"
              >
                <span className={styles.settingCopy}>
                  <strong>{sidebar.label}</strong>
                </span>
                <Segmented
                  className={styles.segmentedControl}
                  vertical={mobile}
                  name={`sidebar-density-${surfaceId}`}
                  aria-label={sidebar.label}
                  value={sidebar.value}
                  options={sidebar.options}
                  onChange={sidebar.set}
                />
              </div>
            </div>
          </section>
          <section className={styles.settingsSection} data-setting-block>
            <NavigationSettings />
          </section>
        </>
      ),
    },
    {
      key: "notifications",
      label: t("systemNotifications.heading"),
      children: <NotificationSettings />,
    },
    {
      key: "desktop",
      label: t("settingsCenter.desktopApplication"),
      children: (
        <section className={styles.settingsSection}>
          <h3 className={styles.sectionTitle}>
            {t("sidebar.settings.desktopMode")}
          </h3>
          <div className={styles.settingsCard}>
            <div className={styles.settingRow} data-setting-block>
              <span className={styles.settingCopy}>
                <strong>{t("sidebar.settings.desktopMode")}</strong>
                <small>
                  {t(
                    "settingsCenter.desktopModeHint",
                    "Open the multi-window desktop workspace.",
                  )}
                </small>
              </span>
              <Button
                onClick={() =>
                  window.location.assign(
                    getOsRootHref(window.location.pathname),
                  )
                }
              >
                {t("settingsCenter.open", "Open")}
              </Button>
            </div>
            {isTauriRuntime() && (
              <div className={styles.settingRow} data-setting-block>
                <span className={styles.settingCopy}>
                  <strong>{t("desktop.closeWindow.preference")}</strong>
                  <small>
                    {t(
                      "settingsCenter.closeBehaviorHint",
                      "Choose what happens when the desktop window closes.",
                    )}
                  </small>
                </span>
                <Select<CloseBehavior>
                  className={styles.settingControl}
                  value={closeBehavior}
                  disabled={savingCloseBehavior}
                  onChange={changeCloseBehavior}
                  options={[
                    {
                      value: "ask",
                      label: t("desktop.closeWindow.askEveryTime"),
                    },
                    {
                      value: "minimize-to-tray",
                      label: t("desktop.closeWindow.keepRunning"),
                    },
                    {
                      value: "stop-service",
                      label: t("desktop.closeWindow.stopService"),
                    },
                  ]}
                />
              </div>
            )}
          </div>
        </section>
      ),
    },
  ];
  return (
    <LayoutGroup id={surfaceId}>
      <div className={styles.preferencePage}>
        <div className={styles.pageTitle}>
          <h2>{t("settingsCenter.generalTitle", "General settings")}</h2>
          <p>
            {t(
              "settingsCenter.generalDescription",
              "Manage appearance, chat reading preferences, the sidebar and desktop behavior.",
            )}
          </p>
        </div>
        <Tabs
          activeKey={activeSection}
          onChange={changeSection}
          animated={false}
          items={tabs.map((item) => ({
            ...item,
            label: <span data-settings-tab={item.key}>{item.label}</span>,
          }))}
        />
      </div>
      {mobile ? (
        <BottomSheet
          open={editorOpen}
          onOpenChange={(open) => {
            if (!open) closeEditor();
          }}
          title={t("settingsCenter.customTheme", "Custom theme")}
          tall
        >
          {themeEditor}
        </BottomSheet>
      ) : (
        <SharedModal
          open={editorOpen}
          onCancel={closeEditor}
          surfaceId={surfaceId}
          title={t("settingsCenter.customTheme", "Custom theme")}
          footer={null}
          width={640}
          centered
          maskClosable={!savingTheme}
          closable={!savingTheme}
        >
          {themeEditor}
        </SharedModal>
      )}
    </LayoutGroup>
  );
}
