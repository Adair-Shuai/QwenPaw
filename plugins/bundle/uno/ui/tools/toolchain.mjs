import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = dirname(dirname(fileURLToPath(import.meta.url)));
// A standalone checkout can install the declared UI dependencies. In the
// monorepo, reuse the existing console toolchain without copying source files.
export const tools = existsSync(resolve(root, "node_modules/vite/package.json"))
  ? root
  : resolve(root, "../../../../console");
export const fromTools = createRequire(resolve(tools, "package.json"));
