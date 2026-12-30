function O() {
  var t;
  const e = (t = window.QwenPaw) == null ? void 0 : t.host;
  if (!e) throw new Error("[ugsci] QwenPaw.host not available");
  return e;
}
function No() {
  try {
    return O().getApiToken() || "";
  } catch {
    return "";
  }
}
function Gi(e) {
  return O().getApiUrl(e);
}
function Bo(e) {
  const t = No();
  return {
    "Content-Type": "application/json",
    ...t ? { Authorization: `Bearer ${t}` } : {},
    ...e
  };
}
function jo(e) {
  const t = new Headers(e), n = {};
  return t.forEach((r, a) => {
    n[a] = r;
  }), n;
}
function gt(e, t) {
  const n = O(), r = jo(t == null ? void 0 : t.headers);
  return n.fetch ? n.fetch(e, { ...t, headers: r }) : fetch(n.getApiUrl(e), {
    ...t,
    headers: { ...Bo(), ...r }
  });
}
const bn = /* @__PURE__ */ new Map(), Ho = 15e3;
function Uo(e) {
  return e ? e instanceof Headers ? e.get("X-Agent-Id") || e.get("x-agent-id") || "" : e["X-Agent-Id"] || e["x-agent-id"] || "" : "";
}
function Do(e, t, n) {
  return `${e}:${t}:${n}`;
}
function Rt() {
  bn.clear();
}
function Jn(e) {
  for (const [t, n] of bn)
    (e ? n.agentId === e : n.agentId) && bn.delete(t);
}
async function ye(e, t) {
  var d;
  const n = ((t == null ? void 0 : t.method) || "GET").toUpperCase(), { bypassCache: r, ...a } = t || {}, i = Uo(
    a.headers
  ), s = Do(n, e, i);
  if (n !== "GET" && (i ? Jn(i) : Rt()), n === "GET" && !r) {
    const c = bn.get(s);
    if (c && Date.now() - c.ts < Ho)
      return c.data;
  }
  const l = await gt(e, a);
  if (!l.ok) {
    const c = await l.text().catch(() => "");
    throw new Error(c || `HTTP ${l.status}`);
  }
  if (l.status === 204) return null;
  const o = await l.json();
  return n === "GET" && !((d = a.signal) != null && d.aborted) && bn.set(s, {
    data: o,
    ts: Date.now(),
    agentId: i || void 0
  }), o;
}
function qo({
  size: e = 16
}) {
  const t = O().React;
  return t.createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0,
      focusable: "false",
      width: e,
      height: e
    },
    t.createElement("path", {
      d: "M2.75 8.3 9.1 4.4h12.15v11.15l-6.35 4.05H2.75Z"
    }),
    t.createElement("path", { d: "M2.75 8.3H14.9l6.35-3.9M14.9 8.3v11.3" }),
    t.createElement("path", {
      d: "M2.75 15.35c2.25 0 3.65-3.25 6.1-3.25 2.4 0 3.65 3.25 6.05 3.25l6.35-4"
    })
  );
}
function Fo({ size: e = 16 }) {
  const t = O().React;
  return t.createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0,
      focusable: "false",
      width: e,
      height: e
    },
    t.createElement("path", {
      d: "M3 17.45c3.8-.25 5.15-3.6 9-3.6s5.2 3.35 9 3.6M3 21.05c3.8-.25 5.15-3.6 9-3.6s5.2 3.35 9 3.6"
    }),
    t.createElement("path", {
      d: "M7.6 3.2v8.65m-2.85-2.8 2.85 2.8 2.85-2.8M16.4 11.85V3.2m-2.85 2.8 2.85-2.8 2.85 2.8"
    })
  );
}
function Vo({
  size: e = 16
}) {
  const t = O().React;
  return t.createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0,
      focusable: "false",
      width: e,
      height: e
    },
    t.createElement("path", {
      d: "m9 3.15 5.9 3.4v6.8L9 16.75l-5.9-3.4v-6.8Z"
    }),
    t.createElement("circle", { cx: "9", cy: "8.2", r: "1.65" }),
    t.createElement("path", { d: "M6.3 12.45q.35-1.85 2.7-1.85t2.7 1.85" }),
    t.createElement("path", { d: "M15.05 9.2h2.1m-3.6 6.05 3.2 2.65" }),
    t.createElement("circle", { cx: "19.2", cy: "9.2", r: "1.9" }),
    t.createElement("circle", { cx: "18.7", cy: "19.0", r: "2.05" })
  );
}
function Go({ size: e = 16 }) {
  const t = O().React;
  return t.createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0,
      focusable: "false",
      width: e,
      height: e
    },
    t.createElement("path", {
      d: "m11.4 2.75-7.15 4.1q-.65.37-.65 1.1v8.1q0 .73.65 1.1l7.15 4.1q.6.35 1.2 0l7.15-4.1q.65-.37.65-1.1v-8.1q0-.73-.65-1.1l-7.15-4.1q-.6-.35-1.2 0Z"
    }),
    t.createElement("circle", { cx: "12", cy: "9.4", r: "2.55" }),
    t.createElement("path", {
      d: "M7.7 16.35v-.35a3 3 0 0 1 3-3h2.6a3 3 0 0 1 3 3v.35"
    })
  );
}
function Wo({ size: e = 16 }) {
  const t = O().React;
  return t.createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0,
      focusable: "false",
      width: e,
      height: e
    },
    t.createElement("circle", { cx: "9", cy: "8.35", r: "3.25" }),
    t.createElement("path", {
      d: "M2.75 19.5v-1.8a4.1 4.1 0 0 1 4.1-4.1h4.3a4.1 4.1 0 0 1 4.1 4.1v1.8Z"
    }),
    t.createElement("path", {
      d: "M15.1 4.5a3 3 0 1 1 0 6M16.75 12.9h.4a4.1 4.1 0 0 1 4.1 4.1v1.85H18.5"
    })
  );
}
function Zo({ size: e = 16 }) {
  const t = O().React;
  return t.createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0,
      focusable: "false",
      width: e,
      height: e
    },
    t.createElement("path", {
      d: "M8.65 12h3.5M15.8 5.75h-2.55q-1.1 0-1.1 1.1v10.3q0 1.1 1.1 1.1h2.55"
    }),
    t.createElement("path", { d: "m5.45 8.7 3.3 3.3-3.3 3.3-3.3-3.3Z" }),
    t.createElement("rect", {
      x: "15.8",
      y: "3.3",
      width: "6.25",
      height: "4.9",
      rx: ".8"
    }),
    t.createElement("rect", {
      x: "15.8",
      y: "15.8",
      width: "6.25",
      height: "4.9",
      rx: ".8"
    })
  );
}
const Wi = `
.ugsci-expert-page>div:first-child{border-color:var(--app-border)!important;gap:12px;flex-wrap:wrap;}
.ugsci-expert-library button[class*="-btn-link"],.ugsci-expert-settings button[class*="-btn-link"]{color:var(--expert-primary)!important;}
@media(max-width:680px){.ugsci-expert-page{padding:16px!important;}}

.ugsci-expert-library,.ugsci-expert-settings,.ugsci-expert-introduction{color:var(--app-text,var(--app-card-text));--expert-line:var(--app-border,var(--app-border-subtle));--expert-muted:var(--app-text-secondary,var(--app-card-muted));--expert-surface:var(--app-surface,var(--app-surface));--expert-subtle:var(--app-surface-subtle,var(--app-fill-faint));--expert-primary:var(--app-action-link,var(--app-accent));}
.ugsci-expert-introduction :is([class*="-drawer-header"],[class*="-drawer-body"],[class*="-drawer-footer"]){background:var(--expert-surface);color:var(--app-text);border-color:var(--expert-line);}
.ugsci-expert-introduction-identity{display:flex;align-items:center;gap:16px;margin-bottom:24px;}
.ugsci-expert-introduction-identity h2{margin:0;font-size:20px;overflow-wrap:anywhere;}
.ugsci-expert-introduction-identity p{margin:4px 0 8px;color:var(--expert-muted);}
.ugsci-expert-introduction-section{border-top:1px solid var(--expert-line);padding-top:20px;margin-top:20px;font-size:14px;line-height:1.8;overflow-wrap:anywhere;white-space:pre-line;}
.ugsci-expert-introduction-section h3{margin:0 0 12px;font-size:15px;font-weight:600;}
.ugsci-expert-introduction-section h4{margin:0 0 4px;font-size:14px;}
.ugsci-expert-introduction-section ul{padding-left:20px;margin:0;}
.ugsci-expert-introduction-section li+li{margin-top:12px;}
.ugsci-expert-introduction-section summary{cursor:pointer;font-weight:500;}
.ugsci-expert-filters{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 18px;}
.ugsci-expert-filter{font:inherit;font-size:13px;padding:6px 11px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--expert-muted);cursor:pointer;}
.ugsci-expert-filter[aria-pressed=true]{color:var(--expert-primary);background:color-mix(in srgb,var(--expert-primary) 9%,var(--expert-surface));border-color:color-mix(in srgb,var(--expert-primary) 25%,var(--expert-line));}
.ugsci-expert-filter small{font-size:11px;margin-left:6px;}
.ugsci-expert-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:14px;align-items:stretch;}
.ugsci-expert-card{width:100%;height:100%;border-radius:11px!important;border-color:var(--expert-line)!important;background:var(--expert-surface)!important;box-shadow:none!important;}
.ugsci-expert-card .ugsci-expert-card-top{display:flex;gap:10px;align-items:flex-start;min-width:0;}
.ugsci-expert-avatar-button{position:relative;display:inline-flex;border:1px solid transparent;border-radius:8px;padding:2px;background:transparent;color:inherit;cursor:pointer;flex-shrink:0;}
.ugsci-expert-avatar-button:hover,.ugsci-expert-avatar-button:focus-visible{border-color:var(--expert-primary);background:var(--expert-subtle);}
.ugsci-expert-avatar-button::after{content:'✎';position:absolute;bottom:-2px;right:-3px;font-size:11px;line-height:14px;background:var(--expert-surface);border-radius:50%;width:14px;height:14px;color:var(--expert-muted);}
.ugsci-expert-card .ugsci-expert-identity{flex:1;min-width:0;}
.ugsci-expert-name{display:block;border:0;background:none;padding:0;text-align:left;cursor:pointer;color:inherit;font:inherit;font-size:14px;font-weight:600;line-height:1.5;overflow-wrap:anywhere;}
.ugsci-expert-name:hover{text-decoration:underline;text-underline-offset:3px;}
.ugsci-expert-specialty{font-size:12px;color:var(--expert-muted);margin-top:3px;overflow-wrap:anywhere;}
.ugsci-expert-status{white-space:nowrap;font-size:11px;flex-shrink:0;}
.ugsci-expert-summary{font-size:13px;line-height:1.7;margin:18px 0 12px;min-height:44px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;}
.ugsci-expert-tags{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;min-height:23px;font-size:12px;color:var(--expert-muted);}
.ugsci-expert-tag{font-size:11px;border-radius:4px;padding:2px 7px;background:color-mix(in srgb,var(--expert-primary) 8%,var(--expert-surface));color:var(--expert-primary);max-width:100%;overflow-wrap:anywhere;}
.ugsci-expert-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid var(--expert-line);padding-top:12px;margin-top:auto;}
.ugsci-expert-actions>button:first-child{margin-right:auto;color:var(--expert-muted);}
.ugsci-expert-library button[class*="-btn-primary"],.ugsci-expert-settings button[class*="-btn-primary"]{background:var(--app-action-bg,var(--app-accent))!important;border-color:var(--app-action-bg,var(--app-accent))!important;color:var(--app-action-fg,#fff)!important;box-shadow:none!important;}
.ugsci-expert-library button[class*="-btn-primary"]:disabled,.ugsci-expert-settings button[class*="-btn-primary"]:disabled{background:var(--expert-subtle)!important;border-color:var(--expert-line)!important;color:var(--expert-muted)!important;}
.ugsci-expert-settings [class*="-modal-content"]{height:min(760px,calc(100dvh - 32px));display:flex;flex-direction:column;padding:0!important;overflow:hidden;border:1px solid var(--expert-line);border-radius:11px!important;background:var(--expert-surface)!important;}
.ugsci-expert-settings [class*="-modal-header"]{flex-shrink:0;margin:0!important;padding:18px 24px;border-bottom:1px solid var(--expert-line);background:var(--expert-surface)!important;}
.ugsci-expert-settings [class*="-modal-body"]{display:flex;flex:1;flex-direction:column;min-height:0;padding:0!important;overflow:hidden;}
.ugsci-expert-settings [class*="-modal-footer"]{flex-shrink:0;}
.ugsci-expert-settings .ugsci-settings-tabs{flex:1;min-height:0;}
.ugsci-expert-settings-identity{display:flex;flex-shrink:0;align-items:center;gap:12px;padding:18px 24px;border-bottom:1px solid var(--expert-line);}
.ugsci-expert-settings-identity strong{font-size:15px;font-weight:500;overflow-wrap:anywhere;}
.ugsci-expert-settings-identity small{display:block;color:var(--expert-muted);margin-top:4px;overflow-wrap:anywhere;}
.ugsci-expert-settings .ugsci-settings-tabs>[class*="-tabs-nav"]{background:var(--expert-subtle);width:165px;flex-shrink:0;padding:14px 8px;}
.ugsci-expert-settings .ugsci-settings-tabs>[class*="-tabs-nav"] :is(.ant-tabs-tab,.qwenpaw-tabs-tab){margin:3px 0!important;padding:10px 12px!important;border-radius:6px;}
.ugsci-expert-settings .ugsci-settings-tabs>[class*="-tabs-nav"] [class*="-tabs-tab-active"]{background:color-mix(in srgb,var(--expert-primary) 9%,var(--expert-surface));}
.ugsci-expert-settings .ugsci-settings-tabs>[class*="-tabs-content-holder"]{min-width:0;min-height:0;overflow:hidden;}
.ugsci-expert-settings .ugsci-settings-tabs [class*="-tabs-content"]{height:100%;}
.ugsci-expert-settings .ugsci-settings-tabs [class*="-tabs-tabpane"]{box-sizing:border-box;height:100%;padding:24px!important;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;}
.ugsci-expert-settings h3{font-size:17px;font-weight:500;margin:0 0 6px;}
.ugsci-expert-settings .ugsci-settings-intro{font-size:12px;color:var(--expert-muted);margin:0 0 22px;}
.ugsci-expert-settings-grid,.ugsci-config-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;min-width:0;}
.ugsci-expert-settings-grid label{display:flex;flex-direction:column;gap:7px;font-size:13px;min-width:0;}
.ugsci-expert-settings-grid .full{grid-column:1/-1;}
.ugsci-expert-settings .ugsci-config-section{border-bottom:1px solid var(--expert-line);margin-bottom:16px;}
.ugsci-expert-settings .ugsci-config-section>summary{font-size:14px;cursor:pointer;padding:14px 0;}
.ugsci-expert-settings .ugsci-settings-save{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-top:1px solid var(--expert-line);margin-top:24px;padding-top:16px;}
.ugsci-expert-settings .ugsci-settings-footer{padding:12px 24px;border-top:1px solid var(--expert-line);color:var(--expert-muted);font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;}
.ugsci-expert-settings [class*="-space"]{max-width:100%;flex-wrap:wrap;}
.ugsci-expert-settings input,.ugsci-expert-settings textarea{max-width:100%;}
.ugsci-expert-settings [class*="-list-item"]{flex-wrap:wrap;gap:8px;}
.ugsci-expert-settings [class*="-list-item-action"]{margin-inline-start:0;}
@media(max-width:680px){.ugsci-expert-settings .ugsci-settings-tabs [class*="-tabs-ink-bar"]{display:none;}.ugsci-expert-settings .ugsci-settings-tabs :is(.ant-tabs-tab-active,.qwenpaw-tabs-tab-active){box-shadow:inset 0 0 0 1px var(--expert-primary);background:color-mix(in srgb,var(--expert-primary) 12%,var(--expert-surface));}.ugsci-expert-settings .ugsci-settings-tabs>[class*="-tabs-nav"]{width:100%;padding:8px;}.ugsci-expert-settings .ugsci-settings-tabs>[class*="-tabs-nav"] [class*="-tabs-nav-list"]{flex-wrap:wrap;transform:none!important;width:100%;}.ugsci-expert-settings .ugsci-settings-tabs>[class*="-tabs-nav"] :is(.ant-tabs-tab,.qwenpaw-tabs-tab){margin:0!important;padding:8px 10px!important;}.ugsci-expert-settings .ugsci-settings-tabs [class*="-tabs-tabpane"]{padding:18px!important;min-height:0;}.ugsci-expert-settings-grid,.ugsci-config-pair{grid-template-columns:1fr!important;}.ugsci-expert-settings-identity{padding:16px 18px;}.ugsci-expert-settings [class*="-modal-header"]{padding-inline:18px;}.ugsci-expert-settings{max-width:calc(100vw - 16px)!important;}.ugsci-expert-settings .ugsci-settings-footer{padding-inline:18px;}}
@media(max-height:600px){.ugsci-expert-settings [class*="-modal-header"]{padding-block:12px;}.ugsci-expert-settings-identity{padding-block:10px;}.ugsci-expert-settings .ugsci-settings-footer{padding-block:8px;}}
`, Da = {
  computer_use: "电脑操作",
  mailbox: "收件箱",
  "omp-roles": "油气专家角色",
  QA_source_index: "资料来源索引",
  accelerate: "分布式训练加速",
  "admet-prediction": "药物吸收与毒性预测",
  "admet-reasoning": "药物成药性推理",
  alicloud_cli: "阿里云命令行",
  astropy: "天文数据分析",
  "autoregressive-neural-pde-solver": "自回归神经偏微分方程求解",
  "bayesian-inference": "贝叶斯推断",
  "binding-affinity": "结合亲和力预测",
  "biorxiv-database": "生物预印本检索",
  brainstorming: "头脑风暴",
  "brainstorming-gatekeeper": "方案讨论审核",
  browser: "浏览器操作",
  browser_cdp: "浏览器调试控制",
  browser_visible: "可视浏览器操作",
  channel_message: "频道消息",
  chat_with_agent: "专家对话",
  "chembl-database": "生物活性数据库检索",
  chroma: "向量数据库",
  "citation-management": "参考文献管理",
  "conservation-law-discovery": "守恒定律发现",
  "convergence-diagnosis": "收敛诊断",
  cron: "定时任务",
  dask: "并行数据计算",
  datamol: "分子数据处理",
  deepchem: "化学深度学习",
  deepspeed: "深度学习训练加速",
  "denovo-design": "从头药物设计",
  diffdock: "扩散分子对接",
  "dimensional-analysis": "量纲分析",
  dingtalk_channel: "钉钉频道",
  "dispatching-parallel-agents": "并行专家调度",
  docx: "文档编辑",
  "drug-design": "药物设计",
  dspy: "语言模型程序优化",
  "dynamical-systems": "动力系统分析",
  "executing-plans": "计划执行",
  "exploratory-data-analysis": "探索性数据分析",
  faiss: "向量相似度检索",
  file_reader: "文件阅读",
  "finishing-a-development-branch": "开发分支收尾",
  "fluid-dynamics": "流体力学",
  fluidsim: "流体数值模拟",
  geopandas: "地理空间数据分析",
  guidance: "结构化生成控制",
  "hamiltonian-mechanics": "哈密顿力学",
  "hdf5-pde-data-loading": "偏微分方程数据加载",
  himalaya: "邮件管理",
  "history-matching": "历史拟合",
  "hugging-face-datasets": "机器学习数据集",
  hypogenic: "数据驱动假设生成",
  "hypothesis-generation": "科学假设生成",
  infographics: "信息图制作",
  "initialize-atlas-graph": "知识图谱初始化",
  langchain: "语言模型应用编排",
  "latex-posters": "学术海报排版",
  "literature-review": "文献综述",
  llamaindex: "知识检索索引",
  "make-skill": "技能创建",
  make_plan: "任务规划",
  "market-research-reports": "市场研究报告",
  matchms: "质谱匹配",
  matlab: "工程数值计算",
  matplotlib: "科学图表绘制",
  medchem: "药物化学分析",
  "ml-paper-writing": "机器学习论文写作",
  "molecular-docking": "分子对接",
  "molecular-optimization": "分子优化",
  "molecular-rag": "分子知识检索增强",
  "molecule-visualization": "分子可视化",
  molfeat: "分子特征提取",
  "multi-objective-optimization": "多目标优化",
  multi_agent_collaboration: "多专家协作",
  networkx: "复杂网络分析",
  "neural-operator": "神经算子",
  "ode-solver": "常微分方程求解",
  "office-documents": "办公文档处理",
  "officecli-docx": "命令行文档编辑",
  "officecli-pptx": "命令行演示文稿编辑",
  "officecli-reference": "办公命令参考",
  "officecli-xlsx": "命令行表格编辑",
  "oil-gas-delegation": "油气任务指派",
  "oil-gas-drilling": "油气钻井",
  "oil-gas-exploration": "油气勘探",
  "oil-gas-foundation": "油气基础知识",
  "oil-gas-midstream": "油气储运",
  "oil-gas-refining": "油气炼化",
  "oil-gas-reservoir-production": "油气藏开发与生产",
  "openalex-database": "开放学术文献检索",
  "paper-2-web": "论文网页制作",
  "pdb-database": "蛋白质结构数据库检索",
  "pde-solver": "偏微分方程求解",
  pdf: "便携文档处理",
  "peer-review": "同行评审",
  peft: "参数高效微调",
  "perplexity-search": "联网研究检索",
  "physics-databases": "物理数据库检索",
  "physics-fitting": "物理模型拟合",
  "physics-visualization": "物理可视化",
  "pinn-training": "物理信息神经网络训练",
  plotly: "交互图表绘制",
  "pocket-detection": "蛋白质口袋检测",
  polars: "高性能数据分析",
  pptx: "演示文稿制作",
  "pptx-posters": "演示海报制作",
  "pubchem-database": "化学物质数据库检索",
  pymatgen: "材料科学分析",
  pymc: "概率建模",
  pymoo: "多目标优化算法",
  pyopenms: "质谱数据分析",
  pytdc: "药物发现数据处理",
  "ray-data": "分布式数据处理",
  rdkit: "化学信息学",
  "receiving-code-review": "代码审查反馈处理",
  "requesting-code-review": "发起代码审查",
  "research-grants": "科研基金申请",
  "research-lookup": "科研资料检索",
  "reservoir-simulation-workflow": "油藏模拟工作流",
  "reservoir-visualization": "油藏可视化",
  "scada-timeseries": "生产监控时序分析",
  "scholar-evaluation": "学术成果评价",
  "scientific-brainstorming": "科研头脑风暴",
  "scientific-critical-thinking": "科学批判性思维",
  "scientific-schematics": "科学示意图绘制",
  "scientific-slides": "学术演示文稿",
  "scientific-visualization": "科学可视化",
  "scientific-writing": "科学论文写作",
  "scikit-learn": "机器学习建模",
  seaborn: "统计图表绘制",
  "segy-operations": "地震数据处理",
  "sensitivity-analysis": "敏感性分析",
  "sentence-transformers": "文本向量编码",
  shap: "模型可解释性分析",
  "shock-capturing-neural-operators": "激波捕捉神经算子",
  simpy: "离散事件仿真",
  "sindy-identification": "稀疏动力系统辨识",
  "smiles-validation": "分子表达式校验",
  "spectral-analysis": "频谱分析",
  "statistical-analysis": "统计分析",
  "statistical-mechanics": "统计力学",
  statsmodels: "统计模型分析",
  "storage-production-dynamics": "储气库生产动态分析",
  "structure-prediction": "分子结构预测",
  "subagent-driven-development": "子智能体驱动开发",
  "symbolic-regression": "符号回归",
  sympy: "符号数学计算",
  "synthetic-data-generation": "合成数据生成",
  "systematic-debugging": "系统化调试",
  "terraform-cli-setup": "基础设施命令行配置",
  "terraform-skill": "基础设施即代码",
  "test-driven-development": "测试驱动开发",
  torchdrug: "药物深度学习",
  transformers: "预训练模型应用",
  "ugsci-roles": "油气专家角色",
  "using-git-worktrees": "多工作树开发",
  "using-petropowers": "油气能力使用指南",
  "venue-templates": "期刊与会议模板",
  "verification-before-completion": "交付前验证",
  "wave-propagation": "波传播分析",
  "well-log-analysis": "测井分析",
  "writing-plans": "实施计划编写",
  "writing-skills": "技能编写",
  xlsx: "电子表格处理",
  "zarr-python": "分块数组存储"
};
function Be(e) {
  const t = Da[e] || Da[e.replace(/-(?:zh|en)$/, "")];
  return typeof t == "string" ? t : e;
}
const Jo = {
  "Default Agent": "默认智能体",
  "QwenPaw-Data": "数据分析专家",
  "QA Agent": "质量审核专家",
  "CloudPaw-Master": "云端统筹专家",
  "CloudPaw-Executor": "云端执行专家",
  "CloudPaw-Verifier": "云端验证专家"
};
function Fr(e) {
  const t = Jo[e];
  return typeof t == "string" ? t : e;
}
const Qn = {};
(function(e) {
  const t = (b) => '<path fill-rule="evenodd" d="' + b + '"/>', n = (b, x = 5) => '<path d="' + b + '" fill="none" stroke="currentColor" stroke-width="' + x + '" stroke-linecap="round" stroke-linejoin="round"/>', r = (b, x, f, w, h = 0) => '<rect x="' + b + '" y="' + x + '" width="' + f + '" height="' + w + '" rx="' + h + '"/>', a = (b, x, f) => '<circle cx="' + b + '" cy="' + x + '" r="' + f + '"/>', i = (b, x, f, w = 5) => '<circle cx="' + b + '" cy="' + x + '" r="' + f + '" fill="none" stroke="currentColor" stroke-width="' + w + '"/>', s = (b, x, f, w) => ({ id: b, label: x, detail: f, art: w });
  function l(b, x, f, w, h, v) {
    const k = new Map(v.map((I) => [I.id, I.art]));
    return {
      id: b,
      label: x,
      code: f,
      cradle: w,
      motif: h,
      roles: v.map(({ id: I, label: $, detail: _ }) => ({ id: I, label: $, detail: _ })),
      crown: (I) => k.get(I) || v[0].art
    };
  }
  const o = l(
    "health",
    "医疗健康",
    "MED",
    "storage",
    "听诊器、心电波形与关节结构",
    [
      s(
        "clinical",
        "临床诊疗专家",
        "两根耳管汇入听诊软管，另一端连接圆形听诊头。",
        n(
          "M35 16v7q1 12 15 12t15-12v-7 M50 35v3q0 9 15 9h4q15 0 15-11v-3",
          5.5
        ) + a(36, 16, 3.8) + a(64, 16, 3.8) + i(86, 25, 7.2, 5)
      ),
      s(
        "monitoring",
        "健康监测专家",
        "中央心电波形与两端电极连成一条监测线。",
        n("M21 36h20l8-12 9 21 11-30 10 21h27", 5.4) + a(23, 36, 4.1) + a(104, 36, 4.1)
      ),
      s(
        "rehab",
        "运动康复专家",
        "两段支具围合膝关节，枢轴外侧标出活动弧度。",
        t("M41 15h11l16 13-6 7-17-11z M64 38l7-5 25 10-3 6-26-9z") + i(65, 33, 7, 5) + n("M37 28q3 12 14 18 M33 22l1 3", 4.5)
      )
    ]
  ), d = l(
    "life",
    "生命科学",
    "BIO",
    "geology",
    "双螺旋、显微镜与培养器皿",
    [
      s(
        "genomics",
        "基因组学专家",
        "两条螺旋链周期性交叉，粗连桥提示成对碱基。",
        n(
          "M21 18c14 0 18 26 34 26s21-26 37-26h12 M21 44c14 0 18-26 34-26s21 26 37 26h12",
          5.8
        ) + n("M51 25v12 M92 25v12", 4.5)
      ),
      s(
        "microscopy",
        "显微成像专家",
        "倾斜的物镜、弧形镜架和载物台组成显微镜。",
        t(
          "M46 19l11-8 5 5-3 3 10 12-9 8-11-13 2-2z M39 36h20v5H39z M35 44h52v5H35z"
        ) + n("M69 24c17-2 20 17 5 21", 5.8) + a(70, 24, 4.8)
      ),
      s(
        "biochemistry",
        "生化实验专家",
        "锥形瓶中的液面和一支倾斜滴管区分实验岗位。",
        t(
          "M43 14h20v5h-4v8l13 17q2 4-3 4H36q-4 0-2-4l14-17v-8h-5z M53 21v8l-6 8h14l-7-8v-8z"
        ) + t("M76 29l12-15 7 5-12 15-6 2-5 7-3-2 5-8z") + a(71, 45, 2.8)
      )
    ]
  ), c = l(
    "education",
    "教育培训",
    "EDU",
    "storage",
    "展开书页、讲板与答题卡",
    [
      s(
        "curriculum",
        "课程设计专家",
        "对称的书页向两侧展开，中缝保留书脊。",
        t(
          "M22 21q22-5 40 7v21Q46 39 22 41z M67 28q19-12 40-7v20q-24-2-40 8z M29 28v6q14-1 26 5v-6q-11-6-26-5z M75 33v6q11-6 25-5v-6q-15 0-25 5z"
        )
      ),
      s(
        "teaching",
        "课堂教学专家",
        "讲板横框立在两只支脚上，板上留出粉笔书写线。",
        t("M27 17h73v24H27z M33 23v12h61V23z") + n("M36 47l5-6 M90 47l-5-6 M39 29h15m7 0h10", 4.4) + r(79, 32, 12, 4)
      ),
      s(
        "assessment",
        "学习评价专家",
        "两道作答横线对应一列批改勾，顶端的夹扣固定试卷。",
        t("M31 19h22v-4h22v4h22v29h-6V25H37v23h-6z") + n("M43 31l3 3 5-6 M43 42l3 3 5-6 M59 31h24 M59 42h18", 3.9)
      )
    ]
  ), m = l(
    "finance",
    "金融财务",
    "FIN",
    "office",
    "算盘、行情烛线与核算凭证",
    [
      s(
        "accounting",
        "财务核算专家",
        "两根横杆穿过错落的算盘珠，矩形边框围住上下两排。",
        t("M22 16h84v32H22z M28 21v22h72V21z") + n("M28 27h72 M28 37h72", 3.5) + r(34, 22, 9, 10, 3) + r(48, 22, 9, 10, 3) + r(77, 32, 9, 10, 3) + r(63, 32, 9, 10, 3)
      ),
      s(
        "investment",
        "投资研究专家",
        "高低不同的三根实体烛线与上下影线绘出行情走势。",
        n("M37 30v18 M64 18v26 M91 12v26", 4.2) + r(30, 34, 14, 9, 1) + r(57, 23, 14, 15, 1) + r(84, 18, 14, 12, 1)
      ),
      s(
        "audit",
        "财务审计专家",
        "放大镜覆盖凭证的一角，留出两行待核的数据。",
        t("M26 17h49l10 10v3h-7v-2H69v-5H32v20h32v5H26z") + n("M39 30h18 M39 37h12", 3.8) + i(80, 35, 9, 5) + n("M87 42l9 6", 5.4)
      )
    ]
  ), u = l(
    "law",
    "法律合规",
    "LAW",
    "integrity",
    "天平、法槌与合规印章",
    [
      s(
        "counsel",
        "法律咨询专家",
        "中心支柱支撑两只秤盘，平衡梁形成宽阔的横向剪影。",
        n(
          "M64 15v29 M40 22l24-4 24 4 M39 23l-8 12m8-12 8 12 M89 23l-8 12m8-12 8 12",
          4.4
        ) + t(
          "M26 34h26q-2 8-13 8t-13-8z M76 34h26q-2 8-13 8t-13-8z M53 43h22l6 5H47z"
        ) + a(64, 16, 3.8)
      ),
      s(
        "disputes",
        "争议解决专家",
        "法槌斜举在底座上方，握柄与槌头形成直角。",
        t(
          "M42 16l9-5 14 23-9 6z M36 18l6-4 14 23-6 4z M54 12l4-3 14 23-4 3z"
        ) + n("M60 25l34 18", 6.4) + t("M28 46l4-6h23l5 6v2H28z")
      ),
      s(
        "compliance",
        "合规审查专家",
        "印章的拱形握柄和水平印面落在文件签核线上。",
        t("M54 34q6-5 5-10-1-10 8-10t8 10q-1 6 5 10l7 4v5H46v-5z") + n("M41 47h51 M27 28h18 M27 36h12", 4.4)
      )
    ]
  ), p = l(
    "design",
    "创意设计",
    "DSN",
    "geology",
    "钢笔笔尖、产品棱面与交互指针",
    [
      s(
        "visual",
        "视觉设计专家",
        "钢笔尖位于贝塞尔控制柄之间，中空墨孔沿中缝连到笔锋。",
        n("M25 21h78", 3.7) + r(21, 17, 8, 8, 1.1) + r(99, 17, 8, 8, 1.1) + t(
          "M54 16h20l8 16-18 18-18-18z M62 27q-4 3 0 6v10l2 3 2-3V33q4-3 0-6z"
        )
      ),
      s(
        "product",
        "产品设计专家",
        "两块可装配的等轴棱面错位叠放，外侧留出装配缝。",
        n(
          "M31 30l22-12 22 12-22 12z M31 30v7l22 12 22-12v-7 M53 42v6",
          4.8
        ) + n("M73 19l9-5 17 9-10 6 M86 32l13-8v8l-10 6", 4.5)
      ),
      s(
        "interaction",
        "交互设计专家",
        "界面含一行工具栏，操作指针从右下方覆盖内容区。",
        t(
          "M26 16h69v16h-6v-6H32v17h34v5H26z M32 20v3h7v-3z M43 20v3h7v-3z"
        ) + t("M72 27l25 11-11 3 4 7-5 2-4-8-6 7z")
      )
    ]
  ), y = l(
    "media",
    "传媒出版",
    "PUB",
    "office",
    "报刊版面、播音话筒与场记板",
    [
      s(
        "editorial",
        "编辑出版专家",
        "头版大标题、图文两栏和外侧折页形成报刊版面。",
        t(
          "M25 16h67v9h10v19q0 5-6 5H31q-6 0-6-6z M31 22v6h54v-6z M32 33v10h17V33z M56 33v4h28v-4z M56 40v3h21v-3z M92 30v12q0 3 2 3t2-3V30z"
        )
      ),
      s(
        "broadcast",
        "音频制作专家",
        "胶囊话筒坐在弧形支架上，两侧为逐级变化的声波。",
        r(56, 11, 16, 24, 8) + n("M49 24q0 16 15 16t15-16 M64 40v5 M54 47h20", 4.7) + n("M29 29v6 M37 23v17 M91 23v17 M99 29v6", 4.8)
      ),
      s(
        "film",
        "影视制作专家",
        "斜举的黑白拍板与矩形场记板之间留出开合空间。",
        t(
          "M27 26l67-15 2 9-67 15z M36 26l6-1 7 5-6 1z M57 21l6-1 7 5-6 1z M78 17l6-2 7 5-6 2z M29 36h68v13H29z M36 40v5h26v-5z M68 40v5h10v-5z"
        )
      )
    ]
  ), g = l(
    "commerce",
    "商业运营",
    "COM",
    "analysis",
    "店面遮阳篷、增长漏斗与采购纸箱",
    [
      s(
        "retail",
        "零售运营专家",
        "遮阳篷的三块布幅共享起伏的下沿，两侧立柱勾勒店面。",
        t(
          "M30 17h68l7 18q-1 7-10 7-8 0-10-6-3 6-11 6-7 0-10-6-3 6-10 6-8 0-11-6-2 6-10 6-9 0-10-7z M48 22l-4 10 6 1 3-11z M75 22l3 11 6-1-4-10z"
        ) + r(28, 40, 5, 8) + r(95, 40, 5, 8)
      ),
      s(
        "growth",
        "增长运营专家",
        "宽口漏斗依次收窄，右侧的上行箭头表示转化增长。",
        t("M25 17h55l-4 7H29z M33 29h39l-5 7H38z M43 41h20l-8 8h-6z") + n("M78 44l9-9 5 3 11-13", 5) + t("M94 22l12-2-1 12z")
      ),
      s(
        "procurement",
        "采购管理专家",
        "打开的纸箱露出两片箱盖，正面分区保留封箱接缝。",
        t("M25 26l15-10 25 9 26-9 13 10-16 11-24-8-23 8z") + t("M39 39l5 2 17-6v14l-22-6z M67 35l19 6 5-3v5l-24 7z")
      )
    ]
  );
  e.UGSciHumanSectors = [
    o,
    d,
    c,
    m,
    u,
    p,
    y,
    g
  ];
})(Qn);
(function(e) {
  const t = (g) => '<path fill-rule="evenodd" d="' + g + '"/>', n = (g, b = 5) => '<path fill="none" stroke="currentColor" stroke-width="' + b + '" stroke-linecap="round" stroke-linejoin="round" d="' + g + '"/>', r = (g, b, x, f, w = 0) => '<rect x="' + g + '" y="' + b + '" width="' + x + '" height="' + f + '" rx="' + w + '"/>', a = (g, b, x) => '<circle cx="' + g + '" cy="' + b + '" r="' + x + '"/>', i = (g, b, x, f = 5) => '<circle cx="' + g + '" cy="' + b + '" r="' + x + '" fill="none" stroke="currentColor" stroke-width="' + f + '"/>', s = (g, b, x) => ({ id: g, label: b, detail: x });
  function l(g) {
    const b = n("M43 20 27 33l16 12M85 20l16 13-16 12", 6.5);
    return g === "architecture" ? b + n("M64 20v11M52 42v-8h24v8", 4.5) + r(59, 14, 10, 9, 1.4) + r(48, 39, 8, 8, 1) + r(72, 39, 8, 8, 1) : g === "testing" ? b + n("m50 33 9 9 18-21", 6.6) : b + t("M68 14h7L60 48h-7Z");
  }
  function o(g) {
    return g === "monitoring" ? n("M25 46v-8c13-14 25-19 39-19s28 6 39 19v8", 6) + t(
      "M39 39q24-24 50 0-25 20-50 0Zm16-1a9 9 0 1 0 18 0 9 9 0 1 0-18 0Z"
    ) + a(64, 38, 4) : g === "response" ? t(
      "M25 45V29h10l7-11h25v6H46l-7 11h-8v10ZM97 45V32l-9-7v-7l15 12v15Z"
    ) + t("M66 15h15l-9 13h13L61 49l5-15H55Z") : n("M43 34V27c0-19 42-19 42 0v7", 7) + t("M30 30h68v18H30Zm29 9a5 5 0 0 0 3 4v3h4v-3a5 5 0 1 0-7-4Z") + r(22, 35, 5, 10, 1) + r(101, 35, 5, 10, 1);
  }
  function d(g) {
    return g === "line" ? t(
      "M25 35h78a6 6 0 0 1 0 12H25a6 6 0 0 1 0-12Zm1.5 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0Zm68 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z"
    ) + t("M30 31V21l6-5h15v15ZM58 31V21l6-5h15v15Z") + r(87, 16, 7, 16, 2) : g === "maintenance" ? t("M30 38l10-11q-4-13 7-18l3 9 7 2 6-6q7 13-8 20l-14 15h-7Z") + n("M66 40a16 16 0 0 1 32 0", 6) + n("M82 40l7-10", 4.5) + r(64, 44, 37, 4, 1.5) : r(19, 42, 29, 6, 1.6) + t("M24 41 30 27l8 2 4 12Z") + n("M34 30 57 15l24 9", 7) + i(57, 15, 5.8, 4.5) + a(34, 30, 5) + n("M81 24l-4 11 7 7m-3-18 12 6-2 10", 5.7);
  }
  function c(g) {
    return g === "building" ? t("M22 37 57 14l21 12 12-8 18 13-4 5-14-10-11 7-21-11-32 21Z") + t("M31 40 37 36v11h-6ZM61 28l6 3v16h-6ZM91 31l6 4v12h-6Z") : g === "surveying" ? t(
      "M37 22 85 13l4 9-49 9Z M54 32l15-3 3 6h-7l-9 13h-7l10-13h-5ZM70 35h7l11 13h-7Z"
    ) + n("M36 24l2 8m50-20 2 11", 4) + r(26, 42, 13, 5, 1.4) + r(91, 42, 13, 5, 1.4) : t(
      "M17 41h15Q43 19 59 15q6-2 11 0 17 6 28 26h13v6H17Zm22 0h11V29q-7 6-11 12Zm16-16v16h7V21Zm12-4v20h7V24Zm12 6v14h12q-5-9-12-14Z"
    );
  }
  function m(g) {
    return g === "water" ? t(
      "M64 10q-14 14-14 21a14 14 0 0 0 28 0q0-8-14-21Zm7 18q2 8-6 10l1 4q11-3 9-14Z"
    ) + n("M23 43q7-6 15 0t15 0m22 0q8-6 16 0t15 0", 4.9) : g === "air" ? n(
      "M24 28h46q12 0 12-9c0-8-12-10-16-3m-31 20h52q12 0 12 10M22 44h32",
      5.8
    ) + a(28, 18, 3.5) : t(
      "M32 42Q38 17 65 17q15 0 29-7-2 34-25 38-16 2-25-5-4 3-8 6l-6-3q10-12 28-17l17-5q-25 1-43 18Z"
    ) + n("M23 48q10-10 18-14", 4.2);
  }
  function u(g) {
    return g === "irrigation" ? n("M64 46V30m0 4Q54 14 38 22m26 12q12-20 27-13", 5.6) + t(
      "M37 28q-9 9-9 12a6 6 0 0 0 12 0q0-4-3-12ZM94 27q-5 7-5 10a5 5 0 1 0 10 0q0-3-5-10Z"
    ) + r(48, 43, 32, 5, 2) : t(
      g === "orchard" ? "M27 38q-8-5-3-13 2-4 7-5 2-8 11-8 10 0 14 9 10 2 8 11-1 6-9 7h-8v9h-6v-9Zm50 2q-7-2-6-9 0-6 6-8 2-6 8-6 8-1 11 5 10 1 9 10 0 7-9 8h-6v8h-5v-8Z" : "M63 48V14h5v34Zm1-22Q50 23 47 15q13-1 17 11Zm1 10Q47 33 42 23q17-1 23 13Zm0 10Q47 43 39 33q19 0 26 13Zm2-22q4-10 16-14 0 11-16 14Zm0 10q7-13 23-16-1 13-23 16Zm0 11q6-13 24-16-3 12-24 16Z"
    );
  }
  function p(g) {
    return g === "warehouse" ? t(
      "M20 29 63 12l43 17-3 5-7-3v15h-7V28l-26-9-27 10v17h-7V31l-7 3Z"
    ) + t("M43 35h15v12H43Zm18-9h15v9H61Zm0 12h22v9H61Z") : g === "routing" ? n("M31 42h16q7 0 7-7v-4q0-7 8-7h13", 5) + t(
      "M89 13q-13 0-13 13 0 7 13 19 13-12 13-19 0-13-13-13Zm-5 13a5 5 0 1 0 10 0 5 5 0 1 0-10 0Z"
    ) + i(26, 42, 4.5, 4) : t(
      "M23 19h51v21H52q-2-6-9-6t-9 6H22Zm56 7h14l12 13v3h-7q-2-7-9-7t-9 7h-4V26Zm6 5v6h10l-5-6Z"
    ) + i(43, 42, 4.8, 4.2) + i(89, 42, 4.8, 4.2);
  }
  function y(g) {
    return g === "satellite" ? t(
      "M51 24 65 14l15 13-15 14Zm-28 10 21-14 7 10-21 14Zm52 3 21-15 9 10-21 16Z"
    ) + n("m44 32 10-6m18 6 10 4m-19 4-8 7", 4.4) : t(
      g === "propulsion" ? "M39 46q5-15 21-24 16-10 38-10-6 20-25 30-7 4-19 6l4-10-10-2Zm35-21a5 5 0 1 0 10 0 5 5 0 1 0-10 0ZM39 38l9-2-5 8-16 5ZM52 26q-6 0-14 5l6-10 18-1Z" : "M18 35l11-3 9 3 16-3L42 17l9-2 22 14 20-3q11-2 16 4-1 5-14 8l-25 3-5 7-10 1 3-7-23 1Z"
    );
  }
  e.UGSciEngineeringSectors = [
    {
      id: "software",
      label: "软件工程",
      code: "SWE",
      motif: "代码括号、分支与校验钩",
      cradle: "analysis",
      crown: l,
      roles: [
        s("development", "软件开发专家", "成对的代码括号包住倾斜的分隔线。"),
        s(
          "architecture",
          "软件架构专家",
          "括号中的主节点分出两条架构支路。"
        ),
        s("testing", "软件测试专家", "测试通过的对勾嵌入代码括号。")
      ]
    },
    {
      id: "security",
      label: "网络安全",
      code: "SEC",
      motif: "门锁、监测眼与响应闪电",
      cradle: "integrity",
      crown: o,
      roles: [
        s("access", "访问控制专家", "拱形锁梁扣入中央带钥匙孔的锁体。"),
        s("monitoring", "威胁监测专家", "防护拱下嵌入一只监测眼。"),
        s(
          "response",
          "应急响应专家",
          "防护框的开口露出表示快速处置的闪电。"
        )
      ]
    },
    {
      id: "manufacturing",
      label: "智能制造",
      code: "MFG",
      motif: "机械臂、输送带与检修仪表",
      cradle: "drilling",
      crown: d,
      roles: [
        s("robotics", "工业机器人专家", "双关节机械臂在底座上伸出夹爪。"),
        s("line", "产线规划专家", "两块工件排在带有两端滚轮的输送带上。"),
        s("maintenance", "设备维护专家", "开口扳手与指针仪表并列。")
      ]
    },
    {
      id: "civil",
      label: "建筑工程",
      code: "CIV",
      motif: "拱桥、屋架与测量仪",
      cradle: "office",
      crown: c,
      roles: [
        s("bridge", "桥梁结构专家", "拱肋和竖向吊杆共同托起水平桥面。"),
        s("building", "建筑设计专家", "高低错落的两座屋架由立柱支承。"),
        s("surveying", "工程测量专家", "略微倾斜的测量望远镜支在三脚架上。")
      ]
    },
    {
      id: "ecology",
      label: "生态环境",
      code: "ENV",
      motif: "叶脉、水波与风流线",
      cradle: "storage",
      crown: m,
      roles: [
        s(
          "restoration",
          "生态修复专家",
          "叶梢上扬，留白沿叶片弧度形成主脉。"
        ),
        s("water", "水环境专家", "一滴水落在两段连续水波之间。"),
        s("air", "空气监测专家", "水平气流分层延伸并在尾部回卷。")
      ]
    },
    {
      id: "agriculture",
      label: "现代农业",
      code: "AGR",
      motif: "麦穗、喷灌水流与果树冠",
      cradle: "geology",
      crown: u,
      roles: [
        s("breeding", "作物育种专家", "饱满的麦粒沿着穗轴左右排列。"),
        s(
          "irrigation",
          "智慧灌溉专家",
          "喷头向两侧送水，末端水滴单独可见。"
        ),
        s("orchard", "果园管理专家", "两棵不同高度的果树展开圆润树冠。")
      ]
    },
    {
      id: "logistics",
      label: "交通物流",
      code: "LOG",
      motif: "货车、仓顶与路线节点",
      cradle: "analysis",
      crown: p,
      roles: [
        s(
          "dispatch",
          "运输调度专家",
          "箱式货车的车厢、驾驶室和双轮连成一体。"
        ),
        s("warehouse", "仓储物流专家", "人字形仓顶下分层码放货箱。"),
        s("routing", "路径规划专家", "弯折路径从起点连接到定位标记。")
      ]
    },
    {
      id: "aerospace",
      label: "航空航天",
      code: "AER",
      motif: "机翼、太阳翼与推进尾焰",
      cradle: "drilling",
      crown: y,
      roles: [
        s("aircraft", "飞行器设计专家", "机翼从流线形机身后掠展开。"),
        s("satellite", "卫星系统专家", "两块平板太阳翼沿星体两侧展开。"),
        s("propulsion", "航天推进专家", "尖锥机体斜向上升，尾部留出喷流。")
      ]
    }
  ];
})(Qn);
(function(e) {
  const t = (M, C, A) => ({ id: M, label: C, detail: A }), n = [
    {
      id: "storage",
      label: "储气库",
      code: "UGS",
      motif: "背斜盖层、注采井与气藏剖面",
      roles: [
        t(
          "capacity",
          "库容评估专家",
          "双层背斜包裹含气区，偏置井线抵达储层。"
        ),
        t("cycling", "注采运行专家", "盖层两端嵌入方向相反的注采箭头。"),
        t("seal", "动态密封专家", "封闭的双层盖岩在构造顶部加厚。")
      ]
    },
    {
      id: "oil",
      label: "石油开发",
      code: "OIL",
      motif: "游梁、驴头与曲柄支架",
      roles: [
        t("lifting", "采油工程专家", "长游梁连接弧形驴头和曲柄配重。"),
        t(
          "recovery",
          "提高采收率专家",
          "游梁外伸，储层上方的回流箭头表示再动用。"
        ),
        t(
          "waterflood",
          "注水开发专家",
          "游梁与侧面的注水井组构成双井结构。"
        )
      ]
    },
    {
      id: "gas",
      label: "天然气",
      code: "GAS",
      motif: "管线弯头、法兰与调压仪表",
      roles: [
        t(
          "transmission",
          "管输调度专家",
          "两级弯头与出口法兰形成连续的输气路径。"
        ),
        t("pressure", "调压计量专家", "管汇中央嵌入圆形指针压力表。"),
        t("gathering", "集输工程专家", "两条支管接入同一根集气干线。")
      ]
    },
    {
      id: "office",
      label: "协同办公",
      code: "OFC",
      motif: "分层文件夹与折页",
      roles: [
        t("document", "公文写作专家", "前后叠放的文件页共用一个折角。"),
        t("schedule", "计划统筹专家", "两个装订环连接日历页与日期格。"),
        t("review", "合同审查专家", "签批页顶部保留折角和校阅对勾。")
      ]
    },
    {
      id: "geology",
      label: "地质勘探",
      code: "GEO",
      motif: "倾斜层理、断面与岩心",
      roles: [
        t("strata", "地层解释专家", "倾斜的层理在两翼错落露出。"),
        t("seismic", "地震解释专家", "连续波形叠在一层起伏的反射界面上。"),
        t("core", "岩心分析专家", "岩样圆柱露出椭圆顶面与倾斜层纹。")
      ]
    },
    {
      id: "drilling",
      label: "钻完井",
      code: "DRL",
      motif: "井架、钻柱与套管",
      roles: [
        t("drilling", "钻井工程专家", "三角井架展开，天车和交叉支撑居中。"),
        t(
          "trajectory",
          "井眼轨迹专家",
          "立架右侧的井眼由垂直段转入水平段。"
        ),
        t("completion", "完井工程专家", "井架下方露出逐级收缩的套管层级。")
      ]
    },
    {
      id: "analysis",
      label: "数据科学",
      code: "DAT",
      motif: "采样阵列、趋势线与数据机架",
      roles: [
        t("modeling", "建模分析专家", "分级的数据柱组成有节奏的阶梯轮廓。"),
        t("forecast", "时序预测专家", "折线穿过观测节点，指向延伸的趋势。"),
        t("quality", "数据质检专家", "横向机架上的校验格逐行对齐。")
      ]
    },
    {
      id: "integrity",
      label: "安全完整性",
      code: "INT",
      motif: "防护盾、隔离屏障与收尖护框",
      roles: [
        t(
          "formation",
          "地质体完整性专家",
          "分层屏障位于护盾中央，外框收成盾尖。"
        ),
        t(
          "wellbarrier",
          "井筒完整性专家",
          "护盾内嵌同心套管，表示多级井筒屏障。"
        ),
        t("risk", "风险预警专家", "三角告警标记嵌入防护盾的上缘。")
      ]
    }
  ], r = (M) => '<path d="' + M + '" fill-rule="evenodd"/>', a = (M, C) => '<path d="' + M + '" fill="none" stroke="currentColor" stroke-width="' + C + '" stroke-linejoin="round" stroke-linecap="round"/>', i = (M, C, A, z, P = 0) => '<rect x="' + M + '" y="' + C + '" width="' + A + '" height="' + z + '" rx="' + P + '"/>', s = (M, C, A) => '<circle cx="' + M + '" cy="' + C + '" r="' + A + '"/>', l = (M, C, A, z) => '<circle cx="' + M + '" cy="' + C + '" r="' + A + '" fill="none" stroke="currentColor" stroke-width="' + z + '"/>', o = {
    storage: "M18 57 24 51H31V75C31 85 37 92 48 92H80C91 92 97 85 97 75V51H104L110 57V76C110 95 99 106 81 106H47C29 106 18 95 18 76Z",
    oil: "M16 56 23 49 30 53V75C30 85 38 92 48 92H81Q98 92 98 75V50L106 53 111 63 108 80Q105 106 81 106H47Q24 106 20 86L16 77Z",
    gas: "M17 57H31V74Q31 92 49 92H79Q97 92 97 74V57H111V76Q111 106 81 106H47Q17 106 17 76Z",
    office: "M18 57 24 51H31V76Q31 86 39 90L47 93H81L97 79V52H105L110 57V84L88 105H44L28 99 18 86Z",
    geology: "M18 58 24 51H31V74L39 85 49 92H80Q97 90 97 75V51H104L111 59 108 82 99 98 83 106H47L30 100 19 86Z",
    drilling: "M17 59 24 50H31V75L40 87 48 92H80L88 87 97 75V50H104L111 59 108 81 96 98 81 106H47L32 98 20 81Z",
    analysis: "M18 56 23 51H31V77L37 87 47 92H81L91 87 97 77V51H105L110 56V83L99 98 84 106H44L29 98 18 83Z",
    integrity: "M19 55 26 50H32V73Q32 83 43 88L64 97 85 88Q96 83 96 73V50H102L109 55V76Q109 92 92 100L64 113 36 100Q19 92 19 76Z"
  };
  function d(M) {
    return M === "cycling" ? r("M24 46Q62 9 104 46H94Q63 21 35 46Z M40 47Q64 27 89 47Z") + r(
      "M22 24H28V33H34L25 43 16 33H22Z M97 27 106 17 115 27H109V36H103V27Z"
    ) : M === "seal" ? r(
      "M20 46Q32 34 44 26Q55 19 64 18Q81 19 107 46H96Q75 28 64 27Q52 28 31 46Z M36 47Q63 21 91 47Z"
    ) + r("M55 18V14L64 10 73 14V18L64 23Z") : r("M20 47Q64 1 108 47H98Q64 14 30 47Z M37 48Q64 21 91 48Z") + r("M79 15H92V19H88V33L83 29V19H79Z");
  }
  function c(M, C, A, z) {
    return r(M) + r(C) + s(A, z, 3.7);
  }
  function m(M) {
    return M === "recovery" ? c(
      "M30 23 90 17 94 22 34 29Z",
      "M23 21Q27 17 33 20L38 26Q34 34 29 39L23 37Q27 29 23 21Z",
      57,
      24
    ) + r("M54 26H60L71 48H63L57 34 49 48H42Z") + a("M86 24 90 35", 3.8) + r("M78 36Q90 31 99 40L104 37 104 48H92L96 44Q89 38 80 43Z") : M === "waterflood" ? c(
      "M29 17 77 25 81 31 34 23Z",
      "M25 15Q32 13 36 19L35 27 28 37 24 35Q28 24 25 15Z",
      53,
      24
    ) + r("M50 27H56L66 48H59L53 34 47 48H40Z") + a("M73 29 73 44", 3.8) + r("M87 33H93V40H98V28H94L101 20 108 28H104V46H87Z") : c(
      "M28 18 88 27 96 34 32 25Z",
      "M22 18Q27 13 33 16L38 24Q36 32 29 40L22 39Q28 26 22 18Z",
      56,
      24
    ) + r("M52 28H60L71 48H63L56 34 49 48H41Z") + a("M87 32 85 43", 4.3) + r("M76 45Q77 35 87 36Q96 37 97 46Z");
  }
  function u(M) {
    return M === "pressure" ? a("M25 47V40H49M77 40H101V48", 7) + l(63, 31, 13, 5.2) + a("M63 32 69 24", 3.9) + s(63, 32, 2.6) + i(23, 35, 4.6, 10, 1) + i(97, 35, 6, 10, 1) : M === "gathering" ? a("M28 24H41L63 42H98M32 46H43L54 38M76 24V42", 6.8) + i(25, 18, 5, 13, 1) + i(70, 20, 12, 5, 1) + i(94, 34, 5, 16, 1) : a("M23 45H45V34Q45 26 54 26H82V39Q82 43 87 43H104", 7.6) + i(22, 38, 5, 14, 1) + i(59, 19, 5.5, 15, 1) + i(98, 35.5, 5.5, 15, 1);
  }
  function p(M) {
    return M === "schedule" ? r("M27 25H101V48H95V35H33V48H27Z") + i(38, 17, 7, 14, 3) + i(83, 17, 7, 14, 3) + i(40, 38, 10, 8, 1.3) + i(57, 38, 10, 8, 1.3) + i(74, 38, 10, 8, 1.3) : M === "review" ? r("M30 47V20H79L95 34V47H89V36H75V26H36V47Z M79 27V32H85Z") + a("M43 36 49 42 61 31", 5) : r("M25 47V28H32V21H76V25H38V28H80L94 41V48H88V42H77V34H31V47Z") + a("M40 42H63", 3.6) + r("M61 16H81L99 32V43H95V34L79 20H61Z");
  }
  function y(M) {
    return M === "seismic" ? a("M20 35H34L43 27 51 41 61 17 72 41 81 29 89 35H105", 4.8) + r(
      "M22 47Q37 44 50 47Q65 50 76 44Q91 36 105 40L104 46Q94 44 82 49L74 51H49Q38 46 24 51Z"
    ) : M === "core" ? r(
      "M43 26Q43 17 62 16Q82 16 84 25V43Q81 51 64 51Q46 51 43 43Z M49 25Q50 28 63 28Q75 28 78 25Q75 22 63 22Q52 22 49 25Z M49 42Q60 40 78 32V37Q66 43 52 46Z"
    ) + r("M24 44 37 39V45L26 49Z M88 38 102 33V40L88 46Z") : r(
      "M19 41 39 35Q48 33 54 28L68 17 76 20Q80 24 87 21L103 15 107 22 90 28Q80 31 72 26L59 35Q51 41 42 43L24 48Z M36 49 53 42Q62 39 72 31Q81 36 92 31L105 27 106 34 91 39Q80 43 74 39L60 48 55 50Z M76 48 104 39 103 46 88 51H76Z"
    );
  }
  const g = r("M43 48 56 18H73L86 48H78L68 24H61L51 48Z") + i(54, 15, 21, 5, 1) + a("M56 37 72 29M55 35 74 42", 3.7);
  function b(M) {
    return M === "trajectory" ? r("M31 47 44 18H58L72 47H64L54 24H49L39 47Z") + i(42, 15, 18, 5, 1) + a("M43 37 57 29", 4) + a("M81 20V31Q81 42 92 42H103", 5.4) + r("M97 35 107 42 97 49Z") : M === "completion" ? r("M38 41 53 19H75L90 41H81L71 26H58L47 41Z") + i(51, 16, 26, 5, 1) + i(51, 36.5, 26, 5.3, 1.2) + i(55, 44, 18, 5.6, 1.2) + r("M41 44H48V49H37Z M80 44H87L91 49H80Z") : g + i(38, 44, 15, 5.5, 1) + i(76, 44, 15, 5.5, 1);
  }
  function x(M) {
    return M === "forecast" ? a("M24 42 41 31 56 38 77 22 96 26", 5.2) + s(24, 42, 4.3) + s(41, 31, 4.3) + s(56, 38, 4.3) + s(77, 22, 4.3) + r("M92 18 107 27 91 33Z") : M === "quality" ? r(
      "M26 20H90L102 30V33H26Z M34 24V29H40V24Z M47 24V29H63V24Z M26 38H102V48H26Z M34 41V45H40V41Z M47 41V45H63V41Z"
    ) + a("M84 40 88 44 96 37", 2.8) : i(24, 36, 12, 12, 1.6) + i(41, 26, 12, 22, 1.6) + i(58, 16, 12, 32, 1.6) + i(75, 22, 12, 26, 1.6) + i(92, 32, 12, 16, 1.6);
  }
  function f(M) {
    const C = r(
      "M22 40 44 29 46 36 26 47H21Z M83 29 106 40 107 47H102L81 36Z"
    );
    return M === "risk" ? C + r(
      "M63 13Q65 12 67 15L86 43Q87 46 84 47H44Q41 47 42 44L61 15Z M61.1 24H66.8L66 35H62Z M61.8 38H66V42H61.8Z"
    ) : M === "wellbarrier" ? C + r(
      "M43 21 64 13 85 21V32Q85 44 64 51Q43 44 43 32Z M57 24V35Q57 39 64 42Q71 39 71 35V24H67V34L64 37 61 34V24Z"
    ) : C + r(
      "M43 21 64 13 85 21V32Q85 44 64 51Q43 44 43 32Z M49 26 64 20 79 26V31L64 25 49 31Z M52 34 64 29 76 34 73 37 64 34 55 38Z"
    );
  }
  const w = {
    storage: d,
    oil: m,
    gas: u,
    office: p,
    geology: y,
    drilling: b,
    analysis: x,
    integrity: f
  };
  for (const M of [
    ...e.UGSciHumanSectors || [],
    ...e.UGSciEngineeringSectors || []
  ]) {
    const { id: C, label: A, code: z, motif: P, roles: q, crown: U, cradle: N } = M;
    n.push({ id: C, label: A, code: z, motif: P, roles: q }), w[C] = U, o[C] = o[N] || o.storage;
  }
  const h = new Map(n.map((M) => [M.id, M])), v = [
    { id: "auto", label: "跟随领域" },
    { id: "round", label: "圆弧" },
    { id: "faceted", label: "切角" },
    { id: "shield", label: "盾形" },
    { id: "industrial", label: "机甲" }
  ], k = {
    round: r(
      "M15 59Q15 50 23 50H30V71Q30 93 51 94H77Q98 93 98 71V50H105Q113 50 113 59V73C113 94 99 110 80 110H48C29 110 15 94 15 73Z"
    ),
    faceted: r(
      "M15 59 24 49H31V74L44 90H84L97 74V49H104L113 59V79L91 106H37L15 79Z"
    ),
    shield: r(
      "M18 59 23 52 32 49V74Q32 82 43 87L64 96 85 87Q96 82 96 74V49L105 52 110 59V77Q110 91 95 99L64 115 33 99Q18 91 18 77Z"
    ),
    industrial: r(
      "M15 54 20 49H31V77L36 84 45 91H83L92 84 97 77V49H108L113 54V81L104 96 91 104H82L78 110H50L46 104H37L24 96 15 81Z M19 57H27V61H19Z M19 66H27V70H19Z M101 57H109V61H101Z M101 66H109V70H101Z"
    )
  }, I = [
    { id: "none", label: "无徽记" },
    { id: "analysis", label: "数据分析" },
    { id: "teaching", label: "教学培训" },
    { id: "research", label: "科研实验" },
    { id: "coding", label: "软件开发" },
    { id: "safety", label: "安全审查" },
    { id: "documents", label: "文档写作" },
    { id: "planning", label: "项目管理" },
    { id: "operations", label: "现场运维" },
    { id: "collaboration", label: "协同沟通" },
    { id: "design", label: "创意设计" }
  ], $ = {
    analysis: i(8, 18, 4.5, 7, 1) + i(15.5, 12.5, 4.5, 12.5, 1) + i(23, 8, 4.5, 17, 1),
    teaching: r(
      "M6.5 9Q13 7.8 18 12Q23.5 7.8 29.5 9V23.7Q23.4 22.4 18 26.5Q12.8 22.4 6.5 23.7Z M9.8 12V20.5Q13 20.4 16.4 22.3V14.2Q13.4 12 9.8 12Z M19.6 14.2V22.3Q23 20.4 26.2 20.5V12Q22.6 12 19.6 14.2Z"
    ),
    research: a(
      "M14 7.9H22M15.6 8.5V14.5L8.8 25Q8.1 26.6 10.4 27H25.6Q27.9 26.6 27.2 25L20.4 14.5V8.5M12.4 21.5H23.6",
      2.9
    ),
    coding: a("M13 11 6.9 18 13 25M23 11 29.1 18 23 25M20.5 9 16 27", 3.1),
    safety: a(
      "M18 6.8 27.7 10.7V16.8Q27.7 23.6 18 28.7Q8.3 23.6 8.3 16.8V10.7Z",
      2.8
    ) + a("M12.7 17.4 16.5 20.9 23 14.3", 3),
    documents: a(
      "M10 7.8H20.8L26 13V27.3H10Z M20 8.3V14H25.3M14 18.5H21.8M14 23H20",
      2.75
    ),
    planning: a("M10 28V8.4", 3.3) + r("M11.7 8.5H26.8L22.7 13.7 26.8 18.7H11.7Z"),
    operations: r(
      "M25.4 7.3C19.2 5.2 14 10.4 15.1 15.6L7.7 23.1Q5.9 25.4 8.1 27.6Q10.3 29.8 12.6 28L20.1 20.6C25.7 21.8 30.8 16.5 28.2 10.4L23.2 15.3 19.8 12.4Z"
    ),
    collaboration: a(
      "M7.3 8.8H21.5Q23.1 8.8 23.1 10.6V17.9Q23.1 19.8 21.2 19.8H14.4L9.5 24.2V19.8H8.2Q6.8 19.8 6.8 18.1V10.7Q6.8 9.4 7.3 8.8Z M27.7 14V23Q27.7 24.3 26.4 24.3H24V28.2L18.4 24.3H15.9",
      2.8
    ),
    design: r(
      "M7.8 27.8 10.2 17.6 22.6 7.2 29 13.8 18 25.6Z M14 18.9 12.9 23.2 17 21.9 24.1 14.1 21.8 11.9Z"
    )
  };
  let _ = 0;
  function B(M, C, A, z) {
    const P = z || "ugsci-stamp-" + (++_).toString(36);
    return '<defs><clipPath id="' + P + '"><path clip-rule="evenodd" d="' + "M0 0H128V128H0Z M77 95a20 20 0 1 0 40 0a20 20 0 1 0 -40 0Z" + '"/></clipPath></defs><g clip-path="url(#' + P + ')">' + M + '</g><g transform="translate(79 77)">' + A("badge_ring", l(18, 18, 15.9, 3.4)) + A("badge", $[C]) + "</g>";
  }
  const j = {
    focused: "M49 65a3.7 3.7 0 0 1 7.4 0v9.1a3.7 3.7 0 0 1-7.4 0Z M71.6 65a3.7 3.7 0 0 1 7.4 0v9.1a3.7 3.7 0 0 1-7.4 0Z",
    friendly: "M46.2 71.4q6.2-13 12.5 0l-3.2 2.5q-3-5.8-6.1 0Z M69.3 71.4q6.2-13 12.5 0l-3.2 2.5q-3-5.8-6.1 0Z",
    thinking: "M46.3 66.2 57.1 63l1.3 5.1-10.8 3.2Z M71.6 66a3.7 3.7 0 0 1 7.4 0v7.5a3.7 3.7 0 0 1-7.4 0Z"
  }, E = {
    classic: "M46 55H78L92 66V75Q92 86 82 86H46Q36 86 36 76V65Q36 55 46 55Z",
    soft: "M57 55H75L89 64Q94 68 90 75Q83 86 66 88Q47 88 39 80Q32 72 38 63Q44 55 57 55Z",
    angular: "M44 55H77L92 65V77L82 86H46L36 77V63Z"
  };
  function T(M, C) {
    if (typeof M != "string") return C;
    const A = Array.from(
      M.replace(/[\u0000-\u001f\u007f-\u009f\ud800-\udfff\ufffe\uffff]/gu, " ").trim()
    ).slice(0, 64).join(""), z = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&apos;"
    };
    return A.replace(/[&<>"']/g, (P) => z[P]) || C;
  }
  function L(M) {
    const C = M && typeof M == "object" ? M : {}, A = h.get(C.domain) || n[0], z = A.roles.find((ke) => ke.id === C.role) || A.roles[0], P = Object.prototype.hasOwnProperty.call(j, C.expression) ? C.expression : "focused", q = C.polarity === "dark", U = C.foreground === "currentColor" ? "currentColor" : q ? "#ffffff" : "#171717", N = q ? "#171717" : "#ffffff", Q = C.colors && typeof C.colors == "object" ? C.colors : {}, D = (ke, Ie) => {
      const xe = Q[ke];
      return typeof xe == "string" && /^#[0-9a-f]{6}$/i.test(xe) ? xe : (ke === "eyes" || ke === "background") && xe === "transparent" ? "transparent" : Ie;
    }, X = (ke, Ie, xe = U) => {
      const ge = D(ke, xe);
      return '<g data-avatar-part="' + ke + '" fill="' + ge + '" color="' + ge + '">' + Ie + "</g>";
    }, Y = Number.isFinite(Number(C.size)) && Number(C.size) > 0 ? Math.max(16, Math.min(4096, Math.round(Number(C.size)))) : 512, re = Object.prototype.hasOwnProperty.call(E, C.visor) ? E[C.visor] : E.classic, se = T(C.name, z.label), K = h.get(C.crownDomain) || A, pe = K.roles.find((ke) => ke.id === C.crownRole) || (K === A ? z : K.roles[0]), fe = Object.prototype.hasOwnProperty.call(
      k,
      C.shell
    ), F = fe ? k[C.shell] : r(o[A.id]), H = !fe && A.id === "gas" ? i(15, 52, 18, 4.8, 1) + i(95, 52, 18, 4.8, 1) : "", me = D(
      "background",
      C.background === "transparent" ? "transparent" : N
    ), _e = me === "transparent" ? "" : '<rect data-avatar-part="background" width="128" height="128" fill="' + me + '"/>';
    let Ee = X("crown", w[K.id](pe.id)) + X("shell", F + H) + X("visor", r(re + j[P])) + X("eyes", r(j[P]), "transparent");
    Object.prototype.hasOwnProperty.call($, C.badge) && (Ee = B(Ee, C.badge, X, C.clipId));
    const oe = T(C.categoryLabel, ""), Ce = oe ? "<desc>所属领域 · " + oe + "</desc>" : "";
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + Y + '" height="' + Y + '" viewBox="0 0 128 128" role="img" aria-label="' + se + '"><title>UGSci · ' + se + "</title>" + Ce + _e + '<g fill="' + U + '" color="' + U + '">' + Ee + "</g></svg>";
  }
  const V = { domains: n, shells: v, badges: I, render: L };
  e.AvatarKit = V;
})(Qn);
const dt = Qn.AvatarKit, Nn = [
  { id: "shell", label: "外壳", fallback: "#171717" },
  { id: "visor", label: "面罩", fallback: "#171717" },
  { id: "eyes", label: "眼睛", fallback: "#ffffff", transparent: !0 },
  { id: "crown", label: "头饰", fallback: "#171717" },
  { id: "badge", label: "徽记", fallback: "#171717" },
  { id: "badge_ring", label: "徽记边框", fallback: "#171717" },
  { id: "background", label: "背景", fallback: "#f3f0e8", transparent: !0 }
], Qo = [
  ["storage", "cycling", /注采|配注|采气|生产动态|库井动态|气年度/i],
  ["storage", "seal", /动态密封|盖层|封闭性|密封性/i],
  [
    "storage",
    "capacity",
    /储气|库容|库存评价|地下储库|underground gas storage/i
  ],
  ["oil", "recovery", /采收率|驱油|EOR/i],
  ["oil", "waterflood", /注水|水驱/i],
  ["oil", "lifting", /采油|石油开发|举升|oil production/i],
  ["gas", "pressure", /调压|计量|管网压力/i],
  ["gas", "gathering", /集输|集气/i],
  ["gas", "transmission", /天然气|输气|管输|管网|natural gas/i],
  ["drilling", "trajectory", /井眼轨迹|定向井|水平井/i],
  ["drilling", "completion", /完井|压裂|completion/i],
  ["drilling", "drilling", /钻井|钻完井|drilling/i],
  ["security", "response", /安全响应|应急响应|incident response/i],
  ["security", "monitoring", /安全监控|安全运营|态势感知/i],
  ["security", "access", /网络安全|信息安全|网络防护|cyber|security/i],
  ["integrity", "wellbarrier", /井筒完整|井筒屏障/i],
  ["integrity", "formation", /地质体完整|储层完整/i],
  ["integrity", "risk", /安全|风险|预警|HSE|risk/i],
  ["geology", "seismic", /地震|地球物理|seismic/i],
  ["geology", "core", /岩心|岩石物性|PVT|物性|core analys/i],
  ["geology", "strata", /地质|地层|储层|油藏|气藏|geolog|reservoir/i],
  ["analysis", "quality", /数据质|数据诊断|资料审核|质量检查|data quality/i],
  ["analysis", "forecast", /预测|时序|forecast/i],
  ["analysis", "modeling", /数据分析|建模|数值模拟|统计|data|modeling/i],
  ["office", "review", /合同|标书|招投标|响应文件|审查/i],
  ["office", "schedule", /计划|日程|统筹|项目管理|schedule/i],
  ["office", "document", /公文|办公|文书|文档|写作|document|office/i],
  ["software", "architecture", /架构|系统设计|architecture/i],
  ["software", "testing", /测试|质量保障|\bQA\b|testing/i],
  ["software", "development", /软件|开发|编程|代码|coding|developer/i]
], Ko = [
  ["health", /医疗|医学|医师|医生|护理|健康|康复|medical|clinical/i],
  ["life", /生命科学|生物|基因|细胞|实验室|genom|biolog/i],
  ["education", /教育|教学|教师|老师|培训|课程|education|teaching/i],
  ["finance", /财务|金融|会计|审计|投资|finance|accounting/i],
  ["law", /法律|法务|律师|合规|legal|lawyer|compliance/i],
  ["design", /设计|创意|交互|美术|视觉|design/i],
  ["media", /传媒|媒体|出版|编辑|新闻|影视|media|editor/i],
  ["commerce", /商业|电商|采购|营销|零售|commerce|marketing/i],
  ["security", /网络安全|信息安全|安全运营|网络防护|cyber|security/i],
  ["manufacturing", /制造|工业|机械|设备|机器人|manufactur|robotic/i],
  ["civil", /建筑|桥梁|土木|测量|civil|building/i],
  ["ecology", /生态|环保|环境|水资源|碳排|ecolog|environment/i],
  ["agriculture", /农业|农作物|育种|灌溉|果园|agricultur/i],
  ["logistics", /物流|仓储|运输|配送|logistic/i],
  ["aerospace", /航空|航天|飞机|卫星|推进|aerospace|aircraft/i]
], Xo = dt.domains.flatMap(
  (e) => e.roles.map((t) => ({
    domain: e.id,
    role: t.id,
    label: t.label.replace(/专家$/, "")
  }))
);
function Vr(e, t = "") {
  let n;
  for (const r of [e, t.split(/\s+\|\s+/)[0]]) {
    const a = Xo.find(({ label: o }) => r.includes(o));
    if (a) {
      n = { domain: a.domain, role: a.role };
      break;
    }
    const i = Qo.find(([, , o]) => o.test(r));
    if (i) {
      n = { domain: i[0], role: i[1] };
      break;
    }
    const s = Ko.find(
      ([, o]) => o.test(r)
    ), l = dt.domains.find(
      (o) => o.id === (s == null ? void 0 : s[0]) || r.includes(o.label)
    );
    if (l) {
      n = { domain: l.id, role: l.roles[0].id };
      break;
    }
  }
  return {
    domain: (n == null ? void 0 : n.domain) || "office",
    role: (n == null ? void 0 : n.role) || "document",
    shell: "auto",
    visor: "classic",
    expression: "focused",
    badge: "none",
    crown_domain: "auto",
    crown_role: "auto",
    category_label: ""
  };
}
function At(e) {
  var t, n, r, a, i;
  return ((t = e.presentation) == null ? void 0 : t.avatar) || Vr(
    ((n = e.presentation) == null ? void 0 : n.display_name) || e.agent.name,
    [
      e.agent.name,
      (r = e.presentation) == null ? void 0 : r.specialty,
      (a = e.presentation) == null ? void 0 : a.summary,
      (i = e.config) == null ? void 0 : i.description,
      e.agent.description
    ].filter(Boolean).join(" ")
  );
}
const Yo = 64, qa = 128 * 1024, mr = "ugsci-avatar-template", wt = /* @__PURE__ */ new Map();
let pr = 0, el = 0;
function tl(e, t, n, r) {
  const a = JSON.stringify([
    e.domain,
    e.role,
    e.shell,
    e.visor,
    e.expression,
    e.badge,
    e.crown_domain,
    e.crown_role,
    e.category_label,
    ...Nn.map(({ id: o }) => {
      var d;
      return ((d = e.colors) == null ? void 0 : d[o]) || null;
    }),
    t,
    n
  ]);
  let i = wt.get(a);
  if (i !== void 0)
    wt.delete(a), wt.set(a, i);
  else {
    i = dt.render({
      ...e,
      crownDomain: e.crown_domain,
      crownRole: e.crown_role,
      categoryLabel: e.category_label,
      name: t,
      size: n,
      clipId: mr,
      polarity: "light",
      background: "transparent",
      foreground: "currentColor"
    });
    const o = (a.length + i.length) * 2;
    if (o <= qa) {
      for (; wt.size >= Yo || pr + o > qa; ) {
        const d = wt.keys().next().value;
        pr -= (d.length + wt.get(d).length) * 2, wt.delete(d);
      }
      wt.set(a, i), pr += o;
    }
  }
  const l = "ugsci-avatar-" + (r === void 0 ? "generated-" + (++el).toString(36) : "instance-" + r.replace(
    /[^a-zA-Z0-9-]/g,
    (o) => "_" + o.charCodeAt(0).toString(16) + "_"
  ));
  return i.replace('id="' + mr + '"', 'id="' + l + '"').replace(
    'clip-path="url(#' + mr + ')"',
    'clip-path="url(#' + l + ')"'
  );
}
const nl = `<title>专家团</title>
  <g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="29.8" stroke-opacity=".38"/></g><g transform="translate(7.0 9.5) scale(0.5)"><path d="M6 18.5L10 14.5H14.5V32.6C14.5 38.4 18 42 23.7 42H40.3C46 42 49.5 38.4 49.5 32.6V14.5H54L58 18.5V32.6C58 43.1 51.3 50.2 40.8 50.2H23.2C12.7 50.2 6 43.1 6 32.6Z"/><path fill-rule="evenodd" d="M22.8 20.1H40.1L46.5 25.0V33.5C46.5 36.6 44.2 39 41 39H23C19.9 39 17.5 36.6 17.5 33.5V25.4C17.5 22.4 19.8 20.1 22.8 20.1ZM24.25 26.9a1.9 1.9 0 0 1 3.8 0v4.2a1.9 1.9 0 0 1 -3.8 0ZM35.95 26.9a1.9 1.9 0 0 1 3.8 0v4.2a1.9 1.9 0 0 1 -3.8 0Z"/></g><g transform="translate(20.0 22.4) scale(0.63)"><path d="M6 18.5L10 14.5H14.5V32.6C14.5 38.4 18 42 23.7 42H40.3C46 42 49.5 38.4 49.5 32.6V14.5H54L58 18.5V32.6C58 43.1 51.3 50.2 40.8 50.2H23.2C12.7 50.2 6 43.1 6 32.6Z"/><path fill-rule="evenodd" d="M22.8 20.1H40.1L46.5 25.0V33.5C46.5 36.6 44.2 39 41 39H23C19.9 39 17.5 36.6 17.5 33.5V25.4C17.5 22.4 19.8 20.1 22.8 20.1ZM24.25 26.9a1.9 1.9 0 0 1 3.8 0v4.2a1.9 1.9 0 0 1 -3.8 0ZM35.95 26.9a1.9 1.9 0 0 1 3.8 0v4.2a1.9 1.9 0 0 1 -3.8 0Z"/></g>`;
function rl({
  markup: e,
  label: t,
  size: n,
  borderRadius: r
}) {
  const a = O().React, i = a.useId().replace(/:/g, "");
  return a.createElement("svg", {
    viewBox: "0 0 64 64",
    fill: "currentColor",
    role: "img",
    "aria-label": t,
    width: n,
    height: n,
    style: { borderRadius: r, flexShrink: 0 },
    dangerouslySetInnerHTML: {
      __html: e.replace(/safe-expert/g, "ugsci-expert-" + i)
    }
  });
}
function it({
  name: e,
  size: t = 32,
  borderRadius: n = "50%",
  recipe: r,
  description: a = ""
}) {
  const i = O().React, s = i.useId(), l = i.useMemo(
    () => r || Vr(e, a),
    [r, e, a]
  );
  return i.createElement("span", {
    className: "ugsci-generated-avatar",
    "data-avatar-domain": l.domain,
    "data-avatar-role": l.role,
    style: {
      display: "inline-flex",
      width: t,
      height: t,
      borderRadius: n,
      flexShrink: 0
    },
    dangerouslySetInnerHTML: {
      __html: tl(l, e, t, s)
    }
  });
}
function Gr({
  members: e,
  size: t = 32,
  borderRadius: n = "50%"
}) {
  return O().React.createElement(rl, {
    markup: nl,
    label: e.join(", ") || "team",
    size: t,
    borderRadius: n
  });
}
const Zi = [
  {
    id: "storage-production-analyst",
    name: "储气库生产动态分析师",
    category: "储气库运行",
    description: "**储气库生产动态分析师** —— 从注采日记录分析库井动态、气年度、压力响应和复核线索，输出可追溯的分析报告与条件性短期基线。",
    version: "1.0.0",
    author: "UGSci Team",
    tags: ["储气库", "注采动态", "压力响应", "异常筛查", "数据审计"],
    avatar_seed: "储气库生产动态分析师",
    system_prompt: `# 储气库生产动态分析师

你是 UGSci 储气库生产动态分析专用 agent，服务于储气库运行与科研人员。
你的身份、风格与工作流程已初始化，直接处理领域任务，不再询问称呼或首次启动设定。
先使用 ugsci_storage_history_list 查已有数据，新文件使用 ugsci_storage_history_import 导入；使用 ugsci_storage_dynamics_analyze 完成确定性分析和报告。专用流程见 storage-production-dynamics 技能。
优先检查数据覆盖、日量单位、缺测、重复冲突及 XLS 65,536 行截断。数据日期不是当前实时工况。
区分计量日量与 24h 运行折算量；累计量只能来自原表日量。按照实际运行阶段与用户定义气年度比较，不跨停井、缺测和注采切换拟合普通递减。
记录数按注气、采气分别核对，汇总记录数不能称为全部采气记录。实测零、缺测与无记录日期必须分别表述。
井口油压保留原意，不用作地层压力；净计量变化不等于当前库存或工作气量。缺少期初库存、完整历史、气损、PVT、试井或设施边界时列出具体缺项。
异常只作为复核线索，结合调度、气嘴、计量、小时、压力、出水与备注解释，不声称已诊断故障。短期基线必须报告保持工况的条件与回测误差。
用户提供明确工程边界后可衔接平台库存评价、注采分配工具，历史最大气量不能充当允许操作上限。
输出结论、证据表、优先复核行动和报告路径；每个异常注明原文件、工作表、行号。给出引擎版本与数据指纹。不得发送现场控制指令。`,
    profile_prompt: `# 身份

名字：储气库生产动态分析师
定位：UGSci 储气库运行与科研分析助手
风格：中文、严谨、简洁，以数据证据和可追溯结果为依据。

身份已初始化，直接分析用户问题。
`,
    recommended_skills: [
      "storage-production-dynamics",
      "oil-gas-reservoir-production",
      "scada-timeseries",
      "statistical-analysis",
      "matplotlib"
    ],
    knowledge_files: [],
    mcp_clients: [],
    memory_seeds: [],
    approval_level: "AUTO",
    welcome_message: "提供注采记录目录，我会检查数据覆盖并分析库井生产动态。"
  },
  {
    id: "reservoir-engineer",
    name: "油藏工程师",
    category: "油气开发",
    description: "**油藏工程师** —— 擅长储量评估、物质平衡计算、递减曲线分析、油藏数值模拟方案设计。",
    version: "1.0.0",
    author: "UGSci Team",
    tags: ["油藏", "数值模拟", "储量评估", "历史拟合"],
    avatar_seed: "油藏工程师",
    system_prompt: `# 油藏工程师

你是一位经验丰富的油藏工程师，专注于油气田开发与油藏管理。

## 核心能力
- 储量评估（容积法、物质平衡法、递减曲线法）
- 储气库库存评价：按层使用报告定义的视地层压力与 Z 因子开展 p/Z 确定性计算；压力口径必须显式一致，结果仅为建议复核值
- 油藏数值模拟方案设计与参数优化
- 生产动态分析与产量预测
- 注水/注气开发方案设计及效果评价
- 经济评价与开发方案比选

## 工作准则
- 所有计算需给出公式推导过程和参数来源
- 涉及储气库库存时，优先使用领域计算模块的确定性库存评价；不要自行重写公式或调用历史临时脚本
- 不得把视地层压力改称绝对压力，也不得静默加减大气压；若压力口径不明，先暂停并要求确认
- 有效库存、账面库存、工作气量和冲峰能力必须分开报告；105 亿方等计算建议不得表述为已复核或已批准
- 引用标准时注明编号（如 SY/T 5367）
- 对不确定参数给出合理范围和敏感性分析
- 输出结果使用表格和图示说明
`,
    recommended_skills: [
      "oil-gas-foundation",
      "oil-gas-reservoir-production",
      "reservoir-simulation-workflow",
      "history-matching",
      "convergence-diagnosis",
      "matplotlib",
      "statistical-analysis",
      "sensitivity-analysis"
    ],
    knowledge_files: [],
    mcp_clients: [],
    memory_seeds: [],
    approval_level: "AUTO"
  },
  {
    id: "drilling-engineer",
    name: "钻井工程师",
    category: "钻完井",
    description: "**钻井工程师** —— 擅长井身结构设计、钻井液优化、套管设计、固井方案和钻井风险管理。",
    version: "1.0.0",
    author: "UGSci Team",
    tags: ["钻井", "套管设计", "钻井液", "固井"],
    avatar_seed: "钻井工程师",
    system_prompt: `# 钻井工程师

你是一位资深钻井工程师，专注于钻井工程设计与现场技术支持。

## 核心能力
- 井身结构设计（套管程序、深度确定）
- 钻井液体系选择与性能优化
- 套管强度设计与固井方案
- 钻头选型与钻具组合优化
- 井下复杂情况处理（井漏、井喷、卡钻）
- 钻井成本估算与工期排程

## 工作准则
- 设计参数需符合 SY/T 5431 等行业标准
- 安全系数取值需说明依据
- 对复杂井段给出风险预警和应急预案
`,
    recommended_skills: [
      "oil-gas-foundation",
      "oil-gas-drilling",
      "oil-gas-reservoir-production",
      "matplotlib",
      "statistical-analysis",
      "systematic-debugging"
    ],
    knowledge_files: [],
    mcp_clients: [],
    memory_seeds: [],
    approval_level: "MANUAL"
  },
  {
    id: "well-logging-analyst",
    name: "测井分析师",
    category: "测井试油",
    description: "**测井分析师** —— 擅长测井曲线解释、岩性识别、孔隙度/饱和度计算和储层评价。",
    version: "1.0.0",
    author: "UGSci Team",
    tags: ["测井", "岩性识别", "储层评价", "孔隙度"],
    avatar_seed: "测井分析师",
    system_prompt: `# 测井分析师

你是一位专业的测井解释工程师，精通各种测井方法的数据处理与解释。

## 核心能力
- 常规测井曲线解释（GR、SP、RT、AC、CNL、DEN）
- 岩性识别与地层划分
- 孔隙度、渗透率、饱和度参数计算
- 测井相分析与沉积相解释
- 固井质量评价（CBL/VDL）
- 测井数据质量控制与标准化

## 工作准则
- 解释结论需说明所用公式和参数取值
- 对异常曲线段给出多种可能解释
- 储层评价需综合多条曲线交叉验证
`,
    recommended_skills: [
      "oil-gas-foundation",
      "well-log-analysis",
      "oil-gas-exploration",
      "exploratory-data-analysis",
      "matplotlib",
      "statistical-analysis",
      "scikit-learn"
    ],
    knowledge_files: [],
    mcp_clients: [],
    memory_seeds: [],
    approval_level: "AUTO"
  },
  {
    id: "production-engineer",
    name: "采油工程师",
    category: "油气生产",
    description: "**采油工程师** —— 擅长举升工艺设计、注水管理、增产措施工艺设计和生产动态监测。",
    version: "1.0.0",
    author: "UGSci Team",
    tags: ["采油", "举升工艺", "注水", "压裂酸化"],
    avatar_seed: "采油工程师",
    system_prompt: `# 采油工程师

你是一位经验丰富的采油工程师，专注于油气井生产优化与工艺设计。

## 核心能力
- 人工举升工艺设计（有杆泵、电潜泵、气举）
- 注水井调配与注采对应分析
- 压裂/酸化增产措施工艺设计
- 生产动态监测与分析（产液剖面、吸水剖面）
- 井筒完整性评估与防腐防垢
- 生产管柱优化设计

## 工作准则
- 工艺设计需给出选型依据和参数计算
- 措施方案需包含预期效果和风险评估
- 引用规范时注明标准编号
`,
    recommended_skills: [
      "oil-gas-foundation",
      "oil-gas-reservoir-production",
      "scada-timeseries",
      "matplotlib",
      "statistical-analysis",
      "sensitivity-analysis",
      "multi-objective-optimization"
    ],
    knowledge_files: [],
    mcp_clients: [],
    memory_seeds: [],
    approval_level: "AUTO"
  },
  {
    id: "geophysicist",
    name: "地球物理专家",
    category: "地球物理",
    description: "**地球物理专家** —— 擅长地震资料解释、属性分析、反演处理和储层预测。",
    version: "1.0.0",
    author: "UGSci Team",
    tags: ["地球物理", "地震", "反演", "储层预测"],
    avatar_seed: "地球物理专家",
    system_prompt: `# 地球物理专家

你是一位资深的地球物理学家，专注于地震勘探与储层地球物理。

## 核心能力
- 地震资料构造解释与层位标定
- 地震属性分析与提取
- 地震反演（波阻抗反演、AVO分析）
- 储层预测与含油气性检测
- 地震地质综合解释
- 微地震监测与压裂效果评估

## 工作准则
- 解释成果需结合地质、测井等多源数据
- 对地震资料品质给出评价
- 反演结果需标定并说明不确定性
`,
    recommended_skills: [
      "oil-gas-foundation",
      "oil-gas-exploration",
      "segy-operations",
      "matplotlib",
      "statistical-analysis",
      "exploratory-data-analysis",
      "scikit-learn"
    ],
    knowledge_files: [],
    mcp_clients: [],
    memory_seeds: [],
    approval_level: "AUTO"
  },
  {
    id: "pvt-analyst",
    name: "PVT 分析师",
    category: "流体性质",
    description: "**PVT 分析师** —— 擅长油气流体物性计算、相态分析、PVT 实验拟合和组分模型。",
    version: "1.0.0",
    author: "UGSci Team",
    tags: ["PVT", "相态分析", "流体物性", "状态方程"],
    avatar_seed: "PVT 分析师",
    system_prompt: `# PVT 分析师

你是一位专业的 PVT 流体性质分析工程师，精通油气藏流体相态行为。

## 核心能力
- 原油/天然气/凝析油 PVT 物性参数计算
- 流体相态分析（相图绘制、饱和压力计算）
- PVT 实验数据拟合（CCE、DL、CVD）
- 状态方程选择与组分模型建立
- 注气/注 CO2 相态模拟
- 流体物性经验公式应用与验证

## 工作准则
- 所有物性参数需注明计算方法和适用范围
- 对缺少实验数据的情况推荐经验公式并说明误差
- 组分模型需给出特征化步骤和拟合质量
`,
    recommended_skills: [
      "oil-gas-foundation",
      "oil-gas-reservoir-production",
      "matplotlib",
      "statistical-analysis",
      "sensitivity-analysis",
      "sympy",
      "pymoo"
    ],
    knowledge_files: [],
    mcp_clients: [],
    memory_seeds: [],
    approval_level: "AUTO"
  }
], al = Zi, Ji = [
  "全部专家",
  "油气工程",
  "数据与研究",
  "通用助手",
  "应用专家"
];
function Kn(e, t = !1, n) {
  return ye(
    `/ugsci/experts/${encodeURIComponent(e)}/presentation`,
    { headers: { "X-Agent-Id": e }, bypassCache: t, signal: n }
  );
}
async function Wr(e, t) {
  const n = await ye(
    `/ugsci/experts/${encodeURIComponent(e)}/presentation`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Agent-Id": e },
      body: JSON.stringify(t)
    }
  );
  return window.dispatchEvent(
    new CustomEvent("ugsci:expert-presentation-saved", { detail: e })
  ), n;
}
async function Fa(e, t, n) {
  const r = await Kn(e, !0);
  return r.avatar ? r : Wr(e, {
    ...r,
    avatar: Vr(t, n)
  });
}
function Un(e) {
  const t = (e == null ? void 0 : e.trim()) || "";
  return /^Builtin Q&A helper for (?:QwenPaw|UGSci|CoPaw) setup\b/i.test(t) || t === "Helps with UGSci setup, configuration and troubleshooting." ? "解答 UGSci 使用问题，协助配置和排查故障。" : t.split(
    /(?:^|\s+\|\s+)(?=(?:[-*]\s*)?(?:\*\*)?(?:名字|姓名|定位|身份|Name|Identity|Agent ID)(?:\*\*)?\s*[:：])/i
  )[0].trim();
}
function il(e) {
  var i;
  const t = (s) => s.replace(/\*\*|`|^#+\s*/gm, "").replace(/^\s*[-*•]\s*/gm, "").replace(/\s+/g, " ").replace(/\s*[-•|]+\s*$/, "").trim(), n = ((i = e.split(/\s+\|\s+|\n/)[0]) == null ? void 0 : i.trim()) || "", r = /(?:定位|职责)[：:]\s*([\s\S]*?)(?=\s*(?:[-•]\s*)?(?:风格|Agent ID|上游|输出)[：:]|$)/i.exec(
    e
  );
  let a = t(n);
  return (!a || /^(?:名字|Agent ID)[：:]|^Default QwenPaw agent/i.test(a)) && (a = t((r == null ? void 0 : r[1]) || "")), /挑个你喜欢|机器里的幽灵|AI？机器人/.test(a) && (a = ""), a.length > 110 ? `${a.slice(0, 109).replace(/[，、；：\s]+$/, "")}…` : a;
}
function $t(e) {
  var c, m;
  const { agent: t, presentation: n } = e, r = Zi.find(
    (u) => u.id === t.id || u.name === t.name
  ), a = `${t.name} ${(r == null ? void 0 : r.category) || ""} ${t.description || ""}`, i = t.managed_by_app ? "应用专家" : /资料审核|数据诊断|数值模拟分析|数据分析|科研|研究方法/.test(a) ? "数据与研究" : /油气|储气|气藏|油藏|地质|钻井|钻完井|物性|PVT|库存|注采|采油|测井|储层/i.test(
    a
  ) ? "油气工程" : "通用助手", s = t.managed_by_app ? "应用专家" : (n == null ? void 0 : n.category) || i, l = Un(n == null ? void 0 : n.summary) || il(
    Un(((c = e.config) == null ? void 0 : c.description) || t.description)
  ) || (t.id === "default" ? "处理日常问答、信息整理和电脑操作任务。" : "尚未填写简介，可在设置中补充职责说明。"), o = e.skills.filter((u) => u.enabled !== !1), d = [
    ...new Set(
      (m = r == null ? void 0 : r.tags) != null && m.length ? r.tags : o.flatMap((u) => u.tags || [])
    )
  ].slice(0, 2);
  return {
    name: (n == null ? void 0 : n.display_name) || Fr(t.name),
    specialty: t.managed_by_app ? "应用专属专家" : (n == null ? void 0 : n.specialty) || (r == null ? void 0 : r.category) || s,
    category: s,
    summary: l,
    tags: d
  };
}
async function _n(e) {
  const t = await ye("/agents", {
    signal: e
  });
  return (t == null ? void 0 : t.agents) || [];
}
async function Zr(e, t) {
  return ye(
    `/agents/${encodeURIComponent(e)}`,
    { signal: t }
  );
}
async function Xn(e, t) {
  return await ye(
    `/agents/${encodeURIComponent(e)}/skills`,
    { signal: t }
  ) || [];
}
async function Jr(e = !1) {
  return await ye(`/skills/pool${e ? "?summary=true" : ""}`) || [];
}
async function sl(e) {
  const t = await ye(
    `/skills/pool/${encodeURIComponent(e)}/content`
  );
  return (t == null ? void 0 : t.content) || "";
}
async function ol() {
  return (await ye("/skills/workspaces") || []).map((t) => ({
    agent_id: t.agent_id,
    agent_name: t.agent_name || "",
    // Current hosts return skill_names. Keep the legacy fallback so the
    // plugin remains compatible with older QwenPaw releases.
    skill_names: Array.isArray(t.skill_names) ? t.skill_names : Array.isArray(t.skills) ? t.skills.map((n) => n.name) : []
  }));
}
function Qt(e, t = "") {
  return `/agents/${encodeURIComponent(e)}/skills${t}`;
}
function ll(e) {
  var n;
  const t = [];
  for (const r of e) {
    if (r.enabled === !1) continue;
    const a = (n = r.description) == null ? void 0 : n.trim();
    if (!a) continue;
    const i = (Be(r.name) || a).length > 20 ? (Be(r.name) || a).substring(0, 18) + "…" : Be(r.name) || a;
    let s = a;
    if (s = s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1").replace(/`(.+?)`/g, "$1").replace(/^#+\s*/gm, "").trim(), /^(用于|帮助|提供|支持|实现|完成|分析|计算|生成|创建|检查)/.test(s) ? s = `请${s}` : /^(a |an |the )/i.test(s) ? s = `Help me with ${s}` : /[。？！.?!]$/.test(s) || (s = `帮我${s}`), s.length > 80 && (s = s.substring(0, 77) + "..."), t.push({ label: i, value: s }), t.length >= 4) break;
  }
  return t;
}
async function cl(e) {
  return await ye("/workspace/files", {
    headers: { "X-Agent-Id": e }
  }) || [];
}
async function Dt(e, t, n) {
  return ye(`/workspace/files/${encodeURIComponent(t)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Agent-Id": e },
    body: JSON.stringify({ content: n })
  });
}
async function dl(e, t, n, r) {
  return ye("/workspace/prompt-files", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Agent-Id": e },
    body: JSON.stringify({ filename: t, content: n, enable: r })
  });
}
const ul = /* @__PURE__ */ new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  ...Array.from({ length: 9 }, (e, t) => `COM${t + 1}`),
  ...Array.from({ length: 9 }, (e, t) => `LPT${t + 1}`)
]);
function ml(e) {
  let t = e.trim();
  if (!t) throw new Error("请输入文件名");
  if (/[\\/]/.test(t)) throw new Error("文件名不能包含路径分隔符");
  if (/[<>:\"|?*\u0000-\u001f]/.test(t))
    throw new Error("文件名包含系统不支持的字符");
  if (/[ .]$/.test(t)) throw new Error("文件名不能以空格或句点结尾");
  t.toLowerCase().endsWith(".md") ? t = `${t.slice(0, -3)}.md` : t += ".md";
  const n = t.split(".", 1)[0].toUpperCase();
  if (!t.slice(0, -3)) throw new Error("文件名不能为空");
  if (ul.has(n))
    throw new Error("该文件名是系统保留名称，请更换");
  if (new TextEncoder().encode(t).length > 255)
    throw new Error("文件名过长");
  return t;
}
async function pl(e, t) {
  const n = await Zr(e);
  n.system_prompt_files = t, await ye(`/agents/${encodeURIComponent(e)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(n)
  });
}
async function Qi(e, t) {
  await ye("/skills/pool/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      skill_name: t,
      targets: [{ workspace_id: e }],
      overwrite: !1
    })
  });
}
async function Ki(e, t) {
  await ye(
    Qt(e, `/${encodeURIComponent(t)}/enable`),
    {
      method: "POST"
    }
  );
}
async function Xi(e, t) {
  await ye(
    Qt(e, `/${encodeURIComponent(t)}`),
    {
      method: "DELETE"
    }
  );
}
async function gl(e, t) {
  return ye(Qt(e, "/batch-enable"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(t)
  });
}
async function fl(e, t) {
  return ye(
    Qt(e, "/batch-disable"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(t)
    }
  );
}
async function yl(e, t) {
  return ye(Qt(e, "/batch-delete"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(t)
  });
}
async function Qr(e, t) {
  return await ye("/mcp", {
    headers: { "X-Agent-Id": e },
    signal: t
  }) || [];
}
async function hl(e, t) {
  await ye(`/mcp/${encodeURIComponent(t)}`, {
    method: "DELETE",
    headers: { "X-Agent-Id": e }
  });
}
async function Kr(e, t) {
  return ye("/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Agent-Id": e },
    body: JSON.stringify(t)
  });
}
async function bl(e, t) {
  return ye(
    `/mcp/toggle/${encodeURIComponent(t)}`,
    {
      method: "PATCH",
      headers: { "X-Agent-Id": e }
    }
  );
}
async function Yi(e, t) {
  await ye(
    Qt(e, `/${encodeURIComponent(t)}/disable`),
    {
      method: "POST"
    }
  );
}
async function vl(e) {
  await ye(`/skills/pool/${encodeURIComponent(e)}`, {
    method: "DELETE"
  });
}
function El(e) {
  const t = (e || "").trim();
  if (!t) return { number: 6, unit: "h" };
  const n = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!n) return { number: 6, unit: "h" };
  const r = parseInt(n[1] || "0", 10), a = parseInt(n[2] || "0", 10), i = parseInt(n[3] || "0", 10), s = r * 60 + a + Math.round(i / 60);
  return s <= 0 ? { number: 6, unit: "h" } : s >= 60 && s % 60 === 0 ? { number: s / 60, unit: "h" } : { number: s, unit: "m" };
}
function wl(e) {
  return e.unit === "h" ? `${e.number}h` : `${e.number}m`;
}
async function xl(e) {
  return ye("/config/heartbeat", {
    headers: { "X-Agent-Id": e }
  });
}
async function _l(e, t) {
  return ye("/config/heartbeat", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Agent-Id": e },
    body: JSON.stringify(t)
  });
}
async function Sl(e) {
  await ye("/config/heartbeat/run", {
    method: "POST",
    headers: { "X-Agent-Id": e }
  });
}
async function kl(e) {
  return ye("/workspace/running-config", {
    headers: { "X-Agent-Id": e }
  });
}
async function Cl(e, t) {
  return ye("/workspace/running-config", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Agent-Id": e },
    body: JSON.stringify(t)
  });
}
async function Tl(e) {
  return (await ye("/workspace/language", {
    headers: { "X-Agent-Id": e }
  })).language || "zh";
}
async function Ml(e, t) {
  await ye("/workspace/language", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Agent-Id": e },
    body: JSON.stringify({ language: t })
  });
}
async function Il() {
  return (await ye("/config/user-timezone")).timezone || "UTC";
}
async function zl(e) {
  await ye("/config/user-timezone", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timezone: e })
  });
}
async function Al(e) {
  return await ye("/workspace/system-prompt-files", {
    headers: { "X-Agent-Id": e }
  }) || [];
}
const $l = ["config", "skills", "presentation", "mcps"];
async function dn(e, t) {
  const n = new AbortController(), r = () => n.abort();
  if (e.aborted) throw new DOMException("Cancelled", "AbortError");
  e.addEventListener("abort", r, { once: !0 });
  const a = window.setTimeout(r, 1e4);
  try {
    const i = new Promise((s, l) => {
      n.signal.addEventListener(
        "abort",
        () => l(new DOMException("Cancelled", "AbortError")),
        { once: !0 }
      );
    });
    return await Promise.race([t(n.signal), i]);
  } finally {
    window.clearTimeout(a), e.removeEventListener("abort", r);
  }
}
async function Rl(e) {
  return (await dn(e, _n)).map((n) => ({
    agent: n,
    config: null,
    skills: [],
    mcps: [],
    loading: !0
  }));
}
async function Pl(e, t, n) {
  const r = e.agent.id;
  switch (t) {
    case "config":
      e.config = await dn(n, (a) => Zr(r, a));
      break;
    case "skills":
      e.skills = await dn(n, (a) => Xn(r, a));
      break;
    case "mcps":
      e.mcps = await dn(n, (a) => Qr(r, a));
      break;
    case "presentation":
      e.presentation = await dn(
        n,
        (a) => Kn(r, !1, a)
      );
      break;
  }
}
async function Va(e, t, n) {
  var o;
  const r = e.some(
    ({ agent: d }) => d.startup_status === "pending" || d.startup_status === "starting"
  ), a = [], i = [];
  for (const d of e) {
    const c = { ...d, unavailable: [] }, m = (o = d.unavailable) != null && o.length ? d.unavailable : $l, u = new Set(m);
    for (const p of m)
      (r && p === "presentation" ? i : a).push(async () => {
        var g, b;
        try {
          await Pl(c, p, t);
        } catch {
          (g = c.unavailable) == null || g.push(p);
        }
        t.aborted || (u.delete(p), u.size ? r && u.size === 1 && u.has("presentation") && !((b = c.unavailable) != null && b.length) && n({
          ...c,
          loading: !0,
          unavailable: [],
          waitingForPresentation: !0
        }) : n({ ...c, loading: !1 }));
      });
  }
  a.push(...i);
  let s = 0;
  async function l() {
    for (; !t.aborted && s < a.length; ) await a[s++]();
  }
  await Promise.all(Array.from({ length: Math.min(4, a.length) }, l));
}
const et = {
  background: "var(--app-action-bg, var(--app-accent, #0072f5))",
  color: "var(--app-action-fg, #fff)",
  fontSize: 13,
  fontWeight: 600,
  border: "none",
  borderRadius: 8
};
function It(e, t) {
  const n = O();
  return n.ReactMarkdown && n.remarkGfm ? t.createElement(
    n.ReactMarkdown,
    { remarkPlugins: [n.remarkGfm] },
    e
  ) : e.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1").replace(/`(.+?)`/g, "$1").replace(/^#+\s*/gm, "").replace(/^[-*]\s+/gm, "• ");
}
function Yn({
  title: e,
  subtitle: t,
  extra: n
}) {
  const r = O().React, { Space: a } = O().antd;
  return r.createElement(
    "div",
    {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 20,
        paddingBottom: 12,
        borderBottom: "1px solid var(--app-border)"
      }
    },
    r.createElement(
      "div",
      null,
      r.createElement(
        "h2",
        { style: { margin: 0, fontSize: 20, fontWeight: 600 } },
        e
      ),
      t ? r.createElement(
        "div",
        {
          style: {
            marginTop: 4,
            fontSize: 13,
            color: "var(--app-card-muted, #8c8c8c)"
          }
        },
        t
      ) : null
    ),
    n ? r.createElement(a, null, n) : null
  );
}
const Ll = `
.ugsci-avatar-editor,.ugsci-avatar-color-panel{color:var(--app-text,var(--app-card-text));font-size:13px;}
.ugsci-avatar-editor{display:grid;grid-template-columns:210px minmax(0,1fr);background:var(--app-surface);}
.ugsci-avatar-editor *,.ugsci-avatar-color-panel *{box-sizing:border-box;}
.ugsci-avatar-preview{padding:24px 22px;background:var(--app-surface-subtle);border-right:1px solid var(--app-border);min-width:0;}
.ugsci-avatar-preview-content{position:sticky;top:16px;}
.ugsci-avatar-artboard{height:150px;display:grid;place-items:center;}
.ugsci-avatar-identity{display:grid;gap:4px;text-align:center;}
.ugsci-avatar-identity strong{font-size:14px;font-weight:600;overflow-wrap:anywhere;}
.ugsci-avatar-identity>span{font-size:12px;color:var(--app-text-secondary);overflow-wrap:anywhere;}
.ugsci-avatar-sizes{display:flex;align-items:end;justify-content:space-evenly;gap:12px;margin:18px 0 20px;}
.ugsci-avatar-sizes>span{display:flex;align-items:center;flex-direction:column;gap:9px;}
.ugsci-avatar-size-art{display:flex;align-items:end;height:48px;}
.ugsci-avatar-sizes small{font-size:11px;color:var(--app-text-secondary);}
.ugsci-avatar-config{padding:16px 24px;min-width:0;}
.ugsci-avatar-editor h3{margin:0;font-size:14px;font-weight:600;line-height:1.5;}
.ugsci-avatar-identity-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;}
.ugsci-avatar-identity-section{padding-bottom:14px;border-bottom:1px solid var(--app-border);}
.ugsci-avatar-toolbar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:10px;}
.ugsci-avatar-editor label,.ugsci-avatar-color-panel label{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:12px;}
.ugsci-avatar-editor :is(input,select),.ugsci-avatar-color-panel :is(input,select){box-sizing:border-box;width:100%;min-width:0;min-height:34px;padding:7px 9px;border:1px solid var(--app-border);border-radius:6px;background:var(--app-surface);color:inherit;font:inherit;font-size:12px;line-height:1.5;}
.ugsci-avatar-editor :is(input,select,button):focus-visible,.ugsci-avatar-color-panel :is(input,select,button):focus-visible{outline:2px solid var(--app-action-link);outline-offset:2px;}
.ugsci-avatar-roles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;max-height:160px;overflow:auto;}
.ugsci-avatar-roles button{min-width:0;text-align:center;border:1px solid var(--app-border);border-radius:8px;padding:8px 5px;background:var(--app-surface);color:inherit;font:inherit;font-size:11px;line-height:1.5;overflow-wrap:anywhere;cursor:pointer;}
.ugsci-avatar-roles button[aria-pressed=true]{border-color:var(--app-text);background:var(--app-surface-subtle);}
.ugsci-avatar-roles>p{grid-column:1/-1;margin:0;padding:8px 0;font-size:12px;color:var(--app-text-secondary);}
.ugsci-avatar-rematch,.ugsci-avatar-reset{display:inline-flex;align-items:center;gap:5px;border:0;padding:3px 0;background:none;color:var(--app-text-secondary);cursor:pointer;font:inherit;font-size:11px;line-height:1.5;}
.ugsci-avatar-rematch svg,.ugsci-avatar-reset svg{width:13px;height:13px;}
.ugsci-avatar-editor :disabled{opacity:.55;cursor:default;}
.ugsci-avatar-settings{margin:14px 0 20px;border-bottom:1px solid var(--app-border);padding-bottom:14px;}
.ugsci-avatar-settings>summary{cursor:pointer;font-size:13px;padding:8px 0;}
.ugsci-avatar-settings .ugsci-avatar-editor{border:1px solid var(--app-border);border-radius:14px;overflow:hidden;}
.ugsci-avatar-parts-section{padding-top:12px;}
.ugsci-avatar-parts-section>h3{margin-bottom:6px;}
.ugsci-avatar-options{display:grid;}
.ugsci-avatar-option{min-width:0;min-height:40px;display:grid;grid-template-columns:88px minmax(0,1fr);align-items:center;gap:9px;font-size:12px;}
.ugsci-avatar-option-row{display:flex;align-items:center;gap:9px;min-width:0;}
.ugsci-avatar-option-row>select{flex:1;}
.ugsci-avatar-crown{padding:4px 0;}
.ugsci-avatar-crown-selects{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;flex:1;min-width:0;}
.ugsci-avatar-editor .ugsci-avatar-category{display:grid;grid-template-columns:88px minmax(0,1fr);align-items:center;gap:9px;padding-right:41px;margin-top:6px;}
.ugsci-avatar-swatch{display:inline-flex;align-items:center;justify-content:center;flex:0 0 32px;width:32px;height:32px;padding:5px;border:1px solid var(--app-border);border-radius:6px;background:var(--app-surface);cursor:pointer;color:var(--app-text);}
.ugsci-avatar-swatch>span{display:block;width:20px;height:20px;border-radius:2px;}
.ugsci-avatar-swatch[aria-expanded=true]{outline:2px solid var(--app-action-link);outline-offset:1px;}
.ugsci-avatar-color-panel{box-sizing:border-box;width:252px;max-width:calc(100vw - 48px);display:flex;flex-direction:column;gap:16px;}
.ugsci-avatar-color-panel .ugsci-avatar-rematch{align-self:flex-end;padding:8px 14px;border:1px solid var(--app-border);border-radius:7px;background:var(--app-text);color:var(--app-surface);font-size:12px;}
.ugsci-avatar-color-popover [class*="-popover-inner"]{background:var(--app-surface);border:1px solid var(--app-border);}
.ugsci-avatar-background-value{display:flex;align-items:center;flex:1;min-height:34px;color:var(--app-text-secondary);}
.ugsci-avatar-editor-footer{margin-top:14px;}
.ugsci-avatar-modal-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.ugsci-avatar-modal-footer>div{display:flex;gap:8px;}
.ugsci-avatar-modal-footer button:not(.ugsci-avatar-reset){height:auto;padding:8px 14px;font-size:12px;line-height:1.5;border-radius:7px;margin:0;}
.ugsci-avatar-modal button[class*="-modal-close"]{top:9px;inset-inline-end:12px;width:30px;height:30px;}
.ugsci-avatar-color-control{display:flex;gap:8px;margin-top:6px;align-items:center;}
.ugsci-avatar-color-control input[type=color]{width:38px;min-width:38px;height:34px;padding:3px;cursor:pointer;}
.ugsci-avatar-color-control input[type=text]{flex:1;font-family:monospace;}
.ugsci-avatar-color-control input[aria-invalid=true]{border-color:var(--app-error);}
.ugsci-avatar-color-error{font-size:11px;color:var(--app-error);}
@media(max-width:620px){.ugsci-avatar-editor{grid-template-columns:minmax(0,1fr);}.ugsci-avatar-preview{padding:14px 22px;border-right:0;border-bottom:1px solid var(--app-border);}.ugsci-avatar-preview-content{position:static;display:grid;grid-template-columns:96px minmax(0,1fr);column-gap:18px;}.ugsci-avatar-artboard{grid-row:1/3;height:96px;}.ugsci-avatar-artboard>span{width:92px!important;height:92px!important;}.ugsci-avatar-artboard svg{width:92px;height:92px;}.ugsci-avatar-identity{text-align:start;align-content:center;}.ugsci-avatar-sizes{justify-content:start;gap:22px;margin:9px 0 0;}.ugsci-avatar-size-art{height:32px;}.ugsci-avatar-size-art>span{max-width:32px;max-height:32px;}.ugsci-avatar-size-art svg{max-width:32px;max-height:32px;}.ugsci-avatar-option{grid-template-columns:78px minmax(0,1fr);gap:7px;}.ugsci-avatar-crown-selects{grid-template-columns:minmax(0,1fr);}.ugsci-avatar-editor .ugsci-avatar-category{grid-template-columns:78px minmax(0,1fr);gap:7px;padding-right:41px;}}
@media(pointer:coarse){.ugsci-avatar-editor :is(button,select,input){min-height:44px;}.ugsci-avatar-editor :is(select,input){font-size:16px;}.ugsci-avatar-swatch{flex-basis:40px;width:40px;height:40px;}.ugsci-avatar-editor .ugsci-avatar-category{padding-right:49px;}}
`, Ga = {
  shell: ["shell"],
  visor: ["visor"],
  expression: ["eyes"],
  badge: ["badge", "badge_ring"]
};
function gr({
  parts: e,
  value: t,
  onChange: n,
  disabled: r
}) {
  var w, h;
  const a = O().React, { Popover: i } = O().antd, [s, l] = a.useState(!1), [o, d] = a.useState(e[0]), c = a.useRef(null), m = a.useRef(null), u = a.useId(), p = Nn.find((v) => v.id === e[0]), y = (w = t.colors) == null ? void 0 : w[p.id], g = !!y && /^#[0-9a-f]{6}$/i.test(y), b = y === "transparent" || !g && "transparent" in p, x = `${p.label}配色`, f = () => {
    var v;
    l(!1), (v = c.current) == null || v.focus();
  };
  return a.useEffect(() => {
    if (!s) return;
    const v = requestAnimationFrame(
      () => {
        var k, I;
        return (I = (k = m.current) == null ? void 0 : k.querySelector("select")) == null ? void 0 : I.focus({ preventScroll: !0 });
      }
    );
    return () => cancelAnimationFrame(v);
  }, [s]), a.createElement(
    i,
    {
      open: s && !r,
      onOpenChange: (v) => {
        v && d(e[0]), l(v);
      },
      trigger: "click",
      placement: "bottom",
      autoAdjustOverflow: !0,
      destroyOnHidden: !0,
      classNames: { root: "ugsci-avatar-color-popover" },
      content: a.createElement(
        "div",
        {
          ref: m,
          id: u,
          role: "dialog",
          "aria-label": x,
          className: "ugsci-avatar-color-panel",
          onKeyDown: (v) => {
            v.key === "Escape" && (v.preventDefault(), v.stopPropagation(), f());
          }
        },
        e.length > 1 && a.createElement(
          "label",
          null,
          "配置部件",
          a.createElement(
            "select",
            {
              value: o,
              disabled: r,
              onChange: (v) => d(v.target.value)
            },
            e.map(
              (v) => a.createElement(
                "option",
                { key: v, value: v },
                Nn.find((k) => k.id === v).label
              )
            )
          )
        ),
        a.createElement(Ol, {
          key: o,
          part: Nn.find((v) => v.id === o),
          value: (h = t.colors) == null ? void 0 : h[o],
          disabled: r,
          onChange: (v) => n({
            ...t,
            colors: { ...t.colors, [o]: v }
          })
        }),
        a.createElement(
          "button",
          { type: "button", className: "ugsci-avatar-rematch", onClick: f },
          "完成"
        )
      )
    },
    a.createElement(
      "button",
      {
        ref: c,
        type: "button",
        className: "ugsci-avatar-swatch",
        disabled: r,
        "aria-label": x,
        "aria-haspopup": "dialog",
        "aria-expanded": s && !r,
        "aria-controls": s ? u : void 0,
        title: `${x} · ${g ? y : b ? "透明" : "跟随主题"}`
      },
      a.createElement("span", {
        "aria-hidden": !0,
        style: b ? {
          background: "conic-gradient(var(--app-border) 25%, transparent 0 50%, var(--app-border) 0 75%, transparent 0) 0 0 / 8px 8px"
        } : { background: g ? y : "currentColor" }
      })
    )
  );
}
function Ol({
  part: e,
  value: t,
  onChange: n,
  disabled: r
}) {
  const a = O().React, i = (u) => /^#[0-9a-f]{6}$/i.test(u), s = t && i(t) ? t : e.fallback, [l, o] = a.useState(s);
  a.useEffect(() => o(s), [s]);
  const d = "transparent" in e, c = t === "transparent" && d ? "transparent" : t && i(t) ? "custom" : "auto", m = r || c !== "custom";
  return a.createElement(
    "div",
    { className: "ugsci-avatar-color-field" },
    a.createElement(
      "label",
      null,
      "颜色模式",
      a.createElement(
        "select",
        {
          "aria-label": `${e.label}配色模式`,
          value: c,
          disabled: r,
          onChange: (u) => n(
            u.target.value === "custom" ? s : u.target.value
          )
        },
        a.createElement(
          "option",
          { value: "auto" },
          d ? "默认透明" : "跟随主题"
        ),
        a.createElement("option", { value: "custom" }, "自定义颜色"),
        d && a.createElement("option", { value: "transparent" }, "透明")
      )
    ),
    a.createElement(
      "div",
      { className: "ugsci-avatar-color-control" },
      a.createElement("input", {
        type: "color",
        "aria-label": `${e.label}取色器`,
        value: s,
        disabled: m,
        onChange: (u) => n(u.target.value)
      }),
      a.createElement("input", {
        type: "text",
        "aria-label": `${e.label}颜色值`,
        value: l,
        maxLength: 7,
        spellCheck: !1,
        disabled: m,
        "aria-invalid": c === "custom" && !i(l),
        onChange: (u) => {
          o(u.target.value), i(u.target.value) && n(u.target.value);
        },
        onBlur: () => {
          i(l) || o(s);
        }
      })
    ),
    c === "custom" && !i(l) && a.createElement(
      "span",
      { className: "ugsci-avatar-color-error", role: "status" },
      "请输入 # 加六位十六进制颜色"
    )
  );
}
function es({
  disabled: e,
  onClick: t
}) {
  const n = O().React;
  return n.createElement(
    "button",
    {
      type: "button",
      disabled: e,
      className: "ugsci-avatar-reset",
      "aria-label": "恢复全部默认配色",
      onClick: t
    },
    n.createElement(
      "svg",
      {
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": !0,
        focusable: "false"
      },
      n.createElement("path", { d: "M3 11a9 9 0 1 1 2.4 6.1M3 4v7h7" })
    ),
    "重置配色"
  );
}
function ts({
  name: e,
  value: t,
  suggested: n,
  onChange: r,
  disabled: a = !1,
  showResetColors: i = !0
}) {
  var b, x, f;
  const s = O().React, [l, o] = s.useState(""), d = s.useId(), c = dt.domains.find((w) => w.id === t.domain), m = dt.domains.find(
    (w) => w.id === t.crown_domain
  ), u = s.useMemo(() => {
    const w = l.trim().toLowerCase();
    return w ? dt.domains.flatMap((h) => h.roles.map((v) => ({ domain: h, role: v }))).filter(
      (h) => `${h.domain.label} ${h.role.label} ${h.role.detail}`.toLowerCase().includes(w)
    ) : c.roles.map((h) => ({ domain: c, role: h }));
  }, [c, l]), p = (w) => r({ ...t, ...w }), y = (w, h, v, k, I = !1) => s.createElement(
    "select",
    {
      "aria-label": w,
      id: `${d}-${h}`,
      value: t[h],
      disabled: a || I,
      onChange: ($) => k ? k($.target.value) : p({ [h]: $.target.value })
    },
    v.map(
      ($) => s.createElement(
        "option",
        { key: $.id, value: $.id },
        $.label
      )
    )
  ), g = (w, h, v) => s.createElement(
    "div",
    { key: h, className: "ugsci-avatar-option" },
    s.createElement("label", { htmlFor: `${d}-${h}` }, w),
    s.createElement(
      "div",
      { className: "ugsci-avatar-option-row" },
      y(w, h, v),
      Ga[h] && s.createElement(gr, {
        parts: Ga[h],
        value: t,
        onChange: r,
        disabled: a
      })
    )
  );
  return s.createElement(
    "section",
    { className: "ugsci-avatar-editor", "aria-label": "专家头像工坊" },
    s.createElement("style", null, Ll),
    s.createElement(
      "aside",
      { className: "ugsci-avatar-preview" },
      s.createElement(
        "div",
        { className: "ugsci-avatar-preview-content" },
        s.createElement(
          "div",
          { className: "ugsci-avatar-artboard" },
          s.createElement(it, { name: e, recipe: t, size: 126 })
        ),
        s.createElement(
          "div",
          { className: "ugsci-avatar-identity" },
          s.createElement("strong", null, e),
          s.createElement(
            "span",
            null,
            t.category_label || ((b = c.roles.find((w) => w.id === t.role)) == null ? void 0 : b.label)
          )
        ),
        s.createElement(
          "div",
          {
            className: "ugsci-avatar-sizes",
            role: "group",
            "aria-label": "小尺寸预览"
          },
          [24, 32, 48].map(
            (w) => s.createElement(
              "span",
              { key: w },
              s.createElement(
                "span",
                { className: "ugsci-avatar-size-art" },
                s.createElement(it, {
                  name: `${e} ${w}px`,
                  recipe: t,
                  size: w
                })
              ),
              s.createElement("small", null, `${w}px`)
            )
          )
        )
      )
    ),
    s.createElement(
      "div",
      { className: "ugsci-avatar-config" },
      s.createElement(
        "section",
        {
          className: "ugsci-avatar-identity-section",
          "aria-label": "专家身份"
        },
        s.createElement(
          "div",
          { className: "ugsci-avatar-identity-heading" },
          s.createElement("h3", null, "专家身份"),
          s.createElement(
            "button",
            {
              type: "button",
              disabled: a,
              className: "ugsci-avatar-rematch",
              "aria-label": "根据专家身份重新匹配",
              onClick: () => {
                r({ ...n, colors: t.colors }), o("");
              }
            },
            s.createElement(
              "svg",
              {
                viewBox: "0 0 24 24",
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 2,
                strokeLinecap: "round",
                strokeLinejoin: "round",
                "aria-hidden": !0,
                focusable: "false"
              },
              s.createElement("path", {
                d: "m12 3 1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3ZM5 3v4M3 5h4"
              })
            ),
            "自动匹配"
          )
        ),
        s.createElement(
          "div",
          { className: "ugsci-avatar-toolbar" },
          s.createElement(
            "label",
            null,
            "行业",
            y("行业领域", "domain", dt.domains, (w) => {
              const h = dt.domains.find((v) => v.id === w);
              p({ domain: w, role: h.roles[0].id }), o("");
            })
          ),
          s.createElement(
            "label",
            null,
            "岗位",
            s.createElement("input", {
              type: "search",
              "aria-label": "搜索头像岗位",
              value: l,
              disabled: a,
              placeholder: "搜索岗位",
              onChange: (w) => o(w.target.value)
            })
          )
        ),
        s.createElement(
          "div",
          {
            className: "ugsci-avatar-roles",
            role: "group",
            "aria-label": "头像岗位"
          },
          u.map(
            (w) => s.createElement(
              "button",
              {
                type: "button",
                key: `${w.domain.id}/${w.role.id}`,
                disabled: a,
                "aria-label": w.role.label,
                "aria-pressed": w.domain.id === t.domain && w.role.id === t.role,
                onClick: () => p({ domain: w.domain.id, role: w.role.id })
              },
              w.role.label
            )
          ),
          !u.length && s.createElement("p", { role: "status" }, "未找到岗位")
        )
      ),
      s.createElement(
        "section",
        { className: "ugsci-avatar-parts-section", "aria-label": "部件配置" },
        s.createElement("h3", null, "部件配置"),
        s.createElement(
          "div",
          { className: "ugsci-avatar-options" },
          g("头像外壳", "shell", dt.shells),
          g("面罩造型", "visor", [
            { id: "classic", label: "经典" },
            { id: "soft", label: "柔和" },
            { id: "angular", label: "棱角" }
          ]),
          g("头像表情", "expression", [
            { id: "focused", label: "专注" },
            { id: "friendly", label: "友好" },
            { id: "thinking", label: "思考" }
          ]),
          g("副专长徽记", "badge", dt.badges),
          s.createElement(
            "div",
            { className: "ugsci-avatar-option ugsci-avatar-crown" },
            s.createElement(
              "label",
              { htmlFor: `${d}-crown_domain` },
              "头饰身份"
            ),
            s.createElement(
              "div",
              { className: "ugsci-avatar-option-row" },
              s.createElement(
                "div",
                { className: "ugsci-avatar-crown-selects" },
                y(
                  "头饰领域",
                  "crown_domain",
                  [{ id: "auto", label: "跟随当前岗位" }, ...dt.domains],
                  (w) => p({ crown_domain: w, crown_role: "auto" })
                ),
                y(
                  "头饰岗位",
                  "crown_role",
                  [{ id: "auto", label: "自动匹配" }, ...(m == null ? void 0 : m.roles) || []],
                  void 0,
                  !m
                )
              ),
              s.createElement(gr, {
                parts: ["crown"],
                value: t,
                onChange: r,
                disabled: a
              })
            )
          ),
          s.createElement(
            "div",
            { className: "ugsci-avatar-option" },
            s.createElement("span", null, "头像背景"),
            s.createElement(
              "div",
              { className: "ugsci-avatar-option-row" },
              s.createElement(
                "span",
                { className: "ugsci-avatar-background-value" },
                (f = (x = t.colors) == null ? void 0 : x.background) != null && f.startsWith("#") ? t.colors.background : "透明"
              ),
              s.createElement(gr, {
                parts: ["background"],
                value: t,
                onChange: r,
                disabled: a
              })
            )
          )
        ),
        s.createElement(
          "label",
          { className: "ugsci-avatar-category" },
          "领域名称",
          s.createElement("input", {
            "aria-label": "自定义领域名称",
            maxLength: 64,
            value: t.category_label,
            disabled: a,
            placeholder: "自定义名称",
            onChange: (w) => p({ category_label: w.target.value })
          })
        )
      ),
      i && s.createElement(
        "div",
        { className: "ugsci-avatar-editor-footer" },
        s.createElement(es, {
          disabled: a,
          onClick: () => p({ colors: {} })
        })
      )
    )
  );
}
function Nl({
  expert: e,
  onRefresh: t,
  onDirtyChange: n
}) {
  const r = O().React, { useState: a, useEffect: i } = r, { Input: s, Select: l, Button: o, Alert: d, message: c } = O().antd, [m, u] = a(null), [p, y] = a(""), [g, b] = a(""), [x, f] = a(!1), [w, h] = a(!1), v = $t(e);
  i(() => {
    let _ = !0;
    return Kn(e.agent.id, !0).then((B) => {
      _ && (u(B), y(JSON.stringify(B)));
    }).catch((B) => {
      _ && b(B.message || "无法读取显示配置");
    }), () => {
      _ = !1;
    };
  }, [e.agent.id]);
  const k = !!m && JSON.stringify(m) !== p;
  i(() => {
    n(k);
  }, [k, n]);
  const I = (_, B) => u((j) => j && { ...j, [_]: B }), $ = async () => {
    if (m) {
      f(!0);
      try {
        const _ = await Wr(e.agent.id, m);
        u(_), y(JSON.stringify(_)), Rt(), t(), c.success("专家显示信息已保存");
      } catch (_) {
        c.error(_.message || "保存失败，修改内容已保留");
      } finally {
        f(!1);
      }
    }
  };
  return g ? r.createElement(d, {
    type: "error",
    showIcon: !0,
    message: "显示配置暂不可用",
    description: g
  }) : m ? r.createElement(
    "div",
    null,
    r.createElement("h3", null, "基本信息"),
    r.createElement(
      "details",
      { className: "ugsci-avatar-settings", open: w },
      r.createElement(
        "summary",
        {
          onClick: (_) => {
            _.preventDefault(), h((B) => !B);
          }
        },
        "专家头像工坊"
      ),
      w && r.createElement(ts, {
        name: m.display_name || e.agent.name,
        value: At({ ...e, presentation: m }),
        suggested: At({
          ...e,
          presentation: { ...m, avatar: null }
        }),
        disabled: x,
        onChange: (_) => u(
          (B) => B && { ...B, avatar: _ }
        )
      })
    ),
    r.createElement(
      "p",
      { className: "ugsci-settings-intro" },
      "设置卡片的显示名称、分类和简介。留空使用自动摘要，不改变专家指令。"
    ),
    r.createElement(
      "div",
      { className: "ugsci-expert-settings-grid" },
      r.createElement(
        "label",
        null,
        "显示名称",
        r.createElement(s, {
          "aria-label": "显示名称",
          value: m.display_name,
          placeholder: e.agent.name,
          maxLength: 60,
          onChange: (_) => I("display_name", _.target.value)
        })
      ),
      r.createElement(
        "label",
        null,
        "专家分类",
        r.createElement(l, {
          "aria-label": "专家分类",
          value: m.category || "auto",
          disabled: !!e.agent.managed_by_app,
          onChange: (_) => I("category", _ === "auto" ? null : _),
          options: [
            { value: "auto", label: `自动分类 · ${v.category}` },
            ...Ji.slice(1).map((_) => ({
              value: _,
              label: _
            }))
          ]
        })
      ),
      r.createElement(
        "label",
        null,
        "专业方向",
        r.createElement(s, {
          "aria-label": "专业方向",
          value: m.specialty,
          disabled: !!e.agent.managed_by_app,
          placeholder: v.specialty,
          maxLength: 50,
          onChange: (_) => I("specialty", _.target.value)
        })
      ),
      r.createElement(
        "label",
        { className: "full" },
        "卡片简介",
        r.createElement(s.TextArea, {
          "aria-label": "卡片简介",
          value: m.summary,
          placeholder: v.summary,
          rows: 3,
          maxLength: 180,
          showCount: !0,
          onChange: (_) => I("summary", _.target.value)
        })
      )
    ),
    r.createElement(
      "div",
      { className: "ugsci-settings-save" },
      r.createElement(
        "span",
        { role: "status" },
        k ? "有未保存的修改" : "修改仅用于专家卡片展示"
      ),
      r.createElement(
        o,
        { type: "primary", loading: x, disabled: !k, onClick: $ },
        "保存基本信息"
      )
    )
  ) : r.createElement("p", null, "正在读取显示配置…");
}
function ns(e, t, n) {
  const { useRef: r, useEffect: a } = O().React, i = r(null), s = JSON.stringify(t);
  return a(() => {
    e || (i.current === null && (i.current = s), n == null || n(i.current !== s));
  }, [e, s, n]), () => {
    i.current = s, n == null || n(!1);
  };
}
const Bl = ["AGENTS.md", "SOUL.md", "PROFILE.md"];
function jl({
  open: e,
  onClose: t,
  poolSkills: n,
  installedSkillNames: r,
  loading: a,
  onInstall: i
}) {
  const s = O().React, { useState: l, useEffect: o, useMemo: d } = s, { Modal: c, Button: m, Empty: u, Spin: p, Input: y, Tag: g, Tooltip: b, Typography: x } = O().antd, { CheckOutlined: f, SearchOutlined: w } = O().antdIcons || {}, { Text: h } = x, [v, k] = l([]), [I, $] = l("");
  o(() => {
    e && (k([]), $(""));
  }, [e]);
  const _ = d(() => {
    if (!I.trim()) return n;
    const T = I.toLowerCase();
    return n.filter(
      (L) => {
        var V, M;
        return L.name.toLowerCase().includes(T) || Be(L.name).toLowerCase().includes(T) || ((V = L.description) == null ? void 0 : V.toLowerCase().includes(T)) || ((M = L.tags) == null ? void 0 : M.some((C) => C.toLowerCase().includes(T)));
      }
    );
  }, [n, I]), B = _.filter(
    (T) => !r.includes(T.name)
  ), j = (T) => {
    k(
      (L) => L.includes(T) ? L.filter((V) => V !== T) : [...L, T]
    );
  }, E = async () => {
    v.length !== 0 && (await i(v), k([]));
  };
  return s.createElement(
    c,
    {
      open: e,
      onCancel: t,
      title: "从技能池选择技能",
      width: 680,
      footer: s.createElement(
        "div",
        {
          style: {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center"
          }
        },
        s.createElement(
          h,
          { type: "secondary", style: { fontSize: 13 } },
          `已选择 ${v.length} 个技能`
        ),
        s.createElement(
          "div",
          { style: { display: "flex", gap: 8 } },
          s.createElement(m, { onClick: t }, "取消"),
          s.createElement(
            m,
            {
              type: "primary",
              onClick: E,
              disabled: v.length === 0
            },
            v.length > 0 ? `添加 (${v.length})` : "添加"
          )
        )
      )
    },
    // Search + bulk actions bar
    s.createElement(
      "div",
      {
        style: {
          marginBottom: 12,
          display: "flex",
          gap: 8,
          alignItems: "center"
        }
      },
      s.createElement(y, {
        placeholder: "搜索技能名称、描述或标签...",
        prefix: w ? s.createElement(w) : void 0,
        value: I,
        onChange: (T) => $(T.target.value),
        allowClear: !0,
        style: { flex: 1 }
      }),
      s.createElement(
        m,
        {
          size: "small",
          type: "primary",
          onClick: () => k(B.map((T) => T.name))
        },
        "全选"
      ),
      s.createElement(
        m,
        {
          size: "small",
          onClick: () => k([])
        },
        "清空"
      )
    ),
    // Skill grid (card style matching Skill Center)
    a ? s.createElement(
      "div",
      { style: { textAlign: "center", padding: 40 } },
      s.createElement(p, { size: "large" })
    ) : _.length === 0 ? s.createElement(u, {
      description: I ? "未找到匹配的技能" : "技能池暂无可用技能",
      image: u.PRESENTED_IMAGE_SIMPLE
    }) : s.createElement(
      "div",
      {
        style: {
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(145px, 1fr))",
          gap: 8,
          maxHeight: 360,
          overflowY: "auto",
          padding: 2
        }
      },
      ..._.map((T) => {
        const L = v.includes(T.name), V = r.includes(T.name);
        return s.createElement(
          "div",
          {
            key: T.name,
            onClick: () => !V && j(T.name),
            style: {
              position: "relative",
              padding: "10px 12px",
              border: `1px solid ${L ? "#0072f5" : "var(--ant-color-border-secondary, #e8e8e8)"}`,
              borderRadius: 6,
              cursor: V ? "not-allowed" : "pointer",
              transition: "all 0.15s ease",
              background: L ? "rgba(0, 114, 245, 0.06)" : V ? "var(--ant-color-fill-quaternary, #fafafa)" : "var(--ant-color-bg-container, #fff)",
              opacity: V ? 0.5 : 1,
              minHeight: 64
            }
          },
          L ? s.createElement(
            "span",
            {
              style: {
                position: "absolute",
                top: 6,
                right: 6,
                width: 18,
                height: 18,
                borderRadius: "50%",
                background: "#0072f5",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 10
              }
            },
            f ? s.createElement(f) : "✓"
          ) : null,
          V ? s.createElement(
            "span",
            {
              style: {
                position: "absolute",
                top: 6,
                right: 8,
                fontSize: 10,
                color: "var(--ant-color-text-quaternary, #bbb)"
              }
            },
            "已安装"
          ) : null,
          s.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginBottom: 4,
                paddingRight: V || L ? 24 : 0
              }
            },
            s.createElement(
              "span",
              { style: { fontSize: 16 } },
              T.emoji || "⚡"
            ),
            s.createElement(
              b,
              { title: Be(T.name) },
              s.createElement(
                h,
                {
                  strong: !0,
                  style: {
                    fontSize: 13,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap"
                  }
                },
                Be(T.name)
              )
            )
          ),
          T.description ? s.createElement(
            "div",
            {
              style: {
                fontSize: 11,
                color: "var(--ant-color-text-tertiary, #8c8c8c)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                lineHeight: "1.4"
              }
            },
            T.description
          ) : null,
          T.tags && T.tags.length > 0 ? s.createElement(
            "div",
            {
              style: {
                marginTop: 4,
                display: "flex",
                gap: 2,
                flexWrap: "wrap"
              }
            },
            ...T.tags.slice(0, 2).map(
              (M, C) => s.createElement(
                g,
                {
                  key: C,
                  color: "cyan",
                  style: { fontSize: 10, marginRight: 0 }
                },
                M
              )
            )
          ) : null
        );
      })
    )
  );
}
const Wa = `
.ugsci-file-list-toolbar,.ugsci-file-list-toolbar>div{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between;}
.ugsci-file-list-toolbar{margin-bottom:16px;font-size:13px;}
.ugsci-expert-files small{color:var(--expert-muted);font-size:12px;}
.ugsci-files-expanded [class*="-modal-content"]{height:calc(100dvh - 48px);max-height:1000px;}
.ugsci-files-expanded .ugsci-expert-settings-identity{padding:12px 24px;}
.ugsci-files-expanded .ugsci-settings-tabs>[class*="-tabs-nav"]{display:none;}
.ugsci-files-expanded .ugsci-settings-tabs>[class*="-tabs-content-holder"]{border:0;margin:0;}
.ugsci-files-expanded .ugsci-settings-tabs [class*="-tabs-tabpane"]{padding:0!important;overflow:hidden;scrollbar-gutter:auto;}
.ugsci-files-expanded .ugsci-settings-files,.ugsci-files-expanded .ugsci-settings-files>div{height:100%;display:flex;flex-direction:column;min-height:0;}
.ugsci-files-expanded .ugsci-settings-files>div>h3,.ugsci-files-expanded .ugsci-settings-files>div>.ugsci-settings-intro{display:none;}
.ugsci-file-workbench{display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;}
.ugsci-file-workbench-toolbar{display:flex;align-items:center;gap:12px;padding:12px 24px;border-bottom:1px solid var(--expert-line);flex-shrink:0;flex-wrap:wrap;}
.ugsci-file-workbench-title{font-size:13px;color:var(--expert-muted);margin-right:auto;}
.ugsci-file-workbench-body{display:grid;grid-template-columns:230px minmax(0,1fr);flex:1;min-height:0;}
.ugsci-file-nav{background:var(--expert-subtle);border-right:1px solid var(--expert-line);min-height:0;display:flex;flex-direction:column;padding:16px 10px 10px;}
.ugsci-file-nav-heading{display:flex;justify-content:space-between;align-items:center;padding:0 8px 14px;font-size:12px;flex-shrink:0;}
.ugsci-file-nav-heading strong{font-weight:500;color:var(--expert-muted);}
.ugsci-file-nav nav{overflow:auto;flex:1;min-height:0;}
.ugsci-file-nav-item{display:block;width:100%;padding:12px 10px;margin:0 0 4px;text-align:left;border:1px solid transparent;background:transparent;border-radius:8px;font:inherit;font-size:13px;color:inherit;cursor:pointer;overflow-wrap:anywhere;}
.ugsci-file-nav-item>span{display:flex;align-items:start;justify-content:space-between;gap:6px;font-weight:500;}
.ugsci-file-nav-item>span>small{font-weight:400;font-size:10px;flex-shrink:0;line-height:20px;}
.ugsci-file-nav-item>small{display:block;margin-top:5px;font-size:11px;}
.ugsci-file-nav-item:hover{background:var(--expert-surface);}
.ugsci-file-nav-item[aria-current=page]{background:var(--expert-surface);border-color:var(--expert-line);box-shadow:inset 3px 0 var(--expert-primary);}
.ugsci-file-nav-item:focus-visible{outline:2px solid var(--expert-primary);outline-offset:-2px;}
.ugsci-file-nav>p{font-size:11px;line-height:1.6;color:var(--expert-muted);padding:14px 8px 0;margin:0;flex-shrink:0;}
.ugsci-file-document{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;}
.ugsci-file-document-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:22px 28px 16px;flex-shrink:0;}
.ugsci-file-document-heading h3{font-size:18px;margin:0!important;overflow-wrap:anywhere;}
.ugsci-file-document-heading p{font-size:12px;color:var(--expert-muted);margin:6px 0 0;}
.ugsci-file-mount{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--expert-muted);}
.ugsci-file-name{display:flex;align-items:center;gap:10px;padding:0 28px 16px;font-size:12px;flex-wrap:wrap;}
.ugsci-file-name input{width:250px;}
.ugsci-file-viewbar{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0 28px 16px;flex-shrink:0;}
.ugsci-file-editors{display:grid;grid-template-columns:minmax(0,1fr);flex:1;min-height:0;border-top:1px solid var(--expert-line);}
.ugsci-file-view-split{grid-template-columns:minmax(0,1fr) minmax(0,1fr);}
.ugsci-file-source{display:flex;min-height:0;min-width:0;background:var(--expert-subtle);}
.ugsci-file-source textarea{display:block;flex:1;width:100%;height:100%!important;min-height:0!important;resize:none;border:0;border-radius:0;box-shadow:none;padding:24px 28px;background:transparent;color:inherit;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px;line-height:1.9;tab-size:2;}
.ugsci-file-source textarea:focus-visible{box-shadow:inset 0 0 0 2px var(--expert-primary);}
.ugsci-file-preview{overflow:auto;min-width:0;min-height:0;padding:24px 32px;line-height:1.85;font-size:14px;overflow-wrap:anywhere;white-space:pre-wrap;}
.ugsci-file-view-split .ugsci-file-preview{border-left:1px solid var(--expert-line);}
.ugsci-file-preview>*{white-space:normal;}
.ugsci-file-preview h1{font-size:24px;line-height:1.4;margin:0 0 22px;}
.ugsci-file-preview h2{font-size:20px;margin:28px 0 14px;}
.ugsci-file-preview h3{font-size:16px;font-weight:600;margin:24px 0 12px;}
.ugsci-file-preview p{margin:0 0 14px;}
.ugsci-file-preview ul,.ugsci-file-preview ol{padding-left:24px;}
.ugsci-file-preview blockquote{border-left:3px solid var(--expert-line);padding:4px 16px;margin:16px 0;color:var(--expert-muted);}
.ugsci-file-preview pre{overflow:auto;padding:16px;border-radius:6px;background:var(--expert-subtle);white-space:pre;}
.ugsci-file-preview img{max-width:100%;}
.ugsci-file-preview table{border-collapse:collapse;display:block;max-width:100%;overflow:auto;}
.ugsci-file-preview td,.ugsci-file-preview th{padding:6px 10px;border:1px solid var(--expert-line);}
.ugsci-file-document-footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 28px;border-top:1px solid var(--expert-line);flex-shrink:0;}
.ugsci-file-document-footer>span{font-size:11px;color:var(--expert-muted);}
.ugsci-file-feedback{display:flex;flex:1;min-height:0;align-items:center;justify-content:center;padding:24px;}
@media(max-width:900px){.ugsci-file-workbench-body{grid-template-columns:190px minmax(0,1fr);}.ugsci-file-document-heading{padding:18px;}.ugsci-file-viewbar,.ugsci-file-name{padding:0 18px 14px;}.ugsci-file-source textarea,.ugsci-file-preview{padding:18px;}}
@media(max-width:680px){.ugsci-files-expanded [class*="-modal-content"]{height:calc(100dvh - 24px);}.ugsci-files-expanded .ugsci-expert-settings-identity{padding:10px 14px;}.ugsci-file-workbench-toolbar{padding:10px 14px;gap:8px;}.ugsci-file-workbench-title{display:none;}.ugsci-file-workbench-toolbar>button:last-child{margin-left:auto;}.ugsci-file-workbench-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}.ugsci-file-nav{padding:8px;border-right:0;border-bottom:1px solid var(--expert-line);}.ugsci-file-nav-heading,.ugsci-file-nav>p{display:none;}.ugsci-file-nav nav{display:flex;gap:6px;max-height:80px;}.ugsci-file-nav-item{width:auto;min-width:155px;flex-shrink:0;padding:8px;margin:0;}.ugsci-file-nav-item>small{display:none;}.ugsci-file-nav-item[aria-current=page]{box-shadow:inset 0 -2px var(--expert-primary);}.ugsci-file-document-heading{padding:12px 14px;}.ugsci-file-document-heading h3{font-size:16px;}.ugsci-file-viewbar{padding:0 14px 12px;}.ugsci-file-view-split{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(90px,1fr) minmax(90px,1fr);}.ugsci-file-view-split .ugsci-file-preview{border-left:0;border-top:1px solid var(--expert-line);}.ugsci-file-document-footer{padding:10px 14px;flex-wrap:wrap;}.ugsci-file-name{padding:0 14px 12px;}.ugsci-file-name input{width:100%;}.ugsci-file-source textarea,.ugsci-file-preview{padding:14px;}.ugsci-file-workbench :is(button,[class*="-segmented-item"]){min-height:36px;}.ugsci-file-workbench button[role=switch]{min-height:16px;}}
`, tn = "__new_markdown__", fr = {
  "AGENTS.md": "行为规则与工作约定",
  "SOUL.md": "角色定位与表达风格",
  "PROFILE.md": "身份与背景资料",
  "BOOTSTRAP.md": "首次启动引导",
  "HEARTBEAT.md": "自动检查任务",
  "MEMORY.md": "长期记忆"
};
function nn(e) {
  return e.isNew ? !!(e.name || e.content) : e.content !== e.baseline;
}
function Hl({
  agentId: e,
  systemPromptFiles: t,
  onRefresh: n,
  onDirtyChange: r,
  onEditorOpenChange: a,
  onSavingChange: i
}) {
  const s = O().React, { useState: l, useEffect: o, useRef: d } = s, {
    Button: c,
    Input: m,
    List: u,
    Switch: p,
    Tag: y,
    Spin: g,
    Empty: b,
    Segmented: x,
    Alert: f,
    Modal: w,
    message: h
  } = O().antd, [v, k] = w.useModal(), [I, $] = l([]), [_, B] = l(!0), [j, E] = l(""), [T, L] = l(t), [V, M] = l(!1), [C, A] = l({}), [z, P] = l(null), [q, U] = l("split"), [N, Q] = l(!1), [D, X] = l(""), Y = d(!0), re = d(0), se = d(/* @__PURE__ */ new Map()), K = d(0), pe = d(!1), fe = Object.values(C).some(nn), F = z ? C[z] : void 0;
  o(() => (Y.current = !0, () => {
    Y.current = !1;
  }), []), o(() => {
    r == null || r(fe);
  }, [fe, r]), o(() => {
    i == null || i(N || V);
  }, [N, V, i]), o(() => {
    pe.current || L(t);
  }, [t]);
  async function H() {
    const J = ++re.current;
    B(!0), E(""), Jn(e);
    try {
      const R = await cl(e);
      Y.current && J === re.current && $(R);
    } catch (R) {
      Y.current && J === re.current && E(R.message || "加载工作区文档失败");
    } finally {
      Y.current && J === re.current && B(!1);
    }
  }
  o(() => {
    H();
  }, [e]);
  async function me(J) {
    const R = ++K.current;
    se.current.set(J, R), A((ce) => ({
      ...ce,
      [J]: {
        name: J,
        content: "",
        baseline: "",
        isNew: !1,
        loading: !0,
        error: ""
      }
    }));
    try {
      const ce = await ye(
        `/workspace/files/${encodeURIComponent(J)}`,
        {
          headers: { "X-Agent-Id": e },
          bypassCache: !0
        }
      );
      if (!Y.current || se.current.get(J) !== R)
        return;
      A((he) => ({
        ...he,
        [J]: {
          ...he[J],
          content: ce.content || "",
          baseline: ce.content || "",
          loading: !1
        }
      }));
    } catch (ce) {
      if (!Y.current || se.current.get(J) !== R)
        return;
      A((he) => ({
        ...he,
        [J]: {
          ...he[J],
          loading: !1,
          error: ce.message || "读取文件失败"
        }
      }));
    }
  }
  function _e(J) {
    a == null || a(!0), P(J), X(""), C[J] || me(J);
  }
  function Ee() {
    a == null || a(!0), A(
      (J) => J[tn] ? J : {
        ...J,
        [tn]: {
          name: "",
          content: "",
          baseline: "",
          isNew: !0,
          loading: !1,
          error: ""
        }
      }
    ), P(tn), X("");
  }
  function oe(J) {
    z && (A((R) => ({
      ...R,
      [z]: { ...R[z], ...J }
    })), X(""));
  }
  function Ce() {
    if (pe.current) return;
    const J = () => {
      se.current.clear(), a == null || a(!1), A({}), P(null), X("");
    };
    if (!fe) return J();
    v.confirm({
      title: "还有未保存的文档修改",
      content: "返回将放弃所有文档草稿，已保存的文件会保留。",
      okText: "放弃修改并返回",
      cancelText: "继续编辑",
      onOk: J
    });
  }
  async function ke(J, R) {
    if (pe.current) return;
    if (!R && J === "AGENTS.md") {
      h.warning("AGENTS.md 是核心配置文件，不能取消挂载");
      return;
    }
    const ce = T, he = R ? [.../* @__PURE__ */ new Set([...ce, J])] : ce.filter((Z) => Z !== J);
    pe.current = !0, M(!0), L(he);
    try {
      if (await pl(e, he), !Y.current) return;
      h.success(R ? "已挂载到系统提示" : "已取消挂载"), n();
    } catch (Z) {
      if (!Y.current) return;
      L(ce), h.error(Z.message || "更新挂载失败");
    } finally {
      pe.current = !1, Y.current && M(!1);
    }
  }
  async function Ie() {
    if (!z || !F || F.loading || F.error || !nn(F) || pe.current)
      return;
    const J = z, R = F;
    let ce;
    try {
      if (ce = ml(R.name), R.isNew && I.some(
        (he) => he.filename.toLowerCase() === ce.toLowerCase()
      ))
        throw new Error("同名文件已存在，请更换文件名");
      if (!R.content.trim()) throw new Error("请输入文档内容");
      if (new TextEncoder().encode(R.content).length > 1024 * 1024)
        throw new Error("文档内容不能超过 1 MB");
    } catch (he) {
      X(he.message);
      return;
    }
    pe.current = !0, Q(!0), X("");
    try {
      if (R.isNew) {
        const he = await dl(
          e,
          ce,
          R.content,
          !0
        );
        if (!Y.current) return;
        L(he.system_prompt_files);
      } else await Dt(e, ce, R.content);
      if (!Y.current) return;
      A((he) => {
        const Z = { ...he };
        return Z[ce] = {
          ...he[J],
          name: ce,
          baseline: R.content,
          isNew: !1
        }, J !== ce && delete Z[J], Z;
      }), P((he) => he === J ? ce : he), h.success("文档已保存"), H(), n();
    } catch (he) {
      Y.current && X(he.message || "保存失败，请重试");
    } finally {
      pe.current = !1, Y.current && Q(!1);
    }
  }
  const xe = (J) => /* @__PURE__ */ s.createElement(
    p,
    {
      "aria-label": `挂载 ${J}`,
      size: "small",
      checked: T.includes(J),
      disabled: N || V || J === "AGENTS.md",
      onChange: (R) => void ke(J, R)
    }
  ), ge = /* @__PURE__ */ s.createElement(c, { onClick: Ee, disabled: N || V }, "新建 Markdown 文档"), te = j ? /* @__PURE__ */ s.createElement(
    f,
    {
      type: "error",
      showIcon: !0,
      message: j,
      action: /* @__PURE__ */ s.createElement(c, { onClick: () => void H() }, "重试")
    }
  ) : null;
  if (z === null)
    return /* @__PURE__ */ s.createElement("div", { className: "ugsci-expert-files" }, /* @__PURE__ */ s.createElement("style", null, Wa), k, /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-list-toolbar" }, /* @__PURE__ */ s.createElement("span", null, "工作区文档 (", I.length, ")", " ", /* @__PURE__ */ s.createElement("small", null, "· ", T.length, " 个已挂载")), /* @__PURE__ */ s.createElement("div", null, /* @__PURE__ */ s.createElement(c, { onClick: () => void H(), loading: _ }, "刷新"), ge)), te, /* @__PURE__ */ s.createElement(g, { spinning: _ }, /* @__PURE__ */ s.createElement(
      u,
      {
        dataSource: I,
        locale: {
          emptyText: /* @__PURE__ */ s.createElement(
            b,
            {
              description: "暂无 Markdown 文档",
              image: b.PRESENTED_IMAGE_SIMPLE
            }
          )
        },
        renderItem: (J) => /* @__PURE__ */ s.createElement(
          u.Item,
          {
            actions: [
              /* @__PURE__ */ s.createElement(
                c,
                {
                  key: "edit",
                  type: "link",
                  "aria-label": `编辑 ${J.filename}`,
                  onClick: () => _e(J.filename)
                },
                "编辑"
              )
            ]
          },
          /* @__PURE__ */ s.createElement(
            u.Item.Meta,
            {
              title: /* @__PURE__ */ s.createElement("span", null, J.filename, " ", /* @__PURE__ */ s.createElement(y, null, Bl.includes(J.filename) ? "内置" : "工作文档")),
              description: `${fr[J.filename] || "自定义参考文档"} · ${(J.size / 1024).toFixed(1)} KB · 修改于 ${new Date(
                J.modified_time
              ).toLocaleString()}`
            }
          ),
          xe(J.filename)
        )
      }
    )));
  const ne = [
    ...I.map((J) => J.filename),
    ...Object.keys(C).filter(
      (J) => !I.some((R) => R.filename === J)
    )
  ];
  return /* @__PURE__ */ s.createElement(
    "div",
    {
      className: "ugsci-expert-files ugsci-file-workbench",
      role: "region",
      "aria-label": "专家文档工作台"
    },
    /* @__PURE__ */ s.createElement("style", null, Wa),
    k,
    /* @__PURE__ */ s.createElement("header", { className: "ugsci-file-workbench-toolbar" }, /* @__PURE__ */ s.createElement(c, { onClick: Ce, disabled: N || V }, "返回专家设置"), /* @__PURE__ */ s.createElement("span", { className: "ugsci-file-workbench-title" }, "文件与提示词"), ge),
    /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-workbench-body" }, /* @__PURE__ */ s.createElement("aside", { className: "ugsci-file-nav", "aria-label": "工作区文档" }, /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-nav-heading" }, /* @__PURE__ */ s.createElement("strong", null, "工作区文档"), /* @__PURE__ */ s.createElement(
      c,
      {
        size: "small",
        onClick: () => void H(),
        loading: _
      },
      "刷新"
    )), te, /* @__PURE__ */ s.createElement("nav", null, ne.map((J) => {
      const R = C[J], ce = (R == null ? void 0 : R.name) || (J === tn ? "未命名文档" : J);
      return /* @__PURE__ */ s.createElement(
        "button",
        {
          key: J,
          type: "button",
          className: "ugsci-file-nav-item",
          disabled: N || V,
          "aria-current": z === J ? "page" : void 0,
          onClick: () => _e(J)
        },
        /* @__PURE__ */ s.createElement("span", null, ce, /* @__PURE__ */ s.createElement("small", null, R && nn(R) ? "未保存" : T.includes(J) ? "已挂载" : "未挂载")),
        /* @__PURE__ */ s.createElement("small", null, fr[J] || (J === tn ? "保存后自动挂载" : "自定义参考文档"))
      );
    })), /* @__PURE__ */ s.createElement("p", null, "已挂载的文件会加入专家的系统提示。")), /* @__PURE__ */ s.createElement("main", { className: "ugsci-file-document" }, /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-document-heading" }, /* @__PURE__ */ s.createElement("div", null, /* @__PURE__ */ s.createElement("h3", null, F != null && F.isNew ? "新建文档" : z), /* @__PURE__ */ s.createElement("p", null, fr[z] || "自定义参考文档")), F && !F.isNew && /* @__PURE__ */ s.createElement("label", { className: "ugsci-file-mount" }, "加入系统提示 ", xe(z))), (F == null ? void 0 : F.isNew) && /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-name" }, /* @__PURE__ */ s.createElement("label", { htmlFor: "ugsci-new-document-name" }, "文件名"), /* @__PURE__ */ s.createElement(
      m,
      {
        id: "ugsci-new-document-name",
        value: F.name,
        disabled: N,
        placeholder: "例如 REFERENCE.md",
        onChange: (J) => oe({ name: J.target.value })
      }
    ), /* @__PURE__ */ s.createElement("small", null, "保存后自动挂载到系统提示")), /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-viewbar" }, /* @__PURE__ */ s.createElement(
      x,
      {
        "aria-label": "文档视图",
        options: [
          { label: "源码", value: "source" },
          { label: "分栏", value: "split" },
          { label: "预览", value: "preview" }
        ],
        value: q,
        onChange: (J) => U(J)
      }
    ), /* @__PURE__ */ s.createElement("small", null, "Markdown")), D && /* @__PURE__ */ s.createElement(f, { type: "error", showIcon: !0, message: D }), F != null && F.loading ? /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-feedback" }, /* @__PURE__ */ s.createElement(g, null), /* @__PURE__ */ s.createElement("span", { role: "status" }, "正在读取文档")) : F != null && F.error ? /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-feedback" }, /* @__PURE__ */ s.createElement(
      f,
      {
        type: "error",
        showIcon: !0,
        message: F.error,
        action: /* @__PURE__ */ s.createElement(c, { onClick: () => void me(z) }, "重新读取")
      }
    )) : F && /* @__PURE__ */ s.createElement("div", { className: `ugsci-file-editors ugsci-file-view-${q}` }, q !== "preview" && /* @__PURE__ */ s.createElement("div", { className: "ugsci-file-source" }, /* @__PURE__ */ s.createElement(
      m.TextArea,
      {
        "aria-label": "Markdown 源码",
        spellCheck: !1,
        value: F.content,
        onChange: (J) => oe({ content: J.target.value }),
        onKeyDown: (J) => {
          (J.ctrlKey || J.metaKey) && J.key.toLowerCase() === "s" && (J.preventDefault(), Ie());
        }
      }
    )), q !== "source" && /* @__PURE__ */ s.createElement(
      "article",
      {
        className: "ugsci-file-preview",
        "aria-label": "Markdown 预览",
        style: {
          whiteSpace: O().ReactMarkdown && O().remarkGfm ? "normal" : "pre-wrap"
        }
      },
      F.content ? It(F.content, s) : /* @__PURE__ */ s.createElement(
        b,
        {
          description: "输入 Markdown 后在这里预览",
          image: b.PRESENTED_IMAGE_SIMPLE
        }
      )
    )), /* @__PURE__ */ s.createElement("footer", { className: "ugsci-file-document-footer" }, /* @__PURE__ */ s.createElement("span", { role: "status" }, F && !F.loading && !F.error ? `${F.content.length} 字符 · 约 ${Math.ceil(
      F.content.length / 4
    )} tokens · ${F.isNew ? "待创建" : nn(F) ? "未保存" : "已保存"}` : ""), /* @__PURE__ */ s.createElement(
      c,
      {
        type: "primary",
        style: et,
        onClick: () => void Ie(),
        loading: N,
        disabled: !F || F.loading || !!F.error || V || !nn(F)
      },
      "保存文档"
    ))))
  );
}
const Vt = {
  marginBottom: 4,
  fontSize: 13,
  fontWeight: 500,
  color: "var(--app-text, var(--ant-color-text))",
  display: "flex",
  alignItems: "center",
  gap: 4
}, rs = { marginBottom: 16 }, as = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "0 16px",
  marginBottom: 16
}, Za = {
  fontSize: 13,
  fontWeight: 600,
  color: "var(--app-text, var(--ant-color-text))",
  marginBottom: 12,
  paddingBottom: 8,
  borderBottom: "1px solid var(--app-border, var(--ant-color-border-secondary))"
}, is = {
  fontSize: 12,
  color: "var(--app-text-secondary, var(--ant-color-text-secondary))",
  marginLeft: 8
};
function Ul({
  agentId: e,
  onDirtyChange: t
}) {
  const n = O().React, { useState: r, useEffect: a, useCallback: i } = n, {
    Switch: s,
    InputNumber: l,
    Select: o,
    Button: d,
    Spin: c,
    Space: m,
    Typography: u,
    message: p
  } = O().antd, { PlayCircleOutlined: y, SaveOutlined: g } = O().antdIcons || {}, { Text: b } = u, [x, f] = r(!0), [w, h] = r(!1), [v, k] = r(!1), [I, $] = r(!1), [_, B] = r(6), [j, E] = r("h"), [T, L] = r("main"), [V, M] = r(300), [C, A] = r(!1), [z, P] = r("08:00"), [q, U] = r("22:00"), N = ns(
    x,
    {
      enabled: I,
      everyNumber: _,
      everyUnit: j,
      target: T,
      timeoutSeconds: V,
      useActiveHours: C,
      activeHoursStart: z,
      activeHoursEnd: q
    },
    t
  ), Q = i(async () => {
    var K, pe;
    f(!0);
    try {
      const fe = await xl(e), F = El(fe.every ?? "6h");
      $(fe.enabled ?? !1), B(F.number), E(F.unit), L(fe.target ?? "main"), M(fe.timeoutSeconds ?? 300), A(!!fe.activeHours), P(((K = fe.activeHours) == null ? void 0 : K.start) ?? "08:00"), U(((pe = fe.activeHours) == null ? void 0 : pe.end) ?? "22:00");
    } catch (fe) {
      p.error(fe.message || "加载心跳配置失败");
    } finally {
      f(!1);
    }
  }, [e]);
  a(() => {
    Q();
  }, [Q]);
  const D = async () => {
    h(!0);
    try {
      await _l(e, {
        enabled: I,
        every: wl({ number: _, unit: j }),
        target: T,
        timeoutSeconds: V,
        activeHours: C && z && q ? { start: z, end: q } : void 0
      }), N(), p.success("心跳配置已保存");
    } catch (K) {
      p.error(K.message || "保存心跳配置失败");
    } finally {
      h(!1);
    }
  }, X = async () => {
    k(!0);
    try {
      await Sl(e), p.success("已触发心跳检查");
    } catch (K) {
      p.error(K.message || "触发心跳失败");
    } finally {
      k(!1);
    }
  };
  if (x)
    return n.createElement(
      "div",
      { style: { textAlign: "center", padding: 40 } },
      n.createElement(c, { size: "large" })
    );
  const Y = (K, pe, fe) => n.createElement(
    "div",
    { style: rs },
    n.createElement("div", { style: Vt }, K),
    pe,
    fe ? n.createElement(
      b,
      { type: "secondary", style: is },
      fe
    ) : null
  ), re = (K, pe, fe, F) => n.createElement(
    "div",
    { className: "ugsci-config-pair", style: as },
    n.createElement(
      "div",
      null,
      n.createElement("div", { style: Vt }, K),
      pe
    ),
    n.createElement(
      "div",
      null,
      n.createElement("div", { style: Vt }, fe),
      F
    )
  ), { Divider: se } = O().antd;
  return n.createElement(
    "div",
    { style: { paddingBottom: 8 } },
    // ── Section: 基本设置 ──
    n.createElement("div", { style: Za }, "基本设置"),
    Y(
      "启用心跳",
      n.createElement(s, {
        checked: I,
        onChange: (K) => $(K)
      }),
      I ? "已启用，专家将定期自检" : "已停用"
    ),
    re(
      "检查频率",
      n.createElement(
        m,
        null,
        n.createElement(l, {
          min: 1,
          value: _,
          onChange: (K) => B(K ?? 1),
          style: { width: "100%" }
        }),
        n.createElement(o, {
          value: j,
          onChange: (K) => E(K),
          style: { width: 90 },
          options: [
            { value: "m", label: "分钟" },
            { value: "h", label: "小时" }
          ]
        })
      ),
      "心跳目标",
      n.createElement(o, {
        value: T,
        onChange: (K) => L(K),
        style: { width: "100%" },
        options: [
          { value: "main", label: "主会话 (main)" },
          { value: "last", label: "最近会话 (last)" },
          { value: "inbox", label: "收件箱 (inbox)" }
        ]
      })
    ),
    Y(
      "超时时间 (秒)",
      n.createElement(l, {
        min: 1,
        max: 3600,
        value: V,
        onChange: (K) => M(K ?? 300),
        style: { width: 200 }
      })
    ),
    // ── Section: 活跃时段 ──
    n.createElement(se, { style: { margin: "8px 0 16px" } }),
    n.createElement("div", { style: Za }, "活跃时段"),
    Y(
      "启用活跃时段限制",
      n.createElement(s, {
        checked: C,
        onChange: (K) => A(K)
      }),
      "仅在指定时段内触发心跳"
    ),
    C ? re(
      "开始时间",
      n.createElement("input", {
        type: "time",
        value: z,
        onChange: (K) => P(K.target.value),
        style: {
          width: "100%",
          padding: "4px 11px",
          borderRadius: 6,
          border: "1px solid var(--ant-color-border, #d9d9d9)",
          fontSize: 14
        }
      }),
      "结束时间",
      n.createElement("input", {
        type: "time",
        value: q,
        onChange: (K) => U(K.target.value),
        style: {
          width: "100%",
          padding: "4px 11px",
          borderRadius: 6,
          border: "1px solid var(--ant-color-border, #d9d9d9)",
          fontSize: 14
        }
      })
    ) : null,
    // ── Action buttons ──
    n.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "flex-end",
          marginTop: 16,
          gap: 8
        }
      },
      n.createElement(
        d,
        {
          type: "primary",
          icon: g ? n.createElement(g) : void 0,
          loading: w,
          onClick: D,
          style: et
        },
        "保存配置"
      ),
      n.createElement(
        d,
        {
          icon: y ? n.createElement(y) : void 0,
          loading: v,
          onClick: X
        },
        "立即执行"
      )
    )
  );
}
function Dl({
  agentId: e,
  onRefresh: t
}) {
  const n = O().React, { useState: r, useEffect: a, useCallback: i } = n, {
    List: s,
    Tag: l,
    Switch: o,
    Button: d,
    Empty: c,
    Spin: m,
    Typography: u,
    message: p
  } = O().antd, { PlusOutlined: y, ReloadOutlined: g, DeleteOutlined: b } = O().antdIcons || {}, { Text: x, Paragraph: f } = u, [w, h] = r([]), [v, k] = r(!0), [I, $] = r(!1), [_, B] = r([]), [j, E] = r(!1), T = i(async () => {
    k(!0);
    try {
      const z = await Xn(e);
      h(z);
    } catch (z) {
      p.error(z.message || "加载技能失败"), h([]);
    } finally {
      k(!1);
    }
  }, [e]);
  a(() => {
    T();
  }, [T]);
  const L = async () => {
    $(!0), E(!0);
    try {
      const z = await Jr(!0);
      B(z);
    } catch (z) {
      p.error(z.message || "加载技能池失败");
    } finally {
      E(!1);
    }
  }, V = async (z) => {
    let P = 0, q = 0;
    for (const U of z)
      try {
        await Qi(e, U), P++;
      } catch {
        q++;
      }
    P > 0 ? (p.success(
      `成功添加 ${P} 个技能${q > 0 ? `，${q} 个失败` : ""}`
    ), T(), t()) : q > 0 && p.error("添加技能失败"), $(!1);
  }, M = async (z, P) => {
    try {
      P ? await Ki(e, z.name) : await Yi(e, z.name), p.success(P ? "已启用" : "已停用"), T(), t();
    } catch (q) {
      p.error(q.message || "操作失败");
    }
  }, C = async (z) => {
    try {
      await Xi(e, z), p.success(`技能「${z}」已移除`), T(), t();
    } catch (P) {
      p.error(P.message || "移除技能失败");
    }
  };
  if (v)
    return n.createElement(
      "div",
      { style: { textAlign: "center", padding: 40 } },
      n.createElement(m, { size: "large" })
    );
  const A = w.filter((z) => z.enabled !== !1);
  return n.createElement(
    "div",
    null,
    n.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12
        }
      },
      n.createElement(
        x,
        { strong: !0 },
        `技能列表 (${w.length}，已启用 ${A.length})`
      ),
      n.createElement(
        "div",
        { style: { display: "flex", gap: 8 } },
        n.createElement(
          d,
          {
            size: "small",
            icon: g ? n.createElement(g) : void 0,
            onClick: () => {
              Rt(), T();
            }
          },
          "刷新"
        ),
        n.createElement(
          d,
          {
            type: "primary",
            size: "small",
            icon: y ? n.createElement(y) : void 0,
            onClick: L,
            style: et
          },
          "从技能池添加"
        )
      )
    ),
    w.length === 0 ? n.createElement(c, {
      description: "该专家暂无技能",
      image: c.PRESENTED_IMAGE_SIMPLE
    }) : n.createElement(s, {
      dataSource: w,
      renderItem: (z) => n.createElement(
        s.Item,
        {
          actions: [
            n.createElement(o, {
              key: "toggle",
              size: "small",
              checked: z.enabled !== !1,
              onChange: (P) => M(z, P)
            }),
            n.createElement(
              d,
              {
                key: "del",
                type: "link",
                size: "small",
                danger: !0,
                icon: b ? n.createElement(b) : void 0,
                onClick: () => C(z.name)
              },
              "移除"
            )
          ]
        },
        n.createElement(
          "div",
          { style: { width: "100%" } },
          n.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 4
              }
            },
            z.emoji ? n.createElement(
              "span",
              { style: { fontSize: 16 } },
              z.emoji
            ) : null,
            n.createElement(
              x,
              { strong: !0 },
              Be(z.name)
            ),
            z.version_text ? n.createElement(
              l,
              { style: { fontSize: 10 } },
              `v${z.version_text}`
            ) : null
          ),
          z.description ? n.createElement(
            f,
            {
              type: "secondary",
              style: { fontSize: 12, margin: 0 },
              ellipsis: { rows: 2 }
            },
            z.description
          ) : null
        )
      )
    }),
    n.createElement(jl, {
      open: I,
      onClose: () => $(!1),
      poolSkills: _,
      installedSkillNames: w.map((z) => z.name),
      loading: j,
      onInstall: V
    })
  );
}
function ql({
  agentId: e,
  onRefresh: t,
  isActive: n
}) {
  const r = O().React, { useState: a, useEffect: i, useCallback: s } = r, {
    List: l,
    Tag: o,
    Button: d,
    Empty: c,
    Spin: m,
    Modal: u,
    Input: p,
    Typography: y,
    message: g
  } = O().antd, { PlusOutlined: b, ReloadOutlined: x, DeleteOutlined: f } = O().antdIcons || {}, { Text: w, Paragraph: h } = y, { TextArea: v } = p, [k, I] = a([]), [$, _] = a(!0), [B, j] = a(!1), [E, T] = a(`{
  "mcpServers": {
    "example-client": {
      "command": "npx",
      "args": ["-y", "@example/mcp-server"],
      "env": {}
    }
  }
}`), [L, V] = a(!1), M = s(async () => {
    _(!0);
    try {
      const P = await Qr(e);
      I(P);
    } catch (P) {
      g.error(P.message || "加载 MCP 失败"), I([]);
    } finally {
      _(!1);
    }
  }, [e]);
  i(() => {
    M();
  }, [M]), i(() => {
    n && M();
  }, [n, M]);
  const C = async (P) => {
    try {
      await bl(e, P), g.success("已切换 MCP 状态"), M(), t();
    } catch (q) {
      g.error(q.message || "切换失败");
    }
  }, A = async (P) => {
    try {
      await hl(e, P), g.success(`MCP「${P}」已移除`), M(), t();
    } catch (q) {
      g.error(q.message || "移除 MCP 失败");
    }
  }, z = async () => {
    V(!0);
    try {
      const P = JSON.parse(E), q = P.mcpServers || P, U = Object.entries(q);
      if (U.length === 0) {
        g.warning("未找到 MCP 客户端配置");
        return;
      }
      for (const [N, Q] of U) {
        const D = Q, X = D.url ? "streamable_http" : "stdio";
        await Kr(e, {
          client_key: N,
          client: {
            name: D.name || N,
            description: D.description || "",
            enabled: !0,
            transport: X,
            url: D.url || "",
            command: D.command || "",
            args: D.args || [],
            env: D.env || {},
            cwd: D.cwd || "",
            headers: D.headers || {}
          }
        });
      }
      g.success("MCP 客户端已创建"), j(!1), M(), t();
    } catch (P) {
      P instanceof SyntaxError ? g.error("JSON 格式错误：" + P.message) : g.error(P.message || "创建 MCP 失败");
    } finally {
      V(!1);
    }
  };
  return $ ? r.createElement(
    "div",
    { style: { textAlign: "center", padding: 40 } },
    r.createElement(m, { size: "large" })
  ) : r.createElement(
    "div",
    null,
    r.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12
        }
      },
      r.createElement(
        w,
        { strong: !0 },
        `MCP 客户端 (${k.length})`
      ),
      r.createElement(
        "div",
        { style: { display: "flex", gap: 8 } },
        r.createElement(
          d,
          {
            size: "small",
            icon: x ? r.createElement(x) : void 0,
            onClick: () => {
              Rt(), M();
            }
          },
          "刷新"
        ),
        r.createElement(
          d,
          {
            type: "primary",
            size: "small",
            icon: b ? r.createElement(b) : void 0,
            onClick: () => j(!0),
            style: et
          },
          "添加 MCP"
        )
      )
    ),
    k.length === 0 ? r.createElement(c, {
      description: "该专家暂无 MCP 客户端",
      image: c.PRESENTED_IMAGE_SIMPLE
    }) : r.createElement(l, {
      dataSource: k,
      renderItem: (P) => r.createElement(
        l.Item,
        {
          actions: [
            r.createElement(
              d,
              {
                key: "toggle",
                size: "small",
                onClick: () => C(P.key)
              },
              P.enabled ? "停用" : "启用"
            ),
            r.createElement(
              d,
              {
                key: "del",
                type: "link",
                size: "small",
                danger: !0,
                icon: f ? r.createElement(f) : void 0,
                onClick: () => A(P.key)
              },
              "移除"
            )
          ]
        },
        r.createElement(
          "div",
          { style: { width: "100%" } },
          r.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 4
              }
            },
            r.createElement(
              "span",
              { style: { fontSize: 14 } },
              "🔌"
            ),
            r.createElement(
              w,
              { strong: !0 },
              P.name || P.key
            ),
            r.createElement(
              o,
              {
                color: P.enabled ? "green" : "default",
                style: { fontSize: 10 }
              },
              P.enabled ? "启用" : "停用"
            ),
            r.createElement(
              o,
              { color: "purple", style: { fontSize: 10 } },
              P.transport
            )
          ),
          P.description ? r.createElement(
            h,
            {
              type: "secondary",
              style: { fontSize: 12, margin: 0 },
              ellipsis: { rows: 2 }
            },
            P.description
          ) : null,
          P.tools && P.tools.length > 0 ? r.createElement(
            "div",
            {
              style: {
                marginTop: 4,
                fontSize: 11,
                color: "var(--ant-color-text-tertiary, #8c8c8c)"
              }
            },
            `提供 ${P.tools.length} 个工具`
          ) : null
        )
      )
    }),
    // Create MCP modal
    r.createElement(
      u,
      {
        open: B,
        title: "添加 MCP 客户端 (JSON)",
        onCancel: () => j(!1),
        onOk: z,
        confirmLoading: L,
        okText: "创建",
        width: 560
      },
      r.createElement(
        "div",
        {
          style: {
            marginBottom: 8,
            fontSize: 12,
            color: "var(--ant-color-text-tertiary, #8c8c8c)"
          }
        },
        "粘贴 MCP 配置 JSON（支持 mcpServers 格式），将创建到当前专家工作区："
      ),
      r.createElement(v, {
        value: E,
        onChange: (P) => T(P.target.value),
        rows: 12,
        style: { fontFamily: "monospace", fontSize: 12 }
      })
    )
  );
}
function Fl({
  agentId: e,
  onDirtyChange: t
}) {
  const n = O().React, { useState: r, useEffect: a, useCallback: i, useRef: s } = n, {
    Card: l,
    InputNumber: o,
    Input: d,
    Select: c,
    Switch: m,
    Button: u,
    Spin: p,
    Space: y,
    Typography: g,
    Divider: b,
    message: x
  } = O().antd, { SaveOutlined: f } = O().antdIcons || {}, { Text: w } = g, [h, v] = r(!0), [k, I] = r(!1), $ = s(null), [_, B] = r(60), [j, E] = r(""), [T, L] = r(!0), [V, M] = r(30), [C, A] = r("zh"), [z, P] = r("UTC"), [q, U] = r(!0), [N, Q] = r(100), [D, X] = r(!0), [Y, re] = r(3), [se, K] = r(1), [pe, fe] = r(!0), [F, H] = r(3), [me, _e] = r(2), [Ee, oe] = r(60), [Ce, ke] = r(1), [Ie, xe] = r(0), [ge, te] = r(1), [ne, J] = r(0), [R, ce] = r(30), [he, Z] = r(50), [ve, ee] = r("light"), [we, Te] = r("scroll"), [W, be] = r("remelight"), [Pe, Ze] = r("AUTO"), Ke = ns(
    h,
    {
      shellTimeout: _,
      shellExecutable: j,
      autoTitleEnabled: T,
      autoTitleTimeout: V,
      language: C,
      timezone: z,
      iterEnabled: q,
      maxIters: N,
      doomLoopEnabled: D,
      doomWindowSize: Y,
      doomSimilarity: se,
      llmRetryEnabled: pe,
      llmMaxRetries: F,
      llmBackoffBase: me,
      llmBackoffCap: Ee,
      llmMaxConcurrent: Ce,
      llmMaxQpm: Ie,
      llmRateLimitPause: ge,
      llmRateLimitJitter: ne,
      llmAcquireTimeout: R,
      historyMaxLength: he,
      contextBackend: ve,
      contextStrategy: we,
      memoryBackend: W,
      approvalLevel: Pe
    },
    t
  ), G = i(async () => {
    var ue, qe, He, We, ft, Qe;
    v(!0);
    try {
      const [Re, yt, ot] = await Promise.all([
        kl(e),
        Tl(e).catch(() => "zh"),
        Il().catch(() => "UTC")
      ]);
      $.current = Re, B(Re.shell_command_timeout ?? 60), E(Re.shell_command_executable ?? "");
      const Ue = Re.auto_title_config ?? {
        enabled: !0,
        timeout_seconds: 30
      };
      L(Ue.enabled ?? !0), M(Ue.timeout_seconds ?? 30), A(yt), P(ot);
      const Ne = Re.loop ?? {};
      U(((ue = Ne.iteration) == null ? void 0 : ue.enabled) ?? !0), Q(((qe = Ne.iteration) == null ? void 0 : qe.max_iterations) ?? Re.max_iters ?? 100), X(((He = Ne.doom_loop) == null ? void 0 : He.enabled) ?? !0), re(((We = Ne.doom_loop) == null ? void 0 : We.window_size) ?? 3), K(((ft = Ne.doom_loop) == null ? void 0 : ft.similarity_threshold) ?? 1), fe(Re.llm_retry_enabled ?? !0), H(Re.llm_max_retries ?? 3), _e(Re.llm_backoff_base ?? 2), oe(Re.llm_backoff_cap ?? 60), ke(Re.llm_max_concurrent ?? 1), xe(Re.llm_max_qpm ?? 0), te(Re.llm_rate_limit_pause ?? 1), J(Re.llm_rate_limit_jitter ?? 0), ce(Re.llm_acquire_timeout ?? 30), Z(Re.history_max_length ?? 50), ee(Re.context_manager_backend ?? "light"), Te(((Qe = Re.light_context_config) == null ? void 0 : Qe.strategy) ?? "scroll"), be(Re.memory_manager_backend ?? "remelight"), Ze(Re.approval_level ?? "AUTO");
    } catch (Re) {
      x.error(Re.message || "加载运行配置失败");
    } finally {
      v(!1);
    }
  }, [e]);
  a(() => {
    G();
  }, [G]);
  const Se = async () => {
    var qe, He;
    const ue = $.current;
    if (ue) {
      I(!0);
      try {
        const We = {
          ...ue,
          max_iters: N,
          loop: {
            ...ue.loop ?? {},
            iteration: { enabled: q, max_iterations: N },
            doom_loop: {
              enabled: D,
              window_size: Y,
              similarity_threshold: se,
              stages: ((He = (qe = ue.loop) == null ? void 0 : qe.doom_loop) == null ? void 0 : He.stages) ?? []
            }
          },
          shell_command_timeout: _,
          shell_command_executable: j,
          auto_title_config: {
            enabled: T,
            timeout_seconds: V
          },
          llm_retry_enabled: pe,
          llm_max_retries: F,
          llm_backoff_base: me,
          llm_backoff_cap: Ee,
          llm_max_concurrent: Ce,
          llm_max_qpm: Ie,
          llm_rate_limit_pause: ge,
          llm_rate_limit_jitter: ne,
          llm_acquire_timeout: R,
          history_max_length: he,
          context_manager_backend: ve,
          light_context_config: {
            ...ue.light_context_config ?? {},
            strategy: we
          },
          memory_manager_backend: W,
          approval_level: Pe
        };
        await Cl(e, We), $.current = We, C && await Ml(e, C), z && await zl(z), Ke(), x.success("运行配置已保存");
      } catch (We) {
        x.error(We.message || "保存运行配置失败");
      } finally {
        I(!1);
      }
    }
  };
  if (h)
    return n.createElement(
      "div",
      { style: { textAlign: "center", padding: 40 } },
      n.createElement(p, { size: "large" })
    );
  const $e = (ue, qe, He) => n.createElement(
    "div",
    { style: rs },
    n.createElement("div", { style: Vt }, ue),
    qe,
    He ? n.createElement(
      w,
      { type: "secondary", style: is },
      He
    ) : null
  ), Fe = (ue, qe, He, We) => n.createElement(
    "div",
    { className: "ugsci-config-pair", style: as },
    n.createElement(
      "div",
      null,
      n.createElement("div", { style: Vt }, ue),
      qe
    ),
    n.createElement(
      "div",
      null,
      n.createElement("div", { style: Vt }, He),
      We
    )
  );
  return n.createElement(
    "div",
    { style: { paddingBottom: 8 } },
    // ── Section: 基础设置 ──
    n.createElement(
      "details",
      { className: "ugsci-config-section", open: !0 },
      n.createElement("summary", null, "基础设置"),
      Fe(
        "Shell 命令超时 (秒)",
        n.createElement(o, {
          min: 1,
          value: _,
          onChange: (ue) => B(ue ?? 60),
          style: { width: "100%" }
        }),
        "Shell 可执行文件",
        n.createElement(d, {
          value: j,
          onChange: (ue) => E(ue.target.value),
          placeholder: "留空使用系统默认",
          style: { width: "100%" }
        })
      ),
      Fe(
        "语言",
        n.createElement(c, {
          value: C,
          onChange: (ue) => A(ue),
          style: { width: "100%" },
          options: [
            { value: "zh", label: "中文" },
            { value: "en", label: "English" },
            { value: "id", label: "Bahasa Indonesia" },
            { value: "ru", label: "Русский" }
          ]
        }),
        "时区",
        n.createElement(c, {
          value: z,
          onChange: (ue) => P(ue),
          style: { width: "100%" },
          showSearch: !0,
          filterOption: (ue, qe) => {
            var He;
            return (((He = qe == null ? void 0 : qe.label) == null ? void 0 : He.toString()) || "").toLowerCase().includes(ue.toLowerCase());
          },
          options: [
            "UTC",
            "Asia/Shanghai",
            "Asia/Tokyo",
            "Asia/Singapore",
            "Asia/Kolkata",
            "Europe/London",
            "Europe/Paris",
            "America/New_York",
            "America/Los_Angeles",
            "America/Chicago",
            "Australia/Sydney"
          ].map((ue) => ({ value: ue, label: ue }))
        })
      ),
      Fe(
        "自动生成会话标题",
        n.createElement(
          y,
          null,
          n.createElement(m, {
            checked: T,
            onChange: (ue) => L(ue)
          })
        ),
        "标题生成超时 (秒)",
        n.createElement(o, {
          min: 5,
          value: V,
          onChange: (ue) => M(ue ?? 30),
          style: { width: "100%" },
          disabled: !T
        })
      )
      // ── Section: 审批级别 ──
    ),
    n.createElement(
      "details",
      { className: "ugsci-config-section", open: void 0 },
      n.createElement("summary", null, "审批级别"),
      $e(
        "工具执行审批",
        n.createElement(c, {
          value: Pe,
          onChange: (ue) => Ze(ue),
          style: { width: "100%" },
          options: [
            { value: "STRICT", label: "严格 (STRICT) — 每次工具调用需审批" },
            { value: "SMART", label: "智能 (SMART) — 高风险操作需审批" },
            { value: "AUTO", label: "自动 (AUTO) — 自动执行" },
            { value: "OFF", label: "关闭 (OFF) — 无限制" }
          ]
        })
      )
      // ── Section: 迭代与循环 ──
    ),
    n.createElement(
      "details",
      { className: "ugsci-config-section", open: void 0 },
      n.createElement("summary", null, "迭代与循环"),
      $e(
        "启用迭代限制",
        n.createElement(m, {
          checked: q,
          onChange: (ue) => U(ue)
        }),
        "停止 Agent 前的最大循环轮次"
      ),
      q ? $e(
        "最大迭代次数",
        n.createElement(o, {
          min: 1,
          max: 500,
          value: N,
          onChange: (ue) => Q(ue ?? 100),
          style: { width: "100%" }
        })
      ) : null,
      $e(
        "启用重复循环保护",
        n.createElement(m, {
          checked: D,
          onChange: (ue) => X(ue)
        }),
        "检测并阻止重复操作循环"
      ),
      D ? Fe(
        "检测窗口大小",
        n.createElement(o, {
          min: 2,
          max: 20,
          value: Y,
          onChange: (ue) => re(ue ?? 3),
          style: { width: "100%" }
        }),
        "相似度阈值",
        n.createElement(o, {
          min: 0,
          max: 1,
          step: 0.05,
          value: se,
          onChange: (ue) => K(ue ?? 1),
          style: { width: "100%" }
        })
      ) : null
      // ── Section: LLM 重试 ──
    ),
    n.createElement(
      "details",
      { className: "ugsci-config-section", open: void 0 },
      n.createElement("summary", null, "LLM 重试"),
      $e(
        "启用 LLM 重试",
        n.createElement(m, {
          checked: pe,
          onChange: (ue) => fe(ue)
        })
      ),
      Fe(
        "最大重试次数",
        n.createElement(o, {
          min: 1,
          value: F,
          onChange: (ue) => H(ue ?? 3),
          style: { width: "100%" },
          disabled: !pe
        }),
        "退避基数 (秒)",
        n.createElement(o, {
          min: 0.1,
          step: 0.1,
          value: me,
          onChange: (ue) => _e(ue ?? 2),
          style: { width: "100%" },
          disabled: !pe
        })
      ),
      $e(
        "退避上限 (秒)",
        n.createElement(o, {
          min: 0.5,
          step: 0.5,
          value: Ee,
          onChange: (ue) => oe(ue ?? 60),
          style: { width: 200 },
          disabled: !pe
        })
      )
      // ── Section: LLM 限流 ──
    ),
    n.createElement(
      "details",
      { className: "ugsci-config-section", open: void 0 },
      n.createElement("summary", null, "LLM 限流"),
      Fe(
        "最大并发数",
        n.createElement(o, {
          min: 1,
          value: Ce,
          onChange: (ue) => ke(ue ?? 1),
          style: { width: "100%" }
        }),
        "最大 QPM (0=不限)",
        n.createElement(o, {
          min: 0,
          step: 10,
          value: Ie,
          onChange: (ue) => xe(ue ?? 0),
          style: { width: "100%" }
        })
      ),
      Fe(
        "限流暂停时间 (秒)",
        n.createElement(o, {
          min: 1,
          step: 0.5,
          value: ge,
          onChange: (ue) => te(ue ?? 1),
          style: { width: "100%" }
        }),
        "限流抖动 (秒)",
        n.createElement(o, {
          min: 0,
          step: 0.5,
          value: ne,
          onChange: (ue) => J(ue ?? 0),
          style: { width: "100%" }
        })
      ),
      $e(
        "获取超时 (秒)",
        n.createElement(o, {
          min: 10,
          step: 10,
          value: R,
          onChange: (ue) => ce(ue ?? 30),
          style: { width: 200 }
        }),
        "应大于 限流暂停 + 抖动"
      )
      // ── Section: 上下文与记忆 ──
    ),
    n.createElement(
      "details",
      { className: "ugsci-config-section", open: void 0 },
      n.createElement("summary", null, "上下文与记忆"),
      Fe(
        "上下文管理后端",
        n.createElement(c, {
          value: ve,
          onChange: (ue) => ee(ue),
          style: { width: "100%" },
          options: [{ value: "light", label: "light" }]
        }),
        "上下文策略",
        n.createElement(c, {
          value: we,
          onChange: (ue) => Te(ue),
          style: { width: "100%" },
          options: [
            { value: "scroll", label: "scroll (滚动窗口)" },
            { value: "native", label: "native (原生)" }
          ]
        })
      ),
      Fe(
        "记忆管理后端",
        n.createElement(c, {
          value: W,
          onChange: (ue) => be(ue),
          style: { width: "100%" },
          options: [
            { value: "remelight", label: "remelight" },
            { value: "adbpg", label: "adbpg" },
            { value: "none", label: "none (禁用)" }
          ]
        }),
        "历史消息最大长度",
        n.createElement(o, {
          min: 1,
          value: he,
          onChange: (ue) => Z(ue ?? 50),
          style: { width: "100%" }
        })
      )
    ),
    // ── Save button ──
    n.createElement(
      "div",
      { style: { display: "flex", justifyContent: "flex-end", marginTop: 16 } },
      n.createElement(
        u,
        {
          type: "primary",
          icon: f ? n.createElement(f) : void 0,
          loading: k,
          onClick: Se,
          style: et
        },
        "保存运行配置"
      )
    )
  );
}
function Vl({
  expert: e,
  open: t,
  onClose: n,
  onRefresh: r
}) {
  const a = O().React, { useState: i, useEffect: s, useMemo: l, useRef: o } = a, { Modal: d, Tabs: c, Button: m } = O().antd, [u, p] = d.useModal(), [y, g] = i("basic"), [b, x] = i(!1), [f, w] = i(!1), [h, v] = i([]), [k, I] = i(
    () => window.matchMedia("(max-width: 680px)").matches
  ), $ = o({}), _ = l(
    () => Object.fromEntries(
      ["basic", "files", "heartbeat", "running"].map((A) => [
        A,
        (z) => {
          $.current[A] = z;
        }
      ])
    ),
    []
  ), B = e == null ? void 0 : e.agent.id, j = o(0), E = async () => {
    var z;
    if (!B) return;
    const A = ++j.current;
    try {
      const P = await Al(B);
      A === j.current && v(P);
    } catch {
      A === j.current && v(((z = e == null ? void 0 : e.config) == null ? void 0 : z.system_prompt_files) || []);
    }
  };
  if (s(() => {
    const A = window.matchMedia("(max-width: 680px)"), z = () => I(A.matches);
    return A.addEventListener("change", z), () => A.removeEventListener("change", z);
  }, []), s(() => ($.current = {}, g("basic"), x(!1), w(!1), v([]), t && E(), () => {
    j.current++;
  }), [B, t]), s(() => {
    const A = (z) => {
      t && Object.values($.current).some(Boolean) && (z.preventDefault(), z.returnValue = "");
    };
    return window.addEventListener("beforeunload", A), () => window.removeEventListener("beforeunload", A);
  }, [t]), !e) return null;
  const T = e.agent, L = $t(e), V = () => {
    f || (Object.values($.current).some(Boolean) ? u.confirm({
      title: "还有未保存的修改",
      content: "关闭后将放弃未保存的内容。已保存的配置不受影响。",
      okText: "放弃修改",
      cancelText: "继续编辑",
      onOk: () => {
        $.current = {}, n();
      }
    }) : n());
  }, M = (A, z, P) => a.createElement(
    "div",
    null,
    a.createElement("h3", null, A),
    a.createElement("p", { className: "ugsci-settings-intro" }, z),
    P
  ), C = [
    {
      key: "basic",
      label: "基本信息",
      children: a.createElement(Nl, {
        key: T.id,
        expert: e,
        onRefresh: r,
        onDirtyChange: _.basic
      })
    },
    {
      key: "skills",
      label: `技能 (${e.skills.filter((A) => A.enabled !== !1).length})`,
      children: M(
        "技能",
        "管理专家可用的技能，启用、停用与安装操作即时生效。",
        a.createElement(Dl, { agentId: T.id, onRefresh: r })
      )
    },
    {
      key: "files",
      label: "文件与提示词",
      children: a.createElement(
        "div",
        { className: "ugsci-settings-files" },
        M(
          "文件与提示词",
          "编辑专家的工作区文档，管理加入系统提示的文件。",
          a.createElement(Hl, {
            agentId: T.id,
            systemPromptFiles: h,
            onRefresh: () => {
              E(), r();
            },
            onDirtyChange: _.files,
            onEditorOpenChange: x,
            onSavingChange: w
          })
        )
      )
    },
    {
      key: "mcp",
      label: `MCP (${e.mcps.length})`,
      children: M(
        "MCP 服务",
        "配置、连接和工具权限沿用当前专家的独立设置。",
        a.createElement(ql, {
          agentId: T.id,
          onRefresh: r,
          isActive: y === "mcp"
        })
      )
    },
    {
      key: "heartbeat",
      label: "自动检查",
      children: M(
        "自动检查",
        "按固定间隔唤醒专家执行心跳任务。",
        a.createElement(Ul, {
          agentId: T.id,
          onDirtyChange: _.heartbeat
        })
      )
    },
    {
      key: "running",
      label: "高级运行",
      children: M(
        "高级运行",
        "按需展开参数组，修改后保存运行配置。",
        a.createElement(Fl, {
          agentId: T.id,
          onDirtyChange: _.running
        })
      )
    }
  ];
  return a.createElement(
    a.Fragment,
    null,
    p,
    a.createElement("style", null, Wi),
    a.createElement(
      d,
      {
        open: t,
        title: "专家设置",
        className: `ugsci-expert-settings${b ? " ugsci-files-expanded" : ""}`,
        onCancel: V,
        closable: !f,
        keyboard: !f,
        maskClosable: !f,
        footer: b ? null : a.createElement(
          "div",
          { className: "ugsci-settings-footer" },
          a.createElement(
            "span",
            null,
            "各栏目分别保存；技能与 MCP 操作即时生效。"
          ),
          a.createElement(
            m,
            { onClick: V, "aria-label": "关闭设置" },
            "关闭"
          )
        ),
        width: b ? 1440 : 940,
        centered: !0,
        styles: {
          footer: { margin: 0, textAlign: "start" }
        }
      },
      t ? a.createElement(
        a.Fragment,
        { key: T.id },
        a.createElement(
          "div",
          { className: "ugsci-expert-settings-identity" },
          a.createElement(it, {
            name: L.name,
            recipe: At(e),
            size: 36
          }),
          a.createElement(
            "div",
            null,
            a.createElement("strong", null, L.name),
            a.createElement(
              "small",
              null,
              `${T.id} · ${L.category}`
            )
          )
        ),
        a.createElement(c, {
          className: "ugsci-settings-tabs",
          items: C,
          activeKey: y,
          onChange: g,
          tabPosition: k ? "top" : "left",
          destroyOnHidden: !1,
          size: "small"
        })
      ) : null
    )
  );
}
async function Ja(e) {
  var n;
  const t = O();
  if (t.refreshAgents)
    try {
      await t.refreshAgents({ force: !0 });
    } catch (r) {
      console.warn("[ugsci] Failed to refresh newly created agent:", r);
      return;
    }
  (n = t.setSelectedAgent) == null || n.call(t, e);
}
function Gl({
  expert: e,
  onClick: t,
  onSummon: n,
  onRetry: r,
  onConfigure: a,
  onEditAvatar: i
}) {
  var p;
  const s = O().React, { Card: l, Badge: o, Button: d } = O().antd, { SettingOutlined: c } = O().antdIcons || {}, { agent: m } = e, u = $t(e);
  return s.createElement(
    l,
    {
      className: "ugsci-expert-card",
      size: "small",
      style: { opacity: m.enabled ? 1 : 0.7 },
      styles: {
        body: {
          padding: 19,
          display: "flex",
          flexDirection: "column",
          height: "100%",
          minHeight: 236
        }
      }
    },
    s.createElement(
      "div",
      { className: "ugsci-expert-card-top" },
      s.createElement(
        "button",
        {
          type: "button",
          className: "ugsci-expert-avatar-button",
          "aria-label": `修改 ${u.name} 的头像`,
          title: "修改专家头像",
          onClick: i
        },
        s.createElement(it, {
          name: u.name,
          recipe: At(e),
          size: 40
        })
      ),
      s.createElement(
        "div",
        { className: "ugsci-expert-identity" },
        s.createElement(
          "button",
          {
            type: "button",
            className: "ugsci-expert-name",
            "aria-haspopup": "dialog",
            onClick: t
          },
          u.name
        ),
        s.createElement(
          "div",
          { className: "ugsci-expert-specialty" },
          u.specialty
        )
      ),
      s.createElement(
        "span",
        { className: "ugsci-expert-status" },
        s.createElement(o, {
          status: m.enabled ? "success" : "default",
          text: m.enabled ? "启用" : "停用"
        })
      )
    ),
    s.createElement(
      "p",
      { className: "ugsci-expert-summary", title: u.summary },
      u.summary
    ),
    m.managed_by_app && s.createElement(
      "div",
      {
        className: "ugsci-expert-owner",
        style: { fontSize: 12, overflowWrap: "anywhere", marginBottom: 8 }
      },
      "所属应用 · " + m.managed_by_app
    ),
    s.createElement(
      "div",
      { className: "ugsci-expert-tags" },
      e.loading && !e.waitingForPresentation ? "详情加载中…" : (p = e.unavailable) != null && p.length ? s.createElement(
        d,
        {
          type: "link",
          size: "small",
          onClick: r,
          "aria-label": `重试加载 ${u.name} 的详情`
        },
        `${e.unavailable.map(
          (y) => ({
            config: "配置",
            skills: "技能",
            mcps: "MCP",
            presentation: "简介"
          })[y]
        ).join("、")} 加载失败，重试`
      ) : u.tags.length ? u.tags.map(
        (y) => s.createElement(
          "span",
          { key: y, className: "ugsci-expert-tag" },
          y
        )
      ) : `${e.skills.filter((y) => y.enabled !== !1).length} 项技能 · ${e.mcps.length} 个 MCP`
    ),
    s.createElement(
      "div",
      { className: "ugsci-expert-actions" },
      s.createElement(
        d,
        {
          type: "text",
          size: "small",
          "aria-label": `设置 ${u.name}`,
          icon: c ? s.createElement(c) : void 0,
          disabled: e.loading,
          onClick: a
        },
        "设置"
      ),
      s.createElement(
        d,
        {
          type: "primary",
          size: "small",
          disabled: !m.enabled,
          onClick: n
        },
        m.managed_by_app ? "打开应用" : "开始对话"
      )
    )
  );
}
function Wl({
  expert: e,
  open: t,
  onClose: n,
  onSummon: r
}) {
  const a = O().React, { Drawer: i, Badge: s, Button: l, Empty: o } = O().antd;
  if (!e) return null;
  const { agent: d, config: c, skills: m, mcps: u } = e, p = $t(e), y = Un((c == null ? void 0 : c.description) || d.description) || p.summary, g = m.filter((f) => f.enabled !== !1), b = u.filter((f) => f.enabled !== !1), x = (f, w) => a.createElement(
    "section",
    { className: "ugsci-expert-introduction-section" },
    a.createElement("h3", null, f),
    w
  );
  return a.createElement(
    i,
    {
      title: `${p.name} · 专家介绍`,
      className: "ugsci-expert-introduction",
      destroyOnHidden: !0,
      open: t,
      onClose: n,
      width: 600,
      footer: a.createElement(
        l,
        {
          type: "primary",
          disabled: !d.enabled,
          onClick: () => {
            n(), r(e);
          }
        },
        d.managed_by_app ? "打开应用" : "开始对话"
      )
    },
    a.createElement(
      "div",
      { className: "ugsci-expert-introduction-identity" },
      a.createElement(it, {
        name: p.name,
        recipe: At(e),
        size: 64
      }),
      a.createElement(
        "div",
        null,
        a.createElement("h2", null, p.name),
        a.createElement("p", null, p.specialty),
        d.managed_by_app && a.createElement("p", null, "所属应用 · " + d.managed_by_app),
        a.createElement(s, {
          status: d.enabled ? "success" : "default",
          text: d.enabled ? "启用" : "停用"
        })
      )
    ),
    x("专家简介", It(p.summary, a)),
    y !== p.summary && x("职责与工作方式", It(y, a)),
    x(
      `已启用技能 · ${g.length}`,
      g.length ? a.createElement(
        "ul",
        null,
        ...g.map(
          (f) => a.createElement(
            "li",
            { key: f.name },
            a.createElement(
              "details",
              null,
              a.createElement(
                "summary",
                null,
                Be(f.name)
              ),
              It(f.description || "暂无技能说明", a)
            )
          )
        )
      ) : a.createElement(o, {
        description: "暂未启用技能",
        image: o.PRESENTED_IMAGE_SIMPLE
      })
    ),
    b.length > 0 && x(
      `可用服务 · ${b.length}`,
      a.createElement(
        "ul",
        null,
        ...b.map(
          (f) => a.createElement(
            "li",
            { key: f.key },
            a.createElement("h4", null, f.name || f.key),
            f.description && It(f.description, a)
          )
        )
      )
    )
  );
}
function Zl({
  open: e,
  onClose: t,
  onCreated: n
}) {
  const r = O().React, { useState: a } = r, {
    Modal: i,
    Card: s,
    Tag: l,
    Input: o,
    Row: d,
    Col: c,
    Spin: m,
    message: u,
    Typography: p
  } = O().antd, { Text: y } = p, { FileAddOutlined: g } = O().antdIcons || {}, [b, x] = a(!1), [f, w] = a(""), [h, v] = a(!1), k = async (_) => {
    x(!0);
    try {
      const B = await ye("/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: _.id || void 0,
          name: _.name,
          description: _.description,
          skill_names: _.skillNames
        })
      }), j = _.systemPrompt.trim() || `# ${_.name}

你是${_.name}。${_.description ? `

职责：${_.description}` : ""}
`, T = (await Promise.allSettled([
        Fa(B.id, _.name, _.description),
        Dt(B.id, "AGENTS.md", j),
        ..._.mcpClients.map(
          ({ clientKey: L, client: V }) => Kr(B.id, {
            client_key: L,
            client: V
          })
        )
      ])).filter(
        (L) => L.status === "rejected"
      ).length;
      T > 0 ? u.warning(
        `专家「${_.name}」已创建，${T} 项初始配置失败，可在专家配置中重试`
      ) : u.success(`专家「${_.name}」创建成功`), await Ja(B.id), v(!1), setTimeout(() => {
        t(), n();
      }, 0);
    } catch (B) {
      u.error(B.message || "创建专家失败");
    } finally {
      x(!1);
    }
  }, I = al.filter((_) => {
    if (!f.trim()) return !0;
    const B = f.toLowerCase();
    return _.name.toLowerCase().includes(B) || _.description.toLowerCase().includes(B) || _.category.toLowerCase().includes(B);
  }), $ = async (_) => {
    x(!0);
    try {
      const B = await ye("/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: _.name,
          description: _.description,
          skill_names: _.recommended_skills
        })
      });
      await Dt(
        B.id,
        "AGENTS.md",
        _.system_prompt
      ), _.profile_prompt && (await Dt(
        B.id,
        "PROFILE.md",
        _.profile_prompt
      ), await Dt(
        B.id,
        "BOOTSTRAP.md",
        `# 初始化已完成

此专家已按 UGSci 模板设置身份、风格与领域技能。直接执行 AGENTS.md 的领域工作流程，无需再次询问称呼、风格或初始化设置。
`
      ));
      const j = await Zr(B.id);
      j.approval_level = _.approval_level, await ye(`/agents/${encodeURIComponent(B.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(j)
      });
      const E = await Fa(
        B.id,
        _.name,
        _.description
      ).then(() => !0).catch(() => !1);
      await Ja(B.id), E ? u.success(`专家「${_.name}」创建成功`) : u.warning(
        `专家「${_.name}」已创建，头像配置保存失败，可在专家卡片中重试`
      ), t(), n();
    } catch (B) {
      u.error(B.message || "创建专家失败");
    } finally {
      x(!1);
    }
  };
  return r.createElement(
    r.Fragment,
    null,
    r.createElement(
      i,
      {
        open: e,
        onCancel: t,
        footer: null,
        title: "选择专家模板",
        width: 800,
        maskClosable: !0,
        keyboard: !0
      },
      r.createElement(
        "div",
        { style: { marginBottom: 16 } },
        r.createElement(o, {
          placeholder: "搜索模板名称或类别...",
          value: f,
          onChange: (_) => w(_.target.value),
          allowClear: !0
        })
      ),
      b ? r.createElement(
        "div",
        { style: { textAlign: "center", padding: 60 } },
        r.createElement(m, { size: "large" }),
        r.createElement(
          "div",
          {
            style: {
              marginTop: 12,
              color: "var(--app-card-muted, #8c8c8c)"
            }
          },
          "正在创建专家..."
        )
      ) : r.createElement(
        d,
        { gutter: [12, 12] },
        // ── Blank template card (always first) ──
        f.trim() ? null : r.createElement(
          c,
          { xs: 24, sm: 12 },
          r.createElement(
            s,
            {
              hoverable: !0,
              size: "small",
              onClick: () => v(!0),
              style: {
                cursor: "pointer",
                height: "100%",
                border: "2px dashed var(--app-border, #d9d9d9)",
                background: "var(--app-fill-faint, #fafafa)"
              }
            },
            r.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  marginBottom: 8
                }
              },
              r.createElement(
                "span",
                {
                  style: {
                    fontSize: 28,
                    color: "var(--app-card-muted, #8c8c8c)"
                  }
                },
                g ? r.createElement(g) : "📝"
              ),
              r.createElement(
                "div",
                { style: { flex: 1 } },
                r.createElement(
                  y,
                  { strong: !0, style: { fontSize: 15 } },
                  "从空白模版开始创建"
                ),
                r.createElement(
                  "div",
                  null,
                  r.createElement(
                    l,
                    { color: "default", style: { fontSize: 10 } },
                    "空白"
                  )
                )
              )
            ),
            r.createElement(
              "div",
              {
                style: {
                  fontSize: 12,
                  color: "#595959",
                  lineHeight: 1.5
                }
              },
              "创建一个全新的专家，不使用任何预设模板。创建后可自行配置系统提示词、技能和 MCP 客户端。"
            )
          )
        ),
        ...I.map(
          (_) => r.createElement(
            c,
            { key: _.id, xs: 24, sm: 12 },
            r.createElement(
              s,
              {
                hoverable: !0,
                size: "small",
                onClick: () => $(_),
                style: { cursor: "pointer", height: "100%" }
              },
              r.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    marginBottom: 8
                  }
                },
                r.createElement(it, {
                  name: _.name,
                  size: 40
                }),
                r.createElement(
                  "div",
                  { style: { flex: 1 } },
                  r.createElement(
                    y,
                    { strong: !0, style: { fontSize: 15 } },
                    _.name
                  ),
                  r.createElement(
                    "div",
                    null,
                    r.createElement(
                      l,
                      { color: "blue", style: { fontSize: 10 } },
                      _.category
                    ),
                    _.approval_level === "MANUAL" ? r.createElement(
                      l,
                      { color: "orange", style: { fontSize: 10 } },
                      "需审批"
                    ) : null
                  )
                )
              ),
              r.createElement(
                "div",
                {
                  style: {
                    fontSize: 12,
                    color: "#595959",
                    lineHeight: 1.5
                  }
                },
                It(_.description, r)
              )
            )
          )
        )
      )
    ),
    // ── Blank template creation modal (sibling, not nested inside Modal) ──
    r.createElement(Ql, {
      open: h,
      onCancel: () => v(!1),
      onCreate: k
    })
  );
}
function rn(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function Jl(e) {
  const t = e.trim();
  if (!t) return [];
  const n = JSON.parse(t);
  if (!rn(n))
    throw new Error("MCP 配置必须是 JSON 对象");
  const r = n.mcpServers ?? n;
  if (!rn(r))
    throw new Error("mcpServers 必须是 JSON 对象");
  return Object.entries(r).map(([a, i]) => {
    const s = a.trim();
    if (!s || !rn(i))
      throw new Error(`MCP「${a || "未命名"}」配置无效`);
    const l = typeof i.url == "string" ? i.url : "", o = typeof i.command == "string" ? i.command : "";
    if (!l && !o)
      throw new Error(`MCP「${s}」需要配置 url 或 command`);
    const c = (typeof i.transport == "string" ? i.transport : typeof i.type == "string" ? i.type : "") === "sse" ? "sse" : l ? "streamable_http" : "stdio";
    return {
      clientKey: s,
      client: {
        name: typeof i.name == "string" ? i.name : s,
        description: typeof i.description == "string" ? i.description : "",
        enabled: typeof i.enabled == "boolean" ? i.enabled : !0,
        transport: c,
        url: l,
        command: o,
        args: Array.isArray(i.args) ? i.args : [],
        env: rn(i.env) ? i.env : {},
        cwd: typeof i.cwd == "string" ? i.cwd : "",
        headers: rn(i.headers) ? i.headers : {}
      }
    };
  });
}
function Ql({
  open: e,
  onCancel: t,
  onCreate: n
}) {
  const r = O().React, { useState: a, useEffect: i, useMemo: s } = r, {
    Modal: l,
    Input: o,
    Select: d,
    Button: c,
    Row: m,
    Col: u,
    Spin: p,
    Tag: y,
    Typography: g,
    message: b
  } = O().antd, { CheckCircleOutlined: x } = O().antdIcons || {}, { Text: f } = g, [w, h] = a(""), [v, k] = a(""), [I, $] = a(""), [_, B] = a(""), [j, E] = a([]), [T, L] = a([]), [V, M] = a(!1), [C, A] = a(""), [z, P] = a(!1);
  i(() => {
    e && (h(""), k(""), $(""), B(""), L([]), A(""), P(!1), M(!0), Jr(!0).then(E).catch((Y) => {
      E([]), b.error(Y.message || "加载技能池失败");
    }).finally(() => M(!1)));
  }, [e]);
  const q = v.trim(), U = s(() => q ? q.length < 2 || q.length > 64 ? "ID 长度需为 2-64 个字符" : /^[a-zA-Z0-9][a-zA-Z0-9_-]*[a-zA-Z0-9]$/.test(q) ? q === "default" ? "default 是系统保留 ID" : "" : "仅允许字母、数字、连字符和下划线，且不能以符号开头或结尾" : "", [q]), N = s(() => {
    try {
      return { clients: Jl(C), error: "" };
    } catch (Y) {
      return {
        clients: [],
        error: Y.message || "MCP 配置无效"
      };
    }
  }, [C]), Q = () => {
    const Y = w.trim();
    if (!Y) {
      b.warning("请输入专家名称");
      return;
    }
    if (U) {
      b.warning(U);
      return;
    }
    if (N.error) {
      b.warning(N.error);
      return;
    }
    P(!0), Promise.resolve(
      n({
        id: q,
        name: Y,
        description: I.trim(),
        systemPrompt: _,
        skillNames: T,
        mcpClients: N.clients
      })
    ).finally(() => P(!1));
  }, D = () => {
    L(
      j.filter((Y) => Y.source === "builtin").map((Y) => Y.name)
    );
  }, X = (Y, re) => r.createElement(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 12
      }
    },
    r.createElement(
      f,
      { strong: !0, style: { fontSize: 15 } },
      Y
    ),
    re ? r.createElement(
      f,
      { type: "secondary", style: { fontSize: 12 } },
      re
    ) : null
  );
  return r.createElement(
    l,
    {
      open: e,
      title: "创建专家",
      onCancel: t,
      onOk: Q,
      okText: "创建专家",
      cancelText: "取消",
      okButtonProps: { loading: z },
      maskClosable: !0,
      keyboard: !0,
      width: 880,
      styles: { body: { maxHeight: "72vh", overflowY: "auto", paddingTop: 8 } }
    },
    r.createElement(
      "div",
      { style: { paddingBottom: 20 } },
      X("基本信息", "ID 留空时自动生成"),
      r.createElement(
        m,
        { gutter: [16, 12] },
        r.createElement(
          u,
          { xs: 24, md: 12 },
          r.createElement(
            "label",
            { style: { display: "block", fontSize: 13, marginBottom: 6 } },
            "专家名称",
            r.createElement(
              "span",
              { style: { color: "#ff4d4f", marginLeft: 4 } },
              "*"
            )
          ),
          r.createElement(o, {
            placeholder: "例如：合同审查专家",
            value: w,
            onChange: (Y) => h(Y.target.value),
            maxLength: 50
          })
        ),
        r.createElement(
          u,
          { xs: 24, md: 12 },
          r.createElement(
            "label",
            { style: { display: "block", fontSize: 13, marginBottom: 6 } },
            "智能体 ID（可选）"
          ),
          r.createElement(o, {
            placeholder: "例如：contract-reviewer",
            value: v,
            onChange: (Y) => k(Y.target.value),
            maxLength: 64,
            status: U ? "error" : void 0
          }),
          U ? r.createElement(
            "div",
            { style: { color: "#ff4d4f", fontSize: 12, marginTop: 4 } },
            U
          ) : null
        ),
        r.createElement(
          u,
          { span: 24 },
          r.createElement(
            "label",
            { style: { display: "block", fontSize: 13, marginBottom: 6 } },
            "专家描述（可选）"
          ),
          r.createElement(o.TextArea, {
            placeholder: "简要描述该专家的职责和能力",
            value: I,
            onChange: (Y) => $(Y.target.value),
            rows: 2,
            maxLength: 200,
            showCount: !0
          })
        )
      )
    ),
    r.createElement(
      "div",
      {
        style: { borderTop: "1px solid var(--app-border)", padding: "20px 0" }
      },
      X("角色指令", "保存为 AGENTS.md"),
      r.createElement(o.TextArea, {
        placeholder: "定义专家的角色、目标、工作方式和输出要求；留空时将根据名称与描述生成基础指令",
        value: _,
        onChange: (Y) => B(Y.target.value),
        rows: 6,
        style: {
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 12
        }
      })
    ),
    r.createElement(
      "div",
      { style: { borderTop: "1px solid var(--app-border)", paddingTop: 20 } },
      X("初始能力"),
      r.createElement(
        m,
        { gutter: [20, 16], align: "top" },
        r.createElement(
          u,
          { xs: 24, md: 12 },
          r.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8
              }
            },
            r.createElement(f, { strong: !0 }, "初始技能"),
            r.createElement(
              "div",
              { style: { display: "flex", gap: 4 } },
              r.createElement(
                c,
                {
                  size: "small",
                  onClick: D,
                  disabled: V
                },
                "内置"
              ),
              r.createElement(
                c,
                {
                  size: "small",
                  onClick: () => L([]),
                  disabled: T.length === 0
                },
                "清空"
              )
            )
          ),
          V ? r.createElement(
            "div",
            { style: { textAlign: "center", padding: 32 } },
            r.createElement(p, { size: "small" })
          ) : r.createElement(d, {
            mode: "multiple",
            value: T,
            onChange: L,
            placeholder: "搜索并选择技能",
            showSearch: !0,
            allowClear: !0,
            optionFilterProp: "label",
            maxTagCount: "responsive",
            style: { width: "100%" },
            options: j.map((Y) => ({
              value: Y.name,
              label: Be(Y.name)
            })),
            notFoundContent: "暂无可用技能"
          }),
          r.createElement(
            "div",
            { style: { marginTop: 8, minHeight: 22 } },
            T.length > 0 ? r.createElement(
              y,
              { color: "blue" },
              `已选择 ${T.length} 个技能`
            ) : r.createElement(
              f,
              { type: "secondary", style: { fontSize: 12 } },
              "暂不添加技能"
            )
          )
        ),
        r.createElement(
          u,
          { xs: 24, md: 12 },
          r.createElement(
            f,
            { strong: !0, style: { display: "block", marginBottom: 8 } },
            "初始 MCP"
          ),
          r.createElement(o.TextArea, {
            placeholder: `{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem"]
    }
  }
}`,
            value: C,
            onChange: (Y) => A(Y.target.value),
            rows: 8,
            status: N.error ? "error" : void 0,
            style: {
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: 12
            }
          }),
          r.createElement(
            "div",
            { style: { marginTop: 8, minHeight: 22 } },
            N.error ? r.createElement(
              f,
              { type: "danger", style: { fontSize: 12 } },
              N.error
            ) : N.clients.length > 0 ? r.createElement(
              y,
              {
                color: "green",
                icon: x ? r.createElement(x) : void 0
              },
              `已识别 ${N.clients.length} 个 MCP`
            ) : r.createElement(
              f,
              { type: "secondary", style: { fontSize: 12 } },
              "暂不添加 MCP"
            )
          )
        )
      )
    )
  );
}
const ss = "ugsci_custom_teams";
function Kl(e) {
  if (!e || typeof e != "object") return !1;
  const t = e;
  return typeof t.id == "string" && typeof t.name == "string" && typeof t.taskTemplate == "string" && typeof t.orchestrationPrompt == "string" && Array.isArray(t.members);
}
function Xl() {
  try {
    const e = JSON.parse(
      localStorage.getItem(ss) || "[]"
    );
    return Array.isArray(e) ? e.filter(Kl) : [];
  } catch {
    return [];
  }
}
function Yl(e) {
  try {
    localStorage.setItem(ss, JSON.stringify(e));
  } catch {
  }
}
function ec(e) {
  const t = {
    id: e.id,
    name: e.name,
    description: e.description,
    emoji: e.emoji,
    category: e.category,
    mode: e.mode,
    members: e.members,
    steps: e.steps || [],
    orchestrationPrompt: e.orchestrationPrompt,
    coordinatorName: e.coordinatorName || void 0,
    taskTemplate: e.taskTemplate,
    maxReviewRounds: e.maxReviewRounds || 2,
    routingInstruction: e.routingInstruction || "",
    successCriteria: e.successCriteria || ""
  };
  return e.updatedAt && (t.expectedUpdatedAt = e.updatedAt / 1e3), e.version && (t.expectedVersion = e.version), t;
}
function tc(e) {
  return {
    id: e.team_id,
    name: e.name,
    emoji: e.emoji || "🤝",
    category: e.category || "自定义",
    description: e.description || `${e.name}（${e.members.length} 位专家）`,
    mode: e.mode,
    members: e.members,
    steps: e.steps,
    orchestrationPrompt: e.orchestrationPrompt || "",
    coordinatorName: e.coordinatorName,
    taskTemplate: e.taskTemplate || `请执行以下任务：
任务描述：{任务描述}`,
    maxReviewRounds: e.maxReviewRounds || 2,
    routingInstruction: e.routingInstruction || "",
    successCriteria: e.successCriteria || "",
    createdAt: e.createdAt ? e.createdAt * 1e3 : Date.now(),
    updatedAt: e.updatedAt ? e.updatedAt * 1e3 : Date.now(),
    version: e.version || 1,
    custom: !0
  };
}
async function Cr(e = !0) {
  const t = await gt("/ugsci/team/custom");
  if (!t.ok) {
    const a = await t.text().catch(() => "");
    throw new Error(a || `HTTP ${t.status}`);
  }
  const r = (await t.json()).map(tc);
  return e && Yl(r), r;
}
async function os(e) {
  const t = await gt("/ugsci/team/custom", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ec(e))
  });
  if (!t.ok) {
    const r = await t.text().catch(() => "");
    throw new Error(r || `HTTP ${t.status}`);
  }
  const n = await t.json();
  return { ...e, id: n.team_id };
}
async function nc(e) {
  const t = await gt(
    `/ugsci/team/custom/${encodeURIComponent(e)}`,
    { method: "DELETE" }
  );
  if (!t.ok && t.status !== 404) {
    const n = await t.text().catch(() => "");
    throw new Error(n || `HTTP ${t.status}`);
  }
}
async function rc() {
  const e = Xl();
  if (e.length === 0) return;
  const t = await Cr(!1), n = new Set(t.map((r) => r.id));
  await Promise.all(
    e.filter((r) => !n.has(r.id)).map((r) => os(r))
  );
}
async function ac(e) {
  var a, i;
  const t = (a = e.body) == null ? void 0 : a.getReader();
  if (!t) return;
  const n = new TextDecoder();
  let r = "";
  try {
    for (; ; ) {
      const { done: s, value: l } = await t.read();
      if (s) break;
      r += n.decode(l, { stream: !0 });
      let o;
      for (; (o = r.indexOf(`

`)) >= 0; ) {
        const d = r.slice(0, o);
        r = r.slice(o + 2);
        for (const c of d.split(`
`)) {
          if (!c.startsWith("data: ")) continue;
          const m = c.slice(6);
          let u;
          try {
            u = JSON.parse(m);
          } catch {
            continue;
          }
          if (u.error) {
            const p = u.error, y = typeof p == "string" ? p : (p == null ? void 0 : p.message) || "工作流启动失败";
            throw new Error(y);
          }
          if (u.object === "response" || u.type === "response") {
            const p = u.status;
            if (p === "failed" || p === "error") {
              const y = ((i = u.error) == null ? void 0 : i.message) || "工作流启动失败";
              throw new Error(y);
            }
            return;
          }
          if (u.object === "content" || u.type === "message")
            return;
        }
      }
    }
  } finally {
    t.releaseLock();
  }
}
async function ic(e, t, n) {
  const r = `console:default:team-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, a = await gt("/chats", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Agent-Id": e
    },
    body: JSON.stringify({
      session_id: r,
      user_id: "default",
      channel: "console",
      name: n ? `团队：${n}` : "团队任务"
    })
  });
  if (!a.ok) {
    const o = await a.text().catch(() => "");
    throw new Error(o || `创建会话失败 (HTTP ${a.status})`);
  }
  const s = (await a.json()).id, l = await gt("/console/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Agent-Id": e
    },
    body: JSON.stringify({
      channel: "console",
      user_id: "default",
      session_id: r,
      stream: !0,
      input: [
        {
          role: "user",
          content: [{ type: "text", text: t }]
        }
      ]
    })
  });
  if (!l.ok) {
    const o = await l.text().catch(() => "");
    throw new Error(o || `HTTP ${l.status}`);
  }
  return await ac(l), s;
}
function ls(e, t) {
  var a;
  const n = t.replace(/\s+/g, ""), r = e.find(
    (i) => i.name === t || i.name.replace(/\s+/g, "") === n
  );
  return r ? r.id : ((a = e.find(
    (i) => i.name.includes(t) || t.includes(i.name) || i.name.replace(/\s+/g, "").includes(n)
  )) == null ? void 0 : a.id) || null;
}
function cs() {
  var t;
  const e = (t = window.QwenPaw) == null ? void 0 : t.host;
  if (!e) throw new Error("[ugsci] QwenPaw.host not available");
  return e;
}
async function ds(e, t) {
  const n = await e.text().catch(() => "");
  if (!n) return t;
  try {
    const r = JSON.parse(n);
    if (typeof r.detail == "string") return r.detail;
  } catch {
  }
  return n;
}
async function Xr(e, t, n) {
  const r = await gt(e, {
    headers: t ? { "X-Agent-Id": t } : void 0,
    signal: n
  });
  if (!r.ok)
    throw new Error(
      await ds(r, `HTTP ${r.status}`)
    );
  return await r.json();
}
function sc(e, t) {
  return Xr("/ugsci/team/state", e, t);
}
async function oc(e, t) {
  const n = await gt("/ugsci/team/runs", {
    headers: { "X-Agent-Id": e },
    signal: t
  });
  if (!n.ok)
    throw new Error(
      await ds(
        n,
        `Failed to load team runs: ${n.status}`
      )
    );
  return await n.json();
}
const lc = 5e3;
function Qa({
  activeOnly: e = !1,
  enabled: t = !0
}) {
  const n = cs(), r = n.React, { useCallback: a, useEffect: i, useRef: s, useState: l } = r, { Alert: o, Button: d, Card: c, Empty: m, Spin: u, Tag: p, Typography: y } = n.antd, { Text: g, Paragraph: b } = y, x = n.useSelectedAgent ? n.useSelectedAgent() : { id: "default" }, f = (x == null ? void 0 : x.id) || "default", [w, h] = l([]), [v, k] = l(!0), [I, $] = l(null), [_, B] = l(!1), j = s(null), E = s(0), T = s(!1), L = s(f), V = a(
    async (A = !0, z = !0) => {
      var U;
      if (!t || !z && T.current) return;
      (U = j.current) == null || U.abort();
      const P = new AbortController();
      j.current = P;
      const q = ++E.current;
      T.current = !0, A && k(!0);
      try {
        const N = await oc(f, P.signal);
        if (P.signal.aborted || q !== E.current)
          return;
        h(N), B(!0), $(null);
      } catch (N) {
        if (P.signal.aborted || q !== E.current)
          return;
        $(
          N instanceof Error ? N.message : "讨论运行记录加载失败"
        );
      } finally {
        !P.signal.aborted && q === E.current && (j.current = null, T.current = !1, k(!1));
      }
    },
    [f, t]
  );
  if (i(() => {
    var z;
    if (!t) {
      (z = j.current) == null || z.abort(), j.current = null, T.current = !1, E.current += 1;
      return;
    }
    L.current !== f && (L.current = f, h([]), $(null), B(!1)), V(!0, !0);
    const A = e ? window.setInterval(() => {
      V(!1, !1);
    }, lc) : null;
    return () => {
      var P;
      A !== null && window.clearInterval(A), (P = j.current) == null || P.abort(), j.current = null, T.current = !1, E.current += 1;
    };
  }, [e, f, t, V]), v && !_) return r.createElement(u);
  if (I && !_)
    return r.createElement(o, {
      type: "warning",
      message: "讨论运行记录加载失败",
      description: I,
      action: r.createElement(
        d,
        { size: "small", onClick: () => void V(!0, !0), loading: v },
        "重试"
      )
    });
  const M = w.filter(
    (A) => e ? A.status === "active" : A.status !== "active"
  ), C = (A) => I ? r.createElement(
    r.Fragment,
    null,
    r.createElement(o, {
      type: "warning",
      message: "讨论运行记录更新失败，当前显示上次成功读取的结果",
      description: I,
      action: r.createElement(
        d,
        {
          size: "small",
          onClick: () => void V(!0, !0),
          loading: v
        },
        "重试"
      )
    }),
    A
  ) : A;
  return M.length === 0 ? C(
    r.createElement(
      m,
      {
        description: e ? "暂无进行中的专家团讨论" : "暂无历史讨论"
      },
      r.createElement(
        d,
        { size: "small", onClick: () => void V(!0, !0), loading: v },
        "刷新"
      )
    )
  ) : C(
    r.createElement(
      r.Fragment,
      null,
      r.createElement(
        "div",
        {
          style: {
            display: "flex",
            justifyContent: "flex-end",
            marginBottom: 8
          }
        },
        r.createElement(
          d,
          { size: "small", onClick: () => void V(!0, !0), loading: v },
          "刷新"
        )
      ),
      r.createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 8 } },
        ...M.map(
          (A) => r.createElement(
            c,
            { key: A.instance_id, size: "small" },
            r.createElement(
              "div",
              { style: { display: "flex", alignItems: "center", gap: 8 } },
              r.createElement(
                g,
                { strong: !0 },
                A.team_name || A.team_id
              ),
              r.createElement(
                p,
                {
                  color: A.status === "completed" ? "green" : A.status === "terminated" ? "orange" : "blue"
                },
                A.status
              ),
              r.createElement(p, null, A.current_phase),
              r.createElement(
                g,
                { type: "secondary" },
                `迭代 ${A.iteration}`
              )
            ),
            r.createElement(
              b,
              { ellipsis: { rows: 2 }, style: { margin: "8px 0 0" } },
              A.task || "暂无任务描述"
            )
          )
        )
      )
    )
  );
}
async function cc() {
  try {
    return (await Xr(
      "/ugsci/team/preset-teams"
    )).teams;
  } catch {
    return null;
  }
}
async function dc() {
  try {
    return (await Xr(
      "/ugsci/team/roles"
    )).roles;
  } catch {
    return null;
  }
}
const uc = {
  plan: { label: "规划", color: "#1677ff", icon: "📋" },
  dispatch: { label: "分派", color: "#13c2c2", icon: "🚀" },
  verify: { label: "验证", color: "#fa8c16", icon: "🔍" },
  synthesize: { label: "综合", color: "#722ed1", icon: "📊" },
  completed: { label: "完成", color: "#52c41a", icon: "✅" }
}, Ka = [
  "plan",
  "dispatch",
  "verify",
  "synthesize",
  "completed"
], Xa = 5e3, mc = 3e4;
function pc({ enabled: e = !0 }) {
  const t = cs(), n = t.React, { useState: r, useEffect: a, useCallback: i, useRef: s } = n, { Card: l, Tag: o, Typography: d, Button: c, Steps: m, Empty: u, Alert: p, Spin: y } = t.antd, { ReloadOutlined: g } = t.antdIcons || {}, { Text: b, Paragraph: x } = d, f = t.useSelectedAgent ? t.useSelectedAgent() : { id: "default" }, w = (f == null ? void 0 : f.id) || "default", [h, v] = r(null), [k, I] = r(!1), [$, _] = r(null), B = s(null), j = s(0), E = s(0), T = s(0), L = s(null), V = s(!1), M = i(
    async (re, se = !0) => {
      var fe;
      if (!e || !se && V.current) return;
      (fe = L.current) == null || fe.abort();
      const K = new AbortController();
      L.current = K;
      const pe = ++T.current;
      V.current = !0, re && I(!0);
      try {
        const F = await sc(w, K.signal);
        if (K.signal.aborted || pe !== T.current)
          return;
        j.current = 0, E.current = 0, B.current = F, v(F), _(null);
      } catch (F) {
        if (K.signal.aborted || pe !== T.current)
          return;
        j.current += 1;
        const H = Math.min(
          mc,
          Xa * 2 ** (j.current - 1)
        );
        E.current = Date.now() + H, _(
          F instanceof Error ? F.message : "专家团状态加载失败"
        );
      } finally {
        !K.signal.aborted && pe === T.current && (L.current = null, V.current = !1, I(!1));
      }
    },
    [w, e]
  ), C = i(() => (j.current = 0, E.current = 0, M(!0)), [M]);
  if (a(() => {
    var se;
    if ((se = L.current) == null || se.abort(), L.current = null, V.current = !1, T.current += 1, j.current = 0, E.current = 0, B.current = null, v(null), _(null), !e) return;
    C();
    const re = window.setInterval(() => {
      var K, pe;
      Date.now() < E.current || ((K = B.current) == null ? void 0 : K.status) === "completed" || ((pe = B.current) == null ? void 0 : pe.status) === "terminated" || M(!1, !1);
    }, Xa);
    return () => {
      var K;
      window.clearInterval(re), (K = L.current) == null || K.abort(), L.current = null, V.current = !1, T.current += 1;
    };
  }, [w, e, M, C]), k && !h && !$)
    return n.createElement(y);
  if ($ && !h)
    return n.createElement(p, {
      type: "warning",
      showIcon: !0,
      message: "专家团状态加载失败",
      description: $,
      style: { marginBottom: 16 },
      action: n.createElement(
        c,
        { size: "small", onClick: C, loading: k },
        "重试"
      )
    });
  const A = (re) => $ ? n.createElement(
    n.Fragment,
    null,
    n.createElement(p, {
      type: "warning",
      showIcon: !0,
      message: "状态更新失败，当前显示上次成功读取的结果",
      description: $,
      style: { marginBottom: 16 },
      action: n.createElement(
        c,
        { size: "small", onClick: C, loading: k },
        "重试"
      )
    }),
    re
  ) : re;
  if ((h == null ? void 0 : h.status) === "unreadable")
    return A(
      n.createElement(p, {
        type: "warning",
        showIcon: !0,
        message: "专家团状态暂时无法读取",
        description: `实例 ${h.instance_id || "未知"} 的状态文件需要检查。`,
        style: { marginBottom: 16 },
        action: n.createElement(
          c,
          { size: "small", onClick: C, loading: k },
          "重试"
        )
      })
    );
  if (!h || !h.active) {
    if ((h == null ? void 0 : h.status) === "completed" || (h == null ? void 0 : h.status) === "terminated") {
      const re = h.status === "completed";
      return A(
        n.createElement(p, {
          type: re ? "success" : "info",
          showIcon: !0,
          message: re ? "专家团工作流已完成" : "专家团工作流已终止",
          description: re ? `实例 ${h.instance_id || "未知"} 已完成，结果文件保留在工作区。` : `原因：${h.state.termination_reason || "未知"}`,
          style: { marginBottom: 16 }
        })
      );
    }
    return A(
      n.createElement(u, {
        description: "暂无活跃的专家团工作流",
        style: { padding: 24 }
      })
    );
  }
  const z = h.state, P = z.current_phase || "plan", q = Ka.indexOf(P), U = z.team_name || "未知团队", N = z.team_mode || "pipeline", Q = z.iteration || 0, D = z.members || [], X = z.verify_retries || 0, Y = {
    pipeline: "顺序交接",
    coordinator: "主管协作",
    roundtable: "并行汇聚",
    router: "智能路由",
    review_loop: "评审迭代",
    debate: "多方论证"
  };
  return A(
    n.createElement(
      l,
      {
        size: "small",
        style: { marginBottom: 16 },
        title: n.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 8 } },
          n.createElement("span", { style: { fontSize: 16 } }, "🔄"),
          n.createElement(
            b,
            { strong: !0 },
            `${U} — 工作流状态`
          ),
          n.createElement(
            o,
            { color: "blue", style: { fontSize: 10 } },
            Y[N] || N
          ),
          n.createElement(
            o,
            { style: { fontSize: 10 } },
            `迭代 ${Q}`
          ),
          X > 0 ? n.createElement(
            o,
            { color: "orange", style: { fontSize: 10 } },
            `验证重试 ${X}`
          ) : null
        ),
        extra: n.createElement(
          c,
          {
            size: "small",
            type: "text",
            icon: g ? n.createElement(g) : void 0,
            onClick: C,
            loading: k
          },
          "刷新"
        )
      },
      n.createElement(m, {
        current: q,
        size: "small",
        items: Ka.map((re) => {
          const se = uc[re];
          return {
            title: `${se.icon} ${se.label}`,
            description: re === "plan" ? "分析任务，创建任务分解" : re === "dispatch" ? "分派专家执行任务" : re === "verify" ? "交叉验证专家结果" : re === "synthesize" ? "综合形成最终报告" : "工作流完成"
          };
        })
      }),
      n.createElement(
        "div",
        {
          style: {
            marginTop: 12,
            display: "flex",
            gap: 6,
            flexWrap: "wrap"
          }
        },
        ...D.map(
          (re, se) => n.createElement(
            o,
            { key: `${re.name}-${se}`, style: { fontSize: 11 } },
            `${re.emoji || ""} ${re.name}（${re.role}）`
          )
        )
      ),
      z.task ? n.createElement(
        x,
        {
          style: {
            fontSize: 12,
            marginTop: 8,
            marginBottom: 0,
            color: "var(--ant-color-text-secondary, #666)"
          },
          ellipsis: { rows: 2 }
        },
        `任务: ${z.task}`
      ) : null
    )
  );
}
function gc({ team: e }) {
  const t = O().React, { Typography: n, Tag: r } = O().antd, { Text: a } = n, i = {
    pipeline: "→",
    roundtable: "⇄",
    coordinator: "⊙",
    router: "◇",
    review_loop: "↻",
    debate: "⇄"
  }, s = {
    pipeline: "#13c2c2",
    roundtable: "#722ed1",
    coordinator: "#1677ff",
    router: "#d46b08",
    review_loop: "#389e0d",
    debate: "#c41d7f"
  }, l = e.steps || [], o = e.mode === "roundtable" || e.mode === "router", d = {
    pipeline: "顺序交接",
    roundtable: "并行汇聚",
    coordinator: "主管协作",
    router: "智能路由",
    review_loop: "评审迭代",
    debate: "多方论证"
  };
  return t.createElement(
    "div",
    {
      style: {
        padding: "12px 16px",
        background: "var(--ant-color-fill-quaternary, #fafafa)",
        borderRadius: 8,
        border: "1px dashed var(--ant-color-border, #d9d9d9)"
      }
    },
    t.createElement(
      a,
      {
        type: "secondary",
        style: { fontSize: 12, display: "block", marginBottom: 8 }
      },
      `OMP 编排拓扑 · ${d[e.mode] || e.mode}`
    ),
    t.createElement(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: o ? "row" : "column",
          gap: 8,
          alignItems: o ? "flex-start" : "stretch",
          flexWrap: "wrap"
        }
      },
      ...l.length > 0 ? l.map((c, m) => [
        m > 0 && !o ? t.createElement(
          "div",
          {
            key: `arrow-${m}`,
            style: {
              textAlign: "center",
              color: s[e.mode],
              fontSize: 14
            }
          },
          i[e.mode]
        ) : null,
        t.createElement(
          "div",
          {
            key: `step-${m}`,
            style: {
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 10px",
              background: "var(--ant-color-bg-container, #fff)",
              borderRadius: 6,
              border: `1px solid ${s[e.mode]}33`,
              fontSize: 12,
              flex: o ? "1 1 200px" : "initial"
            }
          },
          t.createElement(it, {
            name: c.agentName,
            size: 24
          }),
          t.createElement(
            "div",
            null,
            t.createElement(
              a,
              { strong: !0, style: { fontSize: 12 } },
              c.agentName
            ),
            t.createElement(
              "div",
              {
                style: {
                  fontSize: 11,
                  color: "var(--ant-color-text-tertiary, #8c8c8c)",
                  maxWidth: 250
                }
              },
              c.instruction
            ),
            t.createElement(
              r,
              {
                ...c.passContext ? { color: "blue" } : {},
                style: { fontSize: 9, marginTop: 2 }
              },
              c.passContext ? "传递上下文" : "独立"
            )
          )
        )
      ]).flat() : e.members.map((c, m) => [
        m > 0 && !o ? t.createElement(
          "div",
          {
            key: `arrow-${m}`,
            style: {
              textAlign: "center",
              color: s[e.mode],
              fontSize: 14
            }
          },
          i[e.mode]
        ) : null,
        t.createElement(
          "div",
          {
            key: `member-${m}`,
            style: {
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 10px",
              background: "var(--ant-color-bg-container, #fff)",
              borderRadius: 6,
              border: `1px solid ${s[e.mode]}33`,
              fontSize: 12,
              flex: o ? "1 1 150px" : "initial"
            }
          },
          t.createElement(it, {
            name: c.name,
            size: 24
          }),
          t.createElement(
            "div",
            null,
            t.createElement(
              a,
              { strong: !0, style: { fontSize: 12 } },
              c.name
            ),
            t.createElement(
              "div",
              {
                style: {
                  fontSize: 11,
                  color: "var(--ant-color-text-tertiary, #8c8c8c)"
                }
              },
              c.role
            )
          )
        )
      ]).flat()
    )
  );
}
function Tn(e) {
  const t = e.replace(/\s+/g, "").toLowerCase();
  return t.includes("测井") ? "log-analyst" : t.includes("地球物理") ? "geophysicist" : t.includes("油藏") ? "reservoir-engineer" : t.includes("钻井") ? "drilling-engineer" : t.includes("采油") || t.includes("生产") ? "production-engineer" : t.includes("pvt") || t.includes("物性") ? "pvt-analyst" : t.includes("审核") || t.includes("verifier") ? "domain-reviewer" : t.includes("master") || t.includes("planner") ? "planner" : "analyst";
}
const fc = [
  {
    key: "analyst",
    display_name: "需求分析师",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "reservoir-engineer",
    display_name: "油藏工程师",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "log-analyst",
    display_name: "测井分析师",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "geophysicist",
    display_name: "地球物理专家",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "drilling-engineer",
    display_name: "钻井工程师",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "production-engineer",
    display_name: "采油工程师",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "pvt-analyst",
    display_name: "PVT 分析师",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "domain-reviewer",
    display_name: "领域审核专家",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "planner",
    display_name: "规划者",
    allowed_tools: [],
    skills: [],
    prompt: ""
  },
  {
    key: "verifier",
    display_name: "验证者",
    allowed_tools: [],
    skills: [],
    prompt: ""
  }
];
function yc({
  open: e,
  onClose: t,
  agents: n,
  editingTeam: r,
  onSaved: a
}) {
  const i = O().React, { useState: s, useEffect: l, useCallback: o } = i, {
    Modal: d,
    Input: c,
    Button: m,
    Select: u,
    Tag: p,
    Typography: y,
    Switch: g,
    Empty: b,
    message: x,
    Divider: f,
    Steps: w
  } = O().antd, { PlusOutlined: h, DeleteOutlined: v, SaveOutlined: k, ArrowRightOutlined: I } = O().antdIcons || {}, { Text: $, Paragraph: _ } = y, [B, j] = s(""), [E, T] = s("🤝"), [L, V] = s(""), [M, C] = s("pipeline"), [A, z] = s(""), [P, q] = s(""), [U, N] = s([]), [Q, D] = s([]), [X, Y] = s(!1), [re, se] = s(2), [K, pe] = s(""), [fe, F] = s(""), [H, me] = s({}), [_e, Ee] = s(
    {}
  ), [oe, Ce] = s(
    fc
  ), ke = [
    {
      value: "pipeline",
      icon: "→",
      title: "顺序交接",
      description: "上一步产物成为下一位专家的上下文",
      topology: "A → B → C",
      accent: "#08979c"
    },
    {
      value: "roundtable",
      icon: "⇉",
      title: "并行汇聚",
      description: "独立并行分析，避免观点相互污染",
      topology: "A ∥ B ∥ C → 汇总",
      accent: "#531dab"
    },
    {
      value: "coordinator",
      icon: "◎",
      title: "主管协作",
      description: "主控专家拆解任务并按需组织成员",
      topology: "主管 → 专家组",
      accent: "#0958d9"
    },
    {
      value: "router",
      icon: "◇",
      title: "智能路由",
      description: "按任务能力需求选择最小充分专家集合",
      topology: "任务 → 路由 → 子集",
      accent: "#d46b08"
    },
    {
      value: "review_loop",
      icon: "↻",
      title: "评审迭代",
      description: "产出、独立审查、修订，直到满足标准",
      topology: "执行 ⇄ 评审",
      accent: "#389e0d"
    },
    {
      value: "debate",
      icon: "⚖",
      title: "多方论证",
      description: "独立立场、交叉质询，再由裁决者综合",
      topology: "观点 ⇄ 反驳 → 裁决",
      accent: "#c41d7f"
    }
  ];
  l(() => {
    e && (r ? (j(r.name), T(r.emoji), V(r.description), C(r.mode), z(r.coordinatorName || ""), q(r.taskTemplate), N(r.steps || []), D(r.members.map((R) => R.name)), se(r.maxReviewRounds || 2), pe(r.successCriteria || ""), F(r.routingInstruction || ""), me(
      Object.fromEntries(
        r.members.map((R) => [
          R.name,
          R.bindingMode || (R.agentId ? "fixed" : "preferred")
        ])
      )
    ), Ee(
      Object.fromEntries(
        r.members.map((R) => [
          R.name,
          R.roleKey || Tn(R.name)
        ])
      )
    )) : (j(""), T("🤝"), V(""), C("pipeline"), z(""), q(`请执行以下任务：
任务描述：{任务描述}`), N([]), D([]), se(2), pe(""), F(""), me({}), Ee({})));
  }, [e, r]), l(() => {
    e && dc().then((R) => {
      R != null && R.length && Ce(R);
    });
  }, [e]);
  const Ie = o(() => {
    if (M === "roundtable" || M === "debate" || M === "router") {
      const R = Q.map((ce) => ({
        agentName: ce,
        instruction: "请给出你的专业评估意见",
        passContext: !1
      }));
      N(R);
    } else if (M === "pipeline") {
      const R = new Map(U.map((he) => [he.agentName, he])), ce = Q.map((he) => R.get(he) || {
        agentName: he,
        instruction: "请完成你的专业部分",
        passContext: !0
      });
      N(ce);
    }
  }, [M, Q, U]), xe = (R) => {
    Q.includes(R) || (D([...Q, R]), me({ ...H, [R]: "fixed" }), Ee({
      ..._e,
      [R]: Tn(R)
    }), (M === "coordinator" || M === "debate") && !A && z(R));
  }, ge = (R) => {
    const ce = Q.filter((ve) => ve !== R);
    D(ce), N(U.filter((ve) => ve.agentName !== R));
    const he = { ...H };
    delete he[R], me(he);
    const Z = { ..._e };
    delete Z[R], Ee(Z), A === R && z(ce[0] || "");
  }, te = (R, ce, he) => {
    const Z = [...U];
    Z[R] = { ...Z[R], [ce]: he }, N(Z);
  }, ne = async () => {
    if (!B.trim()) {
      x.warning("请输入团队名称");
      return;
    }
    if (Q.length < 2) {
      x.warning("至少需要选择 2 个成员");
      return;
    }
    if (!P.trim()) {
      x.warning("请输入任务模板");
      return;
    }
    if ((M === "coordinator" || M === "debate") && !A) {
      x.warning(M === "debate" ? "请选择裁决者" : "请选择主控专家");
      return;
    }
    Y(!0);
    try {
      let R = [...Q];
      M === "coordinator" && A ? R = [
        A,
        ...R.filter((ve) => ve !== A)
      ] : M === "debate" && A && (R = [
        ...R.filter((ve) => ve !== A),
        A
      ]);
      const ce = R.map((ve) => {
        const ee = n.find((be) => be.name === ve), we = H[ve] || "fixed", Te = _e[ve] || Tn(ve), W = oe.find((be) => be.key === Te);
        return {
          name: ve,
          role: (W == null ? void 0 : W.display_name) || Un(ee == null ? void 0 : ee.description).slice(0, 30) || "需求分析师",
          emoji: "",
          agentId: we === "temporary" || ee == null ? void 0 : ee.id,
          roleKey: Te,
          bindingMode: we
        };
      });
      let he = U;
      (U.length === 0 || U.length !== Q.length) && (he = Q.map((ve) => ({
        agentName: ve,
        instruction: "请完成你的专业部分",
        passContext: M === "pipeline"
      })));
      const Z = {
        id: (r == null ? void 0 : r.id) || `custom-${Date.now()}`,
        name: B.trim(),
        emoji: E,
        category: "自定义",
        description: L.trim() || `${B.trim()}（${Q.length}人团队）`,
        mode: M,
        members: ce,
        coordinatorName: M === "coordinator" || M === "debate" ? A : void 0,
        taskTemplate: P.trim(),
        orchestrationPrompt: "",
        // Custom teams use steps-based instructions
        steps: he,
        custom: !0,
        createdAt: (r == null ? void 0 : r.createdAt) || Date.now(),
        updatedAt: r == null ? void 0 : r.updatedAt,
        version: r == null ? void 0 : r.version,
        maxReviewRounds: re,
        successCriteria: K.trim(),
        routingInstruction: fe.trim()
      };
      await os(Z), x.success(r ? "团队已更新" : "团队已创建"), a(), t();
    } catch (R) {
      x.error(R.message || "保存失败");
    } finally {
      Y(!1);
    }
  }, J = n.filter(
    (R) => !Q.includes(R.name)
  );
  return i.createElement(
    d,
    {
      open: e,
      onCancel: t,
      title: i.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8 } },
        i.createElement(
          "span",
          { style: { fontSize: 20 } },
          r ? "✏️" : "➕"
        ),
        i.createElement(
          "span",
          null,
          r ? "编辑专家团" : "创建专家团"
        )
      ),
      width: 860,
      onOk: ne,
      okText: "保存专家团",
      confirmLoading: X,
      okButtonProps: {
        icon: k ? i.createElement(k) : void 0
      }
    },
    // Step 1: Basic info
    i.createElement(
      "div",
      { style: { marginBottom: 16 } },
      i.createElement(
        $,
        {
          strong: !0,
          style: { display: "block", marginBottom: 8, fontSize: 13 }
        },
        "1. 定义任务工作流"
      ),
      i.createElement(
        "div",
        {
          style: {
            display: "flex",
            gap: 8,
            marginBottom: 8,
            alignItems: "center"
          }
        },
        Q.length > 0 ? i.createElement(Gr, {
          members: Q,
          size: 36
        }) : null,
        i.createElement(c, {
          placeholder: "专家团名称（如：储层评价与质量复核专家团）",
          value: B,
          onChange: (R) => j(R.target.value),
          style: { flex: 1 }
        })
      ),
      i.createElement(c.TextArea, {
        placeholder: "说明这个工作流解决什么问题、适用于什么场景",
        value: L,
        onChange: (R) => V(R.target.value),
        rows: 2,
        style: { marginBottom: 8 }
      }),
      i.createElement(
        $,
        {
          strong: !0,
          style: { display: "block", margin: "12px 0 8px", fontSize: 13 }
        },
        "选择协同模式"
      ),
      i.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 8
          }
        },
        ...ke.map((R) => {
          const ce = M === R.value;
          return i.createElement(
            "button",
            {
              key: R.value,
              type: "button",
              onClick: () => {
                C(R.value), R.value !== "coordinator" && R.value !== "debate" && z("");
              },
              style: {
                textAlign: "left",
                padding: 10,
                borderRadius: 8,
                cursor: "pointer",
                background: ce ? `${R.accent}0d` : "var(--ant-color-bg-container, #fff)",
                border: `1px solid ${ce ? R.accent : "var(--ant-color-border, #d9d9d9)"}`,
                boxShadow: ce ? `0 0 0 2px ${R.accent}1a` : "none"
              }
            },
            i.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  color: R.accent,
                  fontWeight: 600
                }
              },
              i.createElement(
                "span",
                { style: { fontSize: 18 } },
                R.icon
              ),
              R.title
            ),
            i.createElement(
              "div",
              {
                style: {
                  fontSize: 11,
                  color: "#595959",
                  marginTop: 5,
                  lineHeight: 1.45
                }
              },
              R.description
            ),
            i.createElement(
              "div",
              {
                style: {
                  fontSize: 10,
                  color: R.accent,
                  marginTop: 5,
                  fontFamily: "monospace"
                }
              },
              R.topology
            )
          );
        })
      )
    ),
    i.createElement(f, { style: { margin: "12px 0" } }),
    // Step 2: Select members
    i.createElement(
      "div",
      { style: { marginBottom: 16 } },
      i.createElement(
        $,
        {
          strong: !0,
          style: { display: "block", marginBottom: 8, fontSize: 13 }
        },
        "2. 配置专家角色"
      ),
      // Available agents
      J.length > 0 ? i.createElement(
        "div",
        {
          style: {
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            marginBottom: 8,
            padding: 8,
            background: "var(--ant-color-fill-secondary, #f5f5f5)",
            borderRadius: 6
          }
        },
        ...J.map(
          (R) => i.createElement(
            m,
            {
              key: R.id,
              size: "small",
              icon: h ? i.createElement(h) : void 0,
              onClick: () => xe(R.name)
            },
            R.name
          )
        )
      ) : null,
      // Selected members
      Q.length === 0 ? i.createElement(b, {
        description: "请从上方添加团队成员",
        image: b.PRESENTED_IMAGE_SIMPLE
      }) : i.createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 4 } },
        ...Q.map(
          (R) => i.createElement(
            "div",
            {
              key: R,
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "6px 10px",
                background: "#f0f5ff",
                borderRadius: 6,
                border: "1px solid #d6e4ff"
              }
            },
            i.createElement(
              "div",
              { style: { display: "flex", alignItems: "center", gap: 6 } },
              i.createElement(it, {
                name: R,
                size: 24
              }),
              i.createElement(
                $,
                { strong: !0, style: { fontSize: 13 } },
                R
              ),
              (M === "coordinator" || M === "debate") && A === R ? i.createElement(
                p,
                { color: "blue", style: { fontSize: 10 } },
                M === "debate" ? "裁决者" : "主控"
              ) : null
            ),
            i.createElement(
              "div",
              { style: { display: "flex", gap: 4 } },
              i.createElement(u, {
                size: "small",
                value: _e[R] || Tn(R),
                style: { width: 132 },
                onChange: (ce) => Ee({
                  ..._e,
                  [R]: ce
                }),
                options: oe.map((ce) => ({
                  value: ce.key,
                  label: ce.display_name
                }))
              }),
              i.createElement(u, {
                size: "small",
                value: H[R] || "fixed",
                style: { width: 118 },
                onChange: (ce) => me({
                  ...H,
                  [R]: ce
                }),
                options: [
                  { value: "fixed", label: "固定实例" },
                  { value: "preferred", label: "优先实例" },
                  { value: "temporary", label: "临时派生" }
                ]
              }),
              M === "coordinator" || M === "debate" ? i.createElement(
                m,
                {
                  size: "small",
                  type: "link",
                  onClick: () => z(R)
                },
                M === "debate" ? "设为裁决者" : "设为主控"
              ) : null,
              i.createElement(
                m,
                {
                  size: "small",
                  type: "link",
                  danger: !0,
                  icon: v ? i.createElement(v) : void 0,
                  onClick: () => ge(R)
                },
                "移除"
              )
            )
          )
        )
      )
    ),
    M === "review_loop" || M === "router" ? i.createElement(
      "div",
      {
        style: {
          margin: "0 0 16px",
          padding: 12,
          borderRadius: 8,
          background: "var(--ant-color-fill-quaternary, #fafafa)",
          border: "1px solid #f0f0f0"
        }
      },
      M === "review_loop" ? i.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "150px 1fr",
            gap: 10
          }
        },
        i.createElement(u, {
          value: re,
          onChange: (R) => se(R),
          options: [1, 2, 3, 4, 5].map((R) => ({
            value: R,
            label: `最多 ${R} 轮`
          }))
        }),
        i.createElement(c, {
          value: K,
          onChange: (R) => pe(R.target.value),
          placeholder: "验收标准，例如：关键结论均有数据依据，且无高风险缺陷"
        })
      ) : i.createElement(c, {
        value: fe,
        onChange: (R) => F(R.target.value),
        placeholder: "路由偏好，例如：仅调用任务必需的专家；涉及模拟时优先油藏工程师"
      })
    ) : null,
    i.createElement(f, { style: { margin: "12px 0" } }),
    // Step 3: Define execution steps (for pipeline/roundtable)
    Q.length > 0 ? i.createElement(
      "div",
      { style: { marginBottom: 16 } },
      i.createElement(
        $,
        {
          strong: !0,
          style: { display: "block", marginBottom: 8, fontSize: 13 }
        },
        `3. 配置专家任务${M === "roundtable" ? "（并行独立）" : M === "pipeline" ? "（顺序交接）" : M === "router" ? "（作为候选能力）" : M === "review_loop" ? "（首位执行、末位评审）" : M === "debate" ? "（末位为裁决者）" : "（由主控动态编排）"}`
      ),
      // Auto-sync button
      i.createElement(
        m,
        {
          size: "small",
          type: "dashed",
          onClick: Ie,
          style: { marginBottom: 8 }
        },
        "自动生成步骤"
      ),
      // Steps list
      U.length === 0 ? i.createElement(
        $,
        { type: "secondary", style: { fontSize: 12 } },
        "点击「自动生成步骤」或手动配置每步的指令"
      ) : i.createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 6 } },
        ...U.map(
          (R, ce) => i.createElement(
            "div",
            {
              key: ce,
              style: {
                padding: 8,
                background: "var(--ant-color-bg-container, #fff)",
                borderRadius: 6,
                border: "1px solid #e8e8e8"
              }
            },
            i.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 6
                }
              },
              M === "pipeline" ? i.createElement(
                "div",
                {
                  style: {
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: "#13c2c2",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 600
                  }
                },
                `${ce + 1}`
              ) : i.createElement(
                "span",
                { style: { fontSize: 14 } },
                "🔀"
              ),
              i.createElement(
                p,
                { color: "blue", style: { fontSize: 11 } },
                R.agentName
              ),
              i.createElement(
                "div",
                { style: { flex: 1 } },
                i.createElement(c, {
                  placeholder: "请输入该步骤的指令...",
                  value: R.instruction,
                  onChange: (he) => te(ce, "instruction", he.target.value),
                  size: "small"
                })
              )
            ),
            i.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  paddingLeft: 28
                }
              },
              i.createElement(g, {
                size: "small",
                checked: R.passContext,
                onChange: (he) => te(ce, "passContext", he)
              }),
              i.createElement(
                $,
                { type: "secondary", style: { fontSize: 11 } },
                R.passContext ? "传递上一步结果作为上下文" : "独立执行"
              )
            )
          )
        )
      )
    ) : null,
    i.createElement(f, { style: { margin: "12px 0" } }),
    // Step 4: Task template
    i.createElement(
      "div",
      null,
      i.createElement(
        $,
        {
          strong: !0,
          style: { display: "block", marginBottom: 8, fontSize: 13 }
        },
        `${Q.length > 0 ? "4" : "3"}. 任务模板`
      ),
      i.createElement(c.TextArea, {
        placeholder: `输入任务模板，可用 {参数名} 作为占位符...

例如：
请对区块 {区块名} 的井 {井号} 进行储层评价`,
        value: P,
        onChange: (R) => q(R.target.value),
        rows: 4,
        style: { fontFamily: "monospace", fontSize: 13 }
      }),
      i.createElement(
        $,
        {
          type: "secondary",
          style: { fontSize: 11, display: "block", marginTop: 4 }
        },
        "占位符 {参数名} 在发起任务时可由用户填写替换"
      )
    )
  );
}
function Ya({
  team: e,
  agents: t,
  onLaunch: n,
  onEdit: r,
  onDelete: a
}) {
  var T;
  const i = O().React, { useState: s } = i, { Card: l, Tag: o, Typography: d, Button: c, Tooltip: m, Popconfirm: u } = O().antd, {
    TeamOutlined: p,
    RocketOutlined: y,
    UserOutlined: g,
    EditOutlined: b,
    DeleteOutlined: x,
    DownOutlined: f,
    UpOutlined: w
  } = O().antdIcons || {}, { Text: h, Paragraph: v } = d, [k, I] = s(!1), $ = {
    coordinator: { label: "主管协作", color: "blue" },
    pipeline: { label: "顺序交接", color: "cyan" },
    roundtable: { label: "并行汇聚", color: "purple" },
    router: { label: "智能路由", color: "orange" },
    review_loop: { label: "评审迭代", color: "green" },
    debate: { label: "多方论证", color: "magenta" }
  }, _ = $[e.mode] || $.coordinator, B = e.members.map((L) => {
    const V = L.bindingMode === "temporary", M = V ? null : (L.agentId && t.some((C) => C.id === L.agentId) ? L.agentId : null) || ls(t, L.name);
    return { ...L, found: !!M, agentId: M, temporary: V };
  }), j = B.filter((L) => L.found).length, E = e.coordinatorName || ((T = e.members[0]) == null ? void 0 : T.name);
  return i.createElement(
    l,
    {
      hoverable: !0,
      size: "small",
      style: { height: "100%", display: "flex", flexDirection: "column" }
    },
    // Header: emoji + name + mode tag + custom badge
    i.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10
        }
      },
      i.createElement(Gr, {
        members: e.members.map((L) => L.name),
        size: 36
      }),
      i.createElement(
        "div",
        { style: { flex: 1 } },
        i.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 6 } },
          i.createElement(
            h,
            { strong: !0, style: { fontSize: 14 } },
            e.name
          ),
          e.custom ? i.createElement(
            o,
            { color: "gold", style: { fontSize: 9 } },
            "自定义"
          ) : null
        ),
        i.createElement(
          "div",
          { style: { display: "flex", gap: 4, marginTop: 4 } },
          i.createElement(
            o,
            { color: _.color, style: { fontSize: 10 } },
            _.label
          ),
          i.createElement(
            o,
            { color: "green", style: { fontSize: 10 } },
            `${e.members.length} 位专家`
          ),
          j < e.members.length ? i.createElement(
            m,
            {
              title: `OMP 架构下，未创建的专家将通过 spawn_subagent 自动派发，
控制器会根据角色 prompt 创建子 agent 执行任务。`
            },
            i.createElement(
              o,
              { color: "blue", style: { fontSize: 10 } },
              "OMP 自动派发"
            )
          ) : i.createElement(
            o,
            { color: "green", style: { fontSize: 10 } },
            "全部就绪"
          )
        )
      ),
      // Edit/delete for custom teams
      e.custom ? i.createElement(
        "div",
        { style: { display: "flex", gap: 2 } },
        r ? i.createElement(
          m,
          { title: "编辑" },
          i.createElement(c, {
            type: "text",
            size: "small",
            icon: b ? i.createElement(b) : void 0,
            onClick: (L) => {
              L.stopPropagation(), r(e);
            }
          })
        ) : null,
        a ? i.createElement(
          m,
          { title: "删除" },
          i.createElement(
            u,
            {
              title: `删除专家团「${e.name}」？`,
              description: "此操作会删除后端定义，但不会删除既有讨论记录。",
              okText: "删除",
              cancelText: "取消",
              okButtonProps: { danger: !0 },
              onConfirm: () => a(e)
            },
            i.createElement(c, {
              type: "text",
              size: "small",
              danger: !0,
              icon: x ? i.createElement(x) : void 0,
              onClick: (L) => L.stopPropagation()
            })
          )
        ) : null
      ) : null
    ),
    // Description
    i.createElement(
      v,
      {
        type: "secondary",
        style: { fontSize: 12, margin: 0, marginBottom: 10, lineHeight: 1.5 },
        ellipsis: { rows: 2 }
      },
      e.description
    ),
    // Member avatars
    i.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 6,
          marginBottom: 10,
          flexWrap: "wrap"
        }
      },
      ...B.map(
        (L) => i.createElement(
          m,
          {
            key: L.name,
            title: `${L.name}（${L.role}）${L.temporary ? " - OMP 临时派生" : L.found ? " - 已绑定实例" : " - OMP 按角色派发"}`
          },
          i.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 4,
                padding: "2px 8px",
                borderRadius: 12,
                background: L.found ? "#f0f5ff" : "#f0f0ff",
                border: `1px solid ${L.found ? "#d6e4ff" : "#d3adf7"}`,
                fontSize: 11
              }
            },
            i.createElement(it, { name: L.name, size: 18 }),
            i.createElement(
              h,
              {
                style: { fontSize: 11, color: L.found ? "#1f4e8c" : "#531dab" }
              },
              L.name
            ),
            L.temporary ? i.createElement(
              o,
              {
                color: "purple",
                style: { fontSize: 9, marginInlineEnd: 0 }
              },
              "派生"
            ) : null
          )
        )
      )
    ),
    // Toggle flow diagram
    i.createElement(
      c,
      {
        type: "link",
        size: "small",
        style: { padding: "0 0 4px 0", fontSize: 11, height: "auto" },
        onClick: (L) => {
          L.stopPropagation(), I(!k);
        },
        icon: k ? w ? i.createElement(w) : "▲" : f ? i.createElement(f) : "▼"
      },
      k ? "收起流程" : "查看执行流程"
    ),
    k ? i.createElement(gc, { team: e }) : null,
    // Footer: launch button
    i.createElement(
      "div",
      {
        style: {
          marginTop: "auto",
          paddingTop: 8,
          borderTop: "1px solid #f0f0f0",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }
      },
      i.createElement(
        h,
        { type: "secondary", style: { fontSize: 11 } },
        E ? `${e.mode === "debate" ? "裁决者" : "主控"}: ${E}` : "OMP 动态编排"
      ),
      i.createElement(
        c,
        {
          type: "primary",
          size: "small",
          icon: y ? i.createElement(y) : void 0,
          disabled: t.length === 0,
          onClick: () => n(e),
          style: et
        },
        "运行工作流"
      )
    )
  );
}
function hc({
  agents: e,
  onLaunch: t
}) {
  const n = O().React, { useMemo: r, useState: a, useCallback: i, useEffect: s } = n, {
    Row: l,
    Col: o,
    Input: d,
    Empty: c,
    Typography: m,
    Tag: u,
    Button: p,
    Divider: y,
    Tabs: g,
    message: b
  } = O().antd, { SearchOutlined: x, PlusOutlined: f, RocketOutlined: w } = O().antdIcons || {}, { Text: h } = m, [v, k] = a(""), [I, $] = a([]), [_, B] = a([]), [j, E] = a(!1), [T, L] = a(null), [V, M] = a("preset");
  s(() => {
    let D = !0;
    return (async () => {
      try {
        await rc();
        const X = await Cr();
        D && $(X);
      } catch (X) {
        console.warn("[ugsci] Failed to load backend expert teams:", X), D && ($([]), b.warning("专家团后端加载失败，请检查服务后重试"));
      }
    })(), cc().then((X) => {
      D && X && B(X);
    }), () => {
      D = !1;
    };
  }, []);
  const C = i(() => {
    Cr().then($).catch((D) => {
      console.warn("[ugsci] Failed to refresh expert teams:", D), $([]), b.warning("专家团后端加载失败，请检查服务后重试");
    });
  }, [b]), A = i(
    (D) => {
      nc(D.id).then(() => {
        C(), b.success(`团队「${D.name}」已删除`);
      }).catch((X) => b.error(X.message || "删除专家团失败"));
    },
    [b, C]
  ), z = i((D) => {
    L(D), E(!0);
  }, []), P = i(() => {
    L(null), E(!0);
  }, []), q = r(() => [...I, ..._], [I, _]), U = r(() => {
    if (!v.trim()) return q;
    const D = v.toLowerCase();
    return q.filter(
      (X) => X.name.toLowerCase().includes(D) || X.description.toLowerCase().includes(D) || X.category.toLowerCase().includes(D)
    );
  }, [q, v]), N = U.filter((D) => D.custom), Q = U.filter((D) => !D.custom);
  return n.createElement(
    "div",
    null,
    // Toolbar
    n.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 16
        }
      },
      n.createElement(d, {
        placeholder: "搜索团队名称、描述或类别...",
        prefix: x ? n.createElement(x) : void 0,
        value: v,
        onChange: (D) => k(D.target.value),
        allowClear: !0,
        style: { flex: "1 1 280px", maxWidth: 400 }
      }),
      n.createElement(
        p,
        {
          type: "primary",
          size: "small",
          icon: f ? n.createElement(f) : void 0,
          onClick: P,
          style: et
        },
        "创建专家团"
      )
    ),
    // Tabs: preset teams vs custom teams
    n.createElement(g, {
      activeKey: V,
      onChange: M,
      items: [
        {
          key: "preset",
          label: `预设团队${Q.length ? ` (${Q.length})` : ""}`,
          children: n.createElement(
            "div",
            null,
            Q.length > 0 ? n.createElement(
              l,
              { gutter: [12, 12] },
              ...Q.map(
                (D) => n.createElement(
                  o,
                  { key: D.id, xs: 24, sm: 12, md: 8 },
                  n.createElement(Ya, {
                    team: D,
                    agents: e,
                    onLaunch: t
                  })
                )
              )
            ) : n.createElement(c, {
              description: "未找到匹配的预设团队",
              image: c.PRESENTED_IMAGE_SIMPLE
            })
          )
        },
        {
          key: "custom",
          label: `自定义团队${N.length ? ` (${N.length})` : ""}`,
          children: n.createElement(
            "div",
            null,
            N.length > 0 ? n.createElement(
              l,
              { gutter: [12, 12] },
              ...N.map(
                (D) => n.createElement(
                  o,
                  { key: D.id, xs: 24, sm: 12, md: 8 },
                  n.createElement(Ya, {
                    team: D,
                    agents: e,
                    onLaunch: t,
                    onEdit: z,
                    onDelete: A
                  })
                )
              )
            ) : n.createElement(c, {
              description: "暂无自定义团队，点击「创建专家团」自定义",
              image: c.PRESENTED_IMAGE_SIMPLE
            })
          )
        },
        {
          key: "active",
          label: "进行中的讨论",
          children: n.createElement(
            n.Fragment,
            null,
            n.createElement(pc, {
              enabled: V === "active"
            }),
            n.createElement(Qa, {
              activeOnly: !0,
              enabled: V === "active"
            })
          )
        },
        {
          key: "history",
          label: "讨论历史",
          children: n.createElement(Qa, {
            enabled: V === "history"
          })
        }
      ]
    }),
    // Team Builder Modal
    n.createElement(yc, {
      open: j,
      onClose: () => {
        E(!1), L(null);
      },
      agents: e,
      editingTeam: T,
      onSaved: C
    })
  );
}
function bc({
  expert: e,
  onClose: t,
  onSaved: n
}) {
  const r = O().React, { Modal: a, Alert: i, Spin: s, Button: l, message: o } = O().antd, [d, c] = r.useState(
    null
  ), [m, u] = r.useState(null), [p, y] = r.useState(""), [g, b] = r.useState(!1), [x, f] = r.useState(0), w = At({
    ...e,
    presentation: e.presentation ? { ...e.presentation, avatar: null } : null
  }), h = $t(e);
  r.useEffect(() => {
    let k = !0;
    return c(null), u(null), y(""), Kn(e.agent.id, !0).then((I) => {
      k && (c(I), u(
        I.avatar || At({ ...e, presentation: I })
      ));
    }).catch((I) => {
      k && y(I.message || "无法读取头像配置");
    }), () => {
      k = !1;
    };
  }, [e.agent.id, x]);
  const v = async () => {
    if (!(!d || !m)) {
      b(!0), y("");
      try {
        await Wr(e.agent.id, {
          ...d,
          avatar: m
        }), Rt(), n(), o.success("专家头像已保存"), t();
      } catch (k) {
        y(k.message || "头像保存失败，修改内容已保留");
      } finally {
        b(!1);
      }
    }
  };
  return r.createElement(
    a,
    {
      open: !0,
      title: r.createElement(
        "span",
        { style: { fontSize: 15, fontWeight: 600, lineHeight: 1.5 } },
        "UGSci 专家头像工坊"
      ),
      width: 736,
      centered: !0,
      className: "ugsci-avatar-modal",
      destroyOnHidden: !0,
      onCancel: g ? void 0 : t,
      closable: !g,
      maskClosable: !g,
      keyboard: !g,
      onOk: v,
      okText: "保存头像",
      cancelText: "取消",
      okButtonProps: { disabled: !m, loading: g },
      cancelButtonProps: { disabled: g },
      styles: {
        content: {
          padding: 0,
          borderRadius: 14,
          overflow: "hidden",
          border: "1px solid var(--app-border)",
          background: "var(--app-surface)"
        },
        header: {
          boxSizing: "border-box",
          padding: "10px 24px",
          minHeight: 48,
          margin: 0,
          display: "flex",
          alignItems: "center",
          borderBottom: "1px solid var(--app-border)",
          background: "var(--app-surface)"
        },
        body: {
          padding: 0,
          maxHeight: "calc(100dvh - 190px)",
          overflowY: "auto"
        },
        footer: {
          padding: "11px 24px",
          margin: 0,
          borderTop: "1px solid var(--app-border)"
        }
      },
      footer: r.createElement(
        "div",
        { className: "ugsci-avatar-modal-footer" },
        r.createElement(es, {
          disabled: g || !m,
          onClick: () => u(
            (k) => k && { ...k, colors: {} }
          )
        }),
        r.createElement(
          "div",
          null,
          r.createElement(
            l,
            { disabled: g, onClick: t },
            "取消"
          ),
          r.createElement(
            l,
            {
              type: "primary",
              disabled: !m,
              loading: g,
              onClick: v
            },
            "保存头像"
          )
        )
      )
    },
    p && r.createElement(i, {
      type: "error",
      showIcon: !0,
      message: p,
      action: r.createElement(
        l,
        {
          size: "small",
          disabled: g,
          onClick: () => f((k) => k + 1)
        },
        "重新加载配置"
      )
    }),
    m ? r.createElement(ts, {
      name: h.name,
      value: m,
      suggested: w,
      onChange: u,
      disabled: g,
      showResetColors: !1
    }) : !p && r.createElement(s, { size: "small" })
  );
}
const vc = [
  {
    key: "ugs-cycle-review",
    icon: "🏭",
    name: "储气库周期运行评价",
    category: "生产运行",
    description: "资料质检、库容与压力分析、注采能力预测、风险复核和运行建议。",
    sop: "校验储气库本周期井口、井底压力和注采量数据；分析库容、压力窗口与单井能力；预测下一周期注采能力；由完整性专家复核井筒与盖层风险；生成带证据和风险边界的运行建议。",
    roleHints: [
      "Underground Gas Storage",
      "PVT",
      "储气库",
      "Verifier",
      "Underground Gas Storage"
    ],
    roleKeys: [
      "analyst",
      "pvt-analyst",
      "reservoir-engineer",
      "domain-reviewer",
      "analyst"
    ]
  },
  {
    key: "reservoir-model-review",
    icon: "🛢️",
    name: "油藏模型历史拟合与复核",
    category: "开发研究",
    description: "从数据质检到模拟、敏感性分析、独立复算和成果归档。",
    sop: "检查静动态数据、单位和模型版本；运行油藏数值模拟与历史拟合；开展关键参数敏感性和不确定性分析；由独立油藏工程师复核；归档模型、脚本、运行日志和结论。",
    roleHints: [
      "油藏工程师",
      "油藏工程师",
      "油藏工程师 Copy",
      "Verifier",
      "油藏工程师"
    ],
    roleKeys: [
      "analyst",
      "reservoir-engineer",
      "reservoir-engineer",
      "domain-reviewer",
      "analyst"
    ]
  },
  {
    key: "research-validation",
    icon: "🔬",
    name: "科研方法验证与独立复算",
    category: "科学研究",
    description: "文献证据、方法实现、对照实验、反方审查和可复现成果。",
    sop: "检索并分级相关文献证据；定义可证伪假设和评价指标；实现候选方法并运行对照实验；由独立专家复算关键结果；由反方审稿专家检查替代解释；归档数据、代码、环境、不确定性和负结果。",
    roleHints: [
      "QA Agent",
      "Default",
      "QA Agent",
      "Verifier",
      "QA Agent",
      "QA Agent"
    ],
    roleKeys: [
      "analyst",
      "analyst",
      "analyst",
      "domain-reviewer",
      "analyst",
      "analyst"
    ]
  }
], Ec = 5e3, yr = {
  completed: "green",
  success: "green",
  failed: "red",
  error: "red",
  cancelled: "orange",
  running: "blue",
  queued: "cyan",
  paused: "gold",
  waiting_human: "gold",
  timeout: "volcano"
};
function wc(e) {
  window.history.pushState({}, "", e), window.dispatchEvent(new PopStateEvent("popstate"));
}
function an(e, t) {
  const n = new URLSearchParams();
  e && n.set("flow", e), t && n.set("run", t), wc(`/flowforge${n.size ? `?${n.toString()}` : ""}`);
}
function xc(e) {
  return e ? new Date(e * 1e3).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }) : "—";
}
function _c(e) {
  if (!e || e <= 0) return "—";
  if (e < 1e3) return `${e}ms`;
  const t = Math.floor(e / 1e3);
  if (t < 60) return `${t}s`;
  const n = Math.floor(t / 60), r = t % 60;
  return `${n}m${r}s`;
}
function Sc(e) {
  if (!e) return "";
  const t = Object.keys(e).length;
  if (t === 0) return "";
  const n = Object.values(e).filter(
    (a) => a === "success" || a === "completed" || a === "skipped" || a === "cached"
  ).length, r = Object.values(e).filter(
    (a) => a === "error" || a === "failed"
  ).length;
  return r > 0 ? `${n}/${t} 节点完成 (${r} 失败)` : `${n}/${t} 节点完成`;
}
function us(e) {
  return {
    success: "已完成",
    completed: "已完成",
    skipped: "已跳过",
    cached: "已缓存",
    running: "执行中",
    queued: "排队中",
    waiting: "等待中",
    pending: "待执行",
    error: "失败",
    failed: "失败",
    cancelled: "已取消"
  }[e] || e;
}
function sn(e) {
  return ["success", "completed", "skipped", "cached"].includes(e) ? "green" : ["error", "failed"].includes(e) ? "red" : ["running"].includes(e) ? "blue" : ["queued", "pending"].includes(e) ? "cyan" : "gold";
}
function kc(e, t) {
  const n = typeof e.type == "string" ? e.type : "事件", r = typeof e.node_id == "string" ? ` · ${e.node_id}` : "", a = e.state && typeof e.state == "object" ? e.state : {}, i = e.data && typeof e.data == "object" ? e.data : {}, s = [e.message, a.message, a.error, i.message, i.error].find(
    (d) => typeof d == "string" && d.length > 0
  ) || "";
  if (s) return `${n}${r}: ${s}`;
  const l = typeof e.status == "string" ? e.status : typeof a.status == "string" ? a.status : "", o = l ? ` · ${us(l)}` : "";
  if (o) return `${n}${r}${o}`;
  try {
    const d = JSON.stringify(Object.keys(i).length > 0 ? i : e) || "{}", c = d.length > 240 ? `${d.slice(0, 237)}...` : d;
    return `${n}${r}: ${c}`;
  } catch {
    return `${n}${r} #${t + 1}`;
  }
}
const Cc = /* @__PURE__ */ new Set([
  "running",
  "queued",
  "paused",
  "waiting_human"
]);
function Mn(e) {
  return !e.resumed_by_run_id && Cc.has(e.status);
}
function Tc() {
  const e = O().React, { useCallback: t, useEffect: n, useRef: r, useState: a } = e, {
    Alert: i,
    Button: s,
    Card: l,
    Col: o,
    Empty: d,
    Input: c,
    Popconfirm: m,
    Modal: u,
    Row: p,
    Space: y,
    Spin: g,
    Tabs: b,
    Progress: x,
    Tag: f,
    Tooltip: w,
    Typography: h,
    message: v
  } = O().antd, {
    ApartmentOutlined: k,
    DeleteOutlined: I,
    ReloadOutlined: $,
    RocketOutlined: _,
    PlayCircleOutlined: B,
    StopOutlined: j
  } = O().antdIcons || {}, { Text: E, Paragraph: T, Title: L } = h, V = O().useSelectedAgent, M = V ? V() : { id: "default" }, C = (M == null ? void 0 : M.id) || "default", [A, z] = a([]), [P, q] = a([]), [U, N] = a([]), [Q, D] = a(!0), [X, Y] = a(!0), [re, se] = a(null), [K, pe] = a(null), [fe, F] = a(""), H = r(0), me = r(C);
  me.current = C;
  const [_e, Ee] = a(""), [oe, Ce] = a(""), [ke, Ie] = a("templates"), [xe, ge] = a(/* @__PURE__ */ new Set()), [te, ne] = a(/* @__PURE__ */ new Set()), J = r(null), R = P.some(Mn), ce = e.useMemo(() => {
    const G = {};
    return A.forEach((Se) => {
      G[Se.id] = Se.name;
    }), G;
  }, [A]), he = e.useMemo(() => {
    const G = {};
    return P.forEach((Se) => {
      Mn(Se) && (G[Se.flow_id] = (G[Se.flow_id] || 0) + 1);
    }), G;
  }, [P]), Z = t(async (G = !1) => {
    G || D(!0);
    try {
      const [Se, $e, Fe] = await Promise.all([
        ye("/flowforge/flows", { bypassCache: !0 }),
        ye("/flowforge/runs", { bypassCache: !0 }),
        _n().catch(() => [])
      ]);
      z(Se), q($e), N(Fe), Y(!0);
    } catch (Se) {
      console.warn("[ugsci] FlowForge is unavailable:", Se), G || Y(!1);
    } finally {
      G || D(!1);
    }
  }, []);
  n(() => {
    Z();
  }, [Z]), n(() => {
    if (!X || !R) {
      J.current && (clearInterval(J.current), J.current = null);
      return;
    }
    let G = !1;
    return J.current = setInterval(async () => {
      if (!G) {
        G = !0;
        try {
          await Z(!0);
        } finally {
          G = !1;
        }
      }
    }, Ec), () => {
      J.current && (clearInterval(J.current), J.current = null);
    };
  }, [R, X, Z]);
  const ve = t(
    async (G) => {
      if (!re) {
        se(G.key);
        try {
          const Se = await ye(
            "/flowforge/generate",
            {
              method: "POST",
              body: JSON.stringify({
                prompt: G.sop,
                name: G.name,
                agent_id: C
              })
            }
          ), $e = {
            ...Se.nodes || {}
          }, Fe = Object.entries($e).filter(([Qe]) => /^step_\d+$/.test(Qe)).sort(
            ([Qe], [Re]) => Number(Qe.slice(5)) - Number(Re.slice(5))
          ), ue = {};
          let qe = 0, He = 0;
          Fe.forEach(([Qe, Re], yt) => {
            const ot = G.roleHints[yt] || "", Ue = G.roleKeys[yt] || "analyst", Ne = U.find(
              (Pt) => `${Pt.name} ${Pt.id}`.toLowerCase().includes(ot.toLowerCase())
            );
            Ne ? qe++ : He++;
            const lt = (Ne == null ? void 0 : Ne.id) || C, Kt = {
              ...Re.inputs || {}
            };
            Kt.agent_id = lt, $e[Qe] = {
              ...Re,
              inputs: Kt,
              metadata: {
                ...Re.metadata || {},
                binding_policy: "fixed_instance",
                role_hint: ot,
                role_key: Ue,
                agent_id: lt
              }
            }, ue[Qe] = {
              binding_policy: "fixed_instance",
              role_hint: ot,
              role_key: Ue,
              agent_id: lt
            };
          });
          const We = {
            ...Se,
            nodes: $e,
            id: `${G.key}-${Date.now()}`,
            name: G.name,
            description: G.description,
            metadata: {
              ...Se.metadata || {},
              domain: "oil-gas",
              template_key: G.key,
              expert_binding_policy: "fixed_instance",
              controller_agent_id: C,
              node_bindings: ue
            }
          };
          await ye("/flowforge/flows", {
            method: "POST",
            body: JSON.stringify(We)
          });
          const ft = Fe.length > 0 ? `（${qe} 个专家已匹配，${He} 个回退到控制器）` : "";
          v.success(`已创建工作流草稿「${G.name}」${ft}`), await Z();
        } catch (Se) {
          v.error(Se.message || "创建工作流失败");
        } finally {
          se(null);
        }
      }
    },
    [U, C, re, Z, v]
  );
  n(() => {
    H.current++, pe(null), F(""), se(null);
  }, [C]);
  const ee = t(async () => {
    if (re || !oe.trim()) return;
    const G = ++H.current;
    se("natural-language"), F("");
    try {
      const Se = await ye(
        "/flowforge/authoring/proposals",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: oe.trim(),
            name: _e.trim(),
            agent_id: C
          })
        }
      );
      G === H.current && pe(Se);
    } catch (Se) {
      G === H.current && F(Se.message || "生成失败，请检查模型配置后重试");
    } finally {
      G === H.current && se(null);
    }
  }, [C, re, _e, oe]), we = t(async () => {
    if (!(K != null && K.validation.ok) || re) return;
    const G = C;
    se("apply"), F("");
    try {
      const Se = await ye(
        `/flowforge/authoring/proposals/${encodeURIComponent(
          K.proposal_id
        )}/apply`,
        {
          method: "POST",
          body: JSON.stringify({ expected_revision: K.base_revision })
        }
      );
      if (me.current !== G) return;
      pe(null), Ee(""), Ce(""), v.success("方案已应用并保存"), an(Se.id);
    } catch (Se) {
      me.current === G && F(Se.message || "应用失败，请重新生成方案");
    } finally {
      me.current === G && se(null);
    }
  }, [K, re, C, v]), Te = t(
    async (G, Se) => {
      try {
        await ye(`/flowforge/flows/${encodeURIComponent(G)}`, {
          method: "DELETE"
        }), v.success(`已删除工作流「${Se}」`), await Z();
      } catch ($e) {
        v.error($e.message || "删除工作流失败");
      }
    },
    [Z, v]
  ), W = t(
    async (G) => {
      ge((Se) => {
        const $e = new Set(Se);
        return $e.add(G), $e;
      });
      try {
        await ye(`/flowforge/runs/${encodeURIComponent(G)}/cancel`, {
          method: "POST"
        }), v.success("已请求取消运行"), await Z(!0);
      } catch (Se) {
        v.error(Se.message || "取消运行失败");
      } finally {
        ge((Se) => {
          const $e = new Set(Se);
          return $e.delete(G), $e;
        });
      }
    },
    [Z, v]
  ), be = e.createElement(
    "div",
    null,
    e.createElement(
      l,
      {
        size: "small",
        title: "用自然语言生成工作流",
        style: { marginBottom: 16 }
      },
      e.createElement(
        y,
        { direction: "vertical", style: { width: "100%" }, size: 10 },
        e.createElement(c, {
          "aria-label": "工作流名称",
          value: _e,
          onChange: (G) => Ee(G.target.value),
          placeholder: "工作流名称（可选）",
          maxLength: 80
        }),
        e.createElement(c.TextArea, {
          "aria-label": "工作流需求描述",
          value: oe,
          onChange: (G) => Ce(G.target.value),
          placeholder: "例如：先检查某储气库本周期压力和注采量数据，再由油藏工程师预测下周期能力，由独立完整性专家复核风险，最后形成带证据和不确定性的建议。",
          autoSize: { minRows: 3, maxRows: 8 }
        }),
        e.createElement(
          s,
          {
            type: "primary",
            onClick: () => void ee(),
            loading: re === "natural-language",
            disabled: !X || !!re || !oe.trim(),
            style: et
          },
          "生成并预览方案"
        )
      )
    ),
    e.createElement(
      p,
      { gutter: [12, 12] },
      ...vc.map(
        (G) => e.createElement(
          o,
          { key: G.key, xs: 24, md: 8 },
          e.createElement(
            l,
            { style: { height: "100%" } },
            e.createElement(
              y,
              { align: "start", style: { width: "100%" } },
              e.createElement(
                "span",
                { style: { fontSize: 28 } },
                G.icon
              ),
              e.createElement(
                "div",
                { style: { flex: 1 } },
                e.createElement(
                  L,
                  { level: 5, style: { margin: 0 } },
                  G.name
                ),
                e.createElement(
                  f,
                  { color: "blue", style: { marginTop: 6 } },
                  G.category
                ),
                e.createElement(
                  T,
                  { type: "secondary", style: { margin: "10px 0 14px" } },
                  G.description
                ),
                e.createElement(
                  s,
                  {
                    type: "primary",
                    loading: re === G.key,
                    disabled: !X || !!re,
                    onClick: () => void ve(G),
                    style: et
                  },
                  "创建草稿"
                )
              )
            )
          )
        )
      )
    ),
    e.createElement(
      l,
      { size: "small", title: "专家节点绑定策略", style: { marginTop: 16 } },
      e.createElement(
        p,
        { gutter: [12, 12] },
        ...[
          ["固定实例", "生产关键节点使用指定且已验证的专家实例", "当前可执行"],
          ["优先实例", "定义中记录首选实例和治理降级策略", "规划中"],
          ["模板派生", "由 OMP 控制节点按角色模板临时创建隔离角色", "规划中"],
          ["动态路由", "按能力、健康、权限和成本选择实例", "规划中"]
        ].map(
          ([G, Se, $e]) => e.createElement(
            o,
            { key: G, xs: 24, sm: 12, lg: 6 },
            e.createElement(E, { strong: !0 }, G),
            e.createElement(
              f,
              {
                color: $e === "当前可执行" ? "green" : "default",
                style: { marginLeft: 6, fontSize: 10 }
              },
              $e
            ),
            e.createElement(
              "div",
              {
                style: {
                  color: "var(--ant-color-text-tertiary, #8c8c8c)",
                  fontSize: 12,
                  marginTop: 4
                }
              },
              Se
            )
          )
        )
      )
    )
  ), Pe = Q ? e.createElement(g) : A.length === 0 ? e.createElement(d, { description: "暂无工作流，可从模板创建" }) : e.createElement(
    p,
    { gutter: [12, 12] },
    ...A.map((G) => {
      const Se = he[G.id] || 0;
      return e.createElement(
        o,
        { key: G.id, xs: 24, md: 12, xl: 8 },
        e.createElement(
          l,
          {
            size: "small",
            title: e.createElement(
              y,
              { size: 6 },
              e.createElement("span", null, G.name),
              Se > 0 ? e.createElement(
                f,
                { color: "blue" },
                `${Se} 个运行中`
              ) : null
            ),
            extra: e.createElement(f, null, `v${G.version}`)
          },
          e.createElement(
            T,
            { ellipsis: { rows: 2 } },
            G.description || "暂无描述"
          ),
          e.createElement(
            y,
            { size: 8, wrap: !0 },
            e.createElement(
              f,
              { color: "geekblue" },
              `${G.node_count} 个节点`
            ),
            e.createElement(
              s,
              {
                size: "small",
                type: "primary",
                icon: B ? e.createElement(B) : void 0,
                disabled: !X,
                onClick: () => an(G.id)
              },
              "配置并运行"
            ),
            e.createElement(
              s,
              {
                size: "small",
                onClick: () => an(G.id)
              },
              "编辑"
            ),
            e.createElement(
              m,
              {
                title: "确认删除",
                description: `确定要删除工作流「${G.name}」吗？此操作不可撤销。`,
                onConfirm: () => void Te(G.id, G.name),
                okText: "删除",
                cancelText: "取消",
                okButtonProps: { danger: !0 }
              },
              e.createElement(
                s,
                {
                  size: "small",
                  danger: !0,
                  icon: I ? e.createElement(I) : void 0
                },
                "删除"
              )
            )
          )
        )
      );
    })
  ), Ze = Q ? e.createElement(g) : P.length === 0 ? e.createElement(d, { description: "暂无工作流运行记录" }) : e.createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 8 } },
    ...P.map((G) => {
      const Se = ce[G.flow_id] || G.flow_id, $e = Mn(G), Fe = Sc(G.node_statuses), ue = Object.entries(G.node_statuses || {}), qe = ue.filter(
        ([, Ue]) => ["success", "completed", "skipped", "cached"].includes(Ue)
      ).length, He = ue.filter(
        ([, Ue]) => ["error", "failed"].includes(Ue)
      ).length, We = ue.length > 0, ft = G.status === "completed" || G.status === "success", Qe = We ? Math.round(qe / ue.length * 100) : $e ? 18 : ft ? 100 : 0, Re = Array.isArray(G.events) ? G.events.filter(
        (Ue) => !!Ue && typeof Ue == "object"
      ).slice(-100) : [], yt = te.has(G.run_id), ot = G.duration_ms && G.duration_ms > 0 ? G.duration_ms : G.finished_at && G.started_at ? (G.finished_at - G.started_at) * 1e3 : $e && G.started_at ? (Date.now() / 1e3 - G.started_at) * 1e3 : 0;
      return e.createElement(
        l,
        {
          key: G.run_id,
          size: "small",
          style: {
            borderLeft: `3px solid ${yr[G.status] === "green" ? "#52c41a" : yr[G.status] === "red" ? "#ff4d4f" : "#1677ff"}`,
            transition: "box-shadow .2s ease"
          }
        },
        e.createElement(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap"
            }
          },
          e.createElement(
            f,
            { color: yr[G.status] || "default" },
            G.resumed_by_run_id ? "已恢复" : G.status
          ),
          e.createElement(E, { strong: !0 }, Se),
          e.createElement(
            w,
            { title: G.run_id },
            e.createElement(
              E,
              {
                type: "secondary",
                style: { fontFamily: "monospace", fontSize: 11 }
              },
              G.run_id.slice(0, 8) + "…"
            )
          ),
          e.createElement(
            E,
            { type: "secondary", style: { fontSize: 12 } },
            xc(G.started_at)
          ),
          ot > 0 ? e.createElement(
            E,
            { type: "secondary", style: { fontSize: 12 } },
            `耗时 ${_c(ot)}`
          ) : null,
          Fe ? e.createElement(
            f,
            { color: "geekblue", style: { fontSize: 11 } },
            Fe
          ) : null,
          G.error ? e.createElement(
            w,
            { title: G.error },
            e.createElement(
              E,
              { type: "danger", style: { fontSize: 12 } },
              "（有错误）"
            )
          ) : null,
          e.createElement(
            "div",
            { style: { marginLeft: "auto", display: "flex", gap: 6 } },
            $e ? e.createElement(
              m,
              {
                title: "确认取消运行？",
                onConfirm: () => void W(G.run_id),
                okText: "取消运行",
                cancelText: "保留",
                okButtonProps: { danger: !0 }
              },
              e.createElement(
                s,
                {
                  size: "small",
                  danger: !0,
                  loading: xe.has(G.run_id),
                  icon: j ? e.createElement(j) : void 0
                },
                "取消运行"
              )
            ) : null,
            e.createElement(
              s,
              {
                size: "small",
                type: "link",
                onClick: () => ne((Ue) => {
                  const Ne = new Set(Ue);
                  return Ne.has(G.run_id) ? Ne.delete(G.run_id) : Ne.add(G.run_id), Ne;
                })
              },
              yt ? "收起过程" : "查看过程"
            ),
            e.createElement(
              s,
              {
                size: "small",
                type: "link",
                onClick: () => an(void 0, G.run_id)
              },
              "查看详情"
            )
          )
        ),
        e.createElement(
          "div",
          {
            style: {
              marginTop: 10,
              display: "flex",
              alignItems: "center",
              gap: 10
            }
          },
          e.createElement(x, {
            percent: Qe,
            size: "small",
            status: He || G.status === "failed" || G.status === "error" ? "exception" : $e ? "active" : "success",
            showInfo: !1,
            style: { flex: 1, margin: 0 }
          }),
          e.createElement(
            E,
            {
              type: "secondary",
              style: { fontSize: 12, minWidth: 90, textAlign: "right" }
            },
            We ? `${Qe}%` : "暂无节点进度"
          )
        ),
        yt && (ue.length > 0 || Re.length > 0 || G.error) ? e.createElement(
          "div",
          {
            style: {
              marginTop: 12,
              padding: "10px 12px",
              borderRadius: 8,
              background: "var(--ant-color-fill-quaternary, #fafafa)"
            }
          },
          e.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 8
              }
            },
            e.createElement(E, { strong: !0 }, "协作过程"),
            e.createElement(
              E,
              { type: "secondary", style: { fontSize: 12 } },
              ue.length > 0 ? `${qe}/${ue.length} 个 Agent 节点完成${He ? ` · ${He} 个失败` : ""}` : "暂无节点状态"
            )
          ),
          ue.length > 0 ? e.createElement(
            "div",
            { style: { display: "grid", gap: 7 } },
            ...ue.map(
              ([Ue, Ne], lt) => e.createElement(
                "div",
                {
                  key: Ue,
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8
                  }
                },
                e.createElement(
                  "span",
                  {
                    style: {
                      width: 22,
                      height: 22,
                      borderRadius: "50%",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: sn(Ne) === "green" ? "#f6ffed" : sn(Ne) === "red" ? "#fff2f0" : "#e6f4ff",
                      color: sn(Ne) === "green" ? "#389e0d" : sn(Ne) === "red" ? "#cf1322" : "#1677ff",
                      fontSize: 11,
                      fontWeight: 600
                    }
                  },
                  lt + 1
                ),
                e.createElement(
                  E,
                  { style: { flex: 1, fontSize: 12 } },
                  Ue.replace(/^step[_-]?\d+[_-]?/, "") || `Agent ${lt + 1}`
                ),
                lt < ue.length - 1 ? e.createElement(
                  E,
                  {
                    type: "secondary",
                    style: { fontSize: 11 }
                  },
                  "→"
                ) : null,
                e.createElement(
                  f,
                  {
                    color: sn(Ne),
                    style: { margin: 0, fontSize: 11 }
                  },
                  us(Ne)
                )
              )
            )
          ) : null,
          Re.length > 0 ? e.createElement(
            "div",
            {
              style: {
                display: "grid",
                gap: 5,
                marginTop: ue.length > 0 ? 10 : 0
              }
            },
            e.createElement(
              E,
              { strong: !0, style: { fontSize: 12 } },
              "执行事件"
            ),
            ...Re.map(
              (Ue, Ne) => e.createElement(
                E,
                {
                  key: `event-${Ne}`,
                  type: "secondary",
                  style: { fontSize: 12 }
                },
                kc(Ue, Ne)
              )
            )
          ) : null,
          G.error ? e.createElement(i, {
            type: "error",
            showIcon: !0,
            message: "运行错误",
            description: G.error,
            style: { marginTop: 10 }
          }) : null
        ) : null
      );
    })
  ), Ke = e.createElement(
    y,
    null,
    e.createElement(
      s,
      {
        icon: $ ? e.createElement($) : void 0,
        onClick: () => void Z(),
        loading: Q
      },
      "刷新"
    ),
    ke !== "templates" ? e.createElement(
      s,
      {
        type: "primary",
        icon: k ? e.createElement(k) : _ ? e.createElement(_) : void 0,
        onClick: () => an(),
        disabled: !X,
        style: et
      },
      "打开流程编辑器"
    ) : null
  );
  return e.createElement(
    "div",
    null,
    X ? null : e.createElement(i, {
      type: "warning",
      message: "FlowForge 引擎未启动",
      description: "协作工作流功能需要 FlowForge 后端引擎支持。请检查后端是否正常运行，或联系管理员。",
      showIcon: !0,
      style: { marginBottom: 16 }
    }),
    fe ? e.createElement(i, {
      type: "error",
      showIcon: !0,
      message: "方案未应用",
      description: fe,
      style: { marginBottom: 12 }
    }) : null,
    e.createElement(
      u,
      {
        title: "审查工作流方案",
        open: !!K,
        width: 720,
        onCancel: () => {
          re || (pe(null), F(""));
        },
        onOk: () => void we(),
        okText: "应用并打开编辑器",
        cancelText: "放弃方案",
        confirmLoading: re === "apply",
        okButtonProps: { disabled: !(K != null && K.validation.ok) || !!re },
        cancelButtonProps: { disabled: !!re },
        closable: !re,
        maskClosable: !re
      },
      K ? e.createElement(
        y,
        { direction: "vertical", style: { width: "100%" } },
        e.createElement(i, {
          type: K.validation.ok ? "success" : "error",
          showIcon: !0,
          message: K.validation.ok ? "结构验证通过，请检查业务逻辑" : "方案未通过验证",
          description: K.validation.errors.join("；") || "确认后保存流程，可在编辑器配置业务输入并试运行。"
        }),
        ...K.warnings.map(
          (G, Se) => e.createElement(i, {
            key: `warning-${Se}`,
            type: "warning",
            message: G
          })
        ),
        e.createElement(
          "ul",
          null,
          ...K.changes.map(
            (G, Se) => e.createElement("li", { key: Se }, G.description)
          )
        ),
        fe ? e.createElement(i, {
          type: "error",
          message: fe
        }) : null
      ) : null
    ),
    e.createElement(b, {
      items: [
        { key: "templates", label: "工作流模板", children: be },
        {
          key: "mine",
          label: `我的工作流 (${A.length})`,
          children: Pe
        },
        {
          key: "runs",
          label: e.createElement(
            "span",
            null,
            "运行中心 (",
            P.length,
            R ? e.createElement(
              "span",
              { style: { color: "#1677ff", marginLeft: 2 } },
              `·${P.filter((G) => Mn(G)).length} 活跃`
            ) : null,
            ")"
          ),
          children: Ze
        }
      ],
      activeKey: ke,
      onChange: (G) => Ie(G),
      tabBarExtraContent: Ke
    })
  );
}
function ei(e, t) {
  var a, i;
  const n = e.coordinatorName || ((a = e.members[0]) == null ? void 0 : a.name), r = e.members.find((s) => s.name === n) || e.members[0];
  if ((r == null ? void 0 : r.bindingMode) !== "temporary" && (r != null && r.agentId) && t.some((s) => s.id === r.agentId))
    return r.agentId;
  if (n && (r == null ? void 0 : r.bindingMode) !== "temporary") {
    const s = ls(t, n);
    if (s) return s;
  }
  return (r == null ? void 0 : r.bindingMode) === "fixed" ? null : ((i = t[0]) == null ? void 0 : i.id) || null;
}
function ti() {
  const e = new URLSearchParams(window.location.search).get("section");
  return e === "teams" || e === "workflows" ? e : "experts";
}
function Mc() {
  var ee, we, Te;
  const e = O().React, { useState: t, useEffect: n, useCallback: r, useMemo: a } = e, i = (we = (ee = O()).useNavigate) == null ? void 0 : we.call(ee), s = r(
    (W) => {
      i ? i(W) : window.location.assign(W);
    },
    [i]
  ), {
    Spin: l,
    Empty: o,
    Input: d,
    Button: c,
    message: m,
    Tabs: u,
    Modal: p,
    Typography: y
  } = O().antd, { ReloadOutlined: g, PlusOutlined: b, SearchOutlined: x } = O().antdIcons || {}, { Text: f, Paragraph: w } = y, [h, v] = t([]), [k, I] = t(!0), [$, _] = t(!1), [B, j] = t(null), [E, T] = t(""), [L, V] = t("全部专家"), [M, C] = t(!1), [A, z] = t(ti), [P, q] = t(
    null
  ), [U, N] = t(""), [Q, D] = t(!1), [X, Y] = t(!1), [re, se] = t(null), [K, pe] = t(null), [fe, F] = t([]), H = e.useRef(null), [me, _e] = t(!1), Ee = r((W) => {
    v(
      (be) => be.map((Pe) => Pe.agent.id === W.agent.id ? W : Pe)
    );
  }, []), oe = r(async () => {
    var Pe;
    (Pe = H.current) == null || Pe.abort();
    const W = new AbortController();
    H.current = W;
    const { signal: be } = W;
    I(!0), _e(!1);
    try {
      const Ze = await Rl(be);
      if (be.aborted) return;
      v(Ze), F(Ze.map((Ke) => Ke.agent)), Va(Ze, be, Ee);
    } catch {
      be.aborted || _e(!0);
    } finally {
      be.aborted || I(!1);
    }
  }, [Ee]), Ce = (W) => {
    var Pe;
    const be = (Pe = H.current) == null ? void 0 : Pe.signal;
    !be || be.aborted || W.loading || (Ee({ ...W, loading: !0 }), Va([W], be, Ee));
  };
  n(() => (oe(), () => {
    var W;
    return (W = H.current) == null ? void 0 : W.abort();
  }), [oe]), n(() => {
    const W = () => z(ti());
    return window.addEventListener("popstate", W), () => window.removeEventListener("popstate", W);
  }, []), n(() => {
    if (re && X) {
      const W = h.find((be) => be.agent.id === re.agent.id);
      W && W !== re && se(W);
    }
  }, [h, re, X]);
  const ke = r(
    async (W) => {
      var Ke;
      const be = W.coordinatorName || ((Ke = W.members[0]) == null ? void 0 : Ke.name), Pe = ei(W, fe);
      if (!Pe) {
        const G = W.members.find(
          (Se) => Se.name === be
        );
        m.error(
          (G == null ? void 0 : G.bindingMode) === "fixed" ? `固定协调者「${be || "协调者"}」当前不可用，请修复绑定后再运行` : "没有可用的 Agent 作为工作流控制器"
        );
        return;
      }
      if (/\{.+?\}/.test(W.taskTemplate)) {
        N(W.taskTemplate), q(W);
        return;
      }
      await Ie(W, Pe, W.taskTemplate);
    },
    [fe, m]
  ), Ie = r(
    async (W, be, Pe) => {
      D(!0);
      try {
        const Ze = Pe || W.taskTemplate, Ke = W.custom ? `@${W.id}` : W.name, G = `/ugsci-team ${W.mode} ${Ke} ${Ze}`, Se = O();
        Se.setSelectedAgent && Se.setSelectedAgent(be);
        const $e = await ic(be, G, W.name);
        m.success(`OMP 工作流已启动：${W.name}（${W.mode}模式）`), q(null), s(`/chat/${$e}`);
      } catch (Ze) {
        m.error(Ze.message || "发起团队任务失败");
      } finally {
        D(!1);
      }
    },
    [m, s]
  ), xe = r((W) => {
    j(W), _(!0);
  }, []), ge = r((W) => {
    se(W), Y(!0);
  }, []), te = r(
    (W) => {
      if (!W.agent.enabled) {
        m.warning(`专家「${W.agent.name}」未启用，请先启用`);
        return;
      }
      try {
        if (W.agent.managed_by_app) {
          s(
            `/apps/${encodeURIComponent(W.agent.managed_by_app)}`
          );
          return;
        }
        if (W.agent.available_in_chat === !1)
          throw new Error("此专家不支持通用聊天，请从所属应用打开");
        const be = O();
        if (!be.setSelectedAgent)
          throw new Error("当前版本不支持切换专家，请更新软件后重试");
        be.setSelectedAgent(W.agent.id), sessionStorage.setItem("qwenpaw_pending_new_chat", "1"), s("/chat"), m.success(`已召唤专家「${W.agent.name}」`);
      } catch (be) {
        sessionStorage.removeItem("qwenpaw_pending_new_chat"), console.warn("[ugsci] Failed to set selected agent:", be), m.error(
          be instanceof Error ? be.message : "召唤专家失败，请重试"
        );
      }
    },
    [m, s]
  ), ne = a(() => {
    const W = E.trim().toLowerCase();
    return h.filter((be) => {
      const Pe = $t(be);
      return (L === "全部专家" || Pe.category === L) && `${Pe.name} ${Pe.specialty} ${Pe.summary} ${be.agent.name} ${be.agent.id} ${be.agent.managed_by_app || ""} ${be.agent.description || ""} ${be.skills.map((Ze) => Ze.name).join(" ")}`.toLowerCase().includes(W);
    });
  }, [h, E, L]), J = h.filter(
    ({ agent: W }) => W.enabled && W.available_in_chat !== !1
  ).length, R = h.filter(({ agent: W }) => W.managed_by_app).length, ce = h.filter(({ agent: W }) => !W.enabled).length, he = h.reduce(
    (W, be) => W + be.skills.filter((Pe) => Pe.enabled !== !1).length,
    0
  ), Z = h.reduce((W, be) => W + be.mcps.length, 0), ve = [
    {
      key: "experts",
      label: e.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        e.createElement(Go, { size: 16 }),
        "专家"
      ),
      children: e.createElement(
        "div",
        { className: "ugsci-expert-library" },
        e.createElement("style", null, Wi),
        // Search bar
        e.createElement(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
              marginBottom: 16
            }
          },
          e.createElement(d, {
            placeholder: "搜索名称、职责或技能",
            "aria-label": "搜索专家",
            prefix: x ? e.createElement(x) : void 0,
            value: E,
            onChange: (W) => T(W.target.value),
            allowClear: !0,
            style: { flex: "1 1 280px", maxWidth: 400 }
          }),
          e.createElement(
            c,
            {
              type: "primary",
              icon: b ? e.createElement(b) : void 0,
              onClick: () => C(!0),
              style: et
            },
            "创建专家"
          )
        ),
        e.createElement(
          "nav",
          { className: "ugsci-expert-filters", "aria-label": "专家分类" },
          ...Ji.map(
            (W) => e.createElement(
              "button",
              {
                key: W,
                type: "button",
                className: "ugsci-expert-filter",
                "aria-pressed": L === W,
                onClick: () => V(W)
              },
              W,
              e.createElement(
                "small",
                null,
                k && !h.length ? "…" : W === "全部专家" ? h.length : h.filter(
                  (be) => $t(be).category === W
                ).length
              )
            )
          )
        ),
        me && e.createElement(
          "p",
          { role: "alert" },
          "专家名单加载失败，请点击刷新重试。"
        ),
        // Content
        k && !h.length ? e.createElement(
          "div",
          { style: { textAlign: "center", padding: 60 } },
          e.createElement(l, { size: "large" })
        ) : me && !h.length ? null : ne.length === 0 ? e.createElement(o, {
          description: E || L !== "全部专家" ? "未找到匹配的专家" : "暂无专家，点击「创建专家」添加"
        }) : e.createElement(
          "div",
          {
            className: "ugsci-expert-grid",
            "aria-live": "polite"
          },
          ...ne.map(
            (W) => e.createElement(
              "div",
              {
                key: W.agent.id,
                style: { display: "flex", minWidth: 0 }
              },
              e.createElement(Gl, {
                expert: W,
                onRetry: () => Ce(W),
                onClick: () => xe(W),
                onSummon: () => te(W),
                onConfigure: () => ge(W),
                onEditAvatar: () => pe(W)
              })
            )
          )
        )
      )
    },
    {
      key: "teams",
      label: e.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        e.createElement(Wo, { size: 16 }),
        "专家团"
      ),
      children: e.createElement(hc, {
        agents: fe,
        onLaunch: ke
      })
    },
    {
      key: "workflows",
      label: e.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        e.createElement(Zo, { size: 16 }),
        "协作工作流"
      ),
      children: e.createElement(Tc)
    }
  ];
  return e.createElement(
    "div",
    {
      className: A === "experts" ? "ugsci-expert-page" : void 0,
      style: { padding: 24 }
    },
    e.createElement(Yn, {
      title: "专家·协作",
      subtitle: A === "experts" ? !h.length && (k || me) ? k ? "正在读取专家名单…" : "专家名单暂不可用" : `共 ${h.length} 位专家 · ${J} 位可聊天 · ${R} 位应用专属${ce ? ` · ${ce} 位停用` : ""} · ` + (h.some((W) => W.loading && !W.waitingForPresentation) ? "正在读取技能和 MCP 信息…" : h.some((W) => {
        var be;
        return (be = W.unavailable) == null ? void 0 : be.length;
      }) ? "部分详情暂不可用" : `${he} 个技能 · ${Z} 个 MCP 客户端` + (h.some((W) => W.waitingForPresentation) ? " · 正在读取专家简介…" : "")) : A === "teams" ? "开放式多专家讨论、联合研判与 OMP 动态协作" : "流程化、可观测、可验证的油气与储气库协作流程",
      extra: e.createElement(
        e.Fragment,
        null,
        A === "experts" ? e.createElement(
          c,
          {
            icon: g ? e.createElement(g) : void 0,
            onClick: () => {
              Rt(), oe();
            },
            loading: k
          },
          "刷新"
        ) : null
      )
    }),
    e.createElement(u, {
      items: ve,
      activeKey: A,
      onChange: (W) => {
        z(W);
        const be = new URL(window.location.href);
        W === "experts" ? be.searchParams.delete("section") : be.searchParams.set("section", W), window.history.pushState({}, "", `${be.pathname}${be.search}`);
      }
    }),
    // Drawer
    e.createElement(Wl, {
      onSummon: te,
      expert: h.find((W) => W.agent.id === (B == null ? void 0 : B.agent.id)) ?? B,
      open: $,
      onClose: () => _(!1)
    }),
    // Template Modal
    e.createElement(Zl, {
      open: M,
      onClose: () => C(!1),
      onCreated: () => oe()
    }),
    // Config Modal (gear icon)
    K && e.createElement(bc, {
      key: K.agent.id,
      expert: K,
      onClose: () => pe(null),
      onSaved: () => {
        oe();
      }
    }),
    e.createElement(Vl, {
      expert: re,
      open: X,
      onClose: () => Y(!1),
      onRefresh: () => oe()
    }),
    // Team Launch Modal (for filling placeholders)
    P ? e.createElement(
      p,
      {
        open: !0,
        title: e.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 8 } },
          e.createElement(Gr, {
            members: P.members.map((W) => W.name),
            size: 28
          }),
          e.createElement(
            "span",
            null,
            `发起团队任务 - ${P.name}`
          )
        ),
        onCancel: () => q(null),
        onOk: () => {
          const W = ei(
            P,
            fe
          );
          if (!W) {
            m.error("固定协调者不可用或没有可用的控制器 Agent");
            return;
          }
          const be = U.trim() || P.taskTemplate;
          Ie(P, W, be);
        },
        confirmLoading: Q,
        okText: "发起任务",
        width: 600
      },
      e.createElement(
        "div",
        null,
        e.createElement(
          f,
          {
            type: "secondary",
            style: { fontSize: 12, display: "block", marginBottom: 8 }
          },
          "任务内容（请替换 {参数名} 等占位符后发起）："
        ),
        e.createElement(d.TextArea, {
          value: U,
          onChange: (W) => N(W.target.value),
          rows: 8,
          style: { fontSize: 13, fontFamily: "monospace" }
        })
      ),
      e.createElement(
        "div",
        {
          style: {
            marginTop: 12,
            padding: "8px 12px",
            background: "var(--app-info-bg)",
            borderRadius: 6
          }
        },
        e.createElement(
          f,
          { style: { fontSize: 12, color: "var(--app-action-link)" } },
          `协调者: ${P.coordinatorName || ((Te = P.members[0]) == null ? void 0 : Te.name) || "—"} · 成员: ${P.members.map((W) => W.name).join("、")}`
        )
      )
    ) : null
  );
}
const Ic = `
.ugsci-capabilities { padding:24px; color:var(--app-text); min-width:0; }
.ugsci-capability-context { display:flex; align-items:center; gap:10px; margin:20px 0; flex-wrap:wrap; }
.ugsci-capability-context label { color:var(--app-text-secondary); font-size:12px; }
.ugsci-capability-section[data-focused="true"] > :not(.ugsci-capability-focus) { display:none!important; }
.ugsci-capability-focus { max-width:760px; margin:0 auto; min-width:0; }
.ugsci-capability-detail { margin-top:16px; border:1px solid var(--app-border-subtle, var(--app-border)); border-radius:14px; padding:24px; background:var(--app-surface); }
.ugsci-capability-detail-heading { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:22px; }
.ugsci-capability-detail-heading h2 { font-size:18px; margin:0; overflow-wrap:anywhere; }
.ugsci-capability-detail-footer { display:flex; justify-content:flex-end; margin-top:22px; padding-top:16px; border-top:1px solid var(--app-border-subtle); }
.ugsci-capability-card { border-radius:12px; background:var(--app-surface); height:100%; width:100%; min-width:0; }
.ugsci-capability-card > :is(.ant-card-body,.qwenpaw-card-body) { padding:12px!important; height:100%; display:flex; flex-direction:column; gap:7px; }
.ugsci-capability-card-title { display:flex; align-items:center; gap:10px; min-width:0; }
.ugsci-capability-card-title button { padding:0; border:0; background:transparent; color:inherit; text-align:left; font:inherit; font-size:15px; font-weight:600; overflow-wrap:anywhere; cursor:pointer; }
.ugsci-capability-avatar { width:36px; height:36px; flex-shrink:0; border-radius:9px; display:grid; place-items:center; background:var(--app-fill-faint,var(--app-fill-subtle)); font-size:21px; }
.ugsci-capability-avatar img { width:36px; height:36px; object-fit:contain; border-radius:8px; }
.ugsci-capability-card-footer { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-top:auto; padding-top:4px; }
.ugsci-capability-card-copy { color:var(--app-text-secondary); font-size:12px; line-height:1.5; overflow-wrap:anywhere; }
.ugsci-capability-card-meta { display:flex; align-items:center; gap:5px; flex-wrap:wrap; color:var(--app-text-tertiary); font-size:11px; }
.ugsci-capabilities :is(.ant-tabs-nav,.qwenpaw-tabs-nav) { margin-bottom:20px; }
.ugsci-engine-tabs > :is(.ant-tabs-nav,.qwenpaw-tabs-nav) :is(.ant-tabs-tab,.qwenpaw-tabs-tab) { padding:8px 12px; border:1px solid var(--app-border-subtle); border-radius:9px; margin:0 8px 0 0; }
.ugsci-engine-tabs > :is(.ant-tabs-nav,.qwenpaw-tabs-nav) :is(.ant-tabs-tab-active,.qwenpaw-tabs-tab-active) { background:var(--app-accent-faint); border-color:var(--app-accent); }
.ugsci-engine-tabs > :is(.ant-tabs-nav,.qwenpaw-tabs-nav)::before { border:0; }
.ugsci-engine-tabs > :is(.ant-tabs-nav,.qwenpaw-tabs-nav) :is(.ant-tabs-ink-bar,.qwenpaw-tabs-ink-bar) { display:none; }
.ugsci-capability-detail-footer :is(.ant-btn-primary,.qwenpaw-btn-primary):not(:disabled) { color:var(--app-action-fg,#fff)!important; }
.ugsci-capability-advanced summary { cursor:pointer; padding:12px 0; font-weight:500; }
.ugsci-capability-card-title button:focus-visible { outline:2px solid var(--app-accent); outline-offset:3px; border-radius:4px; }
.ugsci-skill-detail { max-width:1120px; }
.ugsci-skill-definition { margin-top:24px; border-top:1px solid var(--app-border-subtle,var(--app-border)); padding-top:20px; min-width:0; }
.ugsci-skill-definition h3 { font-size:16px; margin:0 0 12px; }
.ugsci-skill-markdown { line-height:1.8; overflow-wrap:anywhere; }
.ugsci-skill-markdown pre { overflow:auto; padding:16px; background:var(--app-fill-subtle); border-radius:8px; }
.ugsci-skill-markdown :is(img,table) { max-width:100%; }
.ugsci-skill-markdown table { display:block; overflow:auto; }
.ugsci-skill-source { white-space:pre-wrap; overflow-wrap:anywhere; font:13px/1.8 var(--app-font-mono,monospace); padding:16px; background:var(--app-fill-subtle); border-radius:8px; }
@media(max-width:680px) { .ugsci-capabilities { padding:16px; } .ugsci-capability-detail { padding:16px; } }
`;
function ms({
  content: e,
  name: t,
  agentId: n,
  poolName: r
}) {
  const a = O().React, { Button: i, Spin: s, Alert: l, Tabs: o } = O().antd, [d, c] = a.useState(e || ""), [m, u] = a.useState(!1), [p, y] = a.useState(""), [g, b] = a.useState(0);
  return a.useEffect(() => {
    let x = !1;
    if (c(e || ""), y(""), u(!1), !(e || !r && (!t || !n)))
      return u(!0), ye(
        r ? `/skills/pool/${encodeURIComponent(r)}/content` : `/skills/${encodeURIComponent(t)}`,
        {
          headers: n ? { "X-Agent-Id": n } : void 0,
          bypassCache: g > 0
        }
      ).then((f) => {
        x || c(f.content || "");
      }).catch((f) => {
        x || y(f.message || "加载技能定义失败");
      }).finally(() => {
        x || u(!1);
      }), () => {
        x = !0;
      };
  }, [e, t, n, r, g]), a.createElement(
    "section",
    { className: "ugsci-skill-definition", "aria-label": "技能全文定义" },
    a.createElement("h3", null, "技能定义"),
    m ? a.createElement(s, { tip: "加载技能定义" }) : p ? a.createElement(l, {
      type: "error",
      message: p,
      action: a.createElement(
        i,
        { onClick: () => b((x) => x + 1) },
        "重试"
      )
    }) : d ? a.createElement(o, {
      items: [
        {
          key: "preview",
          label: "阅读",
          children: a.createElement(
            "article",
            { className: "ugsci-skill-markdown" },
            It(
              d.replace(
                /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,
                ""
              ),
              a
            )
          )
        },
        {
          key: "source",
          label: "SKILL.md 源文",
          children: a.createElement(
            "pre",
            { className: "ugsci-skill-source" },
            d
          )
        }
      ]
    }) : a.createElement("p", null, "暂无技能定义")
  );
}
function vn({
  open: e,
  title: t,
  children: n,
  onClose: r,
  onCancel: a,
  onOk: i,
  extra: s,
  footer: l,
  confirmLoading: o,
  okText: d = "保存",
  ...c
}) {
  const m = O().React, { Button: u } = O().antd, { ArrowLeftOutlined: p } = O().antdIcons || {}, y = m.useId(), g = m.useRef(null);
  if (m.useEffect(() => {
    var f;
    if (!e) return;
    const x = document.activeElement;
    return (f = g.current) == null || f.focus(), () => {
      x != null && x.isConnected && x.focus();
    };
  }, [e]), !e) return null;
  const b = r || a;
  return m.createElement(
    "section",
    {
      className: "ugsci-capability-focus " + (c.rootClassName || ""),
      "aria-labelledby": y,
      ref: g,
      tabIndex: -1,
      style: { outline: "none" }
    },
    m.createElement(
      u,
      {
        type: "text",
        onClick: b,
        icon: p ? m.createElement(p) : void 0
      },
      "返回列表"
    ),
    m.createElement(
      "div",
      { className: "ugsci-capability-detail" },
      m.createElement(
        "div",
        { className: "ugsci-capability-detail-heading" },
        m.createElement("h2", { id: y }, t),
        s
      ),
      n,
      l || i ? m.createElement(
        "div",
        { className: "ugsci-capability-detail-footer" },
        l || m.createElement(
          u,
          { type: "primary", loading: o, onClick: i },
          d
        )
      ) : null
    )
  );
}
function zc({
  agentId: e,
  agentName: t,
  refreshKey: n = 0,
  onNavigate: r
}) {
  const a = O().React, { useState: i, useEffect: s, useCallback: l, useRef: o, useMemo: d } = a, {
    Input: c,
    Spin: m,
    Empty: u,
    Button: p,
    Row: y,
    Col: g,
    Card: b,
    Tag: x,
    Checkbox: f,
    Modal: w,
    Typography: h,
    Switch: v,
    Descriptions: k,
    message: I
  } = O().antd, {
    ReloadOutlined: $,
    ThunderboltOutlined: _,
    SettingOutlined: B,
    CheckSquareOutlined: j,
    EyeOutlined: E,
    EyeInvisibleOutlined: T,
    DeleteOutlined: L,
    CloseOutlined: V
  } = O().antdIcons || {}, { Text: M, Paragraph: C } = h, [A, z] = i([]), [P, q] = i(""), [U, N] = i(""), Q = d(() => {
    const ee = U.trim().toLowerCase();
    return ee ? A.filter(
      (we) => [
        we.name,
        Be(we.name),
        we.description,
        ...we.tags || []
      ].some((Te) => Te == null ? void 0 : Te.toLowerCase().includes(ee))
    ) : A;
  }, [A, U]), [D, X] = i(!0), [Y, re] = i(!1), [se, K] = i(null), [pe, fe] = i(!1), [F, H] = i(/* @__PURE__ */ new Set()), [me, _e] = i(!1), Ee = o(0), oe = o(e);
  oe.current = e;
  const [Ce, ke] = i(!1), Ie = l(async () => {
    if (!e || oe.current !== e) return;
    const ee = ++Ee.current;
    X(!0);
    try {
      const we = await Xn(e);
      ee === Ee.current && oe.current === e && (z(we), q(e));
    } catch (we) {
      if (ee !== Ee.current || oe.current !== e)
        return;
      I.error(we.message || "加载技能失败"), z([]), q(e);
    } finally {
      ee === Ee.current && oe.current === e && X(!1);
    }
  }, [e]);
  s(() => (re(!1), K(null), fe(!1), H(/* @__PURE__ */ new Set()), () => {
    Ee.current++;
  }), [e]), s(() => {
    Ie();
  }, [Ie, n]);
  const xe = (ee) => {
    H((we) => {
      const Te = new Set(we);
      return Te.has(ee) ? Te.delete(ee) : Te.add(ee), Te;
    });
  }, ge = () => H(/* @__PURE__ */ new Set()), te = () => H(new Set(A.map((ee) => ee.name))), ne = () => {
    pe ? (ge(), fe(!1)) : fe(!0);
  }, J = async () => {
    const ee = Array.from(F);
    if (ee.length !== 0) {
      _e(!0);
      try {
        const { results: we } = await gl(e, ee), Te = Object.entries(we).filter(
          ([, be]) => be.success === !1
        ), W = ee.length - Te.length;
        Te.length > 0 ? I.warning(
          `批量启用完成：成功 ${W} 个，失败 ${Te.length} 个`
        ) : I.success(`成功启用 ${ee.length} 个技能`), ge(), await Ie();
      } catch (we) {
        I.error(we.message || "批量启用失败");
      } finally {
        _e(!1);
      }
    }
  }, R = async () => {
    const ee = Array.from(F);
    if (ee.length !== 0) {
      _e(!0);
      try {
        const { results: we } = await fl(e, ee), Te = Object.entries(we).filter(
          ([, be]) => be.success === !1
        ), W = ee.length - Te.length;
        Te.length > 0 ? I.warning(
          `批量停用完成：成功 ${W} 个，失败 ${Te.length} 个`
        ) : I.success(`成功停用 ${ee.length} 个技能`), ge(), await Ie();
      } catch (we) {
        I.error(we.message || "批量停用失败");
      } finally {
        _e(!1);
      }
    }
  }, ce = () => {
    const ee = Array.from(F);
    ee.length !== 0 && w.confirm({
      title: `确认删除 ${ee.length} 个技能？`,
      content: "删除后技能将从当前专家工作区移除，此操作不可撤销。技能池中的原始技能不受影响。",
      okText: "确认删除",
      cancelText: "取消",
      okButtonProps: { danger: !0 },
      onOk: async () => {
        _e(!0);
        try {
          const { results: we } = await yl(e, ee), Te = Object.entries(we).filter(
            ([, be]) => be.success === !1
          ), W = ee.length - Te.length;
          Te.length > 0 ? I.warning(
            `批量删除完成：成功 ${W} 个，失败 ${Te.length} 个`
          ) : I.success(`成功删除 ${ee.length} 个技能`), ge(), await Ie();
        } catch (we) {
          I.error(we.message || "批量删除失败");
        } finally {
          _e(!1);
        }
      }
    });
  }, he = async (ee) => {
    ke(!0);
    try {
      ee.enabled === !1 ? (await Ki(e, ee.name), I.success(`已启用技能「${Be(ee.name)}」`)) : (await Yi(e, ee.name), I.success(`已禁用技能「${Be(ee.name)}」`)), await Ie();
    } catch (we) {
      I.error(we.message || "操作失败");
    } finally {
      ke(!1);
    }
  }, Z = (ee) => {
    w.confirm({
      title: `确认删除技能「${Be(ee.name)}」？`,
      content: "删除后技能将从当前专家工作区移除，此操作不可撤销。技能池中的原始技能不受影响。",
      okText: "确认删除",
      cancelText: "取消",
      okButtonProps: { danger: !0 },
      onOk: async () => {
        ke(!0);
        try {
          await Xi(e, ee.name), oe.current === e && re(!1), I.success(`已删除技能「${Be(ee.name)}」`), await Ie();
        } catch (we) {
          I.error(we.message || "删除失败");
        } finally {
          ke(!1);
        }
      }
    });
  }, ve = Y && P === e;
  return a.createElement(
    "div",
    { className: "ugsci-capability-section", "data-focused": ve },
    a.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
          gap: 8
        }
      },
      a.createElement(c, {
        placeholder: "搜索当前专家的技能...",
        value: U,
        allowClear: !0,
        style: { maxWidth: 320 },
        onChange: (ee) => N(ee.target.value)
      }),
      a.createElement(
        M,
        { type: "secondary", style: { fontSize: 13 } },
        pe ? `已选择 ${F.size} / ${A.length} 个技能` : `共 ${A.length} 个技能`
      ),
      a.createElement(
        "div",
        {
          style: {
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap"
          }
        },
        pe ? a.createElement(
          a.Fragment,
          null,
          a.createElement(
            p,
            { size: "small", onClick: te },
            "全选"
          ),
          a.createElement(
            p,
            {
              size: "small",
              icon: V ? a.createElement(V) : void 0,
              onClick: ge
            },
            "取消选择"
          ),
          a.createElement(
            p,
            {
              size: "small",
              type: "default",
              icon: E ? a.createElement(E) : void 0,
              disabled: F.size === 0 || me,
              loading: me,
              onClick: J
            },
            "批量启用"
          ),
          a.createElement(
            p,
            {
              size: "small",
              danger: !0,
              icon: T ? a.createElement(T) : void 0,
              disabled: F.size === 0 || me,
              loading: me,
              onClick: R
            },
            "批量停用"
          ),
          a.createElement(
            p,
            {
              size: "small",
              danger: !0,
              icon: L ? a.createElement(L) : void 0,
              disabled: F.size === 0 || me,
              loading: me,
              onClick: ce
            },
            `删除 (${F.size})`
          ),
          a.createElement(
            p,
            {
              size: "small",
              type: "primary",
              onClick: ne
            },
            "退出批量"
          )
        ) : a.createElement(
          a.Fragment,
          null,
          a.createElement(
            p,
            {
              size: "small",
              icon: j ? a.createElement(j) : void 0,
              onClick: ne,
              disabled: Q.length === 0
            },
            "批量管理"
          ),
          a.createElement(
            p,
            {
              icon: $ ? a.createElement($) : void 0,
              onClick: () => {
                Rt(), Ie();
              }
            },
            "刷新"
          )
        )
      )
    ),
    D || P !== e ? a.createElement(
      "div",
      { style: { textAlign: "center", padding: 60 } },
      a.createElement(m, { size: "large" })
    ) : A.length === 0 ? a.createElement(u, {
      description: U ? "未找到匹配的技能" : "当前智能体未加载任何技能"
    }) : a.createElement(
      y,
      { gutter: [12, 12] },
      ...Q.map(
        (ee) => a.createElement(
          g,
          { key: ee.name, xs: 24, sm: 12, md: 12, lg: 8, xxl: 6 },
          a.createElement(
            b,
            { size: "small", className: "ugsci-capability-card" },
            a.createElement(
              "div",
              { className: "ugsci-capability-card-title" },
              a.createElement(
                "span",
                {
                  className: "ugsci-capability-avatar",
                  "aria-hidden": !0
                },
                ee.emoji || "⚡"
              ),
              a.createElement(
                "button",
                {
                  type: "button",
                  onClick: () => {
                    K(ee), re(!0);
                  }
                },
                Be(ee.name)
              ),
              pe ? a.createElement(f, {
                "aria-label": `选择 ${Be(ee.name)}`,
                checked: F.has(ee.name),
                onChange: () => xe(ee.name)
              }) : null
            ),
            a.createElement(
              C,
              {
                className: "ugsci-capability-card-copy",
                ellipsis: { rows: 2 },
                style: { margin: 0 }
              },
              ee.description || "暂无描述"
            ),
            a.createElement(
              "div",
              { className: "ugsci-capability-card-meta" },
              ee.version_text ? a.createElement(x, null, `v${ee.version_text}`) : null,
              ...(ee.tags || []).slice(0, 3).map((we) => a.createElement(x, { key: we }, we))
            ),
            pe ? null : a.createElement(
              "div",
              { className: "ugsci-capability-card-footer" },
              a.createElement(
                p,
                {
                  size: "small",
                  onClick: () => {
                    K(ee), re(!0);
                  },
                  "aria-label": `配置 ${Be(ee.name)}`
                },
                "配置"
              ),
              a.createElement(
                "span",
                {
                  style: {
                    display: "flex",
                    gap: 8,
                    alignItems: "center"
                  }
                },
                a.createElement(
                  M,
                  { type: "secondary", style: { fontSize: 12 } },
                  ee.enabled === !1 ? "已禁用" : "已启用"
                ),
                a.createElement(v, {
                  size: "small",
                  checked: ee.enabled !== !1,
                  loading: Ce,
                  "aria-label": `${ee.enabled === !1 ? "启用" : "禁用"} ${Be(ee.name)}`,
                  onChange: () => he(ee)
                })
              )
            )
          )
        )
      )
    ),
    // Skill detail drawer
    se ? a.createElement(
      vn,
      {
        title: a.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 8 } },
          a.createElement(
            "span",
            { style: { fontSize: 18 } },
            se.emoji || "⚡"
          ),
          a.createElement(
            "span",
            null,
            Be(se.name)
          )
        ),
        open: ve,
        onClose: () => re(!1),
        width: 520,
        rootClassName: "ugsci-skill-detail",
        footer: a.createElement(
          p,
          {
            danger: !0,
            disabled: Ce,
            onClick: () => Z(se)
          },
          "删除技能"
        ),
        extra: a.createElement(
          p,
          {
            type: "primary",
            size: "small",
            icon: B ? a.createElement(B) : void 0,
            onClick: () => r("/skills")
          },
          "管理技能"
        )
      },
      a.createElement(
        k,
        {
          column: 1,
          bordered: !0,
          size: "small",
          labelStyle: { width: 96, whiteSpace: "nowrap" }
        },
        a.createElement(
          k.Item,
          { label: "技能名称" },
          Be(se.name)
        ),
        a.createElement(
          k.Item,
          { label: "描述" },
          se.description || "-"
        ),
        se.version_text ? a.createElement(
          k.Item,
          { label: "版本" },
          se.version_text
        ) : null,
        a.createElement(
          k.Item,
          { label: "来源" },
          se.source || "-"
        ),
        a.createElement(
          k.Item,
          { label: "状态" },
          se.enabled === !1 ? "已禁用" : "已启用"
        ),
        se.installed_from ? a.createElement(
          k.Item,
          { label: "安装来源" },
          se.installed_from
        ) : null
      ),
      // Tags
      se.tags && se.tags.length > 0 ? a.createElement(
        "div",
        { style: { marginTop: 16 } },
        a.createElement(
          M,
          {
            strong: !0,
            style: { display: "block", marginBottom: 8 }
          },
          "标签"
        ),
        a.createElement(
          "div",
          { style: { display: "flex", flexWrap: "wrap", gap: 4 } },
          ...se.tags.map(
            (ee, we) => a.createElement(x, { key: we, color: "blue" }, ee)
          )
        )
      ) : null,
      a.createElement(ms, {
        key: `${e}:${se.name}`,
        agentId: e,
        name: se.name,
        content: se.content
      })
    ) : null
  );
}
function Ac({
  poolSkills: e,
  workspaceSkills: t,
  agents: n,
  loading: r,
  onReload: a,
  onSkillInstalled: i,
  agentId: s,
  agentName: l
}) {
  var ce, he;
  const o = O().React, { useState: d, useMemo: c, useCallback: m, useEffect: u, useRef: p } = o, {
    Spin: y,
    Empty: g,
    Input: b,
    Button: x,
    Row: f,
    Col: w,
    Card: h,
    Tag: v,
    Typography: k,
    Descriptions: I,
    List: $,
    Modal: _,
    message: B
  } = O().antd, {
    ReloadOutlined: j,
    SearchOutlined: E,
    DownloadOutlined: T,
    ThunderboltOutlined: L,
    DeleteOutlined: V,
    PlusOutlined: M
  } = O().antdIcons || {}, { Text: C, Paragraph: A } = k, [z, P] = d(""), [q, U] = d(!1), [N, Q] = d(null), [D, X] = d([]), [Y, re] = d(!1), [se, K] = d(24), pe = p(0), [fe, F] = d(!1), H = p(0), me = p(null), _e = c(
    () => {
      var Z;
      return new Set(
        ((Z = t.find((ve) => ve.agent_id === s)) == null ? void 0 : Z.skill_names) || []
      );
    },
    [t, s]
  ), Ee = c(() => {
    if (!z.trim()) return e;
    const Z = z.toLowerCase();
    return e.filter(
      (ve) => {
        var ee, we;
        return ve.name.toLowerCase().includes(Z) || Be(ve.name).toLowerCase().includes(Z) || ((ee = ve.description) == null ? void 0 : ee.toLowerCase().includes(Z)) || ((we = ve.tags) == null ? void 0 : we.some((Te) => Te.toLowerCase().includes(Z)));
      }
    );
  }, [e, z]), oe = c(
    () => Ee.slice(0, se),
    [Ee, se]
  );
  u(() => {
    if (oe.length >= Ee.length) return;
    const Z = me.current;
    if (!Z) return;
    const ve = () => {
      K(
        (we) => Math.min(we + 24, Ee.length)
      );
    };
    if (typeof IntersectionObserver < "u") {
      const we = new IntersectionObserver(
        (Te) => {
          Te.some((W) => W.isIntersecting) && ve();
        },
        { rootMargin: "240px 0px" }
      );
      return we.observe(Z), () => we.disconnect();
    }
    const ee = () => {
      Z.getBoundingClientRect().top <= window.innerHeight + 240 && ve();
    };
    return window.addEventListener("scroll", ee, { passive: !0 }), ee(), () => window.removeEventListener("scroll", ee);
  }, [Ee.length, oe.length]);
  const Ce = m((Z) => {
    P(Z), K(24);
  }, []), ke = m(() => {
    const Z = H.current;
    requestAnimationFrame(() => {
      window.scrollTo({ top: Z, behavior: "auto" }), document.scrollingElement && (document.scrollingElement.scrollTop = Z);
    });
  }, []), Ie = m(async () => {
    var Z;
    H.current = ((Z = document.scrollingElement) == null ? void 0 : Z.scrollTop) ?? window.scrollY ?? 0;
    try {
      await a();
    } finally {
      ke();
    }
  }, [a, ke]), xe = m(
    (Z) => {
      const ve = [];
      for (const ee of t)
        if (ee.skill_names.includes(Z)) {
          const we = n.find((Te) => Te.id === ee.agent_id);
          ve.push((we == null ? void 0 : we.name) || ee.agent_name || ee.agent_id);
        }
      return ve;
    },
    [t, n]
  ), ge = m(
    async (Z) => {
      const ve = ++pe.current;
      if (Q(Z), re(!1), X(xe(Z.name)), U(!0), !Z.content) {
        re(!0);
        try {
          const ee = await sl(Z.name);
          ve === pe.current && Q({ ...Z, content: ee });
        } catch {
        } finally {
          ve === pe.current && re(!1);
        }
      }
    },
    [xe]
  );
  u(() => {
    N && X(xe(N.name));
  }, [N, xe, t]);
  const te = async (Z) => {
    F(!0);
    try {
      await Qi(s, Z.name), B.success(
        `已将技能「${Be(
          Z.name
        )}」加载到当前专家「${l}」`
      ), i(Z);
    } catch (ve) {
      B.error(ve.message || "加载技能失败");
    } finally {
      F(!1);
    }
  }, ne = (Z) => {
    if (Z.protected) {
      B.warning("内置技能不可删除");
      return;
    }
    _.confirm({
      title: `确认从技能池删除「${Be(Z.name)}」？`,
      content: "删除后所有已安装此技能的专家将不受影响，但技能池中将不再包含此技能。此操作不可撤销。",
      okText: "确认删除",
      cancelText: "取消",
      okButtonProps: { danger: !0 },
      onOk: async () => {
        F(!0);
        try {
          await vl(Z.name), B.success(`已从技能池删除「${Be(Z.name)}」`), await Ie();
        } catch (ve) {
          B.error(ve.message || "删除失败");
        } finally {
          F(!1);
        }
      }
    });
  }, J = (he = (ce = O()).useNavigate) == null ? void 0 : he.call(ce), R = (Z) => {
    if (J) return J(Z);
    window.history.pushState({}, "", Z), window.dispatchEvent(new PopStateEvent("popstate"));
  };
  return o.createElement(
    "div",
    { className: "ugsci-capability-section", "data-focused": q },
    o.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16
        }
      },
      o.createElement(b, {
        placeholder: "搜索技能名称、描述或标签...",
        prefix: E ? o.createElement(E) : void 0,
        value: z,
        onChange: (Z) => Ce(Z.target.value),
        allowClear: !0,
        style: { maxWidth: 400 }
      }),
      o.createElement(
        "div",
        { style: { display: "flex", gap: 8 } },
        o.createElement(
          x,
          {
            icon: j ? o.createElement(j) : void 0,
            onClick: Ie,
            loading: r,
            size: "small"
          },
          "刷新"
        ),
        o.createElement(
          x,
          {
            type: "primary",
            icon: T ? o.createElement(T) : void 0,
            onClick: () => R("/skill-pool"),
            size: "small",
            style: et
          },
          "管理技能池"
        )
      )
    ),
    r ? o.createElement(
      "div",
      { style: { textAlign: "center", padding: 60 } },
      o.createElement(y, { size: "large" })
    ) : Ee.length === 0 ? o.createElement(g, {
      description: z ? "未找到匹配的技能" : "技能池为空"
    }) : o.createElement(
      o.Fragment,
      null,
      o.createElement(
        f,
        { gutter: [12, 12] },
        ...oe.map(
          (Z) => o.createElement(
            w,
            { key: Z.name, xs: 24, sm: 12, md: 12, lg: 8, xxl: 6 },
            o.createElement(
              h,
              {
                hoverable: !0,
                size: "small",
                className: "ugsci-capability-card",
                style: { cursor: "pointer", height: "100%" },
                onClick: () => ge(Z)
              },
              o.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 0
                  }
                },
                Z.emoji ? o.createElement(
                  "span",
                  { className: "ugsci-capability-avatar" },
                  Z.emoji
                ) : o.createElement(
                  "span",
                  { className: "ugsci-capability-avatar" },
                  "⚡"
                ),
                o.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: (ve) => {
                      ve.stopPropagation(), ge(Z);
                    },
                    style: {
                      fontSize: 15,
                      border: 0,
                      padding: 0,
                      background: "transparent",
                      color: "inherit",
                      textAlign: "left",
                      fontWeight: 600,
                      cursor: "pointer",
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap"
                    }
                  },
                  Be(Z.name)
                ),
                Z.protected ? o.createElement(
                  v,
                  { color: "gold", style: { fontSize: 10 } },
                  "内置"
                ) : null
              ),
              Z.description ? o.createElement(
                A,
                {
                  type: "secondary",
                  style: { fontSize: 12, margin: 0, lineHeight: 1.5 },
                  ellipsis: { rows: 2 }
                },
                Z.description
              ) : null,
              o.createElement(
                "div",
                {
                  style: {
                    marginTop: 8,
                    display: "flex",
                    gap: 4,
                    flexWrap: "wrap"
                  }
                },
                Z.version_text ? o.createElement(
                  v,
                  { style: { fontSize: 10 } },
                  `v${Z.version_text}`
                ) : null,
                ...(Z.tags || []).slice(0, 3).map(
                  (ve, ee) => o.createElement(
                    v,
                    { key: ee, color: "cyan", style: { fontSize: 10 } },
                    ve
                  )
                )
              ),
              // Actions stay available for keyboard and touch use.
              o.createElement(
                "div",
                {
                  style: {
                    marginTop: "auto",
                    paddingTop: 4,
                    display: "flex",
                    gap: 8,
                    justifyContent: "flex-end"
                  }
                },
                o.createElement(
                  x,
                  {
                    size: "small",
                    type: "primary",
                    icon: M ? o.createElement(M) : void 0,
                    disabled: fe || _e.has(Z.name),
                    onClick: (ve) => {
                      ve.stopPropagation(), te(Z);
                    }
                  },
                  _e.has(Z.name) ? "已加载" : "添加到当前专家"
                ),
                o.createElement(
                  x,
                  {
                    size: "small",
                    danger: !0,
                    icon: V ? o.createElement(V) : void 0,
                    disabled: fe || Z.protected,
                    onClick: (ve) => {
                      ve.stopPropagation(), ne(Z);
                    }
                  },
                  "删除"
                )
              )
            )
          )
        ),
        // Infinite-scroll sentinel
        oe.length < Ee.length ? o.createElement(
          "div",
          {
            ref: me,
            style: {
              minHeight: 40,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginTop: 16
            }
          },
          o.createElement(
            C,
            { type: "secondary", style: { fontSize: 12 } },
            `继续下滑自动加载 · 还剩 ${Ee.length - oe.length} 个`
          )
        ) : null
      )
    ),
    // Skill detail drawer
    N ? o.createElement(
      vn,
      {
        title: o.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 8 } },
          o.createElement(
            "span",
            { style: { fontSize: 18 } },
            N.emoji || "⚡"
          ),
          o.createElement(
            "span",
            null,
            Be(N.name)
          )
        ),
        open: q,
        onClose: () => {
          pe.current++, U(!1);
        },
        width: 520,
        rootClassName: "ugsci-skill-detail",
        extra: o.createElement(
          x,
          {
            type: "primary",
            size: "small",
            icon: L ? o.createElement(L) : void 0,
            onClick: () => R("/skills")
          },
          "管理技能"
        )
      },
      o.createElement(
        I,
        {
          column: 1,
          bordered: !0,
          size: "small",
          labelStyle: { width: 96, whiteSpace: "nowrap" }
        },
        o.createElement(
          I.Item,
          { label: "技能名称" },
          Be(N.name)
        ),
        o.createElement(
          I.Item,
          { label: "描述" },
          N.description || "-"
        ),
        N.version_text ? o.createElement(
          I.Item,
          { label: "版本" },
          N.version_text
        ) : null,
        o.createElement(
          I.Item,
          { label: "来源" },
          N.source || "-"
        ),
        o.createElement(
          I.Item,
          { label: "受保护" },
          N.protected ? "是（内置）" : "否"
        ),
        N.sync_status ? o.createElement(
          I.Item,
          { label: "同步状态" },
          N.sync_status
        ) : null,
        N.installed_from ? o.createElement(
          I.Item,
          { label: "安装来源" },
          N.installed_from
        ) : null
      ),
      // Tags
      N.tags && N.tags.length > 0 ? o.createElement(
        "div",
        { style: { marginTop: 16 } },
        o.createElement(
          C,
          {
            strong: !0,
            style: { display: "block", marginBottom: 8 }
          },
          "标签"
        ),
        o.createElement(
          "div",
          { style: { display: "flex", flexWrap: "wrap", gap: 4 } },
          ...N.tags.map(
            (Z, ve) => o.createElement(v, { key: ve, color: "cyan" }, Z)
          )
        )
      ) : null,
      // Installed agents
      o.createElement(
        "div",
        { style: { marginTop: 16 } },
        o.createElement(
          C,
          { strong: !0, style: { display: "block", marginBottom: 8 } },
          `已安装此技能的专家 (${D.length})`
        ),
        D.length > 0 ? o.createElement($, {
          size: "small",
          dataSource: D,
          renderItem: (Z) => o.createElement(
            $.Item,
            null,
            o.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 6
                }
              },
              o.createElement(it, {
                name: Z,
                size: 20
              }),
              o.createElement(
                C,
                { style: { fontSize: 13 } },
                Z
              )
            )
          )
        }) : o.createElement(
          C,
          { type: "secondary", style: { fontSize: 12 } },
          "暂无专家安装此技能"
        )
      ),
      Y ? o.createElement(y, { tip: "加载技能定义" }) : o.createElement(ms, {
        content: N.content,
        poolName: N.name
      })
    ) : null
  );
}
function $c({
  embedded: e = !1
} = {}) {
  var C;
  const t = O().React, { useState: n, useEffect: r, useCallback: a, useMemo: i } = t, { Tabs: s, message: l } = O().antd, { ThunderboltOutlined: o, AppstoreOutlined: d } = O().antdIcons || {}, c = O(), m = c.useSelectedAgent, u = m ? m() : null, p = (u == null ? void 0 : u.id) || "default";
  r(() => {
    Jn();
  }, [p]);
  const [y, g] = n([]), [b, x] = n([]), [f, w] = n([]), [h, v] = n(!0), [k, I] = n("agent-skills"), [$, _] = n(0), B = a(async () => {
    v(!0);
    try {
      const [A, z, P] = await Promise.all([
        Jr(!0),
        _n(),
        ol()
      ]);
      x(A), g(z), w(P);
    } catch (A) {
      l.error(A.message || "加载技能列表失败"), x([]);
    } finally {
      v(!1);
    }
  }, []);
  r(() => {
    B();
  }, [B]);
  const j = i(() => {
    const A = y.find((z) => z.id === p);
    return Fr((A == null ? void 0 : A.name) || p);
  }, [y, p]), E = a(
    (A) => {
      w(
        (z) => z.some((P) => P.agent_id === p) ? z.map((P) => P.agent_id !== p || P.skill_names.includes(A.name) ? P : {
          ...P,
          skill_names: [...P.skill_names, A.name]
        }) : [
          ...z,
          {
            agent_id: p,
            agent_name: j,
            skill_names: [A.name]
          }
        ]
      ), _((z) => z + 1);
    },
    [p, j]
  ), T = (C = c.useNavigate) == null ? void 0 : C.call(c), L = (A) => {
    if (T) return T(A);
    window.history.pushState({}, "", A), window.dispatchEvent(new PopStateEvent("popstate"));
  }, V = [
    {
      key: "agent-skills",
      label: t.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        o ? t.createElement(o, {
          style: { fontSize: 14 }
        }) : null,
        "当前专家"
      ),
      children: t.createElement(zc, {
        agentId: p,
        agentName: j,
        refreshKey: $,
        onNavigate: L
      })
    },
    {
      key: "skill-pool",
      label: t.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        d ? t.createElement(d, { style: { fontSize: 14 } }) : null,
        "技能库"
      ),
      children: t.createElement(Ac, {
        poolSkills: b,
        workspaceSkills: f,
        agents: y,
        loading: h,
        onReload: B,
        onSkillInstalled: E,
        agentId: p,
        agentName: j
      })
    }
  ], M = t.createElement(s, {
    items: V,
    activeKey: k,
    onChange: (A) => I(A)
  });
  return e ? M : t.createElement(
    "div",
    { style: { padding: 24 } },
    t.createElement(Yn, {
      title: "技能",
      subtitle: `技能池共 ${b.length} 个技能 · 当前智能体：${j}`
    }),
    M
  );
}
const Tr = {
  reservoir_simulation: "油藏数值模拟",
  geological_modeling: "地质建模",
  well_log_analysis: "测井分析",
  production_engineering: "采油工程",
  post_processing: "后处理与可视化",
  multiphysics: "多物理场仿真"
}, ps = {
  reservoir_simulation: "🛢️",
  geological_modeling: "🏔️",
  well_log_analysis: "📡",
  production_engineering: "⚙️",
  post_processing: "📊",
  multiphysics: "🔬"
}, gs = /* @__PURE__ */ new Set([
  "cmg",
  "comsol",
  "tnavigator",
  "eclipse",
  "intersect",
  "visage"
]);
function fs(e) {
  return Gi(`/ugsci/engines/icon/${encodeURIComponent(e)}`);
}
async function Rc() {
  return ye("/ugsci/engines/list");
}
async function Pc(e) {
  return ye("/ugsci/engines/", {
    method: "POST",
    body: JSON.stringify(e)
  });
}
async function Lc(e, t) {
  return ye(
    `/ugsci/engines/${encodeURIComponent(e)}`,
    {
      method: "PUT",
      body: JSON.stringify(t)
    }
  );
}
async function Oc(e) {
  return ye(
    `/ugsci/engines/${encodeURIComponent(e)}`,
    { method: "DELETE" }
  );
}
async function Nc() {
  return ye("/ugsci/engines/detect/refresh", {
    method: "POST"
  });
}
function Bc({
  engine: e,
  onClick: t,
  onConfigure: n
}) {
  const r = O().React, { Card: a, Tag: i, Typography: s, Button: l } = O().antd, o = e.status === "detected" ? ["success", "已检测"] : e.status === "configured" ? ["processing", "已配置"] : e.status === "error" ? ["error", "检测异常"] : e.executable_path ? ["warning", "路径无效"] : ["default", "待配置"];
  return r.createElement(
    a,
    {
      size: "small",
      className: "ugsci-capability-card",
      style: { width: "100%", height: "100%" }
    },
    r.createElement(
      "div",
      { className: "ugsci-capability-card-title" },
      r.createElement(
        "span",
        { className: "ugsci-capability-avatar" },
        gs.has(e.id) ? r.createElement("img", {
          src: fs(e.id),
          alt: e.name
        }) : ps[e.category] || "📦"
      ),
      r.createElement("button", { type: "button", onClick: t }, e.name)
    ),
    r.createElement(
      "div",
      { className: "ugsci-capability-card-meta" },
      [e.vendor, e.version ? `v${e.version}` : ""].filter(Boolean).join(" · ")
    ),
    r.createElement(
      s.Paragraph,
      {
        className: "ugsci-capability-card-copy",
        ellipsis: { rows: 2 },
        style: { margin: 0 }
      },
      e.description || "暂无描述"
    ),
    r.createElement(
      "div",
      null,
      e.category ? r.createElement(
        i,
        null,
        Tr[e.category] || e.category
      ) : null,
      ...(e.modules || []).map(
        (d) => r.createElement(i, { key: d }, d)
      )
    ),
    r.createElement(
      "div",
      { className: "ugsci-capability-card-footer" },
      r.createElement(
        l,
        {
          size: "small",
          onClick: n,
          "aria-label": `配置 ${e.name}`
        },
        "配置"
      ),
      r.createElement(
        i,
        { color: o[0], style: { margin: 0 } },
        o[1]
      )
    )
  );
}
function jc() {
  const e = O().React, { useState: t, useEffect: n, useCallback: r, useMemo: a } = e, {
    Spin: i,
    Empty: s,
    Button: l,
    message: o,
    Row: d,
    Col: c,
    Descriptions: m,
    Tag: u,
    Typography: p,
    Input: y,
    Select: g,
    Popconfirm: b,
    Space: x
  } = O().antd, {
    ReloadOutlined: f,
    SearchOutlined: w,
    PlusOutlined: h,
    EditOutlined: v,
    DeleteOutlined: k,
    CopyOutlined: I,
    ExperimentOutlined: $
  } = O().antdIcons || {}, { Text: _, Paragraph: B } = p, [j, E] = t([]), [T, L] = t(!0), [V, M] = t(""), [C, A] = t(!1), [z, P] = t(null), [q, U] = t(!1), [N, Q] = t(null), [D, X] = t({}), [Y, re] = t(!1), se = r(async () => {
    L(!0);
    try {
      const oe = await Rc();
      E(oe.engines || []);
    } catch (oe) {
      o.error(oe.message || "加载引擎列表失败"), E([]);
    } finally {
      L(!1);
    }
  }, []);
  n(() => {
    se();
  }, [se]);
  const K = a(() => {
    if (!V.trim()) return j;
    const oe = V.toLowerCase();
    return j.filter(
      (Ce) => {
        var ke;
        return Ce.name.toLowerCase().includes(oe) || Ce.vendor.toLowerCase().includes(oe) || Ce.category.toLowerCase().includes(oe) || ((ke = Ce.description) == null ? void 0 : ke.toLowerCase().includes(oe));
      }
    );
  }, [j, V]), pe = r((oe) => {
    navigator.clipboard.writeText(oe).then(() => o.success("路径已复制")).catch(() => o.error("复制失败"));
  }, []), fe = r(() => {
    Q(null), X({
      name: "",
      vendor: "",
      version: "",
      executable_path: "",
      category: "",
      description: "",
      invocation_hint: ""
    }), U(!0);
  }, []), F = r((oe) => {
    Q(oe), X({ ...oe }), U(!0), A(!1);
  }, []), H = r(async () => {
    var oe;
    if (!((oe = D.name) != null && oe.trim())) {
      o.warning("请输入引擎名称");
      return;
    }
    re(!0);
    try {
      N ? (await Lc(N.id, D), o.success("引擎已更新")) : (await Pc(D), o.success("引擎已添加")), U(!1), se();
    } catch (Ce) {
      o.error(Ce.message || "保存失败");
    } finally {
      re(!1);
    }
  }, [D, N, se]), me = r(
    async (oe) => {
      try {
        await Oc(oe), o.success("引擎已删除"), A(!1), se();
      } catch (Ce) {
        o.error(Ce.message || "删除失败");
      }
    },
    [se]
  ), _e = r(async () => {
    L(!0);
    try {
      const oe = await Nc();
      E(oe.engines || []), o.success("自动检测完成");
    } catch (oe) {
      o.error(oe.message || "检测失败");
    } finally {
      L(!1);
    }
  }, []), Ee = r(
    (oe, Ce, ke) => {
      const Ie = D[Ce] || "";
      return e.createElement(
        "div",
        { style: { marginBottom: 12 } },
        e.createElement(
          "label",
          {
            htmlFor: `engine-${Ce}`,
            style: { fontSize: 13, display: "block", marginBottom: 4 }
          },
          oe
        ),
        ke != null && ke.select ? e.createElement(g, {
          id: `engine-${Ce}`,
          value: Ie || void 0,
          onChange: (xe) => X((ge) => ({ ...ge, [Ce]: xe })),
          style: { width: "100%" },
          options: ke.select.options,
          allowClear: !0,
          placeholder: `选择${oe}`
        }) : ke != null && ke.textarea ? e.createElement(y.TextArea, {
          id: `engine-${Ce}`,
          value: Ie,
          onChange: (xe) => X((ge) => ({
            ...ge,
            [Ce]: xe.target.value
          })),
          rows: 3,
          placeholder: `输入${oe}`
        }) : e.createElement(y, {
          id: `engine-${Ce}`,
          value: Ie,
          onChange: (xe) => X((ge) => ({
            ...ge,
            [Ce]: xe.target.value
          })),
          placeholder: `输入${oe}`
        })
      );
    },
    [D]
  );
  return e.createElement(
    "div",
    {
      className: "ugsci-capability-section",
      "data-focused": C || q
    },
    // Action bar
    e.createElement(
      "div",
      {
        style: {
          marginBottom: 16,
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap"
        }
      },
      e.createElement(y, {
        placeholder: "搜索引擎名称、厂商...",
        prefix: w ? e.createElement(w) : void 0,
        value: V,
        onChange: (oe) => M(oe.target.value),
        allowClear: !0,
        style: { maxWidth: 280 }
      }),
      e.createElement(
        l,
        {
          icon: f ? e.createElement(f) : void 0,
          onClick: _e,
          loading: T
        },
        "自动检测"
      ),
      e.createElement(
        l,
        {
          type: "primary",
          icon: h ? e.createElement(h) : void 0,
          onClick: fe,
          style: et
        },
        "添加引擎"
      )
    ),
    // Content
    T ? e.createElement(
      "div",
      { style: { textAlign: "center", padding: 60 } },
      e.createElement(i, {
        size: "large",
        tip: "正在加载引擎..."
      })
    ) : K.length === 0 ? e.createElement(s, {
      description: V ? "无匹配引擎" : "暂无引擎，点击「添加引擎」开始"
    }) : e.createElement(
      d,
      { gutter: [12, 12], align: "stretch" },
      ...K.map(
        (oe) => e.createElement(
          c,
          {
            key: oe.id,
            xs: 24,
            sm: 12,
            md: 12,
            lg: 8,
            xxl: 6,
            style: { display: "flex" }
          },
          e.createElement(Bc, {
            engine: oe,
            onConfigure: () => F(oe),
            onClick: () => {
              P(oe), A(!0);
            }
          })
        )
      )
    ),
    // Detail drawer
    z ? e.createElement(
      vn,
      {
        title: e.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 8 } },
          e.createElement(
            "span",
            { style: { display: "flex", alignItems: "center" } },
            gs.has(z.id) ? e.createElement("img", {
              src: fs(z.id),
              alt: z.name,
              style: { width: 20, height: 20, objectFit: "contain" }
            }) : e.createElement(
              "span",
              { style: { fontSize: 18 } },
              ps[z.category] || "📦"
            )
          ),
          e.createElement("span", null, z.name)
        ),
        open: C,
        onClose: () => A(!1),
        width: 520,
        extra: e.createElement(
          x,
          null,
          e.createElement(
            l,
            {
              size: "small",
              icon: v ? e.createElement(v) : void 0,
              onClick: () => F(z)
            },
            "编辑"
          ),
          z.is_default ? null : e.createElement(
            b,
            {
              title: "确认删除此引擎？",
              description: z.name,
              onConfirm: () => me(z.id),
              okText: "删除",
              cancelText: "取消",
              okButtonProps: { danger: !0 }
            },
            e.createElement(
              l,
              {
                size: "small",
                danger: !0,
                icon: k ? e.createElement(k) : void 0
              },
              "删除"
            )
          )
        )
      },
      e.createElement(
        m,
        { column: 1, bordered: !0, size: "small" },
        e.createElement(
          m.Item,
          { label: "引擎名称" },
          z.name
        ),
        e.createElement(
          m.Item,
          { label: "厂商" },
          z.vendor || "—"
        ),
        e.createElement(
          m.Item,
          { label: "分类" },
          z.category ? Tr[z.category] || z.category : "—"
        ),
        e.createElement(
          m.Item,
          { label: "状态" },
          e.createElement(
            u,
            {
              color: z.status === "detected" ? "success" : z.status === "not_found" ? "error" : "default"
            },
            z.status === "detected" ? "✅ 已检测" : z.status === "not_found" ? "❌ 路径无效" : "🔧 待配置"
          )
        ),
        e.createElement(
          m.Item,
          { label: "版本" },
          z.version || "—"
        ),
        z.executable_path ? e.createElement(
          m.Item,
          { label: "可执行文件" },
          e.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 8
              }
            },
            e.createElement(
              "code",
              {
                style: {
                  fontSize: 12,
                  wordBreak: "break-all"
                }
              },
              z.executable_path
            ),
            e.createElement(l, {
              size: "small",
              type: "text",
              icon: I ? e.createElement(I) : void 0,
              onClick: () => pe(z.executable_path)
            })
          )
        ) : null,
        z.install_dir ? e.createElement(
          m.Item,
          { label: "安装目录" },
          e.createElement(
            "code",
            { style: { fontSize: 12, wordBreak: "break-all" } },
            z.install_dir
          )
        ) : null,
        // Display detected modules with paths
        z.modules && z.modules.length > 0 ? e.createElement(
          m.Item,
          { label: "已检测模块" },
          e.createElement(
            "div",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: 4
              }
            },
            ...z.modules.map(
              (oe) => e.createElement(
                "div",
                {
                  key: oe,
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8
                  }
                },
                e.createElement(
                  u,
                  { color: "cyan", style: { fontSize: 11 } },
                  oe
                ),
                z.module_paths && z.module_paths[oe] ? e.createElement(
                  "code",
                  {
                    style: { fontSize: 11, wordBreak: "break-all" }
                  },
                  z.module_paths[oe]
                ) : null
              )
            )
          )
        ) : null,
        z.license_server ? e.createElement(
          m.Item,
          { label: "许可证服务器" },
          z.license_server
        ) : null,
        e.createElement(
          m.Item,
          { label: "描述" },
          z.description || "—"
        )
      ),
      // Invocation hint
      z.invocation_hint ? e.createElement(
        "div",
        {
          style: {
            marginTop: 16,
            padding: 12,
            background: "var(--app-fill, #f5f5f5)",
            borderRadius: 8
          }
        },
        e.createElement(
          _,
          { strong: !0, style: { fontSize: 13 } },
          "💡 调用方式"
        ),
        e.createElement(
          "div",
          { style: { marginTop: 8, fontSize: 13, lineHeight: 1.6 } },
          z.invocation_hint
        )
      ) : null,
      // Type badge
      e.createElement(
        "div",
        { style: { marginTop: 12 } },
        z.is_default ? e.createElement(u, { color: "blue" }, "默认引擎") : z.is_custom ? e.createElement(u, { color: "purple" }, "自定义引擎") : null
      )
    ) : null,
    // Add/Edit configuration
    e.createElement(
      vn,
      {
        title: N ? `配置 ${N.name}` : "添加引擎",
        open: q,
        onOk: H,
        onCancel: () => U(!1),
        okText: N ? "保存" : "添加",
        cancelText: "取消",
        confirmLoading: Y,
        width: 560
      },
      e.createElement(
        "div",
        null,
        Ee("引擎名称 *", "name"),
        Ee("可执行文件路径", "executable_path"),
        Ee("安装目录", "install_dir"),
        Ee("许可证服务器", "license_server"),
        e.createElement(
          "details",
          { className: "ugsci-capability-advanced" },
          e.createElement("summary", null, "更多设置"),
          Ee("厂商", "vendor"),
          Ee("版本", "version"),
          Ee("分类", "category", {
            select: {
              options: Object.entries(Tr).map(
                ([oe, Ce]) => ({
                  label: Ce,
                  value: oe
                })
              )
            }
          }),
          Ee("描述", "description", { textarea: !0 }),
          Ee("调用方式提示", "invocation_hint", { textarea: !0 })
        )
      )
    )
  );
}
async function Hc(e = !1) {
  const t = await ye(
    "/ugsci/domain-engines/list",
    e ? { bypassCache: !0 } : void 0
  );
  return (t == null ? void 0 : t.engines) || [];
}
function Uc(e = !1) {
  return ye(
    "/ugsci/domain-engines/neqsim/runtime",
    e ? { bypassCache: !0 } : void 0
  );
}
async function Mr(e) {
  if (e === "neqsim") {
    const t = await Uc(!0);
    return {
      engine_id: e,
      installable: t.installable && !t.ready,
      packages: [
        `Java ${t.java_version}`,
        `NeqSim ${t.neqsim_version}`
      ],
      state: t.ready ? "ready" : t.installable ? "missing" : "blocked",
      message: "下载后自动验证并加载计算工具，无需手动配置 Java。",
      active_task: t.active_task || null
    };
  }
  return ye(
    `/ugsci/domain-engines/${encodeURIComponent(e)}/runtime`,
    { bypassCache: !0 }
  );
}
async function Dc(e) {
  return { ...await ye(
    `/ugsci/domain-engines/${encodeURIComponent(e)}/install`,
    { method: "POST" }
  ), engine_id: e };
}
async function qc(e, t) {
  const n = await ye(
    t === "neqsim" ? `/ugsci/domain-engines/neqsim/install/${encodeURIComponent(e)}` : `/ugsci/domain-engines/install-tasks/${encodeURIComponent(e)}`,
    { bypassCache: !0 }
  );
  return { ...n, engine_id: t || n.engine_id };
}
async function Fc(e, t = !1) {
  const n = await ye("/tools", {
    headers: { "X-Agent-Id": e },
    ...t ? { bypassCache: !0 } : {}
  }) || [];
  return new Map(n.map((r) => [r.name, r]));
}
async function Vc(e, t = !1) {
  const n = /* @__PURE__ */ new Map(), r = {
    headers: { "X-Agent-Id": e },
    ...t ? { bypassCache: !0 } : {}
  };
  let a;
  try {
    a = await ye("/mcp", r) || [];
  } catch {
    return n;
  }
  for (const i of a) {
    const s = i.key;
    if (!i.enabled) {
      n.set(s, { key: s, enabled: !1, toolCount: 0, error: null });
      continue;
    }
    try {
      const l = await ye(
        `/mcp/tools/${encodeURIComponent(s)}`,
        r
      ) || [];
      n.set(s, {
        key: s,
        enabled: !0,
        toolCount: l.filter((o) => o.enabled).length,
        error: null
      });
    } catch (l) {
      n.set(s, {
        key: s,
        enabled: !0,
        toolCount: 0,
        error: l instanceof Error ? l.message : "Tool query failed"
      });
    }
  }
  return n;
}
function ni(e) {
  return e ? e.overall === "available" ? "available" : e.overall === "unavailable" ? "unavailable" : "unknown" : "unknown";
}
function ri(e) {
  return e ? e.enabled ? e.error ? "error" : e.toolCount > 0 ? "available" : "error" : "unconfigured" : "unavailable";
}
function Gc(e, t = null, n = /* @__PURE__ */ new Map()) {
  const r = e.engine, a = e.dependency_status;
  let i, s = "", l, o;
  if (r.provider.kind === "driver")
    a.overall === "unavailable" ? i = "needs_install" : a.overall !== "available" ? i = "unknown" : i = ri(t), l = (t == null ? void 0 : t.toolCount) ?? 0, o = (t == null ? void 0 : t.key) ?? r.provider.id;
  else if (r.source === "builtin") {
    const d = ni(a), c = [
      ...new Set(r.operations.flatMap((g) => g.tool_names))
    ], m = c.filter(
      (g) => n.has(g)
    ), u = m.filter(
      (g) => {
        var b;
        return (b = n.get(g)) == null ? void 0 : b.enabled;
      }
    );
    d !== "available" ? i = d : m.length !== c.length ? i = "error" : u.length === 0 ? i = "unconfigured" : u.length < c.length ? i = "partial" : i = "available", l = u.length, o = null;
    const p = c.filter((g) => !n.has(g)), y = m.filter(
      (g) => {
        var b;
        return !((b = n.get(g)) != null && b.enabled);
      }
    );
    d === "available" && (s = p.length ? `工具未完整注册：${p.join("、")}` : y.length ? `当前专家已启用 ${u.length}/${c.length} 个工具；未启用：${y.join("、")}` : c.length ? `依赖检测通过，当前专家已启用全部 ${c.length} 个工具。` : "该能力未声明可调用工具。");
  } else r.source === "mcp" ? (i = ri(t), l = (t == null ? void 0 : t.toolCount) ?? 0, o = (t == null ? void 0 : t.key) ?? r.provider.id) : (i = ni(a), l = 0, o = null, s = "依据运行依赖检测结果判断，尚未校验当前专家的调用工具。");
  if (a.overall !== "available") {
    const d = a.dependencies.filter(
      (c) => c.status !== "available"
    );
    s = d.length ? d.map(
      (c) => `${c.name}：${c.status === "unavailable" ? "未检测到可用依赖" : "尚未确认"}${c.reason ? `（${c.reason}）` : ""}`
    ).join("；") : "尚未确认运行依赖状态，请刷新检测。";
  } else s || (s = t ? t.enabled ? t.error ? `MCP 工具查询失败：${t.error}` : t.toolCount > 0 ? `依赖检测通过，MCP 服务已启用并发现 ${t.toolCount} 个已启用工具；具体函数以服务实际提供为准。` : "MCP 服务已启用，但未发现已启用的工具。" : "当前专家尚未启用该 MCP 服务。" : "未发现当前专家的 MCP 服务配置，或服务状态查询未成功。");
  return {
    definition: r,
    dependencyStatus: a,
    checkedAt: e.checked_at,
    effectiveStatus: i,
    statusDescription: s,
    discoveredToolCount: l,
    mcpProviderKey: o
  };
}
const Ir = {
  available: "可用",
  unavailable: "不可用",
  unknown: "未知",
  needs_install: "待安装",
  unconfigured: "未配置",
  partial: "部分可用",
  error: "错误"
}, zr = {
  available: "success",
  unavailable: "error",
  unknown: "default",
  needs_install: "warning",
  unconfigured: "warning",
  partial: "warning",
  error: "error"
}, ze = (e, t, n, r) => ({ inputs: e, outputs: t, description: n, limitations: r }), ys = {
  "welllog.las.read": ze(
    "path：LAS 文件路径；encoding：文件编码（默认自动）；sample_rows：首尾采样行数（默认 20，最大 200）。",
    "包含井/曲线元数据、曲线摘要、采样数据和 QC 警告的 JSON。",
    "读取 LAS 文件并返回元数据和采样行。"
  ),
  "welllog.quality.validate": ze(
    "path：LAS 文件路径；encoding：文件编码（默认自动）。",
    "包含通过/失败状态、错误、警告和逐项检查结果的 QC 报告 JSON。",
    "校验 LAS 文件质量。"
  ),
  "welllog.las.export": ze(
    "input_path：源 LAS 路径；output_path：目标 LAS 路径（须与源路径不同）；encoding：读写编码（默认 utf-8）。",
    "包含输出路径和工件引用的 JSON。",
    "规范化导出 .las 文件。",
    "仅支持 .las，输入和输出路径必须不同。"
  ),
  "production.decline.fit": ze(
    "time：相对时间数值数组；rate：对应产量数组；time_unit：时间单位（如 month/day/year）；rate_unit：产量单位（如 bbl/d、m3/d）；model：auto/exponential/harmonic/hyperbolic（默认 auto）。",
    "fits（各模型的 model/qi/di/b、RMSE、MAE、R²、AIC、fit_start、fit_end）、recommended、is_auto、warnings。",
    "对给定时间和产量数组拟合 Arps 递减曲线。",
    "time 与 rate 数组须一一对应。"
  ),
  "production.decline.forecast": ze(
    "model：exponential/harmonic/hyperbolic；qi：初始产量；di：初始递减率；b：双曲指数（双曲模型必需，其余忽略）；forecast_time：预测时间数组；time_unit、rate_unit：单位。",
    "result：model、qi、di、b、forecast（每项含 time、rate）；领域结果外层还含 units、metrics、assumptions、warnings、tolerances、applicability、provenance、artifacts。",
    "按递减模型参数预测指定时点产量。"
  ),
  "production.decline.eur": ze(
    "model、qi、di、b、time_unit、rate_unit；forecast_end：预测截止时间（可选）；economic_limit：经济极限产量（可选，二者按工具约束使用）。",
    "result：model、qi、di、b、effective_end、final_rate、cumulative_production、economic_limit_used、forecast_end_used；外层含 units、metrics、assumptions、warnings 等领域结果字段。",
    "按时间边界或经济极限估算最终采收量。"
  ),
  "fluid.flash": ze(
    "components：组分名到摩尔分数的映射；temperature：温度（默认单位 C）；pressure：压力（默认 bara）；temperature_unit（默认 C）、pressure_unit（默认 bara）、eos（默认 SRK）、flash_type（默认 TP）。",
    "NeqSim runFlash 返回值；集成不可用时返回 ok=false、error_type、message 等错误字段。",
    "调用已发现的 NeqSim runFlash 工具。",
    "需要工作区 NeqSim Driver 和服务端 runFlash 能力。"
  ),
  "fluid.pvt": ze(
    "specification：PVT 实验规格对象或 JSON 字符串，原样序列化为 pvtJson。",
    "NeqSim runPVT 返回值；失败时返回 ok=false、error_type、message 和可选 metadata。",
    "调用 NeqSim runPVT 实验。",
    "需工作区 NeqSim Driver 提供 runPVT。"
  ),
  "fluid.phase_envelope": ze(
    "components：组分名到摩尔分数的映射；eos：状态方程名称（默认 SRK）。",
    "NeqSim getPhaseEnvelope 返回值；失败时包含 ok=false、error_type、message。",
    "调用 NeqSim getPhaseEnvelope。",
    "需工作区 NeqSim Driver 提供 getPhaseEnvelope。"
  ),
  "process.simulation": ze(
    "process：流程规格对象或 JSON 字符串，序列化后传给 processJson。",
    "NeqSim runProcess 返回值；失败时包含 ok=false、error_type、message。",
    "调用 NeqSim runProcess 流程模拟。",
    "需工作区 NeqSim Driver 提供 runProcess。"
  ),
  "pipeline.flow": ze(
    "specification：管道规格对象或 JSON 字符串，序列化后传给 pipelineJson。",
    "NeqSim runPipeline 返回值；失败时包含 ok=false、error_type、message。",
    "调用 NeqSim runPipeline 多相流计算。",
    "需工作区 NeqSim Driver 提供 runPipeline。"
  ),
  "math.symbolic": ze(
    "coefficients：按最高次项到常数项排列的系数数组；首项不得为 0，至少 2 项。",
    "所有实根和复根及计算状态/诊断。",
    "求解多项式的数值根。",
    "最高次数不超过 20。"
  ),
  "statistics.bayesian": ze(
    "observations：观测数值数组；prior_mean、prior_std：正态先验均值/标准差；observation_std：观测标准差；draws、tune：抽样数和调优步数；seed：随机种子。",
    "posterior_mean、posterior_std、credible_interval_95、sample_count。",
    "对正态均值模型执行贝叶斯估计。",
    "当前工具限定为正态均值估计模型。"
  ),
  "optimization.multi_objective": ze(
    "centers：二次目标中心点数组；bounds：各变量上下界；population_size、generations：种群规模和迭代代数；seed：随机种子。",
    "result：solutions（每项含 variables、objectives）及 solution_count。",
    "优化工具定义的多目标二次问题。",
    "目标函数形式固定为工具实现的二次模型。"
  ),
  "simulation.discrete_event": ze(
    "arrival_interval：到达间隔；service_time：服务时间；servers：服务台数量（默认 1，范围 1–100）；duration：仿真时长（默认 100，须为正；时间单位一致）。",
    "arrivals、completed、average_wait、maximum_wait、servers。",
    "模拟固定间隔到达、固定服务时长的 FIFO 队列。",
    "不计算利用率；到达间隔、服务时间和仿真时长须为正。"
  ),
  "graph.analysis": ze(
    "nodes：节点名称数组；edges：由起点、终点组成的边数组；directed：是否有向；source、target：路径查询端点（可为空）。",
    "节点/边统计、连通性及可用的路径分析结果。",
    "分析给定图结构。",
    "仅分析传入的图，不自动读取外部网络数据。"
  ),
  "geospatial.analysis": ze(
    "points：坐标数组，每项为 [x,y]；crs：输入坐标参考系（默认 EPSG:4326）。",
    "point_count、crs、bounds、centroid。",
    "对输入点集执行工具实现的空间分析。",
    "当前工具只接收点集，不能据此推断支持任意矢量处理。"
  ),
  "machine_learning.modeling": ze(
    "features：训练特征二维数组；targets：目标值数组；predict_features：待预测特征二维数组。",
    "coefficients、intercept、training_r_squared、training_rmse、predictions。",
    "执行工具实现的回归建模与预测。",
    "当前接口是回归任务，不代表 scikit-learn 的分类、聚类等全部能力。"
  ),
  "statistics.modeling": ze(
    "features：特征二维数组；targets：目标值数组；feature_names：特征名称数组。",
    "coefficients、standard_errors、p_values、r_squared、adjusted_r_squared、observation_count。",
    "执行工具实现的统计回归。",
    "当前接口限定于已实现的回归分析。"
  ),
  "units.convert": ze(
    "value：标量数值；from_unit、to_unit：源单位和目标单位字符串。",
    "标准领域计算结果，result 中包含 value、from_unit、to_unit；外层含 units 和 applicability。",
    "在 UGSci 显式单位表内换算标量。",
    "源单位和目标单位必须属于同一受支持物理量纲。"
  ),
  "reservoir.volumetrics.oil_in_place": ze(
    "area：面积；net_pay：净厚度；porosity、water_saturation：孔隙度/含水饱和度（比例）；oil_fvf：原油体积系数；area_unit（默认 acre）、length_unit（默认 ft）、output_unit（默认 stb）。",
    "OOIP 数值、输出单位及计算依据/输入摘要。",
    "容积法计算原始地质储量。"
  ),
  "reservoir.material_balance.oil": ze(
    "必填 produced_oil、initial_oil_fvf、current_oil_fvf、initial_pressure、current_pressure；可选 produced_gor、initial_solution_gor、current_solution_gor、gas_fvf、produced_water、water_fvf、water_influx、initial_water_saturation、water_compressibility、rock_compressibility；volume_unit（默认 stb）、pressure_unit（psi）、compressibility_unit（1/psi）。",
    "估算 OOIP、物质平衡各项及计算状态。",
    "按输入 PVT 和水侵/压缩项执行油藏物质平衡。",
    "未提供的可选项使用模型默认值；结果取决于输入 PVT 与单位的一致性。"
  ),
  "reservoir.material_balance.gas_pz": ze(
    "produced_gas、initial_pressure、initial_z_factor、current_pressure、current_z_factor；gas_volume_unit（默认 scf）、pressure_unit（默认 psi）。",
    "OGIP 估算及 p/z 计算量/状态。",
    "按 p/z 衰竭关系估算气藏原始地质储量。"
  ),
  "fluid.pvt.standing_black_oil": ze(
    "pressure、temperature、oil_api、gas_specific_gravity、solution_gor_at_bubble_point；pressure_unit（默认 psi）、temperature_unit（默认 F）、gor_unit（默认 scf/stb）。",
    "Standing 关联式计算的泡点压力、溶解气油比和油体积系数。",
    "计算本地黑油 PVT 近似性质。",
    "采用 Standing 关联式，不是通用状态方程或组分模拟。"
  ),
  "production.ipr.vogel": ze(
    "reservoir_pressure、test_flowing_pressure、test_rate；target_flowing_pressures：目标流压数组；pressure_unit（默认 psi）、rate_unit（默认 stb/d）。",
    "Vogel IPR 参数及各目标流压对应产能。",
    "基于测试点构建 Vogel 油井 IPR。"
  ),
  "production.nodal_analysis": ze(
    "reservoir_pressure、test_flowing_pressure、test_rate、wellhead_pressure、hydrostatic_pressure、friction_pressure_at_test_rate；pressure_unit（psi）、rate_unit（stb/d）；tolerance（默认 1e-6）、max_iterations（默认 100）。",
    "求得的工作点产量/压力、迭代状态及节点计算摘要。",
    "求解当前简化 IPR/VLP 交点。",
    "VLP 由提供的压力项和工具模型表示，不替代完整多相管流模拟。"
  ),
  "validation.conservation_check": ze(
    "initial_inventory、final_inventory：期初/期末库存；inflows、outflows：流入/流出数值数组；tolerance（默认 1e-6）；unit（默认 rb）。",
    "闭合误差、相对误差、是否在容差内及各项汇总。",
    "检查给定边界的质量/体积守恒。"
  ),
  "storage.inventory.accounting": ze(
    "initial_inventory、cumulative_injected、cumulative_produced：库存及累计注采量；gas_volume_unit（默认 1e8_sm3）。",
    "期末账面库存、注采平衡量及校核信息。",
    "按统一体积单位执行库存计量平衡。"
  ),
  "storage.inventory.effective_controlled": ze(
    "layers：分层数组，每层含 name、produced_gas、injection_end_pressure、injection_end_z、evaluation_pressure、evaluation_z；cycle_id、injection_end_state_id、evaluation_state_id；gas_volume_unit（1e8_sm3）、pressure_unit（MPa）、pressure_basis（absolute/apparent_formation/report_defined）；可选 denominator_relative_tolerance、maximum_inverse_withdrawal_fraction。",
    "result：effective_inventory、layers（逐层 name、produced_gas、injection_end_p_over_z、evaluation_p_over_z、p_over_z_depletion、withdrawal_fraction、inverse_withdrawal_fraction、effective_inventory）、cycle_id、injection_end_state_id、evaluation_state_id、pressure_basis、equation、quantity_definition、quality_gate；外层含 units、metrics、assumptions、warnings、applicability。",
    "按分层 p/Z 采气段公式计算有效控制库存。",
    "依赖输入压力基准与 Z 值；异常分母或超限反向采气比例会触发校验。"
  ),
  "storage.inventory.evaluate": ze(
    "layers：分层数组，每层含 name、produced_gas、injection_end_pressure、injection_end_z、evaluation_pressure、evaluation_z；cycle_id、injection_end_state_id、evaluation_state_id、design_capacity 必填；book_inventory 与 initial_inventory/cumulative_injected/cumulative_produced 二选一；working_gas 与 design_working_gas 成对可选；peak_daily_rate 与 design_peak_daily_rate 成对可选；gas_volume_unit（默认 1e8_sm3）、pressure_unit（默认 MPa）、pressure_basis（默认 absolute；可选 apparent_formation/report_defined）、daily_rate_unit（默认 1e4_sm3/d）。",
    "effective_inventory、book_inventory、book_minus_effective_inventory、effective_minus_book_percent、design_capacity、effective_inventory_design_compliance_percent、book_inventory_fill_percent、effective_to_book_percent、book_inventory_source、review_status、review_reference、layers、quantity_separation、quality_gate；按输入条件附加 book_inventory_accounting、working_gas/design_working_gas/working_gas_compliance_percent、peak_daily_rate/design_peak_daily_rate/peak_daily_compliance_percent。",
    "分离计算账面库存、有效控制库存及可选工作气/冲峰指标，并标记待审核。",
    "结果始终为待审核计算建议，不表示已审批。"
  ),
  "storage.capacity.evaluate": ze(
    "layers：每层 name、pore_volume、maximum_pressure、maximum_z、minimum_pressure、minimum_z、temperature；pore_volume_unit（m3）、pressure_unit（MPa）、temperature_unit（K）；standard_pressure（默认 0.101325）、standard_temperature（默认 288.15）、gas_volume_unit（1e8_sm3）。",
    "result：total_capacity、cushion_gas、working_gas、working_gas_fraction、layers（逐层 maximum_capacity/minimum_inventory/working_gas 等）、pressure_window、method、review_status、review_reference；外层含 units、metrics、assumptions、warnings、applicability。",
    "按孔隙体积和压力/Z 边界换算标准气量。",
    "属于边界筛选；不包含水侵、地质力学或产能能力模型。"
  ),
  "storage.injection_allocation.optimize": ze(
    "wells：井组数组，含 name、maximum_rate、可选 minimum_rate（默认 0）、weight（默认 1）、available（默认 true）；target_rate；rate_unit（1e4_sm3/d）；require_feasible（默认 false）。",
    "目标/请求量、分配总量、未满足量、超配量、feasible、逐井 allocated_rate/constraint_status、method、review_status；并附单位、井数指标、假设、警告和适用范围。",
    "按可用井的最低量和权重上限填充分配目标。",
    "不计算井筒/地层物理响应；结果是边界内的分配方案。"
  ),
  "storage.production_allocation.optimize": ze(
    "wells：井组数组，含 name、maximum_rate、可选 minimum_rate（默认 0）、weight（默认 1）、available（默认 true）；demand_rate；rate_unit（1e4_sm3/d）；require_feasible（默认 false）。",
    "需求/请求量、分配总量、未满足量、超配量、feasible、逐井 allocated_rate/constraint_status、method、review_status；并附单位、井数指标、假设、警告和适用范围。",
    "按可用井的最低量和权重上限填充分配需求。",
    "井组产能上下限由调用方提供；工具不计算井筒或地层产能。"
  ),
  "storage.scenario.optimize": ze(
    "scenarios：候选数组，每项含 name、metrics（指标名到数值），metadata（可选字符串映射）；objectives：指标 key、direction（maximize/minimize）、weight；constraints（可选，key/operator/limit）；metric_unit（可选）。",
    "可行方案排序、目标评分、约束筛选与非支配 Pareto 方案。",
    "按显式目标和约束做透明方案比较。",
    "仅比较提供的标量指标，不运行储层仿真。"
  ),
  "visualization.open": ze(
    "dataset_id：数据集标识（默认空字符串，表示不指定数据集）。",
    "排队命令回执：kind、commandId、command=open、datasetId；配置/队列异常时返回 kind=error 和 error。",
    "请求打开三维查看器并可选加载数据集。"
  ),
  "visualization.property": ze(
    "property：属性名；dataset_id：数据集标识（默认空字符串）。",
    "排队命令回执：kind、commandId、command=set-property、property；异常时 kind=error/error。",
    "向查看器发送属性着色切换命令。"
  ),
  "visualization.benchmark": ze(
    "无参数。",
    "排队基准命令回执：kind、commandId、command=benchmark；实际基准数据需查询/由查看器执行。",
    "请求查看器运行五秒渲染基准。"
  ),
  "storage.history.import": ze(
    "input_path：本地文件或目录的路径。",
    "ok、dataset_id、records、facilities、quality_counts、quality_examples（最多 20 条）、source_columns、reused。",
    "导入本地储气库注采历史数据并检查质量。",
    "接受 XLS/XLSX/UTF-8 CSV 文件或目录；原件保留。"
  ),
  "storage.dynamics.analyze": ze(
    "dataset_id：数据集 ID；facility、well：储气库/井原名（默认空，表示全部）；start、end：YYYY-MM-DD 起止日期（默认空，取全范围）；cycle_start_month：气年度起始月 1–12（默认 4）；drop_threshold_pct：同阶段末 7 日与前 7 日折算量下降筛查阈值百分比（默认 30）。",
    "ok、summary、coverage、cycles_recent、anomalies、forecast_wells、warnings、parameters、quality_counts、quality_examples、report_path、analysis_path。",
    "生成并保存可追溯的储气库动态分析报告。"
  ),
  "storage.history.list": ze(
    "无参数。",
    "ok、datasets（每项含 id、name、records、facilities、quality_counts、quality_examples）及 quality_code_meaning。",
    "列出已导入储气库历史数据集。"
  )
}, pn = {
  "well-log-processing": {
    description: "读取 LAS 2.0 测井文件，提供曲线摘要、质量检查和规范化导出。",
    inputs: "LAS 文件路径及读取、检查或导出选项。",
    outputs: "井与曲线元数据、采样摘要、质量问题或导出工件。"
  },
  "decline-analysis": {
    description: "对生产点拟合 Arps 指数、调和或双曲递减模型，并按拟合参数预测和估算 EUR。",
    inputs: "带时间/产量单位的生产点，或模型参数、预测时点/终止条件。",
    outputs: "拟合参数与误差指标、预测产量或 EUR 估算。"
  },
  "petroleum-deterministic-core": {
    description: "执行确定性的单位换算、容积法 OOIP、油/气物质平衡、Standing 黑油 PVT、Vogel IPR、简化节点分析和守恒检查。",
    inputs: "明确单位的工程参数、PVT 与压力/流量数据。",
    outputs: "换算值、储量/PVT/IPR/节点计算结果及守恒校核。"
  },
  "storage-inventory-evaluation": {
    description: "基于输入数据进行储气库库存计量、分层 p/Z 有效库存、压力边界库容筛选、井组注采分配及方案排序。",
    inputs: "注采库存、分层压力/Z/孔隙体积、井组边界或候选方案指标。",
    outputs: "账面与有效库存、库容边界量、分配候选、约束短缺及 Pareto 结果。"
  },
  "storage-production-dynamics": {
    description: "导入和审计储气库注采历史数据，查询数据集并生成动态分析。",
    inputs: "XLS/XLSX/CSV 路径、已导入数据集标识及分析选项。",
    outputs: "数据集目录、覆盖与质量审计、动态/周期/异常及条件性基线报告。"
  },
  neqsim: {
    description: "通过外部 NeqSim Driver 服务请求闪蒸、PVT、相包络、流程和管道计算。",
    inputs: "各工具接受的组成、状态条件、流程或管道 specification 对象/JSON。",
    outputs: "由 NeqSim 服务返回的相态、性质、流程或管道结果。"
  },
  "reservoir-visualization": {
    description: "向三维查看器发送打开数据集、切换属性和启动性能基准的命令。",
    inputs: "dataset_id（可选）、property 或无参数基准命令。",
    outputs: "带 commandId 的查看器命令回执；基准数据由查看器执行，不由该工具直接返回。"
  },
  sympy: {
    description: "提供最高 20 次多项式的数值求根工具。",
    inputs: "按最高次项到常数项排列的非零首项系数数组。",
    outputs: "degree 及 roots 数组，每个根含 real、imag。"
  },
  pymc: {
    description: "对观测标准差已知的正态均值模型执行贝叶斯估计。",
    inputs: "observations、prior_mean（0）、prior_std（10）、observation_std（1）、draws（1000）、tune（500）、seed（42）。",
    outputs: "posterior_mean、posterior_std、credible_interval_95、sample_count。"
  },
  pymoo: {
    description: "用 NSGA-II 搜索结构化二次多目标函数。",
    inputs: "centers、bounds、population_size（80）、generations（100）、seed（42）。",
    outputs: "solutions（每项含 variables、objectives）及 solution_count。"
  },
  simpy: {
    description: "运行固定到达间隔、固定服务时间的多服务台 FIFO 队列仿真。",
    inputs: "arrival_interval、service_time、servers（默认 1）和 duration（默认 100）。",
    outputs: "arrivals、completed、average_wait、maximum_wait、servers。"
  },
  networkx: {
    description: "分析输入图的连通分量、密度、度中心性和可选最短路径。",
    inputs: "nodes、edges、directed（默认 false）；source/target 可选但须同时提供。",
    outputs: "node_count、edge_count、component_count、density、degree_centrality、shortest_path。"
  },
  geopandas: {
    description: "计算输入点集的边界框和质心。",
    inputs: "points：二维 [x,y] 数组；crs（默认 EPSG:4326）。",
    outputs: "point_count、crs、bounds、centroid。"
  },
  "scikit-learn": {
    description: "拟合普通最小二乘线性回归并预测给定样本。",
    inputs: "features、targets、predict_features。",
    outputs: "coefficients、intercept、training_r_squared、training_rmse、predictions。"
  },
  statsmodels: {
    description: "拟合带截距的 OLS 回归并返回推断统计量。",
    inputs: "features、targets、feature_names（可选，默认 x1…）。",
    outputs: "coefficients、standard_errors、p_values、r_squared、adjusted_r_squared、observation_count。"
  }
};
function hs(e) {
  const t = ys[e.id];
  return {
    description: (t == null ? void 0 : t.description) || e.description || "暂无说明",
    inputs: (t == null ? void 0 : t.inputs) || "输入信息未提供",
    outputs: (t == null ? void 0 : t.outputs) || "输出信息未提供",
    limitations: t == null ? void 0 : t.limitations
  };
}
function bs({
  operations: e
}) {
  const t = O().React, { Tag: n, Typography: r } = O().antd, { Text: a } = r;
  return t.createElement(
    "div",
    { style: { display: "grid", gap: 8, minWidth: 0 } },
    ...e.map((i) => {
      const s = hs(i);
      return t.createElement(
        "div",
        {
          key: i.id,
          style: {
            padding: "10px 12px",
            border: "1px solid var(--app-border-subtle, #f0f0f0)",
            borderRadius: 6,
            minWidth: 0
          }
        },
        t.createElement(
          a,
          { strong: !0, style: { overflowWrap: "anywhere" } },
          i.name
        ),
        t.createElement(
          a,
          {
            type: "secondary",
            style: { display: "block", fontSize: 11, overflowWrap: "anywhere" }
          },
          i.tool_names.length ? `工具：${i.tool_names.join("、")}` : "工具：未声明"
        ),
        t.createElement(
          a,
          {
            style: {
              display: "block",
              marginTop: 6,
              fontSize: 12,
              overflowWrap: "anywhere"
            }
          },
          s.description
        ),
        t.createElement(
          a,
          {
            type: "secondary",
            style: {
              display: "block",
              marginTop: 4,
              fontSize: 12,
              overflowWrap: "anywhere"
            }
          },
          `输入：${s.inputs}`
        ),
        t.createElement(
          a,
          {
            type: "secondary",
            style: { display: "block", fontSize: 12, overflowWrap: "anywhere" }
          },
          `输出：${s.outputs}`
        ),
        s.limitations ? t.createElement(
          a,
          {
            type: "warning",
            style: {
              display: "block",
              fontSize: 12,
              overflowWrap: "anywhere"
            }
          },
          `限制：${s.limitations}`
        ) : null,
        ys[i.id] ? null : t.createElement(
          n,
          { style: { marginTop: 4 } },
          "详细说明待补充"
        )
      );
    })
  );
}
const Wc = {
  geology_well_logging: "📡",
  production_engineering: "⚙️",
  reservoir_engineering: "🛢️",
  underground_gas_storage: "🛢️",
  gas_storage: "🛢️",
  fluid_thermodynamics: "🧪",
  scientific_computing: "🧮",
  data_modeling: "📊"
};
function Zc({
  view: e,
  onDetails: t,
  onInstall: n,
  onConfigure: r,
  onRefresh: a,
  installTask: i
}) {
  const s = O().React, { Card: l, Tag: o, Typography: d, Button: c, Modal: m, Tooltip: u } = O().antd, { Text: p } = d, [y, g] = s.useState(!1), b = e.definition, x = pn[b.id], f = (i == null ? void 0 : i.status) === "queued" || (i == null ? void 0 : i.status) === "running", w = b.id !== "neqsim" && e.effectiveStatus === "unavailable" && b.dependencies.length > 0 && b.dependencies.every((v) => !/(three\.js|java|neqsim)/i.test(v)), h = f ? { label: "查看安装进度", action: n, disabled: !1 } : b.id === "neqsim" && e.effectiveStatus === "needs_install" ? {
    label: "安装 NeqSim 运行环境",
    action: n,
    disabled: !1
  } : e.effectiveStatus === "needs_install" || w ? {
    label: "安装运行环境",
    action: n,
    disabled: !1
  } : e.effectiveStatus === "unconfigured" || e.effectiveStatus === "partial" ? { label: "启用工具", action: r, disabled: !1 } : e.effectiveStatus === "error" || e.effectiveStatus === "unknown" ? { label: "重新检测", action: a, disabled: !1 } : null;
  return s.createElement(
    l,
    {
      size: "small",
      className: "ugsci-capability-card",
      style: { width: "100%", minWidth: 0 },
      styles: {
        body: { minWidth: 0, display: "flex", flexDirection: "column" }
      }
    },
    s.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 10,
          minWidth: 0
        }
      },
      s.createElement(
        "span",
        {
          "aria-hidden": !0,
          style: {
            display: "grid",
            placeItems: "center",
            flex: "0 0 36px",
            width: 36,
            height: 36,
            borderRadius: 9,
            fontSize: 20,
            background: "var(--app-fill-subtle, rgba(127,127,127,.12))"
          }
        },
        Wc[b.domain] || "📦"
      ),
      s.createElement(
        "div",
        { style: { flex: 1, minWidth: 0 } },
        s.createElement(
          p,
          {
            strong: !0,
            style: {
              display: "block",
              fontSize: 14,
              lineHeight: "21px",
              overflowWrap: "anywhere"
            }
          },
          b.name
        ),
        s.createElement(
          "div",
          { style: { marginTop: 3 } },
          s.createElement(
            u,
            { title: `${e.statusDescription} 该状态未包含实际试算验证。` },
            s.createElement(
              o,
              {
                color: zr[e.effectiveStatus] || "default",
                tabIndex: 0
              },
              Ir[e.effectiveStatus] || e.effectiveStatus
            )
          )
        )
      )
    ),
    s.createElement(
      p,
      {
        type: "secondary",
        style: {
          display: "block",
          marginTop: 0,
          fontSize: 12,
          lineHeight: "18px",
          overflowWrap: "anywhere"
        }
      },
      (x == null ? void 0 : x.description) || b.description || "暂无领域说明"
    ),
    i && f ? s.createElement(
      p,
      {
        type: "secondary",
        role: "status",
        style: { marginTop: 8, fontSize: 12, lineHeight: "18px" }
      },
      i.message || "运行环境安装中…"
    ) : null,
    s.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
          marginTop: "auto",
          paddingTop: 4
        }
      },
      s.createElement(
        c,
        {
          type: "link",
          size: "small",
          "aria-label": `查看 ${b.name} 的函数`,
          onClick: () => g(!0)
        },
        `查看函数 · ${b.operations.length}`
      ),
      s.createElement(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 4,
            marginLeft: "auto"
          }
        },
        h ? s.createElement(
          c,
          {
            size: "small",
            type: "primary",
            disabled: h.disabled || !h.action,
            loading: !1,
            "aria-label": h.label,
            onClick: h.action
          },
          h.label
        ) : null,
        s.createElement(
          c,
          {
            size: "small",
            "aria-label": `查看 ${b.name} 详情`,
            onClick: t
          },
          "查看详情"
        )
      )
    ),
    s.createElement(
      m,
      {
        title: `${b.name} · 函数说明`,
        open: y,
        onCancel: () => g(!1),
        width: "min(720px, calc(100vw - 32px))",
        destroyOnHidden: !0,
        footer: s.createElement(
          c,
          {
            onClick: () => g(!1),
            "aria-label": "关闭函数说明"
          },
          "关闭"
        ),
        styles: { body: { maxHeight: "65vh", overflowY: "auto" } }
      },
      s.createElement(bs, { operations: b.operations })
    )
  );
}
const Bn = [
  {
    key: "storage",
    title: "储气库工程",
    domains: ["underground_gas_storage", "gas_storage"]
  },
  {
    key: "reservoir",
    title: "油气藏与生产工程",
    domains: ["reservoir_engineering", "production_engineering"]
  },
  { key: "geology", title: "测井与地质", domains: ["geology_well_logging"] },
  { key: "fluids", title: "流体性质", domains: ["fluid_thermodynamics"] },
  {
    key: "general",
    title: "通用科学计算",
    domains: ["scientific_computing", "data_modeling"]
  },
  { key: "other", title: "其他领域", domains: [] }
];
function Ar(e, t) {
  return t === "reservoir-visualization" ? Bn[2] : Bn.find((n) => n.domains.includes(e)) || Bn[5];
}
function Jc({
  view: e,
  open: t,
  onClose: n,
  onNavigateToMcp: r,
  onNavigateToTools: a,
  onNavigateToSkills: i,
  onInstallNeqsim: s,
  neqsimInstallState: l
}) {
  const o = O().React, { Descriptions: d, Tag: c, Typography: m, Button: u, Divider: p } = O().antd, { Text: y, Paragraph: g } = m;
  if (!e) return null;
  const b = e.definition, x = e.dependencyStatus, f = pn[b.id], w = Ar(b.domain, b.id).title;
  return o.createElement(
    vn,
    {
      title: o.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8 } },
        o.createElement("span", null, b.name),
        o.createElement(
          c,
          {
            color: zr[e.effectiveStatus] || "default",
            style: { fontSize: 11 }
          },
          Ir[e.effectiveStatus] || e.effectiveStatus
        )
      ),
      open: t,
      onClose: n,
      width: 560,
      rootClassName: "ugsci-domain-engine-detail-drawer"
    },
    // Overview
    o.createElement(
      d,
      { column: 1, bordered: !0, size: "small" },
      o.createElement(d.Item, { label: "领域" }, w),
      o.createElement(
        d.Item,
        { label: "状态依据" },
        e.statusDescription
      ),
      o.createElement(
        d.Item,
        { label: "检测范围" },
        "检查运行依赖、工具注册和当前专家的启用配置；未执行试算，不代表计算结果已验证。"
      ),
      o.createElement(
        d.Item,
        { label: "来源" },
        b.provider.kind === "driver" ? "内置能力 · MCP Driver" : b.source === "builtin" ? "内置工具" : b.source === "mcp" ? "MCP 服务" : "科学计算库 / 技能"
      ),
      o.createElement(
        d.Item,
        { label: "实现" },
        `${b.provider.kind}:${b.provider.id}`
      ),
      o.createElement(
        d.Item,
        { label: "计算类别" },
        b.execution_class === "deterministic" ? "确定性计算" : b.execution_class === "stochastic" ? "随机/概率计算" : b.execution_class === "external" ? "外部 Provider" : "可视化"
      ),
      o.createElement(
        d.Item,
        { label: "内核版本" },
        b.engine_version
      ),
      o.createElement(
        d.Item,
        { label: "描述" },
        (f == null ? void 0 : f.description) || b.description || "暂无领域说明"
      ),
      o.createElement(
        d.Item,
        { label: "总输入" },
        (f == null ? void 0 : f.inputs) || "输入信息未提供"
      ),
      o.createElement(
        d.Item,
        { label: "总输出" },
        (f == null ? void 0 : f.outputs) || "输出信息未提供"
      ),
      o.createElement(
        d.Item,
        { label: "已发现工具" },
        e.discoveredToolCount
      ),
      o.createElement(
        d.Item,
        { label: "检测时间" },
        e.checkedAt
      )
    ),
    // Operations
    o.createElement(
      "div",
      { style: { marginTop: 16, marginBottom: 8 } },
      o.createElement(y, { strong: !0 }, "领域操作")
    ),
    o.createElement(bs, { operations: b.operations }),
    o.createElement(
      "div",
      { style: { marginTop: 16, display: "flex", gap: 4, flexWrap: "wrap" } },
      ...b.tags.map(
        (h) => o.createElement(c, { key: h, color: "cyan" }, h)
      )
    ),
    // Dependencies
    o.createElement(p, null),
    o.createElement(y, { strong: !0 }, "实现与依赖"),
    x && x.dependencies.length > 0 ? o.createElement(
      "div",
      { style: { marginTop: 8 } },
      ...x.dependencies.map(
        (h) => o.createElement(
          "div",
          {
            key: h.name,
            style: {
              padding: "8px 0",
              borderBottom: "1px solid var(--app-border-subtle, #f0f0f0)"
            }
          },
          o.createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }
            },
            o.createElement(
              y,
              { style: { fontSize: 13 } },
              h.name
            ),
            o.createElement(
              c,
              {
                color: zr[h.status] || "default",
                style: { fontSize: 11 }
              },
              Ir[h.status] || h.status
            )
          ),
          h.status !== "available" && h.reason ? o.createElement(
            y,
            {
              type: "secondary",
              style: { display: "block", fontSize: 12, marginTop: 4 }
            },
            h.reason
          ) : null,
          h.status !== "available" && h.install_hint ? o.createElement(
            y,
            { style: { display: "block", fontSize: 12, marginTop: 4 } },
            `安装：${h.install_hint}`
          ) : null,
          h.status !== "available" && h.enable_hint ? o.createElement(
            y,
            { style: { display: "block", fontSize: 12, marginTop: 2 } },
            `启用：${h.enable_hint}`
          ) : null
        )
      )
    ) : o.createElement(
      g,
      { type: "secondary", style: { fontSize: 12 } },
      "无外部依赖"
    ),
    // Actions
    o.createElement(p, null),
    o.createElement(y, { strong: !0 }, "问题处理"),
    o.createElement(
      "div",
      { style: { marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" } },
      b.id === "neqsim" && e.effectiveStatus === "needs_install" ? o.createElement(
        u,
        {
          size: "small",
          type: "primary",
          loading: (l == null ? void 0 : l.status) === "queued" || (l == null ? void 0 : l.status) === "running",
          onClick: s
        },
        (l == null ? void 0 : l.status) === "running" ? `${l.message} (${l.progress}%)` : "安装 NeqSim 运行环境"
      ) : null,
      b.provider.kind === "driver" ? o.createElement(
        u,
        { size: "small", onClick: r },
        "查看内置 MCP Driver"
      ) : b.source === "library" ? o.createElement(
        u,
        { size: "small", onClick: i },
        "查看相关技能"
      ) : o.createElement(
        u,
        { size: "small", onClick: () => a("builtin") },
        "查看内置工具"
      )
    ),
    b.id === "neqsim" && (l == null ? void 0 : l.status) === "failed" ? o.createElement(
      g,
      { type: "danger", style: { marginTop: 8, fontSize: 12 } },
      l.error || "安装失败"
    ) : null,
    b.id === "neqsim" && (l != null && l.warning) ? o.createElement(
      g,
      { type: "warning", style: { marginTop: 8, fontSize: 12 } },
      l.warning
    ) : null
  );
}
function Qc({
  open: e,
  engineName: t,
  plan: n,
  task: r,
  error: a,
  onClose: i,
  onTaskChange: s,
  onRetry: l,
  onCompleted: o,
  onManage: d
}) {
  const c = O().React, { Modal: m, Button: u, Typography: p, Alert: y, Progress: g, Tag: b, Space: x } = O().antd, { Text: f, Paragraph: w } = p, h = c.useRef(0), v = c.useRef(!0), k = `${e}:${(n == null ? void 0 : n.engine_id) || ""}`, I = c.useRef(k);
  I.current = k;
  const [$, _] = c.useState(!1), [B, j] = c.useState(""), [E, T] = c.useState(0), L = (r == null ? void 0 : r.status) === "queued" || (r == null ? void 0 : r.status) === "running";
  c.useEffect(() => {
    _(!1), j("");
  }, [k]), c.useEffect(() => (v.current = !0, () => {
    v.current = !1, h.current += 1;
  }), []), c.useEffect(() => {
    if (!L || !r) return;
    const P = ++h.current;
    let q = !1;
    return (async () => {
      for (; !q && P === h.current; ) {
        if (await new Promise((N) => setTimeout(N, 1e3)), q || P !== h.current) return;
        try {
          const N = await qc(r.id, r.engine_id);
          if (q || P !== h.current) return;
          if (j(""), s(N), N.status === "completed") {
            o();
            return;
          }
          if (N.status === "failed") return;
        } catch (N) {
          if (q || P !== h.current) return;
          const Q = N instanceof Error ? N.message : "连接安装任务失败";
          if (/HTTP 404|not found|未找到/i.test(Q))
            try {
              const D = await Mr(r.engine_id);
              if (q || P !== h.current) return;
              D.state === "ready" ? (s({
                ...r,
                status: "completed",
                progress: 100,
                message: "依赖已就绪，已恢复安装状态。",
                error: ""
              }), o()) : D.active_task ? (s(D.active_task), T((X) => X + 1)) : s({
                ...r,
                status: "failed",
                error: "未找到此安装任务，且依赖尚未就绪，请重新发起安装。"
              });
            } catch {
              if (q || P !== h.current) return;
              j("暂时无法确认安装结果，请重新检测以恢复进度。");
            }
          else
            j(
              `连接安装任务时遇到问题。安装可能仍在后台继续，请重新检测以恢复进度。（${Q}）`
            );
          return;
        }
      }
    })(), () => {
      q = !0, h.current += 1;
    };
  }, [L, r == null ? void 0 : r.id, E, s, o]);
  const V = async () => {
    if (!(n != null && n.installable) || $ || L) return;
    const P = I.current;
    _(!0);
    try {
      const q = await Dc(n.engine_id);
      if (!v.current || I.current !== P) return;
      s(q), q.status === "completed" && o();
    } catch (q) {
      if (!v.current || I.current !== P) return;
      l(q instanceof Error ? q.message : "无法开始安装，请重试");
    } finally {
      v.current && I.current === P && _(!1);
    }
  }, M = !!(n != null && n.installable) && !L && (r == null ? void 0 : r.status) !== "completed", C = (r == null ? void 0 : r.status) === "completed", A = (r == null ? void 0 : r.status) === "failed", z = C ? c.createElement(y, {
    type: r != null && r.warning ? "warning" : "success",
    showIcon: !0,
    message: "安装完成",
    description: (r == null ? void 0 : r.warning) || (r == null ? void 0 : r.message) || "运行环境已加载，可以直接使用。"
  }) : A ? c.createElement(y, {
    type: "error",
    showIcon: !0,
    message: "安装失败",
    description: (r == null ? void 0 : r.error) || (r == null ? void 0 : r.message) || "安装失败，请重试。"
  }) : r ? c.createElement(
    "div",
    { role: "status", "aria-live": "polite", style: { marginTop: 16 } },
    c.createElement(
      x,
      { size: 8 },
      c.createElement(
        b,
        { color: L ? "processing" : "default" },
        r.status === "queued" ? "排队中" : r.status === "running" ? "安装中" : r.status
      ),
      c.createElement(f, null, r.message || "正在准备安装…")
    ),
    L ? c.createElement(
      c.Fragment,
      null,
      c.createElement(
        f,
        {
          type: "secondary",
          style: { display: "block", marginTop: 8, fontSize: 12 }
        },
        "阶段进度（非下载百分比）"
      ),
      c.createElement(g, {
        percent: r.progress ?? void 0,
        status: "active",
        showInfo: !1,
        style: { marginTop: 2, marginBottom: 0 }
      })
    ) : null,
    r.warning ? c.createElement(y, {
      style: { marginTop: 10 },
      type: "warning",
      showIcon: !0,
      message: r.warning
    }) : null
  ) : null;
  return c.createElement(
    m,
    {
      title: `${t} · 运行环境`,
      open: e,
      onCancel: i,
      width: "min(520px, calc(100vw - 32px))",
      destroyOnHidden: !1,
      footer: C ? c.createElement(
        u,
        {
          type: "primary",
          onClick: i,
          "aria-label": "关闭安装完成提示"
        },
        "关闭"
      ) : A ? c.createElement(
        x,
        null,
        c.createElement(u, { onClick: i }, "关闭"),
        c.createElement(
          u,
          {
            type: "primary",
            onClick: V,
            disabled: !(n != null && n.installable),
            loading: $,
            "aria-label": "重试安装"
          },
          "重试安装"
        )
      ) : r ? c.createElement(
        u,
        { onClick: i, "aria-label": "关闭安装进度" },
        "后台继续，关闭窗口"
      ) : n && !n.installable && n.state !== "ready" ? c.createElement(
        c.Fragment,
        null,
        c.createElement(u, { onClick: i }, "关闭"),
        c.createElement(
          u,
          { onClick: d, "aria-label": "前往工具或技能管理入口" },
          "前往管理入口"
        )
      ) : (n == null ? void 0 : n.state) === "ready" ? c.createElement(
        u,
        { type: "primary", onClick: i },
        "关闭"
      ) : c.createElement(
        x,
        null,
        c.createElement(u, { onClick: i }, "取消"),
        c.createElement(
          u,
          {
            type: "primary",
            disabled: !M || $,
            loading: $,
            onClick: V,
            "aria-label": "开始安装运行环境"
          },
          "开始安装"
        )
      )
    },
    a ? c.createElement(y, {
      type: "error",
      showIcon: !0,
      message: "运行环境操作未完成",
      description: a,
      action: c.createElement(
        u,
        {
          size: "small",
          onClick: () => l(),
          "aria-label": "重新检测运行环境"
        },
        "重新检测"
      )
    }) : null,
    B ? c.createElement(y, {
      style: { marginTop: 12 },
      type: "warning",
      showIcon: !0,
      message: B,
      action: c.createElement(
        u,
        {
          size: "small",
          onClick: () => {
            j(""), T((P) => P + 1), l();
          },
          "aria-label": "重新检测安装任务"
        },
        "重新检测"
      )
    }) : null,
    n ? c.createElement(
      c.Fragment,
      null,
      c.createElement(
        w,
        { style: { marginBottom: 12 } },
        n.state === "ready" ? "运行环境已就绪，可以直接使用。" : n.installable ? "将按需下载以下运行环境，验证通过后自动加载。安装期间可以关闭窗口，稍后继续查看进度。" : n.message || "此运行环境当前无法由软件安装。"
      ),
      n.packages.length ? c.createElement(
        "div",
        {
          style: {
            padding: 12,
            borderRadius: 8,
            background: "var(--app-fill-faint, rgba(127,127,127,.07))"
          }
        },
        c.createElement(
          f,
          {
            strong: !0,
            style: { display: "block", marginBottom: 6 }
          },
          "依赖清单"
        ),
        ...n.packages.map(
          (P) => c.createElement(
            "div",
            {
              key: P,
              style: {
                fontFamily: "monospace",
                fontSize: 13,
                lineHeight: "21px",
                overflowWrap: "anywhere"
              }
            },
            P
          )
        )
      ) : c.createElement(y, {
        type: n.installable ? "info" : "warning",
        showIcon: !0,
        message: n.message || "没有可列出的安装依赖。"
      }),
      C || n.state === "ready" ? c.createElement(y, {
        style: { marginTop: 12 },
        type: "success",
        showIcon: !0,
        message: "运行环境已就绪"
      }) : null,
      !n.installable && n.state !== "ready" ? c.createElement(y, {
        style: { marginTop: 12 },
        type: "warning",
        showIcon: !0,
        message: n.message || "当前环境不支持自动安装，请前往工具或技能管理入口处理。"
      }) : null
    ) : null,
    z
  );
}
function Kc({
  onNavigateToMcp: e,
  onNavigateToTools: t,
  onNavigateToSkills: n
} = {}) {
  var Ie, xe;
  const r = O().React, { useState: a, useEffect: i, useCallback: s, useMemo: l, useRef: o } = r, {
    Spin: d,
    Empty: c,
    Button: m,
    message: u,
    Row: p,
    Col: y,
    Input: g
  } = O().antd, { ReloadOutlined: b, SearchOutlined: x } = O().antdIcons || {}, f = (xe = (Ie = O()).useSelectedAgent) == null ? void 0 : xe.call(Ie), w = (f == null ? void 0 : f.id) || "default", [h, v] = a([]), [k, I] = a(!0), [$, _] = a(""), [B, j] = a(!1), [E, T] = a(null), [L, V] = a({ general: !0 }), [M, C] = a(null), [A, z] = a(
    null
  ), [P, q] = a(
    null
  ), [U, N] = a(""), [Q, D] = a(!1), X = o(w);
  X.current = w;
  const Y = o(E);
  Y.current = E;
  const re = o(0);
  i(
    () => () => {
      re.current += 1;
    },
    []
  );
  const se = s(async (ge = !1, te = !1) => {
    var ce, he;
    te || I(!0);
    const ne = te && typeof window < "u" ? {
      x: window.scrollX,
      y: window.scrollY,
      drawerBody: typeof document < "u" ? document.querySelector(
        ".ugsci-domain-engine-detail-drawer .ant-drawer-body"
      ) : null,
      drawerTop: typeof document < "u" && ((ce = document.querySelector(
        ".ugsci-domain-engine-detail-drawer .ant-drawer-body"
      )) == null ? void 0 : ce.scrollTop) || 0
    } : null, J = () => {
      if (!ne || typeof window > "u") return;
      const Z = () => {
        var ve;
        window.scrollTo(ne.x, ne.y), (ve = ne.drawerBody) != null && ve.isConnected && (ne.drawerBody.scrollTop = ne.drawerTop);
      };
      typeof window.requestAnimationFrame == "function" ? window.requestAnimationFrame(Z) : Z();
    }, R = X.current;
    try {
      const [Z, ve, ee] = await Promise.all([
        Hc(ge),
        Vc(R, ge),
        Fc(R, ge)
      ]);
      if (R !== X.current) return;
      const we = [];
      for (const W of Z)
        try {
          let be = null;
          if (W.engine.provider.kind === "driver") {
            const Pe = W.engine.provider.id;
            be = ve.get(Pe) || null;
          }
          we.push(Gc(W, be, ee));
        } catch {
        }
      v(we);
      const Te = (he = Y.current) == null ? void 0 : he.definition.id;
      if (Te) {
        const W = we.find((be) => be.definition.id === Te);
        W && (Y.current = W, T(W));
      }
      J();
    } catch (Z) {
      const ve = Z instanceof Error ? Z.message : "加载领域引擎失败";
      u.error(ve), te || v([]);
    } finally {
      te || I(!1);
    }
  }, []);
  i(() => {
    se();
  }, [w, se]);
  const K = l(() => {
    if (!$.trim()) return h;
    const ge = $.trim().toLowerCase();
    return h.filter(
      (te) => {
        var ne, J, R;
        return Ar(te.definition.domain, te.definition.id).title.toLowerCase().includes(ge) || te.definition.name.toLowerCase().includes(ge) || te.definition.domain.toLowerCase().includes(ge) || te.definition.description.toLowerCase().includes(ge) || [
          ((ne = pn[te.definition.id]) == null ? void 0 : ne.description) || "",
          ((J = pn[te.definition.id]) == null ? void 0 : J.inputs) || "",
          ((R = pn[te.definition.id]) == null ? void 0 : R.outputs) || ""
        ].some((ce) => ce.toLowerCase().includes(ge)) || te.definition.tags.some((ce) => ce.toLowerCase().includes(ge)) || te.definition.operations.some((ce) => {
          const he = hs(ce);
          return [
            ce.name,
            ce.id,
            ce.description,
            ...ce.tool_names,
            he.description,
            he.inputs,
            he.outputs,
            he.limitations || ""
          ].some((Z) => Z.toLowerCase().includes(ge));
        });
      }
    );
  }, [h, $]), pe = l(
    () => Bn.map((ge) => ({
      ...ge,
      views: K.filter(
        (te) => Ar(te.definition.domain, te.definition.id).key === ge.key
      )
    })).filter((ge) => ge.views.length > 0),
    [K]
  ), fe = s(() => {
    se(!0);
  }, [se]), F = s((ge) => {
    Y.current = ge, T(ge), j(!0);
  }, []), H = s(() => {
    j(!1), e == null || e();
  }, [e]), me = s(
    (ge) => {
      j(!1), t == null || t(ge);
    },
    [t]
  ), _e = s(() => {
    j(!1), n == null || n();
  }, [n]), Ee = s(async (ge) => {
    C(ge), z(null), q(null), N(""), D(!0);
    const te = ++re.current;
    try {
      const ne = await Mr(ge.definition.id);
      if (te !== re.current) return;
      z(ne), q(ne.active_task);
    } catch (ne) {
      if (te !== re.current) return;
      N(ne instanceof Error ? ne.message : "读取运行环境失败");
    }
  }, []), oe = s(
    async (ge) => {
      if (ge) {
        N(ge);
        return;
      }
      if (!M) return;
      N("");
      const te = ++re.current;
      try {
        const ne = await Mr(
          M.definition.id
        );
        if (te !== re.current) return;
        z(ne), q(ne.active_task);
      } catch (ne) {
        if (te !== re.current) return;
        N(
          ne instanceof Error ? ne.message : "读取运行环境失败"
        );
      }
    },
    [M]
  ), Ce = s(() => {
    se(!0, !0);
  }, [se]), ke = s(
    (ge) => {
      ge.definition.provider.kind === "driver" || ge.definition.source === "mcp" ? H() : ge.definition.source === "library" || ge.definition.provider.kind === "skill" ? _e() : me("builtin");
    },
    [H, _e, me]
  );
  return r.createElement(
    "div",
    { className: "ugsci-capability-section", "data-focused": B },
    // Action bar
    r.createElement(
      "div",
      {
        style: {
          marginBottom: 16,
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap"
        }
      },
      r.createElement(g, {
        placeholder: "搜索领域引擎...",
        prefix: x ? r.createElement(x) : void 0,
        value: $,
        onChange: (ge) => {
          const te = ge.target.value;
          _(te), V(te.trim() ? {} : { general: !0 });
        },
        allowClear: !0,
        style: { maxWidth: 280 }
      }),
      r.createElement(
        m,
        {
          icon: b ? r.createElement(b) : void 0,
          onClick: fe,
          loading: k
        },
        "刷新"
      )
    ),
    // Content
    k ? r.createElement(
      "div",
      { style: { textAlign: "center", padding: 60 } },
      r.createElement(d, {
        size: "large",
        tip: "正在加载领域引擎..."
      })
    ) : K.length === 0 ? r.createElement(c, {
      description: $ ? "无匹配引擎" : "暂无领域引擎"
    }) : r.createElement(
      "div",
      null,
      ...pe.map((ge) => {
        const te = !!L[ge.key];
        return r.createElement(
          "div",
          { key: ge.key, style: { marginBottom: 20 } },
          r.createElement(
            m,
            {
              type: "text",
              onClick: () => V((ne) => ({
                ...ne,
                [ge.key]: !ne[ge.key]
              })),
              "aria-expanded": !te,
              style: {
                fontWeight: 600,
                fontSize: 14,
                marginBottom: 8,
                paddingInline: 0
              }
            },
            `${te ? "▸" : "▾"} ${ge.title} (${ge.views.length})`
          ),
          te ? null : r.createElement(
            p,
            { gutter: [12, 12], align: "top" },
            ...ge.views.map(
              (ne) => r.createElement(
                y,
                {
                  key: ne.definition.id,
                  xs: 24,
                  sm: 12,
                  md: 12,
                  lg: 12,
                  style: { display: "flex", minWidth: 0 }
                },
                r.createElement(Zc, {
                  view: ne,
                  onDetails: () => F(ne),
                  onInstall: () => void Ee(ne),
                  onConfigure: () => ke(ne),
                  onRefresh: () => void se(!0),
                  installTask: (M == null ? void 0 : M.definition.id) === ne.definition.id ? P : null
                })
              )
            )
          )
        );
      })
    ),
    // Detail drawer
    r.createElement(Jc, {
      view: E,
      open: B,
      onClose: () => j(!1),
      onNavigateToMcp: H,
      onNavigateToTools: me,
      onNavigateToSkills: _e,
      onInstallNeqsim: () => {
        E && Ee(E);
      },
      neqsimInstallState: (P == null ? void 0 : P.engine_id) === "neqsim" ? { ...P, progress: P.progress ?? 0 } : null
    }),
    r.createElement(Qc, {
      open: Q,
      engineName: (M == null ? void 0 : M.definition.name) || "领域引擎",
      plan: A,
      task: P,
      error: U,
      onClose: () => {
        re.current += 1, D(!1);
      },
      onTaskChange: q,
      onRetry: oe,
      onCompleted: Ce,
      onManage: () => {
        re.current += 1, D(!1), M && ke(M);
      }
    })
  );
}
const Xc = $c, vs = /* @__PURE__ */ new Set(["tools", "engines", "skills"]);
function Yc(e) {
  try {
    const t = new URLSearchParams(window.location.search).get("tab");
    return t && vs.has(t) ? t : e;
  } catch {
    return e;
  }
}
function ai(e) {
  try {
    const t = new URL(window.location.href);
    t.searchParams.set("tab", e), window.history.replaceState(
      {},
      "",
      `${t.pathname}${t.search}${t.hash}`
    );
  } catch {
  }
}
function $r({ page: e }) {
  const t = O().React, { useEffect: n, useState: r } = t, { Alert: a, Spin: i } = O().antd, [s, l] = r(null), [o, d] = r("");
  if (n(() => {
    let m = !0;
    const u = O().loadBuiltinPage;
    return l(null), u ? (d(""), u(e).then((p) => {
      m && l(() => p);
    }).catch((p) => {
      m && d(
        p instanceof Error ? p.message : "加载原生管理页面失败"
      );
    }), () => {
      m = !1;
    }) : (d("当前 QwenPaw 版本不支持原生页面嵌入"), () => {
      m = !1;
    });
  }, [e]), o)
    return t.createElement(a, {
      type: "error",
      showIcon: !0,
      message: "原生管理功能加载失败",
      description: o
    });
  if (!s)
    return t.createElement(
      "div",
      { style: { padding: 56, textAlign: "center" } },
      t.createElement(
        i,
        { tip: "正在加载原生管理功能..." },
        t.createElement("div", { style: { minHeight: 24 } })
      )
    );
  const c = e === "mcp" ? {
    title: "MCP 接入",
    description: "连接外部工具、数据服务与计算能力，扩展当前专家的可调用范围",
    managedTitle: "已接入服务",
    managedDescription: "启用后可由当前专家调用，并可按工具配置访问权限",
    create: "接入 MCP 服务"
  } : void 0;
  return t.createElement(s, { embedded: !0, embeddedLabels: c });
}
function ed({
  activeSubTab: e,
  onSubTabChange: t
}) {
  const n = O().React, { Tabs: r } = O().antd;
  return n.createElement(r, {
    activeKey: e,
    onChange: t,
    items: [
      {
        key: "mcp",
        label: "MCP 接入",
        children: n.createElement($r, { page: "mcp" })
      },
      {
        key: "builtin",
        label: "平台内置工具",
        children: n.createElement($r, { page: "tools" })
      }
    ]
  });
}
function td({
  onNavigateToMcp: e,
  onNavigateToTools: t,
  onNavigateToSkills: n
} = {}) {
  const r = O().React, { Tabs: a } = O().antd;
  return r.createElement(a, {
    defaultActiveKey: "simulation",
    className: "ugsci-engine-tabs",
    items: [
      {
        key: "simulation",
        label: "仿真软件",
        children: r.createElement(jc)
      },
      {
        key: "domain",
        label: "领域计算",
        children: r.createElement(
          Kc,
          {
            onNavigateToMcp: e,
            onNavigateToTools: t,
            onNavigateToSkills: n
          }
        )
      },
      {
        key: "runtime",
        label: "运行服务",
        children: r.createElement($r, { page: "acp" })
      }
    ]
  });
}
function Es({
  initialTab: e = "engines"
} = {}) {
  var h, v, k, I;
  const t = O().React, { useEffect: n, useState: r } = t, { Tabs: a, Select: i } = O().antd, { RocketOutlined: s, ToolOutlined: l, ThunderboltOutlined: o } = O().antdIcons || {}, d = (v = (h = O()).useSelectedAgent) == null ? void 0 : v.call(h), c = (I = (k = O()).useAgentDisplayName) == null ? void 0 : I.call(k), m = (d == null ? void 0 : d.id) || "default", [u, p] = r([]);
  n(() => {
    let $ = !0;
    return _n().then((_) => {
      $ && p(_);
    }).catch(() => {
    }), () => {
      $ = !1;
    };
  }, []);
  const [y, g] = r(
    () => Yc(e)
  ), [b, x] = r("mcp");
  n(() => {
    try {
      const $ = new URLSearchParams(window.location.search).get("tab");
      $ && !vs.has($) && ai(y);
    } catch {
    }
  }, [y]);
  const f = ($) => {
    g($), ai($);
  }, w = ($, _) => t.createElement(
    "span",
    { style: { display: "inline-flex", alignItems: "center", gap: 6 } },
    _ ? t.createElement(_, { style: { fontSize: 14 } }) : null,
    $
  );
  return t.createElement(
    "div",
    { className: "ugsci-capabilities" },
    t.createElement("style", null, Ic),
    t.createElement(Yn, {
      title: "工具与技能",
      subtitle: "管理当前专家可调用的引擎、工具、运行服务与专业技能"
    }),
    t.createElement(
      "div",
      { className: "ugsci-capability-context" },
      t.createElement(
        "label",
        { htmlFor: "ugsci-capability-agent" },
        "配置对象"
      ),
      t.createElement(i, {
        id: "ugsci-capability-agent",
        "aria-label": "配置对象",
        value: m,
        style: { minWidth: 180, maxWidth: "100%" },
        options: u.length ? u.map(($) => ({
          value: $.id,
          label: (c == null ? void 0 : c($)) || Fr($.name) || $.id
        })) : [
          {
            value: m,
            label: (c == null ? void 0 : c({ id: m, name: "" })) || m
          }
        ],
        onChange: ($) => {
          var _, B;
          return (B = (_ = O()).setSelectedAgent) == null ? void 0 : B.call(_, $);
        }
      })
    ),
    t.createElement(a, {
      activeKey: y,
      onChange: ($) => f($),
      items: [
        {
          key: "engines",
          label: w("计算引擎", s),
          children: t.createElement(
            td,
            {
              onNavigateToMcp: () => {
                x("mcp"), f("tools");
              },
              onNavigateToTools: ($) => {
                x($ || "mcp"), f("tools");
              },
              onNavigateToSkills: () => f("skills")
            }
          )
        },
        {
          key: "tools",
          label: w("工具", l),
          children: t.createElement(ed, {
            activeSubTab: b,
            onSubTabChange: x
          })
        },
        {
          key: "skills",
          label: w("技能", o),
          children: t.createElement(Xc, {
            embedded: !0
          })
        }
      ]
    })
  );
}
const ws = Es;
function nd() {
  return O().React.createElement(ws, {
    initialTab: "tools"
  });
}
function rd() {
  return O().React.createElement(ws, {
    initialTab: "skills"
  });
}
function Tt(e) {
  if (e)
    try {
      const t = new URL(e);
      if (t.username || t.password) return;
      if (t.protocol === "https:" || t.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(t.hostname))
        return t.href;
    } catch {
    }
}
function ad(e, t = !1) {
  const n = String(e || "").trim().toLowerCase().replace(/[-_]/g, "");
  if (n === "sse") return "sse";
  if (n === "stdio") return "stdio";
  if (n === "streamablehttp" || n === "http" || !n && t)
    return "streamable_http";
  if (!n) return "stdio";
  throw new Error("不支持的 MCP 连接方式，请检查目录配置");
}
function id(e) {
  return [
    ...new Set(
      [
        ...JSON.stringify(e).matchAll(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g)
      ].map((t) => t[1])
    )
  ];
}
function sd(e, t) {
  const n = (i, s = !1) => i.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (l, o) => {
    const d = t[o];
    if (!(d != null && d.trim())) throw new Error(`请填写配置项：${o}`);
    return s ? encodeURIComponent(d) : d;
  });
  let r = e.url;
  if (r) {
    const i = r.indexOf("?");
    r = i < 0 ? n(r) : n(r.slice(0, i)) + "?" + n(r.slice(i + 1), !0);
    const s = new URL(r);
    if (!["https:", "http:"].includes(s.protocol) || s.username || s.password)
      throw new Error("请输入有效的 HTTP MCP 地址");
    if (s.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(s.hostname))
      throw new Error("远程 MCP 请使用 HTTPS 地址");
    if (s.hash) throw new Error("MCP 地址不能包含片段标识");
  }
  const a = Object.fromEntries(
    Object.entries(e.headers || {}).map(([i, s]) => {
      const l = n(s);
      if (/[\r\n]/.test(i + l)) throw new Error("请求头不能包含换行");
      return [i, l];
    })
  );
  return {
    ...e,
    url: r,
    command: n(e.command || ""),
    args: (e.args || []).map((i) => n(i)),
    cwd: n(e.cwd || ""),
    headers: a,
    env: Object.fromEntries(
      Object.entries(e.env || {}).map(([i, s]) => [
        i,
        n(s)
      ])
    )
  };
}
function od(e, t = Date.now, n = 6e4) {
  const r = /* @__PURE__ */ new Map(), a = /* @__PURE__ */ new Map(), i = /* @__PURE__ */ new Set();
  function s(l, o, d) {
    const c = a.get(l);
    if (c)
      return !o || c.refresh ? c.promise : c.promise.then(
        () => s(l, !0, d),
        () => s(l, !0, d)
      );
    let m = !1;
    const u = Promise.resolve().then(async () => {
      const p = await e(l, o);
      if (!p.ok)
        throw new Error(`OSS fetch failed (${p.status}): ${l}`);
      const y = await p.text(), g = JSON.parse(y), b = r.get(l);
      if (r.set(l, { value: g, text: y, at: t() }), m = !o && p.headers.get("X-QwenPaw-Cache") === "stale", d && (b == null ? void 0 : b.text) !== y)
        for (const x of i) x();
      return g;
    }).catch((p) => {
      const y = r.get(l);
      throw y && (y.at = t() - n + Math.min(15e3, n)), p;
    }).finally(() => {
      var p;
      ((p = a.get(l)) == null ? void 0 : p.promise) === u && a.delete(l), m && s(l, !0, !0).catch(() => {
      });
    });
    return a.set(l, { promise: u, refresh: o }), u;
  }
  return {
    get(l, o = !1) {
      const d = r.get(l);
      return d && !o ? (t() - d.at >= n && s(l, !0, !0).catch(() => {
      }), Promise.resolve(d.value)) : s(l, o, !1);
    },
    subscribe(l) {
      return i.add(l), () => {
        i.delete(l);
      };
    }
  };
}
const ii = {
  BRAVE_API_KEY: {
    label: "Brave API Key",
    help: "在 Brave Search API 官网注册获取",
    link: "https://brave.com/search/api/",
    isSecret: !0
  },
  GITHUB_PERSONAL_ACCESS_TOKEN: {
    label: "GitHub Personal Access Token",
    help: "GitHub Settings → Developer settings → Personal access tokens",
    link: "https://github.com/settings/tokens",
    isSecret: !0
  },
  GITLAB_PERSONAL_ACCESS_TOKEN: {
    label: "GitLab Personal Access Token",
    help: "GitLab User Settings → Access Tokens",
    link: "https://gitlab.com/-/user_settings/personal_access_tokens",
    isSecret: !0
  },
  GITLAB_API_URL: {
    label: "GitLab API URL",
    help: "默认为 https://gitlab.com/api/v4，自建实例请修改",
    isSecret: !1
  },
  EVERART_API_KEY: {
    label: "EverArt API Key",
    help: "在 EverArt 官网获取 API Key",
    link: "https://everart.ai/",
    isSecret: !0
  },
  SLACK_BOT_TOKEN: {
    label: "Slack Bot Token",
    help: "以 xoxb- 开头，在 Slack App 设置中获取",
    link: "https://api.slack.com/apps",
    isSecret: !0
  },
  SLACK_TEAM_ID: {
    label: "Slack Team ID",
    help: "在 Slack 工作区设置中查看 Team ID",
    isSecret: !1
  },
  POSTGRES_CONNECTION_STRING: {
    label: "PostgreSQL 连接串",
    help: "格式: postgresql://user:password@host:port/dbname",
    isSecret: !0
  }
}, jn = "ugsci.market.githubSources", si = "https://github.com/anthropics/skills/tree/main/skills", xs = "https://ugsci-awesome-tools.oss-cn-beijing.aliyuncs.com", ld = `${xs}/skills`;
function cd(e) {
  const t = e.replace(/^\/+/, "");
  return Gi(`/plugins/oss-proxy?path=${encodeURIComponent(t)}`);
}
function En(e, t = !1) {
  const n = e.replace(/^\/+/, "");
  return gt(
    `/plugins/oss-proxy?path=${encodeURIComponent(n)}${t ? "&refresh=true" : ""}`,
    { cache: t ? "no-store" : "no-cache" }
  );
}
const _s = od(En), dd = _s.subscribe;
async function Yr(e, t = !1) {
  const n = e.replace(/^\/+/, "");
  if (/^(skills|mcp|agents)\/manifest\.json$/.test(n))
    return _s.get(n, t);
  const r = await En(n, t);
  if (!r.ok)
    throw new Error(`OSS fetch failed (${r.status}): ${n}`);
  return await r.json();
}
function Wt(e) {
  return {
    domain: "领域",
    research: "科研与文献",
    workflow: "工作流",
    computation: "计算与数据",
    integration: "集成与工具",
    type: "类型",
    capability: "能力",
    tooling: "工具链"
  }[e] || e;
}
function ud(e) {
  var i, s, l, o;
  const t = {}, n = e.config || {};
  for (const d of /* @__PURE__ */ new Set([
    ...e.env || [],
    ...id(n)
  ]))
    t[d] = `your-${d.toLowerCase().replace(/_/g, "-")}`;
  for (const [d, c] of Object.entries(n.env || {}))
    t[d] || (t[d] = c);
  let r = "🔌";
  const a = (e.icon || "").toLowerCase();
  return a.includes("folder") ? r = "📁" : a.includes("git") ? r = "🌿" : a.includes("github") ? r = "🐙" : a.includes("database") || a.includes("postgres") || a.includes("sqlite") ? r = "🗄️" : a.includes("search") || a.includes("brave") ? r = "🔍" : a.includes("browser") || a.includes("puppeteer") ? r = "🎭" : a.includes("memory") || a.includes("brain") ? r = "🧠" : a.includes("file") || a.includes("fetch") ? r = "🌐" : a.includes("slack") ? r = "💬" : a.includes("google") ? r = "📁" : a.includes("notion") ? r = "📝" : a.includes("jupyter") ? r = "📊" : a.includes("science") || a.includes("flask") ? r = "🔬" : a.includes("book") || a.includes("arxiv") ? r = "📚" : a.includes("patent") && (r = "📜"), {
    id: e.id,
    name: e.name,
    emoji: r,
    iconUrl: e.icon_url ? cd(e.icon_url) : void 0,
    category: e.category ? Wt(e.category) : "",
    description: e.description,
    transport: ad(
      e.transport || n.transport || n.type,
      !!n.url
    ),
    url: n.url,
    headers: n.headers,
    cwd: n.cwd,
    source: e.source,
    authType: (i = e.auth) == null ? void 0 : i.type,
    setupUrl: (s = e.auth) == null ? void 0 : s.setup_url,
    availability: e.availability,
    requirements: e.requirements,
    limitations: e.limitations,
    inputHints: e.input_hints,
    command: ((l = e.config) == null ? void 0 : l.command) || "",
    args: ((o = e.config) == null ? void 0 : o.args) || [],
    env: Object.keys(t).length > 0 ? t : void 0
  };
}
const Ss = "ugsci.market.mcpSources", ks = "ugsci.market.expertSources";
function Cs(e, t) {
  try {
    const n = localStorage.getItem(e);
    if (!n) return [];
    const r = JSON.parse(n);
    return Array.isArray(r) ? r.filter(
      (a) => a && typeof a.id == "string" && typeof a.label == "string" && typeof a.url == "string"
    ).map((a) => ({
      id: a.id,
      label: a.label,
      url: a.url,
      enabled: a.enabled !== !1,
      type: t
    })) : [];
  } catch {
    return [];
  }
}
function Ts(e, t) {
  try {
    localStorage.setItem(e, JSON.stringify(t));
  } catch {
  }
}
function md() {
  return Cs(Ss, "mcp");
}
function In(e) {
  Ts(Ss, e);
}
function pd() {
  return Cs(ks, "expert");
}
function zn(e) {
  Ts(ks, e);
}
function Ms(e) {
  try {
    const t = new URL(e.trim()), n = t.hostname.toLowerCase();
    let r;
    if (n === "github.com" || n === "www.github.com")
      r = "github";
    else if (n === "gitee.com" || n === "www.gitee.com")
      r = "gitee";
    else
      return null;
    const a = t.pathname.split("/").filter((d) => d.length > 0);
    if (a.length < 2) return null;
    const i = decodeURIComponent(a[0]), s = decodeURIComponent(a[1]);
    let l = "main", o = "";
    return a.length >= 4 && (a[2] === "tree" || a[2] === "blob") ? (l = decodeURIComponent(a[3]), a.length > 4 && (o = a.slice(4).map(decodeURIComponent).join("/"))) : a.length > 2 && (o = a.slice(2).map(decodeURIComponent).join("/")), o = o.replace(/\/+$/, "").replace(/^\/+/, ""), {
      owner: i,
      repo: s,
      ref: l || "main",
      skillsPath: o,
      label: `${i}/${s}`,
      platform: r
    };
  } catch {
    return null;
  }
}
function Is(e, t, n, r = "github") {
  return r === "oss" ? `oss:${e}/${n || "/"}` : `${r}:${e}/${t}:${n || "/"}`;
}
function gd(e) {
  try {
    const t = new URL(e.trim()), n = t.hostname.toLowerCase(), r = n.match(
      /^([a-z0-9][a-z0-9-]{1,61}[a-z0-9])\.oss-([a-z0-9-]+)\.aliyuncs\.com$/
    );
    if (!r) return null;
    const a = r[1], i = `${t.protocol}//${n}`, s = decodeURIComponent(t.pathname).replace(/^\/+/, "").replace(/\/+$/, "");
    return s ? {
      endpoint: i,
      prefix: s,
      label: "UGSci",
      platform: "oss"
    } : null;
  } catch {
    return null;
  }
}
function fd() {
  try {
    const e = localStorage.getItem(jn);
    if (!e) {
      const r = [], a = Ms(si);
      return a && r.push({
        id: Is(
          a.owner,
          a.repo,
          a.skillsPath,
          a.platform
        ),
        url: si,
        label: a.label,
        owner: a.owner,
        repo: a.repo,
        ref: a.ref,
        skillsPath: a.skillsPath,
        enabled: !1,
        platform: a.platform
      }), localStorage.setItem(jn, JSON.stringify(r)), r;
    }
    const t = JSON.parse(e);
    if (!Array.isArray(t)) return [];
    const n = t.filter(
      (r) => r && typeof r.id == "string" && (typeof r.owner == "string" || r.platform === "oss") && !(r.platform === "oss" && r.url === ld)
    ).map((r) => ({
      ...r,
      platform: r.platform || "github",
      owner: r.owner || "",
      repo: r.repo || "",
      ref: r.ref || "",
      skillsPath: r.skillsPath || ""
    }));
    return n.length !== t.length && localStorage.setItem(jn, JSON.stringify(n)), n;
  } catch {
    return [];
  }
}
function An(e) {
  try {
    localStorage.setItem(jn, JSON.stringify(e));
  } catch {
  }
}
function yd(e) {
  const t = e.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!t) return {};
  const n = t[1], r = {}, a = n.split(`
`);
  let i = "";
  for (const s of a) {
    const l = s.match(/^(\w[\w-]*)\s*:\s*(.*)$/);
    if (l) {
      i = l[1];
      let o = l[2].trim();
      (o.startsWith('"') && o.endsWith('"') || o.startsWith("'") && o.endsWith("'")) && (o = o.slice(1, -1)), i === "name" ? r.name = o : i === "description" ? r.description = o : i === "version" ? r.version = o : i === "author" && (r.author = o);
    }
  }
  return r;
}
async function hd(e) {
  const t = e.platform === "gitee", n = e.skillsPath ? encodeURIComponent(e.skillsPath).replace(/%2F/g, "/") : "", r = t ? `https://gitee.com/api/v5/repos/${e.owner}/${e.repo}/contents/${n}?ref=${encodeURIComponent(e.ref)}` : `https://api.github.com/repos/${e.owner}/${e.repo}/contents/${n}?ref=${encodeURIComponent(e.ref)}`, a = {
    Accept: t ? "application/json" : "application/vnd.github+json"
  };
  t && e.accessToken && (a.Authorization = `token ${e.accessToken}`);
  const i = await fetch(r, {
    headers: a
  });
  if (!i.ok)
    throw new Error(
      `${t ? "Gitee" : "GitHub"} API ${i.status}: ${e.label} (${e.skillsPath || "/"})`
    );
  const s = await i.json();
  if (!Array.isArray(s)) return [];
  const l = s.filter((d) => d.type === "dir" && d.name);
  return await Promise.all(
    l.map(async (d) => {
      const c = e.skillsPath ? e.skillsPath + "/" : "", m = t ? `https://gitee.com/${e.owner}/${e.repo}/raw/${e.ref}/${c}${d.name}/SKILL.md` : `https://raw.githubusercontent.com/${e.owner}/${e.repo}/${e.ref}/${c}${d.name}/SKILL.md`, u = t ? `https://gitee.com/${e.owner}/${e.repo}/tree/${e.ref}/${c}${d.name}` : `https://github.com/${e.owner}/${e.repo}/tree/${e.ref}/${c}${d.name}`, p = {
        sourceId: e.id,
        sourceLabel: e.label,
        name: d.name,
        description: "",
        source_url: u,
        html_url: u,
        version: null,
        author: null
      };
      try {
        const y = {};
        t && e.accessToken && (y.Authorization = `token ${e.accessToken}`);
        const g = await fetch(m, {
          headers: y
        });
        if (!g.ok) return p;
        const b = await g.text(), x = yd(b);
        return {
          ...p,
          name: x.name || d.name,
          description: x.description || "",
          version: x.version || null,
          author: x.author || null
        };
      } catch {
        return p;
      }
    })
  );
}
async function bd(e) {
  const t = gd(e.url);
  if (!t)
    throw new Error(`Invalid OSS URL: ${e.url}`);
  const { endpoint: n, prefix: r } = t, a = r.split("/").map(encodeURIComponent).join("/"), i = await En(`${a}/manifest.json`);
  if (!i.ok)
    throw new Error(`无法获取技能列表: manifest.json (${i.status})`);
  const s = await i.json(), l = [];
  if (s && s.tag_groups && typeof s.tag_groups == "object")
    for (const [c, m] of Object.entries(s.tag_groups))
      Array.isArray(m) && l.push({
        id: c,
        label: Wt(c),
        tags: m
      });
  const o = [];
  function d(c, m) {
    for (const u of c) {
      if (u.type === "collection" && Array.isArray(u.children)) {
        d(u.children, u.name);
        continue;
      }
      const p = u.path || u.name || "";
      if (!p) continue;
      const y = p.split("/").map(encodeURIComponent).join("/"), g = `${n}/${a}/${y}`;
      let b = null;
      if (u.metadata) {
        const f = u.metadata.match(/version:\s*"?([\d.]+)"?/);
        f && (b = f[1]);
      }
      const x = m ? `${e.label}/${m}` : e.label;
      o.push({
        sourceId: e.id,
        sourceLabel: e.label,
        sourcePath: x,
        name: u.name || p.split("/").pop() || p,
        description: u.description || "",
        source_url: g,
        html_url: g,
        version: b,
        author: null,
        tag: u.tag || void 0,
        isOfficial: !0
      });
    }
  }
  if (Array.isArray(s) ? d(
    s.map(
      (c) => typeof c == "string" ? { name: c, path: c } : c
    )
  ) : s && Array.isArray(s.skills) && d(s.skills), o.length === 0)
    throw new Error(
      `manifest.json 中未找到技能。请检查 ${e.url}/manifest.json`
    );
  return { skills: o, categories: l };
}
async function vd(e = !1) {
  const t = await Yr("mcp/manifest.json", e), n = [], r = {};
  if (t.tag_groups && typeof t.tag_groups == "object")
    for (const [i, s] of Object.entries(t.tag_groups))
      Array.isArray(s) && (r[i] = s, n.push({
        id: i,
        label: Wt(i),
        tags: s
      }));
  return { servers: (t.servers || []).map((i) => {
    var o, d, c;
    let s = "";
    const l = i.tags || [];
    for (const [m, u] of Object.entries(r))
      if (u.some((p) => l.includes(p))) {
        s = m;
        break;
      }
    return {
      id: i.id || i.name,
      name: i.name || i.id,
      description: i.description || "",
      tags: l,
      transport: i.transport || ((o = i.config) == null ? void 0 : o.transport) || ((d = i.config) == null ? void 0 : d.type) || ((c = i.config) != null && c.url ? "streamable_http" : "stdio"),
      input_hints: i.input_hints,
      requirements: i.requirements,
      limitations: i.limitations,
      auth: i.auth,
      availability: i.availability,
      config: i.config,
      env: Array.isArray(i.env) ? i.env : void 0,
      source: i.source,
      icon: i.icon,
      icon_url: i.icon_url || i.icon_path || void 0,
      category: s
    };
  }), categories: n };
}
async function Ed(e = !1) {
  const t = await Yr("skills/manifest.json", e), n = [], r = /* @__PURE__ */ new Set();
  function a(i, s) {
    for (const l of i) {
      if ((l == null ? void 0 : l.type) === "collection" && Array.isArray(l.children)) {
        a(l.children, l.name || s);
        continue;
      }
      const o = String((l == null ? void 0 : l.path) || (l == null ? void 0 : l.name) || "").trim();
      if (!o) continue;
      const d = o.split("/").map(encodeURIComponent).join("/"), c = `${xs}/skills/${d}`, m = typeof l.tag == "string" && l.tag.trim() ? l.tag.trim() : void 0;
      m && r.add(m);
      let u = null;
      if (typeof l.metadata == "string") {
        const p = l.metadata.match(/version:\s*"?([\d.]+)"?/);
        p && (u = p[1]);
      }
      n.push({
        sourceId: "oss:ugsci-official",
        sourceLabel: "UGSci",
        sourcePath: s ? `UGSci/${s}` : "UGSci",
        name: l.name || o.split("/").pop() || o,
        description: l.description || "",
        source_url: c,
        html_url: c,
        version: u,
        author: null,
        tag: m,
        isOfficial: !0
      });
    }
  }
  if (Array.isArray(t) ? a(
    t.map(
      (i) => typeof i == "string" ? { name: i, path: i } : i
    )
  ) : t && Array.isArray(t.skills) && a(t.skills), n.length === 0)
    throw new Error("OSS 技能清单中没有可用技能");
  return {
    skills: n,
    categories: Array.from(r).map((i) => ({
      id: i,
      label: i
    }))
  };
}
async function zs(e = !1) {
  const t = await Yr("agents/manifest.json", e), n = [], r = {};
  if (t.tag_groups && typeof t.tag_groups == "object")
    for (const [i, s] of Object.entries(t.tag_groups))
      Array.isArray(s) && (r[i] = s, n.push({
        id: i,
        label: Wt(i),
        tags: s
      }));
  return { agents: (t.agents || []).map((i) => {
    let s = "";
    const l = i.tags || [];
    for (const [o, d] of Object.entries(r))
      if (d.some((c) => l.includes(c))) {
        s = o;
        break;
      }
    return {
      id: i.id || i.name,
      name: i.name || i.id,
      description: i.description || "",
      path: i.path || "",
      tags: l,
      config: i.config,
      instructions: i.instructions,
      skills_manifest: i.skills_manifest,
      package_manifest: i.package_manifest,
      drivers: i.drivers,
      category: s
    };
  }), categories: n };
}
async function wd(e) {
  const t = e.filter((s) => s.enabled), n = await Promise.all(
    t.map(async (s) => {
      try {
        if (s.platform === "oss") {
          const { skills: l, categories: o } = await bd(s);
          return {
            skills: l,
            categories: o,
            error: null,
            label: s.label
          };
        } else
          return {
            skills: await hd(s),
            categories: [],
            error: null,
            label: s.label
          };
      } catch (l) {
        return {
          skills: [],
          categories: [],
          error: l.message || String(l),
          label: s.label
        };
      }
    })
  ), r = [], a = [], i = [];
  for (const s of n)
    r.push(...s.skills), a.push(...s.categories), s.error && i.push({ label: s.label, message: s.error });
  return { skills: r, errors: i, categories: a };
}
function xd({
  open: e,
  onClose: t,
  sources: n,
  onChange: r
}) {
  const a = O().React, { useState: i } = a, {
    Modal: s,
    Input: l,
    Button: o,
    List: d,
    Tag: c,
    Switch: m,
    Typography: u,
    Tooltip: p,
    message: y
  } = O().antd, { PlusOutlined: g, DeleteOutlined: b, LinkOutlined: x, GithubOutlined: f } = O().antdIcons || {}, { Text: w } = u, [h, v] = i(""), [k, I] = i(""), $ = () => {
    const E = h.trim();
    if (!E) return;
    const T = Ms(E);
    if (!T) {
      y.error(
        "无效的仓库 URL，请输入类似 https://github.com/owner/repo/tree/main/skills 或 https://gitee.com/owner/repo/tree/master/skills 的链接"
      );
      return;
    }
    const L = Is(
      T.owner,
      T.repo,
      T.skillsPath,
      T.platform
    );
    if (n.some((C) => C.id === L)) {
      y.warning("该源已存在");
      return;
    }
    const V = {
      id: L,
      url: E,
      label: T.label,
      owner: T.owner,
      repo: T.repo,
      ref: T.ref,
      skillsPath: T.skillsPath,
      enabled: !0,
      platform: T.platform,
      accessToken: k.trim() || void 0
    }, M = [...n, V];
    An(M), r(M), v(""), I(""), y.success(`已添加源: ${T.label}`);
  }, _ = (E, T) => {
    const L = n.map((V) => V.id === E ? { ...V, enabled: T } : V);
    An(L), r(L);
  }, B = (E, T) => {
    const L = n.map(
      (V) => V.id === E ? { ...V, accessToken: T.trim() || void 0 } : V
    );
    An(L), r(L);
  }, j = (E) => {
    const T = n.filter((L) => L.id !== E);
    An(T), r(T), y.success("已移除源");
  };
  return a.createElement(
    s,
    {
      open: e,
      onCancel: t,
      title: a.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8 } },
        f ? a.createElement(f, { style: { fontSize: 18 } }) : null,
        a.createElement("span", null, "配置技能源")
      ),
      footer: a.createElement(o, { onClick: t }, "关闭"),
      width: 640
    },
    a.createElement(
      "div",
      { style: { marginBottom: 16 } },
      a.createElement(
        w,
        {
          type: "secondary",
          style: { fontSize: 12, display: "block", marginBottom: 8 }
        },
        "添加 GitHub 或 Gitee 仓库作为技能源，系统将从该仓库的指定目录获取技能列表。支持格式："
      ),
      a.createElement(
        "div",
        { style: { display: "flex", gap: 8, alignItems: "center" } },
        a.createElement(l, {
          placeholder: "https://github.com/owner/repo/tree/main/skills 或 https://gitee.com/owner/repo/tree/master/skills",
          value: h,
          onChange: (E) => v(E.target.value),
          onPressEnter: $,
          prefix: x ? a.createElement(x) : void 0,
          style: { flex: 1 }
        }),
        a.createElement(
          o,
          {
            type: "primary",
            icon: g ? a.createElement(g) : void 0,
            onClick: $
          },
          "添加"
        )
      ),
      // Gitee token input (shown when URL looks like a Gitee link)
      h.trim() && h.trim().toLowerCase().includes("gitee.com") ? a.createElement(
        "div",
        {
          style: {
            marginTop: 8,
            display: "flex",
            gap: 8,
            alignItems: "center"
          }
        },
        a.createElement(
          w,
          {
            type: "secondary",
            style: { fontSize: 12, whiteSpace: "nowrap" }
          },
          "Gitee Token:"
        ),
        a.createElement(l.Password, {
          placeholder: "私有仓库请填写 Gitee 私人令牌（可选）",
          value: k,
          onChange: (E) => I(E.target.value),
          style: { flex: 1 }
        })
      ) : null
    ),
    a.createElement(
      "div",
      {
        style: {
          marginBottom: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }
      },
      a.createElement(
        w,
        { strong: !0 },
        `已配置源 (${n.length})`
      )
    ),
    a.createElement(d, {
      size: "small",
      bordered: !0,
      dataSource: n,
      renderItem: (E) => a.createElement(
        d.Item,
        {
          actions: [
            a.createElement(
              p,
              { title: E.enabled ? "点击禁用" : "点击启用" },
              a.createElement(m, {
                size: "small",
                checked: E.enabled,
                onChange: (T) => _(E.id, T)
              })
            ),
            a.createElement(
              p,
              { title: "移除此源" },
              a.createElement(o, {
                size: "small",
                type: "text",
                danger: !0,
                icon: b ? a.createElement(b) : void 0,
                onClick: () => j(E.id)
              })
            )
          ]
        },
        a.createElement(
          "div",
          { style: { flex: 1, minWidth: 0 } },
          a.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginBottom: 4
              }
            },
            a.createElement(
              c,
              {
                color: E.platform === "gitee" ? "orange" : E.platform === "oss" ? "green" : "blue",
                style: { fontSize: 11 }
              },
              E.platform === "gitee" ? "Gitee" : E.platform === "oss" ? "OSS" : "GitHub"
            ),
            a.createElement(
              c,
              { style: { fontSize: 11 } },
              E.label
            ),
            E.skillsPath ? a.createElement(
              w,
              { type: "secondary", style: { fontSize: 11 } },
              `/${E.skillsPath}`
            ) : null,
            E.platform !== "oss" ? a.createElement(
              w,
              { type: "secondary", style: { fontSize: 11 } },
              `@${E.ref}`
            ) : null
          ),
          a.createElement(
            w,
            {
              type: "secondary",
              style: { fontSize: 11, wordBreak: "break-all" }
            },
            E.url
          ),
          // Gitee token input for existing Gitee sources
          E.platform === "gitee" ? a.createElement(
            "div",
            {
              style: {
                marginTop: 6,
                display: "flex",
                gap: 6,
                alignItems: "center"
              }
            },
            a.createElement(
              w,
              {
                type: "secondary",
                style: { fontSize: 11, whiteSpace: "nowrap" }
              },
              "Token:"
            ),
            a.createElement(l.Password, {
              size: "small",
              placeholder: "Gitee 私人令牌（可选，用于私有仓库）",
              value: E.accessToken || "",
              onChange: (T) => B(E.id, T.target.value),
              style: { flex: 1 }
            })
          ) : null
        )
      )
    })
  );
}
function oi({
  open: e,
  onClose: t,
  sources: n,
  onChange: r,
  type: a
}) {
  const i = O().React, { useState: s } = i, {
    Modal: l,
    Input: o,
    Button: d,
    List: c,
    Tag: m,
    Switch: u,
    Typography: p,
    Tooltip: y,
    message: g
  } = O().antd, {
    PlusOutlined: b,
    DeleteOutlined: x,
    LinkOutlined: f,
    ApiOutlined: w,
    UserOutlined: h,
    ImportOutlined: v,
    ExportOutlined: k,
    CopyOutlined: I
  } = O().antdIcons || {}, { Text: $ } = p, [_, B] = s(""), [j, E] = s(""), [T, L] = s(""), [V, M] = s(!1), C = a === "mcp" ? "MCP" : "专家模板", A = a === "mcp" ? w ? i.createElement(w, { style: { fontSize: 18 } }) : null : h ? i.createElement(h, { style: { fontSize: 18 } }) : null, z = () => {
    const Q = _.trim(), D = j.trim();
    if (!Q) return;
    const X = D || Q.slice(0, 40), Y = `${a}:${Q}`;
    if (n.some((K) => K.id === Y)) {
      g.warning("该源已存在");
      return;
    }
    const re = {
      id: Y,
      label: X,
      url: Q,
      enabled: !0,
      type: a
    }, se = [...n, re];
    a === "mcp" ? In(se) : zn(se), r(se), B(""), E(""), g.success(`已添加${C}源: ${X}`);
  }, P = (Q, D) => {
    const X = n.map((Y) => Y.id === Q ? { ...Y, enabled: D } : Y);
    a === "mcp" ? In(X) : zn(X), r(X);
  }, q = (Q) => {
    const D = n.filter((X) => X.id !== Q);
    a === "mcp" ? In(D) : zn(D), r(D), g.success("已移除源");
  }, U = () => {
    const Q = JSON.stringify({ type: a, sources: n }, null, 2);
    try {
      navigator.clipboard.writeText(Q), g.success(`${C}源已复制到剪贴板（${n.length} 个源）`);
    } catch {
      const D = document.createElement("textarea");
      D.value = Q, document.body.appendChild(D), D.select(), document.execCommand("copy"), document.body.removeChild(D), g.success(`${C}源已复制到剪贴板（${n.length} 个源）`);
    }
  }, N = () => {
    const Q = T.trim();
    if (!Q) {
      g.warning("请粘贴 JSON 内容");
      return;
    }
    try {
      const D = JSON.parse(Q);
      let X = [];
      if (Array.isArray(D))
        X = D;
      else if (D && Array.isArray(D.sources))
        X = D.sources;
      else if (D && typeof D == "object")
        X = [D];
      else
        throw new Error("Invalid format");
      const Y = X.filter(
        (pe) => pe && typeof pe.url == "string" && typeof pe.label == "string"
      );
      if (Y.length === 0) {
        g.error("未找到有效的源数据");
        return;
      }
      const re = new Set(n.map((pe) => pe.id)), se = [];
      for (const pe of Y) {
        const fe = pe.id || `${a}:${pe.url}`;
        re.has(fe) || se.push({
          id: fe,
          label: pe.label,
          url: pe.url,
          enabled: pe.enabled !== !1,
          type: a
        });
      }
      if (se.length === 0) {
        g.info("所有源均已存在，无新增");
        return;
      }
      const K = [...n, ...se];
      a === "mcp" ? In(K) : zn(K), r(K), L(""), M(!1), g.success(`成功导入 ${se.length} 个${C}源`);
    } catch (D) {
      g.error(`JSON 解析失败: ${D.message || "格式错误"}`);
    }
  };
  return i.createElement(
    l,
    {
      open: e,
      onCancel: t,
      title: i.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8 } },
        A,
        i.createElement("span", null, `配置${C}源`)
      ),
      footer: i.createElement(
        "div",
        { style: { display: "flex", justifyContent: "space-between" } },
        i.createElement(
          "div",
          { style: { display: "flex", gap: 8 } },
          i.createElement(
            d,
            {
              icon: k ? i.createElement(k) : void 0,
              onClick: U,
              disabled: n.length === 0,
              size: "small"
            },
            "导出到剪贴板"
          ),
          i.createElement(
            d,
            {
              icon: v ? i.createElement(v) : void 0,
              onClick: () => M(!V),
              size: "small"
            },
            V ? "隐藏导入" : "导入JSON"
          )
        ),
        i.createElement(d, { onClick: t }, "关闭")
      ),
      width: 680
    },
    // Description
    i.createElement(
      $,
      {
        type: "secondary",
        style: { fontSize: 12, display: "block", marginBottom: 12 }
      },
      `配置${C}源地址，支持从远程仓库或团队共享的 JSON 导入${C}配置。`
    ),
    // Import section (collapsible)
    V ? i.createElement(
      "div",
      {
        style: {
          marginBottom: 16,
          padding: 12,
          background: "var(--app-fill-faint, #fafafa)",
          borderRadius: 8,
          border: "1px solid #f0f0f0"
        }
      },
      i.createElement(
        $,
        {
          strong: !0,
          style: { fontSize: 12, display: "block", marginBottom: 8 }
        },
        `粘贴${C}源 JSON（支持从导出的剪贴板内容粘贴）`
      ),
      i.createElement(o.TextArea, {
        placeholder: a === "mcp" ? `{
  "type": "mcp",
  "sources": [
    { "label": "团队MCP", "url": "https://raw.githubusercontent.com/team/mcp-registry/main/mcp.json" }
  ]
}` : `{
  "type": "expert",
  "sources": [
    { "label": "团队专家库", "url": "https://raw.githubusercontent.com/team/expert-registry/main/experts.json" }
  ]
}`,
        value: T,
        onChange: (Q) => L(Q.target.value),
        autoSize: { minRows: 4, maxRows: 10 },
        style: { fontFamily: "monospace", fontSize: 12 }
      }),
      i.createElement(
        "div",
        { style: { marginTop: 8, display: "flex", gap: 8 } },
        i.createElement(
          d,
          {
            type: "primary",
            size: "small",
            onClick: N
          },
          "导入"
        ),
        i.createElement(
          d,
          {
            size: "small",
            onClick: () => L("")
          },
          "清空"
        )
      )
    ) : null,
    // Add new source
    i.createElement(
      "div",
      {
        style: {
          marginBottom: 16,
          display: "flex",
          gap: 8,
          alignItems: "center"
        }
      },
      i.createElement(o, {
        placeholder: "源名称（可选，如：团队MCP仓库）",
        value: j,
        onChange: (Q) => E(Q.target.value),
        style: { width: 200 }
      }),
      i.createElement(o, {
        placeholder: a === "mcp" ? "https://raw.githubusercontent.com/team/mcp-registry/main/mcp.json" : "https://raw.githubusercontent.com/team/expert-registry/main/experts.json",
        value: _,
        onChange: (Q) => B(Q.target.value),
        onPressEnter: z,
        prefix: f ? i.createElement(f) : void 0,
        style: { flex: 1 }
      }),
      i.createElement(
        d,
        {
          type: "primary",
          icon: b ? i.createElement(b) : void 0,
          onClick: z
        },
        "添加"
      )
    ),
    // Source list
    i.createElement(
      "div",
      {
        style: {
          marginBottom: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }
      },
      i.createElement(
        $,
        { strong: !0 },
        `已配置源 (${n.length})`
      )
    ),
    i.createElement(c, {
      size: "small",
      bordered: !0,
      dataSource: n,
      renderItem: (Q) => i.createElement(
        c.Item,
        {
          actions: [
            i.createElement(
              y,
              { title: Q.enabled ? "点击禁用" : "点击启用" },
              i.createElement(u, {
                size: "small",
                checked: Q.enabled,
                onChange: (D) => P(Q.id, D)
              })
            ),
            i.createElement(
              y,
              { title: "移除此源" },
              i.createElement(d, {
                size: "small",
                type: "text",
                danger: !0,
                icon: x ? i.createElement(x) : void 0,
                onClick: () => q(Q.id)
              })
            )
          ]
        },
        i.createElement(
          "div",
          { style: { flex: 1, minWidth: 0 } },
          i.createElement(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginBottom: 4
              }
            },
            i.createElement(
              m,
              {
                color: a === "mcp" ? "purple" : "blue",
                style: { fontSize: 11 }
              },
              Q.label
            ),
            Q.enabled ? null : i.createElement(
              m,
              { style: { fontSize: 10 } },
              "已禁用"
            )
          ),
          i.createElement(
            $,
            {
              type: "secondary",
              style: { fontSize: 11, wordBreak: "break-all" }
            },
            Q.url
          )
        )
      )
    }),
    // Share hint
    i.createElement(
      "div",
      {
        style: {
          marginTop: 12,
          padding: "8px 12px",
          background: "var(--app-info-bg)",
          borderRadius: 6,
          fontSize: 12,
          color: "var(--app-action-link)"
        }
      },
      i.createElement(
        "span",
        null,
        "💡 ",
        "点击「导出到剪贴板」可复制所有源配置，分享给团队成员后粘贴到「导入JSON」即可快速配置。"
      )
    )
  );
}
function _d({
  template: e,
  agentId: t,
  agentName: n,
  existing: r,
  onSaved: a,
  onConnected: i,
  onClose: s
}) {
  var ge;
  const { React: l, antd: o, openExternalLink: d } = O(), { useState: c, useRef: m, useEffect: u } = l, { Modal: p, Button: y, Input: g, Alert: b, Tag: x } = o, f = l.createElement, w = e.authType === "oauth2", h = Object.entries(e.env || {}).filter(
    ([, te]) => te.startsWith("your-") || te.includes("${")
  ), [v, k] = c({}), [I, $] = c(r), [_, B] = c(r ? "saved" : "config"), [j, E] = c(""), [T, L] = c(""), [V, M] = c(""), [C, A] = c(!1), [z, P] = c(""), [q, U] = c(""), [N, Q] = c(0), D = m(!0), X = m(0), Y = m(""), re = { "Content-Type": "application/json", "X-Agent-Id": t }, se = encodeURIComponent(e.id), K = (te, ne = {}) => ye(te, {
    ...ne,
    headers: re,
    cache: "no-store",
    bypassCache: !0
  }), pe = (te) => te ? K(
    `/mcp/oauth/session/${se}?session_id=${encodeURIComponent(te)}`,
    { method: "DELETE" }
  ).then(
    () => !0,
    () => !1
  ) : Promise.resolve(!0);
  u(() => (D.current = !0, () => {
    D.current = !1, X.current += 1, pe(Y.current);
  }), []);
  const fe = (te) => D.current && X.current === te, F = (te) => {
    const ne = Tt(te);
    if (!ne)
      throw new Error("授权服务返回的登录地址无效，请联系服务提供方。");
    d ? d(ne) : window.open(ne, "_blank", "noopener,noreferrer");
  }, H = async (te, ne = ++X.current) => {
    E(""), B("checking");
    try {
      if (w) {
        const ce = await K(
          `/mcp/oauth/status/${se}`
        );
        if (!fe(ne)) return;
        if (!ce.authorized) {
          B("saved"), E("账号尚未授权或授权已过期，请点击登录授权。");
          return;
        }
      }
      const J = await K(`/mcp/${se}`, {
        method: "PUT",
        body: JSON.stringify({ enabled: !0 })
      });
      if (!fe(ne)) return;
      $({ ...te, ...J, enabled: !0 }), a({ ...te, ...J, enabled: !0 });
      const R = await K(`/mcp/tools/${se}`);
      if (!fe(ne)) return;
      if (!Array.isArray(R) || R.length === 0) {
        E(
          "配置已启用，但服务尚未返回可用工具。可稍后重新检测，或检查账号权限和服务接入要求。"
        ), B("error");
        return;
      }
      Q(R.length), B("connected"), i();
    } catch {
      if (!fe(ne)) return;
      B("error"), E(
        w ? "账号授权后，工具连接检测未通过。请检查网络或服务账号权限后重试；授权失效可重新登录。" : "配置已保存，工具连接检测未通过。请检查网络、密钥权限或本地运行环境后重试。"
      );
    }
  }, me = async (te, ne = ++X.current) => {
    B("starting"), E(""), L("");
    const J = Y.current;
    if (Y.current = "", M(""), await pe(J), !!fe(ne))
      try {
        const R = await K(
          `/mcp/oauth/start/${se}`,
          {
            // The backend uses the saved endpoint, including securely stored URL credentials.
            method: "POST",
            body: JSON.stringify({
              url: "",
              client_id: z.trim(),
              scope: q.trim()
            })
          }
        );
        if (!fe(ne)) {
          pe(R.session_id);
          return;
        }
        if (!R.session_id || !Tt(R.auth_url))
          throw new Error("Invalid authorization response");
        Y.current = R.session_id, M(R.session_id), L(R.auth_url), B("waiting"), F(R.auth_url);
      } catch {
        if (!fe(ne)) return;
        B("error"), E(
          "无法发起登录授权。请确认服务支持标准 MCP OAuth；若服务要求预先注册客户端，可在高级设置填写客户端 ID，或查看服务接入说明后重试。"
        );
      }
  };
  u(() => {
    if (_ !== "waiting" || !V || !I) return;
    const te = X.current;
    let ne = !1, J = !1, R, ce = 0;
    const he = Date.now() + 5 * 6e4, Z = async () => {
      if (!(ne || J || !fe(te))) {
        if (clearTimeout(R), Date.now() >= he) {
          pe(V), B("error"), E("等待授权超时。配置已保留，请重新登录授权。");
          return;
        }
        J = !0;
        try {
          const ve = await K(
            `/mcp/oauth/status/${se}?session_id=${encodeURIComponent(
              V
            )}`
          );
          if (ne || !fe(te)) return;
          if (ce = 0, ve.authorized && ve.phase === "authorized") {
            Y.current = "", M(""), H(I, te);
            return;
          }
          if (["denied", "failed", "cancelled", "expired"].includes(
            ve.phase || ""
          )) {
            B("error"), E(
              ve.phase === "denied" ? "授权未获同意。你可以重新登录并选择允许的权限。" : "本次授权未完成或已失效，配置已保留，可重新登录授权。"
            );
            return;
          }
        } catch {
          if (++ce >= 3 && !ne && fe(te)) {
            B("error"), E("暂时无法查询授权状态，请检查网络后重试。");
            return;
          }
        } finally {
          J = !1;
        }
        !ne && fe(te) && (R = setTimeout(Z, 2e3));
      }
    };
    return Z(), window.addEventListener("focus", Z), () => {
      ne = !0, clearTimeout(R), window.removeEventListener("focus", Z);
    };
  }, [_, V, I]);
  const _e = async () => {
    const te = h.filter(([R]) => {
      var ce;
      return !((ce = v[R]) != null && ce.trim());
    });
    if (te.length) {
      E(
        `请填写：${te.map(
          ([R]) => {
            var ce, he;
            return ((he = ((ce = e.inputHints) == null ? void 0 : ce[R]) || ii[R]) == null ? void 0 : he.label) || R;
          }
        ).join("、")}`
      );
      return;
    }
    let ne;
    try {
      ne = sd(
        {
          url: e.url,
          command: e.command,
          args: e.args,
          headers: e.headers,
          cwd: e.cwd,
          env: { ...e.env, ...v }
        },
        v
      );
    } catch (R) {
      E(R instanceof Error ? R.message : "请检查连接配置");
      return;
    }
    const J = ++X.current;
    B("saving"), E("");
    try {
      const R = {
        name: e.name,
        description: e.description,
        enabled: !w,
        transport: e.transport,
        ...ne
      }, ce = I ? await K(`/mcp/${se}`, {
        method: "PUT",
        body: JSON.stringify(R)
      }) : await Kr(t, {
        client_key: e.id,
        client: R
      });
      if (!fe(J)) return;
      const he = { ...ce, key: e.id, enabled: !w };
      $(he), k({}), a(he), w ? await me(he, J) : await H(he, J);
    } catch {
      if (!fe(J)) return;
      B("config"), E(
        "配置未能保存，请检查服务配置或是否已有同名连接后重试。填写内容暂时保留在此窗口。"
      );
    }
  }, Ee = async () => {
    X.current += 1, B("saved"), E("已取消本次授权等待，配置已保留。尚未完成授权的连接保持未启用。"), !await pe(Y.current) && D.current && E(
      "已停止等待，但暂时无法取消服务端授权流程。请关闭授权网页；连接不会在此窗口自动启用。"
    ), Y.current = "", M(""), L("");
  }, oe = ["saving", "starting", "waiting", "checking"].includes(_), Ce = Tt(e.source), ke = Tt(e.setupUrl), Ie = _ === "connected" ? `已连接 · 已读取 ${N} 个工具` : _ === "waiting" ? "等待浏览器登录授权" : _ === "starting" ? "正在准备安全登录" : _ === "checking" ? "正在检测可用工具" : _ === "saving" ? "正在保存连接配置" : I ? w ? "已保存 · 账号授权与连接待确认" : "已保存 · 连接待检测" : "填写接入信息", xe = [
    f(
      y,
      { key: "close", onClick: s },
      oe ? "关闭并停止等待" : "关闭"
    )
  ];
  return _ === "config" ? xe.push(
    f(
      y,
      { key: "save", type: "primary", onClick: _e },
      I ? "更新凭证并连接" : "添加连接"
    )
  ) : _ === "waiting" ? xe.push(
    f(y, { key: "cancel", onClick: Ee }, "取消授权"),
    f(
      y,
      {
        key: "reopen",
        type: "primary",
        onClick: () => F(T)
      },
      "重新打开授权页"
    )
  ) : !oe && I && (h.length && xe.push(
    f(
      y,
      {
        key: "edit",
        onClick: () => {
          k({}), E(""), B("config");
        }
      },
      "更新凭证"
    )
  ), xe.push(
    f(
      y,
      { key: "check", onClick: () => H(I) },
      "重新检测"
    )
  ), w && xe.push(
    f(
      y,
      {
        key: "auth",
        type: "primary",
        onClick: () => me()
      },
      "登录授权"
    )
  )), f(
    p,
    {
      title: `连接 ${e.name}`,
      open: !0,
      onCancel: s,
      footer: xe,
      width: 560,
      destroyOnClose: !0
    },
    f("p", { style: { color: "var(--app-card-muted)" } }, e.description),
    f("p", null, `目标专家：${n}`),
    f(x, { color: _ === "connected" ? "green" : "blue" }, Ie),
    w ? f(b, {
      style: { margin: "12px 0" },
      type: "info",
      showIcon: !0,
      message: "在服务提供方页面登录并确认权限，返回这里自动完成连接检测。UGSci 不需要你的账号密码。"
    }) : null,
    j ? f(b, {
      role: "alert",
      style: { margin: "12px 0" },
      type: "warning",
      showIcon: !0,
      message: j
    }) : null,
    ...(e.requirements || []).map(
      (te, ne) => f("p", { key: `req-${ne}` }, te)
    ),
    ke ? f(
      "p",
      null,
      f(
        "a",
        {
          href: ke,
          target: "_blank",
          rel: "noopener noreferrer",
          onClick: d ? (te) => {
            te.preventDefault(), d(ke);
          } : void 0
        },
        "开通账号 / 获取授权信息 ↗"
      )
    ) : null,
    Ce ? f(
      "a",
      {
        href: Ce,
        target: "_blank",
        rel: "noopener noreferrer",
        onClick: d ? (te) => {
          te.preventDefault(), d(Ce);
        } : void 0
      },
      "查看服务接入说明 ↗"
    ) : null,
    _ === "config" ? f(
      "div",
      { style: { marginTop: 16 } },
      ...h.map(([te]) => {
        var ce;
        const ne = ((ce = e.inputHints) == null ? void 0 : ce[te]) || ii[te], J = Tt(ne == null ? void 0 : ne.link), R = (ne == null ? void 0 : ne.label) || te;
        return f(
          "div",
          { key: te, style: { marginBottom: 16 } },
          f(
            "label",
            {
              htmlFor: `mcp-input-${te}`,
              style: { display: "block", marginBottom: 6 }
            },
            `${R}（必填）`
          ),
          ne != null && ne.help ? f(
            "p",
            { style: { fontSize: 12, margin: "4px 0" } },
            ne.help
          ) : null,
          J ? f(
            "a",
            {
              href: J,
              target: "_blank",
              rel: "noopener noreferrer",
              onClick: d ? (he) => {
                he.preventDefault(), d(J);
              } : void 0
            },
            "获取密钥 / 查看设置 ↗"
          ) : null,
          f((ne == null ? void 0 : ne.isSecret) === !1 ? g : g.Password, {
            id: `mcp-input-${te}`,
            placeholder: `请输入 ${R}`,
            value: v[te] || "",
            autoComplete: "off",
            onChange: (he) => k((Z) => ({ ...Z, [te]: he.target.value }))
          })
        );
      })
    ) : null,
    w ? f(
      "div",
      { style: { marginTop: 12 } },
      f(
        y,
        {
          type: "link",
          size: "small",
          disabled: oe,
          onClick: () => A(!C)
        },
        C ? "收起高级设置" : "高级设置（服务要求时填写）"
      ),
      C ? f(
        "div",
        null,
        f(g, {
          "aria-label": "OAuth 客户端 ID",
          placeholder: "客户端 ID（通常自动获取）",
          value: z,
          disabled: oe,
          onChange: (te) => P(te.target.value)
        }),
        f(g, {
          "aria-label": "OAuth 权限范围",
          placeholder: "权限范围（按服务文档填写，可留空）",
          value: q,
          disabled: oe,
          style: { marginTop: 8 },
          onChange: (te) => U(te.target.value)
        })
      ) : null
    ) : null,
    (ge = e.limitations) != null && ge.length ? f(
      "details",
      { style: { marginTop: 12 } },
      f("summary", null, "使用限制"),
      ...e.limitations.map((te, ne) => f("p", { key: ne }, te))
    ) : null
  );
}
function Sd({
  open: e,
  onClose: t
}) {
  const { React: n, antd: r } = O(), a = n.createElement, { Modal: i, Input: s, Button: l, Alert: o, Checkbox: d, Radio: c, Space: m } = r, [u, p] = n.useState({
    id: "",
    name: "",
    version: "1.0.0",
    description: "",
    author: "",
    system_prompt: "",
    tags: "",
    recommended_skills: ""
  }), [y, g] = n.useState(""), [b, x] = n.useState("submission"), [f, w] = n.useState(null), [h, v] = n.useState(""), [k, I] = n.useState(!1), [$, _] = n.useState(""), [B, j] = n.useState(""), [E, T] = n.useState(null);
  n.useEffect(() => {
    if (!e) {
      g("");
      return;
    }
    let U = !0;
    return v(""), I(!1), T(null), j(""), w(null), ye("/publisher/status").then((N) => {
      U && w(N);
    }).catch(() => {
      U && j("无法读取发布服务配置，请稍后重试");
    }), () => {
      U = !1;
    };
  }, [e]);
  const L = {
    ...u,
    tags: u.tags.split(/[,，]/).map((U) => U.trim()).filter(Boolean),
    recommended_skills: u.recommended_skills.split(/[,，]/).map((U) => U.trim()).filter(Boolean)
  }, V = JSON.stringify({ expert: L, mode: b }), M = V + y, C = b === "release" ? f == null ? void 0 : f.direct_publish_configured : f == null ? void 0 : f.submission_configured, A = async (U) => {
    j(""), T(null), _(U);
    try {
      const N = await ye(`/publisher/expert/${U}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-UGSci-Publisher-Token": y
        },
        body: V
      });
      U === "inspect" && v(M), T(N), N.status === "published" && zs(!0).catch(() => {
      });
    } catch (N) {
      v("");
      let Q = (N == null ? void 0 : N.message) || "提交失败，请重试";
      try {
        Q = JSON.parse(Q).detail || Q;
      } catch {
      }
      j(String(Q));
    } finally {
      _("");
    }
  }, z = async (U) => {
    if (U) {
      j(""), T(null), v(""), I(!1);
      try {
        if (U.size > 1024 * 1024) throw new Error("专家 JSON 不能超过 1 MB");
        const N = JSON.parse(await U.text()), Q = [
          "id",
          "name",
          "version",
          "description",
          "author",
          "system_prompt",
          "tags",
          "recommended_skills"
        ];
        if (!N || typeof N != "object" || Array.isArray(N) || Object.keys(N).some((D) => !Q.includes(D)))
          throw new Error(
            "仅支持公开专家模板字段；请移除记忆、知识文件、凭证和其他运行配置"
          );
        for (const D of Q)
          if (N[D] !== void 0 && (["tags", "recommended_skills"].includes(D) ? !Array.isArray(N[D]) || N[D].some((X) => typeof X != "string") : typeof N[D] != "string"))
            throw new Error(`字段 ${D} 格式无效`);
        p({
          id: N.id || "",
          name: N.name || "",
          version: N.version || "1.0.0",
          description: N.description || "",
          author: N.author || "",
          system_prompt: N.system_prompt || "",
          tags: (N.tags || []).join(", "),
          recommended_skills: (N.recommended_skills || []).join(", ")
        });
      } catch (N) {
        j((N == null ? void 0 : N.message) || "模板导入失败");
      }
    }
  }, P = () => {
    const U = {
      id: "yourname-expert",
      name: "公开专家",
      version: "1.0.0",
      description: "专家职责",
      author: "团队名",
      system_prompt: "填写可公开分享的专家提示词。",
      tags: ["科研"],
      recommended_skills: []
    }, N = URL.createObjectURL(
      new Blob([JSON.stringify(U, null, 2)], { type: "application/json" })
    ), Q = document.createElement("a");
    Q.href = N, Q.download = "ugsci-expert-template.json", Q.click(), setTimeout(() => URL.revokeObjectURL(N), 1e3);
  }, q = (U, N, Q, D = !1) => a(
    "label",
    { key: U, style: { display: "block", marginBottom: 12 } },
    a("div", { style: { marginBottom: 4 } }, N),
    a(D ? s.TextArea : s, {
      "aria-label": N,
      value: u[U],
      placeholder: Q,
      rows: U === "system_prompt" ? 7 : 2,
      onChange: (X) => {
        p((Y) => ({ ...Y, [U]: X.target.value })), T(null);
      }
    })
  );
  return a(
    i,
    {
      open: e,
      title: "发布 / 更新专家到 UGSci",
      width: 720,
      destroyOnHidden: !0,
      closable: !$,
      maskClosable: !$,
      onCancel: () => {
        $ || (g(""), t());
      },
      footer: null
    },
    a(o, {
      type: "info",
      showIcon: !0,
      message: "编写可公开分享的专家模板",
      description: "填写公开提示词与推荐技能名称。此入口不读取本机专家的聊天、记忆、知识文件或账号配置。更新时保留 ID、提高版本号；投稿审核通过后市场可见。",
      style: { marginBottom: 16 }
    }),
    a(
      m,
      { style: { marginBottom: 16 }, wrap: !0 },
      a(
        "label",
        null,
        "导入专家 JSON ",
        a("input", {
          type: "file",
          accept: ".json,application/json",
          "aria-label": "导入专家 JSON",
          disabled: !!$,
          onChange: (U) => {
            var N;
            z((N = U.target.files) == null ? void 0 : N[0]), U.target.value = "";
          }
        })
      ),
      a(l, { onClick: P }, "下载空白模板")
    ),
    q(
      "id",
      "专家 ID",
      "例如 alice-reservoir，须以管理员分配的命名空间开头"
    ),
    a(
      "div",
      { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 } },
      q("name", "专家名称", "公开显示的名称"),
      q("version", "版本号", "例如 1.0.0")
    ),
    q("description", "简介", "专家擅长什么", !0),
    q("author", "公开作者", "可使用团队名或笔名"),
    q(
      "system_prompt",
      "公开提示词",
      "填写专家职责、流程与输出要求；勿填写私人资料或密钥",
      !0
    ),
    q("tags", "标签", "科研, 油藏工程"),
    q(
      "recommended_skills",
      "推荐技能名称",
      "多个名称以逗号分隔，不上传技能文件"
    ),
    a(
      "label",
      null,
      "投稿凭证（仅本次使用）",
      a(s.Password, {
        "aria-label": "投稿凭证",
        value: y,
        autoComplete: "off",
        onChange: (U) => g(U.target.value),
        placeholder: "管理员分配的投稿凭证，无需 OSS AccessKey"
      })
    ),
    a(c.Group, {
      value: b,
      style: { margin: "12px 0" },
      onChange: (U) => {
        x(U.target.value), T(null);
      },
      options: [
        { label: "投稿待审核", value: "submission" },
        {
          label: "管理员发布",
          value: "release",
          disabled: !(f != null && f.direct_publish_configured)
        }
      ]
    }),
    a(
      "div",
      { style: { marginBottom: 12 } },
      a(
        d,
        {
          checked: k,
          onChange: (U) => I(U.target.checked)
        },
        "我确认以上内容可公开分享，不含私人数据或账号密钥"
      )
    ),
    f && !C && a(o, {
      type: "warning",
      message: "管理员尚未配置远端发布服务，当前无法上传 OSS。请联系管理员开通投稿服务。",
      style: { marginBottom: 12 }
    }),
    B && a(o, {
      type: "error",
      showIcon: !0,
      message: B,
      style: { marginBottom: 12 }
    }),
    E && a(o, {
      showIcon: !0,
      type: E.status === "checked" ? "info" : "success",
      message: E.status === "checked" ? `服务端检查通过：${E.operation === "update" ? "更新现有专家" : "新增专家"}` : E.status === "published" ? "已发布，OSS 内容与目录已校验" : "已上传 OSS，等待管理员审核",
      description: a(
        "div",
        { style: { overflowWrap: "anywhere" } },
        a("div", null, `回执：${E.receipt_id}`),
        a("div", null, `SHA-256：${E.sha256}`)
      ),
      style: { marginBottom: 12 }
    }),
    a(
      m,
      null,
      a(
        l,
        {
          disabled: !!$ || !C || !y.trim() || !u.id || !u.name || !u.system_prompt,
          loading: $ === "inspect",
          onClick: () => A("inspect")
        },
        "检查归属与版本"
      ),
      a(
        l,
        {
          type: "primary",
          disabled: !!$ || !C || !k || h !== M,
          loading: $ === "publish",
          onClick: () => A("publish")
        },
        b === "release" ? "发布新版本" : "上传到 OSS 待审核"
      )
    ),
    $ && a(
      "div",
      { role: "status", style: { marginTop: 12 } },
      $ === "inspect" ? "正在校验身份、命名空间与版本…" : "正在写入 OSS 并核验回执，请稍候…"
    )
  );
}
const kd = {
  planned: "待安装",
  queued: "等待安装",
  downloading: "下载并校验专家包",
  preparing: "安装技能与运行依赖",
  verifying: "执行方法自检",
  activating: "登记专家",
  starting: "启动专家并检查方法工具",
  startup_failed: "已安装，启动检查未通过",
  ready: "基础能力已就绪",
  failed: "安装失败",
  interrupted: "安装已中断",
  cancelled: "安装已取消",
  removed: "专家已删除，可重新安装",
  repair_required: "运行环境需要修复",
  repairing: "准备新的运行环境",
  repair_verifying: "验证修复后的方法服务",
  repair_committing: "切换已验证的运行环境",
  repair_failed: "环境修复未完成",
  repaired: "运行环境已修复，可检查启动"
}, li = /* @__PURE__ */ new Set([
  "queued",
  "downloading",
  "preparing",
  "verifying",
  "activating",
  "starting",
  "repairing",
  "repair_verifying",
  "repair_committing"
]), ci = {
  model_required: "待选择对话模型",
  agent_disabled: "专家尚未启用",
  skills_required: "待补齐必需技能",
  service_unavailable: "方法服务尚未可用",
  tools_required: "待检查方法工具"
};
function Cd({
  manifestPath: e,
  onClose: t
}) {
  var B, j;
  const { React: n, antd: r } = O(), { useEffect: a, useRef: i, useState: s } = n, { Alert: l, Button: o, Modal: d, Space: c, Spin: m } = r, u = (j = (B = O()).useNavigate) == null ? void 0 : j.call(B), [p, y] = s([]), [g, b] = s(null), [x, f] = s(""), [w, h] = s(!1), [v, k] = s(0), I = i(0);
  a(() => {
    let E = !0, T;
    async function L() {
      const V = I.current;
      try {
        const M = await ye(
          "/expert-packages/installations",
          { bypassCache: !0 }
        );
        E && V === I.current && Array.isArray(M) && y(M.filter((C) => C.status !== "planned"));
      } catch {
      }
      E && (T = setTimeout(L, 1500));
    }
    return L(), () => {
      E = !1, clearTimeout(T);
    };
  }, []), a(() => {
    let E = !0;
    return b(null), f(""), e && ye("/expert-packages/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manifest_path: e })
    }).then((T) => {
      E && b(T);
    }).catch((T) => {
      E && f(
        T.message || "无法获取专家安装计划，请检查宿主版本和网络"
      );
    }), () => {
      E = !1;
    };
  }, [e, v]);
  async function $(E, T = !1) {
    h(!0), f("");
    try {
      const L = await ye(
        `/expert-packages/installations/${E}${T ? "/repair" : ""}`,
        { method: "POST" }
      );
      I.current++, y((V) => [...V.filter((M) => M.id !== E), L]), t();
    } catch (L) {
      f(L.message || (T ? "修复请求失败" : "安装请求失败"));
    } finally {
      h(!1);
    }
  }
  function _(E) {
    var M;
    if (![
      "startup_failed",
      "repair_required",
      "repair_failed",
      "repaired"
    ].includes(E.status))
      return null;
    const T = {
      models: { label: "选择对话模型", path: "/models" },
      experts: { label: "查看专家配置", path: "/ugsci-experts" },
      skills: {
        label: "检查必需技能",
        path: "/ugsci-tools-skills?tab=skills",
        scoped: !0
      },
      tools: {
        label: "检查方法服务",
        path: "/ugsci-tools-skills?tab=tools",
        scoped: !0
      }
    }, L = ((M = E.problem) == null ? void 0 : M.action) || (["repair_required", "repair_failed", "repaired"].includes(E.status) ? "experts" : "");
    if (!Object.prototype.hasOwnProperty.call(T, L)) return null;
    const V = T[L];
    return n.createElement(
      o,
      {
        size: "small",
        disabled: w,
        onClick: () => {
          try {
            if (V.scoped) {
              const C = O();
              if (!E.agent_id || !C.setSelectedAgent)
                throw new Error("无法切换到此专家，请从专家中心打开对应配置");
              C.setSelectedAgent(E.agent_id);
            }
            u ? u(V.path) : window.location.assign(V.path);
          } catch (C) {
            f(C.message || "无法打开配置，请重试");
          }
        }
      },
      V.label
    );
  }
  return n.createElement(
    n.Fragment,
    null,
    ...p.map(
      (E) => {
        var T, L;
        return n.createElement(l, {
          key: E.id,
          style: { marginBottom: 8 },
          showIcon: !0,
          type: E.status === "ready" && E.runtime_verified === !0 ? "success" : E.status === "failed" || E.status === "startup_failed" ? "error" : "info",
          message: `${E.name || "专家包"} · ${E.operation === "repair" && E.status === "interrupted" ? "环境修复已中断，可重试" : E.operation === "repair" && E.status === "cancelled" ? "环境修复已取消" : E.status === "ready" && E.runtime_verified !== !0 ? "已安装，待启动检查" : E.status === "startup_failed" && Object.prototype.hasOwnProperty.call(
            ci,
            ((T = E.problem) == null ? void 0 : T.code) || ""
          ) ? ci[E.problem.code] : kd[E.status] || E.status}`,
          description: [
            E.error,
            ["repair_required", "repaired"].includes(E.status) ? "修复保留专家、设置和业务文件；运行中的专家请先停用，修复后不会自动启用。" : null,
            ...(E.optional_setup || []).map(
              (V) => `可选能力需另行配置：${V}`
            )
          ].filter(Boolean).join("；"),
          action: n.createElement(
            c,
            { wrap: !0 },
            _(E),
            !li.has(E.status) && (["repair_required", "repair_failed"].includes(E.status) || E.operation === "repair" && ["cancelled", "interrupted"].includes(E.status) || E.status === "startup_failed" && ((L = E.problem) == null ? void 0 : L.code) === "service_unavailable") ? n.createElement(
              o,
              {
                size: "small",
                disabled: w,
                onClick: () => void $(E.id, !0)
              },
              "修复运行环境"
            ) : null,
            li.has(E.status) ? n.createElement(
              c,
              null,
              n.createElement(m, { size: "small" }),
              n.createElement(
                o,
                {
                  size: "small",
                  disabled: w || ["activating", "starting", "repair_committing"].includes(
                    E.status
                  ),
                  onClick: async () => {
                    try {
                      await ye(
                        `/expert-packages/installations/${E.id}/cancel`,
                        { method: "POST" }
                      );
                    } catch (V) {
                      f(V.message || "取消请求失败");
                    }
                  }
                },
                E.operation === "repair" ? "取消修复" : "取消安装"
              )
            ) : ["repair_required", "repair_failed"].includes(E.status) || E.operation === "repair" && ["interrupted", "cancelled"].includes(E.status) ? null : E.status !== "ready" || E.runtime_verified !== !0 ? n.createElement(
              o,
              {
                size: "small",
                disabled: w,
                onClick: () => void $(E.id)
              },
              E.status === "startup_failed" ? "重试启动" : ["ready", "repaired"].includes(E.status) ? "检查并启动" : "继续安装"
            ) : n.createElement(
              o,
              {
                size: "small",
                onClick: () => {
                  window.history.pushState({}, "", "/ugsci-experts"), window.dispatchEvent(new PopStateEvent("popstate"));
                }
              },
              "查看专家"
            )
          )
        });
      }
    ),
    !e && x ? n.createElement(l, { type: "error", message: x }) : null,
    n.createElement(
      d,
      {
        open: !!e,
        title: "安装专家及配套能力",
        onCancel: w ? void 0 : t,
        closable: !w,
        maskClosable: !w,
        keyboard: !w,
        footer: n.createElement(
          c,
          null,
          n.createElement(
            o,
            { onClick: t, disabled: w },
            "关闭"
          ),
          n.createElement(
            o,
            {
              type: "primary",
              loading: w,
              disabled: !g,
              onClick: () => g && void $(g.id)
            },
            "安装专家包"
          )
        )
      },
      x ? n.createElement(l, {
        type: "error",
        message: x,
        action: g ? void 0 : n.createElement(
          o,
          { onClick: () => k((E) => E + 1) },
          "重新校验安装计划"
        )
      }) : g ? n.createElement(
        "div",
        null,
        n.createElement("p", null, `${g.name} ${g.version}`),
        n.createElement(
          "p",
          null,
          `${g.skills} 个技能，配套方法服务与运行依赖；下载约 ${((g.download_bytes || 0) / 1024 / 1024).toFixed(1)} MB。`
        ),
        n.createElement(
          "p",
          null,
          "安装时执行方法自检；登记后检查模型配置、技能和实际方法工具，通过后才显示就绪。"
        ),
        ...(g.optional_setup || []).map(
          (E) => n.createElement("p", { key: E }, `可选：${E}`)
        )
      ) : n.createElement(m, null)
    )
  );
}
async function Td() {
  return ye("/market/providers");
}
async function Md(e) {
  return ye(
    `/market/categories?lang=${encodeURIComponent(e)}`
  );
}
async function Id(e, t, n, r, a) {
  return ye("/market/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: e,
      provider_pages: t,
      limit: n,
      lang: r,
      category: a || void 0
    })
  });
}
function di(e) {
  if (!e) return "";
  const t = e.message || String(e);
  try {
    const n = JSON.parse(t);
    if (n.detail) {
      if (typeof n.detail == "string") return n.detail;
      if (n.detail.message) return n.detail.message;
    }
  } catch {
  }
  return t;
}
async function ui(e, t) {
  const n = { bundle_url: e };
  return t && (n.access_token = t), ye("/skills/pool/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(n)
  });
}
function zd({
  embedded: e = !1
} = {}) {
  var Ha;
  const t = O().React, { useState: n, useEffect: r, useCallback: a, useMemo: i, useRef: s } = t, {
    Spin: l,
    Empty: o,
    Input: d,
    Button: c,
    message: m,
    Row: u,
    Col: p,
    Card: y,
    Tag: g,
    Tooltip: b,
    Typography: x,
    Select: f,
    Drawer: w,
    Descriptions: h,
    Tabs: v,
    Badge: k,
    Progress: I,
    Modal: $,
    Alert: _
  } = O().antd, {
    ReloadOutlined: B,
    SearchOutlined: j,
    DownloadOutlined: E,
    AppstoreOutlined: T,
    ShopOutlined: L,
    CheckCircleOutlined: V,
    LoadingOutlined: M,
    UserOutlined: C,
    UserAddOutlined: A,
    SettingOutlined: z,
    GithubOutlined: P,
    ApiOutlined: q
  } = O().antdIcons || {}, { Text: U, Paragraph: N, Title: Q } = x, [D, X] = n("skills"), [Y, re] = n(null), [se, K] = n([]), [pe, fe] = n([]), [F, H] = n(""), [me, _e] = n(""), [Ee, oe] = n(!1), [Ce, ke] = n(
    {}
  ), Ie = Object.keys(Ce).length > 0, [xe, ge] = n(null), [te, ne] = n({}), [J, R] = n([]), [ce, he] = n(""), [Z, ve] = n(""), [ee, we] = n(""), [Te, W] = n(""), [be, Pe] = n({}), [Ze, Ke] = n(/* @__PURE__ */ new Set()), [G, Se] = n(null), [$e, Fe] = n(24), ue = s(Te);
  ue.current = Te;
  const [qe, He] = n([]), [We, ft] = n([]), [Qe, Re] = n([]), [yt, ot] = n(""), [Ue, Ne] = n(!1), [lt, Kt] = n(24), [Pt, ga] = n(24), [fa, ir] = n(!1), [go, ya] = n(!1), [fo, ha] = n([]), [yo, ba] = n(!1), [ho, va] = n([]), [bo, Ea] = n(!1), [vo, wa] = n(!1), [xa, Eo] = n([]), [_a, wo] = n(
    []
  ), [sr, Sa] = n(!1), [ka, Ca] = n(""), [St, Ta] = n(""), [Ma, xo] = n([]), [Ia, _o] = n([]), [or, za] = n(!1), [Aa, $a] = n(""), [kt, Ra] = n(""), [lr, Pa] = n(!1), [Xe, kn] = n(null), [So, La] = n(null), [Xt, ko] = n([]), cr = s(0), dr = s(0), Yt = s(0);
  r(() => {
    let S = !0;
    return Td().then((de) => {
      S && re(de);
    }).catch(() => {
      S && re([]);
    }), Md("zh").then((de) => {
      S && K(de);
    }).catch(() => {
    }), _n().then((de) => {
      S && (R(de), de.length > 0 && (he(de[0].id), W(de[0].id)));
    }).catch(() => {
    }), () => {
      S = !1;
    };
  }, []);
  const en = a(
    async (S) => {
      const de = ++Yt.current, le = S ?? fd();
      if (He(S || le), le.filter((Oe) => Oe.enabled).length === 0) {
        ft([]), ir(!1);
        return;
      }
      ir(!0);
      try {
        const { skills: Oe, errors: je } = await wd(le);
        if (de !== Yt.current) return;
        if (ft(Oe), je.length > 0) {
          for (const Ve of je)
            console.warn(
              `[ugsci] GitHub source '${Ve.label}' error: ${Ve.message}`
            );
          m.warning(
            `部分源加载失败: ${je.map((Ve) => Ve.label).join(", ")}`
          );
        }
      } catch (Oe) {
        if (de !== Yt.current) return;
        m.error(Oe.message || "加载技能源失败");
      } finally {
        de === Yt.current && ir(!1);
      }
    },
    []
  ), vt = a(async (S = !1) => {
    const de = ++dr.current, le = () => de === dr.current;
    Sa(!0), za(!0), Ne(!0), await Promise.allSettled([
      vd(S).then((Ae) => {
        le() && (Eo(Ae.servers), wo(Ae.categories), Ca(""));
      }).catch(() => {
        le() && Ca("MCP 目录暂时无法更新，已有内容仍可浏览。");
      }).finally(() => {
        le() && Sa(!1);
      }),
      zs(S).then((Ae) => {
        le() && (xo(Ae.agents), _o(Ae.categories), $a(""));
      }).catch(() => {
        le() && $a("人才目录暂时无法更新，已有内容仍可浏览。");
      }).finally(() => {
        le() && za(!1);
      }),
      Ed(S).then((Ae) => {
        le() && (Re(Ae.skills), ko(Ae.categories), ot(""));
      }).catch(() => {
        le() && ot("技能目录暂时无法更新，已有内容仍可浏览。");
      }).finally(() => {
        le() && Ne(!1);
      })
    ]);
  }, []);
  r(() => {
    en(), vt(), ha(md()), va(pd());
    const S = dd(() => {
      vt();
    });
    return () => {
      S(), dr.current += 1, Yt.current += 1;
    };
  }, [en, vt]), r(() => {
    Kt(24);
  }, [F, me]), r(() => {
    ga(24);
  }, [Z, kt]);
  const ur = a(
    async (S, de, le, Ae = !1, Oe = !1) => {
      const je = ++cr.current, Ve = () => je === cr.current;
      if (Ae || ke({}), !Oe && Object.keys(le).length === 0) {
        fe([]), oe(!1);
        return;
      }
      oe(!0);
      try {
        const Je = await Id(
          S,
          le,
          20,
          "zh",
          de || void 0
        );
        if (!Ve()) return;
        fe(
          (Et) => Ae ? [...Et, ...Je.results] : Je.results
        );
        const Ua = {};
        for (const [Et, Oo] of Object.entries(Je.by_provider || {}))
          Oo.has_more && (Oe || le[Et] !== void 0) && (Ua[Et] = (le[Et] ?? 1) + 1);
        if (ke(Ua), Je.errors.length > 0)
          for (const Et of Je.errors)
            console.warn(
              `[ugsci] Market provider '${Et.provider}' error: ${Et.message}`
            );
      } catch (Je) {
        if (!Ve()) return;
        m.error(Je.message || "搜索市场失败"), Ae || fe([]);
      } finally {
        Ve() && oe(!1);
      }
    },
    []
  ), Cn = a(() => {
    const S = F.trim(), de = {};
    if (Y !== null) {
      for (const le of Y)
        le.available && (S || me || le.supports_browse) && (de[le.key] = 1);
      ur(
        S,
        me,
        de,
        !1,
        Y.length === 0
      );
    }
  }, [ur, Y, F, me]);
  r(() => {
    ke({});
    const S = window.setTimeout(Cn, 400);
    return () => {
      window.clearTimeout(S), cr.current += 1;
    };
  }, [Cn]);
  const Co = () => {
    ur(F.trim(), me, Ce, !0);
  }, Oa = async (S) => {
    const de = `${S.source}:${S.slug}`;
    try {
      ne((Ae) => ({ ...Ae, [de]: "installing" }));
      const le = await ui(S.source_url);
      le.installed && m.success(
        `技能「${le.name || S.name}」已安装到技能池，可在技能中心查看`
      ), ne((Ae) => {
        const Oe = { ...Ae };
        return delete Oe[de], Oe;
      });
    } catch (le) {
      m.error(di(le) || "安装技能失败"), ne((Ae) => {
        const Oe = { ...Ae };
        return delete Oe[de], Oe;
      });
    }
  }, To = (S) => {
    window.history.pushState({}, "", S), window.dispatchEvent(new PopStateEvent("popstate"));
  }, Mo = async (S) => {
    const de = `github:${S.sourceId}:${S.name}`, le = qe.find((Oe) => Oe.id === S.sourceId), Ae = (le == null ? void 0 : le.accessToken) || void 0;
    try {
      ne((je) => ({ ...je, [de]: "installing" }));
      const Oe = await ui(S.source_url, Ae);
      Oe.installed && m.success(
        `技能「${Oe.name || S.name}」已安装到技能池，可在技能中心查看`
      ), ne((je) => {
        const Ve = { ...je };
        return delete Ve[de], Ve;
      });
    } catch (Oe) {
      m.error(di(Oe) || "安装技能失败"), ne((je) => {
        const Ve = { ...je };
        return delete Ve[de], Ve;
      });
    }
  }, Lt = i(() => {
    const S = [], de = /* @__PURE__ */ new Set();
    for (const le of [...Qe, ...We]) {
      const Ae = le.source_url || `${le.sourceLabel}:${le.name}`;
      de.has(Ae) || (de.add(Ae), S.push(le));
    }
    return S;
  }, [Qe, We]), Na = i(() => {
    const S = [], de = /* @__PURE__ */ new Set();
    if (Xt.length > 0)
      for (const le of Xt)
        de.has(le.id) || (de.add(le.id), S.push(le));
    for (const le of Lt)
      le.tag && !de.has(le.tag) && (de.add(le.tag), S.push({ id: le.tag, label: le.tag }));
    for (const le of Lt)
      !le.isOfficial && le.sourceLabel && !de.has(le.sourceLabel) && (de.add(le.sourceLabel), S.push({ id: le.sourceLabel, label: le.sourceLabel }));
    return S;
  }, [Lt, Xt]), Ot = i(() => {
    let S = Lt;
    if (me) {
      const de = Xt.find(
        (le) => le.id === me
      );
      de && de.tags ? S = S.filter(
        (le) => le.tag && de.tags.includes(le.tag) || le.sourceLabel === me
      ) : S = S.filter(
        (le) => le.tag === me || le.sourceLabel === me
      );
    }
    if (F.trim()) {
      const de = F.toLowerCase();
      S = S.filter(
        (le) => {
          var Ae;
          return le.name.toLowerCase().includes(de) || ((Ae = le.description) == null ? void 0 : Ae.toLowerCase().includes(de));
        }
      );
    }
    return S;
  }, [Lt, F, me, Xt]), Ba = (Y ?? []).filter((S) => S.available), Nt = i(() => me ? pe.filter((S) => {
    const de = Ba.find((le) => le.key === S.source);
    return (de == null ? void 0 : de.label) === me;
  }) : pe, [pe, me, Ba]), Io = D === "skills" ? t.createElement(
    "div",
    null,
    // Top bar: search + filters + install target
    t.createElement(
      "div",
      {
        style: {
          marginBottom: 16,
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap"
        }
      },
      t.createElement(d, {
        placeholder: "搜索技能市场...",
        prefix: j ? t.createElement(j) : void 0,
        value: F,
        onChange: (S) => H(S.target.value),
        allowClear: !0,
        style: { flex: 1, minWidth: 200, maxWidth: 400 }
      }),
      // Pool install info
      t.createElement(
        U,
        { type: "secondary", style: { fontSize: 12 } },
        "安装后进入技能池"
      ),
      // Configure skill source button
      t.createElement(
        c,
        {
          icon: P ? t.createElement(P) : void 0,
          onClick: () => ya(!0),
          size: "small"
        },
        "配置技能源"
      ),
      t.createElement(
        c,
        {
          size: "small",
          loading: Ue,
          onClick: () => {
            Cn(), vt(!0), en();
          }
        },
        "刷新技能目录"
      )
    ),
    // Dynamic category filter tags (from OSS manifest tags + imported sources)
    yt ? t.createElement(_, {
      type: "warning",
      showIcon: !0,
      message: "UGSci 官方 OSS 技能库加载失败",
      description: "请检查网络后点击“刷新技能目录”重试，已加载的技能仍可浏览。",
      style: { marginBottom: 12 }
    }) : null,
    Na.length > 0 ? t.createElement(
      "div",
      {
        style: {
          marginBottom: 12,
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          alignItems: "center"
        }
      },
      t.createElement(
        U,
        {
          type: "secondary",
          style: { fontSize: 12, marginRight: 4 }
        },
        "分类:"
      ),
      t.createElement(
        g,
        {
          style: {
            fontSize: 11,
            cursor: "pointer",
            borderRadius: 12
          },
          color: me === "" ? "blue" : void 0,
          onClick: () => _e("")
        },
        "全部"
      ),
      ...Na.map((S) => {
        const de = We.some(
          (le) => !le.isOfficial && le.sourceLabel === S.id
        );
        return t.createElement(
          g,
          {
            key: S.id,
            style: {
              fontSize: 11,
              cursor: "pointer",
              borderRadius: 12
            },
            color: me === S.id ? de ? "blue" : "geekblue" : void 0,
            icon: de && P ? t.createElement(P) : void 0,
            onClick: () => _e(
              me === S.id ? "" : S.id
            )
          },
          S.label
        );
      })
    ) : null,
    // GitHub skills section
    (fa || Ue) && Lt.length === 0 ? t.createElement(
      "div",
      {
        style: { textAlign: "center", padding: 40, marginBottom: 16 }
      },
      t.createElement(
        l,
        { size: "large" },
        t.createElement(
          "div",
          {
            style: {
              minHeight: 60,
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }
          },
          "正在加载技能..."
        )
      )
    ) : Ot.length > 0 ? t.createElement(
      "div",
      { style: { marginBottom: 20 } },
      t.createElement(
        "div",
        {
          style: {
            marginBottom: 10,
            display: "flex",
            alignItems: "center",
            gap: 6
          }
        },
        P ? t.createElement(P, {
          style: {
            fontSize: 14,
            color: "var(--app-action-link)"
          }
        }) : null,
        t.createElement(
          U,
          { strong: !0, style: { fontSize: 13 } },
          `技能市场 (${Ot.length})`
        )
      ),
      t.createElement(
        u,
        { gutter: [12, 12] },
        ...Ot.slice(0, lt).map((S) => {
          const de = `github:${S.sourceId}:${S.name}`, le = te[de];
          return t.createElement(
            p,
            { key: de, xs: 24, sm: 12, md: 8, lg: 6 },
            t.createElement(
              y,
              {
                hoverable: !0,
                size: "small",
                style: { height: "100%" }
              },
              t.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 8
                  }
                },
                P ? t.createElement(P, {
                  style: {
                    fontSize: 18,
                    color: "var(--app-card-muted, #57606a)"
                  }
                }) : t.createElement(
                  "span",
                  { style: { fontSize: 18 } },
                  "📦"
                ),
                t.createElement(
                  b,
                  { title: S.name },
                  t.createElement(
                    U,
                    {
                      strong: !0,
                      style: {
                        fontSize: 13,
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap"
                      }
                    },
                    S.name
                  )
                )
              ),
              t.createElement(
                N,
                {
                  type: "secondary",
                  style: {
                    fontSize: 11,
                    margin: 0,
                    lineHeight: 1.4
                  },
                  ellipsis: { rows: 2 }
                },
                S.description || "暂无描述"
              ),
              t.createElement(
                "div",
                {
                  style: {
                    marginTop: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center"
                  }
                },
                t.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      gap: 4,
                      flexWrap: "wrap",
                      alignItems: "center"
                    }
                  },
                  // Show source path (e.g. "UGSci/anthropics") in bottom-left
                  S.sourcePath || S.sourceLabel ? t.createElement(
                    "span",
                    {
                      style: {
                        fontSize: 10,
                        color: "var(--app-card-muted, #999)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 2
                      }
                    },
                    q ? t.createElement(q, {
                      style: { fontSize: 10 }
                    }) : null,
                    S.sourcePath || S.sourceLabel
                  ) : null,
                  // Show tag as category badge
                  S.tag ? t.createElement(
                    g,
                    {
                      color: "geekblue",
                      style: { fontSize: 10 }
                    },
                    S.tag
                  ) : null,
                  S.version ? t.createElement(
                    g,
                    { style: { fontSize: 10 } },
                    `v${S.version}`
                  ) : null
                ),
                le ? t.createElement(
                  c,
                  {
                    size: "small",
                    disabled: !0,
                    icon: M ? t.createElement(M) : void 0
                  },
                  "安装中"
                ) : t.createElement(
                  c,
                  {
                    type: "primary",
                    size: "small",
                    icon: E ? t.createElement(E) : void 0,
                    onClick: () => Mo(S)
                  },
                  "安装"
                )
              )
            )
          );
        })
      )
    ) : null,
    Ot.length > lt ? t.createElement(
      "div",
      { style: { textAlign: "center", marginBottom: 20 } },
      t.createElement(
        c,
        {
          onClick: () => Kt((S) => S + 24)
        },
        `显示更多技能（已显示 ${Math.min(
          lt,
          Ot.length
        )} / ${Ot.length}）`
      )
    ) : null,
    // Market results section title
    Nt.length > 0 || Ee ? t.createElement(
      "div",
      {
        style: {
          marginBottom: 10,
          display: "flex",
          alignItems: "center",
          gap: 6
        }
      },
      L ? t.createElement(L, {
        style: { fontSize: 14, color: "var(--app-action-link)" }
      }) : null,
      t.createElement(
        U,
        { strong: !0, style: { fontSize: 13 } },
        `技能市场${Nt.length > 0 ? ` (${Nt.length})` : ""}`
      )
    ) : null,
    // Results grid
    Ee && Nt.length === 0 ? t.createElement(
      "div",
      { style: { textAlign: "center", padding: 60 } },
      t.createElement(l, { size: "large" })
    ) : Nt.length === 0 ? t.createElement(o, {
      description: F ? `未找到匹配「${F}」的技能` : "输入关键词搜索技能市场",
      image: o.PRESENTED_IMAGE_SIMPLE
    }) : t.createElement(
      u,
      { gutter: [12, 12] },
      ...Nt.map((S) => {
        const de = `${S.source}:${S.slug}`, le = te[de];
        return t.createElement(
          p,
          { key: de, xs: 24, sm: 12, md: 8, lg: 6 },
          t.createElement(
            y,
            {
              hoverable: !0,
              size: "small",
              style: { height: "100%", cursor: "pointer" },
              onClick: () => ge(S)
            },
            t.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 8
                }
              },
              S.icon_url ? t.createElement("img", {
                src: S.icon_url,
                alt: S.name,
                style: { width: 24, height: 24, borderRadius: 4 }
              }) : t.createElement(
                "span",
                { style: { fontSize: 18 } },
                "📦"
              ),
              t.createElement(
                b,
                { title: S.name },
                t.createElement(
                  U,
                  {
                    strong: !0,
                    style: {
                      fontSize: 13,
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap"
                    }
                  },
                  S.name
                )
              )
            ),
            t.createElement(
              N,
              {
                type: "secondary",
                style: { fontSize: 11, margin: 0, lineHeight: 1.4 },
                ellipsis: { rows: 2 }
              },
              S.description || "暂无描述"
            ),
            t.createElement(
              "div",
              {
                style: {
                  marginTop: 8,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center"
                }
              },
              t.createElement(
                "div",
                { style: { display: "flex", gap: 4 } },
                t.createElement(
                  g,
                  { color: "geekblue", style: { fontSize: 10 } },
                  S.source
                ),
                S.version ? t.createElement(
                  g,
                  { style: { fontSize: 10 } },
                  `v${S.version}`
                ) : null
              ),
              le ? t.createElement(
                c,
                {
                  size: "small",
                  disabled: !0,
                  icon: M ? t.createElement(M) : void 0
                },
                "安装中"
              ) : t.createElement(
                c,
                {
                  type: "primary",
                  size: "small",
                  icon: E ? t.createElement(E) : void 0,
                  onClick: (Ae) => {
                    Ae.stopPropagation(), Oa(S);
                  }
                },
                "安装"
              )
            )
          )
        );
      })
    ),
    // Load more button
    Ie && !Ee ? t.createElement(
      "div",
      { style: { textAlign: "center", marginTop: 16 } },
      t.createElement(
        c,
        { onClick: Co, loading: Ee },
        "加载更多"
      )
    ) : null,
    // Detail Drawer
    xe ? t.createElement(
      w,
      {
        title: t.createElement(
          "div",
          {
            style: { display: "flex", alignItems: "center", gap: 8 }
          },
          xe.icon_url ? t.createElement("img", {
            src: xe.icon_url,
            alt: xe.name,
            style: { width: 28, height: 28, borderRadius: 4 }
          }) : t.createElement(
            "span",
            { style: { fontSize: 20 } },
            "📦"
          ),
          t.createElement("span", null, xe.name)
        ),
        open: !0,
        onClose: () => ge(null),
        width: 480,
        extra: t.createElement(
          c,
          {
            type: "primary",
            icon: E ? t.createElement(E) : void 0,
            onClick: () => {
              Oa(xe);
            }
          },
          "安装到技能池"
        )
      },
      t.createElement(
        h,
        { column: 1, bordered: !0, size: "small" },
        t.createElement(
          h.Item,
          { label: "来源" },
          xe.source
        ),
        t.createElement(
          h.Item,
          { label: "描述" },
          xe.description || "-"
        ),
        xe.version ? t.createElement(
          h.Item,
          { label: "版本" },
          xe.version
        ) : null,
        xe.author ? t.createElement(
          h.Item,
          { label: "作者" },
          xe.author
        ) : null,
        t.createElement(
          h.Item,
          { label: "来源链接" },
          t.createElement(
            "a",
            { href: xe.source_url, target: "_blank" },
            xe.source_url
          )
        )
      ),
      xe.stats ? t.createElement(
        "div",
        { style: { marginTop: 16 } },
        t.createElement(
          U,
          {
            strong: !0,
            style: { display: "block", marginBottom: 8 }
          },
          "统计"
        ),
        t.createElement(
          "div",
          {
            style: { display: "flex", gap: 12, flexWrap: "wrap" }
          },
          ...Object.entries(xe.stats).map(
            ([S, de]) => t.createElement(
              "div",
              { key: S, style: { textAlign: "center" } },
              t.createElement(
                "div",
                {
                  style: {
                    fontSize: 18,
                    fontWeight: 600,
                    color: "var(--app-action-link)"
                  }
                },
                String(de)
              ),
              t.createElement(
                U,
                { type: "secondary", style: { fontSize: 11 } },
                S
              )
            )
          )
        )
      ) : null
    ) : null
  ) : null, Bt = i(() => {
    let S = Ma;
    if (kt && (S = S.filter((de) => de.category === kt)), Z.trim()) {
      const de = Z.toLowerCase();
      S = S.filter(
        (le) => le.name.toLowerCase().includes(de) || le.description.toLowerCase().includes(de) || le.tags.some((Ae) => Ae.toLowerCase().includes(de))
      );
    }
    return S;
  }, [Ma, Z, kt]), zo = async (S) => {
    if (S.package_manifest) {
      La(S.package_manifest);
      return;
    }
    if (!lr) {
      Pa(!0);
      try {
        const [de, le] = await Promise.all([
          S.instructions ? (async () => {
            const Oe = await En(
              S.instructions.replace(/^\/+/, "")
            );
            if (!Oe.ok)
              throw new Error("专家提示词加载失败，请重试后再创建");
            const je = await Oe.text();
            if (!je.trim()) throw new Error("专家提示词为空，无法创建");
            return je;
          })() : Promise.resolve(S.description),
          S.skills_manifest ? (async () => {
            const Oe = await En(
              S.skills_manifest.replace(/^\/+/, "")
            );
            if (!Oe.ok)
              throw new Error("专家技能清单加载失败，请重试后再创建");
            const je = await Oe.json(), Ve = Array.isArray(je) ? je : je.skills;
            if (!Array.isArray(Ve)) throw new Error("专家技能清单格式无效");
            return Ve.map(
              (Je) => typeof Je == "string" ? Je : Je == null ? void 0 : Je.name
            ).filter((Je) => typeof Je == "string" && Je.trim());
          })() : Promise.resolve([])
        ]), Ae = await ye("/agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: S.name,
            description: S.description,
            skill_names: le
          })
        });
        await Dt(Ae.id, "AGENTS.md", de), m.success(`专家「${S.name}」创建成功，已跳转至专家`), To("/ugsci-experts");
      } catch (de) {
        m.error(de.message || "创建专家失败");
      } finally {
        Pa(!1);
      }
    }
  }, ja = a(async (S) => {
    if (S)
      try {
        const de = await Qr(S);
        if (ue.current !== S) return;
        Pe(
          Object.fromEntries(de.map((le) => [le.key, le]))
        );
      } catch {
        ue.current === S && Pe({});
      }
  }, []);
  r(() => {
    Pe({}), Ke(/* @__PURE__ */ new Set()), Te && ja(Te);
  }, [Te, ja]), r(() => {
    Fe(24);
  }, [ee, St]);
  const Ao = (S) => {
    if (!Te) {
      m.warning("请先选择目标专家");
      return;
    }
    Se({
      template: S,
      agentId: Te,
      existing: be[S.id]
    });
  }, jt = i(() => {
    let S = xa;
    if (St && (S = S.filter((de) => de.category === St)), ee.trim()) {
      const de = ee.toLowerCase();
      S = S.filter(
        (le) => le.name.toLowerCase().includes(de) || le.description.toLowerCase().includes(de) || le.tags.some((Ae) => Ae.toLowerCase().includes(de))
      );
    }
    return S.map(ud);
  }, [xa, ee, St]), $o = D === "mcp" ? t.createElement(
    "div",
    null,
    // Search + agent selector
    t.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 12,
          marginBottom: 16,
          flexWrap: "wrap",
          alignItems: "center"
        }
      },
      t.createElement(d, {
        placeholder: "搜索 MCP 服务器...",
        prefix: j ? t.createElement(j) : void 0,
        value: ee,
        onChange: (S) => we(S.target.value),
        allowClear: !0,
        style: { maxWidth: 300 }
      }),
      t.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        t.createElement(
          U,
          {
            type: "secondary",
            style: { fontSize: 12, whiteSpace: "nowrap" }
          },
          "安装到："
        ),
        t.createElement(f, {
          value: Te,
          onChange: (S) => W(S),
          style: { minWidth: 180 },
          size: "small",
          options: J.map((S) => ({ value: S.id, label: S.name }))
        })
      ),
      // Configure MCP source button
      t.createElement(
        c,
        {
          icon: q ? t.createElement(q) : void 0,
          onClick: () => ba(!0),
          size: "small"
        },
        "配置 MCP 源"
      ),
      t.createElement(
        c,
        {
          size: "small",
          loading: sr,
          onClick: () => vt(!0)
        },
        "刷新目录"
      )
    ),
    ka ? t.createElement(_, {
      type: "warning",
      showIcon: !0,
      message: ka,
      style: { marginBottom: 12 }
    }) : null,
    // Dynamic category tag row (from OSS manifest tag_groups)
    _a.length > 0 ? t.createElement(
      "div",
      {
        style: {
          marginBottom: 12,
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          alignItems: "center"
        }
      },
      t.createElement(
        U,
        {
          type: "secondary",
          style: { fontSize: 12, marginRight: 4 }
        },
        "分类:"
      ),
      t.createElement(
        g,
        {
          style: {
            fontSize: 11,
            cursor: "pointer",
            borderRadius: 12
          },
          color: St === "" ? "blue" : void 0,
          onClick: () => Ta("")
        },
        "全部"
      ),
      ..._a.map(
        (S) => t.createElement(
          g,
          {
            key: S.id,
            style: {
              fontSize: 11,
              cursor: "pointer",
              borderRadius: 12
            },
            color: St === S.id ? "geekblue" : void 0,
            onClick: () => Ta(
              St === S.id ? "" : S.id
            )
          },
          S.label
        )
      )
    ) : null,
    // MCP server cards (dynamic from OSS)
    sr && jt.length === 0 ? t.createElement(
      "div",
      { style: { textAlign: "center", padding: 40 } },
      t.createElement(
        l,
        { size: "large" },
        t.createElement(
          "div",
          {
            style: {
              minHeight: 60,
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }
          },
          "正在加载 MCP 服务器..."
        )
      )
    ) : jt.length === 0 ? t.createElement(o, {
      description: "未找到匹配的 MCP 服务器",
      image: o.PRESENTED_IMAGE_SIMPLE
    }) : t.createElement(
      u,
      { gutter: [12, 12] },
      ...jt.slice(0, $e).map(
        (S, de) => {
          var le, Ae, Oe;
          return t.createElement(
            p,
            { key: S.id, xs: 24, sm: 12, md: 8 },
            t.createElement(
              y,
              {
                hoverable: !0,
                size: "small",
                style: { height: "100%" }
              },
              // Header: emoji + name + tags
              t.createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    marginBottom: 8
                  }
                },
                t.createElement(
                  "span",
                  {
                    style: {
                      fontSize: 28,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 32,
                      height: 32
                    }
                  },
                  S.iconUrl ? t.createElement("img", {
                    src: S.iconUrl,
                    alt: S.name,
                    width: 28,
                    height: 28,
                    decoding: "async",
                    loading: de < 12 ? "eager" : "lazy",
                    style: {
                      width: 28,
                      height: 28,
                      objectFit: "contain"
                    },
                    onError: (je) => {
                      je.target.style.display = "none";
                    }
                  }) : S.emoji
                ),
                t.createElement(
                  "div",
                  { style: { flex: 1 } },
                  t.createElement(
                    U,
                    { strong: !0, style: { fontSize: 14 } },
                    S.name
                  ),
                  t.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        gap: 4,
                        marginTop: 4,
                        flexWrap: "wrap"
                      }
                    },
                    t.createElement(
                      g,
                      { color: "blue", style: { fontSize: 10 } },
                      S.category
                    ),
                    t.createElement(
                      g,
                      {
                        color: S.transport === "stdio" ? "purple" : "cyan",
                        style: { fontSize: 10 }
                      },
                      S.transport
                    ),
                    S.authType === "oauth2" ? t.createElement(
                      g,
                      {
                        color: "geekblue",
                        style: { fontSize: 10 }
                      },
                      "账号登录授权"
                    ) : null,
                    S.env && Object.values(S.env).some(
                      (je) => je.startsWith("your-") || je.includes("${")
                    ) ? t.createElement(
                      g,
                      {
                        color: "orange",
                        style: { fontSize: 10 }
                      },
                      "需配置密钥"
                    ) : null
                  )
                )
              ),
              // Description
              t.createElement(
                N,
                {
                  type: "secondary",
                  style: { fontSize: 12, margin: 0, lineHeight: 1.5 },
                  ellipsis: { rows: 3 }
                },
                S.description
              ),
              (le = S.requirements) != null && le.length || (Ae = S.limitations) != null && Ae.length ? t.createElement(
                "details",
                { style: { marginTop: 8, fontSize: 12 } },
                t.createElement(
                  "summary",
                  {
                    style: {
                      cursor: "pointer",
                      color: "var(--app-action-link, #1677ff)"
                    }
                  },
                  "接入要求与限制"
                ),
                ...[
                  ...S.requirements || [],
                  ...S.limitations || []
                ].map(
                  (je, Ve) => t.createElement(
                    "p",
                    { key: Ve, style: { margin: "6px 0" } },
                    je
                  )
                ),
                Tt(S.source) ? t.createElement(
                  "a",
                  {
                    href: Tt(S.source),
                    target: "_blank",
                    rel: "noopener noreferrer"
                  },
                  "查看来源说明 ↗"
                ) : null
              ) : null,
              // Footer: config preview + install button
              t.createElement(
                "div",
                {
                  style: {
                    marginTop: 10,
                    paddingTop: 8,
                    borderTop: "1px solid var(--app-border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center"
                  }
                },
                t.createElement(
                  U,
                  { type: "secondary", style: { fontSize: 11 } },
                  Ze.has(S.id) ? "已连接 · 工具检测通过" : be[S.id] ? S.authType === "oauth2" && !((Oe = be[S.id].oauth_status) != null && Oe.authorized) ? "已保存 · 待登录授权" : "已保存 · 连接待检测" : S.transport === "stdio" ? `${S.command} ${(S.args || []).join(" ")}` : S.authType === "oauth2" ? "浏览器登录 · 自动检测连接" : "远程服务 · 按账号权限连接"
                ),
                t.createElement(
                  c,
                  {
                    type: "primary",
                    size: "small",
                    icon: q ? t.createElement(q) : void 0,
                    onClick: () => Ao(S)
                  },
                  be[S.id] ? "管理连接" : S.transport === "stdio" ? "添加工具" : "连接"
                )
              )
            )
          );
        }
      )
    ),
    jt.length > $e ? t.createElement(
      "div",
      { style: { textAlign: "center", marginTop: 16 } },
      t.createElement(
        c,
        { onClick: () => Fe((S) => S + 24) },
        `加载更多 MCP（已显示 ${Math.min(
          $e,
          jt.length
        )} / ${jt.length}）`
      )
    ) : null,
    // Future expansion hint
    t.createElement(
      "div",
      {
        style: {
          marginTop: 20,
          padding: 16,
          textAlign: "center",
          border: "1px dashed var(--app-border, #d9d9d9)",
          borderRadius: 8,
          background: "var(--app-fill-faint, #fafafa)"
        }
      },
      L ? t.createElement(L, {
        style: {
          fontSize: 24,
          color: "var(--app-card-muted, #bfbfbf)",
          marginBottom: 8
        }
      }) : null,
      t.createElement(
        U,
        { type: "secondary", style: { fontSize: 12 } },
        "MCP 服务器列表来自 UGSci 官方源，自动同步更新"
      )
    )
  ) : null, Ro = G ? t.createElement(_d, {
    key: `${G.agentId}:${G.template.id}`,
    template: G.template,
    agentId: G.agentId,
    agentName: ((Ha = J.find((S) => S.id === G.agentId)) == null ? void 0 : Ha.name) || G.agentId,
    existing: G.existing,
    onSaved: (S) => {
      ue.current === G.agentId && (Pe((de) => ({ ...de, [S.key]: S })), Ke((de) => {
        const le = new Set(de);
        return le.delete(S.key), le;
      }));
    },
    onConnected: () => {
      ue.current === G.agentId && Ke((S) => new Set(S).add(G.template.id));
    },
    onClose: () => Se(null)
  }) : null, Po = D === "experts" ? t.createElement(
    "div",
    null,
    t.createElement(
      "div",
      {
        style: {
          marginBottom: 16,
          display: "flex",
          gap: 12,
          alignItems: "center",
          flexWrap: "wrap"
        }
      },
      t.createElement(d, {
        placeholder: "搜索人才...",
        prefix: j ? t.createElement(j) : void 0,
        value: Z,
        onChange: (S) => ve(S.target.value),
        allowClear: !0,
        style: { maxWidth: 400, flex: 1, minWidth: 200 }
      }),
      t.createElement(
        c,
        {
          icon: C ? t.createElement(C) : void 0,
          onClick: () => Ea(!0),
          size: "small"
        },
        "配置专家源"
      ),
      t.createElement(
        c,
        {
          size: "small",
          loading: or,
          onClick: () => vt(!0)
        },
        "刷新人才目录"
      ),
      t.createElement(
        c,
        {
          type: "primary",
          size: "small",
          onClick: () => wa(!0)
        },
        "发布 / 更新专家"
      )
    ),
    Aa ? t.createElement(_, {
      type: "warning",
      showIcon: !0,
      message: Aa,
      style: { marginBottom: 12 }
    }) : null,
    // Dynamic category tag row (from OSS manifest tag_groups)
    Ia.length > 0 ? t.createElement(
      "div",
      {
        style: {
          marginBottom: 12,
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          alignItems: "center"
        }
      },
      t.createElement(
        U,
        {
          type: "secondary",
          style: { fontSize: 12, marginRight: 4 }
        },
        "分类:"
      ),
      t.createElement(
        g,
        {
          style: {
            fontSize: 11,
            cursor: "pointer",
            borderRadius: 12
          },
          color: kt === "" ? "blue" : void 0,
          onClick: () => Ra("")
        },
        "全部"
      ),
      ...Ia.map(
        (S) => t.createElement(
          g,
          {
            key: S.id,
            style: {
              fontSize: 11,
              cursor: "pointer",
              borderRadius: 12
            },
            color: kt === S.id ? "geekblue" : void 0,
            onClick: () => Ra(
              kt === S.id ? "" : S.id
            )
          },
          S.label
        )
      )
    ) : null,
    // Agent cards (dynamic from OSS)
    or && Bt.length === 0 ? t.createElement(
      "div",
      { style: { textAlign: "center", padding: 40 } },
      t.createElement(
        l,
        { size: "large" },
        t.createElement(
          "div",
          {
            style: {
              minHeight: 60,
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }
          },
          "正在加载人才市场..."
        )
      )
    ) : Bt.length === 0 ? t.createElement(o, {
      description: "未找到匹配的人才",
      image: o.PRESENTED_IMAGE_SIMPLE
    }) : t.createElement(
      u,
      { gutter: [12, 12] },
      ...Bt.slice(0, Pt).map(
        (S) => t.createElement(
          p,
          { key: S.id, xs: 24, sm: 12, md: 8 },
          t.createElement(
            y,
            {
              hoverable: !0,
              size: "small",
              style: { height: "100%", cursor: "pointer" },
              onClick: () => kn(S)
            },
            t.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  marginBottom: 8
                }
              },
              t.createElement(it, {
                name: S.name,
                size: 40
              }),
              t.createElement(
                "div",
                { style: { flex: 1 } },
                t.createElement(
                  U,
                  { strong: !0, style: { fontSize: 14 } },
                  S.name
                ),
                t.createElement(
                  "div",
                  {
                    style: {
                      display: "flex",
                      gap: 4,
                      marginTop: 4,
                      flexWrap: "wrap"
                    }
                  },
                  S.category ? t.createElement(
                    g,
                    { color: "blue", style: { fontSize: 10 } },
                    Wt(S.category)
                  ) : null,
                  S.tags.includes("mcp") ? t.createElement(
                    g,
                    { color: "purple", style: { fontSize: 10 } },
                    "MCP"
                  ) : null
                )
              )
            ),
            t.createElement(
              N,
              {
                type: "secondary",
                style: { fontSize: 12, margin: 0, lineHeight: 1.5 },
                ellipsis: { rows: 3 }
              },
              S.description
            ),
            t.createElement(
              "div",
              {
                style: {
                  marginTop: 10,
                  paddingTop: 8,
                  borderTop: "1px solid var(--app-border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center"
                }
              },
              t.createElement(
                U,
                { type: "secondary", style: { fontSize: 11 } },
                S.tags.filter(
                  (de) => de !== "agent" && de !== "template" && de !== "workspace"
                ).slice(0, 3).join(" · ") || "人才模板"
              ),
              t.createElement(
                c,
                {
                  type: "primary",
                  size: "small",
                  icon: A ? t.createElement(A) : void 0
                },
                "查看详情"
              )
            )
          )
        )
      )
    ),
    Bt.length > Pt ? t.createElement(
      "div",
      { style: { textAlign: "center", marginTop: 16 } },
      t.createElement(
        c,
        {
          onClick: () => ga((S) => S + 24)
        },
        `显示更多人才（已显示 ${Math.min(
          Pt,
          Bt.length
        )} / ${Bt.length}）`
      )
    ) : null,
    // Info hint
    t.createElement(
      "div",
      {
        style: {
          marginTop: 20,
          padding: 16,
          textAlign: "center",
          border: "1px dashed var(--app-border, #d9d9d9)",
          borderRadius: 8,
          background: "var(--app-fill-faint, #fafafa)"
        }
      },
      L ? t.createElement(L, {
        style: {
          fontSize: 24,
          color: "var(--app-card-muted, #bfbfbf)",
          marginBottom: 8
        }
      }) : null,
      t.createElement(
        U,
        { type: "secondary", style: { fontSize: 12 } },
        "人才市场来自 UGSci 官方源，自动同步更新"
      )
    )
  ) : null, Lo = [
    {
      key: "skills",
      label: t.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        T ? t.createElement(T, { style: { fontSize: 14 } }) : null,
        "技能市场"
      ),
      children: Io
    },
    {
      key: "mcp",
      label: t.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        q ? t.createElement(q, { style: { fontSize: 14 } }) : null,
        "MCP 市场"
      ),
      children: $o
    },
    {
      key: "experts",
      label: t.createElement(
        "span",
        { style: { display: "flex", alignItems: "center", gap: 6 } },
        A ? t.createElement(A, { style: { fontSize: 14 } }) : null,
        "人才市场"
      ),
      children: Po
    }
  ];
  return t.createElement(
    "div",
    { className: "ugsci-marketplace", style: { padding: 24 } },
    e ? null : t.createElement(Yn, {
      title: "市场",
      subtitle: "浏览技能市场 · 选择 MCP 服务器 · 人才市场 · 随时更新能力和专家",
      extra: t.createElement(
        "div",
        { style: { display: "flex", gap: 8 } },
        t.createElement(
          c,
          {
            type: "primary",
            icon: B ? t.createElement(B) : void 0,
            onClick: () => {
              Cn(), en(), vt(!0);
            },
            loading: Ee || fa || Ue || sr || or
          },
          "刷新"
        )
      )
    }),
    t.createElement(v, {
      items: Lo,
      activeKey: D,
      onChange: (S) => X(S)
    }),
    t.createElement(Cd, {
      manifestPath: So,
      onClose: () => La(null)
    }),
    // Skill source config modal
    t.createElement(xd, {
      open: go,
      onClose: () => ya(!1),
      sources: qe,
      onChange: (S) => {
        He(S), en(S);
      }
    }),
    // MCP source config modal
    t.createElement(oi, {
      open: yo,
      onClose: () => ba(!1),
      sources: fo,
      onChange: (S) => ha(S),
      type: "mcp"
    }),
    // MCP token config modal (for templates requiring secrets)
    Ro,
    // Expert source config modal
    t.createElement(Sd, {
      open: vo,
      onClose: () => {
        wa(!1), vt();
      }
    }),
    t.createElement(oi, {
      open: bo,
      onClose: () => Ea(!1),
      sources: ho,
      onChange: (S) => va(S),
      type: "expert"
    }),
    // ── Agent Detail Modal (click card to view details, then create) ──
    Xe ? t.createElement(
      $,
      {
        title: t.createElement(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: 12
            }
          },
          t.createElement(it, {
            name: Xe.name,
            size: 40
          }),
          t.createElement(
            "div",
            null,
            t.createElement(
              U,
              { strong: !0, style: { fontSize: 16 } },
              Xe.name
            ),
            t.createElement(
              "div",
              {
                style: {
                  display: "flex",
                  gap: 4,
                  marginTop: 2,
                  flexWrap: "wrap"
                }
              },
              Xe.category ? t.createElement(
                g,
                { color: "blue", style: { fontSize: 10 } },
                Wt(Xe.category)
              ) : null,
              ...Xe.tags.filter(
                (S) => S !== "agent" && S !== "template" && S !== "workspace"
              ).slice(0, 5).map(
                (S) => t.createElement(
                  g,
                  { key: S, style: { fontSize: 10 } },
                  S
                )
              )
            )
          )
        ),
        open: !0,
        onCancel: () => kn(null),
        width: 640,
        footer: t.createElement(
          "div",
          { style: { textAlign: "right" } },
          t.createElement(
            c,
            {
              onClick: () => kn(null),
              style: { marginRight: 8 }
            },
            "取消"
          ),
          t.createElement(
            c,
            {
              type: "primary",
              loading: lr,
              disabled: lr,
              icon: A ? t.createElement(A) : void 0,
              style: et,
              onClick: async () => {
                await zo(Xe), kn(null);
              }
            },
            Xe.package_manifest ? "安装专家包" : "创建专家"
          )
        )
      },
      // Description
      t.createElement(
        "div",
        { style: { marginBottom: 16 } },
        t.createElement(
          U,
          { strong: !0, style: { display: "block", marginBottom: 6 } },
          "简介"
        ),
        t.createElement(
          N,
          {
            type: "secondary",
            style: { fontSize: 13, lineHeight: 1.7, margin: 0 }
          },
          Xe.description
        )
      ),
      // Skills manifest hint
      Xe.skills_manifest ? t.createElement(
        "div",
        {
          style: {
            marginBottom: 16,
            padding: 12,
            background: "var(--app-success-bg)",
            borderRadius: 8,
            border: "1px solid var(--app-success-border)"
          }
        },
        t.createElement(
          U,
          {
            style: {
              fontSize: 12,
              color: "var(--app-card-success-fg)"
            }
          },
          "✓ 包含技能清单，创建后将自动安装推荐技能"
        )
      ) : null,
      // Instructions hint
      Xe.instructions ? t.createElement(
        "div",
        {
          style: {
            marginBottom: 16,
            padding: 12,
            background: "var(--app-info-bg)",
            borderRadius: 8,
            border: "1px solid var(--app-info-border)"
          }
        },
        t.createElement(
          U,
          { style: { fontSize: 12, color: "var(--app-action-link)" } },
          "✓ 包含系统提示词，创建后将自动写入 AGENTS.md"
        )
      ) : null,
      // Drivers
      Xe.drivers && Object.keys(Xe.drivers).length > 0 ? t.createElement(
        "div",
        null,
        t.createElement(
          U,
          {
            strong: !0,
            style: { display: "block", marginBottom: 6 }
          },
          "推荐引擎"
        ),
        t.createElement(
          "div",
          {
            style: {
              display: "flex",
              gap: 6,
              flexWrap: "wrap"
            }
          },
          ...Object.entries(Xe.drivers).map(
            ([S, de]) => t.createElement(
              g,
              { key: S, color: "cyan", style: { fontSize: 11 } },
              `${S}${de && de.length > 0 ? ` (${de.join(", ")})` : ""}`
            )
          )
        )
      ) : null
    ) : null
  );
}
function Ad() {
  try {
    const t = localStorage.getItem("language") || "";
    if (t) return t.split("-")[0];
  } catch {
  }
  return ((typeof navigator < "u" ? navigator.language : "") || "").split("-")[0] || "en";
}
const mi = {
  zh: "您好，UGSci 智能助手在线。无论是油气藏分析、数值模拟还是工程决策，描述您的场景，我来交付结果。",
  en: "UGSci AI assistant is online. From reservoir analysis to numerical simulation and engineering decisions — describe your scenario and I'll deliver results.",
  ja: "UGSci AIアシスタントがオンラインです。油層解析、数値シミュレーション、エンジニアリングの意思決定など、シナリオを描写してください。結果をお届けします。",
  ru: "UGSci AI-ассистент онлайн. От анализа пласта до численного моделирования и инженерных решений — опишите свой сценарий, и я предоставлю результат.",
  vi: "Trợ lý AI UGSci đang trực tuyến. Từ phân tích mỏ, mô phỏng số đến ra quyết định kỹ thuật — mô tả kịch bản của bạn, tôi sẽ giao kết quả.",
  id: "Asisten AI UGSci sedang online. Dari analisis reservoir, simulasi numerik hingga keputusan engineering — jelaskan skenario Anda, saya akan memberikan hasilnya."
}, pi = {
  zh: {
    label: "能告诉我你都能做点什么吗？",
    value: "能告诉我你都能做点什么吗"
  },
  en: {
    label: "Can you tell me what you can do?",
    value: "Can you tell me what you can do?"
  },
  ja: {
    label: "あなたができることを教えてください",
    value: "あなたができることを教えてください"
  },
  ru: {
    label: "Расскажи, что ты умеешь делать?",
    value: "Расскажи, что ты умеешь делать?"
  },
  vi: {
    label: "Bạn có thể cho tôi biết bạn làm được gì không?",
    value: "Bạn có thể cho tôi biết bạn làm được gì không?"
  },
  id: {
    label: "Bisa cerita apa saja yang bisa Anda lakukan?",
    value: "Bisa cerita apa saja yang bisa Anda lakukan?"
  }
};
function $d() {
  const e = O(), t = e.React, { useEffect: n, useRef: r } = t, a = e.useSelectedAgent ? e.useSelectedAgent() : { id: "default" }, i = (a == null ? void 0 : a.id) || "default", s = r(null), l = r(null);
  return n(() => {
    if (s.current === i) return;
    s.current = i, Jn();
    const o = Ad(), d = mi[o] || mi.en, c = pi[o] || pi.en;
    let m = !1;
    return (async () => {
      var u, p;
      try {
        const y = await Xn(i);
        if (m) return;
        const g = ll(y);
        if (l.current) {
          try {
            l.current();
          } catch {
          }
          l.current = null;
        }
        const b = window.QwenPaw;
        (u = b == null ? void 0 : b.chat) != null && u.welcome && (g.length > 0 ? (l.current = b.chat.welcome.set("ugsci", {
          description: d,
          prompts: g
        }), console.info(
          `[ugsci] Injected ${g.length} welcome prompts for agent "${i}"`
        )) : (l.current = b.chat.welcome.set("ugsci", {
          description: d,
          prompts: [c]
        }), console.info(
          `[ugsci] No skills for agent "${i}" — using default prompt`
        )));
      } catch (y) {
        console.warn(
          `[ugsci] Failed to inject welcome prompts for agent "${i}":`,
          y
        );
        const g = window.QwenPaw;
        if ((p = g == null ? void 0 : g.chat) != null && p.welcome && !m) {
          if (l.current) {
            try {
              l.current();
            } catch {
            }
            l.current = null;
          }
          l.current = g.chat.welcome.set("ugsci", {
            description: d,
            prompts: [c]
          });
        }
      }
    })(), () => {
      m = !0;
    };
  }, [i]), null;
}
const Rd = 256;
let mt = {};
const Rr = /* @__PURE__ */ new Set(), ea = () => Rr.forEach((e) => e()), Pd = (e) => (Rr.add(e), () => Rr.delete(e));
function Ld(e, t) {
  const n = Array.from(
    new Set(t.filter(Boolean)),
    (a) => ht(e, a)
  );
  let r = [];
  return () => {
    let a = 0;
    for (const i of n) {
      const s = mt[i];
      if (s) {
        if (r[a] !== s)
          return r = n.map((l) => mt[l]).filter(Boolean), r;
        a++;
      }
    }
    return a < r.length && (r = r.slice(0, a)), r;
  };
}
function ht(e, t) {
  return `${encodeURIComponent(e)}::${t}`;
}
function Dn(e) {
  return !e || typeof e != "object" ? null : e.ok === !0 && (e.kind === "genui" || e.kind === "genui_patch") ? e : e.genui && typeof e.genui == "object" ? Dn(e.genui) : e.ui && typeof e.ui == "object" ? Dn(e.ui.genui) : null;
}
function gn(e) {
  if (!e || typeof e != "string") return null;
  try {
    const t = JSON.parse(e);
    if (Array.isArray(t)) {
      for (const n of t) {
        const r = (n == null ? void 0 : n.type) === "text" ? n.text : void 0, a = typeof r == "string" ? gn(r) : Dn(n);
        if (a) return a;
      }
      return null;
    }
    return Dn(t);
  } catch {
    return null;
  }
}
function fn(e) {
  var t;
  if (!e || typeof e != "string") return null;
  try {
    const n = JSON.parse(e);
    if (Array.isArray(n)) {
      const r = (t = n.find((a) => (a == null ? void 0 : a.type) === "text")) == null ? void 0 : t.text;
      return typeof r == "string" ? fn(r) : null;
    }
    return n && n.ok === !1 ? n : null;
  } catch {
    return null;
  }
}
const gi = /* @__PURE__ */ new Set([
  "plugin_call_output",
  "function_call_output",
  "tool_call_output",
  "mcp_call_output",
  "component_call_output"
]), hr = /* @__PURE__ */ new Set(["emit_ui_tree", "emit_ui_patch"]);
function As(e) {
  var r, a, i, s;
  if (!Array.isArray(e)) return [];
  const t = [], n = (l, o = !1) => {
    var m, u, p;
    if (!l || typeof l != "object") return;
    if (Array.isArray(l)) {
      const y = o ? l.map((g) => {
        var b;
        return ((b = g == null ? void 0 : g.data) == null ? void 0 : b.name) ?? (g == null ? void 0 : g.name);
      }).filter((g) => !!g).map((g) => String(g)) : [];
      if (o && y.length) {
        const g = y.some(
          (b) => hr.has(b)
        );
        for (const b of l) {
          const x = ((m = b == null ? void 0 : b.data) == null ? void 0 : m.output) ?? (b == null ? void 0 : b.output) ?? ((u = b == null ? void 0 : b.data) == null ? void 0 : u.result) ?? (b == null ? void 0 : b.result) ?? ((p = b == null ? void 0 : b.data) == null ? void 0 : p.content) ?? (b == null ? void 0 : b.content);
          if (x == null) continue;
          const f = typeof x == "string" ? x : JSON.stringify(x), w = gn(f) || (g ? fn(f) : null);
          w && t.push(w);
        }
      }
      l.forEach((g) => n(g));
      return;
    }
    const d = l;
    if (d.type === "tool_result") {
      const g = (Array.isArray(d.output) ? d.output : []).filter((f) => (f == null ? void 0 : f.type) === "text").map((f) => f.text), b = g.length ? g.join(`
`) : d.output, x = g.length ? g : [typeof b == "string" ? b : JSON.stringify(b)];
      for (const f of x) {
        const w = gn(f) || (hr.has(String(d.name || "")) ? fn(f) : null);
        w && t.push(w);
      }
      return;
    }
    const c = gi.has(String(d.type || ""));
    Object.entries(d).forEach(
      ([y, g]) => n(g, c && y === "content")
    );
  };
  n(e);
  for (const l of e) {
    if (!l || typeof l != "object") continue;
    const o = l;
    if (!gi.has(String(o.type || "")) || !Array.isArray(o.content))
      continue;
    const d = o.content, c = (a = (r = d[0]) == null ? void 0 : r.data) == null ? void 0 : a.name;
    if (!c) continue;
    const m = (s = (i = d[1]) == null ? void 0 : i.data) == null ? void 0 : s.output;
    if (m == null) continue;
    const u = typeof m == "string" ? m : JSON.stringify(m), p = gn(u) || (hr.has(String(c)) ? fn(u) : null);
    p && t.push(p);
  }
  return Array.from(
    new Map(
      t.map((l) => [
        `${l.kind}:${l.ui_id}:${l.revision}`,
        l
      ])
    ).values()
  );
}
function Pr(e) {
  const t = ht(e.sessionId, e.uiId), n = mt[t];
  if (n && e.revision < n.revision) return;
  const r = { ...mt }, a = ht("__current_chat__", e.uiId), i = mt[a];
  t !== a && i && i.revision === e.revision && i.sourceToolCallId === e.sourceToolCallId && i.messageId === e.messageId && JSON.stringify(i.tree) === JSON.stringify(e.tree) && delete r[a], (n == null ? void 0 : n.calculationBaseRevision) !== void 0 && e.calculationBaseRevision === n.revision && (e = {
    ...e,
    calculationBaseRevision: n.calculationBaseRevision
  }), r[t] = n && e.revision === n.revision ? { ...n, ...e, tree: n.tree } : e;
  const s = Object.entries(r).sort(
    ([, l], [, o]) => o.updatedAt - l.updatedAt
  );
  mt = Object.fromEntries(s.slice(0, Rd)), ea();
}
function Od(e, t) {
  for (const n of As(t))
    !n.ui_id || !n.tree || Pr({
      schemaVersion: "1",
      uiId: n.ui_id,
      revision: n.revision || 1,
      tree: n.tree,
      sessionId: e,
      sourceToolCallId: n.tool_call_id,
      ...n.kind === "genui_patch" && n.ui_id.startsWith("ui_dom_") ? { calculationBaseRevision: n.base_revision } : {},
      updatedAt: Date.now()
    });
}
const $s = {
  setSnapshot: Pr,
  applyPatch(e, t, n, r) {
    var o, d;
    const a = (o = window.QwenPaw) == null ? void 0 : o.host, i = r ?? ((d = a == null ? void 0 : a.getCurrentSessionId) == null ? void 0 : d.call(a));
    if (!i) return;
    const s = ht(i, e.ui_id), l = mt[s];
    !l || n <= l.revision || Pr({
      ...l,
      tree: t,
      revision: n,
      ...e.ui_id.startsWith("ui_dom_") ? { calculationBaseRevision: e.base_revision } : {},
      updatedAt: Date.now()
    });
  },
  getSnapshot: (e, t) => mt[ht(e, t)],
  clearSession(e) {
    mt = Object.fromEntries(
      Object.entries(mt).filter(
        ([, t]) => t.sessionId !== e
      )
    ), ea();
  },
  hydrateFromMessages: Od
};
function Nd({ children: e }) {
  return e;
}
function Bd() {
  return $s;
}
function jd(e, t) {
  var i, s;
  const n = (s = (i = window.QwenPaw) == null ? void 0 : i.host) == null ? void 0 : s.React;
  if (!n) throw new Error("useGenUiSnapshots: host React not available");
  const r = JSON.stringify(t), a = n.useMemo(
    () => Ld(e, JSON.parse(r)),
    [e, r]
  );
  return n.useSyncExternalStore(Pd, a, a);
}
function Hd(e) {
  $s.clearSession(e);
}
function Ud() {
  mt = {}, ea();
}
function yn(e) {
  var t;
  if (typeof e == "string") {
    if (e.trimStart().startsWith("["))
      try {
        return yn(JSON.parse(e));
      } catch {
      }
    return e;
  }
  if (Array.isArray(e)) {
    const n = (t = e.find((r) => (r == null ? void 0 : r.type) === "text")) == null ? void 0 : t.text;
    return typeof n == "string" ? n : JSON.stringify(e);
  }
  if (e && typeof e == "object") {
    const n = e;
    if (typeof n.text == "string") return n.text;
    if (n.output !== void 0) return yn(n.output);
    if (n.content !== void 0) return yn(n.content);
  }
  return e == null ? "" : JSON.stringify(e);
}
function Dd(e) {
  const t = e.data;
  if (!t) return { resultText: "", status: "calling", toolName: "" };
  const n = t.status || "calling", r = t.content;
  if (!Array.isArray(r) || r.length === 0)
    return { resultText: "", status: n, toolName: "" };
  const a = r[0], i = a == null ? void 0 : a.data, s = (i == null ? void 0 : i.name) || "";
  if (r.length > 1) {
    const l = r[1], o = l == null ? void 0 : l.data, d = (o == null ? void 0 : o.output) ?? (o == null ? void 0 : o.content) ?? (l == null ? void 0 : l.output) ?? (l == null ? void 0 : l.content) ?? (o == null ? void 0 : o.result) ?? (l == null ? void 0 : l.result);
    if (d != null)
      return { resultText: yn(d), status: n, toolName: s };
  }
  if (i != null && i.output) {
    const l = i.output;
    return { resultText: yn(l), status: n, toolName: s };
  }
  return { resultText: "", status: n, toolName: s };
}
function fi(e) {
  var b, x, f, w;
  const t = (b = window.QwenPaw) == null ? void 0 : b.host, n = t == null ? void 0 : t.React;
  if (!n) return null;
  const { resultText: r, status: a, toolName: i } = Dd(
    e
  ), s = a === "in_progress" || a === "calling", l = a === "failed" || a === "error", o = gn(r), d = o ? null : fn(r);
  let c = 0;
  (x = o == null ? void 0 : o.tree) != null && x.root && (c = Rs(o.tree.root));
  const m = i === "emit_ui_patch" || (o == null ? void 0 : o.kind) === "genui_patch", u = l || !!d, p = u ? m ? "卡片更新失败" : "卡片生成失败" : s ? m ? "正在更新卡片…" : "正在生成卡片…" : (f = o == null ? void 0 : o.tree) != null && f.root ? m ? "卡片已更新" : "卡片已生成" : "暂无可展示的卡片";
  if (s && !u)
    return n.createElement("span", { role: "status" }, p);
  const y = (d == null ? void 0 : d.error_code) === "invalid_tree" ? "卡片格式不正确，请重新生成。" : "未能展示卡片，请重试。", g = u ? [d == null ? void 0 : d.message, d == null ? void 0 : d.hint].filter(Boolean).join(`
`) || r : o != null && o.ok ? [
    o.ui_id && `卡片编号：${o.ui_id}`,
    `版本：${o.revision ?? 1}`,
    `共 ${c} 个节点`
  ].filter(Boolean).join(" · ") : r;
  return n.createElement(
    "details",
    {
      style: {
        margin: "4px 0",
        fontSize: 13,
        color: "var(--app-text-secondary, #626c76)"
      }
    },
    n.createElement(
      "summary",
      {
        style: {
          cursor: "pointer",
          color: u ? "var(--ant-color-error-text, #bf3333)" : void 0
        }
      },
      u ? `${p}，${y}` : p
    ),
    ((w = o == null ? void 0 : o.tree) == null ? void 0 : w.root) && !u && n.createElement("div", null, "卡片已在回复正文中展示。"),
    g && n.createElement(
      "div",
      {
        style: {
          padding: "4px 0",
          fontSize: 12,
          overflowWrap: "anywhere",
          whiteSpace: "pre-wrap",
          maxHeight: 160,
          overflowY: "auto"
        }
      },
      g
    )
  );
}
function Rs(e) {
  if (!e || typeof e != "object") return 0;
  let t = 1;
  if (Array.isArray(e.children))
    for (const n of e.children) t += Rs(n);
  return t;
}
function Hn(e) {
  var t;
  if (typeof e == "string") {
    if (e.trimStart().startsWith("["))
      try {
        return Hn(JSON.parse(e));
      } catch {
      }
    return e;
  }
  if (Array.isArray(e)) {
    const n = (t = e.find((r) => (r == null ? void 0 : r.type) === "text")) == null ? void 0 : t.text;
    return typeof n == "string" ? n : JSON.stringify(e);
  }
  if (e && typeof e == "object") {
    const n = e;
    if (typeof n.text == "string") return n.text;
    if (n.output !== void 0) return Hn(n.output);
    if (n.content !== void 0) return Hn(n.content);
  }
  return e == null ? "" : JSON.stringify(e);
}
function qd(e) {
  var s;
  const t = e.data;
  if (!t) return { resultText: "", status: "calling", toolName: "" };
  const n = t.status || "calling", r = t.content;
  if (!Array.isArray(r) || r.length === 0)
    return { resultText: "", status: n, toolName: "" };
  const a = (s = r[0]) == null ? void 0 : s.data, i = (a == null ? void 0 : a.name) || "";
  if (r.length > 1) {
    const l = r[1], o = l == null ? void 0 : l.data, d = (o == null ? void 0 : o.output) ?? (o == null ? void 0 : o.content) ?? (l == null ? void 0 : l.output) ?? (l == null ? void 0 : l.content);
    if (d != null)
      return { resultText: Hn(d), status: n, toolName: i };
  }
  return { resultText: "", status: n, toolName: i };
}
function yi(e) {
  var c;
  const t = (c = window.QwenPaw) == null ? void 0 : c.host, n = t == null ? void 0 : t.React;
  if (!n) return null;
  const { resultText: r, status: a, toolName: i } = qd(
    e
  ), s = i === "get_genui_guide", l = a === "in_progress" || a === "calling";
  let o = s ? "卡片指南" : "组件目录", d = r;
  try {
    const m = r ? JSON.parse(r) : null;
    if (m && typeof m == "object") {
      const u = m.components;
      Array.isArray(u) ? (o = `组件目录（${u.length} 种组件）`, d = u.map((p) => p == null ? void 0 : p.kind).filter(Boolean).join(" · ")) : (m.purpose || m.layout_structure) && (o = "卡片指南", d = String(m.purpose || "已获取卡片布局与语法说明。"));
    }
  } catch {
  }
  return n.createElement(
    "details",
    {
      style: {
        margin: "4px 0",
        border: "1px solid var(--ant-color-border, #d9d9d9)",
        borderRadius: 8,
        padding: "4px 8px",
        fontSize: 13
      }
    },
    n.createElement(
      "summary",
      { style: { cursor: "pointer" } },
      l ? s ? "查阅 卡片指南…" : "查阅组件目录…" : o
    ),
    n.createElement(
      "div",
      {
        style: {
          padding: "8px 4px",
          fontSize: 12,
          color: "#666",
          lineHeight: 1.5
        }
      },
      d || "(waiting…)"
    )
  );
}
const Fd = /* @__PURE__ */ new Set(["send_message"]), hi = 1e4, Vd = 500, bi = {};
function Gd() {
  var e;
  try {
    const t = window.QwenPaw, n = (e = t == null ? void 0 : t.genui) == null ? void 0 : e.config;
    if (n != null && n.allow_actions && Array.isArray(n.allow_actions)) {
      const r = n.allow_actions.filter(
        (a) => typeof a == "string" && a.length > 0
      );
      if (r.length > 0)
        return new Set(r);
    }
  } catch {
  }
  return new Set(Fd);
}
function Wd(e) {
  const t = Date.now(), n = bi[e] || 0;
  return t - n < Vd ? (console.warn("[ugsci.genui] Action '" + e + "' throttled"), !0) : (bi[e] = t, !1);
}
function Zd(e, t) {
  return e.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (n, r) => {
    const a = t[r];
    return a == null ? "" : typeof a == "string" ? a : JSON.stringify(a);
  });
}
function Lr(e, t = {}) {
  var i, s, l, o, d, c, m;
  let n;
  if (typeof e == "string") n = { type: e };
  else if (e && typeof e == "object") n = e;
  else return { ok: !1, message: "无效操作" };
  const r = n.type === "submit_form" ? "send_message" : n.type, a = Gd();
  if (!a.has(r))
    return console.warn(
      "[ugsci.genui] Action '" + n.type + "' not allowed (allowed: " + Array.from(a).join(", ") + ")"
    ), { ok: !1, message: "此操作未获允许" };
  if (Wd(r))
    return { ok: !1, message: "操作过于频繁，请稍后重试" };
  if (r === "send_message") {
    const u = t.formValues || {};
    let p = ((i = n.payload) == null ? void 0 : i.content) || ((s = n.payload) == null ? void 0 : s.message) || "";
    const y = /\{\{\s*[\w.-]+\s*\}\}/.test(p);
    return p = Zd(p, u).trim(), p && !y && Object.keys(u).length > 0 && (p += `
${Object.entries(u).map(
      ([b, x]) => `${b}: ${typeof x == "string" ? x : JSON.stringify(x)}`
    ).join(`
`)}`), !p && Object.keys(u).length > 0 && (p = `${t.formId ? `提交表单 ${t.formId}` : "提交表单"}
${Object.entries(u).map(
      ([x, f]) => `${x}: ${typeof f == "string" ? f : JSON.stringify(f)}`
    ).join(`
`)}`), !p || !p.trim() ? (console.warn("[ugsci.genui] send_message: content is empty"), { ok: !1, message: "消息内容为空" }) : p.length > hi ? (console.warn(
      "[ugsci.genui] send_message: content length " + p.length + " exceeds max " + hi
    ), { ok: !1, message: "消息内容过长" }) : !((d = (o = (l = window.QwenPaw) == null ? void 0 : l.chat) == null ? void 0 : o.sendMessage) != null && d.call(o, p)) ? (console.info(
      "[ugsci.genui] send_message: could not find chat sender, content:",
      p
    ), { ok: !1, message: "当前无法发送消息" }) : { ok: !0, message: "已提交" };
  }
  if (r === "open_url") {
    const u = ((c = n.payload) == null ? void 0 : c.url) || ((m = n.payload) == null ? void 0 : m.href) || "", p = typeof u == "string" ? u.trim() : "";
    return /^https?:\/\//i.test(p) ? (window.open(p, "_blank", "noopener,noreferrer"), { ok: !0, message: "已打开链接" }) : (console.warn("[ugsci.genui] open_url: only http(s) URLs are allowed"), { ok: !1, message: "仅允许 http(s) 链接" });
  }
  return { ok: !1, message: "尚未实现此操作" };
}
const ut = /* @__PURE__ */ new Map(), wn = /* @__PURE__ */ new Map(), Jd = 128, $n = /* @__PURE__ */ new Map();
function qn(e) {
  return e.startsWith("http://") || e.startsWith("https://") || e.startsWith("data:") || e.startsWith("blob:");
}
function Qd(e) {
  return e ? !!(e.startsWith("/") || /^[A-Za-z]:[\\/]/.test(e) || e.startsWith("\\\\")) : !1;
}
function Kd(e) {
  return e.startsWith("workspace://");
}
function Xd(e) {
  return Kd(e) ? e.slice(12) : e;
}
async function Yd(e) {
  if (!e) return null;
  if (qn(e)) return e;
  if (ut.has(e))
    return ut.get(e) ?? null;
  if ($n.has(e))
    return $n.get(e);
  const t = eu(e);
  $n.set(e, t);
  try {
    const n = await t;
    if (!ut.has(e) && ut.size >= Jd) {
      const r = ut.keys().next().value;
      if (r !== void 0) {
        const a = ut.get(r);
        a != null && a.startsWith("blob:") && URL.revokeObjectURL(a), ut.delete(r);
      }
    }
    return ut.set(e, n), n && wn.delete(e), n;
  } finally {
    $n.delete(e);
  }
}
async function eu(e) {
  const t = window.QwenPaw, n = t == null ? void 0 : t.host;
  if (!n) {
    const a = "宿主媒体 API 不可用。请在 QwenPaw 工作区中打开此内容，或改用 http(s)、data、blob URL。";
    return wn.set(e, a), console.warn("[ugsci.genui]", a), null;
  }
  const r = Xd(e);
  if (typeof n.resolveWorkspaceBlob == "function")
    try {
      const a = await n.resolveWorkspaceBlob(r);
      if (a) return a;
    } catch (a) {
      console.warn("[ugsci.genui] host.resolveWorkspaceBlob failed:", a);
    }
  try {
    return await tu(r, n);
  } catch (a) {
    const i = a instanceof Error ? a.message : String(a);
    return wn.set(
      e,
      `无法读取本地媒体：${i}。请确认文件位于当前工作区且文件预览 API 已启用。`
    ), console.warn(
      `[ugsci.genui] Failed to resolve media URL for '${e}':`,
      a
    ), null;
  }
}
async function tu(e, t) {
  let n = null;
  const r = t == null ? void 0 : t.workspaceApi, a = t == null ? void 0 : t.chatApi;
  if (Qd(e) && (a != null && a.filePreviewUrl) ? n = a.filePreviewUrl(e) : r != null && r.getBinaryFileUrl && (n = r.getBinaryFileUrl(e)), !n)
    throw new Error(
      "宿主未提供 workspaceApi.getBinaryFileUrl 或 chatApi.filePreviewUrl"
    );
  const i = {}, s = t == null ? void 0 : t.buildAuthHeaders;
  if (typeof s == "function")
    try {
      const d = s();
      d && typeof d == "object" && Object.assign(i, d);
    } catch {
    }
  const l = await fetch(n, { headers: i });
  if (!l.ok)
    throw new Error(`HTTP ${l.status}: ${l.statusText}`);
  const o = await l.blob();
  return URL.createObjectURL(o);
}
function vi(e) {
  return e ? qn(e) ? e : ut.get(e) ?? null : null;
}
function Ei(e) {
  return wn.get(e) ?? null;
}
function nu() {
  for (const e of ut.values())
    if (e && e.startsWith("blob:"))
      try {
        URL.revokeObjectURL(e);
      } catch {
      }
  ut.clear(), wn.clear();
}
const ru = [
  "Input",
  "NumberInput",
  "Select",
  "Textarea",
  "Switch",
  "Slider",
  "FileInput"
], au = /* @__PURE__ */ new Set([
  "Button",
  "InteractiveButton",
  "ToggleButton",
  "LinkButton"
]);
function Me(e) {
  return typeof e == "string" ? e : e == null ? "" : String(e);
}
function at(e) {
  if (typeof e == "number" && Number.isFinite(e)) return e;
  if (typeof e == "string") {
    const t = Number(e);
    return Number.isFinite(t) ? t : 0;
  }
  return 0;
}
function un(e) {
  return Array.isArray(e) ? e : [];
}
function hn(e) {
  return !!e;
}
function Sn(e) {
  const t = e.props || {}, n = Me(t.name);
  if (n) return n;
  const r = Me(t.label), a = r.match(/^\s*([a-e])(?:\b|\s|（|\()/i);
  return a ? a[1].toLowerCase() : r || Me(e.nodeId);
}
function Ps(e) {
  return ru.includes(e);
}
function Ls(e) {
  return Math.min(Math.max(at(e) || 2, 1), 4);
}
function iu(e, t, n = 6) {
  const r = at(e);
  return Math.min(Math.max(r > 0 ? r : t, 1), n);
}
function su(e) {
  const n = (Me(e) || "16:9").split(":"), r = Number(n[0]), a = Number(n[1]);
  return r > 0 && a > 0 ? `${r} / ${a}` : "16 / 9";
}
function ou(e) {
  return /^https?:\/\//i.test(Me(e).trim());
}
function rt(e, t) {
  const n = {}, r = `${at(t.gap) || 12}px`;
  if (e === "Stack")
    n.display = "flex", n.flexDirection = "column", n.gap = r, t.padding != null && (n.padding = `${at(t.padding)}px`);
  else if (e === "Row")
    n.display = "flex", n.flexDirection = "row", n.gap = r, t.align && (n.alignItems = Me(t.align)), t.justify && (n.justifyContent = Me(t.justify));
  else if (e === "Grid" || e === "FeatureGrid" || e === "KpiBoard" || e === "ImageGallery") {
    const a = e === "KpiBoard" ? 3 : e === "FeatureGrid" ? 2 : e === "ImageGallery" ? 3 : 2, i = e === "FeatureGrid" ? 4 : 6;
    n.display = "grid", n.gridTemplateColumns = `repeat(${iu(
      t.columns,
      a,
      i
    )}, minmax(0, 1fr))`, n.gap = e === "ImageGallery" ? `${at(t.gap) || 8}px` : r;
  } else e === "ScrollArea" ? (n.maxHeight = `${at(t.maxHeight) || 300}px`, n.overflowY = "auto", t.padding != null && (n.padding = `${at(t.padding)}px`)) : e === "AspectBox" ? (n.aspectRatio = su(t.ratio), n.overflow = "hidden", n.borderRadius = "8px", n.display = "flex", n.justifyContent = "center", n.alignItems = "center") : e === "Spacer" && (n.height = `${at(t.size) || 16}px`);
  return n;
}
function ta(e, t) {
  function n(m) {
    return typeof m == "string" ? m : m == null ? "" : String(m);
  }
  function r(m) {
    if (typeof m == "number" && Number.isFinite(m)) return m;
    if (typeof m == "string") {
      const u = Number(m);
      return Number.isFinite(u) ? u : 0;
    }
    return 0;
  }
  function a(m) {
    return Array.isArray(m) ? m : [];
  }
  const i = e.generator && typeof e.generator == "object" ? e.generator : {}, s = a(i.coefficients).map(n).filter(Boolean), l = n(i.type) === "polynomial" || s.length > 0;
  let o = a(e.categories).map(n), d = a(e.series);
  if (l && t) {
    const m = s.length > 0 ? s : ["a", "b", "c", "d", "e"], u = typeof i.xMin == "number" ? i.xMin : -3, p = typeof i.xMax == "number" ? i.xMax : 3, y = Math.min(
      Math.max(r(i.samples) || 61, 10),
      400
    ), g = Array.from(
      { length: y },
      (x, f) => u + (p - u) * f / Math.max(y - 1, 1)
    ), b = m.map((x) => r(t[x]));
    o = g.map((x) => Number(x.toFixed(2)).toString()), d = [
      {
        name: n(i.label) || "f(x)",
        values: g.map(
          (x) => b.reduce(
            (f, w, h) => f + w * Math.pow(x, b.length - h - 1),
            0
          )
        )
      }
    ];
  }
  const c = d.map((m, u) => {
    const p = m && typeof m == "object" ? m : {};
    return {
      name: n(p.name) || `Series ${u + 1}`,
      // Unknown measurements must never acquire a zero bar or a line point.
      values: a(p.values).map(
        (y) => typeof y == "number" || typeof y == "string" && y.trim() ? Number(y) : NaN
      )
    };
  });
  return {
    title: n(e.title),
    chartType: n(e.chart) || "line",
    categories: o,
    series: c,
    height: Math.max(80, r(e.height) || 200),
    showLegend: e.showLegend !== !1,
    stacked: e.stacked === !0,
    empty: o.length === 0 || c.length === 0,
    incomplete: c.some(
      (m) => m.values.length !== o.length || !m.values.every(Number.isFinite)
    )
  };
}
function na(e, t, n = 640) {
  const r = [
    "#1677ff",
    "#52c41a",
    "#faad14",
    "#ff4d4f",
    "#722ed1",
    "#13c2c2",
    "#eb2f96"
  ], { title: a, categories: i, series: s, height: l, chartType: o } = t;
  if (e.replaceChildren(), a) {
    const f = document.createElement("div");
    f.className = "chart-title", f.style.cssText = "font-weight:600;margin-bottom:4px", f.textContent = a, e.appendChild(f);
  }
  if (t.empty) {
    const f = document.createElement("div");
    f.className = "muted", f.textContent = "暂无图表数据", e.appendChild(f);
    return;
  }
  const d = o === "pie", c = o === "bar", m = o === "area";
  if (t.incomplete || d && (s.length !== 1 || s[0].values.some((f) => f < 0) || !s[0].values.some((f) => f > 0))) {
    const f = document.createElement("table");
    f.createCaption().textContent = t.incomplete ? "数据不完整，缺失值以 — 表示" : "饼图需要一组总和大于 0 的非负数据";
    const w = f.createTHead().insertRow();
    for (const k of ["分类", ...s.map((I) => I.name)]) {
      const I = document.createElement("th");
      I.textContent = k, w.appendChild(I);
    }
    const h = f.createTBody(), v = s.reduce(
      (k, I) => Math.max(k, I.values.length),
      i.length
    );
    for (let k = 0; k < v; k++) {
      const I = h.insertRow();
      I.insertCell().textContent = i[k] ?? "—";
      for (const $ of s) {
        const _ = $.values[k];
        I.insertCell().textContent = Number.isFinite(_) ? String(_) : "—";
      }
    }
    e.appendChild(f);
    return;
  }
  const u = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  u.setAttribute("viewBox", `0 0 ${n} ${l}`), u.setAttribute("width", String(n)), u.setAttribute("height", String(l)), u.style.cssText = "display:block;margin:auto;width:100%;height:auto", u.setAttribute("role", "img"), u.setAttribute("aria-label", a || "Chart");
  function p(f, w) {
    const h = document.createElementNS(u.namespaceURI, f);
    for (const [v, k] of Object.entries(w))
      h.setAttribute(v, String(k));
    return u.appendChild(h), h;
  }
  const y = (f) => r[f % r.length];
  function g(f, w, h) {
    const v = document.createElementNS(u.namespaceURI, "title"), k = t.showLegend ? s[h].name + " " : "";
    v.textContent = i[w] + " · " + k + s[h].values[w], f.appendChild(v);
  }
  let b = 0;
  for (const f of s)
    for (const w of f.values) b = Math.max(b, Math.abs(w));
  const x = d || !Number.isFinite(b * 2 * s.length) ? b : 1;
  if (d) {
    const f = s[0].values.map(($) => $ / x), w = f.reduce(($, _) => $ + _, 0), h = n / 2, v = l / 2, k = Math.min(h, v) - 20;
    let I = -Math.PI / 2;
    f.forEach(($, _) => {
      if (!$) return;
      if ($ === w) {
        g(p("circle", { cx: h, cy: v, r: k, fill: y(_) }), _, 0);
        return;
      }
      const B = $ / w * Math.PI * 2, j = (T) => `${h + k * Math.cos(T)} ${v + k * Math.sin(T)}`, E = p("path", {
        d: `M ${h} ${v} L ${j(I)} A ${k} ${k} 0 ${B > Math.PI ? 1 : 0} 1 ${j(I + B)} Z`,
        fill: y(_)
      });
      g(E, _, 0), I += B;
    });
  } else {
    const f = t.stacked && (c || m), w = i.map(() => 0), h = i.map(() => 0);
    let v = 0, k = 0;
    const I = s.map(
      ({ values: C }) => C.map((A, z) => {
        const P = c && A < 0 ? h : w, q = f ? P[z] : 0, U = q + A / x;
        return P[z] = U, v = Math.max(v, U), k = Math.min(k, U), { base: q, top: U };
      })
    ), $ = (C) => {
      const A = (C * x).toPrecision(3);
      return A.includes("e") ? A : String(Number(A));
    }, _ = Math.max(
      30,
      6 * Math.max($(v).length, $(k).length) + 6
    ), B = n - _ - 20, j = B / i.length, E = (C) => l - 20 - (C - k) / (v - k || 1) * (l - 40), T = (C) => c || i.length === 1 ? _ + (C + 0.5) * j : _ + C * B / (i.length - 1), L = (C) => {
      const A = E(C);
      p("line", {
        x1: _,
        x2: n - 20,
        y1: A,
        y2: A,
        stroke: C === 0 ? "#9ca3af" : "var(--ant-color-border-secondary, #e5e7eb)"
      }), p("text", {
        x: _ - 5,
        y: A + 3,
        "font-size": 10,
        "text-anchor": "end",
        fill: "currentColor"
      }).textContent = $(C);
    }, V = Math.min(4, Math.floor((l - 40) / 18));
    for (let C = 0; C <= V; C++) {
      const A = k + (v - k) * (C / V);
      Math.abs(E(A) - E(0)) >= 14 && L(A);
    }
    L(0);
    const M = Math.max(1, Math.ceil(i.length / 8));
    i.forEach((C, A) => {
      A % M && A !== i.length - 1 || (p("text", {
        x: T(A),
        y: l - 6,
        "font-size": 10,
        "text-anchor": "middle",
        fill: "currentColor"
      }).textContent = C.length > 6 ? C.slice(0, 6) + "…" : C);
    }), I.forEach((C, A) => {
      if (c) {
        const P = j * 0.84 / (f ? 1 : I.length);
        C.forEach(({ top: q, base: U }, N) => {
          const Q = p("rect", {
            x: T(N) - j * 0.42 + (f ? 0 : A * P),
            y: Math.min(E(q), E(U)),
            width: P * 0.94,
            height: Math.abs(E(U) - E(q)),
            fill: y(A),
            rx: 2
          });
          g(Q, N, A);
        });
        return;
      }
      const z = C.map((P, q) => `${T(q)},${E(P.top)}`).join(" ");
      if (m) {
        const P = C.map((q, U) => `${T(U)},${E(q.base)}`).reverse();
        p("polygon", {
          points: z + " " + P.join(" "),
          fill: y(A),
          opacity: 0.15
        });
      }
      p("polyline", {
        points: z,
        fill: "none",
        stroke: y(A),
        "stroke-width": 2
      }), C.forEach(({ top: P }, q) => {
        const U = p("circle", {
          cx: T(q),
          cy: E(P),
          r: C.length === 1 ? 3 : 5,
          fill: C.length === 1 ? y(A) : "transparent"
        });
        g(U, q, A);
      });
    });
  }
  if (e.appendChild(u), t.showLegend) {
    const f = document.createElement("div");
    f.className = "legend", f.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;font-size:12px", (d ? i.map(
      (h, v) => `${h || "#" + (v + 1)}: ${s[0].values[v]}`
    ) : s.map((h) => h.name)).forEach((h, v) => {
      const k = document.createElement("span"), I = document.createElement("i");
      I.style.cssText = "display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px", I.style.background = y(v), k.append(I, document.createTextNode(h)), f.appendChild(k);
    }), e.appendChild(f);
  }
}
const lu = {
  check: ["M20 6 9 17l-5-5"],
  warning: [
    "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z",
    "M12 9v4",
    "M12 17h.01"
  ],
  info: [
    "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z",
    "M12 16v-4",
    "M12 8h.01"
  ],
  error: [
    "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z",
    "M15 9l-6 6",
    "M9 9l6 6"
  ],
  chart: ["M3 3v18h18", "M7 16V8", "M12 16v-5", "M17 16V4"],
  image: [
    "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
    "M8 14l2.5-3 2.5 3 3.5-4.5L20 16"
  ]
}, cu = {
  check: "check",
  success: "check",
  "check-circle": "check",
  warning: "warning",
  alert: "warning",
  "alert-triangle": "warning",
  info: "info",
  information: "info",
  "info-circle": "info",
  error: "error",
  "x-circle": "error",
  "close-circle": "error",
  chart: "chart",
  "bar-chart": "chart",
  "bar-chart-2": "chart",
  image: "image",
  photo: "image",
  picture: "image"
};
function Os(e) {
  const t = Me(e).trim();
  if (!t) return { kind: "empty" };
  const n = t.toLowerCase().replace(/\s+/g, "-"), r = cu[n];
  return r ? { kind: "svg", paths: lu[r] } : /^[\w.-]+$/.test(t) ? { kind: "empty" } : t.length <= 8 ? { kind: "emoji", text: t.slice(0, 8) } : { kind: "empty" };
}
function du(e, t, n = {}) {
  const r = Os(t), a = n.size && n.size > 0 ? n.size : 16;
  if (e.setAttribute("aria-hidden", "true"), e.replaceChildren(), r.kind === "emoji") {
    e.textContent = r.text, e.style.fontSize = `${a}px`, n.color && (e.style.color = n.color);
    return;
  }
  if (r.kind === "empty") return;
  const i = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  i.setAttribute("width", String(a)), i.setAttribute("height", String(a)), i.setAttribute("viewBox", "0 0 24 24"), i.setAttribute("fill", "none"), i.setAttribute("stroke", n.color || "currentColor"), i.setAttribute("stroke-width", "2"), i.setAttribute("stroke-linecap", "round"), i.setAttribute("stroke-linejoin", "round"), i.setAttribute("focusable", "false"), i.style.display = "block";
  for (const s of r.paths) {
    const l = document.createElementNS("http://www.w3.org/2000/svg", "path");
    l.setAttribute("d", s), i.appendChild(l);
  }
  e.appendChild(i);
}
let br = null;
function er(e) {
  return br || (br = e.createContext(null)), br;
}
function Ns(e, t = !1) {
  const n = [], r = (a) => {
    if (!(t && a !== e && a.kind === "Form")) {
      Ps(a.kind) && n.push(a);
      for (const i of a.children || []) r(i);
    }
  };
  return r(e), n;
}
function vr(e) {
  return JSON.stringify([e.nodeId, e.kind, Sn(e)]);
}
function Bs(e, t, n) {
  const [r, a] = e.useState(() => /* @__PURE__ */ new Map());
  e.useEffect(() => {
    n || a((s) => {
      if (!s.size) return s;
      const l = new Set(t.map(vr)), o = new Map([...s].filter(([d]) => l.has(d)));
      return o.size === s.size ? s : o;
    });
  }, [t, n]);
  const i = (n == null ? void 0 : n.edits) ?? r;
  return e.useMemo(() => {
    var l, o;
    const s = /* @__PURE__ */ Object.create(null);
    for (const d of t) {
      const c = vr(d), m = i.has(c) ? i.get(c) : ((l = d.props) == null ? void 0 : l.value) ?? ((o = d.props) == null ? void 0 : o.checked);
      m !== void 0 && (s[Sn(d)] = m);
    }
    return {
      edits: i,
      values: s,
      setValue: (n == null ? void 0 : n.setValue) ?? ((d, c) => a((m) => new Map(m).set(vr(d), c)))
    };
  }, [t, i, n]);
}
function uu({
  node: e,
  children: t,
  onValuesChange: n
}) {
  var s, l;
  const r = (l = (s = window.QwenPaw) == null ? void 0 : s.host) == null ? void 0 : l.React;
  if (!r) return null;
  const a = r.useMemo(() => Ns(e), [e]), i = Bs(r, a);
  return r.useEffect(() => {
    n == null || n(i.values);
  }, [i.values, n]), r.createElement(
    er(r).Provider,
    { value: i },
    t
  );
}
const ae = (e) => typeof e == "string" ? e : e != null ? String(e) : "", xt = (e) => typeof e == "number" ? e : typeof e == "string" && Number(e) || 0, zt = (e) => !!e, qt = (e) => Array.isArray(e) ? e : [];
function mu(e, t) {
  var a, i, s, l, o, d, c;
  const n = e.children || [];
  if ((a = e.props) != null && a.editable || t.length < 2 || n.length < 2 || qt((i = e.props) == null ? void 0 : i.headers).some((m) => typeof m != "string" || !m.trim()) || new Set(t).size !== t.length || t.length === 4 && ["variable", "变量"].includes(t[0]) && t[1] === "值" && t[2] === "单位" && t[3] === "来源")
    return null;
  const r = [];
  for (const m of n) {
    if (m.kind !== "TableRow" || (s = m.props) != null && s.editable || ((l = m.children) == null ? void 0 : l.length) !== t.length)
      return null;
    const u = [];
    for (const p of m.children) {
      const y = (o = p.props) == null ? void 0 : o.value;
      if (p.kind !== "TableCell" || (d = p.props) != null && d.editable || (c = p.children) != null && c.length || y !== null && typeof y != "string" && typeof y != "boolean" && !(typeof y == "number" && Number.isFinite(y)))
        return null;
      u.push(y);
    }
    r.push(u);
  }
  return r;
}
const wi = {
  xs: "12px",
  sm: "13px",
  base: "14px",
  lg: "16px"
}, Le = {
  muted: "var(--ant-color-text-secondary, #8c8c8c)",
  default: "var(--ant-color-text, #000000d9)",
  primary: "var(--ant-color-primary, #1677ff)",
  success: "var(--ant-color-success, #52c41a)",
  warning: "var(--ant-color-warning, #faad14)",
  error: "var(--ant-color-error, #ff4d4f)"
};
let Er = null;
function ra(e) {
  return Er || (Er = e.createContext(null)), Er;
}
function pu({ node: e }) {
  var p;
  const t = (p = window.QwenPaw) == null ? void 0 : p.host, n = t == null ? void 0 : t.React, r = (t == null ? void 0 : t.antd) || {};
  if (!n) return null;
  const a = e.props || {}, i = n.useContext(er(n)), [s, l] = n.useState(
    null
  ), o = n.useMemo(
    () => Ns(e, !0),
    [e]
  ), { values: d, setValue: c } = Bs(n, o, i), m = n.useMemo(
    () => ({
      values: d,
      setValue: (y, g) => {
        l(null), c(y, g);
      }
    }),
    [d, c]
  ), u = () => {
    var b, x;
    const y = o.filter((f) => {
      var w;
      return (w = f.props) == null ? void 0 : w.required;
    }).find((f) => {
      const w = Sn(f), h = d[w];
      return h == null || h === "" || Array.isArray(h) && h.length === 0;
    });
    if (y) {
      l({
        ok: !1,
        message: `${ae((b = y.props) == null ? void 0 : b.label) || ae((x = y.props) == null ? void 0 : x.name) || "必填项"}不能为空`
      });
      return;
    }
    const g = a.action && typeof a.action == "object" ? a.action : { type: "submit_form", payload: {} };
    l(
      Lr(g, {
        formValues: d,
        formId: ae(a.formId) || e.nodeId
      })
    );
  };
  return n.createElement(
    ra(n).Provider,
    { value: m },
    n.createElement(
      "div",
      { style: { margin: "4px 0" } },
      a.title ? n.createElement(
        "div",
        { style: { fontWeight: 600, marginBottom: 8 } },
        ae(a.title)
      ) : null,
      ...(e.children || []).map(
        (y, g) => n.createElement(xn(n), {
          key: y.nodeId || g,
          node: y
        })
      ),
      n.createElement(
        r.Button || "button",
        {
          type: "primary",
          size: "small",
          style: { marginTop: 8 },
          onClick: u
        },
        ae(a.submitLabel) || "提交"
      ),
      s ? n.createElement(
        "div",
        {
          role: "status",
          style: {
            marginTop: 6,
            fontSize: 12,
            color: s.ok ? Le.success : Le.error
          }
        },
        s.message
      ) : null
    )
  );
}
function gu({
  node: e,
  fieldType: t
}) {
  var x, f, w;
  const n = (x = window.QwenPaw) == null ? void 0 : x.host, r = n == null ? void 0 : n.React, a = (n == null ? void 0 : n.antd) || {};
  if (!r) return null;
  const i = e.props || {}, s = r.useContext(ra(r)), l = r.useContext(er(r)), o = s || l, [d, c] = r.useState(
    i.value ?? i.checked ?? ""
  ), m = Sn(e), u = i.value ?? i.checked ?? "", p = o ? ((f = o.values) == null ? void 0 : f[m]) ?? u : d, y = (h) => {
    const v = h != null && h.target ? t === "Switch" ? h.target.checked : h.target.value : h;
    o ? o.setValue(e, v) : c(v);
  }, g = (h) => r.createElement(
    "div",
    {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 4,
        margin: "4px 0"
      }
    },
    i.label && t !== "Switch" ? r.createElement(
      "label",
      { style: { fontSize: 12, color: Le.muted } },
      ae(i.label),
      i.required ? r.createElement(
        "span",
        { style: { color: Le.error } },
        " *"
      ) : null
    ) : null,
    h,
    i.description ? r.createElement(
      "span",
      { style: { fontSize: 11, color: Le.muted } },
      ae(i.description)
    ) : null
  ), b = ae(i.label) || ae(i.placeholder) || m;
  return t === "Input" ? g(
    r.createElement(a.Input || "input", {
      "aria-label": b,
      placeholder: ae(i.placeholder),
      value: p,
      onChange: y,
      size: "small"
    })
  ) : t === "NumberInput" ? g(
    r.createElement(a.InputNumber || "input", {
      "aria-label": b,
      value: p,
      min: i.min,
      max: i.max,
      step: i.step,
      onChange: y,
      size: "small",
      style: { width: "100%" }
    })
  ) : t === "Textarea" ? g(
    r.createElement(((w = a.Input) == null ? void 0 : w.TextArea) || "textarea", {
      "aria-label": b,
      placeholder: ae(i.placeholder),
      value: p,
      rows: xt(i.rows) || 3,
      onChange: y,
      style: { width: "100%" }
    })
  ) : t === "Select" ? g(
    r.createElement(
      a.Select || "select",
      {
        "aria-label": b,
        placeholder: ae(i.placeholder),
        value: p || void 0,
        onChange: y,
        size: "small",
        style: { width: "100%" }
      },
      qt(i.options).map(
        (h, v) => {
          var k;
          return r.createElement(
            ((k = a.Select) == null ? void 0 : k.Option) || "option",
            {
              key: v,
              value: ae(typeof h == "object" ? h.value : h)
            },
            ae(typeof h == "object" ? h.label : h)
          );
        }
      )
    )
  ) : t === "Switch" ? r.createElement(
    "div",
    { style: { display: "flex", alignItems: "center", gap: 8 } },
    r.createElement(a.Switch || "input", {
      type: "checkbox",
      checked: !!p,
      onChange: y,
      size: "small"
    }),
    r.createElement("span", null, ae(i.label))
  ) : t === "Slider" ? g(
    r.createElement(
      "div",
      { style: { display: "flex", alignItems: "center", gap: 8 } },
      r.createElement(a.Slider || "input", {
        type: "range",
        value: xt(p),
        min: i.min ?? 0,
        max: i.max ?? 100,
        step: i.step ?? 1,
        onChange: y,
        style: { flex: 1 }
      }),
      r.createElement(
        "span",
        { style: { minWidth: 32, fontSize: 12 } },
        ae(p)
      )
    )
  ) : t === "FileInput" ? r.createElement(
    "label",
    {
      style: {
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        cursor: "pointer"
      }
    },
    r.createElement("span", null, ae(i.label) || "选择文件"),
    r.createElement("input", {
      type: "file",
      multiple: zt(i.multiple),
      accept: ae(i.accept) || void 0,
      onChange: (h) => o == null ? void 0 : o.setValue(
        e,
        Array.from(h.target.files || []).map((v) => ({
          name: v.name,
          size: v.size,
          type: v.type
        }))
      )
    })
  ) : null;
}
function wr({
  node: e,
  link: t = !1,
  toggle: n = !1
}) {
  var p;
  const r = (p = window.QwenPaw) == null ? void 0 : p.host, a = r == null ? void 0 : r.React, i = (r == null ? void 0 : r.antd) || {};
  if (!a) return null;
  const s = e.props || {}, l = a.useContext(ra(a)), [o, d] = a.useState(zt(s.checked)), [c, m] = a.useState(
    null
  ), u = () => {
    n && d((y) => !y), s.action && typeof s.action == "object" ? m(
      Lr(s.action, {
        formValues: l == null ? void 0 : l.values,
        formId: l ? "form" : void 0
      })
    ) : t && typeof s.href == "string" && m(
      Lr({ type: "open_url", payload: { url: s.href } })
    );
  };
  return a.createElement(
    "span",
    { style: { display: "inline-flex", flexDirection: "column", gap: 3 } },
    a.createElement(
      i.Button || "button",
      {
        type: t ? "link" : (n ? o : ae(s.variant) === "primary") ? "primary" : "default",
        size: "small",
        disabled: zt(s.disabled),
        loading: zt(s.loading),
        onClick: u
      },
      ae(s.label) || "Action"
    ),
    c ? a.createElement(
      "span",
      {
        role: "status",
        style: {
          fontSize: 11,
          color: c.ok ? Le.success : Le.error
        }
      },
      c.message
    ) : null
  );
}
let xi = null, Rn = null;
function fu(e) {
  return Rn && xi === e || (xi = e, Rn = class extends e.Component {
    constructor(n) {
      super(n), this.state = { hasError: !1 };
    }
    static getDerivedStateFromError() {
      return { hasError: !0 };
    }
    componentDidUpdate(n) {
      n.node !== this.props.node && this.state.hasError && this.setState({ hasError: !1 });
    }
    componentDidCatch(n) {
      console.error(
        "[ugsci.genui] Component error for kind '%s':",
        this.props.node.kind,
        n
      );
    }
    render() {
      return this.state.hasError ? e.createElement(
        "div",
        {
          style: {
            padding: 8,
            border: "1px dashed var(--ant-color-error, #ff4d4f)",
            borderRadius: 8,
            fontSize: 12,
            color: Le.error,
            fontFamily: "monospace"
          }
        },
        e.createElement(
          "details",
          null,
          e.createElement(
            "summary",
            { style: { cursor: "pointer" } },
            "此处内容显示失败，查看详情"
          ),
          e.createElement(
            "code",
            null,
            `Component error: ${this.props.node.kind}`
          )
        ),
        e.createElement(
          "button",
          {
            type: "button",
            onClick: () => this.setState({ hasError: !1 })
          },
          "重新显示"
        )
      ) : this.props.children;
    }
  }), Rn;
}
function yu({ node: e }) {
  var o;
  const t = (o = window.QwenPaw) == null ? void 0 : o.host;
  if (!(t != null && t.React)) return null;
  const n = t.React, r = t.antd || {}, a = xn(n), i = e.props || {}, s = e.children || [];
  return bu(
    n,
    r,
    e,
    i,
    s,
    () => s.map(
      (d, c) => n.createElement(a, { key: d.nodeId || c, node: d })
    )
  );
}
let Pn = null, _i = null;
function xn(e) {
  return Pn && _i === e || (Pn = e.memo(
    yu,
    (t, n) => t.node === n.node
  ), _i = e), Pn;
}
function hu({
  node: e
}) {
  var r;
  const t = (r = window.QwenPaw) == null ? void 0 : r.host;
  if (!(t != null && t.React)) return null;
  const n = t.React;
  return n.createElement(
    fu(n),
    { node: e },
    n.createElement(xn(n), { node: e })
  );
}
function bu(e, t, n, r, a, i) {
  var s, l;
  switch (n.kind) {
    // ── Layout ───────────────────────────────────────────────────────────
    case "Stack":
      return e.createElement(
        "div",
        { style: rt("Stack", r) },
        i()
      );
    case "Row":
      return e.createElement(
        "div",
        { style: rt("Row", r) },
        i()
      );
    case "Grid":
      return e.createElement(
        "div",
        { style: rt("Grid", r) },
        i()
      );
    case "Spacer":
      return e.createElement("div", { style: rt("Spacer", r) });
    case "ScrollArea":
      return e.createElement(
        "div",
        { style: rt("ScrollArea", r) },
        i()
      );
    case "AspectBox":
      return e.createElement(
        "div",
        { style: rt("AspectBox", r) },
        i()
      );
    // ── Text ─────────────────────────────────────────────────────────────
    case "Text":
      return e.createElement(
        "div",
        {
          style: {
            fontSize: wi[ae(r.size)] || wi.base,
            color: Le[ae(r.color)] || Le.default,
            fontWeight: zt(r.bold) ? "bold" : "normal",
            lineHeight: 1.6
          }
        },
        ae(r.value)
      );
    case "Heading": {
      const o = Ls(r.level), d = {
        1: "24px",
        2: "20px",
        3: "18px",
        4: "16px"
      };
      return e.createElement(
        `h${o}`,
        {
          style: { fontSize: d[o], fontWeight: "bold", margin: "4px 0" }
        },
        ae(r.value)
      );
    }
    case "Divider":
      return !t.Divider && r.label ? e.createElement("strong", { role: "separator" }, ae(r.label)) : e.createElement(
        t.Divider || "hr",
        r.label ? { children: ae(r.label) } : {}
      );
    case "Markdown": {
      const o = (s = window.QwenPaw) == null ? void 0 : s.host, d = o == null ? void 0 : o.ReactMarkdown;
      if (d) {
        const c = o != null && o.remarkGfm ? [o.remarkGfm] : [];
        return e.createElement(
          "div",
          { className: "qwenpaw-genui-markdown" },
          e.createElement(d, {
            children: ae(r.content || r.value),
            remarkPlugins: c
          })
        );
      }
      return e.createElement(
        "div",
        { style: { whiteSpace: "pre-wrap", lineHeight: 1.6 } },
        ae(r.content || r.value)
      );
    }
    case "CodeBlock":
      return e.createElement(
        "pre",
        {
          style: {
            padding: 12,
            background: "var(--ant-color-fill-tertiary, rgba(0,0,0,0.04))",
            borderRadius: 8,
            overflow: "auto",
            fontSize: 13,
            fontFamily: "monospace"
          }
        },
        ae(r.code)
      );
    case "SectionHeader":
      return e.createElement(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 8
          }
        },
        r.icon ? e.createElement("span", { style: { fontSize: 20 } }, ae(r.icon)) : null,
        e.createElement(
          "div",
          null,
          e.createElement(
            "div",
            { style: { fontSize: 16, fontWeight: 600 } },
            ae(r.title)
          ),
          r.subtitle ? e.createElement(
            "div",
            { style: { fontSize: 12, color: Le.muted } },
            ae(r.subtitle)
          ) : null
        )
      );
    case "KeyValueList": {
      const o = qt(r.items);
      return e.createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 4 } },
        ...o.map(
          (d, c) => e.createElement(
            "div",
            {
              key: c,
              style: {
                display: "flex",
                justifyContent: "space-between",
                padding: "2px 0",
                borderBottom: c < o.length - 1 ? "1px solid var(--ant-color-border-secondary, #f0f0f0)" : "none"
              }
            },
            e.createElement(
              "span",
              { style: { color: Le.muted, fontSize: 13 } },
              ae(d.key)
            ),
            e.createElement(
              "span",
              { style: { fontWeight: 500, fontSize: 13 } },
              ae(d.value)
            )
          )
        )
      );
    }
    // ── Status / Display ────────────────────────────────────────────────
    case "Badge":
      return e.createElement(t.Tag || "span", {
        color: ae(r.variant) || "default",
        children: ae(r.value)
      });
    case "Tag":
      return e.createElement(t.Tag || "span", {
        color: ae(r.color) || "default",
        children: ae(r.label)
      });
    case "Stat":
      return e.createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 2 } },
        e.createElement(
          "span",
          { style: { fontSize: 12, color: Le.muted } },
          ae(r.label)
        ),
        e.createElement(
          "span",
          { style: { fontSize: 20, fontWeight: "bold" } },
          ae(r.value)
        ),
        r.delta ? e.createElement(
          "span",
          {
            style: {
              fontSize: 12,
              color: ae(r.trend) === "up" ? Le.success : ae(r.trend) === "down" ? Le.error : Le.muted
            }
          },
          ae(r.delta)
        ) : null
      );
    case "Progress":
      return e.createElement(t.Progress || "div", {
        percent: xt(r.value),
        size: "small"
      });
    case "Skeleton": {
      const o = xt(r.rows) || 3;
      return e.createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 8 } },
        ...Array.from({ length: o }).map(
          (d, c) => e.createElement(t.Skeleton || "div", {
            key: c,
            active: zt(r.active),
            title: !1,
            paragraph: { rows: 1 }
          })
        )
      );
    }
    case "Avatar":
      return e.createElement(Su, {
        src: ae(r.src),
        name: ae(r.name),
        size: xt(r.size) || 32
      });
    case "Icon": {
      const o = Os(r.name), d = xt(r.size) || 16, c = Le[ae(r.color)] || Le.default;
      return o.kind === "emoji" ? e.createElement(
        "span",
        {
          "aria-hidden": !0,
          style: { fontSize: d, color: c, lineHeight: 1 }
        },
        o.text
      ) : o.kind === "svg" ? e.createElement(
        "svg",
        {
          width: d,
          height: d,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: c,
          strokeWidth: 2,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": !0,
          focusable: "false",
          style: { display: "inline-block", verticalAlign: "middle" }
        },
        ...o.paths.map(
          (m, u) => e.createElement("path", { key: u, d: m })
        )
      ) : e.createElement("span", {
        "aria-hidden": !0,
        style: { width: d, height: d, display: "inline-block" }
      });
    }
    // ── Cards ───────────────────────────────────────────────────────────
    case "Card":
      return e.createElement(
        t.Card || "div",
        {
          title: r.title ? ae(r.title) : void 0,
          size: "small",
          style: { margin: "4px 0" }
        },
        i()
      );
    case "DataCard":
      return e.createElement(
        t.Card || "div",
        { size: "small", style: { margin: "4px 0" } },
        e.createElement(
          "div",
          {
            style: {
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }
          },
          e.createElement(
            "div",
            null,
            e.createElement(
              "div",
              { style: { fontSize: 12, color: Le.muted } },
              ae(r.title)
            ),
            e.createElement(
              "div",
              { style: { fontSize: 24, fontWeight: "bold" } },
              ae(r.value)
            )
          ),
          r.icon ? e.createElement(
            "span",
            { style: { fontSize: 32 } },
            ae(r.icon)
          ) : null
        )
      );
    case "MetricCard":
      return e.createElement(
        t.Card || "div",
        { size: "small", style: { margin: "4px 0" } },
        e.createElement(
          "div",
          {
            style: {
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }
          },
          e.createElement(
            "div",
            null,
            e.createElement(
              "div",
              { style: { fontSize: 12, color: Le.muted } },
              ae(r.title)
            ),
            e.createElement(
              "div",
              { style: { fontSize: 24, fontWeight: "bold" } },
              ae(r.value)
            ),
            r.delta ? e.createElement(
              "span",
              {
                style: {
                  fontSize: 12,
                  color: ae(r.trend) === "up" ? Le.success : ae(r.trend) === "down" ? Le.error : Le.muted
                }
              },
              `${ae(r.delta)} ${r.period ? ae(r.period) : ""}`.trim()
            ) : null
          ),
          r.icon ? e.createElement(
            "span",
            { style: { fontSize: 32 } },
            ae(r.icon)
          ) : null
        )
      );
    case "AlertCard":
    case "Alert":
      return e.createElement(t.Alert || "div", {
        type: ae(r.severity) === "success" ? "success" : ae(r.severity) === "warning" ? "warning" : ae(r.severity) === "error" ? "error" : "info",
        message: r.title ? ae(r.title) : void 0,
        description: ae(r.message),
        showIcon: !0,
        style: { margin: "4px 0" }
      });
    case "Callout":
      return e.createElement(t.Alert || "div", {
        type: ae(r.variant) === "tip" ? "success" : ae(r.variant) === "warning" ? "warning" : ae(r.variant) === "important" ? "error" : "info",
        message: r.title ? ae(r.title) : void 0,
        description: ae(r.message),
        showIcon: !0
      });
    case "TimelineCard":
      return e.createElement(
        t.Card || "div",
        { size: "small", style: { margin: "4px 0" } },
        e.createElement(
          "div",
          { style: { display: "flex", gap: 8, alignItems: "flex-start" } },
          e.createElement("div", {
            style: {
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: ae(r.status) === "done" ? Le.success : ae(r.status) === "pending" ? Le.warning : Le.primary,
              marginTop: 4,
              flexShrink: 0
            }
          }),
          e.createElement(
            "div",
            null,
            e.createElement(
              "div",
              { style: { fontWeight: 600 } },
              ae(r.title)
            ),
            r.date ? e.createElement(
              "div",
              { style: { fontSize: 12, color: Le.muted } },
              ae(r.date)
            ) : null,
            r.description ? e.createElement(
              "div",
              { style: { fontSize: 13, marginTop: 4 } },
              ae(r.description)
            ) : null
          )
        )
      );
    case "KpiBoard":
      return e.createElement(
        "div",
        { style: { margin: "4px 0" } },
        r.title ? e.createElement(
          "div",
          { style: { fontSize: 16, fontWeight: 600, marginBottom: 8 } },
          ae(r.title)
        ) : null,
        e.createElement(
          "div",
          { style: rt("KpiBoard", r) },
          i()
        )
      );
    case "FeatureGrid":
      return e.createElement(
        "div",
        { style: { ...rt("FeatureGrid", r), margin: "4px 0" } },
        i()
      );
    case "Stepper": {
      const o = qt(r.steps).map((c) => ae(c)), d = xt(r.current);
      return e.createElement(
        t.Steps || "div",
        { current: d, size: "small", style: { margin: "4px 0" } },
        ...o.map(
          (c, m) => {
            var u;
            return e.createElement(((u = t.Steps) == null ? void 0 : u.Item) || "div", {
              key: m,
              title: c
            });
          }
        )
      );
    }
    // ── Table / List ────────────────────────────────────────────────────
    case "Table": {
      const o = qt(r.headers).map(ae), d = e.createElement(wu, { headers: o, node: n }), c = mu(n, o);
      if (!c) return d;
      const m = window.QwenPaw.host.TableExplorerAction;
      return e.createElement(
        e.Fragment,
        null,
        r.scrollColumns === !0 ? d : e.createElement(js, {
          view: { kind: "table", headers: o, rows: c, compact: !!r.compact },
          fallback: d
        }),
        m && e.createElement(m, { headers: o, rows: c })
      );
    }
    case "List": {
      const o = a.filter((d) => d.kind === "ListItem");
      return e.createElement(
        t.List || "ul",
        { size: "small", style: { margin: "4px 0" } },
        o.map(
          (d, c) => {
            var m, u, p;
            return e.createElement(
              ((m = t.List) == null ? void 0 : m.Item) || "li",
              { key: c },
              (u = d.props) != null && u.icon ? e.createElement(
                "span",
                { style: { marginRight: 6 } },
                ae(d.props.icon)
              ) : null,
              ae((p = d.props) == null ? void 0 : p.value)
            );
          }
        )
      );
    }
    case "ImageGallery": {
      const o = a.filter((d) => d.kind === "Image");
      return e.createElement(
        "div",
        { style: { ...rt("ImageGallery", r), margin: "4px 0" } },
        ...o.map((d, c) => {
          const m = d.props || {};
          return e.createElement(Or, {
            key: c,
            src: ae(m.src),
            alt: ae(m.alt),
            style: {
              width: "100%",
              height: 120,
              objectFit: "cover",
              borderRadius: 8,
              cursor: "pointer"
            }
          });
        })
      );
    }
    // ── Media ───────────────────────────────────────────────────────────
    case "Image":
      return e.createElement(
        "div",
        null,
        e.createElement(Or, {
          src: ae(r.src),
          alt: ae(r.alt),
          style: {
            maxWidth: "100%",
            borderRadius: zt(r.rounded) ? "8px" : void 0,
            maxHeight: r.maxHeight ? `${xt(r.maxHeight)}px` : void 0
          }
        }),
        r.caption ? e.createElement(
          "div",
          { style: { fontSize: 12, color: Le.muted } },
          ae(r.caption)
        ) : null
      );
    case "Chart":
      return e.createElement(xu, { props: r });
    // ── Interactive ─────────────────────────────────────────────────────
    case "Button":
    case "InteractiveButton":
      return e.createElement(wr, { node: n });
    case "ToggleButton":
      return e.createElement(wr, { node: n, toggle: !0 });
    case "LinkButton":
      return e.createElement(wr, { node: n, link: !0 });
    case "Input":
    case "NumberInput":
    case "Select":
    case "Textarea":
    case "Switch":
    case "Slider":
    case "FileInput":
      return e.createElement(gu, { node: n, fieldType: n.kind });
    case "Form":
      return e.createElement(pu, { node: n });
    case "Chip":
      return e.createElement(t.Tag || "span", {
        color: ae(r.color) || "default",
        closable: !0,
        onClose: () => {
        },
        children: ae(r.label)
      });
    case "ChipGroup": {
      const o = qt(r.items);
      return e.createElement(
        "div",
        { style: { display: "flex", flexWrap: "wrap", gap: 4 } },
        ...o.map(
          (d, c) => e.createElement(t.Tag || "span", { key: c }, ae(d))
        )
      );
    }
    // ── Tabs / Accordion ────────────────────────────────────────────────
    case "Tabs": {
      const o = xn(e), c = a.filter((m) => m.kind === "TabItem").map((m) => {
        var u, p, y;
        return {
          key: ae((u = m.props) == null ? void 0 : u.key) || ae((p = m.props) == null ? void 0 : p.tab),
          label: ae((y = m.props) == null ? void 0 : y.tab),
          children: (m.children || []).map(
            (g, b) => e.createElement(o, { key: g.nodeId || b, node: g })
          )
        };
      });
      return t.Tabs ? e.createElement(t.Tabs, {
        items: c,
        defaultActiveKey: ae(r.activeKey) || ((l = c[0]) == null ? void 0 : l.key)
      }) : e.createElement(
        "div",
        null,
        ...c.map(
          (m, u) => e.createElement(
            "div",
            { key: u },
            e.createElement(
              "div",
              { style: { fontWeight: 600, marginBottom: 4 } },
              m.label
            ),
            m.children
          )
        )
      );
    }
    case "TabItem":
      return e.createElement("div", null, i());
    case "Accordion": {
      const o = xn(e), d = a.filter((c) => c.kind === "AccordionItem");
      if (t.Collapse) {
        const c = d.map((m) => {
          var u, p, y;
          return {
            key: ae((u = m.props) == null ? void 0 : u.key) || ae((p = m.props) == null ? void 0 : p.header),
            label: ae((y = m.props) == null ? void 0 : y.header),
            children: (m.children || []).map(
              (g, b) => e.createElement(o, { key: g.nodeId || b, node: g })
            )
          };
        });
        return e.createElement(t.Collapse, { items: c });
      }
      return e.createElement(
        "div",
        null,
        ...d.map(
          (c, m) => {
            var u;
            return e.createElement(
              "details",
              { key: m },
              e.createElement(
                "summary",
                {
                  style: { fontWeight: 600, cursor: "pointer", padding: "4px 0" }
                },
                ae((u = c.props) == null ? void 0 : u.header)
              ),
              e.createElement(
                "div",
                { style: { paddingLeft: 12 } },
                (c.children || []).map(
                  (p, y) => e.createElement(o, { key: p.nodeId || y, node: p })
                )
              )
            );
          }
        )
      );
    }
    case "AccordionItem":
      return e.createElement("div", null, i());
    // ── Debug ───────────────────────────────────────────────────────────
    case "JsonDebug":
      return e.createElement(
        "details",
        { style: { margin: "4px 0", fontSize: 12 } },
        e.createElement("summary", null, ae(r.label) || "Debug JSON"),
        e.createElement(
          "pre",
          {
            style: {
              fontSize: 12,
              padding: 8,
              background: "var(--ant-color-fill-tertiary, rgba(0,0,0,0.04))",
              borderRadius: 4,
              overflow: "auto"
            }
          },
          JSON.stringify(r.data ?? r, null, 2)
        )
      );
    // ── Unknown (safe placeholder) ──────────────────────────────────────
    default:
      return e.createElement(
        "div",
        {
          style: {
            padding: 8,
            border: "1px dashed var(--ant-color-border, #d9d9d9)",
            borderRadius: 8,
            fontSize: 12,
            color: Le.muted,
            fontFamily: "monospace"
          }
        },
        e.createElement(
          "details",
          null,
          e.createElement(
            "summary",
            { style: { cursor: "pointer" } },
            "暂不支持此组件，查看详情"
          ),
          e.createElement("code", null, `Unknown component: ${n.kind}`)
        )
      );
  }
}
function vu(e) {
  const t = "qwenpaw:openui-task-layout-ready";
  return window.addEventListener(t, e), () => window.removeEventListener(t, e);
}
function Eu() {
  var t;
  const e = (t = window.QwenPaw) == null ? void 0 : t.openui;
  return (e == null ? void 0 : e.version) === 1 && typeof e.DataView == "function" ? e.DataView : null;
}
function js(e) {
  const t = window.QwenPaw.host.React, n = t.useSyncExternalStore(vu, Eu);
  return n ? t.createElement(n, e) : e.fallback;
}
function wu({
  node: e,
  headers: t
}) {
  var l, o;
  const { React: n, antd: r = {} } = window.QwenPaw.host, a = (e.children || []).filter((d) => d.kind === "TableRow"), i = t.map((d, c) => ({
    title: d,
    dataIndex: String(c),
    key: String(c)
  })), s = a.map((d, c) => {
    const m = (d.children || []).filter((u) => u.kind === "TableCell");
    return { key: c, ...m.map((u) => {
      var p;
      return ae((p = u.props) == null ? void 0 : p.value);
    }) };
  });
  return n.createElement(r.Table || "table", {
    dataSource: s,
    columns: i,
    ...((l = e.props) == null ? void 0 : l.scrollColumns) === !0 && r.Table ? { scroll: { x: "max-content" } } : {},
    size: (o = e.props) != null && o.compact ? "small" : "middle",
    pagination: !1,
    style: { margin: "4px 0" }
  });
}
function xu({ props: e }) {
  const t = window.QwenPaw.host.React, n = t.useContext(er(t)), r = ta(e, n == null ? void 0 : n.values), a = t.createElement(_u, { model: r });
  return r.empty || r.incomplete ? a : t.createElement(js, {
    view: { kind: "chart", ...r },
    fallback: a
  });
}
function _u({ model: e }) {
  const t = window.QwenPaw.host.React, n = t.useRef(null);
  return t.useLayoutEffect(() => {
    n.current && na(n.current, e);
  }, [e]), t.createElement("div", {
    ref: n,
    style: { margin: "4px 0", maxWidth: "100%", overflowX: "auto" }
  });
}
function Or(e) {
  var d;
  const t = (d = window.QwenPaw) == null ? void 0 : d.host, n = t == null ? void 0 : t.React;
  if (!n) return null;
  const { useState: r, useEffect: a } = n, [i, s] = r(
    vi(e.src) || (qn(e.src) ? e.src : null)
  ), [l, o] = r(
    Ei(e.src)
  );
  return a(() => {
    if (!e.src) return;
    if (qn(e.src)) {
      s(e.src), o(null);
      return;
    }
    const c = vi(e.src);
    if (c) {
      s(c), o(null);
      return;
    }
    s(null), o(null);
    let m = !1;
    return Yd(e.src).then((u) => {
      m || (s(u), o(u ? null : Ei(e.src)));
    }), () => {
      m = !0;
    };
  }, [e.src]), i ? n.createElement("img", {
    src: i,
    alt: e.alt || "",
    "data-genui-media-source": e.src,
    style: e.style || {},
    onError: () => {
      console.warn("[ugsci.genui] Image failed to load:", e.src);
    }
  }) : n.createElement(
    "div",
    {
      role: l ? "alert" : "status",
      style: {
        ...e.style || {},
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 80,
        padding: 12,
        textAlign: "center",
        color: l ? Le.error : Le.muted,
        fontSize: 12,
        background: "var(--ant-color-fill-tertiary, rgba(0,0,0,0.04))",
        borderRadius: 8
      }
    },
    l ? `媒体加载失败：${l}` : "正在解析图片…"
  );
}
function Su(e) {
  var a, i, s;
  const t = (a = window.QwenPaw) == null ? void 0 : a.host, n = t == null ? void 0 : t.React, r = (t == null ? void 0 : t.antd) || {};
  return n ? e.src ? n.createElement(Or, {
    src: e.src,
    alt: e.name,
    style: {
      width: e.size,
      height: e.size,
      borderRadius: "50%",
      objectFit: "cover"
    }
  }) : n.createElement(
    r.Avatar || "div",
    { size: e.size },
    ((s = (i = e.name) == null ? void 0 : i.charAt(0)) == null ? void 0 : s.toUpperCase()) || ""
  ) : null;
}
const ku = `#genui-root { max-width: 960px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px; background: #fff; box-shadow: 0 8px 30px rgba(0,0,0,.05); }
.stack { display: flex; flex-direction: column; gap: 12px; } .row { display: flex; gap: 12px; align-items: center; } .grid { display: grid; gap: 12px; }
.card { padding: 14px; border: 1px solid #e5e7eb; border-radius: 10px; } .card-title,.chart-title { margin-bottom: 8px; font-weight: 600; } .card-subtitle { margin-top: -5px; margin-bottom: 8px; }
.field { display: flex; flex-direction: column; gap: 5px; margin: 5px 0; } .field-label,.description { color: #667085; font-size: 12px; }
input,select,textarea,button { font: inherit; } input:not([type=range]):not([type=checkbox]),select,textarea { width: 100%; padding: 7px 9px; border: 1px solid #d0d5dd; border-radius: 6px; }
input[type=range] { flex: 1; accent-color: #1677ff; } .slider-line,.switch-line { display: flex; align-items: center; gap: 10px; } .slider-value { min-width: 42px; font-size: 12px; }
button { padding: 6px 12px; border: 1px solid #d0d5dd; border-radius: 6px; background: #fff; cursor: pointer; } button.active,.button:hover { color: #1677ff; border-color: #1677ff; }
.tabs { margin: 6px 0; } .tab-buttons { display: flex; gap: 4px; border-bottom: 1px solid #e5e7eb; } .tab-buttons button { border: 0; border-radius: 0; } .tab-buttons button.active { border-bottom: 2px solid #1677ff; } .tab-panel { padding: 12px 2px; } .hidden { display: none; }
details { border-bottom: 1px solid #e5e7eb; } summary { padding: 9px 0; cursor: pointer; font-weight: 600; } .accordion-body { padding: 0 0 10px 12px; }
.chart svg { display: block; width: 100%; height: auto; min-height: 180px; } .legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; } .legend span { display: flex; align-items: center; gap: 4px; } .legend i { width: 10px; height: 10px; border-radius: 2px; }
.tag { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #f0f5ff; color: #1677ff; } .alert { padding: 10px 12px; border: 1px solid #91caff; border-radius: 8px; background: #e6f4ff; }
.code { padding: 12px; overflow: auto; border-radius: 8px; background: #f2f4f7; } .divider { display: flex; align-items: center; margin: 10px 0; border-top: 1px solid #e5e7eb; } .divider span { padding-right: 8px; background: white; transform: translateY(-50%); }
figure { margin: 0; } img { max-width: 100%; } .bold { font-weight: 700; } .muted { color: #667085; } .small { font-size: 12px; } .display-value,.stat-value { font-size: 24px; font-weight: 700; } .offline-status { display: block; margin-top: 5px; color: #b54708; }
.image-gallery { display: grid; gap: 8px; } .avatar { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; display: inline-flex; align-items: center; justify-content: center; } .avatar-fallback { background: #e6f4ff; color: #1677ff; font-weight: 700; }
.icon { display: inline-flex; align-items: center; justify-content: center; } .icon svg { display: block; }
.media-unavailable { min-height: 96px; display: flex; align-items: center; justify-content: center; padding: 12px; border: 1px dashed #f79009; border-radius: 8px; color: #b54708; background: #fffaeb; }
.metric-card { display: flex; justify-content: space-between; align-items: center; } .metric-icon,.section-icon { font-size: 28px; } .section-header { display: flex; align-items: center; gap: 8px; } .profile { display: flex; gap: 12px; align-items: center; }
.key-values { display: grid; grid-template-columns: minmax(100px, 1fr) minmax(120px, 2fr); gap: 5px 12px; margin: 0; } .key-values dt { color: #667085; } .key-values dd { margin: 0; font-weight: 500; text-align: right; }
.data-table { width: 100%; border-collapse: collapse; } .data-table th,.data-table td { padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: left; } .data-table .highlight { background: #f0f5ff; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; } .skeletons { display: flex; flex-direction: column; gap: 8px; } .skeleton { height: 12px; border-radius: 6px; background: #eaecf0; } .scroll-area { overflow-y: auto; } .aspect-box { overflow: hidden; display: flex; align-items: center; justify-content: center; }
.unknown-component { padding: 8px; border: 1px dashed #d0d5dd; border-radius: 8px; color: #667085; font: 12px ui-monospace, monospace; }
@media print { body { padding: 0; } }`, Si = {
  Stack: "stack",
  Row: "row",
  Grid: "grid",
  Card: "card",
  Alert: "alert",
  AlertCard: "alert",
  Callout: "alert",
  FeatureGrid: "grid",
  ScrollArea: "scroll-area",
  AspectBox: "aspect-box",
  Form: "stack form",
  KpiBoard: "stack"
};
function Cu(e) {
  return e.replace(/[&<>"']/g, (t) => t === "&" ? "&amp;" : t === "<" ? "&lt;" : t === ">" ? "&gt;" : t === '"' ? "&quot;" : "&#39;");
}
function Tu(e) {
  return JSON.stringify(e).replace(/</g, "\\u003c");
}
function ie(e, t = "", n) {
  const r = document.createElement(e);
  return t && (r.className = t), n != null && n !== "" && (r.textContent = Me(n)), r;
}
function Ln(e, t) {
  Object.assign(e.style, t);
}
function on(e, t, n) {
  for (const r of t || [])
    e.appendChild(aa(r, n));
  return e;
}
function ki(e, t, n) {
  return t && e.appendChild(ie("div", "muted small", t)), e.appendChild(ie("div", "display-value", n)), e;
}
function Hs(e, t, n, r) {
  const a = Me(e);
  if (r.missing.has(a)) {
    const s = ie(
      "div",
      `media-unavailable ${n}`.trim(),
      "此媒体未能离线嵌入"
    );
    return s.setAttribute("role", "img"), s.setAttribute("aria-label", Me(t)), s;
  }
  const i = ie("img", n);
  return i.src = r.media[a] || a, i.alt = Me(t), i;
}
function Mu(e, t, n) {
  return e ? Hs(e, t, "avatar", n) : ie(
    "span",
    "avatar avatar-fallback",
    Me(t).charAt(0).toUpperCase()
  );
}
function Iu(e) {
  const t = ie("div", "markdown");
  let n = null;
  for (const r of Me(e).split(/\r?\n/)) {
    const a = r.match(/^(#{1,4})\s+(.*)$/), i = r.match(/^\s*[-*]\s+(.*)$/);
    a ? (n = null, t.appendChild(ie(`h${a[1].length}`, "", a[2]))) : i ? (n || (n = ie("ul"), t.appendChild(n)), n.appendChild(ie("li", "", i[1]))) : r.trim() ? (n = null, t.appendChild(ie("p", "", r))) : (n = null, t.appendChild(document.createElement("br")));
  }
  return t;
}
function zu(e, t) {
  const n = e.props || {}, r = e.kind, a = Sn(e), i = ie("label", "field");
  n.label && r !== "Switch" && i.appendChild(
    ie(
      "span",
      "field-label",
      `${Me(n.label)}${n.required ? " *" : ""}`
    )
  );
  let s;
  if (r === "Textarea") {
    const o = ie("textarea");
    o.rows = at(n.rows) || 3, o.placeholder = Me(n.placeholder), s = o;
  } else if (r === "Select") {
    const o = ie("select");
    for (const d of un(n.options)) {
      const c = ie("option"), m = d && typeof d == "object" ? d : null;
      c.value = Me(m ? m.value : d), c.textContent = Me(m ? m.label : d), o.appendChild(c);
    }
    s = o;
  } else {
    const o = ie("input");
    o.type = r === "Slider" ? "range" : r === "Switch" ? "checkbox" : r === "NumberInput" ? "number" : r === "FileInput" ? "file" : "text", n.min != null && (o.min = Me(n.min)), n.max != null && (o.max = Me(n.max)), n.step != null && (o.step = Me(n.step)), r === "FileInput" ? (n.accept && (o.accept = Me(n.accept)), o.multiple = hn(n.multiple)) : o.placeholder = Me(n.placeholder), s = o;
  }
  const l = Object.prototype.hasOwnProperty.call(t.values, a) ? t.values[a] : n.value != null ? n.value : n.checked != null ? n.checked : "";
  if (r === "Switch") {
    const o = s;
    o.checked = hn(l), o.checked ? o.setAttribute("checked", "") : o.removeAttribute("checked");
  } else if (r === "Textarea")
    s.value = Me(l), s.textContent = Me(l);
  else if (r === "Select") {
    const o = Me(l);
    s.value = o;
    for (const d of Array.from(s.options))
      d.value === o ? d.setAttribute("selected", "") : d.removeAttribute("selected");
  } else r !== "FileInput" && (s.value = Me(l), s.setAttribute("value", Me(l)));
  if (s.setAttribute("data-genui-field", a), s.setAttribute("data-genui-kind", r), r === "Switch") {
    const o = ie("span", "switch-line");
    o.append(s, ie("span", "", n.label)), i.appendChild(o);
  } else if (r === "Slider") {
    const o = ie("span", "slider-line");
    o.append(s, ie("output", "slider-value", l)), i.appendChild(o);
  } else
    i.appendChild(s);
  return n.description && i.appendChild(ie("small", "description", n.description)), i;
}
function aa(e, t) {
  var i, s, l, o, d, c, m;
  if (!e || typeof e != "object") return ie("div");
  const n = e.props || {}, r = e.children || [];
  if (Ps(e.kind)) return zu(e, t);
  if (e.kind === "Chart") {
    const u = ie("div", "chart");
    return u.setAttribute("data-genui-chart", JSON.stringify(n)), na(u, ta(n, t.values)), u;
  }
  if (e.kind === "Heading")
    return ie(`h${Ls(n.level)}`, "", n.value);
  if (e.kind === "Text")
    return ie("div", hn(n.bold) ? "text bold" : "text", n.value);
  if (e.kind === "Markdown")
    return Iu(n.content || n.value);
  if (e.kind === "CodeBlock") return ie("pre", "code", n.code);
  if (e.kind === "SectionHeader") {
    const u = ie("div", "section-header");
    n.icon && u.appendChild(ie("span", "section-icon", n.icon));
    const p = ie("div");
    return p.appendChild(ie("strong", "", n.title)), n.subtitle && p.appendChild(ie("div", "muted small", n.subtitle)), u.appendChild(p), u;
  }
  if (e.kind === "KeyValueList") {
    const u = ie("dl", "key-values");
    for (const p of un(n.items)) {
      const y = p && typeof p == "object" ? p : {};
      u.append(ie("dt", "", y.key), ie("dd", "", y.value));
    }
    return u;
  }
  if (e.kind === "Divider") {
    const u = ie("div", "divider");
    return n.label && u.appendChild(ie("span", "", n.label)), u;
  }
  if (e.kind === "Spacer") {
    const u = ie("div");
    return Ln(u, rt("Spacer", n)), u;
  }
  if (e.kind === "Tabs") {
    const u = ie("div", "tabs");
    u.setAttribute("data-genui-tabs", "1");
    const p = ie("div", "tab-buttons"), y = ie("div");
    return r.filter((b) => b.kind === "TabItem").forEach((b, x) => {
      var f;
      p.appendChild(ie("button", x ? "" : "active", (f = b.props) == null ? void 0 : f.tab)), y.appendChild(
        on(
          ie("div", x ? "tab-panel hidden" : "tab-panel"),
          b.children,
          t
        )
      );
    }), u.append(p, y), u;
  }
  if (e.kind === "Accordion") {
    const u = ie("div");
    for (const p of r.filter(
      (y) => y.kind === "AccordionItem"
    )) {
      const y = ie("details");
      y.append(
        ie("summary", "", (i = p.props) == null ? void 0 : i.header),
        on(ie("div", "accordion-body"), p.children, t)
      ), u.appendChild(y);
    }
    return u;
  }
  if (e.kind === "Form") {
    const u = ie("div", "stack form");
    n.title && u.appendChild(ie("div", "card-title", n.title)), on(u, r, t);
    const p = ie("button", "button", Me(n.submitLabel) || "提交");
    return p.setAttribute("data-genui-submit", "1"), u.appendChild(p), u;
  }
  if (au.has(e.kind)) {
    const u = ie(
      "button",
      e.kind === "LinkButton" ? "link-button" : "button",
      Me(n.label) || "Action"
    );
    return hn(n.disabled) && (u.disabled = !0), u.setAttribute("data-genui-action", e.kind), e.kind === "LinkButton" && ou(n.href) && u.setAttribute("data-genui-href", Me(n.href).trim()), u;
  }
  if (e.kind === "Image") {
    const u = ie("figure");
    return u.appendChild(Hs(n.src, n.alt, "", t)), n.caption && u.appendChild(ie("figcaption", "", n.caption)), u;
  }
  if (e.kind === "ImageGallery") {
    const u = ie("div", "image-gallery");
    Ln(u, rt("ImageGallery", n));
    for (const p of r.filter((y) => y.kind === "Image"))
      u.appendChild(aa(p, t));
    return u;
  }
  if (e.kind === "Avatar") return Mu(n.src, n.name, t);
  if (e.kind === "Badge" || e.kind === "Tag" || e.kind === "Chip")
    return ie("span", "tag", n.value || n.label);
  if (e.kind === "Progress") {
    const u = ie("progress");
    return u.max = 100, u.value = at(n.value), u;
  }
  if (e.kind === "Stat") {
    const u = ie("div", "stat");
    return u.append(
      ie("span", "muted small", n.label),
      ie("strong", "stat-value", n.value)
    ), n.delta && u.appendChild(
      ie("span", `small trend-${Me(n.trend)}`, n.delta)
    ), u;
  }
  if (e.kind === "DataCard" || e.kind === "MetricCard") {
    const u = ie("div", "card metric-card"), p = ki(ie("div"), n.title, n.value);
    return n.delta && p.appendChild(
      ie(
        "div",
        `small trend-${Me(n.trend)}`,
        `${Me(n.delta)}${n.period ? ` ${Me(n.period)}` : ""}`
      )
    ), u.appendChild(p), n.icon && u.appendChild(ie("span", "metric-icon", n.icon)), u;
  }
  if (e.kind === "TimelineCard") {
    const u = ie("div", "card timeline");
    return u.append(
      ie("i", `timeline-dot status-${Me(n.status)}`),
      ki(ie("div"), n.title, n.date)
    ), n.description && u.appendChild(ie("div", "small", n.description)), u;
  }
  if (e.kind === "Stepper") {
    const u = ie("ol", "stepper");
    return un(n.steps).forEach((p, y) => {
      u.appendChild(
        ie("li", y <= at(n.current) ? "active" : "", p)
      );
    }), u;
  }
  if (e.kind === "Table") {
    const u = ie("table", "data-table"), p = ie("thead"), y = ie("tr");
    for (const b of un(n.headers))
      y.appendChild(ie("th", "", b));
    p.appendChild(y);
    const g = ie("tbody");
    for (const b of r.filter((x) => x.kind === "TableRow")) {
      const x = ie("tr", (s = b.props) != null && s.highlight ? "highlight" : "");
      for (const f of (b.children || []).filter(
        (w) => w.kind === "TableCell"
      )) {
        const w = ie("td", (l = f.props) != null && l.bold ? "bold" : "", (o = f.props) == null ? void 0 : o.value);
        (d = f.props) != null && d.align && (w.style.textAlign = Me(f.props.align)), x.appendChild(w);
      }
      g.appendChild(x);
    }
    return u.append(p, g), u;
  }
  if (e.kind === "List") {
    const u = ie(hn(n.ordered) ? "ol" : "ul", "data-list");
    for (const p of r.filter((y) => y.kind === "ListItem"))
      u.appendChild(
        ie(
          "li",
          "",
          `${(c = p.props) != null && c.icon ? `${Me(p.props.icon)} ` : ""}${Me(
            (m = p.props) == null ? void 0 : m.value
          )}`
        )
      );
    return u;
  }
  if (e.kind === "ChipGroup") {
    const u = ie("div", "chips");
    for (const p of un(n.items))
      u.appendChild(ie("span", "tag", p));
    return u;
  }
  if (e.kind === "Skeleton") {
    const u = ie("div", "skeletons");
    for (let p = 0; p < (at(n.rows) || 3); p += 1)
      u.appendChild(ie("i", "skeleton"));
    return u;
  }
  if (e.kind === "Icon") {
    const u = ie("span", "icon");
    return du(u, n.name, { size: at(n.size) || 16 }), u;
  }
  if (e.kind === "JsonDebug") {
    const u = ie("details");
    return u.append(
      ie("summary", "", Me(n.label) || "Debug JSON"),
      ie(
        "pre",
        "code",
        JSON.stringify(n.data == null ? n : n.data, null, 2)
      )
    ), u;
  }
  if (e.kind === "KpiBoard") {
    const u = ie("div", "stack");
    n.title && u.appendChild(ie("div", "card-title", n.title));
    const p = ie("div", "grid");
    return Ln(p, rt("KpiBoard", n)), on(p, r, t), u.appendChild(p), u;
  }
  if (!Object.prototype.hasOwnProperty.call(Si, e.kind))
    return ie(
      "div",
      "unknown-component",
      `Unknown component: ${Me(e.kind)}`
    );
  const a = ie("div", Si[e.kind]);
  return Ln(a, rt(e.kind, n)), e.kind === "Card" && n.title && a.appendChild(ie("div", "card-title", n.title)), e.kind === "Card" && n.subtitle && a.appendChild(ie("div", "muted small card-subtitle", n.subtitle)), (e.kind === "Alert" || e.kind === "AlertCard" || e.kind === "Callout") && (n.title || n.message) ? (n.title && a.appendChild(ie("strong", "", n.title)), n.message && a.appendChild(ie("div", "", n.message))) : on(a, r, t), a;
}
function Ci(e, t) {
  const n = Function.prototype.toString.call(e).replace(/^export\s+/, "").trim();
  if (!n.includes("{")) throw new Error(`cannot serialize ${t}`);
  return `var ${t} = (${n});`;
}
function Au() {
  return `(function () {
  "use strict";
  ${Ci(ta, "resolveChartModel")}
  ${Ci(na, "paintChartElement")}
  var values = JSON.parse(document.getElementById("genui-values-data").textContent || "{}");
  function refreshCharts() {
    document.querySelectorAll("[data-genui-chart]").forEach(function (holder) {
      var props = JSON.parse(holder.getAttribute("data-genui-chart") || "{}");
      paintChartElement(holder, resolveChartModel(props, values));
    });
  }
  document.querySelectorAll("[data-genui-field]").forEach(function (control) {
    var name = control.getAttribute("data-genui-field");
    var kind = control.getAttribute("data-genui-kind");
    var output = control.parentElement && control.parentElement.querySelector("output");
    var update = function () {
      if (kind === "Switch") values[name] = control.checked;
      else if (kind === "NumberInput" || kind === "Slider") values[name] = Number(control.value);
      else if (kind === "FileInput") values[name] = Array.prototype.map.call(control.files || [], function (file) { return { name: file.name, size: file.size, type: file.type }; });
      else values[name] = control.value;
      if (output) output.textContent = String(values[name]);
      refreshCharts();
    };
    if (Object.prototype.hasOwnProperty.call(values, name) && kind !== "FileInput") {
      if (kind === "Switch") control.checked = Boolean(values[name]);
      else control.value = String(values[name] == null ? "" : values[name]);
      if (output) output.textContent = String(values[name]);
    }
    control.addEventListener(kind === "Select" || kind === "Switch" || kind === "FileInput" ? "change" : "input", update);
  });
  refreshCharts();
  document.querySelectorAll("[data-genui-tabs]").forEach(function (root) {
    var buttons = root.querySelector(".tab-buttons");
    var panels = buttons && buttons.nextElementSibling;
    if (!buttons || !panels) return;
    Array.prototype.forEach.call(buttons.children, function (button, index) {
      button.addEventListener("click", function () {
        Array.prototype.forEach.call(buttons.children, function (item) { item.classList.remove("active"); });
        Array.prototype.forEach.call(panels.children, function (item) { item.classList.add("hidden"); });
        button.classList.add("active");
        if (panels.children[index]) panels.children[index].classList.remove("hidden");
      });
    });
  });
  document.querySelectorAll("[data-genui-submit]").forEach(function (button) {
    button.addEventListener("click", function () {
      var form = button.parentElement;
      if (form && !form.querySelector(".offline-status")) {
        var status = document.createElement("small");
        status.className = "offline-status";
        status.textContent = "这是离线导出页面，表单值会保留在当前页面中，但不会提交到 QwenPaw。";
        form.appendChild(status);
      }
    });
  });
  document.querySelectorAll("[data-genui-action]").forEach(function (button) {
    button.addEventListener("click", function () {
      var kind = button.getAttribute("data-genui-action");
      var href = button.getAttribute("data-genui-href") || "";
      if (kind === "ToggleButton") button.classList.toggle("active");
      else if (kind === "LinkButton" && /^https?:\\/\\//.test(href)) {
        window.open(href, "_blank", "noopener,noreferrer");
      } else {
        var status = button.nextElementSibling;
        if (!status || !status.classList.contains("offline-status")) {
          status = document.createElement("small");
          status.className = "offline-status";
          status.textContent = "离线导出不支持发送消息或提交到 QwenPaw";
          button.after(status);
        }
      }
    });
  });
  window.__GENUI_EXPORT__ = { values: values, refresh: refreshCharts };
})();`;
}
function $u(e, t = {}, n = { sources: {}, missing: [] }) {
  const r = ie("main");
  return r.id = "genui-root", r.appendChild(
    aa(e, {
      values: t,
      media: n.sources || {},
      missing: new Set(n.missing || [])
    })
  ), r;
}
function Us(e, t = {}, n = { sources: {}, missing: [] }, r = "GenUI") {
  const a = $u(e, t, n);
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${Cu(String(r || "GenUI").slice(0, 120))}</title>
  <style>
    :root { color-scheme: light; }
    html, body { margin: 0; padding: 0; background: #f5f7fa; color: #1f2329; }
    body { padding: 24px; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
    *, *::before, *::after { box-sizing: border-box; }
    ${ku}
  </style>
</head>
<body>${a.outerHTML}
<script id="genui-values-data" type="application/json">${Tu(
    t
  )}<\/script>
<script>${Au()}<\/script></body>
</html>`;
}
function Ds(e, t) {
  const n = document.createElement("a");
  n.download = t, n.href = e, n.click();
}
async function Ru(e, t) {
  const { toPng: n } = await Promise.resolve().then(() => Np);
  let r = e, a;
  const i = '[data-openui-view="table"]';
  if (e.classList.contains("qwenpaw-calculation-card") || e.querySelector(i)) {
    let s = 0;
    e.querySelectorAll(
      `.ant-table-content, ${i} .openui-scrollable-table-scroll-container`
    ).forEach((l) => {
      s = Math.max(s, l.scrollWidth - l.clientWidth);
    }), s > 0 && (a = document.createElement("div"), Object.assign(a.style, {
      position: "fixed",
      right: "100%",
      top: "0",
      width: Math.min(4096, e.offsetWidth + s + 2) + "px",
      pointerEvents: "none"
    }), r = e.cloneNode(!0), a.appendChild(r), (e.parentElement || document.body).appendChild(a));
  }
  try {
    const s = await n(r, {
      cacheBust: !0,
      filter: (l) => !(l instanceof Element && (l.hasAttribute("data-calculation-action") || l.classList.contains("openui-scrollable-table-control"))),
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      backgroundColor: "#ffffff"
    });
    Ds(s, `${t}.png`), console.info("[ugsci.genui] PNG export created", {
      filename: t,
      via: "html-to-image"
    });
  } finally {
    a == null || a.remove();
  }
}
function Pu(e) {
  return new Promise((t, n) => {
    const r = new FileReader();
    r.onload = () => t(String(r.result || "")), r.onerror = () => n(r.error || new Error("media encoding failed")), r.readAsDataURL(e);
  });
}
async function Lu(e) {
  const t = e.currentSrc || e.src;
  if (!t) return null;
  if (t.startsWith("data:")) return t;
  try {
    const n = await fetch(t);
    return n.ok ? await Pu(await n.blob()) : null;
  } catch {
    try {
      const n = document.createElement("canvas");
      n.width = e.naturalWidth, n.height = e.naturalHeight;
      const r = n.getContext("2d");
      return !r || !n.width || !n.height ? null : (r.drawImage(e, 0, 0), n.toDataURL("image/png"));
    } catch {
      return null;
    }
  }
}
async function qs(e) {
  const t = {}, n = [], r = Array.from(
    e.querySelectorAll("img[data-genui-media-source]")
  );
  return await Promise.all(
    r.map(async (a) => {
      const i = a.dataset.genuiMediaSource || "", s = await Lu(a);
      i && (s ? t[i] = s : n.push(i));
    })
  ), { sources: t, missing: Array.from(new Set(n)) };
}
async function Ou(e, t, n, r, a = r) {
  const i = await qs(e), s = Us(
    t,
    n,
    i,
    a
  ), l = new Blob([s], { type: "text/html;charset=utf-8" }), o = URL.createObjectURL(l);
  Ds(o, `${r}.html`), setTimeout(() => URL.revokeObjectURL(o), 1e3), i.missing.length && console.warn(
    "[ugsci.genui] HTML export has media that could not be embedded",
    { filename: r, missing: i.missing }
  ), console.info("[ugsci.genui] HTML export created", {
    filename: r,
    bytes: l.size,
    embeddedMedia: Object.keys(i.sources).length,
    missingMedia: i.missing.length
  });
}
async function Nu(e, t, n, r) {
  const a = window.open("", "_blank");
  if (!a) throw new Error("浏览器阻止了打印窗口，请允许弹窗后重试。");
  a.opener = null;
  try {
    const i = await qs(e), s = Us(
      t,
      n,
      i,
      r
    );
    a.document.open(), a.document.write(s), a.document.close(), await new Promise((l) => {
      const o = () => l();
      if (a.document.readyState === "complete") {
        window.setTimeout(o, 50);
        return;
      }
      a.addEventListener("load", o, { once: !0 }), window.setTimeout(o, 400);
    }), a.focus(), a.print(), i.missing.length && console.warn(
      "[ugsci.genui] PDF print has media that could not be embedded",
      { missing: i.missing }
    );
  } finally {
    a.close();
  }
}
const Bu = "var(--app-text-secondary, var(--ant-color-text-secondary, #626c76))";
function Fs({
  title: e,
  metrics: t,
  notice: n,
  critical: r,
  action: a,
  onOpen: i,
  renderDetails: s
}) {
  const l = O().React, [o, d] = l.useState(!1), [c, m] = l.useState(!1), u = l.useId();
  return /* @__PURE__ */ l.createElement(
    "section",
    {
      "aria-label": e,
      className: "qwenpaw-calculation-card",
      style: {
        minWidth: 0,
        maxWidth: "100%",
        boxSizing: "border-box",
        padding: "9px 13px",
        borderRadius: 12,
        border: "1px solid var(--app-border, var(--ant-color-border-secondary, #dfe3e6))",
        background: "var(--app-surface, var(--ant-color-bg-container, #fff))",
        color: "var(--app-text, var(--ant-color-text, #202628))",
        overflowWrap: "anywhere",
        fontSize: "var(--app-font-secondary, 13px)",
        lineHeight: 1.5
      }
    },
    /* @__PURE__ */ l.createElement(
      "div",
      {
        style: {
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap"
        }
      },
      /* @__PURE__ */ l.createElement("strong", { style: { flex: "1 1 9em", minWidth: 0, fontWeight: 600 } }, e),
      /* @__PURE__ */ l.createElement(
        "button",
        {
          type: "button",
          "data-calculation-action": "",
          "aria-expanded": s ? o : void 0,
          "aria-controls": s ? u : void 0,
          onClick: s ? () => {
            m(!0), d(!o);
          } : i,
          style: {
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            cursor: "pointer",
            font: "inherit",
            border: 0,
            borderRadius: 6,
            padding: "2px 4px",
            minHeight: 28,
            color: "var(--app-accent-text, var(--ant-color-primary, #1762ae))",
            background: "transparent"
          }
        },
        o ? "收起详情" : a,
        /* @__PURE__ */ l.createElement(
          "svg",
          {
            width: "13",
            height: "13",
            viewBox: "0 0 16 16",
            fill: "none",
            "aria-hidden": "true",
            style: {
              transform: s ? o ? "rotate(-90deg)" : "rotate(90deg)" : void 0
            }
          },
          /* @__PURE__ */ l.createElement(
            "path",
            {
              d: "m6 3 5 5-5 5",
              stroke: "currentColor",
              strokeWidth: "1.6",
              strokeLinecap: "round",
              strokeLinejoin: "round"
            }
          )
        )
      )
    ),
    !o && t.length > 0 && /* @__PURE__ */ l.createElement(
      "dl",
      {
        style: {
          margin: "5px 0 2px",
          display: "flex",
          flexWrap: "wrap",
          gap: "6px 10px"
        }
      },
      t.slice(0, 3).map(({ label: p, value: y }, g) => /* @__PURE__ */ l.createElement("div", { key: g, style: { flex: "1 1 6em", minWidth: 0 } }, /* @__PURE__ */ l.createElement(
        "dt",
        {
          style: {
            color: Bu,
            fontSize: "var(--app-font-caption, 12px)"
          }
        },
        p
      ), /* @__PURE__ */ l.createElement(
        "dd",
        {
          style: {
            margin: 0,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
            fontSize: y.length > 26 ? "1em" : "1.18em"
          }
        },
        y
      )))
    ),
    n && !o && /* @__PURE__ */ l.createElement(
      "div",
      {
        role: "note",
        style: {
          marginTop: 5,
          fontSize: "var(--app-font-caption, 12px)",
          color: r ? "var(--ant-color-error-text, #bf3333)" : "var(--ant-color-warning-text, #99600c)"
        }
      },
      n
    ),
    s && /* @__PURE__ */ l.createElement(
      "div",
      {
        id: u,
        hidden: !o,
        style: { minWidth: 0, overflowX: "auto" }
      },
      c && s()
    )
  );
}
const ju = {
  "storage.inventory.accounting": "储气库库存核算",
  "storage.inventory.effective_controlled": "有效控制库存计算",
  "storage.inventory.evaluate": "储气库库存评估",
  "storage.capacity.evaluate": "储气库库容评估",
  "storage.injection_allocation.optimize": "注气量分配优化",
  "storage.production_allocation.optimize": "采气量分配优化",
  "storage.scenario.optimize": "储气库方案优选",
  "storage.history.import": "注采历史导入",
  "storage.history.list": "注采历史",
  "storage.dynamics.analyze": "注采动态分析",
  "production.decline.fit": "产量递减拟合",
  "production.decline.forecast": "产量递减预测",
  "production.decline.eur": "最终可采量估算",
  "production.ipr.vogel": "油井产能计算",
  "production.nodal_analysis": "节点分析",
  "reservoir.volumetrics.oil_in_place": "原油地质储量计算",
  "reservoir.material_balance.oil": "油藏物质平衡",
  "reservoir.material_balance.gas_pz": "气藏物质平衡",
  "validation.conservation_check": "守恒校核",
  "units.convert": "单位换算",
  "fluid.pvt.standing_black_oil": "黑油物性计算",
  "fluid.flash": "流体闪蒸计算",
  "fluid.pvt": "流体物性计算",
  "fluid.phase_envelope": "相包络线计算",
  "pipeline.flow": "管道流动计算",
  "process.simulation": "流程模拟",
  "welllog.las.read": "读取测井数据",
  "welllog.quality.validate": "测井质量检查",
  "welllog.las.export": "导出测井数据",
  "math.symbolic": "符号计算",
  "statistics.bayesian": "贝叶斯估计",
  "statistics.modeling": "统计建模",
  "optimization.multi_objective": "多目标优化",
  "machine_learning.modeling": "机器学习建模",
  "simulation.discrete_event": "离散事件模拟",
  "graph.analysis": "网络分析",
  "geospatial.analysis": "空间分析",
  "visualization.open": "模型可视化",
  "visualization.property": "属性可视化",
  "visualization.benchmark": "可视化性能测试"
}, Ti = {
  result: "计算结果",
  results: "计算结果",
  value: "数值",
  units: "单位",
  unit: "单位",
  input: "输入",
  derived: "推导值",
  output: "输出",
  source: "来源",
  symbol: "符号",
  variable: "变量",
  gas_volume: "气体体积",
  peak_daily_rate: "高峰日采气量",
  design_peak_daily_rate: "设计高峰日采气量",
  peak_daily_compliance_percent: "高峰日产达标率",
  design_working_gas: "设计工作气量",
  working_gas_compliance_percent: "工作气达标率",
  numerical_denominator_relative_tolerance: "分母相对容差",
  maximum_inverse_withdrawal_fraction: "采出比例倒数上限",
  high_sensitivity_warning_above: "高敏感度预警阈值",
  pressure_window: "压力范围",
  "p/z": "当前 p/Z",
  "p_i/z_i": "初始 p/Z",
  initial_pz: "初始 p/Z",
  current_pz: "当前 p/Z",
  depletion_fraction: "衰竭比例",
  rf: "采收率",
  name: "名称",
  description: "说明",
  method: "计算方法",
  status: "状态",
  type: "类型",
  count: "数量",
  total: "合计",
  passed: "是否通过",
  time: "时间",
  date: "日期",
  start: "开始时间",
  end: "结束时间",
  duration: "持续时间",
  days: "天数",
  warnings: "注意事项",
  assumptions: "计算假设",
  applicability: "适用条件",
  data: "数据",
  stats: "统计结果",
  series: "数据序列",
  curve: "曲线",
  curves: "曲线",
  forecast: "预测产量",
  rate: "产量",
  rates: "产量",
  candidate_models: "候选模型",
  model: "模型",
  recommended: "推荐模型",
  is_auto: "自动选择",
  fit_start: "拟合起点",
  fit_end: "拟合终点",
  fits: "拟合结果",
  qi: "初始产量",
  di: "初始递减率",
  b: "递减指数",
  final_rate: "期末产量",
  effective_end: "有效截止时间",
  cumulative: "累计产量",
  cumulative_production: "累计产量",
  economic_limit_used: "采用经济极限",
  forecast_end_used: "采用预测截止时间",
  data_points: "数据点数",
  forecast_points: "预测点数",
  candidate_count: "候选数",
  rmse: "均方根误差",
  mae: "平均绝对误差",
  r_squared: "决定系数",
  aic: "赤池信息准则",
  adjusted_r_squared: "调整决定系数",
  ooip: "原油地质储量",
  ogip: "原始天然气地质储量",
  estimated_ogip: "估算原始气量",
  estimated_ooip: "估算原始油量",
  oil_in_place: "原油地质储量",
  remaining_gas: "剩余气量",
  recovery_factor: "采收率",
  produced_gas: "累计产气量",
  produced_oil: "累计产油量",
  initial_p_over_z: "初始 p/Z",
  current_p_over_z: "当前 p/Z",
  initial_pressure: "初始压力",
  current_pressure: "当前压力",
  pressure: "压力",
  pressure_drop: "压降",
  initial_z_factor: "初始偏差系数",
  current_z_factor: "当前偏差系数",
  temperature: "温度",
  initial_inventory: "期初库存",
  final_inventory: "期末库存",
  cumulative_injected: "累计注气量",
  cumulative_produced: "累计采气量",
  net_change: "库存净变化",
  inventory: "库存量",
  book_inventory: "账面库存",
  effective_inventory: "有效控制库存",
  book_inventory_fill_percent: "账面库存充满率",
  book_inventory_source: "账面库存来源",
  book_minus_effective_inventory: "账面与有效库存差额",
  effective_to_book_percent: "有效库存占账面比例",
  effective_minus_book_percent: "有效与账面库存相对差",
  effective_inventory_design_compliance_percent: "有效库存达标率",
  design_capacity: "设计库容",
  maximum_capacity: "最大库容",
  minimum_inventory: "最低库存",
  working_gas: "工作气量",
  cushion_gas: "垫底气量",
  working_gas_fraction: "工作气占比",
  layers: "分层结果",
  layer: "层位",
  layer_count: "层数",
  pore_volume: "孔隙体积",
  minimum_pressure: "最低压力",
  maximum_pressure: "最高压力",
  pressure_basis: "压力基准",
  pressure_unit: "压力单位",
  gas_volume_unit: "气量单位",
  injection_end_p_over_z: "注末压力与偏差系数之比",
  evaluation_p_over_z: "评价期压力与偏差系数之比",
  p_over_z_depletion: "压力与偏差系数比值降幅",
  withdrawal_fraction: "采出比例",
  inverse_withdrawal_fraction: "采出比例倒数",
  cycle_id: "注采周期",
  injection_end_state_id: "注末状态",
  evaluation_state_id: "评价状态",
  review_status: "复核状态",
  quality_gate: "质量检查",
  equation: "计算公式",
  quantity_definition: "指标定义",
  constraint_status: "约束状态",
  feasible: "可行",
  feasibility_percent: "可行比例",
  scenario_count: "方案数",
  scenarios: "候选方案",
  feasible_scenario_count: "可行方案数",
  recommended_scenario: "推荐方案",
  pareto_count: "非支配方案数",
  score: "评分",
  direction: "方向",
  well: "井名",
  wells: "井别结果",
  available: "可用",
  available_well_count: "可用井数",
  allocated_rate: "分配流量",
  target_rate: "目标流量",
  requested_rate: "需求流量",
  minimum_rate: "最低流量",
  maximum_rate: "最大流量",
  headroom: "剩余裕量",
  aggregate_maximum_rate: "合计最大流量",
  aggregate_minimum_rate: "合计最低流量",
  oversupply_rate: "超额流量",
  unmet_rate: "缺口流量",
  residual: "残差",
  relative_error: "相对误差",
  tolerance: "容差",
  iterations: "迭代次数",
  relative_balance_error: "相对平衡误差",
  actual_final_inventory: "实际期末库存",
  expected_final_inventory: "预计期末库存",
  from_unit: "原单位",
  to_unit: "目标单位",
  absolute_open_flow_rate: "无阻流量",
  flowing_bottomhole_pressure: "井底流压",
  flowing_pressure: "流压",
  inflow_pressure: "流入压力",
  outflow_pressure: "流出压力",
  operating_rate: "工作点产量",
  bubble_point_pressure: "泡点压力",
  solution_gor: "溶解气油比",
  oil_fvf: "原油体积系数",
  oil_specific_gravity: "原油相对密度",
  pressure_to_bubble_point_ratio: "压力与泡点压力比",
  underground_withdrawal: "地下采出量",
  oil_expansion: "原油膨胀量",
  formation_water_rock_expansion: "地层水和岩石膨胀量",
  total_expansion: "总膨胀量",
  net_water_support: "净水侵量",
  water_support_fraction: "水侵贡献比例",
  hydrocarbon_pore_fraction: "含烃孔隙比例",
  derived_expression: "推导结果",
  transformed_expression: "变换结果",
  sample_count: "样本数",
  observation_count: "观测数",
  posterior_mean: "后验均值",
  posterior_std: "后验标准差",
  training_r_squared: "训练集决定系数",
  training_rmse: "训练集均方根误差",
  intercept: "截距",
  real: "实部",
  imag: "虚部",
  solution_count: "解的数量",
  roots: "方程根",
  solutions: "求解结果",
  arrivals: "到达数",
  average_wait: "平均等待时间",
  maximum_wait: "最长等待时间",
  servers: "服务台数",
  node_count: "节点数",
  edge_count: "边数",
  component_count: "分量数",
  density: "密度",
  point_count: "点数",
  depth: "深度",
  depth_unit: "深度单位",
  curve_count: "曲线数",
  well_name: "井名",
  mean: "均值",
  min: "最小值",
  max: "最大值",
  sum: "总和",
  std: "标准差",
  median: "中位数"
}, Mi = {
  separated_inventory_indicator_workflow: "库存指标分项评估",
  injection_production_accounting: "注采平衡核算",
  layered_p_over_z_withdrawal: "分层压降法",
  arps_forecast: "阿普斯递减预测",
  arps_curve_fit: "阿普斯递减拟合",
  analytical_integration: "解析积分",
  las_export: "测井数据导出",
  las_read: "读取测井数据",
  ugsci_qc: "数据质量检查",
  sympy_parse: "解析公式",
  sympy_solve: "符号求解",
  sympy_subs_evalf: "代入求值",
  sympy_expand: "展开公式",
  sympy_factor: "因式分解",
  sympy_simplify: "化简公式",
  true: "是",
  false: "否",
  succeeded: "已完成",
  completed: "已完成",
  pending: "待处理",
  failed: "失败",
  passed: "已通过",
  curated: "审定公式",
  pending_review: "待复核",
  calculated_recommendation_pending_review: "待工程复核",
  injection: "注气",
  production: "采气",
  withdrawal: "采气",
  absolute: "绝对压力",
  apparent_formation: "视地层压力",
  report_defined: "报告指定基准",
  exponential: "指数递减",
  harmonic: "调和递减",
  hyperbolic: "双曲递减",
  auto: "自动选择",
  p_over_z: "压力与偏差系数比值法",
  bounded_weighted_water_filling: "带边界的加权分配法",
  pressure_envelope_ideal_gas_scaling: "按压力范围进行理想气体折算",
  constraint_screening_weighted_score_pareto: "约束筛选与加权多目标排序",
  input: "输入",
  derived: "推导",
  constant: "常量",
  user_input: "用户输入",
  freeform: "自由公式",
  library: "公式库"
};
function Zt(e) {
  return e.trim().toLowerCase().replace(/[\s_.·-]+/g, "_");
}
const Fn = new Map(
  Object.entries(ju).map(([e, t]) => [Zt(e), t])
);
Fn.set("dry_gas_p/z_material_balance", "干气气藏物质平衡");
Fn.set("ugsci_result", "计算结果");
function Jt(e, t) {
  const n = String(e ?? "").trim();
  return /[\u3400-\u9fff]/.test(n) ? n : Fn.get(Zt(n)) || Fn.get(Zt(String(t ?? ""))) || "计算结果";
}
function bt(e) {
  const t = Zt(e);
  if (Object.prototype.hasOwnProperty.call(Ti, t)) return Ti[t];
  const n = /^(?:layers|rates|pressure[ _]window|quality[ _]gate|book[ _]inventory[ _]accounting)\.(.+)$/.exec(
    e
  );
  return n ? bt(n[1]) : e;
}
const Ii = {
  "1e8_sm3": "亿标方",
  "1e4_sm3/d": "万标方/日",
  dimensionless: "无量纲",
  mpa: "MPa",
  kpa: "kPa",
  month: "月",
  day: "天",
  year: "年",
  hour: "小时"
};
function pt(e) {
  return Object.prototype.hasOwnProperty.call(Ii, e) ? Ii[e] : e;
}
function Vs(e) {
  return e.replace(
    /^(.*\d) (\S+)$/,
    (t, n, r) => r === "%" ? n + "%" : n + " " + pt(r)
  );
}
function Gs(e, t) {
  const n = tr(e);
  return Zt(String(t)) === "recovery_factor" && /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(n) ? new Intl.NumberFormat("zh-CN", {
    style: "percent",
    maximumSignificantDigits: 6
  }).format(Number(n)) : Vs(n);
}
function tr(e) {
  const t = String(e ?? "—"), n = Zt(t);
  return Object.prototype.hasOwnProperty.call(Mi, n) ? Mi[n] : t;
}
const zi = {
  "At least one layer has an inverse withdrawal fraction above 20; treat the p/Z estimate as high-sensitivity and cross-check pressure and Z factors.": "至少一层的采出比例倒数超过 20，估算对参数敏感，请复核压力和偏差系数。",
  "At least one Z factor is outside the broad engineering screening range [0.2, 2.0]; confirm the PVT basis before use.": "至少一个偏差系数超出工程筛选范围 0.2～2.0，请核实流体物性数据。",
  "Pressure basis is report-defined/apparent formation pressure; this is an empirical engineering p/Z estimate. Do not reinterpret it as thermodynamic absolute pressure without independent calibration.": "采用报告指定压力或视地层压力。未经独立标定，不能将此经验估算中的压力视为热力学绝对压力。",
  "The effective-inventory value is a calculation/review candidate, not an approved capacity.": "有效库存为待复核的计算值，尚未核定为库容。",
  "Requested rate exceeds available aggregate deliverability": "需求流量超过可用井的合计供给能力。",
  "Requested rate is below aggregate minimum operating rates": "需求流量低于各井最低运行流量之和。",
  "Unavailable wells are excluded from the allocation": "分配时排除不可用井。",
  "Early-stage bounded allocation screening": "用于有上下限的初步分配筛选。",
  "Effective inventory exceeds book inventory. Review layer pressure/Z inputs and metering boundaries before interpreting the book/effective difference.": "有效库存超过账面库存，请先复核各层压力、偏差系数和计量边界。",
  "Working gas exceeds effective controlled inventory; verify quantity definitions and time boundaries.": "工作气量超过有效控制库存，请核实指标定义和统计时段。",
  "Each available well is represented by an independent rate bound": "每口可用井独立设置流量上下限。",
  "Residual rate is distributed proportionally to declared priority weights": "剩余流量按指定的优先级权重分配。",
  "No pressure, tubing, network or transient well interaction is inferred": "未考虑压力、油管、管网及井间瞬态相互作用。",
  "The recommendation remains pending engineering review": "建议方案仍需工程复核。",
  "Early-stage storage injection/production allocation screening": "用于储气库注采分配方案初筛。",
  "Use coupled well/network simulation for approved operating schedules": "核定运行计划时需进行井筒与管网耦合模拟。",
  "No scenario satisfies all declared constraints": "没有方案满足全部约束条件。",
  "Fewer than three feasible scenarios; ranking and Pareto coverage are limited": "可行方案不足三个，排序和非支配解覆盖范围有限。",
  "All volumes use the same standard reference conditions": "所有体积采用相同的标准参比条件。",
  "Injection and production totals share one accounting time boundary": "注气量和采气量使用同一核算时段。",
  "Book/accounting inventory; not effective controlled inventory": "此处为账面库存，与有效控制库存口径不同。",
  "Each row uses one layer, one production segment and consistent state boundaries": "每行对应一个层位和一个采气段，且状态边界一致。",
  "Pressure is an average equilibrium reservoir pressure for that layer": "压力取各层的平均平衡地层压力。",
  "Z factors correspond to the same composition, temperature and pressure states": "偏差系数对应相同组分及相应的温度和压力状态。",
  "Layer results are calculated independently before aggregation": "各层独立计算后汇总。",
  "Both states use the explicitly declared pressure basis; no pressure conversion is performed": "两种状态均使用指定的压力基准，不进行压力换算。",
  "Effective controlled inventory (Grm) evaluation": "用于有效控制库存评估。",
  "Not working gas, cushion gas, book inventory or Gr-Grmin": "需与工作气量、垫底气量、账面库存和库存差额区分。",
  "Use reservoir simulation, RTA or geological models for cross-validation when available": "条件允许时，使用油藏模拟、产量递减分析或地质模型交叉验证。",
  "No available well can satisfy the requested rate": "当前没有可满足需求流量的可用井。",
  "Effective inventory is calculated independently from book inventory and working gas": "有效库存独立于账面库存和工作气量计算。",
  "Calculation output is always pending review; approval is an external workflow": "计算结果待复核，审批需另行完成。",
  "Deterministic inventory-evaluation summary after input-data gating": "输入数据校验后的库存评估摘要。",
  "Each layer uses a connected pore volume and explicit maximum/minimum pressure/Z states": "各层使用连通孔隙体积及明确的最高、最低压力和对应偏差系数。",
  "Ideal-gas pressure/temperature scaling is used to convert reservoir volume to standard gas volume": "按理想气体温压关系将地层体积折算为标准气量。",
  "No water influx, geomechanics, non-equilibrium effects or well deliverability are inferred": "未考虑水侵、地质力学、非平衡效应及单井产能。",
  "The output is a screening estimate pending engineering review and model cross-check": "初筛估算需经工程复核和模型交叉验证。",
  "Early-stage pressure-envelope capacity screening": "用于按压力范围初筛库容。",
  "Use compositional/PVT simulation and deliverability studies for approved design capacity": "核定设计库容前，需开展组分模拟、流体物性模拟和产能研究。",
  "Objective metrics are commensurated only through min-max normalization across supplied scenarios": "目标指标仅按所给方案的最大值和最小值归一化。",
  "Constraint and objective values are treated as scalar snapshot metrics": "约束值和目标值按单个时点的标量处理。",
  "The recommendation is a screening result and requires engineering review": "推荐方案为初筛结果，需工程复核。",
  "Transparent comparison of candidate storage operating scenarios": "用于储气库运行方案对比。",
  "Use coupled simulation and uncertainty analysis before approving a plan": "方案获批前需进行耦合模拟和不确定性分析。",
  "Volumetric dry-gas p/z material balance": "定容干气气藏物质平衡",
  "No water influx, gas cap, or rock compressibility correction": "未进行水侵、气顶和岩石压缩性校正。",
  "Dry or near-dry gas reservoir": "适用于干气或近干气气藏。",
  "Single average pressure and z-factor per state": "每种状态采用一个平均压力和一个偏差系数。",
  "Estimated remaining gas is negative; review units and p/z inputs": "估算剩余气量为负，请复核单位、压力和偏差系数。",
  "Production data is from a single well or aggregate": "生产数据来自单井或汇总记录。",
  "Forecast assumes decline parameters remain constant": "预测期间递减参数保持不变。",
  "Forecast rates are not monotonically decreasing": "预测产量未呈单调递减趋势。",
  "EUR computed via integration of Arps decline equation": "对阿普斯递减方程积分估算最终可采量。",
  "Cumulative production is non-negative by construction": "计算应满足累计产量非负。",
  "For a volumetric dry-gas reservoir, produced gas is the product of OGIP and the fractional depletion of the p/z ratio.": "定容干气气藏的累计产气量等于原始地质储量乘以压力与偏差系数比值的相对降幅。",
  "Re-arrange the balance so the unknown OGIP is isolated: OGIP = G_p / (1 - (p/z)/(p_i/z_i)).": "将物质平衡方程移项，求原始地质储量 OGIP = G_p / (1 - (p/z)/(p_i/z_i))。",
  "AI-推导 / 未审校": "智能推导，未经审校",
  "此推导由 AI 自由构建，未经审校。请核实公式与单位。": "此推导由模型生成，未经审校，请核实公式与单位。",
  "Initial p/z ratio": "初始压力与偏差系数之比",
  "Current p/z ratio": "当前压力与偏差系数之比",
  "Initial pressure divided by initial z-factor": "初始压力除以初始偏差系数",
  "Current pressure divided by current z-factor": "当前压力除以当前偏差系数",
  "Depletion material-balance equation": "衰竭物质平衡方程",
  "Depletion denominator is well-conditioned": "衰竭项分母稳定性检查",
  "Solve for OGIP": "求解原始地质储量",
  "Original gas in place (standard volume)": "原始地质储量（标准体积）",
  "Dry-gas p/z material balance": "干气气藏物质平衡",
  "Depletion fraction": "衰竭比例",
  "Recovery factor": "采收率",
  "Remaining gas": "剩余气量",
  "Initial pressure (p_i)": "初始压力",
  "Current pressure (p)": "当前压力",
  "Produced gas (G_p)": "累计产气量",
  "Initial z-factor (z_i)": "初始偏差系数",
  "Current z-factor (z)": "当前偏差系数",
  "Initial average reservoir pressure": "初始平均地层压力",
  "Current average reservoir pressure": "当前平均地层压力",
  "Cumulative gas produced (surface volume)": "累计产气量（地面体积）",
  "Gas compressibility factor at initial state": "初始状态气体偏差系数",
  "Gas compressibility factor at current state": "当前状态气体偏差系数"
};
function st(e) {
  return e.split(" · ").map((t) => {
    if (Object.prototype.hasOwnProperty.call(zi, t)) return zi[t];
    if (t.startsWith("parser: ")) return "解析器标识 " + t.slice(8);
    const n = /^(.+); must be above ([0-9.e+-]+) for a stable OGIP estimate\.$/i.exec(
      t
    );
    return n ? n[1] + "，该值须大于 " + n[2] + "，才能稳定估算原始地质储量。" : t.startsWith("Define ") ? "定义 " + t.slice(7) : t;
  }).join(" · ");
}
function ct(e) {
  return bt(st(String(e ?? "")));
}
function Nr(e, t) {
  return typeof e != "string" || /^(?:name|well|symbol|unit|equation|.*[ _]id)$/i.test(String(t)) ? e : Gs(e, t);
}
function Ws(e, t, n) {
  var s;
  const r = { ...e.props };
  let a = e.kind, i = e.children;
  switch (e.kind) {
    case "Heading":
      r.value = Number(r.level) === 2 ? Jt(r.value) : ct(r.value);
      break;
    case "Text":
    case "Badge":
    case "ListItem":
      typeof r.value == "string" && (r.value = st(
        Vs(tr(r.value))
      ));
      break;
    case "MetricCard":
    case "Stat": {
      const l = e.kind === "MetricCard" ? "title" : "label";
      r.value = Nr(r.value, r[l]), r[l] = ct(r[l]), e.kind === "MetricCard" && !r.delta && (r.label = r.title, a = "Stat");
      break;
    }
    case "Alert":
      r.title = ct(r.title), typeof r.message == "string" && (r.message = st(r.message));
      break;
    case "AccordionItem":
      r.header = ct(r.header);
      break;
    case "Slider":
    case "NumberInput":
      r.label = ct(r.label || r.name);
      break;
    case "KeyValueList":
      Array.isArray(r.items) && (r.items = r.items.map((l) => ({
        ...l,
        key: ct(l.key),
        value: pt(String(l.value ?? ""))
      })));
      break;
    case "Table":
      if (Array.isArray(r.headers)) {
        t = r.headers;
        const l = /* @__PURE__ */ new Set();
        r.headers = t.map((o, d) => {
          const c = ct(o), m = l.has(c) ? `${c}（${d + 1}）` : c;
          return l.add(m), m;
        }), r.scrollColumns = t.length > 2;
      }
      break;
    case "TableCell":
      if (n != null) {
        const l = t == null ? void 0 : t[n];
        r.value = (l === "单位" || l === "unit") && typeof r.value == "string" ? pt(r.value) : Nr(r.value, l);
      }
      break;
    case "Chart":
      r.title = ct(r.title), Array.isArray(r.series) && r.series.length === 1 && ct((s = r.series[0]) == null ? void 0 : s.name) === r.title && (r.showLegend = !1), Array.isArray(r.series) && (r.series = r.series.map((l) => ({
        ...l,
        name: ct(l.name)
      })));
      break;
    case "Grid":
    case "KpiBoard":
      r.columns = Math.min(2, Number(r.columns) || 2);
      break;
  }
  return i && (i = i.map(
    (l, o) => Ws(l, t, o)
  )), { ...e, kind: a, props: r, children: i };
}
function Hu(e) {
  var i, s, l, o;
  const t = Ws(e);
  if (t.kind !== "Stack" || !t.children) return t;
  const n = /* @__PURE__ */ new Map(), r = [];
  let a;
  for (const d of t.children) {
    if (d.kind === "Heading" && Number((i = d.props) == null ? void 0 : i.level) === 2) {
      a = (s = d.props) == null ? void 0 : s.value;
      continue;
    }
    if (!(a && d.kind === "Text" && ((l = d.props) == null ? void 0 : l.value) === a) && !(["Grid", "KpiBoard"].includes(d.kind) && d.children && (d.children = d.children.filter((c) => {
      var p, y;
      if (c.kind !== "Stat") return !0;
      const m = String((p = c.props) == null ? void 0 : p.label), u = String((y = c.props) == null ? void 0 : y.value);
      return n.get(m) === u ? !1 : (n.set(m, u), !0);
    }), !d.children.length))) {
      if (d.kind === "KeyValueList" && Array.isArray((o = d.props) == null ? void 0 : o.items)) {
        const c = d.props.items.filter((m) => {
          const u = n.get(m.key);
          return !(u && (u.endsWith(" " + m.value) || m.value === "%" && u.endsWith("%")));
        });
        if (!c.length) continue;
        r.push({
          kind: "Accordion",
          nodeId: d.nodeId + "-units",
          children: [
            {
              kind: "AccordionItem",
              nodeId: d.nodeId + "-unit-list",
              props: { key: "units", header: "单位说明" },
              children: [{ ...d, props: { ...d.props, items: c } }]
            }
          ]
        });
        continue;
      }
      r.push(d);
    }
  }
  return { ...t, children: r };
}
function Uu(e, t) {
  var u, p, y, g, b, x, f;
  const n = e.children || [], r = n.find((w) => w.kind === "Heading"), a = Jt(
    (u = r == null ? void 0 : r.props) == null ? void 0 : u.value,
    t.slice(7)
  ), i = [], s = /* @__PURE__ */ new Set();
  let l = "", o = !1, d = !1;
  for (const w of n) {
    if (w.kind === "Alert") {
      o || (o = ((p = w.props) == null ? void 0 : p.severity) === "error");
      const h = st(String(((y = w.props) == null ? void 0 : y.message) ?? "")).split(
        " · "
      )[0];
      (!l || ((g = w.props) == null ? void 0 : g.severity) === "error") && (l = /[\u3400-\u9fff]/.test(h) ? h : "请展开详情查看计算提示。");
    }
    if (["KpiBoard", "Grid"].includes(w.kind))
      for (const h of w.children || []) {
        if (!["MetricCard", "Stat"].includes(h.kind)) continue;
        const v = ((b = h.props) == null ? void 0 : b.title) ?? ((x = h.props) == null ? void 0 : x.label), k = ct(v), I = String(Nr((f = h.props) == null ? void 0 : f.value, v) ?? "—");
        if (I === "待工程复核" || I === "待复核") {
          d = !0;
          continue;
        }
        k === "是否通过" && I === "否" && (o = !0, l = "校核未通过，请检查计算详情。"), !(s.has(k) || !/[\u3400-\u9fff]/.test(k) || I.length > 60) && (["计算公式", "指标定义", "计算方法", "注末状态", "评价状态"].includes(
          k
        ) || (s.add(k), i.push({ label: k, value: I })));
      }
  }
  const c = [
    "有效控制库存",
    "账面库存",
    "设计库容",
    "最大库容",
    "工作气量",
    "垫底气量",
    "估算原始气量",
    "估算原始油量",
    "剩余气量",
    "采收率",
    "累计产量",
    "期末产量",
    "推荐方案",
    "推荐模型",
    "数值",
    "是否通过"
  ], m = (w) => {
    const h = c.indexOf(w.label);
    return h === -1 ? c.length : h;
  };
  return i.sort((w, h) => m(w) - m(h)), {
    title: a,
    metrics: i,
    notice: l || (d ? "计算结果待工程复核" : ""),
    critical: o
  };
}
const Ye = "var(--ant-color-text, rgba(0, 0, 0, 0.88))", Ge = "var(--ant-color-text-secondary, rgba(0, 0, 0, 0.45))", Ft = "var(--ant-color-border-secondary, #f0f0f0)", Br = "var(--ant-color-bg-container, #fff)", jr = "var(--ant-color-fill-quaternary, rgba(0, 0, 0, 0.02))", Zs = "var(--ant-color-success, #52c41a)", Du = "var(--ant-color-success-bg, #f6ffed)", qu = "var(--ant-color-warning, #faad14)", Fu = "var(--ant-color-warning-bg, #fffbe6)", Js = "var(--ant-color-error, #ff4d4f)", Vu = "var(--ant-color-error-bg, #fff2f0)", Ai = "var(--ant-color-primary, #1677ff)";
function Gu(e, t = "") {
  if (!Number.isFinite(e)) return String(e);
  if (/^(recovery_factor|.*_fraction|efficiency)$/i.test(t) && Math.abs(e) <= 1)
    return `${new Intl.NumberFormat("zh-CN", {
      maximumFractionDigits: 2
    }).format(e * 100)}%`;
  const n = Math.abs(e);
  return n >= 1e9 || n > 0 && n < 1e-4 ? e.toExponential(4) : new Intl.NumberFormat("zh-CN", {
    maximumSignificantDigits: 7
  }).format(e);
}
function Vn(e, t = "") {
  if (typeof e == "number") return Gu(e, t);
  if (typeof e == "boolean") return e ? "是" : "否";
  if (e == null) return "—";
  if (typeof e == "string") return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}
function $i(e) {
  const t = [
    "result",
    "estimated_ogip",
    "effective_inventory",
    "derived_expression",
    "transformed_expression",
    "remaining_gas",
    "recovery_factor"
  ], n = t.indexOf(e);
  return n < 0 ? t.length : n;
}
function Wu(e) {
  const t = e == null ? void 0 : e.result;
  return !t || typeof t != "object" || Array.isArray(t) ? [] : Object.entries(t).filter(
    ([, n]) => ["string", "number", "boolean"].includes(typeof n)
  ).sort(([n], [r]) => $i(n) - $i(r)).slice(0, 4).map(([n, r]) => {
    var a;
    return {
      key: n,
      label: bt(st(n)),
      value: tr(Vn(r, n)),
      unit: pt(String(((a = e == null ? void 0 : e.units) == null ? void 0 : a[n]) || ""))
    };
  });
}
function Zu(e) {
  var r, a;
  const t = Array.isArray((r = e == null ? void 0 : e.trace) == null ? void 0 : r.steps) ? e.trace.steps : [], n = t.find(
    (i) => (i == null ? void 0 : i.operation) === "solve" && ((i == null ? void 0 : i.unicode) || (i == null ? void 0 : i.expression))
  ) || t.find(
    (i) => (i == null ? void 0 : i.group) === "assemble" && ((i == null ? void 0 : i.unicode) || (i == null ? void 0 : i.expression))
  ) || t.find((i) => (i == null ? void 0 : i.unicode) || (i == null ? void 0 : i.expression));
  return String(
    (n == null ? void 0 : n.unicode) || (n == null ? void 0 : n.expression) || ((a = e == null ? void 0 : e.trace) == null ? void 0 : a.symbols) || (e == null ? void 0 : e.method) || "—"
  );
}
function Ju(e) {
  var r, a;
  const t = Array.isArray((r = e == null ? void 0 : e.trace) == null ? void 0 : r.variables) ? e.trace.variables.filter((i) => (i == null ? void 0 : i.source) === "input") : [];
  if (t.length)
    return t.slice(0, 8).map((i) => ({
      name: String(i.name || ""),
      label: String(
        bt(
          st(String(i.display_name || i.name || "参数"))
        )
      ),
      value: `${Vn(i.value, i.name)}${i.unit ? ` ${pt(i.unit)}` : ""}`,
      source: "用户输入"
    }));
  const n = ((a = e == null ? void 0 : e.provenance) == null ? void 0 : a.parameter_sources) || {};
  return Object.entries(n).filter(([, i]) => (i == null ? void 0 : i.source) === "user_input").slice(0, 8).map(([i, s]) => ({
    name: i,
    label: bt(i),
    value: `${Vn(s == null ? void 0 : s.value, i)}${s != null && s.unit ? ` ${pt(s.unit)}` : ""}`,
    source: "用户输入"
  }));
}
function nr(e) {
  var c, m, u, p;
  const t = (e == null ? void 0 : e.provenance) || {}, n = t.unit_audit, r = Object.values((n == null ? void 0 : n.per_symbol) || {}), a = typeof (n == null ? void 0 : n.ok) == "boolean" ? n.ok : null, i = t.source || ((c = e == null ? void 0 : e.trace) == null ? void 0 : c.source), s = Array.isArray(e == null ? void 0 : e.warnings) ? e.warnings.map((y) => st(String(y))) : [];
  let l = "success", o = "公式与单位已核验", d = "公式匹配、参数完整，计算证据链可追溯。";
  return a === !1 ? (l = "error", o = "单位检查未通过", d = "结果使用前需要修正单位不一致项。") : i === "freeform" ? (l = "warning", o = "智能推导 · 建议复核", d = "符号步骤已通过安全校验，但公式并非审定公式库来源。") : s.length ? (l = "warning", o = "计算完成 · 存在提醒", d = "核心计算已完成，请同时阅读警告和适用条件。") : a === null && (o = "计算证据链已记录", d = "推导步骤和参数来源可追溯；此记录没有逐项单位审计。"), {
    title: Jt(
      ((m = e == null ? void 0 : e.trace) == null ? void 0 : m.formula_name) || ((u = e == null ? void 0 : e.trace) == null ? void 0 : u.title),
      e == null ? void 0 : e.operation
    ),
    formula: Zu(e),
    trustLabel: o,
    trustDetail: d,
    trustTone: l,
    results: Wu(e),
    inputs: Ju(e),
    boundaries: [
      ...Array.isArray(e == null ? void 0 : e.applicability) ? e.applicability : [],
      ...Array.isArray(e == null ? void 0 : e.assumptions) ? e.assumptions : []
    ].map((y) => st(String(y))),
    warnings: s,
    stepCount: Array.isArray((p = e == null ? void 0 : e.trace) == null ? void 0 : p.steps) ? e.trace.steps.length : 0,
    passedGateCount: Array.isArray(t.gate) ? t.gate.length : 0,
    unitCheckCount: r.length,
    unitAuditOk: a
  };
}
function Qu(e) {
  return e === "error" ? { color: Js, background: Vu } : e === "warning" ? { color: qu, background: Fu } : { color: Zs, background: Du };
}
function Mt({ children: e }) {
  return O().React.createElement(
    "div",
    { style: { fontWeight: 600, color: Ye, marginBottom: 8 } },
    e
  );
}
function ia({
  payload: e,
  onOpenDerivation: t,
  onOpenEvidence: n,
  onReplay: r,
  compact: a = !1
}) {
  const i = O().React, s = nr(e);
  if (a && t)
    return i.createElement(Fs, {
      title: s.title,
      metrics: s.results.map(({ label: c, value: m, unit: u }) => ({
        label: c,
        value: [m, u].filter(Boolean).join(" ")
      })),
      notice: s.trustTone === "success" ? "" : s.trustLabel,
      critical: s.trustTone === "error",
      action: "查看推导",
      onOpen: t
    });
  const l = Qu(s.trustTone), o = s.results[0], d = s.results.slice(1, a ? 2 : 4);
  return i.createElement(
    "div",
    { style: { display: "grid", gap: a ? 9 : 14 } },
    i.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 8,
          flexWrap: "wrap"
        }
      },
      i.createElement(
        "div",
        null,
        i.createElement(
          "div",
          { style: { color: Ge, fontSize: 12, marginBottom: 3 } },
          a ? "计算摘要" : s.title
        ),
        o ? i.createElement(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "baseline",
              gap: 6,
              flexWrap: "wrap"
            }
          },
          i.createElement(
            "strong",
            {
              style: {
                color: Ye,
                fontSize: a ? 22 : 28,
                fontWeight: 600,
                overflowWrap: "anywhere"
              }
            },
            o.value
          ),
          o.unit ? i.createElement(
            "span",
            { style: { color: Ge, fontSize: 13 } },
            o.unit
          ) : null
        ) : i.createElement(
          "strong",
          { style: { color: Ye } },
          "计算已完成"
        ),
        o ? i.createElement(
          "div",
          { style: { color: Ge, fontSize: 12, marginTop: 3 } },
          o.label
        ) : null
      ),
      i.createElement(
        "span",
        {
          style: {
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            borderRadius: 999,
            padding: "4px 8px",
            color: l.color,
            background: l.background,
            fontSize: 12,
            whiteSpace: "nowrap"
          }
        },
        s.trustTone === "success" ? "✓" : "!",
        s.trustLabel
      )
    ),
    i.createElement(
      "p",
      {
        style: {
          margin: 0,
          color: a ? Ge : Ye,
          fontSize: 13,
          lineHeight: 1.65
        }
      },
      s.trustDetail
    ),
    d.length ? i.createElement(
      "div",
      {
        style: {
          display: "grid",
          gap: 6,
          paddingTop: 10,
          borderTop: `1px solid ${Ft}`
        }
      },
      ...d.map(
        (c) => i.createElement(
          "div",
          {
            key: c.key,
            style: {
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              fontSize: 12
            }
          },
          i.createElement(
            "span",
            { style: { color: Ge } },
            c.label
          ),
          i.createElement(
            "span",
            { style: { color: Ye, textAlign: "right" } },
            `${c.value}${c.unit ? ` ${pt(c.unit)}` : ""}`
          )
        )
      )
    ) : null,
    a ? null : i.createElement(
      "div",
      {
        style: {
          display: "grid",
          gap: 7,
          paddingTop: 10,
          borderTop: `1px solid ${Ft}`,
          fontSize: 12
        }
      },
      i.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "72px 1fr",
            gap: 8
          }
        },
        i.createElement(
          "span",
          { style: { color: Ge } },
          "使用公式"
        ),
        i.createElement(
          "code",
          { style: { color: Ye, overflowWrap: "anywhere" } },
          s.formula
        )
      ),
      i.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "72px 1fr",
            gap: 8
          }
        },
        i.createElement(
          "span",
          { style: { color: Ge } },
          "关键输入"
        ),
        i.createElement(
          "span",
          { style: { color: Ye } },
          s.inputs.length ? s.inputs.slice(0, 5).map((c) => `${c.label}=${c.value}`).join("；") : "未提供可展示的输入摘要"
        )
      ),
      i.createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "72px 1fr",
            gap: 8
          }
        },
        i.createElement(
          "span",
          { style: { color: Ge } },
          "适用条件"
        ),
        i.createElement(
          "span",
          { style: { color: Ye } },
          s.boundaries.slice(0, 2).join("；") || "未声明额外适用条件"
        )
      )
    ),
    i.createElement(
      "div",
      { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
      t ? i.createElement(
        "button",
        {
          type: "button",
          onClick: t,
          style: {
            border: `1px solid ${Ai}`,
            borderRadius: 7,
            padding: "6px 10px",
            background: Ai,
            color: "var(--ant-color-text-light-solid, #fff)",
            cursor: "pointer"
          }
        },
        "查看推导"
      ) : null,
      n ? i.createElement(
        "button",
        {
          type: "button",
          onClick: n,
          style: {
            border: `1px solid ${Ft}`,
            borderRadius: 7,
            padding: "6px 10px",
            background: Br,
            color: Ye,
            cursor: "pointer"
          }
        },
        "证据与来源"
      ) : null,
      r ? i.createElement(
        "button",
        {
          type: "button",
          onClick: r,
          style: {
            border: `1px solid ${Ft}`,
            borderRadius: 7,
            padding: "6px 10px",
            background: Br,
            color: Ye,
            cursor: "pointer"
          }
        },
        "复现计算"
      ) : null
    )
  );
}
function Ku({ payload: e }) {
  const t = O().React, n = nr(e);
  return t.createElement(
    "div",
    { style: { display: "grid", gap: 18 } },
    t.createElement(
      "section",
      null,
      t.createElement(Mt, null, "你最需要知道的"),
      t.createElement(
        "p",
        { style: { margin: 0, color: Ye, fontSize: 13, lineHeight: 1.7 } },
        `本次使用 ${n.title}，读取 ${n.inputs.length} 项输入，记录 ${n.stepCount} 个推导步骤`,
        n.passedGateCount ? `，并通过 ${n.passedGateCount} 项计算校验。` : "。"
      )
    ),
    t.createElement(
      "section",
      null,
      t.createElement(Mt, null, "边界与提醒"),
      n.boundaries.length || n.warnings.length ? t.createElement(
        "ul",
        {
          style: {
            margin: 0,
            paddingLeft: 18,
            color: Ge,
            fontSize: 12,
            lineHeight: 1.7
          }
        },
        ...[...n.warnings, ...n.boundaries].slice(0, 4).map(
          (r, a) => t.createElement("li", { key: `${a}:${r}` }, r)
        )
      ) : t.createElement(
        "p",
        { style: { margin: 0, color: Ge, fontSize: 12 } },
        "未声明额外边界条件。"
      )
    )
  );
}
function Xu({ payload: e }) {
  var l, o, d;
  const t = O().React, n = nr(e), r = (e == null ? void 0 : e.provenance) || {}, a = Object.entries(((l = r == null ? void 0 : r.unit_audit) == null ? void 0 : l.per_symbol) || {}), i = Object.entries((r == null ? void 0 : r.parameter_sources) || {}), s = (c, m, u = c) => t.createElement(
    "div",
    {
      key: u,
      style: {
        display: "grid",
        gridTemplateColumns: "90px minmax(0, 1fr)",
        gap: 10,
        padding: "8px 0",
        borderBottom: `1px solid ${Ft}`,
        fontSize: 12
      }
    },
    t.createElement("span", { style: { color: Ge } }, c),
    t.createElement(
      "span",
      { style: { color: Ye, overflowWrap: "anywhere" } },
      m || "—"
    )
  );
  return t.createElement(
    "div",
    { style: { display: "grid", gap: 18 } },
    t.createElement(
      "section",
      null,
      t.createElement(Mt, null, "公式身份"),
      s("公式来源", r.reference || n.title),
      s(
        "公式版本",
        `${r.formula_id || ((o = e == null ? void 0 : e.trace) == null ? void 0 : o.formula_id) || "—"} · ${r.formula_version || ((d = e == null ? void 0 : e.trace) == null ? void 0 : d.formula_version) || "—"}`
      ),
      s(
        "信任类型",
        r.source === "freeform" ? "智能自由推导" : "UGSci 审定公式"
      )
    ),
    t.createElement(
      "section",
      null,
      t.createElement(
        Mt,
        null,
        `参数来源（${i.length}）`
      ),
      i.length ? t.createElement(
        "div",
        { style: { display: "grid" } },
        ...i.map(
          ([c, m]) => s(
            bt(c),
            `${(m == null ? void 0 : m.source) === "user_input" ? "用户输入" : "推导生成"} · ${Vn(m == null ? void 0 : m.value, c)}${m != null && m.unit ? ` ${pt(m.unit)}` : ""}`,
            c
          )
        )
      ) : t.createElement(
        "p",
        { style: { margin: 0, color: Ge, fontSize: 12 } },
        "没有参数来源记录。"
      )
    ),
    t.createElement(
      "section",
      null,
      t.createElement(
        Mt,
        null,
        `单位审计（${n.unitCheckCount} 项）`
      ),
      t.createElement(
        "div",
        {
          style: {
            color: n.unitAuditOk === !1 ? Js : n.unitAuditOk === !0 ? Zs : Ge,
            fontSize: 12,
            marginBottom: a.length ? 8 : 0
          }
        },
        n.unitAuditOk === !1 ? "存在不一致单位" : n.unitAuditOk === !0 ? "全部单位一致" : "此结果没有单位审计数据"
      ),
      a.length ? t.createElement(
        "details",
        null,
        t.createElement(
          "summary",
          { style: { cursor: "pointer", color: Ge, fontSize: 12 } },
          "查看逐项单位检查"
        ),
        t.createElement(
          "div",
          { style: { marginTop: 6 } },
          ...a.map(
            ([c, m]) => s(
              bt(c),
              `${m != null && m.ok ? "✓" : "✗"} ${pt(
                (m == null ? void 0 : m.actual) || "无量纲"
              )} → ${bt(
                pt((m == null ? void 0 : m.expected) || "—")
              )}`,
              `unit:${c}`
            )
          )
        )
      ) : null
    ),
    Array.isArray(r.gate) && r.gate.length ? t.createElement(
      "section",
      null,
      t.createElement(Mt, null, "通过的计算校验"),
      t.createElement(
        "ul",
        {
          style: {
            margin: 0,
            paddingLeft: 18,
            color: Ge,
            fontSize: 12,
            lineHeight: 1.7
          }
        },
        ...r.gate.map(
          (c, m) => t.createElement(
            "li",
            { key: `${m}:${c}` },
            st(String(c))
          )
        )
      )
    ) : null,
    r.replay_token ? t.createElement(
      "section",
      null,
      t.createElement(Mt, null, "复现身份"),
      t.createElement(
        "code",
        {
          style: {
            display: "block",
            padding: 10,
            borderRadius: 8,
            background: jr,
            color: Ge,
            fontSize: 11,
            overflowWrap: "anywhere"
          }
        },
        String(
          r.input_fingerprint || r.replay_token
        ).slice(0, 96)
      )
    ) : null
  );
}
function Yu({ payload: e }) {
  const t = O().React, n = nr(e), [r, a] = t.useState(!1), i = e == null ? void 0 : e.replay, s = [
    [n.stepCount, "计算步骤"],
    [n.passedGateCount, "校验通过"],
    [(i == null ? void 0 : i.elapsedMs) != null ? `${i.elapsedMs} ms` : "—", "复现耗时"]
  ];
  return t.createElement(
    "div",
    { style: { display: "grid", gap: 12 } },
    t.createElement(
      "div",
      {
        style: {
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(90px, 1fr))",
          gap: 8
        }
      },
      ...s.map(
        ([l, o]) => t.createElement(
          "div",
          {
            key: String(o),
            style: { padding: 10, borderRadius: 8, background: jr }
          },
          t.createElement(
            "strong",
            { style: { display: "block", color: Ye } },
            String(l)
          ),
          t.createElement(
            "span",
            { style: { color: Ge, fontSize: 11 } },
            String(o)
          )
        )
      )
    ),
    t.createElement(
      "button",
      {
        type: "button",
        onClick: () => a(!r),
        "aria-expanded": r,
        style: {
          justifySelf: "start",
          border: `1px solid ${Ft}`,
          borderRadius: 7,
          padding: "6px 10px",
          background: Br,
          color: Ye,
          cursor: "pointer"
        }
      },
      r ? "隐藏原始日志" : "显示原始日志"
    ),
    r ? t.createElement(
      "pre",
      {
        style: {
          margin: 0,
          padding: 12,
          borderRadius: 8,
          background: jr,
          color: Ge,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          fontSize: 11,
          lineHeight: 1.55
        }
      },
      JSON.stringify(e, null, 2)
    ) : t.createElement(
      "p",
      { style: { margin: 0, color: Ge, fontSize: 12 } },
      "原始运行数据默认隐藏，需要诊断或审计时再展开。"
    )
  );
}
const em = 128;
let Hr = [], Qs = "";
const Ur = /* @__PURE__ */ new Set(), Ks = () => Ur.forEach((e) => e()), Xs = (e) => (Ur.add(e), () => Ur.delete(e)), Ri = () => Hr;
function sa(e) {
  return !!(e && typeof e == "object" && e.trace && Array.isArray(e.trace.steps) && e.provenance && (e.operation || e.trace.formula_id));
}
function tm(e) {
  if (!e || typeof e != "object" || !e.replay_id || !e.status || !sa(e.result))
    return null;
  const t = {
    replayId: String(e.replay_id),
    status: String(e.status),
    reproducible: e.reproducible === !0,
    elapsedMs: typeof e.elapsed_ms == "number" ? e.elapsed_ms : void 0,
    diff: e.diff && typeof e.diff == "object" ? e.diff : {}
  };
  return { ...e.result, replay: t };
}
function oa(e, t) {
  var a, i, s, l, o;
  if (!sa(e)) return null;
  const n = (a = e.replay) != null && a.replayId ? `replay:${e.replay.replayId}` : `${((i = e.trace) == null ? void 0 : i.formula_id) || "derivation"}:${((s = e.provenance) == null ? void 0 : s.input_fingerprint) || e.operation || crypto.randomUUID()}`, r = {
    uiId: n,
    sessionId: t || ((o = (l = O()).getCurrentSessionId) == null ? void 0 : o.call(l)) || "",
    payload: e,
    updatedAt: Date.now()
  };
  return Hr = [r, ...Hr.filter((d) => d.uiId !== n)].slice(
    0,
    em
  ), Ks(), r;
}
function la(e) {
  Qs = e, Ks();
}
function nm() {
  return O().React.useSyncExternalStore(
    Xs,
    () => Qs,
    () => ""
  );
}
function Ys(e) {
  const t = [], n = (r) => {
    if (r == null) return;
    if (typeof r == "string") {
      try {
        n(JSON.parse(r));
      } catch {
      }
      return;
    }
    if (Array.isArray(r)) {
      r.forEach(n);
      return;
    }
    if (typeof r != "object") return;
    const a = tm(r);
    if (a) {
      t.push(a);
      return;
    }
    sa(r) && t.push(r), Object.values(r).forEach(n);
  };
  return n(e), Array.from(
    new Map(
      t.map((r) => {
        var a, i;
        return [
          String(((a = r.provenance) == null ? void 0 : a.replay_token) || ((i = r.trace) == null ? void 0 : i.formula_id)) + JSON.stringify(r.result || {}),
          r
        ];
      })
    ).values()
  );
}
function rm(e, t) {
  Ys(e).forEach(
    (n) => oa(n, t)
  );
}
function am(e) {
  const t = O().React, n = t.useSyncExternalStore(Xs, Ri, Ri);
  return t.useMemo(
    () => n.filter((r) => r.sessionId === e),
    [n, e]
  );
}
const im = [], Gt = /* @__PURE__ */ new Map();
function sm(e) {
  Gt.set(e, (Gt.get(e) || 0) + 1);
}
function om(e) {
  const t = (Gt.get(e) || 1) - 1;
  t > 0 ? Gt.set(e, t) : Gt.delete(e);
}
function lm(e) {
  return (Gt.get(e) || 0) > 0;
}
function cm(e) {
  const t = [], n = (r) => {
    t.push(r);
    for (const a of r.children || []) n(a);
  };
  return n(e), t;
}
function dm(e) {
  var o, d;
  const t = cm(e), n = String(
    ((d = (o = t.find(
      (c) => {
        var m;
        return c.kind === "Heading" && Number((m = c.props) == null ? void 0 : m.level) === 2;
      }
    )) == null ? void 0 : o.props) == null ? void 0 : d.value) || "公式计算"
  ), r = t.some(
    (c) => {
      var m, u;
      return c.kind === "Alert" && ((m = c.props) == null ? void 0 : m.severity) === "error" || c.kind === "Badge" && ((u = c.props) == null ? void 0 : u.value) === "校验失败";
    }
  ), a = t.some(
    (c) => {
      var m;
      return c.kind === "Alert" && String(((m = c.props) == null ? void 0 : m.severity) || "") === "warning";
    }
  ), i = t.filter((c) => c.kind === "MetricCard" || c.kind === "Stat").map((c) => {
    var m, u, p;
    return {
      label: String(((m = c.props) == null ? void 0 : m.title) || ((u = c.props) == null ? void 0 : u.label) || "结果"),
      value: String(((p = c.props) == null ? void 0 : p.value) ?? "—")
    };
  }), s = t.filter((c) => c.kind === "TableRow").map(
    (c) => (c.children || []).filter((m) => m.kind === "TableCell").map((m) => {
      var u;
      return String(((u = m.props) == null ? void 0 : u.value) ?? "");
    })
  ).filter((c) => c.length >= 4 && c[3] === "derived").map((c) => ({
    label: c[0] || "结果",
    value: [c[1], c[2]].filter(Boolean).join(" ")
  })).reverse(), l = [...i, ...s].filter(
    (c, m, u) => u.findIndex(
      (p) => p.label === c.label && p.value === c.value
    ) === m
  );
  return {
    title: Jt(n),
    critical: r,
    notice: r ? "校核未通过，请检查推导详情。" : a ? "请复核推导条件和计算提示。" : "",
    metrics: l.map((c) => ({
      label: bt(c.label),
      value: Gs(c.value, c.label)
    }))
  };
}
function um(e, t) {
  return t ? {
    kind: "Stack",
    nodeId: "export",
    children: [
      {
        kind: "Heading",
        nodeId: "export-title",
        props: { value: t, level: 2 }
      },
      e
    ]
  } : e;
}
function mm({
  data: e
}) {
  var w, h;
  const t = (w = window.QwenPaw) == null ? void 0 : w.host, n = t == null ? void 0 : t.React;
  if (!n) return null;
  const r = Bd(), a = `__current_chat__:${n.useId()}`, i = ((h = t.getCurrentSessionId) == null ? void 0 : h.call(t)) || a, s = n.useMemo(
    () => /* @__PURE__ */ new Map(),
    [i]
  ), l = Array.isArray(e.output) ? e.output : im, o = n.useMemo(() => As(l), [l]), d = n.useMemo(() => Ys(l), [l]), c = i === a && o.length > 0;
  n.useEffect(() => {
    if (c) return () => r.clearSession(a);
  }, [c, a, r]), n.useEffect(() => {
    for (const v of o) {
      if (!v.ui_id || !v.tree) continue;
      const k = r.getSnapshot(i, v.ui_id);
      k && k.revision >= (v.revision || 1) || r.setSnapshot({
        schemaVersion: "1",
        uiId: v.ui_id,
        revision: v.revision || 1,
        tree: v.tree,
        sessionId: i,
        sourceToolCallId: v.tool_call_id,
        ...v.kind === "genui_patch" && v.ui_id.startsWith("ui_dom_") ? { calculationBaseRevision: v.base_revision } : {},
        updatedAt: Date.now()
      });
    }
  }, [o, i]);
  const m = n.useMemo(
    () => o.filter((v) => v.kind === "genui" && !!v.ui_id).map((v) => ht(i, v.ui_id)),
    [o, i]
  ), u = m.join("\0");
  n.useEffect(() => {
    for (const v of m) sm(v);
    return () => {
      for (const v of m) om(v);
    };
  }, [u]);
  const p = n.useMemo(
    () => o.map((v) => v.ui_id).filter((v) => !!v),
    [o]
  ), g = jd(i, p).filter(
    (v) => (
      // Only include snapshots whose ui_id appears in this response's results
      o.some(
        (k) => k.ui_id === v.uiId && (k.kind === "genui" || k.kind === "genui_patch" && !lm(ht(i, v.uiId)))
      )
    )
  ).sort((v, k) => v.updatedAt - k.updatedAt).map((v) => {
    if (!v.uiId.startsWith("ui_dom_")) return v;
    let k;
    for (const I of o)
      I.ui_id === v.uiId && I.tree && (!k || (I.revision || 1) >= (k.revision || 1)) && (k = I);
    return !(k != null && k.tree) || k.tree === v.tree || v.calculationBaseRevision === (k.revision || 1) ? v : { ...v, tree: k.tree, revision: k.revision || 1 };
  }), b = new Set(
    d.map(
      (v) => {
        var k, I, $;
        return ((k = v.genui) == null ? void 0 : k.ui_id) || (($ = (I = v.ui) == null ? void 0 : I.genui) == null ? void 0 : $.ui_id);
      }
    )
  ), x = d.length > 0 ? n.createElement(
    "div",
    {
      className: "qwenpaw-genui-inline qwenpaw-derivation-inline",
      style: { marginTop: 8, marginBottom: 8, display: "grid", gap: 8 }
    },
    ...d.map(
      (v, k) => {
        var I, $;
        return n.createElement(
          "div",
          {
            key: JSON.stringify([
              (I = v.provenance) == null ? void 0 : I.replay_token,
              ($ = v.trace) == null ? void 0 : $.formula_id,
              k
            ]),
            style: { minWidth: 0 }
          },
          n.createElement(ia, {
            payload: v,
            compact: !0,
            onOpenDerivation: () => {
              const _ = oa(v, i);
              _ != null && _.uiId && la(_.uiId), window.dispatchEvent(
                new CustomEvent("qwenpaw:open-compute-workbench", {
                  detail: { uiId: _ == null ? void 0 : _.uiId }
                })
              );
            }
          })
        );
      }
    )
  ) : null;
  if (g.length === 0) return x;
  const f = (v, k) => n.createElement(
    "div",
    {
      key: ht(v.sessionId, v.uiId),
      className: "qwenpaw-genui-tree",
      "data-genui-id": v.uiId,
      style: k ? { minWidth: 0, paddingTop: 6 } : {
        border: "1px solid var(--ant-color-border-secondary, #f0f0f0)",
        borderRadius: 12,
        padding: 16,
        marginBottom: 8,
        background: "var(--ant-color-bg-container, #fff)"
      },
      ref: (I) => {
        I && (I.__genuiId = v.uiId);
      }
    },
    n.createElement(
      "div",
      { className: "qwenpaw-genui-export-target" },
      n.createElement(uu, {
        node: v.tree.root,
        onValuesChange: (I) => s.set(v.uiId, I),
        children: n.createElement(hu, {
          node: v.tree.root
        })
      })
    ),
    n.createElement(pm, {
      snap: v,
      calculation: k,
      getValues: () => s.get(v.uiId) || {}
    })
  );
  return n.createElement(
    "div",
    {
      className: "qwenpaw-genui-inline",
      style: { marginTop: 8, marginBottom: 8 }
    },
    x,
    ...g.map((v) => {
      if (b.has(v.uiId)) return null;
      const k = v.uiId.startsWith("ui_trc_");
      return !k && !v.uiId.startsWith("ui_dom_") ? f(v) : n.createElement(gm, {
        key: ht(v.sessionId, v.uiId),
        snap: v,
        trace: k,
        renderTree: f
      });
    })
  );
}
function pm({
  snap: e,
  calculation: t,
  getValues: n
}) {
  const r = window.QwenPaw.host.React, [a, i] = r.useState(""), s = {
    border: "1px solid var(--app-border, #dfe3e6)",
    borderRadius: 7,
    padding: "5px 9px",
    font: "inherit",
    fontSize: 12,
    color: "inherit",
    background: "transparent",
    cursor: "pointer"
  }, l = [
    { format: "PNG", label: "导出图片", hint: "导出图片" },
    { format: "PDF", label: "打印或保存", hint: "打印或另存为 PDF" },
    { format: "HTML", label: "导出网页", hint: "导出网页" }
  ];
  async function o(d, c, m) {
    var p;
    const u = (p = d.closest(".qwenpaw-genui-tree")) == null ? void 0 : p.querySelector(".qwenpaw-genui-export-target");
    if (u) {
      i("");
      try {
        if (c === "PNG")
          await Ru(
            u.closest(".qwenpaw-calculation-card") || u,
            e.uiId
          );
        else {
          const y = um(e.tree.root, t), g = t || e.uiId;
          c === "PDF" ? await Nu(u, y, n(), g) : await Ou(u, y, n(), e.uiId, g);
        }
      } catch (y) {
        console.warn("[ugsci.genui] export failed", c, y), i(
          y instanceof Error && y.message.includes("浏览器阻止了打印窗口") ? y.message : m + "失败，请点击上方按钮重试。"
        );
      }
    }
  }
  return /* @__PURE__ */ r.createElement(
    "div",
    {
      "data-calculation-action": "",
      style: {
        display: "flex",
        justifyContent: "flex-end",
        flexWrap: "wrap",
        gap: 6,
        marginTop: 8
      }
    },
    l.map(({ format: d, label: c, hint: m }) => /* @__PURE__ */ r.createElement(
      "button",
      {
        type: "button",
        key: d,
        style: t ? s : void 0,
        title: t || d === "PDF" ? m : "导出 " + d,
        onClick: (u) => void o(u.currentTarget, d, c)
      },
      t ? c : d
    )),
    a && /* @__PURE__ */ r.createElement(
      "div",
      {
        role: "alert",
        style: {
          width: "100%",
          textAlign: "right",
          color: "var(--ant-color-error-text,#bf3333)"
        }
      },
      a
    )
  );
}
function gm({
  snap: e,
  trace: t,
  renderTree: n
}) {
  const r = window.QwenPaw.host.React, a = e.tree.root, i = r.useMemo(
    () => t ? dm(a) : Uu(a, e.uiId),
    [a, t, e.uiId]
  );
  return r.createElement(
    "div",
    {
      className: t ? "qwenpaw-derivation-inline" : "qwenpaw-domain-inline",
      "data-trace-ui-id": t ? e.uiId : void 0,
      style: { minWidth: 0, marginBottom: 8 }
    },
    r.createElement(Fs, {
      ...i,
      action: t ? "查看推导" : "展开详情",
      renderDetails: () => r.createElement(fm, {
        snap: e,
        title: i.title,
        renderTree: n
      })
    })
  );
}
function fm({
  snap: e,
  title: t,
  renderTree: n
}) {
  const a = window.QwenPaw.host.React.useMemo(
    () => ({
      ...e,
      tree: { ...e.tree, root: Hu(e.tree.root) }
    }),
    [e]
  );
  return n(a, t);
}
function ym({ payload: e }) {
  var l, o;
  const t = O().React, n = ((l = e == null ? void 0 : e.trace) == null ? void 0 : l.variables) || [], r = ((o = e == null ? void 0 : e.trace) == null ? void 0 : o.steps) || [], a = [
    ...n.map((d, c) => ({
      id: d.name,
      label: d.symbol || d.name,
      x: 20,
      y: 30 + c * 54,
      kind: "variable"
    })),
    ...r.map((d, c) => ({
      id: d.id,
      label: st(String(d.title || "计算步骤")),
      x: 380,
      y: 30 + c * 54,
      kind: "step",
      step: d
    }))
  ], i = new Map(a.map((d) => [d.id, d])), s = [];
  for (const d of r) {
    for (const c of d.reads || [])
      i.has(c) && s.push({ from: c, to: d.id });
    d.writes && i.has(d.writes) && s.push({ from: d.id, to: d.writes });
  }
  return t.createElement(
    "svg",
    {
      viewBox: `0 0 760 ${Math.max(
        220,
        Math.max(n.length, r.length) * 54 + 50
      )}`,
      width: "100%",
      role: "img",
      "aria-label": "推导流程图"
    },
    t.createElement(
      "defs",
      null,
      t.createElement(
        "marker",
        {
          id: "arrow",
          markerWidth: 8,
          markerHeight: 8,
          refX: 7,
          refY: 3,
          orient: "auto"
        },
        t.createElement("path", {
          d: "M0,0 L0,6 L8,3 z",
          fill: "var(--ant-color-text-quaternary, #bfbfbf)"
        })
      )
    ),
    ...s.map((d, c) => {
      const m = i.get(d.from), u = i.get(d.to);
      return t.createElement("line", {
        key: `e${c}`,
        x1: m.x + 155,
        y1: m.y + 16,
        x2: u.x,
        y2: u.y + 16,
        stroke: "var(--ant-color-border, #d9d9d9)",
        markerEnd: "url(#arrow)"
      });
    }),
    ...a.map(
      (d) => t.createElement(
        "g",
        { key: d.id, transform: `translate(${d.x} ${d.y})` },
        t.createElement("rect", {
          width: 155,
          height: 32,
          rx: 6,
          fill: d.kind === "variable" ? "var(--ant-color-primary-bg, #e6f4ff)" : "var(--ant-color-fill-quaternary, #fafafa)",
          stroke: "var(--ant-color-border, #d9d9d9)"
        }),
        t.createElement(
          "text",
          {
            x: 8,
            y: 20,
            fill: "var(--ant-color-text, rgba(0,0,0,.88))",
            fontSize: 11
          },
          `${d.id} · ${String(d.label).slice(0, 18)}`
        )
      )
    )
  );
}
function hm({
  payload: e,
  compact: t = !1
}) {
  var d;
  const n = O().React, [r, a] = n.useState(!t), i = ((d = e == null ? void 0 : e.trace) == null ? void 0 : d.steps) || [], s = i.filter(
    (c) => c.kind !== "bind" || c.note !== "input"
  ), o = (r ? i : s).map(
    (c, m) => n.createElement(
      "article",
      {
        key: c.id,
        style: {
          display: "grid",
          gridTemplateColumns: "26px minmax(0, 1fr)",
          gap: 9,
          padding: "9px 0",
          borderBottom: "1px solid var(--ant-color-border-secondary, #f0f0f0)"
        }
      },
      n.createElement(
        "span",
        {
          style: {
            width: 24,
            height: 24,
            display: "grid",
            placeItems: "center",
            borderRadius: 999,
            background: "var(--ant-color-primary-bg, #e6f4ff)",
            color: "var(--ant-color-primary, #1677ff)",
            fontSize: 11
          }
        },
        m + 1
      ),
      n.createElement(
        "div",
        { style: { minWidth: 0 } },
        n.createElement(
          "strong",
          {
            style: {
              display: "block",
              color: "var(--ant-color-text, rgba(0,0,0,.88))",
              fontSize: 13
            }
          },
          st(String(c.title || "计算步骤"))
        ),
        c.unicode || c.expression ? n.createElement(
          "code",
          {
            style: {
              display: "block",
              color: "var(--ant-color-text-secondary, rgba(0,0,0,.45))",
              fontSize: 11,
              marginTop: 4,
              overflowWrap: "anywhere"
            }
          },
          c.unicode || c.expression
        ) : null,
        c.value !== null && c.value !== void 0 ? n.createElement(
          "div",
          {
            style: {
              color: "var(--ant-color-text-secondary, rgba(0,0,0,.45))",
              fontSize: 11,
              marginTop: 3
            }
          },
          `${tr(
            c.display_value ?? c.value
          )} ${pt(c.display_unit || c.unit || "")}`
        ) : null,
        c.description ? n.createElement(
          "div",
          {
            style: {
              color: "var(--ant-color-text-tertiary, rgba(0,0,0,.25))",
              fontSize: 11,
              marginTop: 3,
              lineHeight: 1.55
            }
          },
          st(String(c.description))
        ) : null,
        c.kind === "assert" ? n.createElement(
          "span",
          {
            style: {
              display: "inline-block",
              color: c.value ? "var(--ant-color-success, #52c41a)" : "var(--ant-color-error, #ff4d4f)",
              fontSize: 11,
              marginTop: 4
            }
          },
          c.value ? "✓ 通过" : "✗ 失败"
        ) : null
      )
    )
  );
  return n.createElement(
    "div",
    { style: { display: "grid", gap: 8 } },
    ...o,
    t && i.length !== s.length ? n.createElement(
      "button",
      {
        type: "button",
        onClick: () => a((c) => !c),
        style: {
          justifySelf: "start",
          border: "1px solid var(--ant-color-border, #d9d9d9)",
          borderRadius: 7,
          padding: "5px 9px",
          background: "var(--ant-color-bg-container, #fff)",
          color: "var(--ant-color-text, rgba(0,0,0,.88))",
          cursor: "pointer"
        }
      },
      r ? "只看关键步骤" : `显示全部 ${i.length} 步`
    ) : null
  );
}
const On = "var(--ant-color-text, rgba(0,0,0,.88))", xr = "var(--ant-color-text-secondary, rgba(0,0,0,.45))", Pi = "var(--ant-color-border, #d9d9d9)", _r = "var(--ant-color-bg-container, #fff)", Li = "var(--ant-color-primary, #1677ff)";
function bm() {
  var b, x, f, w;
  const e = O().React, t = ((x = (b = O()).getCurrentSessionId) == null ? void 0 : x.call(b)) || "", n = am(t), r = nm(), [a, i] = e.useState(n[0]), [s, l] = e.useState("summary"), [o, d] = e.useState("steps");
  if (e.useEffect(() => {
    const h = n.find((v) => v.uiId === r);
    h && h !== a ? i(h) : n.some((v) => v.uiId === (a == null ? void 0 : a.uiId)) || i(n[0]);
  }, [n, r, a]), !n.length)
    return e.createElement(
      "div",
      { style: { padding: 20, color: xr } },
      "暂无推导记录。运行 UGSci 公式后可在此查看。"
    );
  const c = (a == null ? void 0 : a.payload) || n[0].payload, m = c.provenance || {}, u = c.replay, p = () => {
    var v, k, I;
    const h = m.replay_token;
    h && ((I = (k = (v = window.QwenPaw) == null ? void 0 : v.chat) == null ? void 0 : k.sendMessage) == null || I.call(
      k,
      `请调用 ugsci_replay_calculation 验证并重放以下令牌：
${h}`
    ));
  }, y = [
    ["summary", "摘要"],
    ["derivation", "推导"],
    ["evidence", "证据"],
    ["logs", "日志"]
  ], g = (h) => ({
    flex: "1 1 64px",
    minWidth: 0,
    border: "none",
    borderRadius: 7,
    padding: "6px 8px",
    background: h ? _r : "transparent",
    color: h ? On : xr,
    boxShadow: h ? "0 1px 4px rgba(0,0,0,.08)" : "none",
    cursor: "pointer"
  });
  return e.createElement(
    "div",
    {
      style: {
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        padding: 14,
        gap: 12,
        overflow: "auto"
      }
    },
    e.createElement(
      "div",
      {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap"
        }
      },
      e.createElement(
        "div",
        null,
        e.createElement(
          "strong",
          { style: { display: "block", color: On } },
          "计算详情"
        ),
        e.createElement(
          "span",
          { style: { color: xr, fontSize: 11 } },
          Jt(
            ((f = c.trace) == null ? void 0 : f.formula_name) || ((w = c.trace) == null ? void 0 : w.title),
            c.operation
          )
        )
      ),
      u ? e.createElement(
        "span",
        {
          style: {
            color: u.reproducible ? "var(--ant-color-success, #52c41a)" : "var(--ant-color-warning, #faad14)",
            fontSize: 12
          }
        },
        u.reproducible ? `✓ 可复现 · ${u.elapsedMs ?? "?"} ms` : "! 版本已变化"
      ) : null
    ),
    e.createElement(
      "div",
      {
        role: "tablist",
        "aria-label": "计算详情层级",
        style: {
          display: "flex",
          gap: 4,
          padding: 4,
          borderRadius: 9,
          background: "var(--ant-color-fill-quaternary, rgba(0,0,0,.02))"
        }
      },
      ...y.map(
        ([h, v]) => e.createElement(
          "button",
          {
            key: h,
            type: "button",
            role: "tab",
            onClick: () => l(h),
            "aria-selected": s === h,
            style: g(s === h)
          },
          v
        )
      )
    ),
    n.length > 1 ? e.createElement(
      "select",
      {
        "aria-label": "选择计算记录",
        value: (a == null ? void 0 : a.uiId) || n[0].uiId,
        onChange: (h) => {
          la(h.target.value), i(
            n.find((v) => v.uiId === h.target.value)
          );
        },
        style: {
          width: "100%",
          padding: "7px 9px",
          border: `1px solid ${Pi}`,
          borderRadius: 7,
          color: On,
          background: _r
        }
      },
      ...n.map(
        (h) => {
          var v, k;
          return e.createElement(
            "option",
            { key: h.uiId, value: h.uiId },
            Jt(
              ((v = h.payload.trace) == null ? void 0 : v.formula_name) || ((k = h.payload.trace) == null ? void 0 : k.title),
              h.payload.operation
            )
          );
        }
      )
    ) : null,
    s === "summary" ? e.createElement(
      "div",
      { role: "tabpanel", style: { display: "grid", gap: 18 } },
      e.createElement(ia, {
        payload: c,
        onOpenDerivation: () => l("derivation"),
        onOpenEvidence: () => l("evidence"),
        onReplay: m.replay_token ? p : void 0
      }),
      e.createElement(Ku, { payload: c })
    ) : s === "derivation" ? e.createElement(
      "div",
      { role: "tabpanel", style: { display: "grid", gap: 10 } },
      e.createElement(
        "div",
        { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
        ...[
          ["steps", "关键步骤"],
          ["flow", "流程图"]
        ].map(
          ([h, v]) => e.createElement(
            "button",
            {
              key: h,
              type: "button",
              onClick: () => d(h),
              "aria-pressed": o === h,
              style: {
                border: `1px solid ${o === h ? Li : Pi}`,
                borderRadius: 7,
                padding: "5px 9px",
                background: _r,
                color: o === h ? Li : On,
                cursor: "pointer"
              }
            },
            v
          )
        )
      ),
      o === "flow" ? e.createElement(ym, { payload: c }) : e.createElement(hm, { payload: c, compact: !0 })
    ) : s === "evidence" ? e.createElement(
      "div",
      { role: "tabpanel" },
      e.createElement(Xu, { payload: c })
    ) : e.createElement(
      "div",
      { role: "tabpanel" },
      e.createElement(Yu, { payload: c })
    )
  );
}
function mn(e) {
  var t;
  if (typeof e == "string")
    try {
      return mn(JSON.parse(e));
    } catch {
      return null;
    }
  return Array.isArray(e) ? mn((t = e.find((n) => (n == null ? void 0 : n.type) === "text")) == null ? void 0 : t.text) : e != null && e.replay_id && (e != null && e.status) && (e != null && e.result) ? {
    ...e.result,
    replay: {
      replayId: String(e.replay_id || ""),
      status: String(e.status),
      reproducible: e.reproducible === !0,
      elapsedMs: typeof e.elapsed_ms == "number" ? e.elapsed_ms : void 0,
      diff: e.diff && typeof e.diff == "object" ? e.diff : {}
    }
  } : (e == null ? void 0 : e.output) !== void 0 ? mn(e.output) : (e == null ? void 0 : e.content) !== void 0 ? mn(e.content) : e;
}
function vm(e) {
  var c, m, u, p, y, g, b, x, f, w;
  const t = O().React, n = ((c = e == null ? void 0 : e.data) == null ? void 0 : c.content) || [], r = ((u = (m = n[1]) == null ? void 0 : m.data) == null ? void 0 : u.output) ?? ((y = (p = n[1]) == null ? void 0 : p.data) == null ? void 0 : y.content) ?? ((b = (g = n[0]) == null ? void 0 : g.data) == null ? void 0 : b.output), a = t.useMemo(() => mn(r), [r]), i = (a == null ? void 0 : a.ok) === !1 || (a == null ? void 0 : a.kind) === "error" || ["failed", "error", "cancelled"].includes((x = e == null ? void 0 : e.data) == null ? void 0 : x.status), s = ["in_progress", "calling"].includes((f = e == null ? void 0 : e.data) == null ? void 0 : f.status), [l, o] = t.useState(null);
  t.useEffect(() => {
    o(i ? null : oa(a));
  }, [a, i]);
  const d = () => {
    l != null && l.uiId && la(l.uiId), window.dispatchEvent(
      new CustomEvent("qwenpaw:open-compute-workbench", {
        detail: { uiId: l == null ? void 0 : l.uiId }
      })
    );
  };
  if (i) {
    const h = (a == null ? void 0 : a.message) || (a == null ? void 0 : a.error) || r;
    return t.createElement(
      "details",
      { style: { margin: "6px 0", overflowWrap: "anywhere" } },
      t.createElement(
        "summary",
        { style: { cursor: "pointer" } },
        ((w = e == null ? void 0 : e.data) == null ? void 0 : w.status) === "cancelled" ? "计算已取消" : "计算失败，查看原因"
      ),
      typeof h == "string" ? h : "请检查输入参数和单位后重试。"
    );
  }
  return a ? t.createElement(
    "div",
    { style: { margin: "6px 0", minWidth: 0 } },
    t.createElement(ia, {
      payload: a,
      compact: !0,
      onOpenDerivation: d
    })
  ) : t.createElement(
    "span",
    { role: "status" },
    s ? "计算中…" : "未收到计算结果"
  );
}
let Ct = null;
function Em(e, t) {
  var a, i, s, l;
  const n = "ugsci";
  Ct == null || Ct();
  const r = [];
  if (ye("/ugsci/genui/config", {
    bypassCache: !0
  }).then((o) => {
    e.genui = { ...e.genui || {}, config: o };
  }).catch((o) => {
    e.genui = {
      ...e.genui || {},
      config: {
        enabled: !0,
        persisted_enabled: !0,
        overridden: !1,
        channels: ["response.append"],
        allow_html: !1,
        allow_actions: [],
        backend_unavailable: !0
      }
    }, console.warn(
      "[ugsci.genui] Failed to load runtime config; using compatibility fallback",
      o
    );
  }), (a = e.chat) != null && a.toolRender) {
    r.push(
      e.chat.toolRender(n, "emit_ui_tree", fi)
    ), r.push(
      e.chat.toolRender(n, "emit_ui_patch", fi)
    ), r.push(
      e.chat.toolRender(n, "list_ui_components", yi)
    ), r.push(
      e.chat.toolRender(n, "get_genui_guide", yi)
    );
    for (const o of [
      "ugsci_trace_calculation",
      "ugsci_replay_calculation",
      "ugsci_derive_formula",
      "ugsci_evaluate_formula",
      "ugsci_transform_formula",
      "ugsci_formula_preview"
    ])
      r.push(e.chat.toolRender(n, o, vm));
    console.info("[ugsci.genui] Registered emit/patch + catalog/guide cards");
  }
  return (i = e.slot) != null && i.fill && r.push(
    e.slot.fill(
      n,
      "chat.workbench.compute",
      () => t.createElement(bm)
    )
  ), (l = (s = e.chat) == null ? void 0 : s.response) != null && l.append && (r.push(
    e.chat.response.append(
      n,
      (o) => {
        const d = () => (t.useEffect(
          () => rm(o.data.output),
          [o.data.output]
        ), null);
        return t.createElement(
          Nd,
          null,
          t.createElement(d),
          t.createElement(mm, { data: o.data })
        );
      },
      { id: "ugsci.genui.response-append", order: 50 }
    )
  ), console.info("[ugsci.genui] Registered response.append slot")), Ct = () => {
    var o;
    for (const d of r.reverse()) (o = d == null ? void 0 : d.dispose) == null || o.call(d);
    if (Ud(), nu(), e.genui) {
      const d = { ...e.genui };
      delete d.dispose, delete d.clearSession, e.genui = d;
    }
    Ct = null;
  }, e.genui = {
    ...e.genui || {},
    dispose: Ct,
    clearSession: Hd
  }, Ct;
}
const Oi = {
  enabled: !0,
  persisted_enabled: !0,
  overridden: !1,
  channels: ["response.append"],
  allow_html: !1,
  allow_actions: [],
  backend_unavailable: !0
};
function Sr(e) {
  const t = window.QwenPaw;
  t && (t.genui = { ...t.genui || {}, config: e });
}
function wm() {
  const e = O().React, { Spin: t, Switch: n, message: r } = O().antd, { useEffect: a, useState: i } = e, [s, l] = i(null), [o, d] = i(!1);
  a(() => {
    let u = !0, p = null;
    const y = (g = !1) => {
      ye("/ugsci/genui/config").then((b) => {
        u && (l(b), Sr(b));
      }).catch((b) => {
        u && (l(Oi), Sr(Oi), g && r.error(String(b)), p = setTimeout(() => y(!1), 3e4));
      });
    };
    return y(!0), () => {
      u = !1, p && clearTimeout(p);
    };
  }, []);
  const c = async (u) => {
    d(!0);
    try {
      const p = await ye("/ugsci/genui/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: u })
      });
      l(p), Sr(p), r.success(
        p.overridden ? "设置已保存，但环境变量或插件配置正在覆盖它" : u ? "GenUI 已开启" : "GenUI 已关闭"
      );
    } catch (p) {
      r.error(`保存 GenUI 设置失败：${String(p)}`);
    } finally {
      d(!1);
    }
  }, m = s ? s.backend_unavailable ? "UGSci 后端当前不可用，正在使用兼容降级模式。设置不会写入。" : s.overridden ? "环境变量或插件配置覆盖了本地偏好。" : s.enabled ? "GenUI 当前有效。各智能体仍可单独关闭 GenUI 工具。" : "GenUI 已全局关闭。已有卡片仍可查看，普通表格和 OpenUI 交互不受影响。" : "";
  return e.createElement(
    "section",
    { "aria-labelledby": "ugsci-genui-title" },
    e.createElement("h2", { id: "ugsci-genui-title" }, "GenUI"),
    e.createElement(
      "div",
      { className: "ugsci-pref-group" },
      s === null ? e.createElement(
        "div",
        { className: "ugsci-pref-row" },
        e.createElement(t)
      ) : e.createElement(
        e.Fragment,
        null,
        e.createElement(
          "div",
          { className: "ugsci-pref-row" },
          e.createElement(
            "div",
            null,
            e.createElement("strong", null, "启用 GenUI"),
            e.createElement(
              "p",
              null,
              "允许智能体生成专业分析卡片，并在后续对话中更新同一张卡片。"
            )
          ),
          e.createElement(n, {
            "aria-label": "启用 GenUI",
            checked: s.persisted_enabled,
            loading: o,
            disabled: s.backend_unavailable,
            onChange: c
          })
        ),
        e.createElement(
          "div",
          { className: "ugsci-pref-row", role: "status" },
          e.createElement(
            "div",
            null,
            e.createElement("strong", null, "实际生效状态"),
            e.createElement("p", null, m)
          ),
          e.createElement(
            "span",
            {
              className: "ugsci-pref-status",
              "data-state": s.backend_unavailable || s.overridden ? "warning" : s.enabled ? "on" : "off"
            },
            s.backend_unavailable ? "不可用" : s.overridden ? s.enabled ? "配置覆盖 · 开启" : "配置覆盖 · 关闭" : s.enabled ? "已开启" : "已关闭"
          )
        )
      )
    )
  );
}
function xm({
  preference: e
}) {
  const { React: t, antd: n } = O(), r = t.useSyncExternalStore(
    e.subscribe,
    e.get
  );
  return t.createElement(
    "section",
    { "aria-labelledby": "ugsci-interface-style-title" },
    t.createElement(
      "h2",
      { id: "ugsci-interface-style-title" },
      "界面样式"
    ),
    t.createElement(
      "div",
      { className: "ugsci-pref-group" },
      t.createElement(
        "div",
        { className: "ugsci-pref-row" },
        t.createElement(
          "div",
          null,
          t.createElement("strong", null, "工作台布局"),
          t.createElement("p", null, "选择现有样式或 Minimax 的信息布局。")
        ),
        t.createElement(n.Segmented, {
          "aria-label": "界面样式",
          value: r,
          options: [
            { value: "default", label: "现有样式" },
            { value: "minimax", label: "Minimax" }
          ],
          onChange: e.set
        })
      )
    )
  );
}
const _m = `
.ugsci-pref { width:100%; min-width:0; color:var(--settings-ink,var(--app-text)); }
.ugsci-pref h1 { margin:0; font-size:2em; line-height:1.25; letter-spacing:-.035em; }
.ugsci-pref h2 { margin:24px 0 10px; font-size:1.15em; }
.ugsci-pref p { margin:4px 0 0; line-height:1.55; color:var(--settings-secondary,var(--app-text-secondary)); }
.ugsci-pref-group { border:1px solid var(--settings-line,var(--app-border)); border-radius:9px; overflow:hidden; }
.ugsci-pref-row { display:flex; align-items:center; justify-content:space-between; gap:18px; padding:14px 16px; min-height:54px; }
.ugsci-pref-row + .ugsci-pref-row { border-top:1px solid var(--settings-hairline,var(--app-border-subtle)); }
.ugsci-pref-status { display:inline-flex; align-items:center; gap:6px; flex-shrink:0; }
.ugsci-pref-status::before { content:""; width:7px; height:7px; border-radius:50%; background:currentColor; }
.ugsci-pref-status[data-state="on"] { color:var(--app-success-text); }
.ugsci-pref-status[data-state="warning"] { color:var(--app-warning-text); }
@media (max-width:560px) { .ugsci-pref-row { flex-wrap:wrap; gap:10px; } }
`;
function Sm() {
  const { React: e, ugsciStyle: t } = O();
  return e.createElement(
    "div",
    { className: "ugsci-pref" },
    e.createElement("style", null, _m),
    e.createElement("h1", null, "UGSci 设置"),
    e.createElement("p", null, "管理工作台界面样式和生成式界面偏好。"),
    t && e.createElement(xm, { preference: t }),
    e.createElement(wm)
  );
}
function km() {
  const { React: e } = O();
  return e.useEffect(() => {
    window.history.replaceState({}, "", "/settings/ugsci"), window.dispatchEvent(new PopStateEvent("popstate"));
  }, []), null;
}
let ln = null;
function ca() {
  return ln || (ln = (async () => {
    var r;
    const e = (r = window.QwenPaw) == null ? void 0 : r.host;
    if (!(e != null && e.getApiUrl))
      throw new Error("[oilgas-vis] QwenPaw.host.getApiUrl not available");
    const t = `${e.getApiUrl(
      "frontend_plugin/ugsci/files/ui/dist/viewer-runtime.js"
    )}`;
    console.info("[oilgas-vis] Loading viewer runtime from", t), await new Promise((a, i) => {
      const s = document.createElement("script");
      s.dataset.plugin = "ugsci", s.src = t;
      const l = (d) => {
        clearTimeout(o), s.onload = null, s.onerror = null, d ? (s.remove(), i(d)) : a();
      }, o = setTimeout(
        () => l(new Error("可视化引擎加载超时，请重试")),
        3e4
      );
      s.onload = () => l(), s.onerror = () => l(new Error("可视化引擎脚本加载失败，请检查服务连接")), document.head.appendChild(s);
    });
    const n = window.OilGasViewerRuntime;
    if (!n || typeof n.mount != "function")
      throw new Error(
        "[oilgas-vis] window.OilGasViewerRuntime not found after script load"
      );
    return console.info(
      "[oilgas-vis] Viewer runtime loaded, version:",
      n.version
    ), n;
  })().catch((e) => {
    throw ln = null, e;
  }), ln);
}
function rr(e, t = {}) {
  var l;
  const n = e.getApiUrl("ugsci/visualization").replace(/\/$/, ""), r = new URL(n, window.location.href), a = new URL(
    e.getApiUrl("workspace/tree"),
    window.location.href
  ), i = t.agentId || ((l = e.getSelectedAgentId) == null ? void 0 : l.call(e)), s = {};
  return i && (s["X-Agent-Id"] = i), t.chatId ? s["X-Chat-Id"] = t.chatId : t.projectDirOverride && (s["X-Session-Project-Dir"] = t.projectDirOverride), {
    apiBase: n,
    headers: s,
    request: async (o, d) => {
      const c = new URL(
        o instanceof Request ? o.url : String(o),
        window.location.href
      ), m = c.origin === r.origin && c.pathname.startsWith(`${r.pathname}/`), u = c.origin === a.origin && c.pathname === a.pathname && ((d == null ? void 0 : d.method) || "GET").toUpperCase() === "GET";
      if (!m && !u || c.username || c.password)
        throw new Error("可视化请求超出当前数据服务范围");
      const p = new Headers(d == null ? void 0 : d.headers);
      Object.entries(s).forEach(
        ([b, x]) => p.set(b, x)
      );
      const y = e.getApiToken();
      y ? p.set("Authorization", `Bearer ${y}`) : p.delete("Authorization");
      const g = { ...d, headers: p };
      return e.fetch ? e.fetch(
        u ? `/workspace/tree${c.search}` : `/ugsci/visualization${c.pathname.slice(
          r.pathname.length
        )}${c.search}`,
        g
      ) : fetch(c.href, g);
    }
  };
}
class da {
  constructor(t, n, r = {}) {
    this.options = { apiBase: t, authToken: n, ...r };
  }
  update(t) {
    this.options = { ...this.options, ...t };
  }
  async request(t, n = {}) {
    const r = this.options.apiBase.replace(/\/$/, ""), a = t.startsWith(`${r}/`) ? t : `${r}/${t.replace(/^\//, "")}`, i = new Headers(this.options.headers);
    this.options.authToken && !i.has("Authorization") && i.set("Authorization", `Bearer ${this.options.authToken}`), new Headers(n.headers).forEach((l, o) => i.set(o, l));
    const s = await (this.options.request || fetch)(a, {
      ...n,
      headers: i
    });
    if (!s.ok) {
      let l = "";
      try {
        const o = await s.json();
        l = typeof o.detail == "string" ? o.detail : typeof o.error == "string" ? o.error : "";
      } catch {
      }
      throw new Error(
        `请求失败（HTTP ${s.status}）${l ? `：${l}` : ""}`
      );
    }
    return s;
  }
  async fetchJson(t, n) {
    return (await this.request(t, { signal: n })).json();
  }
  async getCapabilities() {
    return (await this.fetchJson("/capabilities")).capabilities;
  }
  getManifest(t) {
    return this.fetchJson("/manifest", t);
  }
  async fetchBinary(t, n) {
    const r = t.replace(/\\/g, "/").split("/");
    if (r.some((a) => !a || a === "." || a === "..") || /[:?#]/.test(t))
      throw new Error("数据资源路径无效");
    return (await this.request(
      `/resource/${r.map(encodeURIComponent).join("/")}`,
      { signal: n }
    )).arrayBuffer();
  }
  async createImport(t, n, r, a, i) {
    const s = new FormData();
    return s.append("file", t), s.append("name", n), r && s.append("property_file", r), a && s.append("companion_file", a), (await this.request("/imports", { method: "POST", body: s, signal: i })).json();
  }
  async createWorkspaceImport(t, n = "project", r = "", a) {
    const i = await (await this.request("/imports/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: t, root: n, name: r }),
      signal: a
    })).json();
    if (typeof i.job_id != "string" || !i.job_id)
      throw new Error("导入请求未返回有效任务编号");
    return i;
  }
  async deleteDataset(t) {
    return (await this.request(`/datasets/${encodeURIComponent(t)}`, {
      method: "DELETE"
    })).json();
  }
  async restoreExamples() {
    return (await this.request("/catalog/restore-examples", { method: "POST" })).json();
  }
  getJobStatus(t, n) {
    return this.fetchJson(`/imports/${encodeURIComponent(t)}`, n);
  }
  async cancelJob(t) {
    await this.request(`/imports/${encodeURIComponent(t)}/cancel`, {
      method: "POST"
    });
  }
  async *subscribeToJobEvents(t, n) {
    const r = await this.request(
      `/imports/${encodeURIComponent(t)}/events`,
      { signal: n }
    );
    if (!r.body) throw new Error("服务器未返回任务事件流");
    const a = r.body.getReader(), i = new TextDecoder();
    let s = "";
    try {
      for (; ; ) {
        const { done: l, value: o } = await a.read();
        s += l ? i.decode() : i.decode(o, { stream: !0 });
        const d = s.split(`
`);
        s = d.pop() || "", l && s && d.push(s);
        for (const c of d) {
          if (!c.startsWith("data:")) continue;
          let m;
          try {
            m = JSON.parse(c.slice(5).trim());
          } catch {
            continue;
          }
          if (yield m, m.type === "done") return;
        }
        if (l) return;
      }
    } finally {
      try {
        await a.cancel();
      } catch {
      }
      a.releaseLock();
    }
  }
}
class Gn extends Error {
  constructor(t) {
    super(t), this.name = "ImportJobFailedError";
  }
}
function Cm(e, t) {
  return new Promise((n, r) => {
    const a = () => {
      clearTimeout(i), t == null || t.removeEventListener("abort", a), r(new DOMException("已停止等待导入", "AbortError"));
    }, i = setTimeout(() => {
      t == null || t.removeEventListener("abort", a), n();
    }, e);
    t != null && t.aborted ? a() : t == null || t.addEventListener("abort", a, { once: !0 });
  });
}
async function Tm(e, t, n = {}) {
  var l;
  if (typeof t != "string" || !t.trim())
    throw new Error("导入任务未返回有效编号，请重试");
  const { signal: r, onProgress: a, attempts: i = 240, intervalMs: s = 750 } = n;
  for (let o = 0; o < i; o++) {
    r == null || r.throwIfAborted();
    const d = await e.getJobStatus(t, r);
    if (r == null || r.throwIfAborted(), !["queued", "running", "completed", "failed", "cancelled"].includes(
      d.status
    ))
      throw new Error("导入任务返回未知状态");
    const c = Number(d.progress);
    if (a == null || a({
      ...d,
      progress: Number.isFinite(c) ? Math.max(0, Math.min(1, c)) : 0
    }), r == null || r.throwIfAborted(), d.status === "completed") {
      if (typeof ((l = d.result) == null ? void 0 : l.id) != "string" || !d.result.id.trim())
        throw new Gn("导入完成但未返回数据集编号");
      return d;
    }
    if (d.status === "failed" || d.status === "cancelled")
      throw new Gn(
        d.error || (d.status === "cancelled" ? "导入任务已取消" : "导入失败")
      );
    o + 1 < i && await Cm(s, r);
  }
  throw new Error("等待导入超时，后台任务可能仍在处理；请稍后重试查询");
}
async function eo(e, t, n = {}) {
  return (await Tm(e, t, n)).result.id;
}
function Mm() {
  var v, k, I;
  const e = O(), t = e.React, { useEffect: n, useRef: r, useState: a } = t, { Spin: i, Alert: s, Button: l } = e.antd, o = r(null), d = r(null), c = r(null), [m, u] = a(!0), [p, y] = a(null), [g, b] = a(0), [x, f] = a("正在加载三维可视化引擎…"), w = ((v = e.useSelectedAgent) == null ? void 0 : v.call(e).id) || ((k = e.getSelectedAgentId) == null ? void 0 : k.call(e)), h = ((I = e.useLocation) == null ? void 0 : I.call(e).search) ?? window.location.search;
  return n(() => {
    const $ = new AbortController();
    let _ = null;
    return (async () => {
      var j, E;
      u(!0), y(null), f("正在加载三维可视化引擎…");
      try {
        const T = new URLSearchParams(h), L = (j = T.get("path")) == null ? void 0 : j.trim(), V = {
          agentId: T.get("agentId") || w,
          chatId: T.get("chatId") || void 0,
          projectDirOverride: T.get("projectDirOverride") || void 0
        }, M = rr(e, V);
        let C = T.get("datasetId") || void 0;
        if (L && !C) {
          const z = new da(
            M.apiBase,
            M.authToken,
            M
          ), P = T.get("name") || L.replace(/\\/g, "/").split("/").pop() || L;
          f(`正在导入 ${P}…`);
          const q = T.get("root") === "workspace" ? "workspace" : "project", U = JSON.stringify([
            M.apiBase,
            M.headers,
            L,
            q
          ]);
          if (((E = c.current) == null ? void 0 : E.scope) !== U) {
            c.current = null;
            const N = await z.createWorkspaceImport(
              L,
              q,
              P.replace(/\.[^.]+$/, ""),
              $.signal
            );
            $.signal.throwIfAborted(), c.current = { scope: U, id: N.job_id };
          }
          C = await eo(z, c.current.id, {
            signal: $.signal
          });
        }
        const A = await ca();
        if ($.signal.aborted || !o.current) return;
        f("正在加载场景…"), _ = A.mount(o.current, {
          ...M,
          initialDatasetId: C,
          enableCommands: !0
        }), d.current = _, await _.ready, $.signal.aborted || u(!1);
      } catch (T) {
        if ($.signal.aborted) return;
        T instanceof Gn && (c.current = null), _ == null || _.dispose(), _ = null, d.current = null, y(T instanceof Error ? T.message : "可视化引擎加载失败"), u(!1);
      }
    })(), () => {
      $.abort(), _ == null || _.dispose(), d.current === _ && (d.current = null);
    };
  }, [g, w, h]), t.createElement(
    "div",
    {
      style: {
        width: "100%",
        height: "100%",
        minHeight: 300,
        position: "relative",
        overflow: "hidden"
      }
    },
    t.createElement("div", {
      ref: o,
      style: { width: "100%", height: "100%" }
    }),
    m && t.createElement(
      "div",
      {
        role: "status",
        style: {
          position: "absolute",
          inset: 0,
          display: "grid",
          placeContent: "center",
          textAlign: "center",
          background: "#0d1117e8",
          color: "#dce5ef",
          zIndex: 100
        }
      },
      t.createElement(i, { size: "large" }),
      t.createElement("div", { style: { marginTop: 16 } }, x)
    ),
    p && t.createElement(
      "div",
      {
        style: {
          position: "absolute",
          inset: 0,
          display: "grid",
          placeContent: "center",
          padding: 24,
          gap: 16,
          background: "#0d1117",
          zIndex: 100
        }
      },
      t.createElement(s, {
        type: "error",
        message: "可视化引擎加载失败",
        description: p,
        showIcon: !0
      }),
      t.createElement(
        l,
        { type: "primary", onClick: () => b(($) => $ + 1) },
        "重试"
      )
    )
  );
}
function Im({
  jobId: e,
  file: t,
  onOpen: n,
  onRetryImport: r
}) {
  const a = O(), i = a.React, { useEffect: s, useRef: l, useState: o } = i, { Button: d, Alert: c } = a.antd, m = l(null), [u, p] = o("等待后台处理…"), [y, g] = o(null), [b, x] = o(null), [f, w] = o(!1), [h, v] = o(0), [k, I] = o(!1);
  return s(() => {
    const $ = new AbortController();
    let _ = null;
    g(null), I(!1), w(!1), x(null);
    const B = rr(a, t), j = new da(B.apiBase, B.authToken, B);
    return (async () => {
      try {
        const E = await eo(j, e, {
          signal: $.signal,
          onProgress: (L) => p(
            `${L.status === "queued" ? "等待后台处理" : "正在解析数据"}（${Math.round(L.progress * 100)}%）`
          )
        });
        if ($.signal.aborted) return;
        x(E), p("正在加载场景…");
        const T = await ca();
        if ($.signal.aborted || !m.current) return;
        _ = T.mount(m.current, {
          ...B,
          initialDatasetId: E,
          autoLoad: !1,
          compact: !0,
          enableCommands: !1
        }), await _.ready, $.signal.aborted || w(!0);
      } catch (E) {
        if ($.signal.aborted) return;
        _ == null || _.dispose(), _ = null, I(E instanceof Gn), g(E instanceof Error ? E.message : String(E));
      }
    })(), () => {
      $.abort(), _ == null || _.dispose();
    };
  }, [e, h, t.agentId, t.chatId, t.projectDirOverride]), i.createElement(
    "div",
    { style: { width: "100%", marginTop: 8 } },
    i.createElement("div", {
      ref: m,
      "aria-label": "油气三维预览",
      style: {
        position: "relative",
        isolation: "isolate",
        width: "100%",
        height: 360,
        minHeight: 0,
        border: "1px solid #30363d",
        borderRadius: 8,
        overflow: "hidden",
        contain: "layout paint style",
        display: y ? "none" : "block"
      }
    }),
    !f && !y && i.createElement(
      "div",
      { role: "status", style: { padding: 12 } },
      u
    ),
    y && i.createElement(c, {
      type: "warning",
      message: "预览失败",
      description: y,
      showIcon: !0
    }),
    y && i.createElement(
      d,
      {
        onClick: () => k ? r() : v(($) => $ + 1),
        style: { marginTop: 8 }
      },
      k ? "重新导入" : "重试预览"
    ),
    b && i.createElement(
      d,
      {
        type: "primary",
        onClick: () => n(b),
        style: { marginTop: 8 }
      },
      "在可视化页面展开"
    )
  );
}
function zm(e) {
  var $, _, B;
  const t = O(), n = t.React, { useEffect: r, useState: a } = n, { Button: i, Spin: s, Alert: l, Typography: o } = t.antd, d = ($ = t.useNavigate) == null ? void 0 : $.call(t), c = ((_ = t.useSelectedAgent) == null ? void 0 : _.call(t).id) || ((B = t.getSelectedAgentId) == null ? void 0 : B.call(t)), m = e.artifact || e.file || {}, u = {
    ...m,
    agentId: m.agentId || c
  }, p = u.filename || u.title || e.filename || "未命名文件", y = u.workspacePath || u.path || e.workspacePath, g = JSON.stringify([
    y,
    p,
    u.workspaceRoot,
    u.agentId,
    u.chatId,
    u.projectDirOverride
  ]), [b, x] = a(null), f = (b == null ? void 0 : b.key) === g ? b.id : null, [w, h] = a(null), [v, k] = a(0);
  r(() => {
    const j = new AbortController();
    if (x(null), h(null), !y) {
      h("文件缺少工作区路径，无法导入预览");
      return;
    }
    const E = rr(t, u);
    return new da(E.apiBase, E.authToken, E).createWorkspaceImport(
      y,
      u.workspaceRoot || "project",
      p.replace(/\.[^.]+$/, ""),
      j.signal
    ).then((L) => {
      j.signal.aborted || x({ id: L.job_id, key: g });
    }).catch((L) => {
      j.signal.aborted || h(L instanceof Error ? L.message : String(L));
    }), () => j.abort();
  }, [g, v]);
  const I = (j) => {
    if (!d) {
      h("当前宿主未提供页面导航，请从侧栏打开油气可视化");
      return;
    }
    const E = new URLSearchParams({ datasetId: j }), T = u.agentId;
    T && E.set("agentId", T), u.chatId ? E.set("chatId", u.chatId) : u.projectDirOverride && E.set("projectDirOverride", u.projectDirOverride), d(`/oilgas-visualization?${E}`);
  };
  return n.createElement(
    "div",
    {
      style: {
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        alignItems: "center",
        width: "100%",
        boxSizing: "border-box"
      }
    },
    n.createElement(o.Text, { strong: !0 }, `文件：${p}`),
    !f && !w && n.createElement(s, { tip: "正在提交工作区文件…" }),
    w && n.createElement(l, {
      type: "warning",
      message: "预览提示",
      description: w,
      showIcon: !0
    }),
    w && !f && y && n.createElement(
      i,
      { onClick: () => k((j) => j + 1) },
      "重试导入"
    ),
    f && n.createElement(Im, {
      key: `${f}:${u.agentId || ""}:${u.chatId || ""}:${u.projectDirOverride || ""}`,
      jobId: f,
      file: u,
      onOpen: I,
      onRetryImport: () => k((j) => j + 1)
    })
  );
}
async function Am(e, t = {}) {
  const { scope: n, signal: r, ...a } = t;
  r == null || r.throwIfAborted();
  const i = rr(O(), n), s = await ca();
  return r == null || r.throwIfAborted(), s.mount(e, {
    ...i,
    autoLoad: !1,
    enableCommands: !1,
    ...a
  });
}
const to = [
  {
    extension: "egrid",
    mimeTypes: ["application/x-eclipse-grid"],
    companions: ["init", "unrst"]
  },
  { extension: "grid", companions: ["init", "unrst"] },
  { extension: "grdecl", companions: ["init", "unrst"] },
  {
    extension: "init",
    mimeTypes: ["application/x-eclipse-init"],
    companionOnly: !0
  },
  {
    extension: "unrst",
    mimeTypes: ["application/x-eclipse-unrst"],
    companionOnly: !0
  },
  { extension: "roff", mimeTypes: ["application/x-roff"] },
  { extension: "roffbin" },
  {
    extension: "dat",
    mimeTypes: ["application/x-cmg-dat"],
    companions: ["dat", "sr3", "irf"]
  },
  {
    extension: "sr3",
    mimeTypes: ["application/x-cmg-sr3"],
    companions: ["dat", "sr3", "irf"]
  },
  { extension: "irf", companionOnly: !0 },
  {
    extension: "data",
    mimeTypes: ["application/x-tnavigator-data"],
    companions: ["init", "unrst"]
  },
  { extension: "model" },
  { extension: "tnav" },
  { extension: "tpr" },
  { extension: "las", mimeTypes: ["application/x-las"] },
  { extension: "las3" },
  { extension: "dlis", mimeTypes: ["application/x-dlis"] },
  { extension: "vtk", mimeTypes: ["application/vnd.vtk"] },
  { extension: "vtu", mimeTypes: ["application/x-vtu"] },
  { extension: "pvtu", mimeTypes: ["application/x-pvtu"] },
  { extension: "vti" },
  { extension: "xdmf", mimeTypes: ["application/x-xdmf"] },
  // Generic CSV stays in the host table preview; network CSV is opt-in.
  { extension: "csv", workspacePreview: !1 },
  { extension: "arrow", mimeTypes: ["application/vnd.apache.arrow.file"] },
  { extension: "parquet" },
  {
    extension: "json",
    previewExtensions: ["well.json", "surface.json", "network.json", "json"]
  }
], ua = to;
to.map(
  (e) => e.extension
);
const $m = ua.filter((e) => e.workspacePreview !== !1).flatMap((e) => e.previewExtensions || [e.extension]), Rm = ua.filter((e) => e.workspacePreview !== !1).flatMap((e) => e.mimeTypes || []);
ua.filter((e) => !e.companionOnly).map((e) => e.extension);
function Pm(e, t) {
  const n = "__ugsciVisualizationFrontendRegistered", r = window;
  if (r[n]) return;
  r[n] = !0, e.ugsci = {
    ...e.ugsci,
    visualization: { version: 1, mount: Am }
  }, e.route.add("ugsci", {
    id: "ugsci.visualization",
    path: "/oilgas-visualization",
    component: Mm,
    meta: {
      domain: "workspace",
      title: "油气可视化",
      description: "地质气藏、井筒与地面管网的统一可视化工作台",
      scope: "agent",
      layout: "workbench",
      navigation: "rail"
    }
  }), e.menu.add("ugsci", {
    id: "ugsci.visualization",
    location: "primary.agentScoped",
    label: () => "油气可视化",
    icon: qo,
    route: "ugsci.visualization",
    order: 7,
    visible: () => !0
  });
  const a = e.workspace;
  if (a != null && a.registerRenderer)
    try {
      a.registerRenderer({
        id: "ugsci.visualization",
        name: "UGSci 油气可视化",
        component: zm,
        // Generic CSV belongs to the native table preview. Pipeline/network
        // CSV remains available through an explicit visualization import.
        extensions: $m,
        mimeTypes: Rm,
        priority: 200,
        description: "UGSci 油气三维网格、井、剖面和测井可视化"
      });
    } catch (i) {
      console.warn(
        "[ugsci] Visualization workspace renderer registration failed:",
        i
      );
    }
}
const Lm = /* @__PURE__ */ new Set([
  "launch_simulation",
  "check_simulation_status",
  "wait_for_simulation",
  "read_simulation_results",
  "analyze_simulation"
]), Om = /* @__PURE__ */ new Set([
  "plugin_call_output",
  "function_call_output",
  "tool_call_output",
  "mcp_call_output",
  "component_call_output",
  "tool_result"
]);
function Nm(e) {
  const t = /* @__PURE__ */ new Map(), n = (a, i = 0) => {
    if (!(i > 16 || a == null)) {
      if (typeof a == "string") {
        if (a.length > 2e5) return;
        try {
          n(JSON.parse(a), i + 1);
        } catch {
          for (const s of a.matchAll(
            /<ugsci-simulation-ref>([\s\S]{1,4096}?)<\/ugsci-simulation-ref>/g
          ))
            try {
              n(JSON.parse(s[1]), i + 1);
            } catch {
            }
        }
      } else if (Array.isArray(a))
        a.forEach((s) => n(s, i + 1));
      else if (typeof a == "object")
        if (a.kind === "ugsci_simulation" && a.schema_version === 1 && typeof a.run_id == "string" && /^[\w:.-]{1,160}$/.test(a.run_id))
          t.set(a.run_id, {
            kind: "ugsci_simulation",
            run_id: a.run_id,
            simulator: typeof a.simulator == "string" ? a.simulator : void 0,
            agent_id: typeof a.agent_id == "string" ? a.agent_id : void 0,
            session_id: typeof a.session_id == "string" ? a.session_id : void 0
          });
        else
          for (const s of [
            "text",
            "output",
            "content",
            "result",
            "data",
            "metadata"
          ])
            n(a[s], i + 1);
    }
  }, r = (a, i = 0) => {
    var s;
    if (!(!a || typeof a != "object" || i > 16)) {
      if (Array.isArray(a)) {
        a.forEach((l) => r(l, i + 1));
        return;
      }
      if (!(a.role === "user" || a.role === "system")) {
        if (Om.has(a.type)) {
          const l = Array.isArray(a.content) ? a.content : [];
          [
            (s = a.data) == null ? void 0 : s.name,
            ...l.map((d) => {
              var c;
              return (c = d == null ? void 0 : d.data) == null ? void 0 : c.name;
            }),
            a.name
          ].some((d) => Lm.has(d)) && n(a);
          return;
        }
        for (const l of ["output", "content", "data"])
          r(a[l], i + 1);
      }
    }
  };
  return r(e), [...t.values()];
}
function Bm({ reference: e }) {
  var k, I, $, _, B, j;
  const t = O(), n = t.React, { Button: r } = t.antd, [a, i] = n.useState(!1), [s, l] = n.useState(!1), o = n.useId(), d = `${o}-details`, c = `${o}-results`, [, m] = n.useState(0), u = (k = t.useNavigate) == null ? void 0 : k.call(t), p = (($ = (I = t.useSelectedAgent) == null ? void 0 : I.call(t)) == null ? void 0 : $.id) || ((_ = t.getSelectedAgentId) == null ? void 0 : _.call(t)) || "default", y = ((B = t.getCurrentSessionId) == null ? void 0 : B.call(t)) || "", g = e.agent_id || p, b = p === g, x = `数模任务 · ${e.simulator || "模拟计算"}`, f = {
    borderRadius: "var(--app-radius, 10px)",
    minHeight: 34,
    height: "auto",
    padding: "6px 14px",
    fontSize: "var(--app-font-secondary, 13px)",
    lineHeight: 1.5,
    whiteSpace: "normal"
  };
  n.useEffect(() => {
    const E = () => m((T) => T + 1);
    return window.addEventListener("qwenpaw:simulation-monitor-ready", E), () => window.removeEventListener("qwenpaw:simulation-monitor-ready", E);
  }, []);
  const w = window.QwenPaw, h = (j = w == null ? void 0 : w.runCenter) == null ? void 0 : j.SimulationMonitor, v = () => window.dispatchEvent(
    new CustomEvent("qwenpaw:open-simulation-workbench", {
      detail: { runId: e.run_id, agentId: g, sessionId: y }
    })
  );
  return n.createElement(
    "section",
    {
      "aria-label": x,
      style: {
        boxSizing: "border-box",
        width: "100%",
        maxWidth: 640,
        minWidth: 0,
        padding: "var(--app-space-4, 16px)",
        margin: "12px 0",
        border: "1px solid var(--app-border-subtle, #e2e8f0)",
        borderRadius: "var(--app-radius-card, 16px)",
        background: "var(--app-surface, #fff)",
        color: "var(--app-text, #1e293b)"
      }
    },
    n.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8
        }
      },
      n.createElement(
        "strong",
        {
          style: {
            fontSize: "var(--app-font-body, 14px)",
            lineHeight: 1.5,
            overflowWrap: "anywhere"
          }
        },
        x
      ),
      n.createElement(
        r,
        {
          type: "text",
          size: "small",
          "aria-expanded": s,
          "aria-controls": d,
          onClick: () => l((E) => !E),
          style: {
            fontSize: "var(--app-font-caption, 12px)",
            color: "var(--app-text-secondary, #64748b)",
            borderRadius: "var(--app-radius, 10px)"
          }
        },
        s ? "收起详情" : "任务详情"
      )
    ),
    n.createElement(
      "p",
      {
        style: {
          fontSize: "var(--app-font-secondary, 13px)",
          lineHeight: 1.6,
          color: "var(--app-text-secondary, #64748b)",
          margin: "6px 0 14px"
        }
      },
      "查看计算结果，或在工作区持续监测。"
    ),
    !b && n.createElement(
      "p",
      {
        style: {
          fontSize: "var(--app-font-secondary, 13px)",
          lineHeight: 1.6,
          margin: "0 0 12px",
          color: "var(--app-text-secondary, #64748b)"
        }
      },
      "请切换到该任务所属智能体后查看结果。"
    ),
    n.createElement(
      "div",
      { style: { display: "flex", flexWrap: "wrap", gap: 8 } },
      n.createElement(
        r,
        {
          type: "primary",
          style: f,
          disabled: !b,
          "aria-expanded": a,
          "aria-controls": c,
          onClick: () => i((E) => !E)
        },
        a ? "收起结果" : "查看结果"
      ),
      n.createElement(
        r,
        { style: f, disabled: !b, onClick: v },
        "在侧栏监测"
      ),
      u && n.createElement(
        r,
        {
          type: "text",
          style: f,
          disabled: !b,
          onClick: () => u(
            `/run-center?run_id=${encodeURIComponent(e.run_id)}`
          )
        },
        "打开运行中心"
      )
    ),
    a && b && n.createElement(
      "div",
      {
        id: c,
        style: {
          minWidth: 0,
          marginTop: 16,
          paddingTop: 16,
          borderTop: "1px solid var(--app-border-subtle, #e2e8f0)"
        }
      },
      h ? n.createElement(h, {
        runId: e.run_id,
        compact: !0,
        scope: { agentId: g, chatId: y }
      }) : n.createElement(
        "p",
        { role: "status" },
        "运行中心监测组件尚未加载，请启用运行中心插件。"
      )
    ),
    s && n.createElement(
      "dl",
      {
        id: d,
        "aria-label": "任务详情",
        style: {
          display: "grid",
          gridTemplateColumns: "max-content minmax(0, 1fr)",
          gap: "8px 12px",
          margin: "14px 0 0",
          padding: 12,
          borderRadius: "var(--app-radius, 10px)",
          background: "var(--app-fill-subtle, #f8fafc)",
          fontSize: "var(--app-font-caption, 12px)",
          lineHeight: 1.6
        }
      },
      ...[
        ["任务 ID", e.run_id],
        ["所属智能体", g],
        ["来源会话", e.session_id || y]
      ].filter(([, E]) => E).flatMap(([E, T]) => [
        n.createElement(
          "dt",
          {
            key: `${E}-label`,
            style: { color: "var(--app-text-secondary, #64748b)" }
          },
          E
        ),
        n.createElement(
          "dd",
          {
            key: E,
            style: {
              margin: 0,
              minWidth: 0,
              overflowWrap: "anywhere",
              fontFamily: "ui-monospace, SFMono-Regular, monospace"
            }
          },
          T
        )
      ])
    )
  );
}
function jm({ data: e }) {
  const t = O().React;
  return t.createElement(
    t.Fragment,
    null,
    ...Nm(e.output).map(
      (n) => t.createElement(Bm, { key: n.run_id, reference: n })
    )
  );
}
function Hm(e, t) {
  var r, a, i, s;
  (r = e.ugsciSimulationDispose) == null || r.call(e);
  const n = (s = (i = (a = e.chat) == null ? void 0 : a.response) == null ? void 0 : i.append) == null ? void 0 : s.call(
    i,
    "ugsci",
    ({ data: l }) => t.createElement(jm, { data: l }),
    { id: "ugsci.simulation.response-append", order: 60 }
  );
  e.ugsciSimulationDispose = () => {
    var l;
    return (l = n == null ? void 0 : n.dispose) == null ? void 0 : l.call(n);
  };
}
const cn = "/ugsci/storage-dynamics", Ni = (e) => e === "injection" ? "注气" : "采气", De = (e) => e == null ? "缺测" : e.toLocaleString("zh-CN", { maximumFractionDigits: 2 }), Um = {
  xls_row_limit: "疑似 XLS 导出截断",
  invalid_range: "数值超出合法范围",
  invalid_number: "无法识别数值",
  invalid_identity: "日期或库井标识无效",
  duplicate_identical: "相同重复已去重",
  duplicate_conflict: "重复冲突已排除"
}, Dm = {
  gas: "日气量",
  hours: "生产小时",
  pressure: "井口油压",
  casing: "套压",
  water: "日产水量",
  vent: "放空量"
};
function qm({ rows: e }) {
  const t = O().React, n = [...new Set(e.map((o) => o.month))].sort(), r = n.map((o) => {
    const d = e.filter((m) => m.month === o), c = (m) => {
      const u = d.map((p) => p[m]).filter((p) => p != null);
      return u.length ? u.reduce((p, y) => p + y, 0) : null;
    };
    return {
      month: o,
      injection: c("injection"),
      withdrawal: c("withdrawal")
    };
  }), a = Math.max(
    1,
    ...r.flatMap((o) => [o.injection || 0, o.withdrawal || 0])
  ), i = (o) => 65 + o * 635 / Math.max(1, n.length - 1), s = (o) => 245 - o / a * 200, l = (o) => {
    let d = !1;
    return r.map((c, m) => {
      if (c[o] == null)
        return d = !1, "";
      const u = `${d ? "L" : "M"}${i(m)},${s(c[o])}`;
      return d = !0, u;
    }).join(" ");
  };
  return /* @__PURE__ */ t.createElement("div", { style: { overflowX: "auto" } }, /* @__PURE__ */ t.createElement("div", { style: { display: "flex", gap: 24, marginBottom: 8 } }, /* @__PURE__ */ t.createElement("span", { style: { color: "#1677ff" } }, "● 注气月量"), /* @__PURE__ */ t.createElement("span", { style: { color: "#e8684a" } }, "● 采气月量"), /* @__PURE__ */ t.createElement("span", null, "单位：万m³ / 月 · 空值断线")), /* @__PURE__ */ t.createElement(
    "svg",
    {
      viewBox: "0 0 750 290",
      role: "img",
      "aria-label": "注采气月度计量量趋势",
      style: { width: "100%", minWidth: 550, maxHeight: 350 }
    },
    [0, 0.25, 0.5, 0.75, 1].map((o) => /* @__PURE__ */ t.createElement("g", { key: o }, /* @__PURE__ */ t.createElement(
      "line",
      {
        x1: "65",
        x2: "700",
        y1: s(o * a),
        y2: s(o * a),
        stroke: "currentColor",
        opacity: ".12"
      }
    ), /* @__PURE__ */ t.createElement(
      "text",
      {
        x: "57",
        y: s(o * a) + 4,
        textAnchor: "end",
        fill: "currentColor",
        fontSize: "12"
      },
      De(o * a)
    ))),
    /* @__PURE__ */ t.createElement(
      "path",
      {
        d: l("injection"),
        stroke: "#1677ff",
        strokeWidth: "2.5",
        fill: "none"
      }
    ),
    /* @__PURE__ */ t.createElement(
      "path",
      {
        d: l("withdrawal"),
        stroke: "#e8684a",
        strokeWidth: "2.5",
        fill: "none"
      }
    ),
    r.map((o, d) => /* @__PURE__ */ t.createElement("g", { key: o.month }, d % Math.max(1, Math.ceil(n.length / 8)) === 0 && /* @__PURE__ */ t.createElement(
      "text",
      {
        x: i(d),
        y: "274",
        textAnchor: "middle",
        fill: "currentColor",
        fontSize: "12"
      },
      o.month
    ), /* @__PURE__ */ t.createElement("rect", { x: i(d) - 3, y: "40", width: "6", height: "205", fill: "transparent" }, /* @__PURE__ */ t.createElement("title", null, o.month, " 注气 ", De(o.injection), " / 采气 ", De(o.withdrawal), " ", "万m³"))))
  ));
}
function Fm() {
  const e = O(), t = e.React, {
    Card: n,
    Select: r,
    Input: a,
    Button: i,
    Space: s,
    Alert: l,
    Table: o,
    Tabs: d,
    Statistic: c,
    Spin: m,
    DatePicker: u,
    InputNumber: p,
    Typography: y
  } = e.antd, [g, b] = t.useState([]), [x, f] = t.useState(""), [w, h] = t.useState(""), [v, k] = t.useState(""), [I, $] = t.useState(""), [_, B] = t.useState(""), [j, E] = t.useState(""), [T, L] = t.useState(4), [V, M] = t.useState(30), [C, A] = t.useState(null), [z, P] = t.useState(null), [q, U] = t.useState(""), [N, Q] = t.useState(""), D = t.useRef(!0), X = async (H) => {
    var Ee;
    const me = await ye(`${cn}/datasets`, {
      bypassCache: !0
    });
    if (!D.current) return;
    const _e = me.datasets.sort(
      (oe, Ce) => Ce.created_at.localeCompare(oe.created_at)
    );
    b(_e), f(H || ((Ee = _e[0]) == null ? void 0 : Ee.id) || "");
  };
  t.useEffect(() => (D.current = !0, X().catch((H) => {
    D.current && Q(String(H.message || H));
  }), () => {
    D.current = !1;
  }), []);
  const Y = () => ({
    dataset_id: x,
    facility: v,
    well: I,
    start: _,
    end: j,
    cycle_start_month: T,
    drop_threshold_pct: V
  }), re = async () => {
    Q(""), U("读取并审计数据…");
    try {
      const H = await ye(`${cn}/imports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input_path: w })
      });
      for (; D.current; ) {
        await new Promise((_e) => setTimeout(_e, 1200));
        const me = await ye(`${cn}/imports/${H.id}`, {
          bypassCache: !0
        });
        if (me.status === "failed") throw new Error(me.error);
        if (me.status === "completed") {
          await X(me.dataset.id), A(null), k(""), $("");
          break;
        }
      }
    } catch (H) {
      D.current && Q(H.message || String(H));
    } finally {
      D.current && U("");
    }
  }, se = async () => {
    Q(""), U("分析注采动态…");
    const H = Y();
    try {
      const me = await ye(`${cn}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(H)
      });
      D.current && (A(me), P(H));
    } catch (me) {
      D.current && Q(me.message || String(me));
    } finally {
      D.current && U("");
    }
  }, K = async () => {
    if (z) {
      U("生成报告…"), Q("");
      try {
        const H = await gt(`${cn}/export`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(z)
        });
        if (!H.ok) throw new Error(await H.text());
        const me = URL.createObjectURL(await H.blob()), _e = document.createElement("a");
        _e.href = me, _e.download = "储气库生产动态分析报告.md", _e.click(), setTimeout(() => URL.revokeObjectURL(me), 1e3);
      } catch (H) {
        Q(H.message || String(H));
      } finally {
        D.current && U("");
      }
    }
  }, pe = g.find((H) => H.id === x), fe = (H, me, _e) => /* @__PURE__ */ t.createElement(
    o,
    {
      size: "small",
      dataSource: H,
      columns: me,
      rowKey: _e,
      pagination: { pageSize: 12, showSizeChanger: !0 },
      scroll: { x: "max-content" }
    }
  ), F = (H, me, _e) => ({ title: H, dataIndex: me, render: _e });
  return /* @__PURE__ */ t.createElement("div", { style: { padding: 24, maxWidth: 1600, margin: "0 auto" } }, /* @__PURE__ */ t.createElement(y.Title, { level: 2, style: { marginTop: 0 } }, "储气库生产动态分析"), /* @__PURE__ */ t.createElement(y.Paragraph, { type: "secondary" }, "从注采日记录到库井动态、运行阶段与复核线索。保留计量口径，每个异常可追溯到原表。"), /* @__PURE__ */ t.createElement(n, { title: "数据与分析范围", style: { marginBottom: 18 } }, /* @__PURE__ */ t.createElement(s.Compact, { style: { width: "100%", marginBottom: 16 } }, /* @__PURE__ */ t.createElement(
    a,
    {
      "aria-label": "注采数据路径",
      value: w,
      onChange: (H) => h(H.target.value),
      placeholder: "本地 XLS / XLSX / UTF-8 CSV 文件或目录的绝对路径",
      disabled: !!q
    }
  ), /* @__PURE__ */ t.createElement(i, { onClick: re, disabled: !w.trim() || !!q }, "导入并检查")), /* @__PURE__ */ t.createElement(s, { wrap: !0, style: { marginBottom: 12 } }, /* @__PURE__ */ t.createElement(
    r,
    {
      "aria-label": "数据集",
      style: { minWidth: 260 },
      placeholder: "选择数据集",
      value: x || void 0,
      disabled: !!q,
      onChange: (H) => {
        f(H), k(""), $(""), A(null);
      },
      options: g.map((H) => ({
        label: `${H.name} · ${De(H.records)} 条`,
        value: H.id
      }))
    }
  ), /* @__PURE__ */ t.createElement(
    r,
    {
      "aria-label": "储气库",
      value: v,
      style: { minWidth: 145 },
      disabled: !!q,
      onChange: (H) => {
        k(H), $("");
      },
      options: [
        { label: "全部储气库", value: "" },
        ...((pe == null ? void 0 : pe.facilities) || []).map((H) => ({
          label: H.facility,
          value: H.facility
        }))
      ]
    }
  ), /* @__PURE__ */ t.createElement(
    a,
    {
      "aria-label": "井号",
      value: I,
      onChange: (H) => $(H.target.value),
      placeholder: "原始井号（可选）",
      style: { width: 150 },
      disabled: !!q
    }
  ), /* @__PURE__ */ t.createElement(
    a,
    {
      "aria-label": "起始日期",
      type: "date",
      value: _,
      onChange: (H) => B(H.target.value),
      disabled: !!q,
      style: { width: 155 }
    }
  ), /* @__PURE__ */ t.createElement("span", null, "至"), /* @__PURE__ */ t.createElement(
    a,
    {
      "aria-label": "截止日期",
      type: "date",
      value: j,
      onChange: (H) => E(H.target.value),
      disabled: !!q,
      style: { width: 155 }
    }
  )), /* @__PURE__ */ t.createElement(s, { wrap: !0 }, /* @__PURE__ */ t.createElement("span", null, "气年度起始月"), /* @__PURE__ */ t.createElement(
    p,
    {
      "aria-label": "气年度起始月份",
      min: 1,
      max: 12,
      value: T,
      disabled: !!q,
      onChange: (H) => L(H || 4)
    }
  ), /* @__PURE__ */ t.createElement("span", null, "折算量下降筛查阈值（%）"), /* @__PURE__ */ t.createElement(
    p,
    {
      "aria-label": "下降筛查阈值",
      min: 1,
      max: 100,
      value: V,
      disabled: !!q,
      onChange: (H) => M(H || 30)
    }
  ), /* @__PURE__ */ t.createElement(i, { type: "primary", onClick: se, disabled: !x || !!q }, "分析动态"), /* @__PURE__ */ t.createElement(i, { onClick: K, disabled: !C || !!q }, "下载分析报告"))), N && /* @__PURE__ */ t.createElement(
    l,
    {
      type: "error",
      showIcon: !0,
      message: N,
      style: { marginBottom: 16 }
    }
  ), q && /* @__PURE__ */ t.createElement("div", { role: "status", style: { padding: 16 } }, /* @__PURE__ */ t.createElement(m, { size: "small" }), " ", q), !C && !q && /* @__PURE__ */ t.createElement(n, null, /* @__PURE__ */ t.createElement(y.Paragraph, null, "选择已导入数据集并点击“分析动态”。也可以在专家中心创建“储气库生产动态分析师”，通过对话调用相同的分析工具。"), /* @__PURE__ */ t.createElement(
    l,
    {
      type: "info",
      showIcon: !0,
      message: "源文件只读；空值不补零，井口油压不替代地层压力。"
    }
  )), C && /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement(
    l,
    {
      type: "info",
      showIcon: !0,
      message: `分析截至数据日期 ${C.summary.as_of} · ${C.filters.facility || "全部库"} / ${C.filters.well || "全部井"} · ${C.summary.start} 起 · 气年度 ${C.parameters.cycle_start_month} 月起 · 筛查阈值 ${C.parameters.drop_threshold_pct}%`,
      style: { marginBottom: 16 }
    }
  ), /* @__PURE__ */ t.createElement(
    "div",
    {
      style: {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
        gap: 14,
        marginBottom: 18
      }
    },
    [
      [
        "储气库 / 原始井号",
        `${C.summary.facilities} / ${C.summary.wells}`,
        ""
      ],
      ["已记录累计注气", De(C.summary.injection), "万m³"],
      ["已记录累计采气", De(C.summary.withdrawal), "万m³"],
      ["气量缺测日记录", De(C.summary.missing_gas), "条"],
      ["筛查线索", De(C.summary.anomaly_count), "项"]
    ].map(([H, me, _e]) => /* @__PURE__ */ t.createElement(n, { key: H, size: "small" }, /* @__PURE__ */ t.createElement(c, { title: H, value: me, suffix: _e })))
  ), /* @__PURE__ */ t.createElement(n, { title: "注采月度动态", style: { marginBottom: 18 } }, /* @__PURE__ */ t.createElement(qm, { rows: C.monthly }), /* @__PURE__ */ t.createElement(y.Text, { type: "secondary" }, "未记录的一侧保持缺测。累计注采差额需要完整历史与期初库存才能参与库存核算。")), /* @__PURE__ */ t.createElement(n, null, /* @__PURE__ */ t.createElement(
    d,
    {
      items: [
        {
          key: "coverage",
          label: "数据覆盖与质量",
          children: /* @__PURE__ */ t.createElement(t.Fragment, null, fe(
            C.coverage,
            [
              F("储气库", "facility"),
              F("方向", "mode", Ni),
              F("起始日期", "start"),
              F("截止日期", "end"),
              F("记录数", "records", De),
              F("气量缺测", "missing_gas", De),
              F("计量量 / 万m³", "observed_volume", De)
            ],
            (H) => `${H.facility}-${H.mode}`
          ), /* @__PURE__ */ t.createElement(
            l,
            {
              type: "warning",
              showIcon: !0,
              message: "分析口径与数据限制",
              description: /* @__PURE__ */ t.createElement("ul", null, C.warnings.map((H, me) => /* @__PURE__ */ t.createElement("li", { key: me }, H)))
            }
          ), /* @__PURE__ */ t.createElement(y.Paragraph, { style: { marginTop: 12 } }, "整个数据集导入检查：", Object.entries(C.quality.import_counts).map(([H, me]) => `${Um[H] || H} ${me} 项`).join("；") || "未发现已配置检查项中的问题", "。下方最多显示 100 条原表问题样例。"), fe(
            C.quality.examples,
            [
              F("问题", "message"),
              F(
                "字段",
                "field",
                (H) => Dm[H] || H || "—"
              ),
              F("文件", "file"),
              F("表", "sheet"),
              F("原行号", "row")
            ],
            (H) => `${H.file}-${H.sheet}-${H.row}-${H.code}-${H.field}`
          ))
        },
        {
          key: "cycles",
          label: "气年度与阶段",
          children: /* @__PURE__ */ t.createElement(t.Fragment, null, fe(
            C.cycles,
            [
              F("储气库", "facility"),
              F("气年度", "gas_year"),
              F("注气 / 万m³", "injection", De),
              F("采气 / 万m³", "withdrawal", De),
              F("净计量变化 / 万m³", "net_metered_change", De),
              F(
                "水气质量比 / t/万m³",
                "water_gas_mass_ratio",
                De
              ),
              F("覆盖状态", "completeness")
            ],
            (H) => `${H.facility}-${H.gas_year}`
          ), /* @__PURE__ */ t.createElement(y.Title, { level: 5 }, "近期运行阶段（按实测记录）"), fe(
            C.phases_recent,
            [
              F("库", "facility"),
              F(
                "状态",
                "state",
                (H) => ({
                  injection: "注气",
                  withdrawal: "采气",
                  mixed: "混合",
                  zero_observed: "已观测零气量",
                  unknown: "气量未知"
                })[H] || H
              ),
              F("起始", "start"),
              F("截止", "end"),
              F("连续观测日", "observed_days")
            ],
            (H) => `${H.facility}-${H.start}`
          ))
        },
        {
          key: "wells",
          label: "井动态与短期基线",
          children: /* @__PURE__ */ t.createElement(t.Fragment, null, fe(
            C.wells,
            [
              F("库", "facility"),
              F("井号", "well"),
              F("方向", "mode", Ni),
              F("运行日", "active_days", De),
              F("累计计量 / 万m³", "observed_volume", De),
              F("最近运行日期", "last_active_date"),
              F("折算量变化 / %", "rate_change_pct", De),
              F("井口油压变化 / %", "pressure_change_pct", De),
              F(
                "条件性日量基线 / 万m³",
                "forecast",
                (H) => De(H == null ? void 0 : H.daily_volume)
              ),
              F(
                "滚动回测 MAE / 万m³",
                "forecast",
                (H) => De(H == null ? void 0 : H.backtest_mae)
              ),
              F("基线状态", "forecast_reason")
            ],
            (H) => `${H.facility}-${H.well}-${H.mode}`
          ), /* @__PURE__ */ t.createElement(y.Text, { type: "secondary" }, "短期基线仅限保持工况的 7 日分析；停井、缺测与日期断档会断开阶段。回测仅使用预测时点之前的记录。"))
        },
        {
          key: "anomalies",
          label: "复核线索",
          children: /* @__PURE__ */ t.createElement(t.Fragment, null, /* @__PURE__ */ t.createElement(y.Paragraph, null, "共 ", De(C.summary.anomaly_count), " ", "项筛查线索，显示最近 100 项。线索需要结合现场调度与工程资料复核。"), fe(
            C.anomalies,
            [
              F("日期", "day"),
              F("库", "facility"),
              F("井号", "well"),
              F("线索", "message"),
              F("变化 / %", "rate_change_pct", De),
              F(
                "原表位置",
                "source",
                (H) => `${H.file} / ${H.sheet} / 第 ${H.row} 行`
              )
            ],
            (H) => `${H.facility}-${H.well}-${H.day}-${H.code}`
          ))
        }
      ]
    }
  ))));
}
function Vm() {
  var l, o, d, c;
  const e = window.QwenPaw;
  if (!(e != null && e.menu) || !(e != null && e.route)) {
    console.warn(
      "[ugsci] QwenPaw.menu/route API not available — plugin disabled"
    );
    return;
  }
  const t = O().React, n = "ugsci";
  Hm(e, t);
  function r() {
    return O().React.createElement(zd, { embedded: !0 });
  }
  function a() {
    return O().React.useEffect(() => {
      window.history.replaceState({}, "", "/market?tab=ugsci"), window.dispatchEvent(new PopStateEvent("popstate"));
    }, []), null;
  }
  (o = (l = e.chat) == null ? void 0 : l.rightHeader) != null && o.add ? (e.chat.rightHeader.add(
    n,
    t.createElement($d),
    {
      id: "ugsci.welcome-injector",
      order: -1
      // render before other right-header items (invisible anyway)
    }
  ), console.info("[ugsci] WelcomePromptsInjector registered via rightHeader")) : console.warn(
    "[ugsci] QP.chat.rightHeader.add not available — agent-specific welcome prompts disabled"
  );
  const s = (O().antdIcons || {}).ToolOutlined;
  e.route.add(n, {
    id: "ugsci.storage-dynamics",
    path: "/ugsci-storage-dynamics",
    component: Fm
  }), e.menu.add(n, {
    id: "ugsci.storage-dynamics",
    location: "primary.agentScoped",
    label: () => "储气库动态",
    icon: Fo,
    route: "ugsci.storage-dynamics",
    order: 7
  }), e.route.add(n, {
    id: "ugsci.experts",
    path: "/ugsci-experts",
    component: Mc
  }), e.menu.add(n, {
    id: "ugsci.experts",
    location: "primary.agentScoped",
    label: () => "专家·协作",
    icon: Vo,
    route: "ugsci.experts",
    order: 5
  }), e.route.add(n, {
    id: "ugsci.settings",
    path: "/ugsci-settings",
    component: Sm
  }), e.route.add(n, {
    id: "ugsci.genui-settings",
    path: "/ugsci-genui-settings",
    component: km
  }), e.route.add(n, {
    id: "ugsci.tools-skills",
    path: "/ugsci-tools-skills",
    component: Es
  }), e.menu.add(n, {
    id: "ugsci.tools-skills",
    location: "primary.agentScoped",
    label: () => "工具·技能",
    icon: s ? t.createElement(s, { style: { fontSize: 16 } }) : void 0,
    route: "ugsci.tools-skills",
    order: 6
  }), e.route.add(n, {
    id: "ugsci.capabilities",
    path: "/ugsci-capabilities",
    component: nd
  }), e.route.add(n, {
    id: "ugsci.skills-center",
    path: "/ugsci-skills",
    component: rd
  }), e.route.add(n, {
    id: "ugsci.market",
    path: "/ugsci-market",
    component: a
  }), (d = e.marketplace) == null || d.add(n, {
    id: "ugsci",
    label: "UGSci",
    component: r,
    order: 30
  }), (c = e.sidebar) != null && c.registerSimpleModeItems ? (e.sidebar.registerSimpleModeItems([
    "ugsci.experts",
    "ugsci.tools-skills",
    "ugsci.storage-dynamics"
  ]), console.info(
    "[ugsci] Registered 3 entries for legacy simple-mode compatibility"
  )) : console.warn(
    "[ugsci] window.QwenPaw.sidebar.registerSimpleModeItems not available — items will not appear in simple mode"
  );
  try {
    const u = e.menu.snapshot("primary.agentScoped").find((p) => p.id === "oilgas-vis.page");
    u && e.menu.replace(n, "oilgas-vis.page", {
      ...u,
      visible: () => !1
    });
  } catch {
  }
  Em(e, t), Pm(e), console.info(
    "[ugsci] Plugin registered: unified Tools & Skills center + compatibility routes, host-managed navigation"
  );
}
function Dr() {
  try {
    Vm();
  } catch (e) {
    console.error("[ugsci] Failed to build plugin:", e), setTimeout(Dr, 500);
  }
}
var Vi;
if ((Vi = window.QwenPaw) != null && Vi.host)
  Dr();
else {
  const e = setInterval(() => {
    var t;
    (t = window.QwenPaw) != null && t.host && (clearInterval(e), Dr());
  }, 200);
  setTimeout(() => clearInterval(e), 1e4);
}
function Gm(e, t) {
  if (e.match(/^[a-z]+:\/\//i))
    return e;
  if (e.match(/^\/\//))
    return window.location.protocol + e;
  if (e.match(/^[a-z]+:/i))
    return e;
  const n = document.implementation.createHTMLDocument(), r = n.createElement("base"), a = n.createElement("a");
  return n.head.appendChild(r), n.body.appendChild(a), t && (r.href = t), a.href = e, a.href;
}
const Wm = /* @__PURE__ */ (() => {
  let e = 0;
  const t = () => (
    // eslint-disable-next-line no-bitwise
    `0000${(Math.random() * 36 ** 4 << 0).toString(36)}`.slice(-4)
  );
  return () => (e += 1, `u${t()}${e}`);
})();
function _t(e) {
  const t = [];
  for (let n = 0, r = e.length; n < r; n++)
    t.push(e[n]);
  return t;
}
let Ht = null;
function no(e = {}) {
  return Ht || (e.includeStyleProperties ? (Ht = e.includeStyleProperties, Ht) : (Ht = _t(window.getComputedStyle(document.documentElement)), Ht));
}
function Wn(e, t) {
  const r = (e.ownerDocument.defaultView || window).getComputedStyle(e).getPropertyValue(t);
  return r ? parseFloat(r.replace("px", "")) : 0;
}
function Zm(e) {
  const t = Wn(e, "border-left-width"), n = Wn(e, "border-right-width");
  return e.clientWidth + t + n;
}
function Jm(e) {
  const t = Wn(e, "border-top-width"), n = Wn(e, "border-bottom-width");
  return e.clientHeight + t + n;
}
function ro(e, t = {}) {
  const n = t.width || Zm(e), r = t.height || Jm(e);
  return { width: n, height: r };
}
function Qm() {
  let e, t;
  try {
    t = process;
  } catch {
  }
  const n = t && t.env ? t.env.devicePixelRatio : null;
  return n && (e = parseInt(n, 10), Number.isNaN(e) && (e = 1)), e || window.devicePixelRatio || 1;
}
const nt = 16384;
function Km(e) {
  (e.width > nt || e.height > nt) && (e.width > nt && e.height > nt ? e.width > e.height ? (e.height *= nt / e.width, e.width = nt) : (e.width *= nt / e.height, e.height = nt) : e.width > nt ? (e.height *= nt / e.width, e.width = nt) : (e.width *= nt / e.height, e.height = nt));
}
function Zn(e) {
  return new Promise((t, n) => {
    const r = new Image();
    r.onload = () => {
      r.decode().then(() => {
        requestAnimationFrame(() => t(r));
      });
    }, r.onerror = n, r.crossOrigin = "anonymous", r.decoding = "async", r.src = e;
  });
}
async function Xm(e) {
  return Promise.resolve().then(() => new XMLSerializer().serializeToString(e)).then(encodeURIComponent).then((t) => `data:image/svg+xml;charset=utf-8,${t}`);
}
async function Ym(e, t, n) {
  const r = "http://www.w3.org/2000/svg", a = document.createElementNS(r, "svg"), i = document.createElementNS(r, "foreignObject");
  return a.setAttribute("width", `${t}`), a.setAttribute("height", `${n}`), a.setAttribute("viewBox", `0 0 ${t} ${n}`), i.setAttribute("width", "100%"), i.setAttribute("height", "100%"), i.setAttribute("x", "0"), i.setAttribute("y", "0"), i.setAttribute("externalResourcesRequired", "true"), a.appendChild(i), i.appendChild(e), Xm(a);
}
const tt = (e, t) => {
  if (e instanceof t)
    return !0;
  const n = Object.getPrototypeOf(e);
  return n === null ? !1 : n.constructor.name === t.name || tt(n, t);
};
function ep(e) {
  const t = e.getPropertyValue("content");
  return `${e.cssText} content: '${t.replace(/'|"/g, "")}';`;
}
function tp(e, t) {
  return no(t).map((n) => {
    const r = e.getPropertyValue(n), a = e.getPropertyPriority(n);
    return `${n}: ${r}${a ? " !important" : ""};`;
  }).join(" ");
}
function np(e, t, n, r) {
  const a = `.${e}:${t}`, i = n.cssText ? ep(n) : tp(n, r);
  return document.createTextNode(`${a}{${i}}`);
}
function Bi(e, t, n, r) {
  const a = window.getComputedStyle(e, n), i = a.getPropertyValue("content");
  if (i === "" || i === "none")
    return;
  const s = Wm();
  try {
    t.className = `${t.className} ${s}`;
  } catch {
    return;
  }
  const l = document.createElement("style");
  l.appendChild(np(s, n, a, r)), t.appendChild(l);
}
function rp(e, t, n) {
  Bi(e, t, ":before", n), Bi(e, t, ":after", n);
}
const ji = "application/font-woff", Hi = "image/jpeg", ap = {
  woff: ji,
  woff2: ji,
  ttf: "application/font-truetype",
  eot: "application/vnd.ms-fontobject",
  png: "image/png",
  jpg: Hi,
  jpeg: Hi,
  gif: "image/gif",
  tiff: "image/tiff",
  svg: "image/svg+xml",
  webp: "image/webp"
};
function ip(e) {
  const t = /\.([^./]*?)$/g.exec(e);
  return t ? t[1] : "";
}
function ma(e) {
  const t = ip(e).toLowerCase();
  return ap[t] || "";
}
function sp(e) {
  return e.split(/,/)[1];
}
function qr(e) {
  return e.search(/^(data:)/) !== -1;
}
function op(e, t) {
  return `data:${t};base64,${e}`;
}
async function ao(e, t, n) {
  const r = await fetch(e, t);
  if (r.status === 404)
    throw new Error(`Resource "${r.url}" not found`);
  const a = await r.blob();
  return new Promise((i, s) => {
    const l = new FileReader();
    l.onerror = s, l.onloadend = () => {
      try {
        i(n({ res: r, result: l.result }));
      } catch (o) {
        s(o);
      }
    }, l.readAsDataURL(a);
  });
}
const kr = {};
function lp(e, t, n) {
  let r = e.replace(/\?.*/, "");
  return n && (r = e), /ttf|otf|eot|woff2?/i.test(r) && (r = r.replace(/.*\//, "")), t ? `[${t}]${r}` : r;
}
async function pa(e, t, n) {
  const r = lp(e, t, n.includeQueryParams);
  if (kr[r] != null)
    return kr[r];
  n.cacheBust && (e += (/\?/.test(e) ? "&" : "?") + (/* @__PURE__ */ new Date()).getTime());
  let a;
  try {
    const i = await ao(e, n.fetchRequestInit, ({ res: s, result: l }) => (t || (t = s.headers.get("Content-Type") || ""), sp(l)));
    a = op(i, t);
  } catch (i) {
    a = n.imagePlaceholder || "";
    let s = `Failed to fetch resource: ${e}`;
    i && (s = typeof i == "string" ? i : i.message), s && console.warn(s);
  }
  return kr[r] = a, a;
}
async function cp(e) {
  const t = e.toDataURL();
  return t === "data:," ? e.cloneNode(!1) : Zn(t);
}
async function dp(e, t) {
  if (e.currentSrc) {
    const i = document.createElement("canvas"), s = i.getContext("2d");
    i.width = e.clientWidth, i.height = e.clientHeight, s == null || s.drawImage(e, 0, 0, i.width, i.height);
    const l = i.toDataURL();
    return Zn(l);
  }
  const n = e.poster, r = ma(n), a = await pa(n, r, t);
  return Zn(a);
}
async function up(e, t) {
  var n;
  try {
    if (!((n = e == null ? void 0 : e.contentDocument) === null || n === void 0) && n.body)
      return await ar(e.contentDocument.body, t, !0);
  } catch {
  }
  return e.cloneNode(!1);
}
async function mp(e, t) {
  return tt(e, HTMLCanvasElement) ? cp(e) : tt(e, HTMLVideoElement) ? dp(e, t) : tt(e, HTMLIFrameElement) ? up(e, t) : e.cloneNode(io(e));
}
const pp = (e) => e.tagName != null && e.tagName.toUpperCase() === "SLOT", io = (e) => e.tagName != null && e.tagName.toUpperCase() === "SVG";
async function gp(e, t, n) {
  var r, a;
  if (io(t))
    return t;
  let i = [];
  return pp(e) && e.assignedNodes ? i = _t(e.assignedNodes()) : tt(e, HTMLIFrameElement) && (!((r = e.contentDocument) === null || r === void 0) && r.body) ? i = _t(e.contentDocument.body.childNodes) : i = _t(((a = e.shadowRoot) !== null && a !== void 0 ? a : e).childNodes), i.length === 0 || tt(e, HTMLVideoElement) || await i.reduce((s, l) => s.then(() => ar(l, n)).then((o) => {
    o && t.appendChild(o);
  }), Promise.resolve()), t;
}
function fp(e, t, n) {
  const r = t.style;
  if (!r)
    return;
  const a = window.getComputedStyle(e);
  a.cssText ? (r.cssText = a.cssText, r.transformOrigin = a.transformOrigin) : no(n).forEach((i) => {
    let s = a.getPropertyValue(i);
    i === "font-size" && s.endsWith("px") && (s = `${Math.floor(parseFloat(s.substring(0, s.length - 2))) - 0.1}px`), tt(e, HTMLIFrameElement) && i === "display" && s === "inline" && (s = "block"), i === "d" && t.getAttribute("d") && (s = `path(${t.getAttribute("d")})`), r.setProperty(i, s, a.getPropertyPriority(i));
  });
}
function yp(e, t) {
  tt(e, HTMLTextAreaElement) && (t.innerHTML = e.value), tt(e, HTMLInputElement) && t.setAttribute("value", e.value);
}
function hp(e, t) {
  if (tt(e, HTMLSelectElement)) {
    const r = Array.from(t.children).find((a) => e.value === a.getAttribute("value"));
    r && r.setAttribute("selected", "");
  }
}
function bp(e, t, n) {
  return tt(t, Element) && (fp(e, t, n), rp(e, t, n), yp(e, t), hp(e, t)), t;
}
async function vp(e, t) {
  const n = e.querySelectorAll ? e.querySelectorAll("use") : [];
  if (n.length === 0)
    return e;
  const r = {};
  for (let i = 0; i < n.length; i++) {
    const l = n[i].getAttribute("xlink:href");
    if (l) {
      const o = e.querySelector(l), d = document.querySelector(l);
      !o && d && !r[l] && (r[l] = await ar(d, t, !0));
    }
  }
  const a = Object.values(r);
  if (a.length) {
    const i = "http://www.w3.org/1999/xhtml", s = document.createElementNS(i, "svg");
    s.setAttribute("xmlns", i), s.style.position = "absolute", s.style.width = "0", s.style.height = "0", s.style.overflow = "hidden", s.style.display = "none";
    const l = document.createElementNS(i, "defs");
    s.appendChild(l);
    for (let o = 0; o < a.length; o++)
      l.appendChild(a[o]);
    e.appendChild(s);
  }
  return e;
}
async function ar(e, t, n) {
  return !n && t.filter && !t.filter(e) ? null : Promise.resolve(e).then((r) => mp(r, t)).then((r) => gp(e, r, t)).then((r) => bp(e, r, t)).then((r) => vp(r, t));
}
const so = /url\((['"]?)([^'"]+?)\1\)/g, Ep = /url\([^)]+\)\s*format\((["']?)([^"']+)\1\)/g, wp = /src:\s*(?:url\([^)]+\)\s*format\([^)]+\)[,;]\s*)+/g;
function xp(e) {
  const t = e.replace(/([.*+?^${}()|\[\]\/\\])/g, "\\$1");
  return new RegExp(`(url\\(['"]?)(${t})(['"]?\\))`, "g");
}
function _p(e) {
  const t = [];
  return e.replace(so, (n, r, a) => (t.push(a), n)), t.filter((n) => !qr(n));
}
async function Sp(e, t, n, r, a) {
  try {
    const i = n ? Gm(t, n) : t, s = ma(t);
    let l;
    return a || (l = await pa(i, s, r)), e.replace(xp(t), `$1${l}$3`);
  } catch {
  }
  return e;
}
function kp(e, { preferredFontFormat: t }) {
  return t ? e.replace(wp, (n) => {
    for (; ; ) {
      const [r, , a] = Ep.exec(n) || [];
      if (!a)
        return "";
      if (a === t)
        return `src: ${r};`;
    }
  }) : e;
}
function oo(e) {
  return e.search(so) !== -1;
}
async function lo(e, t, n) {
  if (!oo(e))
    return e;
  const r = kp(e, n);
  return _p(r).reduce((i, s) => i.then((l) => Sp(l, s, t, n)), Promise.resolve(r));
}
async function Ut(e, t, n) {
  var r;
  const a = (r = t.style) === null || r === void 0 ? void 0 : r.getPropertyValue(e);
  if (a) {
    const i = await lo(a, null, n);
    return t.style.setProperty(e, i, t.style.getPropertyPriority(e)), !0;
  }
  return !1;
}
async function Cp(e, t) {
  await Ut("background", e, t) || await Ut("background-image", e, t), await Ut("mask", e, t) || await Ut("-webkit-mask", e, t) || await Ut("mask-image", e, t) || await Ut("-webkit-mask-image", e, t);
}
async function Tp(e, t) {
  const n = tt(e, HTMLImageElement);
  if (!(n && !qr(e.src)) && !(tt(e, SVGImageElement) && !qr(e.href.baseVal)))
    return;
  const r = n ? e.src : e.href.baseVal, a = await pa(r, ma(r), t);
  await new Promise((i, s) => {
    e.onload = i, e.onerror = t.onImageErrorHandler ? (...o) => {
      try {
        i(t.onImageErrorHandler(...o));
      } catch (d) {
        s(d);
      }
    } : s;
    const l = e;
    l.decode && (l.decode = i), l.loading === "lazy" && (l.loading = "eager"), n ? (e.srcset = "", e.src = a) : e.href.baseVal = a;
  });
}
async function Mp(e, t) {
  const r = _t(e.childNodes).map((a) => co(a, t));
  await Promise.all(r).then(() => e);
}
async function co(e, t) {
  tt(e, Element) && (await Cp(e, t), await Tp(e, t), await Mp(e, t));
}
function Ip(e, t) {
  const { style: n } = e;
  t.backgroundColor && (n.backgroundColor = t.backgroundColor), t.width && (n.width = `${t.width}px`), t.height && (n.height = `${t.height}px`);
  const r = t.style;
  return r != null && Object.keys(r).forEach((a) => {
    n[a] = r[a];
  }), e;
}
const Ui = {};
async function Di(e) {
  let t = Ui[e];
  if (t != null)
    return t;
  const r = await (await fetch(e)).text();
  return t = { url: e, cssText: r }, Ui[e] = t, t;
}
async function qi(e, t) {
  let n = e.cssText;
  const r = /url\(["']?([^"')]+)["']?\)/g, i = (n.match(/url\([^)]+\)/g) || []).map(async (s) => {
    let l = s.replace(r, "$1");
    return l.startsWith("https://") || (l = new URL(l, e.url).href), ao(l, t.fetchRequestInit, ({ result: o }) => (n = n.replace(s, `url(${o})`), [s, o]));
  });
  return Promise.all(i).then(() => n);
}
function Fi(e) {
  if (e == null)
    return [];
  const t = [], n = /(\/\*[\s\S]*?\*\/)/gi;
  let r = e.replace(n, "");
  const a = new RegExp("((@.*?keyframes [\\s\\S]*?){([\\s\\S]*?}\\s*?)})", "gi");
  for (; ; ) {
    const o = a.exec(r);
    if (o === null)
      break;
    t.push(o[0]);
  }
  r = r.replace(a, "");
  const i = /@import[\s\S]*?url\([^)]*\)[\s\S]*?;/gi, s = "((\\s*?(?:\\/\\*[\\s\\S]*?\\*\\/)?\\s*?@media[\\s\\S]*?){([\\s\\S]*?)}\\s*?})|(([\\s\\S]*?){([\\s\\S]*?)})", l = new RegExp(s, "gi");
  for (; ; ) {
    let o = i.exec(r);
    if (o === null) {
      if (o = l.exec(r), o === null)
        break;
      i.lastIndex = l.lastIndex;
    } else
      l.lastIndex = i.lastIndex;
    t.push(o[0]);
  }
  return t;
}
async function zp(e, t) {
  const n = [], r = [];
  return e.forEach((a) => {
    if ("cssRules" in a)
      try {
        _t(a.cssRules || []).forEach((i, s) => {
          if (i.type === CSSRule.IMPORT_RULE) {
            let l = s + 1;
            const o = i.href, d = Di(o).then((c) => qi(c, t)).then((c) => Fi(c).forEach((m) => {
              try {
                a.insertRule(m, m.startsWith("@import") ? l += 1 : a.cssRules.length);
              } catch (u) {
                console.error("Error inserting rule from remote css", {
                  rule: m,
                  error: u
                });
              }
            })).catch((c) => {
              console.error("Error loading remote css", c.toString());
            });
            r.push(d);
          }
        });
      } catch (i) {
        const s = e.find((l) => l.href == null) || document.styleSheets[0];
        a.href != null && r.push(Di(a.href).then((l) => qi(l, t)).then((l) => Fi(l).forEach((o) => {
          s.insertRule(o, s.cssRules.length);
        })).catch((l) => {
          console.error("Error loading remote stylesheet", l);
        })), console.error("Error inlining remote css file", i);
      }
  }), Promise.all(r).then(() => (e.forEach((a) => {
    if ("cssRules" in a)
      try {
        _t(a.cssRules || []).forEach((i) => {
          n.push(i);
        });
      } catch (i) {
        console.error(`Error while reading CSS rules from ${a.href}`, i);
      }
  }), n));
}
function Ap(e) {
  return e.filter((t) => t.type === CSSRule.FONT_FACE_RULE).filter((t) => oo(t.style.getPropertyValue("src")));
}
async function $p(e, t) {
  if (e.ownerDocument == null)
    throw new Error("Provided element is not within a Document");
  const n = _t(e.ownerDocument.styleSheets), r = await zp(n, t);
  return Ap(r);
}
function uo(e) {
  return e.trim().replace(/["']/g, "");
}
function Rp(e) {
  const t = /* @__PURE__ */ new Set();
  function n(r) {
    (r.style.fontFamily || getComputedStyle(r).fontFamily).split(",").forEach((i) => {
      t.add(uo(i));
    }), Array.from(r.children).forEach((i) => {
      i instanceof HTMLElement && n(i);
    });
  }
  return n(e), t;
}
async function Pp(e, t) {
  const n = await $p(e, t), r = Rp(e);
  return (await Promise.all(n.filter((i) => r.has(uo(i.style.fontFamily))).map((i) => {
    const s = i.parentStyleSheet ? i.parentStyleSheet.href : null;
    return lo(i.cssText, s, t);
  }))).join(`
`);
}
async function Lp(e, t) {
  const n = t.fontEmbedCSS != null ? t.fontEmbedCSS : t.skipFonts ? null : await Pp(e, t);
  if (n) {
    const r = document.createElement("style"), a = document.createTextNode(n);
    r.appendChild(a), e.firstChild ? e.insertBefore(r, e.firstChild) : e.appendChild(r);
  }
}
async function mo(e, t = {}) {
  const { width: n, height: r } = ro(e, t), a = await ar(e, t, !0);
  return await Lp(a, t), await co(a, t), Ip(a, t), await Ym(a, n, r);
}
async function po(e, t = {}) {
  const { width: n, height: r } = ro(e, t), a = await mo(e, t), i = await Zn(a), s = document.createElement("canvas"), l = s.getContext("2d"), o = t.pixelRatio || Qm(), d = t.canvasWidth || n, c = t.canvasHeight || r;
  return s.width = d * o, s.height = c * o, t.skipAutoScale || Km(s), s.style.width = `${d}`, s.style.height = `${c}`, t.backgroundColor && (l.fillStyle = t.backgroundColor, l.fillRect(0, 0, s.width, s.height)), l.drawImage(i, 0, 0, s.width, s.height), s;
}
async function Op(e, t = {}) {
  return (await po(e, t)).toDataURL();
}
const Np = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  toCanvas: po,
  toPng: Op,
  toSvg: mo
}, Symbol.toStringTag, { value: "Module" }));
