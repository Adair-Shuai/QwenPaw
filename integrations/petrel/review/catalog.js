"use strict";
(() => {
  const by = (id) => document.getElementById(id);
  const raw = JSON.parse(by("index").textContent);
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const button = (label, action, cls = "plain") => {
    const b = node("button", label, cls);
    b.addEventListener("click", action);
    return b;
  };
  const formatted = (n) => n.toLocaleString("zh-CN");
  const simple = (name) => name.split(/[.+]/).at(-1);
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const entries = Object.entries;
  const q = by("query"),
    filter = by("filter"),
    library = by("library"),
    items = by("items"),
    detail = by("detail");
  const badge = (text, kind = "") => node("span", text, "tag " + kind);
  const labels = {
    Type: "类型",
    Method: "方法",
    Property: "属性",
    Constructor: "构造函数",
    Field: "字段",
    Event: "事件",
  };
  const nativeLabels = {
    Horizon: "层位对象",
    TemplateSurface: "模板面",
    FillInFault: "填充断层",
    SampleByTriangles: "按三角形采样",
    Surface: "构造面",
    PolylineSet: "折线集",
    NumberOfCells: "扩展格数（1 至 500）",
    UseTrend: "使用趋势",
    UseMinCurvature: "使用最小曲率",
    Boundary: "边界折线集",
    ClearWithinBoundaryFirst: "先清空边界内数据",
    In3D: "选择三维表面积或投影面积",
    RefinementCoefficient: "加密系数（2 至 10）",
    LayoutSurface: "布局参考面",
    MinZ: "起始 Z",
    MaxZ: "结束 Z",
    IncZ: "Z 增量",
    UseFastComputation: "快速计算",
    FastComputation: "快速计算",
    TopSurface: "顶面",
    BaseSurface: "底面",
  };
  const fields = {
    boolean: "布尔值",
    number: "数值",
    integer: "整数",
    object: "对象",
    string: "文本",
    array: "列表",
  };
  const localOp = (op) =>
    op?.startsWith("geology.") &&
    !["geology.import", "geology.check"].includes(op);
  const risk = (r) =>
    r.operation === "commands.check"
      ? "probe"
      : localOp(r.operation)
      ? "local"
      : r.requires_confirmation
      ? "confirm"
      : !r.operation
      ? "helper"
      : "read";
  const modes = {
    native: [
      "原生步骤",
      Object.keys(raw.native).length,
      "按名称或参数搜索，如 构造面、Expand、Horizon",
    ],
    tool: [
      "工作台与工具",
      Object.keys(raw.tools).length,
      "按功能或字段搜索，如 孔隙度、geology.grid、neighbors",
    ],
    ocean: [
      "Ocean 公开声明",
      raw.count,
      "按类型和成员搜索，如 Borehole Transform3、WorkingTrajectory",
    ],
  };
  const countDirect = Object.values(raw.native).filter((n) => n.inputs).length;
  const counters = (o) => entries(o).length;
  const descriptions = {
    native:
      countDirect +
      " 项有直接参数表，另 " +
      (counters(raw.native) - countDirect) +
      " 项需要绑定 Petrel 工作流。选择一项可下载待填写的节点草稿。",
    tool:
      Object.values(raw.tools).filter((t) => t.operation).length +
      " 项工作台操作及配套工具。参数和说明来自本机扩展的注册信息。",
    ocean:
      formatted(counters(raw.types)) +
      " 个类型，来自 " +
      counters(raw.versions) +
      " 个程序集。这里只显示公开签名。实际调用需要对应的插件适配和宿主许可。",
  };
  const categories = {
    native: { direct: "直接填参", workflow: "绑定工作流" },
    tool: {
      local: "本地建模",
      confirm: "提交需确认",
      probe: "命令上下文检查",
      read: "宿主查询与校验",
      helper: "配套工具",
    },
    ocean: labels,
  };
  const tabButtons = {};
  let mode = "native",
    page = 0,
    hits = [],
    timer;
  const size = 50;
  const records = { native: [], tool: [], ocean: [] };
  const add = (group, obj, search) => {
    obj.search = search.toLowerCase();
    records[group].push(obj);
  };
  for (const [id, r] of entries(raw.native)) {
    const cat = r.inputs ? "direct" : "workflow";
    add(
      "native",
      { id, title: r.title, subtitle: id, cat, source: r },
      [
        id,
        r.title,
        r.group,
        r.type,
        r.route,
        ...Object.keys(r.inputs || {}),
        ...(r.public_properties || []),
        ...Object.keys(r.inputs || {}).map((k) => nativeLabels[k]),
      ].join(" "),
    );
  }
  for (const [id, r] of entries(raw.tools)) {
    add(
      "tool",
      {
        id,
        title: r.title,
        subtitle: r.operation || id,
        cat: risk(r),
        source: r,
      },
      [
        id,
        r.title,
        r.operation,
        r.description,
        ...entries(r.input_schema.properties || {}).map(
          ([k, v]) => k + " " + (v.description || ""),
        ),
      ].join(" "),
    );
  }
  const rank = (x) => (x.cat === "local" ? 0 : x.cat === "helper" ? 2 : 1);
  records.tool.sort((a, b) => rank(a) - rank(b));
  for (const [owner, [asm, kind, members]] of entries(raw.types)) {
    const text = owner.toLowerCase();
    records.ocean.push({
      id: owner,
      owner,
      title: simple(owner),
      subtitle: owner,
      cat: "Type",
      asm,
      search: text,
      signature: kind + " " + owner,
    });
    for (const [category, sig] of members) {
      const name = sig.split(/[({]/)[0].trim().split(" ").at(-1);
      records.ocean.push({
        id: owner,
        owner,
        title: name || simple(owner),
        subtitle: simple(owner) + " · " + sig,
        cat: category,
        asm,
        search: text + " " + sig.toLowerCase(),
        signature: sig,
      });
    }
  }
  if (raw.host) {
    const { bridge, commands, checked, rejected } = raw.host;
    modes.command = [
      "宿主命令",
      commands.length,
      "搜完整命令 ID 或名称关键词，如 断层、井分层、ViewWorkflow",
    ];
    descriptions.command =
      "Bridge " +
      bridge +
      " 曾登记的命令 ID。目录仅代表采集时的宿主环境。" +
      formatted(commands.length - rejected.length) +
      " 条通过检查参数校验，" +
      checked.length +
      " 条曾在独立空工程查过上下文。未触发命令。检查本身可能触发未保存标记。";
    categories.command = {
      checked: "已查上下文",
      planned: "仅校验参数",
      blocked: "仅供查阅",
    };
    const sample = new Map(checked.map((x) => [x.command_id, x]));
    const skipped = new Map(rejected.map((x) => [x.id, x.reason]));
    // Name-based search aids only. These do not describe permissions or behavior.
    const keywords = [
      [/well|borehole/i, "井 井筒"],
      [/welltop|marker/i, "井分层 井顶 分层"],
      [/welllog|logcurve|logs\b/i, "测井 曲线"],
      [/fault/i, "断层"],
      [/fracture/i, "裂缝"],
      [/horizon|stratigrap/i, "层位 地层"],
      [/surface/i, "构造面 曲面"],
      [/facies|litho/i, "相 岩性"],
      [/seismic/i, "地震"],
      [/grid/i, "网格"],
      [/propert/i, "属性"],
      [/simulation|simulator|eclipse/i, "数模 数值模拟 油藏模拟"],
      [/summary/i, "汇总 摘要"],
      [/workflow/i, "工作流 流程"],
      [/window|view/i, "窗口 视图"],
      [/export/i, "导出"],
      [/import/i, "导入"],
    ];
    records.command = [];
    commands.forEach((id, index) => {
      const check = sample.get(id);
      const reason = skipped.get(id);
      const cat = reason ? "blocked" : check ? "checked" : "planned";
      const clean = id.replace(/default/gi, "");
      const tags = keywords
        .filter(([re]) => re.test(clean))
        .map(([, word]) => word);
      add(
        "command",
        {
          id,
          title: simple(id.trim()) || id,
          subtitle: reason ? JSON.stringify(id) : id,
          cat,
          check,
          reason,
          tags,
          index,
        },
        [id, ...tags].join(" "),
      );
    });
    const order = { checked: 0, planned: 1, blocked: 2 };
    records.command.sort(
      (a, b) => order[a.cat] - order[b.cat] || a.index - b.index,
    );
  }
  function color(row) {
    if (row.cat === "blocked" || row.cat === "probe") return "caution";
    if (row.cat === "planned") return "alt";
    if (row.cat === "workflow" || row.cat === "helper" || row.asm) return "alt";
    if (row.cat === "confirm" || row.id === "petrel_pipeline_execute")
      return "caution";
    return "";
  }
  function top(row, id) {
    const head = node("div", null, "toolhead");
    head.append(
      node("h2", row.title),
      badge(categories[mode][row.cat], color(row)),
    );
    detail.append(head, node("p", id, "code"));
  }
  function title(text) {
    detail.append(node("h3", text));
  }
  function description(text) {
    detail.append(node("p", text, "explain"));
  }
  function spec(key, format, help, meta = []) {
    const line = node("div", null, "spec");
    const k = node("div"),
      v = node("div");
    k.append(node("code", key), node("small", format));
    v.append(node("div", help));
    for (const m of meta) v.append(node("span", m, "inline"));
    line.append(k, v);
    detail.append(line);
  }
  function expandable(heading, content) {
    const group = node("details");
    group.append(node("summary", heading), node("pre", content));
    detail.append(group);
  }
  function actions(...children) {
    const block = node("div", null, "actions");
    block.append(...children);
    detail.append(block);
  }
  function download(name, data) {
    const blob = new Blob([JSON.stringify(data, null, 2) + "\n"], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = node("a");
    link.href = url;
    link.download = name + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function native(row) {
    const id = row.id,
      r = row.source;
    const direct = !!r.inputs;
    const one = direct
      ? { op: "steps.run", params: { step: id, parameters: {} } }
      : { op: "workflows.run", params: { workflow_id: "", bindings: {} } };
    const doc = { name: id, steps: [one], breakpoints: [1] };
    if (!direct) doc.workflowSteps = { 1: id };
    top(row, id);
    description(
      direct
        ? "在工作台添加此原生步骤，核实参数包后填写输入。运行前在 Petrel 内确认目标对象与当前工程。"
        : "先在 Petrel 中配置并保存包含此步骤的工作流，再到工作台绑定工作流和实际输入。执行时会运行所绑定的完整工作流，请先核对其中所有步骤。",
    );
    actions(
      button("下载节点草稿", () => download(id, doc), "primary"),
      button("查看 " + one.op, () =>
        activate("tool", "petrel_" + one.op.replace(".", "_")),
      ),
    );
    detail.append(
      node(
        "p",
        "草稿含第一步断点。导入不会执行，仍需补齐实际绑定并校验。",
        "sub",
      ),
    );
    title(direct ? "工作台输入" : "工作流绑定");
    if (direct) {
      if (!counters(r.inputs))
        description("此参数表无输入字段。执行前仍要检查当前会话中能否调用。");
      for (const [key, kind] of entries(r.inputs)) {
        const scalar = fields[kind];
        spec(
          key,
          scalar || kind,
          nativeLabels[key] || key,
          scalar ? [] : ["选择工程对象 ID"],
        );
      }
    } else {
      spec("workflow_id", "必填", "在目标工程中选择已保存的工作流。");
      spec(
        "bindings",
        "对象",
        "按所选工作流的定义填写变量绑定，运行前逐项核对。",
      );
    }
    title("Ocean 注册位置");
    detail.append(node("pre", "RegisteredWorksteps." + r.route));
    actions(
      button("查找注册声明", () =>
        activate("ocean", r.group + " " + id, "Property", r.assembly),
      ),
      button("查看 " + r.type, () =>
        activate("ocean", "Slb.Ocean.Petrel.Workflow." + r.type, "Type"),
      ),
    );
    if (r.overload)
      expandable(
        "公开调用签名与参数包成员",
        [r.overload, ...(r.public_properties || [])].join("\n"),
      );
    expandable("查看节点 JSON", JSON.stringify(doc, null, 2));
  }
  function tool(row) {
    const r = row.source,
      schema = r.input_schema;
    top(row, row.id);
    if (r.operation) detail.append(node("pre", r.operation));
    description(r.description);
    if (["commands.check", "commands.invoke"].includes(r.operation))
      description("运行检查或弹出执行确认框前可能触发未保存标记。请只在独立工程逐项核实。");
    if (row.cat === "local")
      detail.append(node("p", "在本机独立批次计算，输入目录只读。", "sub"));
    if (row.cat === "confirm" || row.id === "petrel_pipeline_execute")
      detail.append(
        node("p", "执行前检查实际目标和影响范围。此页不提供执行入口。", "sub"),
      );
    if (
      [
        "steps.run",
        "steps.describe",
        "steps.validate",
        "workflows.run",
      ].includes(r.operation)
    ) {
      actions(
        button("查找对应原生步骤", () =>
          activate(
            "native",
            "",
            r.operation === "workflows.run" ? "workflow" : "direct",
          ),
        ),
      );
    }
    if (raw.host && r.operation?.startsWith("commands.")) {
      actions(button("浏览现场命令 ID", () => activate("command")));
    }
    title("工具输入");
    if (!counters(schema.properties || {})) description("无需输入参数。");
    for (const [key, prop] of entries(schema.properties || {})) {
      const hints = [],
        required = schema.required?.includes(key);
      if (own(prop, "default"))
        hints.push(
          "默认 " +
            (prop.default === "" ? "空值" : JSON.stringify(prop.default)),
        );
      if (own(prop, "minimum")) hints.push("最小 " + prop.minimum);
      if (own(prop, "maximum")) hints.push("最大 " + prop.maximum);
      if (prop.enum) hints.push(prop.enum.join(" / "));
      spec(
        key,
        (required ? "必填" : "选填") +
          " · " +
          (fields[prop.type] || prop.type || "见定义"),
        prop.description || "参见完整输入定义。",
        hints,
      );
    }
    expandable("完整输入定义", JSON.stringify(schema, null, 2));
  }
  function command(row) {
    const { id, check, reason } = row;
    top(row, reason ? JSON.stringify(id) : id);
    const note = reason
      ? "工作台拒绝此 ID。请保留注册原文，避免改写后匹配到其他命令。"
      : "导入草稿不会自动检查。运行检查会查询 Petrel 的当前上下文，可能触发未保存标记。请仅在独立工程中核实进程和对象 ID 后逐项检查。";
    description(note);
    if (check) {
      title("空白测试工程中的一次查询");
      spec("enabled", "上下文", check.enabled ? "当时可用" : "当时不可用");
      spec(
        "supported",
        "命令类型",
        check.supported
          ? "属于桥接支持的 SimpleCommand"
          : "桥接未适配这种命令类型",
      );
      description(
        "实际状态取决于版本、模块、许可和当时的选择。两项都满足时，实际调用仍需另行确认。",
      );
    } else if (reason) {
      title("校验未通过");
      description(reason);
      if (id !== id.trim())
        description("原始 ID 含首尾空格，已用引号标出边界。");
    } else {
      title("尚未查询当前上下文");
      description(
        "已用完整 ID 校验检查步骤的参数。是否可用、是否支持直接调用仍须在目标工程核对。",
      );
    }
    const go = button("查看 commands.check", () =>
      activate("tool", "petrel_commands_check"),
    );
    if (!reason) {
      const flow = {
        name: ("检查命令 · " + id).slice(0, 120),
        steps: [{ op: "commands.check", params: { command_id: id } }],
        breakpoints: [1],
      };
      const file = "Petrel-Check-" + String(row.index + 1).padStart(4, "0");
      actions(
        button("下载上下文检查草稿", () => download(file, flow), "primary"),
        go,
      );
      expandable("查看节点 JSON", JSON.stringify(flow, null, 2));
    } else actions(go);
    title("检索范围");
    description(
      "命令名称来自现场命令目录。中文关键词按名称辅助查找，具体行为以宿主为准。草稿只包含检查，不会触发原始命令。",
    );
    if (row.tags.length) description("关联词　" + row.tags.join(" · "));
  }
  function ocean(row) {
    top(row, row.owner);
    detail.append(node("p", row.asm + "　" + raw.versions[row.asm], "sub"));
    title("公开签名");
    detail.append(node("pre", row.signature));
    const related = records.native.filter(
      ({ id, source: r }) =>
        (row.owner === r.group && (row.cat === "Type" || row.title === id)) ||
        (r.type !== "Workstep" &&
          "Slb.Ocean.Petrel.Workflow." + r.type === row.owner),
    );
    if (related.length) {
      title("相关原生步骤");
      actions(
        ...related.map((r) => button(r.id, () => activate("native", r.id))),
      );
    }
    const members = raw.types[row.owner][2];
    title("该类型的公开成员 · " + formatted(members.length));
    if (!members.length)
      description("本机索引未列出该类型自行声明的其他公开成员。");
    const group = node("div");
    const draw = (start = 0) => {
      for (const [cat, s] of members.slice(start, start + 40)) {
        const b = button(
          s,
          () => {
            const i = records.ocean.findIndex(
              (x) =>
                x.owner === row.owner && x.cat === cat && x.signature === s,
            );
            if (i === -1) return;
            clearTimeout(timer);
            q.value = row.owner;
            filter.value = "";
            library.value = row.asm;
            find(records.ocean[i]);
          },
          "member",
        );
        b.prepend(badge(labels[cat], "alt"));
        group.append(b);
      }
      if (start + 40 < members.length) {
        const next = button("显示更多成员", () => {
          next.remove();
          draw(start + 40);
        });
        group.append(next);
      }
    };
    draw();
    detail.append(group);
  }
  function select(i, focus = false) {
    for (const btn of items.children)
      btn.setAttribute("aria-current", String(Number(btn.dataset.idx) === i));
    detail.replaceChildren();
    ({ native, tool, ocean, command })[mode](hits[i]);
    detail.scrollTop = 0;
    if (focus && matchMedia("(max-width:840px)").matches) {
      detail.focus({ preventScroll: true });
      detail.scrollIntoView({ block: "start" });
    }
  }
  function render(which) {
    items.replaceChildren();
    items.scrollTop = 0;
    by("summary").textContent = formatted(hits.length) + " 项";
    const max = Math.ceil(hits.length / size);
    by("page").textContent = (max ? page + 1 : 0) + " / " + max;
    by("prev").disabled = page === 0;
    by("next").disabled = page + 1 >= max;
    if (!hits.length) {
      detail.replaceChildren(
        node("p", "没有匹配项。请缩短关键词，或重置筛选条件。", "blank"),
      );
      items.append(node("div", "未找到结果", "blank"));
      return;
    }
    const from = page * size;
    hits.slice(from, from + size).forEach((row, k) => {
      const idx = from + k,
        btn = button("", () => select(idx, true), "item");
      const head = node("span", null, "line");
      head.append(
        node("strong", row.title),
        badge(categories[mode][row.cat], color(row)),
      );
      btn.dataset.idx = idx;
      btn.title = row.title + " · " + row.subtitle;
      btn.append(head, node("small", row.subtitle));
      items.append(btn);
    });
    const i = which ?? from;
    select(i);
    if (which != null)
      items.children[i - from].scrollIntoView({ block: "nearest" });
  }
  function find(prefer) {
    clearTimeout(timer);
    const text = q.value.toLowerCase().trim(),
      terms = text.split(/\s+/).filter(Boolean);
    hits = records[mode].filter(
      (r) =>
        (!filter.value || r.cat === filter.value) &&
        (mode !== "ocean" || !library.value || r.asm === library.value) &&
        terms.every((t) => r.search.includes(t)),
    );
    const index = prefer
      ? hits.indexOf(prefer)
      : text
      ? hits.findIndex(
          (r) => r.id.toLowerCase() === text || r.title.toLowerCase() === text,
        )
      : -1;
    page = index > 0 ? Math.floor(index / size) : 0;
    render(index >= 0 ? index : null);
  }
  function activate(section, value = "", cat = "", asm = "") {
    mode = section;
    for (const [key, b] of entries(tabButtons))
      b.setAttribute("aria-pressed", String(section === key));
    by("intro").textContent = descriptions[mode];
    q.placeholder = modes[mode][2];
    q.value = value;
    filter.replaceChildren(new Option("全部类别", ""));
    for (const [id, label] of entries(categories[section]))
      filter.add(new Option(label, id));
    filter.value = cat;
    library.hidden = mode !== "ocean";
    library.value = asm;
    find();
  }
  for (const [id, [label, count]] of entries(modes)) {
    const b = button(label, () => activate(id), "");
    b.append(node("span", formatted(count)));
    by("sections").append(b);
    tabButtons[id] = b;
  }
  for (const [key, value] of entries(raw.inputs))
    by("hashes").append(node("b", key + " · SHA-256"), node("code", value));
  by("origins").onclick = () => by("origin").showModal();
  by("close").onclick = () => by("origin").close();
  by("version").append("  ·  扩展 " + raw.version + "  ·  离线索引");
  library.add(new Option("全部程序集", ""));
  for (const a of Object.keys(raw.versions).sort())
    library.add(new Option(a, a));
  by("reset").onclick = () => activate(mode);
  by("prev").onclick = () => {
    page--;
    render();
  };
  by("next").onclick = () => {
    page++;
    render();
  };
  q.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => find(), 90);
  };
  filter.onchange = library.onchange = () => find();
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "/" &&
      !e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      document.activeElement !== q &&
      !by("origin").open
    ) {
      e.preventDefault();
      q.focus();
      q.select();
    }
  });
  function openSection() {
    activate(raw.host && location.hash === "#commands" ? "command" : "native");
  }
  window.addEventListener("hashchange", openSection);
  openSection();
})();
