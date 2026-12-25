import inputs from "./native-inputs.json";

const React = window.QwenPaw.host.React;

// Interactive Ocean 2022.2 input contracts, verified in tests/live-5173.py.
// The actual argument package is always validated by the Petrel host.
export const direct = step => typeof step === "string" && Object.hasOwn(inputs, step);
const labels = {
  Horizon: "层位", TemplateSurface: "模板面", FillInFault: "填充断层",
  SampleByTriangles: "按三角形采样", Surface: "构造面", PolylineSet: "折线集",
  NumberOfCells: "扩展网格数", UseTrend: "使用趋势", UseMinCurvature: "使用最小曲率",
  Boundary: "边界折线集", ClearWithinBoundaryFirst: "先清空边界内数据",
  In3D: "面积类型", RefinementCoefficient: "加密系数", LayoutSurface: "布局参考面",
  MinZ: "最小 Z", MaxZ: "最大 Z", IncZ: "Z 增量", UseFastComputation: "快速计算",
  TopSurface: "顶面", BaseSurface: "底面", FastComputation: "快速计算",
};
const bounds = { NumberOfCells: [1, 500], RefinementCoefficient: [2, 10] };
const surfaceSource = row => ["surfaces.plane", "surfaces.area"].includes(row?.op);

export function nativeNode(step, previous, requiresWorkflow=false) {
  if (requiresWorkflow || !direct(step)) {
    // A process label is editor context, never a workflow ID or an executable argument.
    return { op: "workflows.run", nativeStep: step, params: { workflow_id: "", bindings: {} } };
  }
  const parameters = {};
  if (inputs[step].Surface === "Surface") {
    const source = previous.map(surfaceSource).lastIndexOf(true);
    if (source >= 0) parameters.Surface = { $id: source + 1 };
  }
  return { op: "steps.run", params: { step, parameters } };
}

export function nodeTitle(row, names) {
  if (row.nativeStep) return row.nativeStep;
  if (row.op.startsWith("steps.") && typeof row.params.step === "string" && row.params.step) {
    return row.params.step;
  }
  return names[row.op] || row.op;
}

export function nodeDetail(row, names) {
  if (row.nativeStep) {
    return row.params.workflow_id?.trim?.() ? "运行已绑定的 Petrel 工作流" : "待绑定 Petrel 工作流";
  }
  if (row.params.step) return names[row.op];
  return typeof row.params.name==="string"&&row.params.name ? row.params.name : row.op;
}

// Check all native inputs before any earlier write can be submitted.
export function checkNative(rows) {
  for (const [index, row] of rows.entries()) {
    const { step, parameters: values, workflow_id: id } = row.params;
    const invalid = (message, field, code="INVALID_ARGUMENT") => ({
      ok: false, executed: false,
      error: {code, index: index + 1, message, target: field, nativeField: field}
    });
    if (row.nativeStep && !(typeof id === "string" && id.trim())) {
      return invalid(row.nativeStep + " 需先绑定已在 Petrel 中配置好的工作流。", "workflow_id");
    }
    if (!["steps.run", "steps.validate"].includes(row.op) || !direct(step)) continue;
    const contract = inputs[step];
    if (!values || typeof values !== "object" || Array.isArray(values)) {
      return invalid("请填写原生步骤参数。", "parameters");
    }
    const extra = Object.keys(values).find(key => !Object.hasOwn(contract,key));
    if (extra !== undefined) return invalid("请移除不适用的参数 " + extra, "parameters");
    for (const [key, kind] of Object.entries(contract)) {
      const value = values[key];
      const label = labels[key] || key;
      if (kind === "boolean") {
        if (typeof value !== "boolean") return invalid("请选择" + label + "。", key);
      } else if (kind === "integer" || kind === "number") {
        const [min, max] = bounds[key] || [-Infinity, Infinity];
        if (!Number.isFinite(value) || (kind === "integer" && !Number.isInteger(value))
            || value < min || value > max || (key === "IncZ" && value <= 0)) {
          return invalid("请检查" + label + (bounds[key] ? "，整数范围为 " + min + " 至 " + max : key === "IncZ" ? "，必须大于零" : "") + "。", key);
        }
      } else if (value && Object.hasOwn(value, "$id")) {
        const ref = value.$id;
        if (kind !== "Surface" || !Number.isInteger(ref) || ref < 1 || ref > index || !surfaceSource(rows[ref-1])) {
          return invalid("请重新绑定" + label + "的上游对象。", key, "INVALID_REFERENCE");
        }
      } else if (typeof value?.id !== "string" || !value.id.trim()) {
        return invalid("请填写" + label + " ID。", key);
      }
    }
    if (step === "VolumeAndAreaVersusDepth" &&
        (values.MinZ > values.MaxZ || (values.MaxZ-values.MinZ)/values.IncZ > 100000)) {
      return invalid("请核对 Z 范围和增量，最多支持 100000 个间隔。", "IncZ");
    }
  }
  return null;
}

