/** Unified read-only preview adapter for the files workspace renderer registry. */
import { Component, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink } from "lucide-react";
import { openHtmlFile } from "../../utils/openHtmlFile";
import styles from "./FilePreview.module.less";
import { chatApi } from "../../api/modules/chat";
import { workspaceApi } from "../../api/modules/workspace";
import ArtifactPreview from "../../components/Workspace/ArtifactPreview";
import { registerBuiltinRenderers } from "../../components/Workspace/store/builtinRenderers";
import { rendererRegistry } from "../../components/Workspace/store/rendererRegistry";
import type { WorkspaceArtifact } from "../../components/Workspace/types";
import type {
  FileCitationLocation,
  WorkspaceRoot,
} from "../../features/files-workspace/types";
import { useAgentStore } from "../../stores/agentStore";
import { mimeFromExtension } from "../../utils/mimeForPreview";
import { documentPreviewKind } from "../../components/Workspace/renderers/documentPreviewLoaders";

registerBuiltinRenderers();

function PreviewFailure({
  content,
  onRetry,
}: {
  content: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [showText, setShowText] = useState(false);
  return (
    <div className={styles.previewError}>
      <div className={styles.previewErrorActions}>
        <span role="alert">
          {t("files.previewFailed", "预览失败，原文件内容保持不变。")}
        </span>
        <button
          type="button"
          className={styles.htmlOpenButton}
          onClick={onRetry}
        >
          {t("common.retry", "重试")}
        </button>
        {!!content && !showText && (
          <button
            type="button"
            className={styles.htmlOpenButton}
            onClick={() => setShowText(true)}
          >
            {t("files.showOriginalText", "查看原始文本")}
          </button>
        )}
      </div>
      {showText && <pre className={styles.textFallback}>{content}</pre>}
    </div>
  );
}

class PreviewBoundary extends Component<
  {
    children: ReactNode;
    content: string;
  },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? (
      <PreviewFailure
        content={this.props.content}
        onRetry={() => this.setState({ failed: false })}
      />
    ) : (
      this.props.children
    );
  }
}

export type PreviewType =
  | "image"
  | "pdf"
  | "markdown"
  | "html"
  | "csv"
  | "rich"
  | "none";

export function getPreviewType(filePath: string): PreviewType {
  const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
  if (
    ["png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "bmp"].includes(
      extension,
    )
  ) {
    return "image";
  }
  if (extension === "pdf") return "pdf";
  const documentKind = documentPreviewKind(extension);
  if (documentKind) return documentKind;
  if (["csv", "tsv"].includes(extension)) return "csv";
  const mimeType = mimeFromExtension(filePath) ?? "application/octet-stream";
  return rendererRegistry.supports(mimeType, extension) ? "rich" : "none";
}

export function isPreviewable(filePath: string): boolean {
  return getPreviewType(filePath) !== "none";
}

export interface FilePreviewProps {
  filePath: string;
  content: string;
  chatId?: string;
  binaryUrl?: string;
  root?: WorkspaceRoot;
  projectDirOverride?: string;
  workspaceBacked?: boolean;
  mimeType?: string;
  size?: number;
  artifact?: WorkspaceArtifact;
  citation?: FileCitationLocation;
  /** Workspace hosts may own artifact patches and protect unsaved buffers. */
  listenForArtifactUpdates?: boolean;
  onOpenWorkspaceFile?: (path: string) => void;
  onOpenFile?: (path: string) => void;
  onMemoryTagClick?: (tag: string) => void;
  onOpenHtmlInBrowser?: () => void;
  showHtmlOpenButton?: boolean;
}

