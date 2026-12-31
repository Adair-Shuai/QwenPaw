import { api, captureOwner, React } from "./runtime";

export interface Item {
  agent_id: string;
  path: string;
  action: "conflict" | "error" | "upload" | "download";
  detail?: string;
  code?: string;
  token: string;
  /** A user-confirmed transfer within a preview, never sent to the server. */
  applied?: boolean;
}
export interface Report {
  at: string;
  items: Item[];
  unchanged: number;
  error?: string;
}
export interface Config {
  url: string;
  username: string;
  folder: string;
  interval_minutes: number;
  scopes: string[];
  agent_ids: string[];
  has_password: boolean;
  has_passphrase: boolean;
  revision: string;
}
type Draft = Config & { password?: string; passphrase?: string };
interface Settings {
  config: Config;
  agents: { id: string; name: string }[];
  running: boolean;
  last: Report | null;
}

export type Resolution = { item: Item; choice: "local" | "remote" | "retry" };
type Task =
  | "load"
  | "save"
  | "disconnect"
  | "test"
  | "preview"
  | "sync"
  | "resolve";

class Problem extends Error {
  field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}

class AccessChanged extends Problem {}

function readSettings(value: Settings) {
  const cfg = value?.config;
  if (
    !Array.isArray(value?.agents) ||
    !Array.isArray(cfg?.agent_ids) ||
    !Array.isArray(cfg.scopes) ||
    typeof cfg.revision !== "string" ||
    typeof cfg.url !== "string" ||
    typeof cfg.username !== "string" ||
    typeof cfg.folder !== "string"
  )
    throw new Problem("读取设置失败，请重新读取。");
  return value;
}

function sameTarget(a: Config, b: Config) {
  return (
    a.url === b.url &&
    a.username === b.username &&
    a.folder === b.folder &&
    JSON.stringify(a.agent_ids) === JSON.stringify(b.agent_ids) &&
    JSON.stringify(a.scopes) === JSON.stringify(b.scopes)
  );
}

function payload(draft: Draft, test: boolean) {
  const {
    url,
    username,
    folder,
    interval_minutes,
    scopes,
    agent_ids,
    revision,
    password,
    passphrase,
  } = draft;
  return {
    url,
    username,
    folder,
    interval_minutes,
    scopes,
    agent_ids,
    revision,
    password: password || undefined,
    passphrase: test ? undefined : passphrase || undefined,
  };
}

function updateItem(
  report: Report,
  original: Item,
  patch: Report,
  preview: boolean,
): Report {
  const replaced = patch.items.find(
    (i) => i.agent_id === original.agent_id && i.path === original.path,
  );
  if (!replaced && !patch.unchanged)
    throw new Problem("无法核实该文件的状态，请重新预览。");
  const applied =
    preview &&
    (replaced?.action === "upload" || replaced?.action === "download");
  return {
    ...report,
    items: report.items.flatMap((i) =>
      i !== original ? i : replaced ? [{ ...replaced, applied }] : [],
    ),
    at: preview ? report.at : patch.at,
    unchanged: report.unchanged + (replaced ? 0 : 1),
  };
}

