import {checkNative,direct} from "./native.jsx";
import {checkedCommand,commandAdvice,registrationNote} from "./commandSafety.jsx";
import style from "./operationLibrary.css";

const React=window.QwenPaw.host.React;
const {useState,useMemo,useRef,useEffect}=React;

// Labels are for discovery only. Neither a translated title nor the search
// text is an executable workstep, a command ID or a workflow binding.
const nativeNames={
  ConvertHorizonToSurface:"层位转构造面",CreateFractureNetwork:"创建裂缝网络",
  DefineObjectiveFunction:"定义目标函数",DefineSimulationCase:"定义模拟方案",
  DefineWellSegmentation:"定义井分段",DepthConvert3DGrid:"三维网格深度转换",
  EditPolygons:"编辑多边形",EliminateInside:"清除边界内数据",EliminateOutside:"清除边界外数据",
  Expand:"扩展构造面",Extrapolate:"构造面外推",ExtrapolateWithinBoundary:"边界内外推",
  FaciesModeling:"相建模",FaultAnalysis:"断层分析",GeneralDepthConversion:"通用深度转换",
  GeometricalModeling:"几何建模",GetSurfaceArea:"计算构造面面积",
  HistoryMatchAnalysis:"历史拟合分析",Layering:"网格分层",
  LoadSimulationResults:"加载模拟结果",MakeAquifer:"建立含水层",
  MakeContacts:"建立流体接触面",MakeDevelopmentStrategy:"制定开发策略",
  MakeEditSurface:"创建或编辑构造面",MakeFluidModel:"建立流体模型",
  MakeHorizons:"创建层位",MakeLocalGrids:"局部网格加密",MakeLocalUpdate:"局部更新",
  MakeMultipointFaciesPattern:"多点相模式",MakeRockPhysicsFunctions:"建立岩石物理函数",
  MakeSimpleGrid:"建立简单网格",MakeVelocityModel:"建立速度模型",MakeZones:"划分层段",
  MapBasedVolumeCalculation:"基于平面图计算体积",MaximumCurvature:"最大曲率",
  MeanCurvature:"平均曲率",MinimumCurvature:"最小曲率",PetrophysicalModeling:"岩石物性建模",
  PillarGridding:"柱状网格划分",RealizeSeismic:"生成地震数据实现",
  RecalculateSavedSearches:"重新计算已保存的搜索",Refine:"加密构造面",
  RefreshGroupAttributeSearches:"刷新组属性搜索",Resample:"重采样构造面",
  RunSimulationCase:"运行模拟方案",ScaleUpFractureNetworkProperties:"裂缝网络属性粗化",
  ScaleUpProperties:"属性粗化",ScaleUpStructure:"构造粗化",ScaleUpWellLogs:"测井曲线粗化",
  SeismicInterpretation:"地震解释",SeparatorModeling:"分离器建模",
  SurfaceAttributes:"构造面属性",ThermalBoundaryCondition:"热边界条件",
  TrendModeling:"趋势建模",VolumeAndAreaVersusDepth:"体积和面积随深度变化",
  VolumeAttributes:"体属性",VolumeBelowSurface:"构造面以下体积",
  VolumeCalculation:"体积计算",WellCompletionDesign:"完井设计",WellPathDesign:"井轨迹设计",
};
const aliases={
  "bridge.info":"桥接 版本 插件 进程 PID",
  "project.info":"项目 工区 坐标系 工程信息",
  "surfaces.plane":"建面 规则平面 生成面 规则曲面",
  "surfaces.area":"计算曲面面积 投影面积 三维表面积 测面积",
  "surfaces.list":"层面目录 查找曲面 构造面 ID",
  "wells.list":"井列表 井目录 井筒 ID","wells.logs":"井曲线 log 测井目录",
  "grids.list":"网格列表 角点网格 ID","grids.describe":"属性目录 网格信息 属性 ID",
  "properties.derive":"属性计算 属性运算 缩放","properties.stats":"属性统计 均值 极值",
  "seismic.list":"地震数据 地震目录","polylines.list":"边界 线集 多段线 折线集",
  "geology.wells":"坐标 井位 井口 井头检查","geology.trajectories":"井轨迹 井斜 测斜",
  "geology.logs":"孔隙度 测井解释 孔隙度单位 岩性 LITH PORO",
  "geology.surfaces":"井点校正 砂组 层位 顶面 底面","geology.constraints":"断层屏障 断层线 边界",
  "geology.grid":"建网格 网格分层 角点网格","geology.properties":"属性建模 孔隙度插值 岩性 赋值",
  "geology.qc":"质检 质量控制 体积","geology.export":"导出模型 交换文件 GRDECL 井轨迹采样",
  "geology.check":"交接预检 只读核对 回读 分层 测井曲线 断层解释",
  "geology.import":"交接写入 分层 测井曲线 断层解释",
  "cases.list":"数模方案 方案列表 模拟算例","cases.status":"数模进度 任务状态 运行状态",
  "cases.run":"运行模拟方案 启动数模 模拟计算","cases.export":"导出数模 算例导出",
  "cases.results":"后处理 数模结果 模拟指标","cases.series":"后处理 数模曲线 模拟曲线 动态曲线 产量曲线 压力曲线 含水率 全曲线统计 FPR WBHP FGPR FGIT",
  "steps.list":"工作步骤 workstep 步骤清单","steps.describe":"查看参数 查询输入 参数说明 workstep",
  "steps.validate":"参数检查 参数校验 workstep","steps.run":"运行步骤 workstep",
  "workflows.list":"已保存的工作流 已保存流程 工程工作流 工作流列表",
  "workflows.describe":"工作流变量 读取工作流 查看绑定",
  "workflows.run":"绑定流程 运行工作流 已保存流程",
  "commands.list":"菜单命令 查找命令 命令清单","commands.check":"命令检查 命令是否可用 检查上下文",
  "commands.invoke":"简单命令 SimpleCommand",
  GetSurfaceArea:"曲面面积 投影面积 表面积 测面积",FaciesModeling:"沉积相建模 岩相建模",
  HistoryMatchAnalysis:"历史匹配 history matching",MakeFluidModel:"流体性质 PVT",
  MakeContacts:"油水界面 气油界面",MakeLocalGrids:"LGR",
  PetrophysicalModeling:"属性建模 孔隙度建模 渗透率建模",
  ScaleUpWellLogs:"测井尺度升级 井曲线粗化",PillarGridding:"柱网格 骨架网格",
  VolumeCalculation:"储量计算 容积法",WellPathDesign:"井眼轨迹设计",
  LoadSimulationResults:"后处理 读取数模结果",RunSimulationCase:"数模运行 提交模拟",
};
const local=new Set(["wells","trajectories","logs","surfaces","constraints","grid","properties","qc","export"].map(k=>"geology."+k));
const object=value=>value&&typeof value==="object"&&!Array.isArray(value);
const publicKey=key=>typeof key==="string"&&/^[A-Za-z][A-Za-z0-9_.]{0,119}$/.test(key);
const normalize=s=>String(s).normalize("NFKC").toLowerCase().replace(/[\s._-]/gu,"");
const nameOf=(op,spec,names)=>[names[op],spec?.display_name,spec?.title,spec?.name].find(v=>typeof v==="string"&&v.trim())||op;
const labelOf=(op,key,labels,geo)=>(op.startsWith("geology.")&&geo[key])||labels[key]||key;
const pageGroup=op=>op.startsWith("results.")?"结果与后处理":
  /^(cases|simulation)\./.test(op)?"数值模拟":"其他已注册操作";

