const React=window.QwenPaw.host.React;
const {useEffect,useRef,useState}=React;

async function checkedPackage(response,run,profile){
 if(!response.ok||response.headers.get("X-Petrel-Run")!==run||response.headers.get("X-Petrel-Profile")!==profile)
  throw Error("接收的文件与所选批次不符。请核对模型回执后重试。");
 const expected=response.headers.get("X-Petrel-SHA256");
 const bytes=await response.arrayBuffer();
 if(!window.crypto?.subtle||!bytes.byteLength||!/^[0-9a-f]{64}$/.test(expected||""))
  throw Error("无法核对文件摘要。请在本机 127.0.0.1 页面重试。");
 const hash=await window.crypto.subtle.digest("SHA-256",bytes);
 const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
 if(actual!==expected)throw Error("下载内容的 SHA-256 与服务端回执不一致。请重新下载此批。");
 return {bytes,hash:actual}
}

export function ResqmlDownload({api,agent,report,busy}){
 const id=report.run_id,out=report.details.export;
 const [pending,wait]=useState(false),[error,fail]=useState(""),[saved,show]=useState(null);
 const [profile,choose]=useState("petrel2022");
 const task=useRef(null);
 useEffect(()=>()=>task.current?.abort(),[]);
 async function download(){
  if(task.current||busy)return;
  const controller=new AbortController();
  task.current=controller;wait(true);fail("");show(null);
  try{
   const response=await api("model/resqml",agent,{
    dataset:report.dataset,run_id:id,profile,export_sha256:report.hashes["export.json"]
   },controller.signal);
   if(!response?.headers)throw Error(response?.error?.message||"文件服务未返回交换包。请核对插件版本。");
   const {bytes,hash}=await checkedPackage(response,id,profile);
   if(controller.signal.aborted)return;
   const link=document.createElement("a");
   const url=URL.createObjectURL(new Blob([bytes],{type:"application/zip"}));
   link.href=url;link.download="Petrel-"+id+"-"+profile+"-RESQML.zip";
   document.body.appendChild(link);
   try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
   show({size:(bytes.byteLength/1048576).toFixed(2),hash});
  }catch(e){
   if(!controller.signal.aborted)fail(e.message||"连接中断，请重试本批次。")
  }finally{
   task.current=null;
   if(!controller.signal.aborted)wait(false);
  }
 }
 return <details className="pg-details pg-resqml">
  <summary>RESQML 交换包 · 网格、属性与井轨迹</summary>
  <p>显式 IJK 网格 {out.nx} × {out.ny} × {out.nz}，井轨迹 {out.well_stations.toLocaleString("zh-CN")} 站。包含 PORO、LITH、ACTNUM 和逐格体积 BULKVOL。</p>
  <p className="pg-note">下载核验后的 EPC 与 H5，只读当前批次。未指定坐标系，{out.prefix_added?"横坐标已回加 "+out.prefix_added.toLocaleString("zh-CN")+" 米":"未回加横坐标前缀"}，深度正向下。请勿再次应用 MAPAXES。</p>
  <label>接收端
   <select aria-label="RESQML 接收端" disabled={pending||!!busy} value={profile} onChange={e=>{choose(e.target.value);show(null);fail("")}}>
    <option value="petrel2022">Petrel 2022 · FESAPI 0.16</option>
    <option value="eml">通用 EML · FESAPI 2.15</option>
   </select>
  </label>
  <p className="pg-note">两版使用相同数值，只调整外部文件的引用类型。按接收端选一版即可。</p>
  <button type="button" className="pt-button" disabled={!!busy||pending} onClick={download}>
   {pending?"正在打包并校验…":error?"重试下载这批":"下载 RESQML 2.0.1"}</button>
  {error&&<p role="alert" className="pg-warning">批次 {id} · {error}</p>}
  {saved&&<p role="status">已校验并发起下载 · {saved.size} MiB · SHA-256 <code>{saved.hash}</code></p>}
  <p className="pg-note">完整解压到纯英文短路径，保留同名 EPC 和 H5。含中文的目录可能导致旧版读取器找不到 H5。仅在独立空白工程的 Models 树中新建模型，选 Import → RESQMLv2 (*.epc)。检查属性映射、离散岩性空值和活动格。仅汇总 ACTNUM 为 1 的格子，用 BULKVOL × PORO 核对孔隙体积。原始断层线与独立构造面请用 Ocean 交换文件。详见包内 README。</p>
 </details>
}
