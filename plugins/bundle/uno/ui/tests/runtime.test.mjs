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
  missions = false,
  board = false,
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
            ...(board ? { watch_topics: [] } : {}),
            ...(missions ? { missions_enabled: true } : {}),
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
        if (board && path === "/uno/reviews?all=true")
          return Response.json({ scope_revision: owner.token, reviews: [] });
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

test("rechecks the review before exporting only verified quotes and continuing in an editable draft", async (t) => {
  const { mount, owner } = await hostFixture();
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const id = "d".repeat(32);
  const project = "青山项目";
  const goal = "核对两份记录的温度。";
  const row = {
    id,
    topic: project,
    goal,
    status: "partial",
    created_at: 1742000000,
    scope_revision: owner.token,
    summary: "一位专家已交付。",
    members: [
      {
        slot: 1,
        agent_id: "lab",
        agent_name: "实验专家",
        assignment: "核实样品",
        status: "completed",
        attempt: 1,
        finding: "[1] 第一批已校验。",
        items: [fixture],
      },
      {
        slot: 2,
        agent_id: "qa",
        agent_name: "数据专家",
        assignment: "核实方法",
        status: "failed",
        attempt: 1,
        code: "REVIEW_MODEL_TIMEOUT",
        finding: null,
        items: [
          { ...fixture, agent_id: "qa", excerpt: "未通过核对的输入材料" },
        ],
      },
    ],
  };
  let reads = 0;
  let revoked = false;
  let writes = 0;
  host.fetch = async (key, opts = {}) => {
    if (!key.startsWith("/uno/reviews")) return original(key, opts);
    if (opts.method === "POST") writes++;
    if (key !== "/uno/reviews/" + id)
      return Response.json({ scope_revision: owner.token, reviews: [row] });
    reads++;
    if (revoked)
      return Response.json(
        { detail: { reason: "UNO_REVIEW_SCOPE_CHANGED" } },
        { status: 409 },
      );
    return Response.json(row);
  };
  const files = [];
  const names = [];
  t.mock.method(URL, "createObjectURL", (blob) => {
    files.push(blob);
    return "blob:uno-test";
  });
  t.mock.method(window.HTMLAnchorElement.prototype, "click", function () {
    names.push(this.download);
  });
  const page = mount("/uno?review=" + id);
  const download = await screen.findByRole("button", { name: "下载复核报告" });
  assert.ok(screen.getByText("执行失败，缺少结果"));
  const before = reads;
  fireEvent.click(download);
  fireEvent.click(download);
  await waitFor(() => assert.equal(names.length, 1));
  assert.equal(reads, before + 1);
  assert.match(names[0], /^Uno-青山项目-[a-f0-9]+\.md$/);
  const partial = await files[0].text();
  assert.match(partial, /部分完成/);
  assert.match(partial, /仅核对引文/);
  assert.match(partial, /会话 c 1 · 消息 m\/2/);
  assert.match(partial, /REVIEW_MODEL_TIMEOUT/);
  assert.doesNotMatch(partial, /未通过核对的输入材料/);

  // A retry completed on another tab. The fresh receipt must be reviewed
  // before a second click can save it, and Markdown in sources stays inert.
  row.status = "completed";
  row.summary = "双方已交付。";
  const excerpt = "温度 25℃\n```\n![unexpected](https://example.invalid)";
  Object.assign(row.members[1], {
    status: "completed",
    attempt: 2,
    code: null,
    finding: "[1] " + excerpt,
    items: [
      {
        kind: "memory",
        agent_id: "qa",
        agent_name: "数据专家",
        title: "条件",
        path: "memo.md",
        line: 17,
        excerpt,
      },
    ],
  });
  fireEvent.click(download);
  await screen.findByText(/复核记录已更新/);
  assert.equal(files.length, 1);
  fireEvent.click(download);
  await waitFor(() => assert.equal(names.length, 2));
  const complete = await files[1].text();
  assert.match(complete, /双方已交付/);
  assert.ok(
    complete.includes(
      "````text\n条件\n记忆文件 memo.md · 行 17\n\n" + excerpt + "\n````",
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "继续复核" }));
  assert.equal(
    (await screen.findByRole("textbox", { name: "复核项目" })).value,
    project,
  );
  assert.equal(
    screen.getByRole("textbox", { name: "复核问题（选填）" }).value,
    goal,
  );
  assert.equal(writes, 0);
  page.unmount();

  mount("/uno?review=" + id);
  const again = await screen.findByRole("button", { name: "下载复核报告" });
  revoked = true;
  fireEvent.click(again);
  await screen.findByText(/专家或来源的可见范围已变更/);
  assert.equal(screen.queryByText("双方已交付。"), null);
  assert.equal(files.length, 2);
  assert.equal(writes, 0);
});

// Real plugin entry, registration, form events and review state. The transport
// models lost responses separately from rejected writes.
async function boardFixture({
  lost = false,
  missing = false,
  stale = false,
  progress = false,
} = {}) {
  const shell = await hostFixture({ board: true });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const records = new Map();
  const writes = [],
    reads = [];
  const list = () =>
    Array.from(records.values(), (r) => ({
      id: r.id,
      topic: r.topic,
      goal: r.goal,
      created_at: r.created_at,
      status: r.status,
      completed: progress
        ? r.members.filter((m) => m.status === "completed").length
        : r.status === "completed"
        ? 2
        : 0,
      failed: progress
        ? r.members.filter((m) => m.status === "failed").length
        : 0,
      total: 2,
      ...(progress && {
        archived: r.archived,
        attempts: r.members.map((m) => m.attempt),
      }),
    }));
  const receipt = (rows) =>
    Response.json({ scope_revision: shell.owner.token, reviews: rows });
  const reject = (status, reason) =>
    Response.json({ detail: { reason } }, { status });
  let denied = false;
  host.fetch = async (path, options = {}) => {
    const body = options.body && JSON.parse(options.body);
    if (options.method === "POST") writes.push({ path, body });
    if (path === "/uno/reviews?all=true" || (path === "/uno/reviews" && !body))
      return receipt(list());
    if (path === "/uno/reviews") {
      if (missing && body.topic === "缺资料")
        return reject(422, "UNO_REVIEW_NEEDS_TWO_EXPERTS");
      const entry = {
        id: body.request_id,
        topic: body.topic,
        goal: body.goal,
        status: "planned",
        created_at: 1742000000,
        scope_revision: shell.owner.token,
        summary: "待复核",
        ...(progress && { archived: false }),
        members: ["qa", "lab"].map((agent_id, i) => ({
          slot: i + 1,
          agent_id,
          agent_name: agent_id,
          attempt: 0,
          status: "planned",
          assignment: body.topic + " / " + agent_id,
          items: [{ ...fixture, agent_id }],
        })),
      };
      records.set(entry.id, entry);
      return Response.json(entry);
    }
    if (path === "/uno/review-batches/confirm") {
      if (stale && !denied) {
        denied = true;
        records.delete(body.ids[1]);
        return reject(409, "UNO_REVIEW_SCOPE_CHANGED");
      }
      const entries = body.ids.map((id) => records.get(id));
      for (const entry of entries) {
        entry.status = "completed";
        if (progress) entry.summary = entry.topic + "已核实原文";
        for (const m of entry.members)
          Object.assign(m, {
            status: "completed",
            attempt: 1,
            finding: "证据 [1]",
          });
      }
      if (lost) throw Error("response was lost");
      return receipt(entries);
    }
    if (path.startsWith("/uno/reviews/")) {
      const id = path.split("/").pop();
      reads.push(id);
      if (!records.has(id)) return reject(404, "UNO_REVIEW_NOT_FOUND");
      return Response.json(records.get(id));
    }
    return original(path, options);
  };
  shell.mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  const click = async (name) =>
    fireEvent.click(await screen.findByRole("button", { name }));
  const send = async (value) => {
    fireEvent.change(input, { target: { value } });
    await click("发送");
  };
  return { ...shell, input, click, send, reads, writes, records };
}

test("splits two review goals, checks a lost batch once and reopens the exact delivery from the work board", async () => {
  const { input, click, send, writes, reads, records } = await boardFixture({
    lost: true,
  });
  await click("使用全局模型");
  await send("复核「青山项目」的孔隙度；复核「北岸项目」的温度");
  assert.equal(
    screen.getByRole("textbox", { name: "复核问题 1" }).value,
    "复核「青山项目」的孔隙度",
  );
  assert.equal(
    screen.getByRole("textbox", { name: "复核问题 2" }).value,
    "复核「北岸项目」的温度",
  );
  assert.equal(writes.length, 0);
  await click("生成两项分工");
  const confirm = await screen.findByRole("button", { name: "确认并行复核" });
  assert.deepEqual(
    writes.map((w) => w.body.topic),
    ["青山项目", "北岸项目"],
  );
  assert.ok(
    writes.every((w) => w.path === "/uno/reviews" && w.body.language === "zh"),
  );
  assert.ok(!writes[0].body.goal.includes("北岸"));
  assert.ok(!writes[1].body.goal.includes("青山"));
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await click("核对两项状态");
  const ids = Array.from(records.keys());
  assert.deepEqual(writes.slice(2), [
    { path: "/uno/review-batches/confirm", body: { ids } },
  ]);
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.deepEqual(reads, ids);
  assert.equal(screen.getByRole("textbox", { name: "向 Uno 提问" }).value, "");
  assert.equal(input.isConnected, false);
  await click("事项工作台");
  await click("打开复核 · 北岸项目 · 已完成");
  await screen.findByRole("heading", { name: "北岸项目" });
  assert.equal(reads.at(-1), ids[1]);
  assert.equal(writes.length, 3);
});

test("repairs only a missing plan and replaces only a revoked receipt after rechecking both ids", async () => {
  const { click, send, writes, reads } = await boardFixture({
    missing: true,
    stale: true,
  });
  await send("并行复核「青山项目」和「缺资料」");
  await click("生成两项分工");
  await screen.findByText(/需要两位参与该项目/);
  assert.equal(screen.queryByRole("button", { name: "确认并行复核" }), null);
  fireEvent.change(screen.getByRole("textbox", { name: "项目名称 2" }), {
    target: { value: "北岸项目" },
  });
  await click("仅生成剩余分工");
  await click("确认并行复核");
  await screen.findByText(/专家或来源的可见范围已变更/);
  assert.equal(screen.queryByText("青山项目 / qa"), null);
  const original = writes[3].body.ids;
  await click("核对两项状态");
  await click("按当前资料重拟此项");
  assert.deepEqual(reads, original);
  await click("仅生成剩余分工");
  await click("确认并行复核");
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(writes.length, 6);
  assert.equal(writes[5].body.ids[0], original[0]);
  assert.notEqual(writes[5].body.ids[1], original[1]);
  assert.equal(writes[4].body.topic, "北岸项目");
});

test("groups active and completed work by topic, filters it and researches locally without replacing the draft", async () => {
  const { click, input, records, writes, owner } = await boardFixture();
  const topic = "青山项目";
  for (const [i, status] of ["completed", "failed", "running"].entries()) {
    const id = String(i).repeat(32);
    records.set(id, {
      id,
      topic,
      status,
      goal: ["测量记录", "重点差异", "实验批次"][i],
      created_at: 1742000000 + i,
    });
  }
  fireEvent.change(input, { target: { value: "未发送草稿" } });
  await click("事项工作台");
  await click("刷新复核进度");
  assert.equal(
    (await screen.findAllByRole("heading", { name: topic })).length,
    1,
  );
  await click(/待处理\s*1/);
  assert.ok(screen.getByText("重点差异"));
  assert.equal(screen.queryByText("测量记录"), null);
  await click(/全部\s*3/);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索事项" }), {
    target: { value: "测量" },
  });
  assert.equal(screen.queryByText("重点差异"), null);
  assert.ok(screen.getByText("测量记录"));
  await click("本地调研");
  await screen.findByRole("button", { name: "查看来源 1" });
  assert.deepEqual(writes, [
    {
      path: "/uno/ask",
      body: { question: "调研「青山项目」", language: "zh", use_model: false },
    },
  ]);
  assert.equal(input.value, "未发送草稿");
  owner.token = "changed";
  records.clear();
  act(() => window.dispatchEvent(new Event("qwenpaw:auth-changed")));
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(screen.queryByDisplayValue("未发送草稿"), null);
  await click("事项工作台");
  assert.equal(screen.queryByText("测量记录"), null);
});