function usable(spec){
  return object(spec)&&object(spec.fields)&&object(spec.values)&&
    spec.available!==false&&spec.executable!==false&&spec.adapted!==false
}
function status(key,spec,native,enabled){
  if(!enabled)return "仅供查看 · 缺少适配";
  if(native)return direct(key)?"直接填参 · 需确认":"绑定工作流 · 需确认";
  if(local.has(key))return "本机计算";
  if(key==="commands.invoke")return "简单命令 · 需确认";
  if(key==="steps.validate")return "仅校验参数";
  if(key==="cases.run")return "仅提交任务 · 需确认";
  if(spec.requires_confirmation)return "需在 Petrel 确认";
  if(key==="steps.describe")return "只读 · 查询参数";
  if(key==="commands.check")return "检查上下文 · 可能改变未保存标记";
  if(key==="commands.list")return "仅列登记 ID · 未检查可用性";
  if(key==="workflows.describe")return "只读 · 查询变量";
  if(spec.read_only===true||spec.requires_confirmation===false&&Object.hasOwn(aliases,key))return "只读查询";
  return "可编排 · 执行前核实"
}
function entries({schema,groups,names,labels,geologyLabels}){
  const ops=schema.operations;
  const byGroup=new Map(groups.map(([title])=>[title,[]]));
  const assigned=new Map(groups.flatMap(([title,keys])=>keys.map(key=>[key,title])));
  function entry(key,group,native){
    const route=native?(direct(key)?"steps.run":"workflows.run"):key;
    const spec=ops[route];
    const enabled=usable(spec);
    const title=native?key:nameOf(key,spec,names);
    const description=native?nativeNames[key]:spec?.description;
    const ability=status(key,spec,native,enabled);
    const fields=native?[]:Object.keys(spec?.fields||{}).filter(k=>k!=="project")
      .flatMap(k=>[k,labelOf(key,k,labels,geologyLabels)]);
    const search=[key,title,description,group,ability,...fields];
    if(!native)search.push(spec?.tool);
    const related=(aliases[key]||"").split(" ").filter(Boolean);
    if(!native&&Array.isArray(spec?.aliases))related.push(...spec.aliases.filter(v=>typeof v==="string"));
    search.push(...related);
    if(/^(cases|simulation)\./.test(key))search.push("数模");
    return {key,title,description,enabled,ability,native,related,
      suggest:native||(key!=="commands.invoke"&&spec?.requires_confirmation===false),
      search:search.filter(v=>typeof v==="string").map(normalize)}
  }
  // Display every operation in the returned schema, preserving the familiar
  // order of existing groups when a later host adds a new operation.
  for(const key of new Set([...assigned.keys(),...Object.keys(ops)])){
    if(!Object.hasOwn(ops,key))continue;
    const group=assigned.get(key)||pageGroup(key);
    if(!byGroup.has(group))byGroup.set(group,[]);
    byGroup.get(group).push(entry(key,group,false))
  }
  const ocean="Ocean 原生步骤";
  return [[...byGroup],[[ocean,[...new Set(schema.native_steps)].map(key=>entry(key,ocean,true))]]]
}

