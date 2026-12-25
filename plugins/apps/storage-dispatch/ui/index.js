(()=>{var qt=`.sd-app {
  --bg: #f3f6fa;
  --panel: #fff;
  --ink: #172e45;
  --muted: #587086;
  --edge: #dce5ec;
  --accent: #006f74;
  --soft: #e5f3f2;
  --warn: #cd5630;
  --hover: #f0f6f9;
  font:
    14px/1.55 "Inter",
    "Microsoft YaHei UI",
    sans-serif;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
  background: var(--bg);
  height: 100%;
  width: 100%;
  overflow: auto;
  container-type: inline-size;
  accent-color: var(--accent);
  text-align: left;
}
:is([data-theme="dark"], .dark) .sd-app {
  --bg: #101923;
  --panel: #182431;
  --ink: #e2eef9;
  --muted: #a3b9cb;
  --edge: #324452;
  --accent: #46c0b8;
  --soft: #193d42;
  --warn: #fe9876;
  --hover: #213441;
  color-scheme: dark;
}
.sd-app * {
  box-sizing: border-box;
}
.sd-app :is(h2, h3, p) {
  margin: 0;
}
.sd-app h2 {
  font-size: 18px;
  letter-spacing: 0.25px;
  font-weight: 650;
  color: var(--ink);
}
.sd-app h3 {
  font-size: 15px;
  font-weight: 650;
  color: var(--ink);
}
.sd-app :is(small, p) {
  font-size: 12px;
  color: var(--muted);
  overflow-wrap: anywhere;
}
.sd-app p {
  line-height: 1.8;
  margin: 6px 0 12px;
}
.sd-app button,
.sd-app select,
.sd-app input:not([type="checkbox"], [type="range"], [type="file"]),
.sd-app textarea {
  appearance: auto;
  box-shadow: none;
  font: inherit;
  font-size: 13px;
  min-width: 0;
  padding: 6px 11px;
  border: 1px solid var(--edge);
  border-radius: 6px;
  background: var(--panel);
  color: var(--ink);
  line-height: 1.55;
}
.sd-app button,
.sd-app select {
  cursor: pointer;
  white-space: nowrap;
}
.sd-app button:enabled:hover {
  color: var(--accent);
  background: var(--soft);
  border-color: var(--accent);
}
.sd-app button:disabled {
  opacity: 0.45;
  cursor: default;
}
.sd-app :focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.sd-app input[type="checkbox"] {
  width: 15px;
  height: 15px;
  flex: none;
  cursor: pointer;
  margin: 0;
}
.sd-app input[type="range"] {
  width: 100%;
  margin: 12px 0 0;
  cursor: pointer;
}
.sd-app button.sd-primary {
  color: white;
  background: #006f74;
  border-color: #006f74;
  font-weight: 600;
  padding-inline: 18px;
}
.sd-app button.sd-primary:enabled:hover {
  color: white;
  background: #00565a;
}
.sd-app button.sd-link {
  border: 0;
  color: var(--accent);
  padding: 4px 5px;
}
.sd-app .sd-danger,
.sd-app [role="alert"] {
  color: var(--warn);
}
.sd-app [role="alert"],
.sd-message {
  padding: 10px 20px;
  background: var(--panel);
  border-bottom: 1px solid var(--edge);
}
.sd-message {
  color: var(--accent);
}
.sd-app header,
.sd-line,
.sd-title,
.sd-actions,
.sd-toggle,
.sd-tabs,
.sd-legend,
.sd-app footer,
.sd-check {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-wrap: wrap;
}
.sd-app header,
.sd-line {
  justify-content: space-between;
}
.sd-app header {
  background: var(--panel);
  border-bottom: 1px solid var(--edge);
  padding: 15px 23px;
  gap: 14px;
}
.sd-title {
  gap: 12px;
}
.sd-title > b {
  font: 36px/42px Arial;
  text-align: center;
  width: 42px;
  background: #006e76;
  border-radius: 11px;
  color: white;
}
.sd-shell {
  display: grid;
  grid-template-columns: 246px minmax(0, 1fr);
  min-height: calc(100% - 78px);
}
.sd-app aside {
  padding: 20px 17px;
  background: var(--panel);
  border-right: 1px solid var(--edge);
  font-size: 13px;
  min-width: 0;
}
.sd-app aside .sd-line {
  margin-bottom: 10px;
}
.sd-app hr {
  border: none;
  border-top: 1px solid var(--edge);
  margin: 19px 0;
}
.sd-asset {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 6px;
  border-bottom: 1px solid var(--edge);
}
.sd-asset > span {
  color: var(--muted);
  font-size: 19px;
}
.sd-asset button {
  border: none;
  flex: 1;
  min-width: 0;
  white-space: normal;
  text-align: left;
  padding: 4px;
  overflow-wrap: anywhere;
}
.sd-asset small {
  display: block;
  margin-top: 3px;
}
.sd-app i {
  display: inline-block;
  vertical-align: middle;
  width: 9px;
  height: 9px;
  margin-right: 7px;
  border-radius: 2px;
}
.sd-app button.sd-audit,
.sd-app button.sd-notes {
  color: var(--accent);
  width: 100%;
  background: var(--soft);
  border: none;
  padding: 10px;
}
.sd-app button.sd-notes {
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sd-app main {
  padding: 13px 21px 24px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.sd-tabs {
  gap: 22px;
}
.sd-tabs button {
  border: 0;
  border-radius: 0;
  background: none;
  color: var(--muted);
  font-size: 15px;
  padding: 8px 2px;
  border-bottom: 3px solid transparent;
}
.sd-tabs button[aria-pressed="true"] {
  color: var(--accent);
  font-weight: 650;
  border-color: var(--accent);
}
.sd-kpis,
.sd-panel,
.sd-empty {
  border: 1px solid var(--edge);
  background: var(--panel);
  border-radius: 10px;
  min-width: 0;
  padding: 16px 19px;
}
.sd-kpis {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  padding: 15px 0;
}
.sd-kpis > div {
  padding: 0 16px;
  border-right: 1px solid var(--edge);
  min-width: 0;
  overflow-wrap: anywhere;
}
.sd-kpis > div:last-child {
  border: none;
}
.sd-kpis strong {
  display: block;
  font-size: clamp(19px, 2cqw, 28px);
  letter-spacing: -0.4px;
  margin: 2px 0;
  line-height: 1.5;
}
.sd-kpis span,
.sd-kpis small {
  font-size: 12px;
  color: var(--muted);
  font-weight: 400;
}
.sd-legend {
  color: var(--muted);
  font-size: 12px;
  gap: 16px;
  margin: 6px 0 9px;
}
.sd-target {
  background: var(--ink);
  width: 17px !important;
  height: 2px !important;
}
.sd-toggle {
  padding: 3px;
  gap: 2px;
  background: var(--bg);
  border-radius: 7px;
}
.sd-toggle button {
  background: none;
  border: none;
  padding: 4px 13px;
  color: var(--muted);
  font-size: 12px;
}
.sd-toggle button[aria-pressed="true"] {
  background: var(--panel);
  box-shadow: 0 1px 4px #1233;
  color: var(--accent);
  font-weight: 600;
}
.sd-chart {
  display: block;
  width: 100%;
  max-height: 350px;
  overflow: visible;
}
.sd-chart text {
  fill: var(--muted);
  font-size: 14px;
}
.sd-hit {
  cursor: pointer;
  fill: transparent;
}
.sd-hit:hover {
  fill: var(--accent);
  opacity: 0.07;
}
.sd-scroll {
  overflow: auto;
  margin: 12px 0;
  max-height: 420px;
}
.sd-app table {
  border-collapse: collapse;
  border-spacing: 0;
  width: 100%;
  white-space: nowrap;
  font-size: 13px;
}
.sd-app th,
.sd-app td {
  text-align: right;
  border-bottom: 1px solid var(--edge);
  padding: 10px 11px;
}
.sd-app th:first-child,
.sd-app td:first-child {
  text-align: left;
}
.sd-app th {
  position: sticky;
  top: 0;
  background: var(--bg);
  font-size: 12px;
  color: var(--muted);
  font-weight: 500;
}
.sd-app tr:hover,
.sd-active {
  background: var(--hover);
}
.sd-meter {
  display: inline-block;
  width: 50px;
  height: 6px;
  vertical-align: middle;
  background: var(--bg);
  border-radius: 2px;
  margin-right: 8px;
}
.sd-meter span {
  display: block;
  height: 100%;
  border-radius: 2px;
}
.sd-empty {
  text-align: center;
  padding: 100px 20px;
}
.sd-app dialog {
  position: fixed;
  top: 0;
  left: 0;
  margin: auto;
  width: min(860px, 95vw);
  padding: 0 24px 22px;
  border: 1px solid var(--edge);
  border-radius: 12px;
  box-shadow: 0 15px 80px #04203933;
  max-height: 90vh;
  overflow: auto;
  color: var(--ink);
  background: var(--panel);
}
.sd-app dialog::backdrop {
  background: #071d3470;
}
.sd-modal-head {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 16px 0;
  background: var(--panel);
  border-bottom: 1px solid var(--edge);
  margin-bottom: 18px;
}
.sd-app dialog h3 {
  margin: 20px 0 8px;
}
.sd-app dialog p {
  font-size: 13px;
}
.sd-app dialog label:not(.sd-check) {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--muted);
}
.sd-fields {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 16px;
  margin-bottom: 15px;
}
.sd-app textarea {
  display: block;
  margin-top: 10px;
  width: 100%;
  resize: vertical;
}
.sd-app dialog td input:not([type="checkbox"]) {
  width: 100%;
  min-width: 78px;
  padding: 5px;
}
.sd-app footer {
  position: sticky;
  bottom: -22px;
  background: var(--panel);
  margin-top: 18px;
  justify-content: flex-end;
  border-top: 1px solid var(--edge);
  padding: 14px 0;
}
.sd-case {
  padding: 11px 0;
  border-bottom: 1px solid var(--edge);
}
@container (max-width:1100px) {
  .sd-shell {
    grid-template-columns: 208px minmax(0, 1fr);
  }
  .sd-app main {
    padding: 12px;
    gap: 12px;
  }
  .sd-app aside {
    padding: 14px 10px;
  }
  .sd-kpis > div {
    padding: 0 9px;
  }
  .sd-panel {
    padding: 12px;
  }
  .sd-kpis strong small {
    display: block;
  }
  .sd-meter {
    display: none;
  }
}
@container (max-width:820px) {
  .sd-shell {
    display: flex;
    flex-direction: column;
  }
  .sd-app aside {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding: 12px 16px;
    border-right: 0;
  }
  .sd-app aside hr,
  .sd-app aside p {
    display: none;
  }
  .sd-app aside .sd-line {
    margin: 0;
  }
  .sd-asset {
    padding: 0;
  }
  .sd-app input[type="range"] {
    margin: 0;
  }
  .sd-kpis {
    grid-template-columns: repeat(3, 1fr);
    row-gap: 16px;
  }
  .sd-app header {
    padding: 12px;
  }
  .sd-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sd-scroll {
    max-height: 340px;
  }
  .sd-panel:has(.sd-chart) {
    overflow: auto;
  }
  .sd-chart {
    min-width: 610px;
  }
  .sd-app dialog {
    padding-inline: 14px;
  }
}
@container (max-width:480px) {
  .sd-kpis {
    grid-template-columns: repeat(2, 1fr);
  }
  .sd-app .sd-actions {
    gap: 5px;
  }
  .sd-app button {
    padding-inline: 7px;
  }
  .sd-fields {
    grid-template-columns: 1fr;
  }
  .sd-app aside {
    grid-template-columns: 1fr;
  }
  .sd-title h2 {
    font-size: 16px;
  }
}
`;var Rt={\u5BD2\u6F6E\u4FDD\u4F9B:[225,246,268,310,360,415,448,420,392,362,339,312,279,241],\u590F\u5B63\u56DE\u6CE8:[-220,-225,-235,-245,-258,-270,-275,-288,-292,-280,-260,-230,-215,-206],\u6CE8\u91C7\u8F6C\u6362:[-150,-180,-210,-180,-120,-65,0,85,135,180,235,290,320,265],\u5E94\u6025\u9876\u5CF0:[210,220,215,245,438,520,565,452,288,255,240,235,220,215]},Ft={balanced:"\u7EFC\u5408\u4F18\u5316",economic:"\u7ECF\u6D4E\u4F18\u5148",reserve:"\u8D1F\u8F7D\u5747\u8861",pressure:"\u538B\u529B\u8DDF\u8E2A",proportional:"\u9010\u65E5\u6BD4\u4F8B"},Xt={field:"\u5355\u5E93\u4F18\u5316\u66F2\u7EBF",rated:"\u989D\u5B9A\u80FD\u529B",nodal:"\u7A33\u6001\u8282\u70B9\u5206\u6790",simulation:"\u6570\u6A21\u9884\u6D4B\u66F2\u7EBF",learning:"\u673A\u5668\u5B66\u4E60 \xB7 AR(1)"},en=["#087f87","#5276cf","#e5a244","#8464bd","#43a779","#d46e66"],ct=t=>en[t]||"hsl("+t*137%360+" 52% 49%)",g=(t,n=1)=>t==null?"\u2014":Number(t).toLocaleString("zh-CN",{maximumFractionDigits:n}),K=t=>g(100*t)+"%";function Ot(t){return{name:t,enabled:!0,method:"rated",wells:[],series:[],availability:[]}}function te(){let t=[["\u5317\u5CAD\u5E93",3400,600,6500,182,162,.072,15.3,12,19],["\u897F\u5DDD\u5E93",3050,550,5800,155,128,.095,14.2,11,18],["\u4E1C\u6E7E\u5E93",1900,450,4400,128,111,.124,12.9,10,17]].map(([n,u,a,o,p,r,k,x,f,h],z)=>({...Ot(n),method:"nodal",stock:u,floor:a,ceiling:o,out:p,inj:r,pressure:x,pMin:f,pMax:h,slope:.001,network:p+5,costOut:k,costIn:k+.03,wells:[.32,.27,.24,.19].map((b,j)=>({name:"NWE"[z]+"-"+(j+1).toString().padStart(2,"0"),out:Math.ceil(p*b),inj:Math.ceil(r*b),extraOut:j*.006,extraIn:(3-j)*.004,outlet:f-1,inlet:h+1,reservoirR:.65*(x**2-(f-1)**2)/(1.06*Math.ceil(p*b))**2,tubingR:.35*(x**2-(f-1)**2)/(1.06*Math.ceil(p*b))**2,enabled:!0}))}));return{name:"\u5BD2\u6F6E\u4FDD\u4F9B \xB7 \u5408\u6210\u793A\u4F8B",start:"2027-01-01",standard:"20 \xB0C \xB7 101.325 kPa",demand:Rt.\u5BD2\u6F6E\u4FDD\u4F9B,sites:t,trunk:445,margin:3,economy:60,peak:0}}function vt(t,n,u="application/json"){let a=URL.createObjectURL(new Blob([n],{type:u})),o=document.createElement("a");o.href=a,o.download=t,o.click(),setTimeout(()=>URL.revokeObjectURL(a),2e3)}function ve(t,n){let u=[["\u65E5\u671F","\u5E93\u540D","\u5BF9\u8C61","\u76EE\u6807(\u5168\u5C40)","\u8BA1\u5212(\u91C7\u6B63\u6CE8\u8D1F)","\u7F3A\u53E3(\u5168\u5C40)","\u4E0A\u9650","\u671F\u672B\u5E93\u5B58","\u671F\u672B\u538B\u529B(MPa)","\u8FD0\u884C\u8D39(\u4E07\u5143)","\u89E6\u9650\u539F\u56E0","\u4E95\u9644\u52A0\u8D39(\u4E07\u5143\uFF0C\u5DF2\u8BA1\u5165\u5E93\u8D39)"]];for(let o of n.days)for(let p of o.sites){u.push([o.date,p.name,"\u5E93\u5408\u8BA1",o.target,p.flow,o.gap,p.capacity,p.stock,p.pressure,p.cost,[...p.binding,...o.trunkBound?["\u5E72\u7EBF"]:[]].join("/")]);for(let r of p.wells)u.push([o.date,p.name,r.name,null,r.flow,null,r.limit,null,null,null,null,r.extra])}let a=o=>{if(typeof o=="number")return+o.toFixed(7);let p=String(o??"");return'"'+(/^[\s]*[=+@-]/.test(p)?"'":"")+p.replaceAll('"','""')+'"'};vt(t.name+"-"+Ft[n.id]+".csv","\uFEFF"+u.map(o=>o.map(a).join(",")).join(`\r
`),"text/csv;charset=utf-8")}function xt(t){return t.trim()?t.trim().split(/[\s,，;；]+/).map(n=>{if(!Number.isFinite(Number(n)))throw Error("\u8BF7\u4F7F\u7528\u6570\u5B57\uFF0C\u4EE5\u9017\u53F7\u3001\u7A7A\u683C\u6216\u6362\u884C\u5206\u9694");return Number(n)}):[]}function xe(t){return t.trim()?t.trim().split(/\r?\n/).map((n,u)=>{let a=n.split(/[,，\t]/);if(a.length!==2)throw Error("\u7B2C "+(u+1)+" \u884C\u9700\u8981\u91C7\u3001\u6CE8\u4E24\u5217");let[o,p]=a.map(r=>r.trim()?Number(r):null);if([o,p].some(r=>r!==null&&(!Number.isFinite(r)||r<0)))throw Error("\u7B2C "+(u+1)+" \u884C\u80FD\u529B\u987B\u4E3A\u975E\u8D1F\u6570");return{out:o,inj:p}}):[]}var ye=window.QwenPaw,O=ye.host.React,{useState:mt}=O;function Jt({label:t,value:n,update:u,min:a=0,max:o,step:p="any"}){return O.createElement("label",null,t,O.createElement("input",{type:"number",placeholder:"\u672A\u63D0\u4F9B",min:a,max:o,step:p,value:n??"",onChange:r=>u(r.target.value===""?null:r.target.valueAsNumber)}))}function ke({plan:t,apply:n}){let[u,a]=mt(t),[o,p]=mt(t.demand.join(", ")),[r,k]=mt(""),x=u.mode&&u.mode!=="target";function f(h){h.preventDefault();try{let z=x?[]:xt(o);if(!x&&(!z.length||z.length>366))throw Error("\u8BF7\u8F93\u5165 1 \u81F3 366 \u5929\u7684\u51C0\u9700\u6C42");n({...u,demand:z})}catch(z){k(z.message)}}return O.createElement("form",{onSubmit:f},O.createElement("div",{className:"sd-fields"},O.createElement("label",null,"\u65B9\u6848\u540D\u79F0",O.createElement("input",{required:!0,maxLength:80,value:u.name,onChange:h=>a({...u,name:h.target.value})})),O.createElement("label",null,"\u8D77\u59CB\u65E5\u671F",O.createElement("input",{required:!0,type:"date",value:u.start,onChange:h=>a({...u,start:h.target.value})})),O.createElement("label",null,"\u6C14\u91CF\u6807\u51B5",O.createElement("input",{value:u.standard,placeholder:"\u6E29\u5EA6\u3001\u7EDD\u538B",onChange:h=>a({...u,standard:h.target.value})})),O.createElement(Jt,{label:"\u5E72\u7EBF\u53CC\u5411\u9650\u989D \xB7 \u4E07\u65B9/\u65E5",value:u.trunk,update:h=>a({...u,trunk:h})}),O.createElement(Jt,{label:"\u80FD\u529B\u9884\u7559 \xB7 %",max:100,value:u.margin,update:h=>a({...u,margin:h??0})}),!x&&O.createElement(Jt,{label:"\u9AD8\u5CF0\u65E5\u4F18\u5148\u7CFB\u6570 \xB7 0\u201310",max:10,value:u.peak,update:h=>a({...u,peak:h??0})})),O.createElement("div",{className:"sd-fields"},O.createElement("label",null,"\u4EFB\u52A1\u7C7B\u578B",O.createElement("select",{value:u.mode||"target",onChange:h=>a({...u,mode:h.target.value})},O.createElement("option",{value:"target"},"\u8DDF\u8E2A\u6BCF\u65E5\u51C0\u9700\u6C42"),O.createElement("option",{value:"withdrawal"},"\u6700\u5927\u91C7\u6C14\u80FD\u529B\u6D4B\u8BD5"),O.createElement("option",{value:"injection"},"\u6700\u5927\u6CE8\u6C14\u80FD\u529B\u6D4B\u8BD5"))),x&&O.createElement(Jt,{label:"\u6D4B\u8BD5\u5929\u6570",min:1,max:366,step:1,value:u.horizon??14,update:h=>a({...u,horizon:h??14})})),x?O.createElement("p",null,"\u65E0\u9700\u8F93\u5165\u9700\u6C42\u3002\u4F7F\u7528\u5404\u5E93\u964D\u989D\u540E\u80FD\u529B\u4E4B\u548C\u4F5C\u4E3A\u53C2\u8003\u4E0A\u9650\uFF0C\u5728\u5DF2\u77E5\u5E93\u5B58\u3001\u538B\u529B\u548C\u8F93\u9001\u7EA6\u675F\u4E0B\u6C42\u5468\u671F\u6700\u5927\u53EF\u8C03\u91CF\u3002\u5404\u65E5\u7B49\u6743\uFF0C\u7F3A\u5730\u4E0B\u80FD\u529B\u7684\u5BF9\u8C61\u505C\u914D\u3002"):O.createElement(O.Fragment,null,O.createElement("h3",null,"\u6BCF\u65E5\u51C0\u9700\u6C42 \xB7 \u4E07\u65B9/\u65E5"),O.createElement("div",{className:"sd-actions"},Object.entries(Rt).map(([h,z])=>O.createElement("button",{type:"button",key:h,onClick:()=>p(z.join(", "))},h))),O.createElement("textarea",{"aria-label":"\u6BCF\u65E5\u51C0\u9700\u6C42",rows:"4",value:o,onChange:h=>p(h.target.value)}),O.createElement("p",null,"\u6309\u65E5\u8FDE\u7EED\u6392\u5217\uFF0C\u91C7\u6C14\u4E3A\u6B63\uFF0C\u6CE8\u6C14\u4E3A\u8D1F\uFF0C\u505C\u8FD0\u586B 0\u3002\u53EF\u76F4\u63A5\u7C98\u8D34\u8868\u683C\u4E2D\u7684\u4E00\u5217\u3002\u9AD8\u5CF0\u7CFB\u6570\u4E3A 0 \u65F6\u5404\u65E5\u7B49\u6743\uFF0C\u589E\u5927\u540E\u4F18\u5148\u4FDD\u969C\u7EDD\u5BF9\u9700\u6C42\u8F83\u9AD8\u7684\u65E5\u671F\u3002"),O.createElement("label",{className:"sd-check"},O.createElement("input",{type:"checkbox",checked:!!u.provisional,onChange:h=>a({...u,provisional:h.target.checked})}),"\u5141\u8BB8\u65E0\u5730\u4E0B\u80FD\u529B\u7684\u6574\u5E93\u6309\u5F53\u65E5\u76EE\u6807\u8BD5\u6392\uFF08\u4EC5\u7528\u4E8E\u5047\u8BBE\u5206\u6790\uFF09")),r&&O.createElement("p",{role:"alert"},r),O.createElement("footer",null,O.createElement("button",{className:"sd-primary"},"\u5E94\u7528\u573A\u666F")))}function nn({accept:t}){let[n,u]=mt(null),[a,o]=mt(""),[p,r]=mt(!1);async function k(x){r(!0),o("");try{let f=await ye.host.fetch(x?"/storage-ledger/workspace":"/storage-ledger/projects",x?{headers:{"X-Ledger-Project":x.id}}:{});if(!f.ok)throw Error("\u8BF7\u68C0\u67E5\u50A8\u6C14\u5E93\u6570\u636E\u7BA1\u7406\u5E94\u7528\u53CA\u9879\u76EE\u6743\u9650");let h=await f.json();if(!x){u(h.filter(b=>!b.archived));return}let z=h.daily.filter(b=>(!b.contested||b.selected===b.row_no)&&(b.inj>0||b.prod>0));if(!z.length)throw Error("\u6700\u8FD1\u65E5\u62A5\u6CA1\u6709\u5DF2\u6838\u5B9A\u7684\u6B63\u6CE8\u91C7\u91CF\uFF0C\u8BF7\u68C0\u67E5\u4E95\u65E5\u51B2\u7A81\u4E0E\u6570\u636E");t(z.map(b=>({name:b.well,out:b.prod>0?b.prod:null,inj:b.inj>0?b.inj:null,enabled:!0})),x.name+" \xB7 \u65E5\u62A5 #"+h.src+" \xB7 "+h.day+" \xB7 \u5B9E\u7EE9\u8BD5\u6392"),u(null),o("\u5DF2\u8BFB\u5165 "+z.length+" \u53E3\u4E95\uFF0C\u5B9E\u7EE9\u4EC5\u4F5C\u4E3A\u6682\u5B9A\u9650\u989D\uFF0C\u8BF7\u9010\u4E95\u590D\u6838\u3002")}catch(f){o(f.message)}finally{r(!1)}}return O.createElement("div",null,O.createElement("button",{type:"button",disabled:p,onClick:()=>k()},"\u4ECE\u50A8\u6C14\u5E93\u53F0\u8D26\u53D6\u4E95"),n&&O.createElement("div",{className:"sd-actions"},n.length?"\u4F7F\u7528\u6700\u8FD1\u65E5\u62A5\u7684\u6B63\u5B9E\u7EE9\u66FF\u6362\u8349\u7A3F\u4E95\u8868\uFF0C\u5FFD\u7565\u672A\u88C1\u51B3\u4E95\u65E5":"\u6682\u65E0\u53EF\u7528\u9879\u76EE",n.map(x=>O.createElement("button",{type:"button",disabled:p,key:x.id,onClick:()=>k(x)},x.name))),O.createElement("p",{role:"status"},a))}function we({initial:t,apply:n,remove:u}){let[a,o]=mt(t||Ot("")),[p,r]=mt(""),[k,x]=mt(t?.series?.map(c=>(c.out??"")+","+(c.inj??"")).join(`
`)||""),[f,h]=mt(t?.availability?.join(", ")||""),z=(c,d)=>o(s=>({...s,[c]:d}));function b(c){c.preventDefault();try{let d=xt(f);if(d.some(s=>s<0||s>100))throw Error("\u53EF\u7528\u7387\u5FC5\u987B\u5728 0 \u5230 100 \u4E4B\u95F4");if(!a.name.trim())throw Error("\u8BF7\u586B\u5199\u5E93\u540D");if(new Set(a.wells.map(s=>s.name.trim())).size!==a.wells.length)throw Error("\u4E95\u540D\u91CD\u590D\uFF0C\u8BF7\u4FEE\u6539\u4E95\u540D");if(a.wells.some(s=>!s.name.trim()))throw Error("\u8BF7\u586B\u5199\u4E95\u540D");n({...a,name:a.name.trim(),availability:d,series:xe(k)})}catch(d){r(d.message)}}let j=a.method==="nodal",M=["simulation","learning"].includes(a.method),S=[["out","\u91C7\u6C14\u4E0A\u9650"],["inj","\u6CE8\u6C14\u4E0A\u9650"],["extraOut","\u91C7\u6C14\u9644\u52A0\u8D39"],["extraIn","\u6CE8\u6C14\u9644\u52A0\u8D39"],...j?[["reservoirR","\u5730\u5C42\u963B\u529B"],["tubingR","\u7BA1\u67F1\u963B\u529B"],["outlet","\u91C7\u6C14\u51FA\u53E3\u538B"],["inlet","\u6CE8\u6C14\u5165\u53E3\u538B"]]:[]];function l(c,d){z("wells",a.wells.map((s,y)=>c===y?{...s,...d}:s))}return O.createElement("form",{onSubmit:b},O.createElement("div",{className:"sd-fields"},O.createElement("label",null,"\u50A8\u6C14\u5E93\u540D\u79F0",O.createElement("input",{required:!0,maxLength:80,value:a.name,onChange:c=>z("name",c.target.value)})),O.createElement("label",null,"\u80FD\u529B\u9884\u6D4B",O.createElement("select",{value:a.method,onChange:c=>{a.fieldLink&&!window.confirm("\u5207\u6362\u540E\u5C06\u89E3\u9664\u8BE5\u5E93\u4E0E\u5206\u4E95\u5FEB\u7167\u7684\u5173\u8054\uFF0C\u7EE7\u7EED\u5417\uFF1F")||o({...a,method:c.target.value,fieldLink:null})}},Object.entries(Xt).filter(([c])=>c!=="field"||a.fieldLink).map(([c,d])=>O.createElement("option",{key:c,value:c},d)))),O.createElement("label",null,"\u6765\u6E90 / \u6A21\u578B\u7248\u672C",O.createElement("input",{value:a.source||"",maxLength:240,onChange:c=>z("source",c.target.value)}))),O.createElement("h3",null,"\u5730\u4E0B\u4E0E\u5730\u9762\u8FB9\u754C"),O.createElement("p",null,"\u91CF\u4E3A\u4E07\u65B9\uFF0C\u65E5\u80FD\u529B\u4E3A\u4E07\u65B9/\u65E5\uFF0C\u538B\u529B\u4E3A MPa \u7EDD\u538B\u3002\u7559\u7A7A\u8868\u793A\u672A\u77E5\uFF0C\u586B 0 \u8868\u793A\u660E\u786E\u4E3A\u96F6\u3002"),O.createElement("div",{className:"sd-fields"},Object.entries({stock:"\u671F\u521D\u5E93\u5B58",floor:"\u6700\u4F4E\u4FDD\u6709\u91CF",ceiling:"\u5E93\u5B58\u4E0A\u9650",out:"\u6574\u5E93\u91C7\u6C14\u4E0A\u9650",inj:"\u6574\u5E93\u6CE8\u6C14\u4E0A\u9650",network:"\u652F\u7EBF\u53CC\u5411\u9650\u989D",pressure:"\u671F\u521D\u5730\u5C42\u538B\u529B",pMin:"\u6700\u4F4E\u538B\u529B",pMax:"\u6700\u9AD8\u538B\u529B",slope:"\u538B\u529B\u659C\u7387 \xB7 MPa/\u4E07\u65B9",costOut:"\u91C7\u6C14\u8D39 \xB7 \u5143/\u65B9",costIn:"\u6CE8\u6C14\u8D39 \xB7 \u5143/\u65B9"}).map(([c,d])=>O.createElement(Jt,{key:c,label:d,value:a[c],update:s=>z(c,s)}))),O.createElement("label",null,"\u9010\u65E5\u53EF\u7528\u7387 \xB7 %",O.createElement("input",{placeholder:"\u4F8B\u5982 100, 100, 0, 70\uFF0C\u540E\u7EED\u7F3A\u7701\u4E3A 100",value:f,onChange:c=>h(c.target.value)})),a.fieldLink&&O.createElement(O.Fragment,null,O.createElement("h3",null,"\u5355\u5E93\u65B9\u6848\u6BCF\u65E5\u4E0A\u9650 \xB7 \u4E07\u65B9/\u65E5"),O.createElement("p",null,a.fieldLink.start," ","\u8D77\uFF0C\u5DF2\u8BA1\u5165\u5355\u5E93\u7EA6\u675F\u3002\u8C03\u6574\u5206\u4E95\u8FB9\u754C\u540E\u53EF\u4ECE\u5355\u5E93\u4F18\u5316\u91CD\u65B0\u52A0\u5165\u3002"),O.createElement("p",null,a.series.map(c=>Number(c[a.fieldLink.mode]).toFixed(2)).join("\u3000"))),M&&O.createElement(O.Fragment,null,O.createElement("h3",null,a.method==="simulation"?"\u6570\u6A21\u9010\u65E5\u80FD\u529B":"\u5386\u53F2\u80FD\u529B\u6837\u672C"),O.createElement("p",null,a.method==="simulation"?"\u4ECE\u65B9\u6848\u9996\u65E5\u5F00\u59CB\uFF0C\u7C98\u8D34\u5916\u90E8\u6A21\u62DF\u5668\u8F93\u51FA\u7684\u9010\u65E5\u53EF\u7528\u4E0A\u9650\u3002\u7F3A\u5931\u65E5\u56DE\u9000\u5230\u5176\u4F59\u9650\u989D\u3002":"\u4ECE\u65E9\u5230\u665A\u7C98\u8D34\u5386\u53F2\u8BD5\u4E95\u6216\u80FD\u529B\u6570\u636E\uFF0C\u6BCF\u4E2A\u65B9\u5411\u81F3\u5C11 4 \u5BF9\u8FDE\u7EED\u6709\u6548\u6837\u672C\u3002\u6309\u65B9\u5411\u8BAD\u7EC3\u5CAD\u56DE\u5F52\u5E76\u9012\u63A8\uFF0C\u7ED3\u679C\u9650\u4E8E\u6837\u672C\u8303\u56F4\u3002"," ","\u6BCF\u884C\u91C7\u6C14\u3001\u6CE8\u6C14\u4E24\u5217\uFF0C\u7528\u9017\u53F7\u6216\u5236\u8868\u7B26\u5206\u9694\uFF0C\u7F3A\u6D4B\u4FDD\u7559\u7A7A\u5217\u3002"),O.createElement("textarea",{"aria-label":"\u80FD\u529B\u6570\u636E",rows:"5",value:k,placeholder:`150,90
145,95`,onChange:c=>x(c.target.value)})),O.createElement("h3",null,"\u4E95\u7EC4\u4E0E\u6CE8\u91C7\u5206\u914D"),O.createElement("p",null,j?"\u56FA\u5B9A\u671F\u521D\u538B\u529B\u8BA1\u7B97 q = \u221A(\u6709\u6548\u538B\u5E73\u65B9\u5DEE / \u4E24\u6BB5\u963B\u529B\u4E4B\u548C)\uFF0C\u963B\u529B\u5355\u4F4D MPa\xB2/(\u4E07\u65B9/\u65E5)\xB2\u3002\u7ED3\u679C\u53D7\u4E95\u9650\u7EA6\u675F\u3002":"\u7A7A\u4E95\u8868\u4F7F\u7528\u6574\u5E93\u80FD\u529B\uFF0C\u4E95\u9650\u7F3A\u5931\u7684\u65B9\u5411\u6682\u4E0D\u5206\u914D\u3002"," ","\u4E95\u9644\u52A0\u8D39\u5728\u5E93\u5355\u4EF7\u4E0A\u52A0\u8BA1\uFF08\u5143/\u65B9\uFF0C\u9ED8\u8BA4 0\uFF09\u3002\u63D0\u4F9B\u5E93\u5355\u4EF7\u548C\u9644\u52A0\u8D39\u540E\uFF0C\u4F18\u5316\u5668\u53EF\u8054\u5408\u8C03\u6574\u4E95\u91CF\u548C\u5E93\u91CF\u3002"),O.createElement(nn,{accept:(c,d)=>o(s=>({...s,wells:c,source:d}))}),O.createElement("div",{className:"sd-scroll"},O.createElement("table",null,O.createElement("thead",null,O.createElement("tr",null,O.createElement("th",null,"\u542F\u7528"),O.createElement("th",null,"\u4E95\u540D"),S.map(([c,d])=>O.createElement("th",{key:c},d)),O.createElement("th",null))),O.createElement("tbody",null,a.wells.map((c,d)=>O.createElement("tr",{key:d},O.createElement("td",null,O.createElement("input",{type:"checkbox","aria-label":c.name+" \u542F\u7528",checked:c.enabled,onChange:s=>l(d,{enabled:s.target.checked})})),O.createElement("td",null,O.createElement("input",{required:!0,"aria-label":"\u4E95\u540D "+(d+1),value:c.name,onChange:s=>l(d,{name:s.target.value})})),S.map(([s,y])=>O.createElement("td",{key:s},O.createElement("input",{"aria-label":c.name+y,type:"number",min:"0",step:"any",value:c[s]??"",onChange:A=>l(d,{[s]:A.target.value===""?s.startsWith("extra")?0:null:A.target.valueAsNumber})}))),O.createElement("td",null,O.createElement("button",{type:"button",onClick:()=>z("wells",a.wells.filter((s,y)=>d!==y))},"\u79FB\u9664"))))))),O.createElement("button",{type:"button",onClick:()=>z("wells",[...a.wells,{name:"\u4E95-"+(a.wells.length+1),enabled:!0}])},"\uFF0B \u6DFB\u52A0\u4E95"),p&&O.createElement("p",{role:"alert"},p),O.createElement("footer",null,u&&O.createElement("button",{className:"sd-danger",type:"button",onClick:u},"\u79FB\u9664\u6B64\u5E93"),O.createElement("button",{className:"sd-primary"},"\u5E94\u7528\u5E93\u53C2\u6570")))}var m=window.QwenPaw.host.React,{useState:ee}=m;function sn({days:t,index:n,select:u,testing:a}){let[o,p]=ee("flow"),r=o==="flow",k=r?t.map(W=>W.target):t.flatMap(W=>W.sites.map(E=>E[o]).filter(E=>E!=null)),x=60,f=956,h=15,z=238,b=Math.min(0,...k),j=Math.max(0,...k),M=10**Math.floor(Math.log10((j-b||1)/4)),S=Math.ceil((j-b||1)/4/M)*M,l=Math.floor(b/S)*S,c=Math.ceil(j/S)*S||S,d=(f-x)/t.length,s=W=>x+(W+.5)*d,y=W=>z-(W-l)/(c-l)*(z-h),A=Math.round((c-l)/S),J=t[0].sites;return m.createElement("section",{className:"sd-panel"},m.createElement("div",{className:"sd-line"},m.createElement("h3",null,r?"\u4F9B\u9700\u4E0E\u5206\u5E93\u8C03\u5EA6":o==="stock"?"\u671F\u672B\u5E93\u5B58":"\u5730\u5C42\u538B\u529B"," ",m.createElement("small",null,r?"\u4E07\u65B9/\u65E5":o==="stock"?"\u4E07\u65B9":"MPa")),m.createElement("div",{className:"sd-toggle"},Object.entries({flow:"\u6CE8\u91C7",stock:"\u5E93\u5B58",pressure:"\u538B\u529B"}).map(([W,E])=>m.createElement("button",{"aria-pressed":W===o,key:W,onClick:()=>p(W)},E)))),m.createElement("div",{className:"sd-legend"},r&&m.createElement("span",null,m.createElement("i",{className:"sd-target"}),a?"\u80FD\u529B\u57FA\u51C6":"\u51C0\u9700\u6C42"),J.map((W,E)=>m.createElement("span",{key:W.name},m.createElement("i",{style:{background:ct(E)}}),W.name)),r&&t.some(W=>W.gap>1e-6)&&m.createElement("span",null,m.createElement("i",{style:{background:"var(--warn)"}}),"\u7F3A\u53E3")),k.length?m.createElement("svg",{className:"sd-chart",viewBox:"0 0 972 274",role:"img","aria-label":"\u65E5\u8BA1\u5212\u8D8B\u52BF"},Array.from({length:A+1},(W,E)=>l+E*S).map(W=>m.createElement("g",{key:W},m.createElement("line",{x1:x,x2:f,y1:y(W),y2:y(W),stroke:W===0?"var(--muted)":"var(--edge)",strokeDasharray:W===0?"":"4 4"}),m.createElement("text",{x:x-10,y:y(W)+5,textAnchor:"end"},g(W,3)))),m.createElement("rect",{x:s(n)-d/2,width:d,y:"5",height:z,fill:"var(--accent)",opacity:".08",rx:"4"}),t.map((W,E)=>{let H=0,B=Math.min(52,d*.59);return m.createElement("g",{key:W.date},r&&W.sites.map((L,Q)=>{let X=H;return H+=L.flow,m.createElement("rect",{key:Q,x:s(E)-B/2,width:B,y:y(Math.max(X,H)),height:Math.abs(y(X)-y(H)),fill:ct(Q)})}),r&&W.gap>1e-6&&m.createElement("rect",{x:s(E)-B/2,width:B,y:y(Math.max(W.target,W.actual)),height:Math.abs(y(W.target)-y(W.actual)),fill:"var(--warn)",opacity:".75"}),E%Math.ceil(t.length/14)===0&&m.createElement("text",{x:s(E),y:"262",textAnchor:"middle"},W.date.slice(5).replace("-","/")))}),(r?[-1]:J.map((W,E)=>E)).map(W=>{let E=B=>r?B.target:B.sites[W][o],H=r?"var(--ink)":ct(W);return m.createElement("g",{key:W},m.createElement("polyline",{fill:"none",stroke:H,strokeWidth:"2.3",points:t.map((B,L)=>E(B)==null?"":s(L)+","+y(E(B))).join(" ")}),t.map((B,L)=>E(B)!=null&&(t.length<40||n===L)&&m.createElement("circle",{key:L,cx:s(L),cy:y(E(B)),r:n===L?5:3.3,fill:"var(--panel)",stroke:H,strokeWidth:"2"})))}),t.map((W,E)=>m.createElement("rect",{key:E,x:x+E*d,width:d,y:0,height:z+20,className:"sd-hit",onClick:()=>u(E)},m.createElement("title",null,W.date+" \xB7 \u76EE\u6807 "+g(W.target)+" \xB7 \u8BA1\u5212 "+g(W.actual)+" \xB7 \u7F3A\u53E3 "+g(W.gap))))):m.createElement("p",null,"\u7F3A\u5C11\u5BF9\u5E94\u7684\u671F\u521D\u503C\u6216\u659C\u7387\uFF0C\u8BF7\u8865\u5145\u5E93\u53C2\u6570\u3002"))}function on({result:t,editSite:n}){let[u,a]=ee(0),o=t.days[0].sites,p=t.replay[u];return m.createElement("section",{className:"sd-panel"},m.createElement("div",{className:"sd-line"},m.createElement("h3",null,"\u5355\u7F50\u6A21\u578B\u4E0E\u4E95\u8282\u70B9\u9010\u65F6\u590D\u7B97"),m.createElement("select",{"aria-label":"\u590D\u7B97\u50A8\u6C14\u5E93",value:u,onChange:r=>a(+r.target.value)},o.map((r,k)=>m.createElement("option",{key:k,value:k},r.name)))),m.createElement("p",null,"\u6309\u539F\u4E95\u91CF\u6307\u4EE4\u9010\u5C0F\u65F6\u79EF\u5206\uFF0C\u4F9D\u636E\u5E93\u5B58\u53D8\u5316\u66F4\u65B0\u538B\u529B\uFF0C\u518D\u6309\u7B49\u6548\u963B\u529B\u6821\u6838\u4E95\u80FD\u529B\u3002\u5404\u4E95\u53D7\u9650\u540E\u7684\u51CF\u91CF\u4FDD\u7559\u5230\u6B21\u65E5\uFF0C\u4E0D\u81EA\u52A8\u8F6C\u6D3E\u5176\u4ED6\u4E95\u3002\u91C7\u7528\u5355\u4E00\u5E73\u5747\u5730\u5C42\u538B\u529B\uFF0C\u672A\u8003\u8651\u4E95\u95F4\u5E72\u6270\u3001\u6C34\u4FB5\u548C\u77AC\u6001\u7BA1\u6D41\u3002"),p.reason?m.createElement("div",{className:"sd-actions"},p.reason,m.createElement("button",{onClick:()=>n(o[u].name)},"\u7F16\u8F91\u5E93\u53C2\u6570")):m.createElement(m.Fragment,null,m.createElement("div",{className:"sd-line"},m.createElement("strong",{className:p.loss>1e-6?"sd-danger":""},"\u5468\u671F\u7D2F\u8BA1\u51CF\u91CF\u3000",g(p.loss,2)," \u4E07\u65B9"),m.createElement("button",{onClick:()=>n(o[u].name)},"\u7F16\u8F91\u5E93\u53C2\u6570")),m.createElement("div",{className:"sd-scroll"},m.createElement("table",null,m.createElement("thead",null,m.createElement("tr",null,["\u65E5\u671F","\u8BA1\u5212\u91CF","\u590D\u7B97\u91CF","\u51CF\u91CF / \u4E07\u65B9","\u671F\u672B\u5E93\u5B58","\u671F\u672B\u538B\u529B MPa"].map(r=>m.createElement("th",{key:r},r)))),m.createElement("tbody",null,p.days.map((r,k)=>m.createElement("tr",{key:k},m.createElement("td",null,t.days[k].date),m.createElement("td",null,g(t.days[k].sites[u].flow,2)),m.createElement("td",null,g(r.flow,2)),m.createElement("td",{className:r.loss>1e-6?"sd-danger":""},g(r.loss,2)),m.createElement("td",null,g(r.stock,2)),m.createElement("td",null,g(r.pressure,3)))))))))}function It({label:t,value:n,unit:u,detail:a,warn:o}){return m.createElement("div",null,m.createElement("span",null,t),m.createElement("strong",{className:o?"sd-danger":""},n," ",m.createElement("small",null,u)),m.createElement("small",null,a))}function Ne({report:t,policy:n,choose:u,index:a,select:o,compare:p,editSite:r,outage:k,open:x}){let f=t.results.find(s=>s.id===n),h=t.mode&&t.mode!=="target",[z,b]=ee(!1),j=f.days[a],M=f.inj+f.out,S=M+f.gap,l=t.results.every(s=>s.cost!=null),c=t.results.at(-1),d=f.replay?.reduce((s,y)=>s+(y.loss||0),0)||0;return m.createElement(m.Fragment,null,h&&m.createElement("div",{className:"sd-message"},t.mode==="withdrawal"?"\u91C7\u6C14":"\u6CE8\u6C14","\u80FD\u529B\u6D4B\u8BD5 \xB7 \u6309\u5404\u5E93\u964D\u989D\u540E\u80FD\u529B\u4E4B\u548C\u8BBE\u5B9A\u6BCF\u65E5\u57FA\u51C6\uFF0C\u7F3A\u53E3\u8868\u793A\u5E93\u5B58\u3001\u538B\u529B\u6216\u5E72\u7EBF\u7EA6\u675F\u9020\u6210\u7684\u80FD\u529B\u6298\u51CF\u3002"),m.createElement("div",{className:"sd-kpis"},m.createElement(It,{label:"\u5468\u671F\u8C03\u5EA6\u91CF",value:g(M),unit:"\u4E07\u65B9",detail:"\u91C7 "+g(f.out)+"\u3000\u6CE8 "+g(f.inj)}),m.createElement(It,{label:h?"\u80FD\u529B\u5151\u73B0\u7387":"\u9700\u6C42\u6EE1\u8DB3\u7387",value:S?K(M/S):"\u2014",detail:(h?"\u80FD\u529B\u57FA\u51C6 ":"\u603B\u9700\u6C42 ")+g(S)+" \u4E07\u65B9"}),m.createElement(It,{label:"\u7D2F\u8BA1\u7F3A\u53E3",value:g(f.gap),unit:"\u4E07\u65B9",warn:f.gap>1e-6,detail:f.days.filter(s=>s.gap>1e-6).length+" \u5929\u672A\u6EE1\u8DB3"}),m.createElement(It,{label:"\u8FD0\u884C\u8D39\u7528",value:g(f.cost,2),unit:"\u4E07\u5143",detail:f.cost==null?"\u5355\u4EF7\u5F85\u8865\u9F50":"\u4EC5\u542B\u6CE8\u91C7\u53D8\u52A8\u8D39"}),m.createElement(It,{label:"\u6700\u9AD8\u5E93\u8D1F\u8F7D\u7387",value:K(f.peakLoad),detail:"\u76F8\u5BF9\u5F53\u65E5\u964D\u989D\u540E\u80FD\u529B"})),d>1e-6&&p!=="replay"&&m.createElement("div",{className:"sd-line sd-message"},m.createElement("span",{className:"sd-danger"},"\u5DF2\u590D\u7B97\u5E93\u7684\u9884\u8BA1\u51CF\u91CF\u4E3A ",g(d,2)," ","\u4E07\u65B9\u3002\u4E0A\u65B9\u6307\u6807\u4E3A\u539F\u8BA1\u5212\u503C\uFF0C\u8BF7\u67E5\u770B\u52A8\u6001\u590D\u7B97\u3002")),p==="replay"?m.createElement(on,{result:f,editSite:r}):p==="outage"?m.createElement("section",{className:"sd-panel"},m.createElement("h3",null,"\u6700\u5927\u53EF\u7528\u5E93\u9000\u51FA \xB7 \u5355\u65E5\u538B\u529B\u6D4B\u8BD5"),m.createElement("p",null,"\u9010\u65E5\u6309\u539F\u8BA1\u5212\u671F\u521D\u72B6\u6001\uFF0C\u79FB\u9664\u5F53\u65E5\u53EF\u7528\u80FD\u529B\u6700\u5927\u7684\u5E93\uFF0C\u6838\u7B97\u5176\u4F59\u5404\u5E93\u5728\u5E72\u7EBF\u9650\u989D\u5185\u7684\u4FDD\u969C\u80FD\u529B\u3002\u5404\u65E5\u72EC\u7ACB\uFF0C\u7F3A\u53E3\u6309\u7EDD\u5BF9\u91CF\u6392\u5E8F\u3002\u751F\u6210\u505C\u5E93\u65B9\u6848\u4F1A\u628A\u5F53\u5929\u53EF\u7528\u7387\u8BBE\u4E3A\u96F6\uFF0C\u518D\u5BF9\u5168\u5468\u671F\u91CD\u65B0\u6C42\u89E3\u3002"),m.createElement("div",{className:"sd-scroll"},m.createElement("table",null,m.createElement("thead",null,m.createElement("tr",null,["\u65E5\u671F","\u51C0\u9700\u6C42","\u9000\u51FA\u5E93","\u5269\u4F59\u80FD\u529B","\u7F3A\u53E3 / \u4E07\u65B9",""].map(s=>m.createElement("th",{key:s},s)))),m.createElement("tbody",null,f.days.map((s,y)=>({...s,t:y})).filter(s=>s.target).sort((s,y)=>y.outage.gap-s.outage.gap).map(s=>m.createElement("tr",{key:s.date},m.createElement("td",null,s.date),m.createElement("td",null,g(s.target)),m.createElement("td",null,s.outage.site),m.createElement("td",null,g(s.outage.remaining)),m.createElement("td",{className:s.outage.gap>1e-6?"sd-danger":""},g(s.outage.gap)),m.createElement("td",null,m.createElement("button",{onClick:()=>k(s.outage.site,s.t)},"\u751F\u6210\u505C\u5E93\u65B9\u6848"))))))),!S&&m.createElement("p",null,"\u5F53\u524D\u5404\u65E5\u9700\u6C42\u4E3A\u96F6\u3002")):p?m.createElement("section",{className:"sd-panel"},m.createElement("h3",null,"\u540C\u4E00\u8F93\u5165\u4E0B\u7684\u7B56\u7565\u5BF9\u7167"),m.createElement("p",null,"\u524D\u4E09\u9879\u5148\u6700\u5927\u5316\u52A0\u6743\u4F9B\u9700\u5339\u914D\u91CF\uFF0C\u518D\u5206\u522B\u4F18\u5316\u7EC4\u5408\u76EE\u6807\u3001\u8FD0\u884C\u8D39\u6216\u6BCF\u65E5\u6700\u9AD8\u5E93\u8D1F\u8F7D\u7387\u3002\u6BD4\u4F8B\u6CD5\u4F5C\u4E3A\u72EC\u7ACB\u7684\u9010\u65E5\u57FA\u51C6\u3002 \u5404\u5E93\u8282\u70B9\u8D44\u6599\u9F50\u5168\u65F6\uFF0C\u538B\u529B\u8DDF\u8E2A\u7B56\u7565\u9010\u65E5\u7528\u4E8C\u5206\u6CD5\u6C42\u65E5\u672B\u4ECD\u53EF\u7EF4\u6301\u7684\u4E95\u7EC4\u4E0A\u9650\uFF0C\u518D\u6309\u53EF\u7528\u80FD\u529B\u8C03\u5EA6\u3002\u4EC5\u5728\u5168\u5E93\u5B8C\u6210\u590D\u7B97\u65F6\u663E\u793A\u590D\u7B97\u7F3A\u53E3\u3002"),m.createElement("div",{className:"sd-scroll"},m.createElement("table",null,m.createElement("thead",null,m.createElement("tr",null,["\u7B56\u7565","\u91C7\u6C14 / \u4E07\u65B9","\u6CE8\u6C14 / \u4E07\u65B9","\u8BA1\u5212\u7F3A\u53E3","\u590D\u7B97\u7F3A\u53E3","\u8BA1\u5212\u8D39 / \u4E07\u5143","\u6700\u9AD8\u8D1F\u8F7D",""].map(s=>m.createElement("th",{key:s},s)))),m.createElement("tbody",null,t.results.map(s=>m.createElement("tr",{key:s.id,className:s===f?"sd-active":""},m.createElement("td",null,Ft[s.id]),m.createElement("td",null,g(s.out)),m.createElement("td",null,g(s.inj)),m.createElement("td",null,g(s.gap)),m.createElement("td",null,g(s.replayGap,2)),m.createElement("td",null,g(s.cost,2)),m.createElement("td",null,K(s.peakLoad)),m.createElement("td",null,m.createElement("button",{onClick:()=>u(s.id)},"\u67E5\u770B\u8BA1\u5212"))))))),m.createElement("p",null,"\u5F53\u524D\u7B56\u7565\u8F83\u9010\u65E5\u57FA\u51C6\u7684\u7F3A\u53E3\u53D8\u5316\u4E3A ",g(f.gap-c.gap)," ","\u4E07\u65B9",l?"\uFF0C\u8D39\u7528\u53D8\u5316\u4E3A "+g(f.cost-c.cost,2)+" \u4E07\u5143":"\uFF0C\u5B58\u5728\u5355\u4EF7\u7F3A\u5931","\u3002\u7F3A\u53E3\u4E0D\u540C\u65F6\u5E94\u5148\u6838\u5BF9\u4F9B\u6C14\u4FDD\u969C\u6C34\u5E73\u3002")):m.createElement(m.Fragment,null,m.createElement(sn,{days:f.days,index:a,select:o,testing:h}),m.createElement("section",{className:"sd-panel"},m.createElement("div",{className:"sd-line"},m.createElement("div",{className:"sd-actions"},m.createElement("button",{"aria-label":"\u4E0A\u4E00\u65E5",disabled:!a,onClick:()=>o(a-1)},"\u2039"),m.createElement("select",{"aria-label":"\u8C03\u5EA6\u65E5\u671F",value:a,onChange:s=>o(+s.target.value)},f.days.map((s,y)=>m.createElement("option",{key:y,value:y},s.date))),m.createElement("button",{"aria-label":"\u4E0B\u4E00\u65E5",disabled:a===f.days.length-1,onClick:()=>o(a+1)},"\u203A"),m.createElement("strong",null,j.target>0?"\u91C7\u6C14":j.target<0?"\u6CE8\u6C14":"\u505C\u8FD0",g(Math.abs(j.actual))," / ",g(Math.abs(j.target))," \u4E07\u65B9"),j.gap>1e-6&&m.createElement("span",{className:"sd-danger"},"\u7F3A\u53E3 ",g(j.gap)," ",j.trunkBound?" \xB7 \u5E72\u7EBF\u89E6\u9650":"")),m.createElement("div",{className:"sd-toggle"},m.createElement("button",{"aria-pressed":!z,onClick:()=>b(!1)},"\u5206\u5E93"),m.createElement("button",{"aria-pressed":z,onClick:()=>b(!0)},"\u5206\u4E95"))),m.createElement("div",{className:"sd-scroll"},m.createElement("table",null,m.createElement("thead",null,m.createElement("tr",null,(z?["\u50A8\u6C14\u5E93","\u4E95\u53F7","\u8BA1\u5212\u91CF","\u964D\u989D\u4E95\u9650","\u5229\u7528\u7387","\u9644\u52A0\u8D39 \u4E07\u5143"]:["\u50A8\u6C14\u5E93","\u8BA1\u5212\u91CF","\u53EF\u7528\u4E0A\u9650","\u8D1F\u8F7D\u7387","\u671F\u672B\u5E93\u5B58","\u538B\u529B MPa","\u8D39\u7528 \u4E07\u5143","\u89E6\u9650\u9879"]).map(s=>m.createElement("th",{key:s},s)))),m.createElement("tbody",null,j.sites.map((s,y)=>z?s.wells.length?s.wells.map(A=>m.createElement("tr",{key:JSON.stringify([s.name,A.name])},m.createElement("td",null,s.name),m.createElement("td",null,A.name),m.createElement("td",null,g(A.flow,3)),m.createElement("td",null,g(A.limit)),m.createElement("td",null,A.limit?K(Math.abs(A.flow)/A.limit):"\u2014"),m.createElement("td",null,g(A.extra,3)))):m.createElement("tr",{key:y},m.createElement("td",null,s.name),m.createElement("td",{colSpan:"5"},"\u6309\u6574\u5E93\u8C03\u5EA6\uFF0C\u672A\u63D0\u4F9B\u4E95\u7EC4")):m.createElement("tr",{key:s.name},m.createElement("td",null,m.createElement("i",{style:{background:ct(y)}}),s.name),m.createElement("td",null,m.createElement("b",null,g(s.flow,2))),m.createElement("td",{title:"\u9884\u6D4B\u4E0A\u9650 "+g(s.predicted)},g(s.capacity,2)),m.createElement("td",null,m.createElement("span",{className:"sd-meter"},m.createElement("span",{style:{width:K(s.load),background:ct(y)}})),K(s.load)),m.createElement("td",null,s.stock==null?"\u0394 "+g(s.delta):g(s.stock)),m.createElement("td",null,g(s.pressure,3)),m.createElement("td",null,g(s.cost,2)),m.createElement("td",null,s.binding.join(" / ")||"\u2014")))))),m.createElement("small",null,"\u91C7\u6B63\u6CE8\u8D1F \xB7 \u91CF\u4E3A\u4E07\u65B9 \xB7 \u0394 \u4E3A\u76F8\u5BF9\u671F\u521D\u53D8\u5316\u91CF \xB7 \u53EF\u7528\u4E0A\u9650\u5DF2\u8003\u8651\u5F53\u65E5\u5E93\u5B58\u53CA\u538B\u529B\u4F59\u91CF"))),t.notes.length>0&&m.createElement("button",{className:"sd-notes",onClick:x},"\u5F85\u6838\u9A8C \xB7"," ",t.notes.map(s=>s.site+"\uFF1A"+s.items[0]).join("\u3000/\u3000"),"\u3000\u203A"))}var v=window.QwenPaw.host.React,{useState:Pt,useEffect:ln}=v,ft={balance:"\u5747\u8861\u8D1F\u8F7D",smooth:"\u6700\u5C0F\u8C03\u91CF",cost:"\u8D39\u7528\u4F18\u5148",proportional:"\u9010\u65E5\u6BD4\u4F8B",firm:"\u6301\u7EED\u65E5\u5E73\u53F0\u6700\u5927",volume:"\u7A97\u53E3\u7D2F\u8BA1\u91CF\u6700\u5927",resource:"\u8D44\u6E90\u6D88\u8017\u6700\u5C0F"},Z={out:"\u91C7\u6C14",inj:"\u6CE8\u6C14"},it="\u5F85\u6838\u5BF9",Ce=["#20c4b4","#73a3ff","#f5b754","#d083fc","#b9cbdc"],Bt=(t,n)=>t===it?"#c08afb":Ce[n.findIndex(u=>u.name===t)%Ce.length],yt=(t,n)=>t.name.localeCompare(n.name,"zh-CN",{numeric:!0});function Me(t,n,u,a){let o=["\u50A8\u6C14\u5E93","\u5DE5\u51B5","\u7B56\u7565","\u65E5\u671F","\u6C14\u91CF\u76EE\u6807(\u4E07\u65B9)","\u5168\u5E93\u5206\u914D(\u4E07\u65B9)","\u7F3A\u53E3(\u4E07\u65B9)","\u96C6\u914D\u7AD9","\u5F52\u5C5E\u6765\u6E90","\u4E95\u53F7","\u4E95\u65E5\u914D\u91CF(\u4E07\u65B9)","\u4E0A\u9650(\u4E07\u65B9/\u65E5)","\u57FA\u51C6\u6CB9\u538B(MPa)","\u57FA\u51C6\u5957\u538B(MPa)","\u57FA\u51C6\u884C\u53F7","\u89C2\u6D4B\u91CF(\u4E07\u65B9)","\u72B6\u6001","\u57FA\u51C6\u65E5","\u6E90\u6587\u4EF6SHA256","\u76EE\u6807\u573A\u666F","\u6C34\u6C14\u6BD4(\u5428/\u4E07\u65B9)","\u9884\u8BA1\u4E95\u65E5\u4EA7\u6C34(\u5428)","\u5355\u4F4D\u7535\u8017(kWh/\u4E07\u65B9)","\u9884\u8BA1\u4E95\u65E5\u8017\u7535(kWh)","\u80FD\u8017\u6765\u6E90","\u8282\u70B9","\u89E6\u9650\u9879"],p=a.days.flatMap((k,x)=>u.wells.map((f,h)=>[t.name,Z[n.mode],ft[a.id],k.date,n.scenario==="peak"?null:k.target,k.flow,k.gap,f.station,f.reassigned?"\u4EBA\u5DE5":f.station===it?"\u672A\u6838":"\u7BA1\u7F51",f.name,k.rates[h],f.limits[x],f.oil,f.casing,f.row,k.observed[h],f.reason||"\u53C2\u4E0E",u.cut,t.modes[n.mode].digest,n.scenario==="peak"?"\u51B2\u5CF0\u80FD\u529B\u6700\u5927":n.scenario==="economic"?"\u7ECF\u6D4E\u6700\u4F18":"\u6B63\u5E38\u8C03\u5CF0",f.water,f.water==null?null:f.water*k.rates[h],f.energy,f.energy==null?null:f.energy*k.rates[h],f.energy==null?"":f.energySource==="nameplate"?"\u94ED\u724C\u53C2\u8003":n.controls[f.name]?.energy!=null?"\u5355\u4E95\u53C2\u6570":"\u8282\u70B9\u53C2\u6570",(u.nodes||[]).filter(z=>z.wells.includes(f.name)).map(z=>z.name).join("\u3001"),k.binding?.join("\u3001")])),r=k=>typeof k=="number"?+k.toFixed(6):'"'+(/^[\s]*[=+@-]/.test(String(k))?"'":"")+String(k??"").replaceAll('"','""')+'"';vt(t.name+"-"+Z[n.mode]+"-"+ft[a.id]+"-"+n.start+".csv","\uFEFF"+[o,...p].map(k=>k.map(r).join(",")).join(`\r
`),"text/csv;charset=utf-8")}function je({map:t,wells:n,day:u,chosen:a,select:o,filter:p,stations:r,editNode:k}){let[x,f]=Pt(1),[h,z]=Pt(!0);if(!t||!n.some(L=>t.points[L.name]?.xy))return v.createElement("div",{className:"sd-empty"},"\u672A\u63D0\u4F9B\u573A\u666F\u5750\u6807\uFF0C\u53EF\u5728\u5206\u4E95\u914D\u91CF\u4E2D\u67E5\u770B\u548C\u7F16\u8F91\u5404\u4E95\u3002");let b=[...Object.values(t.points).map(L=>L.xy).filter(Boolean),...Object.values(t.stations)],j=b.map(L=>L[0]),M=b.map(L=>L[1]),S=Math.min(...j),l=Math.max(...j),c=Math.min(...M),d=Math.max(...M),s=Math.min(910/Math.max(1,l-S),320/Math.max(1,d-c)),y=([L,Q])=>[500+s*(L-(S+l)/2),217-s*(Q-(c+d)/2)],A=t.points[a.name]?.xy,J=A?y(A):[500,217],W=t.segments.map(([L,Q,X,et])=>"M"+y([L,Q]).join(" ")+"L"+y([X,et]).join(" ")).join(" "),E=n.map((L,Q)=>({...L,i:Q})).filter(L=>t.points[L.name]?.xy).sort((L,Q)=>+(L.name===a.name)-+(Q.name===a.name)),H=E.find(L=>L.name===a.name),B=h?E.filter(L=>t.stations[L.station]&&(!p||L.station===p)):[];return v.createElement("div",{className:"sf-map"},v.createElement("svg",{role:"group","aria-label":"\u5DE5\u533A\u4E95\u7AD9\u5206\u5E03",viewBox:[(x===1?500:J[0])-500/x,(x===1?217:J[1])-217/x,1e3/x,434/x].join(" ")},v.createElement("path",{d:W,stroke:"#7299a9",strokeOpacity:".55",strokeWidth:1.35/x,fill:"none"}),B.map(L=>v.createElement("line",{key:L.name,x1:y(t.points[L.name].xy)[0],y1:y(t.points[L.name].xy)[1],x2:y(t.stations[L.station])[0],y2:y(t.stations[L.station])[1],stroke:Bt(L.station,r),opacity:a.name===L.name?1:u.rates[L.i]>.001?.48:.18,strokeWidth:(a.name===L.name?3:1.7)/x,strokeDasharray:a.name===L.name?void 0:6/x+" "+4/x})),Object.entries(t.stations).map(([L,Q])=>v.createElement("g",{key:L,role:"button",className:"sf-pin","aria-label":"\u8BBE\u7F6E"+L+"\u8282\u70B9\u8FB9\u754C",tabIndex:0,onClick:()=>k(L,L),onKeyDown:X=>{(X.key==="Enter"||X.key===" ")&&k(L,L)},transform:"translate("+y(Q)+") scale("+1/x+")"},v.createElement("title",null,"\u8BBE\u7F6E",L,"\u8282\u70B9\u8FB9\u754C"),v.createElement("rect",{x:"-10",y:"-10",width:"20",height:"20",rx:"3",fill:Bt(L,r),stroke:"#f9fafc",strokeWidth:"2"}),v.createElement("text",{x:"14",y:"5",fill:"white",fontWeight:"600",fontSize:"15",stroke:"#102c3e",paintOrder:"stroke",strokeWidth:"4"},L))),E.map(L=>{let Q=y(t.points[L.name].xy),X=L.name===a.name,et=Bt(L.station,r),nt=u.rates[L.i]>1e-5,pt=Q[0]>800,q=Q[1]<70;return v.createElement("g",{role:"button","aria-label":"\u5B9A\u4F4D"+L.name,tabIndex:"0",key:L.name,className:"sf-pin",opacity:p&&p!==L.station&&!X?.17:1,transform:"translate("+Q+") scale("+1/x+")",onClick:()=>o(L.name),onKeyDown:ot=>{["Enter"," "].includes(ot.key)&&o(L.name)}},v.createElement("title",null,L.name+" \xB7 "+L.station+" \xB7 "+g(u.rates[L.i],2)+" \u4E07\u65B9/\u65E5"),X&&v.createElement("circle",{r:"14",fill:"none",stroke:"white",strokeWidth:"2"}),v.createElement("circle",{r:nt?7:5,fill:nt?et:"#102c3e",stroke:nt?"#eef9ff":"#89a6b8",strokeWidth:"1.7"}),v.createElement("g",{className:X?"sf-focus":"sf-tip",transform:"translate("+(pt?-171:14)+" "+(q?9:-42)+")"},v.createElement("rect",{width:"155",height:"32",rx:"6",fill:"#f7fcff"}),v.createElement("text",{x:"9",y:"21",fontSize:"15",fontWeight:"600",fill:"#122c41"},L.name,"\u3000",g(u.rates[L.i]))))})),v.createElement("div",{className:"sf-overlay"},v.createElement("span",null,"\u5DE5\u533A\u5E73\u9762\u3000/\u3000\u6A21\u578B\u5C40\u90E8\u5750\u6807"),v.createElement("div",null,v.createElement("button",{onClick:()=>z(!h),"aria-pressed":h},h?"\u9690\u85CF":"\u663E\u793A","\u5F52\u5C5E\u7EBF"),v.createElement("button",{disabled:!H,onClick:()=>f(x===1?2.5:1)},x===1?"\u653E\u5927\u9009\u4E95":"\u5168\u56FE"))),v.createElement("div",{className:"sf-mapnote"},"\u7070\u7EBF\u4E3A\u573A\u666F\u957F\u6784\u4EF6\u3000\xB7\u3000\u5F69\u7EBF\u8868\u793A\u63A5\u7AD9\u5173\u7CFB\u3000\xB7\u3000\u7A7A\u5FC3\u4E3A\u5F53\u65E5\u672A\u914D\u91CF"))}function Se({day:t,stations:n,filter:u,setFilter:a}){return v.createElement("div",{className:"sf-stations"},t.stations.map((o,p)=>v.createElement("button",{key:o.name,"aria-pressed":u===o.name,onClick:()=>a(u===o.name?"":o.name)},v.createElement("div",{className:"sd-line"},v.createElement("b",null,v.createElement("i",{style:{background:Bt(o.name,n)}}),o.name),v.createElement("small",null,o.count," \u4E95")),v.createElement("strong",null,g(o.flow))," ",v.createElement("small",null,"/ ",g(n[p].limit)),v.createElement("div",{className:"sf-progress"},v.createElement("div",{style:{width:Math.min(1,o.flow/(n[p].limit||o.capacity||1))*100+"%",background:Bt(o.name,n)}})),v.createElement("small",null,n[p].manual?"\u6307\u5B9A\u7AD9\u9650":n[p].limit!=null?"\u5386\u53F2\u5CF0\u503C\u7EA6\u675F":"\u672A\u8BBE\u7AD9\u9650"))))}function ze({map:t,w:n,day:u,i:a,t:o,edit:p,history:r,choose:k,wells:x,mode:f}){let h=t?.points[n.name];return v.createElement("section",{className:"sd-panel sf-inspect"},v.createElement("div",{className:"sd-line"},v.createElement("select",{"aria-label":"\u5B9A\u4F4D\u5355\u4E95",value:n.name,onChange:z=>k(z.target.value)},[...x].sort(yt).map(z=>v.createElement("option",{key:z.name},z.name))),v.createElement("button",{className:"sd-link",onClick:()=>r(n.name)},"\u5386\u53F2\u65E5\u62A5")),v.createElement("p",null,n.station," \xB7"," ",n.reassigned?"\u4EBA\u5DE5\u6307\u5B9A":h?.station?"\u7BA1\u7F51\u5339\u914D":"\u5F52\u5C5E\u5F85\u6838",n.reason||"\u53C2\u4E0E\u5206\u914D"),v.createElement("div",{className:"sf-amount"},g(u.rates[a],2)," ",v.createElement("small",null,"\u4E07\u65B9/\u65E5")),v.createElement("div",{className:"sf-progress"},v.createElement("div",{style:{width:K(u.rates[a]/(n.limits[o]||1)),background:"var(--accent)"}})),v.createElement("dl",null,[["\u53EF\u914D\u4E0A\u9650",g(n.limits[o],2)],["\u57FA\u51C6\u65E5\u4E0A\u62A5\u91CF",g(n.last,2)],["\u5386\u53F2\u4F30\u8BA1 / \u6837\u672C",g(n.estimate,2)+" / "+n.samples],["\u6CB9\u538B / \u5957\u538B \xB7 MPa",g(n.oil,2)+" / "+g(n.casing,2)],...f==="out"?[["\u6C34\u6C14\u6BD4 \xB7 \u5428/\u4E07\u65B9",g(n.water,5)],["\u9884\u8BA1\u4EA7\u6C34 \xB7 \u5428",g(n.water==null?null:n.water*u.rates[a],3)]]:[["\u7535\u8017 \xB7 kWh/\u4E07\u65B9",g(n.energy,2)],["\u9884\u8BA1\u7528\u7535 \xB7 kWh",g(n.energy==null?null:n.energy*u.rates[a],2)]],["\u4E0A\u62A5\u65E5\u671F",n.latest||"\u2014"],["\u6765\u6E90\u884C\u53F7",n.row||"\u2014"],...u.observed[a]!=null?[["\u56DE\u653E\u5B9E\u6D4B",g(u.observed[a],3)]]:[]].map(([z,b])=>v.createElement("div",{key:z},v.createElement("dt",null,z),v.createElement("dd",null,b)))),v.createElement("div",{className:"sf-evidence"},h?.tags?.join("\u3000")||"\u6682\u65E0\u660E\u786E\u7684\u6CE8\u91C7\u7BA1\u7EBF\u5F52\u5C5E",h?.hints.map((z,b)=>v.createElement("div",{key:b},z))),v.createElement("button",{className:"sd-primary",onClick:()=>p(n.name)},"\u8C03\u6574\u672C\u4E95\u7EA6\u675F"))}function Oe({r:t,day:n,t:u,filter:a,setFilter:o,edit:p,history:r,choose:k,chosen:x,mode:f}){let[h,z]=Pt(""),[b,j]=Pt(""),M=t.wells.map((S,l)=>({...S,i:l})).filter(S=>(!a||a===S.station)&&S.name.includes(h.trim().toUpperCase())&&(!b||(b==="open"?n.rates[S.i]>1e-6:n.rates[S.i]<=1e-6))).sort(yt);return v.createElement("section",{className:"sd-panel"},v.createElement("div",{className:"sd-line"},v.createElement("h3",null,"\u5206\u4E95\u6E05\u5355\u3000",v.createElement("small",null,M.length," \u4E95 \xB7 \u4E07\u65B9/\u65E5")),v.createElement("div",{className:"sd-actions"},v.createElement("input",{"aria-label":"\u67E5\u627E\u4E95\u53F7",placeholder:"\u641C\u7D22\u4E95\u53F7",value:h,onChange:S=>z(S.target.value)}),v.createElement("select",{"aria-label":"\u96C6\u914D\u7AD9\u7B5B\u9009",value:a,onChange:S=>o(S.target.value)},v.createElement("option",{value:""},"\u5168\u90E8\u7AD9\u70B9"),t.stations.map(S=>v.createElement("option",{key:S.name},S.name))),v.createElement("select",{"aria-label":"\u4E95\u72B6\u6001",value:b,onChange:S=>j(S.target.value)},v.createElement("option",{value:""},"\u5168\u90E8\u4E95"),v.createElement("option",{value:"open"},"\u5DF2\u914D\u91CF"),v.createElement("option",{value:"closed"},"\u672A\u914D\u91CF")))),v.createElement("div",{className:"sd-scroll sf-rows"},v.createElement("table",null,v.createElement("thead",null,v.createElement("tr",null,["\u4E95\u53F7","\u96C6\u914D\u7AD9","\u5F53\u65E5\u914D\u91CF","\u53EF\u914D\u4E0A\u9650","\u5229\u7528\u7387","\u57FA\u51C6\u65E5\u91CF","\u56DE\u653E\u5B9E\u6D4B","\u6CB9\u538B MPa",f==="out"?"\u6C34\u6C14\u6BD4 \xB7 \u5428/\u4E07\u65B9":"\u7535\u8017 \xB7 kWh/\u4E07\u65B9",f==="out"?"\u9884\u8BA1\u6C34\u91CF \xB7 \u5428":"\u9884\u8BA1\u7528\u7535 \xB7 kWh","\u6837\u672C","\u72B6\u6001 / \u6765\u6E90","\u64CD\u4F5C"].map(S=>v.createElement("th",{key:S},S)))),v.createElement("tbody",null,M.map(S=>v.createElement("tr",{key:S.name,className:S.name===x?"sd-active":""},v.createElement("td",null,v.createElement("button",{className:"sd-link",onClick:()=>k(S.name)},S.name)),v.createElement("td",null,S.station),v.createElement("td",null,v.createElement("b",null,g(n.rates[S.i],2))),v.createElement("td",null,g(S.limits[u],2)),v.createElement("td",null,S.limits[u]?K(n.rates[S.i]/S.limits[u]):"\u2014"),v.createElement("td",null,g(S.last,2)),v.createElement("td",null,g(n.observed[S.i],2)),v.createElement("td",null,g(S.oil,2)),v.createElement("td",null,g(f==="out"?S.water:S.energy,5)),v.createElement("td",null,g((f==="out"?S.water:S.energy)==null?null:(f==="out"?S.water:S.energy)*n.rates[S.i],3)),v.createElement("td",null,S.samples),v.createElement("td",null,S.reason||(S.external?"\u5916\u90E8\u66F2\u7EBF":"\u53C2\u4E0E")),v.createElement("td",null,v.createElement("button",{onClick:()=>p(S.name)},"\u7EA6\u675F")," ",v.createElement("button",{onClick:()=>r(S.name)},"\u65E5\u62A5")))))),!M.length&&v.createElement("p",null,"\u5F53\u524D\u7B5B\u9009\u6CA1\u6709\u5339\u914D\u7684\u4E95\u3002")))}function Pe({project:t,mode:n,name:u,request:a}){let[o,p]=Pt(null),[r,k]=Pt(""),[x,f]=Pt(0);if(ln(()=>{let b=!0;return k(""),a("/fields/"+t.id+"/history?mode="+n+"&well="+encodeURIComponent(u)).then(j=>{b&&p(j)}).catch(j=>{b&&k(j.message)}),()=>{b=!1}},[u,x]),r)return v.createElement("div",{role:"alert"},r," ",v.createElement("button",{onClick:()=>f(x+1)},"\u91CD\u8BFB\u672C\u4E95"));if(!o)return v.createElement("p",null,"\u6B63\u5728\u8BFB\u53D6\u672C\u4E95\u65E5\u62A5\u2026");let h=t.modes[n],z=t.network?.points[u];return v.createElement(v.Fragment,null,v.createElement("p",null,h.file," \xB7 ",h.sheet,"\u3000",o.length," \u6761\u8BB0\u5F55",z?.survey&&"\u539F\u59CB\u5927\u5730\u5750\u6807 X / Y\u3000"+z.survey.join(" / ")),v.createElement(ne,{items:o.filter(b=>b[0]!==h.tail).map(b=>[b[0],b[1]])}),v.createElement("div",{className:"sd-scroll"},v.createElement("table",null,v.createElement("thead",null,v.createElement("tr",null,["\u65E5\u671F","\u6C14\u91CF \xB7 \u4E07\u65B9","\u5DE5\u65F6","\u6CB9\u538B MPa","\u5957\u538B MPa",...n==="out"?["\u4EA7\u6C34 \xB7 \u5428"]:[],"\u6E90\u884C"].map(b=>v.createElement("th",{key:b},b)))),v.createElement("tbody",null,o.slice().reverse().map(([b,j,M,S,l,c,d])=>v.createElement("tr",{key:b},v.createElement("td",null,b," ",b===h.tail?"\u622A\u65AD \xB7 \u5254\u9664":""),v.createElement("td",null,g(j,4)),v.createElement("td",null,g(M,2)),v.createElement("td",null,g(S,2)),v.createElement("td",null,g(l,2)),n==="out"&&v.createElement("td",null,g(d,4)),v.createElement("td",null,c)))))))}function ne({items:t}){if(!t.length)return v.createElement("p",null,"\u7F3A\u5C11\u53EF\u7528\u6C14\u91CF\u3002");let n=Date.parse(t[0][0]),u=Math.max(864e5,Date.parse(t[t.length-1][0])-n),a=Math.max(1,...t.map(p=>p[1]||0)),o=t.filter(p=>p[1]!=null&&p[1]>=0).map(([p,r])=>"M"+(1+998*(Date.parse(p)-n)/u).toFixed(1)+" 119v-"+(114*r/a).toFixed(1)).join("");return v.createElement("div",{className:"sf-series"},v.createElement("div",{className:"sd-line"},v.createElement("small",null,t[0][0]),v.createElement("small",null,"\u65E5\u6C14\u91CF \xB7 \u4E07\u65B9\u3000",t.length," \u4E2A\u4E0A\u62A5\u65E5"),v.createElement("small",null,t[t.length-1][0])),v.createElement("svg",{role:"img","aria-label":"\u5386\u53F2\u65E5\u6C14\u91CF",viewBox:"0 0 1000 120",preserveAspectRatio:"none"},v.createElement("path",{d:o,stroke:"var(--accent)",strokeOpacity:".73",strokeWidth:Math.max(.8,Math.min(7,700/t.length))})))}var e=window.QwenPaw.host.React,{useState:kt}=e,se={normal:"\u6B63\u5E38\u8C03\u5CF0",peak:"\u51B2\u5CF0\u80FD\u529B\u6700\u5927",economic:"\u7ECF\u6D4E\u6700\u4F18"};function lt(t){return t.scenario==="peak"?t.peakDays||7:t.targets.length}function Qt(t){return t.mode==="out"?["\u4EA7\u6C34\u91CF","\u5428","water"]:["\u538B\u7F29\u8017\u7535","kWh","energy"]}function Le({plan:t,run:n,busy:u,solution:a,report:o,settings:p,economy:r}){let k=t.scenario||"normal",[x,f,h]=Qt(t),z=o.wells.filter(l=>l.limits.some(c=>c>0)),b=z.filter(l=>l[h]!=null),j=o.results.find(l=>l.id==="balance"),M=o.results.find(l=>l.id==="resource"),S=j&&M&&j[h]!=null&&M[h]!=null&&Math.abs(j.total-M.total)<1e-5;return e.createElement("section",{className:"sx-scenarios"},e.createElement("div",{className:"sx-choices"},Object.entries(se).map(([l,c])=>e.createElement("button",{key:l,"aria-pressed":k===l,disabled:u||l==="peak"&&t.replay,onClick:()=>{k!==l&&n({...t,scenario:l,peakDays:t.peakDays||7})}},e.createElement("strong",null,c),e.createElement("small",null,l==="normal"?"\u6309\u9010\u65E5\u9700\u6C42\u4FDD\u4F9B":l==="peak"?"7 \u2013 14 \u5929\u8FDE\u7EED\u80FD\u529B":t.mode==="out"?"\u4FDD\u4F9B\u540E\u5C11\u4EA7\u6C34":"\u4FDD\u4F9B\u540E\u964D\u7535\u8017")))),k==="peak"?e.createElement("div",{className:"sd-actions"},e.createElement("label",null,"\u51B2\u5CF0\u7A97\u53E3",e.createElement("select",{"aria-label":"\u51B2\u5CF0\u7A97\u53E3",disabled:u,value:t.peakDays||7,onChange:l=>n({...t,peakDays:+l.target.value})},Array.from({length:8},(l,c)=>e.createElement("option",{key:c,value:c+7},c+7," \u5929")))),e.createElement("small",null,"\u4E0D\u53D7\u539F\u65E5\u76EE\u6807\u9650\u5236",t.budget==null?"\u672A\u8BBE\u53EF\u7528\u91CF\uFF0C\u6309\u4E95\u7AD9\u4E0A\u9650\u4F30\u7B97":"\u5468\u671F\u4E0A\u9650 "+g(t.budget)+" \u4E07\u65B9"),e.createElement("button",{onClick:p},"\u8BBE\u7F6E\u53EF\u7528\u91CF")):k==="economic"?e.createElement("div",{className:"sd-actions"},e.createElement("div",null,e.createElement("b",null,x,"\u53C2\u6570 ",b.length," / ",z.length," \u4E95"),e.createElement("small",null,S?j[h]-M[h]>.005?"\u540C\u91CF\u4E0B\u7ECF\u6D4E\u65B9\u6848\u5C11 "+g(j[h]-M[h],2)+" "+f:"\u540C\u91CF\u4E0B\u4E0E\u5747\u8861\u65B9\u6848\u65E0\u660E\u663E\u5DEE\u5F02":M?"\u6838\u5BF9\u4F9B\u6C14\u91CF\u4E0E\u53C2\u6570\u8986\u76D6\u540E\u6BD4\u8F83":"\u6570\u636E\u4E0D\u8DB3\uFF0C\u663E\u793A\u4FDD\u4F9B\u65B9\u6848")),e.createElement("button",{onClick:r},"\u7ECF\u6D4E\u53C2\u6570")):e.createElement("div",{className:"sd-actions"},e.createElement("div",null,e.createElement("b",null,t.start," \u81F3 ",a.days[a.days.length-1].date),e.createElement("small",null,"\u5468\u671F",Z[t.mode]," ",g(a.total??a.days.reduce((l,c)=>l+c.flow,0),2)," ","\u4E07\u65B9")),e.createElement("button",{onClick:p},"\u7F16\u8F91\u65E5\u4EFB\u52A1")))}function Ee({label:t,v:n,on:u,hint:a="\u4E0D\u9650\u5236"}){return e.createElement("label",null,t,e.createElement("input",{type:"number",step:"any",min:"0",max:"1000000000",value:n??"",placeholder:a,onChange:o=>u(o.target.value===""?null:+o.target.value)}))}function We({name:t,station:n,members:u,plan:a,report:o,busy:p,run:r}){let k=Object.prototype.hasOwnProperty.call(a.nodes||{},t)&&a.nodes[t]||{wells:u||[],station:n},[x,f]=kt(k.curve?.join(", ")||""),[h,z]=kt(t||""),[b,j]=kt(k),[M,S]=kt(""),l=o.stations.filter(y=>y.name!==it),c=(y,A,J)=>e.createElement(Ee,{label:A,hint:J,v:b[y],on:W=>j({...b,[y]:W})}),d=o.wells.filter(y=>b.station?y.station===b.station:b.wells?.includes(y.name));function s(y=!1){let A=h.trim();if(!y&&(!A||A.length>80))return S("\u8BF7\u586B\u5199 1 \u81F3 80 \u5B57\u7684\u8282\u70B9\u540D\u79F0");if(!y&&A!==t&&Object.prototype.hasOwnProperty.call(a.nodes||{},A))return S("\u5DF2\u5B58\u5728\u540C\u540D\u8282\u70B9");if(!y&&!d.length)return S("\u8BF7\u9009\u53D6\u8282\u70B9\u6240\u5C5E\u4E95");let J=[];if(!y){try{J=xt(x)}catch(E){return S(E.message)}if(J.length&&(J.length!==lt(a)||J.some(E=>E<0)))return S("\u8BF7\u6309\u8BA1\u5212\u5929\u6570\u586B\u5199 "+lt(a)+" \u4E2A\u975E\u8D1F\u8282\u70B9\u4E0A\u9650")}let W={...a.nodes};t&&delete W[t],y||Object.defineProperty(W,A,{value:{...b,curve:J.length?J:null,wells:b.station?[]:b.wells},enumerable:!0,configurable:!0}),S(""),r({...a,nodes:W})}return e.createElement("form",{onSubmit:y=>{y.preventDefault(),s()}},e.createElement("div",{className:"sd-fields"},e.createElement("label",null,"\u8282\u70B9\u540D\u79F0",e.createElement("input",{required:!0,maxLength:"80",value:h,placeholder:"\u4F8B\u5982 \u897F\u533A\u6C47\u7BA1",onChange:y=>z(y.target.value)})),e.createElement("label",null,"\u8282\u70B9\u8303\u56F4",e.createElement("select",{value:b.station||"",onChange:y=>j({...b,station:y.target.value||null})},e.createElement("option",{value:""},"\u81EA\u9009\u4E95\u7EC4"),l.map(y=>e.createElement("option",{key:y.name,value:y.name},"\u968F ",y.name," \u8C03\u6574")))),e.createElement("div",{className:"sx-members"},e.createElement("b",null,d.length," \u53E3\u4E95"),e.createElement("small",null,b.station?"\u6309\u63A5\u7AD9\u5F52\u5C5E\u81EA\u52A8\u66F4\u65B0":"\u6309\u9009\u4E2D\u4E95\u7684\u65E5\u91CF\u5408\u8BA1"))),!b.station&&e.createElement(e.Fragment,null,e.createElement("div",{className:"sd-actions"},e.createElement("button",{type:"button",onClick:()=>j({...b,wells:o.wells.map(y=>y.name)})},"\u5168\u90E8\u4E95"),l.map(y=>e.createElement("button",{type:"button",key:y.name,onClick:()=>j({...b,wells:o.wells.filter(A=>A.station===y.name).map(A=>A.name)})},"\u9009\u53D6",y.name)),e.createElement("button",{type:"button",onClick:()=>j({...b,wells:[]})},"\u6E05\u7A7A")),e.createElement("div",{className:"sx-well-grid"},[...o.wells].sort(yt).map(y=>e.createElement("label",{key:y.name,className:"sd-check"},e.createElement("input",{type:"checkbox",checked:(b.wells||[]).includes(y.name),onChange:A=>j({...b,wells:A.target.checked?[...b.wells||[],y.name]:b.wells.filter(J=>J!==y.name)})}),y.name)))),e.createElement("h3",null,"\u6D41\u91CF\u8FB9\u754C \xB7 \u4E07\u65B9/\u65E5"),e.createElement("div",{className:"sd-fields"},c("min","\u65E5\u4E0B\u9650"),c("cap","\u65E5\u4E0A\u9650","\u586B 0 \u6A21\u62DF\u505C\u8FD0"),c("ramp","\u6BCF\u65E5\u6700\u5927\u589E\u91CF")),e.createElement("label",null,"\u9010\u65E5\u4E0A\u9650 \xB7 \u4E07\u65B9/\u65E5\uFF08\u53EF\u9009\uFF0C",lt(a)," \u5929\uFF09",e.createElement("textarea",{"aria-label":"\u8282\u70B9\u9010\u65E5\u4E0A\u9650",value:x,rows:2,placeholder:"\u6309\u987A\u5E8F\u8F93\u5165\u6BCF\u65E5\u503C\uFF0C\u9017\u53F7\u5206\u9694\u30020 \u8868\u793A\u5F53\u65E5\u68C0\u4FEE\uFF0C\u4E0E\u56FA\u5B9A\u4E0A\u9650\u53D6\u5C0F\u3002",onChange:y=>f(y.target.value)})),e.createElement("h3",null,"\u538B\u529B\u7B5B\u9009 \xB7 MPa"),e.createElement("div",{className:"sd-fields"},c("pressure","\u8282\u70B9\u57FA\u51C6\u538B\u529B","\u672A\u63D0\u4F9B"),c("pMin","\u538B\u529B\u4E0B\u9650"),c("pMax","\u538B\u529B\u4E0A\u9650")),a.mode==="inj"&&c("energy","\u538B\u7F29\u673A\u5355\u4F4D\u7535\u8017 \xB7 kWh/\u4E07\u65B9","\u7559\u7A7A\u6CBF\u7528\u4E95\u7EA7\u6570\u636E"),e.createElement("p",null,"\u53EF\u4E3A\u5E72\u7EBF\u3001\u96C6\u914D\u7AD9\u3001\u6C47\u7BA1\u6216\u538B\u7F29\u673A\u7EC4\u5EFA\u7ACB\u8282\u70B9\u3002\u540C\u4E00\u53E3\u4E95\u7ECF\u8FC7\u591A\u4E2A\u8282\u70B9\u65F6\uFF0C\u5404\u8282\u70B9\u5747\u987B\u6EE1\u8DB3\u81EA\u8EAB\u8FB9\u754C\u3002\u8BBE\u7F6E\u538B\u529B\u8303\u56F4\u540E\uFF0C\u57FA\u51C6\u538B\u529B\u7F3A\u5931\u6216\u8D8A\u754C\u5C06\u505C\u914D\u8BE5\u8282\u70B9\u3002\u538B\u529B\u503C\u6309\u8F93\u5165\u7B5B\u67E5\uFF0C\u4E0D\u8BA1\u7B97\u6CBF\u7A0B\u538B\u964D\u3002"),M&&e.createElement("div",{role:"alert"},M),e.createElement("footer",null,a.nodes?.[t]&&e.createElement("button",{type:"button",disabled:p,onClick:()=>s(!0)},"\u79FB\u9664\u672C\u8282\u70B9\u8FB9\u754C"),e.createElement("button",{className:"sd-primary",disabled:p},"\u5E94\u7528\u8282\u70B9\u5E76\u91CD\u7B97")))}function Ae({report:t,day:n,plan:u,edit:a,well:o,settings:p,economy:r,project:k}){let x=Object.entries(u.nodes||{});return e.createElement(e.Fragment,null,e.createElement("section",{className:"sd-panel"},e.createElement("div",{className:"sd-line"},e.createElement("h3",null,"\u4E95\u7AD9\u4E0E\u8282\u70B9\u8FB9\u754C\u3000",e.createElement("small",null,n.date,"\u3000\u4E07\u65B9/\u65E5")),e.createElement("div",{className:"sd-actions"},e.createElement("button",{onClick:p},"\u5168\u5E93\u8FB9\u754C"),k.network?.pipes?.some(f=>f.start==="\u96C6\u6CE8\u7AD9"||f.end==="\u96C6\u6CE8\u7AD9")&&e.createElement("button",{onClick:()=>a("\u96C6\u6CE8\u7AD9",null,t.wells.map(f=>f.name))},"\u96C6\u6CE8\u7AD9\u8FB9\u754C"),e.createElement("button",{onClick:r},"\u7ECF\u6D4E\u53C2\u6570"),e.createElement("button",{className:"sd-primary",onClick:()=>a("")},"\uFF0B \u6DFB\u52A0\u8282\u70B9"))),e.createElement("p",null,"\u6807\u51C6\u7AD9\u9650\u4F5C\u7528\u4E8E\u8BE5\u7AD9\u6240\u5C5E\u4E95\u3002\u53EF\u53E0\u52A0\u538B\u529B\u7B5B\u9009\u3001\u65E5\u4E0B\u9650\u3001\u589E\u91CF\u4E0A\u9650\u53CA\u8DE8\u7AD9\u5171\u4EAB\u8282\u70B9\u3002\u5404\u8282\u70B9\u7684\u6D41\u91CF\u53EF\u80FD\u5305\u542B\u76F8\u540C\u7684\u4E95\uFF0C\u4E0D\u53EF\u91CD\u590D\u76F8\u52A0\u3002"),e.createElement("div",{className:"sd-scroll"},e.createElement("table",null,e.createElement("thead",null,e.createElement("tr",null,["\u5BF9\u8C61","\u6210\u5458\u4E95","\u5F53\u65E5\u91CF","\u65E5\u4E0B\u9650","\u65E5\u4E0A\u9650","\u6700\u5927\u589E\u91CF","\u538B\u529B / MPa","\u72B6\u6001","\u64CD\u4F5C"].map(f=>e.createElement("th",{key:f},f)))),e.createElement("tbody",null,e.createElement("tr",null,e.createElement("td",null,"\u5168\u5E93\u5E72\u7EBF"),e.createElement("td",null,t.wells.length),e.createElement("td",null,g(n.flow,2)),e.createElement("td",null,"\u2014"),e.createElement("td",null,g(u.trunk)),e.createElement("td",null,"\u2014"),e.createElement("td",null,"\u2014"),e.createElement("td",null,u.trunk==null?"\u672A\u8BBE\u9650":n.flow>=u.trunk-1e-5?"\u89E6\u9650":"\u5DF2\u8BBE\u9650"),e.createElement("td",null,e.createElement("button",{onClick:p},"\u8BBE\u7F6E"))),n.stations.map((f,h)=>e.createElement("tr",{key:"s"+f.name},e.createElement("td",null,f.name),e.createElement("td",null,f.count),e.createElement("td",null,g(f.flow,2)),e.createElement("td",null,"\u2014"),e.createElement("td",null,g(t.stations[h].limit)),e.createElement("td",null,"\u2014"),e.createElement("td",null,"\u2014"),e.createElement("td",null,t.stations[h].manual?"\u6307\u5B9A\u7AD9\u9650":t.stations[h].limit==null?"\u672A\u8BBE\u9650":"\u5386\u53F2\u5CF0\u503C"),e.createElement("td",null,e.createElement("button",{onClick:()=>f.name===it?p():a(f.name,f.name)},"\u8BBE\u7F6E")))),x.map(([f,h])=>{let z=n.nodes?.find(b=>b.name===f);return e.createElement("tr",{key:"n"+f},e.createElement("td",null,f," \xB7 \u8282\u70B9"),e.createElement("td",null,z?.count),e.createElement("td",null,g(z?.flow,2)),e.createElement("td",null,g(h.min)),e.createElement("td",null,g(z?.limit??h.cap)),e.createElement("td",null,g(h.ramp)),e.createElement("td",null,g(h.pressure,2)),e.createElement("td",null,z?.reason||(z?.limit!=null&&z.flow>=z.limit-1e-5?"\u4E0A\u9650\u751F\u6548":h.min!=null&&z?.flow<=h.min+1e-5?"\u4E0B\u9650\u751F\u6548":"\u5DF2\u7EB3\u5165")),e.createElement("td",null,e.createElement("button",{onClick:()=>a(f)},"\u7F16\u8F91\u8282\u70B9")))}))))),e.createElement(an,{project:k,plan:u,report:t,edit:a}),e.createElement("section",{className:"sd-panel"},e.createElement("h3",null,"\u5355\u4E95\u8FB9\u754C\u8986\u76D6"),e.createElement("p",null,"\u5355\u4E95\u538B\u529B\u53D6\u57FA\u51C6\u65E5\u62A5\u6CB9\u538B\uFF0C\u5355\u4E95\u4E0A\u4E0B\u9650\u4E0E\u8282\u70B9\u3001\u96C6\u914D\u7AD9\u548C\u5E93\u7EA7\u7EA6\u675F\u5171\u540C\u751F\u6548\u3002"),e.createElement("div",{className:"sd-scroll"},e.createElement("table",null,e.createElement("thead",null,e.createElement("tr",null,["\u4E95\u53F7","\u6240\u5C5E\u7AD9","\u4E0A\u62A5\u6CB9\u538B","\u538B\u529B\u4E0B\u9650","\u538B\u529B\u4E0A\u9650","\u65E5\u4E0B\u9650","\u65E5\u4E0A\u9650","\u65E5\u589E\u91CF","\u72B6\u6001","\u64CD\u4F5C"].map(f=>e.createElement("th",{key:f},f)))),e.createElement("tbody",null,[...t.wells].sort(yt).map(f=>{let h=u.controls?.[f.name]||{};return e.createElement("tr",{key:f.name},e.createElement("td",null,f.name),e.createElement("td",null,f.station),e.createElement("td",null,g(f.oil,2)),e.createElement("td",null,g(h.pMin)),e.createElement("td",null,g(h.pMax)),e.createElement("td",null,g(h.min)),e.createElement("td",null,g(h.cap)),e.createElement("td",null,g(h.ramp)),e.createElement("td",null,f.reason||"\u53C2\u4E0E"),e.createElement("td",null,e.createElement("button",{onClick:()=>o(f.name)},"\u8C03\u6574")))}))))))}function an({project:t,report:n,plan:u,edit:a}){let o=t.network?.pipes;if(!o?.length)return null;let p=new Set(n.stations.map(k=>k.name)),r=k=>{let x=[k.start,k.end].map(j=>j.trim().replace(/(\d+)[#＃]集配站$/,"$1\u53F7\u96C6\u914D\u7AD9")),f=x.find(j=>p.has(j)),h=x.map(j=>j.replace(/(?:井井场|井场|井)$/,"").toUpperCase()),z=n.wells.find(j=>h.includes(j.name)),b=(k.code||"\u7BA1\u9053 "+k.row)+" \xB7 "+k.name;return u.nodes?.[b]?e.createElement("button",{onClick:()=>a(b)},"\u7F16\u8F91\u8282\u70B9"):f&&z?.station===f?e.createElement("button",{onClick:()=>a(b,null,[z.name])},"\u8BBE\u7F6E\u652F\u7EBF"):f&&x.includes("\u96C6\u6CE8\u7AD9")&&k.name.includes(Z[u.mode])?e.createElement("button",{onClick:()=>a(b,f)},"\u8BBE\u7F6E\u5E72\u7EBF"):e.createElement("button",{onClick:()=>a(b)},"\u624B\u9009\u6210\u5458\u4E95")};return e.createElement("section",{className:"sd-panel"},e.createElement("details",null,e.createElement("summary",null,"\u4ECE\u7BA1\u9053\u53F0\u8D26\u914D\u7F6E\u8282\u70B9 \xB7 ",o.length," \u6761"),e.createElement("p",null,"\u4E95\u573A\u652F\u7EBF\u6309\u4E95\u53F7\u548C\u5F52\u5C5E\u9884\u9009\uFF0C\u5E72\u7EBF\u6309\u5F53\u524D\u5DE5\u51B5\u4E0E\u7AD9\u540D\u9884\u9009\u3002\u5E76\u8054\u7BA1\u9053\u8BF7\u624B\u5DE5\u6307\u5B9A\u5B9E\u9645\u6210\u5458\u4E95\uFF0C\u907F\u514D\u628A\u5168\u7AD9\u6D41\u91CF\u5957\u7528\u5230\u6BCF\u6761\u7BA1\u7EBF\u3002\u8BBE\u8BA1\u538B\u529B\u4EC5\u4F9B\u6838\u5BF9\u3002"),e.createElement("div",{className:"sd-scroll"},e.createElement("table",null,e.createElement("thead",null,e.createElement("tr",null,["\u540D\u79F0","\u8D77\u70B9","\u7EC8\u70B9","\u957F\u5EA6 km","\u5916\u5F84 mm","\u8BBE\u8BA1\u538B\u529B MPa","\u8FB9\u754C"].map(k=>e.createElement("th",{key:k},k)))),e.createElement("tbody",null,o.map(k=>e.createElement("tr",{key:k.row},e.createElement("td",null,k.name),e.createElement("td",null,k.start),e.createElement("td",null,k.end),e.createElement("td",null,g(k.km,3)),e.createElement("td",null,g(k.diameter,2)),e.createElement("td",null,g(k.design,2)),e.createElement("td",null,r(k)))))))))}function De({project:t,plan:n,report:u,run:a,busy:o}){let p=n.mode==="out",r=p?"water":"energy",k=r+"Limit",x=t.network?.compressors||[],[f,h]=kt(n.controls),[z,b]=kt(n[k]),[j,M]=kt(""),[S,l]=kt("");function c(){try{let s={...f},y=new Set;for(let A of j.trim().split(/\r?\n/)){let[J,W,...E]=A.trim().split(/[\s,，]+/);if(E.length||!W||!Number.isFinite(+W)||+W<0||y.has(J)||!u.wells.some(H=>H.name===J))throw Error("\u8BF7\u68C0\u67E5\u4E95\u53F7\u3001\u7CFB\u6570\u53CA\u91CD\u590D\u9879 \xB7 "+A);y.add(J),s[J]={...s[J],[r]:+W,...p?{}:{energySource:"manual"}}}h(s),M(""),l("")}catch(s){l(s.message)}}let d=[...new Set(x.map(s=>s.nominalEnergy).filter(s=>s!=null))];return e.createElement("form",{onSubmit:s=>{if(s.preventDefault(),j.trim())return l("\u8BF7\u5148\u5E94\u7528\u6216\u6E05\u7A7A\u7C98\u8D34\u5185\u5BB9");a({...n,controls:f,[k]:z})}},e.createElement("h3",null,p?"\u4EE5\u6700\u5C11\u4EA7\u6C34\u91CF\u4E3A\u76EE\u6807":"\u4EE5\u6700\u4F4E\u538B\u7F29\u8017\u7535\u4E3A\u76EE\u6807"),e.createElement("p",null,p?"\u53D6\u8D77\u7B97\u65E5\u524D\u7A97\u53E3\u5185\u6C14\u91CF\u4E3A\u6B63\u4E14\u6C34\u91CF\u975E\u8D1F\u7684\u914D\u5BF9\u4E95\u65E5\uFF0C\u4EE5\u603B\u4EA7\u6C34\u91CF\u9664\u4EE5\u603B\u91C7\u6C14\u91CF\u3002\u6C34\u91CF\u7A7A\u767D\u4E0D\u8BA1\u5165\uFF0C\u96F6\u4EA7\u6C34\u4FDD\u7559\u3002":"\u53EF\u76F4\u63A5\u8F93\u5165\u5355\u4F4D\u7535\u8017\uFF0C\u4E5F\u53EF\u5728\u8282\u70B9\u8FB9\u754C\u6309\u4E95\u7EC4\u5206\u914D\u3002\u5355\u4E95\u8986\u76D6\u4F18\u5148\u3002\u540C\u4E00\u7CFB\u6570\u4F5C\u7528\u4E8E\u6240\u6709\u4E95\u65F6\uFF0C\u53EA\u80FD\u4F30\u7B97\u603B\u7535\u8017\uFF0C\u4E0D\u4F1A\u4EA7\u751F\u914D\u6CE8\u8282\u7535\u5DEE\u5F02\u3002"),!p&&x.length>0&&e.createElement("details",{open:!0},e.createElement("summary",null,"\u7BA1\u7F51\u4E2D\u7684\u6CE8\u6C14\u8BBE\u5907 \xB7 ",x.length," \u53F0"),e.createElement("div",{className:"sd-scroll sx-machines"},e.createElement("table",null,e.createElement("thead",null,e.createElement("tr",null,["\u4F4D\u53F7","\u4F4D\u7F6E","\u529F\u7387\u539F\u6587","\u6D41\u91CF\u539F\u6587","\u989D\u5B9A\u70B9 kWh/\u4E07\u65B9"].map(s=>e.createElement("th",{key:s},s)))),e.createElement("tbody",null,x.map((s,y)=>e.createElement("tr",{key:y},e.createElement("td",null,s.tag),e.createElement("td",null,s.site),e.createElement("td",null,s.power),e.createElement("td",null,s.flow),e.createElement("td",null,g(s.nominalEnergy,2))))))),e.createElement("p",null,"\u94ED\u724C\u53C2\u8003\u6309\u989D\u5B9A\u529F\u7387 \xD7 24 \u5C0F\u65F6 \xF7 \u989D\u5B9A\u65E5\u6C14\u91CF\u6298\u7B97\uFF0C\u672A\u6821\u9A8C\u5B9E\u9645\u8D1F\u8377\u3001\u6295\u8FD0\u72B6\u6001\u548C\u538B\u6BD4\u3002"),d.length===1&&e.createElement("button",{type:"button",onClick:()=>{let s={...f};for(let y of u.wells)s[y.name]?.energy==null&&y.energy==null&&(s[y.name]={...s[y.name],energy:d[0],energySource:"nameplate"});h(s)}},"\u7528\u94ED\u724C\u53C2\u8003\u503C ",g(d[0])," \u586B\u5165\u7F3A\u9879\u8FDB\u884C\u8BD5\u7B97")),!p&&Object.values(f).some(s=>s.energySource==="nameplate")&&e.createElement("button",{type:"button",onClick:()=>h(Object.fromEntries(Object.entries(f).map(([s,y])=>[s,y.energySource==="nameplate"?{...y,energy:null,energySource:null}:y])))},"\u6E05\u9664\u94ED\u724C\u53C2\u8003\u503C"),e.createElement(Ee,{label:p?"\u5168\u5E93\u65E5\u5904\u7406\u6C34\u91CF\u4E0A\u9650 \xB7 \u5428/\u65E5":"\u5168\u5E93\u65E5\u7528\u7535\u4E0A\u9650 \xB7 kWh/\u65E5",v:z,on:b}),e.createElement("details",null,e.createElement("summary",null,"\u4ECE\u8868\u683C\u7C98\u8D34\u5355\u4E95\u7CFB\u6570"),e.createElement("p",null,"\u6BCF\u884C\u6309\u4E95\u53F7\u3001\u7CFB\u6570\u6392\u5217\uFF0C\u4F7F\u7528\u9017\u53F7\u6216\u5236\u8868\u7B26\u5206\u9694\u3002"),e.createElement("textarea",{rows:3,"aria-label":"\u6279\u91CF\u7ECF\u6D4E\u7CFB\u6570",value:j,onChange:s=>M(s.target.value)}),e.createElement("button",{type:"button",disabled:!j.trim(),onClick:c},"\u586B\u5165\u4E0B\u8868")),e.createElement("div",{className:"sd-scroll sx-economic"},e.createElement("table",null,e.createElement("thead",null,e.createElement("tr",null,["\u4E95\u53F7","\u96C6\u914D\u7AD9",p?"\u6C34\u6837\u672C\u6570":"\u6570\u636E\u6765\u6E90","\u751F\u6548\u503C",p?"\u8986\u76D6\u6C34\u6C14\u6BD4 \xB7 \u5428/\u4E07\u65B9":"\u8986\u76D6\u7535\u8017 \xB7 kWh/\u4E07\u65B9"].map(s=>e.createElement("th",{key:s},s)))),e.createElement("tbody",null,[...u.wells].sort(yt).map(s=>e.createElement("tr",{key:s.name},e.createElement("td",null,s.name),e.createElement("td",null,s.station),e.createElement("td",null,p?s.waterSamples:f[s.name]?.energySource==="nameplate"?"\u94ED\u724C\u53C2\u8003":f[s.name]?.energy!=null?"\u5355\u4E95\u8F93\u5165":s.energy!=null?"\u8282\u70B9\u8F93\u5165":"\u7F3A\u6570\u636E"),e.createElement("td",null,g(s[r],5)),e.createElement("td",null,e.createElement("input",{type:"number",min:"0",step:"any","aria-label":s.name+(p?"\u6C34\u6C14\u6BD4":"\u5355\u4F4D\u7535\u8017"),placeholder:"\u6CBF\u7528\u4F30\u8BA1\u6216\u8282\u70B9",value:f[s.name]?.[r]??"",onChange:y=>h({...f,[s.name]:{...f[s.name],[r]:y.target.value===""?null:+y.target.value,...p?{}:{energySource:y.target.value===""?null:"manual"}}})}))))))),S&&e.createElement("div",{role:"alert"},S),e.createElement("footer",null,e.createElement("small",null,"\u4EC5\u5BF9\u5DF2\u77E5\u7CFB\u6570\u8BA1\u7B97\u8D44\u6E90\u6D88\u8017\u3002"),e.createElement("button",{className:"sd-primary",disabled:o},"\u5E94\u7528\u53C2\u6570\u5E76\u91CD\u7B97")))}var i=window.QwenPaw.host.React,{useState:ut}=i;function Ht(t,n,u=!1){let a=t.modes[n];return{mode:n,replay:u,scenario:"normal",peakDays:7,nodes:{},start:u?a.replay:a.next,targets:Array(u?a.days:7).fill(Math.round(a.rate||0)),percentile:90,window:730,activeOnly:!u,strict:!1,margin:5,stations:{},controls:{},empirical:!0}}function dt({text:t,value:n,set:u,hint:a="\u672A\u8BBE",max:o=1e9,min:p=0}){return i.createElement("label",null,t,i.createElement("input",{type:"number",min:p,max:o,step:"any",placeholder:a,value:n??"",onChange:r=>u(r.target.value===""?null:Number(r.target.value))}))}function Yt({text:t,value:n,set:u}){return i.createElement("label",{className:"sd-check"},i.createElement("input",{type:"checkbox",checked:!!n,onChange:a=>u(a.target.checked)}),t)}function oe({submit:t,busy:n}){let[u,a]=ut([]),[o,p]=ut(!1);return i.createElement("div",{className:"sf-import"},i.createElement("h3",null,"\u5EFA\u7ACB\u5355\u5E93\u5DE5\u7A0B"),i.createElement("p",null,"\u9009\u62E9\u4E00\u4EFD\u6216\u4E24\u4EFD Excel 97\u20132003 \u6CE8\u91C7\u65E5\u62A5\uFF0C\u6216\u6253\u5F00\u5DF2\u5BFC\u51FA\u7684\u5355\u5E93\u5DE5\u7A0B JSON\u3002\u5DE5\u7A0B\u4EC5\u4FDD\u5B58\u5728\u5F53\u524D\u5DE5\u4F5C\u533A\uFF0C\u6BCF\u6B21\u5BFC\u5165\u5EFA\u7ACB\u72EC\u7ACB\u7248\u672C\u3002"),i.createElement("input",{"aria-label":"\u5BFC\u5165\u65E5\u62A5\u6216\u5355\u5E93\u5DE5\u7A0B",type:"file",multiple:!0,accept:".xls,.json",onChange:r=>a(Array.from(r.target.files))}),i.createElement(Yt,{text:"\u8BFB\u53D6\u540C\u5DE5\u4F5C\u533A\u7684\u5730\u9762\u7BA1\u7F51\u548C\u540C\u5E93\u7AD9\u5916\u7BA1\u9053\u53F0\u8D26",value:o,set:p}),i.createElement("p",null,"\u65E5\u62A5\u9700\u6709\u50A8\u6C14\u5E93\u3001\u4E95\u53F7\u3001\u65E5\u671F\u3001\u65E5\u91C7\u6C14\u91CF(\u4E07\u65B9)\u6216\u65E5\u6CE8\u6C14\u91CF(\u4E07\u65B9)\u3002\u65E0\u7BA1\u7F51\u65F6\u53EF\u72EC\u7ACB\u914D\u91CF\u3002\u5BFC\u5165\u5DE5\u7A0B JSON \u9ED8\u8BA4\u6CBF\u7528\u5176\u7BA1\u7F51\u5FEB\u7167\uFF0C\u52FE\u9009\u540E\u5C06\u91CD\u65B0\u5339\u914D\u3002"),i.createElement("button",{className:"sd-primary",disabled:n||!u.length,onClick:()=>{let r=new FormData;u.forEach(k=>r.append("files",k)),r.append("network",String(o)),t(r)}},n?"\u6821\u9A8C\u4E95\u65E5\u4E0E\u7BA1\u7F51\u4E2D\u2026":"\u5BFC\u5165\u5E76\u8BA1\u7B97"))}function Fe({plan:t,project:n,r:u,run:a,busy:o}){let[p,r]=ut(t),[k,x]=ut(t.targets.join(", ")),[f,h]=ut(""),z=(l,c)=>r(d=>({...d,[l]:c})),b=[...new Set([...(u?.stations||[]).map(l=>l.name),...Object.keys(p.stations)])],j=(l,c,d,s,y)=>i.createElement(dt,{text:l,value:p[c],set:A=>z(c,A),hint:d,max:s,min:y}),M=n.modes[p.mode];function S(l){l.preventDefault();try{let c=p.replay||p.scenario==="peak"?p.targets:xt(k);if(!c.length||c.length>31||c.some(d=>d<0))throw Error("\u8BF7\u586B\u5199 1 \u81F3 31 \u4E2A\u975E\u8D1F\u65E5\u76EE\u6807");h(""),a({...p,targets:c})}catch(c){h(c.message)}}return i.createElement("form",{onSubmit:S},i.createElement("div",{className:"sd-line"},i.createElement("h3",null,Z[p.mode],"\u65B9\u5411\u3000\xB7\u3000",M.start," \u81F3 ",M.end),p.scenario!=="peak"&&i.createElement("div",{className:"sd-toggle"},["\u65E5\u8BA1\u5212","\u5386\u53F2\u56DE\u653E"].map((l,c)=>i.createElement("button",{type:"button",key:l,"aria-pressed":p.replay===!!c,onClick:()=>{let d=Ht(n,p.mode,!!c);r({...p,replay:d.replay,targets:d.targets,start:d.start,activeOnly:d.activeOnly}),x(d.targets.join(", "))}},l)))),i.createElement("div",{className:"sd-fields"},i.createElement("label",null,"\u8D77\u7B97\u65E5\u671F",i.createElement("input",{type:"date",required:!0,value:p.start,onChange:l=>z("start",l.target.value)})),j("\u53D6\u6837\u7A97\u53E3 \xB7 \u5929","window","7 \u2013 3650",3650,7),i.createElement("label",null,"\u6EE1\u65F6\u6B63\u91CF\u5206\u4F4D\u6570",i.createElement("select",{value:p.percentile,onChange:l=>z("percentile",+l.target.value)},[50,75,90,95].map(l=>i.createElement("option",{value:l,key:l},"P",l))))),p.scenario==="peak"?i.createElement("p",null,"\u8FDE\u7EED ",lt(p)," ","\u5929\u72EC\u7ACB\u6C42\u89E3\u6700\u5927\u6052\u5B9A\u5E73\u53F0\u548C\u6700\u5927\u7D2F\u8BA1\u91CF\uFF0C\u5FFD\u7565\u539F\u9010\u65E5\u4EFB\u52A1\u3002\u53EF\u5728\u4E0B\u65B9\u7ED9\u5B9A\u53EF\u91C7\u5DE5\u4F5C\u6C14\u91CF\u6216\u53EF\u6CE8\u7A7A\u95F4\u9650\u5236\u3002"):p.replay?i.createElement(i.Fragment,null,i.createElement(dt,{text:"\u56DE\u653E\u5929\u6570",min:1,max:31,value:p.targets.length,set:l=>z("targets",Array(Math.max(1,Math.min(31,Math.floor(l||1)))).fill(0))}),i.createElement("p",null,"\u53D6\u5B9E\u62A5\u5168\u5E93\u5408\u8BA1\u4F5C\u4E3A\u5DF2\u77E5\u4EFB\u52A1\uFF0C\u9010\u4E95\u89C2\u6D4B\u53EA\u4F5C\u5BF9\u7167\u3002\u9ED8\u8BA4\u5141\u8BB8\u5386\u53F2\u4E95\u53C2\u4E0E\u4EE5\u8986\u76D6\u8DE8\u5B63\u542F\u505C\u3002\u5916\u90E8\u66F2\u7EBF\u548C\u4EBA\u5DE5\u8BBE\u9650\u5E94\u4EC5\u4F7F\u7528\u8D77\u7B97\u524D\u5DF2\u77E5\u4FE1\u606F\u3002")):i.createElement(i.Fragment,null,i.createElement("label",null,"\u9010\u65E5",Z[p.mode],"\u76EE\u6807 \xB7 \u4E07\u65B9/\u65E5\uFF081 \u81F3 31 \u5929\uFF09",i.createElement("textarea",{rows:2,value:k,onChange:l=>x(l.target.value)})),i.createElement("div",{className:"sd-actions sf-presets"},[["\u5E73\u7A33 7 \u5929",[1,1,1,1,1,1,1]],["\u9636\u68AF\u589E\u91CF",[.8,.9,1,1.05,1.1,1.15,1.2]],["\u77ED\u65F6\u9AD8\u5CF0",[.9,1,1.15,1.25,1.15,1,.9]]].map(([l,c])=>i.createElement("button",{key:l,type:"button",onClick:()=>x(c.map(d=>Math.round((M.rate||0)*d)).join(", "))},l)),i.createElement("small",null,"\u6309\u6700\u8FD1\u6B63\u91CF\u65E5\u751F\u6210"))),i.createElement("h3",null,"\u4E95\u5E93\u8FB9\u754C"),i.createElement("div",{className:"sd-fields"},j("\u4E95\u80FD\u529B\u9884\u7559 \xB7 %","margin","0 \u2013 100",100),j("\u5E72\u7EBF\u9650\u91CF \xB7 \u4E07\u65B9/\u65E5","trunk"),j("\u5468\u671F\u53EF\u7528\u6C14\u91CF / \u7A7A\u95F4 \xB7 \u4E07\u65B9","budget"),j("\u5355\u4E95\u65E5\u589E\u91CF\u4E0A\u9650 \xB7 \u4E07\u65B9/\u65E5","ramp"),j("\u57FA\u51C6\u6CB9\u538B\u4E0B\u9650 \xB7 MPa","pMin"),j("\u57FA\u51C6\u6CB9\u538B\u4E0A\u9650 \xB7 MPa","pMax"),p.mode==="out"?j("\u65E5\u5904\u7406\u6C34\u91CF\u4E0A\u9650 \xB7 \u5428/\u65E5","waterLimit"):j("\u65E5\u7528\u7535\u4E0A\u9650 \xB7 kWh/\u65E5","energyLimit")),i.createElement("div",{className:"sf-checks"},i.createElement(Yt,{text:"\u4EC5\u6CBF\u7528\u57FA\u51C6\u65E5\u6B63\u91CF\u4E95\uFF08\u4EBA\u5DE5\u542F\u7528\u9664\u5916\uFF09",value:p.activeOnly,set:l=>z("activeOnly",l)}),i.createElement(Yt,{text:"\u4EC5\u5141\u8BB8\u5DF2\u786E\u5B9A\u63A5\u7AD9\u7684\u4E95",value:p.strict,set:l=>z("strict",l)}),i.createElement(Yt,{text:"\u6309\u7A97\u53E3\u5185\u5404\u7AD9\u5386\u53F2\u65E5\u5CF0\u503C\u9650\u91CF",value:p.empirical,set:l=>z("empirical",l)})),i.createElement("p",null,"\u672A\u586B\u538B\u529B\u65F6\u4E0D\u7B5B\u9009\u3002\u586B\u5199\u540E\u57FA\u51C6\u6CB9\u538B\u7F3A\u5931\u6216\u8D85\u754C\u7684\u4E95\u5747\u9000\u51FA\u3002\u53EF\u7528\u6C14\u91CF\u7531\u4F7F\u7528\u8005\u6838\u5B9A\uFF0C\u7559\u7A7A\u4E0D\u6821\u9A8C\u5E93\u5B58\uFF1B\u65E5\u589E\u91CF\u7EA6\u675F\u5141\u8BB8\u7ACB\u5373\u51CF\u4EA7\u548C\u505C\u4E95\u3002"),i.createElement("h3",null,"\u7AD9\u9650\u8986\u76D6 \xB7 \u4E07\u65B9/\u65E5"),i.createElement("div",{className:"sd-fields"},b.map(l=>i.createElement(dt,{key:l,text:l,value:p.stations[l],hint:p.empirical?"\u9ED8\u8BA4 "+g(u?.stations.find(c=>c.name===l)?.observed):"\u4E0D\u8BBE\u9650",set:c=>{let d={...p.stations};c==null?delete d[l]:d[l]=c,z("stations",d)}}))),i.createElement("p",null,"\u586B 0 \u6A21\u62DF\u6574\u7AD9\u505C\u8FD0\uFF0C\u7559\u7A7A\u4F7F\u7528\u4E0A\u65B9\u53E3\u5F84\u3002\u5386\u53F2\u5CF0\u503C\u7531\u672C\u6B21\u5206\u7EC4\u91CD\u65B0\u6C47\u603B\uFF0C\u4E0D\u80FD\u4EE3\u66FF\u6838\u5B9A\u7AD9\u9650\u3002"),f&&i.createElement("div",{role:"alert"},f),i.createElement("footer",null,i.createElement("button",{type:"button",onClick:()=>{let l=Ht(n,p.mode);r(l),x(l.targets.join(", "))}},"\u6062\u590D\u9ED8\u8BA4\u53C2\u6570"),i.createElement("button",{className:"sd-primary",disabled:o},"\u5E94\u7528\u5E76\u91CD\u7B97")))}function Je({name:t,plan:n,r:u,project:a,run:o,busy:p}){let r=a.network?.points[t],k=u.wells.find(l=>l.name===t),[x,f]=ut(n.controls[t]||{}),[h,z]=ut(x.curve?.join(", ")||""),[b,j]=ut(""),M=(l,c)=>f(d=>({...d,[l]:c}));function S(l){l.preventDefault();try{let c=xt(h);if(c.length&&(c.length!==lt(n)||c.some(s=>s<0)))throw Error("\u66F2\u7EBF\u9700\u586B "+lt(n)+" \u4E2A\u975E\u8D1F\u65E5\u80FD\u529B\u503C");let d={...n.controls,[t]:{...x,curve:c.length?c:null}};j(""),o({...n,controls:d})}catch(c){j(c.message)}}return i.createElement("form",{onSubmit:S},i.createElement("p",null,Z[n.mode]," \xB7 \u5386\u53F2 P",n.percentile," \u4F30\u8BA1"," ",g(k.estimate,2)," \u4E07\u65B9/\u65E5 \xB7 ",k.samples," \u4E2A\u6837\u672C\u3000",k.reason),i.createElement("div",{className:"sd-fields"},i.createElement("label",null,"\u53C2\u914D\u72B6\u6001",i.createElement("select",{value:x.status||"auto",onChange:l=>M("status",l.target.value)},i.createElement("option",{value:"auto"},"\u81EA\u52A8"),i.createElement("option",{value:"off"},"\u624B\u52A8\u505C\u4E95"),i.createElement("option",{value:"on"},"\u5141\u8BB8\u53C2\u914D"))),i.createElement("label",null,"\u63A5\u7AD9\u5F52\u5C5E",i.createElement("select",{value:x.station||"",onChange:l=>M("station",l.target.value||null)},i.createElement("option",{value:""},"\u539F\u59CB \xB7 ",r?.station||it),[...new Set([...u.stations.map(l=>l.name),it])].map(l=>i.createElement("option",{key:l},l)))),i.createElement(dt,{text:"\u4E95\u4E0A\u9650 \xB7 \u4E07\u65B9/\u65E5",value:x.cap,set:l=>M("cap",l)}),i.createElement(dt,{text:"\u53D8\u52A8\u6210\u672C \xB7 \u5143/\u4E07\u65B9",value:x.cost,set:l=>M("cost",l)}),i.createElement(dt,{text:"\u4E95\u4E0B\u9650 \xB7 \u4E07\u65B9/\u65E5",value:x.min,set:l=>M("min",l)}),i.createElement(dt,{text:"\u65E5\u589E\u91CF\u4E0A\u9650 \xB7 \u4E07\u65B9/\u65E5",value:x.ramp,set:l=>M("ramp",l)}),i.createElement(dt,{text:"\u672C\u4E95\u6CB9\u538B\u4E0B\u9650 \xB7 MPa",value:x.pMin,set:l=>M("pMin",l)}),i.createElement(dt,{text:"\u672C\u4E95\u6CB9\u538B\u4E0A\u9650 \xB7 MPa",value:x.pMax,set:l=>M("pMax",l)}),n.mode==="out"?i.createElement(dt,{text:"\u6C34\u6C14\u6BD4 \xB7 \u5428/\u4E07\u65B9",hint:"\u5386\u53F2 "+g(k.waterRate,5),value:x.water,set:l=>M("water",l)}):i.createElement(dt,{text:"\u5355\u4F4D\u7535\u8017 \xB7 kWh/\u4E07\u65B9",value:x.energy,set:l=>f({...x,energy:l,energySource:l==null?null:"manual"})})),i.createElement("label",null,"\u6570\u6A21\u3001\u8282\u70B9\u5206\u6790\u6216 AI \u8F93\u51FA\u7684\u65E5\u80FD\u529B \xB7 \u4E07\u65B9/\u65E5",i.createElement("textarea",{placeholder:"\u53EF\u9009\uFF0C\u6309\u65E5\u9017\u53F7\u5206\u9694",rows:2,value:h,onChange:l=>z(l.target.value)})),i.createElement("p",null,"\u5916\u90E8\u66F2\u7EBF\u66FF\u4EE3\u5386\u53F2\u5206\u4F4D\u6570\u3002\u4EBA\u5DE5\u4E95\u4E0A\u9650\u4E0E\u9884\u6D4B\u53D6\u5C0F\uFF0C\u65E0\u9884\u6D4B\u53EF\u5355\u72EC\u8BBE\u9650\uFF0C\u6700\u540E\u7EDF\u4E00\u6263\u51CF\u9884\u7559\u3002\u5141\u8BB8\u53C2\u914D\u4ECD\u9700\u6EE1\u8DB3\u538B\u529B\u4E0E\u7AD9\u9650\u3002"),i.createElement("p",null,r?.tags?.join("\u3000")," ",r?.hints?.join("\u3000")),b&&i.createElement("div",{role:"alert"},b),i.createElement("footer",null,i.createElement("button",{type:"button",onClick:()=>{f({}),z("")}},"\u6E05\u7A7A\u672C\u4E95\u8986\u76D6"),i.createElement("button",{className:"sd-primary",disabled:p},"\u5E94\u7528\u5E76\u91CD\u7B97")))}function Ie({report:t,solution:n,setPolicy:u,day:a,plan:o,run:p,busy:r,setDay:k}){let[x,f]=ut(""),[h,z]=ut(""),b=t.wells.filter(d=>d.limits.some(s=>s>0)),j=o.scenario==="peak",[M,S,l]=Qt(o);function c(){try{let d={...o.controls},s=new Set;for(let y of x.trim().split(/\r?\n/)){let[A,J,...W]=y.trim().split(/[\s,，]+/);if(W.length||!J||!Number.isFinite(+J)||+J<0||s.has(A)||!t.wells.some(E=>E.name===A))throw Error("\u4E95\u53F7\u3001\u5355\u4EF7\u6216\u91CD\u590D\u9879\u6709\u8BEF \xB7 "+y);s.add(A),d[A]={...d[A],cost:+J}}z(""),p({...o,controls:d})}catch(d){z(d.message)}}return i.createElement(i.Fragment,null,i.createElement("section",{className:"sd-panel"},i.createElement("h3",null,j?"\u6301\u7EED\u51B2\u5CF0\u4E0E\u7A97\u53E3\u603B\u91CF":"\u5168\u5468\u671F\u4F18\u5316\u4E0E\u9010\u65E5\u6BD4\u4F8B\u57FA\u51C6"),i.createElement("p",null,j?"\u6052\u5B9A\u5E73\u53F0\u8981\u6C42\u7A97\u53E3\u5185\u6BCF\u5929\u8FBE\u5230\u540C\u4E00\u6C14\u91CF\uFF0C\u6700\u5927\u7D2F\u8BA1\u5141\u8BB8\u9010\u65E5\u53D8\u5316\u3002\u5F53\u524D\u7A97\u53E3\u5185\u6CA1\u6709\u7ED9\u5B9A\u65E5\u76EE\u6807\u3002":"\u7EBF\u6027\u89C4\u5212\u5148\u6700\u5927\u5316\u5468\u671F\u6EE1\u8DB3\u91CF\uFF0C\u518D\u4FA7\u91CD\u5747\u8861\u4E95\u8D1F\u8F7D\u3001\u51CF\u5C11\u8C03\u91CF\u3001\u8D39\u7528\u6216\u8D44\u6E90\u6D88\u8017\u3002\u7F3A\u62A5\u4E95\u7684\u521D\u59CB\u53C2\u8003\u91CF\u6309\u96F6\u5904\u7406\u3002\u7ECF\u6D4E\u7B56\u7565\u4EC5\u6BD4\u8F83\u7CFB\u6570\u5DF2\u77E5\u7684\u4E95\uFF0C\u8BF7\u540C\u65F6\u6838\u5BF9\u4F9B\u9700\u7F3A\u53E3\u3002"),i.createElement("div",{className:"sd-scroll"},i.createElement("table",null,i.createElement("thead",null,i.createElement("tr",null,["\u7B56\u7565","\u7D2F\u8BA1 \xB7 \u4E07\u65B9",j?"\u6700\u4F4E\u65E5\u91CF \xB7 \u4E07\u65B9":"\u603B\u7F3A\u53E3 \xB7 \u4E07\u65B9",M+" \xB7 "+S,"\u6700\u9AD8\u5229\u7528\u7387","\u8C03\u91CF\u5408\u8BA1 \xB7 \u4E07\u65B9","\u53D8\u52A8\u6210\u672C \xB7 \u5143","\u56DE\u653E\u4E95\u65E5 MAE",""].map(d=>i.createElement("th",{key:d},d)))),i.createElement("tbody",null,t.results.map(d=>i.createElement("tr",{key:d.id,className:d.id===n.id?"sd-active":""},i.createElement("td",null,ft[d.id]),i.createElement("td",null,g(d.total,2)),i.createElement("td",null,g(j?d.floorRate:d.gap,2)),i.createElement("td",null,g(d[l],2)),i.createElement("td",null,K(d.peak)),i.createElement("td",null,g(d.change,2)),i.createElement("td",null,g(d.cost,2)),i.createElement("td",null,g(d.mae,2)),i.createElement("td",null,i.createElement("button",{onClick:()=>u(d.id)},"\u67E5\u770B\u7B56\u7565"))))))),!j&&i.createElement("details",null,i.createElement("summary",null,"\u53D8\u52A8\u6210\u672C\u5DF2\u586B ",b.filter(d=>d.price!=null).length," /"," ",b.length," \u4E95\u3000\xB7\u3000\u6279\u91CF\u586B\u5199"),i.createElement("p",null,"\u6BCF\u884C\u4E00\u53E3\u4E95\uFF0C\u4E95\u53F7\u548C\u5355\u4EF7\uFF08\u5143/\u4E07\u65B9\uFF09\u7528\u9017\u53F7\u6216\u5236\u8868\u7B26\u5206\u9694\u3002\u53C2\u914D\u4E95\u6210\u672C\u9F50\u5168\u624D\u8BA1\u7B97\u7ECF\u6D4E\u7B56\u7565\u3002"),i.createElement("button",{onClick:()=>f([...b].sort(yt).map(d=>[d.name,d.price??""].join(",")).join(`
`))},"\u751F\u6210\u4E95\u53F7\u5217\u8868"),i.createElement("textarea",{"aria-label":"\u6279\u91CF\u4E95\u4EF7",value:x,rows:6,onChange:d=>f(d.target.value)}),h&&i.createElement("div",{role:"alert"},h),i.createElement("button",{disabled:r||!x,onClick:c},"\u66F4\u65B0\u6210\u672C\u5E76\u91CD\u7B97"))),i.createElement("section",{className:"sd-panel"},i.createElement("h3",null,"\u5355\u7AD9\u505C\u8FD0\u7B5B\u67E5\u3000",i.createElement("small",null,a.date," \xB7 \u4E07\u65B9/\u65E5")),i.createElement("p",null,"\u4EC5\u6309\u5F53\u65E5\u4E95\u7AD9\u548C\u5E72\u7EBF\u9759\u6001\u4E0A\u9650\u6D4B\u7B97\uFF0C\u672A\u8BA1\u5468\u671F\u6C14\u91CF\u548C\u589E\u91CF\u9650\u5236\u3002\u5F85\u6838\u4E95\u4ECD\u6309\u5F53\u524D\u53E3\u5F84\u5904\u7406\u3002\u70B9\u51FB\u505C\u7AD9\u5C06\u7AD9\u9650\u8BBE\u4E3A\u96F6\uFF0C\u91CD\u65B0\u6C42\u89E3\u5168\u5468\u671F\u3002"),i.createElement("div",{className:"sd-actions"},a.outages.map(d=>i.createElement("button",{key:d.name,disabled:r||o.stations[d.name]===0,onClick:()=>p({...o,stations:{...o.stations,[d.name]:0}})},"\u505C\u7528",d.name,"\u3000\u9884\u8BA1\u7F3A\u53E3 ",g(d.gap))),!a.outages.length&&i.createElement("small",null,"\u6CA1\u6709\u5DF2\u5339\u914D\u7684\u7AD9\u70B9"))),i.createElement("section",{className:"sd-panel"},i.createElement("h3",null,"\u9010\u65E5\u8BA1\u5212 \xB7 \u4E07\u65B9/\u65E5"),i.createElement("p",null,"\u6309\u7AD9\u5806\u53E0\u663E\u793A\u8BA1\u5212\u91CF\uFF0C\u659C\u7EB9\u8868\u793A\u5F53\u65E5\u7F3A\u53E3\u3002\u9009\u62E9\u65E5\u671F\u53EF\u67E5\u770B\u5206\u4E95\u7ED3\u679C\u3002"),i.createElement("div",{className:"sf-columns"},n.days.map((d,s)=>{let y=Math.max(1,...n.days.map(A=>A.target));return i.createElement("button",{key:d.date,"aria-label":"\u67E5\u770B "+d.date,"aria-pressed":d===a,title:d.date+"\u3000\u76EE\u6807 "+g(d.target)+"\u3000\u7F3A\u53E3 "+g(d.gap),onClick:()=>k(s)},i.createElement("span",{className:"sf-stack"},d.stations.map((A,J)=>i.createElement("i",{key:A.name,style:{height:K(A.flow/y),background:A.name===it?"#c08afb":["#149b91","#6697ed","#e3a73f"][J%3]}})),i.createElement("i",{style:{height:K(d.gap/y)},className:"sf-hatch"})),i.createElement("small",null,n.days.length>14?d.date.slice(-2):d.date.slice(5)))})),i.createElement("div",{className:"sd-scroll"},i.createElement("table",null,i.createElement("thead",null,i.createElement("tr",null,["\u65E5\u671F",j?"\u6700\u4F4E\u65E5\u91CF":"\u76EE\u6807","\u8BA1\u5212",j?"\u504F\u79BB\u6700\u4F4E\u65E5\u91CF":"\u7F3A\u53E3","\u9759\u6001\u4E0A\u9650",...a.stations.map(d=>d.name),M+" \xB7 "+S,"\u671F\u672B\u53EF\u7528\u91CF \xB7 \u4E07\u65B9","\u7EA6\u675F\u89E6\u53D1\u9879"].map(d=>i.createElement("th",{key:d},d)))),i.createElement("tbody",null,n.days.map((d,s)=>i.createElement("tr",{key:d.date,className:d.date===a.date?"sd-active":""},i.createElement("td",null,i.createElement("button",{className:"sd-link",onClick:()=>k(s)},d.date)),i.createElement("td",null,g(j?n.floorRate:d.target)),i.createElement("td",null,g(d.flow)),i.createElement("td",null,g(j?d.flow-n.floorRate:d.gap)),i.createElement("td",null,g(d.staticCapacity)),d.stations.map(y=>i.createElement("td",{key:y.name},g(y.flow))),i.createElement("td",null,g(d[l],2)),i.createElement("td",null,g(d.remaining,2)),i.createElement("td",null,d.binding?.join("\u3001")||"\u2014"))))))))}function Be({project:t,plan:n,report:u}){let a=t.modes[n.mode],o=t.network,p=u.wells.filter(r=>r.station===it);return i.createElement(i.Fragment,null,i.createElement("section",{className:"sd-panel"},i.createElement("h3",null,Z[n.mode],"\u5386\u53F2 \xB7 \u4E0A\u62A5\u6C14\u91CF\u5408\u8BA1"),i.createElement(ne,{items:a.daily}),i.createElement("p",null,"\u7A7A\u767D\u6C14\u91CF\u4E0D\u8865\u96F6\u3002\u6B63\u5DE5\u65F6\u7F3A\u91CF\u3001\u8D1F\u91CF\u65E5\u671F\u4E0D\u53C2\u4E0E\u5168\u5E93\u56DE\u653E\uFF0C\u56FE\u4E2D\u95F4\u65AD\u8868\u793A\u6CA1\u6709\u53EF\u7528\u5408\u8BA1\u3002\u5355\u4E95\u4F30\u8BA1\u4EC5\u53D6\u8D77\u7B97\u524D\u7A97\u53E3\u5185",a.hours?" 24 \u5C0F\u65F6":"","\u6B63\u91CF\u6837\u672C\uFF1B\u6570\u503C\u662F\u7ECF\u9A8C\u8C03\u5EA6\u8FB9\u754C\uFF0C\u4E0D\u80FD\u636E\u6B64\u8BA4\u5B9A\u5B9E\u9645\u4EA7\u80FD\u3002"),Object.values(t.modes).map(r=>i.createElement("details",{key:r.digest,open:r===a},i.createElement("summary",null,r.file,"\u3000\xB7\u3000",g(r.count)," \u6761\u3000",r.start," \u81F3 ",r.end),i.createElement("p",null,r.wells," \u4E95\u3000\u6C14\u91CF\u7559\u7A7A ",g(r.missing)," \u6761\u3000\u5F02\u5E38\u5DE5\u65F6 ",r.oddHours," ","\u6761\u3000\u5168\u5E93\u5408\u8BA1\u4E0D\u53EF\u7528 ",r.invalid," \u65E5\u3000\u65E0\u6B63\u91CF\u4E95"," ",r.noFlow.join("\u3001")||"\u65E0",r.waterAvailable&&i.createElement(i.Fragment,null,i.createElement("br",null),"\u6B63\u6C14\u91CF\u914D\u5BF9\u6C34\u91CF ",g(r.waterSamples)," \u6761\uFF0C\u5176\u4E2D\u96F6\u4EA7\u6C34"," ",g(r.waterZero)," \u6761\uFF0C\u7F3A\u6C34\u91CF ",g(r.waterMissing)," \u6761\u3002"),i.createElement("br",null),r.tail&&r.tail+" \u4EC5 "+r.tailRows+" \u6761\uFF0C\u8FBE\u5230 .xls \u884C\u6570\u4E0A\u9650\u4E14\u4E95\u6570\u4E0B\u964D\uFF0C\u5254\u9664\u6574\u65E5\u3002",i.createElement("br",null),r.sheet," \xB7 SHA-256\u3000",r.digest)))),i.createElement("section",{className:"sd-panel"},i.createElement("h3",null,"\u7BA1\u7F51\u5339\u914D\u4E0E\u8BC1\u636E"),i.createElement("p",null,o?o.name+" \xB7 "+o.revision:"\u6CA1\u6709\u5173\u8054\u7BA1\u7F51",i.createElement("br",null),"\u4E95\u4F4D\u5339\u914D ",u.wells.filter(r=>o?.points[r.name]).length," / ",u.wells.length,"\u3000\u63A5\u7AD9\u5F85\u6838 ",p.length," \u53E3",p.map(r=>r.name).join("\u3001")),i.createElement("p",null,"\u6309\u6CE8\u91C7\u7BA1\u9053\u540D\u79F0\u4E0E\u540C\u5E93\u53F0\u8D26\u8D77\u7EC8\u70B9\u5339\u914D\uFF0C\u653E\u7A7A\u7EBF\u4EC5\u4F9B\u53C2\u8003\u3002\u4F4D\u7F6E\u6765\u81EA\u573A\u666F\u5750\u6807\uFF0C\u7070\u7EBF\u5C55\u793A\u957F\u6784\u4EF6\u6295\u5F71\uFF0C\u5F69\u8272\u8FDE\u7EBF\u4EC5\u8868\u793A\u5F52\u5C5E\u3002\u8BBE\u8BA1\u538B\u529B\u4E0D\u4F5C\u8FD0\u884C\u9650\u503C\u3002\u70B9\u51FB\u5206\u4E95\u7EA6\u675F\u53EF\u4EE5\u4EBA\u5DE5\u6539\u7AD9\u3002"),!!o?.ledger&&i.createElement(i.Fragment,null,i.createElement("small",null,o.ledger," \xB7 ",o.pipes.length," \u6761\u7BA1\u9053"),i.createElement("div",{className:"sd-scroll"},i.createElement("table",null,i.createElement("thead",null,i.createElement("tr",null,["\u53F0\u8D26\u884C","\u7BA1\u9053\u540D\u79F0","\u8D77\u70B9","\u7EC8\u70B9","\u957F\u5EA6 km","\u5916\u5F84 mm","\u8BBE\u8BA1\u538B\u529B MPa"].map(r=>i.createElement("th",{key:r},r)))),i.createElement("tbody",null,o.pipes.map(r=>i.createElement("tr",{key:r.row},i.createElement("td",null,r.row),i.createElement("td",null,r.name),i.createElement("td",null,r.start),i.createElement("td",null,r.end),i.createElement("td",null,g(r.km,3)),i.createElement("td",null,g(r.diameter,2)),i.createElement("td",null,g(r.design,2))))))))))}var Qe=`.sf-app main {
  gap: 12px;
  padding: 16px 22px 24px;
}
.sf-app .sd-kpis strong {
  font-size: clamp(19px, 1.85cqw, 29px);
  margin: 4px 0 0;
}
.sf-app .sd-kpis {
  padding: 14px 0;
}
.sf-app .sd-kpis > div {
  padding: 0 18px;
}
.sf-app .sd-tabs {
  gap: 28px;
}
.sf-app .sf-tools {
  row-gap: 10px;
}
.sf-app .sf-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 296px;
  gap: 14px;
}
.sf-app .sf-left {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sf-map {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  background-color: #102738;
  background-image: linear-gradient(#22415177 1px, transparent 1px),
    linear-gradient(90deg, #22415177 1px, transparent 1px);
  background-size: 32px 32px;
  flex: 1;
  min-height: 330px;
}
.sf-map svg {
  display: block;
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  max-height: 100%;
  overflow: visible;
}
.sf-pin {
  cursor: pointer;
}
.sf-tip,
.sf-focus {
  pointer-events: none;
}
.sf-tip {
  display: none;
}
.sf-pin:hover .sf-tip,
.sf-pin:focus-visible .sf-tip {
  display: block;
}
.sf-mapnote,
.sf-overlay {
  position: absolute;
  color: #b7cdda;
  font-size: 11px;
  left: 13px;
  pointer-events: none;
  text-shadow: 0 1px 2px #102738;
}
.sf-overlay {
  display: flex;
  align-items: center;
  justify-content: space-between;
  right: 10px;
  top: 8px;
}
.sf-mapnote {
  bottom: 7px;
}
.sf-overlay button {
  pointer-events: auto;
  background: #183b51cc;
  border-color: #395973;
  font-size: 11px;
  color: #e4eff4;
  margin-left: 6px;
  padding: 4px 9px;
}
.sf-stations {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
  gap: 9px;
}
.sf-stations button {
  padding: 10px 12px;
  text-align: left;
}
.sf-stations i {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  margin-right: 6px;
}
.sf-stations strong {
  font-size: 19px;
  font-weight: 600;
}
.sf-stations button[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--soft);
}
.sf-progress {
  height: 5px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--edge);
  margin: 5px 0;
}
.sf-progress > div {
  height: 100%;
}
.sf-app .sf-inspect {
  display: flex;
  flex-direction: column;
}
.sf-inspect select {
  font-size: 15px;
  font-weight: 600;
}
.sf-inspect .sf-amount {
  font-size: 29px;
  color: var(--accent);
  font-weight: 650;
}
.sf-app .sf-inspect dl {
  font-size: 13px;
  margin: 10px 0;
}
.sf-inspect dl > div {
  padding: 7px 0;
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid var(--edge);
}
.sf-inspect dt {
  color: var(--muted);
}
.sf-inspect dd {
  margin: 0;
  font-weight: 550;
}
.sf-evidence {
  font-size: 12px;
  margin-bottom: 14px;
  overflow-wrap: anywhere;
  color: var(--muted);
  max-height: 80px;
  overflow: auto;
}
.sf-inspect button.sd-primary {
  margin-top: auto;
}
.sf-app .sf-rows {
  max-height: 60vh;
}
.sf-app .sf-boundary {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.8;
}
.sf-app .sf-boundary b {
  color: var(--accent);
}
.sf-app summary {
  cursor: pointer;
  font-size: 13px;
  padding: 8px 0;
  color: var(--accent);
}
.sf-app .sf-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 13px;
  margin: 8px 0;
}
.sf-app .sf-presets {
  margin: 10px 0 16px;
}
.sf-app .sf-busy {
  padding: 9px 22px;
  background: var(--soft);
  font-size: 13px;
  color: var(--accent);
}
.sf-app .sf-import {
  padding: 8px 0 18px;
}
.sf-app .sf-import input[type="file"] {
  display: block;
  width: 100%;
  max-width: 100%;
  padding: 28px;
  background: var(--bg);
  border: 1px dashed var(--edge);
  margin-bottom: 16px;
}
.sf-series {
  padding: 10px 0;
}
.sf-series svg {
  width: 100%;
  height: 136px;
  display: block;
  background: repeating-linear-gradient(
    transparent,
    transparent 33px,
    var(--edge) 33px,
    var(--edge) 34px
  );
}
@container (max-width:1050px) {
  .sf-app .sf-grid {
    grid-template-columns: minmax(0, 1fr) 253px;
  }
  .sf-stations {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sf-app .sd-kpis > div {
    padding: 0 10px;
  }
  .sf-overlay span {
    display: none;
  }
  .sf-overlay {
    justify-content: flex-end;
  }
}
@container (max-width:820px) {
  .sf-app .sf-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .sf-app main {
    padding: 12px;
  }
  .sf-app .sd-tabs {
    gap: 16px;
  }
  .sf-app .sf-tools {
    align-items: flex-start;
  }
  .sf-app .sd-kpis strong {
    font-size: 20px;
  }
  .sf-app .sd-tabs button {
    font-size: 14px;
  }
  .sf-map {
    min-height: 265px;
  }
}
@container (max-width:500px) {
  .sf-map {
    min-height: 206px;
  }
  .sf-app .sd-tabs {
    gap: 10px;
  }
  .sf-mapnote {
    font-size: 10px;
  }
  .sf-stations button {
    padding: 8px;
  }
  .sf-app .sd-tabs button {
    font-size: 13px;
  }
  .sf-app .sd-kpis strong {
    font-size: 17px;
  }
  .sf-app .sd-kpis > div {
    padding: 0 8px;
  }
  .sf-app .sd-panel {
    padding: 10px;
  }
}
.sf-app .sf-shortfall {
  color: var(--warn);
  border-left: 3px solid var(--warn);
  background: var(--panel);
  padding: 7px 12px;
}
.sx-scenarios {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 9px 16px 9px 9px;
  background: var(--panel);
  border: 1px solid var(--edge);
  border-radius: 10px;
  font-size: 13px;
}
.sx-scenarios small,
.sx-members small {
  display: block;
  margin-top: 2px;
}
.sx-scenarios .sd-actions {
  justify-content: flex-end;
}
.sx-choices {
  display: grid;
  grid-template-columns: repeat(3, minmax(118px, 1fr));
  gap: 6px;
  flex: 0 1 590px;
}
.sx-choices button {
  text-align: left;
  padding: 7px 16px;
  border: 1px solid transparent;
  border-left: 3px solid transparent;
}
.sx-choices button strong {
  font-size: 15px;
  line-height: 1.55;
}
.sx-choices button[aria-pressed="true"] {
  background: var(--soft);
  border-color: var(--soft);
  border-left-color: var(--accent);
  color: var(--accent);
}
.sx-choices button[aria-pressed="true"] small {
  color: var(--accent);
}
.sx-info {
  color: var(--muted);
  font-size: 12px;
  overflow-wrap: anywhere;
  line-height: 1.6;
  padding: 0 4px;
}
.sx-members {
  align-self: center;
}
.sx-well-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(108px, 1fr));
  gap: 7px;
  font-size: 12px;
  padding: 13px;
  background: var(--bg);
  margin-top: 12px;
  border-radius: 7px;
  max-height: 195px;
  overflow: auto;
}
.sf-app .sx-machines {
  max-height: 157px;
}
.sf-app .sx-economic {
  max-height: 34vh;
}
.sf-app .sx-economic td {
  padding: 5px 10px;
}
.sf-app .sf-inspect dl > div {
  padding: 5px 0;
}
.sf-app .sf-inspect dl {
  margin: 6px 0;
}
.sf-app .sf-inspect p {
  margin: 6px 0;
}
.sf-app .sd-kpis {
  padding: 10px 0;
}
.sf-app main {
  gap: 10px;
  padding-top: 12px;
}
@container (max-width:1040px) {
  .sx-scenarios {
    flex-direction: column;
    align-items: stretch;
    gap: 7px;
    padding: 8px;
  }
  .sx-choices {
    flex: none;
  }
  .sx-scenarios .sd-actions {
    justify-content: space-between;
  }
  .sx-scenarios .sd-actions small {
    display: inline;
    margin: 0 6px;
  }
}
@container (max-width:520px) {
  .sx-choices {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1px;
  }
  .sx-choices button {
    padding: 7px 3px;
    text-align: center;
  }
  .sx-choices button strong {
    font-size: 12px;
  }
  .sx-choices button small {
    display: none;
  }
  .sf-app .sd-tabs {
    gap: 12px;
  }
  .sx-scenarios .sd-actions small {
    display: block;
    margin: 0;
  }
}
.sf-columns {
  display: flex;
  gap: 4px;
  overflow: auto;
  padding-bottom: 6px;
}
.sf-columns button {
  border: 1px solid transparent;
  background: var(--bg);
  min-width: 34px;
  flex: 1;
  padding: 6px 2px;
}
.sf-columns button[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--soft);
}
.sf-stack {
  height: 110px;
  display: flex;
  flex-direction: column-reverse;
  width: 62%;
  margin: 0 auto 5px;
  max-width: 74px;
}
.sf-stack i {
  display: block;
  width: 100%;
  border-radius: 0;
}
.sf-hatch {
  background: repeating-linear-gradient(
    -45deg,
    var(--warn),
    var(--warn) 2px,
    transparent 2px,
    transparent 5px
  );
}
`;var at=window.QwenPaw.host.React;function He({project:t,plan:n,solution:u,current:a,send:o,busy:p}){let r=a?.plan,k=u.days.length,x=u.days[0].date,f=r?.mode&&r.mode!=="target"?r.horizon:r?.demand.length,h=r?.sites.find(j=>j.fieldLink?.project===t.id||j.name===t.name),z=r&&r.start===x&&f===k;function b(j){if(!j&&a?.dirty&&!window.confirm("\u5F53\u524D\u5E93\u7FA4\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539\u3002\u786E\u5B9A\u7528\u5355\u5E93\u65B9\u6848\u91CD\u65B0\u5EFA\u7ACB\u5E93\u7FA4\u8BA1\u5212\uFF1F"))return;let M=n.mode==="out"?1:-1,S={...Ot(t.name),method:"field",source:("\u5355\u5E93\u4F18\u5316 \xB7 "+ft[u.id]+" \xB7 "+x).slice(0,240),series:u.days.map(c=>({out:0,inj:0,[n.mode]:c.flow})),fieldLink:{project:t.id,mode:n.mode,start:x}},l=j?{...r,sites:h?r.sites.map(c=>c===h?{...c,...S,availability:c.availability}:c):[...r.sites,S]}:{name:(t.name+" \xB7 \u5E93\u7FA4\u8054\u52A8").slice(0,80),mode:"target",start:x,margin:0,standard:"",peak:0,economy:50,demand:u.days.map(c=>M*(n.scenario==="peak"?c.flow:c.target)),sites:[S]};o(l,S)}return at.createElement(at.Fragment,null,at.createElement("h3",null,t.name," \xB7 ",Z[n.mode]," \xB7 ",ft[u.id]),at.createElement("p",null,x," \u8D77 ",k," \u5929\uFF0C\u7A97\u53E3\u8BA1\u5212\u91CF ",g(u.total,2)," ","\u4E07\u65B9\u3002\u7CFB\u7EDF\u4F1A\u4FDD\u5B58\u672C\u6B21\u5206\u4E95\u8F93\u5165\u5FEB\u7167\uFF0C\u5E76\u5C06\u5404\u65E5\u8BA1\u5212\u91CF\u4F5C\u4E3A\u8BE5\u5E93\u7684\u8C03\u5EA6\u4E0A\u9650\u3002\u5E93\u7FA4\u5206\u914D\u4EFB\u52A1\u540E\uFF0C\u53EF\u628A\u9010\u65E5\u5E93\u91CF\u56DE\u4F20\u5230\u539F\u4E95\u7AD9\u6A21\u578B\u91CD\u65B0\u6821\u6838\u3002"),at.createElement("div",{className:"sf-boundary"},"\u65B0\u5EFA\u65B9\u6848\u4EC5\u5305\u542B\u672C\u5E93\uFF0C\u53EF\u7EE7\u7EED\u6DFB\u52A0\u5176\u4ED6\u50A8\u6C14\u5E93\u3002\u6B63\u5E38\u8C03\u5CF0\u4E0E\u7ECF\u6D4E\u4F18\u5316\u6CBF\u7528\u539F\u9700\u6C42\uFF0C\u51B2\u5CF0\u6CBF\u7528\u7B97\u51FA\u7684\u9010\u65E5\u6D41\u91CF\u3002\u65B0\u5EFA\u65B9\u6848\u4E0D\u989D\u5916\u9884\u7559\u3002",z&&"\u66F4\u65B0\u6216\u8FFD\u52A0\u5C06\u7EE7\u7EED\u5E94\u7528\u73B0\u6709\u5E93\u7FA4\u7684 "+r.margin+"% \u9884\u7559\u3002"),r&&at.createElement(at.Fragment,null,at.createElement("h3",null,"\u5DF2\u6709\u5E93\u7FA4 \xB7 ",r.name),at.createElement("p",null,r.start," \u8D77 ",f," \u5929\u3002",z?h?"\u5C06\u66F4\u65B0\u540C\u540D\u5E93\u6216\u540C\u4E00\u5DE5\u7A0B\u7684\u66F2\u7EBF\u5E76\u6CBF\u7528\u5176\u5E93\u7EA7\u8FB9\u754C\uFF0C\u66FF\u6362\u539F\u4E95\u6E05\u5355\u3002":"\u53EF\u8FFD\u52A0\u672C\u5E93\uFF0C\u4FDD\u7559\u539F\u9700\u6C42\u548C\u5176\u4ED6\u50A8\u6C14\u5E93\u3002":"\u65E5\u671F\u6216\u5929\u6570\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u5148\u5BF9\u9F50\u8BA1\u5212\u5468\u671F\u3002")),at.createElement("footer",null,z&&at.createElement("button",{disabled:p||a.busy,onClick:()=>b(!0)},h?"\u66F4\u65B0\u5E93\u7FA4\u4E2D\u7684\u672C\u5E93":"\u8FFD\u52A0\u81F3\u5F53\u524D\u5E93\u7FA4"),at.createElement("button",{className:"sd-primary",disabled:p||a?.busy,onClick:()=>b(!1)},"\u4EE5\u6B64\u65B0\u5EFA\u5E93\u7FA4\u65B9\u6848")))}var N=window.QwenPaw.host.React,{useEffect:ie,useState:tt,useRef:le}=N,dn=["\u4E95\u7AD9\u603B\u89C8","\u5206\u4E95\u914D\u91CF","\u7B56\u7565\u4E0E\u6821\u6838","\u6570\u636E\u6EAF\u6E90","\u8282\u70B9\u4E0E\u8FB9\u754C"],Et=t=>"/fields/"+t.id,Ue=t=>new Date(t).toLocaleString("zh-CN",{hour12:!1});function Te(t){let n=[];return t.strict&&n.push("\u4EC5\u5DF2\u63A5\u7AD9\u4E95"),t.budget!=null&&n.push("\u53EF\u7528\u91CF "+g(t.budget)+" \u4E07\u65B9"),t.waterLimit!=null&&n.push("\u65E5\u4EA7\u6C34 \u2264 "+g(t.waterLimit)+" \u5428"),t.energyLimit!=null&&n.push("\u65E5\u7528\u7535 \u2264 "+g(t.energyLimit)+" kWh"),Object.values(t.controls||{}).some(u=>u.energySource==="nameplate")&&n.push("\u94ED\u724C\u53C2\u8003"),Object.keys(t.nodes||{}).length&&n.push("\u8282\u70B9 "+Object.keys(t.nodes).join("\u3001")),n.join(" \xB7 ")}function _e({active:t,initialError:n,library:u,list:a,back:o,request:p,css:r,Modal:k,join:x,group:f,incoming:h,delivered:z}){let[b,j]=tt(null),[M,S]=tt(null),[l,c]=tt(null),[d,s]=tt(!1),[y,A]=tt(n),[J,W]=tt(""),[E,H]=tt(null),[B,L]=tt(0),[Q,X]=tt("balance"),[et,nt]=tt(""),[pt,q]=tt(""),[ot,Nt]=tt(0),[Tt,Vt]=tt([]),[Ct,Mt]=tt(!1),bt=le(!1),Lt=le(!1),gt=le(null);function R(C){bt.current||(H(C),A(""),W(""),gt.current=null)}function _t(){R(null)}async function P(C){if(!bt.current){bt.current=!0,s(!0),A(""),W("");try{await C(),gt.current=null}catch(D){A(D.message),gt.current=C}finally{bt.current=!1,s(!1)}}}function F(){return!Ct||window.confirm("\u5F53\u524D\u53C2\u6570\u5C1A\u672A\u4FDD\u5B58\uFF0C\u786E\u8BA4\u5207\u6362\u65B9\u6848\uFF1F")}async function I(C,D,_=!1,V=!1,rt=!0){let st=await p(Et(C)+"/study"+(_?"?save=true":""),D);U(C,D,st,_,V,rt)}function U(C,D,_,V,rt,st){j(C),S(D),c(_),H(null),Mt(!V&&st),Nt(ht=>rt?0:Math.min(ht,lt(D)-1)),rt&&(q(""),nt(""),L(0));let $=D.scenario==="peak"?"firm":D.scenario==="economic"?"resource":"balance",zt=_.results.map(ht=>ht.id);X(ht=>!rt&&D.scenario===M?.scenario&&zt.includes(ht)&&!($==="resource"&&!l?.results.some(Re=>Re.id==="resource"))?ht:zt.includes($)?$:zt[0]),V&&W("\u5DF2\u590D\u7B97\u5E76\u4FDD\u5B58\u5FEB\u7167 \xB7 "+D.start)}function jt(C){!C||!F()||P(async()=>{if(C.size>64*1024*1024)throw Error("\u65B9\u6848\u6587\u4EF6\u8D85\u8FC7 64 MiB\uFF0C\u8BF7\u6838\u5BF9\u6587\u4EF6");let D;try{D=JSON.parse(await C.text())}catch{throw Error("\u65B9\u6848\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u9009\u62E9\u5BFC\u51FA\u7684\u53C2\u6570\u4E0E\u7ED3\u679C JSON")}if(!D?.plan||!Array.isArray(D.sources))throw Error("\u8BF7\u9009\u62E9\u53C2\u6570\u4E0E\u7ED3\u679C JSON\uFF0C\u5355\u5E93\u5DE5\u7A0B\u8BF7\u901A\u8FC7\u5BFC\u5165\u65B0\u5DE5\u7A0B\u6253\u5F00");let{sources:_,revision:V,ledgerDigest:rt,waterAvailable:st,plan:$}=D,{plan:zt,...ht}=await p(Et(b)+"/study?restore=true",{sources:_,revision:V,ledgerDigest:rt,waterAvailable:st,plan:$});U(b,zt,ht,!1,!0,!0),W("\u5DF2\u6838\u5BF9\u6765\u6E90\u5E76\u590D\u7B97 \xB7 "+C.name)})}function St(C){P(()=>I(b,C))}function Wt(C,D,_){R({node:C,station:D,members:_})}function Ye(C,D){P(async()=>{let _=await p(Et(b)+"/study?save=true",M),V=_.results.find($=>$.id===G.id);if(!V||V.days.some(($,zt)=>Math.abs($.flow-D.series[zt][M.mode])>1e-5))throw Error("\u590D\u7B97\u65E5\u91CF\u53D1\u751F\u53D8\u5316\uFF0C\u8BF7\u5148\u590D\u7B97\u5355\u5E93\u65B9\u6848");D.fieldLink.snapshot=_.snapshot;let rt={...C,sites:C.sites.map($=>$.fieldLink===D.fieldLink?{...$,fieldLink:{...D.fieldLink}}:$)},st=await p("/validate",rt);H(null),Mt(!1),x(st,_.snapshot)})}async function ae(C){let D=C.modes.out?"out":"inj",_=Ht(C,D);await I(C,_,!1,!0,!1)}function re(C){F()&&P(async()=>ae(await p("/fields/"+C)))}ie(()=>{!h||!t||d||(Lt.current=!0,z(),F()&&P(async()=>{let{link:C,targets:D,name:_}=h,V="/fields/"+C.project,[rt,st]=await Promise.all([p(V),p(V+"/studies/"+C.snapshot)]);if(st.mode!==C.mode||st.start!==C.start||lt(st)!==D.length)throw Error("\u5E93\u7FA4\u8BA1\u5212\u4E0E\u539F\u5206\u4E95\u5FEB\u7167\u7684\u5DE5\u51B5\u6216\u65E5\u671F\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u91CD\u65B0\u52A0\u5165\u5E93\u7FA4");let $={...st,targets:D,replay:!1,scenario:st.scenario==="economic"?"economic":"normal"};await I(rt,$,!1,!0,!0),W(_+" \xB7 \u5E93\u7FA4\u4EFB\u52A1\u5DF2\u56DE\u4F20\uFF0C\u5DF2\u6309\u539F\u5206\u4E95\u8FB9\u754C\u590D\u7B97\uFF0C\u8BF7\u68C0\u67E5\u6BCF\u65E5\u7F3A\u53E3\u3002")}))},[h,t,d]),ie(()=>{t&&!Lt.current&&(Lt.current=!0,u.length&&re(u[0].id))},[t]),ie(()=>{if(!Ct)return;function C(D){D.preventDefault(),D.returnValue=""}return window.addEventListener("beforeunload",C),()=>window.removeEventListener("beforeunload",C)},[Ct]);function de(C){F()&&P(async()=>{let D=await p("/fields/import",C);a(await p("/fields")),await ae(await p(Et(D))),W("\u5DF2\u6821\u9A8C\u5E76\u8F7D\u5165 "+D.name+" \u5DE5\u7A0B")})}function pe(C,D){F()&&P(()=>I(b,Ht(b,C,D),!1,!0,!1))}function Ge(){P(async()=>{a(await p("/fields")),b&&Vt(await p(Et(b)+"/studies")),H("library")})}let G=l?.results.find(C=>C.id===Q)||l?.results[0],T=G?.days[ot],me=l?Math.max(0,pt?l.wells.findIndex(C=>C.name===pt):T.rates.indexOf(Math.max(...T.rates))):0,$t=l?.wells[me],ue=b?.modes[M.mode],Zt=C=>R({edit:C}),fe=C=>R({history:C}),At=()=>R("settings"),be=()=>R("economy"),Dt=M?.scenario==="peak",[Ke,Ve,$e]=Qt(M||{}),ge=y&&N.createElement("div",{role:"alert"},y," ",gt.current&&N.createElement("button",{disabled:d,onClick:()=>P(gt.current)},"\u91CD\u8BD5\u672C\u6B21\u64CD\u4F5C")," ",l&&!E&&N.createElement("button",{onClick:At},"\u5B9A\u4F4D\u53C2\u6570"));function Ze(C){nt(C),C&&q(l.wells.find((D,_)=>D.station===C&&T.rates[_]>.001)?.name||l.wells.find(D=>D.station===C)?.name||"")}let he=l?.wells.filter(C=>C.station===it).length,ce=d&&N.createElement("div",{className:"sf-busy",role:"status"},"\u6B63\u5728\u6838\u5BF9\u5DE5\u7A0B\u6570\u636E\u5E76\u8BA1\u7B97\uFF0C\u8BF7\u7A0D\u5019\u2026"),qe=E?.node!==void 0?"\u8282\u70B9\u8FB9\u754C \xB7 "+(E.node||"\u65B0\u5EFA"):E?.edit?"\u5355\u4E95\u7EA6\u675F \xB7 "+E.edit:E?.history?"\u5355\u4E95\u65E5\u62A5 \xB7 "+E.history:{settings:"\u8C03\u5CF0\u4EFB\u52A1\u4E0E\u7EA6\u675F",economy:"\u4EA7\u6C34\u4E0E\u538B\u7F29\u673A\u80FD\u8017",link:"\u5355\u5E93\u65B9\u6848\u52A0\u5165\u5E93\u7FA4",library:"\u5355\u5E93\u5DE5\u7A0B\u4E0E\u65B9\u6848\u5FEB\u7167",files:"\u5BFC\u5165\u5355\u5E93\u8D44\u6599",export:"\u5BFC\u51FA\u672C\u5730\u6587\u4EF6"}[E];return N.createElement("div",{className:"sd-app sf-app"},N.createElement("style",null,r+Qe),N.createElement("header",null,N.createElement("div",{className:"sd-title"},N.createElement("b",null,"\u223F"),N.createElement("div",null,N.createElement("h2",null,"\u50A8\u6C14\u5E93\u667A\u80FD\u534F\u540C\u8C03\u5CF0"),N.createElement("small",null,b?b.name+" \xB7 \u5355\u5E93\u4F18\u5316":"\u5355\u5E93\u4F18\u5316","\u3000/",b?M.replay?"\u5386\u53F2\u56DE\u653E":"\u79BB\u7EBF\u65B9\u6848":"\u5355\u5E93\u5B9E\u7B97",Ct?"\u3000\xB7\u3000\u53C2\u6570\u672A\u4FDD\u5B58":""))),N.createElement("div",{className:"sd-actions"},N.createElement("button",{disabled:d,onClick:o},"\u591A\u5E93\u5DE5\u4F5C\u53F0"),l&&!M.replay&&N.createElement("button",{disabled:d,onClick:()=>R("link")},"\u52A0\u5165\u5E93\u7FA4"),N.createElement("button",{onClick:Ge,disabled:d},"\u5DE5\u7A0B\u4E0E\u5FEB\u7167"),l&&N.createElement(N.Fragment,null,N.createElement("button",{onClick:()=>R("export")},"\u5BFC\u51FA"),N.createElement("button",{disabled:d,onClick:()=>P(()=>I(b,M,!0))},"\u4FDD\u5B58\u5FEB\u7167"),N.createElement("button",{className:"sd-primary",disabled:d,onClick:At},"\u4EFB\u52A1\u4E0E\u7EA6\u675F")))),!E&&N.createElement(N.Fragment,null,ce,ge),J&&N.createElement("div",{className:"sd-message",role:"status"},J),l?N.createElement("main",null,N.createElement("div",{className:"sd-line sf-tools"},N.createElement("div",{className:"sd-actions"},N.createElement("div",{className:"sd-actions sd-toggle"},Object.keys(Z).filter(C=>b.modes[C]).map(C=>N.createElement("button",{key:C,disabled:d,"aria-pressed":M.mode===C,onClick:()=>{C!==M.mode&&pe(C,!1)}},C==="out"?"\u91C7\u6C14\u914D\u4EA7":"\u6CE8\u6C14\u914D\u6CE8"))),!Dt&&N.createElement("button",{disabled:d,onClick:()=>pe(M.mode,!M.replay)},M.replay?"\u8FD4\u56DE\u65E5\u8BA1\u5212":"\u5386\u53F2\u56DE\u653E"),N.createElement("select",{"aria-label":"\u5355\u5E93\u7B56\u7565",value:G.id,onChange:C=>X(C.target.value)},l.results.map(C=>N.createElement("option",{key:C.id,value:C.id},ft[C.id]))),N.createElement("small",null,"\u57FA\u51C6\u65E5 ",l.cut,"\u3000\xB7\u3000P",M.percentile,"\u3000\xB7\u3000\u9884\u7559 ",M.margin,"%")),N.createElement("div",{className:"sd-actions"},N.createElement("small",null,M.replay?"\u56DE\u653E\u65E5\u671F":"\u8BA1\u5212\u65E5\u671F"),N.createElement("button",{disabled:!ot,"aria-label":"\u524D\u4E00\u65E5",onClick:()=>Nt(ot-1)},"\u2039"),N.createElement("select",{"aria-label":"\u8BA1\u5212\u65E5\u671F",value:ot,onChange:C=>Nt(+C.target.value)},G.days.map((C,D)=>N.createElement("option",{key:C.date,value:D},C.date,"\u3000",D+1,"/",G.days.length))),N.createElement("button",{disabled:ot+1===G.days.length,"aria-label":"\u540E\u4E00\u65E5",onClick:()=>Nt(ot+1)},"\u203A"))),N.createElement(Le,{plan:M,run:St,busy:d,solution:G,report:l,settings:At,economy:be}),l.notes?.length>0&&N.createElement("div",{className:"sx-info"},l.notes.join("\u3000")),N.createElement("div",{className:"sd-kpis"},[[Dt?"\u7A97\u53E3\u6700\u4F4E\u65E5\u91CF":M.replay?"\u5386\u53F2\u5408\u8BA1":"\u5F53\u65E5\u76EE\u6807",g(Dt?G.floorRate:T.target,2),"\u4E07\u65B9/\u65E5"],[M.mode==="out"?"\u8BA1\u5212\u91C7\u6C14\u91CF":"\u8BA1\u5212\u6CE8\u6C14\u91CF",g(T.flow,2),"\u4E07\u65B9/\u65E5"],Dt?["\u7A97\u53E3\u7D2F\u8BA1\u91CF",g(G.total,2),"\u4E07\u65B9"]:["\u5F53\u65E5\u7F3A\u53E3",g(T.gap,2),"\u4E07\u65B9/\u65E5"],["\u53C2\u914D\u4E95\u6570",T.rates.filter(C=>C>1e-5).length+" / "+l.wells.length,"\u53E3"],M.scenario==="economic"?["\u5F53\u65E5"+Ke,g(T[$e],2),Ve]:["\u6700\u9AD8\u4E95\u8D1F\u8F7D",K(T.peak),"\u4E0A\u9650\u5229\u7528\u7387"]].map(([C,D,_],V)=>N.createElement("div",{key:C},N.createElement("span",null,C),N.createElement("strong",{style:{color:V===1?"var(--accent)":V===2&&T.gap>1e-5?"var(--warn)":void 0}},D," ",N.createElement("small",null,_))))),N.createElement("div",{className:"sd-line"},N.createElement("nav",{className:"sd-tabs"},dn.map((C,D)=>N.createElement("button",{key:C,"aria-pressed":B===D,onClick:()=>L(D)},C))),N.createElement("small",null,Dt?"\u51B2\u5CF0\u7A97\u53E3 "+lt(M)+" \u5929":M.replay?"\u5206\u4E95 MAE "+g(G.mae,2)+" \u4E07\u65B9 \xB7 "+G.pairs+" \u4E2A\u6709\u6548\u4E95\u65E5":"\u5168\u5468\u671F\u7F3A\u53E3 "+g(G.gap,2)+" \u4E07\u65B9","\xB7\u3000\u9759\u6001\u4E0A\u9650 ",g(T.staticCapacity)," \u4E07\u65B9/\u65E5")),T.gap>1e-5&&N.createElement("div",{className:"sd-line sf-shortfall"},N.createElement("span",null,"\u5F53\u65E5\u7F3A\u53E3 ",g(T.gap,2)," \u4E07\u65B9\u3000\xB7\u3000\u89E6\u53CA"," ",T.binding?.join("\u3001")),N.createElement("button",{onClick:At},"\u68C0\u67E5\u7EA6\u675F")),B===0&&N.createElement("div",{className:"sf-grid"},N.createElement("section",{className:"sd-panel sf-left"},N.createElement("div",{className:"sd-line"},N.createElement("h3",null,"\u4E95\u7AD9\u5206\u5E03\u4E0E\u8C03\u914D"),N.createElement("small",null,et||"\u5168\u90E8\u7AD9\u70B9","\u3000\xB7\u3000\u914D\u91CF / \u7AD9\u9650\u3000\u4E07\u65B9/\u65E5")),N.createElement(je,{map:b.network,wells:l.wells,day:T,chosen:$t,select:q,filter:et,stations:l.stations,editNode:Wt}),N.createElement(Se,{day:T,stations:l.stations,filter:et,setFilter:Ze})),N.createElement(ze,{map:b.network,w:$t,day:T,i:me,t:ot,choose:q,edit:Zt,history:fe,wells:l.wells,mode:M.mode})),B===1&&N.createElement(Oe,{r:l,day:T,t:ot,filter:et,setFilter:nt,edit:Zt,history:fe,choose:C=>{q(C),L(0)},chosen:$t.name,mode:M.mode}),B===2&&N.createElement(Ie,{report:l,solution:G,setPolicy:X,day:T,plan:M,run:St,busy:d,setDay:Nt}),B===3&&N.createElement(Be,{project:b,plan:M,report:l}),B===4&&N.createElement(Ae,{project:b,report:l,day:T,plan:M,edit:Wt,well:Zt,settings:At,economy:be}),N.createElement("div",{className:"sf-boundary"},N.createElement("b",null,"\u8BA1\u7B97\u8FB9\u754C"),"\u3000",ue.tail&&ue.tail+" \u65E5\u62A5\u622A\u65AD\u5DF2\u5254\u9664\u3002",he>0&&he+" \u53E3\u4E95\u63A5\u7AD9\u5F85\u6838\uFF0C"+(M.strict?"\u5DF2\u6392\u9664\u3002":"\u4EC5\u8BA1\u5165\u5E93\u7EA7\u914D\u91CF\u3002"),M.budget==null?"\u672A\u8BBE\u5468\u671F\u53EF\u7528\u6C14\u91CF\u3002":"\u65E5\u672B\u5269\u4F59\u53EF\u7528\u91CF "+g(T.remaining,2)+" \u4E07\u65B9\u3002",G.cost==null&&"\u672A\u6838\u7B97\u6210\u672C\u3002","\u6C14\u91CF\u6CBF\u7528\u65E5\u62A5\u4E07\u65B9\u53E3\u5F84\u3002\u65B9\u6848\u4EE5\u5386\u53F2\u8BB0\u5F55\u6216\u5916\u90E8\u66F2\u7EBF\u4E3A\u4F9D\u636E\uFF0C\u672A\u6821\u6838\u5B9E\u65F6\u4E95\u51B5\u3001\u5730\u5C42\u538B\u529B\u548C\u5168\u7F51\u6C34\u529B\uFF0C\u4F9B\u79BB\u7EBF\u6BD4\u9009\u3002")):N.createElement("main",null,!d&&N.createElement("section",{className:"sd-panel"},N.createElement(oe,{submit:de,busy:d}))),E&&N.createElement(k,{title:qe,close:_t},ce,ge,E==="link"&&N.createElement(He,{project:b,plan:M,solution:G,current:f.current,send:Ye,busy:d}),E?.node!==void 0&&N.createElement(We,{name:E.node,station:E.station,members:E.members,report:l,plan:M,run:St,busy:d}),E==="economy"&&N.createElement(De,{project:b,report:l,plan:M,run:St,busy:d}),E==="settings"&&N.createElement(Fe,{plan:M,project:b,r:l,run:St,busy:d}),E?.edit&&N.createElement(Je,{name:E.edit,plan:M,r:l,project:b,run:St,busy:d}),E?.history&&N.createElement(Pe,{project:b,mode:M.mode,name:E.history,request:p}),E==="files"&&N.createElement(oe,{submit:de,busy:d}),E==="library"&&N.createElement(N.Fragment,null,N.createElement("div",{className:"sd-line"},N.createElement("h3",null,"\u5355\u5E93\u5DE5\u7A0B"),N.createElement("button",{className:"sd-primary",onClick:()=>R("files")},"\u5BFC\u5165\u65B0\u5DE5\u7A0B")),u.map(C=>N.createElement("div",{key:C.id,className:"sd-line sd-case"},N.createElement("strong",null,C.name),N.createElement("small",null,Ue(C.saved)),N.createElement("button",{disabled:d||C.id===b?.id,onClick:()=>re(C.id)},C.id===b?.id?"\u5F53\u524D\u5DE5\u7A0B":"\u6253\u5F00\u5DE5\u7A0B"))),b&&N.createElement(N.Fragment,null,N.createElement("h3",null,"\u672C\u5DE5\u7A0B\u65B9\u6848\u5FEB\u7167"),N.createElement("label",null,"\u8F7D\u5165\u65B9\u6848 JSON \u5E76\u590D\u7B97",N.createElement("input",{type:"file",accept:".json,application/json",disabled:d,onChange:C=>{let D=C.target.files?.[0];C.target.value="",jt(D)}})),N.createElement("p",null,"\u9009\u62E9\u201C\u53C2\u6570\u4E0E\u7ED3\u679C JSON\u201D\u3002\u6838\u5BF9\u65E5\u62A5\u3001\u7BA1\u7F51\u53CA\u53F0\u8D26\u6765\u6E90\u540E\uFF0C\u6309\u672C\u5DE5\u7A0B\u6570\u636E\u91CD\u65B0\u6C42\u89E3\u3002\u65E7\u7ED3\u679C\u4E0D\u53C2\u4E0E\u8BA1\u7B97\u3002"),!Tt.length&&N.createElement("p",null,"\u8FD8\u672A\u4FDD\u5B58\u5FEB\u7167\u3002"),Tt.map(C=>N.createElement("div",{key:C.id,className:"sd-line sd-case"},N.createElement("b",null,Z[C.plan.mode]," \xB7 ",C.plan.start," \xB7"," ",lt(C.plan)," \u5929 \xB7"," ",se[C.plan.scenario||"normal"],C.plan.replay?" \xB7 \u56DE\u653E":"",Te(C.plan)&&N.createElement("small",null,Te(C.plan))),N.createElement("small",null,Ue(C.saved)),N.createElement("button",{disabled:d,onClick:()=>{F()&&P(()=>I(b,C.plan,!1,!0,!1))}},"\u8F7D\u5165\u5E76\u590D\u7B97"))))),E==="export"&&N.createElement(N.Fragment,null,N.createElement("p",null,"\u5DE5\u7A0B\u6587\u4EF6\u5305\u542B\u4E95\u4F4D\u3001\u7BA1\u9053\u548C\u6CE8\u91C7\u5386\u53F2\uFF0C\u8BF7\u5728\u6388\u6743\u8303\u56F4\u5185\u4FDD\u5B58\u548C\u4F7F\u7528\u3002\u5FEB\u7167\u8BB0\u5F55\u5728\u672C\u5DE5\u4F5C\u533A\uFF0C\u7ED3\u679C JSON \u542B\u672C\u6B21\u53C2\u6570\u4E0E\u5404\u7B56\u7565\u7ED3\u679C\u3002"),N.createElement("div",{className:"sd-actions"},N.createElement("button",{onClick:()=>Me(b,M,l,G)},"\u5206\u4E95\u8BA1\u5212 CSV"),N.createElement("button",{onClick:()=>vt(b.name+"-\u65B9\u6848-"+M.start+".json",JSON.stringify({project:b.id,sources:Object.values(b.modes).map(C=>C.digest),revision:b.network?.revision,ledgerDigest:b.network?.ledgerDigest||"",waterAvailable:!!b.modes.out?.waterAvailable,plan:M,report:l}))},"\u53C2\u6570\u4E0E\u7ED3\u679C JSON"),N.createElement("button",{disabled:d,onClick:()=>P(async()=>vt(b.name+"-\u5355\u5E93\u5DE5\u7A0B.json",JSON.stringify(await p(Et(b)+"/export"))))},"\u5355\u5E93\u5DE5\u7A0B JSON")))))}var Kt=window.QwenPaw,w=Kt.host.React,{useState:Y,useEffect:Ut,useRef:Gt}=w;async function wt(t,n){let u=await Kt.host.fetch("/storage-dispatch"+t,n instanceof FormData?{method:"POST",body:n}:n?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(n)}:{}),a=await u.json().catch(()=>null);if(!u.ok||!a){let o=a?.detail,p=Error(o?.message||(typeof o=="string"?o:"\u65E0\u6CD5\u8BFB\u53D6\u8C03\u5CF0\u670D\u52A1 \xB7 "+u.status));throw p.path=o?.path,p}return a}function Xe({title:t,close:n,children:u}){let a=Gt(null);return Ut(()=>{let o=a.current;return o.showModal?.(),o.showModal||o.setAttribute("open",""),()=>o.close?.()},[]),w.createElement("dialog",{ref:a,"aria-label":t,onCancel:n},w.createElement("div",{className:"sd-line sd-modal-head"},w.createElement("h2",null,t),w.createElement("button",{"aria-label":"\u5173\u95ED",onClick:n},"\xD7")),u)}function pn({single:t,initial:n,group:u,returnField:a}){let[o,p]=Y(n||te),[r,k]=Y(null),[x,f]=Y(null),[h,z]=Y(0),[b,j]=Y("balanced"),[M,S]=Y(!1),[l,c]=Y(!1),[d,s]=Y(null),[y,A]=Y(""),[J,W]=Y([]),[E,H]=Y(!!n);Ut(()=>{u.current={plan:o,dirty:E,busy:l}},[o,E,l]);let B=Gt(0),L=Gt(null),Q=o.sites.filter(P=>P.enabled),X=r?.results.find(P=>P.id===b),et=()=>f(null);function nt(P){B.current++,c(!1),H(!0),p(P),k(null),z(0),A(""),s(null),et()}async function pt(P){let F=++B.current;c(!0),A(""),s(null);try{let I=await P();B.current===F&&I()}catch(I){B.current===F&&s(I)}finally{B.current===F&&c(!1)}}function q(P=o,F=!1){pt(async()=>{let I=await wt("/solve",P);return()=>{F&&(p(P),H(!1),j("balanced"),S(!1),et()),z(0),I.results.some(U=>U.id===b)||j("balanced"),k(I)}})}Ut(()=>(q(),()=>{B.current++}),[]),Ut(()=>{if(!E)return;function P(F){F.preventDefault(),F.returnValue=""}return window.addEventListener("beforeunload",P),()=>window.removeEventListener("beforeunload",P)},[E]);function ot(){pt(async()=>{let{id:P}=await wt("/cases",o),F=await wt("/cases/"+P);return()=>{H(!1),A("\u5DF2\u4FDD\u5B58\u5FEB\u7167 \xB7 "+F.name)}})}function Nt(){pt(async()=>{let P=await wt("/cases");return()=>{W(P),f({kind:"library"})}})}function Tt(P){E&&!window.confirm("\u5F53\u524D\u53C2\u6570\u5C1A\u672A\u4FDD\u5B58\uFF0C\u786E\u8BA4\u5207\u6362\u65B9\u6848\uFF1F")||q(P,!0)}function Vt(P){E&&!window.confirm("\u5F53\u524D\u53C2\u6570\u5C1A\u672A\u4FDD\u5B58\uFF0C\u786E\u8BA4\u6253\u5F00\u5FEB\u7167\uFF1F")||pt(async()=>{let F=await wt("/cases/"+P);return()=>Ct(F)})}function Ct(P){p(P),H(!1),k(null),S(!1),et(),q(P,!0)}function Mt(P){f({kind:"asset",i:P})}function bt(P,F){let I=o.sites.slice();if(F&&I.some((U,jt)=>P!==jt&&U.name.trim()===F.name.trim())){s(Error("\u5E93\u540D\u91CD\u590D\uFF0C\u8BF7\u4E3A\u6BCF\u5EA7\u50A8\u6C14\u5E93\u8BBE\u7F6E\u4E0D\u540C\u540D\u79F0"));return}F?I[P]=F:I.splice(P,1),nt({...o,sites:I})}function Lt(P){S(!1),j(P)}let gt=r?.notes.length||0,R=d?.path,_t=d&&w.createElement("div",{role:"alert"},d.message," ",R&&w.createElement("button",{onClick:()=>{s(null),R[0]==="sites"&&Number.isInteger(R[1])?Mt(R[1]):f({kind:"scenario"})}},"\u5B9A\u4F4D\u53C2\u6570"),w.createElement("button",{onClick:()=>s(null)},"\u5173\u95ED"));return w.createElement("div",{className:"sd-app"},w.createElement("style",null,qt),w.createElement("header",null,w.createElement("div",{className:"sd-title"},w.createElement("b",null,"\u223F"),w.createElement("div",null,w.createElement("h2",null,"\u50A8\u6C14\u5E93\u667A\u80FD\u534F\u540C\u8C03\u5CF0"),w.createElement("small",null,o.name," ",E?" \xB7 \u672A\u4FDD\u5B58":""))),w.createElement("div",{className:"sd-actions"},w.createElement("button",{onClick:t},"\u5355\u5E93\u5B9E\u7B97"),w.createElement("button",{disabled:l,onClick:Nt},"\u65B9\u6848\u5E93"),w.createElement("button",{disabled:l,onClick:ot},"\u4FDD\u5B58\u5FEB\u7167"),w.createElement("button",{onClick:()=>f({kind:"export"})},"\u5BFC\u51FA"),w.createElement("button",{className:"sd-primary",disabled:l,onClick:()=>q()},l?"\u5904\u7406\u4E2D\u2026":"\u25B6\u3000\u8FD0\u884C\u4F18\u5316"))),!x&&_t,y&&w.createElement("div",{className:"sd-message",role:"status"},y),w.createElement("div",{className:"sd-shell"},w.createElement("aside",null,w.createElement("div",{className:"sd-line"},w.createElement("h3",null,"\u8C03\u5CF0\u573A\u666F"),w.createElement("button",{className:"sd-link",onClick:()=>f({kind:"scenario"})},"\u7F16\u8F91")),w.createElement("strong",null,o.start,"\u3000\xB7",o.mode&&o.mode!=="target"?o.horizon??14:o.demand.length," ","\u5929"),w.createElement("p",null,o.standard||"\u6807\u51B5\u5F85\u6838",w.createElement("br",null),"\u5E72\u7EBF ",o.trunk??"\u672A\u63D0\u4F9B"," \u4E07\u65B9/\u65E5\u3000\u9884\u7559 ",o.margin,"%"),w.createElement("hr",null),w.createElement("div",{className:"sd-line"},w.createElement("h3",null,Q.length>1?"\u591A\u5E93\u8054\u52A8":Q.length?"\u5355\u5E93\u8C03\u914D":"\u672A\u542F\u7528\u50A8\u6C14\u5E93"),w.createElement("button",{className:"sd-link",onClick:()=>Mt(o.sites.length)},"\uFF0B \u6DFB\u52A0\u5E93")),o.sites.map((P,F)=>w.createElement("div",{className:"sd-asset",key:F},w.createElement("input",{"aria-label":"\u542F\u7528"+P.name,type:"checkbox",checked:P.enabled,onChange:I=>bt(F,{...P,enabled:I.target.checked})}),w.createElement("button",{onClick:()=>Mt(F)},w.createElement("strong",null,P.enabled&&w.createElement("i",{style:{background:ct(Q.indexOf(P))}}),P.name),w.createElement("small",null,Xt[P.method]," \xB7"," ",P.wells.length?P.wells.length+" \u53E3\u4E95":"\u6574\u5E93")),w.createElement("span",null,"\u203A"))),w.createElement("hr",null),w.createElement("h3",null,"\u51B3\u7B56\u6743\u91CD"),w.createElement("p",null,"\u5148\u4FDD\u969C\u52A0\u6743\u9700\u6C42\uFF0C\u518D\u4F18\u5316\u8D39\u7528\u4E0E\u8D1F\u8F7D\u3002"),w.createElement("div",{className:"sd-line"},w.createElement("b",null,"\u7ECF\u6D4E ",o.economy,"%"),w.createElement("b",null,"\u5747\u8861 ",100-o.economy,"%")),w.createElement("input",{type:"range","aria-label":"\u7ECF\u6D4E\u6743\u91CD",value:o.economy,onChange:P=>{j("balanced"),nt({...o,economy:+P.target.value})}}),w.createElement("p",null,"\u5DF2\u63D0\u4F9B\u7684\u8FB9\u754C\u53C2\u4E0E\u7EA6\u675F\uFF0C\u7F3A\u5931\u9879\u89C1\u4E0B\u65B9\u6838\u9A8C\u3002\u8D1F\u8F7D\u5747\u8861\u6709\u52A9\u4E8E\u4FDD\u7559\u5404\u5E93\u7684\u8C03\u8282\u4F59\u91CF\u3002"),w.createElement("button",{className:"sd-audit",onClick:()=>f({kind:"audit"})},"\u6A21\u578B\u4E0E\u7EA6\u675F\u6838\u9A8C ",gt?" \xB7 "+gt+" \u7EC4\u5F85\u6838":"","\u3000\u203A")),w.createElement("main",null,Q.filter(P=>P.fieldLink).map(P=>w.createElement("section",{className:"sd-panel sd-line",key:P.name},w.createElement("div",null,w.createElement("h3",null,P.name," \xB7 \u5DF2\u5173\u8054\u5355\u5E93\u65B9\u6848"),w.createElement("small",null,"\u4EE5\u5206\u4E95\u65B9\u6848\u9010\u65E5\u5408\u8BA1\u4E3A\u4E0A\u9650\uFF0C\u5E93\u7FA4\u6539\u53D8\u914D\u91CF\u540E\u9700\u6309\u539F\u8282\u70B9\u548C\u4E95\u8FB9\u754C\u590D\u7B97\u3002")),w.createElement("button",{disabled:l||!X,onClick:()=>{let F=X.days.map(I=>Math.abs(I.sites.find(U=>U.name===P.name.trim())?.flow??0));a({link:P.fieldLink,targets:F,name:P.name})}},"\u56DE\u4F20\u5206\u4E95\u6821\u6838"))),w.createElement("div",{className:"sd-line"},w.createElement("div",{className:"sd-tabs"},w.createElement("button",{"aria-pressed":!M,onClick:()=>S(!1)},"\u8C03\u5EA6\u603B\u89C8"),w.createElement("button",{"aria-pressed":M===!0,onClick:()=>S(!0)},"\u7B56\u7565\u6BD4\u9009"),w.createElement("button",{"aria-pressed":M==="outage",onClick:()=>S("outage")},"N\u22121 \u6821\u6838"),w.createElement("button",{"aria-pressed":M==="replay",onClick:()=>S("replay")},"\u52A8\u6001\u590D\u7B97")),w.createElement("select",{"aria-label":"\u8C03\u5EA6\u7B56\u7565",value:b,onChange:P=>Lt(P.target.value)},Object.entries(Ft).filter(([P])=>!r||r.results.some(F=>F.id===P)).map(([P,F])=>w.createElement("option",{key:P,value:P},F)))),r?w.createElement(Ne,{report:r,policy:b,choose:Lt,index:h,select:z,compare:M,editSite:P=>Mt(o.sites.findIndex(F=>F.name.trim()===P)),outage:(P,F)=>{let I={...o,name:o.name.slice(0,58)+" \xB7 \u7B2C"+(F+1)+"\u65E5\u505C\u5E93",sites:o.sites.map(U=>{if(U.name.trim()!==P)return U;let jt=Array.from({length:Math.max(U.availability.length,F+1)},(St,Wt)=>Wt===F?0:U.availability[Wt]??100);return{...U,availability:jt}})};nt(I),S(!1),q(I)},open:()=>f({kind:"audit"})}):w.createElement("section",{className:"sd-empty"},w.createElement("h2",null,l?"\u6B63\u5728\u8BA1\u7B97\u8C03\u5EA6\u65B9\u6848\u2026":"\u53C2\u6570\u5DF2\u66F4\u65B0"),w.createElement("p",null,l?"\u6B63\u5728\u6821\u6838\u5404\u5E93\u9010\u65E5\u80FD\u529B\u4E0E\u5E93\u5B58\u5E73\u8861":"\u8FD0\u884C\u4F18\u5316\u4EE5\u751F\u6210\u65B0\u7684\u5206\u5E93\u3001\u5206\u4E95\u8BA1\u5212\u4E0E\u7B56\u7565\u5BF9\u7167\u3002"),!l&&w.createElement("button",{className:"sd-primary",onClick:()=>q()},"\u8FD0\u884C\u4F18\u5316")))),x&&w.createElement(Xe,{close:et,title:{scenario:"\u8C03\u5CF0\u573A\u666F\u4E0E\u8FB9\u754C",asset:o.sites[x.i]?.name||"\u6DFB\u52A0\u50A8\u6C14\u5E93",library:"\u65B9\u6848\u5E93",export:"\u5BFC\u51FA\u65B9\u6848",audit:"\u6A21\u578B\u4E0E\u7EA6\u675F\u6838\u9A8C"}[x.kind]},_t,x.kind==="scenario"&&w.createElement(ke,{plan:o,apply:nt}),x.kind==="asset"&&w.createElement(we,{initial:o.sites[x.i],apply:P=>bt(x.i,P),remove:o.sites.length>1&&o.sites[x.i]?()=>{window.confirm("\u4ECE\u5F53\u524D\u8349\u7A3F\u79FB\u9664\u8BE5\u5E93\u53CA\u5176\u4E95\u7EC4\uFF1F")&&bt(x.i,null)}:null}),x.kind==="library"&&w.createElement(w.Fragment,null,w.createElement("div",{className:"sd-actions"},w.createElement("button",{onClick:()=>{(!E||window.confirm("\u653E\u5F03\u672A\u4FDD\u5B58\u53C2\u6570\u5E76\u65B0\u5EFA\uFF1F"))&&nt({name:"\u65B0\u5EFA\u65B9\u6848",standard:"",start:new Date().toLocaleDateString("sv-SE"),sites:[Ot("\u50A8\u6C14\u5E93 1")],demand:[0],margin:0,peak:0,economy:50})}},"\u65B0\u5EFA\u7A7A\u767D\u65B9\u6848"),w.createElement("button",{onClick:()=>Tt(te())},"\u6253\u5F00\u5408\u6210\u793A\u4F8B"),w.createElement("button",{onClick:()=>L.current.click()},"\u5BFC\u5165\u65B9\u6848 JSON"),w.createElement("input",{type:"file",hidden:!0,ref:L,accept:".json",onChange:async P=>{let F=P.target.files[0];if(P.target.value="",!!F)try{if(F.size>12e6)throw Error("\u6587\u4EF6\u8D85\u8FC7 12 MB");let I=JSON.parse(await F.text()),U=I.plan||I;if(!U?.sites||!U.demand&&!U.mode)throw Error("\u8BF7\u9009\u62E9\u8C03\u5CF0\u65B9\u6848 JSON");if(E&&!window.confirm("\u66FF\u6362\u672A\u4FDD\u5B58\u7684\u53C2\u6570\uFF1F"))return;pt(async()=>{let jt=await wt("/validate",U);return()=>Ct(jt)})}catch(I){s(I)}}})),w.createElement("h3",null,"\u5F53\u524D\u4E13\u5BB6\u7684\u65B9\u6848\u5FEB\u7167"),!J.length&&w.createElement("p",null,"\u6682\u65E0\u5DF2\u4FDD\u5B58\u65B9\u6848\u3002"),J.map(P=>w.createElement("div",{key:P.id,className:"sd-line sd-case"},w.createElement("strong",null,P.name),w.createElement("small",null,new Date(P.saved).toLocaleString()),w.createElement("button",{disabled:l,onClick:()=>Vt(P.id)},"\u6253\u5F00")))),x.kind==="export"&&w.createElement("div",{className:"sd-actions"},w.createElement("button",{onClick:()=>vt(o.name+".json",JSON.stringify({plan:o,report:r,policy:b},null,2))},"\u65B9\u6848\u4E0E\u5168\u90E8\u7ED3\u679C JSON"),w.createElement("button",{disabled:!X,onClick:()=>ve(o,X)},"\u5F53\u524D\u7B56\u7565\u5206\u4E95\u8BA1\u5212 CSV")),x.kind==="audit"&&w.createElement(w.Fragment,null,!r&&w.createElement("p",null,"\u8FD0\u884C\u540E\u53EF\u67E5\u770B\u5404\u5E93\u7F3A\u5931\u6570\u636E\u4E0E\u9884\u6D4B\u56DE\u9000\u60C5\u51B5\u3002"),r?.notes.map((P,F)=>w.createElement("div",{key:F},w.createElement("h3",null,P.site),w.createElement("ul",null,P.items.map((I,U)=>w.createElement("li",{key:U},I))))),w.createElement("h3",null,"\u8BA1\u7B97\u53E3\u5F84"),w.createElement("p",null,"\u6309\u65E5\u51C0\u6D41\u91CF\u5355\u5411\u8C03\u5EA6\uFF0C\u7EDF\u4E00\u6807\u51B5\u3002\u5E93\u5B58\u53D8\u5316 = \u6CE8\u5165 \u2212 \u91C7\u51FA\uFF0C\u672A\u8BA1\u635F\u8017\u3002\u538B\u529B\u6309\u671F\u521D\u538B\u529B + \u5E93\u5B58\u53D8\u5316 \xD7 \u659C\u7387\u8FD1\u4F3C\u3002\u4E95\u3001\u5E93\u3001\u9884\u6D4B\u3001\u652F\u7EBF\u53D6\u6709\u6548\u4E0A\u9650\u7684\u6700\u5C0F\u503C\uFF0C\u4E58\u53EF\u7528\u7387\u4E0E\u9884\u7559\u540E\u6BD4\u4F8B\uFF0C\u518D\u53D7\u5E93\u5B58\u3001\u538B\u529B\u548C\u5E72\u7EBF\u9650\u5236\u3002\u7BA1\u7F51\u91C7\u7528\u8F93\u9001\u9650\u989D\uFF0C\u672A\u6C42\u89E3\u77AC\u6001\u6C34\u529B\u3002"),w.createElement("p",null,"HiGHS \u7EBF\u6027\u89C4\u5212\u5148\u6700\u5927\u5316 \u03A3 (1 + \u9AD8\u5CF0\u7CFB\u6570 \xD7 \u5F53\u65E5\u7EDD\u5BF9\u9700\u6C42 / \u5CF0\u503C) \xD7 \u5B8C\u6210\u91CF\uFF0C\u518D\u6309\u6743\u91CD\u6700\u5C0F\u5316\u8D39\u7528\u4E0E\u6BCF\u65E5\u6700\u5927\u5E93\u8D1F\u8F7D\u7684\u5747\u503C\u7EC4\u5408\u3002\u8D39\u7528\u7528\u6BCF\u65E5\u76EE\u6807\u91CF\u4E58\u6700\u9AD8\u5355\u4EF7\u7684\u5468\u671F\u603B\u548C\u5F52\u4E00\u5316\u3002\u8D1F\u8F7D\u5206\u6BCD\u4E3A\u964D\u989D\u540E\u80FD\u529B\u3002\u4E95\u9644\u52A0\u8D39\u751F\u6548\u65F6\u540C\u65F6\u4F18\u5316\u4E95\u91CF\uFF0C\u5E76\u5C06\u6BCF\u5E93\u6700\u9AD8\u4E95\u8D1F\u8F7D\u6309\u5E93\u6570\u5E73\u5747\u540E\u8BA1\u5165\u8D1F\u8F7D\u76EE\u6807\u3002\u5176\u4F59\u4E95\u7EC4\u53CA\u6BD4\u4F8B\u57FA\u51C6\u6309\u53EF\u7528\u4E95\u9650\u6BD4\u4F8B\u5206\u914D\u3002"),w.createElement("p",null,"\u793A\u4F8B\u4E3A\u5408\u6210\u6570\u636E\u3002\u7ED3\u679C\u7528\u4E8E\u65B9\u6848\u7B5B\u9009\uFF0C\u9700\u7ED3\u5408\u52A8\u6001\u6A21\u62DF\u3001\u8BBE\u5907\u5DE5\u51B5\u53CA\u73B0\u573A\u5B89\u5168\u8FB9\u754C\u590D\u6838\u3002"),r&&w.createElement("small",null,"\u6C42\u89E3\u7248\u672C ",r.version,"\u3000\u8F93\u5165 SHA-256 ",r.digest))))}function mn(){let[t,n]=Y(null),[u,a]=Y([]),[o,p]=Y(""),[r,k]=Y(!1),x=Gt(null),[f,h]=Y(null),[z,b]=Y(null);return Ut(()=>{let j=!0;return wt("/fields").then(M=>{j&&(a(M),k(!M.length),n(M.length?"single":"multi"))}).catch(M=>{j&&(p(M.message),k(!0),n("multi"))}),()=>{j=!1}},[]),t?w.createElement(w.Fragment,null,r&&w.createElement("div",{style:{height:"100%",display:t==="multi"?"block":"none"}},w.createElement(pn,{single:()=>n("single"),key:z?.key||"multi",initial:z?.plan,group:x,returnField:j=>{h(j),n("single")}})),w.createElement("div",{style:{height:"100%",display:t==="single"?"block":"none"}},w.createElement(_e,{active:t==="single",initialError:o,library:u,list:a,group:x,incoming:f,delivered:()=>h(null),join:(j,M)=>{b({plan:j,key:M}),k(!0),n("multi")},back:()=>{k(!0),n("multi")},request:wt,css:qt,Modal:Xe}))):w.createElement("div",null,"\u6B63\u5728\u8BFB\u53D6\u8C03\u5CF0\u5DE5\u7A0B\u2026")}function un(){let t=Kt.host.useSelectedAgent?.()?.id||"default";return w.createElement(mn,{key:t})}Kt.registerRoutes("storage-dispatch",[{path:"/apps/storage-dispatch",component:un,label:"\u50A8\u6C14\u5E93\u667A\u80FD\u534F\u540C\u8C03\u5CF0",icon:"\u223F"}]);})();