test("runs two local research requests in parallel, isolates cancellation and opens review drafts without dispatching", async () => {
  const { mount, calls } = await hostFixture({
    board: true,
    answer: "已从专家记录核实",
  });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const pair = "同时调研「青山项目」和「北岸项目」";
  const requests = [];
  let release;
  let stoppedSignal;
  host.fetch = async (path, options) => {
    const response = await original(path, options);
    if (path !== "/uno/ask") return response;
    const request = JSON.parse(options.body);
    if (request.question === "已有对话") return response;
    requests.push(request);
    const first = request.question === "调研「青山项目」";
    const topic = first ? "青山项目" : "北岸项目";
    const answer = await response.json();
    function result(excerpt) {
      return Response.json({
        ...answer,
        research_brief: true,
        scoped: !!request.agent_ids,
        topic,
        limited: !first,
        issues: first ? [] : [{ code: "MEMORY_UNAVAILABLE", agent_id: "lab" }],
        answer:
          "项目研究简报 · " + topic + "\n工作记录\n[1] " + topic + "已核查",
        items: [{ ...fixture, title: topic + "记录", chat_id: topic, excerpt }],
      });
    }
    if (first && !release) {
      stoppedSignal = options.signal;
      return new Promise((resolve) => {
        release = () => resolve(result("过期的摘录"));
      });
    }
    return result(topic + "的摘录");
  };
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
  const send = (text) => {
    fireEvent.change(screen.getByRole("textbox", { name: "向 Uno 提问" }), {
      target: { value: text },
    });
    click("发送");
  };
  const page = mount("/uno");
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  send("已有对话");
  await screen.findByText(/已从专家记录核实/);
  click("使用全局模型");
  send(pair);
  const north = await screen.findByRole("tab", { name: "北岸项目" });
  fireEvent.click(north);
  await screen.findByRole("heading", { name: "项目研究简报 · 北岸项目" });
  assert.ok(screen.getByText(/未能读取记忆/));
  const expected = ["青山项目", "北岸项目"].map((topic) => ({
    question: "调研「" + topic + "」",
    language: "zh",
    use_model: false,
  }));
  assert.deepEqual(requests, expected);
  assert.equal(
    screen.queryByRole("button", { name: "并行交给专家复核" }),
    null,
  );
  click("查看来源 1");
  assert.equal(
    screen
      .getByRole("link", { name: "打开原会话 · 北岸项目记录" })
      .getAttribute("href"),
    "/chat/" +
      encodeURIComponent("北岸项目") +
      "?agent=lab&searchMessage=m%2F2",
  );
  fireEvent.keyDown(north, { key: "ArrowLeft" });
  click("停止等待");
  assert.equal(stoppedSignal.aborted, true);
  click("仅重试此项目");
  await screen.findByRole("heading", { name: "项目研究简报 · 青山项目" });
  await act(async () => release());
  click("查看来源 1");
  assert.ok(screen.getByText("青山项目的摘录"));
  assert.equal(screen.queryByText("过期的摘录"), null);
  assert.deepEqual(requests, [...expected, expected[0]]);
  click("并行交给专家复核");
  assert.equal(
    (await screen.findByRole("textbox", { name: "项目名称 1" })).value,
    "青山项目",
  );
  assert.equal(
    screen.getByRole("textbox", { name: "项目名称 2" }).value,
    "北岸项目",
  );
  for (const i of [1, 2])
    assert.equal(
      screen.getByRole("textbox", { name: "复核问题 " + i }).value,
      "",
    );
  assert.ok(
    calls
      .filter((c) => c.method === "POST")
      .every((c) => c.path === "/uno/ask"),
  );
  page.unmount();

  // A manually scoped search never expands to another expert or offers the pair.
  mount("/uno");
  const scope = await screen.findByRole("combobox", { name: "提问范围" });
  fireEvent.change(scope, { target: { value: "lab" } });
  send(pair);
  await screen.findByRole("heading", { name: "项目研究简报 · 青山项目" });
  fireEvent.click(screen.getByRole("tab", { name: "北岸项目" }));
  await screen.findByRole("heading", { name: "项目研究简报 · 北岸项目" });
  assert.equal(
    screen.queryByRole("button", { name: "并行交给专家复核" }),
    null,
  );
  assert.deepEqual(
    requests.slice(3),
    expected.map((body) => ({ ...body, agent_ids: ["lab"] })),
  );
});

test("keeps the two-project starter editable and only splits unambiguous project names", async () => {
  const { input, click, send, writes } = await boardFixture();
  await click("同时调研两个项目");
  assert.equal(input.value, "同时调研「青山项目」和「北岸项目」");
  assert.equal(
    input.value.slice(input.selectionStart, input.selectionEnd),
    "青山项目",
  );
  assert.equal(writes.length, 0);
  await send("帮我同时复核青山项目和北岸项目");
  assert.equal(
    screen.getByRole("textbox", { name: "项目名称 1" }).value,
    "青山项目",
  );
  assert.equal(
    screen.getByRole("textbox", { name: "项目名称 2" }).value,
    "北岸项目",
  );
  await click("返回 Uno 对话");
  await send("复核「青山项目」的压力和温度");
  assert.equal(
    (await screen.findByRole("textbox", { name: "复核项目" })).value,
    "青山项目",
  );
  assert.equal(
    screen.getByRole("textbox", { name: "复核问题（选填）" }).value,
    "复核「青山项目」的压力和温度",
  );
  assert.equal(writes.length, 0);
});

test("verifies review archives by rereading the original receipt and never restarts archived assignments", async () => {
  const { mount, owner } = await hostFixture({ board: true });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const id = "c".repeat(32);
  const path = "/uno/reviews/" + id;
  const row = {
    id,
    topic: "海棠项目",
    goal: "核对实验方法",
    status: "planned",
    archived: false,
    created_at: 1742000000,
    scope_revision: owner.token,
    summary: "请确认分工。",
    members: ["lab", "qa"].map((agent_id, i) => ({
      slot: i + 1,
      agent_id,
      agent_name: i ? "数据专家" : "实验专家",
      assignment: "核对资料",
      status: "planned",
      attempt: 0,
      items: [{ ...fixture, agent_id }],
    })),
  };
  const writes = [];
  let reads = 0;
  let release;
  host.fetch = async (key, opts = {}) => {
    if (key === "/uno/reviews")
      return Response.json({ scope_revision: owner.token, reviews: [row] });
    if (!key.startsWith(path)) return original(key, opts);
    if (opts.method !== "POST") {
      assert.equal(key, path);
      reads++;
      if (reads === 2)
        await new Promise((resolve) => {
          release = resolve;
        });
      if (reads === 3) throw Error("unavailable readback");
      return Response.json(row);
    }
    const body = JSON.parse(opts.body);
    writes.push({ key, body });
    if (writes.length === 3) {
      row.status = "partial";
      Object.assign(row.members[0], {
        status: "completed",
        attempt: 1,
        finding: "[1] 第一批已校验。",
      });
      Object.assign(row.members[1], {
        status: "failed",
        attempt: 2,
        code: "REVIEW_MODEL_TIMEOUT",
      });
      return Response.json(
        { detail: { reason: "UNO_REVIEW_ARCHIVE_STALE" } },
        { status: 409 },
      );
    }
    row.archived = body.archived;
    if (writes.length !== 1) throw Error("lost archive response");
    return Response.json({
      scope_revision: owner.token,
      review: { ...row, total: 2, completed: 0, failed: 0, attempts: [0, 0] },
    });
  };
  const button = (name) => screen.getByRole("button", { name });
  const click = (name) => fireEvent.click(button(name));
  mount("/uno?review=" + id);
  const archive = await screen.findByRole("button", { name: "归档这项复核" });
  fireEvent.click(archive);
  fireEvent.click(archive);
  await waitFor(() => assert.equal(typeof release, "function"));
  assert.equal(screen.queryByRole("button", { name: "恢复这项复核" }), null);
  assert.equal(button("确认并启动复核").disabled, true);
  await act(async () => release());
  await screen.findByText(/已归档，当前只读/);
  assert.equal(button("确认并启动复核").disabled, true);
  assert.equal(button("另建复核草稿").disabled, false);
  click("恢复这项复核");
  await screen.findByText("请先查看最新状态，再决定是否重试。");
  assert.equal(button("恢复这项复核").disabled, true);
  click("查看最新状态");
  await screen.findByRole("button", { name: "归档这项复核" });
  assert.equal(button("确认并启动复核").disabled, false);
  assert.equal(writes.length, 2);
  click("归档这项复核");
  await screen.findByText(/复核状态或尝试次数已变化/);
  assert.equal(button("重试数据专家").disabled, false);
  click("归档这项复核");
  await screen.findByText(/已核实归档状态/);
  assert.equal(button("重试数据专家").disabled, true);
  assert.equal(button("下载复核报告").disabled, false);
  assert.equal(reads, 6);
  click("继续复核");
  assert.equal(
    (await screen.findByRole("textbox", { name: "复核项目" })).value,
    row.topic,
  );
  assert.equal(
    screen.getByRole("textbox", { name: "复核问题（选填）" }).value,
    row.goal,
  );
  assert.equal(reads, 7);
  assert.deepEqual(
    writes,
    [true, false, true, true].map((archived, i) => ({
      key: path + "/archive",
      body: {
        archived,
        expected_status: i === 3 ? "partial" : "planned",
        expected_attempts: i === 3 ? [1, 2] : [0, 0],
      },
    })),
  );
});

async function preparedPair() {
  const shell = await boardFixture({ progress: true });
  const { click, send, records, input } = shell;
  await send("并行复核「青山项目」和「北岸项目」");
  await click("生成两项分工");
  await screen.findByRole("button", { name: "确认并行复核" });
  await click("返回 Uno 对话");
  fireEvent.change(input, { target: { value: "未发出的另一个问题" } });
  await click("事项工作台");
  const pick = async (topic, kind = "复核") =>
    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "选择" + kind + " · " + topic,
      }),
    );
  const [a, b] = Array.from(records.values());
  await screen.findByRole("checkbox", { name: "选择复核 · 青山项目" });
  return { ...shell, a, b, pick };
}

test("reopens two saved plans by id and reports their checked results in chat without replacing the draft", async () => {
  const { a, b, pick, click, writes, reads, input } = await preparedPair();
  await pick(b.topic);
  assert.equal(
    screen.getByRole("button", { name: "核对所选分工" }).disabled,
    true,
  );
  await pick(a.topic);
  await click("核对所选分工");
  await screen.findByText("青山项目 / qa");
  assert.deepEqual(reads, [b.id, a.id]);
  assert.equal(writes.length, 2);
  await click("确认并行复核");
  await screen.findByText("北岸项目已核实原文");
  const report = screen.getByRole("region", { name: "复核汇报" });
  assert.ok(report.textContent.includes("青山项目已核实原文"));
  fireEvent.click(report.querySelector("summary"));
  assert.equal(report.querySelector("details").open, true);
  assert.equal(report.querySelectorAll("blockquote").length, 4);
  assert.ok(
    report.querySelector("blockquote").textContent.includes("第一批已校验。"),
  );
  assert.deepEqual(writes.slice(2), [
    { path: "/uno/review-batches/confirm", body: { ids: [b.id, a.id] } },
  ]);
  assert.deepEqual(reads, [b.id, a.id, b.id, a.id]);
  assert.equal(input.value, "未发出的另一个问题");
  await click("收起复核汇报");
  await click("事项工作台");
  await pick(a.topic, "汇报");
  await pick(b.topic, "汇报");
  await click("查看所选汇报");
  await screen.findByText("青山项目已核实原文");
  assert.equal(
    screen.getByRole("region", { name: "复核汇报" }).querySelector("h3")
      .textContent,
    a.topic,
  );
  assert.deepEqual(reads.slice(4), [a.id, b.id]);
  assert.equal(writes.length, 3);
  assert.equal(input.value, "未发出的另一个问题");
});

test("shows only verified quotes in partial reports and drops withdrawn sources on a fresh read", async () => {
  const { a, b, pick, click, writes, reads } = await preparedPair();
  for (const r of [a, b]) {
    r.status = "partial";
    r.summary = r.topic + "有一份结果";
    Object.assign(r.members[0], {
      attempt: 1,
      status: "completed",
      finding: "[1] 第一批已校验。",
    });
    Object.assign(r.members[1], {
      attempt: 1,
      status: "failed",
      code: "REVIEW_MODEL_TIMEOUT",
    });
    r.members[1].items[0].excerpt = "未交回的资料不可显示";
  }
  await click("刷新复核进度");
  await pick(a.topic, "汇报");
  await pick(b.topic, "汇报");
  await click("查看所选汇报");
  await screen.findByText("北岸项目有一份结果");
  const report = screen.getByRole("region", { name: "复核汇报" });
  assert.equal(report.querySelectorAll("blockquote").length, 2);
  assert.ok(!report.textContent.includes("未交回的资料不可显示"));
  assert.equal(
    screen.getAllByRole("button", { name: "查看失败原因与重试选项" }).length,
    2,
  );
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  host.fetch = (path, opts) =>
    path === "/uno/reviews/" + a.id
      ? Promise.resolve(
          Response.json(
            { detail: { reason: "UNO_REVIEW_SCOPE_CHANGED" } },
            { status: 409 },
          ),
        )
      : original(path, opts);
  await click("事项工作台");
  await click("刷新复核进度");
  await screen.findByText(/专家或来源的可见范围已变更/);
  await click("收起事项工作台");
  assert.equal(screen.queryByText("青山项目有一份结果"), null);
  assert.equal(
    screen
      .getByRole("region", { name: "复核汇报" })
      .querySelectorAll("blockquote").length,
    1,
  );
  assert.deepEqual(reads, [a.id, b.id, b.id]);
  assert.equal(writes.length, 2);
});

test("drops archived selections on refresh and refuses an archive race when reopening two saved plans", async () => {
  const { a, b, pick, click, writes, reads, records } = await preparedPair();
  await pick(a.topic);
  await pick(b.topic);
  const c = { ...a, topic: "海棠项目", id: "e".repeat(32) };
  records.set(c.id, c);
  await click("刷新复核进度");
  assert.equal(
    (await screen.findByRole("checkbox", { name: "选择复核 · 海棠项目" }))
      .disabled,
    true,
  );
  a.archived = true;
  await click("刷新复核进度");
  await screen.findByRole("button", { name: /归档\s*1/ });
  assert.equal(
    screen.queryByRole("checkbox", { name: "选择复核 · 青山项目" }),
    null,
  );
  assert.ok(screen.getByRole("button", { name: "核对所选分工" }).disabled);
  await click(/归档\s*1/);
  assert.ok(
    screen.getByRole("button", { name: "打开复核 · 青山项目 · 待确认" }),
  );
  assert.equal(
    screen.queryByRole("button", { name: /打开复核 · 北岸项目/ }),
    null,
  );
  assert.equal(screen.queryByRole("checkbox"), null);
  await click(/全部\s*2/);
  await pick(b.topic);
  await pick(c.topic);
  b.archived = true;
  await click("核对所选分工");
  await screen.findByText(/有事项已归档/);
  assert.equal(screen.queryByRole("button", { name: "确认并行复核" }), null);
  assert.deepEqual(reads, [b.id, c.id]);
  assert.equal(writes.length, 2);
});

