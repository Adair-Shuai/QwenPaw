import React, { useState } from "react";
import { ConfigProvider } from "antd";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantMarkdown } from "./AssistantMarkdown";
import { chatExtensions } from "../../plugins/registry/chatExtensions";
import type { ChatCodeBlockProps } from "../../plugins/types/qwenpaw";
import { getAnswerSelection } from "./components/AnswerQuoteComposer";
import { TurnFilesScopeProvider } from "../../features/files-workspace/TurnFilesScope";
import { Markdown } from "@agentscope-ai/chat";

vi.mock("@agentscope-ai/design", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ConfigProvider: Object.assign(() => null, {
    ConfigContext: React.createContext({
      getPrefixCls: (name: string) => name,
    }),
  }),
}));

vi.mock("../../contexts/FontSizeContext", () => ({
  useEffectiveFontSize: () => 14,
}));
vi.mock("../../plugins/hostSdk/hooks", () => ({
  useHostSelectedAgent: () => ({ id: "agent-a" }),
  useHostCurrentSession: () => ({ id: "session-a" }),
}));
vi.mock("../../components/RenderableCodeBlock/RenderableCodeBlock", () => ({
  RenderableCodeBlock: ({ children }: { children: React.ReactNode }) => (
    <code>{children}</code>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  chatExtensions.__resetForTests();
});

it("keeps reply progress local to its list and restores original numbered steps on demand", async () => {
  const text =
    "3. Review data\n4. Update model\n\nNext\n\n- [ ] Review data\n- [ ] Update model";
  const card = (content = text) => (
    <AssistantMarkdown content={content} cursor={false} messageId="plan" />
  );
  const first = render(card());
  expect(first.container.querySelector("ol")).toHaveAttribute("start", "3");
  expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "chat.replyList.open" }));
  const boxes = screen.getAllByRole("checkbox", { name: "Review data" });
  await waitFor(() => expect(boxes[0]).toBeEnabled());
  fireEvent.click(boxes[0]);
  expect(boxes[0]).toBeChecked();
  expect(boxes[1]).not.toBeChecked();
  fireEvent.click(
    screen.getByRole("button", { name: "chat.replyList.original" }),
  );
  expect(first.container.querySelector("ol")).toHaveAttribute("start", "3");
  first.unmount();
  const remount = render(card());
  await waitFor(() =>
    expect(screen.getAllByRole("progressbar")).toHaveLength(2),
  );
  expect(
    screen.getAllByRole("checkbox", { name: "Review data" })[0],
  ).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "chat.replyList.reset" }));
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(4);
  remount.rerender(
    card("- Ordinary\n- List\n\n- Mixed\n- [ ] Item\n  - Child"),
  );
  await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
  expect(screen.getByText("Child")).toBeVisible();
});

