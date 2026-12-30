import React from "react";
import css from "./agent.module.less";
import { useUnoLanguage } from "./text";

// Mirror the inert document blocks in agent_files.py. Never render HTML,
// fetch remote images or turn model output into navigation.
function inline(text: string) {
  return text
    .split(/(\*\*[^*\n]+\*\*|\x60[^\x60\n]+\x60)/)
    .map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
        return <strong key={index}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("\x60") && part.endsWith("\x60") && part.length > 2)
        return <code key={index}>{part.slice(1, -1)}</code>;
      return part;
    });
}

export function Manuscript({ text }: { text: string }) {
  const { say } = useUnoLanguage();
  const blocks: React.ReactNode[] = [];
  let rows: string[][] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      blocks.push(
        <ul key={blocks.length}>
          {bullets.map((s, i) => (
            <li key={i}>{inline(s)}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
    if (rows.length) {
      blocks.push(
        <div
          className={css.sheet}
          key={blocks.length}
          tabIndex={0}
          role="region"
          aria-label={say("交付数据表", "Delivery data")}
        >
          <table>
            <thead>
              <tr>
                {rows[0].map((cell, i) => (
                  <th key={i} scope="col">
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((row, i) => (
                <tr key={i}>
                  {row.map((cell, n) => (
                    <td key={n}>{inline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      rows = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (/^\|.*\|$/.test(line)) {
      const values = line
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim());
      if (values.length <= 16) {
        if (bullets.length) flush();
        if (!values.every((v) => /^:?-{2,}:?$/.test(v))) rows.push(values);
        continue;
      }
    }
    if (/^[-*•] /.test(line)) {
      if (rows.length) flush();
      bullets.push(line.slice(2));
      continue;
    }
    flush();
    if (!line || line === "---" || line === "***") continue;
    const match = /^(#{1,6})\s+(.+)$/.exec(line);
    const Tag = !match ? "p" : match[1].length === 1 ? "h3" : "h4";
    blocks.push(
      <Tag key={blocks.length}>{inline(match ? match[2] : line)}</Tag>,
    );
  }
  flush();
  return <div className={css.body}>{blocks}</div>;
}
