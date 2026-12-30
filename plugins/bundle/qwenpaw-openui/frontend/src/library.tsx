import { Fragment, type ReactNode } from "react";
import {
  useIsStreaming,
  type ComponentRenderProps,
  type ElementNode,
} from "@openuidev/react-lang";
import { openuiLibrary } from "@openuidev/react-ui";
import { getHost } from "./host";

/** OpenUI drops unresolved array entries. Key named children by their source
 * statement so resolving an earlier sibling does not remount an existing UI.
 * Repeated references remain separate instances within each sibling list.
 */
function renderChildren(
  value: unknown,
  renderNode: ComponentRenderProps["renderNode"],
): ReactNode {
  if (!Array.isArray(value)) return renderNode(value);
  const occurrences = new Map<string, number>();
  return value.map((child) => {
    const node = child as ElementNode | null;
    const identity = JSON.stringify(
      node?.type === "element"
        ? [node.statementId ?? null, node.typeName]
        : [null, typeof child],
    );
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return (
      <Fragment key={`${identity}:${occurrence}`}>
        {renderChildren(child, renderNode)}
      </Fragment>
    );
  });
}

// Read resolved Col values across all pages. A component or action in a cell
// must retain its original behavior and cannot be flattened into plain data.
function ExploreTable({ columns }: { columns: unknown }) {
  const Action = getHost().host.TableExplorerAction;
  const streaming = useIsStreaming();
  if (!Action || streaming || !Array.isArray(columns) || columns.length < 2)
    return null;
  const headers: string[] = [];
  const rows: (string | number | boolean | null)[][] = [];
  for (const col of columns) {
    if (col?.typeName !== "Col" || col.partial || !col.props) return null;
    const { label, data, type } = col.props;
    if (
      typeof label !== "string" ||
      !label.trim() ||
      type === "action" ||
      !Array.isArray(data) ||
      data.length < 2 ||
      (rows.length && data.length !== rows.length)
    )
      return null;
    headers.push(label);
    for (const [i, cell] of data.entries()) {
      if (
        cell !== null &&
        typeof cell !== "string" &&
        typeof cell !== "boolean" &&
        !Number.isFinite(cell)
      )
        return null;
      (rows[i] ??= []).push(cell);
    }
  }
  return <Action headers={headers} rows={rows} />;
}

// Keep the official schemas, components and runtime. Wrapper types stay stable
// across deltas, including the original paginated Table.
export const streamingLibrary = openuiLibrary.extend({
  components: {
    override: Object.values(openuiLibrary.components).map((definition) => {
      const Component = definition.component;
      function StableChildren(props: ComponentRenderProps) {
        const content = (
          <Component
            {...props}
            renderNode={(value) => renderChildren(value, props.renderNode)}
          />
        );
        if (definition.name !== "Table") return content;
        return (
          <>
            {content}
            <ExploreTable columns={props.props.columns} />
          </>
        );
      }
      return { ...definition, component: StableChildren };
    }),
  },
});
