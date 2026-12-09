import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/common_setup";

import WorkspaceToggle from "../../../../features/files-workspace/WorkspaceToggle";
import ChatActionGroup from "./index";
import * as filesWorkspace from "../../../../features/files-workspace/loadFilesWorkspace";

describe("ChatActionGroup", () => {
  it("warms the files module on hover and focus without opening the drawer", () => {
    const warm = vi
      .spyOn(filesWorkspace, "preloadFilesWorkspace")
      .mockImplementation(() => {});
    const open = vi.fn();
    try {
      renderWithProviders(<WorkspaceToggle open={false} onToggle={open} />);
      const button = screen.getByRole("button", {
        name: /打开文件工作区|open.*workspace/i,
      });
      fireEvent.pointerEnter(button);
      fireEvent.focus(button);
      expect(warm).toHaveBeenCalledTimes(2);
      expect(open).not.toHaveBeenCalled();
    } finally {
      warm.mockRestore();
    }
  });

  it("renders without crash", () => {
    expect(() => renderWithProviders(<ChatActionGroup />)).not.toThrow();
  });

  it("does not render the former history or overflow actions", () => {
    renderWithProviders(<ChatActionGroup />);
    expect(
      document.querySelector('[data-icon="SparkHistoryLine"]'),
    ).not.toBeInTheDocument();
    expect(document.querySelector(".anticon-more")).not.toBeInTheDocument();
  });

  it("replaces the new task action with the terminal beside the mobile action", () => {
    const onToggleTerminal = vi.fn();
    renderWithProviders(
      <ChatActionGroup terminalEnabled onToggleTerminal={onToggleTerminal} />,
    );
    expect(
      document.querySelector("svg.lucide-square-pen"),
    ).not.toBeInTheDocument();

    const terminal = screen.getByRole("button", { name: "terminal.title" });
    const phone = screen.getByRole("button", {
      name: "platformAccess.addToPhone",
    });
    expect(screen.getAllByRole("button")).toEqual([phone, terminal]);
    expect(terminal).toHaveAttribute("aria-expanded", "false");
    expect(terminal).toHaveStyle({
      width: "32px",
      height: "32px",
      padding: "0px",
    });
    expect(terminal.querySelector("svg")).toHaveStyle({
      width: "17px",
      height: "17px",
    });
    fireEvent.click(terminal);
    expect(onToggleTerminal).toHaveBeenCalledOnce();
  });

  it("keeps the same button and sidebar icon when the workspace is open", () => {
    const toggle = vi.fn();
    const { rerender } = renderWithProviders(
      <WorkspaceToggle open={false} onToggle={toggle} />,
    );
    const button = screen.getByRole("button", { name: "files.openWorkspace" });
    const icon = button.querySelector("svg.lucide-panel-right");
    expect(icon).toHaveAttribute("width", "17");
    fireEvent.click(button);
    expect(toggle).toHaveBeenCalledWith(button);
    rerender(<WorkspaceToggle open onToggle={toggle} />);
    expect(
      screen.getByRole("button", { name: "files.collapseWorkspace" }),
    ).toBe(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button.querySelector("svg")).toBe(icon);
  });
});
