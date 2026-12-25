import { blank, curve, methods, profiles, sequence } from "./data.js";
const Q = window.QwenPaw,
  React = Q.host.React;
const { useState } = React;
function Numeric({ label, value, update, min = 0, max, step = "any" }) {
  return (
    <label>
      {label}
      <input
        type="number"
        placeholder="未提供"
        {...{ min, max, step }}
        value={value ?? ""}
        onChange={(e) =>
          update(e.target.value === "" ? null : e.target.valueAsNumber)
        }
      />
    </label>
  );
}
export function Scenario({ plan, apply }) {
  const [draft, set] = useState(plan),
    [text, write] = useState(plan.demand.join(", ")),
    [error, fail] = useState("");
  const testing = draft.mode && draft.mode !== "target";
  function save(e) {
    e.preventDefault();
    try {
      const demand = testing ? [] : sequence(text);
      if (!testing && (!demand.length || demand.length > 366))
        throw Error("请输入 1 至 366 天的净需求");
      apply({ ...draft, demand });
    } catch (err) {
      fail(err.message);
    }
  }
  return (
    <form onSubmit={save}>
      <div className="sd-fields">
        <label>
          方案名称
          <input
            required
            maxLength={80}
            value={draft.name}
            onChange={(e) => set({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          起始日期
          <input
            required
            type="date"
            value={draft.start}
            onChange={(e) => set({ ...draft, start: e.target.value })}
          />
        </label>
        <label>
          气量标况
          <input
            value={draft.standard}
            placeholder="温度、绝压"
            onChange={(e) => set({ ...draft, standard: e.target.value })}
          />
        </label>
        <Numeric
          label="干线双向限额 · 万方/日"
          value={draft.trunk}
          update={(trunk) => set({ ...draft, trunk })}
        />
        <Numeric
          label="能力预留 · %"
          max={100}
          value={draft.margin}
          update={(margin) => set({ ...draft, margin: margin ?? 0 })}
        />
        {!testing && (
          <Numeric
            label="高峰日优先系数 · 0–10"
            max={10}
            value={draft.peak}
            update={(peak) => set({ ...draft, peak: peak ?? 0 })}
          />
        )}
      </div>
      <div className="sd-fields">
        <label>
          任务类型
          <select
            value={draft.mode || "target"}
            onChange={(e) => set({ ...draft, mode: e.target.value })}
          >
            <option value="target">跟踪每日净需求</option>
            <option value="withdrawal">最大采气能力测试</option>
            <option value="injection">最大注气能力测试</option>
          </select>
        </label>
        {testing && (
          <Numeric
            label="测试天数"
            min={1}
            max={366}
            step={1}
            value={draft.horizon ?? 14}
            update={(horizon) => set({ ...draft, horizon: horizon ?? 14 })}
          />
        )}
      </div>
      {testing ? (
        <p>
          无需输入需求。使用各库降额后能力之和作为参考上限，在已知库存、压力和输送约束下求周期最大可调量。各日等权，缺地下能力的对象停配。
        </p>
      ) : (
        <>
          <h3>每日净需求 · 万方/日</h3>
          <div className="sd-actions">
            {Object.entries(profiles).map(([key, values]) => (
              <button
                type="button"
                key={key}
                onClick={() => write(values.join(", "))}
              >
                {key}
              </button>
            ))}
          </div>
          <textarea
            aria-label="每日净需求"
            rows="4"
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <p>
            按日连续排列，采气为正，注气为负，停运填
            0。可直接粘贴表格中的一列。高峰系数为 0
            时各日等权，增大后优先保障绝对需求较高的日期。
          </p>
          <label className="sd-check">
            <input
              type="checkbox"
              checked={!!draft.provisional}
              onChange={(e) => set({ ...draft, provisional: e.target.checked })}
            />
            允许无地下能力的整库按当日目标试排（仅用于假设分析）
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button className="sd-primary">应用场景</button>
      </footer>
    </form>
  );
}
function LedgerImport({ accept }) {
  const [projects, setProjects] = useState(null),
    [status, show] = useState(""),
    [busy, setBusy] = useState(false);
  async function read(project) {
    setBusy(true);
    show("");
    try {
      const response = await Q.host.fetch(
        project ? "/storage-ledger/workspace" : "/storage-ledger/projects",
        project ? { headers: { "X-Ledger-Project": project.id } } : {},
      );
      if (!response.ok) throw Error("请检查储气库数据管理应用及项目权限");
      const data = await response.json();
      if (!project) {
        setProjects(data.filter((p) => !p.archived));
        return;
      }
      const rows = data.daily.filter(
        (r) =>
          (!r.contested || r.selected === r.row_no) &&
          (r.inj > 0 || r.prod > 0),
      );
      if (!rows.length)
        throw Error("最近日报没有已核定的正注采量，请检查井日冲突与数据");
      accept(
        rows.map((r) => ({
          name: r.well,
          out: r.prod > 0 ? r.prod : null,
          inj: r.inj > 0 ? r.inj : null,
          enabled: true,
        })),
        project.name +
          " · 日报 #" +
          data.src +
          " · " +
          data.day +
          " · 实绩试排",
      );
      setProjects(null);
      show("已读入 " + rows.length + " 口井，实绩仅作为暂定限额，请逐井复核。");
    } catch (err) {
      show(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => read()}>
        从储气库台账取井
      </button>
      {projects && (
        <div className="sd-actions">
          {projects.length
            ? "使用最近日报的正实绩替换草稿井表，忽略未裁决井日"
            : "暂无可用项目"}
          {projects.map((p) => (
            <button
              type="button"
              disabled={busy}
              key={p.id}
              onClick={() => read(p)}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <p role="status">{status}</p>
    </div>
  );
}
export function Asset({ initial, apply, remove }) {
  const [s, set] = useState(initial || blank("")),
    [error, fail] = useState(""),
    [series, write] = useState(
      initial?.series
        ?.map((r) => (r.out ?? "") + "," + (r.inj ?? ""))
        .join("\n") || "",
    ),
    [avail, schedule] = useState(initial?.availability?.join(", ") || "");
  const edit = (key, value) => set((prev) => ({ ...prev, [key]: value }));
  function submit(e) {
    e.preventDefault();
    try {
      const availability = sequence(avail);
      if (availability.some((v) => v < 0 || v > 100))
        throw Error("可用率必须在 0 到 100 之间");
      if (!s.name.trim()) throw Error("请填写库名");
      if (new Set(s.wells.map((w) => w.name.trim())).size !== s.wells.length)
        throw Error("井名重复，请修改井名");
      if (s.wells.some((w) => !w.name.trim())) throw Error("请填写井名");
      apply({ ...s, name: s.name.trim(), availability, series: curve(series) });
    } catch (err) {
      fail(err.message);
    }
  }
  const node = s.method === "nodal";
  const imported = ["simulation", "learning"].includes(s.method);
  const columns = [
    ["out", "采气上限"],
    ["inj", "注气上限"],
    ["extraOut", "采气附加费"],
    ["extraIn", "注气附加费"],
    ...(node
      ? [
          ["reservoirR", "地层阻力"],
          ["tubingR", "管柱阻力"],
          ["outlet", "采气出口压"],
          ["inlet", "注气入口压"],
        ]
      : []),
  ];
  function changeWell(i, patch) {
    edit(
      "wells",
      s.wells.map((w, j) => (i === j ? { ...w, ...patch } : w)),
    );
  }
  return (
    <form onSubmit={submit}>
      <div className="sd-fields">
        <label>
          储气库名称
          <input
            required
            maxLength={80}
            value={s.name}
            onChange={(e) => edit("name", e.target.value)}
          />
        </label>
        <label>
          能力预测
          <select
            value={s.method}
            onChange={(e) => {
              if (
                s.fieldLink &&
                !window.confirm("切换后将解除该库与分井快照的关联，继续吗？")
              )
                return;
              set({ ...s, method: e.target.value, fieldLink: null });
            }}
          >
            {Object.entries(methods)
              .filter(([k]) => k !== "field" || s.fieldLink)
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
        </label>
        <label>
          来源 / 模型版本
          <input
            value={s.source || ""}
            maxLength={240}
            onChange={(e) => edit("source", e.target.value)}
          />
        </label>
      </div>
      <h3>地下与地面边界</h3>
      <p>
        量为万方，日能力为万方/日，压力为 MPa 绝压。留空表示未知，填 0
        表示明确为零。
      </p>
      <div className="sd-fields">
        {Object.entries({
          stock: "期初库存",
          floor: "最低保有量",
          ceiling: "库存上限",
          out: "整库采气上限",
          inj: "整库注气上限",
          network: "支线双向限额",
          pressure: "期初地层压力",
          pMin: "最低压力",
          pMax: "最高压力",
          slope: "压力斜率 · MPa/万方",
          costOut: "采气费 · 元/方",
          costIn: "注气费 · 元/方",
        }).map(([k, v]) => (
          <Numeric
            key={k}
            label={v}
            value={s[k]}
            update={(val) => edit(k, val)}
          />
        ))}
      </div>
      <label>
        逐日可用率 · %
        <input
          placeholder="例如 100, 100, 0, 70，后续缺省为 100"
          value={avail}
          onChange={(e) => schedule(e.target.value)}
        />
      </label>
      {s.fieldLink && (
        <>
          <h3>单库方案每日上限 · 万方/日</h3>
          <p>
            {s.fieldLink.start}{" "}
            起，已计入单库约束。调整分井边界后可从单库优化重新加入。
          </p>
          <p>
            {s.series
              .map((v) => Number(v[s.fieldLink.mode]).toFixed(2))
              .join("　")}
          </p>
        </>
      )}
      {imported && (
        <>
          <h3>{s.method === "simulation" ? "数模逐日能力" : "历史能力样本"}</h3>
          <p>
            {s.method === "simulation"
              ? "从方案首日开始，粘贴外部模拟器输出的逐日可用上限。缺失日回退到其余限额。"
              : "从早到晚粘贴历史试井或能力数据，每个方向至少 4 对连续有效样本。按方向训练岭回归并递推，结果限于样本范围。"}{" "}
            每行采气、注气两列，用逗号或制表符分隔，缺测保留空列。
          </p>
          <textarea
            aria-label="能力数据"
            rows="5"
            value={series}
            placeholder={"150,90\n145,95"}
            onChange={(e) => write(e.target.value)}
          />
        </>
      )}
      <h3>井组与注采分配</h3>
      <p>
        {node
          ? "固定期初压力计算 q = √(有效压平方差 / 两段阻力之和)，阻力单位 MPa²/(万方/日)²。结果受井限约束。"
          : "空井表使用整库能力，井限缺失的方向暂不分配。"}{" "}
        井附加费在库单价上加计（元/方，默认
        0）。提供库单价和附加费后，优化器可联合调整井量和库量。
      </p>
      <LedgerImport
        accept={(wells, source) => set((prev) => ({ ...prev, wells, source }))}
      />
      <div className="sd-scroll">
        <table>
          <thead>
            <tr>
              <th>启用</th>
              <th>井名</th>
              {columns.map(([k, v]) => (
                <th key={k}>{v}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {s.wells.map((w, i) => (
              <tr key={i}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={w.name + " 启用"}
                    checked={w.enabled}
                    onChange={(e) =>
                      changeWell(i, { enabled: e.target.checked })
                    }
                  />
                </td>
                <td>
                  <input
                    required
                    aria-label={"井名 " + (i + 1)}
                    value={w.name}
                    onChange={(e) => changeWell(i, { name: e.target.value })}
                  />
                </td>
                {columns.map(([k, v]) => (
                  <td key={k}>
                    <input
                      aria-label={w.name + v}
                      type="number"
                      min="0"
                      step="any"
                      value={w[k] ?? ""}
                      onChange={(e) =>
                        changeWell(i, {
                          [k]:
                            e.target.value === ""
                              ? k.startsWith("extra")
                                ? 0
                                : null
                              : e.target.valueAsNumber,
                        })
                      }
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    onClick={() =>
                      edit(
                        "wells",
                        s.wells.filter((_, j) => i !== j),
                      )
                    }
                  >
                    移除
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={() =>
          edit("wells", [
            ...s.wells,
            { name: "井-" + (s.wells.length + 1), enabled: true },
          ])
        }
      >
        ＋ 添加井
      </button>
      {error && <p role="alert">{error}</p>}
      <footer>
        {remove && (
          <button className="sd-danger" type="button" onClick={remove}>
            移除此库
          </button>
        )}
        <button className="sd-primary">应用库参数</button>
      </footer>
    </form>
  );
}
