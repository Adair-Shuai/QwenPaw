import { resolve } from "node:path";
import { root, tools, fromTools } from "./toolchain.mjs";
const ts = fromTools("typescript");
const libs = resolve(tools, "node_modules");
const config = ts.parseJsonConfigFileContent(
  {
    compilerOptions: {
      target: "ES2022",
      module: "ESNext",
      moduleResolution: "Bundler",
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      esModuleInterop: true,
      jsx: "react",
      baseUrl: libs,
      typeRoots: [resolve(libs, "@types")],
      types: ["react"],
      paths: {
        react: ["@types/react/index.d.ts"],
        "lucide-react": ["lucide-react/dist/lucide-react.d.ts"],
      },
    },
    include: ["src"],
  },
  ts.sys,
  root,
);
const program = ts.createProgram(config.fileNames, config.options);
const diagnostics = [...config.errors, ...ts.getPreEmitDiagnostics(program)];
if (diagnostics.length) {
  console.error(
    ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (file) => file,
      getCurrentDirectory: () => root,
      getNewLine: () => "\n",
    }),
  );
  process.exitCode = 1;
} else console.log("Uno UI typecheck OK");
