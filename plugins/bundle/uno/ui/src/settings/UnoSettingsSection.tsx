import { getHost, hostFetch } from "../core/runtime";

interface Preferences {
  proactive: boolean;
  include_memory: boolean;
  completion_alerts: boolean;
  watch_topics: string[];
  excluded_agent_ids: string[];
  quiet_start: number | null;
  quiet_end: number | null;
}

interface Settings {
  preferences: Preferences;
  agents: Record<string, string>;
  task_receipts?: boolean;
}

const endpoint = "/uno/settings";
const changed = "qwenpaw:uno-settings-changed";
const hours = Array.from({ length: 24 }, (_, value) => ({
  label: String(value).padStart(2, "0") + ":00",
  value,
}));

function sameScope() {
  const host = getHost();
  const url = host.getApiUrl(endpoint);
  const token = host.getApiToken();
  return () => {
    try {
      const current = getHost();
      return (
        current.getApiUrl(endpoint) === url && current.getApiToken() === token
      );
    } catch {
      return false;
    }
  };
}

function validSettings(value: Settings) {
  const p = value?.preferences;
  return (
    value?.agents &&
    Object.values(value.agents).every((name) => typeof name === "string") &&
    p &&
    typeof p.include_memory === "boolean" &&
    typeof p.proactive === "boolean" &&
    typeof p.completion_alerts === "boolean" &&
    Array.isArray(p.watch_topics) &&
    p.watch_topics.every((topic) => typeof topic === "string") &&
    Array.isArray(p.excluded_agent_ids) &&
    p.excluded_agent_ids.every((id) => typeof id === "string") &&
    [p.quiet_start, p.quiet_end].every(
      (hour) =>
        hour === null || (Number.isInteger(hour) && hour >= 0 && hour < 24),
    )
  );
}

function verified(a: Preferences, b: Preferences) {
  return (
    a.proactive === b.proactive &&
    a.include_memory === b.include_memory &&
    a.completion_alerts === b.completion_alerts &&
    JSON.stringify(a.watch_topics) === JSON.stringify(b.watch_topics) &&
    a.quiet_start === b.quiet_start &&
    a.quiet_end === b.quiet_end &&
    JSON.stringify(a.excluded_agent_ids) ===
      JSON.stringify(b.excluded_agent_ids)
  );
}

