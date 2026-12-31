import { React } from "../runtime";
import { useSync, type Item } from "../sync";
import styles from "./settings.css";

type Model = ReturnType<typeof useSync>;
const nutstore = "https://dav.jianguoyun.com/dav/";
const intervals = [
  [0, "仅手动"],
  [15, "每 15 分钟"],
  [30, "每 30 分钟"],
  [60, "每小时"],
  [360, "每 6 小时"],
  [1440, "每 24 小时"],
] as const;
const scopes = [
  ["memory", "长期记忆", "MEMORY.md 和 memory/ 中的 Markdown 文件"],
  ["files", "共享文档", "工作区 WebDAV/ 中的常用文档和图片，单文件最多 16 MiB"],
  [
    "chats",
    "控制台会话",
    "只同步用户和助手的可见文本，拉取为可续聊的副本，不含工具和附件",
  ],
  [
    "profile",
    "智能体指令与资料",
    "AGENTS.md、SOUL.md、USER.md 和 PROFILE.md，仅与可信设备共享",
  ],
] as const;
const labels = {
  upload: "上传",
  download: "下载",
  conflict: "冲突",
  error: "失败",
};

function toggle(values: string[], option: string) {
  return values.includes(option)
    ? values.filter((v) => v !== option)
    : [...values, option];
}

