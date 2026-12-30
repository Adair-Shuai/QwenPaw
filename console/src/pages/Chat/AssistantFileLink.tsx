import { createContext, useContext, useId } from "react";
import type { ComponentProps } from "@ant-design/x-markdown";
import MarkdownLink from "@agentscope-ai/chat/lib/Markdown/core/components/Link";
import {
  Code2,
  FileText,
  FileImage,
  FileSpreadsheet,
  FolderOpen,
  Globe,
  Download,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { parseInternalFileLink } from "../../features/files-workspace/internalFileLinks";
import {
  openFilePreview,
  type FilePreviewScope,
} from "../../features/files-workspace/openFilePreview";
import { useReplyFile } from "../../features/files-workspace/useReplyFile";
import { useTurnFilesScope } from "../../features/files-workspace/TurnFilesScope";
import { useAppMessage } from "../../hooks/useAppMessage";
import { DownloadCancelledError } from "../../utils/downloadFileFromUrl";
import styles from "./AssistantFileLink.module.less";
import {
  DIRECTORY_REFERENCE_HREF_PREFIX,
  FILE_REFERENCE_HREF_PREFIX,
  IMAGE_REFERENCE_HREF_PREFIX,
  directoryReferenceFromText,
} from "./fileReferenceMarkdown";
import { isDefaultWorkspaceMarkdown } from "../../features/files-workspace/defaultWorkspaceMarkdown";
import InlineFileImage from "../../features/files-workspace/InlineFileImage";
import { mimeFromExtension } from "../../utils/mimeForPreview";
import { sourceUrl, WebSourceContext } from "./webSearchSources";
import { ExternalMarkdownLink } from "../../components/Markdown/externalLinkComponents";
import { useReferenceClick } from "./useReferenceClick";

export const AssistantFileReferenceScope = createContext<FilePreviewScope>({});

/** Keep the original Markdown destination in history and decorate file links. */
export function AssistantFileLink(props: ComponentProps) {
  const scope = useContext(AssistantFileReferenceScope);
  const { t } = useTranslation();
  const id = useId();
  let href = typeof props.href === "string" ? props.href : "";
  const { activate, ...pointer } = useReferenceClick(href);
  const sources = useContext(WebSourceContext);
  const turnScope = useTurnFilesScope();
  const { message } = useAppMessage();
  const url = sourceUrl(href);
  const source = url && sources.get(url.href);
  const prefix = [
    FILE_REFERENCE_HREF_PREFIX,
    DIRECTORY_REFERENCE_HREF_PREFIX,
    IMAGE_REFERENCE_HREF_PREFIX,
  ].find((candidate) => href.startsWith(candidate));
  const inferred = Boolean(prefix && prefix !== IMAGE_REFERENCE_HREF_PREFIX);
  if (prefix) {
    try {
      href = decodeURIComponent(href.slice(prefix.length));
    } catch {
      href = "";
    }
  }
  const directory =
    prefix === DIRECTORY_REFERENCE_HREF_PREFIX || /[\\/]$/.test(href)
      ? directoryReferenceFromText(href)
      : null;
  const parsed = parseInternalFileLink(
    href.replace(/^\.\/(?=[^/])/, ""),
    true,
    Boolean(directory),
  );
  const candidate =
    inferred &&
    !directory &&
    parsed &&
    !href.startsWith("./") &&
    isDefaultWorkspaceMarkdown(parsed.path)
      ? { ...parsed, source: "profile" as const }
      : parsed;
  const target = useReplyFile(
    candidate,
    Boolean(directory),
    inferred && !href.startsWith("./"),
  );
  if (url) {
    return (
      <ExternalMarkdownLink
        href={source?.url ?? href}
        title={source?.title ?? href}
        className={styles.reference}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Globe size={14} aria-hidden="true" />
        {props.children}
        {source && <sup>[{source.number}]</sup>}
      </ExternalMarkdownLink>
    );
  }
  if (
    /^(?:#|mailto:|tel:)/i.test(href) ||
    props["data-footnote-ref"] !== undefined ||
    props["data-footnote-backref"] !== undefined
  ) {
    const { domNode, streamStatus, ...linkProps } = props;
    void domNode;
    void streamStatus;
    return <MarkdownLink {...linkProps} />;
  }
  if (!target) return <>{props.children || href}</>;
  const filename = target.path.split("/").pop() || target.path;
  const label =
    !directory && (props.children === href || props.children === target.path)
      ? filename
      : props.children || filename;
  const citation = target.citation;
  const location =
    citation?.kind === "pdf"
      ? citation.page
        ? `p. ${citation.page}`
        : citation.text
      : citation?.kind === "spreadsheet"
      ? [
          citation.sheet,
          citation.column && `${citation.column}${citation.row ?? ""}`,
          citation.text,
        ]
          .filter(Boolean)
          .join(" · ")
      : citation?.kind === "document"
      ? citation.text
      : target.line
      ? `L${target.line}${target.endLine ? `–${target.endLine}` : ""}${
          target.column ? ` C${target.column}` : ""
        }`
      : "";
  const download =
    turnScope &&
    (!inferred || label !== href) &&
    !directory &&
    typeof label === "string" &&
    /^(?:下载|download\b)/i.test(label.trim());
  const FileIcon = download
    ? Download
    : mimeFromExtension(filename)?.startsWith("image/")
    ? FileImage
    : /\.(?:csv|tsv|xlsx?|ods)$/i.test(filename)
    ? FileSpreadsheet
    : /\.(?:[cm]?[jt]sx?|py|rs|go|c|cpp|h|java|css|less|sh)$/i.test(filename)
    ? Code2
    : FileText;
  const Icon = directory ? FolderOpen : FileIcon;
  const link = (
    <a
      role="link"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.click();
        }
      }}
      className={styles.reference}
      title={
        directory
          ? `${t("workspace.revealInFileManager", "在文件夹中打开")} · ${
              target.path
            }`
          : `${
              target.source === "profile"
                ? `${t("files.agentWorkspace")} / `
                : ""
            }${target.path}${location ? ` · ${location}` : ""}`
      }
      aria-labelledby={`${id}-label${location ? ` ${id}-location` : ""}`}
      data-file-reference={target.path}
      data-source-citation={citation?.kind}
      data-directory-reference={directory ? target.path : undefined}
      {...pointer}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        activate(event, (trigger) => {
          if (download && turnScope) {
            const owner = target.artifact?.sessionId;
            void import("../../features/files-workspace/deliveryFileContent")
              .then(({ downloadDeliveryContent }) =>
                downloadDeliveryContent(
                  target,
                  owner ? { ...turnScope, sessionId: owner } : turnScope,
                ),
              )
              .catch((error: unknown) => {
                if (!(error instanceof DownloadCancelledError))
                  message.error(t("turnFiles.downloadFailed"));
              });
            return;
          }
          if (directory) {
            window.dispatchEvent(
              new CustomEvent("qwenpaw:reveal-file", {
                detail: { ...scope, target },
              }),
            );
            return;
          }
          openFilePreview(
            { ...target, ...(target.line && { preferredView: "text" }) },
            trigger,
            scope,
          );
        });
      }}
    >
      <Icon size={14} role="presentation" />
      <span id={`${id}-label`} className={styles.label}>
        {label}
      </span>
      {location && (
        <>
          {" "}
          <span id={`${id}-location`} className={styles.location}>
            {location}
          </span>
        </>
      )}
    </a>
  );
  if (
    !inferred &&
    !directory &&
    !download &&
    !target.line &&
    typeof label === "string" &&
    mimeFromExtension(target.path)?.startsWith("image/")
  ) {
    return (
      <span className={styles.imageLink}>
        <InlineFileImage target={target} scope={scope} alt={label} />
        {link}
      </span>
    );
  }
  return link;
}