describe("assistant code block plugins", () => {
  it.each([false, true])(
    "keeps single tildes literal in streamed ranges and history with plugins=%s",
    (plugins) => {
      if (plugins)
        chatExtensions.addCodeBlock("test", "custom-ui", () => <span>UI</span>);
      const content = "压力 10~20 MPa，温度 30~40 ℃，~约数~。";
      const view = render(
        <AssistantMarkdown messageId="tilde-stream" content="" cursor />,
      );
      for (let end = 1; end <= content.length; end++) {
        view.rerender(
          <AssistantMarkdown
            messageId="tilde-stream"
            content={content.slice(0, end)}
            cursor
          />,
        );
        expect(view.container.querySelector("del")).toBeNull();
      }
      view.rerender(
        <AssistantMarkdown
          messageId="tilde-stream"
          content={content}
          cursor={false}
        />,
      );
      expect(view.container.querySelector("p")?.textContent).toBe(content);
      view.unmount();
      const history = render(
        <AssistantMarkdown
          messageId="tilde-history"
          content={content}
          cursor={false}
        />,
      );
      expect(history.container.querySelector("p")?.textContent).toBe(content);
      expect(history.container.querySelector("del")).toBeNull();
    },
  );

  it("preserves escaped tildes backslashes and tilde-bearing file destinations", () => {
    const view = render(
      <AssistantMarkdown
        messageId="tilde-escaping"
        cursor={false}
        content={String.raw`Literal \~one\~ and \\~two~. See report~old~.csv.`}
      />,
    );
    expect(view.container.querySelector("p")?.textContent).toBe(
      String.raw`Literal ~one~ and \~two~. See report~old~.csv.`,
    );
    expect(view.container.querySelector("del")).toBeNull();
    expect(
      screen.getByRole("link", { name: "report~old~.csv" }),
    ).toHaveAttribute("data-file-reference", "report~old~.csv");
  });

  it.each([false, true])(
    "preserves double-tilde formatting code links tables and math with plugins=%s",
    (plugins) => {
      const seen: string[] = [];
      if (plugins)
        chatExtensions.addCodeBlock("test", "custom-ui", ({ source }) => {
          seen.push(source);
          return <code>{source}</code>;
        });
      const math = String.raw`$a~b$ and $$c~d$$ and \(e~f\) and \[g~h\]`;
      const content = [
        "10~20 MPa；30~40 ℃；~~旧方案~~；**新方案**。",
        "[~说明~](https://example.com/~user?q=~value~)",
        "`~inline~` 和 `~~inline~~` 和 \\~escaped\\~。",
        "~~~text\n~code~ and ~~code~~\n~~~",
        '```custom-ui\nvalue = "~original~"\n```',
        "| 参数 | 区间 |\n| --- | --- |\n| 压力 | 10~20 |\n| 温度 | 30~40 |",
        math,
        "注释[^note]。\n\n[^note]: 范围 ~note~。",
      ].join("\n\n");
      const view = render(
        <AssistantMarkdown
          messageId="tilde-syntax"
          content={content}
          cursor={false}
        />,
      );
      expect(view.container.querySelectorAll("del")).toHaveLength(1);
      expect(view.container.querySelector("del")).toHaveTextContent("旧方案");
      expect(view.container.querySelector("strong")).toHaveTextContent(
        "新方案",
      );
      expect(screen.getByRole("link", { name: "~说明~" })).toHaveAttribute(
        "href",
        "https://example.com/~user?q=~value~",
      );
      const code = Array.from(view.container.querySelectorAll("code")).map(
        (node) => node.textContent,
      );
      expect(code).toEqual(
        expect.arrayContaining([
          "~inline~",
          "~~inline~~",
          "~code~ and ~~code~~\n",
          'value = "~original~"\n',
        ]),
      );
      expect(view.container.textContent).toContain("~escaped~");
      expect(view.container.textContent).toContain("~note~");
      expect(view.container.querySelectorAll("table")).toHaveLength(1);
      const actualMath = Array.from(
        view.container.querySelectorAll(".katex"),
      ).map((node) => node.outerHTML);
      const control = render(<Markdown content={math} cursor={false} />);
      expect(actualMath).toHaveLength(4);
      expect(actualMath).toEqual(
        Array.from(control.container.querySelectorAll(".katex")).map(
          (node) => node.outerHTML,
        ),
      );
      if (plugins) expect(seen).toContain('value = "~original~"\n');
    },
  );

  it("previews explicit image file links in the answer while keeping filename mentions as references", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:linked-image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const fetchImage = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["image"], { type: "image/png" }),
    });
    vi.stubGlobal("fetch", fetchImage);
    render(
      <AssistantMarkdown
        messageId="image-links"
        cursor={false}
        content={
          "[查看图](output/figure.png)\n\n[Windows 图](C:/Work/figure.png)\n\n[引用链接][figure]\n\n[figure]: file:///tmp/figure.png\n\n源文件是 `output/reference.png`。"
        }
      />,
    );
    expect(await screen.findByRole("img", { name: "查看图" })).toHaveAttribute(
      "src",
      "blob:linked-image",
    );
    expect(screen.getByRole("link", { name: "查看图" })).toHaveAttribute(
      "data-file-reference",
      "output/figure.png",
    );
    expect(screen.getByRole("link", { name: "reference.png" })).toBeVisible();
    expect(
      await screen.findByRole("img", { name: "Windows 图" }),
    ).toHaveAttribute("src", "blob:linked-image");
    expect(
      await screen.findByRole("img", { name: "引用链接" }),
    ).toHaveAttribute("src", "blob:linked-image");
    expect(fetchImage).toHaveBeenCalledTimes(3);
  });

  it.each([false, true])(
    "renders scoped local Markdown images and reference images with plugins=%s",
    async (plugins) => {
      if (plugins)
        chatExtensions.addCodeBlock("test", "custom-ui", () => <span>UI</span>);
      let id = 0;
      vi.spyOn(URL, "createObjectURL").mockImplementation(
        () => `blob:image-${++id}`,
      );
      const revoke = vi
        .spyOn(URL, "revokeObjectURL")
        .mockImplementation(() => {});
      const fetchImage = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(["image"], { type: "image/png" }),
      });
      vi.stubGlobal("fetch", fetchImage);
      localStorage.setItem("qwenpaw_auth_token", "image-token");
      const open = vi.fn();
      window.addEventListener("qwenpaw:open-file-preview", open);
      try {
        const view = render(
          <TurnFilesScopeProvider
            value={{
              kind: "session",
              agentId: "owner",
              sessionId: "session",
              chatId: "chat",
            }}
          >
            <AssistantMarkdown
              messageId="images"
              cursor={false}
              content={[
                "图片如下。",
                "![相对图片](./output/结果%20图.png)",
                "![本地图片](file:///C:/Work/result%20one.png)",
                "![Windows 图片](C:/Work/result.png)",
                "![引用图片][figure]",
                "[figure]: file:///tmp/figure.png",
              ].join("\n\n")}
            />
          </TurnFilesScopeProvider>,
        );
        const image = await screen.findByRole("img", { name: "相对图片" });
        expect(image.getAttribute("src")).toMatch(/^blob:image-/);
        expect(
          await screen.findByRole("img", { name: "本地图片" }),
        ).toHaveAttribute("src", expect.stringMatching(/^blob:image-/));
        expect(
          await screen.findByRole("img", { name: "Windows 图片" }),
        ).toBeVisible();
        expect(
          await screen.findByRole("img", { name: "引用图片" }),
        ).toBeVisible();
        expect(fetchImage).toHaveBeenCalledTimes(4);
        const paths = fetchImage.mock.calls.map(([url]) =>
          decodeURIComponent(String(url)).replace(/\+/g, " "),
        );
        expect(paths.some((url) => url.includes("output/结果 图.png"))).toBe(
          true,
        );
        expect(
          paths.some((url) => url.includes("C:/Work/result one.png")),
        ).toBe(true);
        for (const [, options] of fetchImage.mock.calls)
          expect(options.headers).toMatchObject({
            Authorization: "Bearer image-token",
            "X-Agent-Id": "owner",
            "X-Chat-Id": "chat",
          });
        fireEvent.click(image);
        const viewer = await screen.findByRole("dialog", { name: /相对图片/ });
        expect(
          within(viewer).getByRole("img", { name: "相对图片" }),
        ).toHaveAttribute("src", image.getAttribute("src"));
        expect(open).not.toHaveBeenCalled();
        expect(fetchImage).toHaveBeenCalledTimes(4);
        view.unmount();
        expect(revoke).toHaveBeenCalledTimes(4);
      } finally {
        localStorage.removeItem("qwenpaw_auth_token");
        window.removeEventListener("qwenpaw:open-file-preview", open);
      }
    },
  );

  it("keeps external and embedded images inline without authenticated requests", async () => {
    const fetchImage = vi.fn();
    vi.stubGlobal("fetch", fetchImage);
    render(
      <AssistantMarkdown
        messageId="external-images"
        cursor={false}
        content={
          "![远程图片](https://images.example.com/chart.png)\n\n![嵌入图片](data:image/png;base64,aW1hZ2U=)"
        }
      />,
    );
    expect(
      await screen.findByRole("img", { name: "远程图片" }),
    ).toHaveAttribute("src", "https://images.example.com/chart.png");
    expect(
      await screen.findByRole("img", { name: "嵌入图片" }),
    ).toHaveAttribute("src", "data:image/png;base64,aW1hZ2U=");
    expect(fetchImage).not.toHaveBeenCalled();
  });

  it("retries failed inline image loads and discards late image responses after content changes", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:loaded-image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const fetchImage = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ ok: true, blob: async () => new Blob(["image"]) });
    vi.stubGlobal("fetch", fetchImage);
    const view = render(
      <AssistantMarkdown
        messageId="retry-image"
        cursor={false}
        content="![图片](output/figure.png)"
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));
    expect(await screen.findByRole("img", { name: "图片" })).toHaveAttribute(
      "src",
      "blob:loaded-image",
    );
    let finish: (value: unknown) => void = () => {};
    fetchImage.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    view.rerender(
      <AssistantMarkdown
        messageId="retry-image"
        cursor={false}
        content="![旧图片](output/old.png)"
      />,
    );
    await waitFor(() => expect(fetchImage).toHaveBeenCalledTimes(3));
    view.rerender(
      <AssistantMarkdown
        messageId="retry-image"
        cursor={false}
        content="![新图片](output/new.png)"
      />,
    );
    expect(await screen.findByRole("img", { name: "新图片" })).toHaveAttribute(
      "src",
      "blob:loaded-image",
    );
    await act(async () =>
      finish({ ok: true, blob: async () => new Blob(["old"]) }),
    );
    expect(
      screen.queryByRole("img", { name: "旧图片" }),
    ).not.toBeInTheDocument();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
  });

  it("does not rerender unchanged answer plugins during unrelated composer updates", () => {
    const seen = vi.fn();
    chatExtensions.addCodeBlock("performance", "custom-ui", (props) => {
      seen(props.source);
      return <span>{props.source}</span>;
    });
    function Chat() {
      const [draft, setDraft] = useState("");
      const [source, setSource] = useState("first");
      return (
        <>
          <input
            aria-label="draft"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button onClick={() => setSource("second")}>next delta</button>
          <AssistantMarkdown
            messageId="stable"
            cursor={false}
            content={`\`\`\`custom-ui\n${source}\n\`\`\``}
          />
        </>
      );
    }
    render(<Chat />);
    expect(screen.getByText("first")).toBeInTheDocument();
    seen.mockClear();
    for (let i = 0; i < 30; i++) {
      fireEvent.change(screen.getByLabelText("draft"), {
        target: { value: `draft ${i}` },
      });
    }
    expect(seen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("next delta"));
    expect(screen.getByText("second")).toBeInTheDocument();
    expect(seen).toHaveBeenCalled();
    act(() => {
      chatExtensions.addCodeBlock("performance", "custom-ui", () => (
        <span>reloaded plugin</span>
      ));
    });
    expect(screen.getByText("reloaded plugin")).toBeInTheDocument();
  });

  it.each([false, true])(
    "keeps slash-separated prose literal beside real file and directory references with plugins=%s",
    (plugins) => {
      if (plugins)
        chatExtensions.addCodeBlock("test", "custom-ui", () => <span>UI</span>);
      const path = String.raw`C:\Users\shuai\.qwenpaw\workspaces\default`;
      const view = render(
        <AssistantMarkdown
          messageId="prose-path-boundary"
          cursor={false}
          content={`折腾点代码/脚本，**代码**/脚本，\`代码\`/脚本。\n\n工作目录是\`${path}\`，档案是\`PROFILE.md\`，源文件 [实现](src/app.ts#L12)。`}
        />,
      );
      expect(view.container.textContent?.match(/代码\/脚本/g)).toHaveLength(3);
      expect(
        view.container.querySelector('a[data-directory-reference="/脚本"]'),
      ).toBeNull();
      expect(screen.getAllByRole("link")).toHaveLength(3);
      expect(screen.getByRole("link", { name: path })).toHaveAttribute(
        "data-directory-reference",
        path.replace(/\\/g, "/"),
      );
      expect(screen.getByRole("link", { name: "PROFILE.md" })).toHaveAttribute(
        "data-file-reference",
        "PROFILE.md",
      );
      expect(screen.getByRole("link", { name: "实现 L12" })).toHaveAttribute(
        "data-file-reference",
        "src/app.ts",
      );
    },
  );

  it.each([false, true])(
    "opens inline directory locations in the file manager with original scope and plugins=%s",
    (plugins) => {
      if (plugins)
        chatExtensions.addCodeBlock("test", "custom-ui", () => <span>UI</span>);
      const reveal = vi.fn();
      const preview = vi.fn();
      window.addEventListener("qwenpaw:reveal-file", reveal);
      window.addEventListener("qwenpaw:open-file-preview", preview);
      const path = String.raw`C:\Users\shuai\.qwenpaw\workspaces\default`;
      try {
        render(
          <AssistantMarkdown
            messageId="directory-mentions"
            cursor={false}
            content={`工作目录在 \`${path}\`。也可打开 ${path}。查看 [输出目录](docs/)，构建用 [构建文件](C:/Work/Makefile)。`}
          />,
        );
        const links = screen.getAllByRole("link", { name: path });
        expect(links).toHaveLength(2);
        for (const link of links) {
          expect(link).toHaveAttribute(
            "data-directory-reference",
            path.replace(/\\/g, "/"),
          );
          expect(link.querySelector(".lucide-folder-open")).toBeInTheDocument();
          fireEvent.click(link);
        }
        expect(reveal).toHaveBeenCalledTimes(2);
        expect(reveal.mock.calls[0][0].detail).toMatchObject({
          agentId: "agent-a",
          sessionId: "session-a",
          target: { source: "workspace", path: path.replace(/\\/g, "/") },
        });
        fireEvent.click(screen.getByRole("link", { name: "输出目录" }));
        expect(reveal.mock.calls[2][0].detail.target.path).toBe("docs/");
        expect(preview).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("link", { name: "构建文件" }));
        expect(preview.mock.calls[0][0].detail.target).toMatchObject({
          source: "workspace",
          path: "C:/Work/Makefile",
        });
        expect(reveal).toHaveBeenCalledTimes(3);
      } finally {
        window.removeEventListener("qwenpaw:reveal-file", reveal);
        window.removeEventListener("qwenpaw:open-file-preview", preview);
      }
    },
  );

  it.each([false, true])(
    "opens inline and plain filenames from historical answers with plugins=%s",
    (plugins) => {
      if (plugins)
        chatExtensions.addCodeBlock("test", "custom-ui", () => <span>UI</span>);
      const open = vi.fn();
      window.addEventListener("qwenpaw:open-file-preview", open);
      try {
        const view = render(
          <AssistantMarkdown
            messageId="file-mentions"
            cursor={false}
            content={
              "当前的实情是：`PROFILE.md` 仍为空。写进 PROFILE.md 后继续。查看 src/app.ts:12-18、`./PROFILE.md` 和 `docs/PROFILE.md`，身份是 `default`。\n\n```python\nprint('PROFILE.md')\n```\n\n[`PROFILE.md`](https://example.com) 和 [项目档案](PROFILE.md)"
            }
          />,
        );
        const profiles = screen
          .getAllByRole("link", { name: "PROFILE.md" })
          .filter(
            (link) => link.getAttribute("data-file-reference") === "PROFILE.md",
          );
        expect(profiles).toHaveLength(3);
        fireEvent.click(profiles[0]);
        expect(open.mock.calls[0][0].detail).toMatchObject({
          agentId: "agent-a",
          sessionId: "session-a",
          target: { source: "profile", path: "PROFILE.md" },
        });
        fireEvent.click(profiles[1]);
        expect(open.mock.calls[1][0].detail.target.source).toBe("profile");
        fireEvent.click(profiles[2]);
        expect(open.mock.calls[2][0].detail.target).toMatchObject({
          source: "workspace",
          path: "PROFILE.md",
        });
        fireEvent.click(screen.getByRole("link", { name: "app.ts L12–18" }));
        expect(open.mock.calls[3][0].detail.target).toMatchObject({
          source: "workspace",
          path: "src/app.ts",
          line: 12,
          endLine: 18,
        });
        fireEvent.click(
          view.container.querySelector(
            '[data-file-reference="docs/PROFILE.md"]',
          )!,
        );
        expect(open.mock.calls[4][0].detail.target).toMatchObject({
          source: "workspace",
          path: "docs/PROFILE.md",
        });
        fireEvent.click(screen.getByRole("link", { name: "项目档案" }));
        expect(open.mock.calls[5][0].detail.target).toMatchObject({
          source: "workspace",
          path: "PROFILE.md",
        });
        expect(view.container.querySelector("code")).toHaveTextContent(
          "default",
        );
        expect(
          view.container.querySelector('a[href="https://example.com"]'),
        ).toHaveTextContent("PROFILE.md");
        expect(
          view.container.querySelector('a[href="https://example.com"] a'),
        ).toBeNull();
      } finally {
        window.removeEventListener("qwenpaw:open-file-preview", open);
      }
    },
  );

  it("keeps file mention routing when a streamed filename finishes and is restored from history", () => {
    const view = render(
      <AssistantMarkdown
        messageId="streamed-mention"
        cursor={false}
        content="写进 `PROFILE.m"
      />,
    );
    view.rerender(
      <AssistantMarkdown
        messageId="streamed-mention"
        cursor={false}
        content="写进 `PROFILE.md`"
      />,
    );
    expect(screen.getByRole("link", { name: "PROFILE.md" })).toHaveAttribute(
      "data-file-reference",
      "PROFILE.md",
    );
    view.unmount();
    render(
      <AssistantMarkdown
        messageId="history-mention"
        cursor={false}
        content="写进 `PROFILE.md`"
      />,
    );
    expect(screen.getByRole("link", { name: "PROFILE.md" })).toHaveAttribute(
      "data-file-reference",
      "PROFILE.md",
    );
  });

  it("adopts a newly allocated session and keeps references bound to it across later navigation", () => {
    const open = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", open);
    const response = (
      <AssistantMarkdown
        messageId="allocation"
        cursor={false}
        content="[source](src/app.ts#L12)"
      />
    );
    const scope = {
      kind: "session" as const,
      agentId: "agent-a",
      sessionId: "new",
    };
    try {
      const view = render(
        <TurnFilesScopeProvider value={scope}>
          {response}
        </TurnFilesScopeProvider>,
      );
      view.rerender(
        <TurnFilesScopeProvider
          value={{ ...scope, sessionId: "allocated", chatId: "chat-a" }}
        >
          {response}
        </TurnFilesScopeProvider>,
      );
      fireEvent.click(screen.getByRole("link", { name: "source L12" }));
      expect(open.mock.calls[0][0].detail).toMatchObject({
        agentId: "agent-a",
        sessionId: "allocated",
        chatId: "chat-a",
      });
      view.rerender(
        <TurnFilesScopeProvider
          value={{ ...scope, sessionId: "other", chatId: "chat-b" }}
        >
          {response}
        </TurnFilesScopeProvider>,
      );
      fireEvent.click(screen.getByRole("link", { name: "source L12" }));
      expect(open.mock.calls[1][0].detail).toMatchObject({
        sessionId: "allocated",
        chatId: "chat-a",
      });
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", open);
    }
  });
  it.each([false, true])(
    "opens file references through the real Markdown renderer with plugins=%s",
    (plugins) => {
      if (plugins)
        chatExtensions.addCodeBlock("test", "custom-ui", () => <span>UI</span>);
      const open = vi.fn();
      window.addEventListener("qwenpaw:open-file-preview", open);
      try {
        render(
          <AssistantMarkdown
            messageId="file-references"
            cursor={false}
            content={
              "See [implementation](C:/Work/src/app.ts:12-18), [notes](<docs/research notes.md#L8>) and [website](https://example.com)."
            }
          />,
        );
        const reference = screen.getByRole("link", {
          name: "implementation L12–18",
        });
        expect(reference).toHaveAttribute(
          "title",
          "C:/Work/src/app.ts · L12–18",
        );
        fireEvent.click(reference);
        expect(open.mock.calls[0][0].detail).toMatchObject({
          agentId: "agent-a",
          sessionId: "session-a",
          target: {
            source: "workspace",
            path: "C:/Work/src/app.ts",
            line: 12,
            endLine: 18,
          },
        });
        fireEvent.click(screen.getByRole("link", { name: "notes L8" }));
        expect(open.mock.calls[1][0].detail.target).toMatchObject({
          path: "docs/research notes.md",
          line: 8,
        });
        expect(screen.getByRole("link", { name: "website" })).toHaveAttribute(
          "href",
          "https://example.com",
        );
      } finally {
        window.removeEventListener("qwenpaw:open-file-preview", open);
      }
    },
  );

  it("allows selecting a file reference without previewing it on drag or double-click", () => {
    const open = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", open);
    vi.useFakeTimers();
    try {
      render(
        <AssistantMarkdown
          messageId="selection-reference"
          cursor={false}
          content="[proposal](documents/proposal.pdf)"
        />,
      );
      const link = screen.getByRole("link", { name: "proposal" });
      const selection = window.getSelection()!;
      selection.selectAllChildren(link);
      fireEvent.pointerDown(link);
      selection.removeAllRanges();
      fireEvent.click(link, { detail: 1 });
      vi.advanceTimersByTime(500);
      expect(open).not.toHaveBeenCalled();
      fireEvent.pointerDown(link, { clientX: 10, clientY: 10 });
      fireEvent.pointerMove(link, { clientX: 70, clientY: 11 });
      fireEvent.click(link, { detail: 1 });
      vi.advanceTimersByTime(500);
      expect(open).not.toHaveBeenCalled();
      fireEvent.click(link, { detail: 1 });
      fireEvent.click(link, { detail: 2 });
      vi.advanceTimersByTime(500);
      expect(open).not.toHaveBeenCalled();
      fireEvent.click(link, { detail: 1 });
      vi.advanceTimersByTime(500);
      expect(open).toHaveBeenCalledOnce();
      fireEvent.keyDown(link, { key: "Enter" });
      expect(open).toHaveBeenCalledTimes(2);
    } finally {
      window.getSelection()?.removeAllRanges();
      window.removeEventListener("qwenpaw:open-file-preview", open);
      vi.useRealTimers();
    }
  });

  it("opens an inline original-document citation in its owning chat and leaves web links separate", () => {
    const open = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", open);
    try {
      render(
        <AssistantMarkdown
          messageId="contract-citation"
          cursor={false}
          content={
            "调整因子为 **0.89** [查看合同附件四](<./资料/合同附件四.xlsx#sheet=原表&column=D>)。[网页背景](https://example.com)."
          }
        />,
      );
      const original = screen.getByRole("link", { name: /查看合同附件四/ });
      expect(original).toHaveAttribute("data-source-citation", "spreadsheet");
      fireEvent.click(original);
      expect(open.mock.calls[0][0].detail).toMatchObject({
        agentId: "agent-a",
        sessionId: "session-a",
        target: {
          source: "workspace",
          path: "资料/合同附件四.xlsx",
          citation: { kind: "spreadsheet", sheet: "原表", column: "D" },
        },
      });
      expect(screen.getByRole("link", { name: "网页背景" })).toHaveAttribute(
        "href",
        "https://example.com",
      );
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", open);
    }
  });

  it("keeps the original file preview action inside a responsive file table", () => {
    const open = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", open);
    try {
      render(
        <AssistantMarkdown
          messageId="file-table"
          content={
            "| 文件 | 说明 |\n| --- | --- |\n| [2026 年底完成工作量-结算版.xlsx](reports/settlement.xlsx) | 补齐工程量和含税结算金额。 |"
          }
          cursor={false}
        />,
      );
      const table = screen.getByRole("table");
      expect(table.parentElement).toHaveAttribute(
        "data-chat-file-table-viewport",
      );
      expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
      expect(
        within(table).getByRole("cell", { name: "补齐工程量和含税结算金额。" }),
      ).toBeInTheDocument();
      const link = within(table).getByRole("link", {
        name: "2026 年底完成工作量-结算版.xlsx",
      });
      expect(link).toHaveAttribute(
        "data-file-reference",
        "reports/settlement.xlsx",
      );
      fireEvent.click(link);
      expect(open.mock.calls[0][0].detail).toMatchObject({
        agentId: "agent-a",
        sessionId: "session-a",
        target: { path: "reports/settlement.xlsx" },
      });
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", open);
    }
  });

  it("keeps streamed file references and history on the same original destination", () => {
    const view = render(
      <AssistantMarkdown
        messageId="stream-file"
        cursor={false}
        content="See [source](src/app.ts#L"
      />,
    );
    view.rerender(
      <AssistantMarkdown
        messageId="stream-file"
        cursor={false}
        content="See [source](src/app.ts#L12C4)"
      />,
    );
    expect(screen.getByRole("link", { name: "source L12 C4" })).toHaveAttribute(
      "title",
      "src/app.ts · L12 C4",
    );
    expect(view.container.textContent).toContain("See");
  });

  it("keeps answer text selectable for quoting across a file reference", () => {
    const view = render(
      <div data-answer-quote-source="answer:0">
        <AssistantMarkdown
          messageId="answer"
          cursor={false}
          content="Read [source](src/app.ts#L12) for details."
        />
      </div>,
    );
    const source = view.container.querySelector("[data-answer-quote-source]")!;
    const range = document.createRange();
    range.selectNodeContents(source);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    expect(getAnswerSelection(view.container, selection)).toMatchObject({
      messageId: "answer:0",
    });
    selection.removeAllRanges();
  });

  it("normalizes registration and fence languages and restores an earlier renderer", () => {
    chatExtensions.addCodeBlock("test", " My-UI ", ({ language }) => (
      <span>first renderer: {language}</span>
    ));
    const latest = chatExtensions.addCodeBlock("test", "my-ui", () => (
      <span>latest renderer</span>
    ));
    const view = render(
      <AssistantMarkdown
        messageId="case"
        content={'```MY-UI title="Example"\nsource\n```'}
        cursor={false}
      />,
    );
    expect(screen.getByText("latest renderer")).toBeInTheDocument();
    act(() => latest.dispose());
    expect(screen.getByText("first renderer: my-ui")).toBeInTheDocument();
    act(() => chatExtensions.disposeAll("test"));
    expect(screen.queryByText("first renderer: my-ui")).not.toBeInTheDocument();
    expect(view.container.querySelector("code")).toHaveTextContent("source");
  });

  it.each(["openui-lang", "custom-ui"])(
    "keeps streamed %s source inside its renderer across token boundaries",
    (language) => {
      chatExtensions.addCodeBlock("test", language, () => (
        <span>Interactive content</span>
      ));
      const content = `Before\n\n\`\`\`${language} title="Demo"\nroot = Stack([privateDefinition])\n\`\`\`\n\nAfter`;
      const view = render(
        <AssistantMarkdown
          messageId="source"
          content=""
          cursor={false}
          isStreaming
        />,
      );
      for (let i = 1; i <= content.length; i++) {
        view.rerender(
          <AssistantMarkdown
            messageId="source"
            content={content.slice(0, i)}
            cursor={false}
            isStreaming
          />,
        );
        expect(
          view.container.querySelector("code")?.textContent?.trim() ?? "",
        ).toBe("");
        expect(view.container.textContent).not.toContain("root =");
      }
      expect(view.container.textContent).toMatch(
        /Before[\s\S]*Interactive content[\s\S]*After/,
      );
    },
  );

  it("does not finalize an open fence between native deltas with no text cursor", () => {
    const seen: ChatCodeBlockProps[] = [];
    chatExtensions.addCodeBlock("test", "openui-lang", (props) => {
      seen.push(props);
      return <span>{props.isStreaming ? "Generating UI" : "Final UI"}</span>;
    });
    const content = 'Before\n\n```openui-lang\nroot = TextContent("hello")';
    const view = render(
      <AssistantMarkdown
        messageId="native"
        content=""
        cursor={false}
        isStreaming
      />,
    );
    for (let i = 1; i <= content.length; i++) {
      view.rerender(
        <AssistantMarkdown
          messageId="native"
          content={content.slice(0, i)}
          cursor={false}
          isStreaming
        />,
      );
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((props) => props.isStreaming)).toBe(true);
    expect(screen.queryByText("Final UI")).not.toBeInTheDocument();
    // A closing fence can finish this block while the message continues.
    view.rerender(
      <AssistantMarkdown
        messageId="native"
        content={content + "\n```"}
        cursor={false}
        isStreaming
      />,
    );
    expect(screen.getByText("Final UI")).toBeInTheDocument();
    // A response ending without a closing fence must still leave the placeholder.
    view.rerender(
      <AssistantMarkdown
        messageId="native"
        content={content}
        cursor={false}
        isStreaming={false}
      />,
    );
    expect(screen.getByText("Final UI")).toBeInTheDocument();
  });

  it("streams original source and preserves local state as later blocks arrive", () => {
    const seen: ChatCodeBlockProps[] = [];
    function UI(props: ChatCodeBlockProps) {
      seen.push(props);
      const [value, setValue] = useState(5);
      return (
        <button disabled={props.isStreaming} onClick={() => setValue(8)}>
          {value}
        </button>
      );
    }
    const registration = chatExtensions.addCodeBlock("test", "openui-lang", UI);
    const start = 'Before\n\n```openui-lang\nroot = TextContent("hello")';
    const view = render(
      <AssistantMarkdown messageId="m1" content={start} cursor />,
    );
    expect(seen[seen.length - 1]?.source).toBe('root = TextContent("hello")\n');
    expect(seen[seen.length - 1]?.isStreaming).toBe(true);
    const blockId = seen[seen.length - 1]?.blockId;
    const closed = start + "\n```\n\nAfter";
    view.rerender(<AssistantMarkdown messageId="m1" content={closed} cursor />);
    expect(seen[seen.length - 1]?.isStreaming).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(screen.getByRole("button", { name: "8" })).toBeEnabled();
    const withSecond =
      closed + '\n\n```openui-lang\nroot = TextContent("second")';
    view.rerender(
      <AssistantMarkdown messageId="m1" content={withSecond} cursor />,
    );
    expect(screen.getByRole("button", { name: "8" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "5" })).toBeDisabled();
    view.rerender(
      <AssistantMarkdown
        messageId="m1"
        content={withSecond + "\n```"}
        cursor={false}
      />,
    );
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "8",
      "5",
    ]);
    expect(
      seen
        .slice()
        .reverse()
        .find((p) => p.source.includes("hello"))?.blockId,
    ).toBe(blockId);
    expect(view.container.textContent).toMatch(/Before\s*8\s*After\s*5/);
    act(() => registration.dispose());
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(view.container.querySelectorAll("code")).toHaveLength(2);
  });

  it("renders ordinary and escaped examples as code; restores an earlier registration", () => {
    chatExtensions.addCodeBlock("a", "openui-lang", () => (
      <span>first plugin</span>
    ));
    const second = chatExtensions.addCodeBlock("b", "openui-lang", () => (
      <span>second plugin</span>
    ));
    const content =
      '```js\nalert(1)\n```\n\n````text\n```openui-lang\nroot = TextContent("example")\n```\n````\n\n```openui-lang\nroot = TextContent("live")\n```';
    const view = render(
      <AssistantMarkdown content={content} cursor={false} messageId="m2" />,
    );
    expect(screen.getByText("second plugin")).toBeInTheDocument();
    expect(view.container.querySelectorAll("code")).toHaveLength(2);
    act(() => second.dispose());
    expect(screen.getByText("first plugin")).toBeInTheDocument();
  });

  it("handles a mixed response split at every character boundary", () => {
    const sources: string[] = [];
    chatExtensions.addCodeBlock("test", "openui-lang", (props) => {
      sources.push(props.source);
      return <span data-testid="inline">{props.source}</span>;
    });
    const content =
      'Before\n\n```openui-lang\nroot = TextContent("hello")\n```\n\nAfter';
    const view = render(
      <AssistantMarkdown messageId="chunked" content="" cursor />,
    );
    for (let i = 1; i <= content.length; i++) {
      view.rerender(
        <AssistantMarkdown
          messageId="chunked"
          content={content.slice(0, i)}
          cursor
        />,
      );
    }
    view.rerender(
      <AssistantMarkdown
        messageId="chunked"
        content={content}
        cursor={false}
      />,
    );
    expect(screen.getAllByTestId("inline")).toHaveLength(1);
    expect(sources[sources.length - 1]).toBe('root = TextContent("hello")\n');
    expect(sources.every((source) => !source.includes(":dot:"))).toBe(true);
    expect(view.container.textContent).toMatch(
      /Before[\s\S]*hello[\s\S]*After/,
    );
  });

  it("preserves identical UI blocks and their state when late references restructure Markdown", () => {
    const seen: string[] = [];
    let mounts = 0;
    chatExtensions.addCodeBlock("test", "openui-lang", (props) => {
      const [value, setValue] = useState(5);
      React.useEffect(() => {
        mounts++;
      }, []);
      seen.push(props.blockId);
      return <button onClick={() => setValue(8)}>{value}</button>;
    });
    const block = "```openui-lang\nsame source\n```";
    const content = `[reference][ref]\n\n${block}\n\n> ${block
      .split("\n")
      .join("\n> ")}`;
    const view = render(
      <AssistantMarkdown messageId="refs" content={content} cursor />,
    );
    const ids = [...new Set(seen)];
    expect(ids).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button")[0]);
    const button = screen.getByRole("button", { name: "8" });
    view.rerender(
      <AssistantMarkdown
        messageId="refs"
        content={content + "\n\n[ref]: https://example.com"}
        cursor={false}
      />,
    );
    expect(screen.getByRole("link", { name: "reference" })).toHaveAttribute(
      "href",
      "https://example.com",
    );
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "8",
      "5",
    ]);
    expect(screen.getByRole("button", { name: "8" })).toBe(button);
    expect([...new Set(seen)]).toEqual(ids);
    expect(mounts).toBe(2);
  });

  it.each(["openui-lang", "my-ui"])(
    "keeps a %s footnote form separate when a new body block moves it",
    (language) => {
      const submissions: { blockId: string; value: string }[] = [];
      let mounts = 0;
      chatExtensions.addCodeBlock("test", language, ({ blockId }) => {
        const [value, setValue] = useState("");
        React.useEffect(() => {
          mounts++;
        }, []);
        return (
          <div>
            <input
              aria-label="Name"
              data-block-id={blockId}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            <button onClick={() => submissions.push({ blockId, value })}>
              Submit
            </button>
          </div>
        );
      });
      const block = "```" + language + "\nsame source\n```";
      const content =
        "Details[^note].\n\n[^note]:\n    " + block.split("\n").join("\n    ");
      const view = render(
        <AssistantMarkdown messageId="footnote" content={content} cursor />,
      );
      const note = screen.getByRole("textbox");
      const noteId = note.getAttribute("data-block-id");
      note.focus();
      fireEvent.change(note, { target: { value: "edited note" } });
      const tail = "\n\nNew body form:\n\n" + block;
      for (let i = 1; i <= tail.length; i++) {
        view.rerender(
          <AssistantMarkdown
            messageId="footnote"
            content={content + tail.slice(0, i)}
            cursor
          />,
        );
        expect(view.container.querySelector("[data-footnotes] input")).toBe(
          note,
        );
        expect(note).toHaveValue("edited note");
        expect(note).toHaveAttribute("data-block-id", noteId);
        expect(note).toHaveFocus();
      }
      const [body, afterNote] = screen.getAllByRole("textbox");
      expect(afterNote).toBe(note);
      expect(body).toHaveValue("");
      expect(body.getAttribute("data-block-id")).not.toBe(noteId);
      expect(mounts).toBe(2);
      fireEvent.change(body, { target: { value: "edited body" } });
      const buttons = screen.getAllByRole("button", { name: "Submit" });
      fireEvent.click(buttons[0]);
      fireEvent.click(buttons[1]);
      expect(submissions).toEqual([
        { blockId: body.getAttribute("data-block-id"), value: "edited body" },
        { blockId: noteId, value: "edited note" },
      ]);
    },
  );

  it("keeps multiple blocks in a footnote when an earlier footnote reference resolves", () => {
    chatExtensions.addCodeBlock("test", "custom-ui", ({ blockId }) => (
      <input aria-label="Name" data-block-id={blockId} defaultValue="" />
    ));
    const block = "```custom-ui\nsame source\n```";
    const content =
      "See[^early] and[^late].\n\n[^late]:\n    " +
      (block + "\n\n" + block).split("\n").join("\n    ");
    const view = render(
      <AssistantMarkdown messageId="notes" content={content} cursor />,
    );
    const [first, second] = screen.getAllByRole("textbox");
    fireEvent.change(first, { target: { value: "first note" } });
    fireEvent.change(second, { target: { value: "second note" } });
    const ids = [first, second].map((input) =>
      input.getAttribute("data-block-id"),
    );
    view.rerender(
      <AssistantMarkdown
        messageId="notes"
        content={
          content + "\n\n[^early]:\n    " + block.split("\n").join("\n    ")
        }
        cursor={false}
      />,
    );
    const [early, ...late] = screen.getAllByRole("textbox");
    expect(early).toHaveValue("");
    expect(late).toEqual([first, second]);
    expect(first).toHaveValue("first note");
    expect(second).toHaveValue("second note");
    expect(late.map((input) => input.getAttribute("data-block-id"))).toEqual(
      ids,
    );
    expect(new Set([early.getAttribute("data-block-id"), ...ids]).size).toBe(3);
  });

  it.each(["openui-lang", "my-ui"])(
    "matches %s fences with metadata",
    (language) => {
      const seen: ChatCodeBlockProps[] = [];
      chatExtensions.addCodeBlock("custom", language, (props) => {
        seen.push(props);
        return <button>Custom UI</button>;
      });
      render(
        <AssistantMarkdown
          messageId="metadata"
          content={
            "```" + language.toUpperCase() + ' title="Demo"\nsource\n```'
          }
          cursor={false}
        />,
      );
      expect(
        screen.getByRole("button", { name: "Custom UI" }),
      ).toBeInTheDocument();
      expect(seen[seen.length - 1]).toMatchObject({
        language,
        source: "source\n",
        isStreaming: false,
      });
    },
  );

  it("keeps editable fields focused across stream updates and late reference resolution", () => {
    chatExtensions.addCodeBlock("test", "openui-lang", () => (
      <input aria-label="Name" defaultValue="" />
    ));
    const content = "[reference][ref]\n\n```openui-lang\nform\n```";
    const view = render(
      <React.StrictMode>
        <AssistantMarkdown messageId="form" content={content} cursor />
      </React.StrictMode>,
    );
    const input = screen.getByRole("textbox");
    input.focus();
    fireEvent.change(input, { target: { value: "Alice" } });
    for (const tail of [
      "\n\nMore text",
      "\n\nMore text\n\n[ref]: https://example.com",
    ]) {
      view.rerender(
        <React.StrictMode>
          <AssistantMarkdown messageId="form" content={content + tail} cursor />
        </React.StrictMode>,
      );
      expect(screen.getByRole("textbox")).toBe(input);
      expect(input).toHaveValue("Alice");
      expect(input).toHaveFocus();
    }
    view.rerender(
      <React.StrictMode>
        <AssistantMarkdown
          messageId="new-message"
          content={content}
          cursor={false}
        />
      </React.StrictMode>,
    );
    expect(screen.getByRole("textbox")).not.toBe(input);
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("keeps ordinary Markdown and unregistered languages on the default path", () => {
    const view = render(
      <AssistantMarkdown
        messageId="plain"
        content={
          '[reference][ref]\n\n```openui-lang title="Example"\nsource\n```\n\n[ref]: https://example.com'
        }
        cursor={false}
      />,
    );
    expect(screen.getByRole("link", { name: "reference" })).toHaveAttribute(
      "href",
      "https://example.com",
    );
    expect(view.container.querySelector("code")).toHaveTextContent("source");
    expect(
      view.container.querySelector('span[style="display: contents;"]'),
    ).toBeNull();
  });

  it("isolates a throwing plugin to the original code fallback", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    chatExtensions.addCodeBlock("bad", "openui-lang", () => {
      throw new Error("broken");
    });
    const view = render(
      <AssistantMarkdown
        content={"Before\n\n```openui-lang\ninvalid\n```\n\nAfter"}
        cursor={false}
        messageId="m3"
      />,
    );
    expect(view.container.querySelector("code")?.textContent).toContain(
      "invalid",
    );
    expect(view.container.textContent).toContain("After");
    log.mockRestore();
  });
});

