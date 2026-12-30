import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ugsciStylePreference } from "../../utils/ugsciStylePreference";
import type { WorkbenchTab } from "./workbenchTabsStore";
import WorkbenchTabBar from "./WorkbenchTabBar";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown) =>
      typeof fallback === "string" ? fallback : key,
  }),
}));

vi.mock("./WorkbenchExtensions", () => ({
  WorkbenchIcon: ({ mode }: { mode: string }) => (
    <span data-testid={`icon-${mode}`} />
  ),
}));

const interactions: WorkbenchTab = {
  id: "interactions",
  kind: "interactions",
  title: "任务交互",
};
const files: WorkbenchTab = {
  id: "file:/tmp/a.csv",
  kind: "files",
  title: "a.csv",
  filePath: "/tmp/a.csv",
};

function renderBar(
  overrides: Partial<Parameters<typeof WorkbenchTabBar>[0]> = {},
) {
  const props = {
    tabs: [files, interactions],
    idPrefix: "wb",
    activeId: files.id,
    dirtyPaths: new Set<string>(),
    changedPaths: new Set<string>(),
    onSelect: vi.fn(),
    onClose: vi.fn(),
    onCloseOthers: vi.fn(),
    onCloseAll: vi.fn(),
    onNew: vi.fn(),
    actions: null,
    ...overrides,
  };
  render(<WorkbenchTabBar {...props} />);
  return props;
}

afterEach(() => {
  ugsciStylePreference.set("default");
});

describe("WorkbenchTabBar", () => {
  it("keeps the default tab bar free of Minimax controls", () => {
    const onSplit = vi.fn();
    const onReopen = vi.fn();
    renderBar({
      indicators: { interactions: 2 },
      recent: [{ id: "browser", kind: "browser", title: "报告页" }],
      onSplit,
      onReopen,
    });
    expect(
      screen.queryByRole("button", { name: "workbench.split.right" }),
    ).toBeNull();
    const tab = screen.getByRole("tab", { name: /任务交互/ });
    expect(within(tab).queryByText("2")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "全部内容" }));
    const dialog = screen.getByRole("dialog", { name: "全部内容" });
    expect(within(dialog).queryByText("最近关闭")).toBeNull();
  });

  describe("Minimax style", () => {
    beforeEach(() => {
      ugsciStylePreference.set("minimax");
    });

    it("shows a pending badge on the matching tab", () => {
      renderBar({ indicators: { interactions: 2 } });
      const tab = screen.getByRole("tab", { name: /任务交互/ });
      expect(within(tab).getByText("2")).toBeVisible();
      const other = screen.getByRole("tab", { name: /a\.csv/ });
      expect(within(other).queryByText("2")).toBeNull();
    });

    it("blocks side chat splitting and dragging while keeping keyboard tab navigation", async () => {
      const side: WorkbenchTab = {
        id: "side-chat:child",
        kind: "side-chat",
        title: "Child",
      };
      const onSplit = vi.fn();
      const onDragging = vi.fn();
      const { onSelect } = renderBar({
        tabs: [side, files],
        activeId: side.id,
        onSplit,
        onDragging,
      });
      const tab = screen.getByRole("tab", { name: /Child/ });
      expect(tab).toHaveAttribute("draggable", "false");
      expect(fireEvent.dragStart(tab)).toBe(false);
      expect(onDragging).not.toHaveBeenCalled();
      expect(
        screen.getByRole("button", { name: "workbench.split.right" }),
      ).toBeDisabled();
      fireEvent.keyDown(tab, { key: "ArrowRight" });
      expect(onSelect).toHaveBeenCalledWith(files);
      expect(screen.getByRole("tab", { name: /a\.csv/ })).toHaveFocus();
      fireEvent.contextMenu(tab);
      for (const name of ["workbench.split.right", "workbench.split.down"]) {
        const item = await screen.findByRole("menuitem", { name });
        expect(item).toHaveAttribute("aria-disabled", "true");
        fireEvent.click(item);
      }
      expect(onSplit).not.toHaveBeenCalled();
    });

    it("splits the active tab from the toolbar", () => {
      const onSplit = vi.fn();
      renderBar({ onSplit });
      fireEvent.click(
        screen.getByRole("button", { name: "workbench.split.right" }),
      );
      expect(onSplit).toHaveBeenCalledWith(files, "horizontal");
    });

    it("offers a downward toolbar split when only vertical panes fit", () => {
      const onSplit = vi.fn();
      renderBar({ onSplit, verticalSplitOnly: true });
      expect(
        screen.queryByRole("button", { name: "workbench.split.right" }),
      ).toBeNull();
      fireEvent.click(
        screen.getByRole("button", { name: "workbench.split.down" }),
      );
      expect(onSplit).toHaveBeenCalledWith(files, "vertical");
    });

    it("reopens a recently closed tab from the content list", () => {
      const onReopen = vi.fn();
      const closed: WorkbenchTab = {
        id: "browser",
        kind: "browser",
        title: "报告页",
      };
      renderBar({ recent: [closed], onReopen });
      fireEvent.click(screen.getByRole("button", { name: "全部内容" }));
      const dialog = screen.getByRole("dialog", { name: "全部内容" });
      fireEvent.click(within(dialog).getByRole("button", { name: /报告页/ }));
      expect(onReopen).toHaveBeenCalledWith(closed);
    });
  });
});