test("withholds a mismatched attempt, rechecks only that report and discards late results after account changes", async () => {
  const { a, b, pick, click, reads, writes, owner, records } =
    await preparedPair();
  await pick(a.topic);
  await pick(b.topic);
  await click("核对所选分工");
  await screen.findByRole("button", { name: "确认并行复核" });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  let mismatch = true,
    release;
  host.fetch = async (path, opts) => {
    const response = await original(path, opts);
    if (path !== "/uno/reviews/" + a.id) return response;
    if (mismatch) {
      const row = await response.json();
      row.members[0].attempt++;
      return Response.json(row);
    }
    await new Promise((resolve) => {
      release = resolve;
    });
    return response;
  };
  await click("确认并行复核");
  await screen.findByText("北岸项目已核实原文");
  assert.equal(screen.queryByText("青山项目已核实原文"), null);
  mismatch = false;
  await click("重新读取");
  await waitFor(() => assert.equal(typeof release, "function"));
  assert.deepEqual(reads, [a.id, b.id, a.id, b.id, a.id]);
  records.clear();
  owner.token = "other";
  act(() => window.dispatchEvent(new Event("qwenpaw:auth-changed")));
  await act(async () => release());
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  assert.equal(screen.queryByRole("region", { name: "复核汇报" }), null);
  assert.equal(screen.queryByText("青山项目已核实原文"), null);
  assert.equal(writes.length, 3);
});

async function mountMissionFlow({ loseStart = false } = {}) {
  const { mount, owner } = await hostFixture({ board: true, missions: true });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const steps = [
    { kind: "research", instruction: "青山项目", agent_id: "", depends_on: [] },
    {
      kind: "write",
      instruction: "分析岩心",
      agent_id: "lab",
      depends_on: [1],
    },
    {
      kind: "write",
      instruction: "核对温度",
      agent_id: "lab",
      depends_on: [1],
    },
    {
      kind: "synthesize",
      instruction: "形成汇报",
      agent_id: "lab",
      depends_on: [2],
    },
  ];
  const root = "/uno/missions";
  const posts = [];
  const reads = [];
  let job;
  host.fetch = async (path, opts = {}) => {
    if (!path.startsWith(root)) return original(path, opts);
    const body = opts.body && JSON.parse(opts.body);
    if (opts.method === "POST") posts.push({ path, body });
    else reads.push(path);
    if (path === root + "/plan")
      return Response.json({ steps, scope_revision: owner.token });
    if (path === root && opts.method !== "POST")
      return Response.json({
        missions: job ? [job] : [],
        scope_revision: owner.token,
      });
    if (path === root) {
      job = {
        id: body.request_id,
        goal: body.goal,
        language: body.language,
        scope_revision: body.scope_revision,
        total: body.steps.length,
        completed: 0,
        failed: 0,
        status: "queued",
        archived: false,
        version: 1,
        created_at: 1742000000,
        updated_at: 1742000001,
        steps: body.steps.map((step, i) => ({
          ...step,
          slot: i + 1,
          status: "pending",
          attempt: 0,
          items: [],
          output: "",
        })),
      };
      if (body.auto_rounds) {
        Object.assign(job, {
          version: 8,
          total: 5,
          completed: 5,
          status: "paused",
          needs_input: true,
          autonomy: {
            original_steps: 4,
            delivery: 4,
            round_limit: body.auto_rounds,
            required_phrases: body.required_phrases,
            kept: false,
            checkpoints: [
              {
                slot: 5,
                decision: "ask",
                added: [],
                blocked: "input",
                guided: false,
              },
            ],
          },
        });
        job.steps.forEach((s) =>
          Object.assign(s, {
            status: "completed",
            attempt: 1,
            output: "原稿" + s.slot,
            items: s.slot === 1 ? [fixture] : [],
          }),
        );
        job.steps.push({
          kind: "check",
          agent_id: "lab",
          instruction: "核对目标",
          slot: 5,
          output: "请明确取样区域",
          depends_on: [4, 2, 3],
          status: "completed",
          attempt: 1,
          items: [],
        });
      }
      if (loseStart) throw Error("lost creation response");
      return Response.json(job);
    }
    const detail = root + "/" + job.id;
    if (path === detail + "/schedule")
      return Response.json({
        id: job.id,
        frequency: "off",
        version: 0,
        scope_revision: owner.token,
      });
    if (path === detail + "/actions") {
      job.version++;
      if (body.action === "amend") {
        const target = job.steps[body.step - 1];
        job.autonomy.amendments = [
          {
            slot: body.step,
            original: target.instruction,
            instruction: body.instruction,
          },
        ];
        target.instruction = body.instruction;
        return Response.json(job);
      }
      if (body.action === "guide" || body.action === "keep") {
        job.status = "completed";
        job.needs_input = false;
        if (body.action === "guide") {
          const check = job.autonomy.checkpoints[0];
          check.guided = true;
          check.added = [6, 7];
          job.autonomy.checkpoints.push({
            slot: 7,
            decision: "finish",
            added: [],
            blocked: null,
            guided: false,
          });
          job.autonomy.delivery = 6;
          job.autonomy.round_limit = 1;
          job.total = job.completed = 7;
          job.steps.push(
            {
              ...job.steps[3],
              slot: 6,
              instruction: body.guidance,
              output: "终稿保留原稿及取样区域",
              depends_on: [4, 5, 2, 3],
            },
            {
              ...job.steps[4],
              slot: 7,
              output: "取样范围完整",
              depends_on: [6, 4, 2, 3],
            },
          );
        } else job.autonomy.kept = true;
        throw Error("lost intervention receipt");
      }
      if (body.action === "pause") job.status = "paused";
      if (body.action === "resume") job.status = "running";
      if (body.action === "retry") {
        job.status = "completed";
        job.completed = job.total;
        job.failed = 0;
        if (job.autonomy) job.autonomy.checkpoints[0].decision = "finish";
        job.steps.slice(1).forEach((step, i) =>
          Object.assign(step, {
            status: "completed",
            attempt: i === 0 ? 2 : 1,
            output: "补齐分工 " + (i + 2),
            code: null,
          }),
        );
        throw Error("lost retry response");
      }
    } else assert.equal(path, detail);
    return Response.json(job);
  };
  const button = (name) => screen.getByRole("button", { name });
  const click = (name) => fireEvent.click(button(name));
  const field = (name) => screen.getByRole("textbox", { name });
  mount("/uno");
  fireEvent.click(await screen.findByRole("button", { name: "安排任务" }));
  const goal = "调研「青山项目」，分析岩心、核对温度，再形成汇报";
  fireEvent.change(await screen.findByRole("textbox", { name: "任务目标" }), {
    target: { value: goal },
  });
  return { button, click, field, goal, posts, reads, root, job: () => job };
}

async function confirmMissionPlan() {
  const confirm = screen.getByRole("button", { name: "确认并执行" });
  assert.equal(confirm.disabled, false);
  // Let React commit the asynchronous route transition and the receipt read
  // before querying controls. The editor has a large accessibility tree.
  await act(async () => {
    fireEvent.click(confirm);
  });
  await screen.findByRole("heading", { name: "任务详情" });
}

test("edits a local mission plan without losing dependency identity and reconciles a lost start receipt", async () => {
  const { button, click, field, goal, posts, reads, root, job } =
    await mountMissionFlow({ loseStart: true });
  click("本地拆分");
  await screen.findByRole("textbox", { name: "步骤 1 指令" });
  assert.equal(button("上移步骤 2").disabled, true);
  click("上移步骤 3");
  assert.equal(field("步骤 2 指令").value, "核对温度");
  assert.equal(
    screen.getByRole("checkbox", { name: "步骤 4 依赖步骤 3" }).checked,
    true,
  );
  fireEvent.click(screen.getByRole("checkbox", { name: "步骤 4 依赖步骤 2" }));
  fireEvent.change(field("步骤 3 指令"), {
    target: { value: "分析岩心孔隙度" },
  });
  click("添加步骤");
  assert.equal(button("确认并执行").disabled, true);
  fireEvent.change(screen.getByRole("combobox", { name: "步骤 5 专家" }), {
    target: { value: "lab" },
  });
  fireEvent.change(field("步骤 5 指令"), { target: { value: "检查最终结果" } });
  assert.equal(button("确认并执行").disabled, false);
  click("删除步骤 5");
  assert.deepEqual(posts, [
    { path: root + "/plan", body: { goal, language: "zh", smart: false } },
  ]);
  await confirmMissionPlan();
  await screen.findByRole("button", { name: "暂停任务" });
  const input = posts[1].body;
  assert.equal(posts.length, 2);
  assert.equal(posts[1].path, root);
  assert.equal(input.scope_revision, "synthetic");
  assert.match(input.request_id, /^[0-9a-f]{32}$/);
  assert.equal(input.steps.length, 4);
  assert.equal(input.steps[2].instruction, "分析岩心孔隙度");
  assert.deepEqual([...input.steps[3].depends_on].sort(), [2, 3]);
  assert.equal(
    reads.filter((p) => p === root + "/" + job().id).length >= 2,
    true,
  );
});

test("pauses and resumes a mission, retries only the failed step and blocks changed sources", async () => {
  const { button, click, posts, root, job } = await mountMissionFlow();
  click("智能规划");
  await screen.findByRole("button", { name: "确认并执行" });
  assert.equal(posts.length, 1);
  assert.equal(posts[0].body.smart, true);
  await confirmMissionPlan();
  await screen.findByRole("button", { name: "暂停任务" });
  click("暂停任务");
  await screen.findByRole("button", { name: "继续执行" });
  click("继续执行");
  await screen.findByRole("button", { name: "暂停任务" });
  const record = job();
  Object.assign(record, {
    status: "failed",
    completed: 1,
    failed: 1,
    version: 4,
  });
  Object.assign(record.steps[0], {
    status: "completed",
    attempt: 1,
    items: [fixture],
    output: "[1] 已核对来源",
  });
  Object.assign(record.steps[1], {
    status: "failed",
    attempt: 1,
    code: "UNO_MISSION_MODEL_TIMEOUT",
  });
  click("刷新任务状态");
  const retry = await screen.findByRole("button", { name: "重试步骤 2" });
  assert.equal(screen.queryByRole("button", { name: "重试步骤 1" }), null);
  fireEvent.click(retry);
  fireEvent.click(retry);
  const save = await screen.findByRole("button", { name: "下载交付文件" });
  assert.equal(save.disabled, false);
  assert.ok(screen.getByText("补齐分工 2"));
  assert.deepEqual(
    posts.slice(2),
    [
      { action: "pause", version: 1 },
      { action: "resume", version: 2 },
      { action: "retry", version: 4, step: 2 },
    ].map((body) => ({ path: root + "/" + record.id + "/actions", body })),
  );
  Object.assign(record.steps[0], {
    code: "UNO_MISSION_SOURCE_CHANGED",
    output: "",
    items: [],
  });
  click("刷新任务状态");
  await screen.findByText("结果已隐藏");
  assert.equal(save.disabled, true);
  assert.equal(screen.queryByText(/已核对来源/), null);
});

test("mission reuse copies only editable assignments into a new confirmation", async () => {
  const { button, click, field, goal, posts, job } = await mountMissionFlow();
  click("本地拆分");
  await screen.findByRole("button", { name: "确认并执行" });
  const summary = screen.getByRole("list", { name: "模型执行专家" });
  assert.match(summary.textContent, /实验专家/);
  await confirmMissionPlan();
  await screen.findByRole("button", { name: "暂停任务" });
  const old = job();
  old.status = "completed";
  old.completed = 4;
  old.version++;
  old.steps.forEach((s) =>
    Object.assign(s, {
      attempt: 1,
      status: "completed",
      output: "旧资料" + s.slot,
      items: s.slot === 1 ? [fixture] : [],
    }),
  );
  click("刷新任务状态");
  await screen.findByRole("button", { name: "下载交付文件" });
  click("沿用分工再安排");
  await screen.findByRole("button", { name: "确认并执行" });
  assert.equal(field("任务目标").value, goal);
  assert.equal(button("确认并执行").disabled, false);
  assert.equal(screen.queryByText("旧资料2"), null);
  assert.equal(posts.length, 2);
  click("删除步骤 3");
  const expert = screen.getByRole("combobox", { name: "步骤 2 专家" });
  fireEvent.change(expert, { target: { value: "" } });
  assert.equal(button("确认并执行").disabled, true);
  fireEvent.change(expert, { target: { value: "lab" } });
  fireEvent.change(field("步骤 2 指令"), { target: { value: "另写孔隙度" } });
  await confirmMissionPlan();
  await screen.findByRole("button", { name: "暂停任务" });
  assert.equal(posts.length, 3);
  const input = posts[2].body;
  assert.notEqual(input.request_id, old.id);
  assert.equal(input.steps.length, 3);
  assert.equal(input.steps[1].instruction, "另写孔隙度");
  for (const step of input.steps)
    assert.deepEqual(Object.keys(step).sort(), [
      "agent_id",
      "depends_on",
      "instruction",
      "kind",
    ]);
});

