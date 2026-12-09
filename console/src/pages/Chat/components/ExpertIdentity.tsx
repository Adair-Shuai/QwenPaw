import { Button, Popover } from "antd";
import { AgentAvatar } from "../../../components/AgentAvatar";
import { resolveAgentStatus } from "../../../components/AgentStatusIndicator/status";
import { AtSign, ChevronDown, UsersRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AgentSummary } from "../../../api/types";
import { getAgentDisplayName } from "../../../utils/agentDisplayName";
import { openComposerAgentPicker } from "../utils";
import { useAgentMentionModes } from "./agentMentionModes";
import styles from "./ExpertChatNavigation.module.less";
import type { ExpertChatEntry } from "./ExpertChatNavigation";

export function ExpertAvatar({
  id,
  group = false,
  members = [],
  size = 35,
}: {
  id: string;
  group?: boolean;
  members?: readonly string[];
  size?: number;
}) {
  if (!group)
    return (
      <span className={styles.avatar} style={{ width: size, height: size }}>
        <AgentAvatar id={id} size={size} />
      </span>
    );
  const people = [...new Set([id, ...members].filter(Boolean))];
  if (people.length < 2) {
    const maskImage = `url("${
      import.meta.env.BASE_URL
    }ugsci-mono/assistant/roles/team.svg")`;
    return (
      <span
        aria-hidden="true"
        className={styles.avatar}
        data-tone="group"
        style={{ width: size, height: size }}
      >
        <span
          className={styles.roleMark}
          style={{ maskImage, WebkitMaskImage: maskImage }}
        />
      </span>
    );
  }
  const shown = people.slice(0, 4);
  const inner = Math.max(10, Math.floor((size - 10) / 2));
  return (
    <span
      aria-hidden="true"
      className={styles.groupAvatar}
      data-count={shown.length}
      style={{ width: size, height: size }}
    >
      {shown.map((person) => (
        <span className={styles.groupAvatarCell} key={person}>
          <AgentAvatar id={person} size={inner} />
        </span>
      ))}
    </span>
  );
}

export function ExpertHeading({
  title,
  owner,
  ownerName,
  members,
  historyKind,
  contextLabel,
}: {
  title: string;
  owner: string;
  ownerName: string;
  members: readonly string[];
  historyKind?: ExpertChatEntry["historyKind"];
  contextLabel?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={styles.conversationHeading}
      data-expert-conversation-heading
    >
      <ExpertAvatar
        id={owner}
        group={members.length > 0}
        members={members}
        size={40}
      />
      <div className={styles.headingText}>
        <strong title={title}>{title}</strong>
        <small>
          {contextLabel ??
            (historyKind
              ? t("expertChat." + historyKind)
              : members.length
              ? t("expertChat.groupSummary", {
                  count: members.length + 1,
                  name: ownerName,
                })
              : t("expertChat.directConversation", "Direct conversation"))}
        </small>
      </div>
    </div>
  );
}

export function ExpertMembers({
  owner,
  members,
  agents,
}: {
  owner: string;
  members: readonly string[];
  agents: AgentSummary[];
}) {
  const { t } = useTranslation();
  const label = t("expertChat.members", "Members");
  return (
    <Popover
      placement="bottomRight"
      trigger="click"
      title={label}
      content={
        <ul className={styles.memberList}>
          {[owner, ...members].map((id) => {
            const agent = agents.find((item) => item.id === id);
            const status = resolveAgentStatus(
              agent?.startup_status,
              agent?.enabled,
            );
            return (
              <li key={id}>
                <ExpertAvatar id={id} size={26} />
                <span>{agent ? getAgentDisplayName(agent, t) : id}</span>
                <small>
                  {id === owner && members.length > 0
                    ? t("expertChat.coordinator", "Coordinator")
                    : t(`agent.status.${status}`)}
                </small>
              </li>
            );
          })}
        </ul>
      }
    >
      <Button
        size="small"
        type="text"
        title={label}
        className={styles.headerButton}
        aria-label={label}
        icon={<UsersRound size={17} strokeWidth={1.6} />}
      >
        {members.length > 0 && (
          <span className={styles.memberCount} aria-hidden="true">
            {members.length + 1}
          </span>
        )}
      </Button>
    </Popover>
  );
}

export function ExpertComposerMention({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation();
  const modes = Object.values(useAgentMentionModes());
  const direct = modes.length === 1 && modes[0] === "delegate";
  return (
    <button
      className={styles.composerMention}
      type="button"
      disabled={disabled}
      aria-label={t("expertChat.chooseExpert", "Mention an expert")}
      title={t("expertChat.chooseExpert", "Mention an expert")}
      onClick={(e) => openComposerAgentPicker(e.currentTarget)}
    >
      <AtSign size={15} />
      {direct
        ? t("expertChat.directDispatch", "Direct assignment")
        : t("expertChat.teamDispatch", "Collaborate")}
      <ChevronDown size={12} />
    </button>
  );
}