/** Never cache an owner's expert list or carry an edit across accounts. */
export function UnoSettingsSection() {
  const { React, antd } = getHost();
  const navigate = getHost().useNavigate?.();
  const { Switch, Select, Button, Spin, Input } = antd;
  const [settings, setSettings] = React.useState<Settings | null>(null);
  const [busy, setBusy] = React.useState(true);
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [topicError, setTopicError] = React.useState("");
  const [topicDraft, setTopicDraft] = React.useState("");
  const running = React.useRef<AbortController | null>(null);
  const scope = React.useRef<ReturnType<typeof sameScope> | null>(null);

  const refresh = React.useCallback(
    async (edit?: { expected: Preferences; preferences: Preferences }) => {
      if (edit && running.current) return;
      // A reconnect can switch hosts without an auth event. Never submit an
      // edit or its comparison value to a different endpoint or account.
      if (!scope.current?.()) {
        edit = undefined;
        setSettings(null);
        setTopicDraft("");
      }
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      const { signal } = controller;
      const ownsRequest = sameScope();
      scope.current = ownsRequest;
      const current = () => !signal.aborted && ownsRequest();
      setBusy(true);
      setError("");
      setSaved(false);
      setTopicError("");
      let sent = false;
      let conflict = false;
      try {
        if (edit) {
          const result = await hostFetch(endpoint, {
            method: "PUT",
            // The legacy hostFetch fallback already supplies Content-Type.
            // Browsers combine mixed-case duplicates into one invalid value.
            headers: getHost().fetch
              ? { "Content-Type": "application/json" }
              : undefined,
            body: JSON.stringify(edit),
            signal,
          });
          if (!current()) return;
          conflict = result.status === 409;
          if (!result.ok && !conflict) throw new Error();
          sent = result.ok;
          if (sent) {
            window.dispatchEvent(new Event(changed));
            try {
              localStorage.setItem(changed, String(Date.now()));
            } catch {
              /* private window */
            }
          }
        }
        const response = await hostFetch(endpoint, {
          signal,
          cache: "no-store",
        });
        if (!current()) return;
        if (response.status === 404 || response.status === 403) {
          setSettings(null);
          setError(
            response.status === 403
              ? "请使用本机控制台或已登录的所有者账号管理 Uno。"
              : "当前服务版本不支持 Uno，请检查主程序版本。",
          );
          return;
        }
        if (!response.ok) throw new Error();
        const latest: Settings = await response.json();
        if (!current()) return;
        if (!validSettings(latest)) throw new Error();
        setSettings(latest);
        if (
          conflict ||
          (edit && !verified(latest.preferences, edit.preferences))
        ) {
          setError("设置已变化，下面显示的是最新状态。请核对后重新选择。");
        } else if (edit) {
          if (
            edit.preferences.watch_topics.length >
            edit.expected.watch_topics.length
          ) {
            setTopicDraft("");
          }
          setSaved(true);
        }
      } catch {
        if (!current()) return;
        setSettings(null);
        setError(
          sent
            ? "已提交修改，暂时无法确认是否生效。请重新读取 Uno 设置。"
            : edit
            ? "未能确认修改结果，请重新读取 Uno 设置。"
            : "无法读取 Uno 设置，请检查服务状态后重试。",
        );
      } finally {
        if (running.current === controller) {
          if (!ownsRequest()) {
            scope.current = null;
            setSettings(null);
            setTopicDraft("");
            setError("服务或账号已切换，请重新读取 Uno 设置。");
          }
          running.current = null;
          setBusy(false);
        }
      }
    },
    [],
  );

  React.useEffect(() => {
    const reload = () => {
      scope.current = null;
      setSettings(null);
      setTopicDraft("");
      void refresh();
    };
    const recheck = () => {
      if (scope.current && !scope.current()) reload();
    };
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === changed ||
        event.key === "qwenpaw_auth_token" ||
        event.key === null
      )
        reload();
    };
    reload();
    window.addEventListener("storage", onStorage);
    window.addEventListener("qwenpaw:auth-changed", reload);
    window.addEventListener("qwenpaw:api-base-changed", reload);
    window.addEventListener("qwenpaw:workspace-changed", reload);
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      running.current?.abort();
      running.current = null;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("qwenpaw:auth-changed", reload);
      window.removeEventListener("qwenpaw:api-base-changed", reload);
      window.removeEventListener("qwenpaw:workspace-changed", reload);
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [refresh]);

  const p = settings?.preferences;
  const receipts = settings?.task_receipts !== false;
  const change = (patch: Partial<Preferences>) => {
    if (p && !busy)
      void refresh({ expected: p, preferences: { ...p, ...patch } });
  };
  const names = settings?.agents ?? {};
  const excluded = p?.excluded_agent_ids ?? [];
  const topicsChanged = (raw: string[]) => {
    const topics = raw.map((s) => s.trim());
    if (
      topics.some((s) => {
        const size = Array.from(s).length;
        return (
          size < 2 || size > 40 || !/[\p{L}\p{N}]/u.test(s) || /\p{C}/u.test(s)
        );
      })
    ) {
      setTopicError("每个主题需有 2 到 40 个字符，包含文字或数字。");
      return;
    }
    const distinct = new Set(
      topics.map((s) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ")),
    );
    if (distinct.size !== topics.length) {
      setTopicError("已经关注了这个主题。");
      return;
    }
    change({ watch_topics: topics });
  };
  const addTopic = () => {
    if (p && !busy && p.watch_topics.length < 8 && topicDraft.trim()) {
      topicsChanged([...p.watch_topics, topicDraft]);
    }
  };
  const retained = excluded.filter(
    (id) => !Object.prototype.hasOwnProperty.call(names, id),
  );
  const choices = Object.entries(names).map(([id, name]) => ({
    label: name,
    value: id,
  }));
  return (
    <section aria-labelledby="ugsci-uno-title" aria-busy={busy}>
      <h2 id="ugsci-uno-title">Uno</h2>
      <div className="ugsci-pref-group">
        {!p && busy && (
          <div className="ugsci-pref-row">
            <Spin size="small" />
          </div>
        )}
        {error && (
          <div className="ugsci-pref-row" role="alert">
            <span>{error}</span>
            <Button disabled={busy} onClick={() => refresh()}>
              重新读取
            </Button>
          </div>
        )}
        {p && (
          <>
            {navigate && (
              <div className="ugsci-pref-row">
                <div>
                  <strong>跨专家工作简报</strong>
                  <p>
                    查看近期进展，查找记忆，或输入“对照「项目名」”核对多位专家的记录。
                  </p>
                </div>
                <Button disabled={busy} onClick={() => navigate("/uno")}>
                  打开 Uno
                </Button>
              </div>
            )}
            <div className="ugsci-pref-row">
              <div>
                <strong>主动提醒</strong>
                <p>
                  控制台打开时，Uno
                  会在入口标记待审批、近期失败和超时的任务。不会自动批准或重试。
                </p>
              </div>
              <Switch
                aria-label="Uno 主动提醒"
                checked={p.proactive}
                disabled={busy}
                onChange={(proactive: boolean) => change({ proactive })}
              />
            </div>
            {p.proactive && (
              <>
                <div className="ugsci-pref-row ugsci-uno-exclusions">
                  <div>
                    <strong>关注主题</strong>
                    <p>
                      {receipts
                        ? "关注后，标题包含关键词的会话有新一轮结束或后台任务完成时会提醒你。"
                        : "关注后，标题包含关键词的会话有新一轮结束时会提醒你。"}
                      最多 8 个关键词，仅保存在服务所在设备。
                    </p>
                  </div>
                  {p.watch_topics.length > 0 && (
                    <div className="ugsci-uno-topics">
                      {p.watch_topics.map((topic) => (
                        <Button
                          key={topic}
                          size="small"
                          disabled={busy}
                          aria-label={"取消关注 " + topic}
                          onClick={() =>
                            topicsChanged(
                              p.watch_topics.filter((item) => item !== topic),
                            )
                          }
                        >
                          <span>{topic}</span>
                          <span aria-hidden>×</span>
                        </Button>
                      ))}
                    </div>
                  )}
                  <div className="ugsci-uno-input">
                    <Input
                      aria-label="关注主题"
                      placeholder={
                        p.watch_topics.length >= 8
                          ? "已关注 8 个主题"
                          : "输入项目名或关键词"
                      }
                      value={topicDraft}
                      disabled={busy || p.watch_topics.length >= 8}
                      onChange={(
                        event: React.ChangeEvent<HTMLInputElement>,
                      ) => {
                        setTopicDraft(event.target.value);
                        setTopicError("");
                      }}
                      onPressEnter={(
                        event: React.KeyboardEvent<HTMLInputElement>,
                      ) => {
                        if (
                          event.nativeEvent.isComposing ||
                          event.keyCode === 229
                        )
                          return;
                        event.preventDefault();
                        addTopic();
                      }}
                    />
                    <Button
                      disabled={
                        busy || p.watch_topics.length >= 8 || !topicDraft.trim()
                      }
                      onClick={addTopic}
                    >
                      关注
                    </Button>
                  </div>
                  {topicError && <p role="alert">{topicError}</p>}
                </div>
                <div className="ugsci-pref-row">
                  <div>
                    <strong>后台任务完成提醒</strong>
                    <p>
                      {receipts
                        ? "同时提醒最近 24 小时内完成的后台任务。"
                        : "当前版本只能核实会话进展和审批，无法读取独立的后台任务回执。"}
                    </p>
                  </div>
                  <Switch
                    aria-label="后台任务完成提醒"
                    checked={receipts && p.completion_alerts}
                    disabled={busy || !receipts}
                    onChange={(completion_alerts: boolean) =>
                      change({ completion_alerts })
                    }
                  />
                </div>
                <div className="ugsci-pref-row">
                  <div>
                    <strong>免打扰时段</strong>
                    <p>按服务所在设备的时间隐藏角标，打开 Uno 仍可查看。</p>
                  </div>
                  <Switch
                    aria-label="Uno 免打扰时段"
                    checked={p.quiet_start !== null}
                    disabled={busy}
                    onChange={(on: boolean) =>
                      change({
                        quiet_start: on ? 22 : null,
                        quiet_end: on ? 8 : null,
                      })
                    }
                  />
                </div>
                {p.quiet_start !== null && (
                  <div className="ugsci-pref-row">
                    <span>
                      {p.quiet_start > p.quiet_end!
                        ? "跨夜免打扰"
                        : "当日免打扰"}
                    </span>
                    <div className="ugsci-uno-hours">
                      <Select
                        aria-label="免打扰开始"
                        value={p.quiet_start}
                        options={hours.filter(
                          (hour) => hour.value !== p.quiet_end,
                        )}
                        disabled={busy}
                        onChange={(quiet_start: number) =>
                          change({ quiet_start })
                        }
                      />
                      <span>至</span>
                      <Select
                        aria-label="免打扰结束"
                        value={p.quiet_end}
                        options={hours.filter(
                          (hour) => hour.value !== p.quiet_start,
                        )}
                        disabled={busy}
                        onChange={(quiet_end: number) => change({ quiet_end })}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
            <div className="ugsci-pref-row">
              <div>
                <strong>检索专家记忆</strong>
                <p>
                  提问时查找允许读取的本地记忆。关闭后仍可查阅
                  {receipts ? "会话和任务" : "会话"}。
                </p>
              </div>
              <Switch
                aria-label="检索专家记忆"
                checked={p.include_memory}
                disabled={busy}
                onChange={(include_memory: boolean) =>
                  change({ include_memory })
                }
              />
            </div>
            <div className="ugsci-pref-row ugsci-uno-exclusions">
              <div>
                <strong>排除专家</strong>
                <p>
                  这些专家的工作、记忆和提醒都不会出现在 Uno
                  中。新启用的可见专家默认纳入。
                </p>
                {retained.length > 0 && (
                  <p>另有 {retained.length} 位暂不可用的专家仍被排除。</p>
                )}
              </div>
              <Select
                aria-label="排除专家"
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="选择需要排除的专家"
                disabled={busy || !choices.length}
                maxTagCount="responsive"
                options={choices}
                value={excluded.filter((id) =>
                  Object.prototype.hasOwnProperty.call(names, id),
                )}
                onChange={(ids: string[]) =>
                  change({ excluded_agent_ids: [...retained, ...ids] })
                }
              />
            </div>
          </>
        )}
      </div>
      {saved && <p role="status">Uno 设置已生效。</p>}
    </section>
  );
}
