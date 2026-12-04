import { createContext } from "react";
import type { IAgentScopeRuntimeWebUIMessage } from "@agentscope-ai/chat";
import { readOrchestrationPrompt } from "./readOrchestrationPrompt";
import { extractTextFromMessage } from "./utils";

export const ExpertRetryContext = createContext<
  ((agentId: string, task: string, messageId: string) => Promise<void>) | null
>(null);

/** Find the user turn that owns this result, including split response rows. */
export function getExpertRetryQuestion(
  messages: IAgentScopeRuntimeWebUIMessage[],
  messageId: string,
) {
  let index = messages.findIndex((item) => item.id === messageId);
  if (index < 0)
    index = messages.findIndex(
      (item) =>
        item.role === "assistant" && messageId.startsWith(item.id + ":"),
    );
  if (index < 0 || messages[index].role !== "assistant") return "";
  for (--index; index >= 0; index--) {
    if (messages[index].role === "user") {
      const message = messages[index];
      const text = extractTextFromMessage(message);
      if (message.cards?.[0]?.data?.assignmentDetails) return text;
      return readOrchestrationPrompt(text)?.text ?? text;
    }
  }
  return "";
}
