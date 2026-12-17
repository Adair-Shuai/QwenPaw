import { createContext } from "react";

export interface ReplyRecovery {
  messageId: string;
  reason: "chat.replyMissingFromHistory" | "chat.replyCheckUnavailable";
  retry: () => void;
}

export const ReplyRecoveryContext = createContext<ReplyRecovery | null>(null);
