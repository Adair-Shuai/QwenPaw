import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { expertChatModePreference } from "@/utils/expertChatModePreference";
import { sidebarDensityPreference } from "@/utils/sidebarDensityPreference";

export function useNavigationPreferences() {
  const { t } = useTranslation();
  const chatMode = useSyncExternalStore(
    expertChatModePreference.subscribe,
    expertChatModePreference.get,
  );
  const density = useSyncExternalStore(
    sidebarDensityPreference.subscribe,
    sidebarDensityPreference.get,
  );
  return {
    chat: {
      label: t("settingsCenter.chatNavigation", "Chat navigation"),
      value: chatMode,
      options: [
        {
          value: "classic" as const,
          label: t("settingsCenter.classicLayout", "Classic layout"),
        },
        {
          value: "experts" as const,
          label: t("expertChat.nav", "Expert chats"),
        },
      ],
      set: expertChatModePreference.set,
    },
    sidebar: {
      label: t("settingsCenter.sidebarDensity", "Sidebar spacing"),
      value: density,
      options: [
        {
          value: "comfortable" as const,
          label: t("settingsCenter.spacingComfortable", "Comfortable"),
        },
        {
          value: "medium" as const,
          label: t("settingsCenter.spacingMedium", "Medium"),
        },
        {
          value: "compact" as const,
          label: t("settingsCenter.spacingCompact", "Compact"),
        },
      ],
      set: sidebarDensityPreference.set,
    },
  };
}