describe("currency and math in assistant replies", () => {
  const renderReply = (content: string) =>
    render(
      <AssistantMarkdown messageId="money" content={content} cursor={false} />,
    );
  const mathCount = (container: HTMLElement) =>
    container.querySelectorAll(".katex").length;

  it.each([
    "The plan costs $5 a month, or $50 a year.",
    "Pricing: ($1.65/M input, ~$4.95/M output)",
    "Flights range from $208-$532.",
    "价格$5，优惠价$3。",
    "It costs $20.",
  ])("shows dollar amounts as plain text: %s", (content) => {
    const view = renderReply(content);
    expect(mathCount(view.container)).toBe(0);
    expect(view.container.textContent).toContain(content);
  });

  it.each([
    ["inline dollars", "Solve $2x + 1 = 7$ for x.", ["Solve ", " for x."]],
    ["inline double dollars", "$$E = mc^2$$", []],
    ["block dollars", "$$\n\\int_0^1 x\\,dx\n$$", []],
    [
      "inline parentheses",
      "Then \\(a^2 + b^2 = c^2\\) holds.",
      ["Then ", " holds."],
    ],
    ["block brackets", "\\[\n\\frac{a}{b}\n\\]", []],
  ])("still renders %s math with KaTeX", (_name, content, keptText) => {
    const view = renderReply(content);
    expect(mathCount(view.container)).toBe(1);
    for (const text of keptText)
      expect(view.container.textContent).toContain(text);
  });

  it.each([
    [
      "separate paragraphs",
      "The plan costs $5 a month, or $50 a year.\n\nSolve $2x + 1 = 7$ for x.",
      "The plan costs $5 a month, or $50 a year.",
    ],
    ["one paragraph", "It costs $5 if $x = 5$.", "It costs $5 if "],
  ])(
    "renders only the formula when prices and math share %s",
    (_name, content, priceText) => {
      const view = renderReply(content);
      expect(mathCount(view.container)).toBe(1);
      expect(view.container.textContent).toContain(priceText);
    },
  );

  it("keeps dollar amounts as plain text while a reply streams", () => {
    const content = "Pricing: ($1.65/M input, ~$4.95/M output)";
    const view = render(
      <AssistantMarkdown messageId="money" content="" cursor isStreaming />,
    );
    for (let i = 1; i <= content.length; i++) {
      const partial = content.slice(0, i);
      view.rerender(
        <AssistantMarkdown
          messageId="money"
          content={partial}
          cursor
          isStreaming
        />,
      );
      expect(view.container.querySelector("a"), partial).toBeNull();
      // Text that ends at a "$" is still ambiguous: the next character decides
      // whether that "$" closes a formula or starts a price.
      if (!partial.endsWith("$"))
        expect(mathCount(view.container), partial).toBe(0);
    }
    view.rerender(
      <AssistantMarkdown messageId="money" content={content} cursor={false} />,
    );
    expect(mathCount(view.container)).toBe(0);
    expect(view.container.textContent).toContain(content);
  });
});