function Editor({ model: m }: { model: Model }) {
  const config = m.settings!.config;
  const d = m.draft!;
  const needsPassword =
    !config.has_password ||
    d.username !== config.username ||
    d.url !== config.url;
  const agents = [...m.settings!.agents];
  for (const id of d.agent_ids) {
    if (!agents.some((a) => a.id === id))
      agents.push({ id, name: "当前不可用" });
  }
  function input(
    key: "url" | "username" | "folder" | "password" | "passphrase",
    label: string,
    placeholder = "",
  ) {
    const secret = key === "password" || key === "passphrase";
    return (
      <label>
        {label}
        <input
          name={key}
          type={secret ? "password" : "text"}
          autoComplete={secret ? "new-password" : "off"}
          spellCheck={false}
          value={d[key] || ""}
          placeholder={placeholder}
          aria-invalid={m.problem?.field === key}
          onChange={(event) =>
            m.edit({
              [key]: event.target.value,
              ...((key === "url" || key === "username") && {
                password: undefined,
              }),
            })
          }
        />
      </label>
    );
  }
  return (
    <fieldset className="wdv-editor" disabled={m.locked} id="webdav-editor">
      <div className="wdv-bar" data-settings-target="webdav-account">
        <strong>连接网盘</strong>
        {d.url === nutstore ? (
          <a
            href="https://help.jianguoyun.com/?p=2064"
            target="_blank"
            rel="noreferrer"
          >
            获取坚果云应用密码 ↗
          </a>
        ) : (
          <button
            className="wdv-link"
            onClick={() => m.edit({ url: nutstore, password: undefined })}
          >
            填入坚果云地址
          </button>
        )}
      </div>
      <div className="wdv-grid">
        {input("url", "WebDAV 服务器地址", "https://")}
        {input("folder", "远端目录", "QwenPaw")}
        {input("username", "账号", "网盘账号或邮箱")}
        {input(
          "password",
          "应用密码",
          needsPassword ? "请使用网盘生成的应用密码" : "已保存，留空沿用",
        )}
      </div>
      <div className="wdv-bar">
        <button onClick={() => m.run("test")}>
          {m.busy === "test" ? "测试中…" : "测试连接"}
        </button>
      </div>
      <div className="wdv-grid">
        {input(
          "passphrase",
          "同步加密口令",
          d.has_passphrase
            ? "已保存，留空沿用"
            : "自设至少 10 个字符，与应用密码不同",
        )}
        <label>
          自动同步
          <select
            name="interval_minutes"
            value={d.interval_minutes}
            onChange={(e) =>
              m.edit({ interval_minutes: Number(e.target.value) })
            }
          >
            {intervals.map(([value, text]) => (
              <option value={value} key={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        各设备使用相同的远端目录、智能体 ID
        和加密口令。请妥善保存口令，遗失后无法解密云端数据。
      </p>
      {config.has_passphrase && d.passphrase && (
        <p className="wdv-warn" role="status">
          已有云端目录需使用原口令。更换口令请先保存原口令，再选择新的空目录，旧文件不会自动重新加密。
        </p>
      )}
      <strong>选择智能体</strong>
      <div className="wdv-agents" role="group" aria-label="选择智能体">
        {agents.length === 0 && <p>当前没有可同步的智能体。</p>}
        {agents.map((a) => (
          <label key={a.id}>
            <input
              type="checkbox"
              name="agent_ids"
              checked={d.agent_ids.includes(a.id)}
              onChange={() => m.edit({ agent_ids: toggle(d.agent_ids, a.id) })}
            />
            <span>
              {a.name || a.id}
              {a.name && a.name !== a.id && <small>{a.id}</small>}
            </span>
          </label>
        ))}
      </div>
      <strong>同步内容</strong>
      <div className="wdv-grid" role="group" aria-label="同步内容">
        {scopes.map(([key, label, detail]) => (
          <label key={key} className="wdv-check">
            <input
              type="checkbox"
              name="scopes"
              checked={d.scopes.includes(key)}
              onChange={() => m.edit({ scopes: toggle(d.scopes, key) })}
            />
            <span>
              {label}
              <small>{detail}</small>
            </span>
          </label>
        ))}
      </div>
      <div className="wdv-actions">
        <button
          onClick={() => {
            m.edit({ ...config, password: undefined, passphrase: undefined });
            m.setExpanded(false);
          }}
        >
          取消
        </button>
        <button
          className="wdv-primary"
          disabled={!m.dirty && m.problem?.field !== "agent_ids"}
          onClick={() => m.run("save")}
        >
          保存设置
        </button>
      </div>
    </fieldset>
  );
}

function Actions({ model: m, item }: { model: Model; item: Item }) {
  if (!item.token) return null;
  const branches = item.action === "error" && item.code === "branches";
  if (m.preview && item.action === "error")
    return (
      <button disabled={!m.ready} onClick={() => m.run("preview")}>
        重新预览
      </button>
    );
  if (item.action === "error" && !branches)
    return (
      <button
        disabled={!m.ready}
        onClick={() => m.run("resolve", { item, choice: "retry" })}
      >
        仅重试此项
      </button>
    );
  if (item.action !== "conflict" && !branches) return null;
  const pending = m.pending;
  if (pending?.item === item)
    return (
      <div className="wdv-actions">
        <span>
          {pending.choice === "local"
            ? "立即上传本地版本，更新云端？"
            : "立即下载云端版本，保留本地副本？"}
        </span>
        <button onClick={() => m.setPending(null)}>取消</button>
        <button
          className="wdv-primary"
          disabled={!m.ready}
          onClick={() => m.run("resolve", pending)}
        >
          确认处理
        </button>
      </div>
    );
  return (
    <div className="wdv-actions">
      <button
        disabled={!m.ready}
        onClick={() => m.setPending({ item, choice: "local" })}
      >
        采用本地
      </button>
      {!branches && (
        <button
          disabled={!m.ready}
          onClick={() => m.setPending({ item, choice: "remote" })}
        >
          采用云端
        </button>
      )}
    </div>
  );
}

function Result({ model: m }: { model: Model }) {
  const report = m.report!;
  const [all, showAll] = React.useState(false);
  const counts = { upload: 0, download: 0, conflict: 0, error: 0 };
  let applied = 0;
  const attention: Item[] = [];
  const transfers: Item[] = [];
  for (const item of report.items) {
    if (item.applied) applied++;
    else counts[item.action]++;
    (item.action === "error" || item.action === "conflict"
      ? attention
      : transfers
    ).push(item);
  }
  return (
    <div className="wdv-result">
      <div className="wdv-bar">
        <strong>{m.preview ? "变更预览" : "上次同步"}</strong>
        <time dateTime={report.at}>{new Date(report.at).toLocaleString()}</time>
      </div>
      {report.error ? (
        <p role="alert">{report.error}</p>
      ) : (
        <div className="wdv-stats">
          <span>
            {m.preview ? "待上传" : "上传"} {counts.upload}
          </span>
          <span>
            {m.preview ? "待下载" : "下载"} {counts.download}
          </span>
          <span>未变 {report.unchanged}</span>
          {applied > 0 && <span>已执行 {applied}</span>}
          {!!counts.conflict && (
            <span className="wdv-warn">冲突 {counts.conflict}</span>
          )}
          {!!counts.error && (
            <span className="wdv-warn">失败 {counts.error}</span>
          )}
        </div>
      )}
      {attention.length > 0 && <p>同步会跳过冲突项。请核对文件后逐项处理。</p>}
      {[...attention, ...transfers.slice(0, all ? undefined : 5)].map(
        (item) => (
          <div
            className="wdv-item"
            key={JSON.stringify([item.agent_id, item.path])}
          >
            <div>
              <span data-action={item.action}>
                {item.applied && "已"}
                {labels[item.action]}
              </span>{" "}
              {m.settings?.agents.find((a) => a.id === item.agent_id)?.name} (
              {item.agent_id}) / {item.path}
              {item.detail && <small>{item.detail}</small>}
            </div>
            <Actions model={m} item={item} />
          </div>
        ),
      )}
      {transfers.length > 5 && (
        <button className="wdv-link" onClick={() => showAll(!all)}>
          {all ? "收起明细" : "查看全部 " + transfers.length + " 项传输"}
        </button>
      )}
    </div>
  );
}

function Disconnect({ model: m }: { model: Model }) {
  const [confirm, setConfirm] = React.useState(false);
  const config = m.settings!.config;
  if (!confirm)
    return (
      <button
        className="wdv-link"
        onClick={() => {
          m.setPending(null);
          setConfirm(true);
        }}
      >
        断开连接
      </button>
    );
  return (
    <div role="group" aria-label="断开 WebDAV 连接" className="wdv-disconnect">
      <strong>断开本机与 {config.username} 的连接？</strong>
      <p>
        将关闭定时同步，并清除本机保存的连接设置、应用密码和加密口令。两端文件、同步记录和本地副本均会保留。请先在别处保存加密口令。
      </p>
      <div className="wdv-actions">
        <button onClick={() => setConfirm(false)}>取消断开</button>
        <button className="wdv-warn" onClick={() => m.run("disconnect")}>
          确认断开
        </button>
      </div>
    </div>
  );
}

export function SyncPanel({ standalone = false }: { standalone?: boolean }) {
  const m = useSync();
  const config = m.settings?.config;
  const panel = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const field = m.problem?.field;
    if (field && /^[a-z_]+$/.test(field)) {
      panel.current
        ?.querySelector<HTMLElement>('[name="' + field + '"]')
        ?.focus();
    }
  }, [m.problem]);
  const configured = config?.has_password && config.has_passphrase;
  const status =
    m.busy === "save"
      ? "保存并复查中…"
      : m.busy === "disconnect"
      ? "正在断开并复查…"
      : m.busy === "load"
      ? "正在读取…"
      : m.busy === "preview"
      ? "正在预览…"
      : m.busy === "sync" || m.settings?.running
      ? "同步中…"
      : m.busy === "resolve"
      ? "正在处理…"
      : m.dirty
      ? "尚未保存"
      : configured
      ? intervals.find(([id]) => id === config.interval_minutes)?.[1]
      : "尚未配置";
  return (
    <section
      ref={panel}
      className={"wdv" + (standalone ? " wdv-standalone" : "")}
      aria-label="WebDAV 云同步"
    >
      <style>{styles}</style>
      {standalone && <h1>UGSci 设置</h1>}
      <h2>WebDAV 云同步</h2>
      <div className="wdv-body">
        <div className="wdv-bar">
          <div>
            <strong>
              {configured
                ? "远端目录 · " + config.folder
                : "坚果云或其他 WebDAV 服务"}
            </strong>
            <p>双向增量同步，不传播删除。覆盖本地文件前保留副本。</p>
          </div>
          <div className="wdv-actions">
            <span className="wdv-state" aria-live="polite">
              {status}
            </span>
            {config && (
              <button
                aria-controls="webdav-editor"
                data-settings-open="webdav-editor"
                aria-expanded={m.expanded}
                disabled={!!m.busy}
                onClick={() => m.setExpanded(!m.expanded)}
              >
                {m.expanded ? "收起设置" : configured ? "编辑设置" : "配置同步"}
              </button>
            )}
          </div>
        </div>
        {m.expanded && m.draft && <Editor model={m} />}
        {m.problem && <p role="alert">{m.problem.message}</p>}
        {m.notice && <p role="status">{m.notice}</p>}
        {!config && !m.busy && (
          <button onClick={() => m.run("load")}>重新读取设置</button>
        )}
        {config &&
          (config.revision ||
            configured ||
            m.settings?.running ||
            m.problem) && (
            <div className="wdv-bar">
              <div className="wdv-actions">
                <button
                  className="wdv-link"
                  disabled={!!m.busy || m.dirty}
                  onClick={() => m.run("load")}
                >
                  刷新状态
                </button>
                {config.revision && !m.dirty && !m.locked && (
                  <Disconnect key={config.revision} model={m} />
                )}
              </div>
              {configured && (
                <div className="wdv-actions">
                  <button disabled={!m.ready} onClick={() => m.run("preview")}>
                    预览变更
                  </button>
                  <button
                    disabled={!m.ready}
                    className="wdv-primary"
                    onClick={() => m.run("sync")}
                  >
                    立即同步
                  </button>
                </div>
              )}
            </div>
          )}
        {m.report && !m.dirty && <Result key={m.report.at} model={m} />}
      </div>
    </section>
  );
}
