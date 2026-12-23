import { render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { afterEach, expect, it } from "vitest";
import zh from "../../../locales/zh.json";
import { useTurnUsageStore } from "../turnUsageStore";
import { ComposerMetrics } from "./ComposerMetrics";
afterEach(() => {
  useTurnUsageStore.getState().setSnapshot(null);
});

it("labels per-turn totals separately from the session cache and estimated context", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "zh", resources: { zh: { translation: zh } } });
  useTurnUsageStore.getState().setSnapshot({
    usage: {
      total_tokens: 20000,
      prompt_tokens: 19800,
      completion_tokens: 200,
      session_cache_observed: true,
      session_cache_hit_rate: 67,
    },
    context_usage: {
      estimated_tokens: 1100,
      max_input_length: 1000000,
      context_usage_ratio: 0.11,
    },
  });
  render(
    <I18nextProvider i18n={i18n}>
      <ComposerMetrics disclaimer="" />
    </I18nextProvider>,
  );
  expect(screen.getByText("本轮 20K Token")).toHaveAttribute(
    "title",
    expect.stringMatching(/输入 .*输出 200 Token/),
  );
  expect(screen.getByText("会话缓存命中 67%")).toBeVisible();
  expect(screen.queryByText(/1.1K/)).toBeNull();
});