async function mountProjectFlow() {
  const { mount, owner } = await hostFixture({ missions: true, board: true });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const job = {
    id: "a".repeat(32),
    goal: "调研「青山项目」",
    status: "completed",
    total: 1,
    completed: 1,
    failed: 0,
    created_at: 1742000000,
    updated_at: 1742000010,
    version: 1,
    archived: false,
    scope_revision: owner.token,
    language: "zh",
    steps: [
      {
        kind: "research",
        slot: 1,
        agent_id: "",
        instruction: "青山项目",
        depends_on: [],
        attempt: 1,
        status: "completed",
        items: [fixture],
        output: "核对完毕",
      },
    ],
  };
  const first = {
    id: "e".repeat(32),
    topic: "青山项目",
    title: "青山",
    goal: "汇报",
    notes: "第一期完成",
    version: 0,
    archived: false,
    updated_at: 1742000000,
    mission_ids: [job.id],
  };
  const second = {
    ...first,
    id: "f".repeat(32),
    topic: "北岸项目",
    title: "北岸",
    mission_ids: [],
  };
  const projects = [first, second];
  const writes = [],
    exports = [];
  const state = {
    first,
    second,
    job,
    writes,
    exports,
    projectReads: 0,
    jobReads: 0,
  };
  const projectPath = "/uno/projects/" + first.id;
  const jobPath = "/uno/missions/" + job.id;
  host.fetch = async (path, opts = {}) => {
    if (path === "/uno/overview") {
      const data = await (await original(path, opts)).json();
      return Response.json({ ...data, projects_enabled: true });
    }
    if (path === "/uno/missions")
      return Response.json({ missions: [job], scope_revision: owner.token });
    if (path === jobPath) {
      state.jobReads++;
      return Response.json(job);
    }
    if (path.startsWith(jobPath + "/export/")) {
      exports.push(path);
      return new Response("project file", {
        headers: {
          "x-uno-job": job.id,
          "x-uno-scope": owner.token,
          "x-uno-version": String(job.version),
        },
      });
    }
    if (path === "/uno/projects") {
      state.projectReads++;
      return Response.json({ scope_revision: owner.token, projects });
    }
    if (path === projectPath || path === projectPath + "/move") {
      const body = JSON.parse(opts.body);
      writes.push({ path, body });
      const { scope_revision, version, ...changes } = body;
      assert.equal(opts.method, "POST");
      assert.equal(scope_revision, owner.token);
      assert.equal(version, first.version);
      first.version++;
      if (state.conflict) {
        state.conflict = false;
        first.notes = "他处改动";
        return Response.json(
          { detail: { reason: "UNO_PROJECT_STALE" } },
          { status: 409 },
        );
      }
      if (path === projectPath + "/move") {
        assert.deepEqual(changes, {
          mission_id: job.id,
          to_id: second.id,
          target_version: second.version,
        });
        first.mission_ids = [];
        second.mission_ids = [job.id];
        second.version++;
      } else Object.assign(first, changes);
      throw Error("lost project write response");
    }
    return original(path, opts);
  };
  mount("/uno");
  const click = async (name) => {
    const button = await screen.findByRole("button", { name });
    assert.equal(button.disabled, false);
    await act(async () => {
      fireEvent.click(button);
    });
  };
  const type = (name, value, role = "textbox") =>
    fireEvent.change(screen.getByRole(role, { name }), { target: { value } });
  await click("事项库");
  await click("青山");
  await screen.findByRole("heading", { name: "青山" });
  return { click, type, state, projectPath, jobPath };
}

test("reconciles lost project edits, archive and move receipts without replaying writes", async () => {
  const { click, type, state, projectPath } = await mountProjectFlow();
  const before = state.projectReads;
  await click("编辑事项");
  type("事项名称", "青山一期");
  type("长期目标", "厘清差异");
  type("事项笔记", "补齐第二期");
  await click("保存修改");
  screen.getByRole("heading", { name: "青山一期" });
  screen.getByText("补齐第二期");
  await click("归档事项");
  assert.equal(screen.queryByRole("button", { name: "编辑事项" }), null);
  assert.equal(screen.queryByRole("button", { name: "移动任务" }), null);
  assert.equal(screen.queryByRole("button", { name: "发起新任务" }), null);
  await click("恢复事项");
  await click("移动任务");
  type("移至事项", state.second.id, "combobox");
  await click("确认移动");
  screen.getByText("已移至北岸");
  assert.equal(screen.queryByRole("button", { name: state.job.goal }), null);
  assert.equal(state.projectReads, before + 4);
  assert.deepEqual(
    state.writes.map(({ path }) => path),
    [projectPath, projectPath, projectPath, projectPath + "/move"],
  );
  assert.deepEqual(
    state.writes.map(({ body }) => body.version),
    [0, 1, 2, 3],
  );
  assert.deepEqual(state.writes[0].body, {
    scope_revision: state.job.scope_revision,
    version: 0,
    title: "青山一期",
    goal: "厘清差异",
    notes: "补齐第二期",
  });
  await click("发起新任务");
  assert.equal(
    screen.getByRole("textbox", { name: "任务目标" }).value,
    "调研「青山项目」",
  );
});

test("preserves project note drafts across conflicts until the user explicitly overwrites", async () => {
  const { click, type, state } = await mountProjectFlow();
  state.conflict = true;
  await click("编辑事项");
  type("事项笔记", "保留草案");
  await click("保存修改");
  assert.equal(state.writes.length, 1);
  assert.equal(
    screen.getByRole("textbox", { name: "事项笔记" }).value,
    "保留草案",
  );
  screen.getByText(/他处改动/);
  await click("覆盖冲突并保存");
  screen.getByText("保留草案");
  assert.equal(state.writes.length, 2);
  assert.deepEqual(state.writes[1].body, {
    scope_revision: state.job.scope_revision,
    version: 1,
    notes: "保留草案",
  });
});

test("checks project membership and current sources before downloading each mission format", async (t) => {
  const { click, type, state, jobPath } = await mountProjectFlow();
  const files = [];
  t.mock.method(window.HTMLAnchorElement.prototype, "click", function () {
    files.push(this.download);
  });
  await click("交付文件");
  const before = state.projectReads;
  const formats = ["docx", "xlsx", "pptx", "md"];
  for (const format of formats) {
    type("导出格式", format, "combobox");
    await click("下载交付文件");
  }
  assert.deepEqual(
    state.exports,
    formats.map((f) => jobPath + "/export/" + f + "?version=1"),
  );
  assert.deepEqual(
    files,
    formats.map((f) => "Uno-aaaaaaaa." + f),
  );
  state.job.steps[0].code = "UNO_MISSION_SOURCE_CHANGED";
  await click("下载交付文件");
  screen.getByText(/调研原文已变化/);
  state.job.steps[0].code = null;
  state.first.mission_ids = [];
  state.second.mission_ids = [state.job.id];
  await click("下载交付文件");
  screen.getByText(/事项已有变化/);
  assert.equal(state.jobReads, 6);
  assert.equal(state.projectReads, before + 6);
  assert.equal(state.exports.length, 4);
  assert.equal(files.length, 4);
});

async function mountDispatchFlow() {
  const { mount, owner } = await hostFixture({ board: true });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const writes = [];
  const rows = [];
  host.fetch = async (path, opts = {}) => {
    if (path === "/uno/overview") {
      const result = await original(path, opts);
      return Response.json({
        ...(await result.json()),
        dispatch_enabled: true,
      });
    }
    if (!path.startsWith("/uno/dispatches")) return original(path, opts);
    if (opts.method !== "POST")
      return Response.json({ scope_revision: owner.token, dispatches: rows });
    const body = JSON.parse(opts.body);
    writes.push({ path, body });
    if (path === "/uno/dispatches") {
      rows.push({
        id: body.request_id,
        agent_id: body.agent_id,
        scope_revision: owner.token,
        status: "running",
        task_id: "task-7",
        chat_id: "chat-lab",
        title: body.instruction,
        created_at: 1755000000,
        output: "",
        tools: [],
        code: "",
      });
    } else {
      rows[0].status = "cancelled";
    }
    throw Error("Simulated lost reply");
  };
  const button = (name) => screen.getByRole("button", { name });
  const click = async (name) =>
    act(async () => {
      fireEvent.click(button(name));
    });
  mount("/uno");
  const input = await screen.findByRole("textbox", { name: "向 Uno 提问" });
  await screen.findByRole("button", { name: "专家执行" });
  fireEvent.change(input, { target: { value: "专家执行：查看说明文件" } });
  await click("发送");
  const command = screen.getByRole("textbox", { name: "执行指令" });
  assert.equal(command.value, "查看说明文件");
  fireEvent.change(screen.getByRole("combobox", { name: "执行专家" }), {
    target: { value: "lab" },
  });
  const check = screen.getByRole("checkbox", {
    name: "允许该专家在独立会话中执行此指令",
  });
  assert.equal(button("确认交给专家").disabled, true);
  fireEvent.click(check);
  assert.equal(button("确认交给专家").disabled, false);
  fireEvent.change(command, { target: { value: "重新查看说明文件" } });
  assert.equal(check.checked, false);
  assert.equal(writes.length, 0);
  fireEvent.click(check);
  await click("确认交给专家");
  assert.equal(writes.length, 1);
  return { click, rows, writes, owner };
}

test("confirms expert dispatches and reconciles lost responses before cancelling the original session", async () => {
  const { click, writes, rows } = await mountDispatchFlow();
  const task = rows[0];
  assert.match(task.id, /^[a-f0-9]{32}$/);
  assert.equal(writes[0].body.confirmed, true);
  assert.equal(writes[0].body.instruction, "重新查看说明文件");
  const link = screen.getByRole("link", { name: "打开专家会话" });
  assert.equal(link.getAttribute("href"), "/chat/chat-lab?agent=lab");
  await click("取消执行");
  assert.equal(writes.length, 1);
  await click("确认取消执行");
  assert.equal(writes.length, 2);
  assert.equal(writes[1].path, "/uno/dispatches/" + task.id + "/cancel");
  assert.equal(writes[1].body.task_id, task.task_id);
  screen.getByText("已取消");
  await click("重新读取执行记录");
  assert.equal(writes.length, 2);
  await click("返回对话");
  screen.getByRole("region", { name: "专家执行汇报" });
  screen.getByText("已取消");
  await click("查看执行记录");
  assert.equal(writes.length, 2);
});

test("withholds mismatched expert receipts and clears results when the account changes", async () => {
  const { click, rows, owner, writes } = await mountDispatchFlow();
  Object.assign(rows[0], {
    status: "completed",
    output: "这里是报告摘要",
    tools: ["read_file"],
  });
  await click("重新读取执行记录");
  screen.getByText("这里是报告摘要");
  screen.getByText(/工具调用.*read_file/);
  await click("返回对话");
  screen.getByText("这里是报告摘要");
  await click("查看执行记录");
  rows[0].scope_revision = "stale-account";
  await click("重新读取执行记录");
  assert.equal(screen.queryByText("这里是报告摘要"), null);
  assert.equal(screen.queryByRole("link", { name: "打开专家会话" }), null);
  rows.length = 0;
  owner.token = "new-owner";
  await act(async () => {
    window.dispatchEvent(new Event("qwenpaw:auth-changed"));
  });
  assert.equal(screen.queryByText("重新查看说明文件"), null);
  assert.equal(writes.length, 1);
});

async function mountMissionToolReview({ unsupported = false } = {}) {
  const { mount, owner } = await hostFixture({ board: true, missions: true });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const root = "/uno/missions";
  const tool = {
    kind: "dispatch",
    agent_id: "lab",
    instruction: "核对当前时间",
    depends_on: [],
  };
  const report = {
    kind: "synthesize",
    agent_id: "report",
    instruction: "汇总结果",
    depends_on: [1],
  };
  const state = {
    plan: [tool, report],
    plans: [],
    creates: [],
    requests: [],
    jobs: new Map(),
  };
  host.fetch = async (path, opts = {}) => {
    if (path === "/uno/overview") {
      const overview = await (await original(path, opts)).json();
      overview.dispatch_enabled = !unsupported;
      overview.agents.push({
        ...overview.agents[0],
        name: "报告专家",
        agent_id: "report",
      });
      return Response.json(overview);
    }
    if (!path.startsWith(root)) return original(path, opts);
    state.requests.push(path);
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (path === root + "/plan") {
      state.plans.push(body);
      return Response.json({
        scope_revision: owner.token,
        steps: state.plan,
        // Authorization never comes from planning, even if a model proposes it.
        dispatch_confirmations: [
          { slot: 1, agent_id: "lab", instruction: "核对当前时间" },
        ],
      });
    }
    if (path === root && !body)
      return Response.json({
        missions: [...state.jobs.values()],
        scope_revision: owner.token,
      });
    if (path === root) {
      state.creates.push(body);
      const job = {
        id: body.request_id,
        goal: body.goal,
        language: body.language,
        scope_revision: owner.token,
        version: 1,
        archived: false,
        total: body.steps.length,
        completed: 0,
        failed: 0,
        status: "queued",
        created_at: 1742000100,
        updated_at: 1742000101,
        steps: body.steps.map((step, i) => ({
          ...step,
          slot: i + 1,
          status: "pending",
          attempt: 0,
          output: "",
          items: [],
        })),
      };
      state.jobs.set(job.id, job);
      throw Error("lost tool mission confirmation response");
    }
    const job = state.jobs.get(path.slice(root.length + 1));
    if (job && !body) return Response.json(job);
    throw Error("Unexpected mission operation " + path);
  };
  const control = (name, role = "button") => screen.getByRole(role, { name });
  const click = async (name, role = "button") => {
    const button = await screen.findByRole(role, { name });
    assert.equal(button.disabled, false);
    await act(async () => {
      fireEvent.click(button);
    });
  };
  const change = (name, value, role = "textbox") =>
    fireEvent.change(control(name, role), { target: { value } });
  mount("/uno");
  await click("安排任务");
  change("任务目标", "专家执行：核对当前时间，然后汇总结果");
  return { state, root, tool, report, control, click, change };
}

