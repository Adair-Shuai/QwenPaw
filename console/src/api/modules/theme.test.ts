import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getApiUrl } from "../config";
import { themeApi } from "./theme";

describe("themeApi", () => {
  const fetchTheme = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchTheme.mockReset();
    vi.stubGlobal("fetch", fetchTheme);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads sparse theme values", async () => {
    const theme = { accent: "#0b57d0" };
    fetchTheme.mockResolvedValue(Response.json(theme));

    await expect(themeApi.get()).resolves.toEqual(theme);
    expect(fetchTheme).toHaveBeenCalledTimes(1);
    const [[url, options]] = fetchTheme.mock.calls;
    expect(url).toBe(getApiUrl("/config/theme"));
    expect(options?.method ?? "GET").toBe("GET");
  });

  it("updates the persisted theme", async () => {
    const theme = { accent: "#0b57d0", radius: "12px" };
    fetchTheme.mockResolvedValue(Response.json(theme));

    await expect(themeApi.update(theme)).resolves.toEqual(theme);
    expect(fetchTheme).toHaveBeenCalledTimes(1);
    const [[url, options]] = fetchTheme.mock.calls;
    expect(url).toBe(getApiUrl("/config/theme"));
    expect(options?.method).toBe("PUT");
    expect(options?.body).toBe(JSON.stringify(theme));
    expect(new Headers(options?.headers).get("Content-Type")).toBe(
      "application/json",
    );
  });

  it("resets the persisted theme", async () => {
    fetchTheme.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(themeApi.reset()).resolves.toBeUndefined();
    expect(fetchTheme).toHaveBeenCalledTimes(1);
    expect(fetchTheme).toHaveBeenCalledWith(
      getApiUrl("/config/theme"),
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