// A partial match changes only the search. It must never become a queued
// command, a workflow ID or a reason to call the host.
function alternatives(query,options){
  // Use adjacent pairs rather than isolated characters such as "井" or "面".
  const pairs=new Set();
  for(const match of query.toLowerCase().matchAll(/(?=([\u3400-\u9fff]{2}))|([a-z]{3,})/g))
    pairs.add(match[1]||match[2]);
  if(!pairs.size)return [];
  // A partial command ID can point to its directory or context check, never
  // to invocation. Native labels only point to their catalog entries.
  return options.filter(item=>item.suggest).map(item=>{
    const words=[item.key,item.title,nativeNames[item.key],...item.related].join(" ").toLowerCase();
    return {item,score:[...pairs].filter(word=>words.includes(word)).length}
  }).filter(hit=>hit.score>0).sort((a,b)=>b.score-a.score).slice(0,2).map(hit=>hit.item)
}

const via={
  well_id:"wells.list",surface_id:"surfaces.list",property_id:"grids.describe",
  grid_id:"grids.list",case_id:"cases.list",command_id:"commands.list",
  workflow_id:"workflows.list",metric:"cases.results",category:"cases.results",
  step:"steps.list",bindings:"workflows.describe",parameters:"steps.describe",
  Surface:"surfaces.list",TemplateSurface:"surfaces.list",TopSurface:"surfaces.list",
  BaseSurface:"surfaces.list",LayoutSurface:"surfaces.list",PolylineSet:"polylines.list",
  Boundary:"polylines.list",
};
const nativeFields={
  Horizon:"层位 ID",TemplateSurface:"模板面 ID",FillInFault:"填充断层",SampleByTriangles:"按三角形采样",
  Surface:"构造面 ID",PolylineSet:"折线集 ID",NumberOfCells:"扩展网格数",UseTrend:"使用趋势",
  UseMinCurvature:"使用最小曲率",Boundary:"边界折线集 ID",ClearWithinBoundaryFirst:"先清空边界内数据",
  In3D:"面积类型",RefinementCoefficient:"加密系数",LayoutSurface:"布局参考面 ID",MinZ:"最小 Z",
  MaxZ:"最大 Z",IncZ:"Z 增量",UseFastComputation:"快速计算",TopSurface:"顶面 ID",
  BaseSurface:"底面 ID",FastComputation:"快速计算"
};
function missingField(row,rows,idx,spec,error){
  if(error?.nativeField)return {key:error.nativeField,reason:error.message};
  if(row.nativeStep||["steps.run","steps.validate"].includes(row.op)&&direct(row.params.step)){
    // Validate the selected native form only. Keep source positions and types
    // for checking references without blaming an earlier unfinished step.
    const prefix=rows.slice(0,idx).map(({op})=>({op,params:{}}));
    const bad=checkNative([...prefix,row])?.error;
    if(bad)return {key:bad.nativeField,reason:bad.message}
  }
  const fields=spec?.fields||{};
  for(const [key,rule] of Object.entries(fields)){
    if(key==="project")continue;
    const value=row.params[key];
    if(error?.errors?.[key])return {key,reason:error.errors[key]};
    if(value==null||typeof value==="string"&&!value.trim()){
      if(rule.required)return {key,reason:"尚未填写必填参数。"};
      continue
    }
    if(object(value)&&Object.hasOwn(value,"$id")&&
      (!Number.isInteger(value.$id)||value.$id<=0||value.$id>idx))return {key,reason:"请重新绑定前面的对象。"};
    if(rule.type==="dict"&&typeof value==="string"){
      try{if(object(JSON.parse(value)))continue}catch{/* Incomplete input stays editable. */}
      return {key,reason:"此处需要完整的 JSON 对象。"}
    }
    if(["int","float"].includes(rule.type)&&(!Number.isFinite(value)||
      rule.type==="int"&&!Number.isInteger(value)||rule.minimum!=null&&value<rule.minimum||
      rule.maximum!=null&&value>rule.maximum))return {key,reason:"请核对数值类型及参数范围。"}
  }
  return null
}
function currentAdvice(row,result,error){
  const command=row.op.startsWith("commands.");
  const step=row.nativeStep||row.params.step;
  if(error?.code==="OBJECT_NOT_FOUND")return "当前工程中找不到该类型的对象。请核实实例和工程，重新读取目录并绑定。";
  if(row.op.startsWith("cases.")){
    if(error?.code==="RESULTS_NOT_LOADED")return "模拟结果尚未载入。请在 Petrel 中加载所选方案的结果，再单独复查当前查询。";
    if(error?.code==="SERIES_NOT_UNIQUE")return "不能唯一定位曲线。请从结果目录核对指标和分类后重查。";
    if(error?.code==="CASE_PROJECT_UNSAVED")return "工程没有保存位置，方案缺少导出路径。请在 Petrel 核实目标后单独查询该方案状态。";
    if(error?.code==="SUMMARY_UNAVAILABLE")return "暂时无法读取汇总向量。请核对保存的结果文件，或从数模与后处理打开本机摘要。";
    if(error?.code==="SERIES_CHANGED"||error?.code==="SERIES_INVALID")return "曲线分页回执不完整或目标变化。请重新核实当前工程的方案和指标，仅重读此曲线。";
    if(error?.code==="CASE_RUNNING")return "该模拟已在运行。请查询状态，勿重复提交。";
    if(error?.code==="CASE_UNVERIFIED")return "任务结果未确认。请先核对模拟队列、状态及输出文件，勿重复提交。";
    if(["NO_CASE_RUNNER","CASE_NOT_RUNNABLE","CASE_NOT_EXPORTABLE"].includes(error?.code))
      return "请在 Petrel 中核实所选方案、模拟器及许可，先复查状态。"
  }
  if(command){
    if(commandAdvice(row,error))return commandAdvice(row,error);
    if(row.op==="commands.list")return registrationNote;
    if(error?.code==="COMMAND_NOT_UNIQUE")return "命令 ID 无法唯一匹配。先从命令目录核实完整 ID。";
    if(error?.code==="COMMAND_NOT_READY")return "命令或当前选择不可用。请仅重新检查命令。";
    if(row.op==="commands.check"&&result?.command_id===row.params.command_id&&checkedCommand(result)){
      if(result?.supported===false)return "本次检查不支持直接调用。请在 Petrel 中手工操作，勿添加执行命令。";
      if(result?.enabled===false)return "本次检查未启用。请核实目标对象和选择后，仅复查本步。"
    }
    if(row.op!=="commands.list")return "先核对完整命令 ID 与对象上下文。仅启用的简单命令可另行确认。"
  }
  if(error?.code==="STEP_REQUIRES_WORKFLOW"||
     row.op==="steps.describe"&&result?.step===step&&result?.can_bind===false)
    return "当前步骤不能直接传参。请在 Petrel 内配置、保存并核对完整工作流。";
  if(error?.code==="STEP_UNAVAILABLE")return "当前宿主未注册该步骤。请核对目标实例、模块和许可。";
  if(error?.code==="WORKFLOW_UNVERIFIED")return "工作流可能已启动。请先查看输出对象和消息日志，勿重复提交。";
  if(error?.code==="INVALID_WORKFLOW"||
    row.op==="workflows.describe"&&result?.valid===false&&result.id===row.params.workflow_id)
    return "工作流未通过 Petrel 检查。请在原生编辑器中修复并保存，再核对流程和变量。";
  if(row.nativeStep)return "请在 Petrel 内配置并保存该步骤。绑定后将运行完整工作流。";
  if(row.op==="workflows.run")return "请先核对工程中已保存的工作流与变量。运行时会执行完整流程。";
  if(row.op==="steps.describe")return "本步仅查询输入。转换前须核实当前宿主是否支持直接传参。";
  if(row.op==="steps.run"&&step&&!direct(step))return "当前没有直接表单。先查询原生参数，或在 Petrel 内配置并保存工作流。";
  return ""
}
function reviewRoute(row,field,error){
  if(commandAdvice(row,error))return "";
  if(field)return via[field];
  if(["COMMAND_NOT_UNIQUE","STEP_UNAVAILABLE"].includes(error?.code))
    return error.code==="COMMAND_NOT_UNIQUE"?"commands.list":"steps.list";
  if(error?.code==="SERIES_NOT_UNIQUE")return "cases.results";
  if(row.op.startsWith("cases."))return "cases.status";
  if(row.op.startsWith("commands."))return row.op==="commands.invoke"?"commands.check":"commands.list";
  if(row.op.startsWith("workflows."))return row.op==="workflows.run"?"workflows.describe":"workflows.list";
  if(row.op.startsWith("steps."))return "workflows.list";
  if(error?.code==="OBJECT_NOT_FOUND")return via[Object.keys(row.params).find(k=>via[k])];
  return null
}
function Repair({rows,idx,schema,labels,geologyLabels,locate,lib,error,result,find}){
  const row=rows[idx];
  if(!row)return null;
  const field=missingField(row,rows,idx,schema.operations[row.op],error);
  const advice=currentAdvice(row,result,error);
  if(!field&&!advice)return null;
  const key=field?.key;
  const title=key&&(nativeFields[key]||labelOf(row.op,key,labels,geologyLabels));
  const route=reviewRoute(row,key,error);
  function jump(){
    locate(idx+1);
    requestAnimationFrame(()=>{
      const view=lib.current?.closest(".pt-main")?.querySelector(".pt-inspector");
      if(!view)return;
      const native=[...view.querySelectorAll(".pt-native-form .pt-field")]
        .find(el=>el.querySelector("label small")?.textContent===key);
      const control=native?.querySelector("select,input")||
        [...view.querySelectorAll("input,textarea,select")].find(el=>el.getAttribute("aria-label")===title);
      (control||view).scrollIntoView({block:"nearest"});
      control?.focus()
    })
  }
  return <section className="ol-guide" aria-label="当前步骤补齐路径">
    <b>第 {idx+1} 步 · {field?"请补齐参数":"操作提示"}</b>
    {field&&<><div>{field.reason}</div>
      <button type="button" onClick={jump}>补填 {title}</button></>}
    {advice&&<div>{advice}</div>}
    {key==="dataset"&&<div>请先在「地质建模」登记资料，使用本机数据集编号。</div>}
    {route&&usable(schema.operations[route])&&schema.operations[route].requires_confirmation===false&&
      <button type="button" onClick={()=>find(route)}>查找{route==="commands.check"?"命令检查":route.includes("workflows")?"工作流查询":"只读来源"}</button>}
  </section>
}

