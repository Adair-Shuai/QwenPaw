import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { App } from "antd";
import { afterEach, expect, it, vi } from "vitest";
import ZoomableChatImage from "../../../features/files-workspace/ZoomableChatImage";
import { ChatImageMenu } from "./ChatImageMenu";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("copies image bytes and saves the file from the thumbnail and the open preview", async () => {
  const url = new URL("/files/plot.png", document.baseURI).href;
  const blob = new Blob([new Uint8Array([137, 80, 78, 71])], {
    type: "image/png",
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      headers: new Headers(),
      blob: async () => blob,
    })),
  );
  class Item {
    readonly data: Record<string, Promise<Blob>>;
    constructor(data: Record<string, Promise<Blob>>) {
      this.data = data;
    }
  }
  vi.stubGlobal("ClipboardItem", Item);
  const write = vi.fn(async ([item]: Item[]) => {
    expect(await item.data["image/png"]).toBe(blob);
  });
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { write },
  });
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("plot.png");
    });
  try {
    render(
      <App>
        <ChatImageMenu scope="chat-a">
          <ZoomableChatImage alt="plot.png" src={url} className="thumbnail" />
        </ChatImageMenu>
      </App>,
    );
    const thumbnail = screen.getByRole("img", { name: "plot.png" });
    for (const enlarged of [false, true]) {
      if (enlarged) fireEvent.click(thumbnail);
      const img = enlarged
        ? within(await screen.findByRole("dialog")).getByRole("img", {
            name: "plot.png",
          })
        : thumbnail;
      fireEvent.contextMenu(img);
      expect(screen.getByText("delivery.copyImageAddress")).toBeVisible();
      fireEvent.click(screen.getByText("delivery.copyImage"));
      await waitFor(() =>
        expect(write).toHaveBeenCalledTimes(enlarged ? 2 : 1),
      );
      fireEvent.contextMenu(img);
      fireEvent.click(screen.getByText("delivery.saveImage"));
      await waitFor(() =>
        expect(click).toHaveBeenCalledTimes(enlarged ? 2 : 1),
      );
    }
  } finally {
    if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});
