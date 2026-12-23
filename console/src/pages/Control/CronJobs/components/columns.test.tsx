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
