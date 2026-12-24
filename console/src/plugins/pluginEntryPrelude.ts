/** Shared by the Vite build and the runtime loader. No DOM dependencies. */
import { parse } from "acorn";
import { SCOPE_MAP_KEY } from "./pluginEntryScopeKey";

const ENTRY_SCOPE_SENTINEL = "/* qwenpaw-entry-scope */\n";

interface AstNode {
  type: string;
  [key: string]: unknown;
}

function asNode(value: unknown): AstNode | null {
  if (!value || typeof value !== "object") return null;
  const node = value as Partial<AstNode>;
  return typeof node.type === "string" ? (node as AstNode) : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function collectPatternNames(node: unknown, names: Set<string>): void {
  const pattern = asNode(node);
  if (!pattern) return;
  switch (pattern.type) {
    case "Identifier":
      if (typeof pattern.name === "string") names.add(pattern.name);
      return;
    case "ObjectPattern":
      for (const property of asArray(pattern.properties)) {
        const entry = asNode(property);
        if (!entry) continue;
        if (entry.type === "RestElement") {
          collectPatternNames(entry.argument, names);
        } else {
          collectPatternNames(entry.value, names);
        }
      }
      return;
    case "ArrayPattern":
      for (const element of asArray(pattern.elements)) {
        collectPatternNames(element, names);
      }
      return;
    case "AssignmentPattern":
      collectPatternNames(pattern.left, names);
      return;
    case "RestElement":
      collectPatternNames(pattern.argument, names);
      return;
    default:
      return;
  }
}

function collectVariableNames(node: AstNode, names: Set<string>): void {
  for (const declarator of asArray(node.declarations)) {
    const entry = asNode(declarator);
    if (entry) collectPatternNames(entry.id, names);
  }
}

/**
 * Collect module-scope bindings from the parsed statement tree.
 *
 * At the top level every declaration binds in the module. Nested blocks only
 * contribute `var` declarations, which hoist to the module scope; `let`,
 * `const`, function and class declarations inside blocks stay block-scoped.
 * Function and class bodies are not entered at all: their internal `var`s
 * belong to the function, not to the module.
 */
function collectStatementBindings(
  node: unknown,
  names: Set<string>,
  topLevel: boolean,
): void {
  const statement = asNode(node);
  if (!statement) return;
  switch (statement.type) {
    case "VariableDeclaration":
      if (topLevel || statement.kind === "var") {
        collectVariableNames(statement, names);
      }
      return;
    case "FunctionDeclaration":
    case "ClassDeclaration": {
      if (!topLevel) return;
      const id = asNode(statement.id);
      if (id && typeof id.name === "string") names.add(id.name);
      return;
    }
    case "ImportDeclaration": {
      if (!topLevel) return;
      for (const specifier of asArray(statement.specifiers)) {
        const entry = asNode(specifier);
        const local = asNode(entry?.local);
        if (local && typeof local.name === "string") names.add(local.name);
      }
      return;
    }
    case "ExportNamedDeclaration":
    case "ExportDefaultDeclaration": {
      const declaration = asNode(statement.declaration);
      if (!declaration) return;
      if (declaration.type === "VariableDeclaration") {
        collectStatementBindings(declaration, names, true);
        return;
      }
      if (
        declaration.type === "FunctionDeclaration" ||
        declaration.type === "ClassDeclaration"
      ) {
        const id = asNode(declaration.id);
        if (id && typeof id.name === "string") names.add(id.name);
      }
      return;
    }
    case "BlockStatement":
      for (const child of asArray(statement.body)) {
        collectStatementBindings(child, names, false);
      }
      return;
    case "IfStatement":
      collectStatementBindings(statement.consequent, names, false);
      collectStatementBindings(statement.alternate, names, false);
      return;
    case "ForStatement":
      collectStatementBindings(statement.init, names, false);
      collectStatementBindings(statement.body, names, false);
      return;
    case "ForInStatement":
    case "ForOfStatement":
      collectStatementBindings(statement.left, names, false);
      collectStatementBindings(statement.body, names, false);
      return;
    case "WhileStatement":
    case "DoWhileStatement":
    case "LabeledStatement":
    case "WithStatement":
      collectStatementBindings(statement.body, names, false);
      return;
    case "SwitchStatement":
      for (const switchCase of asArray(statement.cases)) {
        const entry = asNode(switchCase);
        if (!entry) continue;
        for (const child of asArray(entry.consequent)) {
          collectStatementBindings(child, names, false);
        }
      }
      return;
    case "TryStatement": {
      collectStatementBindings(statement.block, names, false);
      const handler = asNode(statement.handler);
      if (handler) collectStatementBindings(handler.body, names, false);
      collectStatementBindings(statement.finalizer, names, false);
      return;
    }
    default:
      return;
  }
}

/**
 * Read the module's own top-level lexical and hoisted `var` bindings with a
 * real ECMAScript parser. The previous hand-written scanner had to reimplement
 * ASI, comments, nested templates, destructuring and hoisting; missing any one
 * of them either redeclared a binding (`SyntaxError`) or skipped the proxy.
 */
function collectTopLevelBindings(source: string): Set<string> {
  const program = parse(source, {
    ecmaVersion: "latest",
    sourceType: "module",
    allowHashBang: true,
  }) as unknown as AstNode;
  const names = new Set<string>();
  for (const statement of asArray(program.body)) {
    collectStatementBindings(statement, names, true);
  }
  return names;
}

function uniqueLocalName(bindings: Set<string>, base: string): string {
  if (!bindings.has(base)) return base;
  let suffix = 2;
  while (bindings.has(`${base}${suffix}`)) suffix += 1;
  return `${base}${suffix}`;
}

/**
 * Pick a global-object expression that this module does not shadow and that
 * the prelude itself does not declare. Never use `document`, `self`, etc.
 * blindly: a module may legally declare `const document = window.document`.
 */
function globalObjectExpression(bindings: Set<string>): string {
  if (!bindings.has("self")) return "self";
  if (!bindings.has("document")) return "document.defaultView";
  if (!bindings.has("top")) return "top";
  if (!bindings.has("parent")) return "parent";
  return 'Function("return this")()';
}

export const PLUGIN_ENTRY_PREFIX = ENTRY_SCOPE_SENTINEL;

/**
 * Wrap one entry source in its scoped prelude.
 *
 * The generated bindings are chosen after reading the module's own top-level
 * lexical bindings:
 * - declare `window` / `globalThis` only when the entry does not declare them
 *   itself (including destructuring and hoisted `var` declarations);
 * - fetch the scope through a global name the entry does not shadow;
 * - use a unique local name so the prelude cannot collide with plugin code.
 */
export function pluginEntryPrelude(source: string): string {
  const bindings = collectTopLevelBindings(source);
  const entryName = uniqueLocalName(bindings, "__qwenpawEntry");
  const base = globalObjectExpression(bindings);
  const lines = [
    ENTRY_SCOPE_SENTINEL.trimEnd(),
    `const ${entryName} = ${base}.${SCOPE_MAP_KEY}?.get(import.meta.url);`,
    `if (!${entryName}) throw new Error("QwenPaw plugin entry scope is unavailable");`,
  ];
  if (!bindings.has("globalThis")) {
    lines.push(`const globalThis = ${entryName}.global;`);
  }
  if (!bindings.has("window")) {
    lines.push(`const window = ${entryName}.window;`);
  }
  return `${lines.join("\n")}\n`;
}

export function wrapPluginEntrySource(source: string): string {
  return pluginEntryPrelude(source) + source;
}

/**
 * Ensure an entry URL carries the scoping prelude.
 *
 * Production blob URLs already contain the wrapped blob. Tests (and any caller
 * that supplies a data URL directly) may hand back the raw module source; wrap
 * that URL too so the same generation guard applies.
 */
export function ensureScopedEntryUrl(url: string): string {
  const match = /^data:(?:text|application)\/javascript(?:;[^,]*)?,/.exec(url);
  if (!match) return url;
  const header = url.slice(0, match[0].length);
  let source: string;
  try {
    source = decodeURIComponent(url.slice(header.length));
  } catch {
    return url;
  }
  if (source.startsWith(PLUGIN_ENTRY_PREFIX)) return url;
  return `${header}${encodeURIComponent(wrapPluginEntrySource(source))}`;
}
