import type { ReactNode } from "react";
import {
  AreaChart,
  BarChart,
  LineChart,
  ScrollableTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ThemeProvider,
} from "@openuidev/react-ui";
import { z } from "zod/v4";
import { getHost } from "./host";
import { PanelBoundary } from "./TaskLayout";
import { useOpenUIStyles } from "./styles";
import { useOpenUITheme } from "./theme";

const table = z.object({
  kind: z.literal("table"),
  headers: z.array(z.string()).min(1),
  rows: z
    .array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])))
    .min(1),
  compact: z.boolean().optional(),
});
const chart = z.object({
  kind: z.literal("chart"),
  chartType: z.string(),
  title: z.string(),
  categories: z.array(z.string()).min(1),
  series: z
    .array(z.object({ name: z.string(), values: z.array(z.number()) }))
    .min(1),
  height: z.number().min(80).max(4096),
  showLegend: z.boolean(),
  stacked: z.boolean().optional(),
});
const dataSchema = z.discriminatedUnion("kind", [table, chart]);
export interface DataViewProps {
  view: z.infer<typeof dataSchema>;
  fallback: ReactNode;
}

function renderTable({ headers, rows, compact }: z.infer<typeof table>) {
  if (rows.some((row) => row.length !== headers.length)) return null;
  return (
    <ScrollableTable
      className={compact ? "openui-data-table-compact" : undefined}
    >
      <TableHeader>
        <TableRow>
          {headers.map((name, i) => (
            <TableHead key={i} scope="col">
              {name}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, i) => (
          <TableRow key={i}>
            {row.map((cell, j) => (
              <TableCell key={j}>{String(cell ?? "")}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </ScrollableTable>
  );
}

// OpenUI 0.18 fixes tooltip precision at three decimal places, then truncates
// compact values to tenths. The public chart components expose no formatter.
function tooltipValue(value: number) {
  let magnitude = Math.abs(value);
  if (magnitude < 100_000)
    return (Math.sign(value) * Math.round(magnitude * 1000)) / 1000;
  let unit = 1;
  while (magnitude >= 1000 && unit < 1e12) {
    magnitude /= 1000;
    unit *= 1000;
  }
  return Math.sign(value) * (Math.floor(magnitude * 10) / 10) * unit;
}

function readableScale(series: z.infer<typeof chart>["series"]) {
  const seen = new Map<number, number>();
  let tickLimit = Infinity;
  for (const { values } of series) {
    let peak = 0;
    for (const value of values) {
      const magnitude = Math.abs(value);
      peak = Math.max(peak, magnitude);
      // Keep ordinary rounded tooltips, but preserve exact measurements if
      // rounding erases a nonzero, loses over 1%, or makes distinct points tie.
      const shown = tooltipValue(value);
      const previous = seen.get(shown);
      if (
        !Number.isFinite(magnitude * series.length * 100) ||
        Math.abs(shown - value) > magnitude * 0.01 ||
        (previous !== undefined &&
          Math.abs(previous - value) > Number.EPSILON * magnitude)
      )
        return null;
      seen.set(shown, value);
    }
    // A single series can be isolated from the legend. Even then two-decimal
    // Y labels must stay distinct. OpenUI's minimum tick count is two.
    if (peak) tickLimit = Math.min(tickLimit, Math.floor(peak * 100));
  }
  return tickLimit < 2 ? null : tickLimit;
}

function renderChart(view: z.infer<typeof chart>) {
  const {
    series,
    categories,
    chartType,
    height,
    showLegend,
    stacked = false,
  } = view;
  const names = new Set(series.map((s) => s.name));
  // OpenUI uses names as object keys and distinct labels as its X domain.
  // If either would collapse data, preserve the caller's original rendering.
  if (
    !["line", "area", "bar"].includes(chartType) ||
    (chartType === "line" && stacked) ||
    names.size !== series.length ||
    new Set(categories).size !== categories.length ||
    series.some(
      ({ name, values }) =>
        !name.trim() ||
        name in Object.prototype ||
        name === "prototype" ||
        values.length !== categories.length,
    )
  )
    return null;
  const tickLimit = readableScale(series);
  if (tickLimit === null) return null;
  let categoryKey = "category";
  while (names.has(categoryKey)) categoryKey = "_" + categoryKey;
  const data = categories.map((category, i) => ({
    [categoryKey]: category,
    ...Object.fromEntries(series.map((s) => [s.name, s.values[i]])),
  }));
  const props = {
    data,
    categoryKey,
    height,
    legend: showLegend,
    condensed: true,
    yTickCount: tickLimit < height / 40 ? tickLimit : undefined,
  };
  // Object.keys reorders integer labels, which would change stacking and color order.
  const keys = Object.keys(data[0]).filter((key) => key !== categoryKey);
  if (series.some((s, i) => s.name !== keys[i])) return null;
  // OpenUI retains hidden names even after a data swap. Preserve the user's
  // filters for new measurements only while the same legend can undo them.
  const key = JSON.stringify([showLegend, keys]);
  if (chartType === "bar")
    return (
      <BarChart
        key={key}
        {...props}
        variant={stacked ? "stacked" : "grouped"}
      />
    );
  if (chartType === "area")
    return (
      <AreaChart
        key={key}
        {...props}
        variant="linear"
        stacked={stacked}
        crosshair
      />
    );
  return (
    <LineChart
      key={key}
      {...props}
      variant="linear"
      crosshair
      showDots={data.length === 1}
    />
  );
}

function Surface({
  view,
  children,
}: {
  view: DataViewProps["view"];
  children: ReactNode;
}) {
  const mode = getHost().host.useTheme();
  const themes = useOpenUITheme();
  useOpenUIStyles();
  return (
    <div
      className="qwenpaw-openui"
      data-openui-view={view.kind}
      style={{ margin: 0 }}
    >
      <ThemeProvider
        mode={mode}
        {...themes}
        cssSelector=".qwenpaw-openui[data-openui-view]"
      >
        {view.kind === "chart" && view.title && (
          <div
            style={{ fontSize: 13, fontWeight: 600, overflowWrap: "anywhere" }}
          >
            {view.title}
          </div>
        )}
        {children}
      </ThemeProvider>
    </div>
  );
}

// Read-only host results stay typed data, never interpolated OpenUI programs.
export function DataView({ view, fallback }: DataViewProps) {
  const parsed = dataSchema.safeParse(view);
  if (!parsed.success) return fallback;
  const data = parsed.data;
  const content = data.kind === "table" ? renderTable(data) : renderChart(data);
  if (!content) return fallback;
  return (
    <PanelBoundary fallback={fallback} resetKey={view}>
      <Surface view={data}>{content}</Surface>
    </PanelBoundary>
  );
}
