import React from "react";
import { ArrowUpRight, SquareTerminal } from "lucide-react";
import type { MissionStep } from "../../api/modules/missions";
import { Link } from "../../core/navigation";
import { useUnoLanguage } from "./text";
import css from "./mission.module.less";

export function DispatchSession({ step }: { step: MissionStep }) {
  const { say } = useUnoLanguage();
  if (!step.chat_id && !step.tools?.length) return null;
  return (
    <div className={css.session}>
      {!!step.tools?.length && (
        <div className={css.section}>
          <SquareTerminal size={15} aria-hidden />
          {say("会话工具记录", "Session tool activity")}
          {step.tools.map((tool, index) => (
            <code key={index}>{tool}</code>
          ))}
        </div>
      )}
      {step.chat_id && (
        <div className={css.actions}>
          <Link
            to={
              "/chat/" +
              encodeURIComponent(step.chat_id) +
              "?" +
              new URLSearchParams({ agent: step.agent_id })
            }
          >
            {say("打开专家会话", "Open expert session")}{" "}
            <ArrowUpRight size={14} aria-hidden />
          </Link>
          <span className={css.note}>
            {say(
              "在原会话核对进度、工具操作和待处理审批。",
              "Check progress, tool actions and pending approvals in the session.",
            )}
          </span>
        </div>
      )}
    </div>
  );
}
