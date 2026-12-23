import type { TFunction } from "i18next";

/** Translate the SDK's default display value without renaming stored chats. */
export function chatTitle(
  name: string | undefined | null,
  t: TFunction,
): string {
  return !name?.trim() || name === "New Chat"
    ? t("chat.newChat", "New Chat")
    : name;
}
