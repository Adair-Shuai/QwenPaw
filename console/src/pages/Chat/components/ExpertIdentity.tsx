import { Button, Popover } from "antd";
import { AgentAvatar } from "../../../components/AgentAvatar";
import { AtSign, ChevronDown, Users } from "lucide-react";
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
}: {
  id: string;
  group?: boolean;
}) {
  if (!group)
    return (
      <span className={styles.avatar}>
        <AgentAvatar id={id} size={35} />
      </span>
    );
  const maskImage = `url("${
    import.meta.env.BASE_URL
  }ugsci-mono/assistant/roles/team.svg")`;
  return (
    <span aria-hidden="true" className={styles.avatar} data-tone="group">
      <span
        className={styles.roleMark}
        style={{ maskImage, WebkitMaskImage: maskImage }}
      />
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
      <ExpertAvatar id={owner} group={members.length > 0} />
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
            return (
              <li key={id}>
                <ExpertAvatar id={id} />
                <span>{agent ? getAgentDisplayName(agent, t) : id}</span>
                {id === owner && members.length > 0 && (
                  <small>{t("expertChat.coordinator", "Coordinator")}</small>
                )}
              </li>
            );
          })}
        </ul>
      }
    >
      <Button
        size="small"
        className={styles.headerButton}
        aria-label={label}
        icon={<Users size={15} />}
      >
        <span className={styles.headerButtonLabel}>{label}</span>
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