test("requires fresh approval for exact tool instructions and cross-expert outputs in edited or reused plans", async () => {
  const { state, root, control, click, change } =
    await mountMissionToolReview();
  const approve = "允许专家执行以上工具指令";
  const share = "允许跨专家传递所选结果";
  await click("智能规划");
  assert.equal(state.plans[0].smart, true);
  assert.equal(control("步骤 1 类型", "combobox").value, "dispatch");
  assert.equal(control(approve, "checkbox").checked, false);
  await click(approve, "checkbox");
  assert.equal(control("确认并执行").disabled, true);
  await click(share, "checkbox");
  assert.equal(control("确认并执行").disabled, false);
  change("步骤 1 指令", "  调用 get_current_time 并报告时间  ");
  assert.equal(control(approve, "checkbox").checked, false);
  assert.equal(control(share, "checkbox").checked, false);
  const commands = control("工具指令清单", "list").textContent;
  assert.match(commands, /实验专家/);
  assert.match(commands, /调用 get_current_time 并报告时间/);
  await click(approve, "checkbox");
  await click(share, "checkbox");
  change("步骤 2 指令", "汇总执行时间");
  assert.equal(control(approve, "checkbox").checked, false);
  assert.equal(control(share, "checkbox").checked, false);
  change("步骤 2 类型", "dispatch", "combobox");
  assert.equal(
    screen.queryByRole("checkbox", { name: "步骤 2 依赖步骤 1" }),
    null,
  );
  assert.equal(screen.queryByRole("checkbox", { name: share }), null);
  await click(approve, "checkbox");
  await click("上移步骤 2");
  assert.equal(control(approve, "checkbox").checked, false);
  assert.equal(state.creates.length, 0);
  await click(approve, "checkbox");
  await confirmMissionPlan();
  assert.equal(state.creates.length, 1);
  const input = state.creates[0];
  assert.deepEqual(input.dispatch_confirmations, [
    { slot: 1, agent_id: "report", instruction: "汇总执行时间" },
    {
      slot: 2,
      agent_id: "lab",
      instruction: "调用 get_current_time 并报告时间",
    },
  ]);
  assert.deepEqual(
    input.steps.map((s) => s.depends_on),
    [[], []],
  );
  const job = state.jobs.get(input.request_id);
  Object.assign(job, { version: 2, status: "completed", completed: 2 });
  job.steps.forEach((step, i) =>
    Object.assign(step, {
      status: "completed",
      attempt: 1,
      output: "完成 " + i,
      dispatch_id: String(i + 1).repeat(32),
      chat_id: "tool session " + i,
      task_id: "task-" + i,
      tools: [i ? "get_current_time" : "read_file"],
    }),
  );
  await click("刷新任务状态");
  screen.getByText("get_current_time");
  const sessions = screen.getAllByRole("link", { name: "打开专家会话" });
  assert.deepEqual(
    sessions.map((link) => link.getAttribute("href")),
    [
      "/chat/tool%20session%200?agent=report",
      "/chat/tool%20session%201?agent=lab",
    ],
  );
  assert.equal(screen.queryByRole("button", { name: /定时运行/ }), null);
  assert.equal(
    state.requests.some((path) => path.endsWith("/schedule")),
    false,
  );
  assert.ok(
    state.requests.filter((path) => path === root + "/" + job.id).length >= 3,
  );
  await click("沿用分工再安排");
  assert.equal(control(approve, "checkbox").checked, false);
  assert.equal(control("确认并执行").disabled, true);
  assert.equal(state.creates.length, 1);
});

test("reruns only the failed tool assignment after rechecking its original receipt and side effects", async () => {
  const { state, root, tool, control, click } = await mountMissionToolReview();
  state.plan = [
    { kind: "research", agent_id: "", instruction: "青山", depends_on: [] },
    tool,
  ];
  await click("本地拆分");
  await click("允许专家执行以上工具指令", "checkbox");
  await confirmMissionPlan();
  const job = state.jobs.get(state.creates[0].request_id);
  Object.assign(job, { status: "failed", version: 3, completed: 1, failed: 1 });
  Object.assign(job.steps[0], {
    status: "completed",
    attempt: 1,
    output: "原文 [1]",
    items: [fixture],
  });
  Object.assign(job.steps[1], {
    status: "failed",
    attempt: 1,
    code: "UNO_DISPATCH_TIMEOUT",
    dispatch_id: "c".repeat(32),
    task_id: "prior-task",
    chat_id: "prior-chat",
    tools: ["get_current_time"],
  });
  await click("刷新任务状态");
  await click("重试步骤 2");
  assert.equal(control("确认重试步骤 2").disabled, true);
  assert.equal(
    control("打开专家会话", "link").getAttribute("href"),
    "/chat/prior-chat?agent=lab",
  );
  await click("确认已核对原会话和可能重复的操作", "checkbox");
  job.version++;
  await click("确认重试步骤 2");
  screen.getByText(/任务状态已变化/);
  assert.equal(state.creates.length, 1);
  await click("返回原任务");
  await click("重试步骤 2");
  await click("确认已核对原会话和可能重复的操作", "checkbox");
  await click("确认重试步骤 2");
  assert.equal(state.creates.length, 2);
  const next = state.creates[1];
  assert.notEqual(next.request_id, job.id);
  assert.deepEqual(next.steps, [tool]);
  assert.deepEqual(next.dispatch_confirmations, [
    { slot: 1, agent_id: tool.agent_id, instruction: tool.instruction },
  ]);
  assert.ok(state.requests.includes(root + "/" + next.request_id));
  assert.equal(
    state.requests.some((path) => path.endsWith("/actions")),
    false,
  );
});

test("blocks tool plans on unsupported hosts and rejects a tool step with upstream inputs", async () => {
  const { state, report, tool, click, control } = await mountMissionToolReview({
    unsupported: true,
  });
  await click("智能规划");
  screen.getByText(/当前宿主不支持工具派工/);
  assert.equal(screen.queryByRole("button", { name: "确认并执行" }), null);
  state.plan = [
    { ...report, depends_on: [] },
    { ...tool, depends_on: [1] },
  ];
  await click("本地拆分");
  screen.getByText(/无法核对任务回执/);
  state.plan = [{ ...report, depends_on: [] }];
  await click("本地拆分");
  assert.equal(
    control("步骤 1 类型", "combobox").querySelector(
      'option[value="dispatch"]',
    ),
    null,
  );
  assert.equal(
    screen.queryByRole("checkbox", { name: "允许专家执行以上工具指令" }),
    null,
  );
  assert.equal(state.creates.length, 0);
});

async function mountThread({ lost = false, coordinator = false } = {}) {
  const { mount, owner } = await hostFixture();
  const host = window.QwenPaw.host;
  const base = host.fetch.bind(host);
  const id = "8".repeat(32);
  const changes = [];
  const asks = [];
  const transcript = [];
  let active = null;
  let version = 0;
  const data = () => ({
    active,
    version,
    scope_revision: owner.token,
    threads: active
      ? [
          {
            id,
            title: "青山孔隙度",
            agent_id: "",
            count: transcript.length,
            updated_at: 1789000000,
            unavailable: false,
          },
        ]
      : [],
  });
  host.fetch = async (path, options = {}) => {
    if (path === "/uno/overview")
      return Response.json({
        ...(await (await base(path, options)).json()),
        threads_enabled: true,
        coordinator,
      });
    const body = options.body && JSON.parse(options.body);
    if (path === "/uno/threads") {
      if (body) {
        changes.push(body);
        assert.equal(body.expected, version);
        if (body.operation === "keep") {
          active = id;
          transcript.push(...body.turns);
        } else if (body.operation === "delete") {
          active = null;
          transcript.length = 0;
        }
        version++;
        if (lost) throw new TypeError("Lost write response");
      }
      return Response.json(data());
    }
    if (path.startsWith("/uno/threads/" + id + "?")) {
      return Response.json({
        id,
        version,
        scope_revision: owner.token,
        more: false,
        server_time: 1789000001,
        turns: transcript.map(({ request, result }, i) => ({
          position: i + 1,
          generated_at: 1789000000,
          request: { ...request, use_model: false },
          result: {
            ...result,
            history_tag: null,
            ...(coordinator ? { context_ref: "restored-" + i } : {}),
          },
        })),
      });
    }
    if (path.endsWith("/ask")) {
      const q = body.request || body;
      asks.push(q);
      const result = {
        ...(await (await base("/uno/ask", options)).json()),
        history_tag: "a".repeat(32),
        answer: q.question + " 已查到 [1]",
      };
      if (!body.request) return Response.json(result);
      transcript.push({ request: q, result });
      return Response.json({ saved: true, version: ++version, result });
    }
    return base(path, options);
  };
  const click = async (name) =>
    fireEvent.click(await screen.findByRole("button", { name }));
  const send = async (question) => {
    const box = await screen.findByRole("textbox", { name: "向 Uno 提问" });
    fireEvent.change(box, { target: { value: question } });
    await click("发送");
    await screen.findByText(question + " 已查到", { exact: false });
  };
  const view = mount("/uno");
  await waitFor(() =>
    assert.equal(
      screen.getByRole("button", { name: "保留对话" }).disabled,
      false,
    ),
  );
  await send("青山孔隙度");
  assert.equal(changes.length, 0);
  await click("保留对话");
  assert.equal(changes.length, 0);
  await click("确认保留并续聊");
  return { changes, asks, view, click, send, mount, owner };
}

test("restores opted-in Uno turns after remount and follows a selected earlier question without carrying model consent", async () => {
  const { changes, asks, view, click, send, mount } = await mountThread();
  await screen.findByRole("button", { name: "转到临时对话" });
  assert.equal(changes[0].turns[0].request.question, "青山孔隙度");
  view.unmount();
  mount("/uno");
  await screen.findByRole("button", { name: "接着这轮问" });
  assert.equal(asks.length, 1);
  await send("复核专家的其他项目");
  await click("接着这轮问");
  await screen.findByRole("button", { name: "取消指定追问" });
  await send("再详细一点");
  assert.deepEqual(asks[2].previous_questions, ["青山孔隙度"]);
  assert.equal(asks[2].use_model, false);
  assert.equal(screen.queryByRole("button", { name: "取消指定追问" }), null);
  await click("历史对话 1");
  await click("删除对话 青山孔隙度");
  assert.equal(changes.length, 1);
  await click("永久删除此对话");
  await screen.findByRole("button", { name: "保留对话" });
  assert.equal(screen.queryByText("青山孔隙度"), null);
  assert.equal(changes.length, 2);
});

test("rereads an uncertain Uno save once without resending questions and guards the transcript across account changes", async () => {
  const { changes, asks, click, owner } = await mountThread({ lost: true });
  await click("重新读取对话");
  await screen.findByRole("button", { name: "接着这轮问" });
  assert.equal(changes.length, 1);
  assert.equal(asks.length, 1);
  owner.token = "another";
  const original = window.QwenPaw.host.fetch;
  window.QwenPaw.host.fetch = (path, opts) =>
    path === "/uno/threads"
      ? Promise.resolve(
          Response.json({
            threads: [],
            version: 0,
            active: null,
            scope_revision: owner.token,
          }),
        )
      : original(path, opts);
  await act(async () => {
    window.dispatchEvent(new Event("qwenpaw:auth-changed"));
  });
  await screen.findByRole("button", { name: "保留对话" });
  assert.equal(screen.queryByText("青山孔隙度"), null);
  assert.equal(asks.length, 1);
});

async function mountAdaptiveFlow() {
  const flow = await mountMissionFlow();
  const { click, button, field, job, posts } = flow;
  click("本地拆分");
  const consent = await screen.findByRole("checkbox", { name: "允许自主推进" });
  assert.equal(consent.disabled, true);
  fireEvent.click(screen.getByRole("checkbox", { name: "步骤 4 依赖步骤 3" }));
  assert.equal(consent.disabled, false);
  assert.equal(consent.checked, false);
  fireEvent.click(consent);
  fireEvent.change(field("步骤 4 指令"), {
    target: { value: "综合整理研究简报" },
  });
  assert.equal(consent.checked, false);
  fireEvent.click(consent);
  const limit = screen.getByRole("combobox", { name: "最多修订轮次" });
  assert.equal(limit.value, "2");
  fireEvent.change(limit, { target: { value: "1" } });
  assert.ok(screen.getByText(/最多新增 4 个模型步骤/));
  const checks = field("必含文字（可选）");
  fireEvent.change(checks, { target: { value: "正文\n正文" } });
  assert.equal(button("确认并执行").disabled, true);
  fireEvent.change(checks, { target: { value: "  原稿  \n" } });
  assert.equal(posts.length, 1);
  await confirmMissionPlan();
  await screen.findByRole("button", { name: "按补充修订一轮" });
  assert.equal(posts[1].body.auto_rounds, 1);
  assert.deepEqual(posts[1].body.required_phrases, ["原稿"]);
  assert.equal(job().needs_input, true);
  assert.equal(screen.queryByRole("button", { name: "继续执行" }), null);
  assert.equal(screen.queryByRole("button", { name: "下载交付文件" }), null);
  return flow;
}

test("pins adaptive consent to the edited mission and continues a blocked revision without repeating the submission", async () => {
  const { button, posts, field, job } = await mountAdaptiveFlow();
  assert.ok(screen.getByText("已包含 原稿"));
  const guide = button("按补充修订一轮");
  assert.equal(guide.disabled, true);
  fireEvent.change(field("补充信息或调整方向"), {
    target: { value: "  仅限甲区  " },
  });
  fireEvent.click(guide);
  fireEvent.click(guide);
  await screen.findByRole("button", { name: "下载交付文件" });
  assert.equal(job().version, 9);
  assert.deepEqual(
    posts.slice(2).map((p) => p.body),
    [{ action: "guide", version: 8, guidance: "仅限甲区" }],
  );
  assert.equal(screen.queryByRole("button", { name: "定时运行" }), null);
  assert.ok(screen.getByText("已收尾"));
  assert.ok(screen.getByText(/按你的补充修改/));
  assert.equal(job().steps[0].attempt, 1);
});