export function NativeForm({step, values, previous, change, error, names}) {
  const fields = Object.entries(inputs[step]);
  const extra = Object.keys(values).filter(k=>!Object.hasOwn(inputs[step],k));
  if (!fields.length&&!extra.length) return <p className="pt-muted">此原生步骤无需额外参数。</p>;
  const set = (key, value) => {
    const params = { ...values };
    if (value === undefined) delete params[key];
    else params[key] = value;
    change("parameters", params);
  };
  return <div className="pt-fields pt-native-form">
    {extra.map(k=><div className="pt-field pt-full" key={k}>
      <span className="pt-red">当前步骤不接受参数「{k}」</span>
      <button className="pt-button" onClick={()=>set(k,undefined)}>移除参数 {k}</button>
    </div>)}
    {fields.map(([key, kind]) => {
      const value = values[key];
      const sources = kind === "Surface" ? previous.map((s,i)=>({s,i})).filter(({s})=>surfaceSource(s)) : [];
      const title = labels[key] || key;
      const [min,max] = bounds[key] || [];
      const choices = key === "In3D" ? ["投影面积","三维表面积"] : ["否","是"];
      return <div className="pt-field pt-full" key={key}>
        <label>{title} <em>*</em> <small>{key}</small></label>
        {kind === "boolean" ?
          <select aria-label={title} value={typeof value==="boolean"?String(value):""}
            onChange={e=>set(key,e.target.value === "" ? undefined : e.target.value==="true")}>
            <option value="">请选择</option>
            <option value="false">{choices[0]}</option><option value="true">{choices[1]}</option>
          </select>
          : kind === "number" || kind === "integer" ?
          <input type="number" aria-label={title} min={min} max={max} step={kind==="integer"?1:"any"}
            placeholder={min === undefined ? "输入数值" : min+" – "+max} value={Number.isFinite(value)?value:""}
            onChange={e=>set(key,e.target.value===""?undefined:Number(e.target.value))}/>
          : <>
            {sources.length>0 && <select aria-label={title+"来源"} value={Number.isInteger(value?.$id)?value.$id:""}
              onChange={e=>set(key,e.target.value?{$id:Number(e.target.value)}:undefined)}>
              <option value="">手动填写 ID</option>
              {sources.map(({s,i})=><option key={i} value={i+1}>第 {i+1} 步 · {names[s.op]}</option>)}
            </select>}
            {!sources.some(({i})=>i+1===value?.$id) && <input aria-label={title+" ID"} value={typeof value?.id==="string"?value.id:""}
              placeholder={"输入"+title+" ID"} onChange={e=>set(key,e.target.value ? {id:e.target.value}:undefined)}/>}
          </>}
        {error?.nativeField===key && <small className="pt-red">{error.message}</small>}
      </div>
    })}
  </div>;
}

export function WorkflowBinding({step, id, change, readPage, project, error}) {
  const [page,setPage] = React.useState(null);
  return <div className="pt-field pt-full pt-workflow-binding">
    <p className="pt-muted">请在 Petrel 中配置 {step}，再绑定包含该步骤的工作流。提交后会运行所选的完整工作流。</p>
    <label>原生工作流 ID <em>*</em></label>
    <input aria-label="原生工作流 ID" value={typeof id==="string"?id:""} placeholder="填写 ID 或从工程中选择"
      onChange={e=>change("workflow_id",e.target.value)}/>
    {error?.nativeField==="workflow_id"&&<small className="pt-red">{error.message}</small>}
    <button className="pt-button" disabled={!project} onClick={()=>readPage(0,setPage)}>读取工程工作流</button>
    {!project && <small>连接工程后可读取工作流列表。</small>}
    {page && <>
      {page.items.length ? <select aria-label="选择已配置的工作流" value={id||""}
        onChange={e=>change("workflow_id",e.target.value)}>
        <option value="">选择已配置的工作流</option>
        {page.items.map(w=><option key={w.id} value={w.id} disabled={!w.valid}>{w.name} · {w.id}</option>)}
      </select> : <small>此工程中没有已保存的工作流。</small>}
      {(page.offset>0 || page.has_more) && <div className="pt-row">
        <button disabled={!page.offset} onClick={()=>readPage(page.offset-50,setPage)}>上一页</button>
        <button disabled={!page.has_more} onClick={()=>readPage(page.offset+50,setPage)}>下一页</button>
      </div>}
    </>}
  </div>;
}
