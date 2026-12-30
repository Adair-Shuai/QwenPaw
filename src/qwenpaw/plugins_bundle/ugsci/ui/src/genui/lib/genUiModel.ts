/** Shared GenUI view-model helpers used by the live tree and HTML export. */

export const FORM_FIELD_KINDS = [
  "Input",
  "NumberInput",
  "Select",
  "Textarea",
  "Switch",
  "Slider",
  "FileInput",
] as const;

export const ACTION_BUTTON_KINDS = new Set([
  "Button",
  "InteractiveButton",
  "ToggleButton",
  "LinkButton",
]);

export function asText(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

export function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asBool(value: unknown): boolean {
  return Boolean(value);
}

export function fieldName(node: {
  nodeId?: string;
  props?: Record<string, unknown>;
}): string {
  const props = node.props || {};
  const explicit = asText(props.name);
  if (explicit) return explicit;
  const label = asText(props.label);
  const coefficient = label.match(/^\s*([a-e])(?:\b|\s|（|\()/i);
  return coefficient
    ? coefficient[1].toLowerCase()
    : label || asText(node.nodeId);
}

export function isFieldKind(kind: string): boolean {
  return (FORM_FIELD_KINDS as readonly string[]).includes(kind);
}

export function clampHeadingLevel(value: unknown): 1 | 2 | 3 | 4 {
  return Math.min(Math.max(asNumber(value) || 2, 1), 4) as 1 | 2 | 3 | 4;
}

export function clampColumns(
  value: unknown,
  fallback: number,
  max = 6,
): number {
  const parsed = asNumber(value);
  return Math.min(Math.max(parsed > 0 ? parsed : fallback, 1), max);
}

export function aspectRatioCss(ratio: unknown): string {
  const text = asText(ratio) || "16:9";
  const parts = text.split(":");
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  return width > 0 && height > 0 ? `${width} / ${height}` : "16 / 9";
}

export function isHttpUrl(value: unknown): boolean {
  return /^https?:\/\//i.test(asText(value).trim());
}

export function layoutBoxStyle(
  kind: string,
  props: Record<string, unknown>,
): Record<string, string> {
  const style: Record<string, string> = {};
  const gap = `${asNumber(props.gap) || 12}px`;
  if (kind === "Stack") {
    style.display = "flex";
    style.flexDirection = "column";
    style.gap = gap;
    if (props.padding != null) style.padding = `${asNumber(props.padding)}px`;
  } else if (kind === "Row") {
    style.display = "flex";
    style.flexDirection = "row";
    style.gap = gap;
    if (props.align) style.alignItems = asText(props.align);
    if (props.justify) style.justifyContent = asText(props.justify);
  } else if (
    kind === "Grid" ||
    kind === "FeatureGrid" ||
    kind === "KpiBoard" ||
    kind === "ImageGallery"
  ) {
    const fallback =
      kind === "KpiBoard"
        ? 3
        : kind === "FeatureGrid"
        ? 2
        : kind === "ImageGallery"
        ? 3
        : 2;
    const max = kind === "FeatureGrid" ? 4 : 6;
    style.display = "grid";
    style.gridTemplateColumns = `repeat(${clampColumns(
      props.columns,
      fallback,
      max,
    )}, minmax(0, 1fr))`;
    style.gap = kind === "ImageGallery" ? `${asNumber(props.gap) || 8}px` : gap;
  } else if (kind === "ScrollArea") {
    style.maxHeight = `${asNumber(props.maxHeight) || 300}px`;
    style.overflowY = "auto";
    if (props.padding != null) style.padding = `${asNumber(props.padding)}px`;
  } else if (kind === "AspectBox") {
    style.aspectRatio = aspectRatioCss(props.ratio);
    style.overflow = "hidden";
    style.borderRadius = "8px";
    style.display = "flex";
    style.justifyContent = "center";
    style.alignItems = "center";
  } else if (kind === "Spacer") {
    style.height = `${asNumber(props.size) || 16}px`;
  }
  return style;
}

export type ChartSeries = { name: string; values: number[] };

export type ChartModel = {
  title: string;
  chartType: string;
  categories: string[];
  series: ChartSeries[];
  height: number;
  showLegend: boolean;
  stacked: boolean;
  empty: boolean;
  incomplete: boolean;
};

export function resolveChartModel(
  props: Record<string, unknown>,
  values?: Record<string, unknown> | null,
): ChartModel {
  function text(value: unknown): string {
    return typeof value === "string"
      ? value
      : value == null
      ? ""
      : String(value);
  }
  function number(value: unknown): number {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  }
  function array(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
  }
  const generator =
    props.generator && typeof props.generator === "object"
      ? (props.generator as Record<string, unknown>)
      : {};
  const coefficientNames = array(generator.coefficients)
    .map(text)
    .filter(Boolean);
  const canGenerate =
    text(generator.type) === "polynomial" || coefficientNames.length > 0;
  let categories = array(props.categories).map(text);
  let seriesRaw = array(props.series);
  if (canGenerate && values) {
    const names =
      coefficientNames.length > 0
        ? coefficientNames
        : ["a", "b", "c", "d", "e"];
    const xMin = typeof generator.xMin === "number" ? generator.xMin : -3;
    const xMax = typeof generator.xMax === "number" ? generator.xMax : 3;
    const samples = Math.min(
      Math.max(number(generator.samples) || 61, 10),
      400,
    );
    const xs = Array.from(
      { length: samples },
      (_, index) => xMin + ((xMax - xMin) * index) / Math.max(samples - 1, 1),
    );
    const coefficients = names.map((name) => number(values[name]));
    categories = xs.map((x) => Number(x.toFixed(2)).toString());
    seriesRaw = [
      {
        name: text(generator.label) || "f(x)",
        values: xs.map((x) =>
          coefficients.reduce(
            (sum, coefficient, index) =>
              sum + coefficient * Math.pow(x, coefficients.length - index - 1),
            0,
          ),
        ),
      },
    ];
  }
  const series = seriesRaw.map((item, index) => {
    const row =
      item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      name: text(row.name) || `Series ${index + 1}`,
      // Unknown measurements must never acquire a zero bar or a line point.
      values: array(row.values).map((value) =>
        typeof value === "number" || (typeof value === "string" && value.trim())
          ? Number(value)
          : NaN,
      ),
    };
  });
  return {
    title: text(props.title),
    chartType: text(props.chart) || "line",
    categories,
    series,
    height: Math.max(80, number(props.height) || 200),
    showLegend: props.showLegend !== false,
    stacked: props.stacked === true,
    empty: categories.length === 0 || series.length === 0,
    incomplete: series.some(
      (item) =>
        item.values.length !== categories.length ||
        !item.values.every(Number.isFinite),
    ),
  };
}

// Serialized into exported HTML. Keep all dependencies inside this function.
export function paintChartElement(
  target: HTMLElement,
  model: ChartModel,
  width = 640,
): void {
  const colors = [
    "#1677ff",
    "#52c41a",
    "#faad14",
    "#ff4d4f",
    "#722ed1",
    "#13c2c2",
    "#eb2f96",
  ];
  const { title, categories, series, height, chartType } = model;
  target.replaceChildren();
  if (title) {
    const heading = document.createElement("div");
    heading.className = "chart-title";
    heading.style.cssText = "font-weight:600;margin-bottom:4px";
    heading.textContent = title;
    target.appendChild(heading);
  }
  if (model.empty) {
    const empty = document.createElement("div");
    empty.className = "muted";
    empty.textContent = "暂无图表数据";
    target.appendChild(empty);
    return;
  }

  const pie = chartType === "pie";
  const bars = chartType === "bar";
  const area = chartType === "area";
  if (
    model.incomplete ||
    (pie &&
      (series.length !== 1 ||
        series[0].values.some((v) => v < 0) ||
        !series[0].values.some((v) => v > 0)))
  ) {
    // Preserve every supplied measurement if there is no faithful plot.
    const table = document.createElement("table");
    table.createCaption().textContent = model.incomplete
      ? "数据不完整，缺失值以 — 表示"
      : "饼图需要一组总和大于 0 的非负数据";
    const head = table.createTHead().insertRow();
    for (const label of ["分类", ...series.map((item) => item.name)]) {
      const th = document.createElement("th");
      th.textContent = label;
      head.appendChild(th);
    }
    const body = table.createTBody();
    const count = series.reduce(
      (n, item) => Math.max(n, item.values.length),
      categories.length,
    );
    for (let i = 0; i < count; i++) {
      const row = body.insertRow();
      row.insertCell().textContent = categories[i] ?? "—";
      for (const item of series) {
        const v = item.values[i];
        row.insertCell().textContent = Number.isFinite(v) ? String(v) : "—";
      }
    }
    target.appendChild(table);
    return;
  }

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.style.cssText = "display:block;margin:auto;width:100%;height:auto";
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", title || "Chart");
  function mark(name: string, attrs: Record<string, string | number>) {
    const el = document.createElementNS(svg.namespaceURI, name);
    for (const [key, value] of Object.entries(attrs))
      el.setAttribute(key, String(value));
    svg.appendChild(el);
    return el;
  }
  const color = (i: number) => colors[i % colors.length];
  function describe(el: Element, i: number, si: number) {
    const tip = document.createElementNS(svg.namespaceURI, "title");
    const name = model.showLegend ? series[si].name + " " : "";
    tip.textContent = categories[i] + " · " + name + series[si].values[i];
    el.appendChild(tip);
  }
  // Keep sums and signed ranges finite even at the limits of Number.
  let peak = 0;
  for (const item of series)
    for (const v of item.values) peak = Math.max(peak, Math.abs(v));
  const divisor = pie || !Number.isFinite(peak * 2 * series.length) ? peak : 1;
  if (pie) {
    const values = series[0].values.map((value) => value / divisor);
    const total = values.reduce((sum, value) => sum + value, 0);
    const cx = width / 2;
    const cy = height / 2;
    const r = Math.min(cx, cy) - 20;
    let angle = -Math.PI / 2;
    values.forEach((value, index) => {
      if (!value) return;
      if (value === total) {
        describe(mark("circle", { cx, cy, r, fill: color(index) }), index, 0);
        return;
      }
      const sweep = (value / total) * Math.PI * 2;
      const point = (a: number) =>
        `${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}`;
      const slice = mark("path", {
        d: `M ${cx} ${cy} L ${point(angle)} A ${r} ${r} 0 ${
          sweep > Math.PI ? 1 : 0
        } 1 ${point(angle + sweep)} Z`,
        fill: color(index),
      });
      describe(slice, index, 0);
      angle += sweep;
    });
  } else {
    const stacked = model.stacked && (bars || area);
    const positive = categories.map(() => 0);
    const negative = categories.map(() => 0);
    let max = 0;
    let min = 0;
    const layers = series.map(({ values }) =>
      values.map((value, index) => {
        const totals = bars && value < 0 ? negative : positive;
        const base = stacked ? totals[index] : 0;
        const top = base + value / divisor;
        totals[index] = top;
        max = Math.max(max, top);
        min = Math.min(min, top);
        return { base, top };
      }),
    );
    const tick = (v: number) => {
      const label = (v * divisor).toPrecision(3);
      return label.includes("e") ? label : String(Number(label));
    };
    const left = Math.max(
      30,
      6 * Math.max(tick(max).length, tick(min).length) + 6,
    );
    const plotWidth = width - left - 20;
    const step = plotWidth / categories.length;
    const y = (v: number) =>
      height - 20 - ((v - min) / (max - min || 1)) * (height - 40);
    const x = (i: number) =>
      bars || categories.length === 1
        ? left + (i + 0.5) * step
        : left + (i * plotWidth) / (categories.length - 1);
    const grid = (value: number) => {
      const gridY = y(value);
      mark("line", {
        x1: left,
        x2: width - 20,
        y1: gridY,
        y2: gridY,
        stroke:
          value === 0
            ? "#9ca3af"
            : "var(--ant-color-border-secondary, #e5e7eb)",
      });
      mark("text", {
        x: left - 5,
        y: gridY + 3,
        "font-size": 10,
        "text-anchor": "end",
        fill: "currentColor",
      }).textContent = tick(value);
    };
    const intervals = Math.min(4, Math.floor((height - 40) / 18));
    for (let i = 0; i <= intervals; i++) {
      const value = min + (max - min) * (i / intervals);
      if (Math.abs(y(value) - y(0)) >= 14) grid(value);
    }
    grid(0);
    const every = Math.max(1, Math.ceil(categories.length / 8));
    categories.forEach((label, i) => {
      if (i % every && i !== categories.length - 1) return;
      mark("text", {
        x: x(i),
        y: height - 6,
        "font-size": 10,
        "text-anchor": "middle",
        fill: "currentColor",
      }).textContent = label.length > 6 ? label.slice(0, 6) + "…" : label;
    });
    layers.forEach((points, si) => {
      if (bars) {
        const slot = (step * 0.84) / (stacked ? 1 : layers.length);
        points.forEach(({ top, base }, i) => {
          const bar = mark("rect", {
            x: x(i) - step * 0.42 + (stacked ? 0 : si * slot),
            y: Math.min(y(top), y(base)),
            width: slot * 0.94,
            height: Math.abs(y(base) - y(top)),
            fill: color(si),
            rx: 2,
          });
          describe(bar, i, si);
        });
        return;
      }
      const line = points.map((p, i) => `${x(i)},${y(p.top)}`).join(" ");
      if (area) {
        const floor = points.map((p, i) => `${x(i)},${y(p.base)}`).reverse();
        mark("polygon", {
          points: line + " " + floor.join(" "),
          fill: color(si),
          opacity: 0.15,
        });
      }
      mark("polyline", {
        points: line,
        fill: "none",
        stroke: color(si),
        "stroke-width": 2,
      });
      points.forEach(({ top }, i) => {
        const point = mark("circle", {
          cx: x(i),
          cy: y(top),
          r: points.length === 1 ? 3 : 5,
          fill: points.length === 1 ? color(si) : "transparent",
        });
        describe(point, i, si);
      });
    });
  }
  target.appendChild(svg);
  if (model.showLegend) {
    const legend = document.createElement("div");
    legend.className = "legend";
    legend.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;font-size:12px";
    const labels = pie
      ? categories.map(
          (c, i) => `${c || "#" + (i + 1)}: ${series[0].values[i]}`,
        )
      : series.map((item) => item.name);
    labels.forEach((label, i) => {
      const entry = document.createElement("span");
      const dot = document.createElement("i");
      dot.style.cssText =
        "display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px";
      dot.style.background = color(i);
      entry.append(dot, document.createTextNode(label));
      legend.appendChild(entry);
    });
    target.appendChild(legend);
  }
}

export type ResolvedGenUiIcon =
  | { kind: "svg"; paths: string[] }
  | { kind: "emoji"; text: string }
  | { kind: "empty" };

const GENUI_ICON_PATHS: Record<string, string[]> = {
  check: ["M20 6 9 17l-5-5"],
  warning: [
    "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z",
    "M12 9v4",
    "M12 17h.01",
  ],
  info: [
    "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z",
    "M12 16v-4",
    "M12 8h.01",
  ],
  error: [
    "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z",
    "M15 9l-6 6",
    "M9 9l6 6",
  ],
  chart: ["M3 3v18h18", "M7 16V8", "M12 16v-5", "M17 16V4"],
  image: [
    "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
    "M8 14l2.5-3 2.5 3 3.5-4.5L20 16",
  ],
};

const GENUI_ICON_ALIASES: Record<string, string> = {
  check: "check",
  success: "check",
  "check-circle": "check",
  warning: "warning",
  alert: "warning",
  "alert-triangle": "warning",
  info: "info",
  information: "info",
  "info-circle": "info",
  error: "error",
  "x-circle": "error",
  "close-circle": "error",
  chart: "chart",
  "bar-chart": "chart",
  "bar-chart-2": "chart",
  image: "image",
  photo: "image",
  picture: "image",
};

export function resolveGenUiIcon(name: unknown): ResolvedGenUiIcon {
  const raw = asText(name).trim();
  if (!raw) return { kind: "empty" };
  const key = raw.toLowerCase().replace(/\s+/g, "-");
  const canonical = GENUI_ICON_ALIASES[key];
  if (canonical) return { kind: "svg", paths: GENUI_ICON_PATHS[canonical] };
  // Lucide-style identifiers are not a font. Unknown names stay decorative-empty.
  if (/^[\w.-]+$/.test(raw)) return { kind: "empty" };
  return raw.length <= 8
    ? { kind: "emoji", text: raw.slice(0, 8) }
    : { kind: "empty" };
}

export function paintGenUiIcon(
  target: HTMLElement,
  name: unknown,
  options: { size?: number; color?: string } = {},
): void {
  const icon = resolveGenUiIcon(name);
  const size = options.size && options.size > 0 ? options.size : 16;
  target.setAttribute("aria-hidden", "true");
  target.replaceChildren();
  if (icon.kind === "emoji") {
    target.textContent = icon.text;
    target.style.fontSize = `${size}px`;
    if (options.color) target.style.color = options.color;
    return;
  }
  if (icon.kind === "empty") return;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", options.color || "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("focusable", "false");
  svg.style.display = "block";
  for (const d of icon.paths) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  target.appendChild(svg);
}
