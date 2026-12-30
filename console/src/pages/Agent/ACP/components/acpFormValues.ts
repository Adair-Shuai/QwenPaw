import {
  ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES,
  type ACPAgentConfig,
  type ACPProxyMode,
  type ACPToolParseMode,
} from "@/api/types";

export function parseArgsText(value: unknown): string[] {
  return String(value || "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseEnvText(value: unknown): Record<string, string> {
  return String(value || "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean)
    .reduce<Record<string, string>>((acc, line) => {
      const index = line.indexOf("=");
      if (index >= 0) {
        const key = line.slice(0, index).trim();
        const envValue = line.slice(index + 1).trim();
        if (key) acc[key] = envValue;
      }
      return acc;
    }, {});
}

export function stringifyArgs(args: string[] = []): string {
  return args.join("\n");
}

export function stringifyEnv(env: Record<string, string> = {}): string {
  return Object.entries(env)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

export function readACPForm(values: Record<string, unknown>): ACPAgentConfig {
  // A proxy edit must not trim or split existing arguments or credentials.
  const args = values.args as string[] | undefined;
  const env = values.env as Record<string, string> | undefined;
  const remote = values.transport === "ssh";
  return {
    ...(remote
      ? {
          ssh: {
            host: String(values.sshHost || "").trim(),
            cwd: String(values.sshCwd || ""),
          },
        }
      : {}),
    enabled: Boolean(values.enabled),
    command: String(values.command || ""),
    args:
      args && stringifyArgs(args) === values.argsText
        ? args
        : parseArgsText(values.argsText),
    env: remote
      ? env ?? {}
      : env && stringifyEnv(env) === values.envText
      ? env
      : parseEnvText(values.envText),
    proxy_mode: (remote
      ? "inherit"
      : values.proxy_mode || "inherit") as ACPProxyMode,
    custom_proxy_url: remote
      ? ""
      : String(values.custom_proxy_url || "").trim(),
    trusted: !remote && Boolean(values.trusted),
    tool_parse_mode: (values.tool_parse_mode ||
      "call_title") as ACPToolParseMode,
    stdio_buffer_limit_bytes: Number(
      values.stdio_buffer_limit_bytes ?? ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES,
    ),
  };
}

// Only test the settings visible in this editor, even after a write in another tab.
export function matchesACPForm(
  saved: ACPAgentConfig,
  values: Record<string, unknown>,
) {
  const expected = readACPForm(values);
  return (
    saved.ssh?.host === expected.ssh?.host &&
    saved.ssh?.cwd === expected.ssh?.cwd &&
    saved.enabled === expected.enabled &&
    saved.command === expected.command &&
    saved.args.length === expected.args.length &&
    saved.args.every((arg, index) => arg === expected.args[index]) &&
    Object.keys(saved.env).length === Object.keys(expected.env).length &&
    Object.entries(saved.env).every(
      ([key, value]) => expected.env[key] === value,
    ) &&
    (saved.proxy_mode ?? "inherit") === expected.proxy_mode &&
    (saved.custom_proxy_url ?? "") === expected.custom_proxy_url &&
    saved.trusted === expected.trusted &&
    saved.tool_parse_mode === expected.tool_parse_mode &&
    (saved.stdio_buffer_limit_bytes ?? ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES) ===
      expected.stdio_buffer_limit_bytes
  );
}
