import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { editor } from "monaco-editor";
import { useTranslation } from "react-i18next";
import styles from "./MarkdownTools.module.less";

type Editor = editor.IStandaloneCodeEditor;
function outline(content: string) {
  const entries: { line: number; title: string; depth: number }[] = [];
  let fence = "";
  content.split(/\r?\n/).forEach((line, index) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = "";
      return;
    }
    if (marker) {
      fence = marker;
      return;
    }
    const match = /^ {0,3}(#{1,6})\s+(.+)$/.exec(line);
    if (match)
      entries.push({
        line: index + 1,
        title: match[2].replace(/\s+#+\s*$/, ""),
        depth: match[1].length,
      });
  });
  return entries;
}

interface Props {
  surface: RefObject<HTMLDivElement>;
  editor: RefObject<Editor>;
  content: string;
  editable: boolean;
  preview: boolean;
  split: boolean;
  toggleSplit: () => void;
  canAutoSave: boolean;
  dirty: boolean;
  saving: boolean;
  failed: boolean;
  save: () => Promise<void>;
}

export function MarkdownTools({
  surface,
  editor,
  content,
  editable,
  preview,
  split,
  toggleSplit,
  canAutoSave,
  dirty,
  saving,
  failed,
  save,
}: Props) {
  const { i18n } = useTranslation();
  const zh = i18n?.language?.startsWith("zh");
  const label = (cn: string, en: string) => (zh ? cn : en);
  const [auto, setAuto] = useState(false);
  const [full, setFull] = useState(false);
  const [error, setError] = useState(false);
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    if (!auto || !canAutoSave || !dirty || failed || saving) return;
    const timer = window.setTimeout(() => void latest.current(), 1800);
    return () => window.clearTimeout(timer);
  }, [auto, canAutoSave, dirty, failed, saving, content]);
  useEffect(() => {
    const sync = () =>
      setFull(
        !!surface.current && document.fullscreenElement === surface.current,
      );
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [surface]);
  const headings = useMemo(() => outline(content), [content]);
  const status = saving
    ? label("保存中…", "Saving…")
    : failed && dirty
    ? label("未保存，请手动重试", "Unsaved • retry manually")
    : dirty
    ? label("编辑中", "Editing")
    : label("已保存", "Saved");
  return (
    <div className={styles.tools}>
      {headings.length > 0 && (
        <select
          value=""
          aria-label={label("文档目录", "Outline")}
          onChange={(event) => {
            const index = Number(event.target.value);
            const item = headings[index];
            if (!item) return;
            if (!preview) {
              editor.current?.revealLineInCenter(item.line);
              editor.current?.setPosition({ lineNumber: item.line, column: 1 });
              editor.current?.focus();
            }
            if (preview || split)
              surface.current
                ?.querySelectorAll("[data-md-reader] :is(h1,h2,h3,h4,h5,h6)")
                .item(index)
                ?.scrollIntoView({ block: "start" });
          }}
        >
          <option value="" disabled>
            {label("目录", "Outline")}
          </option>
          {headings.map((h, i) => (
            <option key={h.line} value={i}>
              {"　".repeat(h.depth - 1)}
              {h.title}
            </option>
          ))}
        </select>
      )}
      {editable && (
        <button type="button" aria-pressed={split} onClick={toggleSplit}>
          {label("双栏", "Split")}
        </button>
      )}
      {canAutoSave && (
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
          />
          {label("自动保存", "Autosave")}
        </label>
      )}
      {editable && canAutoSave && <span role="status">{status}</span>}
      {error && (
        <span role="alert">
          {label("当前环境无法全屏", "Fullscreen unavailable")}
        </span>
      )}
      {document.fullscreenEnabled && (
        <button
          type="button"
          onClick={async () => {
            try {
              setError(false);
              if (full) await document.exitFullscreen();
              else await surface.current?.requestFullscreen();
            } catch {
              setError(true);
            }
          }}
        >
          {full
            ? label("退出全屏", "Exit fullscreen")
            : label("全屏", "Fullscreen")}
        </button>
      )}
    </div>
  );
}
