import type { GenUiNode } from "../types/genUi";
import {
  calculationLabel,
  calculationNote,
  calculationTitle,
  calculationValue,
  calculationMetric,
  calculationUnit,
  measurement,
} from "../../derivation/calculationLabels";
import type { CardMetric } from "../../derivation/CalculationCard";

function label(value: unknown) {
  return calculationLabel(calculationNote(String(value ?? "")));
}

function valueText(value: unknown, field: unknown) {
  // User names, formula symbols and identifiers are data, not enum labels.
  if (
    typeof value !== "string" ||
    /^(?:name|well|symbol|unit|equation|.*[ _]id)$/i.test(String(field))
  )
    return value;
  return calculationMetric(value, field);
}

function localizedNode(
  node: GenUiNode,
  headers?: unknown[],
  column?: number,
): GenUiNode {
  const props = { ...node.props };
  let kind = node.kind;
  let children = node.children;
  switch (node.kind) {
    case "Heading":
      props.value =
        Number(props.level) === 2
          ? calculationTitle(props.value)
          : label(props.value);
      break;
    case "Text":
    case "Badge":
    case "ListItem":
      if (typeof props.value === "string")
        props.value = calculationNote(
          measurement(calculationValue(props.value)),
        );
      break;
    case "MetricCard":
    case "Stat": {
      const field = node.kind === "MetricCard" ? "title" : "label";
      props.value = valueText(props.value, props[field]);
      props[field] = label(props[field]);
      if (node.kind === "MetricCard" && !props.delta) {
        props.label = props.title;
        kind = "Stat";
      }
      break;
    }
    case "Alert":
      props.title = label(props.title);
      if (typeof props.message === "string")
        props.message = calculationNote(props.message);
      break;
    case "AccordionItem":
      props.header = label(props.header);
      break;
    case "Slider":
    case "NumberInput":
      props.label = label(props.label || props.name);
      break;
    case "KeyValueList":
      if (Array.isArray(props.items))
        props.items = props.items.map((item) => ({
          ...item,
          key: label(item.key),
          value: calculationUnit(String(item.value ?? "")),
        }));
      break;
    case "Table":
      if (Array.isArray(props.headers)) {
        headers = props.headers;
        const used = new Set<string>();
        props.headers = headers.map((h, i) => {
          const title = label(h);
          const unique = used.has(title) ? `${title}（${i + 1}）` : title;
          used.add(unique);
          return unique;
        });
        props.scrollColumns = headers.length > 2;
      }
      break;
    case "TableCell":
      if (column != null) {
        const header = headers?.[column];
        props.value =
          (header === "单位" || header === "unit") &&
          typeof props.value === "string"
            ? calculationUnit(props.value)
            : valueText(props.value, header);
      }
      break;
    case "Chart":
      props.title = label(props.title);
      if (
        Array.isArray(props.series) &&
        props.series.length === 1 &&
        label(props.series[0]?.name) === props.title
      )
        props.showLegend = false;
      if (Array.isArray(props.series))
        props.series = props.series.map((series) => ({
          ...series,
          name: label(series.name),
        }));
      break;
    case "Grid":
    case "KpiBoard":
      props.columns = Math.min(2, Number(props.columns) || 2);
      break;
  }
  if (children)
    children = children.map((child, index) =>
      localizedNode(child, headers, index),
    );
  return { ...node, kind, props, children };
}

// Localize the display copy only. In particular the original input names,
// action arguments, node IDs and snapshot used by later patches stay intact.
export function calculationDetails(root: GenUiNode): GenUiNode {
  const tree = localizedNode(root);
  if (tree.kind !== "Stack" || !tree.children) return tree;
  const printed = new Map<string, string>();
  const groups: GenUiNode[] = [];
  let heading: unknown;
  for (const child of tree.children) {
    // The surrounding card already owns the title. Keep the method and the
    // complete set of distinct values, even when the engine repeats metrics.
    if (child.kind === "Heading" && Number(child.props?.level) === 2) {
      heading = child.props?.value;
      continue;
    }
    if (heading && child.kind === "Text" && child.props?.value === heading)
      continue;
    if (["Grid", "KpiBoard"].includes(child.kind) && child.children) {
      child.children = child.children.filter((item) => {
        if (item.kind !== "Stat") return true;
        const field = String(item.props?.label);
        const value = String(item.props?.value);
        if (printed.get(field) === value) return false;
        printed.set(field, value);
        return true;
      });
      if (!child.children.length) continue;
    }
    if (child.kind === "KeyValueList" && Array.isArray(child.props?.items)) {
      const items = child.props.items.filter((item) => {
        const shown = printed.get(item.key);
        return !(
          shown &&
          (shown.endsWith(" " + item.value) ||
            (item.value === "%" && shown.endsWith("%")))
        );
      });
      if (!items.length) continue;
      groups.push({
        kind: "Accordion",
        nodeId: child.nodeId + "-units",
        children: [
          {
            kind: "AccordionItem",
            nodeId: child.nodeId + "-unit-list",
            props: { key: "units", header: "单位说明" },
            children: [{ ...child, props: { ...child.props, items } }],
          },
        ],
      });
      continue;
    }
    groups.push(child);
  }
  return { ...tree, children: groups };
}

export function domainPresentation(root: GenUiNode, uiId: string) {
  const rows = root.children || [];
  const heading = rows.find((row) => row.kind === "Heading");
  const title = calculationTitle(
    heading?.props?.value,
    uiId.slice("ui_dom_".length),
  );
  const metrics: CardMetric[] = [];
  const seen = new Set<string>();
  let notice = "";
  let critical = false;
  let pending = false;
  for (const row of rows) {
    if (row.kind === "Alert") {
      critical ||= row.props?.severity === "error";
      const message = calculationNote(String(row.props?.message ?? "")).split(
        " · ",
      )[0];
      if (!notice || row.props?.severity === "error")
        notice = /[\u3400-\u9fff]/.test(message)
          ? message
          : "请展开详情查看计算提示。";
    }
    if (!["KpiBoard", "Grid"].includes(row.kind)) continue;
    for (const item of row.children || []) {
      if (!["MetricCard", "Stat"].includes(item.kind)) continue;
      const key = item.props?.title ?? item.props?.label;
      const name = label(key);
      const value = String(valueText(item.props?.value, key) ?? "—");
      if (value === "待工程复核" || value === "待复核") {
        pending = true;
        continue;
      }
      if (name === "是否通过" && value === "否") {
        critical = true;
        notice = "校核未通过，请检查计算详情。";
      }
      if (seen.has(name) || !/[\u3400-\u9fff]/.test(name) || value.length > 60)
        continue;
      if (
        ["计算公式", "指标定义", "计算方法", "注末状态", "评价状态"].includes(
          name,
        )
      )
        continue;
      seen.add(name);
      metrics.push({ label: name, value });
    }
  }
  const priority = [
    "有效控制库存",
    "账面库存",
    "设计库容",
    "最大库容",
    "工作气量",
    "垫底气量",
    "估算原始气量",
    "估算原始油量",
    "剩余气量",
    "采收率",
    "累计产量",
    "期末产量",
    "推荐方案",
    "推荐模型",
    "数值",
    "是否通过",
  ];
  const rank = (item: CardMetric) => {
    const position = priority.indexOf(item.label);
    return position === -1 ? priority.length : position;
  };
  metrics.sort((a, b) => rank(a) - rank(b));
  return {
    title,
    metrics,
    notice: notice || (pending ? "计算结果待工程复核" : ""),
    critical,
  };
}