export default function FilePreview({
  filePath,
  content,
  chatId,
  binaryUrl,
  root = "project",
  projectDirOverride,
  workspaceBacked = false,
  mimeType,
  size,
  artifact: artifactProp,
  citation,
  listenForArtifactUpdates = true,
  onOpenWorkspaceFile,
  onOpenFile,
  onMemoryTagClick,
  onOpenHtmlInBrowser,
  showHtmlOpenButton = true,
}: FilePreviewProps) {
  const openWorkspaceFile =
    onOpenWorkspaceFile ??
    (workspaceBacked && !binaryUrl ? onOpenFile : undefined);
  const { t } = useTranslation();
  const selectedAgent = useAgentStore((state) => state.selectedAgent);
  const artifact = useMemo<WorkspaceArtifact>(() => {
    if (artifactProp) {
      const isInlineTextArtifact = artifactProp.textContent !== undefined;
      const inheritsWorkspaceRoot = workspaceBacked || isInlineTextArtifact;
      const generatedBinaryUrl =
        !workspaceBacked && !isInlineTextArtifact && artifactProp.workspacePath
          ? chatApi.filePreviewUrl(artifactProp.workspacePath)
          : undefined;
      return {
        ...artifactProp,
        textContent: artifactProp.textContent ?? content,
        binaryUrl: artifactProp.binaryUrl ?? binaryUrl ?? generatedBinaryUrl,
        chatId: artifactProp.chatId ?? chatId,
        workspaceRoot:
          artifactProp.workspaceRoot ??
          (inheritsWorkspaceRoot ? root : undefined),
        projectDirOverride:
          artifactProp.projectDirOverride ?? projectDirOverride,
      };
    }
    const extension = filePath.includes(".")
      ? filePath.split(".").pop()?.toLowerCase()
      : undefined;
    const resolvedMime =
      mimeType ?? mimeFromExtension(filePath) ?? "application/octet-stream";
    const isMarkdown = ["md", "mdx", "markdown"].includes(
      extension?.toLowerCase() ?? "",
    );
    const needsBinaryUrl =
      !resolvedMime.startsWith("text/") &&
      !/(?:json|javascript|xml|yaml|toml)$/.test(resolvedMime);
    const workspaceBinaryUrl =
      workspaceBacked && needsBinaryUrl
        ? typeof workspaceApi.getFileDownloadUrl === "function"
          ? workspaceApi.getFileDownloadUrl(filePath, root)
          : typeof workspaceApi.getBinaryFileUrl === "function"
          ? workspaceApi.getBinaryFileUrl(filePath)
          : undefined
        : undefined;
    return {
      id: `file-preview:${chatId ?? "local"}:${root}:${filePath}`,
      title: filePath.split("/").pop() || filePath,
      source: workspaceBacked
        ? "link"
        : binaryUrl
        ? "file_upload"
        : "generated",
      mimeType: resolvedMime,
      extension,
      textContent: content,
      binaryUrl: binaryUrl ?? workspaceBinaryUrl,
      workspacePath: workspaceBacked || isMarkdown ? filePath : undefined,
      workspaceRoot: workspaceBacked ? root : undefined,
      chatId,
      projectDirOverride,
      agentId: selectedAgent,
      size,
      meta: {
        ...(content ? { textSample: content.slice(0, 8192) } : {}),
        ...(binaryUrl ? { workspaceReferences: false } : {}),
      },
    };
  }, [
    artifactProp,
    binaryUrl,
    chatId,
    content,
    filePath,
    mimeType,
    projectDirOverride,
    root,
    selectedAgent,
    size,
    workspaceBacked,
  ]);

  const preview = (
    <PreviewBoundary
      key={JSON.stringify([
        artifact.agentId ?? selectedAgent,
        artifact.chatId ?? chatId,
        artifact.projectDirOverride ?? projectDirOverride,
        artifact.workspaceRoot ?? root,
        artifact.workspacePath ?? filePath,
        artifact.id,
      ])}
      content={artifact.textContent ?? content}
    >
      <ArtifactPreview
        artifact={artifact}
        listenForUpdates={listenForArtifactUpdates}
        onMemoryTagClick={onMemoryTagClick}
        hostControls
        citation={citation}
        onOpenArtifact={
          openWorkspaceFile
            ? (target) => {
                if (target.workspacePath)
                  openWorkspaceFile(target.workspacePath);
              }
            : undefined
        }
      />
    </PreviewBoundary>
  );

  if (getPreviewType(filePath) !== "html" || !showHtmlOpenButton)
    return preview;
  return (
    <div className={styles.htmlWrap}>
      <div className={styles.htmlToolbar}>
        <button
          type="button"
          className={styles.htmlOpenButton}
          onClick={() =>
            onOpenHtmlInBrowser
              ? onOpenHtmlInBrowser()
              : openHtmlFile({
                  content: artifact.textContent ?? content,
                  filePath: artifact.workspacePath ?? filePath,
                  chatId: artifact.chatId,
                  projectDirOverride: artifact.projectDirOverride,
                  root: artifact.workspaceRoot ?? root,
                  workspaceBacked,
                  artifact,
                })
          }
        >
          <ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
          {t("files.openHtmlInBrowser")}
        </button>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>{preview}</div>
    </div>
  );
}