const inputTypes=["工程对象 ID","网格或属性","井与曲线","原生参数包","工作流变量","当前选择","模拟方案","其他公开输入"];
const outputTypes=["只读清单","工程对象与 ID","统计量或曲线","模拟任务状态","导出文件","运行回执与复核结果"];
function RequestCard({selected,options}){
  const [choice,choose]=useState(selected||"");
  const [input,ask]=useState(inputTypes[0]),[output,expect]=useState(outputTypes[0]);
  const [notice,set]=useState("");
  const preview=useRef(null);
  // Only catalog constants and explicit type choices enter this local
  // template. Never include search text, draft values, receipts or IDs.
  const target=options.find(r=>r.key===choice);
  const path=!target?.enabled?"查询 Ocean 公开声明，核实是否需要新增适配":
    target.native&&!direct(choice)?"在 Petrel 内配置并保存，再绑定完整工作流":
    target.native?"已有直接参数表单，需核实宿主输入支持":target.ability;
  const content=JSON.stringify({
    需求:"Petrel 工作台适配",操作:target?.key||"待补充公开操作名",
    支持路径:path,输入类型:input,期望输出:output,验收:"先核对输入与权限，核实目标结果，写入须单独确认"
  },null,2);
  async function copy(){
    try{
      await navigator.clipboard.writeText(content);
      if(preview.current?.value===content)set("已复制到剪贴板，未发送。")
    }catch{
      if(preview.current?.value!==content)return;
      preview.current.select();
      set("请手动复制下方已选内容。")
    }
  }
  return <details className="ol-request"><summary>生成适配需求</summary>
    <p>仅填写类型。未收录的公开名称请在复制后补充。请勿附上资料、工程名称或凭据。</p>
    {[["适配目标",choice,choose,[["","未收录的操作"],...options.map(v=>[v.key,nativeNames[v.key]||v.title])]],
      ["输入类型",input,ask,inputTypes.map(x=>[x,x])],
      ["期望输出",output,expect,outputTypes.map(x=>[x,x])]].map(([label,value,change,list])=>
      <label key={label}>{label}<select aria-label={label} value={value} onChange={e=>{change(e.target.value);set("")}}>
        {list.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>)}
    <button type="button" onClick={copy}>复制适配需求</button>
    {notice&&<div role="status">{notice}</div>}
    <textarea ref={preview} aria-label="本地适配需求" readOnly rows={7} value={content}/>
  </details>
}
function Help({schema,add,catalog,options,matched}){
  const allowed=key=>usable(schema.operations[key])&&schema.operations[key].requires_confirmation===false;
  const native=matched?.native?matched.key:null;
  const term=native||"Workstep";
  return <section className="ol-guide" aria-label="操作查找帮助">
    <b>先查可用路径</b>
    <RequestCard selected={matched?.key} options={options}/>
    <p>目录只列出候选。下方操作仅添加只读草稿，请在调试中「仅运行当前」核对。</p>
    {native&&allowed("steps.describe")&&
      <button type="button" onClick={()=>add("steps.describe",{step:native})}>添加步骤参数查询</button>}
    {["steps.list","workflows.list","commands.list"].map((key,i)=>allowed(key)&&
      <button key={key} type="button" onClick={()=>add(key)}>添加{["原生步骤","工作流","命令"][i]}目录</button>)}
    <p>没有直接表单时，先在 Petrel 中配置并保存工作流。命令须先按完整 ID 检查，不能按搜索词执行。</p>
    <button type="button" onClick={()=>catalog(term)}>查 Ocean 声明</button>
    <p>声明仅供查阅，不能证明当前工程可用。可在接口页再按类名或方法名检索。</p>
  </section>
}

export function OperationLibrary(props){
  const {schema,groups,names,labels,geologyLabels,Icon,add,addNative,catalog}=props;
  const [query,set]=useState(""),[native,toggle]=useState(false),[help,show]=useState(false);
  const lib=useRef(null),scroll=useRef(null);
  const all=useMemo(()=>entries({schema,groups,names,labels,geologyLabels}),
    [schema.operations,schema.native_steps,groups,names,labels,geologyLabels]);
  const terms=query.trim().split(/\s+/u).map(normalize).filter(Boolean);
  const filtered=all.map(mode=>mode.map(([title,list])=>[title,list.filter(r=>
    terms.every(term=>r.search.some(word=>word.includes(term))))]).filter(([,list])=>list.length));
  const items=filtered[+native],active=items.flatMap(([,list])=>list);
  const other=filtered[+!native].flatMap(([,list])=>list);
  const count=all[+native].reduce((n,[,list])=>n+list.length,0);
  const empty=active.length===0;
  const selected=active.length===1&&terms.length?active[0]:other.length===1&&empty?other[0]:null;
  const options=all.flat(1).flatMap(([,list])=>list).filter(r=>publicKey(r.key));
  function change(q,mode){
    set(q);toggle(mode);show(false)
  }
  useEffect(()=>{if(scroll.current)scroll.current.scrollTop=0},[query,native,help,props.rows.length]);
  return <aside ref={lib} className="pt-lib pt-pane">
    <style>{style}</style>
    <div className="pt-panehead"><b>组件库</b><span className="pt-count">{count}</span>
      <button className="ol-toggle" type="button" aria-expanded={help||empty} onClick={()=>empty?change("",native):show(!help)}>
        {help||empty?"返回列表":"缺少操作？"}</button></div>
    <label className="pt-search"><Icon name="search"/><input aria-label="搜索组件" placeholder="中文、别名或接口名"
      value={query} onChange={e=>change(e.target.value,native)}/></label>
    <div className="pt-seg">{["常用操作","原生步骤"].map((n,i)=>
      <button type="button" key={n} className={+native===i?"current":""} onClick={()=>change("",!!i)}>{n}</button>)}</div>
    <div className="pt-scroll" ref={scroll}>
      {native&&<p className="pt-muted pt-scope">{count} 个 Ocean 步骤。直接填参或绑定工作流，均需核对宿主支持。</p>}
      {empty&&<p className="pt-muted">{other.length?"当前分类":""}未找到匹配组件</p>}
      {empty&&!other.length&&alternatives(query,options).map(item=>
        <button key={item.key} type="button" className="ol-switch" onClick={()=>change(item.key,item.native)}>
          试搜 · {nativeNames[item.key]||item.title}</button>)}
      {!!terms.length&&!!other.length&&<button type="button" className="ol-switch" onClick={()=>change(query,!native)}>
        查看{other.length}项{native?"常用操作":"原生步骤"}匹配</button>}
      {(empty||help)&&<Help key={query} {...{schema,add,catalog,options}} matched={selected}/>}
      {!help&&!empty&&<Repair {...props} lib={lib} find={key=>change(key,false)}/>}
      {items.map(([title,list])=><div key={title}><h4>{title}</h4>
        {list.map(entry=>{
          const {key,title,enabled,ability,description}=entry;
          const related=entry.related.find(a=>!title.includes(a)&&terms.includes(normalize(a)))||
            entry.related.find(a=>!title.includes(a)&&terms.some(term=>normalize(a).includes(term)));
          return <React.Fragment key={key}><button type="button" title={key} aria-label={title} className="pt-add"
            aria-description={[native&&description,ability].filter(Boolean).join(" · ")}
            disabled={!enabled} onClick={()=>native?addNative(key):add(key)}>
            <span>{title}{native&&description&&<small className="ol-cn">{description}</small>}
              {!native&&title===key&&typeof description==="string"&&<small className="ol-cn">{description}</small>}
              {related&&<small>相关词 · {related}</small>}
              <small className={native&&direct(key)&&enabled?"pt-direct":""}>{ability}</small></span>
            {enabled&&<Icon name="add" size={15}/>}</button>
            {!enabled&&<button type="button" className="ol-switch" aria-label={"查看替代路径 "+title}
              onClick={()=>{set(key);show(true)}}>查看替代路径</button>}
          </React.Fragment>
        })}</div>)}
    </div>
  </aside>
}
