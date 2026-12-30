import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Modal, Pagination, Segmented } from "antd";
import type { ExplorerInput, NumericFilter } from "./tableExplorerData";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChartBar,
  Download,
  Filter,
  Quote,
  Search,
  Table2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useWorkspaceQuotes } from "../../features/files-workspace/workspaceQuotes";
import { useAppMessage } from "../../hooks/useAppMessage";
import { getActiveSenderTextarea } from "./utils";
import {
  chartScale,
  downloadTable,
  numericPredicate,
  readTable,
} from "./tableExplorerData";
import styles from "./TableExplorer.module.less";

export interface TableSource {
  messageId: string;
  agentId: string;
  sessionId: string;
  chatId?: string;
}

const PAGE_SIZE = 50;
type Sort = { column: number; descending: boolean };

export default function TableExplorer({
  source,
  input,
  close,
}: {
  source: TableSource;
  input: ExplorerInput;
  close: () => void;
}) {
  const { t } = useTranslation();
  const { message } = useAppMessage();
  const workspace = useWorkspaceQuotes();
  const canQuote =
    workspace &&
    workspace.scope.agentId === source.agentId &&
    workspace.scope.sessionId === source.sessionId &&
    (!source.chatId || workspace.scope.chatId === source.chatId);

  const { headers, rows, numeric } = useMemo(() => readTable(input), [input]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>();
  const [chart, setChart] = useState(false);
  const [metric, setMetric] = useState<number>();
  const [filter, setFilter] = useState<NumericFilter>();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const viewport = useRef<HTMLDivElement>(null);
  const metrics = useMemo(
    () => headers.map((_, i) => i).filter((i) => numeric[i]),
    [headers, numeric],
  );
  const columnName = (i: number) => headers[i] || "#" + (i + 1);
  const sortedMetric = sort && numeric[sort.column] ? sort.column : undefined;
  const active =
    (!chart ? sortedMetric : undefined) ??
    metric ??
    filter?.column ??
    metrics[0];
  const filterColumn = filter && numeric[filter.column];
  const predicate = useMemo(
    () =>
      filter && filterColumn
        ? numericPredicate(filter, filterColumn.unit)
        : undefined,
    [filter, filterColumn],
  );
  const filtered = useMemo(() => {
    if (predicate === null) return [];
    const needle = query.trim().toLowerCase();
    const ids = rows
      .map((_, id) => id)
      .filter(
        (id) =>
          (!filterColumn || !predicate || predicate(filterColumn.values[id])) &&
          (!needle ||
            rows[id].some((cell) => cell.toLowerCase().includes(needle))),
      );
    if (!sort) return ids;
    const { column, descending } = sort;
    const values = numeric[column]?.values;
    const collator = new Intl.Collator(undefined, { numeric: true });
    return ids.sort((a, b) => {
      if (!values) {
        const order = collator.compare(rows[a][column], rows[b][column]);
        return descending ? -order : order;
      }
      const left = values[a];
      const right = values[b];
      if (left === null || right === null) {
        // Missing readings stay at the bottom in either direction.
        return Number(left === null) - Number(right === null);
      }
      return descending ? right - left : left - right;
    });
  }, [rows, numeric, query, sort, predicate, filterColumn]);
  // Both actions honor the current filter. Never attach hidden rows to a draft.
  const chosen = useMemo(
    () => filtered.filter((id) => selected.has(id)),
    [filtered, selected],
  );
  const hidden = selected.size - chosen.length;
  const values = chart && numeric[active]?.values;
  const scale = useMemo(
    () => values && chartScale(values, filtered),
    [values, filtered],
  );
  const label = numeric.findIndex((column) => !column);
  const labelFor = (index: number) =>
    label >= 0 ? label : index === 0 ? 1 : 0;
  const columns = values
    ? [labelFor(active), active]
    : headers.map((_, i) => i);
  const start = (page - 1) * PAGE_SIZE;
  const target = selected.size ? chosen : filtered;

  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [page, filtered, values]);

  function changeFilter(next?: NumericFilter) {
    setFilter(next);
    setPage(1);
  }

  function viewMetric(i?: number) {
    setChart(i !== undefined);
    if (i === undefined) return;
    setMetric(i);
    if (sort && sort.column !== i && sort.column !== labelFor(i)) {
      setSort(undefined);
      setPage(1);
    }
  }

  function data() {
    return [headers, ...target.map((id) => rows[id])];
  }

  function quote() {
    if (!canQuote || !chosen.length) return;
    const text = data()
      .map((row) => row.join("\t"))
      .join("\n");
    if (!workspace.addAnswer(source.messageId, text)) {
      message.warning(t("chat.answerQuote.limit"));
      return;
    }
    close();
    getActiveSenderTextarea()?.focus();
  }

  return (
    <Modal
      open
      centered
      width={1080}
      onCancel={close}
      footer={null}
      title={t("chat.tableExplorer.open")}
    >
      <div className={styles.toolbar}>
        <Input
          type="search"
          prefix={<Search size={15} aria-hidden />}
          allowClear
          aria-label={t("common.search")}
          placeholder={t("common.search")}
          className={styles.search}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        {!!metrics.length && (
          <Segmented
            value={values ? "chart" : "table"}
            onChange={(value) =>
              viewMetric(value === "chart" ? active : undefined)
            }
            options={[
              {
                value: "table",
                label: t("chat.tableExplorer.table"),
                icon: <Table2 size={15} aria-hidden />,
              },
              {
                value: "chart",
                label: t("chat.tableExplorer.chart"),
                icon: <ChartBar size={15} aria-hidden />,
              },
            ]}
          />
        )}
        {values && metrics.length > 1 && (
          <select
            aria-label={t("chat.tableExplorer.view")}
            value={active}
            onChange={(e) => viewMetric(Number(e.target.value))}
          >
            {metrics.map((i) => (
              <option value={i} key={i}>
                {columnName(i)}
              </option>
            ))}
          </select>
        )}
        {!!metrics.length && (
          <Button
            icon={<Filter size={15} aria-hidden />}
            aria-expanded={!!filter}
            type={filter ? "primary" : "default"}
            onClick={() =>
              changeFilter(
                filter
                  ? undefined
                  : { column: active, operator: "gt", text: "" },
              )
            }
          >
            {t("chat.tableExplorer.filter")}
          </Button>
        )}
        <span role="status">
          {filtered.length} / {rows.length}
        </span>
      </div>
      {filter && filterColumn && (
        <div className={styles.condition}>
          <select
            aria-label={t("chat.tableExplorer.column")}
            value={filter.column}
            onChange={(e) =>
              changeFilter({
                ...filter,
                column: Number(e.target.value),
                text: "",
              })
            }
          >
            {metrics.map((i) => (
              <option value={i} key={i}>
                {columnName(i)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("chat.tableExplorer.operator")}
            value={filter.operator}
            onChange={(e) =>
              changeFilter({
                ...filter,
                operator: e.target.value as NumericFilter["operator"],
              })
            }
          >
            <option value="gt">&gt;</option>
            <option value="gte">≥</option>
            <option value="lt">&lt;</option>
            <option value="lte">≤</option>
            <option value="abs">{t("chat.tableExplorer.absGreater")}</option>
            <option value="missing">{t("chat.tableExplorer.missing")}</option>
          </select>
          {filter.operator !== "missing" && (
            <Input
              className={styles.limit}
              value={filter.text}
              placeholder={t("chat.tableExplorer.threshold")}
              aria-label={t("chat.tableExplorer.threshold")}
              inputMode="decimal"
              status={predicate === null ? "error" : undefined}
              aria-invalid={predicate === null}
              suffix={filterColumn.unit}
              onChange={(e) =>
                changeFilter({ ...filter, text: e.target.value })
              }
            />
          )}
          <Button type="link" onClick={() => changeFilter()}>
            {t("common.clear")}
          </Button>
        </div>
      )}
      <div ref={viewport} className={styles.viewport}>
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label={t("chat.tableExplorer.selectAll")}
                  disabled={!filtered.length}
                  checked={
                    !!filtered.length && chosen.length === filtered.length
                  }
                  ref={(node) => {
                    if (node)
                      node.indeterminate =
                        chosen.length > 0 && chosen.length < filtered.length;
                  }}
                  onChange={(e) => {
                    const next = new Set(selected);
                    for (const id of filtered) {
                      if (e.target.checked) next.add(id);
                      else next.delete(id);
                    }
                    setSelected(next);
                  }}
                />
              </th>
              {columns.map((i) => {
                const sorted = sort?.column === i;
                const Icon = sorted
                  ? sort.descending
                    ? ArrowDown
                    : ArrowUp
                  : ArrowUpDown;
                return (
                  <th
                    key={i}
                    scope="col"
                    aria-sort={
                      sorted
                        ? sort.descending
                          ? "descending"
                          : "ascending"
                        : "none"
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSort(
                          sorted && sort.descending
                            ? undefined
                            : { column: i, descending: sorted },
                        );
                        setPage(1);
                      }}
                    >
                      {columnName(i)}
                      <Icon size={14} aria-hidden />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(start, start + PAGE_SIZE).map((id) => (
              <tr key={id} aria-selected={selected.has(id)}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={rows[id][columns[0]] || "#" + (id + 1)}
                    checked={selected.has(id)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(id);
                      else next.delete(id);
                      setSelected(next);
                    }}
                  />
                </td>
                {columns.map((i) => (
                  <td
                    key={i}
                    className={
                      values && active === i ? styles.metric : undefined
                    }
                  >
                    {active === i && scale && values ? (
                      <div className={styles.chart}>
                        {values[id] === null ? (
                          <span />
                        ) : (
                          <div className={styles.track} aria-hidden>
                            <span className={styles.origin} style={scale(0)} />
                            <div
                              className={styles.bar}
                              data-negative={values[id] < 0}
                              style={scale(values[id])}
                            />
                          </div>
                        )}
                        {rows[id][i] || "—"}
                      </div>
                    ) : (
                      rows[id][i]
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <div className={styles.empty} role="status">
            {predicate === null
              ? t("chat.tableExplorer.invalidThreshold")
              : t("chat.search.noResults")}
          </div>
        )}
      </div>
      <div className={styles.footer}>
        {hidden > 0 && (
          <div className={styles.hidden}>
            {t("chat.tableExplorer.hidden", { count: hidden })}
            <Button
              type="link"
              size="small"
              onClick={() => setSelected(new Set())}
            >
              {t("chat.tableExplorer.clearSelection")}
            </Button>
          </div>
        )}
        <Pagination
          current={page}
          pageSize={PAGE_SIZE}
          total={filtered.length}
          hideOnSinglePage
          size="small"
          showSizeChanger={false}
          onChange={setPage}
        />
        <Button
          icon={<Download size={15} />}
          disabled={!target.length}
          onClick={() => {
            try {
              downloadTable(data());
            } catch {
              message.error(t("workspace.downloadFailed"));
            }
          }}
        >
          {t("chat.tableExplorer.export")} ({target.length})
        </Button>
        {canQuote && (
          <Button
            type="primary"
            icon={<Quote size={15} />}
            disabled={!chosen.length}
            onClick={quote}
          >
            {t("chat.tableExplorer.quote")} ({chosen.length})
          </Button>
        )}
      </div>
    </Modal>
  );
}