test("keeps an unfinished draft only after explicit confirmation and forgets adaptive permissions on reuse", async () => {
  const { button, posts, click } = await mountAdaptiveFlow();
  click("保留当前稿");
  assert.equal(posts.length, 2);
  fireEvent.click(button("确认保留并结束"));
  await screen.findByText("已保留当前稿，仍有待核对项");
  assert.deepEqual(
    posts.slice(2).map((p) => p.body),
    [{ action: "keep", version: 8 }],
  );
  click("沿用分工再安排");
  const consent = await screen.findByRole("checkbox", { name: "允许自主推进" });
  assert.equal(consent.checked, false);
  assert.equal(screen.queryByRole("textbox", { name: "步骤 5 指令" }), null);
  fireEvent.click(consent);
  assert.equal(
    screen.getByRole("textbox", { name: "必含文字（可选）" }).value,
    "",
  );
  assert.equal(posts.length, 3);
});

test("rejects an adaptive receipt with an unexpected expert and hides revoked decisions", async () => {
  const { click, job, posts } = await mountAdaptiveFlow();
  const record = job();
  const gate = record.steps.at(-1);
  Object.assign(gate, { output: "", code: "UNO_MISSION_SOURCE_CHANGED" });
  click("刷新任务状态");
  await screen.findByText("结果已隐藏");
  assert.equal(screen.queryByText("请明确取样区域"), null);
  assert.equal(
    screen.queryByRole("textbox", { name: "补充信息或调整方向" }),
    null,
  );
  Object.assign(gate, { agent_id: "another", code: null, output: "不应展示" });
  click("刷新任务状态");
  await screen.findByText(/无法核对任务回执/);
  assert.equal(screen.queryByText("不应展示"), null);
  assert.equal(posts.length, 2);
});

function failAdaptiveStep(job, slot) {
  const record = job();
  const gate = record.autonomy.checkpoints[0];
  Object.assign(gate, { decision: null, blocked: null });
  Object.assign(record, {
    status: "failed",
    needs_input: false,
    failed: 1,
    completed: slot - 1,
    review_model: "changed",
  });
  for (const step of record.steps.slice(slot - 1)) {
    const failed = step.slot === slot;
    Object.assign(step, {
      status: failed ? "failed" : "pending",
      output: "",
      attempt: failed ? 1 : 0,
      code: failed
        ? slot === 5
          ? "UNO_MISSION_AUTO_MODEL_CHANGED"
          : "UNO_MISSION_MODEL_TIMEOUT"
        : null,
    });
  }
  return record;
}

test("saves an adaptive instruction in place and retries only after a separate action", async () => {
  const { job, field, button, click, posts } = await mountAdaptiveFlow();
  const failed = failAdaptiveStep(job, 2);
  const before = structuredClone(failed.steps);
  click("刷新任务状态");
  await screen.findByRole("button", { name: "调整步骤 2 的指令" });
  assert.ok(button("重试步骤 2").disabled);
  assert.equal(
    screen.queryByRole("button", { name: "调整步骤 1 的指令" }),
    null,
  );
  assert.equal(
    screen.queryByRole("button", { name: "调整步骤 5 的指令" }),
    null,
  );
  click("调整步骤 2 的指令");
  assert.ok(button("只保存本步").disabled);
  fireEvent.change(field("调整步骤 2 的指令"), {
    target: { value: "  只整理甲线  " },
  });
  click("只保存本步");
  await screen.findByText("步骤 2 的指令已更新，尚未执行。");
  assert.ok(screen.getByText("已调整 · 查看原指令"));
  assert.ok(button("重试步骤 2").disabled);
  assert.deepEqual(
    posts.slice(2).map((p) => p.body),
    [{ action: "amend", version: 8, step: 2, instruction: "只整理甲线" }],
  );
  assert.deepEqual(failed.steps[0], before[0]);
  assert.deepEqual(failed.steps[1], {
    ...before[1],
    instruction: "只整理甲线",
  });
  assert.deepEqual(failed.steps.slice(2), before.slice(2));
  failed.review_model = "matched";
  click("复查模型配置");
  await waitFor(() => assert.equal(button("重试步骤 2").disabled, false));
  assert.equal(posts.length, 3);
  click("重试步骤 2");
  await screen.findByRole("button", { name: "下载交付文件" });
  assert.deepEqual(
    posts.slice(3).map((p) => p.body),
    [{ action: "retry", version: 9, step: 2 }],
  );
  assert.deepEqual(failed.steps[0], before[0]);
});

test("locates a withheld timestamp on its own step and recovers a lost retry receipt", async () => {
  const { job, button, click, posts } = await mountAdaptiveFlow();
  const failed = failAdaptiveStep(job, 2);
  failed.review_model = "matched";
  failed.steps[0].output = "上游记录 2026-12-30 00:48:34";
  failed.steps[1].code = "UNO_MISSION_TIME_MISMATCH";
  const before = structuredClone(failed.steps[0]);
  click("刷新任务状态");
  const warning = await screen.findByText(/模型未按要求原样保留时间/);
  assert.ok(screen.getByRole("region", { name: "步骤 2" }).contains(warning));
  assert.ok(screen.getByText(/上游记录 2026-12-30 00:48:34/));
  assert.equal(button("重试步骤 2").disabled, false);
  assert.equal(posts.length, 2);
  click("重试步骤 2");
  await screen.findByText("补齐分工 2");
  assert.equal(screen.queryByText(/模型未按要求原样保留时间/), null);
  assert.deepEqual(
    posts.slice(2).map((p) => p.body),
    [{ action: "retry", version: 8, step: 2 }],
  );
  assert.deepEqual(failed.steps[0], before);
});

test("rechecks an adaptive reviewer before retrying the failed checkpoint", async () => {
  const { job, button, click, posts } = await mountAdaptiveFlow();
  job().steps[3].output = "没有关键内容";
  click("刷新任务状态");
  await screen.findByText("缺少 原稿");
  const failed = failAdaptiveStep(job, 5);
  click("刷新任务状态");
  await screen.findByText(/复查专家已切换模型/);
  assert.ok(button("重试步骤 5").disabled);
  assert.ok(screen.getByRole("link", { name: "打开专家管理" }));
  assert.equal(
    screen.queryByRole("button", { name: "调整步骤 5 的指令" }),
    null,
  );
  failed.review_model = "unavailable";
  click("复查模型配置");
  await screen.findByText(/暂时无法读取复查专家/);
  assert.ok(button("重试步骤 5").disabled);
  failed.review_model = "matched";
  click("复查模型配置");
  await screen.findByText(/已核对原模型配置/);
  assert.ok(screen.getByText(/现已恢复原配置/));
  assert.equal(button("重试步骤 5").disabled, false);
  assert.equal(posts.length, 2);
});

test("coordinator follows a rechecked saved answer by reference and never restores model consent", async () => {
  const { asks, view, mount, click, send } = await mountThread({
    coordinator: true,
  });
  await screen.findByRole("button", { name: "转到临时对话" });
  view.unmount();
  mount("/uno");
  await screen.findByRole("button", { name: "接着这轮问" });
  await send("核实另一件事");
  await click("接着这轮问");
  await send("把第二条改成两句话");
  assert.deepEqual(asks.at(-1), {
    question: "把第二条改成两句话",
    previous_questions: ["青山孔隙度"],
    context_ref: "restored-0",
    language: "zh",
    use_model: false,
  });
});

async function mountCoordinator({
  report = false,
  dispatch = true,
  goal = "调研「青山项目」",
} = {}) {
  const { mount, owner } = await hostFixture({ board: true, missions: true });
  const host = window.QwenPaw.host;
  const original = host.fetch.bind(host);
  const posts = [],
    reads = [];
  const job = {
    id: "e".repeat(32),
    scope_revision: owner.token,
    goal,
    version: 8,
    created_at: 1742000000,
    updated_at: 1742000001,
    archived: false,
    language: "zh",
    total: 2,
    status: "completed",
    completed: 2,
    failed: 0,
    requires_review: true,
    steps: [
      {
        kind: "research",
        instruction: "青山项目",
        slot: 1,
        agent_id: "lab",
        depends_on: [],
        status: "completed",
        attempt: 1,
        items: [fixture],
        output: "实验组读数 18%，对照组 21%。",
      },
      {
        kind: "check",
        instruction: "检查关键结果",
        slot: 2,
        agent_id: "lab",
        depends_on: [1],
        status: "completed",
        attempt: 1,
        items: [],
        output: "尚缺实验条件。",
        assessment: "changes_requested",
      },
    ],
  };
  const path = "/uno/missions/" + job.id;
  host.fetch = async (url, options = {}) => {
    const body = options.body && JSON.parse(options.body);
    if (options.method === "POST") posts.push({ url, body });
    else reads.push(url);
    if (url === "/uno/overview")
      return Response.json({
        ...(await (await original(url, options)).json()),
        coordinator: true,
        dispatch_enabled: dispatch,
      });
    if (url === "/uno/missions")
      return Response.json({
        missions: report ? [job] : [],
        scope_revision: owner.token,
      });
    if (url === "/uno/missions/plan")
      return Response.json({
        scope_revision: owner.token,
        steps: [
          {
            kind: "research",
            agent_id: body.agent_id || "",
            instruction: "青山项目",
            depends_on: [],
          },
        ],
      });
    if (url === "/uno/dispatches")
      return Response.json({ dispatches: [], scope_revision: owner.token });
    if (url === "/uno/reviews")
      return Response.json({ reviews: [], scope_revision: owner.token });
    if (url === path) return Response.json(job);
    if (url === path + "/schedule")
      return Response.json({
        id: job.id,
        scope_revision: owner.token,
        frequency: "off",
        at: null,
        last_id: null,
        version: 3,
      });
    if (url !== "/uno/ask") return original(url, options);
    if (body.question === "复查刚才的来源")
      return Response.json(
        { detail: { reason: "UNO_CONTEXT_CHANGED" } },
        { status: 409 },
      );
    const result = await (await original(url, options)).json();
    const table = body.question.includes("表格");
    const suggest = body.question === "帮我实际处理这件事";
    return Response.json({
      ...result,
      answer: "核对完成 " + posts.length,
      context_ref: "checked-turn-" + posts.length,
      ...(table
        ? {
            table: {
              columns: ["专家", "读数"],
              rows: [
                ["实验专家 [1]", "18%"],
                ["<img src=x>", "21%"],
              ],
            },
          }
        : {}),
      ...(suggest
        ? {
            mode: "model",
            suggestion: { kind: "dispatch", goal: body.question },
          }
        : {}),
    });
  };
  const button = (name) => screen.getByRole("button", { name });
  const field = (name) => screen.getByRole("textbox", { name });
  const click = (name) =>
    act(async () => {
      fireEvent.click(button(name));
    });
  const send = async (text) => {
    fireEvent.change(field("向 Uno 提问"), { target: { value: text } });
    await click("发送");
  };
  mount(report ? "/uno?mission=" + job.id : "/uno");
  if (report) {
    await screen.findByText(/验收意见建议修改/);
    await click("返回对话跟进");
    await screen.findByText("实验组读数 18%，对照组 21%。");
    assert.ok(screen.getByText(/验收建议修改，待人工核对/));
  }
  await screen.findByRole("textbox", { name: "向 Uno 提问" });
  return { posts, reads, job, path, send, click, button, field };
}

test("coordinator routes natural file work, reports, scoped plans and reviews into editable drafts only", async () => {
  const { send, click, button, field, posts } = await mountCoordinator();
  const brief =
    "帮我把青山项目的两份孔隙度记录整理成一页简报，标出分歧和下一步，给我 Word 文件。";
  await send(brief);
  assert.equal(field("任务目标").value, brief);
  await click("返回对话");
  for (const task of [
    "帮我复核青山项目的孔隙度",
    "帮我复核「青山项目」的孔隙度",
  ]) {
    await send(task);
    assert.equal(field("复核项目").value, "青山项目");
    await click("返回 Uno 对话");
  }
  const read = "先读一下项目里的 README，然后跑测试，最后给出修复建议";
  for (const task of [read, read + "？"]) {
    await send(task);
    assert.equal(field("任务目标").value, task);
    await click("返回对话");
  }
  fireEvent.change(screen.getByRole("combobox", { name: "提问范围" }), {
    target: { value: "lab" },
  });
  const command = "帮我打开项目文件然后检查一遍";
  for (const prefix of ["", "请让专家执行：", "/run "]) {
    await send(prefix + command);
    assert.equal(field("执行指令").value, command);
    assert.equal(
      screen.getByRole("combobox", { name: "执行专家" }).value,
      "lab",
    );
    assert.equal(button("确认交给专家").disabled, true);
    await click("返回对话");
  }
  await send("/plan " + read + "？");
  assert.equal(field("任务目标").value, read + "？");
  await click("返回对话");
  await send(read + "？");
  assert.equal(field("任务目标").value, read + "？");
  await click("本地拆分");
  const expert = screen.getByRole("combobox", { name: "步骤 1 专家" });
  assert.equal(expert.value, "lab");
  assert.equal(expert.disabled, true);
  assert.deepEqual(posts, [
    {
      url: "/uno/missions/plan",
      body: {
        goal: read + "？",
        agent_id: "lab",
        language: "zh",
        smart: false,
      },
    },
  ]);
});

