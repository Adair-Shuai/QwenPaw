// Vite preserves the source HTML filename for multi-page builds. Tauri expects
// the bundled frontend directory to contain index.html, so rename the small
// desktop bootstrap page after the Vite build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");
const distDir = path.join(repoRoot, "console", "dist-tauri");
const source = path.join(distDir, "tauri.html");
const target = path.join(distDir, "index.html");

if (!fs.existsSync(source)) {
  throw new Error(`Tauri bootstrap HTML not found: ${source}`);
}

if (fs.existsSync(target)) {
  fs.rmSync(target);
}

fs.renameSync(source, target);
// Only resources used by the embedded startup window belong in the host.
// The running console receives its full public directory from the backend.
const inputs = fs.readFileSync(
  path.join(repoRoot, "console/src-tauri/bootstrap-inputs.txt"),
  "utf8",
);
for (const name of inputs.trim().split(/\r?\n/)) {
  if (name.startsWith("console/public/")) {
    const dest = path.join(distDir, path.relative("console/public", name));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.cpSync(path.join(repoRoot, name), dest, { recursive: true });
  }
}
console.log(`Wrote Tauri bootstrap ${target}`);