describe("segmented Markdown rendering", () => {
  it("preserves completed DOM while appending a mixed Markdown tail", () => {
    const prefix = Array.from(
      { length: 100 },
      (_, index) =>
        `## Section ${index}\n\n${"A paragraph with **emphasis**. ".repeat(
          20,
        )}\n\n`,
    ).join("");
    const content =
      prefix +
      "| Name | Value |\n| --- | --- |\n| Item | 1 |\n\n```text\ncode example\n```\n\nTail";
    const view = render(
      <AssistantMarkdown messageId="large" content={content} cursor={false} />,
    );
    const heading = screen.getByRole("heading", { name: "Section 0" });
    expect(view.container.querySelector("table")).toHaveTextContent("Item");
    expect(view.container.querySelector("code")).toHaveTextContent(
      "code example",
    );
    view.rerender(
      <AssistantMarkdown
        messageId="large"
        content={content + " continues"}
        cursor={false}
      />,
    );
    expect(screen.getByRole("heading", { name: "Section 0" })).toBe(heading);
    expect(view.container.textContent).toContain("Tail continues");
  });
});

function TableFixture({ children }: React.PropsWithChildren) {
  return (
    <ConfigProvider theme={{ token: { motion: false } }}>
      {children}
    </ConfigProvider>
  );
}