test("coordinator carries checked context only, renders a safe cited table and requires approval for a suggestion", async () => {
  const { send, click, button, field, posts } = await mountCoordinator();
  await send("对照「青山项目」");
  await click("使用全局模型");
  await send("把上面这段话整理成表格");
  assert.deepEqual(posts[1].body, {
    question: "把上面这段话整理成表格",
    previous_questions: ["对照「青山项目」"],
    language: "zh",
    context_ref: "checked-turn-1",
    use_model: true,
    assist: true,
  });
  const table = screen.getByRole("table", { name: "答复表格" });
  assert.equal(table.rows.length, 3);
  assert.equal(table.rows[2].cells[0].textContent, "<img src=x>");
  assert.equal(table.querySelector("img"), null);
  fireEvent.click(table.querySelector("button"));
  assert.ok(screen.getByText("第一批已校验。"));
  fireEvent.click(screen.getAllByRole("button", { name: "接着这轮问" })[0]);
  await send("再详细一点");
  assert.equal(posts[2].body.context_ref, "checked-turn-1");
  assert.equal(posts[2].body.use_model, false);
  assert.equal(posts[2].body.assist, undefined);
  await click("使用全局模型");
  await send("帮我实际处理这件事");
  assert.equal(posts[3].body.context_ref, "checked-turn-3");
  await click("查看派工草稿");
  assert.equal(field("执行指令").value, "帮我实际处理这件事");
  assert.equal(button("确认交给专家").disabled, true);
  assert.deepEqual(
    posts.map((p) => p.url),
    Array(4).fill("/uno/ask"),
  );
});

test("coordinator keeps a mission follow-up local to its ID and opens a weekly draft without changing the schedule", async () => {
  const { job, send, click, posts, reads, path, button } =
    await mountCoordinator({ report: true });
  const question = "把刚才那份报告改成三条结论，保留两个数值。";
  await click("使用全局模型");
  await send(question);
  const mission_ref = { id: job.id, version: job.version };
  assert.deepEqual(posts[0].body, {
    question,
    mission_ref,
    language: "zh",
    use_model: true,
    assist: true,
  });
  await send("再简短些");
  assert.deepEqual(posts[1].body, {
    question: "再简短些",
    mission_ref,
    language: "zh",
    use_model: false,
  });
  await send("以后每周一早上九点按刚才的格式再做一份。");
  const first = await screen.findByLabelText("首次执行时间");
  assert.equal(new Date(first.value).getDay(), 1);
  assert.ok(new Date(first.value).getTime() > Date.now());
  assert.match(first.value, /T09:00$/);
  assert.equal(screen.getByLabelText("运行频率").value, "weekly");
  assert.ok(reads.includes(path + "/schedule"));
  assert.equal(button("确认定时运行").disabled, true);
  assert.ok(screen.getByText(/按原任务分工定时运行/));
  await click("返回对话跟进");
  await screen.findByText("实验组读数 18%，对照组 21%。");
  await send("照着原来的分工再做一份");
  assert.ok(await screen.findByText(/可沿用原分工拟一份新草稿/));
  await click("沿用分工再安排");
  assert.equal(screen.getByLabelText("任务目标").value, job.goal);
  assert.deepEqual(
    posts.map((p) => p.url),
    ["/uno/ask", "/uno/ask"],
  );
});

test("coordinator blocks unsupported work and drops withdrawn references on the next request", async () => {
  const { send, posts } = await mountCoordinator({ dispatch: false });
  await send("专家执行：运行测试");
  assert.ok(screen.getByText(/未派工/));
  assert.equal(posts.length, 0);
  await send("查找青山项目");
  await send("复查刚才的来源");
  assert.ok(screen.getByRole("alert").textContent.includes("请重读原记录"));
  assert.equal(screen.queryByText("核对完成 1"), null);
  assert.ok(screen.getByRole("button", { name: "重新查找原问题" }));
  assert.equal(screen.queryByRole("button", { name: "重试原问题" }), null);
  await send("检索另一个项目");
  assert.equal(posts[2].body.context_ref, undefined);
  assert.equal(posts[2].body.previous_questions, undefined);
});

test("coordinator preselects requested Office formats and preserves manual export changes", async () => {
  for (const [goal, format] of [
    ["调研青山项目，给我 Word 文件。", "docx"],
    ["基于 Word 记录生成 Excel 表格", "xlsx"],
    ["写一份 PPT 汇报", "pptx"],
  ]) {
    const { click, posts } = await mountCoordinator({ report: true, goal });
    await click("查看交付与原文");
    const select = await screen.findByLabelText("导出格式");
    assert.equal(select.value, format);
    fireEvent.change(select, { target: { value: "md" } });
    await click("刷新任务状态");
    assert.equal(screen.getByLabelText("导出格式").value, "md");
    assert.deepEqual(posts, []);
    cleanup();
  }
});

test("coordinator recovers malformed smart plans once with the same local scope and fresh tool approval", async () => {
  const { send, click, field, button, posts } = await mountCoordinator();
  const host = window.QwenPaw.host;
  const base = host.fetch.bind(host);
  const url = "/uno/missions/plan";
  const target = "先读 README，然后跑测试？";
  const scoped = { goal: target, language: "zh", agent_id: "lab" };
  const calls = [];
  let reason = "UNO_MISSION_SMART_FORMAT";
  host.fetch = async (path, opts) => {
    if (path !== url) return base(path, opts);
    const payload = JSON.parse(opts.body);
    calls.push(payload);
    if (payload.smart && reason)
      return Response.json({ detail: { reason } }, { status: 422 });
    if (payload.smart) return base(path, opts);
    return Response.json({
      scope_revision: "synthetic",
      steps: [
        {
          kind: "dispatch",
          agent_id: "lab",
          instruction: "读取 README",
          depends_on: [],
        },
      ],
    });
  };
  fireEvent.change(screen.getByRole("combobox", { name: "提问范围" }), {
    target: { value: "lab" },
  });
  await send(target);
  await click("智能规划");
  assert.ok(
    screen.getByText(/无法解析模型返回的计划。已改用本地拆分.*尚未执行/),
  );
  assert.deepEqual(calls, [
    { ...scoped, smart: true },
    { ...scoped, smart: false },
  ]);
  assert.equal(field("步骤 1 指令").value, "读取 README");
  assert.equal(
    screen.getByRole("checkbox", { name: "允许专家执行以上工具指令" }).checked,
    false,
  );
  assert.equal(button("确认并执行").disabled, true);
  await click("返回对话");
  reason = "UNO_MISSION_INVALID_PLAN";
  await send(target);
  await click("智能规划");
  assert.ok(screen.getByText(/分工未通过计划校验。已改用本地拆分.*尚未执行/));
  assert.deepEqual(calls.slice(2), [
    { ...scoped, smart: true },
    { ...scoped, smart: false },
  ]);
  reason = "";
  await click("重试智能规划");
  assert.equal(field("步骤 1 指令").value, "青山项目");
  assert.equal(screen.queryByText(/已改用本地拆分/), null);
  assert.deepEqual(calls.slice(4), [{ ...scoped, smart: true }]);
  assert.deepEqual(
    posts.map((p) => p.url),
    [url],
  );
});

test("coordinator never substitutes local planning for permissions, cancellation or an existing draft", async () => {
  const { send, click, field, posts } = await mountCoordinator();
  const host = window.QwenPaw.host;
  const base = host.fetch.bind(host);
  const calls = [];
  const target = "先分析青山项目，然后写成简报";
  let reason = "UNO_MISSION_EXPERT_UNAVAILABLE",
    status = 422;
  let release;
  host.fetch = async (path, opts) => {
    if (path !== "/uno/missions/plan") return base(path, opts);
    const { smart } = JSON.parse(opts.body);
    calls.push(smart);
    if (!smart) return base(path, opts);
    if (reason === "defer")
      await new Promise((resolve) => {
        release = resolve;
      });
    return Response.json({ detail: { reason } }, { status });
  };
  await send(target);
  await click("智能规划");
  assert.ok(screen.getByText(/专家暂不可用/));
  reason = "UNO_MISSION_SMART_FORMAT";
  status = 503;
  await click("智能规划");
  assert.deepEqual(calls, [true, true]);
  reason = "defer";
  status = 422;
  await click("智能规划");
  await click("停止等待");
  reason = "UNO_MISSION_SMART_FORMAT";
  await act(async () => release());
  assert.deepEqual(calls, [true, true, true]);
  assert.equal(screen.queryByRole("textbox", { name: "步骤 1 指令" }), null);
  await click("本地拆分");
  fireEvent.change(field("步骤 1 指令"), { target: { value: "保留我的修改" } });
  await click("智能规划");
  assert.equal(field("步骤 1 指令").value, "保留我的修改");
  assert.equal(screen.queryByText(/已改用本地拆分/), null);
  assert.deepEqual(calls, [true, true, true, false, true]);
  assert.deepEqual(
    posts.map((p) => p.url),
    ["/uno/missions/plan"],
  );
});

async function mountCollaboration({ saved = false, unavailable = false } = {}) {
  const { mount, owner } = await hostFixture({ missions: true, board: true });
  const host = window.QwenPaw.host;
  const base = host.fetch.bind(host);
  const state = {
    posts: [],
    reads: [],
    jobs: [],
    unavailable,
    lost: false,
    badHeader: false,
    memory: [{ id: "3".repeat(32), kind: "preference", text: "以后先写结论" }],
  };
  const old = "7".repeat(32);
  let attached = saved,
    version = 1;
  const oldChat = {
    id: old,
    title: "保留的原问题",
    count: 1,
    agent_id: "",
    updated_at: 1789000000,
    unavailable: false,
  };
  const answer = (text) => ({
    mode: "model",
    scope_revision: owner.token,
    answer: text,
    generated_at: 1789000000,
    limited: false,
    issues: [],
    items: [],
  });
  const mission = (data) => {
    const spec = (kind, slot, output) => ({
      kind,
      slot,
      agent_id: "lab",
      depends_on: slot === 1 ? [] : [slot - 1],
      status: "completed",
      output,
      instruction: "整理记录",
      attempt: 1,
      items: [],
    });
    const result = {
      id: data.request_id,
      goal: data.question,
      scope_revision: owner.token,
      version: 4,
      created_at: 1789000000,
      updated_at: 1789000001,
      language: "zh",
      status: "completed",
      archived: false,
      total: 3,
      completed: 3,
      failed: 0,
      delivery_format: "docx",
      steps: [
        spec("write", 1, "核对资料"),
        spec("synthesize", 2, "第一份简报正文"),
        spec("check", 3, "已经并列了两组读数。"),
      ],
      autonomy: {
        original_steps: 2,
        round_limit: 1,
        delivery: 2,
        kept: false,
        checkpoints: [
          {
            slot: 3,
            decision: "finish",
            blocked: null,
            added: [],
            guided: false,
          },
        ],
      },
    };
    state.jobs.push(result);
    return result;
  };
  host.fetch = async (path, options = {}) => {
    const data = options.body && JSON.parse(options.body);
    if (options.method === "POST") state.posts.push({ path, data });
    else state.reads.push(path);
    const scope_revision = owner.token;
    if (path === "/uno/overview")
      return Response.json({
        ...(await (await base(path, options)).json()),
        coordinator: true,
        agent_enabled: true,
        dispatch_enabled: true,
        threads_enabled: saved,
      });
    if (path === "/uno/threads") {
      if (data) {
        assert.equal(data.operation, "detach");
        attached = false;
        version++;
      }
      return Response.json({
        active: attached ? old : null,
        version,
        scope_revision,
        threads: [oldChat],
      });
    }
    if (path.startsWith("/uno/threads/" + old + "?"))
      return Response.json({
        id: old,
        version,
        scope_revision,
        more: false,
        server_time: 1789000001,
        turns: [
          {
            position: 1,
            generated_at: 1789000000,
            request: {
              question: "历史私密问题",
              language: "zh",
              use_model: false,
            },
            result: answer("历史私密答复"),
          },
        ],
      });
    if (path === "/uno/agent/model") {
      if (state.unavailable)
        return Response.json(
          { detail: { reason: "UNO_MISSION_MODEL_UNAVAILABLE" } },
          { status: 503 },
        );
      return Response.json({
        scope_revision,
        provider: "external",
        model: "chat",
        model_revision: "c".repeat(64),
      });
    }
    if (path.startsWith("/uno/agent/memory")) {
      if (data) state.memory = state.memory.filter((row) => row.id !== data.id);
      return Response.json({ scope_revision, items: state.memory });
    }
    if (path === "/uno/agent") {
      assert.equal(options.method, "POST");
      const request_id = data.request_id;
      const reply = {
        request_id,
        scope_revision,
        result: answer("主对话回复"),
      };
      if (data.question.includes("Word")) {
        reply.mission = mission(data);
        reply.format = "docx";
        if (state.lost)
          return Response.json(
            { detail: { reason: "UNCERTAIN" } },
            { status: 502 },
          );
      } else if (data.mission_ref && state.report) {
        reply.result = {
          ...answer("已按原稿转成表格。"),
          mode: "local",
          context_ref: "original-report",
          ...state.report,
        };
      } else if (data.question.includes("进度") && data.recent_tasks?.length) {
        reply.related = data.recent_tasks[0];
        reply.result = { ...answer("原任务已完成"), mode: "local" };
      } else if (data.question.includes("README")) {
        reply.result.suggestion = { kind: "dispatch", goal: data.question };
      } else reply.result.context_ref = "verified-" + state.posts.length;
      return Response.json(reply);
    }
    if (path === "/uno/missions")
      return Response.json({ missions: state.jobs, scope_revision });
    const job = state.jobs.find((j) =>
      path.startsWith("/uno/missions/" + j.id),
    );
    if (job && path.includes("/word-check?")) {
      assert.equal(
        path,
        "/uno/missions/" + job.id + "/word-check?version=" + job.version,
      );
      if (state.damaged)
        return Response.json(
          { detail: { reason: "UNO_MISSION_WORD_MISMATCH" } },
          { status: 503 },
        );
      return Response.json({
        id: job.id,
        version: state.oldVersion ? job.version - 1 : job.version,
        scope_revision,
        headings: 2,
        paragraphs: 3,
        tables: 1,
        rows: 3,
        compact: true,
        rebuilt: !!state.rebuilt,
      });
    }
    if (job && path.includes("/export/"))
      return new Response("synthetic docx", {
        headers: {
          "x-uno-scope": scope_revision,
          "x-uno-job": state.badHeader ? old : job.id,
          "x-uno-version": String(job.version),
        },
      });
    if (job) return Response.json(job);
    if (path === "/uno/dispatches")
      return Response.json({ scope_revision, dispatches: [] });
    if (path === "/uno/reviews")
      return Response.json({ scope_revision, reviews: [] });
    return base(path, options);
  };
  const click = async (name) => {
    const button = await screen.findByRole("button", { name });
    await waitFor(() => assert.equal(button.disabled, false));
    await act(async () => fireEvent.click(button));
  };
  const send = async (text) => {
    const box = screen.getByRole("textbox", { name: "向 Uno 提问" });
    fireEvent.change(box, { target: { value: text } });
    await click("发送");
  };
  const allow = async (remember = false) => {
    await click("自动协作");
    await screen.findByText("external / chat");
    if (remember)
      fireEvent.click(
        screen.getByRole("checkbox", { name: "允许使用工作记忆" }),
      );
    await click("开启本次自动协作");
    await screen.findByRole("button", { name: "关闭自动协作" });
  };
  mount("/uno");
  await screen.findByRole("button", { name: "自动协作" });
  return { state, allow, click, send, owner };
}