export function useSync() {
  const [settings, setSettings] = React.useState<Settings | null>(null);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [busy, setBusy] = React.useState<Task | null>(null);
  const [problem, setProblem] = React.useState<Problem>();
  const [notice, setNotice] = React.useState("");
  const [expanded, setExpanded] = React.useState(false);
  const [preview, setPreview] = React.useState<Report | null>(null);
  const [pending, setPending] = React.useState<Resolution | null>(null);
  const owner = React.useRef<ReturnType<typeof captureOwner>>();
  const request = React.useRef<AbortController>();
  const expected = React.useRef<Config | "disconnect">();
  const report = preview ?? settings?.last;

  function edit(patch: Partial<Draft>) {
    if (busy || !draft) return;
    setDraft({ ...draft, ...patch });
    setNotice("");
    setProblem(undefined);
    setPending(null);
  }

  function clear() {
    request.current?.abort();
    request.current = undefined;
    expected.current = undefined;
    owner.current = undefined;
    setSettings(null);
    setDraft(null);
    setBusy(null);
    setPending(null);
    setNotice("");
    setPreview(null);
  }

  async function run(task: Task, resolution?: Resolution) {
    if (request.current) return;
    if (owner.current && !owner.current()) {
      clear();
      setProblem(new Problem("服务或账号已切换，请重新读取设置。"));
      return;
    }
    const current = (owner.current = captureOwner());
    const controller = (request.current = new AbortController());
    const { signal } = controller;
    setBusy(task);
    setNotice("");
    setProblem(undefined);
    setPending(null);

    async function call<T>(path: string, body?: object): Promise<T> {
      const result = await api.host.fetch("/webdav-sync/" + path, {
        method: !body ? "GET" : path === "settings" ? "PUT" : "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal,
        cache: "no-store",
      });
      const value = await result.json().catch(() => null);
      if (signal.aborted || !current()) throw new Error();
      if (!result.ok) {
        const detail = value?.detail;
        if (
          // A rejected WebDAV application password may also carry HTTP 401.
          // Only that explicit field error should keep the editor open.
          (result.status === 401 && detail?.field !== "password") ||
          result.status === 403 ||
          detail?.code === "owner" ||
          detail?.code === "scope_changed"
        ) {
          throw new AccessChanged(
            typeof detail?.message === "string"
              ? detail.message
              : "控制台授权已变化，请重新登录并读取设置。",
          );
        }
        throw new Problem(
          typeof detail?.message === "string"
            ? detail.message
            : "请求失败（HTTP " + result.status + "），请检查插件状态。",
          typeof detail?.field === "string" ? detail.field : undefined,
        );
      }
      if (!value) throw new Error();
      return value;
    }

    try {
      if (task === "save" || task === "disconnect") {
        if (!draft || !settings) return;
        if (task === "disconnect") {
          if (dirty || settings.running || !settings.config.revision) return;
          await call("disconnect", { revision: settings.config.revision });
          expected.current = "disconnect";
        } else {
          const saved = readSettings(
            await call("settings", payload(draft, false)),
          );
          expected.current = saved.config;
        }
        setDraft(null);
        setSettings(null);
        setPreview(null);
      }
      if (task === "load" || task === "save" || task === "disconnect") {
        const fresh = readSettings(await call("settings"));
        setDraft(fresh.config);
        const verify = expected.current;
        expected.current = undefined;
        setPreview(null);
        setSettings(fresh);
        if (verify === "disconnect") {
          const actual = fresh.config;
          if (
            actual.revision !== "" ||
            actual.has_password !== false ||
            actual.has_passphrase !== false ||
            actual.interval_minutes !== 0 ||
            actual.username !== "" ||
            actual.agent_ids.length > 0
          )
            throw new Problem(
              "未能确认连接已断开。已重新读取设置，请核对当前账号和目录。",
            );
          setExpanded(false);
          setNotice("已断开本机连接并关闭定时同步。");
        } else if (verify) {
          const actual = fresh.config;
          if (
            actual.revision !== verify.revision ||
            !sameTarget(actual, verify) ||
            actual.interval_minutes !== verify.interval_minutes ||
            !actual.has_password ||
            !actual.has_passphrase
          )
            throw new Problem("设置已变化，已重新读取。请核对同步对象。");
          // Keep only unresolved targets for a credential repair. Each token
          // is revalidated against the actual local and remote content.
          if (
            !fresh.last &&
            settings &&
            report &&
            sameTarget(settings.config, actual)
          ) {
            const items = report.items.filter(
              (i) => i.action === "error" || i.action === "conflict",
            );
            if (items.length) {
              const unresolved = { ...report, items };
              if (preview) setPreview(unresolved);
              else setSettings({ ...fresh, last: unresolved });
            }
          }
          setNotice("设置已生效。");
          setExpanded(false);
        }
        return;
      }
      if (!draft || !settings) return;
      if (task === "test") {
        const result = await call<{ ok: boolean }>(
          "test",
          payload(draft, true),
        );
        if (result.ok !== true)
          throw new Problem("无法确认连接状态，请重新测试。");
        setNotice("连接测试通过。");
        return;
      }
      const { revision } = settings.config;
      const result = await call<Report>(
        task,
        resolution
          ? {
              revision,
              agent_id: resolution.item.agent_id,
              path: resolution.item.path,
              token: resolution.item.token,
              choice: resolution.choice,
            }
          : { revision },
      );
      if (!Array.isArray(result.items))
        throw new Problem("未收到同步结果，请刷新状态。");
      if (resolution && report) {
        if (result.error) throw new Problem(result.error);
        const updated = updateItem(report, resolution.item, result, !!preview);
        if (preview) setPreview(updated);
        else setSettings({ ...settings, last: updated });
        const success = result.items.every(
          (i) => i.action === "upload" || i.action === "download",
        );
        if (success)
          setNotice(
            "已处理 " +
              resolution.item.agent_id +
              " / " +
              resolution.item.path +
              "。",
          );
      } else if (task === "preview") {
        setPreview(result);
      } else {
        setPreview(null);
        setSettings({ ...settings, last: result });
      }
    } catch (error) {
      if (signal.aborted || !current()) return;
      if (error instanceof AccessChanged) {
        clear();
        setExpanded(false);
        setProblem(error);
        return;
      }
      const failure =
        expected.current === "disconnect"
          ? new Problem(
              "已提交断开请求，暂时无法确认是否生效。请重新读取设置。",
            )
          : expected.current
          ? new Problem("已提交设置，暂时无法确认是否生效。请重新读取设置。")
          : error instanceof Problem
          ? error
          : new Problem("未收到有效响应，请检查连接并刷新状态。");
      setProblem(failure);
      if (failure.field) setExpanded(true);
    } finally {
      if (request.current === controller) {
        request.current = undefined;
        setBusy(null);
        if (!current()) {
          clear();
          setProblem(new Problem("服务或账号已切换，请重新读取设置。"));
        }
      }
    }
  }

  React.useEffect(() => {
    const reload = () => {
      clear();
      void run("load");
    };
    const checkOwner = () => {
      if (owner.current && !owner.current()) reload();
    };
    reload();
    const events = [
      "qwenpaw:auth-changed",
      "qwenpaw:api-base-changed",
      "qwenpaw:workspace-changed",
    ];
    events.forEach((event) => window.addEventListener(event, reload));
    window.addEventListener("storage", checkOwner);
    window.addEventListener("focus", checkOwner);
    return () => {
      request.current?.abort();
      request.current = undefined;
      events.forEach((event) => window.removeEventListener(event, reload));
      window.removeEventListener("storage", checkOwner);
      window.removeEventListener("focus", checkOwner);
    };
  }, []);

  const dirty =
    JSON.stringify(draft) !== JSON.stringify(settings?.config ?? null);
  const locked = !!busy || !!settings?.running;
  const ready =
    !dirty && !locked && !!draft?.has_password && !!draft.has_passphrase;
  // Poll only when an actual running job was observed. Stop on an error or
  // edit so a late background read cannot replace a draft.
  React.useEffect(() => {
    if (!settings?.running || busy || dirty || problem) return;
    const timer = window.setTimeout(() => void run("load"), 1800);
    return () => window.clearTimeout(timer);
  }, [settings, busy, dirty, problem]);
  return {
    settings,
    draft,
    edit,
    locked,
    ready,
    dirty,
    busy,
    pending,
    setPending,
    expanded,
    setExpanded,
    notice,
    problem,
    report,
    preview,
    run,
  };
}
