import React from "react";
import { CircleAlert, CircleCheck, Download, SquarePen } from "lucide-react";
import type { Review, ReviewMember } from "../../api/modules/reviews";
import { type Say, useUnoLanguage } from "./text";
import styles from "./reviewDelivery.module.less";

// A failed receipt can still contain the input excerpts. Only a completed
// assignment returns the subset actually checked against the original text.
export function checkedMember(member: ReviewMember) {
  return (
    member.status === "completed" &&
    !member.code &&
    member.attempt > 0 &&
    !!member.finding &&
    member.items.length > 0 &&
    member.items.every(
      (item) =>
        item.agent_id === member.agent_id &&
        item.excerpt &&
        ((item.kind === "message" &&
          item.role === "assistant" &&
          item.chat_id &&
          item.message_id) ||
          (item.kind === "memory" &&
            item.path &&
            Number.isInteger(item.line) &&
            (item.line ?? 0) > 0)),
    )
  );
}

function canExport(review: Review) {
  const { members, status } = review;
  return (
    members.length === 2 &&
    members[0].agent_id !== members[1].agent_id &&
    members.every((member, index) => member.slot === index + 1) &&
    ((status === "completed" && members.every(checkedMember)) ||
      (status === "partial" &&
        members.some(checkedMember) &&
        members.some((member) => member.status === "failed")))
  );
}

function limits(say: Say) {
  return say(
    "Uno 仅核对引文与原文是否一致。数据是否准确、差异如何解释，仍需人工判断。",
    "Uno checks quotations against their sources. Accuracy and the reasons for any differences still need human review.",
  );
}

export function ReviewDelivery({
  review,
  busy,
  deliver,
}: {
  review: Review;
  busy: boolean;
  deliver: (action: "download" | "continue") => void;
}) {
  const { say } = useUnoLanguage();
  return (
    <section
      className={styles.delivery}
      aria-label={say("交付清单", "Delivery checklist")}
    >
      <h3>{say("交付清单", "Delivery checklist")}</h3>
      <ul>
        {review.members.map((member) => {
          const valid = checkedMember(member);
          const Icon = valid ? CircleCheck : CircleAlert;
          const count = member.items.length;
          return (
            <li key={member.slot} data-checked={valid}>
              <Icon size={15} aria-hidden />
              <span>{member.agent_name || member.agent_id}</span>
              <span>
                {valid
                  ? say(
                      count + " 条引文已核对",
                      count +
                        (count === 1 ? " quote checked" : " quotes checked"),
                    )
                  : member.status === "failed"
                  ? say("执行失败，缺少结果", "Failed · no results")
                  : say("缺少可定位的引文", "Missing source references")}
              </span>
            </li>
          );
        })}
      </ul>
      <p>{limits(say)}</p>
      <div>
        <button
          type="button"
          title={say(
            "下载 Markdown 报告，包含已核对的原文摘录",
            "Download a Markdown report with checked source excerpts",
          )}
          disabled={busy || !canExport(review)}
          onClick={() => deliver("download")}
        >
          <Download size={15} aria-hidden />
          {say("下载复核报告", "Download review report")}
        </button>
        <button
          type="button"
          title={say(
            "沿用项目和问题，打开可编辑的新草稿",
            "Open a new editable draft with this project and question",
          )}
          disabled={busy}
          onClick={() => deliver("continue")}
        >
          <SquarePen size={15} aria-hidden />
          {say("继续复核", "Continue review")}
        </button>
      </div>
    </section>
  );
}

// Keep all user, agent and source text in literal blocks, even when the
// source itself contains Markdown fences, links, images or HTML.
function literal(value: string) {
  const size = (value.match(/`+/g) || []).reduce(
    (length, run) => Math.max(length, run.length + 1),
    3,
  );
  const fence = "`".repeat(size);
  return [fence + "text", value, fence].join("\n");
}

export function downloadReport(
  review: Review,
  say: Say,
  issue: (code: string) => string,
) {
  if (!canExport(review)) return;
  const parts = [
    say("# Uno 专家复核报告", "# Uno expert review report"),
    review.status === "partial"
      ? say("**部分完成**", "**Partially completed**")
      : say("**已完成**", "**Completed**"),
    limits(say),
    say("## 项目与问题", "## Project and question"),
    literal(
      [
        review.topic,
        review.goal,
        say("复核编号 ", "Review ID ") + review.id,
        say("创建时间 ", "Created ") +
          new Date(review.created_at * 1000).toISOString(),
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    say("## 核对结果", "## Review summary"),
    literal(review.summary),
  ];
  for (const member of review.members) {
    parts.push(
      say("## 专家 ", "## Expert ") + member.slot,
      literal(
        [
          member.agent_name + " (" + member.agent_id + ")",
          say("第 " + member.attempt + " 次执行", "Attempt " + member.attempt),
          member.assignment,
        ].join("\n"),
      ),
    );
    if (member.status === "failed") {
      parts.push(
        say(
          "**未交付。** 请在原复核记录中查看原因，单独处理该项。",
          "**Missing result.** Open this review to address the failed assignment.",
        ),
        literal(
          [issue(member.code || ""), member.code].filter(Boolean).join("\n"),
        ),
      );
      continue;
    }
    member.items.forEach((item, index) => {
      const locator =
        item.kind === "memory"
          ? say("记忆文件 ", "Memory file ") +
            item.path +
            say(" · 行 ", " · Line ") +
            item.line
          : say("会话 ", "Chat ") +
            item.chat_id +
            say(" · 消息 ", " · Message ") +
            item.message_id;
      const source = [item.title, locator];
      if (item.updated_at) {
        source.push(
          say("来源更新时间 ", "Source updated ") +
            new Date(item.updated_at * 1000).toISOString(),
        );
      }
      parts.push(
        say("### 已核对引文 ", "### Checked quote ") + "[" + (index + 1) + "]",
        literal([...source, "", item.excerpt].join("\n")),
      );
    });
  }
  const blob = new Blob([parts.join("\n\n") + "\n"], {
    type: "text/markdown;charset=utf-8",
  });
  const link = document.createElement("a");
  const name = review.topic.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 32);
  const url = URL.createObjectURL(blob);
  try {
    link.href = url;
    link.download = "Uno-" + name + "-" + review.id.slice(0, 8) + ".md";
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
