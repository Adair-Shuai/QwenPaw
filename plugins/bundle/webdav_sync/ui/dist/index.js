"use strict";(()=>{var m=window.QwenPaw,e=m.host.React;function z(){let t=m.host.getApiUrl("/webdav-sync/settings"),n=m.host.getApiToken();return()=>m.host.getApiUrl("/webdav-sync/settings")===t&&m.host.getApiToken()===n}function L(t,n=m.menu.snapshot()){return n.some(s=>t.includes(s.id)||t.includes(s.route||"")||s.__children&&L(t,s.__children))}var g=class extends Error{constructor(n,s){super(n),this.field=s}},U=class extends g{};function G(t){let n=t?.config;if(!Array.isArray(t?.agents)||!Array.isArray(n?.agent_ids)||!Array.isArray(n.scopes)||typeof n.revision!="string"||typeof n.url!="string"||typeof n.username!="string"||typeof n.folder!="string")throw new g("读取设置失败，请重新读取。");return t}function H(t,n){return t.url===n.url&&t.username===n.username&&t.folder===n.folder&&JSON.stringify(t.agent_ids)===JSON.stringify(n.agent_ids)&&JSON.stringify(t.scopes)===JSON.stringify(n.scopes)}function Q(t,n){let{url:s,username:o,folder:i,interval_minutes:c,scopes:r,agent_ids:l,revision:d,password:w,passphrase:P}=t;return{url:s,username:o,folder:i,interval_minutes:c,scopes:r,agent_ids:l,revision:d,password:w||void 0,passphrase:n?void 0:P||void 0}}function te(t,n,s,o){let i=s.items.find(r=>r.agent_id===n.agent_id&&r.path===n.path);if(!i&&!s.unchanged)throw new g("无法核实该文件的状态，请重新预览。");let c=o&&(i?.action==="upload"||i?.action==="download");return{...t,items:t.items.flatMap(r=>r!==n?r:i?[{...i,applied:c}]:[]),at:o?t.at:s.at,unchanged:t.unchanged+(i?0:1)}}function B(){let[t,n]=e.useState(null),[s,o]=e.useState(null),[i,c]=e.useState(null),[r,l]=e.useState(),[d,w]=e.useState(""),[P,E]=e.useState(!1),[A,x]=e.useState(null),[R,I]=e.useState(null),_=e.useRef(),y=e.useRef(),k=e.useRef(),N=A??t?.last;function ee(u){i||!s||(o({...s,...u}),w(""),l(void 0),I(null))}function O(){y.current?.abort(),y.current=void 0,k.current=void 0,_.current=void 0,n(null),o(null),c(null),I(null),w(""),x(null)}async function W(u,f){if(y.current)return;if(_.current&&!_.current()){O(),l(new g("服务或账号已切换，请重新读取设置。"));return}let S=_.current=z(),C=y.current=new AbortController,{signal:j}=C;c(u),w(""),l(void 0),I(null);async function M(b,v){let p=await m.host.fetch("/webdav-sync/"+b,{method:v?b==="settings"?"PUT":"POST":"GET",headers:v?{"Content-Type":"application/json"}:void 0,body:v?JSON.stringify(v):void 0,signal:j,cache:"no-store"}),h=await p.json().catch(()=>null);if(j.aborted||!S())throw new Error;if(!p.ok){let a=h?.detail;throw p.status===401&&a?.field!=="password"||p.status===403||a?.code==="owner"||a?.code==="scope_changed"?new U(typeof a?.message=="string"?a.message:"控制台授权已变化，请重新登录并读取设置。"):new g(typeof a?.message=="string"?a.message:"请求失败（HTTP "+p.status+"），请检查插件状态。",typeof a?.field=="string"?a.field:void 0)}if(!h)throw new Error;return h}try{if(u==="save"||u==="disconnect"){if(!s||!t)return;if(u==="disconnect"){if(T||t.running||!t.config.revision)return;await M("disconnect",{revision:t.config.revision}),k.current="disconnect"}else{let p=G(await M("settings",Q(s,!1)));k.current=p.config}o(null),n(null),x(null)}if(u==="load"||u==="save"||u==="disconnect"){let p=G(await M("settings"));o(p.config);let h=k.current;if(k.current=void 0,x(null),n(p),h==="disconnect"){let a=p.config;if(a.revision!==""||a.has_password!==!1||a.has_passphrase!==!1||a.interval_minutes!==0||a.username!==""||a.agent_ids.length>0)throw new g("未能确认连接已断开。已重新读取设置，请核对当前账号和目录。");E(!1),w("已断开本机连接并关闭定时同步。")}else if(h){let a=p.config;if(a.revision!==h.revision||!H(a,h)||a.interval_minutes!==h.interval_minutes||!a.has_password||!a.has_passphrase)throw new g("设置已变化，已重新读取。请核对同步对象。");if(!p.last&&t&&N&&H(t.config,a)){let q=N.items.filter(D=>D.action==="error"||D.action==="conflict");if(q.length){let D={...N,items:q};A?x(D):n({...p,last:D})}}w("设置已生效。"),E(!1)}return}if(!s||!t)return;if(u==="test"){if((await M("test",Q(s,!0))).ok!==!0)throw new g("无法确认连接状态，请重新测试。");w("连接测试通过。");return}let{revision:b}=t.config,v=await M(u,f?{revision:b,agent_id:f.item.agent_id,path:f.item.path,token:f.item.token,choice:f.choice}:{revision:b});if(!Array.isArray(v.items))throw new g("未收到同步结果，请刷新状态。");if(f&&N){if(v.error)throw new g(v.error);let p=te(N,f.item,v,!!A);A?x(p):n({...t,last:p}),v.items.every(a=>a.action==="upload"||a.action==="download")&&w("已处理 "+f.item.agent_id+" / "+f.item.path+"。")}else u==="preview"?x(v):(x(null),n({...t,last:v}))}catch(b){if(j.aborted||!S())return;if(b instanceof U){O(),E(!1),l(b);return}let v=k.current==="disconnect"?new g("已提交断开请求，暂时无法确认是否生效。请重新读取设置。"):k.current?new g("已提交设置，暂时无法确认是否生效。请重新读取设置。"):b instanceof g?b:new g("未收到有效响应，请检查连接并刷新状态。");l(v),v.field&&E(!0)}finally{y.current===C&&(y.current=void 0,c(null),S()||(O(),l(new g("服务或账号已切换，请重新读取设置。"))))}}e.useEffect(()=>{let u=()=>{O(),W("load")},f=()=>{_.current&&!_.current()&&u()};u();let S=["qwenpaw:auth-changed","qwenpaw:api-base-changed","qwenpaw:workspace-changed"];return S.forEach(C=>window.addEventListener(C,u)),window.addEventListener("storage",f),window.addEventListener("focus",f),()=>{y.current?.abort(),y.current=void 0,S.forEach(C=>window.removeEventListener(C,u)),window.removeEventListener("storage",f),window.removeEventListener("focus",f)}},[]);let T=JSON.stringify(s)!==JSON.stringify(t?.config??null),V=!!i||!!t?.running,ne=!T&&!V&&!!s?.has_password&&!!s.has_passphrase;return e.useEffect(()=>{if(!t?.running||i||T||r)return;let u=window.setTimeout(()=>void W("load"),1800);return()=>window.clearTimeout(u)},[t,i,T,r]),{settings:t,draft:s,edit:ee,locked:V,ready:ne,dirty:T,busy:i,pending:R,setPending:I,expanded:P,setExpanded:E,notice:d,problem:r,report:N,preview:A,run:W}}var F=`.wdv {
  --wdv-line: var(--settings-line, var(--app-border, #d9dce1));
  --wdv-muted: var(--settings-secondary, var(--app-text-secondary, #64748b));
  --wdv-accent: var(--app-action-bg, var(--app-accent, #176755));
  --wdv-warn: var(--app-error-text, #b63823);
  color: var(--settings-ink, var(--app-text));
  min-width: 0;
  width: 100%;
  overflow-wrap: anywhere;
  line-height: 1.55;
  container-type: inline-size;
}
.wdv,
.wdv * {
  box-sizing: border-box;
}
.wdv-standalone {
  height: 100%;
  max-width: 900px;
  overflow: auto;
  margin: auto;
  padding: clamp(16px, 4vw, 42px);
}
.wdv h1 {
  margin: 0;
  font-size: 2em;
}
.wdv h2 {
  font-size: 1.15em;
  margin: 24px 0 10px;
}
.wdv p {
  margin: 3px 0 0;
}
.wdv p,
.wdv time,
.wdv small,
.wdv-state {
  color: var(--wdv-muted);
  font-size: 0.92em;
}
.wdv small {
  display: block;
}
.wdv-body {
  border: 1px solid var(--wdv-line);
  border-radius: 9px;
  padding: 14px 16px;
}
.wdv-bar,
.wdv-actions,
.wdv-item,
.wdv-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.wdv-bar,
.wdv-item {
  justify-content: space-between;
}
.wdv-actions {
  justify-content: flex-end;
}
.wdv button,
.wdv input:not([type="checkbox"]),
.wdv select {
  font: inherit;
  color: inherit;
  background: var(--app-surface, transparent);
  border: 1px solid var(--wdv-line);
  border-radius: 7px;
  padding: 5px 11px;
  line-height: 1.5;
  min-height: 32px;
}
.wdv button,
.wdv select,
.wdv input[type="checkbox"] {
  cursor: pointer;
}
.wdv button:enabled:hover {
  border-color: currentColor;
}
.wdv a,
.wdv button.wdv-link {
  color: var(--app-action-link, var(--wdv-accent));
  background: none;
  border: none;
  padding: 0;
}
.wdv button.wdv-link:enabled:hover {
  text-decoration: underline;
}
.wdv .wdv-primary {
  background: var(--wdv-accent);
  color: var(--app-action-fg, #fff);
  border-color: transparent;
}
.wdv .wdv-primary:enabled:hover {
  filter: brightness(1.1);
}
.wdv :disabled {
  opacity: 0.62;
  cursor: default;
}
.wdv :focus-visible {
  outline: 2px solid var(--wdv-accent);
  outline-offset: 2px;
}
.wdv input[aria-invalid="true"] {
  border-color: var(--wdv-warn);
}
.wdv [role="alert"],
.wdv .wdv-warn,
.wdv [data-action="conflict"],
.wdv [data-action="error"] {
  color: var(--wdv-warn);
}
.wdv [role="status"] {
  color: var(--app-success-text, #168261);
}
.wdv-body > :is(p, button, .wdv-bar):not(:first-child) {
  margin-top: 12px;
}
.wdv-editor,
.wdv-result {
  margin: 14px 0 0;
  padding: 14px 0 0;
  border: 0;
  border-top: 1px solid var(--wdv-line);
  min-width: 0;
}
.wdv-editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.wdv-editor > p {
  margin: -4px 0 0;
}
.wdv-grid,
.wdv-agents {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 18px;
}
.wdv-grid input:not([type="checkbox"]),
.wdv select {
  min-width: 0;
  width: 100%;
  display: block;
  margin-top: 4px;
}
.wdv-agents {
  grid-template-columns: repeat(auto-fill, minmax(min(155px, 100%), 1fr));
  max-height: 170px;
  overflow: auto;
  padding: 5px;
}
.wdv-check,
.wdv-agents label {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
}
.wdv input[type="checkbox"] {
  accent-color: var(--wdv-accent);
  margin: 4px 0 0;
  flex: none;
}
.wdv-stats {
  gap: 16px;
  margin: 8px 0;
  font-variant-numeric: tabular-nums;
}
.wdv-item {
  border-top: 1px solid var(--wdv-line);
  padding: 10px 0;
}
.wdv-item > div:first-child {
  flex: 1 1 200px;
  min-width: 0;
}
.wdv-item:last-child {
  padding-bottom: 0;
}
.wdv-disconnect {
  flex-basis: 100%;
  border: 1px solid var(--wdv-line);
  border-radius: 8px;
  padding: 12px;
}
.wdv-disconnect .wdv-actions {
  margin-top: 10px;
}
.wdv [data-action] {
  font-weight: 600;
  margin-right: 5px;
}
@container (max-width:520px) {
  .wdv-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .wdv-actions {
    justify-content: flex-start;
  }
  .wdv-body {
    padding: 12px;
  }
}
`;var $="https://dav.jianguoyun.com/dav/",K=[[0,"仅手动"],[15,"每 15 分钟"],[30,"每 30 分钟"],[60,"每小时"],[360,"每 6 小时"],[1440,"每 24 小时"]],re=[["memory","长期记忆","MEMORY.md 和 memory/ 中的 Markdown 文件"],["files","共享文档","工作区 WebDAV/ 中的常用文档和图片，单文件最多 16 MiB"],["chats","控制台会话","只同步用户和助手的可见文本，拉取为可续聊的副本，不含工具和附件"],["profile","智能体指令与资料","AGENTS.md、SOUL.md、USER.md 和 PROFILE.md，仅与可信设备共享"]],ie={upload:"上传",download:"下载",conflict:"冲突",error:"失败"};function Y(t,n){return t.includes(n)?t.filter(s=>s!==n):[...t,n]}function oe({model:t}){let n=t.settings.config,s=t.draft,o=!n.has_password||s.username!==n.username||s.url!==n.url,i=[...t.settings.agents];for(let r of s.agent_ids)i.some(l=>l.id===r)||i.push({id:r,name:"当前不可用"});function c(r,l,d=""){let w=r==="password"||r==="passphrase";return e.createElement("label",null,l,e.createElement("input",{name:r,type:w?"password":"text",autoComplete:w?"new-password":"off",spellCheck:!1,value:s[r]||"",placeholder:d,"aria-invalid":t.problem?.field===r,onChange:P=>t.edit({[r]:P.target.value,...(r==="url"||r==="username")&&{password:void 0}})}))}return e.createElement("fieldset",{className:"wdv-editor",disabled:t.locked,id:"webdav-editor"},e.createElement("div",{className:"wdv-bar","data-settings-target":"webdav-account"},e.createElement("strong",null,"连接网盘"),s.url===$?e.createElement("a",{href:"https://help.jianguoyun.com/?p=2064",target:"_blank",rel:"noreferrer"},"获取坚果云应用密码 ↗"):e.createElement("button",{className:"wdv-link",onClick:()=>t.edit({url:$,password:void 0})},"填入坚果云地址")),e.createElement("div",{className:"wdv-grid"},c("url","WebDAV 服务器地址","https://"),c("folder","远端目录","QwenPaw"),c("username","账号","网盘账号或邮箱"),c("password","应用密码",o?"请使用网盘生成的应用密码":"已保存，留空沿用")),e.createElement("div",{className:"wdv-bar"},e.createElement("button",{onClick:()=>t.run("test")},t.busy==="test"?"测试中…":"测试连接")),e.createElement("div",{className:"wdv-grid"},c("passphrase","同步加密口令",s.has_passphrase?"已保存，留空沿用":"自设至少 10 个字符，与应用密码不同"),e.createElement("label",null,"自动同步",e.createElement("select",{name:"interval_minutes",value:s.interval_minutes,onChange:r=>t.edit({interval_minutes:Number(r.target.value)})},K.map(([r,l])=>e.createElement("option",{value:r,key:r},l))))),e.createElement("p",null,"各设备使用相同的远端目录、智能体 ID 和加密口令。请妥善保存口令，遗失后无法解密云端数据。"),n.has_passphrase&&s.passphrase&&e.createElement("p",{className:"wdv-warn",role:"status"},"已有云端目录需使用原口令。更换口令请先保存原口令，再选择新的空目录，旧文件不会自动重新加密。"),e.createElement("strong",null,"选择智能体"),e.createElement("div",{className:"wdv-agents",role:"group","aria-label":"选择智能体"},i.length===0&&e.createElement("p",null,"当前没有可同步的智能体。"),i.map(r=>e.createElement("label",{key:r.id},e.createElement("input",{type:"checkbox",name:"agent_ids",checked:s.agent_ids.includes(r.id),onChange:()=>t.edit({agent_ids:Y(s.agent_ids,r.id)})}),e.createElement("span",null,r.name||r.id,r.name&&r.name!==r.id&&e.createElement("small",null,r.id))))),e.createElement("strong",null,"同步内容"),e.createElement("div",{className:"wdv-grid",role:"group","aria-label":"同步内容"},re.map(([r,l,d])=>e.createElement("label",{key:r,className:"wdv-check"},e.createElement("input",{type:"checkbox",name:"scopes",checked:s.scopes.includes(r),onChange:()=>t.edit({scopes:Y(s.scopes,r)})}),e.createElement("span",null,l,e.createElement("small",null,d))))),e.createElement("div",{className:"wdv-actions"},e.createElement("button",{onClick:()=>{t.edit({...n,password:void 0,passphrase:void 0}),t.setExpanded(!1)}},"取消"),e.createElement("button",{className:"wdv-primary",disabled:!t.dirty&&t.problem?.field!=="agent_ids",onClick:()=>t.run("save")},"保存设置")))}function ae({model:t,item:n}){if(!n.token)return null;let s=n.action==="error"&&n.code==="branches";if(t.preview&&n.action==="error")return e.createElement("button",{disabled:!t.ready,onClick:()=>t.run("preview")},"重新预览");if(n.action==="error"&&!s)return e.createElement("button",{disabled:!t.ready,onClick:()=>t.run("resolve",{item:n,choice:"retry"})},"仅重试此项");if(n.action!=="conflict"&&!s)return null;let o=t.pending;return o?.item===n?e.createElement("div",{className:"wdv-actions"},e.createElement("span",null,o.choice==="local"?"立即上传本地版本，更新云端？":"立即下载云端版本，保留本地副本？"),e.createElement("button",{onClick:()=>t.setPending(null)},"取消"),e.createElement("button",{className:"wdv-primary",disabled:!t.ready,onClick:()=>t.run("resolve",o)},"确认处理")):e.createElement("div",{className:"wdv-actions"},e.createElement("button",{disabled:!t.ready,onClick:()=>t.setPending({item:n,choice:"local"})},"采用本地"),!s&&e.createElement("button",{disabled:!t.ready,onClick:()=>t.setPending({item:n,choice:"remote"})},"采用云端"))}function de({model:t}){let n=t.report,[s,o]=e.useState(!1),i={upload:0,download:0,conflict:0,error:0},c=0,r=[],l=[];for(let d of n.items)d.applied?c++:i[d.action]++,(d.action==="error"||d.action==="conflict"?r:l).push(d);return e.createElement("div",{className:"wdv-result"},e.createElement("div",{className:"wdv-bar"},e.createElement("strong",null,t.preview?"变更预览":"上次同步"),e.createElement("time",{dateTime:n.at},new Date(n.at).toLocaleString())),n.error?e.createElement("p",{role:"alert"},n.error):e.createElement("div",{className:"wdv-stats"},e.createElement("span",null,t.preview?"待上传":"上传"," ",i.upload),e.createElement("span",null,t.preview?"待下载":"下载"," ",i.download),e.createElement("span",null,"未变 ",n.unchanged),c>0&&e.createElement("span",null,"已执行 ",c),!!i.conflict&&e.createElement("span",{className:"wdv-warn"},"冲突 ",i.conflict),!!i.error&&e.createElement("span",{className:"wdv-warn"},"失败 ",i.error)),r.length>0&&e.createElement("p",null,"同步会跳过冲突项。请核对文件后逐项处理。"),[...r,...l.slice(0,s?void 0:5)].map(d=>e.createElement("div",{className:"wdv-item",key:JSON.stringify([d.agent_id,d.path])},e.createElement("div",null,e.createElement("span",{"data-action":d.action},d.applied&&"已",ie[d.action])," ",t.settings?.agents.find(w=>w.id===d.agent_id)?.name," (",d.agent_id,") / ",d.path,d.detail&&e.createElement("small",null,d.detail)),e.createElement(ae,{model:t,item:d}))),l.length>5&&e.createElement("button",{className:"wdv-link",onClick:()=>o(!s)},s?"收起明细":"查看全部 "+l.length+" 项传输"))}function le({model:t}){let[n,s]=e.useState(!1),o=t.settings.config;return n?e.createElement("div",{role:"group","aria-label":"断开 WebDAV 连接",className:"wdv-disconnect"},e.createElement("strong",null,"断开本机与 ",o.username," 的连接？"),e.createElement("p",null,"将关闭定时同步，并清除本机保存的连接设置、应用密码和加密口令。两端文件、同步记录和本地副本均会保留。请先在别处保存加密口令。"),e.createElement("div",{className:"wdv-actions"},e.createElement("button",{onClick:()=>s(!1)},"取消断开"),e.createElement("button",{className:"wdv-warn",onClick:()=>t.run("disconnect")},"确认断开"))):e.createElement("button",{className:"wdv-link",onClick:()=>{t.setPending(null),s(!0)}},"断开连接")}function J({standalone:t=!1}){let n=B(),s=n.settings?.config,o=e.useRef(null);e.useEffect(()=>{let r=n.problem?.field;r&&/^[a-z_]+$/.test(r)&&o.current?.querySelector('[name="'+r+'"]')?.focus()},[n.problem]);let i=s?.has_password&&s.has_passphrase,c=n.busy==="save"?"保存并复查中…":n.busy==="disconnect"?"正在断开并复查…":n.busy==="load"?"正在读取…":n.busy==="preview"?"正在预览…":n.busy==="sync"||n.settings?.running?"同步中…":n.busy==="resolve"?"正在处理…":n.dirty?"尚未保存":i?K.find(([r])=>r===s.interval_minutes)?.[1]:"尚未配置";return e.createElement("section",{ref:o,className:"wdv"+(t?" wdv-standalone":""),"aria-label":"WebDAV 云同步"},e.createElement("style",null,F),t&&e.createElement("h1",null,"UGSci 设置"),e.createElement("h2",null,"WebDAV 云同步"),e.createElement("div",{className:"wdv-body"},e.createElement("div",{className:"wdv-bar"},e.createElement("div",null,e.createElement("strong",null,i?"远端目录 · "+s.folder:"坚果云或其他 WebDAV 服务"),e.createElement("p",null,"双向增量同步，不传播删除。覆盖本地文件前保留副本。")),e.createElement("div",{className:"wdv-actions"},e.createElement("span",{className:"wdv-state","aria-live":"polite"},c),s&&e.createElement("button",{"aria-controls":"webdav-editor","data-settings-open":"webdav-editor","aria-expanded":n.expanded,disabled:!!n.busy,onClick:()=>n.setExpanded(!n.expanded)},n.expanded?"收起设置":i?"编辑设置":"配置同步"))),n.expanded&&n.draft&&e.createElement(oe,{model:n}),n.problem&&e.createElement("p",{role:"alert"},n.problem.message),n.notice&&e.createElement("p",{role:"status"},n.notice),!s&&!n.busy&&e.createElement("button",{onClick:()=>n.run("load")},"重新读取设置"),s&&(s.revision||i||n.settings?.running||n.problem)&&e.createElement("div",{className:"wdv-bar"},e.createElement("div",{className:"wdv-actions"},e.createElement("button",{className:"wdv-link",disabled:!!n.busy||n.dirty,onClick:()=>n.run("load")},"刷新状态"),s.revision&&!n.dirty&&!n.locked&&e.createElement(le,{key:s.revision,model:n})),i&&e.createElement("div",{className:"wdv-actions"},e.createElement("button",{disabled:!n.ready,onClick:()=>n.run("preview")},"预览变更"),e.createElement("button",{disabled:!n.ready,className:"wdv-primary",onClick:()=>n.run("sync")},"立即同步"))),n.report&&!n.dirty&&e.createElement(de,{key:n.report.at,model:n})))}var X="webdav_sync";function Z(t,n){let s=new WeakMap;m.route.wrap(X,t,o=>(s.has(o)||s.set(o,n(o)),s.get(o)))}Z("ugsci.settings",t=>function(s){return e.createElement(e.Fragment,null,e.createElement(t,s),e.createElement(J))});Z("core.settings-center",t=>function(s){let o=(m.host.useLocation?.().pathname??window.location.pathname).replace(/\/$/,""),i=L(["uno.assistant"])?"/settings/ugsci/webdav":"/settings/ugsci";return!s.routeId&&o===i&&!L(["ugsci.settings","ugsci.experts","ugsci.storage-dynamics"])?e.createElement(J,{standalone:!0}):e.createElement(t,s)});m.settingsSearch?.register(X,[{id:"webdav-sync",routeId:"ugsci.settings",label:"WebDAV 云同步",groupPath:["UGSci 设置","云同步"],keywords:["坚果云","Nutstore","WebDAV","跨设备同步","加密口令"],target:{targetId:"webdav-account",surface:"webdav-editor"}}]);})();
