/**
 * GenericToolCard — fallback card for tool calls not in the builtin registry.
 *
 * Shows the tool name + spinner while no output is available,
 * then a collapsible result block once the tool completes.
 */

import React from "react";
import { useTranslation } from "react-i18next";
import { Wrench as ToolOutlined } from "lucide-react";
import type { ToolCallContent } from "../shared/types";
import { ToolCardShell } from "../shared";
import { DefaultBlock } from "../shared";
import { stringifyResult } from "../shared/utils";

export interface GenericToolCardProps {
  content: ToolCallContent;
  isStreaming?: boolean;
}

const GenericToolCard: React.FC<GenericToolCardProps> = ({
  content,
  isStreaming,
}) => {
  const { t } = useTranslation();
  const rawLabel = content.serverLabel
    ? `${content.serverLabel} / ${content.name}`
    : content.name;
  const toolLabel = /^ugsci_[a-z_]+$/.test(content.name)
    ? t(`tool.calculationNames.${content.name}`, { defaultValue: rawLabel })
    : rawLabel;
  const resultText = stringifyResult(content.result);

  return (
    <ToolCardShell
      icon={<ToolOutlined size="1em" />}
      title={
        toolLabel === rawLabel
          ? t("tool.execute", { tool: toolLabel })
          : toolLabel
      }
      content={content}
      isStreaming={isStreaming}
    >
      {resultText && (
        <DefaultBlock
          title={t("tool.sections.output", "Output")}
          content={resultText}
          workspaceTitle={toolLabel}
        />
      )}
    </ToolCardShell>
  );
};

export default GenericToolCard;