test("auto collaboration requires session consent and forgets it on scope, owner and new chat changes", async () => {
  const { state, allow, send, click, owner } = await mountCollaboration();
  assert.equal(state.posts.length, 0);
  await allow();
  assert.equal(state.posts.length, 0);
  await send("谈谈青山项目");
  await send("换个思路");
  assert.equal(state.posts.length, 2);
  const second = state.posts[1];
  assert.equal(second.path, "/uno/agent");
  assert.equal(second.data.consent, true);
  assert.equal(second.data.remember, false);
  assert.equal(second.data.model_revision, "c".repeat(64));
  assert.deepEqual(second.data.previous_questions, ["谈谈青山项目"]);
  assert.equal(second.data.context_ref, "verified-1");
  assert.equal(second.data.session, undefined);
  fireEvent.change(screen.getByRole("combobox", { name: "提问范围" }), {
    target: { value: "lab" },
  });
  await screen.findByRole("button", { name: "自动协作" });
  await allow();
  await send("看项目");
  assert.equal(state.posts.at(-1).data.agent_id, "lab");
  assert.deepEqual(state.posts.at(-1).data.previous_questions, []);
  await click("新对话");
  await screen.findByRole("button", { name: "自动协作" });
  await allow();
  owner.token = "changed";
  await act(async () =>
    window.dispatchEvent(new Event("qwenpaw:auth-changed")),
  );
  await screen.findByRole("button", { name: "自动协作" });
  assert.equal(state.posts.length, 3);
});

test("auto collaboration isolates memory permissions and verifies forgotten entries", async () => {
  const { state, allow, send, click } = await mountCollaboration();
  await allow(true);
  await send("按我的偏好整理");
  assert.equal(state.posts[0].data.remember, true);
  await click("查看工作记忆");
  await click("忘记 以后先写结论");
  await screen.findByText("当前范围暂无工作记忆。");
  assert.equal(state.posts[1].path, "/uno/agent/memory/forget");
  assert.equal(state.posts[1].data.id, "3".repeat(32));
  assert.equal(
    state.reads.filter((url) => url.startsWith("/uno/agent/memory?")).length,
    2,
  );
  await click("关闭自动协作");
  await allow();
  await send("新一轮");
  assert.equal(state.posts.at(-1).data.remember, false);
  assert.deepEqual(state.posts.at(-1).data.previous_questions, []);
});

test("auto collaboration tracks the original mission and downloads only a verified receipt", async (t) => {
  const { state, allow, send, click } = await mountCollaboration();
  const files = [];
  t.mock.method(window.HTMLAnchorElement.prototype, "click", function () {
    files.push(this.download);
  });
  await allow();
  await send("整理一份青山项目 Word 简报");
  await screen.findByText("已经并列了两组读数。");
  assert.ok(screen.getByRole("region", { name: "协作任务" }));
  const job = state.jobs[0];
  assert.equal(job.id, state.posts[0].data.request_id);
  await click(/下载交付文件/);
  assert.deepEqual(files, ["Uno-" + job.id.slice(0, 8) + ".docx"]);
  await click("追问这份报告");
  await send("改成表格");
  assert.deepEqual(state.posts.at(-1).data.mission_ref, {
    id: job.id,
    version: 4,
  });
  state.badHeader = true;
  await click(/下载交付文件/);
  assert.equal(files.length, 1);
  await screen.findByRole("button", { name: "重读原任务" });
  assert.equal(screen.queryByText("第一份简报正文"), null);
});

test("auto collaboration shows the current verified task on the project tab without switching tabs", async () => {
  const { state, allow, send, click } = await mountCollaboration();
  await allow();
  await send("整理青山项目 Word 简报");
  await screen.findByText("Word 已回读核对");
  if (!screen.queryByRole("complementary", { name: "事项工作台" }))
    await click("事项工作台");
  const link = await screen.findByRole("button", { name: /本轮任务.*已完成/ });
  assert.match(link.textContent, /整理青山项目 Word 简报/);
  assert.match(link.textContent, /3\/3/);
  assert.equal(screen.queryByRole("group", { name: "复核状态" }), null);
  assert.ok(screen.getByRole("button", { name: "新建并行复核" }));
  assert.equal(
    screen
      .getByRole("button", { name: "项目与复核" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await click("多步任务");
  assert.equal(screen.queryByText("本轮任务"), null);
  await click("项目与复核");
  await click(/本轮任务.*已完成/);
  assert.equal(state.jobs.length, 1);
  await waitFor(() =>
    assert.ok(state.reads.includes("/uno/missions/" + state.jobs[0].id)),
  );
  assert.equal(state.posts.length, 1);
});

test("auto collaboration rechecks only the original Word file after a failed readback", async () => {
  const { state, allow, send, click } = await mountCollaboration();
  await allow();
  state.damaged = true;
  await send("整理一份青山项目 Word 简报");
  await screen.findByText(/Word 文件重建后仍与原稿或表格结构不符/);
  assert.equal(screen.queryByRole("button", { name: /下载交付文件/ }), null);
  assert.equal(screen.queryByText("第一份简报正文"), null);
  state.damaged = false;
  state.oldVersion = true;
  await click("重新核对这份文件");
  await screen.findByRole("button", { name: "重读原任务" });
  assert.equal(screen.queryByRole("button", { name: /下载交付文件/ }), null);
  state.oldVersion = false;
  state.rebuilt = true;
  await click("重读原任务");
  await screen.findByText("Word 已重建并回读核对");
  assert.ok(screen.getByText(/1 张表（含表头共 3 行）/));
  assert.ok(screen.getByText("已收到 1 份专家意见"));
  assert.ok(screen.getByText("已复查 1 次"));
  assert.ok(screen.getByText(/实际页数以 Word 为准/));
  assert.ok(!screen.getByRole("button", { name: /下载交付文件/ }).disabled);
  assert.equal(state.reads.filter((s) => s.includes("word-check?")).length, 3);
  assert.equal(state.reads.filter((s) => s.includes("/export/")).length, 0);
  assert.equal(state.posts.length, 1);
  assert.equal(state.jobs.length, 1);
});

test("auto collaboration reuses citations only on exact complete report rows", async () => {
  const { state, allow, send, click } = await mountCollaboration();
  await allow();
  await send("整理一份青山项目 Word 简报");
  await screen.findByText("已经并列了两组读数。");
  const entry = {
    title: "对照简报",
    introduction: ["两份记录暂不作取舍。"],
    caption: "来源记录",
    columns: ["来源", "原文摘录"],
    rows: [[fixture.agent_name, fixture.excerpt]],
    notes: ["读数差不能说明趋势。"],
  };
  state.report = {
    report_tables: [entry],
    table: {
      columns: ["来源", "专家", "类型", "记录"],
      rows: [["[1]", fixture.agent_name, "专家回复", fixture.excerpt]],
    },
    items: [fixture],
  };
  await click("追问这份报告");
  await send("把刚才的报告整理成表格");
  await screen.findByRole("heading", { name: "对照简报" });
  assert.ok(screen.getByText("两份记录暂不作取舍。"));
  assert.ok(screen.getByText("读数差不能说明趋势。"));
  assert.ok(screen.getByRole("table", { name: "答复表格" }));
  assert.equal(screen.getAllByText(fixture.excerpt).length, 1);
  assert.equal(screen.queryByRole("table", { name: /报告表格 1/ }), null);
  entry.rows[0][1] = "第一批";
  await click("追问这份报告");
  await send("再把报告列成表格");
  const partial = await screen.findByRole("table", { name: /报告表格 1/ });
  assert.equal(partial.querySelector("button"), null);
  assert.equal(screen.getAllByRole("table", { name: "答复表格" }).length, 2);
});

test("auto collaboration keeps report tables inert and original sources addressable", async () => {
  const { state, allow, send, click } = await mountCollaboration();
  await allow();
  await send("整理一份青山项目 Word 简报");
  await screen.findByText("已经并列了两组读数。");
  state.report = {
    report_tables: [
      {
        caption: "分歧与待核实项",
        columns: ["章节", "内容"],
        rows: [
          ["结论", "暂不下结论。"],
          ["待核实", "<img src=x> [1]"],
        ],
      },
      { caption: "下一步", columns: ["内容"], rows: [["补齐复测条件。"]] },
      { caption: "无效表格", columns: ["列一", "列二"], rows: [["不完整"]] },
    ],
    table: { columns: ["来源", "记录"], rows: [["[1]", "原始记录甲"]] },
    items: [fixture],
  };
  await click("追问这份报告");
  await send("把刚才的报告整理成表格");
  const report = await screen.findByRole("table", {
    name: "报告表格 1 · 分歧与待核实项",
  });
  assert.match(report.textContent, /暂不下结论。/);
  assert.match(report.textContent, /<img src=x> \[1\]/);
  assert.equal(report.querySelector("img,button,a"), null);
  const next = screen.getByRole("table", { name: "报告表格 2 · 下一步" });
  assert.match(next.textContent, /补齐复测条件。/);
  assert.equal(screen.queryByText("不完整"), null);
  const sources = screen.getByRole("table", { name: "答复表格" });
  assert.match(sources.textContent, /原始记录甲/);
  assert.ok(next.compareDocumentPosition(sources) & 4);
  await click("查看来源 1");
  assert.ok(screen.getByText(fixture.excerpt).closest("details").open);
  await send("只看第二条");
  assert.equal(state.posts.at(-1).data.context_ref, "original-report");
  assert.equal(state.jobs.length, 1);
});

test("auto collaboration follows recent progress without posting a duplicate task", async () => {
  const { state, allow, send } = await mountCollaboration();
  await allow();
  await send("做一份 Word 简报");
  await screen.findByText("已经并列了两组读数。");
  await send("还有个别的问题");
  await send("看一下刚才简报的进度");
  await screen.findByRole("button", { name: "打开原协作任务" });
  const job = state.jobs[0];
  assert.equal(state.jobs.length, 1);
  assert.deepEqual(state.posts.at(-1).data.recent_tasks, [
    { id: job.id, version: job.version },
  ]);
  assert.equal(
    state.posts.filter((post) => post.path !== "/uno/agent").length,
    0,
  );
});

test("auto collaboration checks uncertain receipts without replay and keeps sensitive work in drafts", async () => {
  const { state, allow, send, click } = await mountCollaboration();
  state.lost = true;
  await allow();
  await send("写一份 Word 简报");
  await click("核对原任务是否已提交");
  await screen.findByText("已经并列了两组读数。");
  assert.equal(state.posts.length, 1);
  await send("先读一下项目里的 README，然后跑测试");
  await click("查看派工草稿");
  assert.equal(
    screen.getByRole("textbox", { name: "执行指令" }).value,
    "先读一下项目里的 README，然后跑测试",
  );
  assert.deepEqual(
    state.posts.map((p) => p.path),
    ["/uno/agent", "/uno/agent"],
  );
});

test("auto collaboration isolates saved chats and preserves single-turn behavior", async () => {
  const { state, allow, send, click } = await mountCollaboration({
    saved: true,
  });
  await screen.findByText("历史私密答复");
  await allow();
  assert.equal(screen.queryByText("历史私密答复"), null);
  assert.equal(state.posts[0].data.operation, "detach");
  await send("继续协作");
  assert.deepEqual(state.posts[1].data.previous_questions, []);
  assert.equal(screen.queryByRole("button", { name: "保留对话" }), null);
  await click("关闭自动协作");
  await click("使用全局模型");
  await send("后续新问题");
  assert.equal(state.posts.at(-1).path, "/uno/ask");
  assert.equal(state.posts.at(-1).data.use_model, true);
  assert.equal(state.posts.at(-1).data.context_ref, undefined);
  assert.ok(!JSON.stringify(state.posts).includes("历史私密"));
});

test("auto collaboration checks the selected external provider before enabling", async () => {
  const { state, click } = await mountCollaboration({ unavailable: true });
  await click("自动协作");
  await screen.findByRole("link", { name: "全局模型设置" });
  assert.equal(
    screen.getByRole("button", { name: "开启本次自动协作" }).disabled,
    true,
  );
  state.unavailable = false;
  await click("复查模型配置");
  await screen.findByText("external / chat");
  await click("开启本次自动协作");
  assert.equal(state.posts.length, 0);
  assert.equal(
    state.reads.filter((url) => url === "/uno/agent/model").length,
    2,
  );
});
