// Bundle just the plugin. React and navigation come from the QwenPaw host.
const esbuild = require(require.resolve("esbuild", {paths:[__dirname,require("path").resolve(__dirname,"../../../../console")]}))
esbuild.buildSync({absWorkingDir:__dirname,entryPoints:["src/index.jsx"],bundle:true,format:"iife",
    outfile:"dist/index.js",target:"es2020",loader:{".css":"text"},charset:"utf8",minify:true})

