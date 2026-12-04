import React from "react";

import { IconButton } from "@agentscope-ai/design";
import { useTranslation } from "react-i18next";
import { Button, Flex, Tooltip, message } from "antd";
import {
  FolderClosed,
  PanelRightClose,
  PanelRightOpen,
  Terminal,
} from "lucide-react";
import styles from "./ChatActionGroup.module.less";
import { preloadFilesWorkspace } from "../../../../features/files-workspace/loadFilesWorkspace";
import { useSessionFilesDrawer } from "../../../../stores/filesSurfaceStore";
import { PlatformMobileButton } from "../../../../features/platform-access/PlatformAccess";

interface ChatActionGroupProps {
  onToggleTerminal?: () => void;
  terminalOpen?: boolean;
  terminalEnabled?: boolean;
  terminalDisabledReason?: string;
  onToggleWorkspace?: (trigger: HTMLElement) => void;
  workspaceOpen?: boolean;
  workspaceScopeKey?: string;
  workspaceLabel?: string;
}

const ChatActionGroup: React.FC<ChatActionGroupProps> = ({
  onToggleTerminal,
  terminalOpen = false,
  terminalEnabled = false,
  terminalDisabledReason = "",
  onToggleWorkspace,
  workspaceOpen: controlledOpen = false,
  workspaceScopeKey,
  workspaceLabel,
}) => {
  const { t } = useTranslation();
  const drawer = useSessionFilesDrawer(workspaceScopeKey ?? "");
  const workspaceOpen = workspaceScopeKey ? drawer.kind === "workspace" : controlledOpen;
  const WorkspaceIcon = workspaceOpen ? PanelRightClose : PanelRightOpen;

  return (
    <Flex className={styles.actionGroup} gap={8} align="center">
      <PlatformMobileButton />
      {onToggleTerminal && (
        <Tooltip title={t("terminal.title")} mouseEnterDelay={0.5}>
          <IconButton
            className={styles.workspaceButton}
            bordered={false}
            aria-label={t("terminal.title")}
            aria-expanded={terminalOpen}
            icon={
              <Terminal
                size={17}
                strokeWidth={1.8}
                style={{ width: 17, height: 17 }}
              />
            }
            style={{
              width: 32,
              height: 32,
              padding: 0,
              ...(terminalOpen ? { color: "var(--app-accent)" } : {}),
            }}
            onClick={() => {
              if (!terminalEnabled) {
                void message.info(
                  t(
                    terminalDisabledReason === "dependency_missing"
                      ? "terminal.dependencyMissing"
                      : terminalDisabledReason
                      ? "terminal.unavailable"
                      : "terminal.authRequired",
                  ),
                );
                return;
              }
              onToggleTerminal();
            }}
          />
        </Tooltip>
      )}
      {onToggleWorkspace && workspaceLabel ? (
        <Button
          size="small"
          className={styles.labeledWorkspace}
          icon={<FolderClosed size={15} />}
          aria-label={t(
            workspaceOpen ? "files.closeWorkspace" : "files.openWorkspace",
          )}
          aria-expanded={workspaceOpen}
          onPointerEnter={workspaceOpen ? undefined : preloadFilesWorkspace}
          onFocus={workspaceOpen ? undefined : preloadFilesWorkspace}
          onClick={(event) => onToggleWorkspace(event.currentTarget)}
        >
          <span className={styles.workspaceLabel}>{workspaceLabel}</span>
        </Button>
      ) : (
        onToggleWorkspace && (
          <Tooltip
            title={t(
              workspaceOpen ? "files.closeWorkspace" : "files.openWorkspace",
            )}
            mouseEnterDelay={0.5}
          >
            <IconButton
              className={styles.workspaceButton}
              bordered={false}
              aria-label={t(
                workspaceOpen ? "files.closeWorkspace" : "files.openWorkspace",
              )}
              aria-pressed={workspaceOpen}
              onPointerEnter={workspaceOpen ? undefined : preloadFilesWorkspace}
              onFocus={workspaceOpen ? undefined : preloadFilesWorkspace}
              icon={
                <WorkspaceIcon
                  size={17}
                  strokeWidth={2}
                  style={{ width: 17, height: 17 }}
                />
              }
              style={{
                width: 32,
                height: 32,
                padding: 0,
                ...(workspaceOpen ? { color: "var(--app-accent)" } : {}),
              }}
              onClick={(event) => onToggleWorkspace(event.currentTarget)}
            />
          </Tooltip>
        )
      )}
    </Flex>
  );
};

export default ChatActionGroup;