it("charts compatible table columns alongside plugins and exports filtered rows as inert CSV", async () => {
  const { default: i18n, i18nReady } = await import("../../i18n");
  await i18nReady;
  await i18n.changeLanguage("en");
  chatExtensions.addCodeBlock("test", "custom-ui", () => <span>Card</span>);
  const url = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:export");
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  render(
    <AssistantMarkdown
      messageId="result"
      cursor={false}
      content={[
        "| @well | Ratio | Rate | Mixed |",
        "| --- | --- | --- | --- |",
        "| =SUM(1,2) | -25% | 0 | 1 MPa |",
        "| **B** | 75% | 1,500 | 2 kPa |",
      ].join("\n")}
    />,
    { wrapper: TableFixture },
  );
  fireEvent.click(screen.getByRole("button", { name: "Explore table" }));
  const modal = await screen.findByRole(
    "dialog",
    { name: "Explore table" },
    { timeout: 5000 },
  );
  const dialog = within(modal);
  fireEvent.click(dialog.getByText("Bar chart"));
  expect(modal.querySelector('[data-negative="true"]')).toHaveStyle({
    left: "0%",
    width: "25%",
  });
  expect(modal.querySelector('[data-negative="false"]')).toHaveStyle({
    left: "25%",
    width: "75%",
  });
  expect(dialog.getAllByRole("option").map((node) => node.textContent)).toEqual(
    ["Ratio", "Rate"],
  );
  fireEvent.change(dialog.getByRole("combobox"), { target: { value: "2" } });
  await waitFor(() => expect(dialog.getByText("1,500")).toBeVisible());
  expect(modal.querySelector('[data-negative="false"]')).toHaveStyle({
    width: "0%",
  });
  fireEvent.change(dialog.getByRole("searchbox"), { target: { value: "sum" } });
  fireEvent.click(dialog.getByRole("button", { name: "Export CSV (1)" }));
  expect(click).toHaveBeenCalledTimes(1);
  const blob = url.mock.calls[0][0] as Blob;
  const csv = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsText(blob);
  });
  expect(csv).toBe(
    '"\'@well","Ratio","Rate","Mixed"\r\n"\'=SUM(1,2)","-25%","0","1 MPa"',
  );
});

