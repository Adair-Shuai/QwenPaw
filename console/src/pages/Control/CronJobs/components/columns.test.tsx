import { render, screen } from "@testing-library/react";
import { Table } from "antd";
import { createInstance } from "i18next";
import { expect, it, vi } from "vitest";
import zh from "../../../../locales/zh.json";
import { createColumns } from "./columns";

it("renders localized delivery and runtime headers in the task table", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "zh", resources: { zh: { translation: zh } } });
  const columns = createColumns({
    t: i18n.t.bind(i18n),
    promotingJobIds: new Set(),
    onToggleEnabled: vi.fn(),
    onExecuteNow: vi.fn(),
    onPromoteImported: vi.fn(),
    onViewHistory: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
  });
  const { container } = render(
    <Table columns={columns} dataSource={[]} pagination={false} />,
  );
  expect(screen.getByText("投递类型")).toBeVisible();
  expect(screen.getByText("错过执行宽限期（秒）")).toBeVisible();
  expect(container.querySelector("thead")).not.toHaveTextContent(
    /Dispatch|Runtime|cronJobs\./,
  );
});

it("keeps local task actions visible without channel and runtime columns", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "zh", resources: { zh: { translation: zh } } });
  const columns = createColumns({
    localOnly: true,
    t: i18n.t.bind(i18n),
    promotingJobIds: new Set(),
    onToggleEnabled: vi.fn(),
    onExecuteNow: vi.fn(),
    onPromoteImported: vi.fn(),
    onViewHistory: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
  });
  expect(columns.map((column) => column.key)).toEqual([
    "name",
    "enabled",
    "cron",
    "timezone",
    "task_type",
    "action",
  ]);
  render(
    <Table
      columns={columns.filter((column) => column.key === "name")}
      dataSource={[
        {
          id: "job",
          name: "工作简报",
          enabled: true,
          task_type: "agent",
          dispatch: { type: "local" },
          schedule: { type: "cron", cron: "0 9 * * *" },
          request: {
            input: [
              {
                role: "user",
                content: [{ type: "text", text: "总结昨天的工作" }],
              },
            ],
          },
        },
      ]}
      rowKey="id"
      pagination={false}
    />,
  );
  expect(screen.getByText("应用内自动化 · 总结昨天的工作")).toBeVisible();
});
