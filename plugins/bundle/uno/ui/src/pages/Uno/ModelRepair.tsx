import React, { useEffect, useRef } from "react";
import { request } from "../../api/request";
import { unoOwnerGuard } from "./owner";
import { useUnoLanguage } from "./text";

// The plugin SDK does not expose the console's model editor. Check the
// configured slot in place and never send a test prompt or provider secret.
export default function ModelRepair({
  onChecked,
}: {
  onChecked: (note: string) => void;
}) {
  const { say } = useUnoLanguage();
  const done = useRef(onChecked);
  done.current = onChecked;
  useEffect(() => {
    const current = unoOwnerGuard();
    const controller = new AbortController();
    const checked = (note: string) => {
      if (!controller.signal.aborted && current()) done.current(note);
    };
    void request<{ active_llm?: { provider_id?: string; model?: string } }>(
      "/models/active?scope=global",
      { signal: controller.signal },
    )
      .then(({ active_llm: slot }) => {
        checked(
          slot?.provider_id && slot.model
            ? say("当前全局模型", "Current global model") +
                " · " +
                slot.provider_id +
                " / " +
                slot.model
            : say("尚未配置全局模型。", "No global model is configured."),
        );
      })
      .catch(() =>
        checked(
          say(
            "无法读取全局模型配置，请检查模型设置。",
            "Could not read the global model. Check model settings.",
          ),
        ),
      );
    return () => controller.abort();
  }, [say]);
  return (
    <span role="status">
      {say("正在复查全局模型…", "Checking global model…")}
    </span>
  );
}