it("filters signed readings without mistaking gaps for zero or dropping the current sort", async () => {
  const { default: i18n, i18nReady } = await import("../../i18n");
  await i18nReady;
  await i18n.changeLanguage("en");
  render(
    <AssistantMarkdown
      messageId="measurements"
      cursor={false}
      content={[
        "| Well | Rate | Error | Mixed |",
        "| --- | --- | --- | --- |",
        "| A | 111 | 20% | 1 MPa |",
        "| B | 122 | — | 2 kPa |",
        "| C | 133 | −32% | — |",
        "| D | 144 | +26% | 4 MPa |",
        "| E | 155 | 0% | 5 MPa |",
        "| F | 166 | | 6 MPa |",
      ].join("\n")}
    />,
    { wrapper: TableFixture },
  );
  fireEvent.click(screen.getByRole("button", { name: "Explore table" }));
  const modal = await screen.findByRole(
    "dialog",
    { name: "Explore table" },
    { timeout: 5000 },
  );
  const dialog = within(modal);
  const order = () =>
    Array.from(
      modal.querySelectorAll("tbody td:nth-child(2)"),
      (cell) => cell.textContent,
    );
  fireEvent.click(dialog.getByRole("button", { name: "Error" }));
  expect(order()).toEqual(["C", "E", "A", "D", "B", "F"]);
  fireEvent.click(dialog.getByRole("button", { name: "Error" }));
  fireEvent.click(dialog.getByText("Bar chart"));
  expect(order()).toEqual(["D", "A", "E", "C", "B", "F"]);
  expect(dialog.getAllByRole("option").map((node) => node.textContent)).toEqual(
    ["Rate", "Error"],
  );
  expect(dialog.getByRole("combobox")).toHaveValue("2");
  expect(modal.querySelectorAll("[data-negative]")).toHaveLength(4);
  await waitFor(() => expect(dialog.getByText("0%")).toBeVisible());
  fireEvent.click(dialog.getByRole("button", { name: "Filter by value" }));
  const comparison = dialog.getByRole("combobox", { name: "Comparison" });
  const threshold = dialog.getByRole("textbox", { name: "Threshold" });
  fireEvent.change(comparison, { target: { value: "abs" } });
  fireEvent.change(threshold, { target: { value: "20" } });
  expect(order()).toEqual(["D", "C"]);
  fireEvent.click(dialog.getByText("Table", { exact: true }));
  expect(order()).toEqual(["D", "C"]);
  fireEvent.change(threshold, { target: { value: "20 kPa" } });
  expect(dialog.getByRole("button", { name: "Export CSV (0)" })).toBeDisabled();
  expect(threshold).toHaveAttribute("aria-invalid", "true");
  fireEvent.change(comparison, { target: { value: "missing" } });
  expect(order()).toEqual(["B", "F"]);
  fireEvent.click(dialog.getByRole("button", { name: "Clear" }));
  fireEvent.click(dialog.getByText("Bar chart"));
  expect(dialog.getByRole("combobox")).toHaveValue("2");
  expect(order()).toEqual(["D", "A", "E", "C", "B", "F"]);
});

