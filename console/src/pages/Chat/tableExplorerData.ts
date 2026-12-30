import type { ComponentProps } from "@ant-design/x-markdown";
import type { QwenPawHostNamespace } from "../../plugins/types/qwenpaw";

export type PluginTable = React.ComponentProps<
  NonNullable<QwenPawHostNamespace["TableExplorerAction"]>
>;
export type ExplorerInput =
  | PluginTable
  | { domNode: ComponentProps["domNode"] };

type Node = NonNullable<ComponentProps["domNode"]["next"]>;

function children(node: Node, name: string) {
  return "children" in node
    ? node.children.filter((child) => "name" in child && child.name === name)
    : [];
}

function plainText(node: Node): string {
  if (node.type === "text") return node.data;
  if (!("name" in node) || node.type !== "tag") return "";
  if (node.name === "br") return "\n";
  if (node.name === "img") return node.attribs.alt || "";
  return node.children.map(plainText).join("");
}

function readRow(row: Node) {
  if (!("children" in row)) return [];
  return row.children
    .filter(
      (cell) => "name" in cell && (cell.name === "td" || cell.name === "th"),
    )
    .map((cell) => plainText(cell).trim());
}

// Compare measurements only within one unit. Explicit gaps can coexist with
// real zeroes, but an arbitrary label or range keeps the whole column textual.
const QUANTITY =
  /^([+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)\s*([%‰°℃℉\p{L}][\p{L}\d²³·/]*|)$/u;
const GAP = /^(?:[-–—]|N\/?A|缺测|暂无|无数据)?$/i;

function quantity(text: string) {
  const parts = QUANTITY.exec(text.replace(/^−/, "-"));
  if (!parts) return null;
  const value = Number(parts[1].replace(/,/g, ""));
  if (
    !Number.isFinite(value) ||
    (value === 0 && /[1-9]/.test(parts[1].split(/[eE]/)[0]))
  )
    return null;
  return { value, unit: parts[2] };
}

function numericValues(rows: string[][], column: number) {
  const values: (number | null)[] = [];
  let unit: string | undefined;
  for (const row of rows) {
    const text = row[column]?.trim();
    if (text === undefined) return null;
    if (GAP.test(text)) {
      values.push(null);
      continue;
    }
    const reading = quantity(text);
    if (!reading || (unit !== undefined && reading.unit !== unit)) return null;
    unit = reading.unit;
    values.push(reading.value);
  }
  return unit === undefined ? null : { values, unit };
}

export type NumericFilter = {
  column: number;
  operator: "gt" | "lt" | "gte" | "lte" | "abs" | "missing";
  text: string;
};

// An invalid threshold must never turn a narrow export into the full table.
export function numericPredicate(filter: NumericFilter, unit: string) {
  if (filter.operator === "missing") return (v: number | null) => v === null;
  if (!filter.text.trim()) return undefined;
  const limit = quantity(filter.text.trim());
  if (!limit || (limit.unit && limit.unit !== unit)) return null;
  const { value } = limit;
  switch (filter.operator) {
    case "abs":
      return value < 0
        ? null
        : (v: number | null) => v !== null && Math.abs(v) > value;
    case "gt":
      return (v: number | null) => v !== null && v > value;
    case "gte":
      return (v: number | null) => v !== null && v >= value;
    case "lt":
      return (v: number | null) => v !== null && v < value;
    case "lte":
      return (v: number | null) => v !== null && v <= value;
  }
}

// The Markdown parser retains the whole tree even when only 32 rows of a
// history table are mounted. Read it only on demand, never scrape live DOM.
function readMarkdown(node: ComponentProps["domNode"]) {
  const heads = children(node, "thead").flatMap((n) => children(n, "tr"));
  const headers = heads.length === 1 ? readRow(heads[0]) : [];
  const rows = children(node, "tbody")
    .flatMap((n) => children(n, "tr"))
    .map(readRow);
  return { headers, rows };
}

export function readTable(input: ExplorerInput) {
  const { headers, rows } =
    "domNode" in input
      ? readMarkdown(input.domNode)
      : {
          headers: input.headers,
          rows: input.rows.map((row) => row.map((cell) => String(cell ?? ""))),
        };
  const numeric = headers.map((_, i) => numericValues(rows, i));
  return { headers, rows, numeric };
}

export function chartScale(values: (number | null)[], ids: number[]) {
  let min = 0;
  let max = 0;
  for (const id of ids) {
    const value = values[id];
    if (value === null) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  // Normalize before subtracting so opposing finite extremes can't overflow.
  const extent = Math.max(-min, max) || 1;
  const range = max / extent - min / extent || 1;
  const zero = (-min / extent / range) * 100;
  return (value: number) => {
    const width = (Math.abs(value) / extent / range) * 100;
    return {
      left: (value < 0 ? zero - width : zero) + "%",
      width: width + "%",
    };
  };
}

function csvField(text: string) {
  // Preserve signed numbers, but prevent spreadsheet formula evaluation of
  // untrusted headers and values even when hidden behind leading whitespace.
  const dangerous =
    /^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(text) &&
    !/^[+-](?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?%?$/i.test(text);
  return '"' + (dangerous ? "'" : "") + text.replace(/"/g, '""') + '"';
}

export function downloadTable(data: string[][]) {
  const csv = data.map((row) => row.map(csvField).join(",")).join("\r\n");
  const link = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  link.href = url;
  link.download = "table.csv";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
