import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, afterEach, test } from "node:test";
import { fromTools, root } from "../tools/toolchain.mjs";

// Run the compiled script against the target host's actual plugin registry.
// Only the API and the unrelated pages use synthetic data.
const hostRoot = resolve(
  process.env.UNO_HOST_CONSOLE || resolve(root, "../../../../console"),
);
const source = readFileSync(resolve(root, "dist/index.js"), "utf8");
const { JSDOM } = fromTools("jsdom");
const dom = new JSDOM("<html lang='zh'><head></head><body></body></html>", {
  url: "http://uno.invalid/",
  pretendToBeVisual: true,
});
const { window } = dom;
// Match jsdom's browser APIs. Node's worker-thread MessageChannel would keep
// the UI library's idle scheduler alive even after the window was closed.
globalThis.MessageChannel = window.MessageChannel;
const runtimeErrors = [];
window.addEventListener("error", (event) => {
  runtimeErrors.push(event.message);
  event.preventDefault();
});
globalThis.HTMLDetailsElement = window.HTMLDetailsElement;
for (const key of [
  "window",
  "document",
  "navigator",
  "location",
  "history",
  "Element",
  "Node",
  "HTMLElement",
  "SVGElement",
  "MutationObserver",
  "CustomEvent",
  "Event",
  "StorageEvent",
  "localStorage",
  "sessionStorage",
  "ShadowRoot",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "DocumentFragment",
  "HTMLInputElement",
]) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value: key === "window" ? window : window[key],
  });
}
window.matchMedia = () => ({
  matches: false,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
});
window.ResizeObserver = globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.fetch = async () => {
  throw new Error("Unexpected network request");
};
const React = fromTools("react"),
  h = React.createElement;
const { MemoryRouter, useLocation, useNavigate, Routes, Route } =
  fromTools("react-router-dom");
