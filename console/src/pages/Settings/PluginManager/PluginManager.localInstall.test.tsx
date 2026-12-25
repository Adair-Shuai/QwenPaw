// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { ConfigProvider } from "antd";
import JSZip from "jszip";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PluginManagerPage from "./index";

const h = vi.hoisted(() => ({
  message: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
  reload: vi.fn(),
  t: (key: string) => key,
}));
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: h.t }),
}));
vi.mock("@/hooks/useAppMessage", () => ({
  useAppMessage: () => ({ message: h.message }),
}));
vi.mock("@/plugins/usePluginLoader", () => ({
  reloadFrontendPlugin: h.reload,
}));

const manifest = {
  id: "uno",
  name: "Uno",
  version: "1.0.0",
  type: "general",
  entry: { frontend: "ui/dist/index.js" },
};
const installed = {
  ...manifest,
  plugin_type: manifest.type,
  frontend_entry: manifest.entry.frontend,
  status: "active",
  loaded: true,
  enabled: true,
};
const conflict =
  "Plugin 'uno' is already loaded. Uninstall it first before reinstalling.";

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

async function uploadFromPage(alreadyInstalled: boolean) {
  const uploads: { url: string; init?: RequestInit }[] = [];
  let active = alreadyInstalled;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/plugins/upload") {
        uploads.push({ url: url.pathname + url.search, init });
        if (url.searchParams.get("force") === "true") {
          return Response.json(
            {
              detail:
                "Installed plugins can only be updated from the update button next to the application version.",
            },
            { status: 409 },
          );
        }
        if (active) {
          return Response.json({ detail: conflict }, { status: 409 });
        }
        active = true;
        return Response.json(installed);
      }
      if (url.pathname === "/api/plugins")
        return Response.json(active ? [installed] : []);
      if (url.pathname === "/api/plugins/catalog")
        return Response.json({ plugins: [] });
      if (url.pathname === "/api/plugins/market/search")
        return Response.json({
          success: true,
          data: { plugins: [], total: 0 },
        });
      throw new Error(`Unexpected request: ${url.pathname}`);
    },
  );

  const zip = new JSZip();
  zip.file("plugin.json", JSON.stringify(manifest));
  zip.file(manifest.entry.frontend, "export {};");
  const file = new File(
    [await zip.generateAsync({ type: "arraybuffer" })],
    "Uno.zip",
    { type: "application/zip" },
  );
  const { container } = render(
    <MemoryRouter initialEntries={["/market?tab=plugins"]}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <PluginManagerPage />
      </ConfigProvider>
    </MemoryRouter>,
  );
  const install = { name: "pluginManager.installBtn" };
  fireEvent.click(screen.getByRole("button", install));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(
    container.querySelector('input[type="file"][accept=".zip"]')!,
    { target: { files: [file] } },
  );
  await waitFor(() => expect(dialog.getByText(file.name)).toBeVisible());
  fireEvent.click(dialog.getByRole("button", install));
  await waitFor(() => expect(uploads).toHaveLength(1));
  expect(uploads[0].url).toBe("/api/plugins/upload");
  expect(uploads[0].init?.method).toBe("POST");
  expect((uploads[0].init?.body as FormData).get("file")).toBe(file);
  return uploads;
}

it("installs a local Uno ZIP from the plugin page and refreshes the active plugin", async () => {
  const uploads = await uploadFromPage(false);
  expect(await screen.findByRole("article", { name: "Uno" })).toBeVisible();
  expect(uploads).toHaveLength(1);
  expect(h.reload).toHaveBeenCalledOnce();
  expect(h.reload).toHaveBeenCalledWith("uno");
  expect(h.message.error).not.toHaveBeenCalled();
});

it("keeps the selected ZIP and never forces a retry on an existing plugin conflict", async () => {
  const uploads = await uploadFromPage(true);
  await waitFor(() => expect(h.message.error).toHaveBeenCalledWith(conflict));
  expect(uploads).toHaveLength(1);
  expect(within(screen.getByRole("dialog")).getByText("Uno.zip")).toBeVisible();
  expect(h.reload).not.toHaveBeenCalled();
  expect(h.message.success).not.toHaveBeenCalled();
});