it("limits bulk selection to matching rows and never exports unselected rows when all picks are hidden", async () => {
  const { default: i18n, i18nReady } = await import("../../i18n");
  await i18nReady;
  await i18n.changeLanguage("en");
  render(
    <AssistantMarkdown
      messageId="many-wells"
      cursor={false}
      content={
        "| Well | Group |\n| --- | --- |\n" +
        Array.from(
          { length: 61 },
          (_, i) => `| W${i} | ${i === 0 ? "first" : "others"} |`,
        ).join("\n")
      }
    />,
    { wrapper: TableFixture },
  );
  fireEvent.click(screen.getByRole("button", { name: "Explore table" }));
  const dialog = within(
    await screen.findByRole(
      "dialog",
      { name: "Explore table" },
      { timeout: 5000 },
    ),
  );
  const selectAll = dialog.getByRole("checkbox", {
    name: "Select all matching rows",
  });
  const search = dialog.getByRole("searchbox");
  fireEvent.click(dialog.getByRole("checkbox", { name: "W0" }));
  fireEvent.change(search, { target: { value: "others" } });
  await waitFor(() =>
    expect(
      dialog.getByText("Selected rows outside this filter: 1"),
    ).toBeVisible(),
  );
  expect(dialog.getByRole("button", { name: "Export CSV (0)" })).toBeDisabled();
  fireEvent.click(selectAll);
  expect(dialog.getByRole("button", { name: "Export CSV (60)" })).toBeEnabled();
  fireEvent.change(search, { target: { value: "" } });
  expect(dialog.getByRole("checkbox", { name: "W0" })).toBeChecked();
  expect(dialog.getByRole("button", { name: "Export CSV (61)" })).toBeEnabled();
  fireEvent.change(search, { target: { value: "others" } });
  fireEvent.click(selectAll);
  fireEvent.change(search, { target: { value: "" } });
  expect(dialog.getByRole("button", { name: "Export CSV (1)" })).toBeEnabled();
  expect(dialog.getByRole("checkbox", { name: "W0" })).toBeChecked();
});

it("searches the unmounted tail of a history table while keeping its original row window", async () => {
  const { default: i18n, i18nReady } = await import("../../i18n");
  await i18nReady;
  await i18n.changeLanguage("en");
  const content =
    "| Name | Value |\n| --- | --- |\n" +
    Array.from(
      { length: 260 },
      (_, i) => "| Area " + i + " | " + i + " |",
    ).join("\n");
  const view = render(
    <div data-history-message-window="true">
      <AssistantMarkdown
        messageId="large-data"
        content={content}
        cursor={false}
      />
    </div>,
    { wrapper: TableFixture },
  );
  expect(view.container.querySelectorAll("tr[data-window-row]")).toHaveLength(
    32,
  );
  expect(screen.queryByText("Area 259")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Explore table" }));
  const dialog = within(
    await screen.findByRole(
      "dialog",
      { name: "Explore table" },
      { timeout: 5000 },
    ),
  );
  fireEvent.change(dialog.getByRole("searchbox"), {
    target: { value: "Area 259" },
  });
  await waitFor(() => expect(dialog.getByText("Area 259")).toBeVisible());
  expect(view.container.querySelectorAll("tr[data-window-row]")).toHaveLength(
    32,
  );
});
