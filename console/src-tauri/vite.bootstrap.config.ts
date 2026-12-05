import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import fs from "node:fs";
import { readQwenPawVersion } from "../buildVersion";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const appVersion = readQwenPawVersion(path.resolve(__dirname, "../.."));
  const root = path.resolve(__dirname, "../..");
  const inputs = fs
    .readFileSync(path.join(__dirname, "bootstrap-inputs.txt"), "utf8")
    .trim()
    .split(/\r?\n/);

  return {
    define: {
      VITE_API_BASE_URL: JSON.stringify(env.VITE_API_BASE_URL ?? ""),
      VITE_APP_VERSION: JSON.stringify(appVersion),
      TOKEN: JSON.stringify(env.TOKEN || ""),
      MOBILE: false,
    },
    plugins: [
      react(),
      {
        name: "verify-embedded-bootstrap-inputs",
        buildEnd(error) {
          if (error) return;
          for (const id of [...this.getModuleIds(), ...this.getWatchFiles()]) {
            const file = id.split("?")[0];
            if (!path.isAbsolute(file)) continue;
            const name = path.relative(root, file).split(path.sep).join("/");
            if (
              name.includes("/node_modules/") ||
              name === "console/tauri.html" ||
              name === "console/package.json"
            )
              continue;
            if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
            if (
              !inputs.some(
                (input) => name === input || name.startsWith(input + "/"),
              )
            ) {
              this.error(
                `Embedded bootstrap dependency missing from bootstrap-inputs.txt: ${name}`,
              );
            }
          }
        },
      },
    ],
    css: {
      modules: {
        localsConvention: "camelCase",
        generateScopedName: "[name]__[local]__[hash:base64:5]",
      },
      preprocessorOptions: {
        less: {
          javascriptEnabled: true,
        },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "../src"),
      },
    },
    build: {
      outDir: "dist-tauri",
      emptyOutDir: true,
      copyPublicDir: false,
      sourcemap: false,
      cssCodeSplit: true,
      rollupOptions: {
        input: {
          index: path.resolve(__dirname, "../tauri.html"),
        },
        output: {
          manualChunks(id) {
            const locale = id.match(/\/src\/locales\/([^/]+)\.json$/);
            if (locale) return `locale-${locale[1]}`;
          },
        },
      },
    },
  };
});
