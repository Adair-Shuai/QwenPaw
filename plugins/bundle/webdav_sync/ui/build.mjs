import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// The Console workspace owns the toolchain. React comes from the host at runtime.
const require = createRequire(
  new URL("../../../../console/package.json", import.meta.url),
);
await require("esbuild").build({
  absWorkingDir: fileURLToPath(new URL(".", import.meta.url)),
  entryPoints: ["src/settings/UgsciSettingsPage.ts"],
  outfile: "dist/index.js",
  bundle: true,
  format: "iife",
  target: "es2020",
  loader: { ".css": "text" },
  minify: true,
  charset: "utf8",
});
