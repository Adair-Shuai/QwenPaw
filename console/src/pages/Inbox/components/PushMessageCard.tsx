import { Card, Button, Tag, Avatar, Popconfirm, Checkbox } from "antd";
import {
  MessageCircle,
  Hash,
  Send,
  MessageSquare,
  Mail,
  RefreshCw,
  Trash2,
  Brain,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PushMessage } from "../types";
import { COMMUNITY_EVENT_LABEL_KEYS } from "../utils/community";
import styles from "./PushMessageCard.module.less";

interface PushMessageCardProps {
  message: PushMessage;
  onMarkAsRead: (id: string) => void;
  onView: (id: string) => void;
  onDelete: (id: string) => void;
  selected?: boolean;
  onSelectChange?: (id: string, checked: boolean) => void;
}

const CHANNEL_ICONS = {
  wechat: MessageCircle,
  slack: Hash,
  telegram: Send,
  discord: MessageSquare,
  email: Mail,
  memory: Brain,
  heartbeat: MessageCircle,
  skill: RefreshCw,
  community: MessageSquare,
};

const CHANNEL_COLORS = {
  wechat: "#07C160",
  slack: "#4A154B",
  telegram: "#0088CC",
  discord: "#5865F2",
  email: "#EA4335",
  memory: "#7C3AED",
  heartbeat: "#5865F2",
  skill: "#1677ff",
  community: "var(--app-accent)",
};

const channelKeys: Record<string, string> = {
  heartbeat: "inbox.sourceTypeHeartbeat",
  memory: "inbox.sourceTypeMemory",
  cron: "inbox.sourceTypeCron",
  mail: "inbox.sourceTypeMail",
};

const normalizeCronTaskName = (title: string): string =>
  title
    .replace(/^(cron result|heartbeat result)\s*[:：]\s*/i, "")
    .replace(/^(定时任务结果|心跳结果)\s*[:：]\s*/i, "")
    .trim();

export function PushMessageCard(props: PushMessageCardProps) {
  const { message, onView, onDelete, selected = false, onSelectChange } = props;
  const { t } = useTranslation();
  const IconComponent = CHANNEL_ICONS[message.channelType];
  const sourceType = (message.metadata?.sourceType || "").toLowerCase();
  const channelKey = Object.prototype.hasOwnProperty.call(
    channelKeys,
    sourceType,
  )
    ? channelKeys[sourceType]
    : undefined;
  const isMemoryResult =
    sourceType === "memory" &&
    message.metadata?.status === "success" &&
    message.metadata?.severity !== "warning" &&
    message.metadata?.severity !== "error" &&
    ["auto_dream_result", "auto_memory_result"].includes(
      message.metadata?.eventType || "",
    );
  const counts =
    isMemoryResult &&
    message.content.match(
      /^(?:AutoDream|AutoMemory) completed[\s\S]*?Files:\s*(\d+) scanned[\s\S]*?Extracted:\s*(\d+) unit/i,
    );
  const preview = counts
    ? t("inbox.notifications.memoryCounts", {
        scanned: counts[1],
        units: counts[2],
      })
    : message.content;
  const isCronMessage = sourceType === "cron";
  const isCommunity = sourceType === "community";
  const displayTitle = isCronMessage
    ? t("inbox.pushCronHeader", { name: normalizeCronTaskName(message.title) })
    : message.title;

  return (
    <Card
      className={`${styles.messageCard} ${!message.read ? styles.unread : ""} ${
        isCommunity ? styles.communityCard : ""
      }`}
      hoverable
      styles={{ body: { padding: 14 } }}
      onClick={() => onView(message.id)}
      tabIndex={0}
      role="button"
      aria-label={displayTitle}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onView(message.id);
        }
      }}
    >
      <div className={styles.cardHeader}>
        <div className={styles.channelInfo}>
          {onSelectChange ? (
            <Checkbox
              checked={selected}
              onChange={(event) => {
                event.stopPropagation();
                onSelectChange(message.id, event.target.checked);
              }}
              onClick={(event) => event.stopPropagation()}
            />
          ) : null}
          <Avatar
            size={36}
            src={isCommunity ? message.sender.avatarUrl : undefined}
            style={{ backgroundColor: CHANNEL_COLORS[message.channelType] }}
            icon={<IconComponent size={18} />}
          />
          <div className={styles.channelDetails}>
            <div className={styles.channelName}>
              {channelKey ? t(channelKey) : message.channelName}
            </div>
            <div className={styles.senderInfo}>
              {t("inbox.from")} {message.sender.username}
            </div>
          </div>
        </div>
        <div className={styles.headerRight}>
          {!message.read ? <span className={styles.unreadDot} /> : null}
          {isCommunity && (
            <Tag>
              {t(
                COMMUNITY_EVENT_LABEL_KEYS[message.metadata?.eventType || ""] ||
                  "communityInbox.notification",
              )}
            </Tag>
          )}
          {message.metadata?.priority &&
          message.metadata.priority !== "normal" ? (
            <Tag
              color={
                message.metadata.priority === "urgent" ? "error" : "warning"
              }
            >
              {t("inbox.notifications." + message.metadata.priority, {
                defaultValue: message.metadata.priority.toUpperCase(),
              })}
            </Tag>
          ) : null}
          <Popconfirm
            title={t("inbox.deleteMessageConfirm")}
            onConfirm={(event) => {
              event?.stopPropagation();
              onDelete(message.id);
            }}
            onCancel={(event) => {
              event?.stopPropagation();
            }}
            okText={t("confirmation.deleteMessage")}
            okButtonProps={{ danger: true }}
            cancelText={t("common.cancel")}
          >
            <Button
              size="small"
              type="text"
              danger
              icon={<Trash2 size={14} />}
              aria-label={t("inbox.deleteMessageConfirm")}
              onClick={(event) => event.stopPropagation()}
            />
          </Popconfirm>
        </div>
      </div>
      <div className={styles.cardBody}>
        <h4 className={styles.messageTitle}>{displayTitle}</h4>
        <p className={styles.messageContent}>{preview}</p>
        {isCommunity && (
          <time dateTime={message.createdAt.toISOString()}>
            {message.createdAt.toLocaleString()}
          </time>
        )}
      </div>
    </Card>
  );
}
