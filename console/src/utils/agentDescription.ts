import type { TFunction } from "i18next";
import type { AgentSummary } from "../api/types/agents";

/** Older servers appended private PROFILE.md identity blocks to directory bios. */
export function getAgentDescription(
  agent: Pick<AgentSummary, "description">,
  t: TFunction,
): string {
  const bio = (agent.description || "").trim();
  if (
    /^Builtin Q&A helper for (?:QwenPaw|UGSci|CoPaw) setup\b/i.test(bio) ||
    bio === "Helps with UGSci setup, configuration and troubleshooting." ||
    bio === "解答 UGSci 使用问题，协助配置和排查故障。"
  ) {
    return t("agent.qaSummary", "解答 UGSci 使用问题，协助配置和排查故障。");
  }
  return bio
    .split(
      /(?:^|\s+\|\s+)(?=(?:[-*]\s*)?(?:\*\*)?(?:名字|姓名|定位|身份|Name|Identity|Agent ID)(?:\*\*)?\s*[:：])/i,
    )[0]
    .trim();
}
