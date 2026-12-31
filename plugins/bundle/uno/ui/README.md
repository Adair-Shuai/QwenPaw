# Uno 插件界面

在开发版 QwenPaw 的双栏布局，打开「更多」中的「扩展工具」，选择 Uno。把鼠标移到 Uno 上，点击「固定到侧边栏」，可在其他页面持续看到提醒角标。隐藏或固定入口由宿主的导航偏好决定。第一次检查会等待约 30 秒，免打扰时段不显示角标。

从 Uno 右上角进入「设置中心 → UGSci 设置」。如果未加载 UGSci 扩展，Uno 仍可在同一地址设置自己的偏好。有独立后台任务回执的宿主才可开启对应的完成提醒。问答默认仅检索，使用全局模型需要为本次请求显式选择。模型配置可在「设置中心 → 模型」中修改。

插件注册 `uno.assistant`，路径为 `/uno`。宿主已注册内置 `core.uno` 时跳过注册，保留原生入口和角标。Uno 通过宿主提供的 React、路由钩子、Ant Design 和登录请求接口工作，无需宿主内置 Uno 页面的源码。设置扩展通过宿主路由包装器组合原有 `ugsci.settings` 内容，卸载时随插件注册项一同移除。

## 自动协作

2.1 可在主对话中核对并授权一个外部 HTTPS 模型。授权只在当前页面和所选范围有效。任务卡展示实际分工、进度、Word 回读核对与下载。追问时可将整稿或指定章节转为表格。重新打开页面时保留已提交的任务，需要新调用时重新开启协作。工作记忆单独选择，可逐条忘记。详见 [Uno 使用和验收](../../../../docs/UNO.md)。

## 开发与验证

在本目录执行以下命令。仓库已有 `console/node_modules` 时，脚本可复用其中的工具。单独开发时使用本目录 `package.json` 声明的开发依赖。只加载前端时，产物为 `ui/dist/index.js`，服务端仍需提供 `/api/uno/*`。

```powershell
node tools/check.mjs
node tools/build.mjs
node --test tests/runtime.test.mjs
```

挂载测试会读取宿主注册表源码，默认读取同一仓库的 `console`。如需验证另一个检出版本，将 `UNO_HOST_CONSOLE` 设为目标 `console` 目录。用合成 API 验证注册、菜单角标、问答、原会话跳转、设置读写回读、登录变化、卸载和原生入口去重。

## Chrome 验收

目标宿主需已有生产版 `console/dist`、仓库内的会话性能测试夹具、Chrome 和 Python Playwright。验收脚本从本地读取宿主静态资源，在临时浏览器上下文中拦截 API，外部请求一律拦截。参数 `--out` 指向独立结果目录，保存合成截图与报告。以下示例使用仓库自带的宿主。

```powershell
python -B tests/browser.py --console ../../../../console --out "$env:TEMP/uno-pinned" --pin
python -B tests/browser.py --console ../../../../console --out "$env:TEMP/uno-narrow" --simple --direct --width 390
```

第一项使用未内置 Uno 的双栏宿主，脚本在临时上下文内模拟用户固定入口，等待真实角标计时器。第二项省略 UGSci 扩展，验证直接打开和设置入口。验证已内置 Uno 的宿主时使用 `--native --simple --direct`。
