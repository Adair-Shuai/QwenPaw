import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { root, tools, fromTools } from "./toolchain.mjs";

const vite = dirname(fromTools.resolve("vite/package.json"));
const { build } = await import(
  pathToFileURL(resolve(vite, "dist/node/index.js")).href
);
const bundle = await build({
  root: tools,
  configFile: false,
  envFile: false,
  publicDir: false,
  cacheDir: resolve(root, ".cache"),
  esbuild: {
    jsx: "transform",
    jsxFactory: "React.createElement",
    jsxFragment: "React.Fragment",
  },
  resolve: {
    alias: [
      { find: /^react$/, replacement: resolve(root, "src/core/react.ts") },
      {
        find: /^lucide-react$/,
        replacement: resolve(
          dirname(fromTools.resolve("lucide-react/package.json")),
          "dist/esm/lucide-react.js",
        ),
      },
    ],
  },
  css: { modules: { generateScopedName: "uno_[local]_[hash:base64:6]" } },
  build: {
    write: false,
    target: "chrome110",
    lib: {
      entry: resolve(root, "src/index.ts"),
      formats: ["es"],
      fileName: () => "index.js",
    },
    rollupOptions: { output: { inlineDynamicImports: true, compact: true } },
    sourcemap: false,
    cssCodeSplit: false,
  },
});

const files = (Array.isArray(bundle) ? bundle[0] : bundle).output;
const entry = files.find((f) => f.type === "chunk" && f.isEntry);
const css = files.find(
  (f) => f.type === "asset" && f.fileName.endsWith(".css"),
);
if (
  !entry ||
  !css ||
  files.length !== 2 ||
  entry.imports.length ||
  entry.dynamicImports.length
) {
  throw Error("Uno must be a single self-contained entry with bundled styles.");
}
if (
  entry.moduleIds.some((id) =>
    /[/\\]node_modules[/\\](react|react-dom|antd)[/\\]/.test(id),
  )
) {
  throw Error("React, ReactDOM and antd are supplied by QwenPaw.");
}
// The authenticated host loader imports this file via a temporary blob URL.
// It cannot resolve sibling stylesheets, chunks or bare-module imports.
const script =
  "const UNO_PLUGIN_STYLES=" + JSON.stringify(css.source) + ";\n" + entry.code;
if (!script.includes("uno.assistant") || !script.includes("ugsci.settings"))
  throw Error("Missing Uno registration");
await mkdir(resolve(root, "dist"), { recursive: true });
await writeFile(resolve(root, "dist/index.js"), script);
console.log("Uno UI built (" + Buffer.byteLength(script) + " bytes)");
