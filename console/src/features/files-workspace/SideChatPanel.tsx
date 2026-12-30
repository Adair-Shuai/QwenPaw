import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { addRouterBasename } from "../../utils/navigationMode";
import { openQuoteSource } from "./workspaceQuotes";
import type { WorkbenchPanelContext } from "./WorkbenchExtensions";
import { SIDE_CHAT_REFERENCE_EVENT } from "./types";

export default function SideChatPanel({
  sideChatTarget,
  scope,
  active,
}: WorkbenchPanelContext) {
  const { t } = useTranslation();
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!active || !sideChatTarget) return;
    const openSource = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== frame.current?.contentWindow ||
        event.data?.type !== SIDE_CHAT_REFERENCE_EVENT ||
        event.data?.path !== sideChatTarget.source.target.path
      )
        return;
      openQuoteSource(sideChatTarget.source, scope, frame.current);
    };
    window.addEventListener("message", openSource);
    return () => window.removeEventListener("message", openSource);
  }, [active, scope, sideChatTarget]);
  if (!sideChatTarget) return null;
  return (
    <iframe
      ref={frame}
      title={t("workbench.activity.side-chat", "Side conversation")}
      src={addRouterBasename(
        window.location.pathname,
        `/chat/${encodeURIComponent(sideChatTarget.chatId)}?sidePanel=1`,
      )}
      style={{ width: "100%", height: "100%", minHeight: 200, border: 0 }}
    />
  );
}
