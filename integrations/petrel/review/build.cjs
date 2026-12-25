// Build only the offline reader. Keep data and vendor manuals outside every package.
const fs = require("node:fs");
const path = require("node:path");
const home = path.resolve(__dirname, "../../../console");
const local = (name) => require.resolve(name, { paths: [home] });
const esbuild = require(local("esbuild"));
const {outputFiles} = esbuild.buildSync({
  absWorkingDir: __dirname,
  entryPoints: ["review.jsx"],
  format: "iife",
  bundle: true,
  treeShaking: true,
  write: false,
  charset: "utf8",
  legalComments: "inline",
  target: "es2020",
  loader: {".css": "text"},
  define: {"process.env.NODE_ENV": '"production"'},
  alias: {
    "react-dom/client": local("react-dom/client"),
    react: local("react"),
  },
  minify: true,
});
const notices = ["react", "react-dom", "scheduler"].map((n) => {
  const root = path.dirname(local(n + "/package.json"));
  return n + "\n" + fs.readFileSync(path.join(root, "LICENSE"), "utf8");
});
process.stdout.write("/*\n" + notices.join("\n").replace(/\*\//g, "* /") + "\n*/\n" + outputFiles[0].text);
