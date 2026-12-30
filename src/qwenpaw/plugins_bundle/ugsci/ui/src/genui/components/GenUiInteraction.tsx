/** Shared client-side state for interactive controls in one GenUI tree. */

import type { GenUiNode } from "../types/genUi";
import { fieldName, isFieldKind } from "../lib/genUiModel";

export { fieldName };

type ReactNode = any;
type ReactElement = any;

let interactionContext: any = null;

export function getInteractionContext(React: any): any {
  if (!interactionContext)
    interactionContext = React.createContext(null as any);
  return interactionContext;
}

export function collectFields(node: GenUiNode, formOnly = false) {
  const result: GenUiNode[] = [];
  const visit = (current: GenUiNode) => {
    if (formOnly && current !== node && current.kind === "Form") return;
    if (isFieldKind(current.kind)) result.push(current);
    for (const child of current.children || []) visit(child);
  };
  visit(node);
  return result;
}

function fieldKey(node: GenUiNode) {
  return JSON.stringify([node.nodeId, node.kind, fieldName(node)]);
}

type Edits = Map<string, unknown>;
type FieldState = {
  edits: Edits;
  values: Record<string, unknown>;
  setValue: (node: GenUiNode, value: unknown) => void;
};

// Share only explicit edits. A new revision supplies its own defaults, and
// each form projects the shared state onto just the fields it owns.
export function useFieldState(
  React: any,
  fields: GenUiNode[],
  parent?: FieldState,
): FieldState {
  const [local, setLocal] = React.useState(() => new Map());
  React.useEffect(() => {
    if (parent) return;
    setLocal((old: Edits) => {
      if (!old.size) return old;
      const current = new Set(fields.map(fieldKey));
      const kept = new Map([...old].filter(([key]) => current.has(key)));
      return kept.size === old.size ? old : kept;
    });
  }, [fields, parent]);

  const edits: Edits = parent?.edits ?? local;
  return React.useMemo(() => {
    const values: Record<string, unknown> = Object.create(null);
    for (const field of fields) {
      const key = fieldKey(field);
      const value = edits.has(key)
        ? edits.get(key)
        : field.props?.value ?? field.props?.checked;
      if (value !== undefined) values[fieldName(field)] = value;
    }
    return {
      edits,
      values,
      setValue:
        parent?.setValue ??
        ((field: GenUiNode, value: unknown) =>
          setLocal((old: Edits) => new Map(old).set(fieldKey(field), value))),
    };
  }, [fields, edits, parent]);
}

export function GenUiInteractionProvider({
  node,
  children,
  onValuesChange,
}: {
  node: GenUiNode;
  children?: ReactNode;
  onValuesChange?: (values: Record<string, unknown>) => void;
}): ReactElement | null {
  const React = (window as any).QwenPaw?.host?.React;
  if (!React) return null;
  const fields = React.useMemo(() => collectFields(node), [node]);
  const api = useFieldState(React, fields);
  React.useEffect(() => {
    onValuesChange?.(api.values);
  }, [api.values, onValuesChange]);
  return React.createElement(
    getInteractionContext(React).Provider,
    { value: api },
    children,
  );
}