const { render, screen, fireEvent, act, cleanup, waitFor } = fromTools(
  "@testing-library/react",
);
const antd = fromTools("antd");
const build = fromTools("esbuild").buildSync({
  stdin: {
    contents:
      "export {menuRegistry,routeRegistry,subscribe} from './store';export {buildRouteNamespace,buildMenuNamespace} from './sdk';",
    resolveDir: resolve(hostRoot, "src/plugins/registry"),
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
  target: "es2022",
});
let sequence = 0;
const asModule = (code) =>
  import(
    "data:text/javascript;base64," +
      Buffer.from(code + "\n// test " + ++sequence).toString("base64")
  );
const fixture = {
  agent_id: "lab",
  agent_name: "实验专家",
  chat_id: "c 1",
  message_id: "m/2",
  kind: "message",
  role: "assistant",
  title: "青山记录",
  excerpt: "第一批已校验。",
  updated_at: 1742000000,
};
const prefs = {
  include_memory: true,
  proactive: true,
  watch_topics: [],
  excluded_agent_ids: [],
  quiet_start: null,
  quiet_end: null,
  completion_alerts: false,
};
async function hostFixture({
  native = false,
  ugsci = true,
  receipts = false,
  locale = "zh",
  attentionResponse,
  answer = "已从专家记录核实 [1]",
  answerItems = [fixture],
} = {}) {
  const {
    menuRegistry: menu,
    routeRegistry: route,
    subscribe,
    buildMenuNamespace,
    buildRouteNamespace,
  } = await asModule(build.outputFiles[0].text);
  let settings = {
    preferences: { ...prefs },
    agents: { lab: "实验专家" },
    task_receipts: receipts,
  };
  const calls = [];
  const owner = { token: "synthetic", base: "/api" };
  const api = {
    host: {
      React,
      antd,
      useNavigate,
      useLocation,
      useLocale: () => locale,
      getApiToken: () => owner.token,
      getApiUrl: (path) => owner.base + path,
      async fetch(path, options = {}) {
        const data = options.body ? JSON.parse(options.body) : null;
        calls.push({ path, method: options.method || "GET", body: data });
        const common = {
          generated_at: 1742000001,
          issues: [],
          limited: false,
          scope_revision: owner.token,
        };
        if (path === "/uno/settings") {
          if (options.method === "PUT") {
            assert.deepEqual(data.expected, settings.preferences);
            settings = { ...settings, preferences: data.preferences };
          }
          return Response.json(settings);
        }
        if (path === "/uno/overview")
          return Response.json({
            ...common,
            proactive: true,
            include_memory: settings.preferences.include_memory,
            task_receipts: receipts,
            agents: [
              {
                agent_id: "lab",
                name: "实验专家",
                status: "idle",
                chat_count: 1,
                running_count: 0,
                updated_at: 1742000000,
              },
            ],
            items: [fixture],
            attention: [],
          });
        if (path === "/uno/attention" && attentionResponse)
          return attentionResponse();
        if (path === "/uno/attention")
          return Response.json({
            count: 3,
            quiet: false,
            scope_revision: owner.token,
          });
        if (path === "/uno/ask")
          return Response.json({
            ...common,
            answer,
            items: answerItems,
            mode: "local",
          });
        throw new Error("Unexpected API " + path);
      },
    },
    menu: buildMenuNamespace(),
    route: buildRouteNamespace(),
  };
  window.QwenPaw = api;
  function location() {
    const { pathname, search } = useLocation();
    return h("output", { "data-testid": "destination" }, pathname + search);
  }
  function settingsCenter() {
    const settings = route.snapshot().find((r) => r.id === "ugsci.settings");
    if (useLocation().pathname !== "/settings/ugsci")
      return h("h1", null, "其他设置");
    return settings ? h(settings.Component) : h("p", null, "未注册的设置页");
  }
  const builtin = [
    {
      id: "core.settings-center",
      path: "/settings/*",
      component: settingsCenter,
    },
    { id: "core.chat", path: "/chat/*", component: location },
  ];
  if (native) {
    builtin.push({
      id: "core.uno",
      path: "/uno",
      component: () => h("span", null, "原生 Uno"),
    });
    menu.addBuiltin([
      {
        id: "core.uno",
        route: "core.uno",
        location: "primary.agentScoped",
        label: () => "Uno",
      },
    ]);
  }
  route.addBuiltin(builtin);
  function registerUGSci() {
    api.menu.add("ugsci", {
      id: "ugsci.experts",
      route: "ugsci.experts",
      location: "primary.agentScoped",
      label: () => "专家中心",
    });
    api.route.add("ugsci", {
      id: "ugsci.settings",
      path: "/ugsci-settings",
      component: () =>
        h("section", null, h("h1", null, "UGSci 设置"), h("h2", null, "GenUI")),
    });
  }
  if (ugsci) registerUGSci();
  const plugin = () => asModule(source);
  await plugin();
  function Shell() {
    const navigate = useNavigate();
    const routes = React.useSyncExternalStore(subscribe, () =>
      route.snapshot(),
    );
    const entries = React.useSyncExternalStore(subscribe, () =>
      menu.snapshot("primary.agentScoped"),
    );
    const entry = entries.find((row) => row.id === "uno.assistant");
    return h(
      React.Fragment,
      null,
      entry &&
        h(
          "button",
          {
            "aria-label": "Uno",
            onClick: () =>
              navigate(routes.find((r) => r.id === entry.route).path),
          },
          h(entry.icon, { size: 18 }),
          entry.label(),
        ),
      h(
        Routes,
        null,
        h(Route, { path: "*", element: h("p", null, "工作台") }),
        ...routes.map((r) =>
          h(Route, { key: r.id, path: r.path, element: h(r.Component) }),
        ),
      ),
    );
  }
  const mount = (path = "/") =>
    render(h(MemoryRouter, { initialEntries: [path] }, h(Shell)));
  function remove(id) {
    menu.removeBySource(id);
    route.removeBySource(id);
  }
  return { mount, remove, plugin, registerUGSci, calls, menu, route, owner };
}
afterEach(() => {
  cleanup();
  delete window.QwenPaw;
  assert.equal(document.querySelectorAll("style[data-uno-plugin]").length, 0);
  assert.deepEqual(runtimeErrors.splice(0), []);
});
after(() => window.close());

test("loads the bundled Uno entry, shows a real reminder badge and opens the exact source message", async () => {
  const { mount, calls } = await hostFixture();
  const schedule = window.setTimeout.bind(window);
  window.setTimeout = (f, delay, ...args) =>
    schedule(f, delay > 29000 && delay <= 30000 ? 5 : delay, ...args);
  try {
    mount();
    assert.equal(calls.length, 0);
    await screen.findByRole("status", { name: "Uno 有 3 条提醒" });
    fireEvent.click(screen.getByRole("button", { name: "Uno" }));
    const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
    assert.equal(calls.filter((a) => a.path === "/uno/overview").length, 1);
    assert.ok(screen.getByText(/当前版本不提供独立的后台任务回执/));
    fireEvent.change(input, { target: { value: "核实青山进展" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    const cite = await screen.findByRole("button", { name: "查看来源 1" });
    assert.deepEqual(calls.find((c) => c.path === "/uno/ask").body, {
      question: "核实青山进展",
      language: "zh",
      use_model: false,
    });
    fireEvent.click(cite);
    assert.equal(
      document.querySelectorAll("details[open] details[open]").length,
      1,
    );
    assert.ok(screen.getByText("第一批已校验。"));
    fireEvent.click(
      screen.getByRole("link", { name: "打开原会话 · 青山记录" }),
    );
    assert.equal(
      (await screen.findByTestId("destination")).textContent,
      "/chat/c%201?agent=lab&searchMessage=m%2F2",
    );
  } finally {
    window.setTimeout = schedule;
  }
});

test("researches a named project locally, opens its evidence and drafts a watch without submitting it", async () => {
  const { mount, calls } = await hostFixture({
    answer:
      "项目研究简报 · 海棠项目\n工作记录\n第一批已校验 [1]\n专家记忆\n尚未找到相关记忆。",
  });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  host.fetch = async (path, options) => {
    const response = await original(path, options);
    if (path !== "/uno/ask") return response;
    return Response.json({
      ...(await response.json()),
      research_brief: true,
      topic: "海棠项目",
      scoped: false,
    });
  };
  mount("/uno");
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
  await screen.findByRole("button", { name: "调研一个项目" });
  click("使用全局模型");
  click("调研一个项目");
  const project = screen.getByRole("textbox", { name: "调研项目名称" });
  assert.equal(project.value, "");
  assert.equal(screen.getByRole("button", { name: "发送" }).disabled, true);
  assert.equal(screen.queryByRole("button", { name: "使用全局模型" }), null);
  fireEvent.change(project, { target: { value: "甲\n乙" } });
  fireEvent.keyDown(project, { key: "Enter" });
  assert.equal(project.getAttribute("aria-invalid"), "true");
  assert.equal(calls.filter((c) => c.method === "POST").length, 0);
  fireEvent.change(project, { target: { value: "海棠项目" } });
  click("发送");
  await screen.findByRole("heading", {
    level: 2,
    name: "项目研究简报 · 海棠项目",
  });
  assert.ok(screen.getByRole("heading", { level: 3, name: "工作记录" }));
  assert.ok(screen.getByRole("heading", { level: 3, name: "专家记忆" }));
  assert.ok(screen.getByText(/尚未找到相关记忆/));
  assert.deepEqual(
    calls.filter((c) => c.method === "POST").map((c) => c.body),
    [{ question: "调研「海棠项目」", language: "zh", use_model: false }],
  );
  click("查看来源 1");
  assert.ok(screen.getByText("第一批已校验。"));
  click("持续关注此项目");
  assert.equal(
    screen.getByRole("textbox", { name: "向 Uno 提问" }).value,
    "帮我持续关注「海棠项目」",
  );
  assert.equal(calls.filter((c) => c.method !== "GET").length, 1);
  fireEvent.click(screen.getByRole("link", { name: "打开原会话 · 青山记录" }));
  assert.equal(
    (await screen.findByTestId("destination")).textContent,
    "/chat/c%201?agent=lab&searchMessage=m%2F2",
  );
});

test("preserves the expert scope of an English research brief and leaves scoped watches out of the result", async () => {
  const { mount, calls } = await hostFixture({
    locale: "en",
    answer:
      "Research brief · Atlas\nWork records\n[1] Evidence\nExpert memory\nNo matching memory.",
  });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  host.fetch = async (path, options) => {
    const response = await original(path, options);
    if (path !== "/uno/ask") return response;
    return Response.json({
      ...(await response.json()),
      research_brief: true,
      topic: "Atlas",
      scoped: true,
    });
  };
  mount("/uno");
  const scope = await screen.findByRole("combobox", { name: "Question scope" });
  fireEvent.click(screen.getByRole("button", { name: "Research a project" }));
  const project = screen.getByRole("textbox", { name: "Project to research" });
  fireEvent.change(project, { target: { value: "Atlas" } });
  fireEvent.change(scope, { target: { value: "lab" } });
  assert.equal(
    screen.getByRole("textbox", { name: "Project to research" }).value,
    "Atlas",
  );
  fireEvent.keyDown(project, { key: "Enter" });
  await screen.findByRole("heading", {
    level: 2,
    name: "Research brief · Atlas",
  });
  assert.ok(screen.getByRole("heading", { level: 3, name: "Work records" }));
  assert.ok(screen.getByRole("heading", { level: 3, name: "Expert memory" }));
  assert.deepEqual(calls.find((c) => c.path === "/uno/ask").body, {
    question: "Research brief on «Atlas»",
    language: "en",
    use_model: false,
    agent_ids: ["lab"],
  });
  assert.equal(
    screen.queryByRole("button", { name: "Follow this project" }),
    null,
  );
});

test("keeps ordinary cited text and a missing research topic out of the report layout", async () => {
  const { mount } = await hostFixture({
    answer: "项目研究简报 · 原文标题\n工作记录\n<b>专家记忆</b> [1]",
  });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  host.fetch = async (path, options) => {
    const response = await original(path, options);
    if (path !== "/uno/ask" || JSON.parse(options.body).question !== "调研")
      return response;
    return Response.json({
      ...(await response.json()),
      answer: "要调研哪个项目？",
      research_brief: true,
      items: [],
    });
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  for (const value of ["检索原文标题", "调研"]) {
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    if (value === "调研") await screen.findByText("要调研哪个项目？");
    else await screen.findByRole("button", { name: "查看来源 1" });
  }
  const transcript = screen.getByRole("log");
  assert.equal(transcript.querySelector("h2,h3,b"), null);
  assert.ok(transcript.textContent.includes("<b>专家记忆</b>"));
});

async function multiSourceAnswer() {
  const answerItems = Array.from({ length: 12 }, (_, i) => ({
    ...fixture,
    title: `记录 ${i + 1}`,
    message_id: `source/${i + 1}`,
  }));
  const { mount, owner } = await hostFixture({
    answer: "引用第八条 [8]",
    answerItems,
  });
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  fireEvent.change(input, { target: { value: "核对原文" } });
  fireEvent.click(screen.getByRole("button", { name: "发送" }));
  const citation = await screen.findByRole("button", { name: "查看来源 8" });
  const list = citation.closest("article").querySelector("details");
  return { citation, list, owner };
}

test("defers folded evidence rows and focuses the requested citation on first and repeated activation", async (t) => {
  const { citation, list } = await multiSourceAnswer();
  t.diagnostic(
    `Folded references for 12 sources: ${
      list.querySelectorAll("*").length
    } descendant elements, ${
      list.querySelectorAll("details").length
    } evidence rows`,
  );
  assert.equal(list.open, false);
  assert.equal(list.querySelectorAll("details").length, 0);
  assert.equal(list.querySelectorAll("a").length, 0);

  fireEvent.click(citation);
  const rows = list.querySelectorAll("details");
  assert.equal(rows.length, 12);
  const eighth = rows[7];
  assert.equal(list.open, true);
  assert.equal(eighth.open, true);
  assert.equal(list.querySelectorAll("details[open]").length, 1);
  assert.equal(document.activeElement, eighth.querySelector("summary"));

  fireEvent.click(list.querySelector("summary"));
  assert.equal(list.open, false);
  citation.focus();
  fireEvent.click(citation);
  assert.equal(list.open, true);
  assert.equal(document.activeElement, eighth.querySelector("summary"));
  fireEvent.click(screen.getByRole("link", { name: "打开原会话 · 记录 8" }));
  assert.equal(
    (await screen.findByTestId("destination")).textContent,
    "/chat/c%201?agent=lab&searchMessage=source%2F8",
  );
});

test("mounts evidence on native disclosure and keeps expanded rows until the owner changes", async () => {
  const { list, owner } = await multiSourceAnswer();
  const summary = list.querySelector("summary");
  fireEvent.click(summary);
  await waitFor(() =>
    assert.equal(list.querySelectorAll("details").length, 12),
  );
  const first = list.querySelector("details");
  assert.equal(first.open, false);
  fireEvent.click(first.querySelector("summary"));
  fireEvent.click(summary);
  assert.equal(list.open, false);
  fireEvent.click(summary);
  assert.equal(list.querySelector("details"), first);
  assert.equal(first.open, true);

  owner.token = "different-synthetic-owner";
  act(() => window.dispatchEvent(new window.Event("qwenpaw:auth-changed")));
  assert.equal(list.isConnected, false);
  assert.equal(screen.queryByRole("button", { name: "查看来源 8" }), null);
});

test("recovers the mounted navigation badge after missing routes with bounded metadata-only retries", async () => {
  let attempts = 0;
  const { mount, calls } = await hostFixture({
    attentionResponse() {
      attempts++;
      if (attempts <= 5)
        return Response.json({ detail: "Not Found" }, { status: 404 });
      return Response.json({ quiet: false, count: 2, scope_revision: "owner" });
    },
  });
  const delays = [];
  const schedule = window.setTimeout.bind(window);
  // Run the real poll callback without waiting minutes for the retry timer.
  // Request timeouts and DOM waits use their ordinary clocks.
  window.setTimeout = (callback, delay, ...args) => {
    if (delay > 29_000) {
      delays.push(Math.round(delay / 1000));
      if (attempts < 6) return schedule(callback, 5, ...args);
    }
    return schedule(callback, delay, ...args);
  };
  try {
    mount("/");
    await screen.findByRole("status", { name: "Uno 有 2 条提醒" });
    assert.deepEqual(delays, [30, 180, 360, 720, 1440, 1440, 90]);
    assert.equal(calls.length, 6);
    assert.ok(
      calls.every((c) => c.path === "/uno/attention" && c.method === "GET"),
    );
    assert.equal(screen.queryByRole("textbox", { name: "向 Uno 提问" }), null);
  } finally {
    window.setTimeout = schedule;
  }
});

test("confirms the requested follow-up, reconciles a lost receipt without replay and undoes the exact change", async () => {
  const { mount, owner } = await hostFixture();
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const proposal = {
    id: "a".repeat(32),
    proposed_scope_revision: "b".repeat(32),
    kind: "watch",
    topic: "青山项目",
    status: "pending",
  };
  const target = "/uno/actions/" + proposal.id;
  let revision = owner.token;
  let receipt;
  const effects = [];
  host.fetch = async (path, options) => {
    if (path === target || path.startsWith(target + "/")) {
      effects.push([options.method || "GET", path]);
      if (path === target + "/confirm") {
        const before = revision;
        revision = proposal.proposed_scope_revision;
        receipt = {
          action: { ...proposal, status: "applied" },
          previous_scope_revision: before,
          scope_revision: revision,
          proactive: false,
        };
        throw new Error("connection lost after acceptance");
      }
      if (path === target + "/undo") {
        const before = revision;
        revision = owner.token;
        receipt = {
          action: { ...proposal, status: "undone" },
          previous_scope_revision: before,
          scope_revision: revision,
          proactive: false,
        };
      }
      return Response.json(receipt);
    }
    const response = await original(path, options);
    const body = await response.json();
    if (
      path === "/uno/ask" &&
      JSON.parse(options.body).question.includes("持续关注")
    ) {
      return Response.json({
        ...body,
        action: proposal,
        answer: "请确认这个关注主题。",
        items: [],
      });
    }
    return Response.json({ ...body, scope_revision: revision });
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  const button = (name) => screen.getByRole("button", { name, exact: true });
  fireEvent.change(input, { target: { value: "各位专家最近做了什么？" } });
  fireEvent.click(button("发送"));
  await screen.findByRole("button", { name: "查看来源 1" });
  fireEvent.change(input, { target: { value: "帮我持续关注「青山项目」" } });
  fireEvent.click(button("发送"));
  await screen.findByRole("group", { name: "关注委托" });
  assert.deepEqual(effects, []);
  fireEvent.change(input, { target: { value: "留给下一问" } });
  fireEvent.click(button("确认关注"));
  const check = await screen.findByRole("button", { name: "核对执行状态" });
  assert.equal(screen.queryByRole("button", { name: "确认关注" }), null);
  assert.equal(input.value, "留给下一问");
  fireEvent.change(input, { target: { value: "确认" } });
  fireEvent.click(button("发送"));
  await screen.findByText(/请在具体委托卡上/);
  assert.deepEqual(effects, [["POST", target + "/confirm"]]);
  fireEvent.change(input, { target: { value: "留给下一问" } });
  act(() =>
    window.dispatchEvent(
      new CustomEvent("qwenpaw:uno-badge-updated", {
        detail: { scope_revision: revision, count: 1, quiet: false },
      }),
    ),
  );
  assert.equal(
    screen.getByRole("textbox", { name: "向 Uno 提问" }).value,
    "留给下一问",
  );
  fireEvent.click(check);
  await screen.findByText("已关注");
  await screen.findByText("主题已保存。当前主动提醒已暂停。");
  assert.equal(input.value, "留给下一问");
  assert.ok(button("查看来源 1"));
  await waitFor(() => assert.equal(button("撤销这次操作").disabled, false));
  fireEvent.click(button("撤销这次操作"));
  await screen.findByText("已撤销这次操作");
  assert.equal(input.value, "留给下一问");
  assert.deepEqual(effects, [
    ["POST", target + "/confirm"],
    ["GET", target],
    ["POST", target + "/undo"],
  ]);
});

test("replans only a stale request, and cancellation never writes the watch preference", async () => {
  const { mount, owner } = await hostFixture();
  const host = window.QwenPaw.host;
  const fallback = host.fetch.bind(host);
  const commands = [];
  const proposals = [];
  host.fetch = async (path, options) => {
    if (path === "/uno/ask") {
      const question = JSON.parse(options.body);
      const action = {
        id: (proposals.length ? "c" : "b").repeat(32),
        kind: "unwatch",
        topic: "青山项目",
        status: "pending",
      };
      proposals.push(question);
      return Response.json({
        mode: "local",
        answer: "请确认取消关注。",
        items: [],
        issues: [],
        scope_revision: owner.token,
        action,
      });
    }
    if (path.startsWith("/uno/actions/")) {
      commands.push(path);
      if (path.endsWith("/confirm"))
        return Response.json(
          { detail: { reason: "UNO_ACTION_STALE" } },
          { status: 409 },
        );
      return Response.json({
        action: {
          id: "c".repeat(32),
          kind: "unwatch",
          topic: "青山项目",
          status: "cancelled",
        },
        previous_scope_revision: owner.token,
        scope_revision: owner.token,
        proactive: true,
      });
    }
    return fallback(path, options);
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  fireEvent.change(input, { target: { value: "请停止关注青山项目" } });
  fireEvent.click(screen.getByRole("button", { name: "发送" }));
  fireEvent.click(await screen.findByRole("button", { name: "确认取消关注" }));
  const replan = await screen.findByRole("button", {
    name: "重新发起这条委托",
  });
  await waitFor(() => assert.equal(replan.disabled, false));
  fireEvent.click(replan);
  assert.deepEqual(
    proposals.map((p) => [p.question, p.use_model]),
    [
      ["请停止关注青山项目", false],
      ["请停止关注青山项目", false],
    ],
  );
  fireEvent.click(await screen.findByRole("button", { name: "取消委托" }));
  await screen.findByText("已取消委托");
  assert.deepEqual(commands, [
    "/uno/actions/" + "b".repeat(32) + "/confirm",
    "/uno/actions/" + "c".repeat(32) + "/cancel",
  ]);
  assert.equal(screen.queryByRole("button", { name: "撤销这次操作" }), null);
});

test("rejects an unrelated scope while a watch action is pending and discards its late receipt", async () => {
  const { mount, owner } = await hostFixture();
  const host = window.QwenPaw.host;
  const fallback = host.fetch.bind(host);
  const proposal = {
    id: "4".repeat(32),
    kind: "watch",
    topic: "旧账号私有委托",
    status: "pending",
    proposed_scope_revision: "5".repeat(32),
  };
  let release;
  host.fetch = async (path, options) => {
    if (path === "/uno/ask")
      return Response.json({
        mode: "local",
        answer: "待执行。",
        items: [],
        issues: [],
        scope_revision: owner.token,
        action: proposal,
      });
    if (path.endsWith("/confirm"))
      return new Promise((resolve) => {
        release = () =>
          resolve(
            Response.json({
              action: { ...proposal, status: "applied" },
              previous_scope_revision: owner.token,
              scope_revision: proposal.proposed_scope_revision,
              proactive: true,
            }),
          );
      });
    return fallback(path, options);
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  fireEvent.change(input, { target: { value: "请持续关注这个项目" } });
  fireEvent.click(screen.getByRole("button", { name: "发送" }));
  fireEvent.click(await screen.findByRole("button", { name: "确认关注" }));
  fireEvent.change(input, { target: { value: "旧范围草稿" } });
  await waitFor(() => assert.equal(typeof release, "function"));
  act(() =>
    window.dispatchEvent(
      new CustomEvent("qwenpaw:uno-badge-updated", {
        detail: { scope_revision: "6".repeat(32), count: 1, quiet: false },
      }),
    ),
  );
  const fresh = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(fresh.value, "");
  await act(async () => release());
  assert.equal(screen.queryByText(proposal.topic), null);
  assert.equal(screen.queryByRole("button", { name: "撤销这次操作" }), null);
});

async function dialogueOffers() {
  const { mount, owner } = await hostFixture();
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const questions = [],
    writes = [],
    actions = new Map();
  let revision = owner.token;
  host.fetch = async (path, options) => {
    if (path === "/uno/ask") {
      const { question, use_model } = JSON.parse(options.body);
      questions.push([question, use_model]);
      const action = question.startsWith("留意")
        ? {
            id: (actions.size + 1).toString(16).padStart(32, "0"),
            kind: "watch",
            topic: question.slice(2),
            status: "pending",
          }
        : null;
      if (action) actions.set(action.id, action);
      return Response.json({
        mode: "local",
        answer: action ? "请核对委托。" : "普通答复。",
        action,
        items: [],
        issues: [],
        scope_revision: revision,
      });
    }
    if (path.startsWith("/uno/actions/")) {
      const [id, operation] = path.split("/").slice(-2);
      const action = actions.get(id);
      writes.push([operation, action.topic]);
      const before = revision;
      action.status = operation === "confirm" ? "applied" : "cancelled";
      if (operation === "confirm") revision = "after-" + id;
      return Response.json({
        action,
        previous_scope_revision: before,
        scope_revision: revision,
        proactive: true,
      });
    }
    const res = await original(path, options);
    return Response.json({ ...(await res.json()), scope_revision: revision });
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  async function send(words) {
    fireEvent.change(input, { target: { value: words } });
    const submit = screen.getByRole("button", { name: "发送" });
    await waitFor(() => assert.equal(submit.disabled, false));
    fireEvent.click(submit);
  }
  return { send, questions, writes };
}

test("executes an explicit chat decision on the unique current offer without model access", async () => {
  const { send, questions, writes } = await dialogueOffers();
  await send("留意甲项目");
  await screen.findByRole("button", { name: "确认关注" });
  fireEvent.click(screen.getByRole("button", { name: "使用全局模型" }));
  await send("就这样办。");
  await screen.findByText("已关注");
  assert.ok(screen.getByText("你的回复 · 就这样办。"));
  assert.equal(
    screen
      .getByRole("button", { name: "使用全局模型" })
      .getAttribute("aria-pressed"),
    "false",
  );
  await send("确认");
  await screen.findByText(/请在具体委托卡上/);
  await send("留意乙项目");
  await screen.findByRole("button", { name: "确认关注" });
  await send("Cancel it!");
  await screen.findByText("已取消委托");
  assert.deepEqual(questions, [
    ["留意甲项目", false],
    ["留意乙项目", false],
  ]);
  assert.deepEqual(writes, [
    ["confirm", "甲项目"],
    ["cancel", "乙项目"],
  ]);
});

test("keeps short consent local when the subject changed or two offers still need a decision", async () => {
  const { send, questions, writes } = await dialogueOffers();
  await send("留意甲项目");
  await screen.findByRole("button", { name: "确认关注" });
  await send("别的问题");
  await screen.findByText("普通答复。");
  await send("确认");
  await screen.findByText(/请在具体委托卡上/);
  await send("留意乙项目");
  await waitFor(() =>
    assert.equal(screen.getAllByRole("button", { name: "确认关注" }).length, 2),
  );
  await send("go ahead");
  await screen.findByText(/请在具体委托卡上/);
  await send("取消");
  await screen.findByText(/请在具体委托卡上/);
  assert.deepEqual(
    questions.map(([question]) => question),
    ["留意甲项目", "别的问题", "留意乙项目"],
  );
  assert.deepEqual(writes, []);
  const second = screen.getAllByRole("button", { name: "取消委托" })[1];
  fireEvent.click(second);
  await screen.findByText("已取消委托");
  await send("确认");
  await screen.findByText(/请在具体委托卡上/);
  assert.deepEqual(writes, [["cancel", "乙项目"]]);
});

test("keeps a follow-up starter editable and shows only a completed background check", async () => {
  const { mount, calls, owner } = await hostFixture();
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  let check = null;
  host.fetch = async (path, options) => {
    const response = await original(path, options);
    if (path !== "/uno/overview") return response;
    return Response.json({ ...(await response.json()), watch_check: check });
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(screen.queryByText(/最近一次关注检查/), null);
  fireEvent.click(screen.getByRole("button", { name: "帮我持续关注一个项目" }));
  assert.equal(input.value, "帮我持续关注「青山项目」");
  assert.equal(
    input.value.slice(input.selectionStart, input.selectionEnd),
    "青山项目",
  );
  assert.equal(
    calls.some((x) => x.path === "/uno/ask"),
    false,
  );
  check = {
    checked_at: 1742000001,
    topics: ["青山项目"],
    matched: 2,
    limited: true,
  };
  fireEvent.click(screen.getByRole("button", { name: "刷新简报" }));
  await screen.findByText(
    /最近一次关注检查.*青山项目.*2 条相关更新.*部分记录未能检查/,
  );
  check = null;
  owner.token = "next-owner";
  act(() => window.dispatchEvent(new window.Event("qwenpaw:auth-changed")));
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(screen.queryByText(/最近一次关注检查/), null);
  assert.equal(screen.getByRole("textbox", { name: "向 Uno 提问" }).value, "");
});

test("stops one pending answer, preserves the draft and ignores its late response during an explicit retry", async () => {
  const { mount } = await hostFixture();
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const requests = [];
  host.fetch = (path, options) => {
    if (path !== "/uno/ask" || !JSON.parse(options.body).use_model)
      return original(path, options);
    return new Promise((resolve) => {
      requests.push({
        signal: options.signal,
        body: JSON.parse(options.body),
        answer: (answer) =>
          resolve(
            Response.json({
              mode: "model",
              answer,
              items: [],
              issues: [],
              limited: false,
              scope_revision: "synthetic",
              generated_at: 1742000001,
            }),
          ),
      });
    });
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
  fireEvent.change(input, { target: { value: "先查本地记录" } });
  click("发送");
  await screen.findByRole("button", { name: "查看来源 1" });
  click("使用全局模型");
  fireEvent.change(input, { target: { value: "继续比较实验结论" } });
  click("发送");
  await waitFor(() => assert.equal(requests.length, 1));
  fireEvent.change(input, { target: { value: "下一个问题的草稿" } });
  click("停止等待");
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(input.value, "下一个问题的草稿");
  assert.ok(screen.getByRole("button", { name: "查看来源 1" }));
  assert.ok(screen.getByText("已停止等待"));
  assert.equal(requests.length, 1);
  click("用全局模型重试原问题");
  await waitFor(() => assert.equal(requests.length, 2));
  assert.deepEqual(requests[1].body, requests[0].body);
  await act(() => requests[0].answer("迟到的旧答案"));
  assert.equal(screen.queryByText("迟到的旧答案"), null);
  assert.ok(screen.getByRole("button", { name: "停止等待" }));
  await act(() => requests[1].answer("本次重试的答案"));
  assert.ok(await screen.findByText("本次重试的答案"));
  assert.equal(screen.getByRole("log").querySelectorAll("article").length, 2);
  assert.equal(input.value, "下一个问题的草稿");
  assert.equal(screen.queryByRole("button", { name: "停止等待" }), null);
});

test("adds Uno to the host settings without replacing GenUI and verifies a preference by rereading it", async () => {
  const { mount, calls } = await hostFixture();
  mount("/uno");
  fireEvent.click(await screen.findByRole("link", { name: "Uno 设置" }));
  assert.ok(await screen.findByRole("heading", { name: "GenUI" }));
  const toggle = await screen.findByRole("switch", { name: "检索专家记忆" });
  assert.equal(
    screen.getByRole("switch", { name: "后台任务完成提醒" }).disabled,
    true,
  );
  fireEvent.click(toggle);
  await screen.findByText("Uno 设置已生效。");
  assert.equal(toggle.getAttribute("aria-checked"), "false");
  assert.deepEqual(
    calls.filter((c) => c.path === "/uno/settings").map((c) => c.method),
    ["GET", "PUT", "GET"],
  );
  fireEvent.click(screen.getByRole("button", { name: "打开 Uno" }));
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(
    screen.queryByRole("button", { name: "最近记录了哪些重要记忆？" }),
    null,
  );
});

test("keeps settings reachable without UGSci and composes with a late host registration", async () => {
  const { mount, registerUGSci, remove } = await hostFixture({
    ugsci: false,
    receipts: true,
  });
  mount("/settings/ugsci");
  assert.ok(await screen.findByRole("heading", { name: "UGSci 设置" }));
  assert.equal(
    (await screen.findByRole("switch", { name: "后台任务完成提醒" })).disabled,
    false,
  );
  act(registerUGSci);
  await screen.findByRole("heading", { name: "GenUI" });
  await screen.findByRole("switch", { name: "Uno 主动提醒" });
  assert.equal(screen.getAllByRole("heading", { name: "Uno" }).length, 1);
  act(() => remove("ugsci"));
  await screen.findByRole("switch", { name: "检索专家记忆" });
  assert.equal(screen.queryByRole("heading", { name: "GenUI" }), null);
});

test("clears old drafts on login changes and disposes registrations, wrappers, styles and badge listeners", async () => {
  const { mount, plugin, remove, menu, route, owner, calls } =
    await hostFixture();
  await plugin();
  assert.equal(
    menu.snapshot().filter((r) => r.id === "uno.assistant").length,
    1,
  );
  mount("/uno");
  const box = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  fireEvent.change(box, { target: { value: "不保留的草稿" } });
  owner.token = "second-synthetic-owner";
  act(() => window.dispatchEvent(new window.Event("qwenpaw:auth-changed")));
  const next = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(next.value, "");
  assert.equal(calls.filter((c) => c.path === "/uno/overview").length, 2);
  act(() => remove("uno"));
  assert.equal(
    route.snapshot().find((r) => r.path === "/uno"),
    undefined,
  );
  assert.equal(
    menu.snapshot().find((r) => r.id === "uno.assistant"),
    undefined,
  );
  await waitFor(() =>
    assert.equal(document.querySelector("style[data-uno-plugin]"), null),
  );
});

test("skips all registration on a host with built-in Uno", async () => {
  const { mount, calls, menu, route } = await hostFixture({ native: true });
  mount("/uno");
  assert.ok(screen.getByText("原生 Uno"));
  assert.equal(
    menu.snapshot().filter((m) => m.id === "uno.assistant").length,
    0,
  );
  assert.equal(route.snapshot().filter((r) => r.path === "/uno").length, 1);
  assert.equal(document.querySelector("style[data-uno-plugin]"), null);
  assert.equal(calls.length, 0);
});
test("plans a conversational cross-expert review, reconciles a lost confirmation and retries only the failed expert", async () => {
  const { mount, calls } = await hostFixture();
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const id = "a".repeat(32);
  const topic = "青山项目";
  const goal = "查清青山项目孔隙度为什么一份写18%，另一份写21%。";
  const path = "/uno/reviews/" + id;
  const source = { ...fixture, excerpt: "孔隙度为 18%。" };
  const second = {
    ...source,
    agent_id: "qa",
    agent_name: "数据专家",
    title: "温度校核",
    chat_id: "qa-chat",
    excerpt: "孔隙度为 21%。",
  };
  const member = (slot, evidence, assignment) => ({
    slot,
    agent_id: evidence.agent_id,
    agent_name: evidence.agent_name,
    assignment,
    status: "planned",
    attempt: 0,
    code: null,
    finding: null,
    items: [evidence],
  });
  const job = {
    id,
    topic,
    goal,
    created_at: 1742000000,
    scope_revision: "synthetic",
    status: "planned",
    summary: "",
    members: [
      member(1, source, "核对样品编号和孔隙度"),
      member(2, second, "核对压力和测量温度"),
    ],
  };
  const requests = [];
  let created = false;
  host.fetch = async (key, opts = {}) => {
    if (!key.startsWith("/uno/reviews")) return original(key, opts);
    const body = opts.body && JSON.parse(opts.body);
    requests.push({ key, method: opts.method || "GET", body });
    if (key === "/uno/reviews" && opts.method !== "POST")
      return Response.json({
        scope_revision: "synthetic",
        reviews: created ? [job] : [],
      });
    if (key === "/uno/reviews") {
      assert.deepEqual(
        { topic: body.topic, goal: body.goal, language: body.language },
        { topic, goal, language: "zh" },
      );
      assert.match(body.request_id, /^[a-f0-9]{32}$/);
      created = true;
    } else if (key.endsWith("/confirm")) {
      assert.deepEqual(body, {});
      job.status = "partial";
      Object.assign(job.members[0], {
        status: "completed",
        attempt: 1,
        finding: "样品测得 18% [1]",
      });
      Object.assign(job.members[1], {
        status: "failed",
        attempt: 1,
        code: "REVIEW_MODEL_TIMEOUT",
      });
      throw Error("lost response");
    } else if (key.endsWith("/members/2/retry")) {
      assert.deepEqual(body, { attempt: 1 });
      job.status = "completed";
      job.summary = "两份结果已返回。";
      Object.assign(job.members[1], {
        status: "completed",
        attempt: 2,
        code: null,
        finding: "需复核 21% 的温度 [1]",
      });
    } else assert.equal(key, path);
    return Response.json(job);
  };
  const first = mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
  fireEvent.change(input, { target: { value: goal } });
  click("发送");
  const subject = await screen.findByRole("textbox", { name: "复核项目" });
  assert.equal(subject.value, topic);
  assert.equal(
    screen.getByRole("textbox", { name: "复核问题（选填）" }).value,
    goal,
  );
  assert.equal(calls.filter((c) => c.path === "/uno/ask").length, 0);
  await screen.findByText("暂无复核记录。");
  assert.deepEqual(
    requests.map((r) => r.method),
    ["GET"],
  );
  click("生成分工");
  const confirm = await screen.findByRole("button", { name: "确认并启动复核" });
  assert.ok(screen.getByText("核对样品编号和孔隙度"));
  assert.ok(screen.getByText("核对压力和测量温度"));
  assert.ok(screen.getByText(/可能产生模型费用/));
  assert.deepEqual(
    requests.filter((r) => r.method === "POST").map((r) => r.key),
    ["/uno/reviews"],
  );
  fireEvent.click(confirm);
  await screen.findByText("请先查看最新状态，再决定是否重试。");
  assert.equal(
    screen.getByRole("button", { name: "确认并启动复核" }).disabled,
    true,
  );
  click("查看最新状态");
  await screen.findByText("这位专家的模型调用超时。");
  assert.equal(screen.queryByRole("button", { name: "重试实验专家" }), null);
  click("重试数据专家");
  await screen.findByText("两份结果已返回。");
  assert.deepEqual(
    requests.filter((r) => r.method === "POST").map((r) => r.key),
    ["/uno/reviews", path + "/confirm", path + "/members/2/retry"],
  );
  first.unmount();
  mount("/uno?review=" + id);
  await screen.findByText("两份结果已返回。");
  assert.equal(requests.filter((r) => r.method === "POST").length, 3);
  fireEvent.click(screen.getAllByRole("button", { name: "查看来源 1" })[1]);
  assert.ok(screen.getByText("孔隙度为 21%。"));
  assert.equal(
    screen
      .getByRole("link", { name: "打开原会话 · 温度校核" })
      .getAttribute("href"),
    "/chat/qa-chat?agent=qa&searchMessage=m%2F2",
  );
});

test("opens review history from Uno, leaves an explicit expert review editable, and clears revoked evidence", async () => {
  const { mount } = await hostFixture();
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const id = "b".repeat(32);
  const row = {
    id,
    topic: "旧项目",
    status: "completed",
    created_at: 1742000000,
  };
  let revoked = false;
  host.fetch = async (path, options = {}) => {
    if (!path.startsWith("/uno/reviews")) return original(path, options);
    assert.notEqual(options.method, "POST");
    if (path === "/uno/reviews")
      return Response.json({
        scope_revision: "synthetic",
        reviews: revoked ? [] : [row],
      });
    if (revoked)
      return Response.json(
        { detail: { reason: "UNO_REVIEW_SCOPE_CHANGED" } },
        { status: 409 },
      );
    return Response.json({
      ...row,
      goal: "",
      scope_revision: "synthetic",
      summary: "仅当前范围可见的结果",
      members: [
        {
          slot: 1,
          agent_id: "lab",
          agent_name: "实验专家",
          assignment: "核对记录",
          status: "completed",
          attempt: 1,
          code: null,
          finding: "已匹配 [1]",
          items: [fixture],
        },
        {
          slot: 2,
          agent_id: "qa",
          agent_name: "数据专家",
          assignment: "独立复核",
          status: "completed",
          attempt: 1,
          code: null,
          finding: "已对照",
          items: [],
        },
      ],
    });
  };
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
  click("专家复核");
  fireEvent.click(await screen.findByRole("button", { name: /旧项目/ }));
  await screen.findByText("仅当前范围可见的结果");
  revoked = true;
  click("查看最新状态");
  await screen.findByText(/专家或来源的可见范围已变更/);
  assert.equal(screen.queryByText("仅当前范围可见的结果"), null);
  click("返回 Uno 对话");
  const goal = "请两位专家复核「青山项目」的孔隙度差异";
  fireEvent.change(input, { target: { value: goal } });
  click("发送");
  const topic = await screen.findByRole("textbox", { name: "复核项目" });
  assert.equal(topic.value, "青山项目");
  assert.equal(
    screen.getByRole("textbox", { name: "复核问题（选填）" }).value,
    goal,
  );
});
