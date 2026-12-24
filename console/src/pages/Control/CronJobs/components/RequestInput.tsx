import { useEffect, useRef, useState } from "react";
import { Button, Input } from "@agentscope-ai/design";
import { useTranslation } from "react-i18next";
import { taskText } from "./taskText";
import styles from "../index.module.less";

const wrapText = (text: string) =>
  JSON.stringify(
    [{ content: [{ text, type: "text" }], role: "user" }],
    null,
    2,
  );

function readText(value: string): string | null {
  if (!value) return "";
  try {
    return taskText(JSON.parse(value));
  } catch {
    return null;
  }
}

interface RequestInputProps {
  compact?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  id?: string;
}

export function RequestInput({
  value = "",
  onChange,
  id,
  compact,
}: RequestInputProps) {
  const { t } = useTranslation();
  const [jsonMode, setJsonMode] = useState(() => readText(value) === null);
  const [text, setText] = useState(() => readText(value) ?? "");
  const [jsonDraft, setJsonDraft] = useState(value);
  const lastValue = useRef(value);

  // Form resets, task edits and templates can replace the input externally.
  useEffect(() => {
    if (value === lastValue.current) return;
    lastValue.current = value;
    const plainText = readText(value);
    setText(plainText ?? "");
    setJsonDraft(value);
    setJsonMode(plainText === null);
  }, [value]);

  const emit = (next: string) => {
    lastValue.current = next;
    onChange?.(next);
  };

  const toggleMode = () => {
    if (jsonMode) {
      const plainText = readText(jsonDraft);
      // Keep advanced or unfinished JSON as a draft when returning to text.
      const nextText = plainText ?? text;
      setText(nextText);
      emit(nextText.trim() ? wrapText(nextText) : "");
    } else {
      const nextJson =
        jsonDraft || wrapText(text || t("cronJobs.requestTextExample"));
      setJsonDraft(nextJson);
      emit(nextJson);
    }
    setJsonMode(!jsonMode);
  };

  const height = compact && !jsonMode ? 96 : 160;
  return (
    <div>
      <Input.TextArea
        id={id}
        rows={6}
        value={jsonMode ? jsonDraft : text}
        placeholder={t("cronJobs.requestTextPlaceholder")}
        style={{
          height,
          minHeight: height,
          maxHeight: height,
          resize: "none",
          overflowY: "auto",
          fontSize: 14,
          ...(jsonMode ? { fontFamily: "monospace" } : {}),
        }}
        onChange={(event) => {
          const next = event.target.value;
          if (jsonMode) {
            setJsonDraft(next);
            emit(next);
          } else {
            setText(next);
            const wrapped = next.trim() ? wrapText(next) : "";
            setJsonDraft(wrapped);
            emit(wrapped);
          }
        }}
      />
      {(!compact || jsonMode) && (
        <div className={styles.requestInputMode}>
          <Button type="link" size="small" onClick={toggleMode}>
            {t(jsonMode ? "cronJobs.textMode" : "cronJobs.jsonMode")}
          </Button>
        </div>
      )}
    </div>
  );
}
