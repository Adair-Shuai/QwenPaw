(()=>{var K=window.QwenPaw.host.React,{useEffect:_a,useState:Ke}=K;function Ut({artifact:a,children:p}){return a.extension==="xlsx"?p:K.createElement(rn,{artifact:a},p)}function rn({artifact:a,children:p}){let[r,u]=Ke("print"),[h,s]=Ke([]),[c,m]=Ke(0),[g,b]=Ke(""),[o,N]=Ke(0),[w,f]=Ke(100);return _a(()=>{if(r!=="print")return;let y=new AbortController,$=[];return s([]),m(0),b(""),window.QwenPaw.host.fetch(a.printUrl+"?pages=true",{headers:a.agentId?{"X-Agent-Id":a.agentId}:{},signal:y.signal}).then(async x=>{if(!x.ok){let M=await x.json().catch(()=>({}));throw new Error(typeof M.detail=="string"?M.detail:"\u6253\u5370\u9884\u89C8\u6682\u4E0D\u53EF\u7528\uFF0C\u53EF\u5207\u6362\u6587\u5B57\u9884\u89C8\u6216\u4E0B\u8F7D Word \u67E5\u770B")}let{pages:_}=await x.json();if(!y.signal.aborted){if(!Number.isInteger(_)||_<1||_>40)throw new Error("\u672A\u83B7\u5F97\u6709\u6548\u7684 Word \u9875\u6570");m(_);for(let M=1;M<=_;M++){let F=await window.QwenPaw.host.fetch(a.printUrl+"?page="+M,{headers:a.agentId?{"X-Agent-Id":a.agentId}:{},signal:y.signal});if(!F.ok)throw new Error(`\u7B2C ${M} \u9875\u672A\u80FD\u6E32\u67D3\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8`);let z=await F.blob();if(y.signal.aborted)return;let j=URL.createObjectURL(z);$.push(j),s(q=>[...q,j])}}}).catch(x=>{y.signal.aborted||b(x.message||"\u6253\u5370\u9884\u89C8\u672A\u5B8C\u6210")}),()=>{y.abort(),$.forEach(x=>URL.revokeObjectURL(x))}},[a.id,a.printUrl,a.agentId,r,o]),K.createElement("div",{className:"df-print-preview"},K.createElement("div",{className:"df-print-toolbar"},K.createElement("div",null,K.createElement("button",{"aria-pressed":r==="print",onClick:()=>u("print")},"\u6253\u5370\u7248\u5F0F"),K.createElement("button",{"aria-pressed":r==="text",onClick:()=>u("text")},"\u6587\u5B57\u9884\u89C8")),r==="print"&&K.createElement("div",null,c>0&&K.createElement("span",null,"\u5171 ",c," \u9875"),K.createElement("select",{"aria-label":"\u9884\u89C8\u6BD4\u4F8B",value:w,onChange:y=>f(Number(y.target.value))},K.createElement("option",{value:100},"\u9002\u5408\u5BBD\u5EA6"),K.createElement("option",{value:125},"125%"),K.createElement("option",{value:150},"150%"),K.createElement("option",{value:200},"200%")))),r==="text"?K.createElement("div",{className:"df-text-preview"},p):g?K.createElement("div",{className:"df-preview-message",role:"alert"},K.createElement("p",null,g),K.createElement("button",{onClick:()=>N(y=>y+1)},"\u91CD\u65B0\u9884\u89C8")):h.length?K.createElement("div",{className:"df-print-scroll"},K.createElement("div",{className:"df-print-pages",style:{width:w+"%"}},h.map((y,$)=>K.createElement("figure",{key:$},K.createElement("figcaption",null,"\u7B2C ",$+1," \u9875"),K.createElement("img",{src:y,alt:a.title+` \xB7 \u6253\u5370\u7248\u5F0F \xB7 \u7B2C ${$+1} \u9875`}))),h.length<c&&K.createElement("p",{role:"status"},"\u6B63\u5728\u6392\u7248\u7B2C ",h.length+1," \u9875\u2026"))):K.createElement("div",{className:"df-preview-message",role:"status"},"\u6B63\u5728\u6392\u7248\u6253\u5370\u9875\u9762\u2026"))}function Ue({artifact:a}){let[p,r]=Ke(null),[u,h]=Ke(""),[s,c]=Ke(0);if(_a(()=>{let g=new AbortController;return r(null),h(""),window.QwenPaw.host.fetch("/workspace/convert-office",{method:"POST",headers:{"Content-Type":"application/json",...a.agentId?{"X-Agent-Id":a.agentId}:{}},signal:g.signal,body:JSON.stringify({url:a.binaryUrl,mime_type:a.mimeType})}).then(async b=>{let o=await b.json();if(!b.ok)throw new Error(typeof o.detail=="string"?o.detail:"\u6587\u4EF6\u9884\u89C8\u672A\u5B8C\u6210");g.signal.aborted||r(o)}).catch(b=>{g.signal.aborted||h(b.message||"\u6587\u4EF6\u9884\u89C8\u672A\u5B8C\u6210")}),()=>g.abort()},[a.id,a.binaryUrl,a.mimeType,a.agentId,s]),u)return K.createElement("div",{className:"df-preview-message",role:"alert"},K.createElement("p",null,u),K.createElement("button",{onClick:()=>c(g=>g+1)},"\u91CD\u65B0\u9884\u89C8"),K.createElement("p",null,"\u4E5F\u53EF\u4EE5\u4ECE\u6587\u4EF6\u6E05\u5355\u4E0B\u8F7D\u540E\u67E5\u770B\u3002"));if(!p)return K.createElement("div",{className:"df-preview-message",role:"status"},"\u6B63\u5728\u6253\u5F00\u6587\u4EF6\u2026");let m=p.engine==="officecli"?p.html:`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;color:#333;background:#fff;padding:24px 32px;line-height:1.7;max-width:900px;margin:0 auto}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #ddd;padding:8px 12px}img{max-width:100%;height:auto}h1{font-size:1.6em}h2{font-size:1.3em}.docx-page-break{border-top:2px dashed #ccc;margin:32px 0}</style></head><body>${p.html||""}</body></html>`;return K.createElement("iframe",{className:"df-office-frame",title:a.title,srcDoc:m,sandbox:p.engine==="officecli"?"allow-scripts":"allow-same-origin"})}var Ca=`.df-app {
  --df-bg: var(--app-bg);
  --df-paper: var(--app-surface);
  --df-text: var(--app-text);
  --df-muted: var(--app-text-secondary);
  --df-line: var(--app-border);
  --df-accent: var(--app-accent);
  display: flex;
  height: 100%;
  min-height: 500px;
  color: var(--df-text);
  background: var(--df-bg);
  font:
    14px/1.6 -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    "Microsoft YaHei",
    sans-serif;
}

.df-app * {
  box-sizing: border-box;
}
.df-app button,
.df-app input,
.df-app textarea {
  font: inherit;
}
.df-app button {
  border: 1px solid var(--df-line);
  border-radius: 6px;
  background: var(--df-paper);
  color: var(--df-text);
  padding: 7px 13px;
  cursor: pointer;
  transition: background 0.12s;
}
.df-app button:hover {
  background: var(--df-bg);
}
.df-app button:disabled {
  opacity: 0.45;
  cursor: default;
}
.df-app button:focus-visible,
.df-app input:focus,
.df-app textarea:focus {
  outline: 2px solid var(--df-accent);
  outline-offset: 2px;
}
.df-app .df-primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  border-color: var(--app-accent);
}
.df-app .df-primary:hover {
  background: var(--app-accent-hover);
}
.df-sidebar {
  width: 236px;
  flex-shrink: 0;
  border-right: 1px solid var(--df-line);
  padding: 24px 16px;
  display: flex;
  flex-direction: column;
  overflow: auto;
}
.df-brand {
  font-family: inherit;
  font-size: 22px;
  letter-spacing: 0.04em;
}
.df-brand span {
  display: block;
  font-family: inherit;
  font-size: 13px;
  letter-spacing: 0.15em;
  color: var(--df-muted);
  margin-top: 3px;
}
.df-new {
  margin: 27px 0;
}
.df-caption,
.df-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.df-caption {
  font-size: 13px;
  color: var(--df-muted);
  margin-bottom: 10px;
}
.df-sidebar nav {
  display: grid;
  gap: 5px;
  max-height: 50vh;
  overflow: auto;
}
.df-sidebar nav button {
  text-align: left;
  border-color: transparent;
  background: transparent;
  padding: 10px;
  overflow-wrap: anywhere;
}
.df-sidebar nav button[aria-current="page"] {
  background: var(--df-paper);
  border-color: var(--df-line);
}
.df-sidebar nav b {
  display: block;
  font-size: 13px;
  font-weight: 550;
}
.df-app small {
  font-size: 13px;
  color: var(--df-muted);
  display: block;
}
.df-sidebar-foot {
  margin-top: auto;
  padding-top: 35px;
  color: var(--df-muted);
  font-size: 13px;
}
.df-sidebar-foot p {
  margin: 8px 0 14px;
}
.df-sidebar-foot button {
  font-size: 13px;
  margin-bottom: 8px;
}
.df-main {
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding: 24px 28px 16px;
}
.df-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 20px;
}
.df-eyebrow {
  font-size: 13px;
  letter-spacing: 0.15em;
  color: var(--df-muted);
}
.df-app h1 {
  font-weight: 550;
  font-size: calc(24px * var(--app-font-scale, 1));
  margin: 7px 0;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.df-app h2 {
  font-size: 17px;
  margin: 0 0 8px;
  font-weight: 600;
}
.df-app h3 {
  font-size: 13px;
  font-weight: 600;
  margin: 0 0 14px;
}
.df-header p,
.df-section-head p {
  font-size: 13px;
  color: var(--df-muted);
  margin: 0;
}
.df-steps {
  display: flex;
  gap: 25px;
  border-bottom: 1px solid var(--df-line);
  margin-bottom: 22px;
}
.df-steps button {
  border: 0;
  background: transparent;
  border-radius: 0;
  padding: 7px 0 13px;
  color: var(--df-muted);
  border-bottom: 2px solid transparent;
  white-space: nowrap;
}
.df-steps button.active {
  color: var(--df-accent);
  border-bottom-color: var(--df-accent);
  font-weight: 600;
}
.df-steps span {
  font-size: 13px;
  margin-right: 7px;
  opacity: 0.6;
}
.df-content {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.df-paper {
  background: var(--df-paper);
  border: 1px solid var(--df-line);
  border-radius: 9px;
  padding: 25px;
  margin-bottom: 18px;
}
.df-import {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22px;
  max-width: 1100px;
  margin-top: 38px;
}
.df-drop {
  text-align: center;
  padding: 60px 25px;
  border-style: dashed;
}
.df-file-mark {
  font:
    12px/1.4 ui-monospace,
    monospace;
  border: 1px solid var(--df-line);
  border-radius: 5px;
  color: var(--df-accent);
  width: 50px;
  margin: 0 auto 25px;
  padding: 21px 4px;
}
.df-drop p {
  color: var(--df-muted);
  margin: 18px 0 28px;
}
.df-drop small {
  margin-top: 15px;
}
.df-import-note {
  padding: 32px;
}
.df-import-note h2 {
  margin: 10px 0 25px;
}
.df-import-note ol {
  padding-left: 20px;
}
.df-import-note li {
  padding-left: 7px;
  margin-bottom: 20px;
}
.df-import-note li p {
  font-size: 13px;
  color: var(--df-muted);
  margin: 5px 0;
}
.df-muted {
  font-size: 13px;
  color: var(--df-muted);
}
.df-edit-layout {
  max-width: 1120px;
  margin: 0 auto;
}
.df-section-head {
  margin-bottom: 22px;
}
.df-section-head h2 {
  margin: 0;
}
.df-section-head button {
  font-size: 13px;
  flex-shrink: 0;
}
.df-group {
  border-top: 1px solid var(--df-line);
  margin-top: 25px;
  padding-top: 22px;
}
.df-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 22px;
}
.df-plan-partners {
  grid-column: 1 / -1;
  display: grid;
  gap: 14px;
  min-width: 0;
}
.df-plan-partners > span {
  font-size: 13px;
  font-weight: 500;
}
.df-plan-partners > small {
  font-size: 13px;
  color: var(--df-muted);
}
.df-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  scroll-margin: 100px;
}
.df-field > span,
.df-recipient .df-field > label {
  font-size: 13px;
  font-weight: 500;
}
.df-field-label {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  min-height: 20px;
  font-size: 13px;
  font-weight: 500;
}
.df-field-label > label,
.df-field-label > span:not(.df-field-help) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.df-required {
  color: #d92d20;
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
}
.df-app[data-theme="dark"] .df-required {
  color: #ff8a80;
}
.df-field input,
.df-field textarea,
.df-field .df-reference-box {
  color: var(--df-text);
  background: var(--df-bg);
  border: 1px solid var(--df-line);
  border-radius: 5px;
  padding: 8px 10px;
  width: 100%;
  min-height: 40px;
}
.df-field .df-reference-box {
  display: block;
  box-sizing: border-box;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  text-decoration: none;
  line-height: 22px;
}
.df-reference-box:hover .df-reference-token,
.df-reference-box:focus-visible .df-reference-token,
a.df-reference-token:hover,
a.df-reference-token:focus-visible {
  text-decoration: underline;
  cursor: pointer;
}
.df-post-meeting form {
  display: grid;
  gap: 16px;
  margin-top: 16px;
}
.df-meeting-offers {
  overflow-x: auto;
}
.df-meeting-offers table {
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;
}
.df-meeting-offers th,
.df-meeting-offers td {
  padding: 6px;
  border-bottom: 1px solid var(--df-line);
  text-align: left;
  font-size: 13px;
}
.df-meeting-offers td.df-field {
  display: table-cell;
  min-width: 86px;
}
.df-field textarea {
  resize: vertical;
}
.df-field-paragraph {
  grid-column: 1 / -1;
}
.df-field-paragraph textarea,
.df-field-paragraph .df-reference-box {
  min-height: 192px;
  max-height: 640px;
  padding: 14px 16px;
  line-height: 1.85;
  background: var(--df-paper);
  border-color: var(--df-line);
  scrollbar-gutter: stable;
}
.df-field-paragraph .df-reference-box { overflow: auto; }
.df-field-paragraph + .df-field-paragraph {
  margin-top: 6px;
}
.df-field-compact textarea,
.df-field-compact .df-reference-box {
  min-height: 104px;
}
.df-follow-state {
  display: flex !important;
  align-items: center;
  gap: 10px;
}
.df-follow-state button {
  font-size: 13px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--df-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.df-field small {
  opacity: 0.7;
  word-break: break-all;
  font:
    10px ui-monospace,
    monospace;
}
.df-field .df-field-validation {
  color: var(--app-error-text, #b42318);
  font: inherit;
  opacity: 1;
  word-break: normal;
}
.df-field ul.df-field-validation {
  margin: 0;
  padding-inline-start: 18px;
}
.df-app .df-field input[aria-invalid="true"] {
  border-color: var(--app-error-text, #b42318);
}
.df-title-field {
  max-width: 550px;
}
.df-template {
  padding: 14px 0;
  border-top: 1px solid var(--df-line);
  position: relative;
}
.df-template-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
.df-template b {
  font-size: 13px;
  display: block;
  overflow-wrap: anywhere;
}
.df-template span {
  font-size: 13px;
  color: var(--df-muted);
  display: block;
  margin-top: 5px;
}
.df-template button {
  font-size: 13px;
  padding: 2px 7px;
  margin-top: 8px;
}
.df-edit-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
  border-top: 3px solid var(--df-accent);
}
.df-generation-plan h2 {
  margin-bottom: 10px;
}
.df-generation-plan p {
  color: var(--df-muted);
  font-size: 13px;
  margin: 0 0 4px;
}
.df-generation-plan b {
  font-size: 20px;
  font-weight: 600;
  color: var(--df-text);
  margin: 0 4px;
}
.df-next-action {
  min-width: 230px;
  text-align: center;
}
.df-next-action .df-primary {
  width: 100%;
  min-height: 44px;
  margin-bottom: 8px;
}
.df-next-action small {
  font-size: 13px;
}
.df-count {
  font-size: 13px;
  font-weight: 400;
  color: var(--df-muted);
  margin-left: 8px;
}
.df-recipient {
  border-top: 1px solid var(--df-line);
  padding: 18px 0;
}
.df-recipient-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.df-recipient-title b {
  font:
    13px Georgia,
    serif;
  color: var(--df-muted);
}
.df-recipient-title button {
  font-size: 13px;
  border: 0;
  padding: 2px 6px;
}
.df-span {
  grid-column: 1/-1;
}
.df-alert {
  border: 1px solid #b6d0c3;
  background: #eff8f1;
  color: #2e6150;
  padding: 11px 14px;
  border-radius: 6px;
  margin-bottom: 16px;
  font-size: 13px;
  display: flex;
  justify-content: space-between;
  gap: 15px;
}
.df-alert.error {
  background: #fff1ec;
  border-color: #e9bca9;
  color: #994f39;
}
.df-alert button {
  padding: 0 5px;
  background: transparent;
  border: 0;
}
.df-progress {
  font-size: 13px;
  color: var(--df-accent);
  margin-bottom: 12px;
}
.df-review {
  max-width: 1000px;
  margin: auto;
}
.df-review > .df-paper > h2 {
  margin-top: 10px;
  font-size: 21px;
}
.df-review > .df-paper > p {
  font-size: 13px;
  color: var(--df-muted);
}
.df-checks {
  margin: 24px 0;
}
.df-check {
  padding: 12px 0;
  display: flex;
  gap: 15px;
  align-items: start;
  border-bottom: 1px solid var(--df-line);
}
.df-check > span {
  font-size: 13px;
  border: 1px solid var(--df-line);
  padding: 2px 7px;
  border-radius: 4px;
  flex-shrink: 0;
}
.df-check.error > span {
  color: #b75a3a;
  border-color: #dfb7a8;
}
.df-check.missing > span {
  color: #9a7e31;
  border-color: #dfd3af;
}
.df-check.ok > span {
  color: var(--df-accent);
}
.df-check b {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.df-check p {
  margin: 3px 0 0;
  font-size: 13px;
  color: var(--df-muted);
}
.df-check button {
  font-size: 13px;
  margin-left: auto;
}
.df-review-data {
  padding: 22px 0;
  border-top: 1px solid var(--df-line);
}
.df-review-data dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px 30px;
  margin: 0;
}
.df-review-data dt {
  font-size: 13px;
  color: var(--df-muted);
}
.df-review-data dd {
  margin: 4px 0 0;
  overflow-wrap: anywhere;
  font-size: 13px;
  white-space: pre-wrap;
  line-height: 1.85;
}
.df-review-data p {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.df-confirm {
  border-top: 1px solid var(--df-line);
  padding-top: 25px;
}
.df-confirm label {
  display: flex;
  gap: 9px;
  align-items: center;
  font-size: 13px;
}
.df-confirm input {
  accent-color: var(--df-accent);
}
.df-confirm p {
  color: var(--df-muted);
  font-size: 13px;
  margin: 10px 0 23px;
}
.df-confirm > div {
  display: flex;
  justify-content: space-between;
  gap: 15px;
}
.df-results {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.df-generation-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 8px;
  margin-bottom: 10px;
}
.df-generation-heading h3 {
  flex: 1 1 150px;
  margin: 0;
}
.df-generation-heading button {
  padding: 3px 0;
  border: 0;
  background: transparent;
  color: var(--df-accent);
  font-size: 13px;
  white-space: nowrap;
}
.df-output-list {
  padding: 20px;
}
.df-output-list > h2 {
  margin: 10px 0;
}
.df-output-list > p {
  font-size: 13px;
  color: var(--df-muted);
}
.df-generation {
  border-top: 1px solid var(--df-line);
  padding-top: 18px;
  margin-top: 20px;
}
.df-generation h3 {
  font-size: 13px;
  color: var(--df-muted);
}
.df-output {
  display: flex;
  border: 1px solid transparent;
  border-radius: 5px;
  margin-bottom: 8px;
}
.df-output.selected {
  border-color: var(--df-accent);
  background: var(--df-bg);
}
.df-output button {
  border: 0;
  background: transparent;
  padding: 9px;
  min-width: 0;
  text-align: left;
}
.df-output button:first-child {
  flex: 1;
  overflow-wrap: anywhere;
}
.df-output b {
  font-size: 13px;
  display: block;
  font-weight: 500;
}
.df-output small {
  font-size: 13px;
  margin-top: 4px;
}
.df-preview {
  padding: 15px;
  position: sticky;
  top: 10px;
}
.df-preview .df-section-head {
  margin-bottom: 12px;
}
.df-preview h2 {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.df-preview .df-section-head > span {
  font-size: 13px;
  white-space: nowrap;
  color: var(--df-muted);
}
.df-preview-body {
  height: 75vh;
  min-height: 450px;
  background: var(--df-bg);
  border: 1px solid var(--df-line);
  overflow: hidden;
}
.df-footer {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: var(--df-muted);
  gap: 18px;
  margin-top: 23px;
}
.df-app fieldset:disabled {
  opacity: 0.75;
}
@media (max-width: 1150px) {
  .df-sidebar {
    width: 190px;
    padding: 22px 14px;
  }
  .df-main {
    padding: 24px 22px;
  }
  .df-fields {
    gap: 16px;
  }
  .df-paper {
    padding: 20px;
  }
  .df-results {
    grid-template-columns: 250px minmax(0, 1fr);
  }
}
@media (max-width: 850px) {
  .df-sidebar {
    width: 165px;
  }
  .df-import,
  .df-results {
    grid-template-columns: 1fr;
  }
  .df-preview {
    position: static;
  }
  .df-fields,
  .df-review-data dl {
    grid-template-columns: 1fr;
  }
  .df-edit-footer {
    flex-direction: column;
    align-items: stretch;
    gap: 20px;
  }
  .df-next-action {
    min-width: 0;
  }
  .df-main {
    padding: 20px 18px;
  }
  .df-app h1 {
    font-size: 20px;
  }
  .df-steps {
    gap: 14px;
  }
  .df-steps button {
    font-size: 13px;
  }
  .df-steps span {
    display: none;
  }
  .df-drop {
    padding: 35px 20px;
  }
  .df-import {
    margin-top: 15px;
  }
  .df-output-list {
    max-height: 400px;
    overflow: auto;
  }
}
@media (max-width: 560px) {
  .df-app {
    display: block;
    height: auto;
    min-height: 100%;
    overflow: auto;
  }
  .df-sidebar {
    width: 100%;
    padding: 14px 18px;
    display: grid;
    grid-template-columns: 1fr auto;
    border-right: 0;
    border-bottom: 1px solid var(--df-line);
    gap: 10px;
  }
  .df-brand {
    font-size: 18px;
  }
  .df-brand span {
    display: inline;
    margin-left: 10px;
    font-size: 13px;
  }
  .df-new {
    margin: 0;
    font-size: 13px;
  }
  .df-caption,
  .df-sidebar-foot {
    display: none;
  }
  .df-sidebar nav {
    grid-column: 1/-1;
    display: flex;
    max-height: 100px;
  }
  .df-sidebar nav button {
    min-width: 130px;
    max-width: 190px;
    flex-shrink: 0;
  }
  .df-main {
    overflow: visible;
    padding: 20px 14px;
  }
  .df-app h1 {
    font-size: 19px;
  }
  .df-header {
    align-items: start;
    gap: 8px;
  }
  .df-header > button {
    font-size: 13px;
    white-space: nowrap;
  }
  .df-fields,
  .df-review-data dl {
    grid-template-columns: 1fr;
  }
  .df-paper {
    padding: 18px;
  }
  .df-steps {
    gap: 0;
    justify-content: space-between;
  }
  .df-steps button {
    font-size: 13px;
  }
  .df-steps span {
    display: none;
  }
  .df-confirm > div {
    flex-direction: column;
  }
  .df-field-paragraph textarea {
    padding: 12px;
    min-height: 180px;
    max-height: 70vh;
  }
  .df-field-compact textarea {
    min-height: 104px;
  }
  .df-footer {
    flex-direction: column;
    gap: 3px;
  }
  .df-preview-body {
    height: 65vh;
    min-height: 380px;
  }
  .df-output-list {
    max-height: none;
  }
}

.df-passed {
  margin: 20px 0;
  padding: 12px 15px;
  background: var(--df-bg);
  border: 1px solid var(--df-line);
  border-radius: 6px;
  font-size: 13px;
  color: var(--df-muted);
}
.df-passed summary {
  cursor: pointer;
  color: var(--df-accent);
}
.df-passed p {
  font-size: 13px;
  margin: 12px 0;
}
.df-passed b {
  font-weight: 500;
}

.df-office-frame {
  width: 100%;
  height: 100%;
  border: 0;
  background: #fff;
}
.df-preview-message {
  padding: 25px;
  color: var(--df-muted);
  font-size: 13px;
}
.df-print-preview {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.df-print-toolbar {
  padding: 8px 12px;
  border-bottom: 1px solid var(--df-line);
  display: flex;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.df-print-toolbar > div {
  display: flex;
  gap: 8px;
  align-items: center;
}
.df-print-toolbar button,
.df-print-toolbar select {
  font-size: 13px;
  padding: 5px 8px;
}
.df-print-toolbar button[aria-pressed="true"] {
  color: var(--df-accent);
  border-color: var(--df-accent);
}
.df-print-toolbar span {
  font-size: 13px;
  color: var(--df-muted);
}
.df-print-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 16px;
  background: #e9ebeb;
}
.df-print-pages figure {
  margin: 0 0 18px;
}
.df-print-pages figcaption {
  margin-bottom: 6px;
  color: var(--df-muted);
  font-size: 13px;
}
.df-print-scroll img {
  display: block;
  max-width: none;
  width: 100%;
  height: auto;
  background: white;
  box-shadow: 0 1px 6px #0002;
}
.df-text-preview {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.df-app select {
  font: inherit;
  color: var(--df-text);
  background: var(--df-paper);
  border: 1px solid var(--df-line);
  border-radius: 5px;
  padding: 9px 10px;
  max-width: 100%;
}
.df-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.df-project-app {
  min-height: 680px;
}
.df-project-sidebar {
  width: 232px;
}
.df-project-search {
  display: block;
  margin-bottom: 23px;
}
.df-project-search input {
  width: 100%;
  border: 1px solid var(--df-line);
  background: var(--df-paper);
  color: var(--df-text);
  border-radius: 5px;
  padding: 9px;
  font-size: 13px;
}
.df-project-main {
  min-width: 0;
}
.df-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 9px;
  flex-wrap: wrap;
}
.df-project-tabs {
  display: flex;
  align-items: stretch;
  gap: 2px;
  border-bottom: 1px solid var(--df-line);
  margin-bottom: 24px;
  overflow-x: auto;
  padding-bottom: 6px;
}
.df-project-tabs > button {
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex-shrink: 0;
  text-align: left;
  min-width: 102px;
}
.df-project-tabs > button:first-child {
  min-width: 84px;
  justify-content: center;
}
.df-project-tabs > button.active {
  color: var(--df-accent);
  border-bottom-color: var(--df-accent);
  background: var(--df-paper);
}
.df-project-tabs small {
  font-size: 13px;
  color: var(--df-muted);
}
.df-state {
  font-size: 13px;
  font-weight: 400;
  color: var(--df-muted);
  white-space: nowrap;
}
.df-state-in_progress,
.df-material-state-preparing {
  color: var(--df-accent);
}
.df-state-completed,
.df-material-state-done {
  color: var(--app-success-text);
}
.df-state-submitted,
.df-material-state-submitted {
  color: var(--app-warning-text);
}
.df-project-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  margin: 10px 0 25px;
}
.df-project-metrics > div {
  display: flex;
  flex-direction: column;
  border-left: 2px solid var(--df-line);
  padding: 6px 15px;
  gap: 5px;
}
.df-project-metrics b {
  font-size: 27px;
  font-weight: 500;
  line-height: 1.3;
}
.df-project-metrics b small {
  font-size: 13px;
  color: var(--df-muted);
  margin-left: 5px;
}
.df-project-metrics span {
  font-size: 13px;
  color: var(--df-muted);
}
.df-project-stage-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.df-app .df-stage-card {
  text-align: left;
  padding: 22px;
  min-width: 0;
}
.df-app .df-stage-card:hover {
  background: var(--df-paper);
  border-color: var(--df-accent);
}
.df-stage-card h2 {
  font-size: 17px;
  margin: 19px 0 8px;
}
.df-stage-card p {
  font-size: 13px;
  color: var(--df-muted);
  min-height: 38px;
}
.df-stage-card .df-section-head > small {
  color: var(--df-muted);
  font-size: 13px;
}
.df-stage-card footer {
  margin-top: 20px;
  padding-top: 13px;
  border-top: 1px solid var(--df-line);
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: var(--df-muted);
}
.df-stage-card footer > span:last-child {
  color: var(--df-accent);
}
.df-project-hint {
  margin-top: 22px;
}
.df-project-hint h2 {
  font-size: 16px;
}
.df-project-hint p {
  color: var(--df-muted);
  font-size: 13px;
  max-width: 780px;
}
.df-migration-note {
  margin: 0 0 22px;
  font-size: 13px;
}
.df-stage-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 22px;
  margin-bottom: 16px;
}
.df-stage-header h2 {
  margin: 4px 0 8px;
}
.df-stage-header p {
  margin: 5px 0;
  font-size: 13px;
}
.df-stage-header > .df-actions {
  flex-shrink: 0;
  flex-direction: column;
  align-items: stretch;
}
.df-stage-forms,
.df-material-panel,
.df-stage-details {
  margin-bottom: 18px;
}
.df-stage-forms .df-section-head p,
.df-material-panel .df-section-head p {
  margin: 6px 0 0;
  max-width: 600px;
  font-size: 13px;
}
.df-stage-forms .df-section-head h2,
.df-material-panel .df-section-head h2 {
  margin: 0;
}
.df-material-panel h2 small {
  margin-left: 8px;
  font-size: 13px;
  color: var(--df-muted);
  font-weight: 400;
}
.df-project-forms {
  margin-top: 18px;
}
.df-project-forms > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 15px 0;
  gap: 16px;
  border-top: 1px solid var(--df-line);
}
.df-project-forms small {
  display: block;
  color: var(--df-muted);
  margin-top: 5px;
  font-size: 13px;
}
.df-empty {
  padding: 15px 0 0;
  color: var(--df-muted);
  font-size: 13px;
}
.df-materials {
  margin-top: 22px;
}
.df-material-row {
  display: grid;
  grid-template-columns: minmax(140px, 1fr) minmax(140px, 1fr) auto;
  align-items: start;
  gap: 18px;
  padding: 21px 0;
  border-top: 1px solid var(--df-line);
}
.df-material-name b {
  display: block;
  font-size: 14px;
  margin-bottom: 6px;
}
.df-material-name > .df-state {
  margin-right: 10px;
}
.df-required-tag {
  font-size: 13px;
  border: 1px solid var(--df-line);
  padding: 1px 5px;
  margin-right: 8px;
  border-radius: 3px;
}
.df-material-name > small {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  color: var(--df-muted);
}
.df-material-name p {
  font-size: 13px;
  color: var(--df-muted);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin-bottom: 0;
}
.df-material-files {
  min-width: 0;
  font-size: 13px;
  padding-top: 4px;
}
.df-material-files summary {
  cursor: pointer;
  overflow-wrap: anywhere;
}
.df-material-file {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin-top: 14px;
}
.df-material-file > div {
  flex: 1;
  min-width: 0;
}
.df-material-file b {
  font-size: 13px;
  font-weight: 400;
  overflow-wrap: anywhere;
}
.df-material-file small {
  font-size: 13px;
  color: var(--df-muted);
  display: block;
  margin-top: 4px;
}
.df-app .df-material-file button {
  padding: 3px 6px;
  font-size: 13px;
}
.df-stage-tail {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 2px 0 25px;
}
.df-stage-tail p {
  font-size: 13px;
  color: var(--df-muted);
}
.df-stage-details dl {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  margin: 0;
}
.df-stage-details dt {
  font-size: 13px;
  color: var(--df-muted);
}
.df-stage-details dd {
  margin: 5px 0 0;
  overflow-wrap: anywhere;
}
.df-stage-details p {
  white-space: pre-wrap;
  border-top: 1px solid var(--df-line);
  padding-top: 15px;
  margin-bottom: 0;
  font-size: 13px;
}
.df-app a {
  color: var(--df-accent);
}
.df-stage-warning {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}
.df-stage-warning p {
  margin-bottom: 0;
  font-size: 13px;
}
.df-project-welcome {
  margin-top: 25px;
  padding: 36px;
}
.df-project-welcome > p {
  color: var(--df-muted);
}
.df-welcome-stages {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 25px;
  margin: 35px 0;
}
.df-welcome-stages small {
  display: block;
  font-size: 13px;
  margin-bottom: 4px;
  color: var(--df-muted);
}
.df-dialog-backdrop {
  position: fixed;
  z-index: 1100;
  inset: 0;
  background: #102b355e;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.df-app .df-dialog {
  width: 760px;
  max-width: 100%;
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  margin: 0;
  padding: 26px;
  box-shadow: 0 15px 55px #142b3a25;
}
.df-dialog .df-field {
  margin-bottom: 19px;
}
.df-dialog .df-section-head {
  margin-bottom: 24px;
}
.df-dialog .df-section-head h2 {
  font-size: 18px;
  overflow-wrap: anywhere;
}
.df-dialog .df-actions {
  margin-top: 20px;
}
.df-dialog .df-checkbox {
  display: flex;
  gap: 9px;
  align-items: flex-start;
  font-size: 13px;
  margin-bottom: 20px;
}
.df-dialog .df-checkbox input {
  flex-shrink: 0;
  margin-top: 4px;
}
.df-attachment-preview {
  height: min(68vh, 800px);
  overflow: auto;
}
.df-attachment-preview iframe {
  border: 0;
  width: 100%;
  height: 100%;
}
.df-attachment-preview > img {
  max-width: 100%;
  height: auto;
}
.df-project-profile > .df-fields {
  margin-top: 26px;
}
.df-app .df-embedded-editor {
  height: auto;
  min-height: 500px;
  margin: 0;
  display: block;
}
.df-embedded-editor > .df-main {
  padding: 0;
  overflow: visible;
}
.df-editor-context {
  display: flex;
  gap: 16px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 24px;
}
.df-editor-context > span {
  color: var(--df-muted);
  font-size: 13px;
  flex: 1;
}
.df-editor-context .df-actions {
  font-size: 13px;
}
.df-compare {
  max-height: 55vh;
  overflow-y: auto;
}
.df-compare > label {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 0;
  border-top: 1px solid var(--df-line);
}
.df-compare > label > div {
  flex: 1;
  min-width: 0;
}
.df-compare-values {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
}
.df-compare-values p {
  white-space: pre-wrap;
  font-size: 13px;
  max-height: 180px;
  overflow-y: auto;
  overflow-wrap: anywhere;
  margin-bottom: 0;
}
.df-compare-values small {
  display: block;
  color: var(--df-muted);
  margin-bottom: 5px;
}
@media (max-width: 1250px) {
  .df-project-sidebar {
    width: 200px;
  }
  .df-project-stage-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .df-material-row {
    grid-template-columns: minmax(150px, 1fr) minmax(170px, 1fr);
  }
  .df-material-row > .df-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}
@media (max-width: 800px) {
  .df-project-app {
    flex-direction: column;
    height: auto;
    min-height: 100%;
  }
  .df-project-sidebar {
    width: 100%;
    border-right: 0;
    border-bottom: 1px solid var(--df-line);
    padding: 16px;
  }
  .df-project-sidebar .df-brand {
    font-size: 18px;
  }
  .df-project-sidebar .df-brand span {
    display: inline;
    margin-left: 10px;
  }
  .df-project-sidebar .df-new {
    margin: 15px 0;
  }
  .df-project-sidebar .df-sidebar-foot {
    display: none;
  }
  .df-project-sidebar nav {
    display: flex;
    overflow-x: auto;
    max-height: 100px;
    gap: 10px;
  }
  .df-project-sidebar nav > button {
    min-width: 180px;
    margin: 0;
  }
  .df-project-search {
    margin-bottom: 12px;
  }
  .df-project-metrics {
    gap: 8px;
  }
  .df-project-metrics > div {
    padding: 4px 8px;
  }
  .df-project-metrics b {
    font-size: 23px;
  }
  .df-project-stage-grid {
    gap: 12px;
  }
  .df-app .df-stage-card {
    padding: 16px;
  }
  .df-stage-header,
  .df-project-forms > div {
    align-items: flex-start;
    flex-direction: column;
  }
  .df-stage-header > .df-actions {
    flex-direction: row;
  }
  .df-material-row {
    grid-template-columns: 1fr;
  }
  .df-stage-details dl {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .df-compare-values {
    grid-template-columns: 1fr;
  }
  .df-app .df-dialog {
    padding: 18px;
  }
}
.df-review-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.df-review-entry h2 {
  margin: 0;
}
.df-review-entry p {
  margin-bottom: 0;
}
.df-review-entry button {
  flex-shrink: 0;
}
.df-approval-entry .df-section-head {
  align-items: center;
}
.df-approval-entry h2,
.df-approval-entry p {
  margin-bottom: 0;
}
.df-approval-entry > p {
  padding-top: 14px;
  border-top: 1px solid var(--df-line);
}
.df-approval-compare b small {
  color: var(--df-muted);
  font-weight: normal;
}
.df-dialog:has(.df-response-review) {
  width: min(1000px, calc(100vw - 48px));
}
.df-response-review fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.df-response-review .df-field {
  margin: 18px 0;
}
.df-response-review .df-field input[type="file"] {
  width: 100%;
}
.df-review-history {
  border-top: 1px solid var(--df-line);
  margin-top: 28px;
  padding-top: 20px;
}
.df-review-records {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}
.df-review-records button[aria-pressed="true"] {
  border-color: var(--df-accent);
}
.df-review-report {
  overflow-x: auto;
  line-height: 1.85;
  margin-top: 20px;
  overflow-wrap: anywhere;
}
.df-review-report table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.df-review-report th,
.df-review-report td {
  border: 1px solid var(--df-line);
  padding: 8px;
  vertical-align: top;
  text-align: left;
}
.df-review-report pre {
  white-space: pre-wrap;
}
.df-review-files {
  line-height: 1.8;
  overflow-wrap: anywhere;
}
@media (max-width: 800px) {
  .df-review-entry {
    align-items: flex-start;
    flex-direction: column;
    gap: 16px;
  }
}
.df-app.df-three-column {
  display: grid;
  grid-template-columns: var(--df-left-width, 190px) minmax(440px, 1fr) var(
      --df-right-width,
      clamp(
        300px,
        var(--df-dock-size, 500px),
        calc(100% - var(--df-left-width, 190px) - 440px)
      )
    );
  min-height: 640px;
  overflow: hidden;
}
.df-three-column .df-project-sidebar {
  width: auto;
  min-width: 0;
  padding: 24px 16px;
  overflow-y: auto;
}
.df-three-column .df-project-main {
  padding: 24px;
  overflow-y: auto;
  min-height: 0;
}
.df-three-column .df-header {
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 18px;
}
.df-three-column .df-header h1 {
  font-size: 22px;
}
.df-three-column .df-project-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  overflow: visible;
  gap: 4px;
}
.df-three-column .df-project-tabs > button {
  min-width: 0;
  padding: 9px 6px;
  font-size: 13px;
}
.df-three-column .df-project-tabs > button:first-child {
  grid-column: 1/-1;
  padding: 4px;
  text-align: left;
}
.df-three-column .df-project-tabs .df-state {
  font-size: 13px;
}
.df-three-column .df-fields {
  grid-template-columns: 1fr;
}
.df-three-column .df-edit-layout {
  grid-template-columns: minmax(0, 1fr);
}
.df-three-column .df-paper {
  padding: 20px;
}
.df-right-workspace {
  border-left: 1px solid var(--df-line);
  background: var(--df-paper);
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.df-right-workspace > header {
  padding: 22px 20px 14px;
  border-bottom: 1px solid var(--df-line);
  display: flex;
  gap: 12px;
  justify-content: space-between;
  align-items: center;
}
.df-right-workspace h2 {
  font-size: 16px;
  margin: 4px 0;
}
.df-dock-tabs {
  display: flex;
  gap: 4px;
}
.df-dock-tabs button {
  padding: 6px 12px;
  font-size: 13px;
}
.df-dock-tabs button[aria-selected="true"] {
  color: var(--df-accent);
  border-color: var(--df-accent);
}
.df-right-body {
  padding: 16px 20px;
  overflow-y: auto;
  min-height: 0;
  flex: 1;
}
.df-right-body[hidden] {
  display: none;
}
.df-right-body:has(.df-project-chat) {
  display: flex;
  flex-direction: column;
}
.df-right-body[hidden]:has(.df-project-chat) {
  display: none;
}
.df-project-chat {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}
.df-project-chat > .df-muted {
  font-size: 13px;
  margin: 0 0 14px;
}
.df-chat-messages {
  flex: 1;
  min-height: 100px;
  overflow-y: auto;
  padding-bottom: 14px;
}
.df-chat-welcome {
  margin: 20px 0;
  color: var(--df-muted);
  font-size: 13px;
}
.df-chat-welcome h3 {
  font-size: 14px;
  color: var(--df-text);
}
.df-chat-welcome button {
  display: block;
  width: 100%;
  margin: 8px 0;
  text-align: left;
  padding: 10px;
  font-size: 13px;
}
.df-chat-turn {
  margin-bottom: 24px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.df-chat-question {
  margin: 12px 0;
  padding: 12px;
  background: var(--df-bg);
  border-radius: 6px;
}
.df-chat-question p {
  white-space: pre-wrap;
  margin: 4px 0;
}
.df-chat-answer {
  line-height: 1.85;
}
.df-chat-answer table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.df-chat-answer th,
.df-chat-answer td {
  border: 1px solid var(--df-line);
  padding: 6px;
}
.df-chat-composer {
  border-top: 1px solid var(--df-line);
  padding-top: 12px;
}
.df-chat-composer textarea {
  width: 100%;
  resize: vertical;
  min-height: 80px;
  max-height: 180px;
  border: 1px solid var(--df-line);
  border-radius: 5px;
  padding: 10px;
  color: var(--df-text);
  background: var(--df-bg);
  font: inherit;
}
.df-chat-composer .df-actions {
  margin-top: 8px;
}
.df-chat-context {
  margin-bottom: 8px;
  overflow-wrap: anywhere;
}
.df-open-review {
  margin-top: 12px;
  width: 100%;
}
.df-right-preview:not([hidden]):has(.df-dock-preview) {
  display: flex;
  flex-direction: column;
  padding-block: 6px 10px;
  overflow: hidden;
}
.df-dock-preview {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.df-dock-preview h3 {
  font-size: 13px;
  line-height: 20px;
  margin: 0 0 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}
.df-dock-preview .df-print-toolbar {
  gap: 4px 8px;
  padding: 3px 4px;
}
.df-dock-preview .df-print-toolbar > div {
  gap: 4px;
}
.df-dock-preview .df-print-toolbar :is(button, select) {
  min-height: 26px;
  font-size: 12px;
  padding: 3px 6px;
}
.df-dock-preview :is(.df-print-preview, .df-dock-office) {
  flex: 1;
  min-height: 0;
}
.df-dock-office {
  overflow: hidden;
  border: 1px solid var(--df-line);
}
.df-dock-empty {
  color: var(--df-muted);
  margin: 80px 20px;
  text-align: center;
  font-size: 13px;
}
@media (max-width: 1050px) {
  .df-app.df-three-column {
    grid-template-columns: var(--df-left-width, 150px) minmax(380px, 1fr) var(
        --df-right-width,
        clamp(
          300px,
          var(--df-dock-size, 500px),
          calc(100% - var(--df-left-width, 150px) - 380px)
        )
      );
  }
  .df-three-column .df-project-main {
    padding: 18px;
  }
  .df-right-body,
  .df-right-workspace > header {
    padding: 14px;
  }
}
@media (max-width: 850px) {
  .df-app.df-three-column {
    grid-template-columns: var(--df-left-width, 130px) minmax(0, 1fr);
    height: auto;
    max-height: 100%;
    overflow: auto;
  }
  .df-right-workspace {
    grid-column: 2;
    min-height: 550px;
    overflow: visible;
  }
  .df-three-column .df-project-sidebar {
    grid-row: 1/3;
  }
}

.df-project-app.df-left-collapsed {
  --df-left-width: 44px;
}
.df-project-app.df-right-collapsed {
  --df-right-width: 44px;
}
.df-app .df-pane-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  align-self: flex-end;
  flex-shrink: 0;
  padding: 3px 7px;
  font-size: 13px;
  color: var(--df-muted);
  background: transparent;
}
.df-pane-toggle > span:first-child {
  font-size: 20px;
  line-height: 1;
}
.df-project-sidebar > .df-pane-toggle {
  margin: -12px -4px 12px 0;
}
.df-right-workspace > .df-pane-toggle {
  margin: 8px 12px 0;
  align-self: flex-start;
}
.df-project-app .df-pane-collapsed {
  width: 44px;
  padding: 12px 4px;
  display: flex;
  overflow: hidden;
}
.df-project-app .df-pane-collapsed > :not(.df-pane-toggle) {
  display: none;
}
.df-project-app .df-pane-collapsed > .df-pane-toggle {
  margin: 0;
  width: 35px;
  padding: 8px 4px;
  flex-direction: column;
  align-self: center;
}
.df-pane-collapsed > .df-pane-toggle > span:last-child {
  writing-mode: vertical-rl;
  letter-spacing: 3px;
  margin-top: 6px;
}
.df-right-workspace.df-pane-collapsed {
  padding-top: 64px;
}
@media (max-width: 850px) {
  .df-three-column .df-right-workspace.df-pane-collapsed {
    width: auto;
    min-height: 0;
    padding: 6px 12px;
    border-top: 1px solid var(--df-line);
  }
  .df-three-column .df-right-workspace.df-pane-collapsed > .df-pane-toggle {
    width: auto;
    flex-direction: row;
    align-self: flex-start;
  }
  .df-right-workspace.df-pane-collapsed > .df-pane-toggle > span:last-child {
    writing-mode: horizontal-tb;
    letter-spacing: 0;
    margin: 0;
  }
}

.df-right-workspace {
  position: relative;
}
.df-dock-resizer {
  position: absolute;
  inset: 0 auto 0 0;
  width: 10px;
  z-index: 4;
  cursor: col-resize;
  touch-action: none;
  outline-offset: -2px;
}
.df-dock-resizer::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  background: transparent;
}
.df-dock-resizer:hover::after,
.df-dock-resizer:focus-visible::after,
.df-resizing > .df-dock-resizer::after {
  background: var(--df-accent);
}
.df-three-column:has(.df-resizing) {
  cursor: col-resize;
  user-select: none;
}
@media (max-width: 850px) {
  .df-dock-resizer {
    display: none;
  }
}

.df-app [hidden] {
  display: none !important;
}
.df-workflow-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 0;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--df-line);
}
.df-workflow-tabs > button {
  flex: 0 0 auto;
  padding: 9px 14px;
  border-color: transparent;
  background: transparent;
}
.df-workflow-tabs > .df-workflow-tab-end {
  margin-left: auto;
}
.df-workflow-tabs > button[aria-selected="true"] {
  color: var(--df-accent);
  background: color-mix(in srgb, var(--df-accent) 8%, var(--df-paper));
  border-color: var(--df-accent);
}
.df-stage-header > .df-workflow-tabs {
  margin-bottom: 0;
  padding-bottom: 0;
  border-bottom: 0;
}
.df-form-heading {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 12px 24px;
}
.df-form-heading .df-section-head,
.df-form-heading .df-title-field {
  margin: 0;
}
.df-form-heading .df-title-field {
  flex: 1;
  min-width: 180px;
}
.df-form-panel > .df-group:first-child {
  border-top: 0;
  margin-top: 0;
  padding-top: 0;
}
.df-form-panel textarea {
  max-height: 360px;
  overflow-y: auto;
}
.df-workflow-tabs > #df-form-tab-timeline:not([aria-selected="true"]) {
  border-color: var(--df-line);
}
.df-timeline-panel h2 {
  margin: 0 0 18px;
}
.df-negotiation-timeline {
  margin: 0;
  padding: 0;
  list-style: none;
}
.df-timeline-step {
  position: relative;
  margin-left: 6px;
  padding: 0 0 20px 20px;
  border-left: 1px solid var(--df-line);
}
.df-timeline-step:last-child {
  padding-bottom: 0;
  border-left-color: transparent;
}
.df-timeline-step::before {
  content: "";
  position: absolute;
  top: 3px;
  left: -6px;
  width: 11px;
  height: 11px;
  border: 1px solid var(--df-muted);
  border-radius: 50%;
  background: var(--df-paper);
}
.df-timeline-step[data-state="set"]::before {
  border-color: var(--df-accent);
  background: var(--df-accent);
}
.df-timeline-step[data-state="error"]::before {
  border-color: var(--app-error-text, #b42318);
  background: var(--app-error-text, #b42318);
}
.df-timeline-step h3 {
  margin: 0 0 8px;
  font-size: 14px;
}
.df-timeline-approval {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}
.df-timeline-approval button {
  padding: 4px 8px;
}
.df-timeline-controls {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 185px), 1fr));
  gap: 8px 12px;
}
.df-timeline-recipients {
  display: grid;
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}
.df-timeline-recipient {
  padding: 10px;
  border: 1px solid var(--df-line);
  border-radius: 6px;
}
.df-timeline-recipient > strong {
  display: block;
  margin-bottom: 8px;
  overflow-wrap: anywhere;
}
.df-timeline-issues {
  margin: 6px 0 0;
  padding-left: 18px;
  color: var(--app-error-text, #b42318);
}
.df-field-help {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
  min-width: 0;
  flex-shrink: 1;
  color: var(--df-muted);
}
.df-app .df-field-help-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
}
.df-app .df-field-help-trigger:hover {
  background: transparent;
  color: var(--df-accent);
}
.df-field-help-trigger svg {
  display: block;
  width: 16px;
  height: 16px;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.df-field-help-content {
  position: absolute;
  left: calc(100% + 8px);
  bottom: 0;
  min-width: 0;
  z-index: 8;
  display: block;
  width: min(320px, calc(100vw - 48px));
  max-height: min(280px, 50vh);
  overflow-y: auto;
  padding: 10px 12px;
  border: 1px solid var(--df-line);
  border-radius: 8px;
  background: var(--df-paper);
  color: var(--df-text);
  box-shadow: 0 6px 20px #18203318;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.65;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.df-field-help-timeline {
  display: block;
}
.df-field-help-content > span + .df-field-help-timeline {
  margin-top: 6px;
}
.df-field-help-timeline a {
  color: var(--df-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.df-profile-import-list {
  max-height: 55vh;
  overflow-y: auto;
}
.df-approval-file-tools,
.df-approval-review-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}
.df-approval-file-tools select {
  max-width: 100%;
  min-width: 160px;
}
.df-approval-file-tools select[aria-label="\u5BA1\u6279\u6587\u4EF6\u7248\u672C"] {
  flex: 1;
  min-width: 220px;
}
.df-approval-versions {
  max-width: 220px;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.df-approval-pdf {
  display: block;
  width: 100%;
  height: max(480px, 68vh);
  border: 1px solid var(--df-line);
  border-radius: 6px;
  background: #f2f3f5;
  overflow: hidden;
}
.df-approval-image-scroll {
  height: max(480px, 68vh);
  overflow: auto;
  border: 1px solid var(--df-line);
  border-radius: 6px;
  background: #f2f3f5;
  text-align: center;
}
.df-approval-image-scroll img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
}
.df-approval-empty {
  display: grid;
  justify-items: center;
  align-content: center;
  min-height: 320px;
  padding: 24px;
  color: var(--df-muted);
  text-align: center;
}
.df-project-profile > .df-section-head .df-actions > button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.df-profile-import-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 0;
  border-bottom: 1px solid var(--df-line);
}
.df-profile-import-item > span {
  display: grid;
  gap: 6px;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.df-results.df-results-docked {
  grid-template-columns: minmax(0, 1fr);
}
.df-generation-panel {
  display: grid;
  gap: 16px;
}
.df-historical-forms {
  margin-top: 16px;
}
.df-historical-forms summary {
  cursor: pointer;
}
.df-historical-forms button {
  display: block;
  margin-top: 8px;
  text-align: left;
  overflow-wrap: anywhere;
}

.df-field select {
  width: 100%;
  min-height: 40px;
}
.df-field input[readonly] {
  color: var(--df-muted);
  cursor: default;
}
.df-member-scroll {
  overflow-x: auto;
}
.df-member-table {
  width: 100%;
  min-width: 590px;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 13px;
}
.df-member-table th,
.df-member-table td {
  padding: 8px 6px;
  border-bottom: 1px solid var(--df-border, #dce4e3);
  text-align: left;
  vertical-align: middle;
}
.df-member-table thead th {
  color: var(--df-muted);
  font-weight: 500;
  background: var(--df-bg, #f5f6f3);
}
.df-member-table th:first-child {
  width: 42px;
}
.df-member-table th:nth-child(2) {
  width: 78px;
}
.df-member-table th:nth-child(3) {
  width: 28%;
}
.df-member-table th:last-child {
  width: 115px;
}
.df-member-table tbody th {
  color: var(--df-muted);
  font-weight: 400;
}
.df-member-table input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 38px;
  padding: 8px;
  border: 1px solid var(--df-border, #dce4e3);
  border-radius: 4px;
  background: var(--df-bg, #f5f6f3);
  color: inherit;
  font: inherit;
}
.df-member-table input:focus {
  outline: 2px solid var(--df-accent, #2b6463);
  outline-offset: 1px;
}

/* Shared visual language with QwenPaw Data: host surfaces and theme actions. */
.df-app {
  --df-border: var(--df-line);
}
.df-brand {
  font-size: 20px;
  font-weight: 650;
  letter-spacing: 0;
}
.df-sidebar {
  background: var(--df-paper);
}
.df-app .df-primary {
  background: var(--df-accent);
  border-color: var(--df-accent);
  color: var(--app-text-inverse);
}
.df-app .df-primary:hover {
  background: var(--app-accent-hover);
}
.df-sidebar nav button[aria-current="page"] {
  background: color-mix(in srgb, var(--df-accent) 8%, var(--df-paper));
  border-color: transparent;
}
.df-sidebar nav b {
  font-size: 14px;
}
.df-app input,
.df-app textarea,
.df-app select {
  font-size: 14px;
}
.df-app select:focus-visible,
.df-app summary:focus-visible {
  outline: 2px solid var(--df-accent);
  outline-offset: 2px;
}
.df-stage-help summary {
  cursor: pointer;
  color: var(--df-muted);
}
.df-stage-help p {
  margin: 8px 0;
  color: var(--df-muted);
  font-size: 14px;
}
.df-search-empty {
  padding: 16px 8px;
  color: var(--df-muted);
}
.df-search-empty p {
  margin: 0 0 8px;
}
.df-editor-context {
  flex-wrap: wrap;
}
.df-template {
  position: relative;
  padding-right: 72px;
}
.df-template > button {
  position: absolute;
  right: 0;
  top: 16px;
}
.df-chat-welcome h3 {
  margin-bottom: 20px;
}
.df-project-tabs button {
  min-width: 110px;
}
.df-project-tabs {
  overflow-x: auto;
}
.df-app .df-header h1 {
  font-size: 22px;
}

.df-three-column .df-project-tabs {
  display: flex;
  overflow-x: auto;
  gap: 4px;
  padding-bottom: 8px;
}
.df-three-column .df-project-tabs > button {
  flex: 0 0 auto;
  min-width: 104px;
  padding: 10px 12px;
}
.df-three-column .df-project-tabs > button:first-child {
  padding: 10px 12px;
  text-align: center;
}
.df-three-column .df-project-tabs small {
  display: inline;
  margin-right: 6px;
}
.df-three-column .df-project-tabs .df-state {
  margin-top: 4px;
}
/* A single node workspace keeps status, dates and materials within reach. */
.df-node-status {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 10px;
  font-size: 14px;
}
.df-deadline {
  display: inline-block;
  color: var(--df-muted);
  font-size: 14px;
}
.df-deadline.overdue {
  color: var(--app-error-text);
  font-weight: 600;
}
.df-deadline.soon {
  color: var(--app-warning-text);
  font-weight: 600;
}
.df-deadline.done {
  color: var(--app-success-text);
}
.df-app[data-theme="dark"] .df-deadline.overdue {
  color: var(--app-error-text);
}
.df-app[data-theme="dark"] .df-deadline.soon {
  color: var(--app-warning-text);
}
.df-app[data-theme="dark"] .df-deadline.done {
  color: var(--app-success-text);
}
.df-three-column .df-stage-header {
  position: sticky;
  top: -24px;
  z-index: 3;
  border-radius: 0;
  border: 0;
  border-bottom: 1px solid var(--df-line);
  box-shadow: 0 3px 8px #18203308;
  padding: 16px 20px;
  gap: 16px;
}
.df-stage-header .df-actions {
  flex-wrap: wrap;
}
#df-node-form,
#df-node-materials {
  scroll-margin-top: 160px;
}
.df-node-tools {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 20px;
}
.df-node-tools details {
  position: relative;
}
.df-node-tools summary {
  cursor: pointer;
  padding: 8px 12px;
}
.df-node-tools details[open] > div {
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 4;
  background: var(--df-paper);
  border: 1px solid var(--df-line);
  padding: 12px;
  min-width: 240px;
  box-shadow: 0 6px 20px #18203312;
}
.df-three-column .df-embedded-editor {
  min-height: 0;
}
.df-three-column .df-embedded-editor .df-footer {
  display: none;
}
.df-material-panel .df-section-head {
  margin-bottom: 16px;
}
@media (max-width: 850px) {
  .df-three-column .df-stage-header {
    position: static;
  }
  #df-node-form,
  #df-node-materials {
    scroll-margin-top: 16px;
  }
}
.df-three-column .df-stage-header {
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}
.df-three-column .df-stage-header > .df-actions {
  flex-direction: row;
  align-items: center;
  justify-content: flex-end;
}
.df-three-column .df-stage-header > div:first-child {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.df-three-column .df-stage-header h2 {
  margin: 0;
}
.df-three-column .df-node-status {
  margin-top: 0;
}

.df-linked-editor {
  min-height: 112px;
  padding: 14px 16px;
  border: 1px solid var(--df-line);
  border-radius: 5px;
  background: var(--df-paper, #fff);
  color: var(--df-text);
  font: inherit;
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  cursor: text;
}
.df-linked-editor:focus {
  outline: 2px solid #1677ff;
  outline-offset: 1px;
}
.df-reference-token {
  color: #1668c7;
  background: #edf5ff;
  border-radius: 3px;
  padding: 1px 0;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
  cursor: default;
}
.df-app[data-theme="dark"] .df-reference-token {
  color: #91caff;
  background: #162f4a;
}

/* Application chrome follows the host; document sheets retain print colors. */
.df-app {
  font-size: var(--app-font-body, 14px);
  container-type: inline-size;
}
.df-sidebar {
  background: var(--app-surface-subtle);
}
.df-sidebar nav button[aria-current="page"] {
  color: var(--app-accent-text);
  background: var(--app-accent-soft);
  border-color: transparent;
}
.df-app button {
  min-height: var(--app-hit-target, 32px);
  border-radius: var(--app-radius, 10px);
}
.df-steps button {
  border-radius: 0;
}
.df-paper {
  border-radius: var(--app-radius-card, 16px);
}
.df-header {
  flex-wrap: wrap;
}
.df-steps {
  overflow-x: auto;
}
@container (max-width: 720px) {
  .df-main {
    padding: 20px 16px;
  }
  .df-import {
    grid-template-columns: 1fr;
    gap: 16px;
  }
}
`;var za=`.df-stage-toolbar {\r
  display: flex;\r
  flex: 1;\r
  align-items: center;\r
  flex-wrap: wrap;\r
  gap: 10px 16px;\r
  min-width: 0;\r
}\r
.df-stage-tool-slot {\r
  display: contents;\r
}\r
.df-toolbar-file-actions,\r
.df-toolbar-save {\r
  display: flex;\r
  align-items: center;\r
  flex-wrap: wrap;\r
  gap: 6px;\r
}\r
.df-toolbar-save {\r
  position: absolute;\r
  top: 14px;\r
  right: 16px;\r
  justify-content: flex-end;\r
  gap: 8px;\r
  margin-left: auto;\r
}\r
.df-stage-toolbar button,\r
.df-toolbar-menu > summary {\r
  display: inline-flex;\r
  align-items: center;\r
  justify-content: center;\r
  gap: 6px;\r
  min-height: 32px;\r
  padding: 6px 9px;\r
  font-size: 13px;\r
  line-height: 18px;\r
  border: 1px solid var(--df-line);\r
  border-radius: 6px;\r
  background: var(--df-paper);\r
  color: var(--df-text);\r
  cursor: pointer;\r
}\r
.df-stage-toolbar .df-toolbar-icon-button {\r
  width: 32px;\r
  min-width: 32px;\r
  height: 32px;\r
  padding: 0;\r
}\r
.df-stage-toolbar button:hover,\r
.df-toolbar-menu > summary:hover {\r
  border-color: var(--df-accent);\r
}\r
.df-toolbar-menu > summary[aria-disabled="true"] {\r
  opacity: 0.45;\r
  cursor: default;\r
}\r
.df-toolbar-icon {\r
  display: block;\r
  width: 16px;\r
  height: 16px;\r
  flex-shrink: 0;\r
}\r
.df-toolbar-menu {\r
  position: relative;\r
}\r
.df-toolbar-menu-more > .df-toolbar-popover {\r
  left: auto;\r
  right: 0;\r
  width: 280px;\r
}\r
.df-toolbar-menu > summary {\r
  list-style: none;\r
}\r
.df-toolbar-menu > summary::-webkit-details-marker {\r
  display: none;\r
}\r
.df-toolbar-menu > summary:focus-visible {\r
  outline: 2px solid var(--df-accent);\r
  outline-offset: 2px;\r
}\r
.df-toolbar-popover {\r
  position: absolute;\r
  z-index: 10;\r
  top: calc(100% + 8px);\r
  left: 0;\r
  width: min(420px, calc(100vw - 48px));\r
  max-height: min(460px, 65vh);\r
  overflow-y: auto;\r
  padding: 12px;\r
  border: 1px solid var(--df-line);\r
  border-radius: 10px;\r
  background: var(--df-paper);\r
  box-shadow: 0 10px 28px #18203320;\r
}\r
.df-toolbar-popover > .df-field {\r
  margin-bottom: 12px;\r
}\r
.df-toolbar-popover > button {\r
  margin: 0 6px 6px 0;\r
}\r
.df-toolbar-popover .df-template-panel {\r
  border: 0;\r
  box-shadow: none;\r
  margin: 8px 0 0;\r
  padding: 0;\r
}\r
.df-toolbar-popover .df-section-head {\r
  margin-bottom: 12px;\r
}\r
.df-toolbar-popover .df-template-actions {\r
  flex-wrap: wrap;\r
}\r
.df-toolbar-popover .df-template {\r
  font-size: 13px;\r
  padding-top: 12px;\r
  padding-bottom: 12px;\r
}\r
.df-toolbar-popover .df-template > b {\r
  overflow-wrap: anywhere;\r
}\r
.df-save-state {\r
  display: inline-flex;\r
  align-items: center;\r
  gap: 5px;\r
  color: var(--df-muted);\r
  font-size: 12px;\r
  white-space: nowrap;\r
}\r
.df-save-state::before {\r
  content: "";\r
  width: 5px;\r
  height: 5px;\r
  border-radius: 50%;\r
  background: currentColor;\r
}\r
.df-save-state.is-dirty {\r
  color: var(--df-accent);\r
}\r
.df-stage-header {\r
  position: relative;\r
}\r
/* Keep size queries on the persistent column. Containment on the sticky,\r
   remounted header can leave its children with no layout after returning. */\r
.df-project-main {\r
  container-name: df-project-column;\r
  container-type: inline-size;\r
}\r
.df-stage-header,\r
.df-three-column .df-stage-header {\r
  container-type: normal;\r
  flex-direction: column;\r
  align-items: stretch;\r
  padding: 14px 16px 0;\r
  border: 1px solid var(--df-line);\r
  border-radius: 10px;\r
  box-shadow: none;\r
  gap: 12px;\r
}\r
.df-stage-top-row,\r
.df-three-column .df-stage-header > div.df-stage-top-row {\r
  display: flex;\r
  align-items: center;\r
  justify-content: flex-start;\r
  flex-wrap: nowrap;\r
  gap: 20px;\r
  min-width: 0;\r
}\r
.df-stage-header:has(.df-toolbar-save) > .df-stage-top-row {\r
  padding-right: 180px;\r
}\r
.df-stage-heading {\r
  flex-shrink: 0;\r
}\r
.df-stage-header h2,\r
.df-three-column .df-stage-header h2 {\r
  margin: 0;\r
  font-size: 18px;\r
  line-height: 26px;\r
  white-space: nowrap;\r
}\r
.df-stage-bottom-row {\r
  display: flex;\r
  align-items: center;\r
  justify-content: space-between;\r
  flex-wrap: wrap;\r
  gap: 0 16px;\r
  min-height: 46px;\r
  border-top: 1px solid var(--df-line);\r
}\r
.df-stage-bottom-row > .df-workflow-tabs {\r
  margin: 0;\r
  padding: 0;\r
  gap: 20px;\r
  border: 0;\r
}\r
.df-stage-bottom-row > .df-workflow-tabs > button {\r
  padding: 11px 0;\r
  border: 0;\r
  border-bottom: 2px solid transparent;\r
  border-radius: 0;\r
  background: transparent;\r
}\r
.df-stage-bottom-row > .df-workflow-tabs > button[aria-selected="true"] {\r
  border-bottom-color: var(--df-accent);\r
  color: var(--df-accent);\r
}\r
.df-stage-bottom-row .df-node-status {\r
  align-items: center;\r
  justify-content: flex-end;\r
  margin: 0 0 0 auto;\r
  padding: 8px 0;\r
  gap: 8px 12px;\r
  font-size: 12px;\r
}\r
.df-app .df-stage-state {\r
  display: inline-flex;\r
  align-items: center;\r
  gap: 6px;\r
  padding: 4px 8px;\r
  border: 0;\r
  border-radius: 6px;\r
  background: color-mix(in srgb, currentColor 8%, var(--df-paper));\r
  color: var(--df-stage-state-color, var(--df-muted));\r
  font-size: 12px;\r
  line-height: 20px;\r
}\r
.df-app .df-stage-state:hover {\r
  background: color-mix(in srgb, currentColor 13%, var(--df-paper));\r
}\r
.df-stage-state.df-state-in_progress {\r
  --df-stage-state-color: var(--df-accent);\r
}\r
.df-stage-state.df-state-completed {\r
  --df-stage-state-color: var(--app-success-text);\r
}\r
.df-stage-state.df-state-submitted {\r
  --df-stage-state-color: var(--app-warning-text);\r
}\r
.df-app[data-theme="dark"] .df-stage-state.df-state-completed {\r
  --df-stage-state-color: var(--app-success-text);\r
}\r
.df-app[data-theme="dark"] .df-stage-state.df-state-submitted {\r
  --df-stage-state-color: var(--app-warning-text);\r
}\r
.df-stage-state .df-toolbar-icon {\r
  width: 12px;\r
  height: 12px;\r
}\r
.df-state-dot {\r
  width: 6px;\r
  height: 6px;\r
  border-radius: 50%;\r
  background: currentColor;\r
}\r
.df-node-status .df-deadline {\r
  display: inline-flex;\r
  align-items: center;\r
  gap: 6px;\r
  font-size: 12px;\r
  white-space: nowrap;\r
}\r
.df-node-status .df-deadline .df-toolbar-icon {\r
  width: 14px;\r
  height: 14px;\r
}\r
.df-stage-approval-count {\r
  padding-left: 12px;\r
  border-left: 1px solid var(--df-line);\r
  white-space: nowrap;\r
}\r
.df-three-column .df-embedded-editor > .df-main {\r
  padding: 0;\r
}\r
.df-three-column .df-embedded-editor .df-edit-footer {\r
  border-top: 1px solid var(--df-line);\r
}\r
.df-three-column .df-embedded-editor .df-edit-footer p {\r
  margin: 0;\r
}\r
@container df-project-column (max-width: 664px) {\r
  .df-stage-top-row,\r
  .df-three-column .df-stage-header > div.df-stage-top-row {\r
    flex-wrap: wrap;\r
    gap: 12px;\r
  }\r
  .df-stage-header:has(.df-toolbar-save) > .df-stage-top-row {\r
    padding-right: 0;\r
  }\r
  .df-stage-header:has(.df-toolbar-save) .df-stage-heading {\r
    width: 100%;\r
    min-height: 32px;\r
    padding-right: 180px;\r
  }\r
  .df-stage-toolbar {\r
    flex-basis: 100%;\r
  }\r
}\r
@media (max-width: 600px) {\r
  .df-toolbar-popover {\r
    width: min(340px, calc(100vw - 48px));\r
  }\r
}\r
\r
.df-linked-reference {\r
  margin: 0 0 10px;\r
  padding: 10px 12px;\r
  border-left: 2px solid var(--df-accent);\r
  background: var(--df-bg);\r
  color: var(--df-muted);\r
  font-size: 13px;\r
  line-height: 1.8;\r
  overflow-wrap: anywhere;\r
}\r
\r
.df-app .df-delete-file,\r
.df-app .df-danger {\r
  color: #b42318;\r
}\r
.df-delete-file-name {\r
  overflow-wrap: anywhere;\r
  font-weight: 600;\r
}\r
.df-file-deleted {\r
  display: flex;\r
  align-items: center;\r
  justify-content: space-between;\r
  gap: 12px;\r
}\r
\r
.df-app[data-theme="dark"] .df-delete-file,\r
.df-app[data-theme="dark"] .df-danger {\r
  color: #fda29b;\r
}\r
`;var Bt=window.QwenPaw,L=Bt.host.React,{useState:Ge,useEffect:sn}=L,ja={running:"\u6B63\u5728\u6838\u67E5",completed:"\u6838\u67E5\u5B8C\u6210",failed:"\u672A\u5B8C\u6210",interrupted:"\u5DF2\u4E2D\u65AD"},$a=".doc,.docx,.pdf,.xls,.xlsx,.png,.jpg,.jpeg";function It({project:a,services:p,onChanged:r}){let{request:u,download:h,time:s}=p,[c,m]=Ge(null),[g,b]=Ge(""),[o,N]=Ge(null),[w,f]=Ge([]),[y,$]=Ge(""),[x,_]=Ge(""),[M,F]=Ge(!1),[z,j]=Ge(""),[q,J]=Ge(0);sn(()=>{let D=!0,Y,R=!1;async function ge(){try{let B=await u(`/projects/${a.id}/response-reviews`);if(!D)return;m(B),j("");let ie=B.records.some(we=>we.status==="running");R&&!ie&&r(),R=ie,ie&&(Y=setTimeout(ge,3e3))}catch(B){D&&j(B.message)}}return ge(),()=>{D=!1,clearTimeout(Y)}},[a.id,q]);let ee=c?.records.some(D=>D.status==="running"),k=c?.records.find(D=>D.id===x)||c?.records[0],E=Bt.host.ReactMarkdown;async function v(D){D.preventDefault(),j(""),F(!0);try{let Y=new FormData;g?Y.set("reference_id",g):o&&Y.set("reference",o);for(let ge of w)Y.append("responses",ge);Y.set("focus",y);let R=await u(`/projects/${a.id}/response-reviews`,{method:"POST",body:Y});_(R.id),m(ge=>({...ge,records:[R,...ge?.records||[]]})),J(ge=>ge+1)}catch(Y){j(Y.message)}finally{F(!1)}}return L.createElement("div",{className:"df-response-review"},L.createElement("p",{className:"df-muted"},"\u5BF9\u7167\u8C08\u5224\u6587\u4EF6\uFF0C\u9010\u5BB6\u68C0\u67E5\u8D44\u8D28\u3001\u6280\u672F\u54CD\u5E94\u3001\u62A5\u4EF7\u3001\u65E5\u671F\u4E0E\u7B7E\u7AE0\u9644\u4EF6\u3002\u6838\u67E5\u610F\u89C1\u4F9B\u7ECF\u529E\u4EBA\u548C\u4E13\u5BB6\u590D\u6838\u3002"),z&&L.createElement("div",{className:"df-alert error",role:"alert"},z,L.createElement("button",{onClick:()=>J(D=>D+1)},"\u91CD\u65B0\u52A0\u8F7D")),c?L.createElement(L.Fragment,null,L.createElement("form",{onSubmit:v},L.createElement("fieldset",{disabled:M||ee},L.createElement("label",{className:"df-field"},L.createElement("span",null,"\u6838\u67E5\u4F9D\u636E"),L.createElement("select",{"aria-label":"\u6838\u67E5\u4F9D\u636E",value:g,onChange:D=>{b(D.target.value),N(null)}},L.createElement("option",{value:""},"\u4E0A\u4F20\u6B63\u5F0F\u8C08\u5224\u6587\u4EF6"),c.references.map(D=>L.createElement("option",{key:D.id,value:D.id},D.label)))),!g&&L.createElement("label",{className:"df-field"},L.createElement("span",null,"\u6B63\u5F0F\u8C08\u5224\u6587\u4EF6"),L.createElement("input",{"aria-label":"\u4E0A\u4F20\u6838\u67E5\u4F9D\u636E",type:"file",accept:$a,required:!0,onChange:D=>N(D.target.files[0]||null)})),L.createElement("label",{className:"df-field"},L.createElement("span",null,"\u5404\u5355\u4F4D\u54CD\u5E94\u6750\u6599"),L.createElement("input",{"aria-label":"\u4E0A\u4F20\u54CD\u5E94\u6750\u6599",type:"file",multiple:!0,required:!0,accept:$a,onChange:D=>f([...D.target.files])})),w.length>0&&L.createElement("ul",{className:"df-review-files"},w.map((D,Y)=>L.createElement("li",{key:Y},D.name))),L.createElement("p",{className:"df-muted"},"\u652F\u6301 Word\u3001PDF\u3001Excel \u548C\u56FE\u7247\uFF1B\u53EF\u4E00\u6B21\u9009\u62E9\u591A\u5BB6\u6750\u6599\u3002\u6BCF\u4EFD\u4E0D\u8D85\u8FC7 15 MB\uFF0C\u6BCF\u6B21\u6700\u591A 20 \u4EFD\u3001\u5408\u8BA1 100 MB\u3002\u538B\u7F29\u5305\u8BF7\u5148\u89E3\u538B\u3002"),L.createElement("label",{className:"df-field"},L.createElement("span",null,"\u8865\u5145\u5173\u6CE8\u70B9\uFF08\u9009\u586B\uFF09"),L.createElement("textarea",{"aria-label":"\u8865\u5145\u6838\u67E5\u5173\u6CE8\u70B9",rows:3,maxLength:3e3,value:y,onChange:D=>$(D.target.value),placeholder:"\u4F8B\u5982\uFF1A\u91CD\u70B9\u6838\u5BF9\u62A5\u4EF7\u5927\u5C0F\u5199\u3001\u6210\u679C\u4EA4\u4ED8\u65F6\u95F4\u548C\u8D44\u8D28\u6709\u6548\u671F"})),L.createElement("div",{className:"df-actions"},L.createElement("button",{className:"df-primary",disabled:M||ee||!(g||o)||!w.length},M?"\u6B63\u5728\u63D0\u4EA4\u2026":"\u5F00\u59CB\u6838\u67E5"),L.createElement("span",{className:"df-muted"},"\u4F7F\u7528\u201C\u54CD\u5E94\u6587\u4EF6\u6838\u67E5\u201D\u667A\u80FD\u4F53\uFF0C\u6CBF\u7528\u8F6F\u4EF6\u4E2D\u7684\u6A21\u578B\u914D\u7F6E\u3002")))),c.records.length>0&&L.createElement("section",{className:"df-review-history"},L.createElement("div",{className:"df-section-head"},L.createElement("h3",null,"\u6838\u67E5\u8BB0\u5F55"),L.createElement("button",{onClick:()=>J(D=>D+1)},"\u5237\u65B0\u8BB0\u5F55")),L.createElement("div",{className:"df-review-records"},c.records.map(D=>L.createElement("button",{key:D.id,"aria-pressed":k?.id===D.id,onClick:()=>_(D.id)},s(D.created_at)," \xB7 ",ja[D.status]))),k&&L.createElement("article",{"aria-label":"\u54CD\u5E94\u6587\u4EF6\u6838\u67E5\u7ED3\u679C"},L.createElement("div",{className:"df-section-head"},L.createElement("div",null,L.createElement("b",null,ja[k.status]),L.createElement("p",{className:"df-muted"},"\u57FA\u4E8E\u9879\u76EE\u4FEE\u8BA2 ",k.project_revision," \xB7"," ",k.files.length," \u4EFD\u6750\u6599\uFF1B\u540E\u7EED\u6750\u6599\u4FEE\u6539\u8BF7\u91CD\u65B0\u6838\u67E5\u3002")),k.status==="completed"&&L.createElement("button",{onClick:async()=>{try{await h(`/projects/${a.id}/response-reviews/${k.id}/report`,`${a.name}_\u54CD\u5E94\u6587\u4EF6\u6838\u67E5\u8BB0\u5F55_${k.id.slice(0,8)}.md`)}catch(D){j(D.message)}}},"\u4E0B\u8F7D\u6838\u67E5\u8BB0\u5F55")),L.createElement("details",null,L.createElement("summary",null,"\u672C\u6B21\u6838\u67E5\u6750\u6599\u4E0E\u5173\u6CE8\u70B9"),L.createElement("ul",null,k.files.map((D,Y)=>L.createElement("li",{key:Y},D.role,"\uFF1A",D.name))),L.createElement("p",null,k.focus||"\u65E0\u8865\u5145\u5173\u6CE8\u70B9")),k.status==="running"&&L.createElement("p",{role:"status",className:"df-alert"},"\u6B63\u5728\u8BFB\u53D6\u5E76\u6838\u67E5\u6750\u6599\uFF0C\u53EF\u5173\u95ED\u6B64\u7A97\u53E3\uFF0C\u7A0D\u540E\u56DE\u5230\u672C\u9879\u76EE\u67E5\u770B\u7ED3\u679C\u3002"),k.error&&L.createElement("p",{role:"alert",className:"df-alert error"},k.error),k.report&&L.createElement("div",{className:"df-review-report"},E?L.createElement(E,{remarkPlugins:Bt.host.remarkGfm?[Bt.host.remarkGfm]:[],components:{a:({children:D})=>L.createElement("span",null,D),img:()=>null}},k.report):L.createElement("div",{style:{whiteSpace:"pre-wrap"}},k.report))))):L.createElement("p",{role:"status"},"\u6B63\u5728\u8BFB\u53D6\u6838\u67E5\u8BB0\u5F55\u2026"))}var kt=window.QwenPaw,S=kt.host.React,{useState:nt,useEffect:Jt,useRef:Pa}=S;function ln({project:a,stageId:p,selection:r,services:u}){let{request:h,json:s,time:c}=u,[m,g]=nt([]),[b,o]=nt(""),[N,w]=nt(!1),[f,y]=nt(""),[$,x]=nt(0),_=Pa(null);Jt(()=>{let j=!0,q;async function J(){try{let ee=await h(`/projects/${a.id}/assistant`);if(!j)return;g(ee.messages),y(""),ee.messages.some(k=>k.status==="running")&&(q=setTimeout(J,2500))}catch(ee){j&&y(ee.message)}}return J(),()=>{j=!1,clearTimeout(q)}},[a.id,$]),Jt(()=>{_.current?.scrollIntoView?.({block:"nearest"})},[m.length,m.at(-1)?.status]);let M=N||m.some(j=>j.status==="running"),F=kt.host.ReactMarkdown;async function z(j){if(j.preventDefault(),!(!b.trim()||M)){w(!0),y("");try{let q=await h(`/projects/${a.id}/assistant`,s({message:b.trim(),stage_id:p||"overview",file:r?.reference||{}}));g(J=>[...J,q]),o(""),x(J=>J+1)}catch(q){y(q.message)}finally{w(!1)}}}return S.createElement("section",{className:"df-project-chat","aria-label":"\u9879\u76EE\u667A\u80FD\u4F53\u95EE\u7B54"},S.createElement("div",{className:"df-chat-messages","aria-live":"polite"},!m.length&&S.createElement("div",{className:"df-chat-welcome"},["\u672C\u9636\u6BB5\u8FD8\u9700\u8981\u51C6\u5907\u54EA\u4E9B\u6750\u6599\uFF1F","\u5E2E\u6211\u6838\u5BF9\u5F53\u524D\u6587\u4EF6\u4E2D\u7684\u65E5\u671F\u548C\u91D1\u989D\u3002"].map(j=>S.createElement("button",{key:j,onClick:()=>o(j)},j))),m.map(j=>S.createElement("article",{className:"df-chat-turn",key:j.id},S.createElement("div",{className:"df-chat-question"},S.createElement("small",null,"\u6211 \xB7 ",c(j.created_at)),S.createElement("p",null,j.message),j.file_name&&S.createElement("small",null,"\u53C2\u8003\u6587\u4EF6\uFF1A",j.file_name)),j.reply&&S.createElement("div",{className:"df-chat-answer"},S.createElement("small",null,"\u9879\u76EE\u52A9\u624B"),F?S.createElement(F,{remarkPlugins:kt.host.remarkGfm?[kt.host.remarkGfm]:[],components:{img:()=>null,a:({children:q})=>S.createElement("span",null,q)}},j.reply):S.createElement("p",{style:{whiteSpace:"pre-wrap"}},j.reply)),j.status==="running"&&S.createElement("p",{role:"status",className:"df-muted"},"\u6B63\u5728\u7ED3\u5408\u9879\u76EE\u8D44\u6599\u6574\u7406\u56DE\u7B54\u2026"),j.error&&S.createElement("p",{role:"alert",className:"df-alert error"},j.error))),S.createElement("div",{ref:_})),f&&S.createElement("p",{role:"alert",className:"df-alert error"},f,S.createElement("button",{onClick:()=>x(j=>j+1)},"\u91CD\u65B0\u52A0\u8F7D")),S.createElement("form",{className:"df-chat-composer",onSubmit:z},r&&S.createElement("small",{className:"df-chat-context"},"\u53C2\u8003\u6587\u4EF6\uFF1A",r.artifact.title),S.createElement("textarea",{"aria-label":"\u5411\u9879\u76EE\u667A\u80FD\u4F53\u63D0\u95EE",placeholder:"\u8F93\u5165\u5F53\u524D\u9879\u76EE\u7684\u95EE\u9898\u2026",rows:3,maxLength:4e3,value:b,onChange:j=>o(j.target.value)}),S.createElement("div",{className:"df-actions"},S.createElement("button",{className:"df-primary",disabled:M||!b.trim()},M?"\u6B63\u5728\u56DE\u7B54\u2026":"\u53D1\u9001\u95EE\u9898"))))}function Yt({collapsed:a=!1,width:p,maxWidth:r,onResize:u,onToggle:h,project:s,stageId:c,services:m,mode:g,onMode:b,selection:o,onSelect:N,attachment:w,AttachmentPreview:f,onChanged:y,dirty:$=!1}){let x=Pa(null),[_,M]=nt(!1),F=()=>{x.current=null,M(!1)},[z,j]=nt(null),[q,J]=nt("");async function ee(k,E){try{J(""),await m.download(k,E)}catch(v){J(v.message)}}return Jt(()=>{if(g!=="preview"||!o&&!w||z)return;let k=!0;return(kt.workspace?.loadPreview?kt.workspace.loadPreview():Promise.resolve(Ue)).then(E=>k&&j(()=>E)).catch(()=>k&&j(()=>Ue)),()=>{k=!1}},[g,o,w,z]),S.createElement("aside",{className:"df-right-workspace"+(a?" df-pane-collapsed":"")+(_?" df-resizing":""),"aria-label":"\u9879\u76EE\u667A\u80FD\u4F53\u4E0E\u6587\u4EF6\u9884\u89C8"},S.createElement("div",{className:"df-dock-resizer",role:"separator","aria-label":"\u8C03\u6574\u95EE\u7B54\u4E0E\u9884\u89C8\u680F\u5BBD\u5EA6","aria-orientation":"vertical","aria-valuemin":300,"aria-valuemax":r,"aria-valuenow":p,"aria-valuetext":p+" \u50CF\u7D20",tabIndex:0,title:"\u5DE6\u53F3\u62D6\u52A8\u8C03\u6574\u5BBD\u5EA6\uFF1B\u53CC\u51FB\u6062\u590D\u9ED8\u8BA4\u5BBD\u5EA6",onPointerDown:k=>{k.button===0&&(k.preventDefault(),x.current={x:k.clientX,width:p,pointer:k.pointerId},k.currentTarget.setPointerCapture?.(k.pointerId),M(!0))},onPointerMove:k=>{x.current&&x.current.pointer===k.pointerId&&u(x.current.width+x.current.x-k.clientX)},onPointerUp:F,onPointerCancel:F,onLostPointerCapture:F,onDoubleClick:()=>u(500),onKeyDown:k=>{let E={ArrowLeft:p+24,ArrowRight:p-24,Home:300,End:r}[k.key];E!==void 0&&(k.preventDefault(),u(E))}}),S.createElement("button",{className:"df-pane-toggle","aria-label":a?"\u5C55\u5F00\u95EE\u7B54\u4E0E\u9884\u89C8\u680F":"\u6536\u8D77\u95EE\u7B54\u4E0E\u9884\u89C8\u680F","aria-expanded":!a,title:a?"\u5C55\u5F00\u95EE\u7B54\u4E0E\u9884\u89C8\u680F":"\u6536\u8D77\u95EE\u7B54\u4E0E\u9884\u89C8\u680F",onClick:h},S.createElement("span",{"aria-hidden":"true"},a?"\u2039":"\u203A"),S.createElement("span",null,a?"\u95EE\u7B54\u4E0E\u9884\u89C8":"\u6536\u8D77")),S.createElement("header",null,S.createElement("div",null,S.createElement("h2",null,g==="preview"?"\u6587\u4EF6\u9884\u89C8":g==="review"?"\u54CD\u5E94\u6587\u4EF6\u6838\u67E5":"\u9879\u76EE\u95EE\u7B54")),S.createElement("div",{className:"df-dock-tabs",role:"tablist","aria-label":"\u53F3\u4FA7\u5DE5\u4F5C\u533A"},S.createElement("button",{role:"tab","aria-selected":g==="assistant",onClick:()=>b("assistant")},"\u95EE\u7B54"),S.createElement("button",{role:"tab","aria-selected":g==="preview",onClick:()=>b("preview")},"\u9884\u89C8"))),q&&S.createElement("p",{role:"alert",className:"df-alert error"},q),S.createElement("div",{className:"df-right-body",hidden:g!=="assistant"},S.createElement(ln,{project:s,stageId:["overview","profile"].includes(c)?"overview":c,selection:o,services:m}),c==="negotiation"&&S.createElement("button",{className:"df-open-review",onClick:()=>b("review")},"\u54CD\u5E94\u6587\u4EF6\u6838\u67E5 \u2192")),S.createElement("div",{className:"df-right-body",hidden:g!=="review"},S.createElement("button",{className:"df-back-link",onClick:()=>b("assistant")},"\u2190 \u8FD4\u56DE\u95EE\u7B54"),g==="review"&&S.createElement(It,{key:s.id,project:s,services:m,onChanged:y})),S.createElement("div",{className:"df-right-body df-right-preview",hidden:g!=="preview"},$&&S.createElement("p",{className:"df-alert"},"\u4E2D\u95F4\u8868\u5355\u6709\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\uFF0C\u9884\u89C8\u6587\u4EF6\u4FDD\u7559\u751F\u6210\u65F6\u7684\u5185\u5BB9\u3002"),w?S.createElement(f,{key:w.id,file:w,projectId:s.id,download:ee,embedded:!0,onClose:()=>N(null)}):o?S.createElement("section",{className:"df-dock-preview","aria-label":"\u6587\u4EF6\u9884\u89C8"},S.createElement("h3",{title:o.artifact.title},o.artifact.title),z&&o.artifact.extension==="xlsx"?S.createElement("div",{className:"df-dock-office"},S.createElement(z,{artifact:o.artifact,readOnly:!0,hostControls:!0})):z?S.createElement(Ut,{key:o.artifact.id,artifact:o.artifact},S.createElement(z,{artifact:o.artifact,readOnly:!0,hostControls:!0})):S.createElement("p",{role:"status"},"\u6B63\u5728\u6253\u5F00\u9884\u89C8\u2026")):S.createElement("p",{className:"df-dock-empty"},"\u4ECE\u300C\u6587\u4EF6\u751F\u6210\u300D\u3001\u5BA1\u6279\u8D44\u6599\u6216\u5176\u4ED6\u9644\u4EF6\u4E2D\u9009\u62E9\u6587\u4EF6\u9884\u89C8\u3002")))}var Ea=window.QwenPaw.host.React;function St({id:a,label:p,items:r,value:u,onChange:h}){return Ea.createElement("div",{className:"df-workflow-tabs",role:"tablist","aria-label":p},r.map((s,c)=>Ea.createElement("button",{type:"button",role:"tab",key:s.id,className:s.align==="end"?"df-workflow-tab-end":void 0,id:`${a}-tab-${s.id}`,"aria-controls":`${a}-panel-${s.id}`,"aria-selected":u===s.id,tabIndex:u===s.id?0:-1,onClick:()=>h(s.id),onKeyDown:m=>{let g;m.key==="ArrowRight"&&(g=(c+1)%r.length),m.key==="ArrowLeft"&&(g=(c+r.length-1)%r.length),m.key==="Home"&&(g=0),m.key==="End"&&(g=r.length-1),g!==void 0&&(m.preventDefault(),h(r[g].id),m.currentTarget.parentElement.children[g].focus())}},s.label)))}var Xe=["\u9879\u76EE\u7814\u7A76\u5185\u5BB9","\u8003\u6838\u6307\u6807\u4E0E\u8FDB\u5EA6\u5B89\u6392","\u53D7\u9080\u5355\u4F4D\u4E0E\u8D44\u683C\u8981\u6C42","\u8C08\u5224\u8981\u6C42","\u5B9E\u65BD\u65B9\u6848"];function Ta(a,p){if(p==="negotiation"){let r=a.key.split(".")[0];if(["project","research"].includes(r))return Xe[0];if(["deliverables","metrics","workload","milestones"].includes(r))return Xe[1];if(r==="qualification")return Xe[2];if(r==="implementation")return Xe[4];if(["organization","org","contact","purchaser","dates","events","submission","place","budget"].includes(r))return Xe[3];let u={\u9879\u76EE\u8D44\u6599:0,\u7814\u7A76\u5185\u5BB9:0,\u6210\u679C\u4E0E\u8003\u6838:1,\u8FDB\u5EA6\u5B89\u6392:1,\u8D44\u683C\u8981\u6C42:2,\u5355\u4F4D\u4E0E\u8054\u7CFB:3,\u8D39\u7528\u4FE1\u606F:3,\u65E5\u671F\u5B89\u6392:3,\u5730\u70B9\u5B89\u6392:3,\u670D\u52A1\u9009\u5546\u5B9E\u65BD\u65B9\u6848:4}[a.group];if(u!==void 0)return Xe[u]}return/^selection\.member\d+_/.test(a.key)?"\u8BBA\u8BC1\u6210\u5458":/^selection\.partner\d+_/.test(a.key)?"\u5019\u9009\u5355\u4F4D":{\u5355\u4F4D\u4E0E\u8054\u7CFB:"\u8054\u7CFB\u4E0E\u8D39\u7528",\u8D39\u7528\u4FE1\u606F:"\u8054\u7CFB\u4E0E\u8D39\u7528",\u65E5\u671F\u5B89\u6392:"\u65F6\u95F4\u4E0E\u5730\u70B9",\u5730\u70B9\u5B89\u6392:"\u65F6\u95F4\u4E0E\u5730\u70B9",\u670D\u52A1\u9009\u5546\u5B9E\u65BD\u65B9\u6848:"\u5B9E\u65BD\u65B9\u6848"}[a.group]||a.group||"\u586B\u5199\u4FE1\u606F"}var A=window.QwenPaw.host.React,{useEffect:Ia,useRef:pn,useState:fn}=A;function ke({name:a}){return A.createElement("svg",{className:"df-toolbar-icon",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},{template:A.createElement(A.Fragment,null,A.createElement("path",{d:"M8 3h8l4 4v13H8z"}),A.createElement("path",{d:"M16 3v5h4M4 7v14M11 12h6M11 16h6"})),import:A.createElement(A.Fragment,null,A.createElement("path",{d:"M5 3h9l5 5v13H5zM14 3v5h5"}),A.createElement("path",{d:"M12 10v8m-3-3 3 3 3-3"})),export:A.createElement(A.Fragment,null,A.createElement("path",{d:"M5 3h9l5 5v13H5zM14 3v5h5"}),A.createElement("path",{d:"M12 18v-8m-3 3 3-3 3 3"})),save:A.createElement(A.Fragment,null,A.createElement("path",{d:"M4 3h13l4 4v14H4zM8 3v6h9V3M8 21v-8h9v8"})),download:A.createElement(A.Fragment,null,A.createElement("path",{d:"M12 3v12M7 10l5 5 5-5M4 16v5h16v-5"})),file:A.createElement(A.Fragment,null,A.createElement("path",{d:"M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h6"})),settings:A.createElement(A.Fragment,null,A.createElement("path",{d:"M4 6h16M4 12h16M4 18h16"}),A.createElement("circle",{cx:"9",cy:"6",r:"2"}),A.createElement("circle",{cx:"15",cy:"12",r:"2"}),A.createElement("circle",{cx:"9",cy:"18",r:"2"})),calendar:A.createElement(A.Fragment,null,A.createElement("rect",{x:"3",y:"5",width:"18",height:"16",rx:"2"}),A.createElement("path",{d:"M7 3v4M17 3v4M3 11h18M7 15h2M13 15h2"})),more:A.createElement(A.Fragment,null,A.createElement("circle",{cx:"5",cy:"12",r:"1"}),A.createElement("circle",{cx:"12",cy:"12",r:"1"}),A.createElement("circle",{cx:"19",cy:"12",r:"1"})),back:A.createElement("path",{d:"m10 5-7 7 7 7M3 12h18"}),chevron:A.createElement("path",{d:"m7 10 5 5 5-5"})}[a])}function Zt({label:a,icon:p,disabled:r,children:u,iconOnly:h=!1,action:s}){let c=pn(null),[m,g]=fn(!1);return Ia(()=>{let b=N=>{c.current?.contains(N.target)||g(!1)},o=N=>{N.key!=="Escape"||!c.current?.open||(N.preventDefault(),N.stopPropagation(),g(!1),c.current.querySelector("summary").focus())};return document.addEventListener("pointerdown",b),document.addEventListener("keydown",o,!0),()=>{document.removeEventListener("pointerdown",b),document.removeEventListener("keydown",o,!0)}},[]),Ia(()=>{r&&g(!1)},[r]),A.createElement("details",{className:"df-toolbar-menu"+(h?" df-toolbar-menu-more":""),ref:c,open:m},A.createElement("summary",{"aria-label":a,title:a,"aria-disabled":r||void 0,tabIndex:r?-1:0,onClick:b=>{b.preventDefault(),r||g(o=>!o)},onKeyDown:b=>{r&&["Enter"," "].includes(b.key)&&b.preventDefault()}},A.createElement(ke,{name:p}),!h&&A.createElement("span",null,a),!h&&A.createElement(ke,{name:"chevron"})),m&&A.createElement("div",{className:"df-toolbar-popover",role:"region","aria-label":a+"\u83DC\u5355"},u,s&&A.createElement("button",{type:"button",onClick:()=>{g(!1),s.onClick()}},s.label)))}var it=window.QwenPaw,H=it.host.React,{useEffect:Dt,useRef:cn,useState:Nt}=H,Sa=/审批|批复|回执|签章|签字|审查意见|论证意见|验收意见|验收凭据|付款凭证/;function Da(a){let p=[],r=[];for(let u of a){let h=Sa.test(u.name),s=u.files.filter(m=>h||m.approval_review||Sa.test(m.name)),c=u.files.filter(m=>!s.includes(m));(h||s.length)&&p.push({...u,files:s}),(!h||c.length)&&r.push({...u,files:c})}return{approvals:p,attachments:r}}function mn({file:a,projectId:p,agentId:r,active:u,availableIds:h}){let s=cn(new Map),[c,m]=Nt(null),[g,b]=Nt(""),[o,N]=Nt(0),[w,f]=Nt(null),y=a?.name.split(".").pop().toLowerCase(),$=["pdf","png","jpg","jpeg","webp","gif"].includes(y),x=a?a.id+":"+(a.sha256||""):"";if(Dt(()=>()=>{for(let _ of s.current.values())URL.revokeObjectURL(_.url);s.current.clear()},[]),Dt(()=>{let _=new Set(h.split(","));for(let[M,F]of s.current)_.has(M.split(":")[0])||(s.current.delete(M),URL.revokeObjectURL(F.url))},[h]),Dt(()=>{if(!u||!a||!$)return;b("");let _=s.current.get(x);if(_){m({identity:x,url:_.url});return}m(null);let M=new AbortController,F=window.setTimeout(()=>{b("\u8BFB\u53D6\u8F83\u6162\uFF0C\u8BF7\u91CD\u8BD5\u6216\u4E0B\u8F7D\u539F\u6587\u4EF6\u67E5\u770B\u3002"),M.abort()},2e4);return it.host.fetch(`/document-forms/projects/${p}/files/${a.id}`,{signal:M.signal,headers:r?{"X-Agent-Id":r}:{}}).then(async z=>{if(!z.ok)throw new Error("\u6587\u4EF6\u672A\u80FD\u6253\u5F00\uFF0C\u8BF7\u91CD\u8BD5\u6216\u4E0B\u8F7D\u539F\u6587\u4EF6\u3002");let j=await z.blob();if(M.signal.aborted)return;let q=URL.createObjectURL(new Blob([j],{type:y==="pdf"?"application/pdf":"image/"+(y==="jpg"?"jpeg":y)}));s.current.set(x,{url:q,size:j.size});let J=[...s.current.values()].reduce((ee,k)=>ee+k.size,0);for(let[ee,k]of s.current){if(s.current.size<=3&&J<=32*1024*1024)break;ee!==x&&(s.current.delete(ee),URL.revokeObjectURL(k.url),J-=k.size)}m({identity:x,url:q})}).catch(z=>{M.signal.aborted||b(z.message)}).finally(()=>window.clearTimeout(F)),()=>{window.clearTimeout(F),M.abort()}},[x,u,$,p,r,o]),Dt(()=>{if(!u||y!=="pdf"||c?.identity!==x||w)return;let _=!0,M=!!it.workspace?.loadPdfPreview,F=it.workspace?.loadPdfPreview||it.workspace?.loadPreview;if(F)return F().then(z=>{_&&f({component:z,direct:M})}).catch(()=>{_&&b("PDF \u9605\u8BFB\u5668\u672A\u80FD\u6253\u5F00\uFF0C\u8BF7\u91CD\u8BD5\u6216\u4E0B\u8F7D\u539F\u6587\u4EF6\u3002")}),()=>{_=!1}},[u,y,c,x,w,o]),!a)return H.createElement("div",{className:"df-approval-empty"},"\u5C1A\u672A\u4E0A\u4F20\u5BA1\u6279\u6587\u4EF6");if(!$)return H.createElement("div",{className:"df-approval-empty"},"\u6B64\u6587\u4EF6\u53EF\u901A\u8FC7\u201C\u9884\u89C8\u201D\u6253\u5F00\uFF1BPDF \u6216\u56FE\u7247\u53EF\u5728\u8FD9\u91CC\u76F4\u63A5\u6D4F\u89C8\u3002");if(g)return H.createElement("div",{className:"df-approval-empty",role:"alert"},H.createElement("p",null,g),H.createElement("button",{onClick:()=>N(_=>_+1)},"\u91CD\u65B0\u52A0\u8F7D\u5BA1\u6279\u6587\u4EF6"));if(!c||c.identity!==x)return H.createElement("div",{className:"df-approval-empty",role:"status"},"\u6B63\u5728\u8BFB\u53D6\u5BA1\u6279\u6587\u4EF6\u2026");if(y==="pdf"&&w){let _=w.component;return H.createElement("div",{className:"df-approval-pdf",role:"region","aria-label":a.name},w.direct?H.createElement(_,{url:c.url,fileSize:a.size,theme:"light"}):H.createElement(_,{artifact:{id:a.id,title:a.name,source:"uploaded",extension:"pdf",mimeType:"application/pdf",binaryUrl:c.url,agentId:r,size:a.size},readOnly:!0,hostControls:!0}))}return y==="pdf"&&(it.workspace?.loadPdfPreview||it.workspace?.loadPreview)?H.createElement("div",{className:"df-approval-empty",role:"status"},"\u6B63\u5728\u6253\u5F00 PDF \u9605\u8BFB\u5668\u2026"):y==="pdf"?H.createElement("iframe",{className:"df-approval-pdf",title:a.name,src:c.url+"#view=FitH"}):H.createElement("div",{className:"df-approval-image-scroll"},H.createElement("img",{src:c.url,alt:a.name,decoding:"async"}))}function Rt({projectId:a,materials:p,active:r,onUpload:u,onEdit:h,onAdd:s,onPreview:c,onDownload:m,onDelete:g,busy:b,review:o}){let[N,w]=Nt(""),[f,y]=Nt(""),$=p.find(z=>z.id===N)||p.find(z=>z.files.length)||p[0],x=$?.files||[],_=x.find(z=>z.id===f)||x.at(-1),M=x.at(-1)?.id;Dt(()=>y(""),[M]);let F=it.host.getSelectedAgentId?.();return H.createElement("section",{className:"df-paper df-approval-documents",id:"df-node-materials"},H.createElement("div",{className:"df-section-head"},H.createElement("h2",null,"\u5BA1\u6279\u8D44\u6599"),H.createElement("div",{className:"df-actions"},$&&H.createElement("button",{"aria-label":"\u4E0A\u4F20"+$.name,title:"\u4E0A\u4F20"+$.name,onClick:()=>u($)},"\u4E0A\u4F20\u5BA1\u6279\u6587\u4EF6"),$&&H.createElement("button",{"aria-label":"\u7F16\u8F91"+$.name,onClick:()=>h($)},"\u529E\u7406\u4FE1\u606F"),H.createElement("button",{onClick:s},"\uFF0B \u6DFB\u52A0\u6750\u6599"))),p.length>0&&H.createElement("div",{className:"df-approval-file-tools"},H.createElement("select",{"aria-label":"\u5BA1\u6279\u6750\u6599\u7C7B\u578B",value:$.id,onChange:z=>{w(z.target.value),y("")}},p.map(z=>H.createElement("option",{key:z.id,value:z.id},z.name))),_&&H.createElement("select",{"aria-label":"\u5BA1\u6279\u6587\u4EF6\u7248\u672C",value:_.id,onChange:z=>y(z.target.value)},[...x].reverse().map((z,j)=>H.createElement("option",{key:z.id,value:z.id},"V",z.version||x.length-j," \xB7 ",z.name))),_&&H.createElement("span",{className:"df-muted df-approval-versions"},x.length," \u4EFD\u6587\u4EF6 / \u7248\u672C \xB7 \u6700\u65B0\uFF1A",x.at(-1).name),_&&H.createElement("div",{className:"df-actions"},!["pdf","png","jpg","jpeg","webp","gif"].includes(_.name.split(".").pop().toLowerCase())&&H.createElement("button",{onClick:()=>c(_)},"\u9884\u89C8"),H.createElement("button",{"aria-label":"\u4E0B\u8F7D"+_.name+"\u7248\u672C"+(_.version||x.indexOf(_)+1),onClick:()=>m(_)},"\u4E0B\u8F7D\u539F\u6587\u4EF6"),g&&H.createElement("button",{className:"df-delete-file",disabled:b,"aria-label":"\u5220\u9664"+_.name+"\u7248\u672C"+(_.version||x.indexOf(_)+1),onClick:()=>g($,_)},"\u5220\u9664"))),o,H.createElement(mn,{key:a+":"+F,projectId:a,file:_,agentId:F,active:r,availableIds:p.flatMap(z=>z.files.map(j=>j.id)).join(",")}))}var Be=window.QwenPaw,e=Be.host.React,{useState:V,useEffect:Ve,useLayoutEffect:un,useRef:Ae}=e,gn=()=>e.createElement("svg",{width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.6",strokeLinejoin:"round",strokeLinecap:"round","aria-hidden":!0,style:{verticalAlign:"middle",flexShrink:0}},e.createElement("path",{d:"M6 2.9h8.5l4.9 4.9v12.1q0 1.2-1.2 1.2H6q-1.4 0-1.4-1.4V4.3q0-1.4 1.4-1.4Z"}),e.createElement("path",{d:"M14.1 3.2v4.9H19M8 11h5.9"}),e.createElement("path",{d:"M8 17.2c1.4-2.25 2.2-3.5 3.1-3.15 1.1.42-.05 3.28 1.05 3.28.8 0 1.2-1.03 1.8-1.03.63 0 1.02.56 2.15.56"})),Vt={pending:"\u672A\u5F00\u59CB",in_progress:"\u8FDB\u884C\u4E2D",submitted:"\u5DF2\u63D0\u4EA4",completed:"\u5DF2\u5B8C\u6210"},La={pending:"\u5F85\u51C6\u5907",preparing:"\u6574\u7406\u4E2D",ready:"\u5F85\u63D0\u4EA4",submitted:"\u5DF2\u63D0\u4EA4",done:"\u5DF2\u5B8C\u6210",na:"\u4E0D\u9002\u7528"},bn=["\u4E0A\u62A5\u8BA1\u5212","\u9009\u5546\u8BBA\u8BC1","\u5546\u52A1\u8C08\u5224","\u5F00\u9898\u8BBA\u8BC1","\u5408\u540C\u5BA1\u67E5","\u7ED3\u9898\u9A8C\u6536","\u5F52\u6863\u4ED8\u6B3E"],Ma=a=>a?new Date(a).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}):"";function rt({title:a,children:p,onClose:r,error:u,busy:h=!1}){let s=Ae(null);return Ve(()=>{let c=document.activeElement;return s.current?.querySelector("input,select,textarea,button")?.focus(),()=>{c?.isConnected&&c.focus()}},[]),e.createElement("div",{className:"df-dialog-backdrop"},e.createElement("section",{ref:s,className:"df-dialog df-paper",role:"dialog","aria-modal":"true","aria-label":a,onKeyDown:c=>{if(c.key==="Escape"&&!h&&(c.stopPropagation(),r()),c.key==="Tab"){let m=[...s.current.querySelectorAll("button,input,textarea,select,a[href]")].filter(g=>!g.disabled);c.shiftKey&&document.activeElement===m[0]&&(c.preventDefault(),m.at(-1)?.focus()),!c.shiftKey&&document.activeElement===m.at(-1)&&(c.preventDefault(),m[0]?.focus())}}},e.createElement("div",{className:"df-section-head"},e.createElement("h2",null,a),e.createElement("button",{type:"button",disabled:h,onClick:r,"aria-label":"\u5173\u95ED"+a},"\xD7")),u&&e.createElement("p",{role:"alert",className:"df-alert error"},u),p))}function Oa({file:a,projectId:p,download:r,onClose:u,embedded:h=!1}){let[s,c]=V(null),[m,g]=V(""),[b,o]=V(""),N=a.name.split(".").pop().toLowerCase(),w=["pdf","png","jpg","jpeg"].includes(N)&&!Be.workspace?.loadPreview;Ve(()=>{let $=!0,x;return w?Be.host.fetch(`/document-forms/projects/${p}/files/${a.id}`).then(async _=>{if(!_.ok)throw new Error("\u9884\u89C8\u672A\u80FD\u6253\u5F00\uFF0C\u8BF7\u4E0B\u8F7D\u67E5\u770B");let M=await _.blob();$&&(x=URL.createObjectURL(new Blob([M],{type:a.mime})),g(x))}).catch(_=>$&&o(_.message)):Be.workspace?.loadPreview||["doc","docx","xls","xlsx","ppt","pptx"].includes(N)?(Be.workspace?.loadPreview?Be.workspace.loadPreview():Promise.resolve(Ue)).then(_=>$&&c(()=>_)).catch(()=>$&&c(()=>Ue)):o("\u6B64\u683C\u5F0F\u8BF7\u4E0B\u8F7D\u540E\u67E5\u770B\u3002"),()=>{$=!1,x&&URL.revokeObjectURL(x)}},[a.id]);let f={id:a.id,title:a.name,source:"uploaded",extension:N,mimeType:a.mime,binaryUrl:a.preview_url,agentId:Be.host.getSelectedAgentId?.(),createdAt:Date.parse(a.uploaded_at)};return e.createElement(h?"section":rt,{...h?{className:"df-dock-preview","aria-label":"\u6587\u4EF6\u9884\u89C8"}:{title:a.name,onClose:u}},h&&e.createElement("h3",null,a.name),e.createElement("div",{className:"df-attachment-preview"},b?e.createElement("p",{role:"alert"},b):w&&m?N==="pdf"?e.createElement("iframe",{title:a.name,src:m,sandbox:"allow-same-origin"}):e.createElement("img",{src:m,alt:a.name}):s?e.createElement(s,{artifact:f,readOnly:!0,hostControls:!0}):e.createElement("p",{role:"status"},"\u6B63\u5728\u6253\u5F00\u9884\u89C8\u2026")),e.createElement("div",{className:"df-actions"},e.createElement("button",{onClick:()=>r(`/projects/${p}/files/${a.id}`,a.name)},"\u4E0B\u8F7D\u539F\u6587\u4EF6"),e.createElement("button",{onClick:u},"\u5173\u95ED\u9884\u89C8")))}function Aa(){let a=new Date;return`${a.getFullYear()}-${String(a.getMonth()+1).padStart(2,"0")}-${String(a.getDate()).padStart(2,"0")}`}function Lt(a,p){if(a.status==="completed")return{kind:"done",text:a.approval_date?`${a.id==="selection"?"\u5BA1\u6279\u65E5\u671F":"\u6279\u590D\u65E5\u671F"} ${a.approval_date}`:a.due_date?`\u8BA1\u5212\u65E5\u671F ${a.due_date} \xB7 \u5DF2\u529E\u7ED3`:"\u5DF2\u529E\u7ED3"};if(!a.due_date)return{kind:"unset",text:"\u672A\u8BBE\u7F6E\u8BA1\u5212\u65E5\u671F"};let r=Math.round((Date.parse(a.due_date)-Date.parse(p))/864e5);return Number.isFinite(r)?{kind:r<0?"overdue":r<=3?"soon":"scheduled",text:`${a.due_date} \xB7 ${r<0?`\u5DF2\u903E\u671F ${-r} \u5929`:r===0?"\u4ECA\u5929\u5230\u671F":r<=3?`${r} \u5929\u540E\u5230\u671F`:`\u5269\u4F59 ${r} \u5929`}`}:{kind:"unset",text:"\u8BF7\u68C0\u67E5\u8BA1\u5212\u65E5\u671F"}}function ea({Editor:a,services:p}){let{request:r,json:u,download:h,Field:s}=p,[c,m]=V(Aa);Ve(()=>{let t=()=>m(Aa()),C=setInterval(t,6e4);return window.addEventListener("focus",t),()=>{clearInterval(C),window.removeEventListener("focus",t)}},[]);let[g,b]=V([]),[o,N]=V(null),[w,f]=V("overview"),[y,$]=V(""),[x,_]=V(null),[M,F]=V(!1),[z,j]=V(!1),[q,J]=V(""),[ee,k]=V(0),[E,v]=V("form"),[D,Y]=V(""),[R,ge]=V(null),[B,ie]=V(""),[we,te]=V(""),[Qe,be]=V(""),[fe,X]=V(null),[P,se]=V({}),[Le,Ye]=V([]),[Ne,zt]=V(null),[ot,Pe]=V(null),[Fe,bt]=V(!1),[Ft,Ze]=V(!1),[Q,jt]=V(()=>{try{let t=Number(window.localStorage.getItem("ugsci.document-forms.right-width"));return Number.isFinite(t)&&t>=300&&t<=3e3?t:500}catch{return 500}}),[dt,ht]=V(1200),$t=Ae(null);Ve(()=>{let t=$t.current;if(!t||!o?.single_form)return;let C=()=>{let G=t.getBoundingClientRect().width;if(G<=850)return;let oe=t.querySelector(".df-project-sidebar").getBoundingClientRect().width,Z=Math.max(300,Math.floor(G-oe-(window.innerWidth<=1050?380:440)));ht(Z),jt(qe=>Math.min(Z,Math.max(300,qe)))};C();let T=typeof ResizeObserver=="function"?new ResizeObserver(C):null;return T?.observe(t),window.addEventListener("resize",C),()=>{T?.disconnect(),window.removeEventListener("resize",C)}},[Fe,o?.single_form]),Ve(()=>{try{window.localStorage.setItem("ugsci.document-forms.right-width",String(Q))}catch{}},[Q]);let _e=t=>jt(Math.min(dt,Math.max(300,Math.round(t)))),[Me,Ce]=V(null),[qt,ye]=V("assistant"),ce=Ae(!0),Re=Ae(0),st=Ae(null),me=Ae(null),et=Ae(""),lt=Ae(null),pt=Ae(null);pt.current=o?.id,Ve(()=>{lt.current?.scrollTo?.({top:0})},[o?.id,w,x?.id]);let tt=Be.host.useTheme?.()||"light",I=o?.stages.find(t=>t.id===w),ae=o?.forms.filter(t=>t.stage_id===w)||[],{approvals:Ee,attachments:Te}=Da(I?.materials||[]),he=(o?.stages.find(t=>t.id==="plan")?.materials.flatMap(t=>t.files).filter(t=>t.approval_review)||[]).at(-1),ft=()=>!M&&!z||window.confirm("\u8D44\u6599\u6709\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\uFF0C\u662F\u5426\u653E\u5F03\u8FD9\u4E9B\u4FEE\u6539\u5E76\u79BB\u5F00\uFF1F");async function Ie(){let t=await r("/projects");return ce.current&&b(t),t}async function re(t=o?.id,C=!1){let T=t?await r("/projects/"+t):null;return ce.current&&T&&(C||!pt.current||pt.current===t)&&(pt.current!==T.id&&(Pe(null),Ce(null),ye("assistant")),pt.current=T.id,N(G=>G?.id===T.id&&G.revision>T.revision?G:T)),await Ie(),T}Ve(()=>(ce.current=!0,ie("\u8F7D\u5165\u9879\u76EE"),Ie().then(async t=>{if(t.length&&ce.current){let C=await r("/projects/"+t[0].id);ce.current&&N(C)}}).catch(t=>ce.current&&te(t.message)).finally(()=>ce.current&&ie("")),()=>{ce.current=!1,Re.current++}),[]),Ve(()=>{let t=C=>{(M||z)&&(C.preventDefault(),C.returnValue="")};return window.addEventListener("beforeunload",t),()=>window.removeEventListener("beforeunload",t)},[M,z]);async function ne(t,C){if(B)return;let T=++Re.current;ie(t),te(""),be("");try{await C()}catch(G){ce.current&&T===Re.current&&te(G.message)}finally{ce.current&&T===Re.current&&ie("")}}async function Pt(t){ft()&&await ne("\u6253\u5F00\u9879\u76EE",async()=>{_(null),F(!1),j(!1),f("overview"),v("form"),await re(t,!0),_(null),F(!1),j(!1),Pe(null),Ce(null),ye("assistant"),f("overview")})}async function ze(t,C="form",T,G){ft()&&(f(t),v(C),_(null),F(!1),j(!1),be(""),te(""),o.single_form&&o.stages.some(oe=>oe.id===t)&&await ne("\u6253\u5F00\u9879\u76EE\u8868\u5355",async()=>{let oe=await r(`/projects/${o.id}/form`,u({revision:o.revision,stage_id:t}));await re(),_({id:oe.id,view:"edit",revision:oe.revision,initialDraft:oe,initialFormTab:T,initialFocusKey:G?.key??(G?.name?oe.fields.find(Z=>/^selection\.partner\d+_name$/.test(Z.key)&&Z.value.trim()===G.name)?.key:void 0)})}))}function je(t,C){se(C),X(t),te("")}async function le(t,C,T="POST"){let G=await r(t,{...u({...C,revision:o.revision}),method:T});return ce.current&&(N(G),X(null)),await Ie(),G}function Et(t){return ne(t?"\u8BFB\u53D6\u9636\u6BB5 Excel":"\u51C6\u5907\u8C08\u5224\u8868\u5355",async()=>{let C;if(t){let T=new FormData;T.append("revision",o.revision),T.append("stage_id",w),T.append("workbook",t),C=await r(`/projects/${o.id}/${o.single_form?"form":"cases"}/import`,{method:"POST",body:T})}else C=await r(`/projects/${o.id}/${o.single_form?"form":"cases"}`,u({revision:o.revision,stage_id:w}));await re(),_({id:C.id,view:"edit",revision:C.revision,initialDraft:o.single_form?C:void 0}),F(!1),t&&be(C.templates.length?"\u5DF2\u8BFB\u53D6\u53D8\u91CF\u914D\u7F6E\uFF0C\u5E76\u8F7D\u5165\u9ED8\u8BA4 Word \u6A21\u677F\u3002":"\u5DF2\u8BFB\u53D6\u672C\u9636\u6BB5\u53D8\u91CF\u914D\u7F6E\uFF0C\u8BF7\u6DFB\u52A0\u5BF9\u5E94\u7684 Word \u6A21\u677F\u3002")})}function xt(t){if(!t)return;let C=et.current;return ne("\u4FDD\u5B58\u6750\u6599",async()=>{let T=new FormData;T.append("revision",o.revision),T.append("file",t);let G=await r(`/projects/${o.id}/stages/${w}/materials/${C}/files`,{method:"POST",body:T});N(G),await Ie();let oe=G.stages.find(qe=>qe.id===w),Z=oe?.materials.find(qe=>qe.id===C)?.files.at(-1);be(oe?.status==="completed"&&oe.completion_file_id===Z?.id?`\u5BA1\u6279\u6587\u4EF6\u5DF2\u4FDD\u5B58\uFF0C\u672C\u9636\u6BB5\u5DF2\u81EA\u52A8\u6807\u8BB0\u4E3A\u5DF2\u5B8C\u6210\uFF0C${Lt(oe,c).text}\u3002`:Z?.approval_review?.status==="ready"&&Z.approval_review.fields?.length?`\u5BA1\u6279\u6587\u4EF6\u5DF2\u4FDD\u5B58\uFF0C\u5E76\u8BC6\u522B\u51FA ${Z.approval_review.fields.length} \u9879\u5BA1\u6279\u7ED3\u679C\u3002`:w==="selection"&&Z?.approval_review?.message?`\u5BA1\u6279\u6587\u4EF6\u5DF2\u4FDD\u5B58\u3002${Z.approval_review.message}`:"\u6750\u6599\u5DF2\u4FDD\u5B58\uFF0C\u539F\u6709\u7248\u672C\u7EE7\u7EED\u4FDD\u7559\u3002\u8BF7\u6838\u5BF9\u540E\u66F4\u65B0\u6750\u6599\u72B6\u6001\u3002")})}let ue=o?`/projects/${o.id}`:"",at=I?.id==="negotiation"&&o.single_form&&x&&R&&Be.host.ReactDOM?.createPortal&&!Te.some(t=>t.files.length||t.required||t.note?.trim()||t.status!=="pending"),vt=[{id:"form",label:"\u5185\u5BB9\u586B\u5199"},...o?.single_form?[{id:"generate",label:"\u6587\u4EF6\u751F\u6210"}]:[],...I?.id==="negotiation"?[{id:"response",label:"\u54CD\u5E94\u6587\u4EF6\u6838\u67E5"},{id:"post-meeting",label:"\u4F1A\u540E\u6750\u6599"}]:[],{id:"materials",label:"\u5BA1\u6279\u8D44\u6599"},...!at||E==="attachments"?[{id:"attachments",label:"\u5176\u4ED6\u9644\u4EF6"}]:[]],He=t=>{t.preventDefault(),ne("\u4FDD\u5B58\u6750\u6599\u4FE1\u606F",()=>le(`${ue}/stages/${w}/materials${P.id?"/"+P.id:""}`,P,P.id?"PUT":"POST"))},xe=t=>ne("\u6574\u7406\u4E0B\u8F7D\u5305",()=>h(ue+"/bundle"+(t?"?stage_id="+t:""),`${o.name}_${t?I.title:"\u5168\u6D41\u7A0B\u6750\u6599"}.zip`));return e.createElement("main",{ref:$t,style:{"--df-dock-size":Q+"px"},className:"df-app df-project-app"+(o?.single_form?" df-three-column":"")+(Fe?" df-left-collapsed":"")+(Ft?" df-right-collapsed":""),"data-theme":tt},e.createElement("style",null,Ca+za),e.createElement("input",{ref:st,type:"file",accept:".xlsx",hidden:!0,"aria-label":"\u5BFC\u5165\u9636\u6BB5 Excel",onChange:t=>{let C=t.target.files[0];t.target.value="",C&&Et(C)}}),e.createElement("input",{ref:me,type:"file",accept:".doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,.png,.jpg,.jpeg,.zip,.txt,.csv",hidden:!0,"aria-label":"\u4E0A\u4F20\u9636\u6BB5\u6750\u6599",onChange:t=>{let C=t.target.files[0];t.target.value="",xt(C)}}),e.createElement("aside",{className:"df-sidebar df-project-sidebar"+(Fe?" df-pane-collapsed":""),"aria-label":"\u9879\u76EE\u9009\u62E9"},e.createElement("button",{className:"df-pane-toggle","aria-label":Fe?"\u5C55\u5F00\u9879\u76EE\u680F":"\u6536\u8D77\u9879\u76EE\u680F","aria-expanded":!Fe,title:Fe?"\u5C55\u5F00\u9879\u76EE\u680F":"\u6536\u8D77\u9879\u76EE\u680F",onClick:()=>bt(t=>!t)},e.createElement("span",{"aria-hidden":"true"},Fe?"\u203A":"\u2039"),e.createElement("span",null,Fe?"\u9879\u76EE":"\u6536\u8D77")),e.createElement("div",{className:"df-brand",style:{display:"flex",alignItems:"center",gap:10}},e.createElement(gn,null),"\u5916\u534F\u52A9\u624B"),e.createElement("button",{className:"df-primary df-new",disabled:!!B||!!q,onClick:()=>{ft()&&je("create",{name:"",code:"",owner:""})}},"\uFF0B \u65B0\u5EFA\u9879\u76EE"),e.createElement("label",{className:"df-project-search"},e.createElement("span",{className:"df-sr-only"},"\u641C\u7D22\u9879\u76EE"),e.createElement("input",{"aria-label":"\u641C\u7D22\u9879\u76EE",placeholder:"\u641C\u7D22\u9879\u76EE\u540D\u79F0\u6216\u7F16\u53F7",value:y,onChange:t=>$(t.target.value)})),e.createElement("div",{className:"df-caption"},"\u6211\u7684\u9879\u76EE ",e.createElement("span",null,g.length)),e.createElement("nav",{"aria-label":"\u9879\u76EE\u5217\u8868"},g.filter(t=>(t.name+" "+t.code).toLowerCase().includes(y.trim().toLowerCase())).map(t=>e.createElement("button",{key:t.id,disabled:!!B||!!q,"aria-current":o?.id===t.id?"page":void 0,onClick:()=>Pt(t.id)},e.createElement("b",null,t.name),e.createElement("small",null,t.code||"\u672A\u8BBE\u7F16\u53F7"," \xB7 ",t.completed,"/7 \u9636\u6BB5\u5B8C\u6210")))),y.trim()&&!g.some(t=>(t.name+" "+t.code).toLowerCase().includes(y.trim().toLowerCase()))&&e.createElement("div",{className:"df-search-empty",role:"status"},e.createElement("p",null,"\u672A\u627E\u5230\u9879\u76EE"),e.createElement("button",{onClick:()=>$("")},"\u6E05\u9664\u641C\u7D22")),e.createElement("div",{className:"df-sidebar-foot",hidden:!!(o?.single_form&&I&&x)},e.createElement("button",{disabled:!!B||!!q,onClick:()=>ne("\u4E0B\u8F7D\u914D\u5957\u6A21\u677F",()=>h("/starter","\u6587\u4E66\u586B\u62A5_\u914D\u5957\u6A21\u677F.zip"))},"\u4E0B\u8F7D\u914D\u5957\u6A21\u677F \u2197"))),e.createElement("section",{className:"df-main df-project-main",ref:lt},e.createElement("header",{className:"df-header"},e.createElement("div",null,e.createElement("h1",null,o?.name||"\u9879\u76EE\u5DE5\u4F5C\u53F0"),e.createElement("p",null,o?[o.code||"\u672A\u8BBE\u9879\u76EE\u7F16\u53F7",o.owner&&"\u7ECF\u529E\u4EBA\uFF1A"+o.owner].filter(Boolean).join("\u3000\xB7\u3000"):"\u7BA1\u7406\u5916\u534F\u9879\u76EE\u3001\u9636\u6BB5\u6750\u6599\u4E0E\u529E\u7406\u8FDB\u5EA6\u3002")),o&&e.createElement("div",{className:"df-actions"},e.createElement("button",{disabled:!!B||!!q,onClick:()=>ze("profile")},"\u57FA\u7840\u4FE1\u606F\u586B\u62A5"),e.createElement("button",{disabled:!!B||!!q,onClick:()=>xe()},"\u4E0B\u8F7D\u9879\u76EE\u6750\u6599"))),we&&e.createElement("div",{role:"alert",className:"df-alert error"},we,e.createElement("button",{"aria-label":"\u5173\u95ED\u9519\u8BEF\u63D0\u793A",onClick:()=>te("")},"\xD7")),Qe&&e.createElement("div",{className:"df-alert",role:"status"},Qe),Ne&&Ne.projectId===o?.id&&Ne.stageId===w&&e.createElement("div",{className:"df-alert df-file-deleted",role:"status"},e.createElement("span",null,"\u5DF2\u5220\u9664 V",Ne.file.version," \xB7 ",Ne.file.name),e.createElement("button",{disabled:!!B||!!q,onClick:()=>ne("\u64A4\u9500\u5220\u9664",async()=>{let t=await r(`/projects/${Ne.projectId}/stages/${Ne.stageId}/materials/${Ne.materialId}/files/${Ne.file.id}/restore`,u({revision:o.revision}));N(t),zt(null),be("\u5BA1\u6279\u6587\u4EF6\u5DF2\u6062\u590D\u3002"),await Ie()})},"\u64A4\u9500\u5220\u9664")),B&&e.createElement("div",{className:"df-progress",role:"status"},B,"\u2026"),o?e.createElement(e.Fragment,null,e.createElement("nav",{className:"df-project-tabs","aria-label":"\u9879\u76EE\u9636\u6BB5"},e.createElement("button",{className:w==="overview"?"active":"",disabled:!!B||!!q,onClick:()=>ze("overview")},"\u9879\u76EE\u603B\u89C8"),o.stages.map((t,C)=>e.createElement("button",{key:t.id,"aria-current":w===t.id?"step":void 0,className:w===t.id?"active":"",disabled:!!B||!!q,onClick:()=>ze(t.id)},e.createElement("small",null,String(C+1).padStart(2,"0"))," ",t.title,e.createElement("span",{className:"df-state df-state-"+t.status},t.upstream_changed.length||t.documents_changed?"\u5F85\u590D\u6838":Vt[t.status])))),e.createElement("fieldset",{className:"df-content",disabled:!!B||!!q},w==="overview"&&e.createElement(e.Fragment,null,o.migrated&&e.createElement("p",{className:"df-muted df-migration-note"},"\u5386\u53F2\u586B\u62A5\u5DF2\u6309\u9879\u76EE\u540D\u79F0\u6216\u7F16\u53F7\u5F52\u5165\u5546\u52A1\u8C08\u5224\u9636\u6BB5\uFF0C\u539F\u8868\u5355\u3001\u751F\u6210\u6279\u6B21\u548C\u6587\u4EF6\u5747\u4FDD\u7559\u3002"),e.createElement("section",{className:"df-project-metrics"},e.createElement("div",null,e.createElement("b",null,o.stages.filter(t=>t.status==="completed").length,e.createElement("small",null,"/ ",o.stages.length)),e.createElement("span",null,"\u5DF2\u5B8C\u6210\u9636\u6BB5")),e.createElement("div",null,e.createElement("b",null,o.stages.reduce((t,C)=>t+C.materials.filter(T=>!["done","na"].includes(T.status)).length,0)),e.createElement("span",null,"\u5F85\u6574\u7406\u6750\u6599")),e.createElement("div",null,e.createElement("b",null,o.forms.reduce((t,C)=>t+C.outputs,0)),e.createElement("span",null,"\u5DF2\u751F\u6210\u6587\u4EF6")),e.createElement("div",null,e.createElement("b",null,o.stages.filter(t=>t.upstream_changed.length||t.documents_changed).length),e.createElement("span",null,"\u5F85\u590D\u6838\u9636\u6BB5"))),e.createElement("div",{className:"df-project-stage-grid"},o.stages.map((t,C)=>e.createElement("button",{className:"df-paper df-stage-card",key:t.id,onClick:()=>ze(t.id)},e.createElement("div",{className:"df-section-head"},e.createElement("small",null,"\u9636\u6BB5 ",String(C+1).padStart(2,"0")),e.createElement("span",{className:"df-state df-state-"+t.status},t.upstream_changed.length||t.documents_changed?"\u5F85\u590D\u6838":Vt[t.status])),e.createElement("h2",null,t.title),e.createElement("p",null,t.purpose),e.createElement("span",{className:"df-deadline "+Lt(t,c).kind},Lt(t,c).text),e.createElement("footer",null,e.createElement("span",null,t.materials.filter(T=>["done","na"].includes(T.status)).length,"/",t.materials.length," \u9879\u6750\u6599\u5DF2\u5904\u7406"),e.createElement("span",null,t.upstream_changed.length||t.documents_changed?"\u6709\u53D8\u66F4\u5F85\u590D\u6838":t.due_date?"\u8BA1\u5212 "+t.due_date:"\u8FDB\u5165\u9636\u6BB5 \u2192"))))),e.createElement("section",{className:"df-paper df-project-hint"},e.createElement("h2",null,"\u4E00\u4EFD\u9879\u76EE\u5E95\u7A3F\uFF0C\u8D2F\u7A7F\u5404\u9636\u6BB5"),e.createElement("p",null,"\u9879\u76EE\u540D\u79F0\u3001\u7814\u7A76\u5185\u5BB9\u3001\u6210\u679C\u6307\u6807\u548C\u9884\u7B97\u7B49\u53EF\u5728\u201C\u57FA\u7840\u4FE1\u606F\u586B\u62A5\u201D\u7EDF\u4E00\u7EF4\u62A4\u3002\u9636\u6BB5\u8868\u5355\u4ECE\u5E95\u7A3F\u53D6\u503C\uFF0C\u540E\u7EED\u53D8\u66F4\u4F1A\u63D0\u9192\u6838\u5BF9\uFF1B\u5DF2\u6709\u751F\u6210\u6587\u4EF6\u4FDD\u7559\u539F\u6837\u3002"),e.createElement("button",{onClick:()=>ze("profile")},"\u586B\u5199\u57FA\u7840\u4FE1\u606F"))),w==="profile"&&e.createElement(hn,{focusKey:D,onDirtyChange:j,key:o.id+":"+o.revision,project:o,Field:s,request:r,onSave:t=>ne("\u4FDD\u5B58\u57FA\u7840\u4FE1\u606F",async()=>{await le(ue,t,"PUT"),be("\u57FA\u7840\u4FE1\u606F\u5DF2\u66F4\u65B0\u3002\u5DF2\u6709\u8868\u5355\u53EF\u9010\u9879\u6838\u5BF9\u540E\u540C\u6B65\uFF0C\u539F\u751F\u6210\u6587\u4EF6\u4E0D\u53D8\u3002")})}),I&&e.createElement(e.Fragment,null,e.createElement("section",{className:"df-paper df-stage-header"},e.createElement("div",{className:"df-stage-top-row"},e.createElement("div",{className:"df-stage-heading"},e.createElement("h2",null,I.title),!o.single_form&&e.createElement("details",{className:"df-stage-help"},e.createElement("summary",null,"\u672C\u9636\u6BB5\u529E\u7406\u8BF4\u660E"),e.createElement("p",null,o.single_form&&I.id==="plan"?"\u5DF2\u63A5\u5165\u79D1\u7814\u8BA1\u5212\u586B\u62A5\u8868\u4E0E\u5916\u534F\u5FC5\u8981\u6027\u8BF4\u660E\uFF0C\u53EF\u76F4\u63A5\u586B\u5199\u5E76\u751F\u6210\u3002":I.id==="selection"?"\u5DF2\u63A5\u5165\u8BBA\u8BC1\u610F\u89C1\u53CA\u7B7E\u5B57\u8868\u4E0E\u975E\u62DB\u6807\u65B9\u6848\u586B\u62A5\u8868\uFF0C\u53EF\u5148\u51C6\u5907\u8BBA\u8BC1\u6750\u6599\uFF0C\u8BBA\u8BC1\u7ED3\u675F\u540E\u6838\u5BF9\u7CFB\u7EDF\u586B\u62A5\u4FE1\u606F\u3002":I.id==="negotiation"?"\u4E94\u4EFD\u6807\u51C6\u6A21\u677F\u5DF2\u63A5\u5165\uFF0C\u53EF\u76F4\u63A5\u586B\u5199\uFF0C\u4E5F\u53EF\u5BFC\u5165\u73B0\u6709 Excel\u3002":"\u7EDF\u4E00\u6A21\u677F\u5F85\u8865\u5145\uFF0C\u53EF\u4E0A\u4F20\u9636\u6BB5\u6750\u6599\uFF0C\u6216\u5BFC\u5165 Excel \u4E0E Word \u6A21\u677F\u3002"))),e.createElement("div",{className:"df-stage-toolbar",role:"toolbar","aria-label":"\u9636\u6BB5\u5DE5\u5177\u680F"},e.createElement("div",{className:"df-stage-tool-slot",ref:ge}),(!o.single_form||!x||!Be.host.ReactDOM?.createPortal)&&e.createElement("div",{className:"df-toolbar-file-actions"},e.createElement("button",{"aria-label":"\u4E0B\u8F7D\u672C\u9636\u6BB5\u6750\u6599",title:"\u4E0B\u8F7D\u672C\u9636\u6BB5\u6750\u6599",onClick:()=>xe(I.id)},e.createElement(ke,{name:"download"}),"\u9636\u6BB5\u6750\u6599")))),e.createElement("div",{className:"df-stage-bottom-row"},e.createElement(St,{id:"df-node",label:"\u9636\u6BB5\u529E\u7406\u6D41\u7A0B",items:vt,value:E,onChange:t=>{v(t),t==="form"&&E==="form"&&k(C=>C+1),document.getElementById("df-node-tab-"+t)?.closest(".df-stage-header")?.scrollIntoView?.({block:"start"})}}),e.createElement("div",{className:"df-node-status","aria-label":"\u8282\u70B9\u529E\u7406\u6982\u51B5"},e.createElement("button",{className:"df-stage-state df-state df-state-"+I.status,disabled:M,"aria-label":"\u529E\u7406\u4FE1\u606F\u4E0E\u72B6\u6001",title:M?"\u8BF7\u5148\u4FDD\u5B58\u586B\u5199\u5185\u5BB9\uFF0C\u518D\u66F4\u65B0\u529E\u7406\u72B6\u6001":"\u529E\u7406\u4FE1\u606F\u4E0E\u72B6\u6001",onClick:()=>je("stage",{...I,confirmed:!1})},e.createElement("span",{className:"df-state-dot","aria-hidden":"true"}),Vt[I.status],e.createElement(ke,{name:"chevron"})),e.createElement("span",{className:"df-deadline "+Lt(I,c).kind},e.createElement(ke,{name:"calendar"}),Lt(I,c).text),e.createElement("span",{className:"df-stage-approval-count"},"\u5BA1\u6279\u8D44\u6599"," ",Ee.filter(t=>t.files.length).length,"/",Ee.length)))),(I.upstream_changed.length>0||I.documents_changed)&&e.createElement("div",{className:"df-alert df-stage-warning"},e.createElement("div",null,e.createElement("b",null,"\u672C\u9636\u6BB5\u6709\u8D44\u6599\u9700\u8981\u590D\u6838"),e.createElement("p",null,I.upstream_changed.length>0&&"\u524D\u5E8F\u9636\u6BB5\u5DF2\u66F4\u65B0\uFF1A"+I.upstream_changed.join("\u3001")+"\u3002",I.documents_changed&&"\u672C\u9636\u6BB5\u8868\u5355\u6216\u751F\u6210\u6587\u4EF6\u6709\u66F4\u65B0\u3002","\u8BF7\u6838\u5BF9\u5DF2\u63D0\u4EA4\u7684\u6750\u6599\u662F\u5426\u9700\u8981\u8C03\u6574\u3002")),e.createElement("button",{onClick:()=>ne("\u8BB0\u5F55\u590D\u6838",()=>le(`${ue}/stages/${I.id}/acknowledge`,{}))},"\u5DF2\u6838\u5BF9\u53D8\u66F4")),(I.system_name||I.submission_ref||I.notes)&&e.createElement("section",{className:"df-paper df-stage-details"},e.createElement("dl",null,e.createElement("div",null,e.createElement("dt",null,"\u529E\u7406\u7CFB\u7EDF"),e.createElement("dd",null,I.system_url?e.createElement("a",{href:I.system_url,target:"_blank",rel:"noopener noreferrer"},I.system_name||"\u6253\u5F00\u529E\u7406\u7CFB\u7EDF"," \u2197"):I.system_name||"\u672A\u8BB0\u5F55")),e.createElement("div",null,e.createElement("dt",null,"\u63D0\u4EA4\u7F16\u53F7 / \u56DE\u6267"),e.createElement("dd",null,I.submission_ref||"\u672A\u8BB0\u5F55"))),I.notes&&e.createElement("p",null,I.notes)),e.createElement("div",{id:o.single_form&&x?void 0:"df-node-panel-form",role:o.single_form&&x?void 0:"tabpanel","aria-labelledby":o.single_form&&x?void 0:"df-node-tab-form",hidden:E!=="form"&&!(o.single_form&&x&&["generate","post-meeting"].includes(E))},e.createElement("div",{id:"df-node-form"},x&&e.createElement(a,{key:o.id+":"+x.id+":"+w+":"+(x.revision||""),project:o,workflowStage:I,initialCaseId:x.id,initialView:x.view,editRequest:ee,initialDraft:x.initialDraft,initialFormTab:x.initialFormTab,initialFocusKey:x.initialFocusKey,onDirtyChange:F,onBusyChange:J,onViewChange:()=>document.getElementById("df-node-form")?.scrollIntoView?.({block:"start"}),onBack:()=>{_(null),F(!1),re().catch(t=>te(t.message))},onChanged:()=>re(),docked:o.single_form,nodeTab:E,selectedOutput:Me?.reference,onAskAboutOutput:()=>{Ze(!1),ye("assistant")},toolbarTarget:R,onShowForm:()=>v("form"),onOpenApproval:t=>ze(t,"materials"),onOpenSelection:t=>ze("selection","form","\u5019\u9009\u5355\u4F4D",{name:t}),onOpenStageReference:(t,C)=>ze(t,"form",void 0,{key:C}),onDownloadStageMaterials:()=>xe(I.id),onOpenAttachments:at?()=>{v("attachments"),window.requestAnimationFrame(()=>document.getElementById("df-node-tab-attachments")?.focus())}:void 0,onEditBasics:t=>{ft()&&(Y(typeof t=="string"?t:""),_(null),F(!1),J(""),f("profile"))},onStageStatus:()=>je("stage",{...I,confirmed:!1}),onPreview:t=>{Ce(t),Pe(null),Ze(!1),ye("preview")}})),!x&&e.createElement("section",{className:"df-paper df-stage-forms"},e.createElement("div",{className:"df-section-head"},e.createElement("div",null,e.createElement("h2",null,o.single_form?"\u9879\u76EE\u8868\u5355":"\u586B\u5199\u4E0E\u751F\u6210"),e.createElement("p",{className:"df-muted"},"\u8868\u5355\u6CBF\u7528\u9879\u76EE\u5E95\u7A3F\uFF0C\u6838\u5BF9\u540E\u751F\u6210\u3002\u5DF2\u6709\u6279\u6B21\u4FDD\u7559\u751F\u6210\u65F6\u7684\u5185\u5BB9\u3002")),e.createElement("div",{className:"df-actions"},(I.id==="negotiation"||o.single_form)&&e.createElement("button",{className:"df-primary",onClick:()=>Et()},o.single_form?"\u6253\u5F00\u9879\u76EE\u8868\u5355":"\u586B\u5199\u8C08\u5224\u6750\u6599"),e.createElement("button",{onClick:()=>st.current.click()},"\u5BFC\u5165 Excel \u8868\u5355"))),o.single_form?e.createElement("p",{className:"df-muted"},"\u6BCF\u4E2A\u9879\u76EE\u5171\u7528\u4E00\u4EFD\u8868\u5355\uFF0C\u4E03\u4E2A\u9636\u6BB5\u5404\u529E\u7406\u4E00\u6B21\u3002"):ae.length?e.createElement("div",{className:"df-project-forms"},ae.map(t=>e.createElement("div",{key:t.case_id},e.createElement("div",null,e.createElement("b",null,t.name),e.createElement("small",null,Ma(t.updated_at)," \xB7"," ",t.outputs?t.outputs+" \u4EFD\u6587\u4EF6":"\u586B\u5199\u4E2D",t.shared_changes.length>0&&" \xB7 \u57FA\u7840\u4FE1\u606F\u6709\u66F4\u65B0")),e.createElement("div",{className:"df-actions"},e.createElement("button",{onClick:()=>_({id:t.case_id,view:"edit"})},"\u6253\u5F00\u8868\u5355"),t.outputs>0&&e.createElement("button",{onClick:()=>_({id:t.case_id,view:"files"})},"\u67E5\u770B\u751F\u6210\u6587\u4EF6"))))):e.createElement("p",{className:"df-empty"},"\u672C\u9636\u6BB5\u8FD8\u6CA1\u6709\u8868\u5355\u3002\u5DF2\u6709\u6210\u54C1\u6587\u4EF6\u53EF\u76F4\u63A5\u4E0A\u4F20\u5230\u4E0B\u9762\u7684\u6750\u6599\u6E05\u5355\u3002"))),o.single_form&&!x&&["generate","post-meeting"].includes(E)&&e.createElement("section",{className:"df-paper df-stage-forms",id:"df-node-panel-"+E,role:"tabpanel","aria-labelledby":"df-node-tab-"+E},e.createElement("button",{className:"df-primary",onClick:()=>Et()},"\u6253\u5F00\u9879\u76EE\u8868\u5355")),I.id==="negotiation"&&e.createElement("section",{className:"df-paper df-review-entry",role:"tabpanel",id:"df-node-panel-response","aria-labelledby":"df-node-tab-response",hidden:E!=="response"},e.createElement("div",null,e.createElement("h2",null,"\u54CD\u5E94\u6587\u4EF6\u6838\u67E5"),e.createElement("p",{className:"df-muted"},"\u5BF9\u7167\u6B63\u5F0F\u8C08\u5224\u6587\u4EF6\uFF0C\u68C0\u67E5\u5404\u5355\u4F4D\u54CD\u5E94\u6750\u6599\uFF0C\u6C47\u603B\u95EE\u9898\u3001\u4F9D\u636E\u548C\u5F85\u786E\u8BA4\u4E8B\u9879\u3002")),e.createElement("button",{onClick:()=>o.single_form?ye("review"):je("response-review",{})},"\u6253\u5F00\u6838\u67E5\u667A\u80FD\u4F53 \u2192")),e.createElement("div",{role:"tabpanel",id:"df-node-panel-materials","aria-labelledby":"df-node-tab-materials",hidden:E!=="materials"},e.createElement(Rt,{key:o.id+":"+I.id,projectId:o.id,materials:Ee,active:E==="materials",busy:!!B||!!q,onDelete:(t,C)=>je("delete-file",{materialId:t.id,file:{...C,version:C.version||t.files.indexOf(C)+1}}),onUpload:t=>{et.current=t.id,me.current.click()},onEdit:t=>je("material",{...t}),onAdd:()=>je("material",{name:"\u5BA1\u6279\u8D44\u6599",status:"pending",required:!1,note:""}),onPreview:t=>{Pe(t),Ce({artifact:{title:t.name},reference:{file_id:t.id}}),ye("preview")},onDownload:t=>ne("\u4E0B\u8F7D\u5BA1\u6279\u6587\u4EF6",()=>h(ue+"/files/"+t.id,t.name)),review:I.id==="plan"&&he&&e.createElement("div",{className:"df-approval-review-summary"},he.approval_review.status==="ready"?e.createElement(e.Fragment,null,e.createElement("span",{className:"df-muted"},"\u6279\u590D\u65E5\u671F"," ",he.approval_review.approved_at," \xB7 \u5DF2\u8BC6\u522B"," ",he.approval_review.fields.length," ","\u9879 \xB7"," ",he.approval_review.change_count?`\u53D1\u73B0 ${he.approval_review.change_count} \u9879\u5DEE\u5F02`:"\u4E0E\u5F53\u524D\u8D44\u6599\u4E00\u81F4"),e.createElement("button",{onClick:()=>{Ye(he.approval_review.fields.filter(t=>t.changed).map(t=>t.key)),X("approval")}},"\u67E5\u770B\u6BD4\u5BF9\u7ED3\u679C \u2192")):e.createElement("span",{className:"df-muted"},he.approval_review.message))})),e.createElement("div",{role:"tabpanel",id:"df-node-panel-attachments","aria-labelledby":"df-node-tab-attachments",hidden:E!=="attachments"},e.createElement("section",{className:"df-paper df-material-panel",id:"df-node-attachments"},e.createElement("div",{className:"df-section-head"},e.createElement("div",null,e.createElement("h2",null,"\u5176\u4ED6\u9644\u4EF6 ",e.createElement("small",null,Te.length)),e.createElement("p",{className:"df-muted"},"\u9879\u76EE\u8FC7\u7A0B\u6587\u4EF6\u548C\u8865\u5145\u6750\u6599\u3002")),e.createElement("button",{onClick:()=>je("material",{name:"",status:"pending",required:!1,note:""})},"\uFF0B \u6DFB\u52A0\u6750\u6599")),e.createElement("div",{className:"df-materials"},Te.map(t=>{let C=ae.reduce((T,G)=>T+(G.generations[0]?.files.filter(oe=>oe.name.includes(t.name)).length||0),0);return e.createElement("article",{className:"df-material-row",key:t.id},e.createElement("div",{className:"df-material-name"},e.createElement("b",null,t.name),t.required&&e.createElement("span",{className:"df-required-tag"},"\u5FC5\u5907"),e.createElement("span",{className:"df-state df-material-state-"+t.status},La[t.status]),C>0&&e.createElement("small",null,"\u5DF2\u6709 ",C," \u4EFD\u751F\u6210\u7A3F \xB7"," ",o.single_form?"\u5728\u6587\u4EF6\u751F\u6210\u4E2D\u67E5\u770B":"\u5728\u4E0A\u65B9\u8868\u5355\u67E5\u770B"),t.note&&e.createElement("p",null,t.note)),e.createElement("div",{className:"df-material-files"},t.files.length>0?e.createElement("details",null,e.createElement("summary",null,t.files.length," \u4EFD\u6587\u4EF6 / \u7248\u672C \xB7 \u6700\u65B0\uFF1A",t.files[t.files.length-1].name),[...t.files].reverse().map((T,G)=>e.createElement("div",{className:"df-material-file",key:T.id},e.createElement("div",null,e.createElement("b",null,"V",T.version||t.files.length-G," ","\xB7 ",T.name),e.createElement("small",null,Ma(T.uploaded_at)," \xB7"," ",Math.max(1,Math.round(T.size/1024))," ","KB")),e.createElement("button",{onClick:()=>{Pe(T),Ce({artifact:{title:T.name},reference:{file_id:T.id}}),ye("preview")}},"\u9884\u89C8"),e.createElement("button",{"aria-label":"\u4E0B\u8F7D"+T.name+"\u7248\u672C"+(T.version||t.files.length-G),onClick:()=>ne("\u4E0B\u8F7D\u6750\u6599",()=>h(`${ue}/files/${T.id}`,T.name))},"\u4E0B\u8F7D")))):e.createElement("span",{className:"df-muted"},"\u5C1A\u672A\u4E0A\u4F20\u6587\u4EF6")),e.createElement("div",{className:"df-actions"},e.createElement("button",{"aria-label":"\u4E0A\u4F20"+t.name,onClick:()=>{et.current=t.id,me.current.click()}},"\u4E0A\u4F20\u6587\u4EF6"),e.createElement("button",{"aria-label":"\u7F16\u8F91"+t.name,onClick:()=>je("material",{...t})},"\u7F16\u8F91")))})))),!o.single_form&&e.createElement("div",{className:"df-stage-tail"},e.createElement("p",null,"\u5404\u9636\u6BB5\u53EF\u5E76\u884C\u51C6\u5907\uFF1B\u524D\u5E8F\u8D44\u6599\u53D8\u5316\u540E\uFF0C\u540E\u7EED\u9636\u6BB5\u4F1A\u63D0\u793A\u590D\u6838\u3002\u9636\u6BB5\u5B8C\u6210\u7531\u7ECF\u529E\u4EBA\u786E\u8BA4\u3002"),e.createElement("button",{onClick:()=>je("stage",{...I,confirmed:!1})},"\u66F4\u65B0\u529E\u7406\u72B6\u6001"))))):e.createElement("section",{className:"df-paper df-project-welcome"},e.createElement("h2",null,"\u5148\u5EFA\u4E00\u4E2A\u9879\u76EE"),e.createElement("p",null,"\u586B\u5199\u57FA\u7840\u4FE1\u606F\u540E\uFF0C\u9009\u62E9\u9636\u6BB5\u529E\u7406\u3002"),e.createElement("div",{className:"df-welcome-stages"},bn.map((t,C)=>e.createElement("span",{key:t},e.createElement("small",null,String(C+1).padStart(2,"0")),t))),e.createElement("button",{className:"df-primary",onClick:()=>je("create",{name:"",code:"",owner:""})},"\u5EFA\u7ACB\u7B2C\u4E00\u4E2A\u9879\u76EE"))),o?.single_form&&e.createElement(Yt,{key:o.id,collapsed:Ft,width:Q,maxWidth:dt,onResize:_e,onToggle:()=>Ze(t=>!t),project:o,stageId:w,services:p,mode:qt,onMode:ye,selection:Me,attachment:ot,AttachmentPreview:Oa,dirty:M,onSelect:t=>{Ce(t),Pe(null),ye("preview")},onChanged:()=>re().catch(t=>te(t.message))}),fe==="delete-file"&&e.createElement(rt,{title:"\u5220\u9664\u5BA1\u6279\u6587\u4EF6",busy:!!B,error:we,onClose:()=>X(null)},e.createElement("p",null,"\u786E\u5B9A\u5220\u9664\u5F53\u524D\u9009\u4E2D\u7684\u5BA1\u6279\u6587\u4EF6\uFF1F"),e.createElement("p",{className:"df-delete-file-name"},"V",P.file.version," \xB7 ",P.file.name),e.createElement("p",{className:"df-muted"},"\u5220\u9664\u540E\u53EF\u901A\u8FC7\u201C\u64A4\u9500\u5220\u9664\u201D\u6062\u590D\u3002"),e.createElement("div",{className:"df-actions"},e.createElement("button",{disabled:!!B,onClick:()=>X(null)},"\u53D6\u6D88"),e.createElement("button",{className:"df-danger",disabled:!!B||!!q,onClick:()=>ne("\u5220\u9664\u5BA1\u6279\u6587\u4EF6",async()=>{let t={projectId:o.id,stageId:w,materialId:P.materialId,file:P.file},C=await r(`/projects/${t.projectId}/stages/${t.stageId}/materials/${t.materialId}/files/${t.file.id}`,{...u({revision:o.revision}),method:"DELETE"});N(C),X(null),zt(t),(ot?.id===t.file.id||Me?.reference?.file_id===t.file.id)&&(Pe(null),Ce(null),ye("assistant")),await Ie()})},"\u786E\u8BA4\u5220\u9664"))),fe==="response-review"&&e.createElement(rt,{title:"\u54CD\u5E94\u6587\u4EF6\u6838\u67E5",onClose:()=>{X(null),re().catch(t=>te(t.message))}},e.createElement(It,{project:o,services:p,onChanged:()=>re().catch(t=>te(t.message))})),fe==="approval"&&he&&e.createElement(rt,{title:"\u6838\u5BF9\u8BA1\u5212\u5BA1\u6279\u7ED3\u679C",busy:!!B,error:we,onClose:()=>X(null)},e.createElement("p",{className:"df-muted"},"\u6765\u6E90\uFF1A",he.name," \xB7 \u6279\u590D\u65E5\u671F"," ",he.approval_review.approved_at,"\u3002\u4EC5\u52FE\u9009\u7684\u5DEE\u5F02\u4F1A\u5199\u56DE\u9879\u76EE\u8D44\u6599\u548C\u4E0A\u62A5\u8BA1\u5212\u8868\u5355\u3002"),e.createElement("div",{className:"df-compare df-approval-compare"},he.approval_review.fields.map(t=>e.createElement("label",{key:t.key},e.createElement("input",{type:"checkbox","aria-label":"\u91C7\u7528\u5BA1\u6279\u7ED3\u679C\uFF1A"+t.label,disabled:!t.changed,checked:Le.includes(t.key),onChange:C=>Ye(C.target.checked?[...Le,t.key]:Le.filter(T=>T!==t.key))}),e.createElement("div",null,e.createElement("b",null,t.label,!t.changed&&e.createElement("small",null," \u4E00\u81F4")),e.createElement("div",{className:"df-compare-values"},e.createElement("p",null,e.createElement("small",null,"\u5F53\u524D\u8D44\u6599"),t.current||"\u7A7A\u767D"),e.createElement("p",null,e.createElement("small",null,"\u5BA1\u6279\u7ED3\u679C"),t.value||"\u7A7A\u767D")))))),M&&e.createElement("p",{role:"status"},"\u8BF7\u5148\u4FDD\u5B58\u586B\u5199\u5185\u5BB9\uFF0C\u518D\u91C7\u7528\u5BA1\u6279\u7ED3\u679C\u3002"),e.createElement("div",{className:"df-actions"},e.createElement("button",{disabled:!!B,onClick:()=>X(null)},"\u53D6\u6D88"),e.createElement("button",{className:"df-primary",disabled:!!B||!!q||M||!Le.length,onClick:()=>ne("\u91C7\u7528\u5BA1\u6279\u7ED3\u679C",async()=>{let t=await r(`${ue}/stages/plan/approval/apply`,u({revision:o.revision,file_id:he.id,keys:Le}));if(N(t),x){let C=await r(`/cases/${x.id}`);_({...x,initialDraft:C,revision:C.revision})}X(null),Ye([]),await Ie(),be("\u5DF2\u91C7\u7528\u6240\u9009\u5BA1\u6279\u7ED3\u679C\u3002\u540E\u7EED\u9636\u6BB5\u4F1A\u63D0\u793A\u91CD\u65B0\u6838\u5BF9\u53D7\u5F71\u54CD\u8D44\u6599\u3002")})},"\u91C7\u7528\u6240\u9009 ",Le.length," \u9879"))),fe==="create"&&e.createElement(rt,{title:"\u65B0\u5EFA\u9879\u76EE",busy:!!B,error:we,onClose:()=>X(null)},e.createElement("form",{onSubmit:t=>{t.preventDefault(),ne("\u5EFA\u7ACB\u9879\u76EE",async()=>{let C=await r("/projects",u(P));Pe(null),Ce(null),ye("assistant"),N(C),f("overview"),_(null),F(!1),X(null),await Ie()})}},e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u9879\u76EE\u540D\u79F0"),e.createElement("input",{"aria-label":"\u65B0\u9879\u76EE\u540D\u79F0",required:!0,maxLength:120,value:P.name,onChange:t=>se({...P,name:t.target.value})})),e.createElement("div",{className:"df-fields"},e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u9879\u76EE\u7F16\u53F7"),e.createElement("input",{"aria-label":"\u65B0\u9879\u76EE\u7F16\u53F7",maxLength:100,value:P.code,onChange:t=>se({...P,code:t.target.value})})),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u7ECF\u529E\u4EBA"),e.createElement("input",{"aria-label":"\u65B0\u9879\u76EE\u7ECF\u529E\u4EBA",maxLength:100,value:P.owner,onChange:t=>se({...P,owner:t.target.value})}))),e.createElement("p",{className:"df-muted"},"\u5EFA\u7ACB\u9879\u76EE\u540E\uFF0C\u53EF\u6574\u7406\u5171\u7528\u8D44\u6599\uFF0C\u518D\u6309\u4E03\u4E2A\u9636\u6BB5\u51C6\u5907\u6750\u6599\u3002"),e.createElement("div",{className:"df-actions"},e.createElement("button",{type:"button",disabled:!!B||!!q,onClick:()=>X(null)},"\u53D6\u6D88"),e.createElement("button",{className:"df-primary",disabled:!!B||!P.name?.trim(),type:"submit"},"\u5EFA\u7ACB\u9879\u76EE")))),fe==="material"&&e.createElement(rt,{title:"\u6750\u6599\u4FE1\u606F",busy:!!B,error:we,onClose:()=>X(null)},e.createElement("form",{onSubmit:He},e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u6750\u6599\u540D\u79F0"),e.createElement("input",{"aria-label":"\u6750\u6599\u540D\u79F0",required:!0,maxLength:150,value:P.name,onChange:t=>se({...P,name:t.target.value})})),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u6750\u6599\u72B6\u6001"),e.createElement("select",{"aria-label":"\u6750\u6599\u72B6\u6001",value:P.status,onChange:t=>se({...P,status:t.target.value})},Object.entries(La).map(([t,C])=>e.createElement("option",{key:t,value:t},C)))),e.createElement("label",{className:"df-checkbox"},e.createElement("input",{type:"checkbox",checked:P.required,onChange:t=>se({...P,required:t.target.checked})}),"\u672C\u9879\u76EE\u7684\u5FC5\u5907\u6750\u6599\uFF0C\u9636\u6BB5\u5B8C\u6210\u524D\u9700\u786E\u8BA4\u5DF2\u5B8C\u6210\u6216\u4E0D\u9002\u7528"),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u6750\u6599\u8BF4\u660E"),e.createElement("textarea",{"aria-label":"\u6750\u6599\u8BF4\u660E",rows:3,maxLength:3e3,value:P.note,onChange:t=>se({...P,note:t.target.value})})),e.createElement("div",{className:"df-actions"},e.createElement("button",{type:"button",onClick:()=>X(null),disabled:!!B||!!q},"\u53D6\u6D88"),e.createElement("button",{className:"df-primary",disabled:!!B||!!q,type:"submit"},"\u4FDD\u5B58\u6750\u6599\u4FE1\u606F")))),fe==="stage"&&e.createElement(rt,{title:I.title+"\u529E\u7406\u4FE1\u606F",busy:!!B,error:we,onClose:()=>X(null)},e.createElement("form",{onSubmit:t=>{t.preventDefault(),ne("\u4FDD\u5B58\u529E\u7406\u4FE1\u606F",()=>le(`${ue}/stages/${w}`,P,"PUT"))}},e.createElement("div",{className:"df-fields"},e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u9636\u6BB5\u72B6\u6001"),e.createElement("select",{"aria-label":"\u9636\u6BB5\u72B6\u6001",value:P.status,onChange:t=>se({...P,status:t.target.value})},Object.entries(Vt).map(([t,C])=>e.createElement("option",{key:t,value:t},C)))),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u8BA1\u5212\u65E5\u671F"),e.createElement("input",{"aria-label":"\u9636\u6BB5\u8BA1\u5212\u65E5\u671F",type:"date",value:P.due_date,onChange:t=>se({...P,due_date:t.target.value})})),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u529E\u7406\u7CFB\u7EDF"),e.createElement("input",{"aria-label":"\u529E\u7406\u7CFB\u7EDF",maxLength:150,value:P.system_name,onChange:t=>se({...P,system_name:t.target.value})})),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u7CFB\u7EDF\u5730\u5740"),e.createElement("input",{"aria-label":"\u7CFB\u7EDF\u5730\u5740",type:"url",placeholder:"https://",maxLength:1e3,value:P.system_url,onChange:t=>se({...P,system_url:t.target.value})}))),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u63D0\u4EA4\u7F16\u53F7 / \u56DE\u6267\u4FE1\u606F"),e.createElement("input",{"aria-label":"\u63D0\u4EA4\u7F16\u53F7",maxLength:500,value:P.submission_ref,onChange:t=>se({...P,submission_ref:t.target.value})})),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u529E\u7406\u8BF4\u660E"),e.createElement("textarea",{"aria-label":"\u529E\u7406\u8BF4\u660E",rows:4,maxLength:5e3,value:P.notes,onChange:t=>se({...P,notes:t.target.value})})),e.createElement("p",{className:"df-muted"},"\u8BB0\u5F55\u7EBF\u4E0B\u6216\u4E1A\u52A1\u7CFB\u7EDF\u7684\u5B9E\u9645\u529E\u7406\u7ED3\u679C\uFF0C\u56DE\u6267\u6587\u4EF6\u53EF\u4E0A\u4F20\u5230\u6750\u6599\u6E05\u5355\u3002"),P.status==="completed"&&e.createElement(e.Fragment,null,e.createElement("p",{className:"df-muted"},I.missing_required.length>0?"\u5C1A\u672A\u529E\u7ED3\u7684\u5FC5\u5907\u6750\u6599\uFF1A"+I.missing_required.join("\u3001"):"\u8BF7\u786E\u8BA4\u9636\u6BB5\u6750\u6599\u548C\u524D\u5E8F\u53D8\u66F4\u5DF2\u6838\u5BF9\u3002"),e.createElement("label",{className:"df-checkbox"},e.createElement("input",{"aria-label":"\u786E\u8BA4\u672C\u9636\u6BB5\u5DF2\u529E\u7ED3",type:"checkbox",checked:P.confirmed,onChange:t=>se({...P,confirmed:t.target.checked})}),"\u5DF2\u6838\u5BF9\u672C\u9636\u6BB5\u6750\u6599\u53CA\u524D\u5E8F\u53D8\u66F4\uFF0C\u786E\u8BA4\u672C\u9636\u6BB5\u5DF2\u529E\u7ED3")),e.createElement("div",{className:"df-actions"},e.createElement("button",{type:"button",onClick:()=>X(null),disabled:!!B||!!q},"\u53D6\u6D88"),e.createElement("button",{className:"df-primary",disabled:!!B||P.status==="completed"&&!P.confirmed,type:"submit"},"\u4FDD\u5B58\u529E\u7406\u4FE1\u606F")))),ot&&!o.single_form&&e.createElement(Oa,{key:ot.id,file:ot,projectId:o.id,download:(t,C)=>ne("\u4E0B\u8F7D\u539F\u6587\u4EF6",()=>h(t,C)),onClose:()=>Pe(null)}))}function hn({project:a,Field:p,request:r,onSave:u,onDirtyChange:h,focusKey:s}){let[c,m]=V(a.fields),g=Ae(null),b=Ae(0),[o,N]=V(!1),[w,f]=V(""),[y,$]=V(null),[x,_]=V([]),[M,F]=V("");un(()=>{if(!s)return;let k=document.getElementById("df-input-"+s);k?.scrollIntoView?.({block:"center"}),k?.focus({preventScroll:!0})},[s]),Ve(()=>()=>{b.current++},[]);let[z,j]=V({name:a.name,code:a.code,owner:a.owner}),q=k=>k==="project.name"?z.name:k==="project.code"?z.code:c.find(E=>E.key===k)?.value||"";async function J(k){if(!k||o)return;let E=++b.current;N(!0),f(""),F("");try{let v=new FormData;v.append("revision",a.revision),v.append("workbook",k);let D=await r(`/projects/${a.id}/profile/import`,{method:"POST",body:v});if(E!==b.current)return;let Y=D.fields.filter(R=>R.value!==q(R.key));if(!Y.length){F("Excel \u4E2D\u7684\u57FA\u7840\u4FE1\u606F\u4E0E\u5F53\u524D\u5185\u5BB9\u4E00\u81F4\u3002");return}$(Y),_(Y.map(R=>R.key))}catch(v){E===b.current&&f(v.message)}finally{E===b.current&&N(!1)}}function ee(){let k=Object.fromEntries(y.filter(E=>x.includes(E.key)).map(E=>[E.key,E.value]));m(E=>E.map(v=>Object.hasOwn(k,v.key)?{...v,value:k[v.key]}:v)),j(E=>({...E,name:k["project.name"]??E.name,code:k["project.code"]??E.code})),$(null),F(`\u5DF2\u5E26\u5165 ${x.length} \u9879\u57FA\u7840\u4FE1\u606F\uFF0C\u8BF7\u6838\u5BF9\u540E\u4FDD\u5B58\u3002`)}return Ve(()=>{h(JSON.stringify(c)!==JSON.stringify(a.fields)||z.name!==a.name||z.code!==a.code||z.owner!==a.owner)},[c,z]),e.createElement("form",{className:"df-paper df-project-profile",id:"df-project-profile",onSubmit:k=>{k.preventDefault(),u({...z,values:Object.fromEntries(c.map(E=>[E.key,E.value]))})}},e.createElement("div",{className:"df-section-head"},e.createElement("div",null,e.createElement("h2",null,"\u57FA\u7840\u4FE1\u606F\u586B\u62A5"),e.createElement("p",{className:"df-muted"},"\u5404\u9636\u6BB5\u8868\u5355\u590D\u7528\u8FD9\u91CC\u7684\u8D44\u6599\uFF1B\u9636\u6BB5\u65E5\u671F\u3001\u8BC4\u5BA1\u5206\u6570\u548C\u4ED8\u6B3E\u7ED3\u679C\u5206\u522B\u8BB0\u5F55\u3002")),e.createElement("div",{className:"df-actions"},e.createElement("button",{type:"button",disabled:o,onClick:()=>g.current?.click()},e.createElement(ke,{name:"import"}),o?"\u8BFB\u53D6\u4E2D\u2026":"\u5BFC\u5165 Excel"),e.createElement("button",{className:"df-primary",type:"submit",disabled:o},"\u4FDD\u5B58\u57FA\u7840\u4FE1\u606F"))),e.createElement("input",{ref:g,type:"file",accept:".xlsx",hidden:!0,"aria-label":"\u5BFC\u5165\u57FA\u7840\u4FE1\u606F Excel",onChange:k=>{let E=k.target.files?.[0];k.target.value="",J(E)}}),w&&e.createElement("p",{role:"alert",className:"df-alert error"},w),M&&e.createElement("p",{role:"status",className:"df-alert"},M),e.createElement("div",{className:"df-fields"},e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u9879\u76EE\u540D\u79F0"),e.createElement("input",{"aria-label":"\u9879\u76EE\u540D\u79F0",id:"df-input-project.name",required:!0,value:z.name,maxLength:120,onChange:k=>j({...z,name:k.target.value})})),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u9879\u76EE\u7F16\u53F7"),e.createElement("input",{"aria-label":"\u9879\u76EE\u7F16\u53F7",id:"df-input-project.code",value:z.code,maxLength:100,onChange:k=>j({...z,code:k.target.value})})),e.createElement("label",{className:"df-field"},e.createElement("span",null,"\u7ECF\u529E\u4EBA"),e.createElement("input",{"aria-label":"\u7ECF\u529E\u4EBA",value:z.owner,maxLength:100,onChange:k=>j({...z,owner:k.target.value})}))),[...new Set(c.filter(k=>!["project.name","project.code"].includes(k.key)).map(k=>k.group))].map(k=>e.createElement("section",{className:"df-group",key:k},e.createElement("h3",null,k),e.createElement("div",{className:"df-fields"},c.filter(E=>E.group===k&&!["project.name","project.code"].includes(E.key)).map(E=>e.createElement(p,{key:E.key,field:{...E,required:!1},onChange:v=>m(c.map(D=>D.key===E.key?{...D,value:v}:D))}))))),e.createElement("div",{className:"df-actions"},e.createElement("button",{className:"df-primary",type:"submit",disabled:o},"\u4FDD\u5B58\u57FA\u7840\u4FE1\u606F")),y&&e.createElement(rt,{title:"\u5BFC\u5165\u57FA\u7840\u4FE1\u606F",onClose:()=>$(null)},e.createElement("p",{className:"df-muted"},"\u52FE\u9009\u8981\u5E26\u5165\u7684\u57FA\u7840\u4FE1\u606F\u3002\u7A7A\u767D\u9879\u4FDD\u7559\u539F\u5185\u5BB9\uFF0C\u5E94\u7528\u540E\u8BF7\u6838\u5BF9\u5E76\u4FDD\u5B58\u3002"),e.createElement("div",{className:"df-profile-import-list"},y.map(k=>e.createElement("label",{className:"df-profile-import-item",key:k.key},e.createElement("input",{type:"checkbox","aria-label":"\u5BFC\u5165"+k.label,checked:x.includes(k.key),onChange:E=>_(v=>E.target.checked?[...v,k.key]:v.filter(D=>D!==k.key))}),e.createElement("span",null,e.createElement("strong",null,k.label),e.createElement("span",{className:"df-muted"},"\u5F53\u524D\uFF1A",q(k.key)||"\u672A\u586B\u5199"),e.createElement("span",null,"Excel\uFF1A",k.value))))),e.createElement("div",{className:"df-actions"},e.createElement("button",{type:"button",onClick:()=>$(null)},"\u53D6\u6D88"),e.createElement("button",{className:"df-primary",type:"button",disabled:!x.length,onClick:ee},"\u5E94\u7528\u5230\u57FA\u7840\u4FE1\u606F"))))}var ve=window.QwenPaw.host.React,{useEffect:Fa,useRef:ta,useState:xn}=ve;function vn({field:a,timelineLink:p}){let[r,u]=xn(!1),h=ta(null),s=ta(null),c=ta(null),m=()=>{window.clearTimeout(c.current),u(!0)};Fa(()=>()=>window.clearTimeout(c.current),[]);let g="df-help-"+a.key;return Fa(()=>{if(!r)return;let b=N=>{h.current?.contains(N.target)||u(!1)},o=N=>{if(N.key!=="Escape")return;N.preventDefault(),N.stopPropagation();let w=h.current?.contains(document.activeElement);u(!1),w&&s.current?.focus()};return document.addEventListener("pointerdown",b),document.addEventListener("keydown",o,!0),()=>{document.removeEventListener("pointerdown",b),document.removeEventListener("keydown",o,!0)}},[r]),ve.createElement("span",{className:"df-field-help",ref:h,onMouseEnter:m,onMouseLeave:b=>{b.relatedTarget?.nodeType&&b.currentTarget.contains(b.relatedTarget)||h.current?.contains(document.activeElement)||(c.current=window.setTimeout(()=>u(!1),120))},onBlur:b=>{b.relatedTarget&&!b.currentTarget.contains(b.relatedTarget)&&u(!1)}},ve.createElement("button",{type:"button",className:"df-field-help-trigger","aria-label":a.label+"\uFF1A\u586B\u5199\u8BF4\u660E","aria-expanded":r,"aria-controls":r?g:void 0,"aria-describedby":r?g:void 0,ref:s,onFocus:m,onClick:m},ve.createElement("svg",{viewBox:"0 0 20 20",fill:"none","aria-hidden":"true"},ve.createElement("circle",{cx:"10",cy:"10",r:"7.5"}),ve.createElement("path",{d:"M7.8 7.6a2.3 2.3 0 0 1 4.4.9c0 1.6-2.2 1.8-2.2 3.2"}),ve.createElement("circle",{cx:"10",cy:"14",r:".65",fill:"currentColor",stroke:"none"}))),r&&ve.createElement("span",{className:"df-field-help-content",id:g,role:p?void 0:"tooltip",onMouseEnter:m},a.help&&ve.createElement("span",null,a.help),p&&ve.createElement("span",{className:"df-field-help-timeline"},"\u6B64\u9879\u4E5F\u53EF\u4EE5\u5728",ve.createElement("a",{href:p.href,onClick:b=>{b.preventDefault(),u(!1),p.open()}},"\u65F6\u95F4\u8F74"),"\u586B\u5199\u3002")))}function Mt({field:a,inputId:p,timelineLink:r}){return ve.createElement("div",{className:"df-field-label"},ve.createElement(p?"label":"span",{htmlFor:p},a.label,a.required&&ve.createElement("span",{className:"df-required",title:"\u5FC5\u586B","aria-hidden":"true"},"*")),(a.help||r)&&ve.createElement(vn,{field:a,timelineLink:r}))}var Wa=window.QwenPaw.host.React,{useRef:wn,useLayoutEffect:yn}=Wa;function qa(a){function p(r){return r.nodeType===3?r.textContent.replace(/\u00a0/g," "):r.nodeType!==1?"":r.dataset.reference?"\u3010"+r.dataset.reference+"\u3011":r.tagName==="BR"?`
`:[...r.childNodes].map((u,h)=>(u.nodeType===1&&/^(DIV|P)$/.test(u.tagName)&&h>0?`
`:"")+p(u)).join("")}return p(a)}function aa({field:a,inputId:p,onChange:r,onOpenReference:u}){let h=wn(null);yn(()=>{let c=h.current,m=[...c.querySelectorAll("[data-reference]")],g=a.linked_parts.filter(o=>typeof o=="object");if(qa(c)===a.linked_template&&m.length===g.length&&m.every((o,N)=>o.textContent==="\u3010"+g[N].value+"\u3011"))return;let b=document.createDocumentFragment();for(let o of a.linked_parts)if(typeof o=="string")b.append(document.createTextNode(o));else{let N=document.createElement(u?"a":"span");u&&(N.href="#df-input-"+o.field.split("|")[0]),N.className="df-reference-token",N.dataset.reference=o.field,N.setAttribute("contenteditable","false"),N.title=o.label+" \xB7 \u81EA\u52A8\u5173\u8054",N.setAttribute("aria-label",o.label+"\uFF1A"+o.value),N.textContent="\u3010"+o.value+"\u3011",b.append(N)}c.replaceChildren(b)},[a.linked_template,a.linked_parts]);function s(){let c=qa(h.current);r(a.value,c)}return Wa.createElement("div",{id:p,ref:h,className:"df-linked-editor",role:"textbox","aria-label":a.label,"aria-multiline":"true","aria-required":a.required||void 0,contentEditable:!0,suppressContentEditableWarning:!0,onInput:s,onClick:c=>{let m=c.target.closest("a[data-reference]");m&&(c.preventDefault(),u?.(m.dataset.reference))},onPaste:c=>{c.preventDefault();let m=c.clipboardData.getData("text/plain"),g=window.getSelection();if(!g?.rangeCount||!h.current.contains(g.anchorNode))return;let b=g.getRangeAt(0);b.deleteContents();let o=document.createTextNode(m);b.insertNode(o),b.setStartAfter(o),b.collapse(!0),g.removeAllRanges(),g.addRange(b),s()}})}var U=window.QwenPaw.host.React;function na({draft:a,recipients:p,onGenerate:r,pending:u,onChange:h,onOpenSelection:s}){let c=a.post_meeting,m=u??a.post_meeting_draft??{date:a.timeline_times?.negotiation?.start?.slice(0,10)||"",location:a.fields.find(f=>f.key==="place.negotiation")?.value||"",members:"",selected:"",process:"",decision:"",offers:[],...c},b=[...new Set(p.map(f=>f.name).filter(Boolean))].map(f=>{let y=m.offers.find($=>$.name===f);return{name:f,included:!c||!!y,first_quote:"",final_quote:"",score:"",...y}}),o=b.filter(f=>f.included);function N(f){h({...m,offers:b,...f})}function w(f,y){let $=b.map(x=>x.name===f?{...x,...y}:x);N({offers:$,...y.included===!1&&f===m.selected?{selected:""}:{}})}return U.createElement("section",{className:"df-paper df-post-meeting","aria-label":"\u4F1A\u540E\u6750\u6599\u586B\u62A5"},U.createElement("h2",null,"\u4F1A\u540E\u6750\u6599"),U.createElement("form",{onSubmit:f=>{f.preventDefault(),r({...m,offers:o.map(({name:y,first_quote:$,final_quote:x,score:_})=>({name:y,first_quote:$,final_quote:x===""?null:x,score:_===""?null:_}))})}},U.createElement("div",{className:"df-fields"},U.createElement("label",{className:"df-field"},"\u5B9E\u9645\u8C08\u5224\u65E5\u671F",U.createElement("input",{type:"date",value:m.date,required:!0,onChange:f=>N({date:f.target.value})})),U.createElement("label",{className:"df-field"},"\u5B9E\u9645\u8C08\u5224\u5730\u70B9",U.createElement("input",{value:m.location,required:!0,maxLength:300,onChange:f=>N({location:f.target.value})})),U.createElement("label",{className:"df-field df-span"},"\u8C08\u5224\u7EC4\u6210\u5458",U.createElement("input",{value:m.members,required:!0,maxLength:1200,onChange:f=>N({members:f.target.value})}))),!b.length&&U.createElement("p",{className:"df-muted"},"\u8BF7\u5148\u8865\u9F50\u53D7\u9080\u5355\u4F4D\u3002"),b.length>0&&U.createElement("div",{className:"df-meeting-offers"},U.createElement("table",null,U.createElement("thead",null,U.createElement("tr",null,U.createElement("th",null,"\u53D7\u9080\u5355\u4F4D"),U.createElement("th",null,"\u53C2\u4F1A"),U.createElement("th",null,"\u4E00\u6B21\u62A5\u4EF7\uFF08\u4E07\u5143\uFF09"),U.createElement("th",null,"\u4E8C\u6B21\u62A5\u4EF7\uFF08\u4E07\u5143\uFF09"),U.createElement("th",null,"\u7EFC\u5408\u8BC4\u5206"))),U.createElement("tbody",null,b.map(f=>U.createElement("tr",{key:f.name},U.createElement("th",{scope:"row"},a.recipient_source==="selection"&&s?U.createElement("a",{href:"#df-node-form",className:"df-reference-token",onClick:y=>{y.preventDefault(),s(f.name)}},"\u3010",f.name,"\u3011"):f.name),U.createElement("td",null,U.createElement("input",{type:"checkbox","aria-label":f.name+"\u53C2\u4F1A",checked:o.includes(f),onChange:y=>w(f.name,{included:y.target.checked})})),[["first_quote","\u4E00\u6B21\u62A5\u4EF7"],["final_quote","\u4E8C\u6B21\u62A5\u4EF7"],["score","\u7EFC\u5408\u8BC4\u5206"]].map(([y,$])=>U.createElement("td",{key:y,className:"df-field"},U.createElement("input",{type:"number",min:"0",step:"0.0001",max:y==="score"?100:void 0,"aria-label":f.name+$,required:o.includes(f)&&y==="first_quote",disabled:!o.includes(f),value:f[y]??"",onChange:x=>w(f.name,{[y]:x.target.value})})))))))),U.createElement("div",{className:"df-fields"},U.createElement("label",{className:"df-field df-span"},"\u62DF\u7B7E\u7EA6\u5355\u4F4D",U.createElement("select",{value:o.some(f=>f.name===m.selected)?m.selected:"",required:!0,onChange:f=>N({selected:f.target.value})},U.createElement("option",{value:""},"\u8BF7\u9009\u62E9"),o.map(f=>U.createElement("option",{key:f.name},f.name)))),U.createElement("label",{className:"df-field df-span"},"\u8C08\u5224\u8FC7\u7A0B\uFF08\u9009\u586B\uFF09",U.createElement("textarea",{rows:3,maxLength:1e4,value:m.process,onChange:f=>N({process:f.target.value})})),U.createElement("label",{className:"df-field df-span"},"\u5176\u4ED6\u51B3\u8BAE\uFF08\u9009\u586B\uFF09",U.createElement("textarea",{rows:3,maxLength:1e4,value:m.decision,onChange:f=>N({decision:f.target.value})}))),U.createElement("div",{className:"df-actions"},U.createElement("button",{className:"df-primary",type:"submit",disabled:!o.length},"\u751F\u6210\u8C08\u5224\u7EAA\u8981\u548C\u975E\u62DB\u6807\u65B9\u6848\u62A5\u8868"))))}var W=window.QwenPaw.host.React,{useId:ia}=W,Ot=a=>"df-timeline-"+a;function oa({title:a,state:p,children:r}){return W.createElement("li",{className:"df-timeline-step","data-state":p},W.createElement("h3",null,a),r)}function Ua({stage:a,title:p,onOpen:r}){let u=a?.approval_date;return W.createElement(oa,{title:p,state:u?"set":"pending"},W.createElement("div",{className:"df-timeline-approval"},u?W.createElement("time",{dateTime:u},u):W.createElement("span",{className:"df-muted"},"\u5C1A\u672A\u53D6\u5F97\u5BA1\u6279\u65E5\u671F"),a&&r&&W.createElement("button",{type:"button",onClick:()=>r(a.id),"aria-label":`\u67E5\u770B${p}\u8D44\u6599`},"\u5BA1\u6279\u8D44\u6599")))}function Qt({id:a,label:p,type:r="datetime-local",value:u,onChange:h,issueId:s,readOnly:c}){return W.createElement("label",{className:"df-field"},W.createElement("span",null,p),W.createElement("input",{id:a,type:r,step:r==="datetime-local"?"any":void 0,value:u,readOnly:c,"aria-invalid":!!s||void 0,"aria-describedby":s,onChange:m=>h(m.target.value)}))}function ra({id:a,details:p}){return p.length>0&&W.createElement("ul",{className:"df-timeline-issues",id:a},p.map(r=>W.createElement("li",{key:r},r)))}function da(a,p){if(a.value===p?.value&&p.start)return p;let[r,u=""]=a.value.split(" ~ "),h=/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?$/,s=c=>h.test(c)?c.replace(" ","T"):"";return{start:a.kind==="date"&&/^\d{4}-\d{2}-\d{2}$/.test(r)?r:s(r),end:s(u)}}function kn({title:a,binding:p,field:r,range:u,issues:h,onEdit:s}){let c=ia();if(!r)return null;let{start:m,end:g}=da(r,p),b=[...new Set(h.filter(y=>y.field===r.key).map(y=>y.label&&y.detail.startsWith("\u65F6\u95F4\u987A\u5E8F\u51B2\u7A81")?`${y.label}\u3002${y.detail}`:y.detail))],o=u&&!["date","datetime-local"].includes(r.kind),N=a.replace(/时间$/,""),w=b.length?c:void 0,f=(y,$)=>s(r.key,$?`${y} ~ ${$}`:y);return W.createElement(oa,{title:a,state:b.length?"error":m?"set":"pending"},W.createElement("div",{className:"df-timeline-controls"},W.createElement(Qt,{id:Ot(r.key),label:o?`${N}\u5F00\u59CB\u65F6\u95F4`:r.label,type:r.kind==="date"?"date":"datetime-local",value:m,issueId:w,readOnly:r.read_only,onChange:y=>f(y,o?g:"")}),o&&W.createElement(Qt,{label:`${N}\u7ED3\u675F\u65F6\u95F4\uFF08\u53EF\u9009\uFF09`,value:g,issueId:w,readOnly:r.read_only,onChange:y=>f(m,y)})),r.value&&!m&&!g&&W.createElement("p",{className:"df-muted"},"\u5F53\u524D\u586B\u5199\u503C ",r.value),W.createElement(ra,{id:c,details:b}))}function Nn({recipient:a,index:p,approvalDate:r,issues:u,onEdit:h}){let s=ia(),c=ia(),m=a.start.replace(" ","T"),g=a.end.replace(" ","T"),b=w=>new Set(u.filter(f=>f.field===`recipient-${p}-${w}`).map(f=>f.detail)),o=b("start"),N=b("end");return r&&m&&m.slice(0,10)<=r&&o.add(`\u9886\u53D6\u5F00\u59CB\u65E5\u671F\u5FC5\u987B\u665A\u4E8E\u9009\u5546\u8BBA\u8BC1\u5BA1\u6279\u65E5\u671F\uFF08${r}\uFF09\u3002`),W.createElement("li",{className:"df-timeline-recipient"},W.createElement("strong",null,a.name||`\u7B2C ${p+1} \u5BB6\u5355\u4F4D`),W.createElement("div",{className:"df-timeline-controls"},W.createElement("div",null,W.createElement(Qt,{id:Ot(`recipient-${p}-start`),label:`\u7B2C${p+1}\u5BB6\u9886\u53D6\u5F00\u59CB\u65F6\u95F4`,value:m,issueId:o.size?s:void 0,onChange:w=>h(p,"start",w)}),W.createElement(ra,{id:s,details:[...o]})),W.createElement("div",null,W.createElement(Qt,{id:Ot(`recipient-${p}-end`),label:`\u7B2C${p+1}\u5BB6\u9886\u53D6\u7ED3\u675F\u65F6\u95F4`,value:g,issueId:N.size?c:void 0,onChange:w=>h(p,"end",w)}),W.createElement(ra,{id:c,details:[...N]}))))}function sa({project:a,draft:p,times:r,issues:u,onEdit:h,onEditRecipient:s,onFollowDispatch:c,onOpenRecipients:m,onOpenApproval:g}){let b=new Map(p.fields.map(x=>[x.key,x])),o=x=>a.stages.find(_=>_.id===x),N=o("selection"),w=N?.status==="completed"?N.approval_date:"",f=u.filter(x=>x.status==="error"),y=(x,_,M=!1)=>W.createElement(kn,{title:_,binding:r[x],field:b.get(r[x]?.key),issues:f,range:M,onEdit:h}),$=f.some(x=>/^recipient-\d+-(start|end)$/.test(x.field))||!!(w&&p.recipients.some(x=>x.start&&x.start.slice(0,10)<=w));return W.createElement(W.Fragment,null,W.createElement("h2",null,"\u5546\u52A1\u8C08\u5224\u65F6\u95F4\u8F74"),W.createElement("ol",{className:"df-negotiation-timeline"},W.createElement(Ua,{stage:o("plan"),title:"\u8BA1\u5212\u5BA1\u6279",onOpen:g}),W.createElement(Ua,{stage:N,title:"\u8BBA\u8BC1\u610F\u89C1\u5BA1\u6279",onOpen:g}),y("issue","\u6587\u4EF6\u843D\u6B3E"),y("dispatch","\u9080\u8BF7\u51FD\u53D1\u653E\u65F6\u95F4",!0),W.createElement(oa,{title:"\u9080\u8BF7\u51FD\u9886\u53D6",state:$?"error":p.recipients.some(x=>x.start)?"set":"pending"},c&&W.createElement("button",{type:"button",onClick:c},"\u5168\u90E8\u8DDF\u968F\u53D1\u653E\u65F6\u95F4"),p.recipients.length?W.createElement("ul",{className:"df-timeline-recipients"},p.recipients.map((x,_)=>W.createElement(Nn,{key:_,recipient:x,index:_,approvalDate:w,issues:f,onEdit:s}))):W.createElement("button",{type:"button",onClick:m},"\u8BBE\u7F6E\u53D7\u9080\u5355\u4F4D")),y("qa","\u5546\u52A1\u7B54\u7591",!0),y("response","\u54CD\u5E94\u6587\u4EF6\u63D0\u4EA4\u622A\u6B62"),y("negotiation","\u5546\u52A1\u8C08\u5224",!0)))}function Ba(a){let p=Object.fromEntries(a.map(r=>[r.key,r.value]));return a.map(r=>{if(r.linked_template===void 0||!r.linked_variables)return r;let u={...r.linked_variables,...p},h=[],s=0;for(let m of r.linked_template.matchAll(/【([a-z][a-z0-9_.]*(?:\|[0-6])?)】/g)){let[g,b]=m[1].split("|");if(!(g in r.linked_variables))continue;h.push(r.linked_template.slice(s,m.index));let o=r.linked_parts.find(w=>typeof w=="object"&&w.field.split("|")[0]===g),N=u[g]?.trim();if(b&&N&&/^-?\d+(?:\.\d+)?$/.test(N)){let[w,f=""]=N.split(".");N=w+"."+f.padEnd(Number(b),"0")}h.push({field:m[1],label:o?.label||g,value:N||`\uFF08${o?.label||"\u5F15\u7528\u8D44\u6599"}\u5F85\u586B\u5199\uFF09`}),s=m.index+m[0].length}h.push(r.linked_template.slice(s));let c=h.map(m=>typeof m=="string"?m:m.value).join("");return{...r,linked_parts:h,linked_rendered:c,value:c}})}var De=window.QwenPaw,n=De.host.React,{useState:pe,useEffect:mt,useLayoutEffect:pa,useRef:ut}=n,fa="/document-forms";function la(a,p,r){return{artifact:{id:p.id+r.name,title:r.name,source:"generated",extension:r.name.endsWith(".xlsx")?"xlsx":"docx",mimeType:r.name.endsWith(".xlsx")?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",binaryUrl:r.preview_url,printUrl:fa+`/cases/${a}/print/${p.id}/${encodeURIComponent(r.name)}`,agentId:De.host.getSelectedAgentId?.(),createdAt:Date.parse(p.created_at)},reference:{case_id:a,generation_id:p.id,name:r.name}}}async function $e(a,p){let r=await De.host.fetch(fa+a,p);if(!r.ok){let u=await r.json().catch(()=>({})),h=new Error(typeof u.detail?.message=="string"?u.detail.message:typeof u.detail=="string"?u.detail:Array.isArray(u.detail)?u.detail.map(s=>`${s.loc?.slice(1).join(".")||"\u8D44\u6599"}\uFF1A${s.msg}`).join("\uFF1B"):`\u64CD\u4F5C\u672A\u5B8C\u6210\uFF08${r.status}\uFF09\uFF0C\u8BF7\u68C0\u67E5\u586B\u5199\u5185\u5BB9`);throw h.issues=u.detail?.issues,h}return r.json()}async function gt(a,p){let r=await De.host.fetch(fa+a);if(!r.ok)throw new Error("\u6587\u4EF6\u4E0B\u8F7D\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");let u=URL.createObjectURL(await r.blob()),h=document.createElement("a");h.href=u,h.download=p,document.body.appendChild(h);try{h.click()}finally{h.remove(),setTimeout(()=>URL.revokeObjectURL(u),1e3)}}var Je=a=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(a)}),_t=a=>new Date(a).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}),_n=a=>a.kind==="textarea"||a.value.length>100||a.value.includes(`
`)||a.label.includes("\u6574\u6BB5"),Cn=a=>/^(research\.contents|deliverables\.|metrics\.|milestones\.)/.test(a.key)||/主要研究内容|预期成果|考核指标|进度安排/.test(a.label),Ct=a=>a?.match(/^\d{4}-\d{2}-\d{2}(?=[T ]|$)/)?.[0];function Va(a,p){if(!a||a.stage_id&&a.stage_id!=="negotiation")return;let r=a.fields.find(c=>c.key==="events.invitation_time");if(!r)return;let{start:u,end:h}=da(r,p?.dispatch),s=c=>/^\d{4}-\d{2}-\d{2}$/.test(c)?c+"T00:00":c.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}):00$/,"$1");return{start:s(u),end:s(h)}}function At(a,p,r){let u=a.map(h=>({...h}));for(let[h,s]of u.entries()){let c=typeof s.follow_end!="boolean"&&!s.end;for(let w of["start","end"]){let f="follow_"+w;s[f]=!!(r||h)&&(typeof s[f]=="boolean"?s[f]:!s[w]),s[w]=(s[f]?(r||u[0])[w]:s[w])||""}let m=Ct(s.start),g=s.end.match(/[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?)$/)?.[1];if(r&&s.follow_end){m?(!s.follow_start||!s.end)&&(s.end=m+"T"+(g||"17:30")):s.end="";continue}let b=p?.[h],o=b&&b.name===s.name&&s.start!==b.start&&(s.follow_end||b.end===s.end&&(!s.end||Ct(b.start)===Ct(s.end)))&&(!r||!s.follow_start),N=s.follow_end&&s.end&&m!==Ct(u[0].start);m&&(o||N||c&&!s.end)&&(s.end=m+"T"+(g||"17:30"))}return u}function zn({field:a,onChange:p}){let r=["","",""],u=0;for(let h of a.value.split(/\r?\n/)){let s=h.match(/^\s*([1-3])[.、．)）]\s?(.*)$/);s?r[Number(s[1])-1]=s[2]:u<3&&(r[u++]=h)}return n.createElement("div",{className:"df-plan-partners",id:"df-plan.partners",role:"group","aria-label":a.label},n.createElement(Mt,{field:a}),r.map((h,s)=>n.createElement("label",{className:"df-field",key:s},n.createElement("span",null,"\u5355\u4F4D",s+1),n.createElement("input",{"aria-label":`\u5355\u4F4D${s+1}`,type:"text",value:h,onChange:c=>{let m=r.map((g,b)=>b===s?c.target.value:g);p(m.some(g=>g.trim())?m.map((g,b)=>`${b+1}. ${g}`).join(`
`):"")}}))))}function Qa({title:a,issues:p,onFix:r}){return p.length?n.createElement("section",{className:"df-paper","aria-label":a},n.createElement("h3",null,a),n.createElement("div",{className:"df-checks","aria-live":"polite"},p.map(({label:u,detail:h,status:s,field:c},m)=>n.createElement("div",{key:m,className:"df-check "+s},n.createElement("span",null,s==="missing"?"\u5F85\u8865\u5145":"\u51B2\u7A81"),n.createElement("div",null,n.createElement("b",null,u),n.createElement("p",null,h)),c&&n.createElement("button",{onClick:()=>r(c)},"\u4FEE\u6539"))))):null}function Ha({id:a,label:p,value:r,reference:u}){let{href:h,open:s}=u;return n.createElement("a",{id:a,"aria-label":p,className:"df-reference-box",href:h,onClick:c=>{c.preventDefault(),s()}},n.createElement("span",{className:"df-reference-token"},"\u3010",r,"\u3011"))}function Ka({field:a,displayValue:p,onChange:r,issue:u,timelineLink:h,reference:s,onOpenReference:c}){let m="df-input-"+a.key,g=u?{"aria-invalid":!0,"aria-describedby":m+"-error"}:{},b=a.key!=="plan.notes"&&_n(a),o=a.linked_template!==void 0,N=Cn(a)||o,w=["date","datetime-local"].includes(a.kind)?a.value:p??a.value,f=ut(null);return pa(()=>{if(!f.current)return;let y=f.current.scrollTop;f.current.style.height="auto",f.current.style.height=Math.max(N?104:192,f.current.scrollHeight)+"px",f.current.scrollTop=y},[w,b,N]),a.key==="plan.partners"?n.createElement(zn,{field:a,onChange:r}):n.createElement("div",{className:"df-field"+(b?" df-field-paragraph":"")+(N?" df-field-compact":""),id:"df-"+a.key},n.createElement(Mt,{field:a,inputId:m,timelineLink:h}),s?n.createElement(Ha,{id:m,label:a.label,value:w,reference:s}):o?n.createElement(aa,{field:a,inputId:m,onChange:r,onOpenReference:c}):a.options?n.createElement("select",{id:m,"aria-label":a.label,"aria-required":a.required||void 0,...g,disabled:!!a.read_only,value:w,onChange:y=>r(y.target.value)},n.createElement("option",{value:""},"\u8BF7\u9009\u62E9"),w&&!a.options.includes(w)&&n.createElement("option",{value:w,disabled:!0},w,"\uFF08\u8BF7\u91CD\u65B0\u9009\u62E9\uFF09"),a.options.map(y=>n.createElement("option",{key:y,value:y},y))):b?n.createElement("textarea",{id:m,ref:f,"aria-label":a.label,"aria-required":a.required||void 0,...g,rows:N?3:8,readOnly:!!a.read_only,value:w,onChange:y=>r(y.target.value)}):n.createElement("input",{id:m,"aria-label":a.label,"aria-required":a.required||void 0,...g,type:a.key==="plan.notes"?"text":a.kind,readOnly:!!a.read_only,step:a.kind==="number"?"any":void 0,value:w,onChange:y=>r(y.target.value)}),u&&n.createElement("small",{id:m+"-error",className:"df-field-validation"},u.detail))}function jn({fields:a,onChange:p,compact:r=!1}){let u=a.filter(s=>/^selection\.member\d+_name$/.test(s.key));if(!u.length)return null;let h={unit:["\u5730\u4E0B\u7A7A\u95F4\u5229\u7528\u7814\u7A76\u6240",...a.filter(s=>["contact.department","project.executing_unit"].includes(s.key)).map(s=>s.value)],title:["\u526F\u6240\u957F/\u9AD8\u5DE5","\u4F01\u4E1A\u9AD8\u7EA7\u4E13\u5BB6/\u9AD8\u5DE5","\u90E8\u95E8\u8D1F\u8D23\u4EBA/\u9AD8\u5DE5","\u4E00\u7EA7\u5DE5\u7A0B\u5E08/\u9AD8\u5DE5","\u9AD8\u7EA7\u5DE5\u7A0B\u5E08","\u5DE5\u7A0B\u5E08","\u6559\u6388","\u526F\u6559\u6388"],category:["\u4E3B\u4EFB","\u526F\u4E3B\u4EFB","\u79D1\u59D4\u4F1A\u6210\u5458","\u4E13\u5BB6","\u7EC4\u957F","\u6210\u5458"]};return n.createElement("section",{className:"df-group df-selection-members","aria-label":"\u8BBA\u8BC1\u6210\u5458"},!r&&n.createElement("h3",null,"\u8BBA\u8BC1\u6210\u5458"),!r&&n.createElement("p",{className:"df-muted"},"\u6BCF\u4EBA\u4E00\u884C\u3002\u5355\u4F4D\u3001\u804C\u52A1/\u804C\u79F0\u548C\u7C7B\u522B\u53EF\u9009\u62E9\uFF0C\u4E5F\u53EF\u76F4\u63A5\u8F93\u5165\u3002"),n.createElement("div",{className:"df-member-scroll"},n.createElement("table",{className:"df-member-table"},n.createElement("thead",null,n.createElement("tr",null,n.createElement("th",{scope:"col"},"\u5E8F\u53F7"),n.createElement("th",{scope:"col"},"\u59D3\u540D"),n.createElement("th",{scope:"col"},"\u5355\u4F4D"),n.createElement("th",{scope:"col"},"\u804C\u52A1/\u804C\u79F0"),n.createElement("th",{scope:"col"},"\u7C7B\u522B"))),n.createElement("tbody",null,u.map((s,c)=>{let m=s.key.replace(/name$/,"");return n.createElement("tr",{key:s.key},n.createElement("th",{scope:"row"},String(c+1).padStart(2,"0")),["name","unit","title","category"].map(g=>{let b=a.find(w=>w.key===m+g);if(!b)return n.createElement("td",{key:g});let o=g==="name"?[]:[...new Set([...h[g],...a.filter(w=>new RegExp(`^selection\\.member\\d+_${g}$`).test(w.key)).map(w=>w.value)].filter(Boolean))],N="df-options-"+b.key;return n.createElement("td",{key:g,id:"df-"+b.key},n.createElement("input",{"aria-label":b.label,value:b.value,list:o.length?N:void 0,autoComplete:"off",onChange:w=>p(b.key,w.target.value)}),o.length>0&&n.createElement("datalist",{id:N},o.map(w=>n.createElement("option",{value:w,key:w}))))}))})))))}function $n({project:a,workflowStage:p,initialCaseId:r,initialView:u,editRequest:h=0,initialDraft:s,initialFormTab:c="",initialFocusKey:m="",onBack:g,onChanged:b,onDirtyChange:o,onBusyChange:N,onViewChange:w,docked:f=!1,onPreview:y,nodeTab:$,selectedOutput:x,onAskAboutOutput:_,onStageStatus:M,onEditBasics:F,toolbarTarget:z,onShowForm:j,onDownloadStageMaterials:q,onOpenAttachments:J,onOpenApproval:ee,onOpenSelection:k,onOpenStageReference:E}){let[v,D]=pe(null),[Y,R]=pe(c),[ge,B]=pe(null),ie=ge!==null,[we,te]=pe(null),[Qe,be]=pe([]),[fe,X]=pe("import"),[P,se]=pe(!1),[Le,Ye]=pe([]),[Ne,zt]=pe({}),[ot,Pe]=pe({}),[Fe,bt]=pe([]),[Ft,Ze]=pe([]),[Q,jt]=pe(""),[dt,ht]=pe(""),[$t,_e]=pe(""),[Me,Ce]=pe(null),[qt,ye]=pe(null),ce=ut(null),Re=ut(null),st=ut(0),me=ut(!0),et=ut(null),lt=ut(m),pt=De.host.useTheme?.()||"light",tt=()=>b?.()||Promise.resolve(),I=f&&z&&De.host.ReactDOM?.createPortal;mt(()=>(me.current=!0,(s?Promise.resolve(s):$e("/cases/"+r)).then(i=>{me.current&&(Ee(i),X(u==="files"&&i.generations.length?"files":"edit"),u==="files"&&i.generations.length&&Ce({file:i.generations[0].files[0],generation:i.generations[0]}))}).catch(i=>me.current&&ht(i.message)),(De.workspace?.loadPreview?De.workspace.loadPreview():Promise.resolve(Ue)).then(i=>{me.current&&ye(()=>i)}).catch(i=>{me.current&&ye(()=>Ue)}),()=>{me.current=!1,st.current++}),[]),mt(()=>{h&&X("edit")},[h]),mt(()=>{o?.(P||ie)},[P,ie]),mt(()=>{N?.(Q)},[Q]),mt(()=>{w?.()},[fe]),mt(()=>{let i=d=>{(P||ie)&&(d.preventDefault(),d.returnValue="")};return window.addEventListener("beforeunload",i),()=>window.removeEventListener("beforeunload",i)},[P,ie]);async function ae(i,d){if(Q)return;let l=++st.current;jt(i),ht(""),_e("");try{await d()}catch(O){me.current&&l===st.current&&(ht(O.message),["generate","post-meeting"].includes($)||j?.())}finally{me.current&&l===st.current&&jt("")}}function Ee(i,{retainAgent:d=!1}={}){me.current&&(D({...i,recipients:At(i.recipients,void 0,Va(i,i.timeline_times)),presentation_sources:Object.fromEntries(i.fields.map(l=>[l.key,l.value]))}),se(!1),zt(i.timeline_times||{}),Ye([]),Pe({}),bt([]),d||Ze([]))}function Te(i){D({...i,fields:Ba(i.fields)}),se(!0),f&&X("edit"),Ye([]),bt([]),Ze([]),_e("")}function Wt(i,d,l,O=!1){if(d==="name"&&v.recipient_source==="selection")return;let de=xe.map((Se,Tt)=>Tt===i?{...Se,[d]:l,...d!=="name"?{["follow_"+d]:O}:{}}:Se);Te({...v,recipients:At(de,d==="start"?xe:void 0,He)})}function he(){Te({...v,recipients:xe.map(i=>({...i,follow_start:!0,follow_end:!0}))})}function ft(i,d,l){Te({...v,fields:v.fields.map(O=>O.key===i?{...O,value:d,...l!==void 0?{linked_template:l}:{}}:O)})}function Ie(){return{revision:v.revision,name:v.name.trim()||"\u672A\u547D\u540D\u586B\u62A5",values:Object.fromEntries(v.fields.map(i=>[i.key,i.value])),recipients:xe,opinion_templates:Object.fromEntries(v.fields.filter(i=>i.linked_template!==void 0).map(i=>[i.key,i.linked_template]))}}async function re(){if(!P&&!ie)return v;let i=await $e("/cases/"+v.id,{...Je({...Ie(),...ie?{post_meeting_draft:ge}:{}}),method:"PUT"});return Ee(i,{retainAgent:!0}),B(null),i}function ne(){return!(P||ie)||window.confirm("\u5F53\u524D\u6709\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\u3002\u79BB\u5F00\u6B64\u8BB0\u5F55\uFF1F")}let Pt=v?.stage_id==="plan"&&v?.plan_schema===1,ze=v?.stage_id==="selection"&&v?.selection_schema===1,je=v?.stage_id==="contract",le=(p?.id||v?.stage_id)==="negotiation",Et=le?a?.stages?.find(i=>i.id==="selection"&&i.status==="completed"):void 0,xt=Ct(Et?.approval_date),ue=i=>Ta(i,le?"negotiation":void 0),at=le?Xe[2]:"recipients",vt=f&&le,He=Va(v,Ne),xe=At(v?.recipients||[],void 0,He),t=Pt||ze||je,C=t?"\u6587\u4E66\u6A21\u677F":"Word \u6A21\u677F",T=(v?.fields||[]).filter(i=>!i.hidden&&(!t||i.scope!=="shared")),G=[...new Set([...le?Xe:[],...T.map(ue)])];if(ze){let i=["\u8BBA\u8BC1\u5B89\u6392","\u5019\u9009\u5355\u4F4D","\u8BBA\u8BC1\u6210\u5458","\u8BBA\u8BC1\u610F\u89C1","\u975E\u62DB\u6807\u65B9\u6848"];G.sort((d,l)=>{let O=de=>{let Se=i.indexOf(de);return Se<0?i.length:Se};return O(d)-O(l)})}let oe=[...G.map(i=>({id:i,label:i})),...vt?[{id:"timeline",label:"\u65F6\u95F4\u8F74",align:"end"}]:[],...!t&&!le?[{id:"recipients",label:"\u53D7\u9080\u5355\u4F4D"}]:[],...f?[]:[{id:"generate",label:"\u6A21\u677F\u4E0E\u751F\u6210",align:"end"}]],Z=oe.some(i=>i.id===Y)?Y:oe[0]?.id;pa(()=>{if(!v||!lt.current)return;let i=lt.current,d=document.getElementById("df-input-"+i);if(!d||d.closest("[hidden]")){let l=T.find(O=>O.key===i);l&&ue(l)!==Z&&R(ue(l));return}lt.current="",d.scrollIntoView?.({block:"center"}),d.focus({preventScroll:!0})},[v,Z]),pa(()=>{if(Z!=="timeline"||!et.current)return;let i=document.getElementById(et.current);et.current=null,i?.scrollIntoView?.({block:"center"}),i?.focus({preventScroll:!0})},[Z]);let qe=v?.templates||[],Ga=qe.reduce((i,d)=>i+(d.per_recipient?v.recipients.length:1),0),ca=(i,d)=>(i.stage_id||d.original_stage_id||d.stage_id)===p.id,wt=f&&$==="post-meeting",Ht=wt?"post-meeting":"generate",ma=i=>i.kind==="post_meeting"===wt,ua=(v?.generations||[]).filter(i=>!f||ca(i,v)&&ma(i)),We=ua[0],Kt=f?a.forms.filter(i=>i.case_id!==(v?.id||a.form_id)):[],Gt=[...ua.map(i=>({caseId:v.id,batch:i})),...Kt.flatMap(i=>i.generations.filter(d=>ca(d,i)&&ma(d)).map(d=>({caseId:i.case_id,batch:d})))];mt(()=>{if(!v||Q||fe!=="edit"||f&&$!=="form")return;let i=new AbortController,d=setTimeout(async()=>{try{let l=await $e("/cases/"+v.id+"/validate",{...Je(Ie()),signal:i.signal});i.signal.aborted||(Ye(l.issues),Pe(l.derived_values||{}),l.timeline_times&&zt(l.timeline_times))}catch{i.signal.aborted||Ye([])}},350);return()=>{clearTimeout(d),i.abort()}},[v,Q,fe,$,f,xt]);function ga(i){return i.map(d=>({...d,field:v.fields.some(l=>l.key===d.field)||/^recipient-\d+(?:-start|-end)?$/.test(d.field)?d.field:""}))}async function Xa(i){!i||!ne()||await ae("\u8BFB\u53D6 Excel",async()=>{let d=new FormData;d.append("workbook",i),d.append("revision",a.revision),d.append("stage_id",p.id);let l=await $e(`/projects/${a.id}/${a.single_form?"form":"cases"}/import`,{method:"POST",body:d});Ee(l),Ce(null),R(""),X("edit"),j?.(),await tt(),_e(l.templates.length?"\u5DF2\u8BFB\u53D6\u53D8\u91CF\u914D\u7F6E\uFF0C\u5E76\u8F7D\u5165\u9ED8\u8BA4 Word \u6A21\u677F\u3002":l.template_notice||"\u5DF2\u8BFB\u53D6\u53D8\u91CF\u914D\u7F6E\u3002\u8BF7\u6DFB\u52A0\u5BF9\u5E94\u7684 Word \u6A21\u677F\u3002")})}async function Ja(i){i=Array.from(i),i.length&&await ae("\u8BFB\u53D6 Word \u6A21\u677F",async()=>{let d=await re(),l=new FormData;l.append("revision",String(d.revision)),Array.from(i).forEach(O=>l.append("files",O)),Ee(await $e("/cases/"+d.id+"/templates",{method:"POST",body:l})),await tt(),_e("Word \u6A21\u677F\u5DF2\u6DFB\u52A0\uFF0C\u751F\u6210\u65F6\u4F1A\u4FDD\u7559\u539F\u6709\u6392\u7248\u3002")})}async function Ya(){await ae("\u667A\u80FD\u4F53\u6838\u67E5",async()=>{Ze([]);let i=await $e("/cases/"+v.id+"/agent-check",Je(Ie()));me.current&&(Ze(i.issues),i.issues.length||_e("\u667A\u80FD\u4F53\u672A\u53D1\u73B0\u51B2\u7A81\u3002"))})}async function ba(i){await ae(i?"\u751F\u6210\u4F1A\u540E\u6750\u6599":"\u751F\u6210\u6587\u4E66",async()=>{bt([]);let d=await re(),l;try{l=await $e("/cases/"+d.id+"/generate",Je({revision:d.revision,...i?{post_meeting:i}:{}}))}catch(Se){if(!Array.isArray(Se.issues))throw Se;me.current&&bt(Se.issues);return}if(!me.current)return;i&&B(null),Ee(l,{retainAgent:!0});let O=l.generations[0],de=O.files[0];f?(X("edit"),de&&y(la(l.id,O,de))):(X("files"),Ce({file:de,generation:O})),await tt()})}function ha(i){let d=v.fields.find(l=>l.key===i);if(d?.derived_from){let l=v.fields.find(O=>O.key===d.derived_from);l&&(d=l,i=l.key)}if(d?.scope==="shared"&&t&&F){F();return}R(d?ue(d):i.startsWith("recipient-")?at:"generate"),X("edit"),(d||i.startsWith("recipient-"))&&j?.(),requestAnimationFrame(()=>{let l=document.getElementById("df-"+i);l?.scrollIntoView?.({behavior:"smooth",block:"center"});let O="input,textarea,select";(l?.matches(O)?l:l?.querySelector(O))?.focus()})}function xa(i){let d=Ot(i);return{href:"#"+d,open(){et.current=d,R("timeline")}}}let va=(i,d,l)=>`/cases/${i}/outputs/${d.id}/${encodeURIComponent(l)}`;function Za(i,d){return ae("\u6B63\u5728\u4E0B\u8F7D\u538B\u7F29\u5305",async()=>{await gt(va(i,d,"\u5168\u90E8\u6587\u4E66.zip"),d.bundle_name||(f?a.name:v.name)+"_\u6587\u4E66.zip"),_e(`\u5DF2\u5F00\u59CB\u4E0B\u8F7D\u8BE5\u6279\u6B21\u7684 ${d.files.length} \u4EFD\u6587\u4E66\u538B\u7F29\u5305\u3002`)})}let yt=Me?.file?la(v.id,Me.generation,Me.file).artifact:null;async function Ra(){await ae("\u5BFC\u51FA Excel",async()=>{let i=await re();await gt("/cases/"+i.id+"/excel",(i.fields.find(d=>d.key==="project.name")?.value||i.name).replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").slice(0,80)+"_\u586B\u5199\u6570\u636E.xlsx")})}let wa=n.createElement("section",{className:"df-paper df-template-panel","aria-label":C},n.createElement("div",{className:"df-section-head"},!I&&n.createElement("h2",null,C),n.createElement("div",{className:"df-template-actions"},qe.length>0?n.createElement("button",{onClick:()=>ae("\u4FDD\u5B58\u9ED8\u8BA4\u6A21\u677F",async()=>{let i=await re();await $e(`/cases/${i.id}/defaults`,Je({revision:i.revision})),_e(p.id==="negotiation"?"\u5DF2\u8BBE\u4E3A\u672C\u673A\u9ED8\u8BA4\u6A21\u677F\uFF0C\u4EE5\u540E\u65B0\u5EFA\u586B\u62A5\u4F1A\u81EA\u52A8\u8F7D\u5165\u3002":"\u5DF2\u8BBE\u4E3A\u672C\u9636\u6BB5\u9ED8\u8BA4\u6A21\u677F\uFF0C\u4EE5\u540E\u65B0\u5EFA\u8BE5\u9636\u6BB5\u8868\u5355\u4F1A\u81EA\u52A8\u8F7D\u5165\u3002")})},p.id==="negotiation"?"\u8BBE\u4E3A\u9ED8\u8BA4\u6A21\u677F":"\u8BBE\u4E3A\u672C\u9636\u6BB5\u9ED8\u8BA4\u6A21\u677F"):n.createElement("button",{onClick:()=>ae("\u8F7D\u5165\u9ED8\u8BA4\u6A21\u677F",async()=>{let i=await re();Ee(await $e(`/cases/${i.id}/defaults/apply`,Je({revision:i.revision}))),_e("\u5DF2\u8F7D\u5165\u9ED8\u8BA4 Word \u6A21\u677F\u3002")})},"\u4F7F\u7528\u9ED8\u8BA4\u6A21\u677F"),!I&&n.createElement("button",{onClick:()=>Re.current.click()},"\uFF0B \u6DFB\u52A0"))),!I&&!qe.length&&n.createElement("p",{className:"df-muted"},"\u6DFB\u52A0\u4E0E\u4F60\u7684\u53D8\u91CF\u8868\u5BF9\u5E94\u7684 .docx \u6216 .xlsx \u6A21\u677F\u3002"),qe.map(i=>n.createElement("div",{className:"df-template",key:i.id},n.createElement("b",null,i.name),i.from_builtin&&n.createElement("small",null,"\u5E94\u7528\u81EA\u5E26\u6A21\u677F"),n.createElement("span",null,i.per_recipient?"\u6309\u53D7\u9080\u5355\u4F4D\u5206\u522B\u751F\u6210":"\u5171\u7528\u6587\u4EF6 \xB7 \u751F\u6210\u4E00\u4EFD"),i.print_copies>1&&n.createElement("small",null,"\u5EFA\u8BAE\u6253\u5370 ",i.print_copies," \u4EFD \xB7 ",i.print_note),n.createElement("button",{"aria-label":"\u79FB\u9664\u6A21\u677F"+i.name,onClick:()=>ae("\u79FB\u9664\u6A21\u677F",async()=>{let d=await re();Ee(await $e(`/cases/${d.id}/templates/${i.id}?revision=${d.revision}`,{method:"DELETE"}))})},"\u79FB\u9664")))),Xt=v?.recipient_source==="selection";function en(i){let d=T.find(l=>l.key===i);if(d){let l=document.getElementById("df-input-"+i);l&&!l.closest("[hidden]")?(l.scrollIntoView?.({block:"center"}),l.focus({preventScroll:!0})):(lt.current=i,R(ue(d)))}}function ya(i){let d=i.split("|")[0];d==="selection.budget_wan"?a?.stages?.find(l=>l.id==="plan")?.approval_date?ee?.("plan"):F?.("budget.ceiling_number"):d.startsWith("selection.")&&!ze?E?.("selection",d):d.startsWith("plan.")&&!Pt?E?.("plan",d):/^(project|funding|contact|org|organization|budget)\./.test(d)?F?.(d):en(d)}function tn(i){if(i.profile_reference&&F)return{href:"#df-input-"+i.key,open:()=>F(i.key)};let d=i.derived_from||(i.read_only&&i.key==="selection.budget_wan"?i.key:"");return d&&(T.some(l=>l.key===d)||v.project_id)?{href:"#df-input-"+d,open:()=>ya(d)}:null}let ka=v&&!t&&n.createElement("section",{className:le?"df-recipient-section":"df-paper",role:le?void 0:"tabpanel",id:"df-form-panel-recipients","aria-labelledby":`df-form-tab-${at}`,hidden:Z!==at},n.createElement("div",{className:"df-section-head"},n.createElement("div",null,n.createElement("h2",null,"\u53D7\u9080\u5355\u4F4D ",n.createElement("span",{className:"df-count"},v.recipients.length))),!Xt&&n.createElement("button",{onClick:()=>Te({...v,recipients:At([...xe,{name:"",start:"",end:""}],void 0,He)}),disabled:v.recipients.length>=200},"\uFF0B \u6DFB\u52A0\u5355\u4F4D")),xe.map((i,d)=>n.createElement("div",{className:"df-recipient",key:d,id:"df-recipient-"+d},n.createElement("div",{className:"df-recipient-title"},n.createElement("b",null,String(d+1).padStart(2,"0")),!Xt&&n.createElement("button",{"aria-label":`\u79FB\u9664\u7B2C${d+1}\u5BB6\u5355\u4F4D`,onClick:()=>Te({...v,recipients:At(xe.filter((l,O)=>O!==d),void 0,He)})},"\u79FB\u9664")),n.createElement("div",{className:"df-fields"},[["name","\u5355\u4F4D\u540D\u79F0"],["start","\u9886\u53D6\u5F00\u59CB\u65F6\u95F4"],["end","\u9886\u53D6\u7ED3\u675F\u65F6\u95F4"]].map(([l,O])=>{let de=`df-recipient-${d}-${l}`;if(l==="name"&&Xt)return n.createElement("div",{className:"df-field df-span",key:l},n.createElement("label",{htmlFor:de},O),n.createElement(Ha,{id:de,label:`\u7B2C${d+1}\u5BB6${O}`,value:i.name,reference:{href:"#df-node-form",open:()=>k?.(i.name)}}));let Se=Ct(i.start),Tt=l==="start"&&xt&&Se&&Se<=xt?`\u9886\u53D6\u5F00\u59CB\u65E5\u671F\u5FC5\u987B\u665A\u4E8E\u9009\u5546\u8BBA\u8BC1\u5BA1\u6279\u65E5\u671F\uFF08${xt}\uFF09\u3002`:"",ct=Le.filter(Oe=>Oe.status==="error"&&Oe.field===`recipient-${d}-${l}`&&Oe.detail!==Tt).map(Oe=>Oe.detail);return Tt&&ct.unshift(Tt),n.createElement("div",{className:"df-field "+(l==="name"?"df-span":""),key:l},vt&&l!=="name"?n.createElement(Mt,{field:{key:`recipient-${d}-${l}`,label:O},inputId:de,timelineLink:xa(`recipient-${d}-${l}`)}):n.createElement("label",{htmlFor:de},O),n.createElement("input",{id:de,"aria-label":`\u7B2C${d+1}\u5BB6${O}`,"aria-invalid":ct.length?!0:void 0,"aria-describedby":ct.length?de+"-error":void 0,type:l==="name"?"text":"datetime-local",value:l==="name"?i[l]:i[l].replace(" ","T"),onChange:Oe=>Wt(d,l,Oe.target.value)}),ct.length===1&&n.createElement("small",{id:de+"-error",className:"df-field-validation"},ct[0]),ct.length>1&&n.createElement("ul",{id:de+"-error",className:"df-field-validation"},ct.map((Oe,nn)=>n.createElement("li",{key:nn},Oe))),(He||d>0)&&l!=="name"&&n.createElement("small",{className:"df-follow-state"},i["follow_"+l]?He?"\u8DDF\u968F\u53D1\u653E\u65F6\u95F4":l==="end"?"\u65F6\u523B\u8DDF\u968F\u7B2C1\u5BB6":"\u8DDF\u968F\u7B2C1\u5BB6":"\u5DF2\u5355\u72EC\u8BBE\u7F6E",!i["follow_"+l]&&n.createElement("button",{type:"button","aria-label":`\u7B2C${d+1}\u5BB6${O}\u6062\u590D\u8DDF\u968F`,onClick:Oe=>{Oe.preventDefault(),Wt(d,l,xe[0][l],!0)}},"\u6062\u590D\u8DDF\u968F")))})),Le.filter(l=>(l.status==="error"||l.status==="missing")&&l.field==="recipient-"+d).map((l,O)=>n.createElement("p",{className:"df-field-validation",key:O},l.detail))))),an=n.createElement(n.Fragment,null,n.createElement("div",{className:"df-toolbar-file-actions"},n.createElement(Zt,{label:"\u6A21\u677F",icon:"template",disabled:!!Q||!v},n.createElement("button",{className:"df-toolbar-template-import",disabled:!!Q,onClick:()=>Re.current.click()},n.createElement(ke,{name:"import"}),"\u5BFC\u5165\u6A21\u677F"),n.createElement("button",{"aria-label":"\u4E0B\u8F7D\u914D\u5957\u6A21\u677F",disabled:!!Q,onClick:()=>ae("\u4E0B\u8F7D\u914D\u5957\u6A21\u677F",()=>gt("/starter","\u6587\u4E66\u586B\u62A5_\u914D\u5957\u6A21\u677F.zip"))},n.createElement(ke,{name:"download"}),"\u4E0B\u8F7D\u6A21\u677F"),wa),n.createElement("button",{"aria-label":"\u4E0B\u8F7D\u672C\u9636\u6BB5\u6750\u6599",title:"\u4E0B\u8F7D\u672C\u9636\u6BB5\u6750\u6599",disabled:!!Q,onClick:q},n.createElement(ke,{name:"download"}),"\u9636\u6BB5\u6750\u6599"),n.createElement(Zt,{label:"\u66F4\u591A\u64CD\u4F5C",icon:"more",iconOnly:!0,disabled:!!Q||!v,action:J&&{label:"\u7BA1\u7406\u5176\u4ED6\u9644\u4EF6",onClick:J}},n.createElement("label",{className:"df-field"},n.createElement("span",null,"\u8868\u5355\u540D\u79F0"),n.createElement("input",{"aria-label":"\u8868\u5355\u540D\u79F0",maxLength:120,value:v?.name||"",onChange:i=>Te({...v,name:i.target.value})})),n.createElement("button",{disabled:!!Q,onClick:()=>{te("adopt"),be([]),j?.()}},"\u6838\u5BF9\u9879\u76EE\u8D44\u6599\u5DEE\u5F02"),n.createElement("button",{disabled:!!Q,onClick:()=>{te("publish"),be([]),j?.()}},"\u5B58\u5165\u9879\u76EE\u5E95\u7A3F"))),n.createElement("div",{className:"df-toolbar-save"},v&&n.createElement("span",{className:"df-save-state"+(P?" is-dirty":""),title:P?"\u6709\u672A\u4FDD\u5B58\u7684\u4FEE\u6539":"\u8349\u7A3F\u5DF2\u4FDD\u5B58 \xB7 "+_t(v.updated_at),role:"status"},P?"\u672A\u4FDD\u5B58":"\u5DF2\u4FDD\u5B58"),n.createElement("button",{className:"df-toolbar-icon-button",title:"\u5BFC\u5165 Excel","aria-label":"\u5BFC\u5165 Excel",disabled:!!Q||!v,onClick:()=>ce.current.click()},n.createElement(ke,{name:"import"})),n.createElement("button",{className:"df-toolbar-icon-button",title:"\u5BFC\u51FA\u5F53\u524D Excel","aria-label":"\u5BFC\u51FA\u5F53\u524D Excel",disabled:!!Q||!v,onClick:Ra},n.createElement(ke,{name:"export"})),n.createElement("button",{className:"df-primary df-toolbar-icon-button","aria-label":"\u4FDD\u5B58\u8349\u7A3F",title:"\u4FDD\u5B58\u8349\u7A3F",disabled:!!Q||!v||!P&&!ie,onClick:()=>ae("\u4FDD\u5B58\u8349\u7A3F",async()=>{await re(),await tt(),_e("\u8349\u7A3F\u5DF2\u4FDD\u5B58")})},n.createElement(ke,{name:"save"})))),Na=v&&n.createElement(n.Fragment,null,!I&&wa,n.createElement(Qa,{title:"\u89C4\u5219\u51B2\u7A81",issues:ga(Fe),onFix:ha}),n.createElement(Qa,{title:"\u667A\u80FD\u4F53\u51B2\u7A81",issues:ga(Ft),onFix:ha}),n.createElement("section",{className:"df-paper df-edit-footer","aria-label":"\u6587\u4EF6\u751F\u6210\u64CD\u4F5C"},n.createElement("div",{className:"df-generation-plan"},n.createElement("p",null,"\u672C\u6B21\u8BA1\u5212\u751F\u6210 ",n.createElement("b",null,Ga)," \u4EFD\u6587\u4E66")),n.createElement("div",{className:"df-actions"},n.createElement("button",{onClick:Ya},"\u667A\u80FD\u4F53\u6838\u67E5"),n.createElement("button",{className:"df-primary",onClick:()=>ba()},"\u751F\u6210\u6587\u4EF6"))));return n.createElement("div",{className:"df-app df-embedded-editor","data-theme":pt},n.createElement("input",{ref:ce,type:"file",accept:".xlsx",hidden:!0,"aria-label":"\u5BFC\u5165 Excel \u53D8\u91CF\u8868",onChange:i=>{Xa(i.target.files[0]),i.target.value=""}}),n.createElement("input",{ref:Re,type:"file",accept:".docx,.xlsx",multiple:!0,hidden:!0,"aria-label":"\u5BFC\u5165 Word \u6A21\u677F",onChange:i=>{Ja(i.target.files),i.target.value=""}}),n.createElement("section",{className:"df-main"},!f&&n.createElement("div",{className:"df-editor-context"},n.createElement("button",{disabled:!!Q,onClick:()=>{ne()&&g()}},"\u2190 \u8FD4\u56DE",p.title),n.createElement("span",null,a.name," / ",p.title),f&&n.createElement("button",{disabled:!!Q||P,title:P?"\u8BF7\u5148\u4FDD\u5B58\u8868\u5355":"\u66F4\u65B0\u5F53\u524D\u8282\u70B9\u7684\u529E\u7406\u4FE1\u606F",onClick:M},"\u529E\u7406\u4FE1\u606F\u4E0E\u72B6\u6001"),v&&n.createElement("div",{className:"df-actions"},n.createElement("button",{disabled:!!Q,onClick:()=>{te("adopt"),be([])}},"\u6838\u5BF9\u9879\u76EE\u8D44\u6599\u5DEE\u5F02"),n.createElement("button",{disabled:!!Q,onClick:()=>{te("publish"),be([])}},"\u5B58\u5165\u9879\u76EE\u5E95\u7A3F"))),!I&&n.createElement("header",{className:"df-header"},n.createElement("div",null,!f&&n.createElement("span",{className:"df-eyebrow"},p.title," / \u586B\u5199\u4E0E\u751F\u6210"),n.createElement("h1",null,v?f?"\u586B\u5199\u5185\u5BB9":v.name:"\u586B\u5199\u9879\u76EE\u8D44\u6599"),n.createElement("p",null,v?P?"\u6709\u672A\u4FDD\u5B58\u7684\u4FEE\u6539":`\u8349\u7A3F\u5DF2\u4FDD\u5B58 \xB7 ${_t(v.updated_at)}`:"\u5BFC\u5165\u53D8\u91CF\u8868\u4E0E Word \u6A21\u677F\uFF0C\u586B\u5199\u3001\u6838\u5BF9\uFF0C\u518D\u751F\u6210\u6587\u4E66\u3002")),v&&n.createElement("button",{disabled:!!Q||!P&&!ie,onClick:()=>ae("\u4FDD\u5B58\u8349\u7A3F",async()=>{await re(),await tt(),_e("\u8349\u7A3F\u5DF2\u4FDD\u5B58")})},"\u4FDD\u5B58\u8349\u7A3F")),I?De.host.ReactDOM.createPortal(an,z):f?n.createElement("div",{className:"df-node-tools","aria-label":"\u8868\u5355\u64CD\u4F5C"},n.createElement("button",{disabled:!!Q,onClick:()=>ce.current.click()},"\u5BFC\u5165 Excel"),n.createElement("details",null,n.createElement("summary",null,"\u66F4\u591A\u64CD\u4F5C"),n.createElement("div",{className:"df-actions"},n.createElement("button",{disabled:!!Q,onClick:()=>{te("adopt"),be([])}},"\u6838\u5BF9\u9879\u76EE\u8D44\u6599\u5DEE\u5F02"),n.createElement("button",{disabled:!!Q,onClick:()=>{te("publish"),be([])}},"\u5B58\u5165\u9879\u76EE\u5E95\u7A3F")))):n.createElement("div",{className:"df-steps","aria-label":"\u586B\u5199\u6D41\u7A0B"},[["import","01","\u5BFC\u5165\u6A21\u677F"],["edit","02","\u586B\u5199\u8D44\u6599"],["generate","03","\u6587\u4EF6\u751F\u6210"],["files","04","\u6587\u4EF6\u9884\u89C8"]].map(([i,d,l])=>n.createElement("button",{key:i,"aria-current":fe===i?"step":void 0,className:fe===i?"active":"",disabled:!!Q||!v&&i!=="import"||i==="files"&&!We,onClick:()=>{i==="generate"&&R("generate"),X(i==="generate"?"edit":i)}},n.createElement("span",null,d),l))),dt&&n.createElement("div",{className:"df-alert error",role:"alert"},dt,n.createElement("button",{"aria-label":"\u5173\u95ED\u9519\u8BEF\u63D0\u793A",onClick:()=>ht("")},"\xD7")),$t&&n.createElement("div",{className:"df-alert",role:"status"},$t),Q&&n.createElement("div",{className:"df-progress",role:"status"},Q,"\u2026"),n.createElement("fieldset",{className:"df-content",disabled:!!Q},fe==="import"&&n.createElement("div",{className:"df-import"},n.createElement("section",{className:"df-paper df-drop"},n.createElement("div",{className:"df-file-mark"},"XLSX"),n.createElement("h2",null,"\u4ECE Excel \u53D8\u91CF\u8868\u5F00\u59CB"),n.createElement("p",null,"\u201C\u53D8\u91CF\u914D\u7F6E\u201D\u5DE5\u4F5C\u8868\u4FDD\u7559\u4E09\u5217\uFF1A",n.createElement("br",null),n.createElement("b",null,"\u53D8\u91CF\u540D\u79F0\u3000\u4E2D\u6587\u540D\u79F0\u3000\u503C")),n.createElement("button",{className:"df-primary",onClick:()=>ce.current.click()},"\u9009\u62E9 Excel \u53D8\u91CF\u8868"),n.createElement("small",null,"\u652F\u6301 .xlsx \xB7 \u5355\u4E2A\u6587\u4EF6\u4E0D\u8D85\u8FC7 15 MB")),n.createElement("section",{className:"df-paper df-import-note"},n.createElement("span",{className:"df-eyebrow"},"\u5982\u4F55\u51C6\u5907"),n.createElement("h2",null,"\u4E00\u4EFD\u6570\u636E\uFF0C\u591A\u4EFD\u6587\u4E66"),n.createElement("ol",null,n.createElement("li",null,n.createElement("b",null,"\u6574\u7406\u53D8\u91CF"),n.createElement("p",null,"\u4F8B\u5982 project.name / \u9879\u76EE\u540D\u79F0 / \u5B9E\u9645\u540D\u79F0\u3002\u652F\u6301\u5206\u7EC4\u3001\u7C7B\u578B\u548C\u5FC5\u586B\u5217\u3002")),n.createElement("li",null,n.createElement("b",null,"\u81EA\u52A8\u8F7D\u5165\u6A21\u677F"),n.createElement("p",null,"\u5E94\u7528\u81EA\u5E26 5 \u4EFD\u6807\u51C6 Word \u6A21\u677F\uFF0C\u4F7F\u7528\u914D\u5957 Excel \u5373\u53EF\u81EA\u52A8\u8F7D\u5165\uFF1B \u4E5F\u53EF\u6DFB\u52A0\u81EA\u5DF1\u7684\u6A21\u677F\u3002")),n.createElement("li",null,n.createElement("b",null,"\u5206\u522B\u751F\u6210\u9080\u8BF7\u51FD"),n.createElement("p",null,"\u5728\u201C\u53D7\u9080\u5355\u4F4D\u201D\u8868\u8BB0\u5F55\u5355\u4F4D\u540D\u79F0\u3001\u9886\u53D6\u5F00\u59CB\u65F6\u95F4\u548C\u9886\u53D6\u7ED3\u675F\u65F6\u95F4\u3002"))),n.createElement("p",{className:"df-muted"},"\u201C\u65E5\u671F\u6821\u6838\u201D\u8868\u4E2D\u7684\u65E7\u7ED3\u679C\u4E0D\u4F1A\u4F5C\u4E3A\u5224\u65AD\u4F9D\u636E\uFF1B\u5E94\u7528\u4F1A\u6839\u636E\u5F53\u524D\u586B\u5199\u5185\u5BB9\u91CD\u65B0\u6838\u5BF9\u3002\u201C\u6821\u6838\u89C4\u5219\u201D\u8868\u53EF\u8865\u5145\u81EA\u5B9A\u4E49\u5148\u540E\u5173\u7CFB\u3002"))),v&&(f||fe==="edit")&&n.createElement("div",{className:"df-edit-layout",id:f?"df-node-panel-form":void 0,role:f?"tabpanel":void 0,"aria-labelledby":f?"df-node-tab-form":void 0,hidden:f&&$!=="form"},!I&&n.createElement("section",{className:"df-paper df-form-heading"},n.createElement("div",{className:"df-section-head"},!f&&n.createElement("h2",null,"\u586B\u5199\u4FE1\u606F"),n.createElement("button",{onClick:()=>ae("\u5BFC\u51FA Excel",async()=>{let i=await re();await gt(`/cases/${i.id}/excel`,(i.fields.find(d=>d.key==="project.name")?.value||i.name).replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").slice(0,80)+"_\u586B\u5199\u6570\u636E.xlsx")})},"\u5BFC\u51FA\u5F53\u524D Excel")),n.createElement("label",{className:"df-field df-title-field"},n.createElement("span",null,"\u8868\u5355\u540D\u79F0"),n.createElement("input",{"aria-label":"\u8868\u5355\u540D\u79F0",maxLength:120,value:v.name,onChange:i=>Te({...v,name:i.target.value})}))),n.createElement(St,{id:"df-form",label:"\u586B\u5199\u5185\u5BB9\u5206\u7EC4",items:oe,value:Z,onChange:R}),G.map(i=>n.createElement("section",{className:"df-paper df-form-panel",key:i,role:"tabpanel",id:`df-form-panel-${i}`,"aria-labelledby":`df-form-tab-${i}`,hidden:Z!==i},le&&i===at&&ka,[...new Set(T.filter(d=>ue(d)===i&&!/^selection\.member\d+_/.test(d.key)).map(d=>d.group))].map(d=>n.createElement("section",{className:"df-group",key:d},!le&&(!I||d!==i)&&n.createElement("h3",null,d),!I&&d==="\u65E5\u671F\u5B89\u6392"&&n.createElement("p",{className:"df-muted"},"\u6587\u4E66\u7EDF\u4E00\u4F7F\u7528\u4E2D\u6587\u65E5\u671F\uFF0C\u4F8B\u5982\u201C2026\u5E7410\u670822\u65E5\u4E0B\u534814:30\u201D\u3002\u65E5\u671F\u9009\u62E9\u5668\u4FDD\u7559\u539F\u6765\u7684\u586B\u5199\u65B9\u5F0F\u3002"),n.createElement("div",{className:"df-fields"},T.filter(l=>l.group===d&&ue(l)===i&&!/^selection\.member\d+_/.test(l.key)).map(l=>n.createElement(Ka,{key:l.key,field:l,reference:tn(l),onOpenReference:ya,timelineLink:vt&&!l.read_only&&Object.values(Ne).some(O=>O.key===l.key)?xa(l.key):void 0,issue:Le.find(O=>O.field===l.key&&(O.status==="error"||v.presentation_sources?.[l.key]!==l.value)),displayValue:ot[l.key]??(v.presentation_sources?.[l.key]===l.value?v.document_values?.[l.key]:void 0),onChange:(O,de)=>ft(l.key,O,de)}))))),i==="\u8BBA\u8BC1\u6210\u5458"&&n.createElement(jn,{fields:T,compact:!!I,onChange:(d,l)=>Te({...v,fields:v.fields.map(O=>O.key===d?{...O,value:l}:O)})}))),vt&&n.createElement("section",{className:"df-paper df-timeline-panel",role:"tabpanel",id:"df-form-panel-timeline","aria-labelledby":"df-form-tab-timeline",hidden:Z!=="timeline"},Z==="timeline"&&n.createElement(sa,{project:a,draft:{...v,recipients:xe},times:Ne,issues:Le,onEdit:ft,onEditRecipient:Wt,onFollowDispatch:He?.start&&xe.some(i=>!i.follow_start||!i.follow_end)?he:void 0,onOpenRecipients:()=>R(at),onOpenApproval:ee})),!le&&ka,!f&&n.createElement("div",{role:"tabpanel",id:"df-form-panel-generate","aria-labelledby":"df-form-tab-generate",hidden:Z!=="generate"},Na)),v&&n.createElement("div",{className:f?"df-generation-panel":void 0,id:f?"df-node-panel-"+Ht:void 0,role:f?"tabpanel":void 0,"aria-labelledby":f?"df-node-tab-"+Ht:void 0,hidden:f&&$!==Ht},f&&!wt&&fe==="edit"&&Na,f&&le&&v&&n.createElement("div",{hidden:!wt},n.createElement(na,{draft:v,recipients:xe,onGenerate:ba,pending:ge,onChange:B,onOpenSelection:k})),(f||fe==="files"&&We)&&n.createElement("div",{className:"df-results"+(f?" df-results-docked":"")},n.createElement("section",{className:"df-paper df-output-list","aria-label":"\u751F\u6210\u8BB0\u5F55"},f?n.createElement("h2",null,"\u751F\u6210\u8BB0\u5F55"):n.createElement(n.Fragment,null,n.createElement("span",{className:"df-eyebrow"},"\u751F\u6210\u8BB0\u5F55"),n.createElement("h2",null,We.files.length," \u4EFD\u6587\u4EF6\u5DF2\u751F\u6210"),n.createElement("p",null,_t(We.created_at)," \xB7 \u4FEE\u8BA2"," ",We.revision)),!Gt.length&&n.createElement("p",{className:"df-muted"},wt?"\u8FD8\u6CA1\u6709\u751F\u6210\u4F1A\u540E\u6750\u6599\u3002":"\u672C\u9636\u6BB5\u8FD8\u6CA1\u6709\u751F\u6210\u6587\u4EF6\u3002"),We&&n.createElement("p",{className:"df-muted"},ze?"\u538B\u7F29\u5305\u5305\u542B\u8BBA\u8BC1\u610F\u89C1\u53CA\u7B7E\u5B57\u8868\u3001\u975E\u62DB\u6807\u65B9\u6848\u3001\u586B\u5199\u6570\u636E\u548C\u6838\u5BF9\u8BB0\u5F55":Pt?"\u538B\u7F29\u5305\u5305\u542B Word\u3001\u79D1\u7814\u8BA1\u5212\u8868\u3001\u586B\u5199\u6570\u636E\u548C\u6838\u5BF9\u8BB0\u5F55":le?"\u538B\u7F29\u5305\u5305\u542B\u672C\u6279\u6587\u4E66\u3001\u586B\u5199\u6570\u636E\u548C\u6838\u5BF9\u8BB0\u5F55":"\u538B\u7F29\u5305\u5305\u542B Word\u3001\u586B\u5199\u6570\u636E\u548C\u6838\u5BF9\u8BB0\u5F55"),We&&(P||wt&&(ie||v.post_meeting_draft)||(We.content_digest?We.content_digest!==v.content_digest:We.revision!==v.revision))&&n.createElement("div",{className:"df-alert"},"\u586B\u5199\u5185\u5BB9\u5DF2\u6709\u4FEE\u6539\uFF0C\u4E0B\u5217\u6587\u4EF6\u4FDD\u7559\u751F\u6210\u65F6\u7684\u5185\u5BB9\u3002\u8BF7\u91CD\u65B0\u6838\u5BF9\u5E76\u751F\u6210\u65B0\u7248\u3002"),Gt.map(({caseId:i,batch:d})=>n.createElement("div",{className:"df-generation",key:i+":"+d.id},n.createElement("div",{className:"df-generation-heading"},n.createElement("h3",null,_t(d.created_at)," \xB7 \u4FEE\u8BA2 ",d.revision,d.kind==="post_meeting"&&" \xB7 \u4F1A\u540E\u6750\u6599",d.date_style!=="zh-CN"&&" \xB7 \u539F\u65E5\u671F\u683C\u5F0F",d.naming_style!=="formal"&&" \xB7 \u539F\u6587\u4EF6\u540D"),n.createElement("button",{"aria-label":`\u6253\u5305\u4E0B\u8F7D ${_t(d.created_at)} \u4FEE\u8BA2 ${d.revision}`,onClick:()=>Za(i,d)},"\u6253\u5305\u4E0B\u8F7D")),d.files.map(l=>{let O=f?x?.case_id===i&&x.generation_id===d.id&&x.name===l.name:Me?.generation.id===d.id&&Me.file.name===l.name;return n.createElement("div",{className:"df-output"+(O?" selected":""),key:l.name},n.createElement("button",{onClick:()=>{f?y(la(i,d,l)):Ce({file:l,generation:d})}},n.createElement("b",null,l.name),n.createElement("small",null,l.recipient," \xB7 ",(l.size/1024).toFixed(0)," ","KB",l.print_copies>1&&` \xB7 \u5EFA\u8BAE\u6253\u5370 ${l.print_copies} \u4EFD`)),n.createElement("button",{"aria-label":"\u4E0B\u8F7D"+l.name,onClick:()=>ae("\u4E0B\u8F7D\u6587\u4EF6",()=>gt(va(i,d,l.name),l.name))},"\u2193"))}))),f&&x?.case_id&&Gt.some(({caseId:i,batch:d})=>i===x.case_id&&d.id===x.generation_id)&&n.createElement("button",{onClick:_},"\u5C31\u6B64\u6587\u4EF6\u63D0\u95EE \u2192"),Kt.length>0&&n.createElement("details",{className:"df-historical-forms"},n.createElement("summary",null,"\u5386\u53F2\u5E95\u7A3F"),Kt.map(i=>n.createElement("button",{key:i.case_id,onClick:()=>ae("\u4E0B\u8F7D\u5386\u53F2\u5E95\u7A3F",()=>gt(`/cases/${i.case_id}/excel`,i.name+"_\u5386\u53F2\u5E95\u7A3F.xlsx"))},i.name," \u2193")))),!f&&n.createElement("section",{className:"df-paper df-preview"},n.createElement("div",{className:"df-section-head"},n.createElement("h2",null,Me?Me.file.name:"\u9009\u62E9\u6587\u4EF6\u9884\u89C8"),n.createElement("span",null,"Office \u9884\u89C8")),n.createElement("div",{className:"df-preview-body"},yt&&qt?n.createElement(Ut,{key:yt.id,artifact:yt},n.createElement(qt,{key:yt.id,artifact:yt,readOnly:!0,hostControls:!0})):n.createElement("p",{className:"df-muted"},yt?"\u6B63\u5728\u6253\u5F00\u6587\u4EF6\u2026":"\u4ECE\u5DE6\u4FA7\u9009\u62E9\u4E00\u4EFD\u6587\u4EF6\u3002")))))),n.createElement("footer",{className:"df-footer"},n.createElement("span",null,"UGSci \xB7 \u5916\u534F\u52A9\u624B"))),we&&v&&n.createElement("div",{className:"df-dialog-backdrop"},n.createElement("section",{className:"df-dialog df-paper",role:"dialog","aria-modal":"true","aria-label":"\u6838\u5BF9\u5171\u7528\u8D44\u6599"},n.createElement("div",{className:"df-section-head"},n.createElement("h2",null,we==="adopt"?"\u91C7\u7528\u9879\u76EE\u5E95\u7A3F\u4E2D\u7684\u8D44\u6599":"\u5C06\u672C\u8868\u8D44\u6599\u5B58\u5165\u9879\u76EE\u5E95\u7A3F"),n.createElement("button",{disabled:!!Q,onClick:()=>te(null),"aria-label":"\u5173\u95ED\u5171\u7528\u8D44\u6599\u6838\u5BF9"},"\xD7")),n.createElement("p",{className:"df-muted"},"\u53EA\u66F4\u65B0\u52FE\u9009\u9879\u3002\u539F\u751F\u6210\u6587\u4EF6\u4FDD\u7559\uFF0C\u540E\u7EED\u751F\u6210\u524D\u9700\u91CD\u65B0\u6838\u5BF9\u3002"),dt&&n.createElement("p",{role:"alert",className:"df-alert error"},dt),n.createElement("div",{className:"df-compare"},a.fields.filter(i=>v.fields.some(d=>d.key===i.key&&d.value!==i.value)).map(i=>{let d=v.fields.find(l=>l.key===i.key);return n.createElement("label",{key:i.key},n.createElement("input",{type:"checkbox",checked:Qe.includes(i.key),onChange:l=>be(l.target.checked?[...Qe,i.key]:Qe.filter(O=>O!==i.key))}),n.createElement("div",null,n.createElement("b",null,i.label),n.createElement("div",{className:"df-compare-values"},n.createElement("p",null,n.createElement("small",null,"\u5F53\u524D\u8868\u5355"),d.value||"\u7A7A\u767D"),n.createElement("p",null,n.createElement("small",null,"\u9879\u76EE\u5E95\u7A3F"),i.value||"\u7A7A\u767D"))))}),!a.fields.some(i=>v.fields.some(d=>d.key===i.key&&d.value!==i.value))&&n.createElement("p",null,"\u672C\u8868\u4E0E\u9879\u76EE\u5E95\u7A3F\u4E2D\u7684\u5171\u7528\u8D44\u6599\u4E00\u81F4\u3002")),n.createElement("div",{className:"df-actions"},n.createElement("button",{disabled:!!Q,onClick:()=>te(null)},"\u53D6\u6D88"),n.createElement("button",{className:"df-primary",disabled:!!Q||!Qe.length,onClick:()=>ae("\u540C\u6B65\u5171\u7528\u8D44\u6599",async()=>{let i=await re();if(we==="adopt")Ee(await $e(`/projects/${a.id}/cases/${i.id}/sync`,Je({revision:a.revision,case_revision:i.revision,keys:Qe})));else{let d=Object.fromEntries(i.fields.filter(l=>Qe.includes(l.key)).map(l=>[l.key,l.value]));await $e(`/projects/${a.id}`,{...Je({revision:a.revision,name:d["project.name"]??a.name,code:d["project.code"]??a.code,owner:a.owner,values:d}),method:"PUT"})}await tt(),te(null),_e("\u6240\u9009\u8D44\u6599\u5DF2\u540C\u6B65\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u540E\u751F\u6210\u65B0\u7248\u6587\u4E66\u3002")})},we==="adopt"?"\u91C7\u7528\u6240\u9009\u9879\u76EE\u8D44\u6599":"\u4FDD\u5B58\u6240\u9009\u8D44\u6599\u5230\u5E95\u7A3F")))))}function Pn(){let a=De.host.useSelectedAgent?.();return n.createElement(ea,{key:a?.id||De.host.getSelectedAgentId?.()||"default",Editor:$n,services:{request:$e,json:Je,download:gt,time:_t,Field:Ka}})}De.registerRoutes("document-forms",[{path:"/apps/document-forms",component:Pn,label:"\u5916\u534F\u52A9\u624B",icon:"\u25A4"}]);})();
