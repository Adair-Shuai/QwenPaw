import { Laptop, Monitor, Terminal, type LucideIcon } from "lucide-react";

export const CDN_BASE = "https://ugsci-download.oss-cn-beijing.aliyuncs.com";

export const PLATFORM_ICONS: Record<string, LucideIcon> = {
  win: Monitor,
  mac: Laptop,
  linux: Monitor,
  "win-tauri": Monitor,
  "mac-tauri": Laptop,
  "linux-tauri": Terminal,
};

export const KNOWN_PLUGIN_PLATFORM_KINDS = [
  "bundle",
  "harness",
  "tool",
  "apps",
  "app",
  "provider",
  "command",
  "hook",
  "frontend",
  "general",
] as const;
