import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("qwenpaw-run-center frontend bundle", () => {
  const globalWindow = window as unknown as Record<string, unknown>;
  let routeDefinition: { component: React.ComponentType; path: string } | null;
  let menuDefinition: Record<string, unknown> | null;
  let simpleModeIds: string[];

  beforeEach(() => {
    routeDefinition = null;
    menuDefinition = null;
    simpleModeIds = [];
    delete globalWindow.__qwenpawRunCenterRegistered;
    globalWindow.QwenPaw = {
      host: {
        React,
        antdIcons: {},
        getApiUrl: (apiPath: string) => `/api${apiPath}`,
        getApiToken: () => "",
      },
      route: {
        add: (_pluginId: string, definition: typeof routeDefinition) => {
          routeDefinition = definition;
        },
      },
      menu: {
        add: (_pluginId: string, definition: Record<string, unknown>) => {
          menuDefinition = definition;
        },
      },
      sidebar: {
        registerSimpleModeItems: (ids: string[]) => {
          simpleModeIds = ids;
        },
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/events")) {
          return new Response(
            JSON.stringify({
              events: [
                {
                  sequence: 1,
                  type: "log.line",
                  data: { message: "legacy import completed" },
                },
              ],
            }),
          );
        }
        if (url.includes("/runs/")) {
          return new Response(
            JSON.stringify({
              run_id: "ugsci:sim-1",
              operation: "simulation.run",
              status: "succeeded",
              source: "ugsci-legacy",
            }),
          );
        }
        return new Response(
          JSON.stringify({
            runs: [
              {
                run_id: "ugsci:sim-1",
                operation: "simulation.run",
                status: "succeeded",
                phase: "done",
                progress: 1,
              },
            ],
          }),
        );
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete globalWindow.QwenPaw;
    delete globalWindow.__qwenpawRunCenterRegistered;
  });

  it("joins verified legacy runs with native controls and keeps unrelated operations separate", async () => {
    const native = {
      run_id: "geo",
      status: "failed",
      source: "run-center",
      operation: "visualization.import",
      error: { message: "管段坐标无效" },
    };
    const linked = {
      ...native,
      source: "ugsci-legacy",
      run_id: "ugsci:geo",
      source_run_id: "geo",
      phase: "reading-source",
      progress: 0.25,
    };
    const other = { ...native, run_id: "other" };
    const mismatch = {
      ...linked,
      run_id: "ugsci:other",
      source_run_id: "other",
      operation: "simulation.run",
    };
    const calls = vi.fn(async (url: string) => {
      if (url.endsWith("/events")) return Response.json({ events: [] });
      if (url.endsWith("/retry")) return Response.json(native);
      if (url.endsWith("/runs/geo")) return Response.json(native);
      if (url.endsWith("/runs/ugsci%3Ageo")) return Response.json(linked);
      return Response.json({ runs: [linked, native, other, mismatch] });
    });
    vi.stubGlobal("fetch", calls);
    const original = window.location.href;
    history.replaceState(null, "", "?run_id=ugsci%3Ageo");
    try {
      new Function(
        fs.readFileSync(
          path.resolve(
            process.cwd(),
            "../plugins/bundle/qwenpaw-run-center/ui/dist/index.js",
          ),
          "utf8",
        ),
      )();
      render(React.createElement(routeDefinition!.component));
      const row = await screen.findByRole("button", { name: "查看运行 geo" });
      expect(row).toHaveTextContent("读取源文件");
      expect(row).toHaveTextContent("25%");
      expect(
        screen.getAllByRole("button", { name: /^查看运行 / }),
      ).toHaveLength(3);
      expect(
        screen.getByRole("button", { name: "查看运行 ugsci:other" }),
      ).toBeVisible();
      expect(
        await screen.findByText("关联记录与日志 · ugsci:geo"),
      ).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "重试" }));
      await waitFor(() =>
        expect(calls).toHaveBeenCalledWith(
          "/api/run-center/runs/geo/retry",
          expect.objectContaining({ method: "POST" }),
        ),
      );
      expect(
        calls.mock.calls.filter(([url]) => url.endsWith("/retry")),
      ).toHaveLength(1);
      // jsdom does not evaluate container queries. The wide layout is exercised in Chrome.
      const separator = screen.getByRole("separator", { hidden: true });
      expect(separator).toHaveAttribute("aria-label", "调整运行列表宽度");
      fireEvent.keyDown(separator, { key: "ArrowRight" });
      expect(separator).toHaveAttribute("aria-valuenow", "47");
      fireEvent.doubleClick(separator);
      expect(separator).toHaveAttribute("aria-valuenow", "45");
      fireEvent.change(screen.getByLabelText("搜索运行"), {
        target: { value: "ugsci:geo" },
      });
      expect(
        screen.getAllByRole("button", { name: /^查看运行 / }),
      ).toHaveLength(1);
    } finally {
      history.replaceState(null, "", original);
    }
  });

  it("registers the route and Simple Mode menu, then renders run details", async () => {
    const bundlePath = path.resolve(
      process.cwd(),
      "../plugins/bundle/qwenpaw-run-center/ui/dist/index.js",
    );
    const source = fs.readFileSync(bundlePath, "utf8");
    new Function(source)();

    expect(routeDefinition?.path).toBe("/run-center");
    expect(menuDefinition).toMatchObject({
      id: "core.run-center",
      location: "primary.settings",
      route: "qwenpaw-run-center.run-center",
    });
    expect(simpleModeIds).toEqual(["core.run-center"]);

    const Component = routeDefinition!.component;
    render(<Component />);
    expect(
      screen.getByRole("heading", { name: "运行中心" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText("simulation.run")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByText("simulation.run"));
    await waitFor(() =>
      expect(screen.getByText("ugsci:sim-1")).toBeInTheDocument(),
    );
    expect(screen.getByText(/legacy import completed/)).toBeInTheDocument();
    expect(
      screen.getByText(/兼容运行记录，控制操作请在原任务入口执行/),
    ).toBeInTheDocument();
  });

  it("controls a native run, renders logs, and configures background refresh", async () => {
    let status = "running";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/sim/jobs/native-1/results")) {
        return new Response(
          JSON.stringify({
            schema_version: 1,
            run_id: "native-1",
            status,
            finalized: false,
            capabilities: { checkpoint_resume: true },
            metrics: [],
            series: [],
          }),
        );
      }
      if (url.endsWith("/pause") && init?.method === "POST") {
        status = "paused";
        return new Response(
          JSON.stringify({
            run_id: "native-1",
            operation: "simulation.run",
            status,
            source: "run-center",
            progress: 0.4,
          }),
        );
      }
      if (url.endsWith("/events")) {
        return new Response(
          JSON.stringify({
            events: [
              {
                sequence: 2,
                type: "log.line",
                created_at: "2026-09-05T12:00:00Z",
                data: { message: "solver iteration 12" },
              },
              {
                sequence: 3,
                type: "stage.progress",
                data: { progress: 0.4 },
              },
            ],
          }),
        );
      }
      if (url.includes("/runs/native-1")) {
        return new Response(
          JSON.stringify({
            run_id: "native-1",
            operation: "simulation.run",
            status,
            source: "run-center",
            phase: status === "paused" ? "paused" : "solve",
            progress: 0.4,
          }),
        );
      }
      return new Response(
        JSON.stringify({
          runs: [
            {
              run_id: "native-1",
              operation: "simulation.run",
              status,
              phase: status === "paused" ? "paused" : "solve",
              progress: 0.4,
            },
          ],
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const intervalSpy = vi.spyOn(window, "setInterval");

    const bundlePath = path.resolve(
      process.cwd(),
      "../plugins/bundle/qwenpaw-run-center/ui/dist/index.js",
    );
    new Function(fs.readFileSync(bundlePath, "utf8"))();
    render(React.createElement(routeDefinition!.component));

    await waitFor(() =>
      expect(screen.getByText("simulation.run")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByText("simulation.run"));
    await waitFor(() =>
      expect(screen.getByText("solver iteration 12")).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "暂停" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "取消" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "克隆" })).toBeInTheDocument();
    expect(intervalSpy).toHaveBeenCalledWith(expect.any(Function), 3000);

    fireEvent.click(screen.getByRole("button", { name: "暂停" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "恢复" })).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/run-center/runs/native-1/pause",
      expect.objectContaining({ method: "POST" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent("已暂停");
  });

  it("loads the package mirror bundle with the same host contract", async () => {
    const bundlePath = path.resolve(
      process.cwd(),
      "../src/qwenpaw/plugins_bundle/qwenpaw-run-center/ui/dist/index.js",
    );
    const source = fs.readFileSync(bundlePath, "utf8");
    new Function(source)();
    expect(routeDefinition?.path).toBe("/run-center");
    expect(menuDefinition?.id).toBe("core.run-center");
    expect(simpleModeIds).toEqual(["core.run-center"]);
  });

  it("summarizes verified capabilities and exposes disabled and unknown items on refresh", async () => {
    const capabilities: Record<string, boolean> = {
      run_state_control: true,
      sse_event_stream: true,
      executor_runtime: true,
      model_registry: true,
      study_engine: true,
      uncertainty_statistics: true,
      sensitivity_screening: true,
      scenario_comparison: true,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(
            JSON.stringify(url.endsWith("/health") ? { capabilities } : {}),
          ),
      ),
    );
    new Function(
      fs.readFileSync(
        path.resolve(
          process.cwd(),
          "../plugins/bundle/qwenpaw-run-center/ui/dist/index.js",
        ),
        "utf8",
      ),
    )();
    render(React.createElement(routeDefinition!.component));
    const summary = await screen.findByText("运行环境正常");
    const details = summary.closest("details")!;
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    expect(screen.getAllByText(/ · 已启用$/)).toHaveLength(8);
    capabilities.executor_runtime = false;
    delete capabilities.model_registry;
    fireEvent.click(screen.getByRole("button", { name: "刷新" }));
    await screen.findByText("运行环境 · 1 项未启用，1 项未知");
    expect(screen.getByText("执行器 · 未启用")).toBeVisible();
    expect(screen.getByText("模型版本 · 未知")).toBeVisible();
    expect(screen.queryByText("运行环境正常")).toBeNull();
  });

  it("exposes lightweight model, research, and comparison views", async () => {
    const bundlePath = path.resolve(
      process.cwd(),
      "../plugins/bundle/qwenpaw-run-center/ui/dist/index.js",
    );
    new Function(fs.readFileSync(bundlePath, "utf8"))();
    render(React.createElement(routeDefinition!.component));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "模型" })).toBeInTheDocument(),
    );
    expect(screen.getByText(/运行控制 ·/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "模型" }));
    expect(screen.getByText("模型与版本")).toBeInTheDocument();
    expect(screen.getByText(/暂无模型版本/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "研究" }));
    expect(screen.getByText("研究与 DOE")).toBeInTheDocument();
    expect(screen.getByText(/暂无 Study/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "比较" }));
    expect(screen.getByText("多方案比较")).toBeInTheDocument();
    expect(screen.getByText(/选择一个 Study 后/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "生成比较" })).toBeDisabled();
  });
});
