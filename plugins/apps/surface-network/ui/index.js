(()=>{var Ju=window.QwenPaw.host.React,Um={select:"M4 2.5l11.5 8-5.7.8-2.7 5.9z",pan:"M6.5 10V5.7a1.1 1.1 0 0 1 2.2 0v3.6-5.7a1.1 1.1 0 0 1 2.2 0v5.7-4.7a1.1 1.1 0 0 1 2.2 0v5-3a1.1 1.1 0 0 1 2.2 0v5.6c0 3-2 5.2-5 5.2-2 0-3.5-.8-4.7-2.5l-3-4a1.2 1.2 0 0 1 1.7-1.6l2.2 2",connect:"M2 12.5h4v4H2zM14 3h4v4h-4zM6 14.5h3V5h5",add:"M3 3h10v10H3zM15 10v8M11 14h8",check:"M3 10l4 4 9-10",minus:"M4 10h12",plus:"M4 10h12M10 4v12",network:"M2 4h4v4H2zM2 12h4v4H2zM14 8h4v4h-4zM6 6h3l3 4h2M6 14h3l3-4",field:"M2 3.5h4v4H2zM2 12.5h4v4H2zM14 8h4v4h-4zM6 5.5h3l3 4.5h2M6 14.5h3l3-4.5",station:"M2 16.5h16M3 16V9l5-3v3l5-3v10M15 16l.6-13h2l.5 13M5.5 12h1M10 12h1",file:"M5 2.5h7l4 4v11H5zM12 2.5v4h4M7.5 11h6M7.5 14h4",folder:"M2.5 5h5l2 2H17.5v9h-15z",register:"M10 5C8 3.5 5 3.5 2.5 4.5v11c2.7-1 5.3-1 7.5.5 2.2-1.5 4.8-1.5 7.5-.5v-11C15 3.5 12 3.5 10 5zM10 5v11",upload:"M10 13V3M6 7l4-4 4 4M3 14v3h14v-3",download:"M10 3v9M6 8l4 4 4-4M3 14v3h14v-3",table:"M3 3h14v14H3zM3 8h14M8 8v9",adjustments:"M3 5h14M3 10h14M3 15h14M7 3v4M13 8v4M8 13v4",diagram:"M2.5 3.5h15v13h-15zM5 12l3-4 3 2 4-4",cube:"M10 2l7.5 4.3v7.5L10 18l-7.5-4.2V6.3zM2.8 6.5l7.2 4 7.2-4M10 10.5V18",expand:"M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5",collapse:"M7 3v4H3M17 7h-4V3M13 17v-4h4M3 13h4v4",properties:"M3 3h14v14H3zM11.5 3v14M5.5 7h3M5.5 10h3",search:"M13.5 8a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0zM12 12l5 5",time:"M17.5 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0zM10 5.5V10l3 1.5",arrow:"M5 15 15 5M7 5h8v8"};function Xe({name:i}){return Ju.createElement("svg",{className:"sn-icon",viewBox:"0 0 20 20",fill:"none",stroke:"currentColor",strokeWidth:"1.55",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},Ju.createElement("path",{d:Um[i]}))}var $u={},ac={},lc=34,Lr=10,cc=13;function ed(i){return new Function("d","return {"+i.map(function(e,t){return JSON.stringify(e)+": d["+t+'] || ""'}).join(",")+"}")}function km(i,e){var t=ed(i);return function(n,s){return e(t(n),s,i)}}function Qu(i){var e=Object.create(null),t=[];return i.forEach(function(n){for(var s in n)s in e||t.push(e[s]=s)}),t}function dn(i,e){var t=i+"",n=t.length;return n<e?new Array(e-n+1).join(0)+t:t}function Fm(i){return i<0?"-"+dn(-i,6):i>9999?"+"+dn(i,6):dn(i,4)}function Om(i){var e=i.getUTCHours(),t=i.getUTCMinutes(),n=i.getUTCSeconds(),s=i.getUTCMilliseconds();return isNaN(i)?"Invalid Date":Fm(i.getUTCFullYear(),4)+"-"+dn(i.getUTCMonth()+1,2)+"-"+dn(i.getUTCDate(),2)+(s?"T"+dn(e,2)+":"+dn(t,2)+":"+dn(n,2)+"."+dn(s,3)+"Z":n?"T"+dn(e,2)+":"+dn(t,2)+":"+dn(n,2)+"Z":t||e?"T"+dn(e,2)+":"+dn(t,2)+"Z":"")}function td(i){var e=new RegExp('["'+i+`
\r]`),t=i.charCodeAt(0);function n(d,h){var f,x,g=s(d,function(m,p){if(f)return f(m,p-1);x=m,f=h?km(m,h):ed(m)});return g.columns=x||[],g}function s(d,h){var f=[],x=d.length,g=0,m=0,p,w=x<=0,E=!1;d.charCodeAt(x-1)===Lr&&--x,d.charCodeAt(x-1)===cc&&--x;function b(){if(w)return ac;if(E)return E=!1,$u;var v,S=g,y;if(d.charCodeAt(S)===lc){for(;g++<x&&d.charCodeAt(g)!==lc||d.charCodeAt(++g)===lc;);return(v=g)>=x?w=!0:(y=d.charCodeAt(g++))===Lr?E=!0:y===cc&&(E=!0,d.charCodeAt(g)===Lr&&++g),d.slice(S+1,v-1).replace(/""/g,'"')}for(;g<x;){if((y=d.charCodeAt(v=g++))===Lr)E=!0;else if(y===cc)E=!0,d.charCodeAt(g)===Lr&&++g;else if(y!==t)continue;return d.slice(S,v)}return w=!0,d.slice(S,x)}for(;(p=b())!==ac;){for(var M=[];p!==$u&&p!==ac;)M.push(p),p=b();h&&(M=h(M,m++))==null||f.push(M)}return f}function r(d,h){return d.map(function(f){return h.map(function(x){return u(f[x])}).join(i)})}function o(d,h){return h==null&&(h=Qu(d)),[h.map(u).join(i)].concat(r(d,h)).join(`
`)}function a(d,h){return h==null&&(h=Qu(d)),r(d,h).join(`
`)}function l(d){return d.map(c).join(`
`)}function c(d){return d.map(u).join(i)}function u(d){return d==null?"":d instanceof Date?Om(d):e.test(d+="")?'"'+d.replace(/"/g,'""')+'"':d}return{parse:n,parseRows:s,format:o,formatBody:a,formatRows:l,formatRow:c,formatValue:u}}var hs=td(","),Bm=hs.parse,hc=hs.parseRows,zm=hs.format,Vm=hs.formatBody,uc=hs.formatRows,Hm=hs.formatRow,Gm=hs.formatValue;var $t={pressure:{name:"\u8282\u70B9\u7EDD\u538B",unit:"MPa(a)",field:"pressureMPa"},temperature:{name:"\u8282\u70B9\u6E29\u5EA6",unit:"\xB0C",field:"temperatureC"},flow:{name:"\u7BA1\u6BB5\u6D41\u91CF",unit:"\u4E07\u6807\u65B9/\u65E5",field:"flow10kSm3d"},differential:{name:"\u7BA1\u6BB5\u538B\u5DEE",unit:"MPa"}},dc=["\u4F4D\u53F7","\u5BF9\u8C61","\u6D4B\u91CF\u91CF","\u65F6\u95F4","\u5B9E\u6D4B\u503C","\u5355\u4F4D","\u8D28\u91CF","\u7528\u9014","\u6C14\u91CF\u6807\u51B5"],Wm=/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/;function pc(i,e){let t=e.pressureMPa[i.from],n=e.pressureMPa[i.to];return Number.isFinite(t)&&Number.isFinite(n)?t-n:null}var fc=i=>typeof i=="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(i)?Date.parse(i):NaN;function Nr(i){let e=i.sensors??[];if(!Array.isArray(e))throw Error("\u6D4B\u70B9\u6E05\u5355\u987B\u4E3A\u6570\u7EC4");let t=new Set(i.nodes.map(r=>r.id)),n=new Set(i.pipes.map(r=>r.id)),s=new Map;for(let r of e){if(!r||typeof r.tag!="string"||!Wm.test(r.tag)||s.has(r.tag)||r.tag in Object.prototype||!Object.hasOwn($t,r.kind))throw Error("\u6D4B\u70B9\u4F4D\u53F7\u6216\u6D4B\u91CF\u91CF\u6709\u8BEF");if(!(r.kind==="flow"||r.kind==="differential"?n:t).has(r.target))throw Error(r.tag+" \u7684\u7ED1\u5B9A\u5BF9\u8C61\u6709\u8BEF");if(r.role!==void 0&&!["\u6821\u6838","\u8FB9\u754C"].includes(r.role))throw Error(r.tag+" \u7684\u7528\u9014\u6709\u8BEF");for(let[o,a]of[[r.diagram,2],[r.enuM,3]])if(o!==void 0&&!(Array.isArray(o)&&o.length===a&&o.every(Number.isFinite)))throw Error(r.tag+" \u7684\u6D4B\u70B9\u5750\u6807\u6709\u8BEF");s.set(r.tag,r)}for(let r of i.cases){if(r.time!==void 0&&!Number.isFinite(fc(r.time)))throw Error("\u5DE5\u51B5\u65F6\u95F4\u987B\u91C7\u7528\u5E26\u65F6\u533A\u7684 ISO \u65F6\u95F4");if(r.observations!==void 0&&(!r.time||!r.observations||typeof r.observations!="object"||Array.isArray(r.observations)))throw Error("\u5B9E\u6D4B\u8BB0\u5F55\u5FC5\u987B\u5173\u8054\u5E26\u65F6\u95F4\u7684\u5DE5\u51B5");for(let[o,a]of Object.entries(r.observations??{})){if(!s.has(o)||!a||!["\u6709\u6548","\u53EF\u7591","\u65E0\u6548"].includes(a.quality)||!Number.isFinite(a.value)||a.source!==void 0&&typeof a.source!="string")throw Error("\u5B9E\u6D4B\u503C\u6216\u8D28\u91CF\u7801\u6709\u8BEF\uFF1A"+o);if(s.get(o).kind==="pressure"&&a.value<=0)throw Error(o+" \u7684\u7EDD\u538B\u987B\u4E3A\u6B63\u6570")}if(r.temperatureC!==void 0&&(!r.temperatureC||typeof r.temperatureC!="object"||Array.isArray(r.temperatureC)||Object.entries(r.temperatureC).some(([o,a])=>!t.has(o)||!Number.isFinite(a))))throw Error("\u6A21\u578B\u8282\u70B9\u6E29\u5EA6\u6709\u8BEF")}}function Dr(i,e,t){let n=e.observations?.[t.tag],s=t.kind==="differential"?i.pipes.find(a=>a.id===t.target):null,r=s?pc(s,e):e[$t[t.kind].field]?.[t.target],o=n?Number.isFinite(r)?n.quality!=="\u6709\u6548"?n.quality:t.role==="\u8FB9\u754C"?"\u8FB9\u754C\u91CF":"\u53EF\u6BD4":"\u7F3A\u6A21\u578B\u503C":"\u7F3A\u5B9E\u6D4B";return{predicted:r,measured:n,status:o,delta:o==="\u53EF\u6BD4"?r-n.value:null}}function mc(i,e=!1){let t=[e?[...dc,"\u6A21\u578B\u503C","\u504F\u5DEE\uFF08\u6A21\u578B\u2212\u5B9E\u6D4B\uFF09","\u72B6\u6001","\u5B9E\u6D4B\u6765\u6E90"]:dc];for(let n of i.cases)for(let s of i.sensors??[]){let r=$t[s.kind],o=Dr(i,n,s),a=[s.tag,s.target,r.name,n.time??"",e?o.measured?.value??"":"",r.unit,o.measured?.quality??"\u6709\u6548",s.role??"\u6821\u6838",s.kind==="flow"?i.standard:""];t.push(e?[...a,o.predicted??"",o.delta===null?"":Number(o.delta.toPrecision(12)),o.status,o.measured?.source??""]:a)}if(t.length===1&&!e&&i.nodes.length){let n=i.cases[0];t.push(["PT-001",i.nodes[0].id,$t.pressure.name,n.time??"","","MPa(a)","\u6709\u6548","\u6821\u6838",""])}return"\uFEFF"+uc(t)}function nd(i,e,t="\u5BFC\u5165 CSV"){let[n,...s]=hc(e.replace(/^\uFEFF/,"")),r=dc.map(h=>n?.indexOf(h)??-1);if(r.includes(-1))throw Error("\u8868\u5934\u4E0D\u5B8C\u6574\uFF0C\u8BF7\u4F7F\u7528\u6D4B\u70B9\u6A21\u677F");let o=i.cases.map(h=>({...h,observations:{...h.observations}})),a=new Map;for(let h of o){if(!h.time)continue;let f=fc(h.time);if(a.has(f))throw Error("\u591A\u4E2A\u5DE5\u51B5\u5171\u7528\u540C\u4E00\u65F6\u95F4\uFF0C\u8BF7\u5206\u5F00\u5BFC\u5165\u6A21\u578B");a.set(f,h)}if(!a.size)throw Error("\u8BF7\u5148\u5728\u6A21\u578B cases[].time \u586B\u5199\u5E26\u65F6\u533A\u7684\u5DE5\u51B5\u65F6\u95F4");let l=new Map((i.sensors??[]).map(h=>[h.tag,h])),c=new Set,u=0;for(let[h,f]of s.entries()){if(f.every(V=>!V.trim()))continue;let[x,g,m,p,w,E,b,M,v]=r.map(V=>(f[V]??"").trim()),S=V=>{throw Error("\u7B2C "+(h+2)+" \u884C\uFF1A"+V)},y=Object.keys($t).find(V=>$t[V].name===m);(!y||$t[y].unit!==E)&&S("\u6D4B\u91CF\u91CF\u548C\u5355\u4F4D\u4E0D\u5339\u914D"),y==="flow"&&v!==i.standard&&S("\u6C14\u91CF\u6807\u51B5\u4E0E\u6A21\u578B\u4E0D\u7B26");let T=fc(p),R=a.get(T);R||S("\u627E\u4E0D\u5230\u540C\u4E00\u65F6\u523B\u7684\u6A21\u578B\u5DE5\u51B5");let P=T+"|"+x;c.has(P)&&S("\u540C\u4E00\u65F6\u523B\u7684\u4F4D\u53F7\u91CD\u590D"),c.add(P);let I={tag:x,target:g,kind:y,role:M||"\u6821\u6838"},N=l.get(x);N&&(N.target!==g||N.kind!==y||(N.role??"\u6821\u6838")!==I.role)&&S("\u4F4D\u53F7\u5DF2\u6709\u4E0D\u540C\u7ED1\u5B9A\u6216\u7528\u9014"),l.set(x,N??I),w&&((!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(w)||!Number.isFinite(Number(w)))&&S("\u5B9E\u6D4B\u503C\u4E0D\u662F\u6709\u9650\u6570\u5B57"),R.observations[x]={value:Number(w),quality:b||"\u6709\u6548",source:t}),u++}if(!u)throw Error("\u6587\u4EF6\u6CA1\u6709\u6D4B\u70B9\u8BB0\u5F55");for(let h of o)Object.keys(h.observations).length||delete h.observations;let d={...i,sensors:[...l.values()],cases:o};return Nr(d),d}function Bo(i,e,t,n){let s=["2026-01-15T08:00:00+08:00","2026-07-15T08:00:00+08:00"];return{sensors:i.map(([r,o,a,l="\u6821\u6838"])=>({tag:r,target:o,kind:a,role:l})),cases:n.map((r,o)=>({...r,time:s[o],temperatureC:t[o],observations:Object.fromEntries(i.map(([a],l)=>[a,{value:e[o][l],quality:"\u6709\u6548",source:"\u5408\u6210\u793A\u4F8B"}]))}))}}var bn=window.QwenPaw.host.React,Xm={\u538B\u529B\u8868:"pressure",\u538B\u529B\u53D8\u9001\u5668:"pressure",\u6E29\u5EA6\u8BA1:"temperature",\u6E29\u5EA6\u53D8\u9001\u5668:"temperature",\u5DEE\u538B\u53D8\u9001\u5668:"differential",\u6D41\u91CF\u8BA1:"flow",\u6D41\u91CF\u53D8\u9001\u5668:"flow"};function id({fields:i,source:e,model:t,apply:n}){let s=Xm[i.TYPE??i.\u7C7B\u578B],r=(i.TYPE??i.\u7C7B\u578B)==="\u7AD9\u5185\u7BA1\u7EBF",o=/^DN\s*(\d+(?:\.\d+)?)$/i.exec((i.\u7BA1\u5F84??"").trim()),[a,l]=bn.useState(""),[c,u]=bn.useState(""),[d,h]=bn.useState(i.\u4F4D\u53F7??"");if(!s&&!(r&&o&&Number(o[1])>0))return null;let f=r||s==="flow"||s==="differential"?t.pipes:t.nodes;function x(){if(a)try{if(r)n({...t,pipes:t.pipes.map(g=>g.id===a?{...g,dn:Number(o[1]),ezwalker:e}:g)});else{let g=(t.sensors??[]).find(w=>w.tag===d);if(g&&(g.target!==a||g.kind!==s))throw Error("\u8BE5\u4F4D\u53F7\u5DF2\u7ED1\u5B9A\u5230\u5176\u4ED6\u4F4D\u7F6E\u6216\u6D4B\u91CF\u91CF");let m={...g,tag:d,target:a,kind:s,role:g?.role??"\u6821\u6838",ezwalker:e},p={...t,sensors:[...(t.sensors??[]).filter(w=>w.tag!==d),m]};Nr(p),n(p)}u("\u5DF2\u5E94\u7528\u5230 "+a+"\uFF0C\u53EF\u4ECE\u7BA1\u7F51\u56FE\u9875\u5BFC\u51FA\u6A21\u578B\u4FDD\u5B58\u3002")}catch(g){u(g.message)}}return bn.createElement("details",null,bn.createElement("summary",null,r?"\u5F15\u7528\u6E90\u7BA1\u5F84":"\u7ED1\u5B9A\u5230\u6D4B\u70B9\u5BF9\u6BD4"),bn.createElement("p",null,"\u76EE\u6807\u7BA1\u7F51\u3000",t.name,"\u3000",r?"DN "+o[1]:$t[s].name),bn.createElement("div",{className:"sn-ez-controls"},!r&&bn.createElement("input",{"aria-label":"\u62DF\u5408\u6D4B\u70B9\u4F4D\u53F7",value:d,onChange:g=>h(g.target.value)}),bn.createElement("select",{"aria-label":"\u76EE\u6807\u7BA1\u7F51\u5BF9\u8C61",value:a,onChange:g=>l(g.target.value)},bn.createElement("option",{value:""},"\u9009\u62E9\u5BF9\u5E94\u5BF9\u8C61"),f.map(g=>bn.createElement("option",{key:g.id,value:g.id},g.id,"\u3000",g.name??g.from+" \u2192 "+g.to))),bn.createElement("button",{disabled:!a,onClick:x},r?"\u91C7\u7528\u7BA1\u5F84":"\u767B\u8BB0\u6D4B\u70B9")),c&&bn.createElement("p",{role:"status"},c))}var Zn={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Kn={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},Xd=0,rh=1,qd=2;var bo=1,Yd=2,gr=3,qn=0,hn=1,gn=2,fi=0,xs=1,oh=2,ah=3,lh=4,jd=5;var Ki=100,Zd=101,Kd=102,Jd=103,$d=104,Qd=200,ef=201,tf=202,nf=203,fa=204,pa=205,sf=206,rf=207,of=208,af=209,lf=210,cf=211,hf=212,uf=213,df=214,ma=0,ga=1,xa=2,vs=3,va=4,_a=5,ya=6,ba=7,ch=0,ff=1,pf=2,Jn=0,hh=1,uh=2,dh=3,fh=4,ph=5,mh=6,gh=7,Xc="attached",mf="detached",xh=300,ns=301,Is=302,ja=303,Za=304,Mo=306,Ji=1e3,Dn=1001,sr=1002,Ft=1003,Ka=1004;var Rs=1005;var Ot=1006,xr=1007;var $n=1008;var xn=1009,vh=1010,_h=1011,vr=1012,Ja=1013,Qn=1014,En=1015,pi=1016,$a=1017,Qa=1018,_r=1020,yh=35902,bh=35899,Mh=1021,Sh=1022,An=1023,ri=1026,is=1027,yr=1028,el=1029,ss=1030,tl=1031;var nl=1033,So=33776,wo=33777,To=33778,Eo=33779,il=35840,sl=35841,rl=35842,ol=35843,al=36196,ll=37492,cl=37496,hl=37488,ul=37489,Ao=37490,dl=37491,fl=37808,pl=37809,ml=37810,gl=37811,xl=37812,vl=37813,_l=37814,yl=37815,bl=37816,Ml=37817,Sl=37818,wl=37819,Tl=37820,El=37821,Al=36492,Cl=36494,Pl=36495,Il=36283,Rl=36284,Co=36285,Ll=36286;var _s=2300,ys=2301,da=2302,qc=2303,Yc=2400,jc=2401,Zc=2402,gf=2500;var wh=0,Po=1,br=2,xf=3200;var Nl=0,vf=1,ei="",Wt="srgb",an="srgb-linear",Yr="linear",yt="srgb";var ms=7680;var Kc=519,_f=512,yf=513,bf=514,Dl=515,Mf=516,Sf=517,Ul=518,wf=519,Ma=35044;var Th="300 es",Wn=2e3,rr=2001;function qm(i){for(let e=i.length-1;e>=0;--e)if(i[e]>=65535)return!0;return!1}function Ym(i){return ArrayBuffer.isView(i)&&!(i instanceof DataView)}function or(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function Tf(){let i=or("canvas");return i.style.display="block",i}var sd={},ar=null;function jr(...i){let e="THREE."+i.shift();ar?ar("log",e,...i):console.log(e,...i)}function Ef(i){let e=i[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=i[1];t&&t.isStackTrace?i[0]+=" "+t.getLocation():i[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return i}function Ye(...i){i=Ef(i);let e="THREE."+i.shift();if(ar)ar("warn",e,...i);else{let t=i[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...i)}}function it(...i){i=Ef(i);let e="THREE."+i.shift();if(ar)ar("error",e,...i);else{let t=i[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...i)}}function gs(...i){let e=i.join(" ");e in sd||(sd[e]=!0,Ye(...i))}function Af(i,e,t){return new Promise(function(n,s){function r(){switch(i.clientWaitSync(e,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:s();break;case i.TIMEOUT_EXPIRED:setTimeout(r,t);break;default:n()}}setTimeout(r,t)})}var Cf={[ma]:ga,[xa]:ya,[va]:ba,[vs]:_a,[ga]:ma,[ya]:xa,[ba]:va,[_a]:vs},Yn=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){let n=this._listeners;return n===void 0?!1:n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){let n=this._listeners;if(n===void 0)return;let s=n[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let n=t[e.type];if(n!==void 0){e.target=this;let s=n.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},Qt=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],rd=1234567,Gr=Math.PI/180,bs=180/Math.PI;function Xn(){let i=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(Qt[i&255]+Qt[i>>8&255]+Qt[i>>16&255]+Qt[i>>24&255]+"-"+Qt[e&255]+Qt[e>>8&255]+"-"+Qt[e>>16&15|64]+Qt[e>>24&255]+"-"+Qt[t&63|128]+Qt[t>>8&255]+"-"+Qt[t>>16&255]+Qt[t>>24&255]+Qt[n&255]+Qt[n>>8&255]+Qt[n>>16&255]+Qt[n>>24&255]).toLowerCase()}function ht(i,e,t){return Math.max(e,Math.min(t,i))}function Eh(i,e){return(i%e+e)%e}function jm(i,e,t,n,s){return n+(i-e)*(s-n)/(t-e)}function Zm(i,e,t){return i!==e?(t-i)/(e-i):0}function Wr(i,e,t){return(1-t)*i+t*e}function Km(i,e,t,n){return Wr(i,e,1-Math.exp(-t*n))}function Jm(i,e=1){return e-Math.abs(Eh(i,e*2)-e)}function $m(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*(3-2*i))}function Qm(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*i*(i*(i*6-15)+10))}function e0(i,e){return i+Math.floor(Math.random()*(e-i+1))}function t0(i,e){return i+Math.random()*(e-i)}function n0(i){return i*(.5-Math.random())}function i0(i){i!==void 0&&(rd=i);let e=rd+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function s0(i){return i*Gr}function r0(i){return i*bs}function o0(i){return(i&i-1)===0&&i!==0}function a0(i){return Math.pow(2,Math.ceil(Math.log(i)/Math.LN2))}function l0(i){return Math.pow(2,Math.floor(Math.log(i)/Math.LN2))}function c0(i,e,t,n,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+n)/2),u=o((e+n)/2),d=r((e-n)/2),h=o((e-n)/2),f=r((n-e)/2),x=o((n-e)/2);switch(s){case"XYX":i.set(a*u,l*d,l*h,a*c);break;case"YZY":i.set(l*h,a*u,l*d,a*c);break;case"ZXZ":i.set(l*d,l*h,a*u,a*c);break;case"XZX":i.set(a*u,l*x,l*f,a*c);break;case"YXY":i.set(l*f,a*u,l*x,a*c);break;case"ZYZ":i.set(l*x,l*f,a*u,a*c);break;default:Ye("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Gn(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return i/4294967295;case Uint16Array:return i/65535;case Uint8Array:return i/255;case Int32Array:return Math.max(i/2147483647,-1);case Int16Array:return Math.max(i/32767,-1);case Int8Array:return Math.max(i/127,-1);default:throw new Error("THREE.MathUtils: Invalid component type.")}}function bt(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return Math.round(i*4294967295);case Uint16Array:return Math.round(i*65535);case Uint8Array:return Math.round(i*255);case Int32Array:return Math.round(i*2147483647);case Int16Array:return Math.round(i*32767);case Int8Array:return Math.round(i*127);default:throw new Error("THREE.MathUtils: Invalid component type.")}}var Ls={DEG2RAD:Gr,RAD2DEG:bs,generateUUID:Xn,clamp:ht,euclideanModulo:Eh,mapLinear:jm,inverseLerp:Zm,lerp:Wr,damp:Km,pingpong:Jm,smoothstep:$m,smootherstep:Qm,randInt:e0,randFloat:t0,randFloatSpread:n0,seededRandom:i0,degToRad:s0,radToDeg:r0,isPowerOfTwo:o0,ceilPowerOfTwo:a0,floorPowerOfTwo:l0,setQuaternionFromProperEuler:c0,normalize:bt,denormalize:Gn},Le=class i{static{i.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,n=this.y,s=e.elements;return this.x=s[0]*t+s[3]*n+s[6],this.y=s[1]*t+s[4]*n+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=ht(this.x,e.x,t.x),this.y=ht(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=ht(this.x,e,t),this.y=ht(this.y,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(ht(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(ht(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let n=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*n-o*s+e.x,this.y=r*s+o*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},tn=class{constructor(e=0,t=0,n=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=s}static slerpFlat(e,t,n,s,r,o,a){let l=n[s+0],c=n[s+1],u=n[s+2],d=n[s+3],h=r[o+0],f=r[o+1],x=r[o+2],g=r[o+3];if(d!==g||l!==h||c!==f||u!==x){let m=l*h+c*f+u*x+d*g;m<0&&(h=-h,f=-f,x=-x,g=-g,m=-m);let p=1-a;if(m<.9995){let w=Math.acos(m),E=Math.sin(w);p=Math.sin(p*w)/E,a=Math.sin(a*w)/E,l=l*p+h*a,c=c*p+f*a,u=u*p+x*a,d=d*p+g*a}else{l=l*p+h*a,c=c*p+f*a,u=u*p+x*a,d=d*p+g*a;let w=1/Math.sqrt(l*l+c*c+u*u+d*d);l*=w,c*=w,u*=w,d*=w}}e[t]=l,e[t+1]=c,e[t+2]=u,e[t+3]=d}static multiplyQuaternionsFlat(e,t,n,s,r,o){let a=n[s],l=n[s+1],c=n[s+2],u=n[s+3],d=r[o],h=r[o+1],f=r[o+2],x=r[o+3];return e[t]=a*x+u*d+l*f-c*h,e[t+1]=l*x+u*h+c*d-a*f,e[t+2]=c*x+u*f+a*h-l*d,e[t+3]=u*x-a*d-l*h-c*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,s){return this._x=e,this._y=t,this._z=n,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let n=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(n/2),u=a(s/2),d=a(r/2),h=l(n/2),f=l(s/2),x=l(r/2);switch(o){case"XYZ":this._x=h*u*d+c*f*x,this._y=c*f*d-h*u*x,this._z=c*u*x+h*f*d,this._w=c*u*d-h*f*x;break;case"YXZ":this._x=h*u*d+c*f*x,this._y=c*f*d-h*u*x,this._z=c*u*x-h*f*d,this._w=c*u*d+h*f*x;break;case"ZXY":this._x=h*u*d-c*f*x,this._y=c*f*d+h*u*x,this._z=c*u*x+h*f*d,this._w=c*u*d-h*f*x;break;case"ZYX":this._x=h*u*d-c*f*x,this._y=c*f*d+h*u*x,this._z=c*u*x-h*f*d,this._w=c*u*d+h*f*x;break;case"YZX":this._x=h*u*d+c*f*x,this._y=c*f*d+h*u*x,this._z=c*u*x-h*f*d,this._w=c*u*d-h*f*x;break;case"XZY":this._x=h*u*d-c*f*x,this._y=c*f*d-h*u*x,this._z=c*u*x+h*f*d,this._w=c*u*d+h*f*x;break;default:Ye("Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let n=t/2,s=Math.sin(n);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,n=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],u=t[6],d=t[10],h=n+a+d;if(h>0){let f=.5/Math.sqrt(h+1);this._w=.25/f,this._x=(u-l)*f,this._y=(r-c)*f,this._z=(o-s)*f}else if(n>a&&n>d){let f=2*Math.sqrt(1+n-a-d);this._w=(u-l)/f,this._x=.25*f,this._y=(s+o)/f,this._z=(r+c)/f}else if(a>d){let f=2*Math.sqrt(1+a-n-d);this._w=(r-c)/f,this._x=(s+o)/f,this._y=.25*f,this._z=(l+u)/f}else{let f=2*Math.sqrt(1+d-n-a);this._w=(o-s)/f,this._x=(r+c)/f,this._y=(l+u)/f,this._z=.25*f}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(ht(this.dot(e),-1,1)))}rotateTowards(e,t){let n=this.angleTo(e);if(n===0)return this;let s=Math.min(1,t/n);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let n=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,u=t._w;return this._x=n*u+o*a+s*c-r*l,this._y=s*u+o*l+r*a-n*c,this._z=r*u+o*c+n*l-s*a,this._w=o*u-n*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){let n=e._x,s=e._y,r=e._z,o=e._w,a=this.dot(e);a<0&&(n=-n,s=-s,r=-r,o=-o,a=-a);let l=1-t;if(a<.9995){let c=Math.acos(a),u=Math.sin(c);l=Math.sin(l*c)/u,t=Math.sin(t*c)/u,this._x=this._x*l+n*t,this._y=this._y*l+s*t,this._z=this._z*l+r*t,this._w=this._w*l+o*t,this._onChangeCallback()}else this._x=this._x*l+n*t,this._y=this._y*l+s*t,this._z=this._z*l+r*t,this._w=this._w*l+o*t,this.normalize();return this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),s=Math.sqrt(1-n),r=Math.sqrt(n);return this.set(s*Math.sin(e),s*Math.cos(e),r*Math.sin(t),r*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},L=class i{static{i.prototype.isVector3=!0}constructor(e=0,t=0,n=0){this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(od.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(od.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,n=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6]*s,this.y=r[1]*t+r[4]*n+r[7]*s,this.z=r[2]*t+r[5]*n+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,n=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*n+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*n+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*n+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*n+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,n=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*n),u=2*(a*t-r*s),d=2*(r*n-o*t);return this.x=t+l*c+o*d-a*u,this.y=n+l*u+a*c-r*d,this.z=s+l*d+r*u-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,n=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*n+r[8]*s,this.y=r[1]*t+r[5]*n+r[9]*s,this.z=r[2]*t+r[6]*n+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=ht(this.x,e.x,t.x),this.y=ht(this.y,e.y,t.y),this.z=ht(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=ht(this.x,e,t),this.y=ht(this.y,e,t),this.z=ht(this.z,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(ht(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let n=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-n*l,this.z=n*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return gc.copy(this).projectOnVector(e),this.sub(gc)}reflect(e){return this.sub(gc.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(ht(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y,s=this.z-e.z;return t*t+n*n+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){let s=Math.sin(t)*e;return this.x=s*Math.sin(n),this.y=Math.cos(t)*e,this.z=s*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},gc=new L,od=new tn,ot=class i{static{i.prototype.isMatrix3=!0}constructor(e,t,n,s,r,o,a,l,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,s,r,o,a,l,c)}set(e,t,n,s,r,o,a,l,c){let u=this.elements;return u[0]=e,u[1]=s,u[2]=a,u[3]=t,u[4]=r,u[5]=l,u[6]=n,u[7]=o,u[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,s=t.elements,r=this.elements,o=n[0],a=n[3],l=n[6],c=n[1],u=n[4],d=n[7],h=n[2],f=n[5],x=n[8],g=s[0],m=s[3],p=s[6],w=s[1],E=s[4],b=s[7],M=s[2],v=s[5],S=s[8];return r[0]=o*g+a*w+l*M,r[3]=o*m+a*E+l*v,r[6]=o*p+a*b+l*S,r[1]=c*g+u*w+d*M,r[4]=c*m+u*E+d*v,r[7]=c*p+u*b+d*S,r[2]=h*g+f*w+x*M,r[5]=h*m+f*E+x*v,r[8]=h*p+f*b+x*S,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],u=e[8];return t*o*u-t*a*c-n*r*u+n*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],u=e[8],d=u*o-a*c,h=a*l-u*r,f=c*r-o*l,x=t*d+n*h+s*f;if(x===0)return this.set(0,0,0,0,0,0,0,0,0);let g=1/x;return e[0]=d*g,e[1]=(s*c-u*n)*g,e[2]=(a*n-s*o)*g,e[3]=h*g,e[4]=(u*t-s*l)*g,e[5]=(s*r-a*t)*g,e[6]=f*g,e[7]=(n*l-c*t)*g,e[8]=(o*t-n*r)*g,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(n*l,n*c,-n*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return gs("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(xc.makeScale(e,t)),this}rotate(e){return gs("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(xc.makeRotation(-e)),this}translate(e,t){return gs("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(xc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,n=e.elements;for(let s=0;s<9;s++)if(t[s]!==n[s])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}},xc=new ot,ad=new ot().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),ld=new ot().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function h0(){let i={enabled:!0,workingColorSpace:an,spaces:{},convert:function(s,r,o){return this.enabled===!1||r===o||!r||!o||(this.spaces[r].transfer===yt&&(s.r=Ai(s.r),s.g=Ai(s.g),s.b=Ai(s.b)),this.spaces[r].primaries!==this.spaces[o].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===yt&&(s.r=ir(s.r),s.g=ir(s.g),s.b=ir(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===ei?Yr:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,o){return s.copy(this.spaces[r].toXYZ).multiply(this.spaces[o].fromXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace},fromWorkingColorSpace:function(s,r){return gs("ColorManagement: .fromWorkingColorSpace() has been renamed to .workingToColorSpace()."),i.workingToColorSpace(s,r)},toWorkingColorSpace:function(s,r){return gs("ColorManagement: .toWorkingColorSpace() has been renamed to .colorSpaceToWorking()."),i.colorSpaceToWorking(s,r)}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[an]:{primaries:e,whitePoint:n,transfer:Yr,toXYZ:ad,fromXYZ:ld,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:Wt},outputColorSpaceConfig:{drawingBufferColorSpace:Wt}},[Wt]:{primaries:e,whitePoint:n,transfer:yt,toXYZ:ad,fromXYZ:ld,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:Wt}}}),i}var ft=h0();function Ai(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function ir(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}var Gs,Sa=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{Gs===void 0&&(Gs=or("canvas")),Gs.width=e.width,Gs.height=e.height;let s=Gs.getContext("2d");e instanceof ImageData?s.putImageData(e,0,0):s.drawImage(e,0,0,e.width,e.height),n=Gs}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=or("canvas");t.width=e.width,t.height=e.height;let n=t.getContext("2d");n.drawImage(e,0,0,e.width,e.height);let s=n.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=Ai(r[o]/255)*255;return n.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let n=0;n<t.length;n++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[n]=Math.floor(Ai(t[n]/255)*255):t[n]=Ai(t[n]);return{data:t,width:e.width,height:e.height}}else return Ye("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},u0=0,lr=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:u0++}),this.uuid=Xn(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width,t.height,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let n={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(vc(s[o].image)):r.push(vc(s[o]))}else r=vc(s);n.url=r}return t||(e.images[this.uuid]=n),n}};function vc(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?Sa.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(Ye("Texture: Unable to serialize Texture."),{})}var d0=0,_c=new L,Zt=class i extends Yn{constructor(e=i.DEFAULT_IMAGE,t=i.DEFAULT_MAPPING,n=Dn,s=Dn,r=Ot,o=$n,a=An,l=xn,c=i.DEFAULT_ANISOTROPY,u=ei){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:d0++}),this.uuid=Xn(),this.name="",this.source=new lr(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=n,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new Le(0,0),this.repeat=new Le(1,1),this.center=new Le(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ot,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.normalized=!1}get width(){return this.source.getSize(_c).x}get height(){return this.source.getSize(_c).y}get depth(){return this.source.getSize(_c).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let n=e[t];if(n===void 0){Ye(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){Ye(`Texture.setValues(): property '${t}' does not exist.`);continue}s&&n&&s.isVector2&&n.isVector2||s&&n&&s.isVector3&&n.isVector3||s&&n&&s.isMatrix3&&n.isMatrix3?s.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==xh)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Ji:e.x=e.x-Math.floor(e.x);break;case Dn:e.x=e.x<0?0:1;break;case sr:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Ji:e.y=e.y-Math.floor(e.y);break;case Dn:e.y=e.y<0?0:1;break;case sr:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};Zt.DEFAULT_IMAGE=null;Zt.DEFAULT_MAPPING=xh;Zt.DEFAULT_ANISOTROPY=1;var Mt=class i{static{i.prototype.isVector4=!0}constructor(e=0,t=0,n=0,s=1){this.x=e,this.y=t,this.z=n,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,s){return this.x=e,this.y=t,this.z=n,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,n=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*n+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*n+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*n+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*n+o[11]*s+o[15]*r,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,n,s,r,l=e.elements,c=l[0],u=l[4],d=l[8],h=l[1],f=l[5],x=l[9],g=l[2],m=l[6],p=l[10];if(Math.abs(u-h)<.01&&Math.abs(d-g)<.01&&Math.abs(x-m)<.01){if(Math.abs(u+h)<.1&&Math.abs(d+g)<.1&&Math.abs(x+m)<.1&&Math.abs(c+f+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let E=(c+1)/2,b=(f+1)/2,M=(p+1)/2,v=(u+h)/4,S=(d+g)/4,y=(x+m)/4;return E>b&&E>M?E<.01?(n=0,s=.707106781,r=.707106781):(n=Math.sqrt(E),s=v/n,r=S/n):b>M?b<.01?(n=.707106781,s=0,r=.707106781):(s=Math.sqrt(b),n=v/s,r=y/s):M<.01?(n=.707106781,s=.707106781,r=0):(r=Math.sqrt(M),n=S/r,s=y/r),this.set(n,s,r,t),this}let w=Math.sqrt((m-x)*(m-x)+(d-g)*(d-g)+(h-u)*(h-u));return Math.abs(w)<.001&&(w=1),this.x=(m-x)/w,this.y=(d-g)/w,this.z=(h-u)/w,this.w=Math.acos((c+f+p-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=ht(this.x,e.x,t.x),this.y=ht(this.y,e.y,t.y),this.z=ht(this.z,e.z,t.z),this.w=ht(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=ht(this.x,e,t),this.y=ht(this.y,e,t),this.z=ht(this.z,e,t),this.w=ht(this.w,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(ht(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},wa=class extends Yn{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Ot,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new Mt(0,0,e,t),this.scissorTest=!1,this.viewport=new Mt(0,0,e,t),this.textures=[];let s={width:e,height:t,depth:n.depth},r=new Zt(s),o=n.count;for(let a=0;a<o;a++)this.textures[a]=r.clone(),this.textures[a].isRenderTargetTexture=!0,this.textures[a].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:Ot,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&(this._depthTexture.renderTarget=null),e!==null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=e,this.textures[s].image.height=t,this.textures[s].image.depth=n,this.textures[s].isData3DTexture!==!0&&(this.textures[s].isArrayTexture=this.textures[s].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let s=Object.assign({},e.textures[t].image);this.textures[t].source=new lr(s)}return this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},ln=class extends wa{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}},Zr=class extends Zt{constructor(e=null,t=1,n=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:n,depth:s},this.magFilter=Ft,this.minFilter=Ft,this.wrapR=Dn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var Ta=class extends Zt{constructor(e=null,t=1,n=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:n,depth:s},this.magFilter=Ft,this.minFilter=Ft,this.wrapR=Dn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var rt=class i{static{i.prototype.isMatrix4=!0}constructor(e,t,n,s,r,o,a,l,c,u,d,h,f,x,g,m){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,s,r,o,a,l,c,u,d,h,f,x,g,m)}set(e,t,n,s,r,o,a,l,c,u,d,h,f,x,g,m){let p=this.elements;return p[0]=e,p[4]=t,p[8]=n,p[12]=s,p[1]=r,p[5]=o,p[9]=a,p[13]=l,p[2]=c,p[6]=u,p[10]=d,p[14]=h,p[3]=f,p[7]=x,p[11]=g,p[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new i().fromArray(this.elements)}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){let t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),n.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,n=e.elements,s=1/Ws.setFromMatrixColumn(e,0).length(),r=1/Ws.setFromMatrixColumn(e,1).length(),o=1/Ws.setFromMatrixColumn(e,2).length();return t[0]=n[0]*s,t[1]=n[1]*s,t[2]=n[2]*s,t[3]=0,t[4]=n[4]*r,t[5]=n[5]*r,t[6]=n[6]*r,t[7]=0,t[8]=n[8]*o,t[9]=n[9]*o,t[10]=n[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,n=e.x,s=e.y,r=e.z,o=Math.cos(n),a=Math.sin(n),l=Math.cos(s),c=Math.sin(s),u=Math.cos(r),d=Math.sin(r);if(e.order==="XYZ"){let h=o*u,f=o*d,x=a*u,g=a*d;t[0]=l*u,t[4]=-l*d,t[8]=c,t[1]=f+x*c,t[5]=h-g*c,t[9]=-a*l,t[2]=g-h*c,t[6]=x+f*c,t[10]=o*l}else if(e.order==="YXZ"){let h=l*u,f=l*d,x=c*u,g=c*d;t[0]=h+g*a,t[4]=x*a-f,t[8]=o*c,t[1]=o*d,t[5]=o*u,t[9]=-a,t[2]=f*a-x,t[6]=g+h*a,t[10]=o*l}else if(e.order==="ZXY"){let h=l*u,f=l*d,x=c*u,g=c*d;t[0]=h-g*a,t[4]=-o*d,t[8]=x+f*a,t[1]=f+x*a,t[5]=o*u,t[9]=g-h*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let h=o*u,f=o*d,x=a*u,g=a*d;t[0]=l*u,t[4]=x*c-f,t[8]=h*c+g,t[1]=l*d,t[5]=g*c+h,t[9]=f*c-x,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let h=o*l,f=o*c,x=a*l,g=a*c;t[0]=l*u,t[4]=g-h*d,t[8]=x*d+f,t[1]=d,t[5]=o*u,t[9]=-a*u,t[2]=-c*u,t[6]=f*d+x,t[10]=h-g*d}else if(e.order==="XZY"){let h=o*l,f=o*c,x=a*l,g=a*c;t[0]=l*u,t[4]=-d,t[8]=c*u,t[1]=h*d+g,t[5]=o*u,t[9]=f*d-x,t[2]=x*d-f,t[6]=a*u,t[10]=g*d+h}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(f0,e,p0)}lookAt(e,t,n){let s=this.elements;return Mn.subVectors(e,t),Mn.lengthSq()===0&&(Mn.z=1),Mn.normalize(),Gi.crossVectors(n,Mn),Gi.lengthSq()===0&&(Math.abs(n.z)===1?Mn.x+=1e-4:Mn.z+=1e-4,Mn.normalize(),Gi.crossVectors(n,Mn)),Gi.normalize(),zo.crossVectors(Mn,Gi),s[0]=Gi.x,s[4]=zo.x,s[8]=Mn.x,s[1]=Gi.y,s[5]=zo.y,s[9]=Mn.y,s[2]=Gi.z,s[6]=zo.z,s[10]=Mn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,s=t.elements,r=this.elements,o=n[0],a=n[4],l=n[8],c=n[12],u=n[1],d=n[5],h=n[9],f=n[13],x=n[2],g=n[6],m=n[10],p=n[14],w=n[3],E=n[7],b=n[11],M=n[15],v=s[0],S=s[4],y=s[8],T=s[12],R=s[1],P=s[5],I=s[9],N=s[13],V=s[2],B=s[6],j=s[10],G=s[14],te=s[3],D=s[7],se=s[11],re=s[15];return r[0]=o*v+a*R+l*V+c*te,r[4]=o*S+a*P+l*B+c*D,r[8]=o*y+a*I+l*j+c*se,r[12]=o*T+a*N+l*G+c*re,r[1]=u*v+d*R+h*V+f*te,r[5]=u*S+d*P+h*B+f*D,r[9]=u*y+d*I+h*j+f*se,r[13]=u*T+d*N+h*G+f*re,r[2]=x*v+g*R+m*V+p*te,r[6]=x*S+g*P+m*B+p*D,r[10]=x*y+g*I+m*j+p*se,r[14]=x*T+g*N+m*G+p*re,r[3]=w*v+E*R+b*V+M*te,r[7]=w*S+E*P+b*B+M*D,r[11]=w*y+E*I+b*j+M*se,r[15]=w*T+E*N+b*G+M*re,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],u=e[2],d=e[6],h=e[10],f=e[14],x=e[3],g=e[7],m=e[11],p=e[15],w=l*f-c*h,E=a*f-c*d,b=a*h-l*d,M=o*f-c*u,v=o*h-l*u,S=o*d-a*u;return t*(g*w-m*E+p*b)-n*(x*w-m*M+p*v)+s*(x*E-g*M+p*S)-r*(x*b-g*v+m*S)}determinantAffine(){let e=this.elements,t=e[0],n=e[4],s=e[8],r=e[1],o=e[5],a=e[9],l=e[2],c=e[6],u=e[10];return t*(o*u-a*c)-n*(r*u-a*l)+s*(r*c-o*l)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=n),this}invert(){let e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],u=e[8],d=e[9],h=e[10],f=e[11],x=e[12],g=e[13],m=e[14],p=e[15],w=t*a-n*o,E=t*l-s*o,b=t*c-r*o,M=n*l-s*a,v=n*c-r*a,S=s*c-r*l,y=u*g-d*x,T=u*m-h*x,R=u*p-f*x,P=d*m-h*g,I=d*p-f*g,N=h*p-f*m,V=w*N-E*I+b*P+M*R-v*T+S*y;if(V===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let B=1/V;return e[0]=(a*N-l*I+c*P)*B,e[1]=(s*I-n*N-r*P)*B,e[2]=(g*S-m*v+p*M)*B,e[3]=(h*v-d*S-f*M)*B,e[4]=(l*R-o*N-c*T)*B,e[5]=(t*N-s*R+r*T)*B,e[6]=(m*b-x*S-p*E)*B,e[7]=(u*S-h*b+f*E)*B,e[8]=(o*I-a*R+c*y)*B,e[9]=(n*R-t*I-r*y)*B,e[10]=(x*v-g*b+p*w)*B,e[11]=(d*b-u*v-f*w)*B,e[12]=(a*T-o*P-l*y)*B,e[13]=(t*P-n*T+s*y)*B,e[14]=(g*E-x*M-m*w)*B,e[15]=(u*M-d*E+h*w)*B,this}scale(e){let t=this.elements,n=e.x,s=e.y,r=e.z;return t[0]*=n,t[4]*=s,t[8]*=r,t[1]*=n,t[5]*=s,t[9]*=r,t[2]*=n,t[6]*=s,t[10]*=r,t[3]*=n,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,s))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let n=Math.cos(t),s=Math.sin(t),r=1-n,o=e.x,a=e.y,l=e.z,c=r*o,u=r*a;return this.set(c*o+n,c*a-s*l,c*l+s*a,0,c*a+s*l,u*a+n,u*l-s*o,0,c*l-s*a,u*l+s*o,r*l*l+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,s,r,o){return this.set(1,n,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,n){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,u=o+o,d=a+a,h=r*c,f=r*u,x=r*d,g=o*u,m=o*d,p=a*d,w=l*c,E=l*u,b=l*d,M=n.x,v=n.y,S=n.z;return s[0]=(1-(g+p))*M,s[1]=(f+b)*M,s[2]=(x-E)*M,s[3]=0,s[4]=(f-b)*v,s[5]=(1-(h+p))*v,s[6]=(m+w)*v,s[7]=0,s[8]=(x+E)*S,s[9]=(m-w)*S,s[10]=(1-(h+g))*S,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,n){let s=this.elements;e.x=s[12],e.y=s[13],e.z=s[14];let r=this.determinantAffine();if(r===0)return n.set(1,1,1),t.identity(),this;let o=Ws.set(s[0],s[1],s[2]).length(),a=Ws.set(s[4],s[5],s[6]).length(),l=Ws.set(s[8],s[9],s[10]).length();r<0&&(o=-o),zn.copy(this);let c=1/o,u=1/a,d=1/l;return zn.elements[0]*=c,zn.elements[1]*=c,zn.elements[2]*=c,zn.elements[4]*=u,zn.elements[5]*=u,zn.elements[6]*=u,zn.elements[8]*=d,zn.elements[9]*=d,zn.elements[10]*=d,t.setFromRotationMatrix(zn),n.x=o,n.y=a,n.z=l,this}makePerspective(e,t,n,s,r,o,a=Wn,l=!1){let c=this.elements,u=2*r/(t-e),d=2*r/(n-s),h=(t+e)/(t-e),f=(n+s)/(n-s),x,g;if(l)x=r/(o-r),g=o*r/(o-r);else if(a===Wn)x=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===rr)x=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return c[0]=u,c[4]=0,c[8]=h,c[12]=0,c[1]=0,c[5]=d,c[9]=f,c[13]=0,c[2]=0,c[6]=0,c[10]=x,c[14]=g,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,n,s,r,o,a=Wn,l=!1){let c=this.elements,u=2/(t-e),d=2/(n-s),h=-(t+e)/(t-e),f=-(n+s)/(n-s),x,g;if(l)x=1/(o-r),g=o/(o-r);else if(a===Wn)x=-2/(o-r),g=-(o+r)/(o-r);else if(a===rr)x=-1/(o-r),g=-r/(o-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return c[0]=u,c[4]=0,c[8]=0,c[12]=h,c[1]=0,c[5]=d,c[9]=0,c[13]=f,c[2]=0,c[6]=0,c[10]=x,c[14]=g,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,n=e.elements;for(let s=0;s<16;s++)if(t[s]!==n[s])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}},Ws=new L,zn=new rt,f0=new L(0,0,0),p0=new L(1,1,1),Gi=new L,zo=new L,Mn=new L,cd=new rt,hd=new tn,Ci=class i{constructor(e=0,t=0,n=0,s=i.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=n,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,s=this._order){return this._x=e,this._y=t,this._z=n,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],u=s[9],d=s[2],h=s[6],f=s[10];switch(t){case"XYZ":this._y=Math.asin(ht(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-u,f),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(h,c),this._z=0);break;case"YXZ":this._x=Math.asin(-ht(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(a,f),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-d,r),this._z=0);break;case"ZXY":this._x=Math.asin(ht(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(-d,f),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-ht(d,-1,1)),Math.abs(d)<.9999999?(this._x=Math.atan2(h,f),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(ht(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-u,c),this._y=Math.atan2(-d,r)):(this._x=0,this._y=Math.atan2(a,f));break;case"XZY":this._z=Math.asin(-ht(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(h,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-u,f),this._y=0);break;default:Ye("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return cd.makeRotationFromQuaternion(e),this.setFromRotationMatrix(cd,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return hd.setFromEuler(this),this.setFromQuaternion(hd,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Ci.DEFAULT_ORDER="XYZ";var cr=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},m0=0,ud=new L,Xs=new tn,bi=new rt,Vo=new L,Ur=new L,g0=new L,x0=new tn,dd=new L(1,0,0),fd=new L(0,1,0),pd=new L(0,0,1),md={type:"added"},v0={type:"removed"},qs={type:"childadded",child:null},yc={type:"childremoved",child:null},It=class i extends Yn{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:m0++}),this.uuid=Xn(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=i.DEFAULT_UP.clone();let e=new L,t=new Ci,n=new tn,s=new L(1,1,1);function r(){n.setFromEuler(t,!1)}function o(){t.setFromQuaternion(n,void 0,!1)}t._onChange(r),n._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new rt},normalMatrix:{value:new ot}}),this.matrix=new rt,this.matrixWorld=new rt,this.matrixAutoUpdate=i.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=i.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new cr,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Xs.setFromAxisAngle(e,t),this.quaternion.multiply(Xs),this}rotateOnWorldAxis(e,t){return Xs.setFromAxisAngle(e,t),this.quaternion.premultiply(Xs),this}rotateX(e){return this.rotateOnAxis(dd,e)}rotateY(e){return this.rotateOnAxis(fd,e)}rotateZ(e){return this.rotateOnAxis(pd,e)}translateOnAxis(e,t){return ud.copy(e).applyQuaternion(this.quaternion),this.position.add(ud.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(dd,e)}translateY(e){return this.translateOnAxis(fd,e)}translateZ(e){return this.translateOnAxis(pd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(bi.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?Vo.copy(e):Vo.set(e,t,n);let s=this.parent;this.updateWorldMatrix(!0,!1),Ur.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?bi.lookAt(Ur,Vo,this.up):bi.lookAt(Vo,Ur,this.up),this.quaternion.setFromRotationMatrix(bi),s&&(bi.extractRotation(s.matrixWorld),Xs.setFromRotationMatrix(bi),this.quaternion.premultiply(Xs.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(it("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(md),qs.child=e,this.dispatchEvent(qs),qs.child=null):it("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(v0),yc.child=e,this.dispatchEvent(yc),yc.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),bi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),bi.multiply(e.parent.matrixWorld)),e.applyMatrix4(bi),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(md),qs.child=e,this.dispatchEvent(qs),qs.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,s=this.children.length;n<s;n++){let o=this.children[n].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Ur,e,g0),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Ur,x0,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,n=e.y,s=e.z,r=this.matrix.elements;r[12]+=t-r[0]*t-r[4]*n-r[8]*s,r[13]+=n-r[1]*t-r[5]*n-r[9]*s,r[14]+=s-r[2]*t-r[6]*n-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t,n=!1){let s=this.parent;if(e===!0&&s!==null&&s.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),t===!0){let r=this.children;for(let o=0,a=r.length;o<a;o++)r[o].updateWorldMatrix(!1,!0,n)}}toJSON(e){let t=e===void 0||typeof e=="string",n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),this.static!==!1&&(s.static=this.static),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null&&(s.pivot=this.pivot.toArray()),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.morphTargetDictionary!==void 0&&(s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(s.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(a=>({...a,boundingBox:a.boundingBox?a.boundingBox.toJSON():void 0,boundingSphere:a.boundingSphere?a.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(a=>({...a})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(e),s.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,u=l.length;c<u;c++){let d=l[c];r(e.shapes,d)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),u=o(e.images),d=o(e.shapes),h=o(e.skeletons),f=o(e.animations),x=o(e.nodes);a.length>0&&(n.geometries=a),l.length>0&&(n.materials=l),c.length>0&&(n.textures=c),u.length>0&&(n.images=u),d.length>0&&(n.shapes=d),h.length>0&&(n.skeletons=h),f.length>0&&(n.animations=f),x.length>0&&(n.nodes=x)}return n.object=s,n;function o(a){let l=[];for(let c in a){let u=a[c];delete u.metadata,l.push(u)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let n=0;n<e.children.length;n++){let s=e.children[n];this.add(s.clone())}return this}};It.DEFAULT_UP=new L(0,1,0);It.DEFAULT_MATRIX_AUTO_UPDATE=!0;It.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var Kt=class extends It{constructor(){super(),this.isGroup=!0,this.type="Group"}},_0={type:"move"},hr=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Kt,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Kt,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new L,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new L),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Kt,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new L,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new L,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let g of e.hand.values()){let m=t.getJointPose(g,n),p=this._getHandJoint(c,g);m!==null&&(p.matrix.fromArray(m.transform.matrix),p.matrix.decompose(p.position,p.rotation,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=m.radius),p.visible=m!==null}let u=c.joints["index-finger-tip"],d=c.joints["thumb-tip"],h=u.position.distanceTo(d.position),f=.02,x=.005;c.inputState.pinching&&h>f+x?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&h<=f-x&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,n),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1,l.eventsEnabled&&l.dispatchEvent({type:"gripUpdated",data:e,target:this})));a!==null&&(s=t.getPose(e.targetRaySpace,n),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(_0)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let n=new Kt;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}},Pf={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Wi={h:0,s:0,l:0},Ho={h:0,s:0,l:0};function bc(i,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?i+(e-i)*6*t:t<1/2?e:t<2/3?i+(e-i)*6*(2/3-t):i}var tt=class{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Wt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,ft.colorSpaceToWorking(this,t),this}setRGB(e,t,n,s=ft.workingColorSpace){return this.r=e,this.g=t,this.b=n,ft.colorSpaceToWorking(this,s),this}setHSL(e,t,n,s=ft.workingColorSpace){if(e=Eh(e,1),t=ht(t,0,1),n=ht(n,0,1),t===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+t):n+t-n*t,o=2*n-r;this.r=bc(o,r,e+1/3),this.g=bc(o,r,e),this.b=bc(o,r,e-1/3)}return ft.colorSpaceToWorking(this,s),this}setStyle(e,t=Wt){function n(r){r!==void 0&&parseFloat(r)<1&&Ye("Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:Ye("Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);Ye("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Wt){let n=Pf[e.toLowerCase()];return n!==void 0?this.setHex(n,t):Ye("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Ai(e.r),this.g=Ai(e.g),this.b=Ai(e.b),this}copyLinearToSRGB(e){return this.r=ir(e.r),this.g=ir(e.g),this.b=ir(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Wt){return ft.workingToColorSpace(en.copy(this),e),Math.round(ht(en.r*255,0,255))*65536+Math.round(ht(en.g*255,0,255))*256+Math.round(ht(en.b*255,0,255))}getHexString(e=Wt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=ft.workingColorSpace){ft.workingToColorSpace(en.copy(this),t);let n=en.r,s=en.g,r=en.b,o=Math.max(n,s,r),a=Math.min(n,s,r),l,c,u=(a+o)/2;if(a===o)l=0,c=0;else{let d=o-a;switch(c=u<=.5?d/(o+a):d/(2-o-a),o){case n:l=(s-r)/d+(s<r?6:0);break;case s:l=(r-n)/d+2;break;case r:l=(n-s)/d+4;break}l/=6}return e.h=l,e.s=c,e.l=u,e}getRGB(e,t=ft.workingColorSpace){return ft.workingToColorSpace(en.copy(this),t),e.r=en.r,e.g=en.g,e.b=en.b,e}getStyle(e=Wt){ft.workingToColorSpace(en.copy(this),e);let t=en.r,n=en.g,s=en.b;return e!==Wt?`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(s*255)})`}offsetHSL(e,t,n){return this.getHSL(Wi),this.setHSL(Wi.h+e,Wi.s+t,Wi.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(Wi),e.getHSL(Ho);let n=Wr(Wi.h,Ho.h,t),s=Wr(Wi.s,Ho.s,t),r=Wr(Wi.l,Ho.l,t);return this.setHSL(n,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,n=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*n+r[6]*s,this.g=r[1]*t+r[4]*n+r[7]*s,this.b=r[2]*t+r[5]*n+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},en=new tt;tt.NAMES=Pf;var Un=class extends It{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Ci,this.environmentIntensity=1,this.environmentRotation=new Ci,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(t.object.environmentIntensity=this.environmentIntensity),t.object.environmentRotation=this.environmentRotation.toArray(),t}},Vn=new L,Mi=new L,Mc=new L,Si=new L,Ys=new L,js=new L,gd=new L,Sc=new L,wc=new L,Tc=new L,Ec=new Mt,Ac=new Mt,Cc=new Mt,Zi=class i{constructor(e=new L,t=new L,n=new L){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,s){s.subVectors(n,t),Vn.subVectors(e,t),s.cross(Vn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,n,s,r){Vn.subVectors(s,t),Mi.subVectors(n,t),Mc.subVectors(e,t);let o=Vn.dot(Vn),a=Vn.dot(Mi),l=Vn.dot(Mc),c=Mi.dot(Mi),u=Mi.dot(Mc),d=o*c-a*a;if(d===0)return r.set(0,0,0),null;let h=1/d,f=(c*l-a*u)*h,x=(o*u-a*l)*h;return r.set(1-f-x,x,f)}static containsPoint(e,t,n,s){return this.getBarycoord(e,t,n,s,Si)===null?!1:Si.x>=0&&Si.y>=0&&Si.x+Si.y<=1}static getInterpolation(e,t,n,s,r,o,a,l){return this.getBarycoord(e,t,n,s,Si)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,Si.x),l.addScaledVector(o,Si.y),l.addScaledVector(a,Si.z),l)}static getInterpolatedAttribute(e,t,n,s,r,o){return Ec.setScalar(0),Ac.setScalar(0),Cc.setScalar(0),Ec.fromBufferAttribute(e,t),Ac.fromBufferAttribute(e,n),Cc.fromBufferAttribute(e,s),o.setScalar(0),o.addScaledVector(Ec,r.x),o.addScaledVector(Ac,r.y),o.addScaledVector(Cc,r.z),o}static isFrontFacing(e,t,n,s){return Vn.subVectors(n,t),Mi.subVectors(e,t),Vn.cross(Mi).dot(s)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,s){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,n,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Vn.subVectors(this.c,this.b),Mi.subVectors(this.a,this.b),Vn.cross(Mi).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return i.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return i.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,n,s,r){return i.getInterpolation(e,this.a,this.b,this.c,t,n,s,r)}containsPoint(e){return i.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return i.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let n=this.a,s=this.b,r=this.c,o,a;Ys.subVectors(s,n),js.subVectors(r,n),Sc.subVectors(e,n);let l=Ys.dot(Sc),c=js.dot(Sc);if(l<=0&&c<=0)return t.copy(n);wc.subVectors(e,s);let u=Ys.dot(wc),d=js.dot(wc);if(u>=0&&d<=u)return t.copy(s);let h=l*d-u*c;if(h<=0&&l>=0&&u<=0)return o=l/(l-u),t.copy(n).addScaledVector(Ys,o);Tc.subVectors(e,r);let f=Ys.dot(Tc),x=js.dot(Tc);if(x>=0&&f<=x)return t.copy(r);let g=f*c-l*x;if(g<=0&&c>=0&&x<=0)return a=c/(c-x),t.copy(n).addScaledVector(js,a);let m=u*x-f*d;if(m<=0&&d-u>=0&&f-x>=0)return gd.subVectors(r,s),a=(d-u)/(d-u+(f-x)),t.copy(s).addScaledVector(gd,a);let p=1/(m+g+h);return o=g*p,a=h*p,t.copy(n).addScaledVector(Ys,o).addScaledVector(js,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Rt=class{constructor(e=new L(1/0,1/0,1/0),t=new L(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(Hn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(Hn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=Hn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let n=e.geometry;if(n!==void 0){let r=n.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,Hn):Hn.fromBufferAttribute(r,o),Hn.applyMatrix4(e.matrixWorld),this.expandByPoint(Hn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Go.copy(e.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),Go.copy(n.boundingBox)),Go.applyMatrix4(e.matrixWorld),this.union(Go)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,Hn),Hn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(kr),Wo.subVectors(this.max,kr),Zs.subVectors(e.a,kr),Ks.subVectors(e.b,kr),Js.subVectors(e.c,kr),Xi.subVectors(Ks,Zs),qi.subVectors(Js,Ks),us.subVectors(Zs,Js);let t=[0,-Xi.z,Xi.y,0,-qi.z,qi.y,0,-us.z,us.y,Xi.z,0,-Xi.x,qi.z,0,-qi.x,us.z,0,-us.x,-Xi.y,Xi.x,0,-qi.y,qi.x,0,-us.y,us.x,0];return!Pc(t,Zs,Ks,Js,Wo)||(t=[1,0,0,0,1,0,0,0,1],!Pc(t,Zs,Ks,Js,Wo))?!1:(Xo.crossVectors(Xi,qi),t=[Xo.x,Xo.y,Xo.z],Pc(t,Zs,Ks,Js,Wo))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Hn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Hn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(wi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),wi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),wi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),wi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),wi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),wi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),wi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),wi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(wi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},wi=[new L,new L,new L,new L,new L,new L,new L,new L],Hn=new L,Go=new Rt,Zs=new L,Ks=new L,Js=new L,Xi=new L,qi=new L,us=new L,kr=new L,Wo=new L,Xo=new L,ds=new L;function Pc(i,e,t,n,s){for(let r=0,o=i.length-3;r<=o;r+=3){ds.fromArray(i,r);let a=s.x*Math.abs(ds.x)+s.y*Math.abs(ds.y)+s.z*Math.abs(ds.z),l=e.dot(ds),c=t.dot(ds),u=n.dot(ds);if(Math.max(-Math.max(l,c,u),Math.min(l,c,u))>a)return!1}return!0}var Vt=new L,qo=new Le,y0=0,Ht=class extends Yn{constructor(e,t,n=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:y0++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=n,this.usage=Ma,this.updateRanges=[],this.gpuType=En,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[n+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)qo.fromBufferAttribute(this,t),qo.applyMatrix3(e),this.setXY(t,qo.x,qo.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)Vt.fromBufferAttribute(this,t),Vt.applyMatrix3(e),this.setXYZ(t,Vt.x,Vt.y,Vt.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)Vt.fromBufferAttribute(this,t),Vt.applyMatrix4(e),this.setXYZ(t,Vt.x,Vt.y,Vt.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)Vt.fromBufferAttribute(this,t),Vt.applyNormalMatrix(e),this.setXYZ(t,Vt.x,Vt.y,Vt.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)Vt.fromBufferAttribute(this,t),Vt.transformDirection(e),this.setXYZ(t,Vt.x,Vt.y,Vt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=Gn(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=bt(n,this.array)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=Gn(t,this.array)),t}setX(e,t){return this.normalized&&(t=bt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=Gn(t,this.array)),t}setY(e,t){return this.normalized&&(t=bt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=Gn(t,this.array)),t}setZ(e,t){return this.normalized&&(t=bt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=Gn(t,this.array)),t}setW(e,t){return this.normalized&&(t=bt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=bt(t,this.array),n=bt(n,this.array)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,s){return e*=this.itemSize,this.normalized&&(t=bt(t,this.array),n=bt(n,this.array),s=bt(s,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=s,this}setXYZW(e,t,n,s,r){return e*=this.itemSize,this.normalized&&(t=bt(t,this.array),n=bt(n,this.array),s=bt(s,this.array),r=bt(r,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==Ma&&(e.usage=this.usage),e}dispose(){this.dispatchEvent({type:"dispose"})}};var Ms=class extends Ht{constructor(e,t,n){super(new Uint16Array(e),t,n)}};var Kr=class extends Ht{constructor(e,t,n){super(new Uint32Array(e),t,n)}};var _t=class extends Ht{constructor(e,t,n){super(new Float32Array(e),t,n)}},b0=new Rt,Fr=new L,Ic=new L,nn=class{constructor(e=new L,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let n=this.center;t!==void 0?n.copy(t):b0.setFromPoints(e).getCenter(n);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,n.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Fr.subVectors(e,this.center);let t=Fr.lengthSq();if(t>this.radius*this.radius){let n=Math.sqrt(t),s=(n-this.radius)*.5;this.center.addScaledVector(Fr,s/n),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Ic.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Fr.copy(e.center).add(Ic)),this.expandByPoint(Fr.copy(e.center).sub(Ic))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},M0=0,Ln=new rt,Rc=new It,$s=new L,Sn=new Rt,Or=new Rt,jt=new L,Lt=class i extends Yn{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:M0++}),this.uuid=Xn(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(qm(e)?Kr:Ms)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let r=new ot().getNormalMatrix(e);n.applyNormalMatrix(r),n.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return Ln.makeRotationFromQuaternion(e),this.applyMatrix4(Ln),this}rotateX(e){return Ln.makeRotationX(e),this.applyMatrix4(Ln),this}rotateY(e){return Ln.makeRotationY(e),this.applyMatrix4(Ln),this}rotateZ(e){return Ln.makeRotationZ(e),this.applyMatrix4(Ln),this}translate(e,t,n){return Ln.makeTranslation(e,t,n),this.applyMatrix4(Ln),this}scale(e,t,n){return Ln.makeScale(e,t,n),this.applyMatrix4(Ln),this}lookAt(e){return Rc.lookAt(e),Rc.updateMatrix(),this.applyMatrix4(Rc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter($s).negate(),this.translate($s.x,$s.y,$s.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let n=[];for(let s=0,r=e.length;s<r;s++){let o=e[s];n.push(o.x,o.y,o.z||0)}this.setAttribute("position",new _t(n,3))}else{let n=Math.min(e.length,t.count);for(let s=0;s<n;s++){let r=e[s];t.setXYZ(s,r.x,r.y,r.z||0)}e.length>t.count&&Ye("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Rt);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){it("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new L(-1/0,-1/0,-1/0),new L(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let n=0,s=t.length;n<s;n++){let r=t[n];Sn.setFromBufferAttribute(r),this.morphTargetsRelative?(jt.addVectors(this.boundingBox.min,Sn.min),this.boundingBox.expandByPoint(jt),jt.addVectors(this.boundingBox.max,Sn.max),this.boundingBox.expandByPoint(jt)):(this.boundingBox.expandByPoint(Sn.min),this.boundingBox.expandByPoint(Sn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&it('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new nn);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){it("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new L,1/0);return}if(e){let n=this.boundingSphere.center;if(Sn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];Or.setFromBufferAttribute(a),this.morphTargetsRelative?(jt.addVectors(Sn.min,Or.min),Sn.expandByPoint(jt),jt.addVectors(Sn.max,Or.max),Sn.expandByPoint(jt)):(Sn.expandByPoint(Or.min),Sn.expandByPoint(Or.max))}Sn.getCenter(n);let s=0;for(let r=0,o=e.count;r<o;r++)jt.fromBufferAttribute(e,r),s=Math.max(s,n.distanceToSquared(jt));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,u=a.count;c<u;c++)jt.fromBufferAttribute(a,c),l&&($s.fromBufferAttribute(e,c),jt.add($s)),s=Math.max(s,n.distanceToSquared(jt))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&it('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){it("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let n=t.position,s=t.normal,r=t.uv,o=this.getAttribute("tangent");(o===void 0||o.count!==n.count)&&(o=new Ht(new Float32Array(4*n.count),4),this.setAttribute("tangent",o));let a=[],l=[];for(let y=0;y<n.count;y++)a[y]=new L,l[y]=new L;let c=new L,u=new L,d=new L,h=new Le,f=new Le,x=new Le,g=new L,m=new L;function p(y,T,R){c.fromBufferAttribute(n,y),u.fromBufferAttribute(n,T),d.fromBufferAttribute(n,R),h.fromBufferAttribute(r,y),f.fromBufferAttribute(r,T),x.fromBufferAttribute(r,R),u.sub(c),d.sub(c),f.sub(h),x.sub(h);let P=1/(f.x*x.y-x.x*f.y);isFinite(P)&&(g.copy(u).multiplyScalar(x.y).addScaledVector(d,-f.y).multiplyScalar(P),m.copy(d).multiplyScalar(f.x).addScaledVector(u,-x.x).multiplyScalar(P),a[y].add(g),a[T].add(g),a[R].add(g),l[y].add(m),l[T].add(m),l[R].add(m))}let w=this.groups;w.length===0&&(w=[{start:0,count:e.count}]);for(let y=0,T=w.length;y<T;++y){let R=w[y],P=R.start,I=R.count;for(let N=P,V=P+I;N<V;N+=3)p(e.getX(N+0),e.getX(N+1),e.getX(N+2))}let E=new L,b=new L,M=new L,v=new L;function S(y){M.fromBufferAttribute(s,y),v.copy(M);let T=a[y];E.copy(T),E.sub(M.multiplyScalar(M.dot(T))).normalize(),b.crossVectors(v,T);let P=b.dot(l[y])<0?-1:1;o.setXYZW(y,E.x,E.y,E.z,P)}for(let y=0,T=w.length;y<T;++y){let R=w[y],P=R.start,I=R.count;for(let N=P,V=P+I;N<V;N+=3)S(e.getX(N+0)),S(e.getX(N+1)),S(e.getX(N+2))}this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let n=this.getAttribute("normal");if(n===void 0||n.count!==t.count)n=new Ht(new Float32Array(t.count*3),3),this.setAttribute("normal",n);else for(let h=0,f=n.count;h<f;h++)n.setXYZ(h,0,0,0);let s=new L,r=new L,o=new L,a=new L,l=new L,c=new L,u=new L,d=new L;if(e)for(let h=0,f=e.count;h<f;h+=3){let x=e.getX(h+0),g=e.getX(h+1),m=e.getX(h+2);s.fromBufferAttribute(t,x),r.fromBufferAttribute(t,g),o.fromBufferAttribute(t,m),u.subVectors(o,r),d.subVectors(s,r),u.cross(d),a.fromBufferAttribute(n,x),l.fromBufferAttribute(n,g),c.fromBufferAttribute(n,m),a.add(u),l.add(u),c.add(u),n.setXYZ(x,a.x,a.y,a.z),n.setXYZ(g,l.x,l.y,l.z),n.setXYZ(m,c.x,c.y,c.z)}else for(let h=0,f=t.count;h<f;h+=3)s.fromBufferAttribute(t,h+0),r.fromBufferAttribute(t,h+1),o.fromBufferAttribute(t,h+2),u.subVectors(o,r),d.subVectors(s,r),u.cross(d),n.setXYZ(h+0,u.x,u.y,u.z),n.setXYZ(h+1,u.x,u.y,u.z),n.setXYZ(h+2,u.x,u.y,u.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)jt.fromBufferAttribute(e,t),jt.normalize(),e.setXYZ(t,jt.x,jt.y,jt.z)}toNonIndexed(){function e(a,l){let c=a.array,u=a.itemSize,d=a.normalized,h=new c.constructor(l.length*u),f=0,x=0;for(let g=0,m=l.length;g<m;g++){a.isInterleavedBufferAttribute?f=l[g]*a.data.stride+a.offset:f=l[g]*u;for(let p=0;p<u;p++)h[x++]=c[f++]}return new Ht(h,u,d)}if(this.index===null)return Ye("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new i,n=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,n);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let u=0,d=c.length;u<d;u++){let h=c[u],f=e(h,n);l.push(f)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let n=this.attributes;for(let l in n){let c=n[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],u=[];for(let d=0,h=c.length;d<h;d++){let f=c[d];u.push(f.toJSON(e.data))}u.length>0&&(s[l]=u,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere=a.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let n=e.index;n!==null&&this.setIndex(n.clone());let s=e.attributes;for(let c in s){let u=s[c];this.setAttribute(c,u.clone(t))}let r=e.morphAttributes;for(let c in r){let u=[],d=r[c];for(let h=0,f=d.length;h<f;h++)u.push(d[h].clone(t));this.morphAttributes[c]=u}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,u=o.length;c<u;c++){let d=o[c];this.addGroup(d.start,d.count,d.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}},Pi=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Ma,this.updateRanges=[],this.version=0,this.uuid=Xn()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,n){e*=this.stride,n*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[n+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Xn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),n=new this.constructor(t,this.stride);return n.setUsage(this.usage),n}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Xn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},on=new L,oi=class i{constructor(e,t,n,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=n,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,n=this.data.count;t<n;t++)on.fromBufferAttribute(this,t),on.applyMatrix4(e),this.setXYZ(t,on.x,on.y,on.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)on.fromBufferAttribute(this,t),on.applyNormalMatrix(e),this.setXYZ(t,on.x,on.y,on.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)on.fromBufferAttribute(this,t),on.transformDirection(e),this.setXYZ(t,on.x,on.y,on.z);return this}getComponent(e,t){let n=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(n=Gn(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=bt(n,this.array)),this.data.array[e*this.data.stride+this.offset+t]=n,this}setX(e,t){return this.normalized&&(t=bt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=bt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=bt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=bt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=Gn(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=Gn(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=Gn(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=Gn(t,this.array)),t}setXY(e,t,n){return e=e*this.data.stride+this.offset,this.normalized&&(t=bt(t,this.array),n=bt(n,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this}setXYZ(e,t,n,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=bt(t,this.array),n=bt(n,this.array),s=bt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=s,this}setXYZW(e,t,n,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=bt(t,this.array),n=bt(n,this.array),s=bt(s,this.array),r=bt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){jr("InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new Ht(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new i(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){jr("InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},S0=0,fn=class extends Yn{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:S0++}),this.uuid=Xn(),this.name="",this.type="Material",this.blending=xs,this.side=qn,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=fa,this.blendDst=pa,this.blendEquation=Ki,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new tt(0,0,0),this.blendAlpha=0,this.depthFunc=vs,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Kc,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ms,this.stencilZFail=ms,this.stencilZPass=ms,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let n=e[t];if(n===void 0){Ye(`Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){Ye(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(n):s&&s.isVector2&&n&&n.isVector2||s&&s.isEuler&&n&&n.isEuler||s&&s.isVector3&&n&&n.isVector3?s.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,this.name!==""&&(n.name=this.name),this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(n.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.shadowSide!==null&&(n.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),this.blending!==xs&&(n.blending=this.blending),this.side!==qn&&(n.side=this.side),this.vertexColors===!0&&(n.vertexColors=!0),this.opacity<1&&(n.opacity=this.opacity),this.transparent===!0&&(n.transparent=!0),this.blendSrc!==fa&&(n.blendSrc=this.blendSrc),this.blendDst!==pa&&(n.blendDst=this.blendDst),this.blendEquation!==Ki&&(n.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(n.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(n.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(n.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(n.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(n.blendAlpha=this.blendAlpha),this.depthFunc!==vs&&(n.depthFunc=this.depthFunc),this.depthTest===!1&&(n.depthTest=this.depthTest),this.depthWrite===!1&&(n.depthWrite=this.depthWrite),this.colorWrite===!1&&(n.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(n.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Kc&&(n.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(n.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(n.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==ms&&(n.stencilFail=this.stencilFail),this.stencilZFail!==ms&&(n.stencilZFail=this.stencilZFail),this.stencilZPass!==ms&&(n.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(n.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(n.rotation=this.rotation),this.polygonOffset===!0&&(n.polygonOffset=!0),this.polygonOffsetFactor!==0&&(n.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(n.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(n.linewidth=this.linewidth),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.dithering===!0&&(n.dithering=!0),this.alphaTest>0&&(n.alphaTest=this.alphaTest),this.alphaHash===!0&&(n.alphaHash=!0),this.alphaToCoverage===!0&&(n.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(n.premultipliedAlpha=!0),this.forceSinglePass===!0&&(n.forceSinglePass=!0),this.allowOverride===!1&&(n.allowOverride=!1),this.wireframe===!0&&(n.wireframe=!0),this.wireframeLinewidth>1&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(n.flatShading=!0),this.visible===!1&&(n.visible=!1),this.toneMapped===!1&&(n.toneMapped=!1),this.fog===!1&&(n.fog=!1),Object.keys(this.userData).length>0&&(n.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(n.textures=r),o.length>0&&(n.images=o)}return n}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new tt().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessRange=e.iridescenceThicknessRange),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let n=e.normalScale;Array.isArray(n)===!1&&(n=[n,n]),this.normalScale=new Le().fromArray(n)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new Le().fromArray(e.clearcoatNormalScale)),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,n=null;if(t!==null){let s=t.length;n=new Array(s);for(let r=0;r!==s;++r)n[r]=t[r].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var Ti=new L,Lc=new L,Yo=new L,Yi=new L,Nc=new L,jo=new L,Dc=new L,ai=class{constructor(e=new L,t=new L(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Ti)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Ti.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Ti.copy(this.origin).addScaledVector(this.direction,t),Ti.distanceToSquared(e))}distanceSqToSegment(e,t,n,s){Lc.copy(e).add(t).multiplyScalar(.5),Yo.copy(t).sub(e).normalize(),Yi.copy(this.origin).sub(Lc);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Yo),a=Yi.dot(this.direction),l=-Yi.dot(Yo),c=Yi.lengthSq(),u=Math.abs(1-o*o),d,h,f,x;if(u>0)if(d=o*l-a,h=o*a-l,x=r*u,d>=0)if(h>=-x)if(h<=x){let g=1/u;d*=g,h*=g,f=d*(d+o*h+2*a)+h*(o*d+h+2*l)+c}else h=r,d=Math.max(0,-(o*h+a)),f=-d*d+h*(h+2*l)+c;else h=-r,d=Math.max(0,-(o*h+a)),f=-d*d+h*(h+2*l)+c;else h<=-x?(d=Math.max(0,-(-o*r+a)),h=d>0?-r:Math.min(Math.max(-r,-l),r),f=-d*d+h*(h+2*l)+c):h<=x?(d=0,h=Math.min(Math.max(-r,-l),r),f=h*(h+2*l)+c):(d=Math.max(0,-(o*r+a)),h=d>0?r:Math.min(Math.max(-r,-l),r),f=-d*d+h*(h+2*l)+c);else h=o>0?-r:r,d=Math.max(0,-(o*h+a)),f=-d*d+h*(h+2*l)+c;return n&&n.copy(this.origin).addScaledVector(this.direction,d),s&&s.copy(Lc).addScaledVector(Yo,h),f}intersectSphere(e,t){Ti.subVectors(e.center,this.origin);let n=Ti.dot(this.direction),s=Ti.dot(Ti)-n*n,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=n-o,l=n+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){let n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,s,r,o,a,l,c=1/this.direction.x,u=1/this.direction.y,d=1/this.direction.z,h=this.origin;return c>=0?(n=(e.min.x-h.x)*c,s=(e.max.x-h.x)*c):(n=(e.max.x-h.x)*c,s=(e.min.x-h.x)*c),u>=0?(r=(e.min.y-h.y)*u,o=(e.max.y-h.y)*u):(r=(e.max.y-h.y)*u,o=(e.min.y-h.y)*u),n>o||r>s||((r>n||isNaN(n))&&(n=r),(o<s||isNaN(s))&&(s=o),d>=0?(a=(e.min.z-h.z)*d,l=(e.max.z-h.z)*d):(a=(e.max.z-h.z)*d,l=(e.min.z-h.z)*d),n>l||a>s)||((a>n||n!==n)&&(n=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(n>=0?n:s,t)}intersectsBox(e){return this.intersectBox(e,Ti)!==null}intersectTriangle(e,t,n,s,r){Nc.subVectors(t,e),jo.subVectors(n,e),Dc.crossVectors(Nc,jo);let o=this.direction.dot(Dc),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Yi.subVectors(this.origin,e);let l=a*this.direction.dot(jo.crossVectors(Yi,jo));if(l<0)return null;let c=a*this.direction.dot(Nc.cross(Yi));if(c<0||l+c>o)return null;let u=-a*Yi.dot(Dc);return u<0?null:this.at(u/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},wn=class extends fn{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new tt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Ci,this.combine=ch,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},xd=new rt,fs=new ai,Zo=new nn,vd=new L,Ko=new L,Jo=new L,$o=new L,Uc=new L,Qo=new L,_d=new L,ea=new L,wt=class extends It{constructor(e=new Lt,t=new wn){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let n=this.geometry,s=n.attributes.position,r=n.morphAttributes.position,o=n.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){Qo.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let u=a[l],d=r[l];u!==0&&(Uc.fromBufferAttribute(d,e),o?Qo.addScaledVector(Uc,u):Qo.addScaledVector(Uc.sub(t),u))}t.add(Qo)}return t}raycast(e,t){let n=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),Zo.copy(n.boundingSphere),Zo.applyMatrix4(r),fs.copy(e.ray).recast(e.near),!(Zo.containsPoint(fs.origin)===!1&&(fs.intersectSphere(Zo,vd)===null||fs.origin.distanceToSquared(vd)>(e.far-e.near)**2))&&(xd.copy(r).invert(),fs.copy(e.ray).applyMatrix4(xd),!(n.boundingBox!==null&&fs.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(e,t,fs)))}_computeIntersections(e,t,n){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,u=r.attributes.uv1,d=r.attributes.normal,h=r.groups,f=r.drawRange;if(a!==null)if(Array.isArray(o))for(let x=0,g=h.length;x<g;x++){let m=h[x],p=o[m.materialIndex],w=Math.max(m.start,f.start),E=Math.min(a.count,Math.min(m.start+m.count,f.start+f.count));for(let b=w,M=E;b<M;b+=3){let v=a.getX(b),S=a.getX(b+1),y=a.getX(b+2);s=ta(this,p,e,n,c,u,d,v,S,y),s&&(s.faceIndex=Math.floor(b/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let x=Math.max(0,f.start),g=Math.min(a.count,f.start+f.count);for(let m=x,p=g;m<p;m+=3){let w=a.getX(m),E=a.getX(m+1),b=a.getX(m+2);s=ta(this,o,e,n,c,u,d,w,E,b),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let x=0,g=h.length;x<g;x++){let m=h[x],p=o[m.materialIndex],w=Math.max(m.start,f.start),E=Math.min(l.count,Math.min(m.start+m.count,f.start+f.count));for(let b=w,M=E;b<M;b+=3){let v=b,S=b+1,y=b+2;s=ta(this,p,e,n,c,u,d,v,S,y),s&&(s.faceIndex=Math.floor(b/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let x=Math.max(0,f.start),g=Math.min(l.count,f.start+f.count);for(let m=x,p=g;m<p;m+=3){let w=m,E=m+1,b=m+2;s=ta(this,o,e,n,c,u,d,w,E,b),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}}};function w0(i,e,t,n,s,r,o,a){let l;if(e.side===hn?l=n.intersectTriangle(o,r,s,!0,a):l=n.intersectTriangle(s,r,o,e.side===qn,a),l===null)return null;ea.copy(a),ea.applyMatrix4(i.matrixWorld);let c=t.ray.origin.distanceTo(ea);return c<t.near||c>t.far?null:{distance:c,point:ea.clone(),object:i}}function ta(i,e,t,n,s,r,o,a,l,c){i.getVertexPosition(a,Ko),i.getVertexPosition(l,Jo),i.getVertexPosition(c,$o);let u=w0(i,e,t,n,Ko,Jo,$o,_d);if(u){let d=new L;Zi.getBarycoord(_d,Ko,Jo,$o,d),s&&(u.uv=Zi.getInterpolatedAttribute(s,a,l,c,d,new Le)),r&&(u.uv1=Zi.getInterpolatedAttribute(r,a,l,c,d,new Le)),o&&(u.normal=Zi.getInterpolatedAttribute(o,a,l,c,d,new L),u.normal.dot(n.direction)>0&&u.normal.multiplyScalar(-1));let h={a,b:l,c,normal:new L,materialIndex:0};Zi.getNormal(Ko,Jo,$o,h.normal),u.face=h,u.barycoord=d}return u}var Br=new Mt,yd=new Mt,bd=new Mt,T0=new Mt,Md=new rt,na=new L,kc=new nn,Sd=new rt,Fc=new ai,Jr=class extends wt{constructor(e,t){super(e,t),this.isSkinnedMesh=!0,this.type="SkinnedMesh",this.bindMode=Xc,this.bindMatrix=new rt,this.bindMatrixInverse=new rt,this.boundingBox=null,this.boundingSphere=null}computeBoundingBox(){let e=this.geometry;this.boundingBox===null&&(this.boundingBox=new Rt),this.boundingBox.makeEmpty();let t=e.getAttribute("position");for(let n=0;n<t.count;n++)this.getVertexPosition(n,na),this.boundingBox.expandByPoint(na)}computeBoundingSphere(){let e=this.geometry;this.boundingSphere===null&&(this.boundingSphere=new nn),this.boundingSphere.makeEmpty();let t=e.getAttribute("position");for(let n=0;n<t.count;n++)this.getVertexPosition(n,na),this.boundingSphere.expandByPoint(na)}copy(e,t){return super.copy(e,t),this.bindMode=e.bindMode,this.bindMatrix.copy(e.bindMatrix),this.bindMatrixInverse.copy(e.bindMatrixInverse),this.skeleton=e.skeleton,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}raycast(e,t){let n=this.material,s=this.matrixWorld;n!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),kc.copy(this.boundingSphere),kc.applyMatrix4(s),e.ray.intersectsSphere(kc)!==!1&&(Sd.copy(s).invert(),Fc.copy(e.ray).applyMatrix4(Sd),!(this.boundingBox!==null&&Fc.intersectsBox(this.boundingBox)===!1)&&this._computeIntersections(e,t,Fc)))}getVertexPosition(e,t){return super.getVertexPosition(e,t),this.applyBoneTransform(e,t),t}bind(e,t){this.skeleton=e,t===void 0&&(this.updateMatrixWorld(!0),this.skeleton.calculateInverses(),t=this.matrixWorld),this.bindMatrix.copy(t),this.bindMatrixInverse.copy(t).invert()}pose(){this.skeleton.pose()}normalizeSkinWeights(){let e=new Mt,t=this.geometry.attributes.skinWeight;for(let n=0,s=t.count;n<s;n++){e.fromBufferAttribute(t,n);let r=1/e.manhattanLength();r!==1/0?e.multiplyScalar(r):e.set(1,0,0,0),t.setXYZW(n,e.x,e.y,e.z,e.w)}}updateMatrixWorld(e){super.updateMatrixWorld(e),this.bindMode===Xc?this.bindMatrixInverse.copy(this.matrixWorld).invert():this.bindMode===mf?this.bindMatrixInverse.copy(this.bindMatrix).invert():Ye("SkinnedMesh: Unrecognized bindMode: "+this.bindMode)}applyBoneTransform(e,t){let n=this.skeleton,s=this.geometry;yd.fromBufferAttribute(s.attributes.skinIndex,e),bd.fromBufferAttribute(s.attributes.skinWeight,e),t.isVector4?(Br.copy(t),t.set(0,0,0,0)):(Br.set(...t,1),t.set(0,0,0)),Br.applyMatrix4(this.bindMatrix);for(let r=0;r<4;r++){let o=bd.getComponent(r);if(o!==0){let a=yd.getComponent(r);Md.multiplyMatrices(n.bones[a].matrixWorld,n.boneInverses[a]),t.addScaledVector(T0.copy(Br).applyMatrix4(Md),o)}}return t.isVector4&&(t.w=Br.w),t.applyMatrix4(this.bindMatrixInverse)}},ur=class extends It{constructor(){super(),this.isBone=!0,this.type="Bone"}},$i=class extends Zt{constructor(e=null,t=1,n=1,s,r,o,a,l,c=Ft,u=Ft,d,h){super(null,o,a,l,c,u,s,r,d,h),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}},wd=new rt,E0=new rt,$r=class i{constructor(e=[],t=[]){this.uuid=Xn(),this.bones=e.slice(0),this.boneInverses=t,this.boneMatrices=null,this.boneTexture=null,this.init()}init(){let e=this.bones,t=this.boneInverses;if(this.boneMatrices=new Float32Array(e.length*16),t.length===0)this.calculateInverses();else if(e.length!==t.length){Ye("Skeleton: Number of inverse bone matrices does not match amount of bones."),this.boneInverses=[];for(let n=0,s=this.bones.length;n<s;n++)this.boneInverses.push(new rt)}}calculateInverses(){this.boneInverses.length=0;for(let e=0,t=this.bones.length;e<t;e++){let n=new rt;this.bones[e]&&n.copy(this.bones[e].matrixWorld).invert(),this.boneInverses.push(n)}}pose(){for(let e=0,t=this.bones.length;e<t;e++){let n=this.bones[e];n&&n.matrixWorld.copy(this.boneInverses[e]).invert()}for(let e=0,t=this.bones.length;e<t;e++){let n=this.bones[e];n&&(n.parent&&n.parent.isBone?(n.matrix.copy(n.parent.matrixWorld).invert(),n.matrix.multiply(n.matrixWorld)):n.matrix.copy(n.matrixWorld),n.matrix.decompose(n.position,n.quaternion,n.scale))}}update(){let e=this.bones,t=this.boneInverses,n=this.boneMatrices,s=this.boneTexture;for(let r=0,o=e.length;r<o;r++){let a=e[r]?e[r].matrixWorld:E0;wd.multiplyMatrices(a,t[r]),wd.toArray(n,r*16)}s!==null&&(s.needsUpdate=!0)}clone(){return new i(this.bones,this.boneInverses)}computeBoneTexture(){let e=Math.sqrt(this.bones.length*4);e=Math.ceil(e/4)*4,e=Math.max(e,4);let t=new Float32Array(e*e*4);t.set(this.boneMatrices);let n=new $i(t,e,e,An,En);return n.needsUpdate=!0,this.boneMatrices=t,this.boneTexture=n,this}getBoneByName(e){for(let t=0,n=this.bones.length;t<n;t++){let s=this.bones[t];if(s.name===e)return s}}dispose(){this.boneTexture!==null&&(this.boneTexture.dispose(),this.boneTexture=null)}fromJSON(e,t){this.uuid=e.uuid;for(let n=0,s=e.bones.length;n<s;n++){let r=e.bones[n],o=t[r];o===void 0&&(Ye("Skeleton: No bone found with UUID:",r),o=new ur),this.bones.push(o),this.boneInverses.push(new rt().fromArray(e.boneInverses[n]))}return this.init(),this}toJSON(){let e={metadata:{version:4.7,type:"Skeleton",generator:"Skeleton.toJSON"},bones:[],boneInverses:[]};e.uuid=this.uuid;let t=this.bones,n=this.boneInverses;for(let s=0,r=t.length;s<r;s++){let o=t[s];e.bones.push(o.uuid);let a=n[s];e.boneInverses.push(a.toArray())}return e}},li=class extends Ht{constructor(e,t,n,s=1){super(e,t,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=s}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){let e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}},Qs=new rt,Td=new rt,ia=[],Ed=new Rt,A0=new rt,zr=new wt,Vr=new nn,Ss=class extends wt{constructor(e,t,n){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new li(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let s=0;s<n;s++)this.setMatrixAt(s,A0)}computeBoundingBox(){let e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new Rt),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Qs),Ed.copy(e.boundingBox).applyMatrix4(Qs),this.boundingBox.union(Ed)}computeBoundingSphere(){let e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new nn),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Qs),Vr.copy(e.boundingSphere).applyMatrix4(Qs),this.boundingSphere.union(Vr)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),e.morphTexture!==null&&(this.morphTexture=e.morphTexture.clone()),e.instanceColor!==null&&(this.instanceColor=e.instanceColor.clone()),this.count=e.count,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}getColorAt(e,t){return this.instanceColor===null?t.setRGB(1,1,1):t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){return t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){let n=t.morphTargetInfluences,s=this.morphTexture.source.data.data,r=n.length+1,o=e*r+1;for(let a=0;a<n.length;a++)n[a]=s[o+a]}raycast(e,t){let n=this.matrixWorld,s=this.count;if(zr.geometry=this.geometry,zr.material=this.material,zr.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),Vr.copy(this.boundingSphere),Vr.applyMatrix4(n),e.ray.intersectsSphere(Vr)!==!1))for(let r=0;r<s;r++){this.getMatrixAt(r,Qs),Td.multiplyMatrices(n,Qs),zr.matrixWorld=Td,zr.raycast(e,ia);for(let o=0,a=ia.length;o<a;o++){let l=ia[o];l.instanceId=r,l.object=this,t.push(l)}ia.length=0}}setColorAt(e,t){return this.instanceColor===null&&(this.instanceColor=new li(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3),this}setMatrixAt(e,t){return t.toArray(this.instanceMatrix.array,e*16),this}setMorphAt(e,t){let n=t.morphTargetInfluences,s=n.length+1;this.morphTexture===null&&(this.morphTexture=new $i(new Float32Array(s*this.count),s,this.count,yr,En));let r=this.morphTexture.source.data.data,o=0;for(let c=0;c<n.length;c++)o+=n[c];let a=this.geometry.morphTargetsRelative?1:1-o,l=s*e;return r[l]=a,r.set(n,l+1),this}updateMorphTargets(){}dispose(){this.dispatchEvent({type:"dispose"}),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}},Oc=new L,C0=new L,P0=new ot,Nn=class{constructor(e=new L(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,s){return this.normal.set(e,t,n),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){let s=Oc.subVectors(n,t).cross(C0.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,n=!0){let s=e.delta(Oc),r=this.normal.dot(s);if(r===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let o=-(e.start.dot(this.normal)+this.constant)/r;return n===!0&&(o<0||o>1)?null:t.copy(e.start).addScaledVector(s,o)}intersectsLine(e){let t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let n=t||P0.getNormalMatrix(e),s=this.coplanarPoint(Oc).applyMatrix4(e),r=this.normal.applyMatrix3(n).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},ps=new nn,I0=new Le(.5,.5),sa=new L,Qi=class{constructor(e=new Nn,t=new Nn,n=new Nn,s=new Nn,r=new Nn,o=new Nn){this.planes=[e,t,n,s,r,o]}set(e,t,n,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(n),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=Wn,n=!1){let s=this.planes,r=e.elements,o=r[0],a=r[1],l=r[2],c=r[3],u=r[4],d=r[5],h=r[6],f=r[7],x=r[8],g=r[9],m=r[10],p=r[11],w=r[12],E=r[13],b=r[14],M=r[15];if(s[0].setComponents(c-o,f-u,p-x,M-w).normalize(),s[1].setComponents(c+o,f+u,p+x,M+w).normalize(),s[2].setComponents(c+a,f+d,p+g,M+E).normalize(),s[3].setComponents(c-a,f-d,p-g,M-E).normalize(),n)s[4].setComponents(l,h,m,b).normalize(),s[5].setComponents(c-l,f-h,p-m,M-b).normalize();else if(s[4].setComponents(c-l,f-h,p-m,M-b).normalize(),t===Wn)s[5].setComponents(c+l,f+h,p+m,M+b).normalize();else if(t===rr)s[5].setComponents(l,h,m,b).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),ps.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),ps.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(ps)}intersectsSprite(e){ps.center.set(0,0,0);let t=I0.distanceTo(e.center);return ps.radius=.7071067811865476+t,ps.applyMatrix4(e.matrixWorld),this.intersectsSphere(ps)}intersectsSphere(e){let t=this.planes,n=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(n)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let n=0;n<6;n++){let s=t[n];if(sa.x=s.normal.x>0?e.max.x:e.min.x,sa.y=s.normal.y>0?e.max.y:e.min.y,sa.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(sa)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};var ws=class extends fn{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new tt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Ea=new L,Aa=new L,Ad=new rt,Hr=new ai,ra=new nn,Bc=new L,Cd=new L,Ts=class extends It{constructor(e=new Lt,t=new ws){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[0];for(let s=1,r=t.count;s<r;s++)Ea.fromBufferAttribute(t,s-1),Aa.fromBufferAttribute(t,s),n[s]=n[s-1],n[s]+=Ea.distanceTo(Aa);e.setAttribute("lineDistance",new _t(n,1))}else Ye("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let n=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),ra.copy(n.boundingSphere),ra.applyMatrix4(s),ra.radius+=r,e.ray.intersectsSphere(ra)===!1)return;Ad.copy(s).invert(),Hr.copy(e.ray).applyMatrix4(Ad);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=this.isLineSegments?2:1,u=n.index,h=n.attributes.position;if(u!==null){let f=Math.max(0,o.start),x=Math.min(u.count,o.start+o.count);for(let g=f,m=x-1;g<m;g+=c){let p=u.getX(g),w=u.getX(g+1),E=oa(this,e,Hr,l,p,w,g);E&&t.push(E)}if(this.isLineLoop){let g=u.getX(x-1),m=u.getX(f),p=oa(this,e,Hr,l,g,m,x-1);p&&t.push(p)}}else{let f=Math.max(0,o.start),x=Math.min(h.count,o.start+o.count);for(let g=f,m=x-1;g<m;g+=c){let p=oa(this,e,Hr,l,g,g+1,g);p&&t.push(p)}if(this.isLineLoop){let g=oa(this,e,Hr,l,x-1,f,x-1);g&&t.push(g)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function oa(i,e,t,n,s,r,o){let a=i.geometry.attributes.position;if(Ea.fromBufferAttribute(a,s),Aa.fromBufferAttribute(a,r),t.distanceSqToSegment(Ea,Aa,Bc,Cd)>n)return;Bc.applyMatrix4(i.matrixWorld);let c=e.ray.origin.distanceTo(Bc);if(!(c<e.near||c>e.far))return{distance:c,point:Cd.clone().applyMatrix4(i.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:i}}var Pd=new L,Id=new L,es=class extends Ts{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[];for(let s=0,r=t.count;s<r;s+=2)Pd.fromBufferAttribute(t,s),Id.fromBufferAttribute(t,s+1),n[s]=s===0?0:n[s-1],n[s+1]=n[s]+Pd.distanceTo(Id);e.setAttribute("lineDistance",new _t(n,1))}else Ye("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}},Qr=class extends Ts{constructor(e,t){super(e,t),this.isLineLoop=!0,this.type="LineLoop"}},dr=class extends fn{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new tt(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Rd=new rt,Jc=new ai,aa=new nn,la=new L,Es=class extends It{constructor(e=new Lt,t=new dr){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}raycast(e,t){let n=this.geometry,s=this.matrixWorld,r=e.params.Points.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),aa.copy(n.boundingSphere),aa.applyMatrix4(s),aa.radius+=r,e.ray.intersectsSphere(aa)===!1)return;Rd.copy(s).invert(),Jc.copy(e.ray).applyMatrix4(Rd);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=n.index,d=n.attributes.position;if(c!==null){let h=Math.max(0,o.start),f=Math.min(c.count,o.start+o.count);for(let x=h,g=f;x<g;x++){let m=c.getX(x);la.fromBufferAttribute(d,m),Ld(la,m,l,s,e,t,this)}}else{let h=Math.max(0,o.start),f=Math.min(d.count,o.start+o.count);for(let x=h,g=f;x<g;x++)la.fromBufferAttribute(d,x),Ld(la,x,l,s,e,t,this)}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function Ld(i,e,t,n,s,r,o){let a=Jc.distanceSqToPoint(i);if(a<t){let l=new L;Jc.closestPointToPoint(i,l),l.applyMatrix4(n);let c=s.ray.origin.distanceTo(l);if(c<s.near||c>s.far)return;r.push({distance:c,distanceToRay:Math.sqrt(a),point:l,index:e,face:null,faceIndex:null,barycoord:null,object:o})}}var eo=class extends Zt{constructor(e=[],t=ns,n,s,r,o,a,l,c,u){super(e,t,n,s,r,o,a,l,c,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}};var Ii=class extends Zt{constructor(e,t,n=Qn,s,r,o,a=Ft,l=Ft,c,u=ri,d=1){if(u!==ri&&u!==is)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let h={width:e,height:t,depth:d};super(h,s,r,o,a,l,u,n,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new lr(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},Ca=class extends Ii{constructor(e,t=Qn,n=ns,s,r,o=Ft,a=Ft,l,c=ri){let u={width:e,height:e,depth:1},d=[u,u,u,u,u,u];super(e,e,t,n,s,r,o,a,l,c),this.image=d,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},to=class extends Zt{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},ci=class i extends Lt{constructor(e=1,t=1,n=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:n,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],u=[],d=[],h=0,f=0;x("z","y","x",-1,-1,n,t,e,o,r,0),x("z","y","x",1,-1,n,t,-e,o,r,1),x("x","z","y",1,1,e,n,t,s,o,2),x("x","z","y",1,-1,e,n,-t,s,o,3),x("x","y","z",1,-1,e,t,n,s,r,4),x("x","y","z",-1,-1,e,t,-n,s,r,5),this.setIndex(l),this.setAttribute("position",new _t(c,3)),this.setAttribute("normal",new _t(u,3)),this.setAttribute("uv",new _t(d,2));function x(g,m,p,w,E,b,M,v,S,y,T){let R=b/S,P=M/y,I=b/2,N=M/2,V=v/2,B=S+1,j=y+1,G=0,te=0,D=new L;for(let se=0;se<j;se++){let re=se*P-N;for(let fe=0;fe<B;fe++){let We=fe*R-I;D[g]=We*w,D[m]=re*E,D[p]=V,c.push(D.x,D.y,D.z),D[g]=0,D[m]=0,D[p]=v>0?1:-1,u.push(D.x,D.y,D.z),d.push(fe/S),d.push(1-se/y),G+=1}}for(let se=0;se<y;se++)for(let re=0;re<S;re++){let fe=h+re+B*se,We=h+re+B*(se+1),ce=h+(re+1)+B*(se+1),Ee=h+(re+1)+B*se;l.push(fe,We,Ee),l.push(We,ce,Ee),te+=6}a.addGroup(f,te,T),f+=te,h+=G}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var hi=class i extends Lt{constructor(e=1,t=1,n=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:n,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let u=[],d=[],h=[],f=[],x=0,g=[],m=n/2,p=0;w(),o===!1&&(e>0&&E(!0),t>0&&E(!1)),this.setIndex(u),this.setAttribute("position",new _t(d,3)),this.setAttribute("normal",new _t(h,3)),this.setAttribute("uv",new _t(f,2));function w(){let b=new L,M=new L,v=0,S=(t-e)/n;for(let y=0;y<=r;y++){let T=[],R=y/r,P=R*(t-e)+e;for(let I=0;I<=s;I++){let N=I/s,V=N*l+a,B=Math.sin(V),j=Math.cos(V);M.x=P*B,M.y=-R*n+m,M.z=P*j,d.push(M.x,M.y,M.z),b.set(B,S,j).normalize(),h.push(b.x,b.y,b.z),f.push(N,1-R),T.push(x++)}g.push(T)}for(let y=0;y<s;y++)for(let T=0;T<r;T++){let R=g[T][y],P=g[T+1][y],I=g[T+1][y+1],N=g[T][y+1];(e>0||T!==0)&&(u.push(R,P,N),v+=3),(t>0||T!==r-1)&&(u.push(P,I,N),v+=3)}c.addGroup(p,v,0),p+=v}function E(b){let M=x,v=new Le,S=new L,y=0,T=b===!0?e:t,R=b===!0?1:-1;for(let I=1;I<=s;I++)d.push(0,m*R,0),h.push(0,R,0),f.push(.5,.5),x++;let P=x;for(let I=0;I<=s;I++){let V=I/s*l+a,B=Math.cos(V),j=Math.sin(V);S.x=T*j,S.y=m*R,S.z=T*B,d.push(S.x,S.y,S.z),h.push(0,R,0),v.x=B*.5+.5,v.y=j*.5*R+.5,f.push(v.x,v.y),x++}for(let I=0;I<s;I++){let N=M+I,V=P+I;b===!0?u.push(V,V+1,N):u.push(V+1,V,N),y+=3}c.addGroup(p,y,b===!0?1:2),p+=y}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},no=class i extends hi{constructor(e=1,t=1,n=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,n,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:n,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new i(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}};var kn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){Ye("Curve: .getPoint() not implemented.")}getPointAt(e,t){let n=this.getUtoTmapping(e);return this.getPoint(n,t)}getPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPoint(n/e));return t}getSpacedPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPointAt(n/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],n,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)n=this.getPoint(o/e),r+=n.distanceTo(s),t.push(r),s=n;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t=null){let n=this.getLengths(),s=0,r=n.length,o;t?o=t:o=e*n[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=n[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,n[s]===o)return s/(r-1);let u=n[s],h=n[s+1]-u,f=(o-u)/h;return(s+f)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new Le:new L);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let n=this.getUtoTmapping(e);return this.getTangent(n,t)}computeFrenetFrames(e,t=!1){let n=new L,s=[],r=[],o=[],a=new L,l=new rt;for(let f=0;f<=e;f++){let x=f/e;s[f]=this.getTangentAt(x,new L)}r[0]=new L,o[0]=new L;let c=Number.MAX_VALUE,u=Math.abs(s[0].x),d=Math.abs(s[0].y),h=Math.abs(s[0].z);u<=c&&(c=u,n.set(1,0,0)),d<=c&&(c=d,n.set(0,1,0)),h<=c&&n.set(0,0,1),a.crossVectors(s[0],n).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let f=1;f<=e;f++){if(r[f]=r[f-1].clone(),o[f]=o[f-1].clone(),a.crossVectors(s[f-1],s[f]),a.length()>Number.EPSILON){a.normalize();let x=Math.acos(ht(s[f-1].dot(s[f]),-1,1));r[f].applyMatrix4(l.makeRotationAxis(a,x))}o[f].crossVectors(s[f],r[f])}if(t===!0){let f=Math.acos(ht(r[0].dot(r[e]),-1,1));f/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(f=-f);for(let x=1;x<=e;x++)r[x].applyMatrix4(l.makeRotationAxis(s[x],f*x)),o[x].crossVectors(s[x],r[x])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.7,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},io=class extends kn{constructor(e=0,t=0,n=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=n,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t=new Le){let n=t,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let u=Math.cos(this.aRotation),d=Math.sin(this.aRotation),h=l-this.aX,f=c-this.aY;l=h*u-f*d+this.aX,c=h*d+f*u+this.aY}return n.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},Pa=class extends io{constructor(e,t,n,s,r,o){super(e,t,n,n,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function Ah(){let i=0,e=0,t=0,n=0;function s(r,o,a,l){i=r,e=a,t=-3*r+3*o-2*a-l,n=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,u,d){let h=(o-r)/c-(a-r)/(c+u)+(a-o)/u,f=(a-o)/u-(l-o)/(u+d)+(l-a)/d;h*=u,f*=u,s(o,a,h,f)},calc:function(r){let o=r*r,a=o*r;return i+e*r+t*o+n*a}}}var Nd=new L,Dd=new L,zc=new Ah,Vc=new Ah,Hc=new Ah,Ia=class extends kn{constructor(e=[],t=!1,n="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=n,this.tension=s}getPoint(e,t=new L){let n=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,u;this.closed||a>0?c=s[(a-1)%r]:(Dd.subVectors(s[0],s[1]).add(s[0]),c=Dd);let d=s[a%r],h=s[(a+1)%r];if(this.closed||a+2<r?u=s[(a+2)%r]:(Nd.subVectors(s[r-1],s[r-2]).add(s[r-1]),u=Nd),this.curveType==="centripetal"||this.curveType==="chordal"){let f=this.curveType==="chordal"?.5:.25,x=Math.pow(c.distanceToSquared(d),f),g=Math.pow(d.distanceToSquared(h),f),m=Math.pow(h.distanceToSquared(u),f);g<1e-4&&(g=1),x<1e-4&&(x=g),m<1e-4&&(m=g),zc.initNonuniformCatmullRom(c.x,d.x,h.x,u.x,x,g,m),Vc.initNonuniformCatmullRom(c.y,d.y,h.y,u.y,x,g,m),Hc.initNonuniformCatmullRom(c.z,d.z,h.z,u.z,x,g,m)}else this.curveType==="catmullrom"&&(zc.initCatmullRom(c.x,d.x,h.x,u.x,this.tension),Vc.initCatmullRom(c.y,d.y,h.y,u.y,this.tension),Hc.initCatmullRom(c.z,d.z,h.z,u.z,this.tension));return n.set(zc.calc(l),Vc.calc(l),Hc.calc(l)),n}copy(e){super.copy(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,n=this.points.length;t<n;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let s=e.points[t];this.points.push(new L().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function Ud(i,e,t,n,s){let r=(n-e)*.5,o=(s-t)*.5,a=i*i,l=i*a;return(2*t-2*n+r+o)*l+(-3*t+3*n-2*r-o)*a+r*i+t}function R0(i,e){let t=1-i;return t*t*e}function L0(i,e){return 2*(1-i)*i*e}function N0(i,e){return i*i*e}function Xr(i,e,t,n){return R0(i,e)+L0(i,t)+N0(i,n)}function D0(i,e){let t=1-i;return t*t*t*e}function U0(i,e){let t=1-i;return 3*t*t*i*e}function k0(i,e){return 3*(1-i)*i*i*e}function F0(i,e){return i*i*i*e}function qr(i,e,t,n,s){return D0(i,e)+U0(i,t)+k0(i,n)+F0(i,s)}var Ra=class extends kn{constructor(e=new Le,t=new Le,n=new Le,s=new Le){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=n,this.v3=s}getPoint(e,t=new Le){let n=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return n.set(qr(e,s.x,r.x,o.x,a.x),qr(e,s.y,r.y,o.y,a.y)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},fr=class extends kn{constructor(e=new L,t=new L,n=new L,s=new L){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=n,this.v3=s}getPoint(e,t=new L){let n=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return n.set(qr(e,s.x,r.x,o.x,a.x),qr(e,s.y,r.y,o.y,a.y),qr(e,s.z,r.z,o.z,a.z)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},La=class extends kn{constructor(e=new Le,t=new Le){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new Le){let n=t;return e===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(e).add(this.v1)),n}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new Le){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Na=class extends kn{constructor(e=new L,t=new L){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new L){let n=t;return e===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(e).add(this.v1)),n}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new L){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Da=class extends kn{constructor(e=new Le,t=new Le,n=new Le){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=n}getPoint(e,t=new Le){let n=t,s=this.v0,r=this.v1,o=this.v2;return n.set(Xr(e,s.x,r.x,o.x),Xr(e,s.y,r.y,o.y)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},so=class extends kn{constructor(e=new L,t=new L,n=new L){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=n}getPoint(e,t=new L){let n=t,s=this.v0,r=this.v1,o=this.v2;return n.set(Xr(e,s.x,r.x,o.x),Xr(e,s.y,r.y,o.y),Xr(e,s.z,r.z,o.z)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Ua=class extends kn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new Le){let n=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],u=s[o>s.length-2?s.length-1:o+1],d=s[o>s.length-3?s.length-1:o+2];return n.set(Ud(a,l.x,c.x,u.x,d.x),Ud(a,l.y,c.y,u.y,d.y)),n}copy(e){super.copy(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,n=this.points.length;t<n;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let s=e.points[t];this.points.push(new Le().fromArray(s))}return this}},O0=Object.freeze({__proto__:null,ArcCurve:Pa,CatmullRomCurve3:Ia,CubicBezierCurve:Ra,CubicBezierCurve3:fr,EllipseCurve:io,LineCurve:La,LineCurve3:Na,QuadraticBezierCurve:Da,QuadraticBezierCurve3:so,SplineCurve:Ua});var ro=class i extends Lt{constructor(e=1,t=1,n=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:n,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(n),l=Math.floor(s),c=a+1,u=l+1,d=e/a,h=t/l,f=[],x=[],g=[],m=[];for(let p=0;p<u;p++){let w=p*h-o;for(let E=0;E<c;E++){let b=E*d-r;x.push(b,-w,0),g.push(0,0,1),m.push(E/a),m.push(1-p/l)}}for(let p=0;p<l;p++)for(let w=0;w<a;w++){let E=w+c*p,b=w+c*(p+1),M=w+1+c*(p+1),v=w+1+c*p;f.push(E,b,v),f.push(b,M,v)}this.setIndex(f),this.setAttribute("position",new _t(x,3)),this.setAttribute("normal",new _t(g,3)),this.setAttribute("uv",new _t(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.widthSegments,e.heightSegments)}};var oo=class i extends Lt{constructor(e=1,t=32,n=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:n,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),n=Math.max(2,Math.floor(n));let l=Math.min(o+a,Math.PI),c=0,u=[],d=new L,h=new L,f=[],x=[],g=[],m=[];for(let p=0;p<=n;p++){let w=[],E=p/n,b=o+E*a,M=e*Math.cos(b),v=Math.sqrt(e*e-M*M),S=0;p===0&&o===0?S=.5/t:p===n&&l===Math.PI&&(S=-.5/t);for(let y=0;y<=t;y++){let T=y/t,R=s+T*r;d.x=-v*Math.cos(R),d.y=M,d.z=v*Math.sin(R),x.push(d.x,d.y,d.z),h.copy(d).normalize(),g.push(h.x,h.y,h.z),m.push(T+S,1-E),w.push(c++)}u.push(w)}for(let p=0;p<n;p++)for(let w=0;w<t;w++){let E=u[p][w+1],b=u[p][w],M=u[p+1][w],v=u[p+1][w+1];(p!==0||o>0)&&f.push(E,b,v),(p!==n-1||l<Math.PI)&&f.push(b,M,v)}this.setIndex(f),this.setAttribute("position",new _t(x,3)),this.setAttribute("normal",new _t(g,3)),this.setAttribute("uv",new _t(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var As=class i extends Lt{constructor(e=1,t=.4,n=12,s=48,r=Math.PI*2,o=0,a=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:n,tubularSegments:s,arc:r,thetaStart:o,thetaLength:a},n=Math.floor(n),s=Math.floor(s);let l=[],c=[],u=[],d=[],h=new L,f=new L,x=new L;for(let g=0;g<=n;g++){let m=o+g/n*a;for(let p=0;p<=s;p++){let w=p/s*r;f.x=(e+t*Math.cos(m))*Math.cos(w),f.y=(e+t*Math.cos(m))*Math.sin(w),f.z=t*Math.sin(m),c.push(f.x,f.y,f.z),h.x=e*Math.cos(w),h.y=e*Math.sin(w),x.subVectors(f,h).normalize(),u.push(x.x,x.y,x.z),d.push(p/s),d.push(g/n)}}for(let g=1;g<=n;g++)for(let m=1;m<=s;m++){let p=(s+1)*g+m-1,w=(s+1)*(g-1)+m-1,E=(s+1)*(g-1)+m,b=(s+1)*g+m;l.push(p,w,b),l.push(w,E,b)}this.setIndex(l),this.setAttribute("position",new _t(c,3)),this.setAttribute("normal",new _t(u,3)),this.setAttribute("uv",new _t(d,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var ao=class i extends Lt{constructor(e=new so(new L(-1,-1,0),new L(-1,1,0),new L(1,1,0)),t=64,n=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:n,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new L,l=new L,c=new Le,u=new L,d=[],h=[],f=[],x=[];g(),this.setIndex(x),this.setAttribute("position",new _t(d,3)),this.setAttribute("normal",new _t(h,3)),this.setAttribute("uv",new _t(f,2));function g(){for(let E=0;E<t;E++)m(E);m(r===!1?t:0),w(),p()}function m(E){u=e.getPointAt(E/t,u);let b=o.normals[E],M=o.binormals[E];for(let v=0;v<=s;v++){let S=v/s*Math.PI*2,y=Math.sin(S),T=-Math.cos(S);l.x=T*b.x+y*M.x,l.y=T*b.y+y*M.y,l.z=T*b.z+y*M.z,l.normalize(),h.push(l.x,l.y,l.z),a.x=u.x+n*l.x,a.y=u.y+n*l.y,a.z=u.z+n*l.z,d.push(a.x,a.y,a.z)}}function p(){for(let E=1;E<=t;E++)for(let b=1;b<=s;b++){let M=(s+1)*(E-1)+(b-1),v=(s+1)*E+(b-1),S=(s+1)*E+b,y=(s+1)*(E-1)+b;x.push(M,v,y),x.push(v,S,y)}}function w(){for(let E=0;E<=t;E++)for(let b=0;b<=s;b++)c.x=E/t,c.y=b/s,f.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new i(new O0[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};function Ns(i){let e={};for(let t in i){e[t]={};for(let n in i[t]){let s=i[t][n];if(kd(s))s.isRenderTargetTexture?(Ye("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][n]=null):e[t][n]=s.clone();else if(Array.isArray(s))if(kd(s[0])){let r=[];for(let o=0,a=s.length;o<a;o++)r[o]=s[o].clone();e[t][n]=r}else e[t][n]=s.slice();else e[t][n]=s}}return e}function sn(i){let e={};for(let t=0;t<i.length;t++){let n=Ns(i[t]);for(let s in n)e[s]=n[s]}return e}function kd(i){return i&&(i.isColor||i.isMatrix3||i.isMatrix4||i.isVector2||i.isVector3||i.isVector4||i.isTexture||i.isQuaternion)}function B0(i){let e=[];for(let t=0;t<i.length;t++)e.push(i[t].clone());return e}function Ch(i){let e=i.getRenderTarget();return e===null?i.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:ft.workingColorSpace}var If={clone:Ns,merge:sn},z0=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,V0=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,cn=class extends fn{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=z0,this.fragmentShader=V0,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Ns(e.uniforms),this.uniformsGroups=B0(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let n={};for(let s in this.extensions)this.extensions[s]===!0&&(n[s]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let n in e.uniforms){let s=e.uniforms[n];switch(this.uniforms[n]={},s.type){case"t":this.uniforms[n].value=t[s.value]||null;break;case"c":this.uniforms[n].value=new tt().setHex(s.value);break;case"v2":this.uniforms[n].value=new Le().fromArray(s.value);break;case"v3":this.uniforms[n].value=new L().fromArray(s.value);break;case"v4":this.uniforms[n].value=new Mt().fromArray(s.value);break;case"m3":this.uniforms[n].value=new ot().fromArray(s.value);break;case"m4":this.uniforms[n].value=new rt().fromArray(s.value);break;default:this.uniforms[n].value=s.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let n in e.extensions)this.extensions[n]=e.extensions[n];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},ka=class extends cn{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Tn=class extends fn{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new tt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new tt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Nl,this.normalScale=new Le(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Ci,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},pn=class extends Tn{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new Le(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return ht(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new tt(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new tt(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new tt(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._dispersion=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get dispersion(){return this._dispersion}set dispersion(e){this._dispersion>0!=e>0&&this.version++,this._dispersion=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.dispersion=e.dispersion,this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};var Fa=class extends fn{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=xf,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Oa=class extends fn{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function ca(i,e){return!i||i.constructor===e?i:typeof e.BYTES_PER_ELEMENT=="number"?new e(i):Array.prototype.slice.call(i)}function H0(i){function e(s,r){return i[s]-i[r]}let t=i.length,n=new Array(t);for(let s=0;s!==t;++s)n[s]=s;return n.sort(e),n}function Fd(i,e,t){let n=i.length,s=new i.constructor(n);for(let r=0,o=0;o!==n;++r){let a=t[r]*e;for(let l=0;l!==e;++l)s[o++]=i[a+l]}return s}function G0(i,e,t,n){let s=1,r=i[0];for(;r!==void 0&&r[n]===void 0;)r=i[s++];if(r===void 0)return;let o=r[n];if(o!==void 0)if(Array.isArray(o))do o=r[n],o!==void 0&&(e.push(r.time),t.push(...o)),r=i[s++];while(r!==void 0);else if(o.toArray!==void 0)do o=r[n],o!==void 0&&(e.push(r.time),o.toArray(t,t.length)),r=i[s++];while(r!==void 0);else do o=r[n],o!==void 0&&(e.push(r.time),t.push(o)),r=i[s++];while(r!==void 0)}var ui=class{constructor(e,t,n,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(n),this.sampleValues=t,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,n=this._cachedIndex,s=t[n],r=t[n-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=n+2;;){if(s===void 0){if(e<r)break i;return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===a)break;if(r=s,s=t[++n],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(n=2,r=a);for(let l=n-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===l)break;if(s=r,r=t[--n-1],e>=r)break e}o=n,n=0;break t}break n}for(;n<o;){let a=n+o>>>1;e<t[a]?o=a:n=a+1}if(s=t[n],r=t[n-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,r,s)}return this.interpolate_(n,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=n[r+o];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Ba=class extends ui{constructor(e,t,n,s){super(e,t,n,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Yc,endingEnd:Yc}}intervalChanged_(e,t,n){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case jc:r=e,a=2*t-n;break;case Zc:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=n}if(l===void 0)switch(this.getSettings_().endingEnd){case jc:o=e,l=2*n-t;break;case Zc:o=1,l=n+s[1]-s[0];break;default:o=e-1,l=t}let c=(n-t)*.5,u=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-n),this._offsetPrev=r*u,this._offsetNext=o*u}interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,u=this._offsetPrev,d=this._offsetNext,h=this._weightPrev,f=this._weightNext,x=(n-t)/(s-t),g=x*x,m=g*x,p=-h*m+2*h*g-h*x,w=(1+h)*m+(-1.5-2*h)*g+(-.5+h)*x+1,E=(-1-f)*m+(1.5+f)*g+.5*x,b=f*m-f*g;for(let M=0;M!==a;++M)r[M]=p*o[u+M]+w*o[c+M]+E*o[l+M]+b*o[d+M];return r}},za=class extends ui{constructor(e,t,n,s){super(e,t,n,s)}interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,u=(n-t)/(s-t),d=1-u;for(let h=0;h!==a;++h)r[h]=o[c+h]*d+o[l+h]*u;return r}},Va=class extends ui{constructor(e,t,n,s){super(e,t,n,s)}interpolate_(e){return this.copySampleValue_(e-1)}},Ha=class extends ui{interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,u=this.inTangents,d=this.outTangents;if(!u||!d){let x=(n-t)/(s-t),g=1-x;for(let m=0;m!==a;++m)r[m]=o[c+m]*g+o[l+m]*x;return r}let h=a*2,f=e-1;for(let x=0;x!==a;++x){let g=o[c+x],m=o[l+x],p=f*h+x*2,w=d[p],E=d[p+1],b=e*h+x*2,M=u[b],v=u[b+1],S=(n-t)/(s-t),y,T,R,P,I;for(let N=0;N<8;N++){y=S*S,T=y*S,R=1-S,P=R*R,I=P*R;let B=I*t+3*P*S*w+3*R*y*M+T*s-n;if(Math.abs(B)<1e-10)break;let j=3*P*(w-t)+6*R*S*(M-w)+3*y*(s-M);if(Math.abs(j)<1e-10)break;S=S-B/j,S=Math.max(0,Math.min(1,S))}r[x]=I*g+3*P*S*E+3*R*y*v+T*m}return r}},mn=class{constructor(e,t,n,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=ca(t,this.TimeBufferType),this.values=ca(n,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,n;if(t.toJSON!==this.toJSON)n=t.toJSON(e);else{n={name:e.name,times:ca(e.times,Array),values:ca(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(n.interpolation=s)}return n.type=e.ValueTypeName,n}InterpolantFactoryMethodDiscrete(e){return new Va(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new za(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Ba(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Ha(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case _s:t=this.InterpolantFactoryMethodDiscrete;break;case ys:t=this.InterpolantFactoryMethodLinear;break;case da:t=this.InterpolantFactoryMethodSmooth;break;case qc:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let n="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(n);return Ye("KeyframeTrack:",n),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return _s;case this.InterpolantFactoryMethodLinear:return ys;case this.InterpolantFactoryMethodSmooth:return da;case this.InterpolantFactoryMethodBezier:return qc}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let n=0,s=t.length;n!==s;++n)t[n]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let n=0,s=t.length;n!==s;++n)t[n]*=e}return this}trim(e,t){let n=this.times,s=n.length,r=0,o=s-1;for(;r!==s&&n[r]<e;)++r;for(;o!==-1&&n[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=n.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(it("KeyframeTrack: Invalid value size in track.",this),e=!1);let n=this.times,s=this.values,r=n.length;r===0&&(it("KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=n[a];if(typeof l=="number"&&isNaN(l)){it("KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){it("KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&Ym(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){it("KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),n=this.getValueSize(),s=this.getInterpolation()===da,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],u=e[a+1];if(c!==u&&(a!==1||c!==e[0]))if(s)l=!0;else{let d=a*n,h=d-n,f=d+n;for(let x=0;x!==n;++x){let g=t[d+x];if(g!==t[h+x]||g!==t[f+x]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let d=a*n,h=o*n;for(let f=0;f!==n;++f)t[h+f]=t[d+f]}++o}}if(r>0){e[o]=e[r];for(let a=r*n,l=o*n,c=0;c!==n;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*n)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),n=this.constructor,s=new n(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};mn.prototype.ValueTypeName="";mn.prototype.TimeBufferType=Float32Array;mn.prototype.ValueBufferType=Float32Array;mn.prototype.DefaultInterpolation=ys;var Ri=class extends mn{constructor(e,t,n){super(e,t,n)}};Ri.prototype.ValueTypeName="bool";Ri.prototype.ValueBufferType=Array;Ri.prototype.DefaultInterpolation=_s;Ri.prototype.InterpolantFactoryMethodLinear=void 0;Ri.prototype.InterpolantFactoryMethodSmooth=void 0;var lo=class extends mn{constructor(e,t,n,s){super(e,t,n,s)}};lo.prototype.ValueTypeName="color";var Li=class extends mn{constructor(e,t,n,s){super(e,t,n,s)}};Li.prototype.ValueTypeName="number";var Ga=class extends ui{constructor(e,t,n,s){super(e,t,n,s)}interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(n-t)/(s-t),c=e*a;for(let u=c+a;c!==u;c+=4)tn.slerpFlat(r,0,o,c-a,o,c,l);return r}},Ni=class extends mn{constructor(e,t,n,s){super(e,t,n,s)}InterpolantFactoryMethodLinear(e){return new Ga(this.times,this.values,this.getValueSize(),e)}};Ni.prototype.ValueTypeName="quaternion";Ni.prototype.InterpolantFactoryMethodSmooth=void 0;var Di=class extends mn{constructor(e,t,n){super(e,t,n)}};Di.prototype.ValueTypeName="string";Di.prototype.ValueBufferType=Array;Di.prototype.DefaultInterpolation=_s;Di.prototype.InterpolantFactoryMethodLinear=void 0;Di.prototype.InterpolantFactoryMethodSmooth=void 0;var ts=class extends mn{constructor(e,t,n,s){super(e,t,n,s)}};ts.prototype.ValueTypeName="vector";var co=class{constructor(e="",t=-1,n=[],s=gf){this.name=e,this.tracks=n,this.duration=t,this.blendMode=s,this.uuid=Xn(),this.userData={},this.duration<0&&this.resetDuration()}static parse(e){let t=[],n=e.tracks,s=1/(e.fps||1);for(let o=0,a=n.length;o!==a;++o)t.push(X0(n[o]).scale(s));let r=new this(e.name,e.duration,t,e.blendMode);return r.uuid=e.uuid,r.userData=JSON.parse(e.userData||"{}"),r}static toJSON(e){let t=[],n=e.tracks,s={name:e.name,duration:e.duration,tracks:t,uuid:e.uuid,blendMode:e.blendMode,userData:JSON.stringify(e.userData)};for(let r=0,o=n.length;r!==o;++r)t.push(mn.toJSON(n[r]));return s}static CreateFromMorphTargetSequence(e,t,n,s){let r=t.length,o=[];for(let a=0;a<r;a++){let l=[],c=[];l.push((a+r-1)%r,a,(a+1)%r),c.push(0,1,0);let u=H0(l);l=Fd(l,1,u),c=Fd(c,1,u),!s&&l[0]===0&&(l.push(r),c.push(c[0])),o.push(new Li(".morphTargetInfluences["+t[a].name+"]",l,c).scale(1/n))}return new this(e,-1,o)}static findByName(e,t){let n=e;if(!Array.isArray(e)){let s=e;n=s.geometry&&s.geometry.animations||s.animations}for(let s=0;s<n.length;s++)if(n[s].name===t)return n[s];return null}static CreateClipsFromMorphTargetSequences(e,t,n){let s={},r=/^([\w-]*?)([\d]+)$/;for(let a=0,l=e.length;a<l;a++){let c=e[a],u=c.name.match(r);if(u&&u.length>1){let d=u[1],h=s[d];h||(s[d]=h=[]),h.push(c)}}let o=[];for(let a in s)o.push(this.CreateFromMorphTargetSequence(a,s[a],t,n));return o}resetDuration(){let e=this.tracks,t=0;for(let n=0,s=e.length;n!==s;++n){let r=this.tracks[n];t=Math.max(t,r.times[r.times.length-1])}return this.duration=t,this}trim(){for(let e=0;e<this.tracks.length;e++)this.tracks[e].trim(0,this.duration);return this}validate(){let e=!0;for(let t=0;t<this.tracks.length;t++)e=e&&this.tracks[t].validate();return e}optimize(){for(let e=0;e<this.tracks.length;e++)this.tracks[e].optimize();return this}clone(){let e=[];for(let n=0;n<this.tracks.length;n++)e.push(this.tracks[n].clone());let t=new this.constructor(this.name,this.duration,e,this.blendMode);return t.userData=JSON.parse(JSON.stringify(this.userData)),t}toJSON(){return this.constructor.toJSON(this)}};function W0(i){switch(i.toLowerCase()){case"scalar":case"double":case"float":case"number":case"integer":return Li;case"vector":case"vector2":case"vector3":case"vector4":return ts;case"color":return lo;case"quaternion":return Ni;case"bool":case"boolean":return Ri;case"string":return Di}throw new Error("THREE.KeyframeTrack: Unsupported typeName: "+i)}function X0(i){if(i.type===void 0)throw new Error("THREE.KeyframeTrack: track type undefined, can not parse");let e=W0(i.type);if(i.times===void 0){let t=[],n=[];G0(i.keys,t,n,"value"),i.times=t,i.values=n}return e.parse!==void 0?e.parse(i):new e(i.name,i.times,i.values,i.interpolation)}var si={enabled:!1,files:{},add:function(i,e){this.enabled!==!1&&(Od(i)||(this.files[i]=e))},get:function(i){if(this.enabled!==!1&&!Od(i))return this.files[i]},remove:function(i){delete this.files[i]},clear:function(){this.files={}}};function Od(i){try{let e=i.slice(i.indexOf(":")+1);return new URL(e).protocol==="blob:"}catch{return!1}}var Wa=class{constructor(e,t,n){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=n,this._abortController=null,this.itemStart=function(u){a++,r===!1&&s.onStart!==void 0&&s.onStart(u,o,a),r=!0},this.itemEnd=function(u){o++,s.onProgress!==void 0&&s.onProgress(u,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(u){s.onError!==void 0&&s.onError(u)},this.resolveURL=function(u){return u=u.normalize("NFC"),l?l(u):u},this.setURLModifier=function(u){return l=u,this},this.addHandler=function(u,d){return c.push(u,d),this},this.removeHandler=function(u){let d=c.indexOf(u);return d!==-1&&c.splice(d,2),this},this.getHandler=function(u){for(let d=0,h=c.length;d<h;d+=2){let f=c[d],x=c[d+1];if(f.global&&(f.lastIndex=0),f.test(u))return x}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},Rf=new Wa,di=class{constructor(e){this.manager=e!==void 0?e:Rf,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let n=this;return new Promise(function(s,r){n.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}abort(){return this}};di.DEFAULT_MATERIAL_NAME="__DEFAULT";var Ei={},$c=class extends Error{constructor(e,t){super(e),this.response=t}},pr=class extends di{constructor(e){super(e),this.mimeType="",this.responseType="",this._abortController=new AbortController}load(e,t,n,s){e===void 0&&(e=""),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let r=si.get(`file:${e}`);if(r!==void 0){this.manager.itemStart(e),setTimeout(()=>{t&&t(r),this.manager.itemEnd(e)},0);return}if(Ei[e]!==void 0){Ei[e].push({onLoad:t,onProgress:n,onError:s});return}Ei[e]=[],Ei[e].push({onLoad:t,onProgress:n,onError:s});let o=new Request(e,{headers:new Headers(this.requestHeader),credentials:this.withCredentials?"include":"same-origin",signal:typeof AbortSignal.any=="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal}),a=this.mimeType,l=this.responseType;fetch(o).then(c=>{if(c.status===200||c.status===0){if(c.status===0&&Ye("FileLoader: HTTP Status 0 received."),typeof ReadableStream>"u"||c.body===void 0||c.body.getReader===void 0)return c;let u=Ei[e],d=c.body.getReader(),h=c.headers.get("X-File-Size")||c.headers.get("Content-Length"),f=h?parseInt(h):0,x=f!==0,g=0,m=new ReadableStream({start(p){w();function w(){d.read().then(({done:E,value:b})=>{if(E)p.close();else{g+=b.byteLength;let M=new ProgressEvent("progress",{lengthComputable:x,loaded:g,total:f});for(let v=0,S=u.length;v<S;v++){let y=u[v];y.onProgress&&y.onProgress(M)}p.enqueue(b),w()}},E=>{p.error(E)})}}});return new Response(m)}else throw new $c(`fetch for "${c.url}" responded with ${c.status}: ${c.statusText}`,c)}).then(c=>{switch(l){case"arraybuffer":return c.arrayBuffer();case"blob":return c.blob();case"document":return c.text().then(u=>new DOMParser().parseFromString(u,a));case"json":return c.json();default:if(a==="")return c.text();{let d=/charset="?([^;"\s]*)"?/i.exec(a),h=d&&d[1]?d[1].toLowerCase():void 0,f=new TextDecoder(h);return c.arrayBuffer().then(x=>f.decode(x))}}}).then(c=>{si.add(`file:${e}`,c);let u=Ei[e];delete Ei[e];for(let d=0,h=u.length;d<h;d++){let f=u[d];f.onLoad&&f.onLoad(c)}}).catch(c=>{let u=Ei[e];if(u===void 0)throw this.manager.itemError(e),c;delete Ei[e];for(let d=0,h=u.length;d<h;d++){let f=u[d];f.onError&&f.onError(c)}this.manager.itemError(e)}).finally(()=>{this.manager.itemEnd(e)}),this.manager.itemStart(e)}setResponseType(e){return this.responseType=e,this}setMimeType(e){return this.mimeType=e,this}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}};var er=new WeakMap,Xa=class extends di{constructor(e){super(e)}load(e,t,n,s){this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let r=this,o=si.get(`image:${e}`);if(o!==void 0){if(o.complete===!0)r.manager.itemStart(e),setTimeout(function(){t&&t(o),r.manager.itemEnd(e)},0);else{let d=er.get(o);d===void 0&&(d=[],er.set(o,d)),d.push({onLoad:t,onError:s})}return o}let a=or("img");function l(){u(),t&&t(this);let d=er.get(this)||[];for(let h=0;h<d.length;h++){let f=d[h];f.onLoad&&f.onLoad(this)}er.delete(this),r.manager.itemEnd(e)}function c(d){u(),s&&s(d),si.remove(`image:${e}`);let h=er.get(this)||[];for(let f=0;f<h.length;f++){let x=h[f];x.onError&&x.onError(d)}er.delete(this),r.manager.itemError(e),r.manager.itemEnd(e)}function u(){a.removeEventListener("load",l,!1),a.removeEventListener("error",c,!1)}return a.addEventListener("load",l,!1),a.addEventListener("error",c,!1),e.slice(0,5)!=="data:"&&this.crossOrigin!==void 0&&(a.crossOrigin=this.crossOrigin),si.add(`image:${e}`,a),r.manager.itemStart(e),a.src=e,a}};var ho=class extends di{constructor(e){super(e)}load(e,t,n,s){let r=new Zt,o=new Xa(this.manager);return o.setCrossOrigin(this.crossOrigin),o.setPath(this.path),o.load(e,function(a){r.image=a,r.needsUpdate=!0,t!==void 0&&t(r)},n,s),r}},Cs=class extends It{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new tt(e),this.intensity=t}dispose(){this.dispatchEvent({type:"dispose"})}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},Ui=class extends Cs{constructor(e,t,n){super(e,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(It.DEFAULT_UP),this.updateMatrix(),this.groundColor=new tt(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},Gc=new rt,Bd=new L,zd=new L,uo=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Le(512,512),this.mapType=xn,this.map=null,this.mapPass=null,this.matrix=new rt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Qi,this._frameExtents=new Le(1,1),this._viewportCount=1,this._viewports=[new Mt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,n=this.matrix;Bd.setFromMatrixPosition(e.matrixWorld),t.position.copy(Bd),zd.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(zd),t.updateMatrixWorld(),Gc.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Gc,t.coordinateSystem,t.reversedDepth),t.coordinateSystem===rr||t.reversedDepth?n.set(.5,0,0,.5,0,.5,0,.5,0,0,1,0,0,0,0,1):n.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),n.multiply(Gc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.biasNode=e.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.intensity!==1&&(e.intensity=this.intensity),this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},ha=new L,ua=new tn,ii=new L,fo=class extends It{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new rt,this.projectionMatrix=new rt,this.projectionMatrixInverse=new rt,this.coordinateSystem=Wn,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(ha,ua,ii),ii.x===1&&ii.y===1&&ii.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ha,ua,ii.set(1,1,1)).invert()}updateWorldMatrix(e,t,n=!1){super.updateWorldMatrix(e,t,n),this.matrixWorld.decompose(ha,ua,ii),ii.x===1&&ii.y===1&&ii.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ha,ua,ii.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},ji=new L,Vd=new Le,Hd=new Le,Dt=class extends fo{constructor(e=50,t=1,n=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=n,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=bs*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Gr*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return bs*2*Math.atan(Math.tan(Gr*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){ji.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(ji.x,ji.y).multiplyScalar(-e/ji.z),ji.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(ji.x,ji.y).multiplyScalar(-e/ji.z)}getViewSize(e,t){return this.getViewBounds(e,Vd,Hd),t.subVectors(Hd,Vd)}setViewOffset(e,t,n,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Gr*.5*this.fov)/this.zoom,n=2*t,s=this.aspect*n,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*n/c,s*=o.width/l,n*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Qc=class extends uo{constructor(){super(new Dt(50,1,.5,500)),this.isSpotLightShadow=!0,this.focus=1,this.aspect=1}updateMatrices(e){let t=this.camera,n=bs*2*e.angle*this.focus,s=this.mapSize.width/this.mapSize.height*this.aspect,r=e.distance||t.far;(n!==t.fov||s!==t.aspect||r!==t.far)&&(t.fov=n,t.aspect=s,t.far=r,t.updateProjectionMatrix()),super.updateMatrices(e)}copy(e){return super.copy(e),this.focus=e.focus,this}},po=class extends Cs{constructor(e,t,n=0,s=Math.PI/3,r=0,o=2){super(e,t),this.isSpotLight=!0,this.type="SpotLight",this.position.copy(It.DEFAULT_UP),this.updateMatrix(),this.target=new It,this.distance=n,this.angle=s,this.penumbra=r,this.decay=o,this.map=null,this.shadow=new Qc}get power(){return this.intensity*Math.PI}set power(e){this.intensity=e/Math.PI}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.angle=e.angle,this.penumbra=e.penumbra,this.decay=e.decay,this.target=e.target.clone(),this.map=e.map,this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.distance=this.distance,t.object.angle=this.angle,t.object.decay=this.decay,t.object.penumbra=this.penumbra,t.object.target=this.target.uuid,this.map&&this.map.isTexture&&(t.object.map=this.map.toJSON(e).uuid),t.object.shadow=this.shadow.toJSON(),t}},eh=class extends uo{constructor(){super(new Dt(90,1,.5,500)),this.isPointLightShadow=!0}},mo=class extends Cs{constructor(e,t,n=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=n,this.decay=s,this.shadow=new eh}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.distance=this.distance,t.object.decay=this.decay,t.object.shadow=this.shadow.toJSON(),t}},Fn=class extends fo{constructor(e=-1,t=1,n=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=n-e,o=n+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=u*this.view.offsetY,l=a-u*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},th=class extends uo{constructor(){super(new Fn(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},jn=class extends Cs{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(It.DEFAULT_UP),this.updateMatrix(),this.target=new It,this.shadow=new th}dispose(){super.dispose(),this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}};var ki=class{static extractUrlBase(e){let t=e.lastIndexOf("/");return t===-1?"./":e.slice(0,t+1)}static resolveURL(e,t){return typeof e!="string"||e===""?"":(/^https?:\/\//i.test(t)&&/^\//.test(e)&&(t=t.replace(/(^https?:\/\/[^\/]+).*/i,"$1")),/^(https?:)?\/\//i.test(e)||/^data:.*,.*$/i.test(e)||/^blob:.*$/i.test(e)?e:t+e)}},go=class extends Lt{constructor(){super(),this.isInstancedBufferGeometry=!0,this.type="InstancedBufferGeometry",this.instanceCount=1/0}copy(e){return super.copy(e),this.instanceCount=e.instanceCount,this}toJSON(){let e=super.toJSON();return e.instanceCount=this.instanceCount,e.isInstancedBufferGeometry=!0,e}};var Wc=new WeakMap,xo=class extends di{constructor(e){super(e),this.isImageBitmapLoader=!0,typeof createImageBitmap>"u"&&Ye("ImageBitmapLoader: createImageBitmap() not supported."),typeof fetch>"u"&&Ye("ImageBitmapLoader: fetch() not supported."),this.options={premultiplyAlpha:"none"},this._abortController=new AbortController}setOptions(e){return this.options=e,this}load(e,t,n,s){e===void 0&&(e=""),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let r=this,o=si.get(`image-bitmap:${e}`);if(o!==void 0){if(r.manager.itemStart(e),o.then){o.then(c=>{Wc.has(o)===!0?(s&&s(Wc.get(o)),r.manager.itemError(e),r.manager.itemEnd(e)):(t&&t(c),r.manager.itemEnd(e))});return}setTimeout(function(){t&&t(o),r.manager.itemEnd(e)},0);return}let a={};a.credentials=this.crossOrigin==="anonymous"?"same-origin":"include",a.headers=this.requestHeader,a.signal=typeof AbortSignal.any=="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal;let l=fetch(e,a).then(function(c){return c.blob()}).then(function(c){return createImageBitmap(c,Object.assign(r.options,{colorSpaceConversion:"none"}))}).then(function(c){si.add(`image-bitmap:${e}`,c),t&&t(c),r.manager.itemEnd(e)}).catch(function(c){s&&s(c),Wc.set(l,c),si.remove(`image-bitmap:${e}`),r.manager.itemError(e),r.manager.itemEnd(e)});si.add(`image-bitmap:${e}`,l),r.manager.itemStart(e)}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}};var tr=-90,nr=1,qa=class extends It{constructor(e,t,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new Dt(tr,nr,e,t);s.layers=this.layers,this.add(s);let r=new Dt(tr,nr,e,t);r.layers=this.layers,this.add(r);let o=new Dt(tr,nr,e,t);o.layers=this.layers,this.add(o);let a=new Dt(tr,nr,e,t);a.layers=this.layers,this.add(a);let l=new Dt(tr,nr,e,t);l.layers=this.layers,this.add(l);let c=new Dt(tr,nr,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[n,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Wn)n.up.set(0,1,0),n.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===rr)n.up.set(0,-1,0),n.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,u]=this.children,d=e.getRenderTarget(),h=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),x=e.xr.enabled;e.xr.enabled=!1;let g=n.texture.generateMipmaps;n.texture.generateMipmaps=!1;let m=!1;e.isWebGLRenderer===!0?m=e.state.buffers.depth.getReversed():m=e.reversedDepthBuffer,e.setRenderTarget(n,0,s),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,r),e.setRenderTarget(n,1,s),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(n,2,s),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(n,3,s),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(n,4,s),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),n.texture.generateMipmaps=g,e.setRenderTarget(n,5,s),m&&e.autoClear===!1&&e.clearDepth(),e.render(t,u),e.setRenderTarget(d,h,f),e.xr.enabled=x,n.texture.needsPMREMUpdate=!0}},Ya=class extends Dt{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e}};var Ph="\\[\\]\\.:\\/",q0=new RegExp("["+Ph+"]","g"),Ih="[^"+Ph+"]",Y0="[^"+Ph.replace("\\.","")+"]",j0=/((?:WC+[\/:])*)/.source.replace("WC",Ih),Z0=/(WCOD+)?/.source.replace("WCOD",Y0),K0=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Ih),J0=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Ih),$0=new RegExp("^"+j0+Z0+K0+J0+"$"),Q0=["material","materials","bones","map"],nh=class{constructor(e,t,n){let s=n||Ct.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let n=this._targetGroup.nCachedObjects_,s=this._bindings[n];s!==void 0&&s.getValue(e,t)}setValue(e,t){let n=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=n.length;s!==r;++s)n[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].unbind()}},Ct=class i{constructor(e,t,n){this.path=t,this.parsedPath=n||i.parseTrackName(t),this.node=i.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,n){return e&&e.isAnimationObjectGroup?new i.Composite(e,t,n):new i(e,t,n)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(q0,"")}static parseTrackName(e){let t=$0.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let n={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=n.nodeName&&n.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=n.nodeName.substring(s+1);Q0.indexOf(r)!==-1&&(n.nodeName=n.nodeName.substring(0,s),n.objectName=r)}if(n.propertyName===null||n.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return n}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let n=e.skeleton.getBoneByName(t);if(n!==void 0)return n}if(e.children){let n=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=n(a.children);if(l)return l}return null},s=n(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)e[t++]=n[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,n=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=i.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){Ye("PropertyBinding: No target node found for track: "+this.path+".");return}if(n){let c=t.objectIndex;switch(n){case"materials":if(!e.material){it("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){it("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){it("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===c){c=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){it("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){it("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[n]===void 0){it("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[n]}if(c!==void 0){if(e[c]===void 0){it("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;it("PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?a=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){it("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){it("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Ct.Composite=nh;Ct.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Ct.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Ct.prototype.GetterByBindingType=[Ct.prototype._getValue_direct,Ct.prototype._getValue_array,Ct.prototype._getValue_arrayElement,Ct.prototype._getValue_toArray];Ct.prototype.SetterByBindingTypeAndVersioning=[[Ct.prototype._setValue_direct,Ct.prototype._setValue_direct_setNeedsUpdate,Ct.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Ct.prototype._setValue_array,Ct.prototype._setValue_array_setNeedsUpdate,Ct.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Ct.prototype._setValue_arrayElement,Ct.prototype._setValue_arrayElement_setNeedsUpdate,Ct.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Ct.prototype._setValue_fromArray,Ct.prototype._setValue_fromArray_setNeedsUpdate,Ct.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var a1=new Float32Array(1);var vo=class extends Pi{constructor(e,t,n=1){super(e,t),this.isInstancedInterleavedBuffer=!0,this.meshPerAttribute=n}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}clone(e){let t=super.clone(e);return t.meshPerAttribute=this.meshPerAttribute,t}toJSON(e){let t=super.toJSON(e);return t.isInstancedInterleavedBuffer=!0,t.meshPerAttribute=this.meshPerAttribute,t}};var Gd=new rt,_o=class{constructor(e,t,n=0,s=1/0){this.ray=new ai(e,t),this.near=n,this.far=s,this.camera=null,this.layers=new cr,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,t.projectionMatrix.elements[14]).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):it("Raycaster: Unsupported camera type: "+t.type)}setFromXRController(e){return Gd.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(Gd),this}intersectObject(e,t=!0,n=[]){return ih(e,this,n,t),n.sort(Wd),n}intersectObjects(e,t=!0,n=[]){for(let s=0,r=e.length;s<r;s++)ih(e[s],this,n,t);return n.sort(Wd),n}};function Wd(i,e){return i.distance-e.distance}function ih(i,e,t,n){let s=!0;if(i.layers.test(e.layers)&&i.raycast(e,t)===!1&&(s=!1),s===!0&&n===!0){let r=i.children;for(let o=0,a=r.length;o<a;o++)ih(r[o],e,t,!0)}}var mr=class{constructor(e=1,t=0,n=0){this.radius=e,this.phi=t,this.theta=n}set(e,t,n){return this.radius=e,this.phi=t,this.theta=n,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=ht(this.phi,1e-6,Math.PI-1e-6),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,n){return this.radius=Math.sqrt(e*e+t*t+n*n),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,n),this.phi=Math.acos(ht(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};var sh=class i{static{i.prototype.isMatrix2=!0}constructor(e,t,n,s){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,n,s)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let n=0;n<4;n++)this.elements[n]=e[n+t];return this}set(e,t,n,s){let r=this.elements;return r[0]=e,r[2]=t,r[1]=n,r[3]=s,this}};var Ps=class extends es{constructor(e=10,t=10,n=4473924,s=8947848){n=new tt(n),s=new tt(s);let r=t/2,o=e/t,a=e/2,l=[],c=[];for(let h=0,f=0,x=-a;h<=t;h++,x+=o){l.push(-a,0,x,a,0,x),l.push(x,0,-a,x,0,a);let g=h===r?n:s;g.toArray(c,f),f+=3,g.toArray(c,f),f+=3,g.toArray(c,f),f+=3,g.toArray(c,f),f+=3}let u=new Lt;u.setAttribute("position",new _t(l,3)),u.setAttribute("color",new _t(c,3));let d=new ws({vertexColors:!0,toneMapped:!1});super(u,d),this.type="GridHelper"}dispose(){this.geometry.dispose(),this.material.dispose()}};var yo=class extends Yn{constructor(e,t=null){super(),this.object=e,this.domElement=t,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(e){if(e===void 0){Ye("Controls: connect() now requires an element.");return}this.domElement!==null&&this.disconnect(),this.domElement=e}disconnect(){}dispose(){}update(){}};function Rh(i,e,t,n){let s=eg(n);switch(t){case Mh:return i*e;case yr:return i*e/s.components*s.byteLength;case el:return i*e/s.components*s.byteLength;case ss:return i*e*2/s.components*s.byteLength;case tl:return i*e*2/s.components*s.byteLength;case Sh:return i*e*3/s.components*s.byteLength;case An:return i*e*4/s.components*s.byteLength;case nl:return i*e*4/s.components*s.byteLength;case So:case wo:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case To:case Eo:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case sl:case ol:return Math.max(i,16)*Math.max(e,8)/4;case il:case rl:return Math.max(i,8)*Math.max(e,8)/2;case al:case ll:case hl:case ul:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case cl:case Ao:case dl:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case fl:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case pl:return Math.floor((i+4)/5)*Math.floor((e+3)/4)*16;case ml:return Math.floor((i+4)/5)*Math.floor((e+4)/5)*16;case gl:return Math.floor((i+5)/6)*Math.floor((e+4)/5)*16;case xl:return Math.floor((i+5)/6)*Math.floor((e+5)/6)*16;case vl:return Math.floor((i+7)/8)*Math.floor((e+4)/5)*16;case _l:return Math.floor((i+7)/8)*Math.floor((e+5)/6)*16;case yl:return Math.floor((i+7)/8)*Math.floor((e+7)/8)*16;case bl:return Math.floor((i+9)/10)*Math.floor((e+4)/5)*16;case Ml:return Math.floor((i+9)/10)*Math.floor((e+5)/6)*16;case Sl:return Math.floor((i+9)/10)*Math.floor((e+7)/8)*16;case wl:return Math.floor((i+9)/10)*Math.floor((e+9)/10)*16;case Tl:return Math.floor((i+11)/12)*Math.floor((e+9)/10)*16;case El:return Math.floor((i+11)/12)*Math.floor((e+11)/12)*16;case Al:case Cl:case Pl:return Math.ceil(i/4)*Math.ceil(e/4)*16;case Il:case Rl:return Math.ceil(i/4)*Math.ceil(e/4)*8;case Co:case Ll:return Math.ceil(i/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function eg(i){switch(i){case xn:case vh:return{byteLength:1,components:1};case vr:case _h:case pi:return{byteLength:2,components:1};case $a:case Qa:return{byteLength:2,components:4};case Qn:case Ja:case En:return{byteLength:4,components:1};case yh:case bh:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"185"}}));typeof window<"u"&&(window.__THREE__?Ye("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="185");function ep(){let i=null,e=!1,t=null,n=null;function s(r,o){t(r,o),n=i.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&i!==null&&(n=i.requestAnimationFrame(s),e=!0)},stop:function(){i!==null&&i.cancelAnimationFrame(n),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){i=r}}}function ng(i){let e=new WeakMap;function t(a,l){let c=a.array,u=a.usage,d=c.byteLength,h=i.createBuffer();i.bindBuffer(l,h),i.bufferData(l,c,u),a.onUploadCallback();let f;if(c instanceof Float32Array)f=i.FLOAT;else if(typeof Float16Array<"u"&&c instanceof Float16Array)f=i.HALF_FLOAT;else if(c instanceof Uint16Array)a.isFloat16BufferAttribute?f=i.HALF_FLOAT:f=i.UNSIGNED_SHORT;else if(c instanceof Int16Array)f=i.SHORT;else if(c instanceof Uint32Array)f=i.UNSIGNED_INT;else if(c instanceof Int32Array)f=i.INT;else if(c instanceof Int8Array)f=i.BYTE;else if(c instanceof Uint8Array)f=i.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)f=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:h,type:f,bytesPerElement:c.BYTES_PER_ELEMENT,version:a.version,size:d}}function n(a,l,c){let u=l.array,d=l.updateRanges;if(i.bindBuffer(c,a),d.length===0)i.bufferSubData(c,0,u);else{d.sort((f,x)=>f.start-x.start);let h=0;for(let f=1;f<d.length;f++){let x=d[h],g=d[f];g.start<=x.start+x.count+1?x.count=Math.max(x.count,g.start+g.count-x.start):(++h,d[h]=g)}d.length=h+1;for(let f=0,x=d.length;f<x;f++){let g=d[f];i.bufferSubData(c,g.start*u.BYTES_PER_ELEMENT,u,g.start,g.count)}l.clearUpdateRanges()}l.onUploadCallback()}function s(a){return a.isInterleavedBufferAttribute&&(a=a.data),e.get(a)}function r(a){a.isInterleavedBufferAttribute&&(a=a.data);let l=e.get(a);l&&(i.deleteBuffer(l.buffer),e.delete(a))}function o(a,l){if(a.isInterleavedBufferAttribute&&(a=a.data),a.isGLBufferAttribute){let u=e.get(a);(!u||u.version<a.version)&&e.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}let c=e.get(a);if(c===void 0)e.set(a,t(a,l));else if(c.version<a.version){if(c.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(c.buffer,a,l),c.version=a.version}}return{get:s,remove:r,update:o}}var ig=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,sg=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,rg=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,og=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,ag=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,lg=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,cg=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT )
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN )
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,hg=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,ug=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,dg=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,fg=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,pg=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,mg=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,gg=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,xg=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,vg=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,_g=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,yg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,bg=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Mg=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,Sg=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,wg=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,Tg=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,Eg=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,Ag=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,Cg=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,Pg=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Ig=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Rg=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Lg=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Ng="gl_FragColor = linearToOutputTexel( gl_FragColor );",Dg=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,Ug=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,kg=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
#endif`,Fg=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Og=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS

		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Bg=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,zg=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Vg=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Hg=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Gg=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Wg=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,Xg=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,qg=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Yg=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,jg=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,Zg=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,Kg=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Jg=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,$g=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Qg=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,ex=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,tx=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
		vec3 iridescenceFresnelDielectric;
		vec3 iridescenceFresnelMetallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
vec3 BRDF_GGX_Multiscatter( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 singleScatter = BRDF_GGX( lightDir, viewDir, normal, material );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 dfgV = texture2D( dfgLUT, vec2( material.roughness, dotNV ) ).rg;
	vec2 dfgL = texture2D( dfgLUT, vec2( material.roughness, dotNL ) ).rg;
	vec3 FssEss_V = material.specularColorBlended * dfgV.x + material.specularF90 * dfgV.y;
	vec3 FssEss_L = material.specularColorBlended * dfgL.x + material.specularF90 * dfgL.y;
	float Ess_V = dfgV.x + dfgV.y;
	float Ess_L = dfgL.x + dfgL.y;
	float Ems_V = 1.0 - Ess_V;
	float Ems_L = 1.0 - Ess_L;
	vec3 Favg = material.specularColorBlended + ( 1.0 - material.specularColorBlended ) * 0.047619;
	vec3 Fms = FssEss_V * FssEss_L * Favg / ( 1.0 - Ems_V * Ems_L * Favg + EPSILON );
	float compensationFactor = Ems_V * Ems_L;
	vec3 multiScatter = Fms * compensationFactor;
	return singleScatter + multiScatter;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN

 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );

 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );

 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );

 		irradiance *= sheenEnergyComp;

 	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX_Multiscatter( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnelDielectric, material.roughness, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceFresnelMetallic, material.roughness, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( geometryNormal, geometryViewDir, material.diffuseColor, material.specularF90, material.roughness, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,nx=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( material.iridescenceFresnelDielectric, material.iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#ifdef USE_LIGHT_PROBES_GRID
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		irradiance += getLightProbeGridIrradiance( probeWorldPos, probeWorldNormal );
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,ix=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,sx=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,rx=`#ifdef USE_LIGHT_PROBES_GRID
uniform highp sampler3D probesSH;
uniform vec3 probesMin;
uniform vec3 probesMax;
uniform vec3 probesResolution;
vec3 getLightProbeGridIrradiance( vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 resMinusOne = res - 1.0;
	vec3 probeSpacing = gridRange / resMinusOne;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.0, 1.0 );
	uvw = uvw * resMinusOne / res + 0.5 / res;
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,ox=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,ax=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,lx=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,cx=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,hx=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,ux=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,dx=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,fx=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,px=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,mx=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,gx=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,xx=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,vx=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,_x=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,yx=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,bx=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,Mx=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,Sx=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,wx=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Tx=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,Ex=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,Ax=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Cx=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Px=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,Ix=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Rx=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Lx=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER

		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {

	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,Nx=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,Dx=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,Ux=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,kx=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Fx=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Ox=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Bx=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				float radius = shadowRadius * texelSize.x;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif

				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float dp = ( shadowCameraNear * ( shadowCameraFar - viewSpaceZ ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp -= shadowBias;
			#else
				float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp += shadowBias;
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			vec2 sample0 = vogelDiskSample( 0, 5, phi );
			vec2 sample1 = vogelDiskSample( 1, 5, phi );
			vec2 sample2 = vogelDiskSample( 2, 5, phi );
			vec2 sample3 = vogelDiskSample( 3, 5, phi );
			vec2 sample4 = vogelDiskSample( 4, 5, phi );
			shadow = (
				texture( shadowMap, vec4( bd3D + ( tangent * sample0.x + bitangent * sample0.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample1.x + bitangent * sample1.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample2.x + bitangent * sample2.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample3.x + bitangent * sample3.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample4.x + bitangent * sample4.y ) * texelSize, dp ) )
			) * 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,zx=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,Vx=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,Hx=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,Gx=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Wx=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,Xx=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,qx=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,Yx=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,jx=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Zx=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Kx=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,Jx=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,$x=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,Qx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,ev=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,tv=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,nv=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,iv=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,sv=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,rv=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,ov=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,av=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,lv=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,cv=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,hv=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,uv=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,dv=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,fv=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,pv=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,mv=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,gv=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,xv=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,vv=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,_v=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,yv=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,bv=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,Mv=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Sv=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,wv=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,Tv=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Ev=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Av=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,Cv=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN

		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;

 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Pv=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Iv=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Rv=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,Lv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Nv=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Dv=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Uv=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,kv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,ut={alphahash_fragment:ig,alphahash_pars_fragment:sg,alphamap_fragment:rg,alphamap_pars_fragment:og,alphatest_fragment:ag,alphatest_pars_fragment:lg,aomap_fragment:cg,aomap_pars_fragment:hg,batching_pars_vertex:ug,batching_vertex:dg,begin_vertex:fg,beginnormal_vertex:pg,bsdfs:mg,iridescence_fragment:gg,bumpmap_pars_fragment:xg,clipping_planes_fragment:vg,clipping_planes_pars_fragment:_g,clipping_planes_pars_vertex:yg,clipping_planes_vertex:bg,color_fragment:Mg,color_pars_fragment:Sg,color_pars_vertex:wg,color_vertex:Tg,common:Eg,cube_uv_reflection_fragment:Ag,defaultnormal_vertex:Cg,displacementmap_pars_vertex:Pg,displacementmap_vertex:Ig,emissivemap_fragment:Rg,emissivemap_pars_fragment:Lg,colorspace_fragment:Ng,colorspace_pars_fragment:Dg,envmap_fragment:Ug,envmap_common_pars_fragment:kg,envmap_pars_fragment:Fg,envmap_pars_vertex:Og,envmap_physical_pars_fragment:Zg,envmap_vertex:Bg,fog_vertex:zg,fog_pars_vertex:Vg,fog_fragment:Hg,fog_pars_fragment:Gg,gradientmap_pars_fragment:Wg,lightmap_pars_fragment:Xg,lights_lambert_fragment:qg,lights_lambert_pars_fragment:Yg,lights_pars_begin:jg,lights_toon_fragment:Kg,lights_toon_pars_fragment:Jg,lights_phong_fragment:$g,lights_phong_pars_fragment:Qg,lights_physical_fragment:ex,lights_physical_pars_fragment:tx,lights_fragment_begin:nx,lights_fragment_maps:ix,lights_fragment_end:sx,lightprobes_pars_fragment:rx,logdepthbuf_fragment:ox,logdepthbuf_pars_fragment:ax,logdepthbuf_pars_vertex:lx,logdepthbuf_vertex:cx,map_fragment:hx,map_pars_fragment:ux,map_particle_fragment:dx,map_particle_pars_fragment:fx,metalnessmap_fragment:px,metalnessmap_pars_fragment:mx,morphinstance_vertex:gx,morphcolor_vertex:xx,morphnormal_vertex:vx,morphtarget_pars_vertex:_x,morphtarget_vertex:yx,normal_fragment_begin:bx,normal_fragment_maps:Mx,normal_pars_fragment:Sx,normal_pars_vertex:wx,normal_vertex:Tx,normalmap_pars_fragment:Ex,clearcoat_normal_fragment_begin:Ax,clearcoat_normal_fragment_maps:Cx,clearcoat_pars_fragment:Px,iridescence_pars_fragment:Ix,opaque_fragment:Rx,packing:Lx,premultiplied_alpha_fragment:Nx,project_vertex:Dx,dithering_fragment:Ux,dithering_pars_fragment:kx,roughnessmap_fragment:Fx,roughnessmap_pars_fragment:Ox,shadowmap_pars_fragment:Bx,shadowmap_pars_vertex:zx,shadowmap_vertex:Vx,shadowmask_pars_fragment:Hx,skinbase_vertex:Gx,skinning_pars_vertex:Wx,skinning_vertex:Xx,skinnormal_vertex:qx,specularmap_fragment:Yx,specularmap_pars_fragment:jx,tonemapping_fragment:Zx,tonemapping_pars_fragment:Kx,transmission_fragment:Jx,transmission_pars_fragment:$x,uv_pars_fragment:Qx,uv_pars_vertex:ev,uv_vertex:tv,worldpos_vertex:nv,background_vert:iv,background_frag:sv,backgroundCube_vert:rv,backgroundCube_frag:ov,cube_vert:av,cube_frag:lv,depth_vert:cv,depth_frag:hv,distance_vert:uv,distance_frag:dv,equirect_vert:fv,equirect_frag:pv,linedashed_vert:mv,linedashed_frag:gv,meshbasic_vert:xv,meshbasic_frag:vv,meshlambert_vert:_v,meshlambert_frag:yv,meshmatcap_vert:bv,meshmatcap_frag:Mv,meshnormal_vert:Sv,meshnormal_frag:wv,meshphong_vert:Tv,meshphong_frag:Ev,meshphysical_vert:Av,meshphysical_frag:Cv,meshtoon_vert:Pv,meshtoon_frag:Iv,points_vert:Rv,points_frag:Lv,shadow_vert:Nv,shadow_frag:Dv,sprite_vert:Uv,sprite_frag:kv},Pe={common:{diffuse:{value:new tt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ot},alphaMap:{value:null},alphaMapTransform:{value:new ot},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ot}},envmap:{envMap:{value:null},envMapRotation:{value:new ot},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ot}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ot}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ot},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ot},normalScale:{value:new Le(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ot},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ot}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ot}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ot}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new tt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:null},probesMin:{value:new L},probesMax:{value:new L},probesResolution:{value:new L}},points:{diffuse:{value:new tt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ot},alphaTest:{value:0},uvTransform:{value:new ot}},sprite:{diffuse:{value:new tt(16777215)},opacity:{value:1},center:{value:new Le(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ot},alphaMap:{value:null},alphaMapTransform:{value:new ot},alphaTest:{value:0}}},gi={basic:{uniforms:sn([Pe.common,Pe.specularmap,Pe.envmap,Pe.aomap,Pe.lightmap,Pe.fog]),vertexShader:ut.meshbasic_vert,fragmentShader:ut.meshbasic_frag},lambert:{uniforms:sn([Pe.common,Pe.specularmap,Pe.envmap,Pe.aomap,Pe.lightmap,Pe.emissivemap,Pe.bumpmap,Pe.normalmap,Pe.displacementmap,Pe.fog,Pe.lights,{emissive:{value:new tt(0)},envMapIntensity:{value:1}}]),vertexShader:ut.meshlambert_vert,fragmentShader:ut.meshlambert_frag},phong:{uniforms:sn([Pe.common,Pe.specularmap,Pe.envmap,Pe.aomap,Pe.lightmap,Pe.emissivemap,Pe.bumpmap,Pe.normalmap,Pe.displacementmap,Pe.fog,Pe.lights,{emissive:{value:new tt(0)},specular:{value:new tt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:ut.meshphong_vert,fragmentShader:ut.meshphong_frag},standard:{uniforms:sn([Pe.common,Pe.envmap,Pe.aomap,Pe.lightmap,Pe.emissivemap,Pe.bumpmap,Pe.normalmap,Pe.displacementmap,Pe.roughnessmap,Pe.metalnessmap,Pe.fog,Pe.lights,{emissive:{value:new tt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:ut.meshphysical_vert,fragmentShader:ut.meshphysical_frag},toon:{uniforms:sn([Pe.common,Pe.aomap,Pe.lightmap,Pe.emissivemap,Pe.bumpmap,Pe.normalmap,Pe.displacementmap,Pe.gradientmap,Pe.fog,Pe.lights,{emissive:{value:new tt(0)}}]),vertexShader:ut.meshtoon_vert,fragmentShader:ut.meshtoon_frag},matcap:{uniforms:sn([Pe.common,Pe.bumpmap,Pe.normalmap,Pe.displacementmap,Pe.fog,{matcap:{value:null}}]),vertexShader:ut.meshmatcap_vert,fragmentShader:ut.meshmatcap_frag},points:{uniforms:sn([Pe.points,Pe.fog]),vertexShader:ut.points_vert,fragmentShader:ut.points_frag},dashed:{uniforms:sn([Pe.common,Pe.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:ut.linedashed_vert,fragmentShader:ut.linedashed_frag},depth:{uniforms:sn([Pe.common,Pe.displacementmap]),vertexShader:ut.depth_vert,fragmentShader:ut.depth_frag},normal:{uniforms:sn([Pe.common,Pe.bumpmap,Pe.normalmap,Pe.displacementmap,{opacity:{value:1}}]),vertexShader:ut.meshnormal_vert,fragmentShader:ut.meshnormal_frag},sprite:{uniforms:sn([Pe.sprite,Pe.fog]),vertexShader:ut.sprite_vert,fragmentShader:ut.sprite_frag},background:{uniforms:{uvTransform:{value:new ot},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:ut.background_vert,fragmentShader:ut.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new ot}},vertexShader:ut.backgroundCube_vert,fragmentShader:ut.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:ut.cube_vert,fragmentShader:ut.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:ut.equirect_vert,fragmentShader:ut.equirect_frag},distance:{uniforms:sn([Pe.common,Pe.displacementmap,{referencePosition:{value:new L},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:ut.distance_vert,fragmentShader:ut.distance_frag},shadow:{uniforms:sn([Pe.lights,Pe.fog,{color:{value:new tt(0)},opacity:{value:1}}]),vertexShader:ut.shadow_vert,fragmentShader:ut.shadow_frag}};gi.physical={uniforms:sn([gi.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ot},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ot},clearcoatNormalScale:{value:new Le(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ot},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ot},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ot},sheen:{value:0},sheenColor:{value:new tt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ot},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ot},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ot},transmissionSamplerSize:{value:new Le},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ot},attenuationDistance:{value:0},attenuationColor:{value:new tt(0)},specularColor:{value:new tt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ot},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ot},anisotropyVector:{value:new Le},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ot}}]),vertexShader:ut.meshphysical_vert,fragmentShader:ut.meshphysical_frag};var kl={r:0,b:0,g:0},Fv=new rt,tp=new ot;tp.set(-1,0,0,0,1,0,0,0,1);function Ov(i,e,t,n,s,r){let o=new tt(0),a=s===!0?0:1,l,c,u=null,d=0,h=null;function f(w){let E=w.isScene===!0?w.background:null;if(E&&E.isTexture){let b=w.backgroundBlurriness>0;E=e.get(E,b)}return E}function x(w){let E=!1,b=f(w);b===null?m(o,a):b&&b.isColor&&(m(b,1),E=!0);let M=i.xr.getEnvironmentBlendMode();M==="additive"?t.buffers.color.setClear(0,0,0,1,r):M==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,r),(i.autoClear||E)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function g(w,E){let b=f(E);b&&(b.isCubeTexture||b.mapping===Mo)?(c===void 0&&(c=new wt(new ci(1,1,1),new cn({name:"BackgroundCubeMaterial",uniforms:Ns(gi.backgroundCube.uniforms),vertexShader:gi.backgroundCube.vertexShader,fragmentShader:gi.backgroundCube.fragmentShader,side:hn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(M,v,S){this.matrixWorld.copyPosition(S.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),n.update(c)),c.material.uniforms.envMap.value=b,c.material.uniforms.backgroundBlurriness.value=E.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=E.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(Fv.makeRotationFromEuler(E.backgroundRotation)).transpose(),b.isCubeTexture&&b.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply(tp),c.material.toneMapped=ft.getTransfer(b.colorSpace)!==yt,(u!==b||d!==b.version||h!==i.toneMapping)&&(c.material.needsUpdate=!0,u=b,d=b.version,h=i.toneMapping),c.layers.enableAll(),w.unshift(c,c.geometry,c.material,0,0,null)):b&&b.isTexture&&(l===void 0&&(l=new wt(new ro(2,2),new cn({name:"BackgroundMaterial",uniforms:Ns(gi.background.uniforms),vertexShader:gi.background.vertexShader,fragmentShader:gi.background.fragmentShader,side:qn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),Object.defineProperty(l.material,"map",{get:function(){return this.uniforms.t2D.value}}),n.update(l)),l.material.uniforms.t2D.value=b,l.material.uniforms.backgroundIntensity.value=E.backgroundIntensity,l.material.toneMapped=ft.getTransfer(b.colorSpace)!==yt,b.matrixAutoUpdate===!0&&b.updateMatrix(),l.material.uniforms.uvTransform.value.copy(b.matrix),(u!==b||d!==b.version||h!==i.toneMapping)&&(l.material.needsUpdate=!0,u=b,d=b.version,h=i.toneMapping),l.layers.enableAll(),w.unshift(l,l.geometry,l.material,0,0,null))}function m(w,E){w.getRGB(kl,Ch(i)),t.buffers.color.setClear(kl.r,kl.g,kl.b,E,r)}function p(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0)}return{getClearColor:function(){return o},setClearColor:function(w,E=1){o.set(w),a=E,m(o,a)},getClearAlpha:function(){return a},setClearAlpha:function(w){a=w,m(o,a)},render:x,addToRenderList:g,dispose:p}}function Bv(i,e){let t=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},s=h(null),r=s,o=!1;function a(P,I,N,V,B){let j=!1,G=d(P,V,N,I);r!==G&&(r=G,c(r.object)),j=f(P,V,N,B),j&&x(P,V,N,B),B!==null&&e.update(B,i.ELEMENT_ARRAY_BUFFER),(j||o)&&(o=!1,b(P,I,N,V),B!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,e.get(B).buffer))}function l(){return i.createVertexArray()}function c(P){return i.bindVertexArray(P)}function u(P){return i.deleteVertexArray(P)}function d(P,I,N,V){let B=V.wireframe===!0,j=n[I.id];j===void 0&&(j={},n[I.id]=j);let G=P.isInstancedMesh===!0?P.id:0,te=j[G];te===void 0&&(te={},j[G]=te);let D=te[N.id];D===void 0&&(D={},te[N.id]=D);let se=D[B];return se===void 0&&(se=h(l()),D[B]=se),se}function h(P){let I=[],N=[],V=[];for(let B=0;B<t;B++)I[B]=0,N[B]=0,V[B]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:I,enabledAttributes:N,attributeDivisors:V,object:P,attributes:{},index:null}}function f(P,I,N,V){let B=r.attributes,j=I.attributes,G=0,te=N.getAttributes();for(let D in te)if(te[D].location>=0){let re=B[D],fe=j[D];if(fe===void 0&&(D==="instanceMatrix"&&P.instanceMatrix&&(fe=P.instanceMatrix),D==="instanceColor"&&P.instanceColor&&(fe=P.instanceColor)),re===void 0||re.attribute!==fe||fe&&re.data!==fe.data)return!0;G++}return r.attributesNum!==G||r.index!==V}function x(P,I,N,V){let B={},j=I.attributes,G=0,te=N.getAttributes();for(let D in te)if(te[D].location>=0){let re=j[D];re===void 0&&(D==="instanceMatrix"&&P.instanceMatrix&&(re=P.instanceMatrix),D==="instanceColor"&&P.instanceColor&&(re=P.instanceColor));let fe={};fe.attribute=re,re&&re.data&&(fe.data=re.data),B[D]=fe,G++}r.attributes=B,r.attributesNum=G,r.index=V}function g(){let P=r.newAttributes;for(let I=0,N=P.length;I<N;I++)P[I]=0}function m(P){p(P,0)}function p(P,I){let N=r.newAttributes,V=r.enabledAttributes,B=r.attributeDivisors;N[P]=1,V[P]===0&&(i.enableVertexAttribArray(P),V[P]=1),B[P]!==I&&(i.vertexAttribDivisor(P,I),B[P]=I)}function w(){let P=r.newAttributes,I=r.enabledAttributes;for(let N=0,V=I.length;N<V;N++)I[N]!==P[N]&&(i.disableVertexAttribArray(N),I[N]=0)}function E(P,I,N,V,B,j,G){G===!0?i.vertexAttribIPointer(P,I,N,B,j):i.vertexAttribPointer(P,I,N,V,B,j)}function b(P,I,N,V){g();let B=V.attributes,j=N.getAttributes(),G=I.defaultAttributeValues;for(let te in j){let D=j[te];if(D.location>=0){let se=B[te];if(se===void 0&&(te==="instanceMatrix"&&P.instanceMatrix&&(se=P.instanceMatrix),te==="instanceColor"&&P.instanceColor&&(se=P.instanceColor)),se!==void 0){let re=se.normalized,fe=se.itemSize,We=e.get(se);if(We===void 0)continue;let ce=We.buffer,Ee=We.type,J=We.bytesPerElement,ne=Ee===i.INT||Ee===i.UNSIGNED_INT||se.gpuType===Ja;if(se.isInterleavedBufferAttribute){let q=se.data,oe=q.stride,_e=se.offset;if(q.isInstancedInterleavedBuffer){for(let ge=0;ge<D.locationSize;ge++)p(D.location+ge,q.meshPerAttribute);P.isInstancedMesh!==!0&&V._maxInstanceCount===void 0&&(V._maxInstanceCount=q.meshPerAttribute*q.count)}else for(let ge=0;ge<D.locationSize;ge++)m(D.location+ge);i.bindBuffer(i.ARRAY_BUFFER,ce);for(let ge=0;ge<D.locationSize;ge++)E(D.location+ge,fe/D.locationSize,Ee,re,oe*J,(_e+fe/D.locationSize*ge)*J,ne)}else{if(se.isInstancedBufferAttribute){for(let q=0;q<D.locationSize;q++)p(D.location+q,se.meshPerAttribute);P.isInstancedMesh!==!0&&V._maxInstanceCount===void 0&&(V._maxInstanceCount=se.meshPerAttribute*se.count)}else for(let q=0;q<D.locationSize;q++)m(D.location+q);i.bindBuffer(i.ARRAY_BUFFER,ce);for(let q=0;q<D.locationSize;q++)E(D.location+q,fe/D.locationSize,Ee,re,fe*J,fe/D.locationSize*q*J,ne)}}else if(G!==void 0){let re=G[te];if(re!==void 0)switch(re.length){case 2:i.vertexAttrib2fv(D.location,re);break;case 3:i.vertexAttrib3fv(D.location,re);break;case 4:i.vertexAttrib4fv(D.location,re);break;default:i.vertexAttrib1fv(D.location,re)}}}}w()}function M(){T();for(let P in n){let I=n[P];for(let N in I){let V=I[N];for(let B in V){let j=V[B];for(let G in j)u(j[G].object),delete j[G];delete V[B]}}delete n[P]}}function v(P){if(n[P.id]===void 0)return;let I=n[P.id];for(let N in I){let V=I[N];for(let B in V){let j=V[B];for(let G in j)u(j[G].object),delete j[G];delete V[B]}}delete n[P.id]}function S(P){for(let I in n){let N=n[I];for(let V in N){let B=N[V];if(B[P.id]===void 0)continue;let j=B[P.id];for(let G in j)u(j[G].object),delete j[G];delete B[P.id]}}}function y(P){for(let I in n){let N=n[I],V=P.isInstancedMesh===!0?P.id:0,B=N[V];if(B!==void 0){for(let j in B){let G=B[j];for(let te in G)u(G[te].object),delete G[te];delete B[j]}delete N[V],Object.keys(N).length===0&&delete n[I]}}}function T(){R(),o=!0,r!==s&&(r=s,c(r.object))}function R(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:T,resetDefaultState:R,dispose:M,releaseStatesOfGeometry:v,releaseStatesOfObject:y,releaseStatesOfProgram:S,initAttributes:g,enableAttribute:m,disableUnusedAttributes:w}}function zv(i,e,t){let n;function s(l){n=l}function r(l,c){i.drawArrays(n,l,c),t.update(c,n,1)}function o(l,c,u){u!==0&&(i.drawArraysInstanced(n,l,c,u),t.update(c,n,u))}function a(l,c,u){if(u===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,l,0,c,0,u);let h=0;for(let f=0;f<u;f++)h+=c[f];t.update(h,n,1)}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=a}function Vv(i,e,t,n){let s;function r(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){let S=e.get("EXT_texture_filter_anisotropic");s=i.getParameter(S.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(S){return!(S!==An&&n.convert(S)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(S){let y=S===pi&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(S!==xn&&n.convert(S)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE)&&S!==En&&!y)}function l(S){if(S==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";S="mediump"}return S==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",u=l(c);u!==c&&(Ye("WebGLRenderer:",c,"not supported, using",u,"instead."),c=u);let d=t.logarithmicDepthBuffer===!0,h=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control");t.reversedDepthBuffer===!0&&h===!1&&Ye("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.");let f=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),x=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),g=i.getParameter(i.MAX_TEXTURE_SIZE),m=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),p=i.getParameter(i.MAX_VERTEX_ATTRIBS),w=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),E=i.getParameter(i.MAX_VARYING_VECTORS),b=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),M=i.getParameter(i.MAX_SAMPLES),v=i.getParameter(i.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:l,textureFormatReadable:o,textureTypeReadable:a,precision:c,logarithmicDepthBuffer:d,reversedDepthBuffer:h,maxTextures:f,maxVertexTextures:x,maxTextureSize:g,maxCubemapSize:m,maxAttributes:p,maxVertexUniforms:w,maxVaryings:E,maxFragmentUniforms:b,maxSamples:M,samples:v}}function Hv(i){let e=this,t=null,n=0,s=!1,r=!1,o=new Nn,a=new ot,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(d,h){let f=d.length!==0||h||n!==0||s;return s=h,n=d.length,f},this.beginShadows=function(){r=!0,u(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(d,h){t=u(d,h,0)},this.setState=function(d,h,f){let x=d.clippingPlanes,g=d.clipIntersection,m=d.clipShadows,p=i.get(d);if(!s||x===null||x.length===0||r&&!m)r?u(null):c();else{let w=r?0:n,E=w*4,b=p.clippingState||null;l.value=b,b=u(x,h,E,f);for(let M=0;M!==E;++M)b[M]=t[M];p.clippingState=b,this.numIntersection=g?this.numPlanes:0,this.numPlanes+=w}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=n>0),e.numPlanes=n,e.numIntersection=0}function u(d,h,f,x){let g=d!==null?d.length:0,m=null;if(g!==0){if(m=l.value,x!==!0||m===null){let p=f+g*4,w=h.matrixWorldInverse;a.getNormalMatrix(w),(m===null||m.length<p)&&(m=new Float32Array(p));for(let E=0,b=f;E!==g;++E,b+=4)o.copy(d[E]).applyMatrix4(w,a),o.normal.toArray(m,b),m[b+3]=o.constant}l.value=m,l.needsUpdate=!0}return e.numPlanes=g,e.numIntersection=0,m}}var rs=4,Lf=[.125,.215,.35,.446,.526,.582],Ds=20,Gv=256,Io=new Fn,Nf=new tt,Lh=null,Nh=0,Dh=0,Uh=!1,Wv=new L,Ol=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._sizeLods=[],this._sigmas=[],this._lodMeshes=[],this._backgroundBox=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null}fromScene(e,t=0,n=.1,s=100,r={}){let{size:o=256,position:a=Wv}=r;Lh=this._renderer.getRenderTarget(),Nh=this._renderer.getActiveCubeFace(),Dh=this._renderer.getActiveMipmapLevel(),Uh=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(o);let l=this._allocateTargets();return l.depthBuffer=!0,this._sceneToCubeUV(e,n,s,l,a),t>0&&this._blur(l,0,0,t),this._applyPMREM(l),this._cleanup(l),l}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=kf(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Uf(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._backgroundBox!==null&&(this._backgroundBox.geometry.dispose(),this._backgroundBox.material.dispose())}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodMeshes.length;e++)this._lodMeshes[e].geometry.dispose()}_cleanup(e){this._renderer.setRenderTarget(Lh,Nh,Dh),this._renderer.xr.enabled=Uh,e.scissorTest=!1,Mr(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===ns||e.mapping===Is?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Lh=this._renderer.getRenderTarget(),Nh=this._renderer.getActiveCubeFace(),Dh=this._renderer.getActiveMipmapLevel(),Uh=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;let n=t||this._allocateTargets();return this._textureToCubeUV(e,n),this._applyPMREM(n),this._cleanup(n),n}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,n={magFilter:Ot,minFilter:Ot,generateMipmaps:!1,type:pi,format:An,colorSpace:an,depthBuffer:!1},s=Df(e,t,n);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Df(e,t,n);let{_lodMax:r}=this;({lodMeshes:this._lodMeshes,sizeLods:this._sizeLods,sigmas:this._sigmas}=Xv(r)),this._blurMaterial=Yv(r,e,t),this._ggxMaterial=qv(r,e,t)}return s}_compileMaterial(e){let t=new wt(new Lt,e);this._renderer.compile(t,Io)}_sceneToCubeUV(e,t,n,s,r){let l=new Dt(90,1,t,n),c=[1,-1,1,1,1,1],u=[1,1,1,-1,-1,-1],d=this._renderer,h=d.autoClear,f=d.toneMapping;d.getClearColor(Nf),d.toneMapping=Jn,d.autoClear=!1,d.state.buffers.depth.getReversed()&&(d.setRenderTarget(s),d.clearDepth(),d.setRenderTarget(null)),this._backgroundBox===null&&(this._backgroundBox=new wt(new ci,new wn({name:"PMREM.Background",side:hn,depthWrite:!1,depthTest:!1})));let g=this._backgroundBox,m=g.material,p=!1,w=e.background;w?w.isColor&&(m.color.copy(w),e.background=null,p=!0):(m.color.copy(Nf),p=!0);for(let E=0;E<6;E++){let b=E%3;b===0?(l.up.set(0,c[E],0),l.position.set(r.x,r.y,r.z),l.lookAt(r.x+u[E],r.y,r.z)):b===1?(l.up.set(0,0,c[E]),l.position.set(r.x,r.y,r.z),l.lookAt(r.x,r.y+u[E],r.z)):(l.up.set(0,c[E],0),l.position.set(r.x,r.y,r.z),l.lookAt(r.x,r.y,r.z+u[E]));let M=this._cubeSize;Mr(s,b*M,E>2?M:0,M,M),d.setRenderTarget(s),p&&d.render(g,l),d.render(e,l)}d.toneMapping=f,d.autoClear=h,e.background=w}_textureToCubeUV(e,t){let n=this._renderer,s=e.mapping===ns||e.mapping===Is;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=kf()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Uf());let r=s?this._cubemapMaterial:this._equirectMaterial,o=this._lodMeshes[0];o.material=r;let a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;Mr(t,0,0,3*l,2*l),n.setRenderTarget(t),n.render(o,Io)}_applyPMREM(e){let t=this._renderer,n=t.autoClear;t.autoClear=!1;let s=this._lodMeshes.length;for(let r=1;r<s;r++)this._applyGGXFilter(e,r-1,r);t.autoClear=n}_applyGGXFilter(e,t,n){let s=this._renderer,r=this._pingPongRenderTarget,o=this._ggxMaterial,a=this._lodMeshes[n];a.material=o;let l=o.uniforms,c=n/(this._lodMeshes.length-1),u=t/(this._lodMeshes.length-1),d=Math.sqrt(c*c-u*u),h=0+c*1.25,f=d*h,{_lodMax:x}=this,g=this._sizeLods[n],m=3*g*(n>x-rs?n-x+rs:0),p=4*(this._cubeSize-g);l.envMap.value=e.texture,l.roughness.value=f,l.mipInt.value=x-t,Mr(r,m,p,3*g,2*g),s.setRenderTarget(r),s.render(a,Io),l.envMap.value=r.texture,l.roughness.value=0,l.mipInt.value=x-n,Mr(e,m,p,3*g,2*g),s.setRenderTarget(e),s.render(a,Io)}_blur(e,t,n,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,n,s,"latitudinal",r),this._halfBlur(o,e,n,n,s,"longitudinal",r)}_halfBlur(e,t,n,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&it("blur direction must be either latitudinal or longitudinal!");let u=3,d=this._lodMeshes[s];d.material=c;let h=c.uniforms,f=this._sizeLods[n]-1,x=isFinite(r)?Math.PI/(2*f):2*Math.PI/(2*Ds-1),g=r/x,m=isFinite(r)?1+Math.floor(u*g):Ds;m>Ds&&Ye(`sigmaRadians, ${r}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${Ds}`);let p=[],w=0;for(let S=0;S<Ds;++S){let y=S/g,T=Math.exp(-y*y/2);p.push(T),S===0?w+=T:S<m&&(w+=2*T)}for(let S=0;S<p.length;S++)p[S]=p[S]/w;h.envMap.value=e.texture,h.samples.value=m,h.weights.value=p,h.latitudinal.value=o==="latitudinal",a&&(h.poleAxis.value=a);let{_lodMax:E}=this;h.dTheta.value=x,h.mipInt.value=E-n;let b=this._sizeLods[s],M=3*b*(s>E-rs?s-E+rs:0),v=4*(this._cubeSize-b);Mr(t,M,v,3*b,2*b),l.setRenderTarget(t),l.render(d,Io)}};function Xv(i){let e=[],t=[],n=[],s=i,r=i-rs+1+Lf.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);e.push(a);let l=1/a;o>i-rs?l=Lf[o-i+rs-1]:o===0&&(l=0),t.push(l);let c=1/(a-2),u=-c,d=1+c,h=[u,u,d,u,d,d,u,u,d,d,u,d],f=6,x=6,g=3,m=2,p=1,w=new Float32Array(g*x*f),E=new Float32Array(m*x*f),b=new Float32Array(p*x*f);for(let v=0;v<f;v++){let S=v%3*2/3-1,y=v>2?0:-1,T=[S,y,0,S+2/3,y,0,S+2/3,y+1,0,S,y,0,S+2/3,y+1,0,S,y+1,0];w.set(T,g*x*v),E.set(h,m*x*v);let R=[v,v,v,v,v,v];b.set(R,p*x*v)}let M=new Lt;M.setAttribute("position",new Ht(w,g)),M.setAttribute("uv",new Ht(E,m)),M.setAttribute("faceIndex",new Ht(b,p)),n.push(new wt(M,null)),s>rs&&s--}return{lodMeshes:n,sizeLods:e,sigmas:t}}function Df(i,e,t){let n=new ln(i,e,t);return n.texture.mapping=Mo,n.texture.name="PMREM.cubeUv",n.scissorTest=!0,n}function Mr(i,e,t,n,s){i.viewport.set(e,t,n,s),i.scissor.set(e,t,n,s)}function qv(i,e,t){return new cn({name:"PMREMGGXConvolution",defines:{GGX_SAMPLES:Gv,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},roughness:{value:0},mipInt:{value:0}},vertexShader:zl(),fragmentShader:`

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float roughness;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359

			// Van der Corput radical inverse
			float radicalInverse_VdC(uint bits) {
				bits = (bits << 16u) | (bits >> 16u);
				bits = ((bits & 0x55555555u) << 1u) | ((bits & 0xAAAAAAAAu) >> 1u);
				bits = ((bits & 0x33333333u) << 2u) | ((bits & 0xCCCCCCCCu) >> 2u);
				bits = ((bits & 0x0F0F0F0Fu) << 4u) | ((bits & 0xF0F0F0F0u) >> 4u);
				bits = ((bits & 0x00FF00FFu) << 8u) | ((bits & 0xFF00FF00u) >> 8u);
				return float(bits) * 2.3283064365386963e-10; // / 0x100000000
			}

			// Hammersley sequence
			vec2 hammersley(uint i, uint N) {
				return vec2(float(i) / float(N), radicalInverse_VdC(i));
			}

			// GGX VNDF importance sampling (Eric Heitz 2018)
			// "Sampling the GGX Distribution of Visible Normals"
			// https://jcgt.org/published/0007/04/01/
			vec3 importanceSampleGGX_VNDF(vec2 Xi, vec3 V, float roughness) {
				float alpha = roughness * roughness;

				// Section 4.1: Orthonormal basis
				vec3 T1 = vec3(1.0, 0.0, 0.0);
				vec3 T2 = cross(V, T1);

				// Section 4.2: Parameterization of projected area
				float r = sqrt(Xi.x);
				float phi = 2.0 * PI * Xi.y;
				float t1 = r * cos(phi);
				float t2 = r * sin(phi);
				float s = 0.5 * (1.0 + V.z);
				t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;

				// Section 4.3: Reprojection onto hemisphere
				vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * V;

				// Section 3.4: Transform back to ellipsoid configuration
				return normalize(vec3(alpha * Nh.x, alpha * Nh.y, max(0.0, Nh.z)));
			}

			void main() {
				vec3 N = normalize(vOutputDirection);
				vec3 V = N; // Assume view direction equals normal for pre-filtering

				vec3 prefilteredColor = vec3(0.0);
				float totalWeight = 0.0;

				// For very low roughness, just sample the environment directly
				if (roughness < 0.001) {
					gl_FragColor = vec4(bilinearCubeUV(envMap, N, mipInt), 1.0);
					return;
				}

				// Tangent space basis for VNDF sampling
				vec3 up = abs(N.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
				vec3 tangent = normalize(cross(up, N));
				vec3 bitangent = cross(N, tangent);

				for(uint i = 0u; i < uint(GGX_SAMPLES); i++) {
					vec2 Xi = hammersley(i, uint(GGX_SAMPLES));

					// For PMREM, V = N, so in tangent space V is always (0, 0, 1)
					vec3 H_tangent = importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness);

					// Transform H back to world space
					vec3 H = normalize(tangent * H_tangent.x + bitangent * H_tangent.y + N * H_tangent.z);
					vec3 L = normalize(2.0 * dot(V, H) * H - V);

					float NdotL = max(dot(N, L), 0.0);

					if(NdotL > 0.0) {
						// Sample environment at fixed mip level
						// VNDF importance sampling handles the distribution filtering
						vec3 sampleColor = bilinearCubeUV(envMap, L, mipInt);

						// Weight by NdotL for the split-sum approximation
						// VNDF PDF naturally accounts for the visible microfacet distribution
						prefilteredColor += sampleColor * NdotL;
						totalWeight += NdotL;
					}
				}

				if (totalWeight > 0.0) {
					prefilteredColor = prefilteredColor / totalWeight;
				}

				gl_FragColor = vec4(prefilteredColor, 1.0);
			}
		`,blending:fi,depthTest:!1,depthWrite:!1})}function Yv(i,e,t){let n=new Float32Array(Ds),s=new L(0,1,0);return new cn({name:"SphericalGaussianBlur",defines:{n:Ds,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:n},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:zl(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:fi,depthTest:!1,depthWrite:!1})}function Uf(){return new cn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:zl(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:fi,depthTest:!1,depthWrite:!1})}function kf(){return new cn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:zl(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:fi,depthTest:!1,depthWrite:!1})}function zl(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}var Bl=class extends ln{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},s=[n,n,n,n,n,n];this.texture=new eo(s),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new ci(5,5,5),r=new cn({name:"CubemapFromEquirect",uniforms:Ns(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:hn,blending:fi});r.uniforms.tEquirect.value=t;let o=new wt(s,r),a=t.minFilter;return t.minFilter===$n&&(t.minFilter=Ot),new qa(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,n=!0,s=!0){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,n,s);e.setRenderTarget(r)}};function jv(i){let e=new WeakMap,t=new WeakMap,n=null;function s(h,f=!1){return h==null?null:f?o(h):r(h)}function r(h){if(h&&h.isTexture){let f=h.mapping;if(f===ja||f===Za)if(e.has(h)){let x=e.get(h).texture;return a(x,h.mapping)}else{let x=h.image;if(x&&x.height>0){let g=new Bl(x.height);return g.fromEquirectangularTexture(i,h),e.set(h,g),h.addEventListener("dispose",c),a(g.texture,h.mapping)}else return null}}return h}function o(h){if(h&&h.isTexture){let f=h.mapping,x=f===ja||f===Za,g=f===ns||f===Is;if(x||g){let m=t.get(h),p=m!==void 0?m.texture.pmremVersion:0;if(h.isRenderTargetTexture&&h.pmremVersion!==p)return n===null&&(n=new Ol(i)),m=x?n.fromEquirectangular(h,m):n.fromCubemap(h,m),m.texture.pmremVersion=h.pmremVersion,t.set(h,m),m.texture;if(m!==void 0)return m.texture;{let w=h.image;return x&&w&&w.height>0||g&&w&&l(w)?(n===null&&(n=new Ol(i)),m=x?n.fromEquirectangular(h):n.fromCubemap(h),m.texture.pmremVersion=h.pmremVersion,t.set(h,m),h.addEventListener("dispose",u),m.texture):null}}}return h}function a(h,f){return f===ja?h.mapping=ns:f===Za&&(h.mapping=Is),h}function l(h){let f=0,x=6;for(let g=0;g<x;g++)h[g]!==void 0&&f++;return f===x}function c(h){let f=h.target;f.removeEventListener("dispose",c);let x=e.get(f);x!==void 0&&(e.delete(f),x.dispose())}function u(h){let f=h.target;f.removeEventListener("dispose",u);let x=t.get(f);x!==void 0&&(t.delete(f),x.dispose())}function d(){e=new WeakMap,t=new WeakMap,n!==null&&(n.dispose(),n=null)}return{get:s,dispose:d}}function Zv(i){let e={};function t(n){if(e[n]!==void 0)return e[n];let s=i.getExtension(n);return e[n]=s,s}return{has:function(n){return t(n)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(n){let s=t(n);return s===null&&gs("WebGLRenderer: "+n+" extension not supported."),s}}}function Kv(i,e,t,n){let s={},r=new WeakMap;function o(d){let h=d.target;h.index!==null&&e.remove(h.index);for(let x in h.attributes)e.remove(h.attributes[x]);h.removeEventListener("dispose",o),delete s[h.id];let f=r.get(h);f&&(e.remove(f),r.delete(h)),n.releaseStatesOfGeometry(h),h.isInstancedBufferGeometry===!0&&delete h._maxInstanceCount,t.memory.geometries--}function a(d,h){return s[h.id]===!0||(h.addEventListener("dispose",o),s[h.id]=!0,t.memory.geometries++),h}function l(d){let h=d.attributes;for(let f in h)e.update(h[f],i.ARRAY_BUFFER)}function c(d){let h=[],f=d.index,x=d.attributes.position,g=0;if(x===void 0)return;if(f!==null){let w=f.array;g=f.version;for(let E=0,b=w.length;E<b;E+=3){let M=w[E+0],v=w[E+1],S=w[E+2];h.push(M,v,v,S,S,M)}}else{let w=x.array;g=x.version;for(let E=0,b=w.length/3-1;E<b;E+=3){let M=E+0,v=E+1,S=E+2;h.push(M,v,v,S,S,M)}}let m=new(x.count>=65535?Kr:Ms)(h,1);m.version=g;let p=r.get(d);p&&e.remove(p),r.set(d,m)}function u(d){let h=r.get(d);if(h){let f=d.index;f!==null&&h.version<f.version&&c(d)}else c(d);return r.get(d)}return{get:a,update:l,getWireframeAttribute:u}}function Jv(i,e,t){let n;function s(d){n=d}let r,o;function a(d){r=d.type,o=d.bytesPerElement}function l(d,h){i.drawElements(n,h,r,d*o),t.update(h,n,1)}function c(d,h,f){f!==0&&(i.drawElementsInstanced(n,h,r,d*o,f),t.update(h,n,f))}function u(d,h,f){if(f===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,h,0,r,d,0,f);let g=0;for(let m=0;m<f;m++)g+=h[m];t.update(g,n,1)}this.setMode=s,this.setIndex=a,this.render=l,this.renderInstances=c,this.renderMultiDraw=u}function $v(i){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function n(r,o,a){switch(t.calls++,o){case i.TRIANGLES:t.triangles+=a*(r/3);break;case i.LINES:t.lines+=a*(r/2);break;case i.LINE_STRIP:t.lines+=a*(r-1);break;case i.LINE_LOOP:t.lines+=a*r;break;case i.POINTS:t.points+=a*r;break;default:it("WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:n}}function Qv(i,e,t){let n=new WeakMap,s=new Mt;function r(o,a,l){let c=o.morphTargetInfluences,u=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,d=u!==void 0?u.length:0,h=n.get(a);if(h===void 0||h.count!==d){let T=function(){S.dispose(),n.delete(a),a.removeEventListener("dispose",T)};h!==void 0&&h.texture.dispose();let f=a.morphAttributes.position!==void 0,x=a.morphAttributes.normal!==void 0,g=a.morphAttributes.color!==void 0,m=a.morphAttributes.position||[],p=a.morphAttributes.normal||[],w=a.morphAttributes.color||[],E=0;f===!0&&(E=1),x===!0&&(E=2),g===!0&&(E=3);let b=a.attributes.position.count*E,M=1;b>e.maxTextureSize&&(M=Math.ceil(b/e.maxTextureSize),b=e.maxTextureSize);let v=new Float32Array(b*M*4*d),S=new Zr(v,b,M,d);S.type=En,S.needsUpdate=!0;let y=E*4;for(let R=0;R<d;R++){let P=m[R],I=p[R],N=w[R],V=b*M*4*R;for(let B=0;B<P.count;B++){let j=B*y;f===!0&&(s.fromBufferAttribute(P,B),v[V+j+0]=s.x,v[V+j+1]=s.y,v[V+j+2]=s.z,v[V+j+3]=0),x===!0&&(s.fromBufferAttribute(I,B),v[V+j+4]=s.x,v[V+j+5]=s.y,v[V+j+6]=s.z,v[V+j+7]=0),g===!0&&(s.fromBufferAttribute(N,B),v[V+j+8]=s.x,v[V+j+9]=s.y,v[V+j+10]=s.z,v[V+j+11]=N.itemSize===4?s.w:1)}}h={count:d,texture:S,size:new Le(b,M)},n.set(a,h),a.addEventListener("dispose",T)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)l.getUniforms().setValue(i,"morphTexture",o.morphTexture,t);else{let f=0;for(let g=0;g<c.length;g++)f+=c[g];let x=a.morphTargetsRelative?1:1-f;l.getUniforms().setValue(i,"morphTargetBaseInfluence",x),l.getUniforms().setValue(i,"morphTargetInfluences",c)}l.getUniforms().setValue(i,"morphTargetsTexture",h.texture,t),l.getUniforms().setValue(i,"morphTargetsTextureSize",h.size)}return{update:r}}function e_(i,e,t,n,s){let r=new WeakMap;function o(c){let u=s.render.frame,d=c.geometry,h=e.get(c,d);if(r.get(h)!==u&&(e.update(h),r.set(h,u)),c.isInstancedMesh&&(c.hasEventListener("dispose",l)===!1&&c.addEventListener("dispose",l),r.get(c)!==u&&(t.update(c.instanceMatrix,i.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,i.ARRAY_BUFFER),r.set(c,u))),c.isSkinnedMesh){let f=c.skeleton;r.get(f)!==u&&(f.update(),r.set(f,u))}return h}function a(){r=new WeakMap}function l(c){let u=c.target;u.removeEventListener("dispose",l),n.releaseStatesOfObject(u),t.remove(u.instanceMatrix),u.instanceColor!==null&&t.remove(u.instanceColor)}return{update:o,dispose:a}}var t_={[hh]:"LINEAR_TONE_MAPPING",[uh]:"REINHARD_TONE_MAPPING",[dh]:"CINEON_TONE_MAPPING",[fh]:"ACES_FILMIC_TONE_MAPPING",[mh]:"AGX_TONE_MAPPING",[gh]:"NEUTRAL_TONE_MAPPING",[ph]:"CUSTOM_TONE_MAPPING"};function n_(i,e,t,n,s,r){let o=new ln(e,t,{type:i,depthBuffer:s,stencilBuffer:r,samples:n?4:0,depthTexture:s?new Ii(e,t):void 0}),a=new ln(e,t,{type:pi,depthBuffer:!1,stencilBuffer:!1}),l=new Lt;l.setAttribute("position",new _t([-1,3,0,-1,-1,0,3,-1,0],3)),l.setAttribute("uv",new _t([0,2,0,0,2,0],2));let c=new ka({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),u=new wt(l,c),d=new Fn(-1,1,1,-1,0,1),h=null,f=null,x=!1,g,m=null,p=[],w=!1;this.setSize=function(E,b){o.setSize(E,b),a.setSize(E,b);for(let M=0;M<p.length;M++){let v=p[M];v.setSize&&v.setSize(E,b)}},this.setEffects=function(E){p=E,w=p.length>0&&p[0].isRenderPass===!0;let b=o.width,M=o.height;for(let v=0;v<p.length;v++){let S=p[v];S.setSize&&S.setSize(b,M)}},this.begin=function(E,b){if(x||E.toneMapping===Jn&&p.length===0)return!1;if(m=b,b!==null){let M=b.width,v=b.height;(o.width!==M||o.height!==v)&&this.setSize(M,v)}return w===!1&&E.setRenderTarget(o),g=E.toneMapping,E.toneMapping=Jn,!0},this.hasRenderPass=function(){return w},this.end=function(E,b){E.toneMapping=g,x=!0;let M=o,v=a;for(let S=0;S<p.length;S++){let y=p[S];if(y.enabled!==!1&&(y.render(E,v,M,b),y.needsSwap!==!1)){let T=M;M=v,v=T}}if(h!==E.outputColorSpace||f!==E.toneMapping){h=E.outputColorSpace,f=E.toneMapping,c.defines={},ft.getTransfer(h)===yt&&(c.defines.SRGB_TRANSFER="");let S=t_[f];S&&(c.defines[S]=""),c.needsUpdate=!0}c.uniforms.tDiffuse.value=M.texture,E.setRenderTarget(m),E.render(u,d),m=null,x=!1},this.isCompositing=function(){return x},this.dispose=function(){o.depthTexture&&o.depthTexture.dispose(),o.dispose(),a.dispose(),l.dispose(),c.dispose()}}var np=new Zt,Oh=new Ii(1,1),ip=new Zr,sp=new Ta,rp=new eo,Ff=[],Of=[],Bf=new Float32Array(16),zf=new Float32Array(9),Vf=new Float32Array(4);function wr(i,e,t){let n=i[0];if(n<=0||n>0)return i;let s=e*t,r=Ff[s];if(r===void 0&&(r=new Float32Array(s),Ff[s]=r),e!==0){n.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,i[o].toArray(r,a)}return r}function Xt(i,e){if(i.length!==e.length)return!1;for(let t=0,n=i.length;t<n;t++)if(i[t]!==e[t])return!1;return!0}function qt(i,e){for(let t=0,n=e.length;t<n;t++)i[t]=e[t]}function Vl(i,e){let t=Of[e];t===void 0&&(t=new Int32Array(e),Of[e]=t);for(let n=0;n!==e;++n)t[n]=i.allocateTextureUnit();return t}function i_(i,e){let t=this.cache;t[0]!==e&&(i.uniform1f(this.addr,e),t[0]=e)}function s_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Xt(t,e))return;i.uniform2fv(this.addr,e),qt(t,e)}}function r_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(i.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Xt(t,e))return;i.uniform3fv(this.addr,e),qt(t,e)}}function o_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Xt(t,e))return;i.uniform4fv(this.addr,e),qt(t,e)}}function a_(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(Xt(t,e))return;i.uniformMatrix2fv(this.addr,!1,e),qt(t,e)}else{if(Xt(t,n))return;Vf.set(n),i.uniformMatrix2fv(this.addr,!1,Vf),qt(t,n)}}function l_(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(Xt(t,e))return;i.uniformMatrix3fv(this.addr,!1,e),qt(t,e)}else{if(Xt(t,n))return;zf.set(n),i.uniformMatrix3fv(this.addr,!1,zf),qt(t,n)}}function c_(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(Xt(t,e))return;i.uniformMatrix4fv(this.addr,!1,e),qt(t,e)}else{if(Xt(t,n))return;Bf.set(n),i.uniformMatrix4fv(this.addr,!1,Bf),qt(t,n)}}function h_(i,e){let t=this.cache;t[0]!==e&&(i.uniform1i(this.addr,e),t[0]=e)}function u_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Xt(t,e))return;i.uniform2iv(this.addr,e),qt(t,e)}}function d_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Xt(t,e))return;i.uniform3iv(this.addr,e),qt(t,e)}}function f_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Xt(t,e))return;i.uniform4iv(this.addr,e),qt(t,e)}}function p_(i,e){let t=this.cache;t[0]!==e&&(i.uniform1ui(this.addr,e),t[0]=e)}function m_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Xt(t,e))return;i.uniform2uiv(this.addr,e),qt(t,e)}}function g_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Xt(t,e))return;i.uniform3uiv(this.addr,e),qt(t,e)}}function x_(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Xt(t,e))return;i.uniform4uiv(this.addr,e),qt(t,e)}}function v_(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_2D_SHADOW?(Oh.compareFunction=t.isReversedDepthBuffer()?Ul:Dl,r=Oh):r=np,t.setTexture2D(e||r,s)}function __(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTexture3D(e||sp,s)}function y_(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTextureCube(e||rp,s)}function b_(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTexture2DArray(e||ip,s)}function M_(i){switch(i){case 5126:return i_;case 35664:return s_;case 35665:return r_;case 35666:return o_;case 35674:return a_;case 35675:return l_;case 35676:return c_;case 5124:case 35670:return h_;case 35667:case 35671:return u_;case 35668:case 35672:return d_;case 35669:case 35673:return f_;case 5125:return p_;case 36294:return m_;case 36295:return g_;case 36296:return x_;case 35678:case 36198:case 36298:case 36306:case 35682:return v_;case 35679:case 36299:case 36307:return __;case 35680:case 36300:case 36308:case 36293:return y_;case 36289:case 36303:case 36311:case 36292:return b_}}function S_(i,e){i.uniform1fv(this.addr,e)}function w_(i,e){let t=wr(e,this.size,2);i.uniform2fv(this.addr,t)}function T_(i,e){let t=wr(e,this.size,3);i.uniform3fv(this.addr,t)}function E_(i,e){let t=wr(e,this.size,4);i.uniform4fv(this.addr,t)}function A_(i,e){let t=wr(e,this.size,4);i.uniformMatrix2fv(this.addr,!1,t)}function C_(i,e){let t=wr(e,this.size,9);i.uniformMatrix3fv(this.addr,!1,t)}function P_(i,e){let t=wr(e,this.size,16);i.uniformMatrix4fv(this.addr,!1,t)}function I_(i,e){i.uniform1iv(this.addr,e)}function R_(i,e){i.uniform2iv(this.addr,e)}function L_(i,e){i.uniform3iv(this.addr,e)}function N_(i,e){i.uniform4iv(this.addr,e)}function D_(i,e){i.uniform1uiv(this.addr,e)}function U_(i,e){i.uniform2uiv(this.addr,e)}function k_(i,e){i.uniform3uiv(this.addr,e)}function F_(i,e){i.uniform4uiv(this.addr,e)}function O_(i,e,t){let n=this.cache,s=e.length,r=Vl(t,s);Xt(n,r)||(i.uniform1iv(this.addr,r),qt(n,r));let o;this.type===i.SAMPLER_2D_SHADOW?o=Oh:o=np;for(let a=0;a!==s;++a)t.setTexture2D(e[a]||o,r[a])}function B_(i,e,t){let n=this.cache,s=e.length,r=Vl(t,s);Xt(n,r)||(i.uniform1iv(this.addr,r),qt(n,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||sp,r[o])}function z_(i,e,t){let n=this.cache,s=e.length,r=Vl(t,s);Xt(n,r)||(i.uniform1iv(this.addr,r),qt(n,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||rp,r[o])}function V_(i,e,t){let n=this.cache,s=e.length,r=Vl(t,s);Xt(n,r)||(i.uniform1iv(this.addr,r),qt(n,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||ip,r[o])}function H_(i){switch(i){case 5126:return S_;case 35664:return w_;case 35665:return T_;case 35666:return E_;case 35674:return A_;case 35675:return C_;case 35676:return P_;case 5124:case 35670:return I_;case 35667:case 35671:return R_;case 35668:case 35672:return L_;case 35669:case 35673:return N_;case 5125:return D_;case 36294:return U_;case 36295:return k_;case 36296:return F_;case 35678:case 36198:case 36298:case 36306:case 35682:return O_;case 35679:case 36299:case 36307:return B_;case 35680:case 36300:case 36308:case 36293:return z_;case 36289:case 36303:case 36311:case 36292:return V_}}var Bh=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=M_(t.type)}},zh=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=H_(t.type)}},Vh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],n)}}},kh=/(\w+)(\])?(\[|\.)?/g;function Hf(i,e){i.seq.push(e),i.map[e.id]=e}function G_(i,e,t){let n=i.name,s=n.length;for(kh.lastIndex=0;;){let r=kh.exec(n),o=kh.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Hf(t,c===void 0?new Bh(a,i,e):new zh(a,i,e));break}else{let d=t.map[a];d===void 0&&(d=new Vh(a),Hf(t,d)),t=d}}}var Sr=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let o=0;o<n;++o){let a=e.getActiveUniform(t,o),l=e.getUniformLocation(t,a.name);G_(a,l,this)}let s=[],r=[];for(let o of this.seq)o.type===e.SAMPLER_2D_SHADOW||o.type===e.SAMPLER_CUBE_SHADOW||o.type===e.SAMPLER_2D_ARRAY_SHADOW?s.push(o):r.push(o);s.length>0&&(this.seq=s.concat(r))}setValue(e,t,n,s){let r=this.map[t];r!==void 0&&r.setValue(e,n,s)}setOptional(e,t,n){let s=t[n];s!==void 0&&this.setValue(e,n,s)}static upload(e,t,n,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=n[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let n=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&n.push(o)}return n}};function Gf(i,e,t){let n=i.createShader(e);return i.shaderSource(n,t),i.compileShader(n),n}var W_=37297,X_=0;function q_(i,e){let t=i.split(`
`),n=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;n.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return n.join(`
`)}var Wf=new ot;function Y_(i){ft._getMatrix(Wf,ft.workingColorSpace,i);let e=`mat3( ${Wf.elements.map(t=>t.toFixed(4))} )`;switch(ft.getTransfer(i)){case Yr:return[e,"LinearTransferOETF"];case yt:return[e,"sRGBTransferOETF"];default:return Ye("WebGLProgram: Unsupported color space: ",i),[e,"LinearTransferOETF"]}}function Xf(i,e,t){let n=i.getShaderParameter(e,i.COMPILE_STATUS),r=(i.getShaderInfoLog(e)||"").trim();if(n&&r==="")return"";let o=/ERROR: 0:(\d+)/.exec(r);if(o){let a=parseInt(o[1]);return t.toUpperCase()+`

`+r+`

`+q_(i.getShaderSource(e),a)}else return r}function j_(i,e){let t=Y_(e);return[`vec4 ${i}( vec4 value ) {`,`	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`,"}"].join(`
`)}var Z_={[hh]:"Linear",[uh]:"Reinhard",[dh]:"Cineon",[fh]:"ACESFilmic",[mh]:"AgX",[gh]:"Neutral",[ph]:"Custom"};function K_(i,e){let t=Z_[e];return t===void 0?(Ye("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+i+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+i+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Fl=new L;function J_(){ft.getLuminanceCoefficients(Fl);let i=Fl.x.toFixed(4),e=Fl.y.toFixed(4),t=Fl.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function $_(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Lo).join(`
`)}function Q_(i){let e=[];for(let t in i){let n=i[t];n!==!1&&e.push("#define "+t+" "+n)}return e.join(`
`)}function ey(i,e){let t={},n=i.getProgramParameter(e,i.ACTIVE_ATTRIBUTES);for(let s=0;s<n;s++){let r=i.getActiveAttrib(e,s),o=r.name,a=1;r.type===i.FLOAT_MAT2&&(a=2),r.type===i.FLOAT_MAT3&&(a=3),r.type===i.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:i.getAttribLocation(e,o),locationSize:a}}return t}function Lo(i){return i!==""}function qf(i,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return i.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Yf(i,e){return i.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var ty=/^[ \t]*#include +<([\w\d./]+)>/gm;function Hh(i){return i.replace(ty,iy)}var ny=new Map;function iy(i,e){let t=ut[e];if(t===void 0){let n=ny.get(e);if(n!==void 0)t=ut[n],Ye('WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,n);else throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">")}return Hh(t)}var sy=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function jf(i){return i.replace(sy,ry)}function ry(i,e,t,n){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=n.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Zf(i){let e=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?e+=`
#define HIGH_PRECISION`:i.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}var oy={[bo]:"SHADOWMAP_TYPE_PCF",[gr]:"SHADOWMAP_TYPE_VSM"};function ay(i){return oy[i.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var ly={[ns]:"ENVMAP_TYPE_CUBE",[Is]:"ENVMAP_TYPE_CUBE",[Mo]:"ENVMAP_TYPE_CUBE_UV"};function cy(i){return i.envMap===!1?"ENVMAP_TYPE_CUBE":ly[i.envMapMode]||"ENVMAP_TYPE_CUBE"}var hy={[Is]:"ENVMAP_MODE_REFRACTION"};function uy(i){return i.envMap===!1?"ENVMAP_MODE_REFLECTION":hy[i.envMapMode]||"ENVMAP_MODE_REFLECTION"}var dy={[ch]:"ENVMAP_BLENDING_MULTIPLY",[ff]:"ENVMAP_BLENDING_MIX",[pf]:"ENVMAP_BLENDING_ADD"};function fy(i){return i.envMap===!1?"ENVMAP_BLENDING_NONE":dy[i.combine]||"ENVMAP_BLENDING_NONE"}function py(i){let e=i.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,n=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),112)),texelHeight:n,maxMip:t}}function my(i,e,t,n){let s=i.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=ay(t),c=cy(t),u=uy(t),d=fy(t),h=py(t),f=$_(t),x=Q_(r),g=s.createProgram(),m,p,w=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,x].filter(Lo).join(`
`),m.length>0&&(m+=`
`),p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,x].filter(Lo).join(`
`),p.length>0&&(p+=`
`)):(m=[Zf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,x,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Lo).join(`
`),p=[Zf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,x,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+u:"",t.envMap?"#define "+d:"",h?"#define CUBEUV_TEXEL_WIDTH "+h.texelWidth:"",h?"#define CUBEUV_TEXEL_HEIGHT "+h.texelHeight:"",h?"#define CUBEUV_MAX_MIP "+h.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.numLightProbeGrids>0?"#define USE_LIGHT_PROBES_GRID":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Jn?"#define TONE_MAPPING":"",t.toneMapping!==Jn?ut.tonemapping_pars_fragment:"",t.toneMapping!==Jn?K_("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",ut.colorspace_pars_fragment,j_("linearToOutputTexel",t.outputColorSpace),J_(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Lo).join(`
`)),o=Hh(o),o=qf(o,t),o=Yf(o,t),a=Hh(a),a=qf(a,t),a=Yf(a,t),o=jf(o),a=jf(a),t.isRawShaderMaterial!==!0&&(w=`#version 300 es
`,m=[f,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,p=["#define varying in",t.glslVersion===Th?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Th?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+p);let E=w+m+o,b=w+p+a,M=Gf(s,s.VERTEX_SHADER,E),v=Gf(s,s.FRAGMENT_SHADER,b);s.attachShader(g,M),s.attachShader(g,v),t.index0AttributeName!==void 0?s.bindAttribLocation(g,0,t.index0AttributeName):t.hasPositionAttribute===!0&&s.bindAttribLocation(g,0,"position"),s.linkProgram(g);function S(P){if(i.debug.checkShaderErrors){let I=s.getProgramInfoLog(g)||"",N=s.getShaderInfoLog(M)||"",V=s.getShaderInfoLog(v)||"",B=I.trim(),j=N.trim(),G=V.trim(),te=!0,D=!0;if(s.getProgramParameter(g,s.LINK_STATUS)===!1)if(te=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(s,g,M,v);else{let se=Xf(s,M,"vertex"),re=Xf(s,v,"fragment");it("WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(g,s.VALIDATE_STATUS)+`

Material Name: `+P.name+`
Material Type: `+P.type+`

Program Info Log: `+B+`
`+se+`
`+re)}else B!==""?Ye("WebGLProgram: Program Info Log:",B):(j===""||G==="")&&(D=!1);D&&(P.diagnostics={runnable:te,programLog:B,vertexShader:{log:j,prefix:m},fragmentShader:{log:G,prefix:p}})}s.deleteShader(M),s.deleteShader(v),y=new Sr(s,g),T=ey(s,g)}let y;this.getUniforms=function(){return y===void 0&&S(this),y};let T;this.getAttributes=function(){return T===void 0&&S(this),T};let R=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return R===!1&&(R=s.getProgramParameter(g,W_)),R},this.destroy=function(){n.releaseStatesOfProgram(this),s.deleteProgram(g),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=X_++,this.cacheKey=e,this.usedTimes=1,this.program=g,this.vertexShader=M,this.fragmentShader=v,this}var gy=0,Gh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let s=this._getShaderCacheForMaterial(e);return s.has(t)===!1&&(s.add(t),t.usedTimes++),s.has(n)===!1&&(s.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let n of t)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new Wh(e),t.set(e,n)),n}},Wh=class{constructor(e){this.id=gy++,this.code=e,this.usedTimes=0}};function xy(i){return i===ss||i===Ao||i===Co}function vy(i,e,t,n,s,r){let o=new cr,a=new Gh,l=new Set,c=[],u=new Map,d=n.logarithmicDepthBuffer,h=n.precision,f={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function x(y){return l.add(y),y===0?"uv":`uv${y}`}function g(y,T,R,P,I,N){let V=P.fog,B=I.geometry,j=y.isMeshStandardMaterial||y.isMeshLambertMaterial||y.isMeshPhongMaterial?P.environment:null,G=y.isMeshStandardMaterial||y.isMeshLambertMaterial&&!y.envMap||y.isMeshPhongMaterial&&!y.envMap,te=e.get(y.envMap||j,G),D=te&&te.mapping===Mo?te.image.height:null,se=f[y.type];y.precision!==null&&(h=n.getMaxPrecision(y.precision),h!==y.precision&&Ye("WebGLProgram.getParameters:",y.precision,"not supported, using",h,"instead."));let re=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,fe=re!==void 0?re.length:0,We=0;B.morphAttributes.position!==void 0&&(We=1),B.morphAttributes.normal!==void 0&&(We=2),B.morphAttributes.color!==void 0&&(We=3);let ce,Ee,J,ne;if(se){let Oe=gi[se];ce=Oe.vertexShader,Ee=Oe.fragmentShader}else{ce=y.vertexShader,Ee=y.fragmentShader;let Oe=a.getVertexShaderStage(y),xt=a.getFragmentShaderStage(y);a.update(y,Oe,xt),J=Oe.id,ne=xt.id}let q=i.getRenderTarget(),oe=i.state.buffers.depth.getReversed(),_e=I.isInstancedMesh===!0,ge=I.isBatchedMesh===!0,Y=!!y.map,z=!!y.matcap,Z=!!te,pe=!!y.aoMap,ue=!!y.lightMap,ve=!!y.bumpMap&&y.wireframe===!1,Ae=!!y.normalMap,ke=!!y.displacementMap,Ce=!!y.emissiveMap,qe=!!y.metalnessMap,Ve=!!y.roughnessMap,O=y.anisotropy>0,gt=y.clearcoat>0,Je=y.dispersion>0,A=y.iridescence>0,_=y.sheen>0,U=y.transmission>0,F=O&&!!y.anisotropyMap,W=gt&&!!y.clearcoatMap,le=gt&&!!y.clearcoatNormalMap,me=gt&&!!y.clearcoatRoughnessMap,k=A&&!!y.iridescenceMap,K=A&&!!y.iridescenceThicknessMap,ie=_&&!!y.sheenColorMap,be=_&&!!y.sheenRoughnessMap,ye=!!y.specularMap,we=!!y.specularColorMap,$e=!!y.specularIntensityMap,nt=U&&!!y.transmissionMap,st=U&&!!y.thicknessMap,H=!!y.gradientMap,Se=!!y.alphaMap,he=y.alphaTest>0,Me=!!y.alphaHash,Ie=!!y.extensions,xe=Jn;y.toneMapped&&(q===null||q.isXRRenderTarget===!0)&&(xe=i.toneMapping);let He={shaderID:se,shaderType:y.type,shaderName:y.name,vertexShader:ce,fragmentShader:Ee,defines:y.defines,customVertexShaderID:J,customFragmentShaderID:ne,isRawShaderMaterial:y.isRawShaderMaterial===!0,glslVersion:y.glslVersion,precision:h,batching:ge,batchingColor:ge&&I._colorsTexture!==null,instancing:_e,instancingColor:_e&&I.instanceColor!==null,instancingMorph:_e&&I.morphTexture!==null,outputColorSpace:q===null?i.outputColorSpace:q.isXRRenderTarget===!0?q.texture.colorSpace:ft.workingColorSpace,alphaToCoverage:!!y.alphaToCoverage,map:Y,matcap:z,envMap:Z,envMapMode:Z&&te.mapping,envMapCubeUVHeight:D,aoMap:pe,lightMap:ue,bumpMap:ve,normalMap:Ae,displacementMap:ke,emissiveMap:Ce,normalMapObjectSpace:Ae&&y.normalMapType===vf,normalMapTangentSpace:Ae&&y.normalMapType===Nl,packedNormalMap:Ae&&y.normalMapType===Nl&&xy(y.normalMap.format),metalnessMap:qe,roughnessMap:Ve,anisotropy:O,anisotropyMap:F,clearcoat:gt,clearcoatMap:W,clearcoatNormalMap:le,clearcoatRoughnessMap:me,dispersion:Je,iridescence:A,iridescenceMap:k,iridescenceThicknessMap:K,sheen:_,sheenColorMap:ie,sheenRoughnessMap:be,specularMap:ye,specularColorMap:we,specularIntensityMap:$e,transmission:U,transmissionMap:nt,thicknessMap:st,gradientMap:H,opaque:y.transparent===!1&&y.blending===xs&&y.alphaToCoverage===!1,alphaMap:Se,alphaTest:he,alphaHash:Me,combine:y.combine,mapUv:Y&&x(y.map.channel),aoMapUv:pe&&x(y.aoMap.channel),lightMapUv:ue&&x(y.lightMap.channel),bumpMapUv:ve&&x(y.bumpMap.channel),normalMapUv:Ae&&x(y.normalMap.channel),displacementMapUv:ke&&x(y.displacementMap.channel),emissiveMapUv:Ce&&x(y.emissiveMap.channel),metalnessMapUv:qe&&x(y.metalnessMap.channel),roughnessMapUv:Ve&&x(y.roughnessMap.channel),anisotropyMapUv:F&&x(y.anisotropyMap.channel),clearcoatMapUv:W&&x(y.clearcoatMap.channel),clearcoatNormalMapUv:le&&x(y.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:me&&x(y.clearcoatRoughnessMap.channel),iridescenceMapUv:k&&x(y.iridescenceMap.channel),iridescenceThicknessMapUv:K&&x(y.iridescenceThicknessMap.channel),sheenColorMapUv:ie&&x(y.sheenColorMap.channel),sheenRoughnessMapUv:be&&x(y.sheenRoughnessMap.channel),specularMapUv:ye&&x(y.specularMap.channel),specularColorMapUv:we&&x(y.specularColorMap.channel),specularIntensityMapUv:$e&&x(y.specularIntensityMap.channel),transmissionMapUv:nt&&x(y.transmissionMap.channel),thicknessMapUv:st&&x(y.thicknessMap.channel),alphaMapUv:Se&&x(y.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&(Ae||O),vertexNormals:!!B.attributes.normal,vertexColors:y.vertexColors,vertexAlphas:y.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,pointsUvs:I.isPoints===!0&&!!B.attributes.uv&&(Y||Se),fog:!!V,useFog:y.fog===!0,fogExp2:!!V&&V.isFogExp2,flatShading:y.wireframe===!1&&(y.flatShading===!0||B.attributes.normal===void 0&&Ae===!1&&(y.isMeshLambertMaterial||y.isMeshPhongMaterial||y.isMeshStandardMaterial||y.isMeshPhysicalMaterial)),sizeAttenuation:y.sizeAttenuation===!0,logarithmicDepthBuffer:d,reversedDepthBuffer:oe,skinning:I.isSkinnedMesh===!0,hasPositionAttribute:B.attributes.position!==void 0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:fe,morphTextureStride:We,numDirLights:T.directional.length,numPointLights:T.point.length,numSpotLights:T.spot.length,numSpotLightMaps:T.spotLightMap.length,numRectAreaLights:T.rectArea.length,numHemiLights:T.hemi.length,numDirLightShadows:T.directionalShadowMap.length,numPointLightShadows:T.pointShadowMap.length,numSpotLightShadows:T.spotShadowMap.length,numSpotLightShadowsWithMaps:T.numSpotLightShadowsWithMaps,numLightProbes:T.numLightProbes,numLightProbeGrids:N.length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:y.dithering,shadowMapEnabled:i.shadowMap.enabled&&R.length>0,shadowMapType:i.shadowMap.type,toneMapping:xe,decodeVideoTexture:Y&&y.map.isVideoTexture===!0&&ft.getTransfer(y.map.colorSpace)===yt,decodeVideoTextureEmissive:Ce&&y.emissiveMap.isVideoTexture===!0&&ft.getTransfer(y.emissiveMap.colorSpace)===yt,premultipliedAlpha:y.premultipliedAlpha,doubleSided:y.side===gn,flipSided:y.side===hn,useDepthPacking:y.depthPacking>=0,depthPacking:y.depthPacking||0,index0AttributeName:y.index0AttributeName,extensionClipCullDistance:Ie&&y.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Ie&&y.extensions.multiDraw===!0||ge)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:y.customProgramCacheKey()};return He.vertexUv1s=l.has(1),He.vertexUv2s=l.has(2),He.vertexUv3s=l.has(3),l.clear(),He}function m(y){let T=[];if(y.shaderID?T.push(y.shaderID):(T.push(y.customVertexShaderID),T.push(y.customFragmentShaderID)),y.defines!==void 0)for(let R in y.defines)T.push(R),T.push(y.defines[R]);return y.isRawShaderMaterial===!1&&(p(T,y),w(T,y),T.push(i.outputColorSpace)),T.push(y.customProgramCacheKey),T.join()}function p(y,T){y.push(T.precision),y.push(T.outputColorSpace),y.push(T.envMapMode),y.push(T.envMapCubeUVHeight),y.push(T.mapUv),y.push(T.alphaMapUv),y.push(T.lightMapUv),y.push(T.aoMapUv),y.push(T.bumpMapUv),y.push(T.normalMapUv),y.push(T.displacementMapUv),y.push(T.emissiveMapUv),y.push(T.metalnessMapUv),y.push(T.roughnessMapUv),y.push(T.anisotropyMapUv),y.push(T.clearcoatMapUv),y.push(T.clearcoatNormalMapUv),y.push(T.clearcoatRoughnessMapUv),y.push(T.iridescenceMapUv),y.push(T.iridescenceThicknessMapUv),y.push(T.sheenColorMapUv),y.push(T.sheenRoughnessMapUv),y.push(T.specularMapUv),y.push(T.specularColorMapUv),y.push(T.specularIntensityMapUv),y.push(T.transmissionMapUv),y.push(T.thicknessMapUv),y.push(T.combine),y.push(T.fogExp2),y.push(T.sizeAttenuation),y.push(T.morphTargetsCount),y.push(T.morphAttributeCount),y.push(T.numDirLights),y.push(T.numPointLights),y.push(T.numSpotLights),y.push(T.numSpotLightMaps),y.push(T.numHemiLights),y.push(T.numRectAreaLights),y.push(T.numDirLightShadows),y.push(T.numPointLightShadows),y.push(T.numSpotLightShadows),y.push(T.numSpotLightShadowsWithMaps),y.push(T.numLightProbes),y.push(T.shadowMapType),y.push(T.toneMapping),y.push(T.numClippingPlanes),y.push(T.numClipIntersection),y.push(T.depthPacking)}function w(y,T){o.disableAll(),T.instancing&&o.enable(0),T.instancingColor&&o.enable(1),T.instancingMorph&&o.enable(2),T.matcap&&o.enable(3),T.envMap&&o.enable(4),T.normalMapObjectSpace&&o.enable(5),T.normalMapTangentSpace&&o.enable(6),T.clearcoat&&o.enable(7),T.iridescence&&o.enable(8),T.alphaTest&&o.enable(9),T.vertexColors&&o.enable(10),T.vertexAlphas&&o.enable(11),T.vertexUv1s&&o.enable(12),T.vertexUv2s&&o.enable(13),T.vertexUv3s&&o.enable(14),T.vertexTangents&&o.enable(15),T.anisotropy&&o.enable(16),T.alphaHash&&o.enable(17),T.batching&&o.enable(18),T.dispersion&&o.enable(19),T.batchingColor&&o.enable(20),T.gradientMap&&o.enable(21),T.packedNormalMap&&o.enable(22),T.vertexNormals&&o.enable(23),y.push(o.mask),o.disableAll(),T.fog&&o.enable(0),T.useFog&&o.enable(1),T.flatShading&&o.enable(2),T.logarithmicDepthBuffer&&o.enable(3),T.reversedDepthBuffer&&o.enable(4),T.skinning&&o.enable(5),T.morphTargets&&o.enable(6),T.morphNormals&&o.enable(7),T.morphColors&&o.enable(8),T.premultipliedAlpha&&o.enable(9),T.shadowMapEnabled&&o.enable(10),T.doubleSided&&o.enable(11),T.flipSided&&o.enable(12),T.useDepthPacking&&o.enable(13),T.dithering&&o.enable(14),T.transmission&&o.enable(15),T.sheen&&o.enable(16),T.opaque&&o.enable(17),T.pointsUvs&&o.enable(18),T.decodeVideoTexture&&o.enable(19),T.decodeVideoTextureEmissive&&o.enable(20),T.alphaToCoverage&&o.enable(21),T.numLightProbeGrids>0&&o.enable(22),T.hasPositionAttribute&&o.enable(23),y.push(o.mask)}function E(y){let T=f[y.type],R;if(T){let P=gi[T];R=If.clone(P.uniforms)}else R=y.uniforms;return R}function b(y,T){let R=u.get(T);return R!==void 0?++R.usedTimes:(R=new my(i,T,y,s),c.push(R),u.set(T,R)),R}function M(y){if(--y.usedTimes===0){let T=c.indexOf(y);c[T]=c[c.length-1],c.pop(),u.delete(y.cacheKey),y.destroy()}}function v(y){a.remove(y)}function S(){a.dispose()}return{getParameters:g,getProgramCacheKey:m,getUniforms:E,acquireProgram:b,releaseProgram:M,releaseShaderCache:v,programs:c,dispose:S}}function _y(){let i=new WeakMap;function e(o){return i.has(o)}function t(o){let a=i.get(o);return a===void 0&&(a={},i.set(o,a)),a}function n(o){i.delete(o)}function s(o,a,l){i.get(o)[a]=l}function r(){i=new WeakMap}return{has:e,get:t,remove:n,update:s,dispose:r}}function yy(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.material.id!==e.material.id?i.material.id-e.material.id:i.materialVariant!==e.materialVariant?i.materialVariant-e.materialVariant:i.z!==e.z?i.z-e.z:i.id-e.id}function Kf(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.z!==e.z?e.z-i.z:i.id-e.id}function Jf(){let i=[],e=0,t=[],n=[],s=[];function r(){e=0,t.length=0,n.length=0,s.length=0}function o(h){let f=0;return h.isInstancedMesh&&(f+=2),h.isSkinnedMesh&&(f+=1),f}function a(h,f,x,g,m,p){let w=i[e];return w===void 0?(w={id:h.id,object:h,geometry:f,material:x,materialVariant:o(h),groupOrder:g,renderOrder:h.renderOrder,z:m,group:p},i[e]=w):(w.id=h.id,w.object=h,w.geometry=f,w.material=x,w.materialVariant=o(h),w.groupOrder=g,w.renderOrder=h.renderOrder,w.z=m,w.group=p),e++,w}function l(h,f,x,g,m,p){let w=a(h,f,x,g,m,p);x.transmission>0?n.push(w):x.transparent===!0?s.push(w):t.push(w)}function c(h,f,x,g,m,p){let w=a(h,f,x,g,m,p);x.transmission>0?n.unshift(w):x.transparent===!0?s.unshift(w):t.unshift(w)}function u(h,f,x){t.length>1&&t.sort(h||yy),n.length>1&&n.sort(f||Kf),s.length>1&&s.sort(f||Kf),x&&(t.reverse(),n.reverse(),s.reverse())}function d(){for(let h=e,f=i.length;h<f;h++){let x=i[h];if(x.id===null)break;x.id=null,x.object=null,x.geometry=null,x.material=null,x.group=null}}return{opaque:t,transmissive:n,transparent:s,init:r,push:l,unshift:c,finish:d,sort:u}}function by(){let i=new WeakMap;function e(n,s){let r=i.get(n),o;return r===void 0?(o=new Jf,i.set(n,[o])):s>=r.length?(o=new Jf,r.push(o)):o=r[s],o}function t(){i=new WeakMap}return{get:e,dispose:t}}function My(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new L,color:new tt};break;case"SpotLight":t={position:new L,direction:new L,color:new tt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new L,color:new tt,distance:0,decay:0};break;case"HemisphereLight":t={direction:new L,skyColor:new tt,groundColor:new tt};break;case"RectAreaLight":t={color:new tt,position:new L,halfWidth:new L,halfHeight:new L};break}return i[e.id]=t,t}}}function Sy(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Le};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Le};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Le,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[e.id]=t,t}}}var wy=0;function Ty(i,e){return(e.castShadow?2:0)-(i.castShadow?2:0)+(e.map?1:0)-(i.map?1:0)}function Ey(i){let e=new My,t=Sy(),n={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)n.probe.push(new L);let s=new L,r=new rt,o=new rt;function a(c){let u=0,d=0,h=0;for(let T=0;T<9;T++)n.probe[T].set(0,0,0);let f=0,x=0,g=0,m=0,p=0,w=0,E=0,b=0,M=0,v=0,S=0;c.sort(Ty);for(let T=0,R=c.length;T<R;T++){let P=c[T],I=P.color,N=P.intensity,V=P.distance,B=null;if(P.shadow&&P.shadow.map&&(P.shadow.map.texture.format===ss?B=P.shadow.map.texture:B=P.shadow.map.depthTexture||P.shadow.map.texture),P.isAmbientLight)u+=I.r*N,d+=I.g*N,h+=I.b*N;else if(P.isLightProbe){for(let j=0;j<9;j++)n.probe[j].addScaledVector(P.sh.coefficients[j],N);S++}else if(P.isDirectionalLight){let j=e.get(P);if(j.color.copy(P.color).multiplyScalar(P.intensity),P.castShadow){let G=P.shadow,te=t.get(P);te.shadowIntensity=G.intensity,te.shadowBias=G.bias,te.shadowNormalBias=G.normalBias,te.shadowRadius=G.radius,te.shadowMapSize=G.mapSize,n.directionalShadow[f]=te,n.directionalShadowMap[f]=B,n.directionalShadowMatrix[f]=P.shadow.matrix,w++}n.directional[f]=j,f++}else if(P.isSpotLight){let j=e.get(P);j.position.setFromMatrixPosition(P.matrixWorld),j.color.copy(I).multiplyScalar(N),j.distance=V,j.coneCos=Math.cos(P.angle),j.penumbraCos=Math.cos(P.angle*(1-P.penumbra)),j.decay=P.decay,n.spot[g]=j;let G=P.shadow;if(P.map&&(n.spotLightMap[M]=P.map,M++,G.updateMatrices(P),P.castShadow&&v++),n.spotLightMatrix[g]=G.matrix,P.castShadow){let te=t.get(P);te.shadowIntensity=G.intensity,te.shadowBias=G.bias,te.shadowNormalBias=G.normalBias,te.shadowRadius=G.radius,te.shadowMapSize=G.mapSize,n.spotShadow[g]=te,n.spotShadowMap[g]=B,b++}g++}else if(P.isRectAreaLight){let j=e.get(P);j.color.copy(I).multiplyScalar(N),j.halfWidth.set(P.width*.5,0,0),j.halfHeight.set(0,P.height*.5,0),n.rectArea[m]=j,m++}else if(P.isPointLight){let j=e.get(P);if(j.color.copy(P.color).multiplyScalar(P.intensity),j.distance=P.distance,j.decay=P.decay,P.castShadow){let G=P.shadow,te=t.get(P);te.shadowIntensity=G.intensity,te.shadowBias=G.bias,te.shadowNormalBias=G.normalBias,te.shadowRadius=G.radius,te.shadowMapSize=G.mapSize,te.shadowCameraNear=G.camera.near,te.shadowCameraFar=G.camera.far,n.pointShadow[x]=te,n.pointShadowMap[x]=B,n.pointShadowMatrix[x]=P.shadow.matrix,E++}n.point[x]=j,x++}else if(P.isHemisphereLight){let j=e.get(P);j.skyColor.copy(P.color).multiplyScalar(N),j.groundColor.copy(P.groundColor).multiplyScalar(N),n.hemi[p]=j,p++}}m>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=Pe.LTC_FLOAT_1,n.rectAreaLTC2=Pe.LTC_FLOAT_2):(n.rectAreaLTC1=Pe.LTC_HALF_1,n.rectAreaLTC2=Pe.LTC_HALF_2)),n.ambient[0]=u,n.ambient[1]=d,n.ambient[2]=h;let y=n.hash;(y.directionalLength!==f||y.pointLength!==x||y.spotLength!==g||y.rectAreaLength!==m||y.hemiLength!==p||y.numDirectionalShadows!==w||y.numPointShadows!==E||y.numSpotShadows!==b||y.numSpotMaps!==M||y.numLightProbes!==S)&&(n.directional.length=f,n.spot.length=g,n.rectArea.length=m,n.point.length=x,n.hemi.length=p,n.directionalShadow.length=w,n.directionalShadowMap.length=w,n.pointShadow.length=E,n.pointShadowMap.length=E,n.spotShadow.length=b,n.spotShadowMap.length=b,n.directionalShadowMatrix.length=w,n.pointShadowMatrix.length=E,n.spotLightMatrix.length=b+M-v,n.spotLightMap.length=M,n.numSpotLightShadowsWithMaps=v,n.numLightProbes=S,y.directionalLength=f,y.pointLength=x,y.spotLength=g,y.rectAreaLength=m,y.hemiLength=p,y.numDirectionalShadows=w,y.numPointShadows=E,y.numSpotShadows=b,y.numSpotMaps=M,y.numLightProbes=S,n.version=wy++)}function l(c,u){let d=0,h=0,f=0,x=0,g=0,m=u.matrixWorldInverse;for(let p=0,w=c.length;p<w;p++){let E=c[p];if(E.isDirectionalLight){let b=n.directional[d];b.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),b.direction.sub(s),b.direction.transformDirection(m),d++}else if(E.isSpotLight){let b=n.spot[f];b.position.setFromMatrixPosition(E.matrixWorld),b.position.applyMatrix4(m),b.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),b.direction.sub(s),b.direction.transformDirection(m),f++}else if(E.isRectAreaLight){let b=n.rectArea[x];b.position.setFromMatrixPosition(E.matrixWorld),b.position.applyMatrix4(m),o.identity(),r.copy(E.matrixWorld),r.premultiply(m),o.extractRotation(r),b.halfWidth.set(E.width*.5,0,0),b.halfHeight.set(0,E.height*.5,0),b.halfWidth.applyMatrix4(o),b.halfHeight.applyMatrix4(o),x++}else if(E.isPointLight){let b=n.point[h];b.position.setFromMatrixPosition(E.matrixWorld),b.position.applyMatrix4(m),h++}else if(E.isHemisphereLight){let b=n.hemi[g];b.direction.setFromMatrixPosition(E.matrixWorld),b.direction.transformDirection(m),g++}}}return{setup:a,setupView:l,state:n}}function $f(i){let e=new Ey(i),t=[],n=[],s=[];function r(h){d.camera=h,t.length=0,n.length=0,s.length=0}function o(h){t.push(h)}function a(h){n.push(h)}function l(h){s.push(h)}function c(){e.setup(t)}function u(h){e.setupView(t,h)}let d={lightsArray:t,shadowsArray:n,lightProbeGridArray:s,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:d,setupLights:c,setupLightsView:u,pushLight:o,pushShadow:a,pushLightProbeGrid:l}}function Ay(i){let e=new WeakMap;function t(s,r=0){let o=e.get(s),a;return o===void 0?(a=new $f(i),e.set(s,[a])):r>=o.length?(a=new $f(i),o.push(a)):a=o[r],a}function n(){e=new WeakMap}return{get:t,dispose:n}}var Cy=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Py=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,Iy=[new L(1,0,0),new L(-1,0,0),new L(0,1,0),new L(0,-1,0),new L(0,0,1),new L(0,0,-1)],Ry=[new L(0,-1,0),new L(0,-1,0),new L(0,0,1),new L(0,0,-1),new L(0,-1,0),new L(0,-1,0)],Qf=new rt,Ro=new L,Fh=new L;function Ly(i,e,t){let n=new Qi,s=new Le,r=new Le,o=new Mt,a=new Fa,l=new Oa,c={},u=t.maxTextureSize,d={[qn]:hn,[hn]:qn,[gn]:gn},h=new cn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Le},radius:{value:4}},vertexShader:Cy,fragmentShader:Py}),f=h.clone();f.defines.HORIZONTAL_PASS=1;let x=new Lt;x.setAttribute("position",new Ht(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let g=new wt(x,h),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=bo;let p=this.type;this.render=function(v,S,y){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||v.length===0)return;this.type===Yd&&(Ye("WebGLShadowMap: PCFSoftShadowMap has been deprecated. Using PCFShadowMap instead."),this.type=bo);let T=i.getRenderTarget(),R=i.getActiveCubeFace(),P=i.getActiveMipmapLevel(),I=i.state;I.setBlending(fi),I.buffers.depth.getReversed()===!0?I.buffers.color.setClear(0,0,0,0):I.buffers.color.setClear(1,1,1,1),I.buffers.depth.setTest(!0),I.setScissorTest(!1);let N=p!==this.type;N&&S.traverse(function(V){V.material&&(Array.isArray(V.material)?V.material.forEach(B=>B.needsUpdate=!0):V.material.needsUpdate=!0)});for(let V=0,B=v.length;V<B;V++){let j=v[V],G=j.shadow;if(G===void 0){Ye("WebGLShadowMap:",j,"has no shadow.");continue}if(G.autoUpdate===!1&&G.needsUpdate===!1)continue;s.copy(G.mapSize);let te=G.getFrameExtents();s.multiply(te),r.copy(G.mapSize),(s.x>u||s.y>u)&&(s.x>u&&(r.x=Math.floor(u/te.x),s.x=r.x*te.x,G.mapSize.x=r.x),s.y>u&&(r.y=Math.floor(u/te.y),s.y=r.y*te.y,G.mapSize.y=r.y));let D=i.state.buffers.depth.getReversed();if(G.camera._reversedDepth=D,G.map===null||N===!0){if(G.map!==null&&(G.map.depthTexture!==null&&(G.map.depthTexture.dispose(),G.map.depthTexture=null),G.map.dispose()),this.type===gr){if(j.isPointLight){Ye("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}G.map=new ln(s.x,s.y,{format:ss,type:pi,minFilter:Ot,magFilter:Ot,generateMipmaps:!1}),G.map.texture.name=j.name+".shadowMap",G.map.depthTexture=new Ii(s.x,s.y,En),G.map.depthTexture.name=j.name+".shadowMapDepth",G.map.depthTexture.format=ri,G.map.depthTexture.compareFunction=null,G.map.depthTexture.minFilter=Ft,G.map.depthTexture.magFilter=Ft}else j.isPointLight?(G.map=new Bl(s.x),G.map.depthTexture=new Ca(s.x,Qn)):(G.map=new ln(s.x,s.y),G.map.depthTexture=new Ii(s.x,s.y,Qn)),G.map.depthTexture.name=j.name+".shadowMap",G.map.depthTexture.format=ri,this.type===bo?(G.map.depthTexture.compareFunction=D?Ul:Dl,G.map.depthTexture.minFilter=Ot,G.map.depthTexture.magFilter=Ot):(G.map.depthTexture.compareFunction=null,G.map.depthTexture.minFilter=Ft,G.map.depthTexture.magFilter=Ft);G.camera.updateProjectionMatrix()}let se=G.map.isWebGLCubeRenderTarget?6:1;for(let re=0;re<se;re++){if(G.map.isWebGLCubeRenderTarget)i.setRenderTarget(G.map,re),i.clear();else{re===0&&(i.setRenderTarget(G.map),i.clear());let fe=G.getViewport(re);o.set(r.x*fe.x,r.y*fe.y,r.x*fe.z,r.y*fe.w),I.viewport(o)}if(j.isPointLight){let fe=G.camera,We=G.matrix,ce=j.distance||fe.far;ce!==fe.far&&(fe.far=ce,fe.updateProjectionMatrix()),Ro.setFromMatrixPosition(j.matrixWorld),fe.position.copy(Ro),Fh.copy(fe.position),Fh.add(Iy[re]),fe.up.copy(Ry[re]),fe.lookAt(Fh),fe.updateMatrixWorld(),We.makeTranslation(-Ro.x,-Ro.y,-Ro.z),Qf.multiplyMatrices(fe.projectionMatrix,fe.matrixWorldInverse),G._frustum.setFromProjectionMatrix(Qf,fe.coordinateSystem,fe.reversedDepth)}else G.updateMatrices(j);n=G.getFrustum(),b(S,y,G.camera,j,this.type)}G.isPointLightShadow!==!0&&this.type===gr&&w(G,y),G.needsUpdate=!1}p=this.type,m.needsUpdate=!1,i.setRenderTarget(T,R,P)};function w(v,S){let y=e.update(g);h.defines.VSM_SAMPLES!==v.blurSamples&&(h.defines.VSM_SAMPLES=v.blurSamples,f.defines.VSM_SAMPLES=v.blurSamples,h.needsUpdate=!0,f.needsUpdate=!0),v.mapPass===null&&(v.mapPass=new ln(s.x,s.y,{format:ss,type:pi})),h.uniforms.shadow_pass.value=v.map.depthTexture,h.uniforms.resolution.value=v.mapSize,h.uniforms.radius.value=v.radius,i.setRenderTarget(v.mapPass),i.clear(),i.renderBufferDirect(S,null,y,h,g,null),f.uniforms.shadow_pass.value=v.mapPass.texture,f.uniforms.resolution.value=v.mapSize,f.uniforms.radius.value=v.radius,i.setRenderTarget(v.map),i.clear(),i.renderBufferDirect(S,null,y,f,g,null)}function E(v,S,y,T){let R=null,P=y.isPointLight===!0?v.customDistanceMaterial:v.customDepthMaterial;if(P!==void 0)R=P;else if(R=y.isPointLight===!0?l:a,i.localClippingEnabled&&S.clipShadows===!0&&Array.isArray(S.clippingPlanes)&&S.clippingPlanes.length!==0||S.displacementMap&&S.displacementScale!==0||S.alphaMap&&S.alphaTest>0||S.map&&S.alphaTest>0||S.alphaToCoverage===!0){let I=R.uuid,N=S.uuid,V=c[I];V===void 0&&(V={},c[I]=V);let B=V[N];B===void 0&&(B=R.clone(),V[N]=B,S.addEventListener("dispose",M)),R=B}if(R.visible=S.visible,R.wireframe=S.wireframe,T===gr?R.side=S.shadowSide!==null?S.shadowSide:S.side:R.side=S.shadowSide!==null?S.shadowSide:d[S.side],R.alphaMap=S.alphaMap,R.alphaTest=S.alphaToCoverage===!0?.5:S.alphaTest,R.map=S.map,R.clipShadows=S.clipShadows,R.clippingPlanes=S.clippingPlanes,R.clipIntersection=S.clipIntersection,R.displacementMap=S.displacementMap,R.displacementScale=S.displacementScale,R.displacementBias=S.displacementBias,R.wireframeLinewidth=S.wireframeLinewidth,R.linewidth=S.linewidth,y.isPointLight===!0&&R.isMeshDistanceMaterial===!0){let I=i.properties.get(R);I.light=y}return R}function b(v,S,y,T,R){if(v.visible===!1)return;if(v.layers.test(S.layers)&&(v.isMesh||v.isLine||v.isPoints)&&(v.castShadow||v.receiveShadow&&R===gr)&&(!v.frustumCulled||n.intersectsObject(v))){v.modelViewMatrix.multiplyMatrices(y.matrixWorldInverse,v.matrixWorld);let N=e.update(v),V=v.material;if(Array.isArray(V)){let B=N.groups;for(let j=0,G=B.length;j<G;j++){let te=B[j],D=V[te.materialIndex];if(D&&D.visible){let se=E(v,D,T,R);v.onBeforeShadow(i,v,S,y,N,se,te),i.renderBufferDirect(y,null,N,se,v,te),v.onAfterShadow(i,v,S,y,N,se,te)}}}else if(V.visible){let B=E(v,V,T,R);v.onBeforeShadow(i,v,S,y,N,B,null),i.renderBufferDirect(y,null,N,B,v,null),v.onAfterShadow(i,v,S,y,N,B,null)}}let I=v.children;for(let N=0,V=I.length;N<V;N++)b(I[N],S,y,T,R)}function M(v){v.target.removeEventListener("dispose",M);for(let y in c){let T=c[y],R=v.target.uuid;R in T&&(T[R].dispose(),delete T[R])}}}function Ny(i,e){function t(){let H=!1,Se=new Mt,he=null,Me=new Mt(0,0,0,0);return{setMask:function(Ie){he!==Ie&&!H&&(i.colorMask(Ie,Ie,Ie,Ie),he=Ie)},setLocked:function(Ie){H=Ie},setClear:function(Ie,xe,He,Oe,xt){xt===!0&&(Ie*=Oe,xe*=Oe,He*=Oe),Se.set(Ie,xe,He,Oe),Me.equals(Se)===!1&&(i.clearColor(Ie,xe,He,Oe),Me.copy(Se))},reset:function(){H=!1,he=null,Me.set(-1,0,0,0)}}}function n(){let H=!1,Se=!1,he=null,Me=null,Ie=null;return{setReversed:function(xe){if(Se!==xe){let He=e.get("EXT_clip_control");xe?He.clipControlEXT(He.LOWER_LEFT_EXT,He.ZERO_TO_ONE_EXT):He.clipControlEXT(He.LOWER_LEFT_EXT,He.NEGATIVE_ONE_TO_ONE_EXT),Se=xe;let Oe=Ie;Ie=null,this.setClear(Oe)}},getReversed:function(){return Se},setTest:function(xe){xe?q(i.DEPTH_TEST):oe(i.DEPTH_TEST)},setMask:function(xe){he!==xe&&!H&&(i.depthMask(xe),he=xe)},setFunc:function(xe){if(Se&&(xe=Cf[xe]),Me!==xe){switch(xe){case ma:i.depthFunc(i.NEVER);break;case ga:i.depthFunc(i.ALWAYS);break;case xa:i.depthFunc(i.LESS);break;case vs:i.depthFunc(i.LEQUAL);break;case va:i.depthFunc(i.EQUAL);break;case _a:i.depthFunc(i.GEQUAL);break;case ya:i.depthFunc(i.GREATER);break;case ba:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}Me=xe}},setLocked:function(xe){H=xe},setClear:function(xe){Ie!==xe&&(Ie=xe,Se&&(xe=1-xe),i.clearDepth(xe))},reset:function(){H=!1,he=null,Me=null,Ie=null,Se=!1}}}function s(){let H=!1,Se=null,he=null,Me=null,Ie=null,xe=null,He=null,Oe=null,xt=null;return{setTest:function(at){H||(at?q(i.STENCIL_TEST):oe(i.STENCIL_TEST))},setMask:function(at){Se!==at&&!H&&(i.stencilMask(at),Se=at)},setFunc:function(at,Pn,In){(he!==at||Me!==Pn||Ie!==In)&&(i.stencilFunc(at,Pn,In),he=at,Me=Pn,Ie=In)},setOp:function(at,Pn,In){(xe!==at||He!==Pn||Oe!==In)&&(i.stencilOp(at,Pn,In),xe=at,He=Pn,Oe=In)},setLocked:function(at){H=at},setClear:function(at){xt!==at&&(i.clearStencil(at),xt=at)},reset:function(){H=!1,Se=null,he=null,Me=null,Ie=null,xe=null,He=null,Oe=null,xt=null}}}let r=new t,o=new n,a=new s,l=new WeakMap,c=new WeakMap,u={},d={},h={},f=new WeakMap,x=[],g=null,m=!1,p=null,w=null,E=null,b=null,M=null,v=null,S=null,y=new tt(0,0,0),T=0,R=!1,P=null,I=null,N=null,V=null,B=null,j=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS),G=!1,te=0,D=i.getParameter(i.VERSION);D.indexOf("WebGL")!==-1?(te=parseFloat(/^WebGL (\d)/.exec(D)[1]),G=te>=1):D.indexOf("OpenGL ES")!==-1&&(te=parseFloat(/^OpenGL ES (\d)/.exec(D)[1]),G=te>=2);let se=null,re={},fe=i.getParameter(i.SCISSOR_BOX),We=i.getParameter(i.VIEWPORT),ce=new Mt().fromArray(fe),Ee=new Mt().fromArray(We);function J(H,Se,he,Me){let Ie=new Uint8Array(4),xe=i.createTexture();i.bindTexture(H,xe),i.texParameteri(H,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(H,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let He=0;He<he;He++)H===i.TEXTURE_3D||H===i.TEXTURE_2D_ARRAY?i.texImage3D(Se,0,i.RGBA,1,1,Me,0,i.RGBA,i.UNSIGNED_BYTE,Ie):i.texImage2D(Se+He,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,Ie);return xe}let ne={};ne[i.TEXTURE_2D]=J(i.TEXTURE_2D,i.TEXTURE_2D,1),ne[i.TEXTURE_CUBE_MAP]=J(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),ne[i.TEXTURE_2D_ARRAY]=J(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),ne[i.TEXTURE_3D]=J(i.TEXTURE_3D,i.TEXTURE_3D,1,1),r.setClear(0,0,0,1),o.setClear(1),a.setClear(0),q(i.DEPTH_TEST),o.setFunc(vs),ve(!1),Ae(rh),q(i.CULL_FACE),pe(fi);function q(H){u[H]!==!0&&(i.enable(H),u[H]=!0)}function oe(H){u[H]!==!1&&(i.disable(H),u[H]=!1)}function _e(H,Se){return h[H]!==Se?(i.bindFramebuffer(H,Se),h[H]=Se,H===i.DRAW_FRAMEBUFFER&&(h[i.FRAMEBUFFER]=Se),H===i.FRAMEBUFFER&&(h[i.DRAW_FRAMEBUFFER]=Se),!0):!1}function ge(H,Se){let he=x,Me=!1;if(H){he=f.get(Se),he===void 0&&(he=[],f.set(Se,he));let Ie=H.textures;if(he.length!==Ie.length||he[0]!==i.COLOR_ATTACHMENT0){for(let xe=0,He=Ie.length;xe<He;xe++)he[xe]=i.COLOR_ATTACHMENT0+xe;he.length=Ie.length,Me=!0}}else he[0]!==i.BACK&&(he[0]=i.BACK,Me=!0);Me&&i.drawBuffers(he)}function Y(H){return g!==H?(i.useProgram(H),g=H,!0):!1}let z={[Ki]:i.FUNC_ADD,[Zd]:i.FUNC_SUBTRACT,[Kd]:i.FUNC_REVERSE_SUBTRACT};z[Jd]=i.MIN,z[$d]=i.MAX;let Z={[Qd]:i.ZERO,[ef]:i.ONE,[tf]:i.SRC_COLOR,[fa]:i.SRC_ALPHA,[lf]:i.SRC_ALPHA_SATURATE,[of]:i.DST_COLOR,[sf]:i.DST_ALPHA,[nf]:i.ONE_MINUS_SRC_COLOR,[pa]:i.ONE_MINUS_SRC_ALPHA,[af]:i.ONE_MINUS_DST_COLOR,[rf]:i.ONE_MINUS_DST_ALPHA,[cf]:i.CONSTANT_COLOR,[hf]:i.ONE_MINUS_CONSTANT_COLOR,[uf]:i.CONSTANT_ALPHA,[df]:i.ONE_MINUS_CONSTANT_ALPHA};function pe(H,Se,he,Me,Ie,xe,He,Oe,xt,at){if(H===fi){m===!0&&(oe(i.BLEND),m=!1);return}if(m===!1&&(q(i.BLEND),m=!0),H!==jd){if(H!==p||at!==R){if((w!==Ki||M!==Ki)&&(i.blendEquation(i.FUNC_ADD),w=Ki,M=Ki),at)switch(H){case xs:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case oh:i.blendFunc(i.ONE,i.ONE);break;case ah:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case lh:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:it("WebGLState: Invalid blending: ",H);break}else switch(H){case xs:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case oh:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case ah:it("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case lh:it("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:it("WebGLState: Invalid blending: ",H);break}E=null,b=null,v=null,S=null,y.set(0,0,0),T=0,p=H,R=at}return}Ie=Ie||Se,xe=xe||he,He=He||Me,(Se!==w||Ie!==M)&&(i.blendEquationSeparate(z[Se],z[Ie]),w=Se,M=Ie),(he!==E||Me!==b||xe!==v||He!==S)&&(i.blendFuncSeparate(Z[he],Z[Me],Z[xe],Z[He]),E=he,b=Me,v=xe,S=He),(Oe.equals(y)===!1||xt!==T)&&(i.blendColor(Oe.r,Oe.g,Oe.b,xt),y.copy(Oe),T=xt),p=H,R=!1}function ue(H,Se){H.side===gn?oe(i.CULL_FACE):q(i.CULL_FACE);let he=H.side===hn;Se&&(he=!he),ve(he),H.blending===xs&&H.transparent===!1?pe(fi):pe(H.blending,H.blendEquation,H.blendSrc,H.blendDst,H.blendEquationAlpha,H.blendSrcAlpha,H.blendDstAlpha,H.blendColor,H.blendAlpha,H.premultipliedAlpha),o.setFunc(H.depthFunc),o.setTest(H.depthTest),o.setMask(H.depthWrite),r.setMask(H.colorWrite);let Me=H.stencilWrite;a.setTest(Me),Me&&(a.setMask(H.stencilWriteMask),a.setFunc(H.stencilFunc,H.stencilRef,H.stencilFuncMask),a.setOp(H.stencilFail,H.stencilZFail,H.stencilZPass)),Ce(H.polygonOffset,H.polygonOffsetFactor,H.polygonOffsetUnits),H.alphaToCoverage===!0?q(i.SAMPLE_ALPHA_TO_COVERAGE):oe(i.SAMPLE_ALPHA_TO_COVERAGE)}function ve(H){P!==H&&(H?i.frontFace(i.CW):i.frontFace(i.CCW),P=H)}function Ae(H){H!==Xd?(q(i.CULL_FACE),H!==I&&(H===rh?i.cullFace(i.BACK):H===qd?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):oe(i.CULL_FACE),I=H}function ke(H){H!==N&&(G&&i.lineWidth(H),N=H)}function Ce(H,Se,he){H?(q(i.POLYGON_OFFSET_FILL),(V!==Se||B!==he)&&(V=Se,B=he,o.getReversed()&&(Se=-Se),i.polygonOffset(Se,he))):oe(i.POLYGON_OFFSET_FILL)}function qe(H){H?q(i.SCISSOR_TEST):oe(i.SCISSOR_TEST)}function Ve(H){H===void 0&&(H=i.TEXTURE0+j-1),se!==H&&(i.activeTexture(H),se=H)}function O(H,Se,he){he===void 0&&(se===null?he=i.TEXTURE0+j-1:he=se);let Me=re[he];Me===void 0&&(Me={type:void 0,texture:void 0},re[he]=Me),(Me.type!==H||Me.texture!==Se)&&(se!==he&&(i.activeTexture(he),se=he),i.bindTexture(H,Se||ne[H]),Me.type=H,Me.texture=Se)}function gt(){let H=re[se];H!==void 0&&H.type!==void 0&&(i.bindTexture(H.type,null),H.type=void 0,H.texture=void 0)}function Je(){try{i.compressedTexImage2D(...arguments)}catch(H){it("WebGLState:",H)}}function A(){try{i.compressedTexImage3D(...arguments)}catch(H){it("WebGLState:",H)}}function _(){try{i.texSubImage2D(...arguments)}catch(H){it("WebGLState:",H)}}function U(){try{i.texSubImage3D(...arguments)}catch(H){it("WebGLState:",H)}}function F(){try{i.compressedTexSubImage2D(...arguments)}catch(H){it("WebGLState:",H)}}function W(){try{i.compressedTexSubImage3D(...arguments)}catch(H){it("WebGLState:",H)}}function le(){try{i.texStorage2D(...arguments)}catch(H){it("WebGLState:",H)}}function me(){try{i.texStorage3D(...arguments)}catch(H){it("WebGLState:",H)}}function k(){try{i.texImage2D(...arguments)}catch(H){it("WebGLState:",H)}}function K(){try{i.texImage3D(...arguments)}catch(H){it("WebGLState:",H)}}function ie(H){return d[H]!==void 0?d[H]:i.getParameter(H)}function be(H,Se){d[H]!==Se&&(i.pixelStorei(H,Se),d[H]=Se)}function ye(H){ce.equals(H)===!1&&(i.scissor(H.x,H.y,H.z,H.w),ce.copy(H))}function we(H){Ee.equals(H)===!1&&(i.viewport(H.x,H.y,H.z,H.w),Ee.copy(H))}function $e(H,Se){let he=c.get(Se);he===void 0&&(he=new WeakMap,c.set(Se,he));let Me=he.get(H);Me===void 0&&(Me=i.getUniformBlockIndex(Se,H.name),he.set(H,Me))}function nt(H,Se){let Me=c.get(Se).get(H);l.get(Se)!==Me&&(i.uniformBlockBinding(Se,Me,H.__bindingPointIndex),l.set(Se,Me))}function st(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),o.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),i.pixelStorei(i.PACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,!1),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,i.BROWSER_DEFAULT_WEBGL),i.pixelStorei(i.PACK_ROW_LENGTH,0),i.pixelStorei(i.PACK_SKIP_PIXELS,0),i.pixelStorei(i.PACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_ROW_LENGTH,0),i.pixelStorei(i.UNPACK_IMAGE_HEIGHT,0),i.pixelStorei(i.UNPACK_SKIP_PIXELS,0),i.pixelStorei(i.UNPACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_SKIP_IMAGES,0),u={},d={},se=null,re={},h={},f=new WeakMap,x=[],g=null,m=!1,p=null,w=null,E=null,b=null,M=null,v=null,S=null,y=new tt(0,0,0),T=0,R=!1,P=null,I=null,N=null,V=null,B=null,ce.set(0,0,i.canvas.width,i.canvas.height),Ee.set(0,0,i.canvas.width,i.canvas.height),r.reset(),o.reset(),a.reset()}return{buffers:{color:r,depth:o,stencil:a},enable:q,disable:oe,bindFramebuffer:_e,drawBuffers:ge,useProgram:Y,setBlending:pe,setMaterial:ue,setFlipSided:ve,setCullFace:Ae,setLineWidth:ke,setPolygonOffset:Ce,setScissorTest:qe,activeTexture:Ve,bindTexture:O,unbindTexture:gt,compressedTexImage2D:Je,compressedTexImage3D:A,texImage2D:k,texImage3D:K,pixelStorei:be,getParameter:ie,updateUBOMapping:$e,uniformBlockBinding:nt,texStorage2D:le,texStorage3D:me,texSubImage2D:_,texSubImage3D:U,compressedTexSubImage2D:F,compressedTexSubImage3D:W,scissor:ye,viewport:we,reset:st}}function Dy(i,e,t,n,s,r,o){let a=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new Le,u=new WeakMap,d=new Set,h,f=new WeakMap,x=!1;try{x=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(A,_){return x?new OffscreenCanvas(A,_):or("canvas")}function m(A,_,U){let F=1,W=Je(A);if((W.width>U||W.height>U)&&(F=U/Math.max(W.width,W.height)),F<1)if(typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&A instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&A instanceof ImageBitmap||typeof VideoFrame<"u"&&A instanceof VideoFrame){let le=Math.floor(F*W.width),me=Math.floor(F*W.height);h===void 0&&(h=g(le,me));let k=_?g(le,me):h;return k.width=le,k.height=me,k.getContext("2d").drawImage(A,0,0,le,me),Ye("WebGLRenderer: Texture has been resized from ("+W.width+"x"+W.height+") to ("+le+"x"+me+")."),k}else return"data"in A&&Ye("WebGLRenderer: Image in DataTexture is too big ("+W.width+"x"+W.height+")."),A;return A}function p(A){return A.generateMipmaps}function w(A){i.generateMipmap(A)}function E(A){return A.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:A.isWebGL3DRenderTarget?i.TEXTURE_3D:A.isWebGLArrayRenderTarget||A.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function b(A,_,U,F,W,le=!1){if(A!==null){if(i[A]!==void 0)return i[A];Ye("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+A+"'")}let me;F&&(me=e.get("EXT_texture_norm16"),me||Ye("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let k=_;if(_===i.RED&&(U===i.FLOAT&&(k=i.R32F),U===i.HALF_FLOAT&&(k=i.R16F),U===i.UNSIGNED_BYTE&&(k=i.R8),U===i.UNSIGNED_SHORT&&me&&(k=me.R16_EXT),U===i.SHORT&&me&&(k=me.R16_SNORM_EXT)),_===i.RED_INTEGER&&(U===i.UNSIGNED_BYTE&&(k=i.R8UI),U===i.UNSIGNED_SHORT&&(k=i.R16UI),U===i.UNSIGNED_INT&&(k=i.R32UI),U===i.BYTE&&(k=i.R8I),U===i.SHORT&&(k=i.R16I),U===i.INT&&(k=i.R32I)),_===i.RG&&(U===i.FLOAT&&(k=i.RG32F),U===i.HALF_FLOAT&&(k=i.RG16F),U===i.UNSIGNED_BYTE&&(k=i.RG8),U===i.UNSIGNED_SHORT&&me&&(k=me.RG16_EXT),U===i.SHORT&&me&&(k=me.RG16_SNORM_EXT)),_===i.RG_INTEGER&&(U===i.UNSIGNED_BYTE&&(k=i.RG8UI),U===i.UNSIGNED_SHORT&&(k=i.RG16UI),U===i.UNSIGNED_INT&&(k=i.RG32UI),U===i.BYTE&&(k=i.RG8I),U===i.SHORT&&(k=i.RG16I),U===i.INT&&(k=i.RG32I)),_===i.RGB_INTEGER&&(U===i.UNSIGNED_BYTE&&(k=i.RGB8UI),U===i.UNSIGNED_SHORT&&(k=i.RGB16UI),U===i.UNSIGNED_INT&&(k=i.RGB32UI),U===i.BYTE&&(k=i.RGB8I),U===i.SHORT&&(k=i.RGB16I),U===i.INT&&(k=i.RGB32I)),_===i.RGBA_INTEGER&&(U===i.UNSIGNED_BYTE&&(k=i.RGBA8UI),U===i.UNSIGNED_SHORT&&(k=i.RGBA16UI),U===i.UNSIGNED_INT&&(k=i.RGBA32UI),U===i.BYTE&&(k=i.RGBA8I),U===i.SHORT&&(k=i.RGBA16I),U===i.INT&&(k=i.RGBA32I)),_===i.RGB&&(U===i.UNSIGNED_SHORT&&me&&(k=me.RGB16_EXT),U===i.SHORT&&me&&(k=me.RGB16_SNORM_EXT),U===i.UNSIGNED_INT_5_9_9_9_REV&&(k=i.RGB9_E5),U===i.UNSIGNED_INT_10F_11F_11F_REV&&(k=i.R11F_G11F_B10F)),_===i.RGBA){let K=le?Yr:ft.getTransfer(W);U===i.FLOAT&&(k=i.RGBA32F),U===i.HALF_FLOAT&&(k=i.RGBA16F),U===i.UNSIGNED_BYTE&&(k=K===yt?i.SRGB8_ALPHA8:i.RGBA8),U===i.UNSIGNED_SHORT&&me&&(k=me.RGBA16_EXT),U===i.SHORT&&me&&(k=me.RGBA16_SNORM_EXT),U===i.UNSIGNED_SHORT_4_4_4_4&&(k=i.RGBA4),U===i.UNSIGNED_SHORT_5_5_5_1&&(k=i.RGB5_A1)}return(k===i.R16F||k===i.R32F||k===i.RG16F||k===i.RG32F||k===i.RGBA16F||k===i.RGBA32F)&&e.get("EXT_color_buffer_float"),k}function M(A,_){let U;return A?_===null||_===Qn||_===_r?U=i.DEPTH24_STENCIL8:_===En?U=i.DEPTH32F_STENCIL8:_===vr&&(U=i.DEPTH24_STENCIL8,Ye("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):_===null||_===Qn||_===_r?U=i.DEPTH_COMPONENT24:_===En?U=i.DEPTH_COMPONENT32F:_===vr&&(U=i.DEPTH_COMPONENT16),U}function v(A,_){return p(A)===!0||A.isFramebufferTexture&&A.minFilter!==Ft&&A.minFilter!==Ot?Math.log2(Math.max(_.width,_.height))+1:A.mipmaps!==void 0&&A.mipmaps.length>0?A.mipmaps.length:A.isCompressedTexture&&Array.isArray(A.image)?_.mipmaps.length:1}function S(A){let _=A.target;_.removeEventListener("dispose",S),T(_),_.isVideoTexture&&u.delete(_),_.isHTMLTexture&&d.delete(_)}function y(A){let _=A.target;_.removeEventListener("dispose",y),P(_)}function T(A){let _=n.get(A);if(_.__webglInit===void 0)return;let U=A.source,F=f.get(U);if(F){let W=F[_.__cacheKey];W.usedTimes--,W.usedTimes===0&&R(A),Object.keys(F).length===0&&f.delete(U)}n.remove(A)}function R(A){let _=n.get(A);i.deleteTexture(_.__webglTexture);let U=A.source,F=f.get(U);delete F[_.__cacheKey],o.memory.textures--}function P(A){let _=n.get(A);if(A.depthTexture&&(A.depthTexture.dispose(),n.remove(A.depthTexture)),A.isWebGLCubeRenderTarget)for(let F=0;F<6;F++){if(Array.isArray(_.__webglFramebuffer[F]))for(let W=0;W<_.__webglFramebuffer[F].length;W++)i.deleteFramebuffer(_.__webglFramebuffer[F][W]);else i.deleteFramebuffer(_.__webglFramebuffer[F]);_.__webglDepthbuffer&&i.deleteRenderbuffer(_.__webglDepthbuffer[F])}else{if(Array.isArray(_.__webglFramebuffer))for(let F=0;F<_.__webglFramebuffer.length;F++)i.deleteFramebuffer(_.__webglFramebuffer[F]);else i.deleteFramebuffer(_.__webglFramebuffer);if(_.__webglDepthbuffer&&i.deleteRenderbuffer(_.__webglDepthbuffer),_.__webglMultisampledFramebuffer&&i.deleteFramebuffer(_.__webglMultisampledFramebuffer),_.__webglColorRenderbuffer)for(let F=0;F<_.__webglColorRenderbuffer.length;F++)_.__webglColorRenderbuffer[F]&&i.deleteRenderbuffer(_.__webglColorRenderbuffer[F]);_.__webglDepthRenderbuffer&&i.deleteRenderbuffer(_.__webglDepthRenderbuffer)}let U=A.textures;for(let F=0,W=U.length;F<W;F++){let le=n.get(U[F]);le.__webglTexture&&(i.deleteTexture(le.__webglTexture),o.memory.textures--),n.remove(U[F])}n.remove(A)}let I=0;function N(){I=0}function V(){return I}function B(A){I=A}function j(){let A=I;return A>=s.maxTextures&&Ye("WebGLTextures: Trying to use "+A+" texture units while this GPU supports only "+s.maxTextures),I+=1,A}function G(A){let _=[];return _.push(A.wrapS),_.push(A.wrapT),_.push(A.wrapR||0),_.push(A.magFilter),_.push(A.minFilter),_.push(A.anisotropy),_.push(A.internalFormat),_.push(A.format),_.push(A.type),_.push(A.generateMipmaps),_.push(A.premultiplyAlpha),_.push(A.flipY),_.push(A.unpackAlignment),_.push(A.colorSpace),_.join()}function te(A,_){let U=n.get(A);if(A.isVideoTexture&&O(A),A.isRenderTargetTexture===!1&&A.isExternalTexture!==!0&&A.version>0&&U.__version!==A.version){let F=A.image;if(F===null)Ye("WebGLRenderer: Texture marked for update but no image data found.");else if(F.complete===!1)Ye("WebGLRenderer: Texture marked for update but image is incomplete");else{oe(U,A,_);return}}else A.isExternalTexture&&(U.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(i.TEXTURE_2D,U.__webglTexture,i.TEXTURE0+_)}function D(A,_){let U=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&U.__version!==A.version){oe(U,A,_);return}else A.isExternalTexture&&(U.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(i.TEXTURE_2D_ARRAY,U.__webglTexture,i.TEXTURE0+_)}function se(A,_){let U=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&U.__version!==A.version){oe(U,A,_);return}t.bindTexture(i.TEXTURE_3D,U.__webglTexture,i.TEXTURE0+_)}function re(A,_){let U=n.get(A);if(A.isCubeDepthTexture!==!0&&A.version>0&&U.__version!==A.version){_e(U,A,_);return}t.bindTexture(i.TEXTURE_CUBE_MAP,U.__webglTexture,i.TEXTURE0+_)}let fe={[Ji]:i.REPEAT,[Dn]:i.CLAMP_TO_EDGE,[sr]:i.MIRRORED_REPEAT},We={[Ft]:i.NEAREST,[Ka]:i.NEAREST_MIPMAP_NEAREST,[Rs]:i.NEAREST_MIPMAP_LINEAR,[Ot]:i.LINEAR,[xr]:i.LINEAR_MIPMAP_NEAREST,[$n]:i.LINEAR_MIPMAP_LINEAR},ce={[_f]:i.NEVER,[wf]:i.ALWAYS,[yf]:i.LESS,[Dl]:i.LEQUAL,[bf]:i.EQUAL,[Ul]:i.GEQUAL,[Mf]:i.GREATER,[Sf]:i.NOTEQUAL};function Ee(A,_){if(_.type===En&&e.has("OES_texture_float_linear")===!1&&(_.magFilter===Ot||_.magFilter===xr||_.magFilter===Rs||_.magFilter===$n||_.minFilter===Ot||_.minFilter===xr||_.minFilter===Rs||_.minFilter===$n)&&Ye("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),i.texParameteri(A,i.TEXTURE_WRAP_S,fe[_.wrapS]),i.texParameteri(A,i.TEXTURE_WRAP_T,fe[_.wrapT]),(A===i.TEXTURE_3D||A===i.TEXTURE_2D_ARRAY)&&i.texParameteri(A,i.TEXTURE_WRAP_R,fe[_.wrapR]),i.texParameteri(A,i.TEXTURE_MAG_FILTER,We[_.magFilter]),i.texParameteri(A,i.TEXTURE_MIN_FILTER,We[_.minFilter]),_.compareFunction&&(i.texParameteri(A,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(A,i.TEXTURE_COMPARE_FUNC,ce[_.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(_.magFilter===Ft||_.minFilter!==Rs&&_.minFilter!==$n||_.type===En&&e.has("OES_texture_float_linear")===!1)return;if(_.anisotropy>1||n.get(_).__currentAnisotropy){let U=e.get("EXT_texture_filter_anisotropic");i.texParameterf(A,U.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(_.anisotropy,s.getMaxAnisotropy())),n.get(_).__currentAnisotropy=_.anisotropy}}}function J(A,_){let U=!1;A.__webglInit===void 0&&(A.__webglInit=!0,_.addEventListener("dispose",S));let F=_.source,W=f.get(F);W===void 0&&(W={},f.set(F,W));let le=G(_);if(le!==A.__cacheKey){W[le]===void 0&&(W[le]={texture:i.createTexture(),usedTimes:0},o.memory.textures++,U=!0),W[le].usedTimes++;let me=W[A.__cacheKey];me!==void 0&&(W[A.__cacheKey].usedTimes--,me.usedTimes===0&&R(_)),A.__cacheKey=le,A.__webglTexture=W[le].texture}return U}function ne(A,_,U){return Math.floor(Math.floor(A/U)/_)}function q(A,_,U,F){let le=A.updateRanges;if(le.length===0)t.texSubImage2D(i.TEXTURE_2D,0,0,0,_.width,_.height,U,F,_.data);else{le.sort((be,ye)=>be.start-ye.start);let me=0;for(let be=1;be<le.length;be++){let ye=le[me],we=le[be],$e=ye.start+ye.count,nt=ne(we.start,_.width,4),st=ne(ye.start,_.width,4);we.start<=$e+1&&nt===st&&ne(we.start+we.count-1,_.width,4)===nt?ye.count=Math.max(ye.count,we.start+we.count-ye.start):(++me,le[me]=we)}le.length=me+1;let k=t.getParameter(i.UNPACK_ROW_LENGTH),K=t.getParameter(i.UNPACK_SKIP_PIXELS),ie=t.getParameter(i.UNPACK_SKIP_ROWS);t.pixelStorei(i.UNPACK_ROW_LENGTH,_.width);for(let be=0,ye=le.length;be<ye;be++){let we=le[be],$e=Math.floor(we.start/4),nt=Math.ceil(we.count/4),st=$e%_.width,H=Math.floor($e/_.width),Se=nt,he=1;t.pixelStorei(i.UNPACK_SKIP_PIXELS,st),t.pixelStorei(i.UNPACK_SKIP_ROWS,H),t.texSubImage2D(i.TEXTURE_2D,0,st,H,Se,he,U,F,_.data)}A.clearUpdateRanges(),t.pixelStorei(i.UNPACK_ROW_LENGTH,k),t.pixelStorei(i.UNPACK_SKIP_PIXELS,K),t.pixelStorei(i.UNPACK_SKIP_ROWS,ie)}}function oe(A,_,U){let F=i.TEXTURE_2D;(_.isDataArrayTexture||_.isCompressedArrayTexture)&&(F=i.TEXTURE_2D_ARRAY),_.isData3DTexture&&(F=i.TEXTURE_3D);let W=J(A,_),le=_.source;t.bindTexture(F,A.__webglTexture,i.TEXTURE0+U);let me=n.get(le);if(le.version!==me.__version||W===!0){if(t.activeTexture(i.TEXTURE0+U),(typeof ImageBitmap<"u"&&_.image instanceof ImageBitmap)===!1){let he=ft.getPrimaries(ft.workingColorSpace),Me=_.colorSpace===ei?null:ft.getPrimaries(_.colorSpace),Ie=_.colorSpace===ei||he===Me?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,_.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,_.premultiplyAlpha),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ie)}t.pixelStorei(i.UNPACK_ALIGNMENT,_.unpackAlignment);let K=m(_.image,!1,s.maxTextureSize);K=gt(_,K);let ie=r.convert(_.format,_.colorSpace),be=r.convert(_.type),ye=b(_.internalFormat,ie,be,_.normalized,_.colorSpace,_.isVideoTexture);Ee(F,_);let we,$e=_.mipmaps,nt=_.isVideoTexture!==!0,st=me.__version===void 0||W===!0,H=le.dataReady,Se=v(_,K);if(_.isDepthTexture)ye=M(_.format===is,_.type),st&&(nt?t.texStorage2D(i.TEXTURE_2D,1,ye,K.width,K.height):t.texImage2D(i.TEXTURE_2D,0,ye,K.width,K.height,0,ie,be,null));else if(_.isDataTexture)if($e.length>0){nt&&st&&t.texStorage2D(i.TEXTURE_2D,Se,ye,$e[0].width,$e[0].height);for(let he=0,Me=$e.length;he<Me;he++)we=$e[he],nt?H&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,we.width,we.height,ie,be,we.data):t.texImage2D(i.TEXTURE_2D,he,ye,we.width,we.height,0,ie,be,we.data);_.generateMipmaps=!1}else nt?(st&&t.texStorage2D(i.TEXTURE_2D,Se,ye,K.width,K.height),H&&q(_,K,ie,be)):t.texImage2D(i.TEXTURE_2D,0,ye,K.width,K.height,0,ie,be,K.data);else if(_.isCompressedTexture)if(_.isCompressedArrayTexture){nt&&st&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Se,ye,$e[0].width,$e[0].height,K.depth);for(let he=0,Me=$e.length;he<Me;he++)if(we=$e[he],_.format!==An)if(ie!==null)if(nt){if(H)if(_.layerUpdates.size>0){let Ie=Rh(we.width,we.height,_.format,_.type);for(let xe of _.layerUpdates){let He=we.data.subarray(xe*Ie/we.data.BYTES_PER_ELEMENT,(xe+1)*Ie/we.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,xe,we.width,we.height,1,ie,He)}_.clearLayerUpdates()}else t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,0,we.width,we.height,K.depth,ie,we.data)}else t.compressedTexImage3D(i.TEXTURE_2D_ARRAY,he,ye,we.width,we.height,K.depth,0,we.data,0,0);else Ye("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else nt?H&&t.texSubImage3D(i.TEXTURE_2D_ARRAY,he,0,0,0,we.width,we.height,K.depth,ie,be,we.data):t.texImage3D(i.TEXTURE_2D_ARRAY,he,ye,we.width,we.height,K.depth,0,ie,be,we.data)}else{nt&&st&&t.texStorage2D(i.TEXTURE_2D,Se,ye,$e[0].width,$e[0].height);for(let he=0,Me=$e.length;he<Me;he++)we=$e[he],_.format!==An?ie!==null?nt?H&&t.compressedTexSubImage2D(i.TEXTURE_2D,he,0,0,we.width,we.height,ie,we.data):t.compressedTexImage2D(i.TEXTURE_2D,he,ye,we.width,we.height,0,we.data):Ye("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):nt?H&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,we.width,we.height,ie,be,we.data):t.texImage2D(i.TEXTURE_2D,he,ye,we.width,we.height,0,ie,be,we.data)}else if(_.isDataArrayTexture)if(nt){if(st&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Se,ye,K.width,K.height,K.depth),H)if(_.layerUpdates.size>0){let he=Rh(K.width,K.height,_.format,_.type);for(let Me of _.layerUpdates){let Ie=K.data.subarray(Me*he/K.data.BYTES_PER_ELEMENT,(Me+1)*he/K.data.BYTES_PER_ELEMENT);t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,Me,K.width,K.height,1,ie,be,Ie)}_.clearLayerUpdates()}else t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,K.width,K.height,K.depth,ie,be,K.data)}else t.texImage3D(i.TEXTURE_2D_ARRAY,0,ye,K.width,K.height,K.depth,0,ie,be,K.data);else if(_.isData3DTexture)nt?(st&&t.texStorage3D(i.TEXTURE_3D,Se,ye,K.width,K.height,K.depth),H&&t.texSubImage3D(i.TEXTURE_3D,0,0,0,0,K.width,K.height,K.depth,ie,be,K.data)):t.texImage3D(i.TEXTURE_3D,0,ye,K.width,K.height,K.depth,0,ie,be,K.data);else if(_.isFramebufferTexture){if(st)if(nt)t.texStorage2D(i.TEXTURE_2D,Se,ye,K.width,K.height);else{let he=K.width,Me=K.height;for(let Ie=0;Ie<Se;Ie++)t.texImage2D(i.TEXTURE_2D,Ie,ye,he,Me,0,ie,be,null),he>>=1,Me>>=1}}else if(_.isHTMLTexture){if("texElementImage2D"in i){let he=i.canvas;if(he.hasAttribute("layoutsubtree")||he.setAttribute("layoutsubtree","true"),K.parentNode!==he){he.appendChild(K),d.add(_),he.onpaint=Me=>{let Ie=Me.changedElements;for(let xe of d)Ie.includes(xe.image)&&(xe.needsUpdate=!0)},he.requestPaint();return}if(i.texElementImage2D.length===3)i.texElementImage2D(i.TEXTURE_2D,i.RGBA8,K);else{let Ie=i.RGBA,xe=i.RGBA,He=i.UNSIGNED_BYTE;i.texElementImage2D(i.TEXTURE_2D,0,Ie,xe,He,K)}i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}}else if($e.length>0){if(nt&&st){let he=Je($e[0]);t.texStorage2D(i.TEXTURE_2D,Se,ye,he.width,he.height)}for(let he=0,Me=$e.length;he<Me;he++)we=$e[he],nt?H&&t.texSubImage2D(i.TEXTURE_2D,he,0,0,ie,be,we):t.texImage2D(i.TEXTURE_2D,he,ye,ie,be,we);_.generateMipmaps=!1}else if(nt){if(st){let he=Je(K);t.texStorage2D(i.TEXTURE_2D,Se,ye,he.width,he.height)}H&&t.texSubImage2D(i.TEXTURE_2D,0,0,0,ie,be,K)}else t.texImage2D(i.TEXTURE_2D,0,ye,ie,be,K);p(_)&&w(F),me.__version=le.version,_.onUpdate&&_.onUpdate(_)}A.__version=_.version}function _e(A,_,U){if(_.image.length!==6)return;let F=J(A,_),W=_.source;t.bindTexture(i.TEXTURE_CUBE_MAP,A.__webglTexture,i.TEXTURE0+U);let le=n.get(W);if(W.version!==le.__version||F===!0){t.activeTexture(i.TEXTURE0+U);let me=ft.getPrimaries(ft.workingColorSpace),k=_.colorSpace===ei?null:ft.getPrimaries(_.colorSpace),K=_.colorSpace===ei||me===k?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,_.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,_.premultiplyAlpha),t.pixelStorei(i.UNPACK_ALIGNMENT,_.unpackAlignment),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,K);let ie=_.isCompressedTexture||_.image[0].isCompressedTexture,be=_.image[0]&&_.image[0].isDataTexture,ye=[];for(let xe=0;xe<6;xe++)!ie&&!be?ye[xe]=m(_.image[xe],!0,s.maxCubemapSize):ye[xe]=be?_.image[xe].image:_.image[xe],ye[xe]=gt(_,ye[xe]);let we=ye[0],$e=r.convert(_.format,_.colorSpace),nt=r.convert(_.type),st=b(_.internalFormat,$e,nt,_.normalized,_.colorSpace),H=_.isVideoTexture!==!0,Se=le.__version===void 0||F===!0,he=W.dataReady,Me=v(_,we);Ee(i.TEXTURE_CUBE_MAP,_);let Ie;if(ie){H&&Se&&t.texStorage2D(i.TEXTURE_CUBE_MAP,Me,st,we.width,we.height);for(let xe=0;xe<6;xe++){Ie=ye[xe].mipmaps;for(let He=0;He<Ie.length;He++){let Oe=Ie[He];_.format!==An?$e!==null?H?he&&t.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He,0,0,Oe.width,Oe.height,$e,Oe.data):t.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He,st,Oe.width,Oe.height,0,Oe.data):Ye("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):H?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He,0,0,Oe.width,Oe.height,$e,nt,Oe.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He,st,Oe.width,Oe.height,0,$e,nt,Oe.data)}}}else{if(Ie=_.mipmaps,H&&Se){Ie.length>0&&Me++;let xe=Je(ye[0]);t.texStorage2D(i.TEXTURE_CUBE_MAP,Me,st,xe.width,xe.height)}for(let xe=0;xe<6;xe++)if(be){H?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,ye[xe].width,ye[xe].height,$e,nt,ye[xe].data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,st,ye[xe].width,ye[xe].height,0,$e,nt,ye[xe].data);for(let He=0;He<Ie.length;He++){let xt=Ie[He].image[xe].image;H?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He+1,0,0,xt.width,xt.height,$e,nt,xt.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He+1,st,xt.width,xt.height,0,$e,nt,xt.data)}}else{H?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,$e,nt,ye[xe]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,st,$e,nt,ye[xe]);for(let He=0;He<Ie.length;He++){let Oe=Ie[He];H?he&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He+1,0,0,$e,nt,Oe.image[xe]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+xe,He+1,st,$e,nt,Oe.image[xe])}}}p(_)&&w(i.TEXTURE_CUBE_MAP),le.__version=W.version,_.onUpdate&&_.onUpdate(_)}A.__version=_.version}function ge(A,_,U,F,W,le){let me=r.convert(U.format,U.colorSpace),k=r.convert(U.type),K=b(U.internalFormat,me,k,U.normalized,U.colorSpace),ie=n.get(_),be=n.get(U);if(be.__renderTarget=_,!ie.__hasExternalTextures){let ye=Math.max(1,_.width>>le),we=Math.max(1,_.height>>le);W===i.TEXTURE_3D||W===i.TEXTURE_2D_ARRAY?t.texImage3D(W,le,K,ye,we,_.depth,0,me,k,null):t.texImage2D(W,le,K,ye,we,0,me,k,null)}t.bindFramebuffer(i.FRAMEBUFFER,A),Ve(_)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,F,W,be.__webglTexture,0,qe(_)):(W===i.TEXTURE_2D||W>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&W<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,F,W,be.__webglTexture,le),t.bindFramebuffer(i.FRAMEBUFFER,null)}function Y(A,_,U){if(i.bindRenderbuffer(i.RENDERBUFFER,A),_.depthBuffer){let F=_.depthTexture,W=F&&F.isDepthTexture?F.type:null,le=M(_.stencilBuffer,W),me=_.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;Ve(_)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,qe(_),le,_.width,_.height):U?i.renderbufferStorageMultisample(i.RENDERBUFFER,qe(_),le,_.width,_.height):i.renderbufferStorage(i.RENDERBUFFER,le,_.width,_.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,me,i.RENDERBUFFER,A)}else{let F=_.textures;for(let W=0;W<F.length;W++){let le=F[W],me=r.convert(le.format,le.colorSpace),k=r.convert(le.type),K=b(le.internalFormat,me,k,le.normalized,le.colorSpace);Ve(_)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,qe(_),K,_.width,_.height):U?i.renderbufferStorageMultisample(i.RENDERBUFFER,qe(_),K,_.width,_.height):i.renderbufferStorage(i.RENDERBUFFER,K,_.width,_.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function z(A,_,U){let F=_.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(i.FRAMEBUFFER,A),!(_.depthTexture&&_.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let W=n.get(_.depthTexture);if(W.__renderTarget=_,(!W.__webglTexture||_.depthTexture.image.width!==_.width||_.depthTexture.image.height!==_.height)&&(_.depthTexture.image.width=_.width,_.depthTexture.image.height=_.height,_.depthTexture.needsUpdate=!0),F){if(W.__webglInit===void 0&&(W.__webglInit=!0,_.depthTexture.addEventListener("dispose",S)),W.__webglTexture===void 0){W.__webglTexture=i.createTexture(),t.bindTexture(i.TEXTURE_CUBE_MAP,W.__webglTexture),Ee(i.TEXTURE_CUBE_MAP,_.depthTexture);let ie=r.convert(_.depthTexture.format),be=r.convert(_.depthTexture.type),ye;_.depthTexture.format===ri?ye=i.DEPTH_COMPONENT24:_.depthTexture.format===is&&(ye=i.DEPTH24_STENCIL8);for(let we=0;we<6;we++)i.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+we,0,ye,_.width,_.height,0,ie,be,null)}}else te(_.depthTexture,0);let le=W.__webglTexture,me=qe(_),k=F?i.TEXTURE_CUBE_MAP_POSITIVE_X+U:i.TEXTURE_2D,K=_.depthTexture.format===is?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;if(_.depthTexture.format===ri)Ve(_)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,K,k,le,0,me):i.framebufferTexture2D(i.FRAMEBUFFER,K,k,le,0);else if(_.depthTexture.format===is)Ve(_)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,K,k,le,0,me):i.framebufferTexture2D(i.FRAMEBUFFER,K,k,le,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function Z(A){let _=n.get(A),U=A.isWebGLCubeRenderTarget===!0;if(_.__boundDepthTexture!==A.depthTexture){let F=A.depthTexture;if(_.__depthDisposeCallback&&_.__depthDisposeCallback(),F){let W=()=>{delete _.__boundDepthTexture,delete _.__depthDisposeCallback,F.removeEventListener("dispose",W)};F.addEventListener("dispose",W),_.__depthDisposeCallback=W}_.__boundDepthTexture=F}if(A.depthTexture&&!_.__autoAllocateDepthBuffer)if(U)for(let F=0;F<6;F++)z(_.__webglFramebuffer[F],A,F);else{let F=A.texture.mipmaps;F&&F.length>0?z(_.__webglFramebuffer[0],A,0):z(_.__webglFramebuffer,A,0)}else if(U){_.__webglDepthbuffer=[];for(let F=0;F<6;F++)if(t.bindFramebuffer(i.FRAMEBUFFER,_.__webglFramebuffer[F]),_.__webglDepthbuffer[F]===void 0)_.__webglDepthbuffer[F]=i.createRenderbuffer(),Y(_.__webglDepthbuffer[F],A,!1);else{let W=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,le=_.__webglDepthbuffer[F];i.bindRenderbuffer(i.RENDERBUFFER,le),i.framebufferRenderbuffer(i.FRAMEBUFFER,W,i.RENDERBUFFER,le)}}else{let F=A.texture.mipmaps;if(F&&F.length>0?t.bindFramebuffer(i.FRAMEBUFFER,_.__webglFramebuffer[0]):t.bindFramebuffer(i.FRAMEBUFFER,_.__webglFramebuffer),_.__webglDepthbuffer===void 0)_.__webglDepthbuffer=i.createRenderbuffer(),Y(_.__webglDepthbuffer,A,!1);else{let W=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,le=_.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,le),i.framebufferRenderbuffer(i.FRAMEBUFFER,W,i.RENDERBUFFER,le)}}t.bindFramebuffer(i.FRAMEBUFFER,null)}function pe(A,_,U){let F=n.get(A);_!==void 0&&ge(F.__webglFramebuffer,A,A.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),U!==void 0&&Z(A)}function ue(A){let _=A.texture,U=n.get(A),F=n.get(_);A.addEventListener("dispose",y);let W=A.textures,le=A.isWebGLCubeRenderTarget===!0,me=W.length>1;if(me||(F.__webglTexture===void 0&&(F.__webglTexture=i.createTexture()),F.__version=_.version,o.memory.textures++),le){U.__webglFramebuffer=[];for(let k=0;k<6;k++)if(_.mipmaps&&_.mipmaps.length>0){U.__webglFramebuffer[k]=[];for(let K=0;K<_.mipmaps.length;K++)U.__webglFramebuffer[k][K]=i.createFramebuffer()}else U.__webglFramebuffer[k]=i.createFramebuffer()}else{if(_.mipmaps&&_.mipmaps.length>0){U.__webglFramebuffer=[];for(let k=0;k<_.mipmaps.length;k++)U.__webglFramebuffer[k]=i.createFramebuffer()}else U.__webglFramebuffer=i.createFramebuffer();if(me)for(let k=0,K=W.length;k<K;k++){let ie=n.get(W[k]);ie.__webglTexture===void 0&&(ie.__webglTexture=i.createTexture(),o.memory.textures++)}if(A.samples>0&&Ve(A)===!1){U.__webglMultisampledFramebuffer=i.createFramebuffer(),U.__webglColorRenderbuffer=[],t.bindFramebuffer(i.FRAMEBUFFER,U.__webglMultisampledFramebuffer);for(let k=0;k<W.length;k++){let K=W[k];U.__webglColorRenderbuffer[k]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,U.__webglColorRenderbuffer[k]);let ie=r.convert(K.format,K.colorSpace),be=r.convert(K.type),ye=b(K.internalFormat,ie,be,K.normalized,K.colorSpace,A.isXRRenderTarget===!0),we=qe(A);i.renderbufferStorageMultisample(i.RENDERBUFFER,we,ye,A.width,A.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+k,i.RENDERBUFFER,U.__webglColorRenderbuffer[k])}i.bindRenderbuffer(i.RENDERBUFFER,null),A.depthBuffer&&(U.__webglDepthRenderbuffer=i.createRenderbuffer(),Y(U.__webglDepthRenderbuffer,A,!0)),t.bindFramebuffer(i.FRAMEBUFFER,null)}}if(le){t.bindTexture(i.TEXTURE_CUBE_MAP,F.__webglTexture),Ee(i.TEXTURE_CUBE_MAP,_);for(let k=0;k<6;k++)if(_.mipmaps&&_.mipmaps.length>0)for(let K=0;K<_.mipmaps.length;K++)ge(U.__webglFramebuffer[k][K],A,_,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+k,K);else ge(U.__webglFramebuffer[k],A,_,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+k,0);p(_)&&w(i.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(me){for(let k=0,K=W.length;k<K;k++){let ie=W[k],be=n.get(ie),ye=i.TEXTURE_2D;(A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(ye=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(ye,be.__webglTexture),Ee(ye,ie),ge(U.__webglFramebuffer,A,ie,i.COLOR_ATTACHMENT0+k,ye,0),p(ie)&&w(ye)}t.unbindTexture()}else{let k=i.TEXTURE_2D;if((A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(k=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(k,F.__webglTexture),Ee(k,_),_.mipmaps&&_.mipmaps.length>0)for(let K=0;K<_.mipmaps.length;K++)ge(U.__webglFramebuffer[K],A,_,i.COLOR_ATTACHMENT0,k,K);else ge(U.__webglFramebuffer,A,_,i.COLOR_ATTACHMENT0,k,0);p(_)&&w(k),t.unbindTexture()}A.depthBuffer&&Z(A)}function ve(A){let _=A.textures;for(let U=0,F=_.length;U<F;U++){let W=_[U];if(p(W)){let le=E(A),me=n.get(W).__webglTexture;t.bindTexture(le,me),w(le),t.unbindTexture()}}}let Ae=[],ke=[];function Ce(A){if(A.samples>0){if(Ve(A)===!1){let _=A.textures,U=A.width,F=A.height,W=i.COLOR_BUFFER_BIT,le=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,me=n.get(A),k=_.length>1;if(k)for(let ie=0;ie<_.length;ie++)t.bindFramebuffer(i.FRAMEBUFFER,me.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+ie,i.RENDERBUFFER,null),t.bindFramebuffer(i.FRAMEBUFFER,me.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+ie,i.TEXTURE_2D,null,0);t.bindFramebuffer(i.READ_FRAMEBUFFER,me.__webglMultisampledFramebuffer);let K=A.texture.mipmaps;K&&K.length>0?t.bindFramebuffer(i.DRAW_FRAMEBUFFER,me.__webglFramebuffer[0]):t.bindFramebuffer(i.DRAW_FRAMEBUFFER,me.__webglFramebuffer);for(let ie=0;ie<_.length;ie++){if(A.resolveDepthBuffer&&(A.depthBuffer&&(W|=i.DEPTH_BUFFER_BIT),A.stencilBuffer&&A.resolveStencilBuffer&&(W|=i.STENCIL_BUFFER_BIT)),k){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,me.__webglColorRenderbuffer[ie]);let be=n.get(_[ie]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,be,0)}i.blitFramebuffer(0,0,U,F,0,0,U,F,W,i.NEAREST),l===!0&&(Ae.length=0,ke.length=0,Ae.push(i.COLOR_ATTACHMENT0+ie),A.depthBuffer&&A.resolveDepthBuffer===!1&&(Ae.push(le),ke.push(le),i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,ke)),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,Ae))}if(t.bindFramebuffer(i.READ_FRAMEBUFFER,null),t.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),k)for(let ie=0;ie<_.length;ie++){t.bindFramebuffer(i.FRAMEBUFFER,me.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+ie,i.RENDERBUFFER,me.__webglColorRenderbuffer[ie]);let be=n.get(_[ie]).__webglTexture;t.bindFramebuffer(i.FRAMEBUFFER,me.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+ie,i.TEXTURE_2D,be,0)}t.bindFramebuffer(i.DRAW_FRAMEBUFFER,me.__webglMultisampledFramebuffer)}else if(A.depthBuffer&&A.resolveDepthBuffer===!1&&l){let _=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[_])}}}function qe(A){return Math.min(s.maxSamples,A.samples)}function Ve(A){let _=n.get(A);return A.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&_.__useRenderToTexture!==!1}function O(A){let _=o.render.frame;u.get(A)!==_&&(u.set(A,_),A.update())}function gt(A,_){let U=A.colorSpace,F=A.format,W=A.type;return A.isCompressedTexture===!0||A.isVideoTexture===!0||U!==an&&U!==ei&&(ft.getTransfer(U)===yt?(F!==An||W!==xn)&&Ye("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):it("WebGLTextures: Unsupported texture color space:",U)),_}function Je(A){return typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement?(c.width=A.naturalWidth||A.width,c.height=A.naturalHeight||A.height):typeof VideoFrame<"u"&&A instanceof VideoFrame?(c.width=A.displayWidth,c.height=A.displayHeight):(c.width=A.width,c.height=A.height),c}this.allocateTextureUnit=j,this.resetTextureUnits=N,this.getTextureUnits=V,this.setTextureUnits=B,this.setTexture2D=te,this.setTexture2DArray=D,this.setTexture3D=se,this.setTextureCube=re,this.rebindTextures=pe,this.setupRenderTarget=ue,this.updateRenderTargetMipmap=ve,this.updateMultisampleRenderTarget=Ce,this.setupDepthRenderbuffer=Z,this.setupFrameBufferTexture=ge,this.useMultisampledRTT=Ve,this.isReversedDepthBuffer=function(){return t.buffers.depth.getReversed()}}function Uy(i,e){function t(n,s=ei){let r,o=ft.getTransfer(s);if(n===xn)return i.UNSIGNED_BYTE;if(n===$a)return i.UNSIGNED_SHORT_4_4_4_4;if(n===Qa)return i.UNSIGNED_SHORT_5_5_5_1;if(n===yh)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===bh)return i.UNSIGNED_INT_10F_11F_11F_REV;if(n===vh)return i.BYTE;if(n===_h)return i.SHORT;if(n===vr)return i.UNSIGNED_SHORT;if(n===Ja)return i.INT;if(n===Qn)return i.UNSIGNED_INT;if(n===En)return i.FLOAT;if(n===pi)return i.HALF_FLOAT;if(n===Mh)return i.ALPHA;if(n===Sh)return i.RGB;if(n===An)return i.RGBA;if(n===ri)return i.DEPTH_COMPONENT;if(n===is)return i.DEPTH_STENCIL;if(n===yr)return i.RED;if(n===el)return i.RED_INTEGER;if(n===ss)return i.RG;if(n===tl)return i.RG_INTEGER;if(n===nl)return i.RGBA_INTEGER;if(n===So||n===wo||n===To||n===Eo)if(o===yt)if(r=e.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(n===So)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===wo)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===To)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===Eo)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=e.get("WEBGL_compressed_texture_s3tc"),r!==null){if(n===So)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===wo)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===To)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===Eo)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===il||n===sl||n===rl||n===ol)if(r=e.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(n===il)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===sl)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===rl)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===ol)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===al||n===ll||n===cl||n===hl||n===ul||n===Ao||n===dl)if(r=e.get("WEBGL_compressed_texture_etc"),r!==null){if(n===al||n===ll)return o===yt?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(n===cl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(n===hl)return r.COMPRESSED_R11_EAC;if(n===ul)return r.COMPRESSED_SIGNED_R11_EAC;if(n===Ao)return r.COMPRESSED_RG11_EAC;if(n===dl)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(n===fl||n===pl||n===ml||n===gl||n===xl||n===vl||n===_l||n===yl||n===bl||n===Ml||n===Sl||n===wl||n===Tl||n===El)if(r=e.get("WEBGL_compressed_texture_astc"),r!==null){if(n===fl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===pl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===ml)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===gl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===xl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===vl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===_l)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===yl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===bl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===Ml)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===Sl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===wl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===Tl)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===El)return o===yt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===Al||n===Cl||n===Pl)if(r=e.get("EXT_texture_compression_bptc"),r!==null){if(n===Al)return o===yt?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===Cl)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===Pl)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===Il||n===Rl||n===Co||n===Ll)if(r=e.get("EXT_texture_compression_rgtc"),r!==null){if(n===Il)return r.COMPRESSED_RED_RGTC1_EXT;if(n===Rl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===Co)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===Ll)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===_r?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:t}}var ky=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,Fy=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,Xh=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new to(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new cn({vertexShader:ky,fragmentShader:Fy,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new wt(new ro(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},qh=class extends Yn{constructor(e,t){super();let n=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,u=null,d=null,h=null,f=null,x=null,g=typeof XRWebGLBinding<"u",m=new Xh,p={},w=t.getContextAttributes(),E=null,b=null,M=[],v=[],S=new Le,y=null,T=new Dt;T.viewport=new Mt;let R=new Dt;R.viewport=new Mt;let P=[T,R],I=new Ya,N=null,V=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(J){let ne=M[J];return ne===void 0&&(ne=new hr,M[J]=ne),ne.getTargetRaySpace()},this.getControllerGrip=function(J){let ne=M[J];return ne===void 0&&(ne=new hr,M[J]=ne),ne.getGripSpace()},this.getHand=function(J){let ne=M[J];return ne===void 0&&(ne=new hr,M[J]=ne),ne.getHandSpace()};function B(J){let ne=v.indexOf(J.inputSource);if(ne===-1)return;let q=M[ne];q!==void 0&&(q.update(J.inputSource,J.frame,c||o),q.dispatchEvent({type:J.type,data:J.inputSource}))}function j(){s.removeEventListener("select",B),s.removeEventListener("selectstart",B),s.removeEventListener("selectend",B),s.removeEventListener("squeeze",B),s.removeEventListener("squeezestart",B),s.removeEventListener("squeezeend",B),s.removeEventListener("end",j),s.removeEventListener("inputsourceschange",G);for(let J=0;J<M.length;J++){let ne=v[J];ne!==null&&(v[J]=null,M[J].disconnect(ne))}N=null,V=null,m.reset();for(let J in p)delete p[J];e.setRenderTarget(E),f=null,h=null,d=null,s=null,b=null,Ee.stop(),n.isPresenting=!1,e.setPixelRatio(y),e.setSize(S.width,S.height,!1),n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(J){r=J,n.isPresenting===!0&&Ye("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(J){a=J,n.isPresenting===!0&&Ye("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(J){c=J},this.getBaseLayer=function(){return h!==null?h:f},this.getBinding=function(){return d===null&&g&&(d=new XRWebGLBinding(s,t)),d},this.getFrame=function(){return x},this.getSession=function(){return s},this.setSession=async function(J){if(s=J,s!==null){if(E=e.getRenderTarget(),s.addEventListener("select",B),s.addEventListener("selectstart",B),s.addEventListener("selectend",B),s.addEventListener("squeeze",B),s.addEventListener("squeezestart",B),s.addEventListener("squeezeend",B),s.addEventListener("end",j),s.addEventListener("inputsourceschange",G),w.xrCompatible!==!0&&await t.makeXRCompatible(),y=e.getPixelRatio(),e.getSize(S),g&&"createProjectionLayer"in XRWebGLBinding.prototype){let q=null,oe=null,_e=null;w.depth&&(_e=w.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,q=w.stencil?is:ri,oe=w.stencil?_r:Qn);let ge={colorFormat:t.RGBA8,depthFormat:_e,scaleFactor:r};d=this.getBinding(),h=d.createProjectionLayer(ge),s.updateRenderState({layers:[h]}),e.setPixelRatio(1),e.setSize(h.textureWidth,h.textureHeight,!1),b=new ln(h.textureWidth,h.textureHeight,{format:An,type:xn,depthTexture:new Ii(h.textureWidth,h.textureHeight,oe,void 0,void 0,void 0,void 0,void 0,void 0,q),stencilBuffer:w.stencil,colorSpace:e.outputColorSpace,samples:w.antialias?4:0,resolveDepthBuffer:h.ignoreDepthValues===!1,resolveStencilBuffer:h.ignoreDepthValues===!1})}else{let q={antialias:w.antialias,alpha:!0,depth:w.depth,stencil:w.stencil,framebufferScaleFactor:r};f=new XRWebGLLayer(s,t,q),s.updateRenderState({baseLayer:f}),e.setPixelRatio(1),e.setSize(f.framebufferWidth,f.framebufferHeight,!1),b=new ln(f.framebufferWidth,f.framebufferHeight,{format:An,type:xn,colorSpace:e.outputColorSpace,stencilBuffer:w.stencil,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1})}b.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),Ee.setContext(s),Ee.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return m.getDepthTexture()};function G(J){for(let ne=0;ne<J.removed.length;ne++){let q=J.removed[ne],oe=v.indexOf(q);oe>=0&&(v[oe]=null,M[oe].disconnect(q))}for(let ne=0;ne<J.added.length;ne++){let q=J.added[ne],oe=v.indexOf(q);if(oe===-1){for(let ge=0;ge<M.length;ge++)if(ge>=v.length){v.push(q),oe=ge;break}else if(v[ge]===null){v[ge]=q,oe=ge;break}if(oe===-1)break}let _e=M[oe];_e&&_e.connect(q)}}let te=new L,D=new L;function se(J,ne,q){te.setFromMatrixPosition(ne.matrixWorld),D.setFromMatrixPosition(q.matrixWorld);let oe=te.distanceTo(D),_e=ne.projectionMatrix.elements,ge=q.projectionMatrix.elements,Y=_e[14]/(_e[10]-1),z=_e[14]/(_e[10]+1),Z=(_e[9]+1)/_e[5],pe=(_e[9]-1)/_e[5],ue=(_e[8]-1)/_e[0],ve=(ge[8]+1)/ge[0],Ae=Y*ue,ke=Y*ve,Ce=oe/(-ue+ve),qe=Ce*-ue;if(ne.matrixWorld.decompose(J.position,J.quaternion,J.scale),J.translateX(qe),J.translateZ(Ce),J.matrixWorld.compose(J.position,J.quaternion,J.scale),J.matrixWorldInverse.copy(J.matrixWorld).invert(),_e[10]===-1)J.projectionMatrix.copy(ne.projectionMatrix),J.projectionMatrixInverse.copy(ne.projectionMatrixInverse);else{let Ve=Y+Ce,O=z+Ce,gt=Ae-qe,Je=ke+(oe-qe),A=Z*z/O*Ve,_=pe*z/O*Ve;J.projectionMatrix.makePerspective(gt,Je,A,_,Ve,O),J.projectionMatrixInverse.copy(J.projectionMatrix).invert()}}function re(J,ne){ne===null?J.matrixWorld.copy(J.matrix):J.matrixWorld.multiplyMatrices(ne.matrixWorld,J.matrix),J.matrixWorldInverse.copy(J.matrixWorld).invert()}this.updateCamera=function(J){if(s===null)return;let ne=J.near,q=J.far;m.texture!==null&&(m.depthNear>0&&(ne=m.depthNear),m.depthFar>0&&(q=m.depthFar)),I.near=R.near=T.near=ne,I.far=R.far=T.far=q,(N!==I.near||V!==I.far)&&(s.updateRenderState({depthNear:I.near,depthFar:I.far}),N=I.near,V=I.far),I.layers.mask=J.layers.mask|6,T.layers.mask=I.layers.mask&-5,R.layers.mask=I.layers.mask&-3;let oe=J.parent,_e=I.cameras;re(I,oe);for(let ge=0;ge<_e.length;ge++)re(_e[ge],oe);_e.length===2?se(I,T,R):I.projectionMatrix.copy(T.projectionMatrix),fe(J,I,oe)};function fe(J,ne,q){q===null?J.matrix.copy(ne.matrixWorld):(J.matrix.copy(q.matrixWorld),J.matrix.invert(),J.matrix.multiply(ne.matrixWorld)),J.matrix.decompose(J.position,J.quaternion,J.scale),J.updateMatrixWorld(!0),J.projectionMatrix.copy(ne.projectionMatrix),J.projectionMatrixInverse.copy(ne.projectionMatrixInverse),J.isPerspectiveCamera&&(J.fov=bs*2*Math.atan(1/J.projectionMatrix.elements[5]),J.zoom=1)}this.getCamera=function(){return I},this.getFoveation=function(){if(!(h===null&&f===null))return l},this.setFoveation=function(J){l=J,h!==null&&(h.fixedFoveation=J),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=J)},this.hasDepthSensing=function(){return m.texture!==null},this.getDepthSensingMesh=function(){return m.getMesh(I)},this.getCameraTexture=function(J){return p[J]};let We=null;function ce(J,ne){if(u=ne.getViewerPose(c||o),x=ne,u!==null){let q=u.views;f!==null&&(e.setRenderTargetFramebuffer(b,f.framebuffer),e.setRenderTarget(b));let oe=!1;q.length!==I.cameras.length&&(I.cameras.length=0,oe=!0);for(let z=0;z<q.length;z++){let Z=q[z],pe=null;if(f!==null)pe=f.getViewport(Z);else{let ve=d.getViewSubImage(h,Z);pe=ve.viewport,z===0&&(e.setRenderTargetTextures(b,ve.colorTexture,ve.depthStencilTexture),e.setRenderTarget(b))}let ue=P[z];ue===void 0&&(ue=new Dt,ue.layers.enable(z),ue.viewport=new Mt,P[z]=ue),ue.matrix.fromArray(Z.transform.matrix),ue.matrix.decompose(ue.position,ue.quaternion,ue.scale),ue.projectionMatrix.fromArray(Z.projectionMatrix),ue.projectionMatrixInverse.copy(ue.projectionMatrix).invert(),ue.viewport.set(pe.x,pe.y,pe.width,pe.height),z===0&&(I.matrix.copy(ue.matrix),I.matrix.decompose(I.position,I.quaternion,I.scale)),oe===!0&&I.cameras.push(ue)}let _e=s.enabledFeatures;if(_e&&_e.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&g){d=n.getBinding();let z=d.getDepthInformation(q[0]);z&&z.isValid&&z.texture&&m.init(z,s.renderState)}if(_e&&_e.includes("camera-access")&&g){e.state.unbindTexture(),d=n.getBinding();for(let z=0;z<q.length;z++){let Z=q[z].camera;if(Z){let pe=p[Z];pe||(pe=new to,p[Z]=pe);let ue=d.getCameraImage(Z);pe.sourceTexture=ue}}}}for(let q=0;q<M.length;q++){let oe=v[q],_e=M[q];oe!==null&&_e!==void 0&&_e.update(oe,ne,c||o)}We&&We(J,ne),ne.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:ne}),x=null}let Ee=new ep;Ee.setAnimationLoop(ce),this.setAnimationLoop=function(J){We=J},this.dispose=function(){}}},Oy=new rt,op=new ot;op.set(-1,0,0,0,1,0,0,0,1);function By(i,e){function t(m,p){m.matrixAutoUpdate===!0&&m.updateMatrix(),p.value.copy(m.matrix)}function n(m,p){p.color.getRGB(m.fogColor.value,Ch(i)),p.isFog?(m.fogNear.value=p.near,m.fogFar.value=p.far):p.isFogExp2&&(m.fogDensity.value=p.density)}function s(m,p,w,E,b){p.isNodeMaterial?p.uniformsNeedUpdate=!1:p.isMeshBasicMaterial?r(m,p):p.isMeshLambertMaterial?(r(m,p),p.envMap&&(m.envMapIntensity.value=p.envMapIntensity)):p.isMeshToonMaterial?(r(m,p),d(m,p)):p.isMeshPhongMaterial?(r(m,p),u(m,p),p.envMap&&(m.envMapIntensity.value=p.envMapIntensity)):p.isMeshStandardMaterial?(r(m,p),h(m,p),p.isMeshPhysicalMaterial&&f(m,p,b)):p.isMeshMatcapMaterial?(r(m,p),x(m,p)):p.isMeshDepthMaterial?r(m,p):p.isMeshDistanceMaterial?(r(m,p),g(m,p)):p.isMeshNormalMaterial?r(m,p):p.isLineBasicMaterial?(o(m,p),p.isLineDashedMaterial&&a(m,p)):p.isPointsMaterial?l(m,p,w,E):p.isSpriteMaterial?c(m,p):p.isShadowMaterial?(m.color.value.copy(p.color),m.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(m,p){m.opacity.value=p.opacity,p.color&&m.diffuse.value.copy(p.color),p.emissive&&m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.bumpMap&&(m.bumpMap.value=p.bumpMap,t(p.bumpMap,m.bumpMapTransform),m.bumpScale.value=p.bumpScale,p.side===hn&&(m.bumpScale.value*=-1)),p.normalMap&&(m.normalMap.value=p.normalMap,t(p.normalMap,m.normalMapTransform),m.normalScale.value.copy(p.normalScale),p.side===hn&&m.normalScale.value.negate()),p.displacementMap&&(m.displacementMap.value=p.displacementMap,t(p.displacementMap,m.displacementMapTransform),m.displacementScale.value=p.displacementScale,m.displacementBias.value=p.displacementBias),p.emissiveMap&&(m.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,m.emissiveMapTransform)),p.specularMap&&(m.specularMap.value=p.specularMap,t(p.specularMap,m.specularMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest);let w=e.get(p),E=w.envMap,b=w.envMapRotation;E&&(m.envMap.value=E,m.envMapRotation.value.setFromMatrix4(Oy.makeRotationFromEuler(b)).transpose(),E.isCubeTexture&&E.isRenderTargetTexture===!1&&m.envMapRotation.value.premultiply(op),m.reflectivity.value=p.reflectivity,m.ior.value=p.ior,m.refractionRatio.value=p.refractionRatio),p.lightMap&&(m.lightMap.value=p.lightMap,m.lightMapIntensity.value=p.lightMapIntensity,t(p.lightMap,m.lightMapTransform)),p.aoMap&&(m.aoMap.value=p.aoMap,m.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,m.aoMapTransform))}function o(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform))}function a(m,p){m.dashSize.value=p.dashSize,m.totalSize.value=p.dashSize+p.gapSize,m.scale.value=p.scale}function l(m,p,w,E){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.size.value=p.size*w,m.scale.value=E*.5,p.map&&(m.map.value=p.map,t(p.map,m.uvTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function c(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.rotation.value=p.rotation,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function u(m,p){m.specular.value.copy(p.specular),m.shininess.value=Math.max(p.shininess,1e-4)}function d(m,p){p.gradientMap&&(m.gradientMap.value=p.gradientMap)}function h(m,p){m.metalness.value=p.metalness,p.metalnessMap&&(m.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,m.metalnessMapTransform)),m.roughness.value=p.roughness,p.roughnessMap&&(m.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,m.roughnessMapTransform)),p.envMap&&(m.envMapIntensity.value=p.envMapIntensity)}function f(m,p,w){m.ior.value=p.ior,p.sheen>0&&(m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),m.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(m.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,m.sheenColorMapTransform)),p.sheenRoughnessMap&&(m.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,m.sheenRoughnessMapTransform))),p.clearcoat>0&&(m.clearcoat.value=p.clearcoat,m.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(m.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,m.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(m.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===hn&&m.clearcoatNormalScale.value.negate())),p.dispersion>0&&(m.dispersion.value=p.dispersion),p.iridescence>0&&(m.iridescence.value=p.iridescence,m.iridescenceIOR.value=p.iridescenceIOR,m.iridescenceThicknessMinimum.value=p.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=p.iridescenceThicknessRange[1],p.iridescenceMap&&(m.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,m.iridescenceMapTransform)),p.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),p.transmission>0&&(m.transmission.value=p.transmission,m.transmissionSamplerMap.value=w.texture,m.transmissionSamplerSize.value.set(w.width,w.height),p.transmissionMap&&(m.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,m.transmissionMapTransform)),m.thickness.value=p.thickness,p.thicknessMap&&(m.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=p.attenuationDistance,m.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(m.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(m.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=p.specularIntensity,m.specularColor.value.copy(p.specularColor),p.specularColorMap&&(m.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,m.specularColorMapTransform)),p.specularIntensityMap&&(m.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,m.specularIntensityMapTransform))}function x(m,p){p.matcap&&(m.matcap.value=p.matcap)}function g(m,p){let w=e.get(p).light;m.referencePosition.value.setFromMatrixPosition(w.matrixWorld),m.nearDistance.value=w.shadow.camera.near,m.farDistance.value=w.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:s}}function zy(i,e,t,n){let s={},r={},o=[],a=i.getParameter(i.MAX_UNIFORM_BUFFER_BINDINGS);function l(b,M){let v=M.program;n.uniformBlockBinding(b,v)}function c(b,M){let v=s[b.id];v===void 0&&(m(b),v=u(b),s[b.id]=v,b.addEventListener("dispose",w));let S=M.program;n.updateUBOMapping(b,S);let y=e.render.frame;r[b.id]!==y&&(h(b),r[b.id]=y)}function u(b){let M=d();b.__bindingPointIndex=M;let v=i.createBuffer(),S=b.__size,y=b.usage;return i.bindBuffer(i.UNIFORM_BUFFER,v),i.bufferData(i.UNIFORM_BUFFER,S,y),i.bindBuffer(i.UNIFORM_BUFFER,null),i.bindBufferBase(i.UNIFORM_BUFFER,M,v),v}function d(){for(let b=0;b<a;b++)if(o.indexOf(b)===-1)return o.push(b),b;return it("WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function h(b){let M=s[b.id],v=b.uniforms,S=b.__cache;i.bindBuffer(i.UNIFORM_BUFFER,M);for(let y=0,T=v.length;y<T;y++){let R=v[y];if(Array.isArray(R))for(let P=0,I=R.length;P<I;P++)f(R[P],y,P,S);else f(R,y,0,S)}i.bindBuffer(i.UNIFORM_BUFFER,null)}function f(b,M,v,S){if(g(b,M,v,S)===!0){let y=b.__offset,T=b.value;if(Array.isArray(T)){let R=0;for(let P=0;P<T.length;P++){let I=T[P],N=p(I);x(I,b.__data,R),typeof I!="number"&&typeof I!="boolean"&&!I.isMatrix3&&!ArrayBuffer.isView(I)&&(R+=N.storage/Float32Array.BYTES_PER_ELEMENT)}}else x(T,b.__data,0);i.bufferSubData(i.UNIFORM_BUFFER,y,b.__data)}}function x(b,M,v){typeof b=="number"||typeof b=="boolean"?M[0]=b:b.isMatrix3?(M[0]=b.elements[0],M[1]=b.elements[1],M[2]=b.elements[2],M[3]=0,M[4]=b.elements[3],M[5]=b.elements[4],M[6]=b.elements[5],M[7]=0,M[8]=b.elements[6],M[9]=b.elements[7],M[10]=b.elements[8],M[11]=0):ArrayBuffer.isView(b)?M.set(new b.constructor(b.buffer,b.byteOffset,M.length)):b.toArray(M,v)}function g(b,M,v,S){let y=b.value,T=M+"_"+v;if(S[T]===void 0)return typeof y=="number"||typeof y=="boolean"?S[T]=y:ArrayBuffer.isView(y)?S[T]=y.slice():S[T]=y.clone(),!0;{let R=S[T];if(typeof y=="number"||typeof y=="boolean"){if(R!==y)return S[T]=y,!0}else{if(ArrayBuffer.isView(y))return!0;if(R.equals(y)===!1)return R.copy(y),!0}}return!1}function m(b){let M=b.uniforms,v=0,S=16;for(let T=0,R=M.length;T<R;T++){let P=Array.isArray(M[T])?M[T]:[M[T]];for(let I=0,N=P.length;I<N;I++){let V=P[I],B=Array.isArray(V.value)?V.value:[V.value];for(let j=0,G=B.length;j<G;j++){let te=B[j],D=p(te),se=v%S,re=se%D.boundary,fe=se+re;v+=re,fe!==0&&S-fe<D.storage&&(v+=S-fe),V.__data=new Float32Array(D.storage/Float32Array.BYTES_PER_ELEMENT),V.__offset=v,v+=D.storage}}}let y=v%S;return y>0&&(v+=S-y),b.__size=v,b.__cache={},this}function p(b){let M={boundary:0,storage:0};return typeof b=="number"||typeof b=="boolean"?(M.boundary=4,M.storage=4):b.isVector2?(M.boundary=8,M.storage=8):b.isVector3||b.isColor?(M.boundary=16,M.storage=12):b.isVector4?(M.boundary=16,M.storage=16):b.isMatrix3?(M.boundary=48,M.storage=48):b.isMatrix4?(M.boundary=64,M.storage=64):b.isTexture?Ye("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(b)?(M.boundary=16,M.storage=b.byteLength):Ye("WebGLRenderer: Unsupported uniform value type.",b),M}function w(b){let M=b.target;M.removeEventListener("dispose",w);let v=o.indexOf(M.__bindingPointIndex);o.splice(v,1),i.deleteBuffer(s[M.id]),delete s[M.id],delete r[M.id]}function E(){for(let b in s)i.deleteBuffer(s[b]);o=[],s={},r={}}return{bind:l,update:c,dispose:E}}var Vy=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),mi=null;function Hy(){return mi===null&&(mi=new $i(Vy,16,16,ss,pi),mi.name="DFG_LUT",mi.minFilter=Ot,mi.magFilter=Ot,mi.wrapS=Dn,mi.wrapT=Dn,mi.generateMipmaps=!1,mi.needsUpdate=!0),mi}var xi=class{constructor(e={}){let{canvas:t=Tf(),context:n=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:d=!1,reversedDepthBuffer:h=!1,outputBufferType:f=xn}=e;this.isWebGLRenderer=!0;let x;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");x=n.getContextAttributes().alpha}else x=o;let g=f,m=new Set([nl,tl,el]),p=new Set([xn,Qn,vr,_r,$a,Qa]),w=new Uint32Array(4),E=new Int32Array(4),b=new L,M=null,v=null,S=[],y=[],T=null;this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Jn,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let R=this,P=!1,I=null,N=null,V=null,B=null;this._outputColorSpace=Wt;let j=0,G=0,te=null,D=-1,se=null,re=new Mt,fe=new Mt,We=null,ce=new tt(0),Ee=0,J=t.width,ne=t.height,q=1,oe=null,_e=null,ge=new Mt(0,0,J,ne),Y=new Mt(0,0,J,ne),z=!1,Z=new Qi,pe=!1,ue=!1,ve=new rt,Ae=new L,ke=new Mt,Ce={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},qe=!1;function Ve(){return te===null?q:1}let O=n;function gt(C,X){return t.getContext(C,X)}try{let C={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:u,failIfMajorPerformanceCaveat:d};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"185"}`),t.addEventListener("webglcontextlost",xt,!1),t.addEventListener("webglcontextrestored",at,!1),t.addEventListener("webglcontextcreationerror",Pn,!1),O===null){let X="webgl2";if(O=gt(X,C),O===null)throw gt(X)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}}catch(C){throw it("WebGLRenderer: "+C.message),C}let Je,A,_,U,F,W,le,me,k,K,ie,be,ye,we,$e,nt,st,H,Se,he,Me,Ie,xe;function He(){Je=new Zv(O),Je.init(),Me=new Uy(O,Je),A=new Vv(O,Je,e,Me),_=new Ny(O,Je),A.reversedDepthBuffer&&h&&_.buffers.depth.setReversed(!0),N=O.createFramebuffer(),V=O.createFramebuffer(),B=O.createFramebuffer(),U=new $v(O),F=new _y,W=new Dy(O,Je,_,F,A,Me,U),le=new jv(R),me=new ng(O),Ie=new Bv(O,me),k=new Kv(O,me,U,Ie),K=new e_(O,k,me,Ie,U),H=new Qv(O,A,W),$e=new Hv(F),ie=new vy(R,le,Je,A,Ie,$e),be=new By(R,F),ye=new by,we=new Ay(Je),st=new Ov(R,le,_,K,x,l),nt=new Ly(R,K,A),xe=new zy(O,U,A,_),Se=new zv(O,Je,U),he=new Jv(O,Je,U),U.programs=ie.programs,R.capabilities=A,R.extensions=Je,R.properties=F,R.renderLists=ye,R.shadowMap=nt,R.state=_,R.info=U}He(),g!==xn&&(T=new n_(g,t.width,t.height,a,s,r));let Oe=new qh(R,O);this.xr=Oe,this.getContext=function(){return O},this.getContextAttributes=function(){return O.getContextAttributes()},this.forceContextLoss=function(){let C=Je.get("WEBGL_lose_context");C&&C.loseContext()},this.forceContextRestore=function(){let C=Je.get("WEBGL_lose_context");C&&C.restoreContext()},this.getPixelRatio=function(){return q},this.setPixelRatio=function(C){C!==void 0&&(q=C,this.setSize(J,ne,!1))},this.getSize=function(C){return C.set(J,ne)},this.setSize=function(C,X,ee=!0){if(Oe.isPresenting){Ye("WebGLRenderer: Can't change size while VR device is presenting.");return}J=C,ne=X,t.width=Math.floor(C*q),t.height=Math.floor(X*q),ee===!0&&(t.style.width=C+"px",t.style.height=X+"px"),T!==null&&T.setSize(t.width,t.height),this.setViewport(0,0,C,X)},this.getDrawingBufferSize=function(C){return C.set(J*q,ne*q).floor()},this.setDrawingBufferSize=function(C,X,ee){J=C,ne=X,q=ee,t.width=Math.floor(C*ee),t.height=Math.floor(X*ee),this.setViewport(0,0,C,X)},this.setEffects=function(C){if(g===xn){it("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(C){for(let X=0;X<C.length;X++)if(C[X].isOutputPass===!0){Ye("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}T.setEffects(C||[])},this.getCurrentViewport=function(C){return C.copy(re)},this.getViewport=function(C){return C.copy(ge)},this.setViewport=function(C,X,ee,$){C.isVector4?ge.set(C.x,C.y,C.z,C.w):ge.set(C,X,ee,$),_.viewport(re.copy(ge).multiplyScalar(q).round())},this.getScissor=function(C){return C.copy(Y)},this.setScissor=function(C,X,ee,$){C.isVector4?Y.set(C.x,C.y,C.z,C.w):Y.set(C,X,ee,$),_.scissor(fe.copy(Y).multiplyScalar(q).round())},this.getScissorTest=function(){return z},this.setScissorTest=function(C){_.setScissorTest(z=C)},this.setOpaqueSort=function(C){oe=C},this.setTransparentSort=function(C){_e=C},this.getClearColor=function(C){return C.copy(st.getClearColor())},this.setClearColor=function(){st.setClearColor(...arguments)},this.getClearAlpha=function(){return st.getClearAlpha()},this.setClearAlpha=function(){st.setClearAlpha(...arguments)},this.clear=function(C=!0,X=!0,ee=!0){let $=0;if(C){let Q=!1;if(te!==null){let Ue=te.texture.format;Q=m.has(Ue)}if(Q){let Ue=te.texture.type,Ge=p.has(Ue),Re=st.getClearColor(),Ze=st.getClearAlpha(),Qe=Re.r,lt=Re.g,dt=Re.b;Ge?(w[0]=Qe,w[1]=lt,w[2]=dt,w[3]=Ze,O.clearBufferuiv(O.COLOR,0,w)):(E[0]=Qe,E[1]=lt,E[2]=dt,E[3]=Ze,O.clearBufferiv(O.COLOR,0,E))}else $|=O.COLOR_BUFFER_BIT}X&&($|=O.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),ee&&($|=O.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),$!==0&&O.clear($)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(C){C.setRenderer(this),I=C},this.dispose=function(){t.removeEventListener("webglcontextlost",xt,!1),t.removeEventListener("webglcontextrestored",at,!1),t.removeEventListener("webglcontextcreationerror",Pn,!1),st.dispose(),ye.dispose(),we.dispose(),F.dispose(),le.dispose(),K.dispose(),Ie.dispose(),xe.dispose(),ie.dispose(),Oe.dispose(),Oe.removeEventListener("sessionstart",Gu),Oe.removeEventListener("sessionend",Wu),cs.stop()};function xt(C){C.preventDefault(),jr("WebGLRenderer: Context Lost."),P=!0}function at(){jr("WebGLRenderer: Context Restored."),P=!1;let C=U.autoReset,X=nt.enabled,ee=nt.autoUpdate,$=nt.needsUpdate,Q=nt.type;He(),U.autoReset=C,nt.enabled=X,nt.autoUpdate=ee,nt.needsUpdate=$,nt.type=Q}function Pn(C){it("WebGLRenderer: A WebGL context could not be created. Reason: ",C.statusMessage)}function In(C){let X=C.target;X.removeEventListener("dispose",In),Cm(X)}function Cm(C){Pm(C),F.remove(C)}function Pm(C){let X=F.get(C).programs;X!==void 0&&(X.forEach(function(ee){ie.releaseProgram(ee)}),C.isShaderMaterial&&ie.releaseShaderCache(C))}this.renderBufferDirect=function(C,X,ee,$,Q,Ue){X===null&&(X=Ce);let Ge=Q.isMesh&&Q.matrixWorld.determinantAffine()<0,Re=Lm(C,X,ee,$,Q);_.setMaterial($,Ge);let Ze=ee.index,Qe=1;if($.wireframe===!0){if(Ze=k.getWireframeAttribute(ee),Ze===void 0)return;Qe=2}let lt=ee.drawRange,dt=ee.attributes.position,et=lt.start*Qe,St=(lt.start+lt.count)*Qe;Ue!==null&&(et=Math.max(et,Ue.start*Qe),St=Math.min(St,(Ue.start+Ue.count)*Qe)),Ze!==null?(et=Math.max(et,0),St=Math.min(St,Ze.count)):dt!=null&&(et=Math.max(et,0),St=Math.min(St,dt.count));let Ut=St-et;if(Ut<0||Ut===1/0)return;Ie.setup(Q,$,Re,ee,Ze);let Nt,Et=Se;if(Ze!==null&&(Nt=me.get(Ze),Et=he,Et.setIndex(Nt)),Q.isMesh)$.wireframe===!0?(_.setLineWidth($.wireframeLinewidth*Ve()),Et.setMode(O.LINES)):Et.setMode(O.TRIANGLES);else if(Q.isLine){let Jt=$.linewidth;Jt===void 0&&(Jt=1),_.setLineWidth(Jt*Ve()),Q.isLineSegments?Et.setMode(O.LINES):Q.isLineLoop?Et.setMode(O.LINE_LOOP):Et.setMode(O.LINE_STRIP)}else Q.isPoints?Et.setMode(O.POINTS):Q.isSprite&&Et.setMode(O.TRIANGLES);if(Q.isBatchedMesh)if(Je.get("WEBGL_multi_draw"))Et.renderMultiDraw(Q._multiDrawStarts,Q._multiDrawCounts,Q._multiDrawCount);else{let Jt=Q._multiDrawStarts,Be=Q._multiDrawCounts,yn=Q._multiDrawCount,vt=Ze?me.get(Ze).bytesPerElement:1,Rn=F.get($).currentProgram.getUniforms();for(let ni=0;ni<yn;ni++)Rn.setValue(O,"_gl_DrawID",ni),Et.render(Jt[ni]/vt,Be[ni])}else if(Q.isInstancedMesh)Et.renderInstances(et,Ut,Q.count);else if(ee.isInstancedBufferGeometry){let Jt=ee._maxInstanceCount!==void 0?ee._maxInstanceCount:1/0,Be=Math.min(ee.instanceCount,Jt);Et.renderInstances(et,Ut,Be)}else Et.render(et,Ut)};function Hu(C,X,ee){C.transparent===!0&&C.side===gn&&C.forceSinglePass===!1?(C.side=hn,C.needsUpdate=!0,Oo(C,X,ee),C.side=qn,C.needsUpdate=!0,Oo(C,X,ee),C.side=gn):Oo(C,X,ee)}this.compile=function(C,X,ee=null){ee===null&&(ee=C),v=we.get(ee),v.init(X),y.push(v),ee.traverseVisible(function(Q){Q.isLight&&Q.layers.test(X.layers)&&(v.pushLight(Q),Q.castShadow&&v.pushShadow(Q))}),C!==ee&&C.traverseVisible(function(Q){Q.isLight&&Q.layers.test(X.layers)&&(v.pushLight(Q),Q.castShadow&&v.pushShadow(Q))}),v.setupLights();let $=new Set;return C.traverse(function(Q){if(!(Q.isMesh||Q.isPoints||Q.isLine||Q.isSprite))return;let Ue=Q.material;if(Ue)if(Array.isArray(Ue))for(let Ge=0;Ge<Ue.length;Ge++){let Re=Ue[Ge];Hu(Re,ee,Q),$.add(Re)}else Hu(Ue,ee,Q),$.add(Ue)}),v=y.pop(),$},this.compileAsync=function(C,X,ee=null){let $=this.compile(C,X,ee);return new Promise(Q=>{function Ue(){if($.forEach(function(Ge){F.get(Ge).currentProgram.isReady()&&$.delete(Ge)}),$.size===0){Q(C);return}setTimeout(Ue,10)}Je.get("KHR_parallel_shader_compile")!==null?Ue():setTimeout(Ue,10)})};let rc=null;function Im(C){rc&&rc(C)}function Gu(){cs.stop()}function Wu(){cs.start()}let cs=new ep;cs.setAnimationLoop(Im),typeof self<"u"&&cs.setContext(self),this.setAnimationLoop=function(C){rc=C,Oe.setAnimationLoop(C),C===null?cs.stop():cs.start()},Oe.addEventListener("sessionstart",Gu),Oe.addEventListener("sessionend",Wu),this.render=function(C,X){if(X!==void 0&&X.isCamera!==!0){it("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(P===!0)return;I!==null&&I.renderStart(C,X);let ee=Oe.enabled===!0&&Oe.isPresenting===!0,$=T!==null&&(te===null||ee)&&T.begin(R,te);if(C.matrixWorldAutoUpdate===!0&&C.updateMatrixWorld(),X.parent===null&&X.matrixWorldAutoUpdate===!0&&X.updateMatrixWorld(),Oe.enabled===!0&&Oe.isPresenting===!0&&(T===null||T.isCompositing()===!1)&&(Oe.cameraAutoUpdate===!0&&Oe.updateCamera(X),X=Oe.getCamera()),C.isScene===!0&&C.onBeforeRender(R,C,X,te),v=we.get(C,y.length),v.init(X),v.state.textureUnits=W.getTextureUnits(),y.push(v),ve.multiplyMatrices(X.projectionMatrix,X.matrixWorldInverse),Z.setFromProjectionMatrix(ve,Wn,X.reversedDepth),ue=this.localClippingEnabled,pe=$e.init(this.clippingPlanes,ue),M=ye.get(C,S.length),M.init(),S.push(M),Oe.enabled===!0&&Oe.isPresenting===!0){let Ge=R.xr.getDepthSensingMesh();Ge!==null&&oc(Ge,X,-1/0,R.sortObjects)}oc(C,X,0,R.sortObjects),M.finish(),R.sortObjects===!0&&M.sort(oe,_e,X.reversedDepth),qe=Oe.enabled===!1||Oe.isPresenting===!1||Oe.hasDepthSensing()===!1,qe&&st.addToRenderList(M,C),this.info.render.frame++,this.info.autoReset===!0&&this.info.reset(),pe===!0&&$e.beginShadows();let Q=v.state.shadowsArray;if(nt.render(Q,C,X),pe===!0&&$e.endShadows(),($&&T.hasRenderPass())===!1){let Ge=M.opaque,Re=M.transmissive;if(v.setupLights(),X.isArrayCamera){let Ze=X.cameras;if(Re.length>0)for(let Qe=0,lt=Ze.length;Qe<lt;Qe++){let dt=Ze[Qe];qu(Ge,Re,C,dt)}qe&&st.render(C);for(let Qe=0,lt=Ze.length;Qe<lt;Qe++){let dt=Ze[Qe];Xu(M,C,dt,dt.viewport)}}else Re.length>0&&qu(Ge,Re,C,X),qe&&st.render(C),Xu(M,C,X)}te!==null&&G===0&&(W.updateMultisampleRenderTarget(te),W.updateRenderTargetMipmap(te)),$&&T.end(R),C.isScene===!0&&C.onAfterRender(R,C,X),Ie.resetDefaultState(),D=-1,se=null,y.pop(),y.length>0?(v=y[y.length-1],W.setTextureUnits(v.state.textureUnits),pe===!0&&$e.setGlobalState(R.clippingPlanes,v.state.camera)):v=null,S.pop(),S.length>0?M=S[S.length-1]:M=null,I!==null&&I.renderEnd()};function oc(C,X,ee,$){if(C.visible===!1)return;if(C.layers.test(X.layers)){if(C.isGroup)ee=C.renderOrder;else if(C.isLOD)C.autoUpdate===!0&&C.update(X);else if(C.isLightProbeGrid)v.pushLightProbeGrid(C);else if(C.isLight)v.pushLight(C),C.castShadow&&v.pushShadow(C);else if(C.isSprite){if(!C.frustumCulled||Z.intersectsSprite(C)){$&&ke.setFromMatrixPosition(C.matrixWorld).applyMatrix4(ve);let Ge=K.update(C),Re=C.material;Re.visible&&M.push(C,Ge,Re,ee,ke.z,null)}}else if((C.isMesh||C.isLine||C.isPoints)&&(!C.frustumCulled||Z.intersectsObject(C))){let Ge=K.update(C),Re=C.material;if($&&(C.boundingSphere!==void 0?(C.boundingSphere===null&&C.computeBoundingSphere(),ke.copy(C.boundingSphere.center)):(Ge.boundingSphere===null&&Ge.computeBoundingSphere(),ke.copy(Ge.boundingSphere.center)),ke.applyMatrix4(C.matrixWorld).applyMatrix4(ve)),Array.isArray(Re)){let Ze=Ge.groups;for(let Qe=0,lt=Ze.length;Qe<lt;Qe++){let dt=Ze[Qe],et=Re[dt.materialIndex];et&&et.visible&&M.push(C,Ge,et,ee,ke.z,dt)}}else Re.visible&&M.push(C,Ge,Re,ee,ke.z,null)}}let Ue=C.children;for(let Ge=0,Re=Ue.length;Ge<Re;Ge++)oc(Ue[Ge],X,ee,$)}function Xu(C,X,ee,$){let{opaque:Q,transmissive:Ue,transparent:Ge}=C;v.setupLightsView(ee),pe===!0&&$e.setGlobalState(R.clippingPlanes,ee),$&&_.viewport(re.copy($)),Q.length>0&&Fo(Q,X,ee),Ue.length>0&&Fo(Ue,X,ee),Ge.length>0&&Fo(Ge,X,ee),_.buffers.depth.setTest(!0),_.buffers.depth.setMask(!0),_.buffers.color.setMask(!0),_.setPolygonOffset(!1)}function qu(C,X,ee,$){if((ee.isScene===!0?ee.overrideMaterial:null)!==null)return;if(v.state.transmissionRenderTarget[$.id]===void 0){let et=Je.has("EXT_color_buffer_half_float")||Je.has("EXT_color_buffer_float");v.state.transmissionRenderTarget[$.id]=new ln(1,1,{generateMipmaps:!0,type:et?pi:xn,minFilter:$n,samples:Math.max(4,A.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:ft.workingColorSpace})}let Ue=v.state.transmissionRenderTarget[$.id],Ge=$.viewport||re;Ue.setSize(Ge.z*R.transmissionResolutionScale,Ge.w*R.transmissionResolutionScale);let Re=R.getRenderTarget(),Ze=R.getActiveCubeFace(),Qe=R.getActiveMipmapLevel();R.setRenderTarget(Ue),R.getClearColor(ce),Ee=R.getClearAlpha(),Ee<1&&R.setClearColor(16777215,.5),R.clear(),qe&&st.render(ee);let lt=R.toneMapping;R.toneMapping=Jn;let dt=$.viewport;if($.viewport!==void 0&&($.viewport=void 0),v.setupLightsView($),pe===!0&&$e.setGlobalState(R.clippingPlanes,$),Fo(C,ee,$),W.updateMultisampleRenderTarget(Ue),W.updateRenderTargetMipmap(Ue),Je.has("WEBGL_multisampled_render_to_texture")===!1){let et=!1;for(let St=0,Ut=X.length;St<Ut;St++){let Nt=X[St],{object:Et,geometry:Jt,material:Be,group:yn}=Nt;if(Be.side===gn&&Et.layers.test($.layers)){let vt=Be.side;Be.side=hn,Be.needsUpdate=!0,Yu(Et,ee,$,Jt,Be,yn),Be.side=vt,Be.needsUpdate=!0,et=!0}}et===!0&&(W.updateMultisampleRenderTarget(Ue),W.updateRenderTargetMipmap(Ue))}R.setRenderTarget(Re,Ze,Qe),R.setClearColor(ce,Ee),dt!==void 0&&($.viewport=dt),R.toneMapping=lt}function Fo(C,X,ee){let $=X.isScene===!0?X.overrideMaterial:null;for(let Q=0,Ue=C.length;Q<Ue;Q++){let Ge=C[Q],{object:Re,geometry:Ze,group:Qe}=Ge,lt=Ge.material;lt.allowOverride===!0&&$!==null&&(lt=$),Re.layers.test(ee.layers)&&Yu(Re,X,ee,Ze,lt,Qe)}}function Yu(C,X,ee,$,Q,Ue){C.onBeforeRender(R,X,ee,$,Q,Ue),C.modelViewMatrix.multiplyMatrices(ee.matrixWorldInverse,C.matrixWorld),C.normalMatrix.getNormalMatrix(C.modelViewMatrix),Q.onBeforeRender(R,X,ee,$,C,Ue),Q.transparent===!0&&Q.side===gn&&Q.forceSinglePass===!1?(Q.side=hn,Q.needsUpdate=!0,R.renderBufferDirect(ee,X,$,Q,C,Ue),Q.side=qn,Q.needsUpdate=!0,R.renderBufferDirect(ee,X,$,Q,C,Ue),Q.side=gn):R.renderBufferDirect(ee,X,$,Q,C,Ue),C.onAfterRender(R,X,ee,$,Q,Ue)}function Oo(C,X,ee){X.isScene!==!0&&(X=Ce);let $=F.get(C),Q=v.state.lights,Ue=v.state.shadowsArray,Ge=Q.state.version,Re=ie.getParameters(C,Q.state,Ue,X,ee,v.state.lightProbeGridArray),Ze=ie.getProgramCacheKey(Re),Qe=$.programs;$.environment=C.isMeshStandardMaterial||C.isMeshLambertMaterial||C.isMeshPhongMaterial?X.environment:null,$.fog=X.fog;let lt=C.isMeshStandardMaterial||C.isMeshLambertMaterial&&!C.envMap||C.isMeshPhongMaterial&&!C.envMap;$.envMap=le.get(C.envMap||$.environment,lt),$.envMapRotation=$.environment!==null&&C.envMap===null?X.environmentRotation:C.envMapRotation,Qe===void 0&&(C.addEventListener("dispose",In),Qe=new Map,$.programs=Qe);let dt=Qe.get(Ze);if(dt!==void 0){if($.currentProgram===dt&&$.lightsStateVersion===Ge)return Zu(C,Re),dt}else Re.uniforms=ie.getUniforms(C),I!==null&&C.isNodeMaterial&&I.build(C,ee,Re),C.onBeforeCompile(Re,R),dt=ie.acquireProgram(Re,Ze),Qe.set(Ze,dt),$.uniforms=Re.uniforms;let et=$.uniforms;return(!C.isShaderMaterial&&!C.isRawShaderMaterial||C.clipping===!0)&&(et.clippingPlanes=$e.uniform),Zu(C,Re),$.needsLights=Dm(C),$.lightsStateVersion=Ge,$.needsLights&&(et.ambientLightColor.value=Q.state.ambient,et.lightProbe.value=Q.state.probe,et.directionalLights.value=Q.state.directional,et.directionalLightShadows.value=Q.state.directionalShadow,et.spotLights.value=Q.state.spot,et.spotLightShadows.value=Q.state.spotShadow,et.rectAreaLights.value=Q.state.rectArea,et.ltc_1.value=Q.state.rectAreaLTC1,et.ltc_2.value=Q.state.rectAreaLTC2,et.pointLights.value=Q.state.point,et.pointLightShadows.value=Q.state.pointShadow,et.hemisphereLights.value=Q.state.hemi,et.directionalShadowMatrix.value=Q.state.directionalShadowMatrix,et.spotLightMatrix.value=Q.state.spotLightMatrix,et.spotLightMap.value=Q.state.spotLightMap,et.pointShadowMatrix.value=Q.state.pointShadowMatrix),$.lightProbeGrid=v.state.lightProbeGridArray.length>0,$.currentProgram=dt,$.uniformsList=null,dt}function ju(C){if(C.uniformsList===null){let X=C.currentProgram.getUniforms();C.uniformsList=Sr.seqWithValue(X.seq,C.uniforms)}return C.uniformsList}function Zu(C,X){let ee=F.get(C);ee.outputColorSpace=X.outputColorSpace,ee.batching=X.batching,ee.batchingColor=X.batchingColor,ee.instancing=X.instancing,ee.instancingColor=X.instancingColor,ee.instancingMorph=X.instancingMorph,ee.skinning=X.skinning,ee.morphTargets=X.morphTargets,ee.morphNormals=X.morphNormals,ee.morphColors=X.morphColors,ee.morphTargetsCount=X.morphTargetsCount,ee.numClippingPlanes=X.numClippingPlanes,ee.numIntersection=X.numClipIntersection,ee.vertexAlphas=X.vertexAlphas,ee.vertexTangents=X.vertexTangents,ee.toneMapping=X.toneMapping}function Rm(C,X){if(C.length===0)return null;if(C.length===1)return C[0].texture!==null?C[0]:null;b.setFromMatrixPosition(X.matrixWorld);for(let ee=0,$=C.length;ee<$;ee++){let Q=C[ee];if(Q.texture!==null&&Q.boundingBox.containsPoint(b))return Q}return null}function Lm(C,X,ee,$,Q){X.isScene!==!0&&(X=Ce),W.resetTextureUnits();let Ue=X.fog,Ge=$.isMeshStandardMaterial||$.isMeshLambertMaterial||$.isMeshPhongMaterial?X.environment:null,Re=te===null?R.outputColorSpace:te.isXRRenderTarget===!0?te.texture.colorSpace:ft.workingColorSpace,Ze=$.isMeshStandardMaterial||$.isMeshLambertMaterial&&!$.envMap||$.isMeshPhongMaterial&&!$.envMap,Qe=le.get($.envMap||Ge,Ze),lt=$.vertexColors===!0&&!!ee.attributes.color&&ee.attributes.color.itemSize===4,dt=!!ee.attributes.tangent&&(!!$.normalMap||$.anisotropy>0),et=!!ee.morphAttributes.position,St=!!ee.morphAttributes.normal,Ut=!!ee.morphAttributes.color,Nt=Jn;$.toneMapped&&(te===null||te.isXRRenderTarget===!0)&&(Nt=R.toneMapping);let Et=ee.morphAttributes.position||ee.morphAttributes.normal||ee.morphAttributes.color,Jt=Et!==void 0?Et.length:0,Be=F.get($),yn=v.state.lights;if(pe===!0&&(ue===!0||C!==se)){let Pt=C===se&&$.id===D;$e.setState($,C,Pt)}let vt=!1;$.version===Be.__version?(Be.needsLights&&Be.lightsStateVersion!==yn.state.version||Be.outputColorSpace!==Re||Q.isBatchedMesh&&Be.batching===!1||!Q.isBatchedMesh&&Be.batching===!0||Q.isBatchedMesh&&Be.batchingColor===!0&&Q.colorTexture===null||Q.isBatchedMesh&&Be.batchingColor===!1&&Q.colorTexture!==null||Q.isInstancedMesh&&Be.instancing===!1||!Q.isInstancedMesh&&Be.instancing===!0||Q.isSkinnedMesh&&Be.skinning===!1||!Q.isSkinnedMesh&&Be.skinning===!0||Q.isInstancedMesh&&Be.instancingColor===!0&&Q.instanceColor===null||Q.isInstancedMesh&&Be.instancingColor===!1&&Q.instanceColor!==null||Q.isInstancedMesh&&Be.instancingMorph===!0&&Q.morphTexture===null||Q.isInstancedMesh&&Be.instancingMorph===!1&&Q.morphTexture!==null||Be.envMap!==Qe||$.fog===!0&&Be.fog!==Ue||Be.numClippingPlanes!==void 0&&(Be.numClippingPlanes!==$e.numPlanes||Be.numIntersection!==$e.numIntersection)||Be.vertexAlphas!==lt||Be.vertexTangents!==dt||Be.morphTargets!==et||Be.morphNormals!==St||Be.morphColors!==Ut||Be.toneMapping!==Nt||Be.morphTargetsCount!==Jt||!!Be.lightProbeGrid!=v.state.lightProbeGridArray.length>0)&&(vt=!0):(vt=!0,Be.__version=$.version);let Rn=Be.currentProgram;vt===!0&&(Rn=Oo($,X,Q),I&&$.isNodeMaterial&&I.onUpdateProgram($,Rn,Be));let ni=!1,zi=!1,Vs=!1,At=Rn.getUniforms(),kt=Be.uniforms;if(_.useProgram(Rn.program)&&(ni=!0,zi=!0,Vs=!0),$.id!==D&&(D=$.id,zi=!0),Be.needsLights){let Pt=Rm(v.state.lightProbeGridArray,Q);Be.lightProbeGrid!==Pt&&(Be.lightProbeGrid=Pt,zi=!0)}if(ni||se!==C){_.buffers.depth.getReversed()&&C.reversedDepth!==!0&&(C._reversedDepth=!0,C.updateProjectionMatrix()),At.setValue(O,"projectionMatrix",C.projectionMatrix),At.setValue(O,"viewMatrix",C.matrixWorldInverse);let Hi=At.map.cameraPosition;Hi!==void 0&&Hi.setValue(O,Ae.setFromMatrixPosition(C.matrixWorld)),A.logarithmicDepthBuffer&&At.setValue(O,"logDepthBufFC",2/(Math.log(C.far+1)/Math.LN2)),($.isMeshPhongMaterial||$.isMeshToonMaterial||$.isMeshLambertMaterial||$.isMeshBasicMaterial||$.isMeshStandardMaterial||$.isShaderMaterial)&&At.setValue(O,"isOrthographic",C.isOrthographicCamera===!0),se!==C&&(se=C,zi=!0,Vs=!0)}if(Be.needsLights&&(yn.state.directionalShadowMap.length>0&&At.setValue(O,"directionalShadowMap",yn.state.directionalShadowMap,W),yn.state.spotShadowMap.length>0&&At.setValue(O,"spotShadowMap",yn.state.spotShadowMap,W),yn.state.pointShadowMap.length>0&&At.setValue(O,"pointShadowMap",yn.state.pointShadowMap,W)),Q.isSkinnedMesh){At.setOptional(O,Q,"bindMatrix"),At.setOptional(O,Q,"bindMatrixInverse");let Pt=Q.skeleton;Pt&&(Pt.boneTexture===null&&Pt.computeBoneTexture(),At.setValue(O,"boneTexture",Pt.boneTexture,W))}Q.isBatchedMesh&&(At.setOptional(O,Q,"batchingTexture"),At.setValue(O,"batchingTexture",Q._matricesTexture,W),At.setOptional(O,Q,"batchingIdTexture"),At.setValue(O,"batchingIdTexture",Q._indirectTexture,W),At.setOptional(O,Q,"batchingColorTexture"),Q._colorsTexture!==null&&At.setValue(O,"batchingColorTexture",Q._colorsTexture,W));let Vi=ee.morphAttributes;if((Vi.position!==void 0||Vi.normal!==void 0||Vi.color!==void 0)&&H.update(Q,ee,Rn),(zi||Be.receiveShadow!==Q.receiveShadow)&&(Be.receiveShadow=Q.receiveShadow,At.setValue(O,"receiveShadow",Q.receiveShadow)),($.isMeshStandardMaterial||$.isMeshLambertMaterial||$.isMeshPhongMaterial)&&$.envMap===null&&X.environment!==null&&(kt.envMapIntensity.value=X.environmentIntensity),kt.dfgLUT!==void 0&&(kt.dfgLUT.value=Hy()),zi){if(At.setValue(O,"toneMappingExposure",R.toneMappingExposure),Be.needsLights&&Nm(kt,Vs),Ue&&$.fog===!0&&be.refreshFogUniforms(kt,Ue),be.refreshMaterialUniforms(kt,$,q,ne,v.state.transmissionRenderTarget[C.id]),Be.needsLights&&Be.lightProbeGrid){let Pt=Be.lightProbeGrid;kt.probesSH.value=Pt.texture,kt.probesMin.value.copy(Pt.boundingBox.min),kt.probesMax.value.copy(Pt.boundingBox.max),kt.probesResolution.value.copy(Pt.resolution)}Sr.upload(O,ju(Be),kt,W)}if($.isShaderMaterial&&$.uniformsNeedUpdate===!0&&(Sr.upload(O,ju(Be),kt,W),$.uniformsNeedUpdate=!1),$.isSpriteMaterial&&At.setValue(O,"center",Q.center),At.setValue(O,"modelViewMatrix",Q.modelViewMatrix),At.setValue(O,"normalMatrix",Q.normalMatrix),At.setValue(O,"modelMatrix",Q.matrixWorld),$.uniformsGroups!==void 0){let Pt=$.uniformsGroups;for(let Hi=0,Hs=Pt.length;Hi<Hs;Hi++){let Ku=Pt[Hi];xe.update(Ku,Rn),xe.bind(Ku,Rn)}}return Rn}function Nm(C,X){C.ambientLightColor.needsUpdate=X,C.lightProbe.needsUpdate=X,C.directionalLights.needsUpdate=X,C.directionalLightShadows.needsUpdate=X,C.pointLights.needsUpdate=X,C.pointLightShadows.needsUpdate=X,C.spotLights.needsUpdate=X,C.spotLightShadows.needsUpdate=X,C.rectAreaLights.needsUpdate=X,C.hemisphereLights.needsUpdate=X}function Dm(C){return C.isMeshLambertMaterial||C.isMeshToonMaterial||C.isMeshPhongMaterial||C.isMeshStandardMaterial||C.isShadowMaterial||C.isShaderMaterial&&C.lights===!0}this.getActiveCubeFace=function(){return j},this.getActiveMipmapLevel=function(){return G},this.getRenderTarget=function(){return te},this.setRenderTargetTextures=function(C,X,ee){let $=F.get(C);$.__autoAllocateDepthBuffer=C.resolveDepthBuffer===!1,$.__autoAllocateDepthBuffer===!1&&($.__useRenderToTexture=!1),F.get(C.texture).__webglTexture=X,F.get(C.depthTexture).__webglTexture=$.__autoAllocateDepthBuffer?void 0:ee,$.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(C,X){let ee=F.get(C);ee.__webglFramebuffer=X,ee.__useDefaultFramebuffer=X===void 0},this.setRenderTarget=function(C,X=0,ee=0){te=C,j=X,G=ee;let $=null,Q=!1,Ue=!1;if(C){let Re=F.get(C);if(Re.__useDefaultFramebuffer!==void 0){_.bindFramebuffer(O.FRAMEBUFFER,Re.__webglFramebuffer),re.copy(C.viewport),fe.copy(C.scissor),We=C.scissorTest,_.viewport(re),_.scissor(fe),_.setScissorTest(We),D=-1;return}else if(Re.__webglFramebuffer===void 0)W.setupRenderTarget(C);else if(Re.__hasExternalTextures)W.rebindTextures(C,F.get(C.texture).__webglTexture,F.get(C.depthTexture).__webglTexture);else if(C.depthBuffer){let lt=C.depthTexture;if(Re.__boundDepthTexture!==lt){if(lt!==null&&F.has(lt)&&(C.width!==lt.image.width||C.height!==lt.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");W.setupDepthRenderbuffer(C)}}let Ze=C.texture;(Ze.isData3DTexture||Ze.isDataArrayTexture||Ze.isCompressedArrayTexture)&&(Ue=!0);let Qe=F.get(C).__webglFramebuffer;C.isWebGLCubeRenderTarget?(Array.isArray(Qe[X])?$=Qe[X][ee]:$=Qe[X],Q=!0):C.samples>0&&W.useMultisampledRTT(C)===!1?$=F.get(C).__webglMultisampledFramebuffer:Array.isArray(Qe)?$=Qe[ee]:$=Qe,re.copy(C.viewport),fe.copy(C.scissor),We=C.scissorTest}else re.copy(ge).multiplyScalar(q).floor(),fe.copy(Y).multiplyScalar(q).floor(),We=z;if(ee!==0&&($=N),_.bindFramebuffer(O.FRAMEBUFFER,$)&&_.drawBuffers(C,$),_.viewport(re),_.scissor(fe),_.setScissorTest(We),Q){let Re=F.get(C.texture);O.framebufferTexture2D(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,O.TEXTURE_CUBE_MAP_POSITIVE_X+X,Re.__webglTexture,ee)}else if(Ue){let Re=X;for(let Ze=0;Ze<C.textures.length;Ze++){let Qe=F.get(C.textures[Ze]);O.framebufferTextureLayer(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0+Ze,Qe.__webglTexture,ee,Re)}}else if(C!==null&&ee!==0){let Re=F.get(C.texture);O.framebufferTexture2D(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,O.TEXTURE_2D,Re.__webglTexture,ee)}D=-1},this.readRenderTargetPixels=function(C,X,ee,$,Q,Ue,Ge,Re=0){if(!(C&&C.isWebGLRenderTarget)){it("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ze=F.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&Ge!==void 0&&(Ze=Ze[Ge]),Ze){_.bindFramebuffer(O.FRAMEBUFFER,Ze);try{let Qe=C.textures[Re],lt=Qe.format,dt=Qe.type;if(C.textures.length>1&&O.readBuffer(O.COLOR_ATTACHMENT0+Re),!A.textureFormatReadable(lt)){it("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!A.textureTypeReadable(dt)){it("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}X>=0&&X<=C.width-$&&ee>=0&&ee<=C.height-Q&&O.readPixels(X,ee,$,Q,Me.convert(lt),Me.convert(dt),Ue)}finally{let Qe=te!==null?F.get(te).__webglFramebuffer:null;_.bindFramebuffer(O.FRAMEBUFFER,Qe)}}},this.readRenderTargetPixelsAsync=async function(C,X,ee,$,Q,Ue,Ge,Re=0){if(!(C&&C.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ze=F.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&Ge!==void 0&&(Ze=Ze[Ge]),Ze)if(X>=0&&X<=C.width-$&&ee>=0&&ee<=C.height-Q){_.bindFramebuffer(O.FRAMEBUFFER,Ze);let Qe=C.textures[Re],lt=Qe.format,dt=Qe.type;if(C.textures.length>1&&O.readBuffer(O.COLOR_ATTACHMENT0+Re),!A.textureFormatReadable(lt))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!A.textureTypeReadable(dt))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let et=O.createBuffer();O.bindBuffer(O.PIXEL_PACK_BUFFER,et),O.bufferData(O.PIXEL_PACK_BUFFER,Ue.byteLength,O.STREAM_READ),O.readPixels(X,ee,$,Q,Me.convert(lt),Me.convert(dt),0);let St=te!==null?F.get(te).__webglFramebuffer:null;_.bindFramebuffer(O.FRAMEBUFFER,St);let Ut=O.fenceSync(O.SYNC_GPU_COMMANDS_COMPLETE,0);return O.flush(),await Af(O,Ut,4),O.bindBuffer(O.PIXEL_PACK_BUFFER,et),O.getBufferSubData(O.PIXEL_PACK_BUFFER,0,Ue),O.deleteBuffer(et),O.deleteSync(Ut),Ue}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(C,X=null,ee=0){let $=Math.pow(2,-ee),Q=Math.floor(C.image.width*$),Ue=Math.floor(C.image.height*$),Ge=X!==null?X.x:0,Re=X!==null?X.y:0;W.setTexture2D(C,0),O.copyTexSubImage2D(O.TEXTURE_2D,ee,0,0,Ge,Re,Q,Ue),_.unbindTexture()},this.copyTextureToTexture=function(C,X,ee=null,$=null,Q=0,Ue=0){let Ge,Re,Ze,Qe,lt,dt,et,St,Ut,Nt=C.isCompressedTexture?C.mipmaps[Ue]:C.image;if(ee!==null)Ge=ee.max.x-ee.min.x,Re=ee.max.y-ee.min.y,Ze=ee.isBox3?ee.max.z-ee.min.z:1,Qe=ee.min.x,lt=ee.min.y,dt=ee.isBox3?ee.min.z:0;else{let kt=Math.pow(2,-Q);Ge=Math.floor(Nt.width*kt),Re=Math.floor(Nt.height*kt),C.isDataArrayTexture?Ze=Nt.depth:C.isData3DTexture?Ze=Math.floor(Nt.depth*kt):Ze=1,Qe=0,lt=0,dt=0}$!==null?(et=$.x,St=$.y,Ut=$.z):(et=0,St=0,Ut=0);let Et=Me.convert(X.format),Jt=Me.convert(X.type),Be;X.isData3DTexture?(W.setTexture3D(X,0),Be=O.TEXTURE_3D):X.isDataArrayTexture||X.isCompressedArrayTexture?(W.setTexture2DArray(X,0),Be=O.TEXTURE_2D_ARRAY):(W.setTexture2D(X,0),Be=O.TEXTURE_2D),_.activeTexture(O.TEXTURE0),_.pixelStorei(O.UNPACK_FLIP_Y_WEBGL,X.flipY),_.pixelStorei(O.UNPACK_PREMULTIPLY_ALPHA_WEBGL,X.premultiplyAlpha),_.pixelStorei(O.UNPACK_ALIGNMENT,X.unpackAlignment);let yn=_.getParameter(O.UNPACK_ROW_LENGTH),vt=_.getParameter(O.UNPACK_IMAGE_HEIGHT),Rn=_.getParameter(O.UNPACK_SKIP_PIXELS),ni=_.getParameter(O.UNPACK_SKIP_ROWS),zi=_.getParameter(O.UNPACK_SKIP_IMAGES);_.pixelStorei(O.UNPACK_ROW_LENGTH,Nt.width),_.pixelStorei(O.UNPACK_IMAGE_HEIGHT,Nt.height),_.pixelStorei(O.UNPACK_SKIP_PIXELS,Qe),_.pixelStorei(O.UNPACK_SKIP_ROWS,lt),_.pixelStorei(O.UNPACK_SKIP_IMAGES,dt);let Vs=C.isDataArrayTexture||C.isData3DTexture,At=X.isDataArrayTexture||X.isData3DTexture;if(C.isDepthTexture){let kt=F.get(C),Vi=F.get(X),Pt=F.get(kt.__renderTarget),Hi=F.get(Vi.__renderTarget);_.bindFramebuffer(O.READ_FRAMEBUFFER,Pt.__webglFramebuffer),_.bindFramebuffer(O.DRAW_FRAMEBUFFER,Hi.__webglFramebuffer);for(let Hs=0;Hs<Ze;Hs++)Vs&&(O.framebufferTextureLayer(O.READ_FRAMEBUFFER,O.COLOR_ATTACHMENT0,F.get(C).__webglTexture,Q,dt+Hs),O.framebufferTextureLayer(O.DRAW_FRAMEBUFFER,O.COLOR_ATTACHMENT0,F.get(X).__webglTexture,Ue,Ut+Hs)),O.blitFramebuffer(Qe,lt,Ge,Re,et,St,Ge,Re,O.DEPTH_BUFFER_BIT,O.NEAREST);_.bindFramebuffer(O.READ_FRAMEBUFFER,null),_.bindFramebuffer(O.DRAW_FRAMEBUFFER,null)}else if(Q!==0||C.isRenderTargetTexture||F.has(C)){let kt=F.get(C),Vi=F.get(X);_.bindFramebuffer(O.READ_FRAMEBUFFER,V),_.bindFramebuffer(O.DRAW_FRAMEBUFFER,B);for(let Pt=0;Pt<Ze;Pt++)Vs?O.framebufferTextureLayer(O.READ_FRAMEBUFFER,O.COLOR_ATTACHMENT0,kt.__webglTexture,Q,dt+Pt):O.framebufferTexture2D(O.READ_FRAMEBUFFER,O.COLOR_ATTACHMENT0,O.TEXTURE_2D,kt.__webglTexture,Q),At?O.framebufferTextureLayer(O.DRAW_FRAMEBUFFER,O.COLOR_ATTACHMENT0,Vi.__webglTexture,Ue,Ut+Pt):O.framebufferTexture2D(O.DRAW_FRAMEBUFFER,O.COLOR_ATTACHMENT0,O.TEXTURE_2D,Vi.__webglTexture,Ue),Q!==0?O.blitFramebuffer(Qe,lt,Ge,Re,et,St,Ge,Re,O.COLOR_BUFFER_BIT,O.NEAREST):At?O.copyTexSubImage3D(Be,Ue,et,St,Ut+Pt,Qe,lt,Ge,Re):O.copyTexSubImage2D(Be,Ue,et,St,Qe,lt,Ge,Re);_.bindFramebuffer(O.READ_FRAMEBUFFER,null),_.bindFramebuffer(O.DRAW_FRAMEBUFFER,null)}else At?C.isDataTexture||C.isData3DTexture?O.texSubImage3D(Be,Ue,et,St,Ut,Ge,Re,Ze,Et,Jt,Nt.data):X.isCompressedArrayTexture?O.compressedTexSubImage3D(Be,Ue,et,St,Ut,Ge,Re,Ze,Et,Nt.data):O.texSubImage3D(Be,Ue,et,St,Ut,Ge,Re,Ze,Et,Jt,Nt):C.isDataTexture?O.texSubImage2D(O.TEXTURE_2D,Ue,et,St,Ge,Re,Et,Jt,Nt.data):C.isCompressedTexture?O.compressedTexSubImage2D(O.TEXTURE_2D,Ue,et,St,Nt.width,Nt.height,Et,Nt.data):O.texSubImage2D(O.TEXTURE_2D,Ue,et,St,Ge,Re,Et,Jt,Nt);_.pixelStorei(O.UNPACK_ROW_LENGTH,yn),_.pixelStorei(O.UNPACK_IMAGE_HEIGHT,vt),_.pixelStorei(O.UNPACK_SKIP_PIXELS,Rn),_.pixelStorei(O.UNPACK_SKIP_ROWS,ni),_.pixelStorei(O.UNPACK_SKIP_IMAGES,zi),Ue===0&&X.generateMipmaps&&O.generateMipmap(Be),_.unbindTexture()},this.initRenderTarget=function(C){F.get(C).__webglFramebuffer===void 0&&W.setupRenderTarget(C)},this.initTexture=function(C){C.isCubeTexture?W.setTextureCube(C,0):C.isData3DTexture?W.setTexture3D(C,0):C.isDataArrayTexture||C.isCompressedArrayTexture?W.setTexture2DArray(C,0):W.setTexture2D(C,0),_.unbindTexture()},this.resetState=function(){j=0,G=0,te=null,_.reset(),Ie.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Wn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=ft._getDrawingBufferColorSpace(e),t.unpackColorSpace=ft._getUnpackColorSpace()}};var ap={type:"change"},jh={type:"start"},cp={type:"end"},Hl=new ai,lp=new Nn,Gy=Math.cos(70*Ls.DEG2RAD),Yt=new L,vn=2*Math.PI,Tt={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},Yh=1e-6,vi=class extends yo{constructor(e,t=null){super(e,t),this.state=Tt.NONE,this.target=new L,this.cursor=new L,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Zn.ROTATE,MIDDLE:Zn.DOLLY,RIGHT:Zn.PAN},this.touches={ONE:Kn.ROTATE,TWO:Kn.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle="auto",this._domElementKeyEvents=null,this._lastPosition=new L,this._lastQuaternion=new tn,this._lastTargetPosition=new L,this._quat=new tn().setFromUnitVectors(e.up,new L(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new mr,this._sphericalDelta=new mr,this._scale=1,this._panOffset=new L,this._rotateStart=new Le,this._rotateEnd=new Le,this._rotateDelta=new Le,this._panStart=new Le,this._panEnd=new Le,this._panDelta=new Le,this._dollyStart=new Le,this._dollyEnd=new Le,this._dollyDelta=new Le,this._dollyDirection=new L,this._mouse=new Le,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=Xy.bind(this),this._onPointerDown=Wy.bind(this),this._onPointerUp=qy.bind(this),this._onContextMenu=Qy.bind(this),this._onMouseWheel=Zy.bind(this),this._onKeyDown=Ky.bind(this),this._onTouchStart=Jy.bind(this),this._onTouchMove=$y.bind(this),this._onMouseDown=Yy.bind(this),this._onMouseMove=jy.bind(this),this._interceptControlDown=eb.bind(this),this._interceptControlUp=tb.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(e){this._cursorStyle=e,e==="grab"?this.domElement.style.cursor="grab":this.domElement.style.cursor="auto"}get cursorStyle(){return this._cursorStyle}connect(e){super.connect(e),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.getRootNode().addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.getRootNode().removeEventListener("keydown",this._interceptControlDown,{capture:!0}),this.domElement.style.touchAction=""}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(ap),this.update(),this.state=Tt.NONE}pan(e,t){this._pan(e,t),this.update()}dollyIn(e){this._dollyIn(e),this.update()}dollyOut(e){this._dollyOut(e),this.update()}rotateLeft(e){this._rotateLeft(e),this.update()}rotateUp(e){this._rotateUp(e),this.update()}update(e=null){let t=this.object.position;Yt.copy(t).sub(this.target),Yt.applyQuaternion(this._quat),this._spherical.setFromVector3(Yt),this.autoRotate&&this.state===Tt.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let n=this.minAzimuthAngle,s=this.maxAzimuthAngle;isFinite(n)&&isFinite(s)&&(n<-Math.PI?n+=vn:n>Math.PI&&(n-=vn),s<-Math.PI?s+=vn:s>Math.PI&&(s-=vn),n<=s?this._spherical.theta=Math.max(n,Math.min(s,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(n+s)/2?Math.max(n,this._spherical.theta):Math.min(s,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let r=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{let o=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),r=o!=this._spherical.radius}if(Yt.setFromSpherical(this._spherical),Yt.applyQuaternion(this._quatInverse),t.copy(this.target).add(Yt),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let o=null;if(this.object.isPerspectiveCamera){let a=Yt.length();o=this._clampDistance(a*this._scale);let l=a-o;this.object.position.addScaledVector(this._dollyDirection,l),this.object.updateMatrixWorld(),r=!!l}else if(this.object.isOrthographicCamera){let a=new L(this._mouse.x,this._mouse.y,0);a.unproject(this.object);let l=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),r=l!==this.object.zoom;let c=new L(this._mouse.x,this._mouse.y,0);c.unproject(this.object),this.object.position.sub(c).add(a),this.object.updateMatrixWorld(),o=Yt.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;o!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(o).add(this.object.position):(Hl.origin.copy(this.object.position),Hl.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(Hl.direction))<Gy?this.object.lookAt(this.target):(lp.setFromNormalAndCoplanarPoint(this.object.up,this.target),Hl.intersectPlane(lp,this.target))))}else if(this.object.isOrthographicCamera){let o=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),o!==this.object.zoom&&(this.object.updateProjectionMatrix(),r=!0)}return this._scale=1,this._performCursorZoom=!1,r||this._lastPosition.distanceToSquared(this.object.position)>Yh||8*(1-this._lastQuaternion.dot(this.object.quaternion))>Yh||this._lastTargetPosition.distanceToSquared(this.target)>Yh?(this.dispatchEvent(ap),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e!==null?vn/60*this.autoRotateSpeed*e:vn/60/60*this.autoRotateSpeed}_getZoomScale(e){let t=Math.abs(e*.01);return Math.pow(.95,this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){Yt.setFromMatrixColumn(t,0),Yt.multiplyScalar(-e),this._panOffset.add(Yt)}_panUp(e,t){this.screenSpacePanning===!0?Yt.setFromMatrixColumn(t,1):(Yt.setFromMatrixColumn(t,0),Yt.crossVectors(this.object.up,Yt)),Yt.multiplyScalar(e),this._panOffset.add(Yt)}_pan(e,t){let n=this.domElement;if(this.object.isPerspectiveCamera){let s=this.object.position;Yt.copy(s).sub(this.target);let r=Yt.length();r*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*r/n.clientHeight,this.object.matrix),this._panUp(2*t*r/n.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/n.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/n.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;let n=this.domElement.getBoundingClientRect(),s=e-n.left,r=t-n.top,o=n.width,a=n.height;this._mouse.x=s/o*2-1,this._mouse.y=-(r/a)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientX),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(vn*this._rotateDelta.x/t.clientHeight),this._rotateUp(vn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(vn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-vn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(vn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-vn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0;break}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._rotateStart.set(n,s)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panStart.set(n,s)}}_handleTouchStartDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(n*n+s*s);this._dollyStart.set(0,r)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{let n=this._getSecondPointerPosition(e),s=.5*(e.pageX+n.x),r=.5*(e.pageY+n.y);this._rotateEnd.set(s,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(vn*this._rotateDelta.x/t.clientHeight),this._rotateUp(vn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panEnd.set(n,s)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(n*n+s*s);this._dollyEnd.set(0,r),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);let o=(e.pageX+t.x)*.5,a=(e.pageY+t.y)*.5;this._updateZoomParameters(o,a)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new Le,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){let t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){let t=e.deltaMode,n={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:n.deltaY*=16;break;case 2:n.deltaY*=100;break}return e.ctrlKey&&!this._controlActive&&(n.deltaY*=10),n}};function Wy(i){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(i.pointerId),this.domElement.ownerDocument.addEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(i)&&(this._addPointer(i),i.pointerType==="touch"?this._onTouchStart(i):this._onMouseDown(i),this._cursorStyle==="grab"&&(this.domElement.style.cursor="grabbing")))}function Xy(i){this.enabled!==!1&&(i.pointerType==="touch"?this._onTouchMove(i):this._onMouseMove(i))}function qy(i){switch(this._removePointer(i),this._pointers.length){case 0:this.domElement.releasePointerCapture(i.pointerId),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent(cp),this.state=Tt.NONE,this._cursorStyle==="grab"&&(this.domElement.style.cursor="grab");break;case 1:let e=this._pointers[0],t=this._pointerPositions[e];this._onTouchStart({pointerId:e,pageX:t.x,pageY:t.y});break}}function Yy(i){let e;switch(i.button){case 0:e=this.mouseButtons.LEFT;break;case 1:e=this.mouseButtons.MIDDLE;break;case 2:e=this.mouseButtons.RIGHT;break;default:e=-1}switch(e){case Zn.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(i),this.state=Tt.DOLLY;break;case Zn.ROTATE:if(i.ctrlKey||i.metaKey||i.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(i),this.state=Tt.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(i),this.state=Tt.ROTATE}break;case Zn.PAN:if(i.ctrlKey||i.metaKey||i.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(i),this.state=Tt.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(i),this.state=Tt.PAN}break;default:this.state=Tt.NONE}this.state!==Tt.NONE&&this.dispatchEvent(jh)}function jy(i){switch(this.state){case Tt.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(i);break;case Tt.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(i);break;case Tt.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(i);break}}function Zy(i){this.enabled===!1||this.enableZoom===!1||this.state!==Tt.NONE||(i.preventDefault(),this.dispatchEvent(jh),this._handleMouseWheel(this._customWheelEvent(i)),this.dispatchEvent(cp))}function Ky(i){this.enabled!==!1&&this._handleKeyDown(i)}function Jy(i){switch(this._trackPointer(i),this._pointers.length){case 1:switch(this.touches.ONE){case Kn.ROTATE:if(this.enableRotate===!1)return;this._handleTouchStartRotate(i),this.state=Tt.TOUCH_ROTATE;break;case Kn.PAN:if(this.enablePan===!1)return;this._handleTouchStartPan(i),this.state=Tt.TOUCH_PAN;break;default:this.state=Tt.NONE}break;case 2:switch(this.touches.TWO){case Kn.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(i),this.state=Tt.TOUCH_DOLLY_PAN;break;case Kn.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(i),this.state=Tt.TOUCH_DOLLY_ROTATE;break;default:this.state=Tt.NONE}break;default:this.state=Tt.NONE}this.state!==Tt.NONE&&this.dispatchEvent(jh)}function $y(i){switch(this._trackPointer(i),this.state){case Tt.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(i),this.update();break;case Tt.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(i),this.update();break;case Tt.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(i),this.update();break;case Tt.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(i),this.update();break;default:this.state=Tt.NONE}}function Qy(i){this.enabled!==!1&&i.preventDefault()}function eb(i){i.key==="Control"&&(this._controlActive=!0,this.domElement.getRootNode().addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function tb(i){i.key==="Control"&&(this._controlActive=!1,this.domElement.getRootNode().removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}var _n=window.QwenPaw.host.React;function hp({encoded:i}){let e=_n.useRef(null),[t,n]=_n.useState(!1),[s,r]=_n.useState("");return _n.useEffect(()=>{if(!i)return;let o=e.current,a=Uint8Array.from(atob(i),N=>N.charCodeAt(0)),l=new Float32Array(a.buffer),c=l.length/7,u;try{u=new xi({antialias:!0,alpha:!0})}catch{r("\u4E09\u7EF4\u663E\u793A\u9700\u8981 WebGL 2");return}r(""),u.setPixelRatio(Math.min(2,devicePixelRatio)),u.setClearColor(0,0),o.appendChild(u.domElement);let d=new Un,h=new Fn(-1,1,1,-1,.001,1e3),f=new vi(h,u.domElement),x=new Tn({color:5535108,roughness:.6}),g=new hi(1,1,1,16),m=new Ss(g,x,c),p=new Rt,w=new L,E=new L,b=new L,M=new L(0,1,0),v=new It;for(let N=0;N<c;N++){let V=N*7,B=l[V+6];w.fromArray(l,V),E.fromArray(l,V+3),p.union(new Rt().setFromPoints([w,E]).expandByScalar(B)),b.subVectors(E,w),v.position.copy(w).lerp(E,.5),v.scale.set(B,b.length(),B),v.quaternion.setFromUnitVectors(M,b.normalize()),v.updateMatrix(),m.setMatrixAt(N,v.matrix)}let S=p.getCenter(new L),y=Math.max(p.getSize(new L).length(),.001);m.position.copy(S).negate(),d.add(m,new Ui(16777215,9279907,2));let T=new jn(16777215,2);T.position.set(2,4,3),d.add(T),h.near=y*.001,h.far=y*20,h.up.set(0,t?0:1,t?-1:0),h.position.copy(t?new L(0,1,0):new L(1,.85,1)).normalize().multiplyScalar(y*2),f.enableRotate=!t,f.update();function R(){u.render(d,h)}function P(){let{clientWidth:N,clientHeight:V}=o;if(!N||!V)return;let B=N/V,j=y*.55;h.left=-j*Math.max(1,B),h.right=-h.left,h.top=j*Math.max(1,1/B),h.bottom=-h.top,h.updateProjectionMatrix(),u.setSize(N,V),R()}f.addEventListener("change",R);let I=new ResizeObserver(P);return I.observe(o),P(),()=>{I.disconnect(),f.dispose(),g.dispose(),x.dispose(),m.dispose(),u.dispose(),u.forceContextLoss(),o.replaceChildren()}},[i,t]),i?_n.createElement(_n.Fragment,null,_n.createElement("div",{className:"sn-ez-controls"},_n.createElement("strong",null,"\u539F\u6A21\u578B\u6784\u4EF6"),_n.createElement("select",{"aria-label":"\u6784\u4EF6\u89C6\u56FE",value:t?"plan":"3d",onChange:o=>n(o.target.value==="plan")},_n.createElement("option",{value:"3d"},"\u4E09\u7EF4\u8F74\u6D4B"),_n.createElement("option",{value:"plan"},"\u4FEF\u89C6\u6295\u5F71"))),_n.createElement("div",{className:"sn-ez-scene",ref:e}),s&&_n.createElement("p",{role:"alert"},s)):_n.createElement("p",{className:"sn-empty"},"\u6B64\u5BF9\u8C61\u6CA1\u6709\u53EF\u9884\u89C8\u7684\u540C\u5750\u6807\u7CFB\u5706\u67F1\u6784\u4EF6\u3002")}var Ne=window.QwenPaw.host.React,nb={resolved:"\u5DF2\u5B9A\u4F4D",ambiguous:"\u540C\u540D\u5F85\u6838\u5BF9",unresolved:"\u5F85\u5339\u914D",candidate:"\u7AEF\u9762\u543B\u5408 \xB7 \u5F85\u6838\u5BF9"},ib=i=>[i.tree,i.node],Zh=i=>i?.tag||i?.name||(i?i.tree+":"+i.node:"");function Kh({asset:i,onPick:e}){return i?Ne.createElement("button",{className:"sn-table-link",onClick:()=>e(ib(i)),title:i.name||void 0},Zh(i)):null}function up(i){return nb[i.status]||i.status}function dp({record:i,selected:e,onPick:t,onPair:n,onShowAll:s}){return i?.available?Ne.createElement("section",{className:"sn-related","aria-label":"\u9009\u4E2D\u5BF9\u8C61\u5173\u8054"},Ne.createElement("header",null,Ne.createElement("h4",null,"\u5173\u8054\u8BB0\u5F55 ",Ne.createElement("small",null,i.count.toLocaleString())),i.count>0&&Ne.createElement("button",{onClick:s},"\u67E5\u770B\u5168\u90E8")),i.count>0?Ne.createElement("ul",null,i.rows.slice(0,4).map(r=>{let o=r.owner.tree===e[0]&&r.owner.node===e[1],a=o?r.target:r.owner;return Ne.createElement("li",{key:r.id},Ne.createElement("span",{className:"sn-related-role"},r.label," \xB7 ",r.role),Ne.createElement("div",null,Ne.createElement("span",null,a?Ne.createElement(Kh,{asset:a,onPick:t}):r.text),r.target&&Ne.createElement("button",{onClick:()=>n(r)},"\u56FE\u4E0A\u5BF9\u7167")),Ne.createElement("small",null,up(r)))})):Ne.createElement("p",null,"\u672A\u68C0\u7D22\u5230\u8BE5\u5BF9\u8C61\u7684\u7AEF\u70B9\u6216\u6E90\u5F15\u7528\u8BB0\u5F55\u3002")):null}function fp({api:i,active:e=!0,info:t,selected:n,onPick:s,onPair:r,scope:o,setScope:a,tableRef:l}){let[c,u]=Ne.useState(""),[d,h]=Ne.useState(""),[f,x]=Ne.useState(0),[g,m]=Ne.useState(null),[p,w]=Ne.useState(""),[E,b]=Ne.useReducer(N=>N+1,0),[M,v]=Ne.useState(t.topology?.types||[]),S=o==="object"?n:null,y=S?.[0],T=S?.[1],R=JSON.stringify([y,T,c,d,o]),P=Ne.useRef(R),I=P.current===R?f:0;return Ne.useEffect(()=>{P.current!==R&&(P.current=R,x(0))},[R]),Ne.useEffect(()=>{if(!e)return;let N=!0,V=new AbortController;m(null),w("");let B=new URLSearchParams({q:c,kind:d,page:I,revision:t.revision});y!==void 0&&(B.set("tree",y),B.set("node",T));let j=setTimeout(()=>i("/topology?"+B,{signal:V.signal}).then(G=>{N&&(m(G),G.types&&v(G.types))}).catch(G=>{N&&w(G.message)}),c?140:0);return()=>{N=!1,V.abort(),clearTimeout(j)}},[e,i,t.revision,c,d,I,y,T,E]),Ne.createElement("section",{className:"sn-panel sn-relations",ref:l,"aria-label":"\u5DE5\u533A\u8FDE\u63A5\u8BB0\u5F55"},Ne.createElement("header",{className:"sn-pane-head"},Ne.createElement("h3",null,Ne.createElement(Xe,{name:"network"}),"\u8FDE\u63A5\u8BB0\u5F55"),Ne.createElement("small",null,g?.available?g.count.toLocaleString()+" \u6761":"")),t.topology?.types?.some(N=>N.id==="process"&&N.count===0)&&!t.topology.centerlineRows&&Ne.createElement("p",{className:"sn-relation-note"},"\u6E90\u5DE5\u533A\u672A\u5217\u51FA\u5DE5\u827A\u8D77\u7EC8\u70B9\u3002\u7AEF\u9762\u543B\u5408\u8BB0\u5F55\u53EF\u5B9A\u4F4D\u5230\u4E24\u4FA7\u5BF9\u8C61\uFF0C\u4F9B\u6838\u5BF9\u5DE5\u827A\u8FDE\u63A5\u3002"),Ne.createElement("div",{className:"sn-ez-controls"},Ne.createElement("label",{className:"sn-search"},Ne.createElement(Xe,{name:"search"}),Ne.createElement("input",{type:"search","aria-label":"\u67E5\u627E\u8FDE\u63A5\u8BB0\u5F55",value:c,onChange:N=>u(N.target.value),placeholder:"\u67E5\u4F4D\u53F7\u3001\u7AEF\u70B9\u6216\u6E90\u8BB0\u5F55"})),Ne.createElement("select",{"aria-label":"\u8FDE\u63A5\u8BB0\u5F55\u7C7B\u578B",value:d,onChange:N=>h(N.target.value)},Ne.createElement("option",{value:""},"\u5168\u90E8\u5173\u7CFB\u7C7B\u578B"),M.map(N=>Ne.createElement("option",{key:N.id,value:N.id},N.label))),Ne.createElement("select",{"aria-label":"\u8FDE\u63A5\u8BB0\u5F55\u8303\u56F4",value:o,onChange:N=>a(N.target.value)},Ne.createElement("option",{value:"project"},"\u6574\u4E2A\u5DE5\u533A"),Ne.createElement("option",{value:"object",disabled:!n},"\u4EC5\u5F53\u524D\u5BF9\u8C61"))),p?Ne.createElement("p",{className:"sn-empty",role:"alert"},p," ",Ne.createElement("button",{onClick:b},"\u91CD\u8BD5")):g?g.available?g.count?Ne.createElement(Ne.Fragment,null,Ne.createElement("div",{className:"sn-relation-scroll"},Ne.createElement("table",{"aria-label":"\u6E90\u6587\u4EF6\u8FDE\u63A5\u8BB0\u5F55"},Ne.createElement("thead",null,Ne.createElement("tr",null,["\u6E90\u5BF9\u8C61","\u5173\u7CFB / \u7AEF\u70B9","\u5BF9\u5E94\u5BF9\u8C61\u6216\u6E90\u6587","\u5339\u914D\u60C5\u51B5","\u6765\u6E90",""].map((N,V)=>Ne.createElement("th",{key:V,scope:"col"},N)))),Ne.createElement("tbody",null,g.rows.map(N=>Ne.createElement("tr",{key:N.id},Ne.createElement("td",null,Ne.createElement(Kh,{asset:N.owner,onPick:s})),Ne.createElement("td",null,N.label,Ne.createElement("small",null,N.role)),Ne.createElement("td",null,N.target?Ne.createElement(Kh,{asset:N.target,onPick:s}):N.text),Ne.createElement("td",null,up(N),N.status==="ambiguous"&&N.matches>1&&Ne.createElement("small",null,N.matches," \u4E2A\u540C\u540D\u5BF9\u8C61")),Ne.createElement("td",null,Ne.createElement("details",null,Ne.createElement("summary",null,N.field||"\u6E90\u8BB0\u5F55"),Ne.createElement("span",null,N.evidence||N.text))),Ne.createElement("td",null,N.target&&Ne.createElement("button",{title:Zh(N.owner)+" / "+Zh(N.target),onClick:()=>r(N)},"\u56FE\u4E0A\u5BF9\u7167"))))))),Ne.createElement("div",{className:"sn-pager"},Ne.createElement("span",null,"\u7B2C ",I+1," / ",Math.ceil(g.count/g.pageSize)," \u9875"),Ne.createElement("div",{className:"sn-actions"},Ne.createElement("button",{disabled:!I,onClick:()=>x(N=>N-1),"aria-label":"\u8FDE\u63A5\u8BB0\u5F55\u4E0A\u4E00\u9875"},"\u4E0A\u4E00\u9875"),Ne.createElement("button",{disabled:(I+1)*g.pageSize>=g.count,onClick:()=>x(N=>N+1),"aria-label":"\u8FDE\u63A5\u8BB0\u5F55\u4E0B\u4E00\u9875"},"\u4E0B\u4E00\u9875")))):Ne.createElement("p",{className:"sn-empty"},"\u5F53\u524D\u8303\u56F4\u5185\u6CA1\u6709\u5339\u914D\u7684\u5173\u7CFB\u8BB0\u5F55\u3002"):Ne.createElement("p",{className:"sn-empty"},"\u5F53\u524D\u5DE5\u533A\u5C1A\u672A\u5EFA\u7ACB\u5173\u7CFB\u7D22\u5F15\u3002"):Ne.createElement("p",{className:"sn-empty",role:"status"},"\u6B63\u5728\u8BFB\u53D6\u5173\u7CFB\u8BB0\u5F55\u2026"))}var Jh=Math.PI*2,Gl=48;function Er(i,e,t){let n=Math.max(Math.PI/24,Math.min(Math.PI/3,2*Math.acos(Math.max(-1,1-Math.max(1e-12,t*.32)/i))));return Math.min(Gl,Math.max(2,Math.ceil(Math.abs(e)/n)))}function os(i,e){return Math.hypot(i[e+5],i[e+6],i[e+7])}function Wl(i,e,t,n){for(let s=0;s<=t;s++){let r=i[e+11]*(s/t),o=Math.cos(r),a=Math.sin(r);n(i[e+2]+i[e+5]*o+i[e+8]*a,i[e+3]+i[e+6]*o+i[e+9]*a,i[e+4]+i[e+7]*o+i[e+10]*a,s)}}function pp(i,e){let t=i[e+11],n=i[e+12],s=[[],[]],r=o=>(Math.sign(t)*o%Jh+Jh)%Jh<=Math.abs(t)+1e-12;for(let o=0;o<3;o++){let a=i[e+2+o],l=i[e+5+o],c=i[e+8+o],u=Math.atan2(c,l),d=Math.hypot(l,c),h=a+l*Math.cos(t)+c*Math.sin(t);s[0][o]=Math.min(a+l,h,r(u+Math.PI)?a-d:1/0)-n,s[1][o]=Math.max(a+l,h,r(u)?a+d:-1/0)+n}return s}var sb=4294967295;function mp(){return[[1/0,1/0,1/0],[-1/0,-1/0,-1/0]]}function Xl(i,e,t,n,s){let[r,o]=i;r[0]=Math.min(r[0],e-s),r[1]=Math.min(r[1],t-s),r[2]=Math.min(r[2],n-s),o[0]=Math.max(o[0],e+s),o[1]=Math.max(o[1],t+s),o[2]=Math.max(o[2],n+s)}function Us(i){return Array.isArray(i)&&i.length===2&&i.every(e=>Array.isArray(e)&&e.length===3&&e.every(Number.isFinite))&&i[1].every((e,t)=>e>=i[0][t])}function gp(i){let e=i.byteLength>=16&&new DataView(i,0,16);if(!e||e.getUint32(0)!==1163547441)throw Error("\u573A\u666F\u7D22\u5F15\u7248\u672C\u65E0\u6CD5\u8BC6\u522B");let t=e.getUint32(4,!0),n=e.getUint32(8,!0),s=e.getUint32(12,!0);if(i.byteLength!==16+t*36+n*44+s*52)throw Error("\u573A\u666F\u6784\u4EF6\u8BB0\u5F55\u4E0D\u5B8C\u6574");if(!t&&!n&&!s)throw Error("\u6CA1\u6709\u53EF\u88C5\u914D\u5230\u5DE5\u533A\u5750\u6807\u7684\u6784\u4EF6");let r=new Float32Array(i,16),o=new Uint32Array(i,16),a=[null],l=new Map,c=mp();function u(b,M){if(M===sb)return 0;let v=l.get(b);v||(v=new Map,l.set(b,v));let S=v.get(M);return S===void 0&&(S=a.length,v.set(M,S),a.push({key:[b,M],bounds:mp()})),S}let d=new Float32Array(i,16,t*9),h=new Float32Array(t),f=new Float32Array(n*9),x=new Float32Array(n*3);function g(b,M,v){let S=r[b],y=r[b+1],T=r[b+2];if(!Number.isFinite(S)||!Number.isFinite(y)||!Number.isFinite(T))throw Error("\u573A\u666F\u7D22\u5F15\u542B\u65E0\u6548\u5750\u6807");Xl(c,S,y,T,M),v&&Xl(v,S,y,T,M)}for(let b=0,M=0;b<t;b++,M+=9){let v=u(o[M],o[M+1]),S=r[M+8];if(!Number.isFinite(S)||S<=0)throw Error("\u573A\u666F\u7D22\u5F15\u542B\u65E0\u6548\u6784\u4EF6\u534A\u5F84");h[b]=v;let y=a[v]?.bounds;g(M+2,S,y),g(M+5,S,y)}for(let b=0,M=t*9;b<n;b++,M+=11){let v=u(o[M],o[M+1]),S=a[v]?.bounds;for(let y=0;y<3;y++){let T=M+2+3*y,R=b*9+3*y;f[R]=r[T],f[R+1]=r[T+1],f[R+2]=r[T+2],x[b*3+y]=v,g(T,0,S)}}let m=t*9+n*11,p=new Float32Array(i,16+m*4,s*13),w=new Float32Array(s),E=new Float32Array(s*6);for(let b=0,M=0;b<s;b++,M+=13){for(let T=2;T<13;T++)if(!Number.isFinite(p[M+T]))throw Error("\u573A\u666F\u5706\u5F27\u5750\u6807\u65E0\u6548");if(!(os(p,M)>0&&p[M+12]>0&&p[M+11]))throw Error("\u573A\u666F\u5706\u5F27\u53C2\u6570\u65E0\u6548");let v=u(o[m+M],o[m+M+1]);w[b]=v;let[S,y]=pp(p,M);E.set(S,b*6),E.set(y,b*6+3);for(let T of[c,a[v]?.bounds])T&&(Xl(T,...S,0),Xl(T,...y,0))}return{tubeCoords:d,tubeOwners:h,faceCoords:f,faceOwners:x,arcCoords:p,arcOwners:w,arcExtents:E,owners:a,bounds:c,idFor(b){return b?l.get(b[0])?.get(b[1])??0:0}}}var Fe=window.QwenPaw.host.React;function xp({info:i}){let e=i.scene,t=e?.bounds;return Fe.createElement("section",{className:"sn-panel sn-overview-aside","aria-label":"\u5DE5\u533A\u8303\u56F4"},Fe.createElement("header",{className:"sn-pane-head"},Fe.createElement("h3",null,Fe.createElement(Xe,{name:"properties"}),"\u5DE5\u533A\u8303\u56F4")),Fe.createElement("dl",{className:"sn-extent-spec"},Fe.createElement("dt",null,"\u5750\u6807\u5355\u4F4D"),Fe.createElement("dd",null,i.unit||"\u6E90\u6587\u4EF6\u672A\u58F0\u660E"),e?.objects>0&&Fe.createElement(Fe.Fragment,null,Fe.createElement("dt",null,"\u6709\u603B\u56FE\u51E0\u4F55\u7684\u5BF9\u8C61"),Fe.createElement("dd",null,e.objects.toLocaleString()," / ",i.objects?.toLocaleString())),e?.locatableObjects>e?.objects&&Fe.createElement(Fe.Fragment,null,Fe.createElement("dt",null,"\u53EF\u6309\u5B50\u4EF6\u5B9A\u4F4D\u7684\u5BF9\u8C61"),Fe.createElement("dd",null,(e.locatableObjects-e.objects).toLocaleString())),Us(t)&&["X \u8DE8\u5EA6","Y \u8DE8\u5EA6","Z \u8DE8\u5EA6"].map((n,s)=>Fe.createElement(Fe.Fragment,{key:n},Fe.createElement("dt",null,n),Fe.createElement("dd",null,(t[1][s]-t[0][s]).toLocaleString(void 0,{maximumFractionDigits:2})," ",i.unit))),e?.segments>0&&Fe.createElement(Fe.Fragment,null,Fe.createElement("dt",null,"\u5706\u67F1\u6784\u4EF6"),Fe.createElement("dd",null,e.segments.toLocaleString())),e?.triangles>0&&Fe.createElement(Fe.Fragment,null,Fe.createElement("dt",null,"\u603B\u56FE\u8F7B\u91CF\u9762\u7247"),Fe.createElement("dd",null,e.triangles.toLocaleString())),e?.arcs>0&&Fe.createElement(Fe.Fragment,null,Fe.createElement("dt",null,"\u539F\u751F\u5706\u5F27\u6784\u4EF6"),Fe.createElement("dd",null,e.arcs.toLocaleString())),e?.groups?.length>0&&Fe.createElement(Fe.Fragment,null,Fe.createElement("dt",null,"\u53EF\u5B9A\u4F4D\u5206\u533A"),Fe.createElement("dd",null,e.groups.length))),Fe.createElement("p",{className:"sn-empty"},"\u70B9\u9009\u56FE\u4E2D\u8BBE\u5907\u6216\u7BA1\u6BB5\uFF0C\u53EF\u67E5\u770B\u6E90\u4F4D\u53F7\u548C\u5173\u8054\u8BB0\u5F55\u3002"))}function $h({info:i,item:e,selected:t,model:n,apply:s,compact:r,onShowObject:o,onShowLocation:a,onShowAll:l,onPick:c,onPair:u}){let d=e?.attributes||[],h=Object.fromEntries(d),f=h.\u540D\u79F0||h.TYPE||"\u5DE5\u7A0B\u5BF9\u8C61",x=h.\u4F4D\u53F7||t?.join(":");return Fe.createElement("section",{className:"sn-panel sn-object-detail"+(r?" sn-overview-aside":""),"aria-label":"\u5DE5\u7A0B\u5BF9\u8C61\u8BE6\u60C5"},e&&t?Fe.createElement(Fe.Fragment,null,Fe.createElement("header",{className:"sn-pane-head"},Fe.createElement("div",null,Fe.createElement("small",null,"\u5BF9\u8C61\u8BE6\u60C5"),Fe.createElement("h3",null,f)),Fe.createElement("code",null,x)),Fe.createElement("div",{className:"sn-ez-controls"},r?Fe.createElement("button",{onClick:o},Fe.createElement(Xe,{name:"properties"}),"\u6253\u5F00\u5BF9\u8C61\u8D44\u6599"):Fe.createElement("button",{onClick:a},Fe.createElement(Xe,{name:"diagram"}),"\u5728\u5DE5\u533A\u603B\u56FE\u5B9A\u4F4D")),r?Fe.createElement("dl",{className:"sn-extent-spec"},[["\u7C7B\u578B",h.TYPE||h.\u7C7B\u578B],["\u5B89\u88C5\u5730\u70B9",h.\u5B89\u88C5\u5730\u70B9||h.\u5355\u5143\u540D\u79F0],["\u6E90\u5BF9\u8C61",t.join(" / ")]].filter(g=>g[1]).map(([g,m])=>Fe.createElement(Fe.Fragment,{key:g},Fe.createElement("dt",null,g),Fe.createElement("dd",null,String(m))))):Fe.createElement(id,{key:i.revision+t.join(":"),fields:h,source:{project:i.name,tree:t[0],node:t[1],tag:h.\u4F4D\u53F7??""},model:n,apply:s}),Fe.createElement(dp,{record:e.related,selected:t,onPick:c,onPair:u,onShowAll:l}),!r&&Fe.createElement(Fe.Fragment,null,Fe.createElement(hp,{encoded:e.cylinders}),e.cylinders&&Fe.createElement("div",{className:"sn-ez-caption"},"\u5BF9\u8C61\u5C40\u90E8\u5750\u6807 \xB7 ",i.unit||"\u6E90\u5355\u4F4D\u672A\u58F0\u660E"," \xB7 \u5706\u67F1\u6784\u4EF6\u9884\u89C8"),Fe.createElement("div",{className:"sn-attribute-head"},Fe.createElement("h4",null,"\u6E90\u5DE5\u7A0B\u5C5E\u6027"),Fe.createElement("span",null,d.length," \u9879")),Fe.createElement("div",{className:"sn-ez-attributes"},Fe.createElement("table",{"aria-label":"\u6E90\u5DE5\u7A0B\u5C5E\u6027"},Fe.createElement("tbody",null,d.map(([g,m],p)=>Fe.createElement("tr",{key:p},Fe.createElement("th",{scope:"row"},g),Fe.createElement("td",null,String(m??""))))))))):Fe.createElement("p",{className:"sn-empty"},t?"\u6B63\u5728\u8BFB\u53D6\u5BF9\u8C61\u8BE6\u60C5\u2026":"\u5F53\u524D\u6CA1\u6709\u9009\u4E2D\u5BF9\u8C61"))}var Qh=new Uint32Array(1024);for(let i=0;i<Qh.length;i++)for(let e=0;e<10;e++)Qh[i]|=(i>>e&1)<<3*e;function eu(i,e,t,n){let s=i.length/e,r=new Uint32Array(s),o=new Uint32Array(s),[a,l]=n,c=1023/(Math.max(...l.map((d,h)=>d-a[h]))||1),u=(d,h)=>Qh[Math.max(0,Math.min(1023,Math.floor((d-a[h])*c)))];for(let d=0,h=0;d<s;d++,h+=e){let f,x,g;t==="face"?(f=(i[h]+i[h+3]+i[h+6])/3,x=(i[h+1]+i[h+4]+i[h+7])/3,g=(i[h+2]+i[h+5]+i[h+8])/3):t==="arc"?(f=i[h+2],x=i[h+3],g=i[h+4]):(f=(i[h+2]+i[h+5])/2,x=(i[h+3]+i[h+6])/2,g=(i[h+4]+i[h+7])/2),r[d]=u(f,0)|u(x,1)<<1|u(g,2)<<2,o[d]=d}return o.sort((d,h)=>r[d]-r[h])}function vp(i,e){let{tubeCoords:t,tubeOwners:n,faceCoords:s,faceOwners:r,arcCoords:o,arcOwners:a,arcExtents:l}=i,c=[],u=[],d=[],h=[],f=[],[x,g]=i.bounds,m=e/2,p=1+Math.floor((g[0]-x[0])/m),w=1+Math.floor((g[1]-x[1])/m),E=new Map;function b(M,v,S,y){let T=E.get(M);T||(T=new Set,E.set(M,T));let R=Math.floor((v-x[0])/m),P=Math.floor((S-x[1])/m),I=Math.floor((y-x[2])/m),N=R+p*(P+w*I);T.has(N)||(T.add(N),c.push(v,S,y,M))}for(let M=0,v=0;M<n.length;M++,v+=9){let S=n[M],y=t[v+2],T=t[v+3],R=t[v+4],P=t[v+5],I=t[v+6],N=t[v+7];2*t[v+8]>=e?h.push(M):Math.max(Math.abs(P-y),Math.abs(I-T),Math.abs(N-R))<m?b(S,(y+P)/2,(T+I)/2,(R+N)/2):(u.push(y,T,R,S,P,I,N,S),b(S,y,T,R))}for(let M=0,v=0;M<a.length;M++,v+=13){let S=a[M],y=M*6;if(2*o[v+12]>=e){f.push(M);continue}if(Math.max(...[0,1,2].map(I=>l[y+I+3]-l[y+I]))<m){b(S,o[v+2]+o[v+5],o[v+3]+o[v+6],o[v+4]+o[v+7]);continue}let T,R,P;Wl(o,v,Er(os(o,v),o[v+11],e),(I,N,V,B)=>{B?u.push(T,R,P,S,I,N,V,S):b(S,I,N,V),T=I,R=N,P=V})}for(let M=0,v=0;v<s.length;M++,v+=9){let S=r[M*3],y=s[v],T=s[v+1],R=s[v+2],P=s[v+3],I=s[v+4],N=s[v+5],V=s[v+6],B=s[v+7],j=s[v+8];Math.max(Math.max(y,P,V)-Math.min(y,P,V),Math.max(T,I,B)-Math.min(T,I,B),Math.max(R,N,j)-Math.min(R,N,j))<m?b(S,(y+P+V)/3,(T+I+B)/3,(R+N+j)/3):d.push(y,T,R,S,P,I,N,S,V,B,j,S)}return{points:new Float32Array(c),lines:new Float32Array(u),faces:new Float32Array(d),thickTubes:h,thickArcs:f}}var bp=`
attribute float radius; attribute float asset;
uniform float pixel; uniform bool picking; uniform bool hideContext;
varying vec4 shape; varying vec3 point; varying vec2 orientation; varying float objectId;
`,Mp=`
  objectId=asset;
  if(hideContext && asset==0.0) {gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 a=(modelViewMatrix*vec4(start,1.)).xyz, b=(modelViewMatrix*vec4(end,1.)).xyz;
  vec3 axis=b-a;
  float length3=max(length(axis),1.e-15), xy=length(axis.xy);
  vec2 along=xy>1.e-12 ? axis.xy/xy : vec2(1.,0.);
  vec2 side=vec2(-along.y,along.x);
  float r=max(radius,pixel*(picking?2.8:0.55));
  float px=mix(-r,xy+r,position.x);
  vec2 offset=along*px+side*(position.y*r);
  shape=vec4(xy/length3,axis.z/length3,length3/r,r);
  point=vec3(px/r,position.y,a.z); orientation=along;
  gl_Position=projectionMatrix*vec4(a.xy+offset,mix(a.z,b.z,position.x),1.);
}`,rb=bp+`
attribute vec3 start; attribute vec3 end;
void main() {`+Mp,ob=bp+`
attribute vec3 arcCenter; attribute vec3 basisU; attribute vec3 basisV; attribute float sweep;
varying vec2 joinEnds;
void main() {
  float stepAngle=clamp(2.*acos(clamp(1.-max(1.e-12,pixel*.32)/length(basisU),-1.,1.)),.13089969,1.04719755);
  float n=clamp(ceil(abs(sweep)/stepAngle),2.,48.);
  if(position.z>=n) {gl_Position=vec4(2.,2.,2.,1.);return;}
  float t0=sweep*position.z/n, t1=sweep*(position.z+1.)/n;
  vec3 start=arcCenter+basisU*cos(t0)+basisV*sin(t0);
  vec3 end=arcCenter+basisU*cos(t1)+basisV*sin(t1);
  joinEnds=vec2(position.z>0. ? 1. : 0., position.z+1.<n ? 1. : 0.);
`+Mp,tu=`
uniform float selected; uniform float partner;
uniform bool groupedSelection; uniform highp sampler2D groupMembers;
uniform vec3 assetColor; uniform vec3 contextColor; uniform vec3 highlight;
uniform bool picking; varying float objectId;
vec3 surfaceColor() {
  if(objectId>0. && abs(objectId-selected)<.25) return highlight;
  if(objectId>0. && abs(objectId-partner)<.25) return vec3(.58,.38,.87);
  if(groupedSelection && objectId>0.) {
    int id=int(objectId+.5), width=textureSize(groupMembers,0).x;
    float role=texelFetch(groupMembers,ivec2(id%width,id/width),0).r*255.;
    if(abs(role-1.)<.25) return highlight;
    if(abs(role-2.)<.25) return vec3(.58,.38,.87);
  }
  return objectId>0. ? assetColor : contextColor;
}
vec4 pickColor() {return vec4(mod(objectId,256.),mod(floor(objectId/256.),256.),floor(objectId/65536.),255.)/255.;}
`,_p=tu+`
uniform vec2 clip;
varying vec4 shape; varying vec3 point; varying vec2 orientation;
#ifdef CURVE_JOIN
varying vec2 joinEnds;
#endif
void main() {
  float x=point.x, y=point.y;
  if(abs(y)>1.) discard;
  float root=sqrt(max(0.,1.-y*y)), a=shape.x, b=shape.y, l=shape.z;
  float z=-1.e30;
  vec2 side=vec2(-orientation.y,orientation.x);
  vec3 normal=vec3(0.,0.,1.);
  if(a>1.e-6) {
    float s=(x+b*root)/a;
    if(s>=0. && s<=l) {
      z=s*b+a*root;
      normal=vec3(-orientation*b*root+side*y,a*root);
    }
  }
  if(abs(b)>1.e-6) {
    float s=b>=0. ? l : 0.;
    float dx=x-s*a;
    if(abs(dx)<=abs(b)*root) {
      float cz=s*b-a*dx/b;
      if(cz>z) { z=cz; normal=vec3(orientation*a,b)*sign(b); }
    }
  }
  #ifdef CURVE_JOIN
  for(int i=0;i<2;i++) {
    if(joinEnds[i]<.5) continue;
    float dx=x-float(i)*l*a, disc=1.-dx*dx-y*y;
    if(disc>=0.) {
      float top=sqrt(disc), cz=float(i)*l*b+top;
      if(cz>z) {z=cz;normal=vec3(orientation*dx+side*y,top);}
    }
  }
  #endif
  if(z< -1.e29) discard;
  gl_FragDepth=clamp((-(point.z+z*shape.w)-clip.x)/(clip.y-clip.x),0.,1.);
  float light=.80+.20*dot(normal,vec3(-.35,.55,.75));
  gl_FragColor=picking ? pickColor() : vec4(surfaceColor()*light,1.);
}`,ab=`
attribute float asset;
uniform bool hideContext;
varying float objectId; varying vec3 viewPoint;
void main() {
  objectId=asset;
  if(hideContext && asset==0.) {gl_Position=vec4(2.,2.,2.,1.);return;}
  vec4 p=modelViewMatrix*vec4(position,1.);
  viewPoint=p.xyz; gl_Position=projectionMatrix*p;
}`,lb=`
attribute float asset;
uniform bool hideContext;
uniform float pointSize;
varying float objectId;
void main() {
  objectId=asset; gl_PointSize=pointSize;
  gl_Position=hideContext && asset==0. ? vec4(2.,2.,2.,1.) : projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,cb=tu+`
void main() { gl_FragColor=vec4(surfaceColor()*.94,1.); }`,hb=tu+`
varying vec3 viewPoint;
void main() {
  vec3 normal=normalize(cross(dFdx(viewPoint),dFdy(viewPoint)));
  float light=.70+.30*abs(dot(normal,vec3(-.35,.55,.75)));
  gl_FragColor=picking ? pickColor() : vec4(surfaceColor()*light,1.);
}`;function ql(i){return new Rt(new L(...i[0]),new L(...i[1]))}function yp(i){let e=[],t=[];for(let n=0;n<i;n++){let s=4*n;e.push(0,-1,n,1,-1,n,0,1,n,1,1,n),t.push(s,s+1,s+2,s+2,s+1,s+3)}return{position:new _t(e,3),index:new Ms(t,1)}}function Sp(i,e,t){let n=new xi({antialias:!0,alpha:!0,powerPreference:"high-performance"});n.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),n.setClearColor(0,0);let s=n.domElement;s.tabIndex=0,i.appendChild(s);let r=new Fn(-1,1,1,-1);r.up.set(0,0,1);let o=new vi(r,s);o.enableDamping=!1,o.zoomToCursor=!0,o.screenSpacePanning=!0,o.minZoom=.02,o.maxZoom=1e7;let a=ql(e.bounds),l=a.getCenter(new L),c=a.getSize(new L).length()||1,u=new L(0,0,1),d="plan",h=e.bounds,f=0,x=!1,g=0,m=0,p=Math.min(1024,e.owners.length),w=Math.ceil(e.owners.length/p),E=new Uint8Array(p*w),b=new $i(E,p,w,yr);b.needsUpdate=!0;let M={pixel:{value:1},pointSize:{value:n.getPixelRatio()*1.25},picking:{value:!1},hideContext:{value:!1},clip:{value:new Le},selected:{value:0},partner:{value:0},groupedSelection:{value:!1},groupMembers:{value:b},assetColor:{value:new tt},contextColor:{value:new tt},highlight:{value:new tt}},v=[b];function S(_,U){let F=new cn({vertexShader:_,fragmentShader:U,uniforms:M,side:gn});return v.push(F),F}let y=S(rb,_p),T=S(ob,`#define CURVE_JOIN
`+_p),R=S(ab,hb),P=yp(1),I=yp(Gl),N=new Un,V=[],B=new Qi,j=new rt,G=new Rt,te=e.tubeOwners.length+e.arcOwners.length+e.faceOwners.length/3,D=Math.max(...a.getSize(new L).toArray()),se=te>=24e3&&D>0?[1024,4096].map(_=>({step:D/_,scene:null})):[],re=new Map([[N,[]]]),fe=!1;function We(_,U,F){_===N&&(U.frustumCulled=!1,V.push([U,F])),_.add(U)}function ce(_,U,F){let W=U?e.arcCoords:e.tubeCoords,le=U?e.arcOwners:e.tubeOwners,me=U?13:9,k=U?256:1024,K=U?I:P,ie=U?[["arcCenter",3,2],["basisU",3,5],["basisV",3,8],["sweep",1,11],["radius",1,12]]:[["start",3,2],["end",3,5],["radius",1,8]];for(let be=0;be<F.length;be+=k){let ye=Math.min(be+k,F.length),we=ye-be,$e=new Float32Array(we*me),nt=new Float32Array(we),st=[1/0,1/0,1/0],H=[-1/0,-1/0,-1/0],Se=0,he=0;for(let He=be;He<ye;He++){let Oe=F[He],xt=Oe*me;nt[He-be]=le[Oe];for(let at=0;at<me;at++)$e[(He-be)*me+at]=W[xt+at];U&&(Se=Math.max(Se,os(W,xt)),he=Math.max(he,Math.abs(W[xt+11])));for(let at=0;at<3;at++){let Pn=U?e.arcExtents[Oe*6+at]:Math.min(W[xt+2+at],W[xt+5+at])-W[xt+8],In=U?e.arcExtents[Oe*6+at+3]:Math.max(W[xt+2+at],W[xt+5+at])+W[xt+8];st[at]=Math.min(st[at],Pn),H[at]=Math.max(H[at],In)}}let Me=new go,Ie=new vo($e,me);Me.setAttribute("position",K.position),Me.setIndex(K.index);for(let[He,Oe,xt]of ie)Me.setAttribute(He,new oi(Ie,Oe,xt));Me.setAttribute("asset",new li(nt,1)),Me.instanceCount=we;let xe=ql([st,H]);Me.boundingSphere=xe.getBoundingSphere(new nn),We(_,new wt(Me,U?T:y),xe),v.push(Me),U&&re.get(_).push({geometry:Me,major:Se,sweep:he})}}function Ee(_,U,F,W){if(!U.length)return;let le=new Lt,me=new Pi(U,4);le.setAttribute("position",new oi(me,3,0)),le.setAttribute("asset",new oi(me,1,3)),le.computeBoundingBox(),We(_,new F(le,W),le.boundingBox),v.push(le)}function J(){for(let F of[!1,!0]){let W=F?e.arcCoords:e.tubeCoords;ce(N,F,eu(W,F?13:9,F?"arc":"tube",e.bounds))}let _=eu(e.faceCoords,9,"face",e.bounds),U=768;for(let F=0;F<_.length;F+=U){let W=Math.min(F+U,_.length),le=new Float32Array((W-F)*12);for(let me=F;me<W;me++){let k=_[me],K=e.faceOwners[k*3];for(let ie=0;ie<3;ie++){let be=k*9+ie*3,ye=(me-F)*12+ie*4;le[ye]=e.faceCoords[be],le[ye+1]=e.faceCoords[be+1],le[ye+2]=e.faceCoords[be+2],le[ye+3]=K}}Ee(N,le,wt,R)}fe=!0}function ne(_,U){let F=!U&&se.find(W=>_>=W.step);if(F){if(!F.scene){let W=new Un,le=vp(e,F.step),me=S(lb,cb);re.set(W,[]),Ee(W,le.faces,wt,R),Ee(W,le.lines,es,me),Ee(W,le.points,Es,me),ce(W,!1,le.thickTubes),ce(W,!0,le.thickArcs),F.scene=W}return F.scene}return fe||J(),N}function q(_=!1){let U=M.pixel.value,F=ne(U,_);if(F===N){r.updateMatrixWorld(),B.setFromProjectionMatrix(j.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse));let W=(_?3:.65)*U;for(let[le,me]of V)le.visible=B.intersectsBox(G.copy(me).expandByScalar(W))}for(let{geometry:W,major:le,sweep:me}of re.get(F))W.setDrawRange(0,6*Math.min(Gl,Er(le,me,U)+1));n.render(F,r)}function oe(){let _=document.documentElement.classList.contains("dark-mode");M.assetColor.value.setRGB(..._?[.53,.76,.81]:[.18,.41,.47]),M.contextColor.value.setRGB(..._?[.47,.52,.56]:[.59,.65,.68]),M.highlight.value.setRGB(..._?[1,.72,.24]:[.93,.41,.09]),Y()}function _e(_){let U=new L(..._).project(r);return[(U.x+1)*g/2,(1-U.y)*m/2,U.z]}function ge(){x||!g||!m||!i.clientWidth||(M.pixel.value=(r.top-r.bottom)/r.zoom/m,M.clip.value.set(r.near,r.far),q(),t.onDraw(M.pixel.value,_e,g,m))}function Y(){x||f||(f=requestAnimationFrame(()=>{f=0,ge()}))}function z(){if(!g||!m)return;let _=ql(h),U=_.getSize(new L);r.updateMatrixWorld(!0);let F=new L().setFromMatrixColumn(r.matrixWorld,0),W=new L().setFromMatrixColumn(r.matrixWorld,1),le=k=>Math.abs(k.x*U.x)+Math.abs(k.y*U.y)+Math.abs(k.z*U.z),me=Math.max(le(W),le(F)*m/g,c*1e-8)*1.12;r.top=me/2,r.bottom=-me/2,r.right=r.top*g/m,r.left=-r.right,r.updateProjectionMatrix()}function Z(_){h=_;let U=ql(_).getCenter(new L),F=d==="plan"?new L(0,0,1):r.position.clone().sub(o.target).normalize();d!=="plan"&&(!F.lengthSq()||Math.abs(F.z)>.999)&&F.set(.82,-1.38,.92).normalize(),o.target.copy(U),r.near=Math.max(c*1e-6,1e-6),r.far=c*5+1,r.position.copy(U).addScaledVector(F,c*2+.1),r.up.copy(d==="plan"?new L(0,1,0):u),r.lookAt(U),r.zoom=1,z(),o.update(),Y()}function pe(_){d=_,o.enableRotate=_==="spatial",o.mouseButtons.LEFT=_==="spatial"?Zn.ROTATE:Zn.PAN,o.touches.ONE=_==="spatial"?Kn.ROTATE:Kn.PAN,s.setAttribute("aria-label",_==="spatial"?"\u5DE5\u533A\u4E09\u7EF4\u88C5\u914D\u56FE":"\u5DE5\u533A\u4E8C\u7EF4\u603B\u5E73\u9762\u56FE"),_==="spatial"&&(r.up.copy(u),r.position.copy(o.target).add(new L(.82,-1.38,.92).normalize().multiplyScalar(c*2))),Z(h)}function ue(){let _=i.clientWidth,U=i.clientHeight;if(!(_<=0||U<=0)){if(_===g&&U===m){Y();return}g=_,m=U,n.setSize(_,U,!1),z(),Y()}}function ve(_){r.zoom=Ls.clamp(r.zoom*_,o.minZoom,o.maxZoom),r.updateProjectionMatrix(),o.update(),Y()}let Ae=new ln(1,1,{colorSpace:ei}),ke=new Uint8Array(4),Ce=null;function qe(_){_.isPrimary&&_.button===0&&(Ce=[_.clientX,_.clientY])}function Ve(_){if(!Ce||!_.isPrimary||_.button!==0||Math.hypot(_.clientX-Ce[0],_.clientY-Ce[1])>4){Ce=null;return}Ce=null;let U=s.getBoundingClientRect(),F=Math.floor(_.clientX-U.left),W=Math.floor(_.clientY-U.top);if(F<0||F>=g||W<0||W>=m)return;M.picking.value=!0;try{r.setViewOffset(g,m,F,W,1,1),n.setRenderTarget(Ae),q(!0),n.readRenderTargetPixels(Ae,0,0,1,1,ke)}finally{M.picking.value=!1,r.clearViewOffset(),n.setRenderTarget(null),Y()}let le=ke[0]+ke[1]*256+ke[2]*65536;e.owners[le]&&t.onPick(e.owners[le].key)}function O(_){if(_.key==="Home")t.onFit();else if(_.key==="+"||_.key==="=")ve(1.6);else if(_.key==="-")ve(1/1.6);else return;_.preventDefault()}function gt(_){_.preventDefault(),t.onLost()}o.addEventListener("change",Y),s.addEventListener("pointerdown",qe),s.addEventListener("pointerup",Ve),s.addEventListener("pointercancel",()=>{Ce=null}),s.addEventListener("keydown",O),s.addEventListener("webglcontextlost",gt);let Je=new MutationObserver(oe),A=new ResizeObserver(ue);return Je.observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-page-style","data-interface-style"]}),A.observe(i),o.target.copy(l),oe(),ue(),pe("plan"),{fit:Z,zoom:ve,setMode:pe,refresh:Y,select(_,U=[]){if(M.selected.value=_.length===1?_[0]:0,M.partner.value=U.length===1?U[0]:0,M.groupedSelection.value=_.length>1||U.length>1,M.groupedSelection.value){E.fill(0);for(let F of U)E[F]=2;for(let F of _)E[F]=1;b.needsUpdate=!0}Y()},hideContext(_){M.hideContext.value=_,Y()},dispose(){x=!0,f&&cancelAnimationFrame(f),A.disconnect(),Je.disconnect(),o.dispose(),s.removeEventListener("pointerdown",qe),s.removeEventListener("pointerup",Ve),s.removeEventListener("keydown",O),s.removeEventListener("webglcontextlost",gt);for(let _ of v)_.dispose();Ae.dispose(),n.dispose(),n.forceContextLoss(),s.remove()}}}function wp(i,e,t){let n=document.createElement("canvas"),s=n.getContext("2d");if(!s)throw Error("\u6B64\u73AF\u5883\u65E0\u6CD5\u7ED8\u5236\u5DE5\u533A\u56FE\u9762");n.tabIndex=0,n.setAttribute("aria-label","\u5DE5\u533A\u4E8C\u7EF4\u603B\u5E73\u9762\u56FE"),i.appendChild(n);let{tubeCoords:r,tubeOwners:o,faceCoords:a,faceOwners:l,arcCoords:c,arcOwners:u,arcExtents:d}=e;function h(ce){let Ee=Array.from({length:2},()=>({trace:new Path2D,fill:new Path2D}));for(let J=0;J<o.length;J++){let ne=o[J],q=9*J;if(ce&&!ce.has(ne))continue;let oe=Ee[ne?1:0].trace,_e=r[q+2],ge=r[q+3],Y=r[q+5],z=r[q+6];oe.moveTo(_e,ge),oe.lineTo(Y,z),_e===Y&&ge===z&&(oe.moveTo(_e+r[q+8],ge),oe.arc(_e,ge,r[q+8],0,Math.PI*2))}for(let J=0;J<u.length;J++){let ne=u[J],q=13*J;if(ce&&!ce.has(ne))continue;let oe=new Path2D,_e=c[q+11];oe.arc(0,0,1,0,_e,_e<0),Ee[ne?1:0].trace.addPath(oe,new DOMMatrix([c[q+5],c[q+6],c[q+8],c[q+9],c[q+2],c[q+3]]))}for(let J=0;J<l.length;J+=3){let ne=l[J],q=3*J;if(ce&&!ce.has(ne))continue;let oe=Ee[ne?1:0].fill;oe.moveTo(a[q],a[q+1]),oe.lineTo(a[q+3],a[q+4]),oe.lineTo(a[q+6],a[q+7]),oe.closePath()}return Ee}let f=h(0),x=null,g=null,m=!1,p=0,w=!1,E=1,b=0,M=0,v=0,S=0,y=1,T=e.bounds;function R(ce){return[(ce[0]-v)/y+b/2,(S-ce[1])/y+M/2,0]}function P(){if(w||!b||!M||!i.clientWidth)return;let[ce,Ee]=T;y=Math.max((Ee[0]-ce[0])/b,(Ee[1]-ce[1])/M,1e-8)*1.12/E;let J=n.width/b,ne=document.documentElement.classList.contains("dark-mode");s.setTransform(1,0,0,1,0,0),s.clearRect(0,0,n.width,n.height),s.setTransform(J/y,0,0,-J/y,(b/2-v/y)*J,(M/2+S/y)*J);for(let q=0;q<f.length;q++)m&&!q||(s.fillStyle=q?ne?"#75acbc":"#456d7c":ne?"#6c7278":"#aeb9bd",s.fill(f[q].fill),s.strokeStyle=s.fillStyle,s.lineWidth=y,s.stroke(f[q].trace));for(let[q,oe]of[[x,ne?"#ffb840":"#dd640d"],[g,"#9361dc"]])q&&(s.fillStyle=s.strokeStyle=oe,s.fill(q.fill),s.lineWidth=2*y,s.stroke(q.trace));t.onDraw(y,R,b,M)}function I(){!w&&!p&&(p=requestAnimationFrame(()=>{p=0,P()}))}function N(){let ce=i.clientWidth,Ee=i.clientHeight;if(!ce||!Ee)return;let J=Math.min(window.devicePixelRatio||1,2);b=ce,M=Ee,n.width=Math.round(b*J),n.height=Math.round(M*J),I()}function V(ce){T=ce,v=(ce[0][0]+ce[1][0])/2,S=(ce[0][1]+ce[1][1])/2,E=1,I()}function B(ce,Ee=b/2,J=M/2){let ne=Math.min(1e7,Math.max(.02,E*ce)),q=y*E/ne;v+=(Ee-b/2)*(y-q),S-=(J-M/2)*(y-q),E=ne,I()}function j(ce){ce.preventDefault();let Ee=n.getBoundingClientRect();B(Math.exp(-Math.max(-300,Math.min(300,ce.deltaY))*.002),ce.clientX-Ee.left,ce.clientY-Ee.top)}let G=null;function te(ce){ce.isPrimary&&ce.button===0&&(G=[ce.clientX,ce.clientY,v,S],n.setPointerCapture(ce.pointerId))}function D(ce){!G||!ce.isPrimary||(v=G[2]-(ce.clientX-G[0])*y,S=G[3]+(ce.clientY-G[1])*y,I())}function se(ce){if(!G||!ce.isPrimary)return;let Ee=Math.hypot(G[0]-ce.clientX,G[1]-ce.clientY)<4;if(G=null,!Ee)return;let J=n.getBoundingClientRect(),ne=v+(ce.clientX-J.left-b/2)*y,q=S-(ce.clientY-J.top-M/2)*y,oe=6*y,_e=0;for(let ge=0;ge<o.length;ge++){let Y=o[ge],z=9*ge;if(!Y)continue;let Z=r[z+2],pe=r[z+3],ue=r[z+5]-Z,ve=r[z+6]-pe,Ae=r[z+8],ke=oe+Ae;if(ne<Math.min(Z,Z+ue)-ke||ne>Math.max(Z,Z+ue)+ke||q<Math.min(pe,pe+ve)-ke||q>Math.max(pe,pe+ve)+ke)continue;let Ce=Math.max(0,Math.min(1,((ne-Z)*ue+(q-pe)*ve)/(ue*ue+ve*ve||1))),qe=Math.max(0,Math.hypot(ne-Z-Ce*ue,q-pe-Ce*ve)-Ae);qe<oe&&(_e=Y,oe=qe)}for(let ge=0;ge<u.length&&oe>0;ge++){let Y=u[ge],z=13*ge,Z=6*ge;if(!Y||ne<d[Z]-oe||ne>d[Z+3]+oe||q<d[Z+1]-oe||q>d[Z+4]+oe)continue;let pe=Er(os(c,z),c[z+11],y),ue,ve;Wl(c,z,pe,(Ae,ke,Ce,qe)=>{if(qe){let Ve=Ae-ue,O=ke-ve,gt=Math.max(0,Math.min(1,((ne-ue)*Ve+(q-ve)*O)/(Ve*Ve+O*O||1))),Je=Math.max(0,Math.hypot(ne-ue-gt*Ve,q-ve-gt*O)-c[z+12]);Je<oe&&(oe=Je,_e=Y)}ue=Ae,ve=ke})}if(!_e)for(let ge=0;ge<l.length;ge+=3){let Y=l[ge],z=3*ge;if(!Y)continue;let Z=a[z],pe=a[z+1],ue=a[z+3]-Z,ve=a[z+4]-pe,Ae=a[z+6]-Z,ke=a[z+7]-pe,Ce=ue*ke-ve*Ae;if(!Ce)continue;let qe=((ne-Z)*ke-(q-pe)*Ae)/Ce,Ve=(ue*(q-pe)-ve*(ne-Z))/Ce;qe>=0&&Ve>=0&&qe+Ve<=1&&(_e=Y)}_e&&t.onPick(e.owners[_e].key)}function re(ce){if(ce.key==="Home")t.onFit();else if(ce.key==="+"||ce.key==="=")B(1.6);else if(ce.key==="-")B(1/1.6);else if(ce.key==="ArrowLeft")v-=y*b*.15;else if(ce.key==="ArrowRight")v+=y*b*.15;else if(ce.key==="ArrowUp")S+=y*M*.15;else if(ce.key==="ArrowDown")S-=y*M*.15;else return;ce.preventDefault(),I()}n.addEventListener("pointerdown",te),n.addEventListener("pointermove",D),n.addEventListener("pointerup",se),n.addEventListener("pointercancel",()=>{G=null}),n.addEventListener("wheel",j,{passive:!1}),n.addEventListener("keydown",re);let fe=new ResizeObserver(N),We=new MutationObserver(I);return fe.observe(i),We.observe(document.documentElement,{attributes:!0,attributeFilter:["class"]}),N(),V(T),{fit:V,zoom:B,setMode(){},refresh:I,select(ce,Ee=[]){x=ce.length?h(new Set(ce))[1]:null,g=Ee.length?h(new Set(Ee))[1]:null,I()},hideContext(ce){m=ce,I()},dispose(){w=!0,p&&cancelAnimationFrame(p),fe.disconnect(),We.disconnect(),n.remove()}}}var Te=window.QwenPaw.host.React,Tp=i=>i?.tag||i?.name||(i?i.tree+":"+i.node:""),Ep=i=>i&&[i.tree,i.node];function iu(i,e){return!i||!e?i||e:[i[0].map((t,n)=>Math.min(t,e[0][n])),i[1].map((t,n)=>Math.max(t,e[1][n]))]}function Ap(i,e,t){let n=i?.idFor(t);if(n)return{ids:[n],bounds:i.owners[n].bounds};let s=i&&t&&e?.assetChildren?.find(r=>r.tree===t[0]&&r.node===t[1]);if(s){let r=s.children.map(o=>i.idFor([s.tree,o])).filter(Boolean);if(r.length)return{ids:r,bounds:Us(s.bounds)?s.bounds:r.reduce((o,a)=>iu(o,i.owners[a].bounds),null),children:!0}}return{ids:[],bounds:null}}function nu(i,e){return i?e.children?"\uFF08\u6309 "+e.ids.length+" \u4E2A\u88C5\u914D\u5B50\u4EF6\u5B9A\u4F4D\uFF09":e.bounds?"":"\uFF08\u65E0\u88C5\u914D\u51E0\u4F55\uFF09":""}function ub(i,e,t){if(!i||!Number.isFinite(e)||e<=0)return;let n=10**Math.floor(Math.log10(96*e)),s=([5,2,1].find(r=>r*n<=96*e)??1)*n;i.style.width=s/e+"px",i.textContent=Number(s.toPrecision(4)).toLocaleString(void 0,{maximumSignificantDigits:4})+(t?" "+t:"")}function db(i){let e=(i?.groups||[]).filter(t=>t.name&&Us(t.bounds));return e.length?e:(i?.trees||[]).filter(t=>t.name&&Us(t.bounds))}function Cp(i){return i.replace(/\.(?:rvm|wlkx)$/i,"").replace(/^\d+[-_]/,"").replace(/^(NG\d+)-(?=\d+号)/i,"").replace(/-逆向建模$/,"").replace(/^注采单井|^注采平台井/,"")}function fb(i,e,t,n,s){let r=[];for(let[o,a]of i){if(!o)continue;let[l,c]=a.bounds,u=l.map((w,E)=>(w+c[E])/2),[d,h,f]=e(u),x=Math.min(136,Math.max(54,Cp(a.name).length*11+10)),g=d+4,m=h-20,p=[g,m,g+x,m+19];if(f<-1||f>1||g<3||m<3||p[2]>t-4||p[3]>n-32||r.length>=9||Math.max(c[0]-l[0],c[1]-l[1])/s>Math.max(t,n)*1.35||r.some(w=>p[0]<w[2]+6&&p[2]>w[0]-6&&p[1]<w[3]+4&&p[3]>w[1]-4)){o.hidden=!0;continue}o.hidden=!1,o.style.left=g+"px",o.style.top=m+"px",r.push(p)}}function Pp({active:i,api:e,info:t,selected:n,selectedName:s,pair:r,onPick:o,onInspect:a,plotActions:l,focusRequest:c=0}){let[u,d]=Te.useState(null),[h,f]=Te.useState("plan"),[x,g]=Te.useState(""),[m,p]=Te.useState(""),[w,E]=Te.useState(!1),[b,M]=Te.useState("all"),[v,S]=Te.useState(!0),[y,T]=Te.useState(0),[R,P]=Te.useState(i),[I,N]=Te.useState(!0),V=Te.useRef(null),B=Te.useRef(null),j=Te.useRef([]),G=Te.useRef(null),te=Te.useRef(0),D=t.scene,se=Te.useMemo(()=>db(D),[D]),re=Te.useMemo(()=>Ap(u,D,r?Ep(r.owner):n),[u,D,r,n]),fe=Te.useMemo(()=>Ap(u,D,Ep(r?.target)),[u,D,r]),We=Te.useMemo(()=>{let oe=new Set(se.map(Y=>Y.parent).filter(Boolean)),_e=Y=>Math.max(Y[1][0]-Y[0][0],Y[1][1]-Y[0][1]),ge=Us(D?.bounds)?_e(D.bounds):0;return se.map((Y,z)=>({g:Y,i:z})).filter(({g:Y})=>!oe.has(Y.id)||/集注站\.wlkx$/i.test(Y.name)&&_e(Y.bounds)<ge/3).sort((Y,z)=>(z.g.segments??0)-(Y.g.segments??0)).slice(0,120)},[se,D]),ce=Te.useRef({});ce.current={onPick:o,main:re,partner:fe,mode:h,labels:v,context:I,candidates:We,regions:se,frameName:b};let Ee=D&&D.available!==!1&&(D.segments||0)+(D.triangles||0)+(D.arcs||0)>0;Te.useEffect(()=>{i&&P(!0)},[i]),Te.useEffect(()=>{if(!R||!Ee)return;let oe=new AbortController,_e=!0;return d(null),g(""),e("/scene?revision="+encodeURIComponent(t.revision),{signal:oe.signal},!0).then(ge=>{_e&&d(gp(ge))}).catch(ge=>{_e&&g(ge.message)}),()=>{_e=!1,oe.abort()}},[e,t.revision,R,Ee,y]);function J(){M("all"),u&&G.current?.fit(u.bounds)}function ne(oe){if(oe==="all"){J();return}let _e=se[Number(oe)];_e&&(G.current?.fit(_e.bounds),M(String(oe)))}function q(){let oe=iu(re.bounds,fe.bounds);oe&&(G.current?.fit(oe),M("picked"))}return Te.useEffect(()=>()=>{G.current?.dispose(),G.current=null},[u,t.unit]),Te.useEffect(()=>{if(!i||!u||!V.current)return;if(G.current){G.current.refresh();return}p("");let oe={onPick:pe=>ce.current.onPick(pe),onFit:()=>{G.current?.fit(u.bounds),M("all")},onLost:()=>p("\u56FE\u5F62\u4E0A\u4E0B\u6587\u5DF2\u4E2D\u65AD\uFF0C\u8BF7\u91CD\u65B0\u8F7D\u5165\u56FE\u9762\u3002"),onDraw:(pe,ue,ve,Ae)=>{ub(B.current,pe,t.unit),ce.current.labels&&fb(ce.current.candidates.map(({g:ke},Ce)=>[j.current[Ce],ke]),ue,ve,Ae,pe)}},_e,ge=!1;try{_e=Sp(V.current,u,oe)}catch{try{_e=wp(V.current,u,oe),ge=!0}catch{p("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u7ED8\u5236\u5DE5\u533A\u573A\u666F\uFF0C\u53EF\u5728\u5BF9\u8C61\u76EE\u5F55\u4E2D\u67E5\u9605\u8FDE\u63A5\u8BB0\u5F55\u3002");return}}G.current=_e,E(ge);let Y=ce.current,z=ge?"plan":Y.mode;ge&&f("plan"),_e.setMode(z),_e.hideContext(!Y.context),_e.select(Y.main.ids,Y.partner.ids);let Z=Y.frameName==="picked"?iu(Y.main.bounds,Y.partner.bounds):Y.regions[Number(Y.frameName)]?.bounds;Z&&_e.fit(Z)},[u,i,t.unit]),Te.useEffect(()=>{G.current?.setMode(h)},[h]),Te.useEffect(()=>{G.current?.select(re.ids,fe.ids)},[re,fe]),Te.useEffect(()=>{G.current?.hideContext(!I)},[I]),Te.useEffect(()=>{!i||!G.current||!u||!c||te.current===c||(te.current=c,q())},[i,u,c,re,fe]),Te.useEffect(()=>{if(v)G.current?.refresh();else for(let oe of j.current)oe&&(oe.hidden=!0)},[v]),Te.createElement("section",{className:"sn-panel sn-assembly","aria-label":"\u5DE5\u533A\u603B\u56FE",hidden:!i},Te.createElement("header",{className:"sn-assembly-head"},Te.createElement("div",{className:"sn-tabs",role:"group","aria-label":"\u5DE5\u533A\u89C6\u56FE"},Te.createElement("button",{"aria-pressed":h==="plan",onClick:()=>f("plan")},Te.createElement(Xe,{name:"diagram"}),"\u4E8C\u7EF4\u603B\u5E73"),Te.createElement("button",{"aria-pressed":h==="spatial",disabled:w,title:w?"\u5F53\u524D\u8BBE\u5907\u672A\u542F\u7528 WebGL 2":void 0,onClick:()=>f("spatial")},Te.createElement(Xe,{name:"cube"}),"\u4E09\u7EF4\u5168\u8C8C")),Ee&&Te.createElement("div",{className:"sn-assembly-tools"},!!se.length&&Te.createElement("label",null,"\u5B9A\u4F4D\u8303\u56F4",Te.createElement("select",{"aria-label":"\u5DE5\u533A\u5B9A\u4F4D\u8303\u56F4",value:b,onChange:oe=>ne(oe.target.value)},Te.createElement("option",{value:"all"},"\u5168\u5DE5\u533A"),b==="picked"&&Te.createElement("option",{value:"picked"},r?"\u5173\u7CFB\u4E24\u7AEF":"\u9009\u4E2D\u5BF9\u8C61"),se.map((oe,_e)=>Te.createElement("option",{key:_e,value:_e},oe.name)))),Te.createElement("button",{disabled:!u,onClick:J},Te.createElement(Xe,{name:"expand"}),"\u9002\u5408\u5168\u56FE"),l)),Ee?Te.createElement(Te.Fragment,null,Te.createElement("div",{className:"sn-assembly-stage"},Te.createElement("div",{className:"sn-assembly-canvas",ref:V}),Te.createElement("div",{className:"sn-assembly-labels",hidden:!v||!!x||!!m},We.map(({g:oe,i:_e},ge)=>Te.createElement("button",{key:_e,ref:Y=>{j.current[ge]=Y},hidden:!0,title:oe.name,"aria-label":"\u5B9A\u4F4D\u5206\u533A "+oe.name,onClick:()=>ne(_e)},Cp(oe.name)))),x||m?Te.createElement("div",{className:"sn-assembly-state",role:"alert"},Te.createElement("p",null,x||m),Te.createElement("button",{onClick:()=>{p(""),T(oe=>oe+1)}},"\u91CD\u65B0\u8F7D\u5165\u56FE\u9762")):u?Te.createElement(Te.Fragment,null,Te.createElement("div",{className:"sn-assembly-scale",ref:B,"aria-label":"\u6BD4\u4F8B\u5C3A"}),Te.createElement("div",{className:"sn-zoom",role:"group","aria-label":"\u5DE5\u533A\u7F29\u653E"},Te.createElement("button",{"aria-label":"\u7F29\u5C0F\u5DE5\u533A\u56FE",onClick:()=>G.current?.zoom(1/1.6)},Te.createElement(Xe,{name:"minus"})),Te.createElement("button",{"aria-label":"\u653E\u5927\u5DE5\u533A\u56FE",onClick:()=>G.current?.zoom(1.6)},Te.createElement(Xe,{name:"plus"})))):Te.createElement("div",{className:"sn-assembly-state",role:"status"},"\u6B63\u5728\u8BFB\u53D6\u5168\u7AD9\u88C5\u914D\u2026")),Te.createElement("div",{className:"sn-assembly-strip"},Te.createElement("div",{className:"sn-assembly-tools"},Te.createElement("label",null,Te.createElement("input",{type:"checkbox",checked:I,onChange:oe=>N(oe.target.checked)}),"\u80CC\u666F\u6784\u4EF6"),!!se.length&&Te.createElement("label",null,Te.createElement("input",{type:"checkbox",checked:v,onChange:oe=>S(oe.target.checked)}),"\u5206\u533A\u6807\u6CE8")),Te.createElement("span",null,w?"\u4E8C\u7EF4\u7EBF\u6846 \xB7 ":h==="plan"?"XY \u5E73\u9762 \xB7 ":"Z \u5411\u4E0A \xB7 ",h==="plan"?"\u62D6\u52A8\u5E73\u79FB":"\u62D6\u52A8\u65CB\u8F6C\uFF0C\u53F3\u952E\u5E73\u79FB"," \xB7 \u6EDA\u8F6E\u7F29\u653E")),r?Te.createElement("div",{className:"sn-pair-legend","aria-label":"\u56FE\u4E0A\u5BF9\u7167"},Te.createElement("strong",null,r.label," \xB7"," ",r.status==="candidate"?"\u5F85\u6838\u5BF9":"\u56FE\u4E0A\u5BF9\u7167"),Te.createElement("span",{className:"sn-owner-a"},Tp(r.owner),nu(u,re)),Te.createElement("span",{className:"sn-owner-b"},Tp(r.target),nu(u,fe)),Te.createElement("button",{disabled:!re.bounds&&!fe.bounds,onClick:q},"\u5B9A\u4F4D\u4E24\u7AEF")):n&&Te.createElement("div",{className:"sn-pair-legend"},Te.createElement("span",{className:"sn-owner-a"},"\u5DF2\u9009\u5BF9\u8C61\u3000",s||n.join(" / "),nu(u,re)),Te.createElement("button",{disabled:!re.bounds,onClick:q},"\u5B9A\u4F4D\u9009\u4E2D\u5BF9\u8C61"),Te.createElement("button",{onClick:a},"\u67E5\u770B\u5BF9\u8C61\u8D44\u6599"))):Te.createElement("div",{className:"sn-assembly-state sn-assembly-missing"},Te.createElement("h3",null,"\u5DE5\u533A\u7F3A\u5C11\u88C5\u914D\u51E0\u4F55"),Te.createElement("p",null,D?.requiresSource?"\u6B64\u5DE5\u533A\u7531\u65E7\u7248\u5BFC\u5165\u3002\u91CD\u65B0\u9009\u62E9\u539F WLKX \u6216\u540C\u7EC4 data.db\u3001model.package \u5E76\u5BFC\u5165\uFF0C\u5373\u53EF\u751F\u6210\u603B\u56FE\u3002":"\u53EF\u9009\u62E9\u5E26\u88C5\u914D\u51E0\u4F55\u7684 WLKX\uFF0C\u6216\u540C\u65F6\u9009\u62E9\u540C\u4E00\u5DE5\u533A\u7684 data.db \u4E0E model.package\u3002")))}var Ip=`.sn-ez[hidden],
.sn-ez .sn-project-views[hidden],
.sn-ez .sn-ez-columns[hidden],
.sn-overview-grid[hidden],
.sn-assembly[hidden] {
  display: none;
}
.sn-overview-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(215px, 22%, 285px);
  gap: 12px;
  align-items: stretch;
  margin-top: 12px;
}
.sn-assembly {
  min-width: 0;
  align-self: start;
}
.sn-assembly-head,
.sn-assembly-strip,
.sn-pair-legend,
.sn-assembly-tools,
.sn-related header,
.sn-related li > div {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sn-assembly-head,
.sn-assembly-strip {
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 8px 11px;
  border-bottom: 1px solid var(--sn-line);
}
.sn-assembly-head .sn-tabs,
.sn-assembly-head .sn-tabs button {
  flex-shrink: 0;
}
.sn-assembly-tools {
  flex-wrap: wrap;
}
.sn-assembly-tools label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-assembly-tools input {
  margin: 0;
  accent-color: var(--sn-accent);
}
.sn-assembly-tools button,
.sn-ez .sn-actions > button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.sn-assembly-tools select {
  max-width: clamp(124px, 16vw, 260px);
}
.sn-assembly-stage {
  position: relative;
  height: clamp(350px, 47vh, 660px);
  min-width: 0;
  overflow: hidden;
  background: var(--sn-sheet);
}
.sn-assembly-canvas,
.sn-assembly-canvas canvas,
.sn-assembly-labels {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.sn-assembly-canvas canvas {
  touch-action: none;
  cursor: grab;
  outline-offset: -3px;
}
.sn-assembly-canvas canvas:active {
  cursor: grabbing;
}
.sn-assembly-labels {
  pointer-events: none;
  overflow: hidden;
}
.sn-app .sn-assembly-labels button {
  position: absolute;
  min-height: 17px;
  max-width: 136px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: auto;
  padding: 1px 5px;
  line-height: 1.3;
  border-radius: 3px;
  color: var(--sn-draw-ink);
  background: var(--sn-card);
  font-size: var(--sn-caption);
}
.sn-assembly-scale {
  position: absolute;
  bottom: 10px;
  left: 12px;
  min-height: 15px;
  min-width: 10px;
  border: solid var(--sn-muted);
  border-width: 0 1px 1px;
  color: var(--sn-muted);
  font: var(--sn-caption) / 1.1 var(--sn-mono);
  text-align: center;
  pointer-events: none;
  background: color-mix(in srgb, var(--sn-sheet) 80%, transparent);
}
.sn-assembly-state {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  gap: 10px;
  text-align: center;
  color: var(--sn-muted);
  font-size: var(--sn-secondary);
}
.sn-assembly-missing {
  position: static;
  min-height: 230px;
}
.sn-assembly-strip {
  border-bottom: 0;
  border-top: 1px solid var(--sn-line);
  font-size: var(--sn-caption);
  color: var(--sn-muted);
}
.sn-pair-legend {
  flex-wrap: wrap;
  border-top: 1px solid var(--sn-line);
  padding: 6px 11px;
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-pair-legend strong {
  color: var(--sn-ink);
}
.sn-pair-legend button,
.sn-related button:not(.sn-table-link) {
  min-height: 24px;
  padding: 2px 6px;
  font-size: var(--sn-caption);
}
.sn-owner-a::before,
.sn-owner-b::before {
  content: "";
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 5px;
  border-radius: 50%;
  background: #e77428;
}
.sn-owner-b::before {
  background: #9463db;
}
.sn-extent-spec {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: baseline;
  gap: 0 8px;
  padding: 8px 13px;
  font-size: var(--sn-secondary);
}
.sn-extent-spec dt,
.sn-extent-spec dd {
  margin: 0;
  padding: 5px 0;
  overflow-wrap: anywhere;
}
.sn-extent-spec dt {
  color: var(--sn-muted);
}
.sn-extent-spec dd {
  text-align: right;
}
.sn-overview-aside {
  max-height: clamp(422px, calc(47vh + 112px), 775px);
  overflow: auto;
}
.sn-overview-aside .sn-pane-head {
  flex-wrap: wrap;
}
.sn-overview-aside .sn-pane-head > code {
  max-width: 100%;
}
.sn-overview-aside .sn-empty {
  padding-top: 8px;
}
.sn-related {
  padding: 8px 12px;
  border-block: 1px solid var(--sn-rule);
  font-size: var(--sn-secondary);
}
.sn-related header,
.sn-related li > div {
  justify-content: space-between;
}
.sn-related h4 {
  font-size: var(--sn-secondary);
}
.sn-related header small {
  margin-left: 3px;
}
.sn-relation-note {
  margin: 8px 12px 0;
  font-size: var(--sn-caption);
  color: var(--sn-muted);
}
.sn-related ul {
  list-style: none;
  padding: 0;
  margin: 4px 0 0;
}
.sn-related li {
  padding: 6px 0;
  border-top: 1px solid var(--sn-rule);
  min-width: 0;
}
.sn-related li > div {
  align-items: baseline;
  gap: 4px;
  flex-wrap: wrap;
}
.sn-related li > div > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.sn-related-role,
.sn-related small {
  display: inline-block;
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-related p {
  color: var(--sn-muted);
  font-size: var(--sn-caption);
  padding: 7px 0;
}
.sn-relations {
  margin-top: 12px;
}
.sn-relations .sn-ez-controls .sn-search {
  max-width: 360px;
}
.sn-relation-scroll {
  overflow: auto;
  max-height: 315px;
}
.sn-relation-scroll table {
  min-width: 695px;
}
.sn-relation-scroll small {
  display: block;
  color: var(--sn-muted);
}
.sn-relation-scroll details {
  max-width: 260px;
}
.sn-relation-scroll summary {
  white-space: nowrap;
}
.sn-relation-scroll details span {
  display: block;
  overflow-wrap: anywhere;
  font-size: var(--sn-caption);
}
.sn-relation-scroll .sn-table-link {
  white-space: normal;
}
@container sn-workbench (max-width:970px) {
  .sn-overview-grid {
    grid-template-columns: minmax(0, 1fr) 206px;
    gap: 8px;
  }
  .sn-assembly-tools select {
    max-width: 175px;
  }
}
@container sn-workbench (max-width:740px) {
  .sn-overview-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .sn-overview-aside {
    max-height: 360px;
  }
  .sn-assembly-stage {
    height: clamp(290px, 55cqw, 400px);
  }
}
@container sn-workbench (max-width:460px) {
  .sn-assembly-head {
    padding: 7px 8px;
  }
  .sn-assembly-tools {
    gap: 5px;
  }
  .sn-assembly-tools select {
    max-width: 150px;
  }
  .sn-assembly-strip {
    gap: 3px;
  }
  .sn-relations .sn-ez-controls select {
    max-width: 46%;
  }
}
`;var Yl=window.QwenPaw,de=Yl.host.React;function mb({points:i,onSelect:e}){let t=i.map(c=>c[3]),n=i.map(c=>c[4]),s=Math.min(...t),r=Math.max(...t),o=Math.min(...n),a=Math.max(...n),l=Math.min(660/Math.max(r-s,1),260/Math.max(a-o,1));return de.createElement("details",null,de.createElement("summary",null,"\u4E95\u4F4D\u5750\u6807\u56FE\uFF08",i.length," \u4E2A\u5BF9\u8C61\uFF09"),de.createElement("svg",{className:"sn-ez-wells",viewBox:"0 0 720 304","aria-label":"\u539F\u59CB\u5927\u5730\u5750\u6807\u5E73\u9762\u56FE"},de.createElement("text",{x:"10",y:"18"},"\u7EB5\u8F74 Y \xB7 \u6A2A\u8F74 X"),i.map(([c,u,d,h,f])=>de.createElement("g",{key:c+":"+u,role:"button",tabIndex:"0","aria-label":d+" "+c+":"+u,onClick:()=>e([c,u]),onKeyDown:x=>{(x.key==="Enter"||x.key===" ")&&(x.preventDefault(),e([c,u]))}},de.createElement("title",null,d," \xB7 X ",h," \xB7 Y ",f),de.createElement("circle",{cx:30+(h-s)*l,cy:284-(f-o)*l,r:"5",className:"sn-well-point"})))))}function Rp({files:i,onFiles:e,agentId:t,model:n,apply:s,page:r,onPageChange:o,onProjectChange:a,initialInfo:l,visible:c=!0,plotActions:u}){let[d,h]=de.useState("overview"),[f,x]=de.useState(l),[g,m]=de.useState(""),[p,w]=de.useState(""),[E,b]=de.useReducer(A=>A+1,0),[M,v]=de.useState(!1),[S,y]=de.useState(""),[T,R]=de.useState(""),[P,I]=de.useState(0),[N,V]=de.useState(null),[B,j]=de.useState(null),[G,te]=de.useState(null),[D,se]=de.useState(null),[re,fe]=de.useReducer(A=>A+1,0),[We,ce]=de.useState("project"),Ee=de.useRef(null),J=de.useRef(0),ne=de.useRef(0),q=de.useRef(null),oe=de.useRef(null),_e=de.useRef(!1),ge=de.useRef(a),Y=de.useRef(c);Y.current=c,ge.current=a;let z=r??d,Z=z==="overview",pe=A=>{h(A),o?.(A)},ue=de.useCallback(A=>{A?.join(":")!==q.current?.join(":")&&te(null),q.current=A,j(A),se(null),A||ce("project")},[]),ve=de.useCallback(async(A,_,U=!1)=>{if(!Yl.host.fetch)throw Error("\u8BF7\u5728 UGSci \u8F6F\u4EF6\u5185\u6253\u5F00 eZWalker \u5DE5\u533A");let F="/surface-network/ezwalker"+A+(A.includes("?")?"&":"?")+"agent_id="+encodeURIComponent(t),W=await Yl.host.fetch(F,_);if(!W.ok){let le=await W.json().catch(()=>({}));throw W.status===409&&!_?.signal?.aborted&&!_e.current&&(_e.current=!0,x(void 0),ue(null),te(null),V(null),b()),Error(W.status===409?"\u5DE5\u533A\u7248\u672C\u5DF2\u66F4\u65B0\uFF0C\u6B63\u5728\u8BFB\u53D6\u5F53\u524D\u5DE5\u533A\u3002\u8BF7\u6838\u5BF9\u6587\u4EF6\u540E\u518D\u5BFC\u5165\u3002":typeof le.detail=="string"?le.detail:"\u5DE5\u533A\u670D\u52A1\u9519\u8BEF "+W.status)}return U?W.arrayBuffer():W.json()},[t,ue]);de.useEffect(()=>()=>{J.current++},[t]);let Ae=l?.revision,ke=l!==void 0;de.useEffect(()=>{if(E===0&&l!==void 0){x(l);return}let A=!0,_=ne.current,U=new AbortController;return w(""),ve("",{signal:U.signal}).then(F=>{A&&_===ne.current&&(x(F),ge.current?.(F),_e.current=!1)}).catch(F=>{A&&_===ne.current&&w(F.message)}),()=>{A=!1,U.abort()}},[ve,E,Ae,ke]),de.useEffect(()=>{if(!f||Z||!c)return;let A=!0,_=new AbortController;V(null);let U=setTimeout(()=>ve("/objects?"+new URLSearchParams({q:S,kind:T,page:P,revision:f.revision}),{signal:_.signal}).then(F=>{A&&(V(F),q.current||ue(F.rows[0]?.slice(0,2)??null))}).catch(F=>{A&&m(F.message)}),S?120:0);return()=>{A=!1,_.abort(),clearTimeout(U)}},[f,S,T,P,Z,c,ve,ue]),de.useEffect(()=>{let A=!0,_=new AbortController;return te(null),B&&f&&ve("/object/"+B.join("/")+"?revision="+encodeURIComponent(f.revision),{signal:_.signal}).then(U=>{A&&te(U)}).catch(U=>{A&&m(U.message)}),()=>{A=!1,_.abort()}},[B,f,ve]);function Ce(A){if(!A.owner||!A.target)return;let _=[A.owner.tree,A.owner.node];q.current=_,j(_),se(A),pe("overview"),fe(),qe()}function qe(){requestAnimationFrame(()=>{let A=Ee.current?.closest(".sn-content");A&&(A.scrollTop=0)})}function Ve(){pe("overview"),fe(),qe()}function O(){ce("object"),requestAnimationFrame(()=>oe.current?.scrollIntoView({block:"start"}))}async function gt(){let A=++J.current;v(!0),m("");try{let _=new FormData;i.forEach(W=>_.append("files",W));let U=f?.revision?"?expected_revision="+encodeURIComponent(f.revision):"",F=await ve(U,{method:"POST",body:_});if(A!==J.current)return;if(F.projectOnly){m("WLP \u5F15\u7528 "+(F.references.join("\u3001")||"\uFF08\u65E0\u6A21\u578B\uFF09")+"\u3002\u8BF7\u9009\u62E9\u5BF9\u5E94 WLKX\u3002");return}ne.current++,x(F),ge.current?.(F),Y.current&&pe("overview"),y(""),R(""),I(0),ue(null),m("\u5DF2\u4FDD\u5B58\u5230\u672C\u673A\u5DE5\u533A"),e([])}catch(_){A===J.current&&m(_.message)}finally{A===J.current&&v(!1)}}let Je={info:f,item:G,selected:B,model:n,apply:s,onShowObject:()=>pe("objects"),onShowLocation:Ve,onShowAll:O,onPick:ue,onPair:Ce};return de.createElement("section",{className:"sn-ez","aria-label":"eZWalker \u5DE5\u533A",hidden:!c},de.createElement("style",null,Ip),de.createElement("header",{className:"sn-page-head"},de.createElement("div",null,de.createElement("div",{className:"sn-context"},de.createElement(Xe,{name:"folder"}),Z&&f?"\u5DE5\u7A0B\u56FE\u7EB8":"\u5DE5\u7A0B\u8D44\u6599"),de.createElement("h2",null,Z&&f?"\u5DE5\u533A\u603B\u56FE":"eZWalker \u5DE5\u533A")),de.createElement("div",{className:"sn-actions"},f&&de.createElement("button",{onClick:()=>pe(Z?"objects":"overview")},de.createElement(Xe,{name:Z?"table":"diagram"}),Z?"\u6253\u5F00\u5BF9\u8C61\u76EE\u5F55":"\u8FD4\u56DE\u5DE5\u533A\u603B\u56FE"),de.createElement("input",{type:"file",hidden:!0,multiple:!0,"aria-label":"eZWalker \u6587\u4EF6",ref:Ee,accept:".wlkx,.wlp,.db,.package",onChange:A=>{e(Array.from(A.target.files)),A.target.value=""}}),de.createElement("button",{disabled:M,onClick:()=>Ee.current.click()},de.createElement(Xe,{name:"folder"}),"\u9009\u62E9\u5DE5\u533A\u6587\u4EF6"),i.length>0&&de.createElement("button",{className:"sn-primary",disabled:M||f===void 0&&!i.every(A=>/\.wlp$/i.test(A.name)),onClick:gt},de.createElement(Xe,{name:"upload"}),M?"\u6B63\u5728\u8BFB\u53D6\u6A21\u578B\u2026":f?"\u66FF\u6362\u5F53\u524D\u5DE5\u533A":"\u5BFC\u5165\u5DE5\u533A"))),i.length>0&&de.createElement("div",{className:"sn-staged"},de.createElement("span",null,"\u5F85\u5BFC\u5165\u3000",i.map(A=>A.name).join("\u3001")),de.createElement("button",{disabled:M,onClick:()=>e([])},"\u53D6\u6D88\u9009\u62E9")),g&&de.createElement("p",{className:"sn-notice",role:"status"},g),p&&!f&&de.createElement("div",{className:"sn-staged",role:"alert"},de.createElement("span",null,p),Yl.host.fetch&&de.createElement("button",{disabled:M,onClick:b},"\u91CD\u65B0\u8BFB\u53D6\u5DE5\u533A")),f?de.createElement(de.Fragment,null,de.createElement("section",{className:"sn-project-strip","aria-label":"\u5DE5\u533A\u6982\u51B5"},de.createElement("div",{className:"sn-project-id"},de.createElement(Xe,{name:"folder"}),de.createElement("div",null,de.createElement("small",null,"\u5F53\u524D\u5DE5\u533A"),de.createElement("h3",null,f.name))),de.createElement("dl",null,[["\u5DE5\u7A0B\u5BF9\u8C61",f.objects],["\u5C5E\u6027\u5B57\u6BB5",f.fields],["\u53EF\u67E5\u5C40\u90E8\u9884\u89C8",f.geometryObjects]].map(([A,_])=>de.createElement("div",{key:A},de.createElement("dt",null,A),de.createElement("dd",null,_?.toLocaleString()??"\u2014"))))),de.createElement("div",{className:"sn-project-views",hidden:Z},f.views?.length>0&&de.createElement("span",null,"\u5DE5\u7A0B\u89C6\u70B9\u3000",f.views.join("\u3001")),f.wells?.length>0&&de.createElement(mb,{points:f.wells,onSelect:ue})),de.createElement("div",{className:"sn-overview-grid",hidden:!Z},de.createElement(Pp,{key:f.revision,active:c&&Z,api:ve,info:f,selected:B,selectedName:G?.attributes?.find(([A])=>A==="\u4F4D\u53F7")?.[1],pair:D,onPick:ue,onInspect:()=>pe("objects"),focusRequest:re,plotActions:u}),Z&&(B?de.createElement($h,{...Je,compact:!0}):de.createElement(xp,{info:f}))),de.createElement("div",{className:"sn-ez-columns",hidden:Z},de.createElement("section",{className:"sn-panel sn-object-list","aria-label":"\u5DE5\u7A0B\u5BF9\u8C61"},de.createElement("header",{className:"sn-pane-head"},de.createElement("h3",null,de.createElement(Xe,{name:"table"}),"\u5DE5\u7A0B\u5BF9\u8C61"),N&&de.createElement("small",null,N.count.toLocaleString()," \u9879")),de.createElement("div",{className:"sn-ez-controls"},de.createElement("label",{className:"sn-search"},de.createElement(Xe,{name:"search"}),de.createElement("input",{type:"search","aria-label":"\u67E5\u627E\u5DE5\u7A0B\u5BF9\u8C61",placeholder:"\u67E5\u4F4D\u53F7\u3001\u540D\u79F0\u6216\u5B89\u88C5\u5730\u70B9",value:S,onChange:A=>{ue(null),y(A.target.value),I(0)}})),de.createElement("select",{"aria-label":"\u5BF9\u8C61\u7C7B\u578B",value:T,onChange:A=>{ue(null),R(A.target.value),I(0)}},de.createElement("option",{value:""},"\u5168\u90E8\u7C7B\u578B"),(f.types||[]).filter(([A])=>A).map(([A,_])=>de.createElement("option",{key:A,value:A},A,"\uFF08",_,"\uFF09")))),de.createElement("div",{className:"sn-ez-scroll"},de.createElement("table",{"aria-label":"\u5DE5\u7A0B\u5BF9\u8C61\u76EE\u5F55"},de.createElement("thead",null,de.createElement("tr",null,de.createElement("th",{scope:"col"},"\u6E90\u4F4D\u53F7"),de.createElement("th",{scope:"col"},"\u540D\u79F0"),de.createElement("th",{scope:"col"},"\u7C7B\u578B"))),de.createElement("tbody",null,N?.rows.map(([A,_,U,F,W])=>de.createElement("tr",{key:A+":"+_,className:B?.[0]===A&&B?.[1]===_?"sel":"",onClick:()=>ue([A,_])},de.createElement("td",null,de.createElement("button",{className:"sn-table-link"},U||A+":"+_)),de.createElement("td",null,F),de.createElement("td",null,W))))),!N?.rows.length&&de.createElement("p",{className:"sn-empty",role:"status"},N?"\u6CA1\u6709\u5339\u914D\u7684\u5DE5\u7A0B\u5BF9\u8C61":"\u6B63\u5728\u8BFB\u53D6\u5BF9\u8C61\u76EE\u5F55\u2026")),de.createElement("div",{className:"sn-pager"},de.createElement("span",null,N?.count?"\u7B2C "+(P+1)+" / "+Math.ceil(N.count/50)+" \u9875":"\u2014"),de.createElement("div",{className:"sn-actions"},de.createElement("button",{disabled:!N||!P,onClick:()=>{ue(null),I(P-1)}},"\u4E0A\u4E00\u9875"),de.createElement("button",{disabled:!N||(P+1)*50>=N.count,onClick:()=>{ue(null),I(P+1)}},"\u4E0B\u4E00\u9875")))),!Z&&de.createElement($h,{...Je,compact:!1})),de.createElement(fp,{active:c,key:"relations-"+f.revision,api:ve,info:f,selected:B,onPick:A=>{ue(A),Z&&fe(),qe()},onPair:Ce,scope:We,setScope:ce,tableRef:oe})):de.createElement("section",{className:"sn-panel sn-ez-empty"},de.createElement(Xe,{name:"folder"}),de.createElement("h3",null,f===void 0&&!p?"\u6B63\u5728\u8BFB\u53D6\u672C\u673A\u5DE5\u533A\u2026":"\u5DE5\u533A\u6587\u4EF6"),de.createElement("p",null,"\u9009\u62E9 WLKX \u6A21\u578B\u53CA\u5BF9\u5E94\u7684 WLP \u5DE5\u7A0B\u6587\u4EF6\uFF0C\u4E5F\u53EF\u540C\u65F6\u9009\u62E9\u89E3\u5305\u540E\u7684 data.db \u4E0E model.package\u3002")))}var ze=window.QwenPaw.host.React;function ks(i){return Number.isFinite(i)?Number(i.toFixed(5)).toString():"\u2014"}function gb({model:i,c:e,selected:t,onPick:n}){let s=new Map(i.nodes.map(r=>[r.id,r.name]));return ze.createElement("div",{className:"sn-scroll"},ze.createElement("table",{className:"sn-pipe-table","aria-label":"\u7BA1\u6BB5\u660E\u7EC6"},ze.createElement("thead",null,ze.createElement("tr",null,["\u7BA1\u6BB5","\u53C2\u8003\u8D77\u70B9 \u2192 \u7EC8\u70B9","\u516C\u79F0\u76F4\u5F84","\u8D77\u70B9\u7EDD\u538B / MPa(a)","\u7EC8\u70B9\u7EDD\u538B / MPa(a)","\u6709\u7B26\u53F7\u6D41\u91CF / \u4E07\u6807\u65B9\xB7\u65E5\u207B\xB9"].map(r=>ze.createElement("th",{key:r,scope:"col"},r)))),ze.createElement("tbody",null,i.pipes.map(r=>ze.createElement("tr",{key:r.id,className:t===r.id?"sel":"",onClick:()=>n(r.id)},ze.createElement("td",null,ze.createElement("button",{className:"sn-table-link","aria-label":"\u5B9A\u4F4D\u7BA1\u6BB5 "+r.id},r.id)),ze.createElement("td",null,s.get(r.from)," \u2192 ",s.get(r.to)),ze.createElement("td",null,"DN ",r.dn),ze.createElement("td",null,e.pressureMPa[r.from]?.toFixed(2)??"\u2014"),ze.createElement("td",null,e.pressureMPa[r.to]?.toFixed(2)??"\u2014"),ze.createElement("td",null,e.flow10kSm3d[r.id]?.toFixed(1)??"\u2014"))))))}function xb({model:i,c:e,sensorTag:t,onSensor:n}){return ze.createElement("div",{className:"sn-scroll"},ze.createElement("table",{className:"sn-sensor-table","aria-label":"\u5DE5\u51B5\u6D4B\u70B9\u8BB0\u5F55"},ze.createElement("thead",null,ze.createElement("tr",null,["\u4F4D\u53F7","\u7ED1\u5B9A\u5BF9\u8C61","\u6D4B\u91CF\u91CF","\u5355\u4F4D","\u5B9E\u6D4B\u503C","\u6A21\u578B\u503C","\u504F\u5DEE","\u72B6\u6001","\u5B9E\u6D4B\u6765\u6E90"].map(s=>ze.createElement("th",{key:s,scope:"col"},s)))),ze.createElement("tbody",null,i.sensors.map(s=>{let r=Dr(i,e,s),o=$t[s.kind];return ze.createElement("tr",{key:s.tag,className:t===s.tag?"sel":"",onClick:()=>n(s)},ze.createElement("td",null,ze.createElement("button",{className:"sn-table-link","aria-label":"\u5B9A\u4F4D\u6D4B\u70B9 "+s.tag},s.tag)),ze.createElement("td",null,ze.createElement("code",null,s.target)),ze.createElement("td",null,o.name),ze.createElement("td",null,o.unit),ze.createElement("td",null,ks(r.measured?.value)),ze.createElement("td",null,ks(r.predicted)),ze.createElement("td",null,ks(r.delta)),ze.createElement("td",null,ze.createElement("span",{className:"sn-status","data-comparable":r.status==="\u53EF\u6BD4"},r.status)),ze.createElement("td",null,r.measured?.source??"\u2014"))}))))}function Lp({model:i,c:e,selected:t,onPick:n,sensorTag:s,onSensor:r,apply:o,download:a}){let[l,c]=ze.useState("sensors"),[u,d]=ze.useState(""),h=ze.useId(),f=ze.useRef(null),x=ze.useRef(0);ze.useEffect(()=>()=>{x.current++},[i]);async function g(w){let E=w.target.files[0];if(w.target.value="",!E)return;let b=++x.current;try{if(E.size>5*1024*1024)throw Error("\u6587\u4EF6\u8D85\u8FC7 5 MB");let M=await E.text();if(x.current!==b)return;o(nd(i,M,E.name)),d("\u5DF2\u5BFC\u5165 "+E.name+"\u3002\u5BFC\u51FA\u6A21\u578B\u53EF\u4FDD\u5B58\u672C\u6B21\u8BB0\u5F55\u3002")}catch(M){b===x.current&&d("\u5BFC\u5165\u5931\u8D25 \xB7 "+M.message)}}let m=[["sensors","\u6D4B\u70B9\u5BF9\u6BD4",i.sensors?.length??0],["pipes","\u7BA1\u6BB5\u660E\u7EC6",i.pipes.length]];function p(w,E){let b={ArrowRight:1-E,ArrowLeft:1-E,Home:0,End:1}[w.key];b!==void 0&&(w.preventDefault(),c(m[b][0]),w.currentTarget.parentElement.querySelectorAll('[role="tab"]')[b].focus())}return ze.createElement("section",{className:"sn-panel sn-dock","aria-label":"\u5DE5\u51B5\u6570\u636E\u8868"},ze.createElement("header",{className:"sn-dock-head"},ze.createElement("div",{className:"sn-data-tabs",role:"tablist","aria-label":"\u6570\u636E\u8868"},m.map(([w,E,b],M)=>ze.createElement("button",{key:w,id:h+w,role:"tab","aria-label":E,"aria-selected":l===w,"aria-controls":h+w+"-panel",tabIndex:l===w?0:-1,onClick:()=>c(w),onKeyDown:v=>p(v,M)},E,ze.createElement("span",null,b)))),ze.createElement("div",{className:"sn-actions",hidden:l!=="sensors"},ze.createElement("button",{onClick:()=>a("\u6D4B\u70B9\u6A21\u677F.csv",mc(i),"text/csv;charset=utf-8")},"\u6D4B\u70B9\u6A21\u677F"),ze.createElement("button",{onClick:()=>f.current.click()},ze.createElement(Xe,{name:"upload"}),"\u5BFC\u5165\u5B9E\u6D4B CSV"),ze.createElement("input",{type:"file",hidden:!0,"aria-label":"\u5B9E\u6D4B CSV \u6587\u4EF6",accept:".csv",ref:f,onChange:g}),ze.createElement("button",{disabled:!i.sensors?.length,onClick:()=>a("\u6D4B\u70B9\u5BF9\u6BD4.csv",mc(i,!0),"text/csv;charset=utf-8")},ze.createElement(Xe,{name:"download"}),"\u5BFC\u51FA\u5BF9\u6BD4"))),ze.createElement("div",{role:"tabpanel",id:h+"sensors-panel","aria-labelledby":h+"sensors",hidden:l!=="sensors"},ze.createElement("section",{className:"sn-measurements","aria-label":"\u6D4B\u70B9\u5BF9\u6BD4"},ze.createElement("div",{className:"sn-meas-time"},ze.createElement("span",null,ze.createElement(Xe,{name:"time"}),e.name," ",ze.createElement("time",{dateTime:e.time??void 0},e.time?.replace("T"," ")??"\u5DE5\u51B5\u672A\u8BBE\u7F6E\u65F6\u95F4")),ze.createElement("span",null,"\u504F\u5DEE = \u6A21\u578B\u503C \u2212 \u5B9E\u6D4B\u503C")),u&&ze.createElement("p",{className:"sn-notice",role:"status"},u),i.sensors?.length?ze.createElement(xb,{model:i,c:e,sensorTag:s,onSensor:r}):ze.createElement("p",{className:"sn-empty"},"\u672C\u56FE\u5C1A\u672A\u767B\u8BB0\u6D4B\u70B9\u3002\u53EF\u7528\u6D4B\u70B9\u6A21\u677F\u586B\u5199\u4F4D\u53F7\u4E0E\u7ED1\u5B9A\u5BF9\u8C61\u3002"))),ze.createElement("div",{role:"tabpanel",id:h+"pipes-panel","aria-labelledby":h+"pipes",hidden:l!=="pipes"},ze.createElement("div",{className:"sn-meas-time"},ze.createElement("span",null,ze.createElement(Xe,{name:"time"}),e.name),ze.createElement("span",null,"\u6B63\u6D41\u91CF\u6CBF\u53C2\u8003\u8D77\u70B9\u81F3\u7EC8\u70B9")),ze.createElement(gb,{model:i,c:e,selected:t,onPick:n})))}var su={"production-wellhead":{name:"\u751F\u4EA7\u4E95\u53E3",detail:"\u91C7\u6C14\u6811\u8F6E\u5ED3\uFF1B\u5411\u4E0A\u7BAD\u5934\u8868\u793A\u751F\u4EA7\u3002",category:"\u4E95\u53E3\u4E0E\u8FB9\u754C",logical:!1,shapes:[["rect",{x:"24",y:"18",width:"12",height:"28",rx:"2",fill:"var(--sn-kit-soft)"}],["path",{d:"M20 18H40M20 46H40M30 18V10M23 10H37M24 32H6M12 27V37M30 46V58M20 52H40"}],["path",{d:"M50 44V18M44 24L50 18L56 24",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.1,1.1,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[0,0,-0],role:"well",diagram:[30,58],direction:[0,-1,-0]}]},"injection-wellhead":{name:"\u6CE8\u5165\u4E95\u53E3",detail:"\u91C7\u6C14\u6811\u8F6E\u5ED3\uFF1B\u5411\u4E0B\u7BAD\u5934\u8868\u793A\u6CE8\u5165\u3002",category:"\u4E95\u53E3\u4E0E\u8FB9\u754C",logical:!1,shapes:[["rect",{x:"24",y:"18",width:"12",height:"28",rx:"2",fill:"var(--sn-kit-soft)"}],["path",{d:"M20 18H40M20 46H40M30 18V10M23 10H37M24 32H6M12 27V37M30 46V58M20 52H40"}],["path",{d:"M50 18V44M44 38L50 44L56 38",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.1,1.1,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[0,0,-0],role:"well",diagram:[30,58],direction:[0,-1,-0]}]},"bidirectional-wellhead":{name:"\u53CC\u5411\u4E95\u53E3",detail:"\u91C7\u6C14\u6811\u8F6E\u5ED3\uFF1B\u4E0A\u4E0B\u7BAD\u5934\u8868\u793A\u53CC\u5411\u6CE8\u91C7\u3002",category:"\u4E95\u53E3\u4E0E\u8FB9\u754C",logical:!1,shapes:[["rect",{x:"24",y:"18",width:"12",height:"28",rx:"2",fill:"var(--sn-kit-soft)"}],["path",{d:"M20 18H40M20 46H40M30 18V10M23 10H37M24 32H6M12 27V37M30 46V58M20 52H40"}],["path",{d:"M46 44V18M42 22L46 18L50 22M56 18V44M52 40L56 44L60 40",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.1,1.1,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[0,0,-0],role:"well",diagram:[30,58],direction:[0,-1,-0]}]},"gas-source":{name:"\u6C14\u6E90",detail:"\u6E90\u8282\u70B9\u5185\u5411\u5916\u7BAD\u5934\uFF1B\u4E0E\u6C47\u70B9\u65B9\u5411\u6210\u5BF9\u3002",category:"\u4E95\u53E3\u4E0E\u8FB9\u754C",logical:!0,shapes:[["circle",{cx:"27",cy:"32",r:"18",fill:"var(--sn-kit-soft)"}],["path",{d:"M20 32H58M51 25L58 32L51 39",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[1.2,1,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},sink:{name:"\u6C47\u70B9",detail:"\u6C47\u8282\u70B9\u5916\u5411\u5185\u7BAD\u5934\uFF1B\u4E0E\u6C14\u6E90\u65B9\u5411\u6210\u5BF9\u3002",category:"\u4E95\u53E3\u4E0E\u8FB9\u754C",logical:!0,shapes:[["circle",{cx:"37",cy:"32",r:"18",fill:"var(--sn-kit-soft)"}],["path",{d:"M6 32H44M37 25L44 32L37 39",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,1,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]}]},pipeline:{name:"\u7BA1\u9053",detail:"\u53CC\u7EBF\u7BA1\u8EAB\u4E0E\u4E24\u9053\u63A5\u7B8D\u3002",category:"\u8FDE\u63A5\u4E0E\u5206\u914D",logical:!1,shapes:[["path",{d:"M6 24H58M6 40H58"}],["rect",{x:"14",y:"20",width:"7",height:"24",rx:"1",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["rect",{x:"43",y:"20",width:"7",height:"24",rx:"1",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M6 24V40M58 24V40"}]],ports:[{position:[-1.2,.78,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[1.2,.78,-0],role:"bidirectional",diagram:[58,32],direction:[1,0,-0]}]},junction:{name:"\u63A5\u5934",detail:"\u4E09\u901A\u8FDE\u63A5\u548C\u5B9E\u5FC3\u4E2D\u5FC3\u8282\u70B9\u3002",category:"\u8FDE\u63A5\u4E0E\u5206\u914D",logical:!1,shapes:[["path",{d:"M6 32H58M32 32V58"}],["circle",{cx:"32",cy:"32",r:"6",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.1,.88,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[1.1,.88,-0],role:"bidirectional",diagram:[58,32],direction:[1,0,-0]},{position:[0,.88,.66],role:"bidirectional",diagram:[32,58],direction:[0,0,1]}]},splitter:{name:"\u5206\u914D\u5668",detail:"\u5355\u8DEF\u6D41\u5165\u3001\u4E0A\u4E0B\u4E24\u8DEF\u6D41\u51FA\uFF1B\u5411\u5916\u7BAD\u5934\u3002",category:"\u8FDE\u63A5\u4E0E\u5206\u914D",logical:!1,shapes:[["path",{d:"M6 32H24M24 18V46M24 18H58M24 46H58"}],["circle",{cx:"24",cy:"32",r:"4",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M42 12L48 18L42 24M42 40L48 46L42 52",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[1.2,.98,.49],role:"outlet",diagram:[58,18],direction:[1,0,-0]},{position:[1.2,.98,-.49],role:"outlet",diagram:[58,46],direction:[1,0,-0]},{position:[-1.2,.98,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]}]},"network-inlet":{name:"\u7BA1\u7F51\u5165\u53E3",detail:"\u7BAD\u5934\u8DE8\u8D8A\u8FB9\u754C\u6846\u8FDB\u5165\u7BA1\u7F51\u3002",category:"\u4E95\u53E3\u4E0E\u8FB9\u754C",logical:!0,shapes:[["path",{d:"M42 12H22V52H42"}],["path",{d:"M6 32H58M41 25L48 32L41 39",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[1.2,.91,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},"network-outlet":{name:"\u7BA1\u7F51\u51FA\u53E3",detail:"\u7BAD\u5934\u8DE8\u8D8A\u8FB9\u754C\u6846\u79BB\u5F00\u7BA1\u7F51\u3002",category:"\u4E95\u53E3\u4E0E\u8FB9\u754C",logical:!0,shapes:[["path",{d:"M22 12H42V52H22"}],["path",{d:"M6 32H58M51 25L58 32L51 39",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,.91,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]}]},pump:{name:"\u6CF5",detail:"\u5706\u5F62\u6CF5\u4F53\u3001\u53F6\u8F6E\u548C\u652F\u5EA7\uFF1B\u5207\u5411\u51FA\u53E3\u4F7F\u5176\u533A\u522B\u4E8E\u538B\u7F29\u673A\u3002",category:"\u52A8\u529B\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 31H15M30 16H47V24H58"}],["circle",{cx:"30",cy:"31",r:"15",fill:"var(--sn-kit-soft)"}],["path",{d:"M26 24L38 31L26 38Z",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M23 45L19 53H42L38 45"}]],ports:[{position:[-1.18,.8,-0],role:"inlet",diagram:[6,31],direction:[-1,0,-0]},{position:[1.18,1.38,-0],role:"outlet",diagram:[58,24],direction:[1,0,-0]}]},"jet-pump":{name:"\u5C04\u6D41\u6CF5",detail:"\u55B7\u5634\u3001\u6536\u7F29\u5589\u9053\u3001\u6269\u6563\u6BB5\u4E0E\u4E0A\u65B9\u5438\u5165\u652F\u8DEF\u5171\u540C\u6784\u6210\u3002",category:"\u52A8\u529B\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 23H20L30 29H40L50 23H58M6 41H20L30 35H40L50 41H58"}],["path",{d:"M6 32H24L19 28M24 32L19 36",stroke:"var(--sn-kit-accent)"}],["path",{d:"M35 6V24M31 20L35 24L39 20",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.91,-0],role:"motive-inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[-.35,1.58,-0],role:"suction-inlet",diagram:[35,6],direction:[0,1,-0]},{position:[1.18,.91,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},compressor:{name:"\u538B\u7F29\u673A",detail:"\u6536\u7F29\u9525\u5F62\u58F3\u4F53\u914D\u84DD\u8272\u8F74\u5411\u53F6\u8F6E\uFF0C\u4F53\u73B0\u589E\u538B\u8BBE\u5907\u3002",category:"\u52A8\u529B\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 32H17M47 32H58M23 47V54H42V42"}],["path",{d:"M17 16L47 24V40L17 48Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M26 25L38 32L26 39Z",stroke:"var(--sn-kit-accent)",fill:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,.88,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.2,1.49,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},"gathering-center":{name:"\u96C6\u8F93\u4E2D\u5FC3",detail:"\u4E24\u4E2A\u652F\u8DEF\u6C47\u5165\u6709\u5916\u6846\u7684\u7AD9\u573A\u8282\u70B9\uFF0C\u518D\u7EDF\u4E00\u8F93\u51FA\u3002",category:"\u8FDE\u63A5\u4E0E\u5206\u914D",logical:!1,shapes:[["path",{d:"M6 18h16M6 46h16M43 32h15"}],["rect",{x:"22",y:"10",width:"21",height:"44",rx:"5",fill:"var(--sn-kit-soft)"}],["path",{d:"M22 18h10v28H22m10-14h11",stroke:"var(--sn-kit-accent)"}],["path",{d:"m49 27 5 5-5 5",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,1.03,.49],role:"inlet",diagram:[6,18],direction:[-1,0,-0]},{position:[-1.2,1.03,-.49],role:"inlet",diagram:[6,46],direction:[-1,0,-0]},{position:[1.2,1.03,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},"heat-exchanger":{name:"\u6362\u70ED\u5668",detail:"\u5706\u5F62\u6362\u70ED\u5355\u5143\u4E2D\u7684\u6298\u8FD4\u901A\u9053\uFF0C\u4E0E\u4E24\u7EC4\u8FDE\u63A5\u7AEF\u5F62\u6210\u8BC6\u522B\u7279\u5F81\u3002",category:"\u70ED\u529B\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 32H12M52 32H58M32 6V12M32 52V58"}],["circle",{cx:"32",cy:"32",r:"20",fill:"var(--sn-kit-soft)"}],["path",{d:"M18 26H25V38H32V26H39V38H46",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,.99,-0],role:"fluid-1-inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.2,.99,-0],role:"fluid-1-outlet",diagram:[58,32],direction:[1,0,-0]},{position:[-.46,1.62,-0],role:"fluid-2-inlet",diagram:[32,6],direction:[0,1,-0]},{position:[.46,.99,.68],role:"fluid-2-outlet",diagram:[32,58],direction:[0,0,1]}]},"two-phase-separator":{name:"\u4E24\u76F8\u5206\u79BB\u5668",detail:"\u5367\u5F0F\u5BB9\u5668\u4E2D\u8BBE\u7F6E\u4E00\u9053\u76F8\u754C\u9762\uFF0C\u914D\u7F6E\u4E24\u4E2A\u5206\u79BB\u51FA\u53E3\u3002",category:"\u5206\u79BB\u5904\u7406",logical:!1,shapes:[["path",{d:"M6 31H14M39 19V10H58M39 45V54H58"}],["rect",{x:"14",y:"19",width:"36",height:"26",rx:"10",fill:"var(--sn-kit-soft)"}],["path",{d:"M17 33H47",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,1.03,-0],role:"inlet",diagram:[6,31],direction:[-1,0,-0]},{position:[1.2,1.7,-0],role:"gas-outlet",diagram:[58,10],direction:[1,0,-0]},{position:[1.2,.45,-0],role:"liquid-outlet",diagram:[58,54],direction:[1,0,-0]}]},"three-phase-separator":{name:"\u4E09\u76F8\u5206\u79BB\u5668",detail:"\u540C\u7CFB\u5217\u5367\u5F0F\u5BB9\u5668\u8BBE\u7F6E\u4E24\u9053\u76F8\u754C\u9762\uFF0C\u5E76\u589E\u52A0\u7B2C\u4E09\u4E2A\u5206\u79BB\u51FA\u53E3\u3002",category:"\u5206\u79BB\u5904\u7406",logical:!1,shapes:[["path",{d:"M6 31H14M39 19V10H58M25 45V54H6M42 45V54H58"}],["rect",{x:"14",y:"19",width:"36",height:"26",rx:"10",fill:"var(--sn-kit-soft)"}],["path",{d:"M18 28H46M17 36H47",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,1.03,-0],role:"inlet",diagram:[6,31],direction:[-1,0,-0]},{position:[1.2,1.7,-0],role:"gas-outlet",diagram:[58,10],direction:[1,0,-0]},{position:[1.2,.45,-0],role:"liquid-outlet",diagram:[58,54],direction:[1,0,-0]},{position:[-1.2,.42,-0],role:"liquid-outlet-2",diagram:[6,54],direction:[-1,0,-0]}]},"component-separator":{name:"\u7EC4\u5206\u5206\u79BB\u5668",detail:"\u7ACB\u5F0F\u5854\u4F53\u4E0E\u5C42\u7EA7\u5854\u76D8\uFF0C\u533A\u522B\u4E8E\u5367\u5F0F\u4E24\u76F8\u3001\u4E09\u76F8\u5206\u79BB\u5668\u3002",category:"\u5206\u79BB\u5904\u7406",logical:!0,shapes:[["path",{d:"M6 32H22M42 20H58M42 43H58M25 53V58M39 53V58"}],["rect",{x:"22",y:"10",width:"20",height:"43",rx:"8",fill:"var(--sn-kit-soft)"}],["path",{d:"M22 22H36M28 32H42M22 42H36",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,1.1,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.12,1.7,-0],role:"component-outlet-1",diagram:[58,20],direction:[1,0,-0]},{position:[1.12,.69,-0],role:"component-outlet-2",diagram:[58,43],direction:[1,0,-0]}]},"component-splitter":{name:"\u7EC4\u5206\u5206\u6D41\u5668",detail:"\u5206\u5C94\u652F\u8DEF\u914D\u5706\u5F62\u4E0E\u65B9\u5F62\u7EC4\u5206\u6807\u8BB0\uFF0C\u4EE5\u5F62\u72B6\u533A\u522B\u666E\u901A\u5206\u914D\u5668\u3002",category:"\u5206\u79BB\u5904\u7406",logical:!0,shapes:[["path",{d:"M6 32H27m0 0 16-15h15M27 32l16 15h15"}],["circle",{cx:"27",cy:"32",r:"5",fill:"var(--sn-kit-soft)"}],["circle",{cx:"46",cy:"17",r:"5",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M41 42h10v10H41Z",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.15,.39,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.15,.39,.38],role:"outlet",diagram:[58,17],direction:[1,0,-0]},{position:[1.15,.39,-.38],role:"outlet",diagram:[58,47],direction:[1,0,-0]}]},"pressure-gauge":{name:"\u538B\u529B\u673A",detail:"\u4FDD\u7559\u539F\u4EA7\u54C1\u540D\u79F0\uFF0C\u6309\u622A\u56FE\u4E2D\u7684\u5706\u5F62\u8868\u76D8\u548C\u6307\u9488\u8BBE\u8BA1\uFF1B\u5982\u5B9E\u9645\u6A21\u578B\u4E3A\u538B\u529B\u8BA1\uFF0C\u53EF\u4EC5\u8C03\u6574\u663E\u793A\u540D\u3002",category:"\u63A7\u5236\u4E0E\u6D4B\u91CF",logical:!1,shapes:[["path",{d:"M32 49v9"}],["circle",{cx:"32",cy:"28",r:"21",fill:"var(--sn-kit-soft)"}],["path",{d:"M19 28h3m2-12 2 3m12-3-2 3m9 9h-3"}],["path",{d:"m32 28 10-10",stroke:"var(--sn-kit-accent)"}],["circle",{cx:"32",cy:"28",r:"3",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M23 40h18"}]],ports:[{position:[0,.08,-0],role:"sense",diagram:[32,58],direction:[0,-1,-0]}]},valve:{name:"\u9600\u95E8",detail:"\u5BF9\u7F6E\u9600\u74E3\u4E0E\u9600\u6746\u6784\u6210\u6E05\u6670\u7684\u9600\u95E8\u8F6E\u5ED3\u3002",category:"\u63A7\u5236\u4E0E\u6D4B\u91CF",logical:!1,shapes:[["path",{d:"M6 36h10m32 0h10M16 24l16 12-16 12V24Zm32 0L32 36l16 12V24Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 36V16m-9 0h18",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.05,.8,-0],role:"inlet",diagram:[6,36],direction:[-1,0,-0]},{position:[1.05,.8,-0],role:"outlet",diagram:[58,36],direction:[1,0,-0]}]},"pressure-regulator":{name:"\u538B\u529B\u8C03\u8282\u5668",detail:"\u9600\u4F53\u4E0A\u65B9\u52A0\u5165\u819C\u7247\u548C\u5F39\u7C27\uFF0C\u533A\u5206\u4E00\u822C\u9600\u95E8\u548C\u538B\u529B\u8868\u3002",category:"\u63A7\u5236\u4E0E\u6D4B\u91CF",logical:!1,shapes:[["path",{d:"M6 42h10m32 0h10M16 32l16 10-16 10V32Zm32 0L32 42l16 10V32Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 41V27m-11 0c0-7 22-7 22 0H21Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 22v-3l-5-3 10-4-5-3V6",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.05,.8,-0],role:"inlet",diagram:[6,42],direction:[-1,0,-0]},{position:[1.05,.8,-0],role:"outlet",diagram:[58,42],direction:[1,0,-0]}]},"gas-lift-valve":{name:"\u6C14\u4E3E\u9600",detail:"\u7AD6\u76F4\u7BA1\u67F1\u5185\u7684\u9600\u82AF\u4E0E\u4FA7\u5411\u6CE8\u6C14\u7BAD\u5934\uFF0C\u533A\u522B\u666E\u901A\u6C34\u5E73\u9600\u95E8\u3002",category:"\u63A7\u5236\u4E0E\u6D4B\u91CF",logical:!1,shapes:[["path",{d:"M25 6v13m14-13v13M25 47v11m14-11v11"}],["rect",{x:"22",y:"19",width:"20",height:"28",rx:"5",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 22v8m-6 7 6-7 6 7m-12 4h12"}],["path",{d:"M6 32h17m-5-5 5 5-5 5",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-.95,.93,-0],role:"gas-inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[0,1.88,-0],role:"tubing",diagram:[32,6],direction:[0,1,-0]},{position:[0,.05,-0],role:"tubing",diagram:[32,58],direction:[0,-1,-0]}]},"input-switch":{name:"\u8F93\u5165\u5207\u6362\u5668",detail:"\u4E24\u4E2A\u5019\u9009\u8F93\u5165\u8FDE\u63A5\u4E00\u4E2A\u8F93\u51FA\uFF0C\u84DD\u8272\u52A8\u89E6\u81C2\u8868\u793A\u5F53\u524D\u9009\u4E2D\u7684\u8F93\u5165\u3002",category:"\u63A7\u5236\u4E0E\u6D4B\u91CF",logical:!0,shapes:[["path",{d:"M6 18h13m-13 28h13m26-14h13"}],["circle",{cx:"22",cy:"18",r:"3",fill:"var(--sn-kit-soft)"}],["circle",{cx:"22",cy:"46",r:"3",fill:"var(--sn-kit-soft)"}],["circle",{cx:"42",cy:"32",r:"3",fill:"var(--sn-kit-soft)"}],["path",{d:"m26 20 13 10",stroke:"var(--sn-kit-accent)",strokeWidth:"3.8"}],["path",{d:"M32 9H12v46h20",stroke:"__INK__",opacity:".45"}]],ports:[{position:[-1.15,.39,.38],role:"inlet",diagram:[6,18],direction:[-1,0,-0]},{position:[-1.15,.39,-.38],role:"inlet",diagram:[6,46],direction:[-1,0,-0]},{position:[1.15,.39,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},"output-switch":{name:"\u8F93\u51FA\u5207\u6362\u5668",detail:"\u4E00\u4E2A\u8F93\u5165\u8FDE\u63A5\u4E24\u4E2A\u5019\u9009\u8F93\u51FA\uFF0C\u84DD\u8272\u52A8\u89E6\u81C2\u8868\u793A\u5F53\u524D\u9009\u4E2D\u7684\u652F\u8DEF\u3002",category:"\u63A7\u5236\u4E0E\u6D4B\u91CF",logical:!0,shapes:[["path",{d:"M6 32h13m26-14h13M45 46h13"}],["circle",{cx:"22",cy:"32",r:"3",fill:"var(--sn-kit-soft)"}],["circle",{cx:"42",cy:"18",r:"3",fill:"var(--sn-kit-soft)"}],["circle",{cx:"42",cy:"46",r:"3",fill:"var(--sn-kit-soft)"}],["path",{d:"m25 30 13-10",stroke:"var(--sn-kit-accent)",strokeWidth:"3.8"}],["path",{d:"M32 9h20v46H32",stroke:"__INK__",opacity:".45"}]],ports:[{position:[-1.15,.39,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.15,.39,.38],role:"outlet",diagram:[58,18],direction:[1,0,-0]},{position:[1.15,.39,-.38],role:"outlet",diagram:[58,46],direction:[1,0,-0]}]},"check-valve":{name:"\u6B62\u56DE\u9600",detail:"\u5355\u5411\u9600\u74E3\u4E0E\u6B62\u6321\uFF0C\u548C\u53CC\u5411\u4E00\u822C\u9600\u95E8\u5F62\u6210\u7ED3\u6784\u5DEE\u5F02\u3002",category:"\u6269\u5C55\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 32h12m30 0h10"}],["path",{d:"M18 19l21 13-21 13V19Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M43 18v28",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.05,.8,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.05,.8,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},filter:{name:"\u8FC7\u6EE4\u5668",detail:"\u76F4\u901A\u58F3\u4F53\u5185\u4EE5\u4E09\u6761\u659C\u5411\u7B5B\u7EBF\u8868\u793A\u8FC7\u6EE4\u4ECB\u8D28\u3002",category:"\u6269\u5C55\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 32H14M50 32H58"}],["rect",{x:"14",y:"18",width:"36",height:"28",rx:"4",fill:"var(--sn-kit-soft)"}],["path",{d:"M21 34L33 22M23 42L41 24M32 42L43 31",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.1,.97,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.1,.97,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},"air-cooler":{name:"\u7A7A\u51B7\u5668",detail:"\u77E9\u5F62\u6362\u70ED\u7BB1\u3001\u4E0A\u65B9\u6563\u70ED\u7247\u548C\u4E0B\u65B9\u98CE\u6247\u7EC4\u5408\u3002",category:"\u6269\u5C55\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 32H14M50 32H58M21 52V58M43 52V58"}],["rect",{x:"14",y:"12",width:"36",height:"40",rx:"4",fill:"var(--sn-kit-soft)"}],["path",{d:"M21 20H43M21 25H43",stroke:"var(--sn-kit-accent)"}],["circle",{cx:"32",cy:"39",r:"9"}],["path",{d:"M32 39V31M32 39L39 43M32 39L25 43",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.18,1.05,-0],role:"process-inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.18,1.05,-0],role:"process-outlet",diagram:[58,32],direction:[1,0,-0]}]},flowmeter:{name:"\u6D41\u91CF\u8BA1",detail:"\u7BA1\u7EBF\u4E0A\u6D41\u91CF\u6D4B\u91CF\u73AF\u4E0E\u901A\u6D41\u7BAD\u5934\u3002",category:"\u6269\u5C55\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 32H13M51 32H58"}],["circle",{cx:"32",cy:"32",r:"19",fill:"var(--sn-kit-soft)"}],["path",{d:"M20 32H44M38 26L44 32L38 38",stroke:"var(--sn-kit-accent)"}],["path",{d:"M25 16L27 20M39 16L37 20"}]],ports:[{position:[-1.05,.67,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.05,.67,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},"storage-tank":{name:"\u50A8\u7F50",detail:"\u7ACB\u5F0F\u5C01\u95ED\u50A8\u7F50\u4E0E\u53EF\u89C1\u6DB2\u4F4D\u7EBF\uFF0C\u7528\u4E8E\u6269\u5C55\u8BBE\u5907\u5E93\u3002",category:"\u6269\u5C55\u8BBE\u5907",logical:!1,shapes:[["path",{d:"M6 32h10m32 12h10"}],["path",{d:"M16 15c0-8 32-8 32 0v35c0 8-32 8-32 0V15Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M16 15c0 8 32 8 32 0m-32 24h32",stroke:"var(--sn-kit-accent)"}],["path",{d:"M22 56v2m20-2v2"}]],ports:[{position:[-1.16,.91,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.16,.44,-0],role:"outlet",diagram:[58,44],direction:[1,0,-0]}]}};var ru={manifold:{name:"\u6C47\u7BA1\u9600\u7EC4",detail:"\u4E09\u6761\u5E26\u9600\u95E8\u7684\u4E95\u652F\u7EBF\u6C47\u5165\u540C\u4E00\u6839\u6C47\u7BA1\uFF0C\u518D\u7ECF\u4E00\u4E2A\u603B\u51FA\u53E3\u8F93\u51FA\u3002",category:"\u4E95\u573A\u4E0E\u7AD9\u573A",logical:!1,shapes:[["rect",{x:"40",y:"8",width:"7",height:"48",rx:"2",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M6 14h10m12 0h12M6 32h10m12 0h12M6 50h10m12 0h12M47 32h11"}],["path",{d:"M16 9l12 10V9L16 19V9Zm0 18 12 10V27L16 37V27Zm0 18 12 10V45L16 55V45Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M22 9V5m-4 0h8M22 27v-5m-4 0h8M22 45v-5m-4 0h8",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-.7,.93,.94],role:"well-inlet",diagram:[6,14],direction:[0,0,1]},{position:[0,.93,.94],role:"well-inlet",diagram:[6,32],direction:[0,0,1]},{position:[.7,.93,.94],role:"well-inlet",diagram:[6,50],direction:[0,0,1]},{position:[1.28,.93,-.42],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},elbow:{name:"\u5F2F\u5934",detail:"\u8FDE\u7EED\u5F27\u5F62\u7BA1\u6BB5\u5C06\u901A\u6D41\u65B9\u5411\u8F6C\u8FC7\u4E5D\u5341\u5EA6\uFF0C\u4FDD\u7559\u4E24\u4E2A\u6B63\u4EA4\u63A5\u53E3\u3002",category:"\u7BA1\u7EBF\u4E0E\u8FDE\u63A5",logical:!1,shapes:[["path",{d:"M6 43h20c12 0 17-6 17-17V6h12v20c0 20-10 29-29 29H6V43Z",fill:"var(--sn-kit-soft)"}],["rect",{x:"10",y:"40",width:"6",height:"18",rx:"1",stroke:"var(--sn-kit-accent)",fill:"var(--sn-kit-soft)"}],["rect",{x:"40",y:"10",width:"18",height:"6",rx:"1",stroke:"var(--sn-kit-accent)",fill:"var(--sn-kit-soft)"}]],ports:[{position:[-1,.71,.5],role:"bidirectional",diagram:[6,49],direction:[-1,0,-0]},{position:[.5,.71,-1],role:"bidirectional",diagram:[49,6],direction:[0,0,-1]}]},cross:{name:"\u56DB\u901A",detail:"\u4E24\u7EC4\u76F8\u4EA4\u7684\u7BA1\u9053\u5728\u4E2D\u592E\u8FDE\u63A5\u8154\u8FDE\u901A\uFF0C\u5177\u5907\u56DB\u4E2A\u6B63\u4EA4\u63A5\u53E3\u3002",category:"\u7BA1\u7EBF\u4E0E\u8FDE\u63A5",logical:!1,shapes:[["path",{d:"M6 26h20V6h12v20h20v12H38v20H26V38H6V26Z",fill:"var(--sn-kit-soft)"}],["circle",{cx:"32",cy:"32",r:"8",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M10 23v18m44-18v18M23 10h18M23 54h18",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.08,.86,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[1.08,.86,-0],role:"bidirectional",diagram:[58,32],direction:[1,0,-0]},{position:[0,.86,-1.08],role:"bidirectional",diagram:[32,6],direction:[0,0,-1]},{position:[0,.86,1.08],role:"bidirectional",diagram:[32,58],direction:[0,0,1]}]},reducer:{name:"\u5F02\u5F84\u7BA1",detail:"\u540C\u8F74\u9525\u5F62\u8FC7\u6E21\u8FDE\u63A5\u5927\u3001\u5C0F\u4E24\u79CD\u7BA1\u5F84\uFF0C\u4E24\u7AEF\u63A5\u53E3\u4FDD\u6301\u540C\u4E00\u4E2D\u5FC3\u7EBF\u3002",category:"\u7BA1\u7EBF\u4E0E\u8FDE\u63A5",logical:!1,shapes:[["path",{d:"M6 18h14l24 8h14v12H44l-24 8H6V18Z",fill:"var(--sn-kit-soft)"}],["rect",{x:"12",y:"15",width:"6",height:"34",rx:"1",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["rect",{x:"48",y:"23",width:"6",height:"18",rx:"1",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.76,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[1.12,.76,-0],role:"bidirectional",diagram:[58,32],direction:[1,0,-0]}]},flange:{name:"\u6CD5\u5170\u8FDE\u63A5",detail:"\u4E00\u5BF9\u76F8\u5411\u6CD5\u5170\u5939\u6301\u5BC6\u5C01\u57AB\u7247\uFF0C\u7531\u4E0A\u4E0B\u87BA\u6813\u8FDE\u63A5\u3002",category:"\u7BA1\u7EBF\u4E0E\u8FDE\u63A5",logical:!1,shapes:[["path",{d:"M6 25h16v14H6V25Zm36 0h16v14H42V25Z",fill:"var(--sn-kit-soft)"}],["rect",{x:"22",y:"14",width:"7",height:"36",rx:"1",fill:"var(--sn-kit-soft)"}],["rect",{x:"35",y:"14",width:"7",height:"36",rx:"1",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 18v28M18 19h28M18 45h28",stroke:"var(--sn-kit-accent)"}],["path",{d:"M18 16v6m28-6v6M18 42v6m28-6v6"}]],ports:[{position:[-1.07,.43,-0],role:"bidirectional",diagram:[6,32],direction:[-1,0,-0]},{position:[1.07,.43,-0],role:"bidirectional",diagram:[58,32],direction:[1,0,-0]}]},blind:{name:"\u76F2\u677F\u6CD5\u5170",detail:"\u5355\u4FA7\u8FDE\u63A5\u7BA1\u9053\uFF0C\u672B\u7AEF\u4E3A\u5E26\u7D27\u56FA\u4EF6\u7684\u5B9E\u5FC3\u76F2\u677F\uFF0C\u53EA\u6709\u4E00\u4E2A\u6D41\u4F53\u63A5\u53E3\u3002",category:"\u7BA1\u7EBF\u4E0E\u8FDE\u63A5",logical:!1,shapes:[["path",{d:"M6 24h29v16H6V24Z",fill:"var(--sn-kit-soft)"}],["rect",{x:"35",y:"14",width:"12",height:"36",rx:"2",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M47 18h6v28h-6M30 20h11m-11 24h11"}],["circle",{cx:"41",cy:"21",r:"2",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}],["circle",{cx:"41",cy:"43",r:"2",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-.95,.43,-0],role:"termination",diagram:[6,32],direction:[-1,0,-0]}]},support:{name:"\u7BA1\u6258",detail:"\u7BA1\u978B\u7ECF\u7ACB\u67F1\u56FA\u5B9A\u5728\u5E95\u677F\u4E0A\uFF0Cpipe-seat\u4E3A\u673A\u68B0\u9644\u7740\u951A\u70B9\uFF0C\u4E0D\u4F5C\u4E3A\u6D41\u4F53\u901A\u9053\u3002",category:"\u7BA1\u7EBF\u4E0E\u8FDE\u63A5",logical:!1,shapes:[["path",{d:"M16 18c0 20 32 20 32 0M13 34h38",stroke:"var(--sn-kit-accent)"}],["rect",{x:"28",y:"34",width:"8",height:"16",fill:"var(--sn-kit-soft)"}],["rect",{x:"12",y:"50",width:"40",height:"7",rx:"1",fill:"var(--sn-kit-soft)"}],["circle",{cx:"32",cy:"18",r:"3",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M18 48v10m28-10v10"}]],ports:[{position:[0,1.02,-0],role:"mechanical",diagram:[32,18],direction:[0,1,-0]}]},gate:{name:"\u95F8\u9600",detail:"\u7A84\u65B9\u9600\u4F53\u3001\u9AD8\u5347\u964D\u9600\u6746\u53CA\u4E2D\u592E\u95F8\u677F\uFF0C\u8868\u8FBE\u95F8\u677F\u5207\u65AD\u76F4\u901A\u6D41\u9053\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M6 40H22M42 40H58M16 34V46M48 34V46"}],["rect",{x:"22",y:"29",width:"20",height:"23",rx:"2",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 7V29M25 20V29M39 20V29M25 20H39"}],["path",{d:"M22 13H42M32 32V49",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.76,-0],role:"inlet",diagram:[6,40],direction:[-1,0,-0]},{position:[1.12,.76,-0],role:"outlet",diagram:[58,40],direction:[1,0,-0]}]},ball:{name:"\u7403\u9600",detail:"\u5706\u7403\u9600\u4F53\u3001\u6A2A\u5411\u901A\u5B54\u4E0E\u76F4\u89D2\u64CD\u4F5C\u6273\u624B\uFF0C\u8868\u8FBE\u7403\u82AF\u65CB\u8F6C\u542F\u95ED\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M6 39H19M45 39H58M13 33V45M51 33V45"}],["circle",{cx:"32",cy:"39",r:"13",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 26V16H48M25 39H39",stroke:"var(--sn-kit-accent)"}],["path",{d:"M46 13H50V19H46Z",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.76,-0],role:"inlet",diagram:[6,39],direction:[-1,0,-0]},{position:[1.12,.76,-0],role:"outlet",diagram:[58,39],direction:[1,0,-0]}]},globe:{name:"\u622A\u6B62\u9600",detail:"\u9F13\u5F62\u9600\u4F53\u3001\u6536\u8170\u9600\u76D6\u4E0E\u9519\u5C42\u9600\u5EA7\u901A\u9053\uFF0C\u8868\u8FBE\u9600\u74E3\u538B\u5411\u9600\u5EA7\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M6 39H18M46 39H58"}],["path",{d:"M18 39C18 24 46 24 46 39C46 54 18 54 18 39Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M24 28L28 20H36L40 28M32 20V12M22 12H42"}],["path",{d:"M20 42H29V35H36V44H44M28 31H37",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.76,-0],role:"inlet",diagram:[6,39],direction:[-1,0,-0]},{position:[1.12,.76,-0],role:"outlet",diagram:[58,39],direction:[1,0,-0]}]},esd:{name:"\u7D27\u6025\u5207\u65AD\u9600",detail:"\u5BBD\u6267\u884C\u673A\u6784\u4F4D\u4E8E\u5207\u65AD\u9600\u4E0A\u65B9\uFF0C\u4EE5\u6267\u884C\u5668\u5916\u5F62\u533A\u522B\u624B\u52A8\u9600\u95E8\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M6 43H21M43 43H58M15 37V49M49 37V49"}],["circle",{cx:"32",cy:"43",r:"11",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 32V25"}],["rect",{x:"15",y:"8",width:"34",height:"17",rx:"3",fill:"var(--sn-kit-soft)"}],["path",{d:"M24 12V21M40 12V21M25 43H39",stroke:"var(--sn-kit-accent)"}],["path",{d:"M11 14H15M49 19H54"}]],ports:[{position:[-1.12,.72,-0],role:"inlet",diagram:[6,43],direction:[-1,0,-0]},{position:[1.12,.72,-0],role:"outlet",diagram:[58,43],direction:[1,0,-0]}]},choke:{name:"\u8282\u6D41\u9600",detail:"\u6E10\u7F29\u9600\u4F53\u914D\u7AD6\u5411\u9488\u5F0F\u8C03\u8282\u4EF6\uFF0C\u8868\u793A\u53EF\u8C03\u8282\u6D41\u622A\u9762\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M6 40H17M47 40H58"}],["path",{d:"M17 31H27L47 36V44L27 49H17V31Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 10V24M24 10H40"}],["path",{d:"M29 24V32L32 40L35 32V24Z",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["path",{d:"M24 43H40",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.73,-0],role:"inlet",diagram:[6,40],direction:[-1,0,-0]},{position:[1.12,.73,-0],role:"outlet",diagram:[58,40],direction:[1,0,-0]}]},relief:{name:"\u5B89\u5168\u6CC4\u538B\u9600",detail:"\u7ACB\u5F0F\u5F39\u7C27\u52A0\u8F7D\u9600\uFF0C\u91C7\u7528\u4E0B\u65B9\u5165\u53E3\u53CA\u4FA7\u5411\u6CC4\u653E\u53E3\uFF0C\u4E0E\u76F4\u901A\u8C03\u8282\u9600\u533A\u5206\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M32 49V58M42 39H58M26 54H38M52 33V45"}],["rect",{x:"22",y:"28",width:"20",height:"21",rx:"3",fill:"var(--sn-kit-soft)"}],["rect",{x:"23",y:"7",width:"18",height:"21",rx:"4",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 10L27 13L37 17L27 21L32 25M27 42H37M32 34V42",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[0,.1,-0],role:"inlet",diagram:[32,58],direction:[0,-1,-0]},{position:[1.12,.82,-0],role:"relief-outlet",diagram:[58,39],direction:[1,0,-0]}]},blowdown:{name:"\u653E\u7A7A\u9600",detail:"\u76F4\u901A\u5207\u65AD\u9600\u4E0E\u5206\u51FA\u7684\u7AD6\u5411\u653E\u7A7A\u652F\u8DEF\uFF0C\u4FDD\u7559\u4E24\u4E2A\u4E3B\u7BA1\u63A5\u53E3\u548C\u4E00\u4E2A\u653E\u7A7A\u53E3\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M6 44H15M35 44H58M45 44V6M40 12H50"}],["path",{d:"M15 35L25 44L15 53V35ZM35 35L25 44L35 53V35Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M25 44V24M19 24H31M45 31V20M41 24L45 20L49 24",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.72,-0],role:"inlet",diagram:[6,44],direction:[-1,0,-0]},{position:[1.12,.72,-0],role:"outlet",diagram:[58,44],direction:[1,0,-0]},{position:[.58,1.93,-0],role:"vent-outlet",diagram:[45,6],direction:[0,1,-0]}]},arrestor:{name:"\u963B\u706B\u5668",detail:"\u5BBD\u7B52\u5F62\u963B\u706B\u5143\u4EF6\u58F3\u4F53\u4E0E\u4E24\u7AEF\u6CD5\u5170\uFF0C\u4E2D\u592E\u7F51\u683C\u533A\u522B\u666E\u901A\u7BA1\u4EF6\u548C\u9600\u95E8\u3002",category:"\u9600\u95E8\u4E0E\u4FDD\u62A4",logical:!1,shapes:[["path",{d:"M6 32H12M52 32H58"}],["rect",{x:"17",y:"20",width:"30",height:"24",rx:"4",fill:"var(--sn-kit-soft)"}],["rect",{x:"12",y:"16",width:"5",height:"32",rx:"1"}],["rect",{x:"47",y:"16",width:"5",height:"32",rx:"1"}],["path",{d:"M24 24V40M32 24V40M40 24V40M22 28H42M22 36H42",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.12,.83,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.12,.83,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]}]},dehydrator:{name:"\u8131\u6C34\u5438\u6536\u5854",detail:"\u7ACB\u5F0F\u5438\u6536\u5854\u4E0E\u4EA4\u9519\u63A5\u89E6\u5C42\uFF0C\u5206\u522B\u7ED9\u51FA\u6C14\u4F53\u53CA\u5438\u6536\u6DB2\u7684\u8FDB\u51FA\u53E3\u3002",category:"\u7AD9\u5185\u5904\u7406",logical:!1,shapes:[["path",{d:"M6 36h17M41 20V12h17M41 30h17M25 49v3H6"}],["rect",{x:"23",y:"8",width:"18",height:"42",rx:"7",fill:"var(--sn-kit-soft)"}],["path",{d:"M24 21h11m-6 10h11M24 41h11",stroke:"var(--sn-kit-accent)"}],["path",{d:"M27 51v7m10-7v7M22 58h20"}]],ports:[{position:[-1.15,.95,-0],role:"gas-inlet",diagram:[6,36],direction:[-1,0,-0]},{position:[1.15,2.58,-0],role:"gas-outlet",diagram:[58,12],direction:[1,0,-0]},{position:[.99,1.82,-0],role:"liquid-inlet",diagram:[58,30],direction:[1,0,-0]},{position:[-1,.5,-0],role:"liquid-outlet",diagram:[6,52],direction:[-1,0,-0]}]},heater:{name:"\u52A0\u70ED\u7089",detail:"\u7BB1\u5F0F\u7089\u4F53\u3001\u70DF\u56F1\u4E0E\u5185\u90E8\u706B\u7BA1\uFF0C\u6C14\u4F53\u8FDB\u51FA\u53E3\u4F4D\u4E8E\u4E24\u4FA7\u3002",category:"\u7AD9\u5185\u5904\u7406",logical:!1,shapes:[["path",{d:"M6 32h9m34 0h9M32 50v8M42 21V6h6v15"}],["rect",{x:"15",y:"21",width:"34",height:"29",rx:"3",fill:"var(--sn-kit-soft)"}],["path",{d:"M15 29h8v12h18V29h8",stroke:"var(--sn-kit-accent)"}],["path",{d:"M30 37c-3 2-3 7 2 8 5-1 5-5 2-7l-2-4-2 3Z",stroke:"var(--sn-kit-accent)",fill:"var(--sn-kit-soft)"}],["path",{d:"M20 51v5m24-5v5"}]],ports:[{position:[-1.25,1.1,-0],role:"gas-inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.25,1.1,-0],role:"gas-outlet",diagram:[58,32],direction:[1,0,-0]},{position:[-.48,.48,.95],role:"fuel-inlet",diagram:[32,58],direction:[0,0,1]},{position:[.55,2.35,-.2],role:"flue-outlet",diagram:[45,6],direction:[0,1,-0]}]},recip:{name:"\u5F80\u590D\u538B\u7F29\u673A",detail:"\u53EF\u89C1\u66F2\u8F74\u7BB1\u3001\u4E24\u4FA7\u6C14\u7F38\u53CA\u6D3B\u585E\u8FDE\u6746\uFF0C\u4EE5\u673A\u68B0\u8F6E\u5ED3\u533A\u522B\u79BB\u5FC3\u538B\u7F29\u673A\u3002",category:"\u589E\u538B\u4E0E\u8BA1\u91CF",logical:!1,shapes:[["path",{d:"M6 12h8v10m44-10H50v10"}],["rect",{x:"8",y:"22",width:"13",height:"15",rx:"2",fill:"var(--sn-kit-soft)"}],["rect",{x:"43",y:"22",width:"13",height:"15",rx:"2",fill:"var(--sn-kit-soft)"}],["rect",{x:"22",y:"27",width:"20",height:"20",rx:"3",fill:"var(--sn-kit-soft)"}],["path",{d:"M16 26v7m32-7v7M16 30h10m12 0h10",stroke:"var(--sn-kit-accent)"}],["circle",{cx:"32",cy:"37",r:"5",stroke:"var(--sn-kit-accent)"}],["path",{d:"m27 37 5-3 5 3M26 48v5m12-5v5M16 53h32"}]],ports:[{position:[-1.25,1.27,.64],role:"inlet",diagram:[6,12],direction:[-1,0,-0]},{position:[1.25,1.46,-.64],role:"outlet",diagram:[58,12],direction:[1,0,-0]}]},orifice:{name:"\u5B54\u677F\u6D41\u91CF\u8BA1",detail:"\u76F4\u901A\u7BA1\u5185\u5939\u6301\u5B54\u677F\uFF0C\u914D\u7F6E\u4E0A\u4E0B\u6E38\u9AD8\u4F4E\u538B\u53D6\u538B\u53E3\u3002",category:"\u589E\u538B\u4E0E\u8BA1\u91CF",logical:!1,shapes:[["path",{d:"M6 24h18m16 0h18M6 40h18m16 0h18M6 24v16m52-16v16M18 24V6M46 40v18"}],["rect",{x:"24",y:"19",width:"16",height:"26",rx:"2",fill:"var(--sn-kit-soft)"}],["path",{d:"M29 19v26m6-26v26",stroke:"var(--sn-kit-accent)"}],["circle",{cx:"32",cy:"32",r:"4",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.2,.9,-0],role:"inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[1.2,.9,-0],role:"outlet",diagram:[58,32],direction:[1,0,-0]},{position:[-.43,1.57,-0],role:"pressure-high",diagram:[18,6],direction:[0,1,-0]},{position:[.43,.19,-0],role:"pressure-low",diagram:[46,58],direction:[0,-1,-0]}]},pressure:{name:"\u538B\u529B\u53D8\u9001\u5668",detail:"\u5706\u5F62\u8868\u5934\u3001\u4FA7\u7F6E\u53D8\u9001\u5668\u76D2\u548C\u4E0B\u65B9\u5355\u6839\u53D6\u538B\u53E3\u3002",category:"\u4EEA\u8868",logical:!1,shapes:[["circle",{cx:"29",cy:"22",r:"15",fill:"var(--sn-kit-soft)"}],["rect",{x:"44",y:"15",width:"12",height:"16",rx:"2",fill:"var(--sn-kit-soft)"}],["path",{d:"M29 37v9h3v12M24 46h16M19 22h3m7-10v3m10 7h-3"}],["path",{d:"m29 22 7-7M48 20h4m-4 6h4",stroke:"var(--sn-kit-accent)"}],["circle",{cx:"29",cy:"22",r:"2",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[0,.05,-0],role:"pressure-sense",diagram:[32,58],direction:[0,-1,-0]}]},temperature:{name:"\u6E29\u5EA6\u53D8\u9001\u5668",detail:"\u77E9\u5F62\u63A5\u7EBF\u8868\u5934\u3001\u5B89\u88C5\u6CD5\u5170\u53CA\u5E26\u6E29\u5EA6\u5143\u4EF6\u6807\u8BB0\u7684\u7EC6\u957F\u6E29\u5957\u7BA1\u3002",category:"\u4EEA\u8868",logical:!1,shapes:[["rect",{x:"19",y:"6",width:"26",height:"16",rx:"3",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 22v6m-10 0h20m-10 0v30"}],["path",{d:"M28 32v12a6 6 0 1 0 8 0V32",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 33v14m-7-35h14m-14 5h9",stroke:"var(--sn-kit-accent)"}],["circle",{cx:"32",cy:"48",r:"2.5",fill:"var(--sn-kit-accent)",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[0,.05,-0],role:"temperature-sense",diagram:[32,58],direction:[0,-1,-0]}]},differential:{name:"\u5DEE\u538B\u53D8\u9001\u5668",detail:"\u5BBD\u8868\u5934\u4E0E\u53CC\u5165\u53E3\u5DEE\u538B\u819C\u76D2\uFF0C\u9AD8\u4F4E\u538B\u4E24\u6839\u5F15\u538B\u7BA1\u5206\u522B\u8FDE\u63A5\u3002",category:"\u4EEA\u8868",logical:!1,shapes:[["rect",{x:"17",y:"6",width:"30",height:"22",rx:"5",fill:"var(--sn-kit-soft)"}],["rect",{x:"10",y:"34",width:"44",height:"12",rx:"3",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 28v6M18 46v12m28-12v12"}],["path",{d:"M23 15h18m-18 6h11M15 40h6m-3-3v6m25-3h6",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-.32,.05,-0],role:"pressure-high",diagram:[18,58],direction:[0,-1,-0]},{position:[.32,.05,-0],role:"pressure-low",diagram:[46,58],direction:[0,-1,-0]}]},level:{name:"\u6DB2\u4F4D\u53D8\u9001\u5668",detail:"\u5706\u67F1\u8868\u5934\u3001\u5BBD\u5B89\u88C5\u6CD5\u5170\u53CA\u957F\u63A2\u6746\uFF0C\u7528\u4E24\u6761\u6DB2\u4F4D\u7EBF\u533A\u522B\u6E29\u5EA6\u5143\u4EF6\u3002",category:"\u4EEA\u8868",logical:!1,shapes:[["rect",{x:"22",y:"6",width:"20",height:"17",rx:"7",fill:"var(--sn-kit-soft)"}],["path",{d:"M32 23v6m-13 0h26M28 30v24h8V30m-4 24v4",fill:"var(--sn-kit-soft)"}],["path",{d:"M27 14h10M10 41h12m20 0h12M14 48h8m20 0h8",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[0,.05,-0],role:"level-sense",diagram:[32,58],direction:[0,-1,-0]}]},launcher:{name:"\u6E05\u7BA1\u53D1\u7403\u7B52",detail:"\u5DE6\u4FA7\u5927\u7AEF\u5FEB\u5F00\u76F2\u677F\u3001\u8F83\u77ED\u5927\u7B52\u4F53\u548C\u53F3\u4FA7\u540C\u8F74\u5C0F\u7AEF\uFF0C\u53E6\u8BBE\u4E0A\u65B9\u9A71\u52A8\u6C14\u63A5\u53E3\u4E0E\u5E95\u90E8\u6392\u6DB2\u53E3\u3002",category:"\u6E05\u7BA1\u4E0E\u8F85\u52A9",logical:!1,shapes:[["path",{d:"M24 6v12m0 28v12M45 27h13v10H45"}],["path",{d:"M12 18h23l10 9v10L35 46H12V18Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M8 16v32m-3-26h7M5 42h7",stroke:"var(--sn-kit-accent)"}],["path",{d:"M21 32h13m-5-5 5 5-5 5",stroke:"var(--sn-kit-accent)"}],["path",{d:"M17 47v5m18-6v6"}]],ports:[{position:[1.25,.91,-0],role:"main-outlet",diagram:[58,32],direction:[1,0,-0]},{position:[-.53,1.68,-0],role:"kicker-inlet",diagram:[24,6],direction:[0,1,-0]},{position:[-.55,.25,.12],role:"drain-outlet",diagram:[24,58],direction:[0,-1,-0]}]},receiver:{name:"\u6E05\u7BA1\u6536\u7403\u7B52",detail:"\u5DE6\u4FA7\u5C0F\u7AEF\u63A5\u4E3B\u7BA1\u3001\u53F3\u4FA7\u8F83\u957F\u5927\u7B52\u4F53\u53CA\u5FEB\u5F00\u76F2\u677F\uFF0C\u9876\u90E8\u653E\u7A7A\u4E0E\u5E95\u90E8\u6392\u6DB2\u53E3\u5F62\u6210\u72EC\u7ACB\u8FDE\u63A5\u5E03\u5C40\u3002",category:"\u6E05\u7BA1\u4E0E\u8F85\u52A9",logical:!1,shapes:[["path",{d:"M6 27h10v10H6V27Zm34-9V6m0 40v12"}],["path",{d:"M16 27l9-9h28v28H25l-9-9V27Z",fill:"var(--sn-kit-soft)"}],["path",{d:"M56 15v34m-3-26h6m-6 18h6",stroke:"var(--sn-kit-accent)"}],["path",{d:"M28 27h16v10H28Z",stroke:"var(--sn-kit-accent)"}],["path",{d:"M28 47v5m20-5v5"}]],ports:[{position:[-1.25,.95,-0],role:"main-inlet",diagram:[6,32],direction:[-1,0,-0]},{position:[.53,1.85,-0],role:"vent-outlet",diagram:[40,6],direction:[0,1,-0]},{position:[.53,.23,.12],role:"drain-outlet",diagram:[40,58],direction:[0,-1,-0]}]},drain:{name:"\u6392\u6C61\u7F50",detail:"\u4F4E\u4F4D\u5367\u5F0F\u96C6\u6DB2\u5BB9\u5668\uFF0C\u9876\u90E8\u6536\u96C6\u5165\u53E3\u4E0E\u653E\u7A7A\u53E3\uFF0C\u5E95\u90E8\u6392\u6DB2\u652F\u8DEF\u3002",category:"\u6E05\u7BA1\u4E0E\u8F85\u52A9",logical:!1,shapes:[["path",{d:"M22 6v18M46 6v18M40 46v7h18"}],["rect",{x:"12",y:"24",width:"40",height:"22",rx:"9",fill:"var(--sn-kit-soft)"}],["path",{d:"M15 37h34M18 12h8m16 0h8",stroke:"var(--sn-kit-accent)"}],["path",{d:"M21 47v8m12-8v8M16 56h22"}]],ports:[{position:[-.35,1.63,-0],role:"drain-inlet",diagram:[22,6],direction:[0,1,-0]},{position:[.49,1.5,-0],role:"vent-outlet",diagram:[46,6],direction:[0,1,-0]},{position:[1.18,.29,-0],role:"drain-outlet",diagram:[58,53],direction:[1,0,-0]}]},vent:{name:"\u653E\u7A7A\u7ACB\u7BA1",detail:"\u5355\u6839\u5F00\u653E\u5F0F\u653E\u7A7A\u7ACB\u7BA1\u4E0E\u4FA7\u5411\u8FDB\u6C14\u652F\u8DEF\uFF0C\u8F6E\u5ED3\u7B80\u6D01\uFF0C\u65E0\u706B\u70AC\u5934\u53CA\u5F15\u71C3\u7BA1\u3002",category:"\u6E05\u7BA1\u4E0E\u8F85\u52A9",logical:!1,shapes:[["path",{d:"M6 40h21"}],["rect",{x:"27",y:"6",width:"10",height:"46",rx:"1",fill:"var(--sn-kit-soft)"}],["path",{d:"M24 6h16M24 44h16",stroke:"var(--sn-kit-accent)"}],["path",{d:"M19 52h26v6H19v-6Z"}],["path",{d:"M32 34V18m-4 4 4-4 4 4",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.1,.66,-0],role:"gas-inlet",diagram:[6,40],direction:[-1,0,-0]},{position:[0,2.35,-0],role:"vent-outlet",diagram:[32,6],direction:[0,1,-0]}]},flare:{name:"\u706B\u70AC\u7ACB\u7BA1",detail:"\u6269\u5927\u706B\u70AC\u5934\u3001\u72EC\u7ACB\u5F15\u71C3\u7EC6\u7BA1\u548C\u659C\u6491\uFF0C\u533A\u522B\u666E\u901A\u653E\u7A7A\u7ACB\u7BA1\u3002",category:"\u6E05\u7BA1\u4E0E\u8F85\u52A9",logical:!1,shapes:[["path",{d:"M6 40h22M43 19v26h15M32 14V6"}],["path",{d:"M23 14h18l-5 10h-8l-5-10Z",fill:"var(--sn-kit-soft)",stroke:"var(--sn-kit-accent)"}],["rect",{x:"28",y:"24",width:"8",height:"30",fill:"var(--sn-kit-soft)"}],["path",{d:"m27 35-9 21m19-21 9 21M14 58h36M41 19h4",stroke:"var(--sn-kit-accent)"}]],ports:[{position:[-1.15,.68,-0],role:"gas-inlet",diagram:[6,40],direction:[-1,0,-0]},{position:[1.1,.48,.25],role:"pilot-inlet",diagram:[58,45],direction:[1,0,-0]},{position:[0,2.65,-0],role:"flare-outlet",diagram:[32,6],direction:[0,1,-0]}]}};var Fi={id:"ugsci-network-kit",name:"UGSci \u84DD\u7070\u8BBE\u5907"},No={...su,...ru},Np={pipe:"pipeline",pump:"pump",compressor:"compressor",exchanger:"heat-exchanger",regulator:"pressure-regulator",check:"check-valve",cooler:"air-cooler",filter:"filter",tank:"storage-tank"},yb={well:"bidirectional-wellhead",station:"gathering-center",terminal:"flowmeter",tee:"junction",separator:"two-phase-separator",meter:"flowmeter"},bb=new Set(Object.values(Np)),ou=Object.fromEntries(Object.entries(su).filter(([i])=>!bb.has(i)));function ti(i,e){if(Object.hasOwn(ou,i))return i;if(e.id===Fi.id)return Object.hasOwn(ru,i)?i:Np[i]??yb[i]}function au(i){let e=i.filter(n=>n.role!=="well"),t=e.filter(({role:n})=>n!=="mechanical"&&n!=="sense"&&!n.endsWith("-sense")&&n!=="pressure-high"&&n!=="pressure-low");return t.length?t:e}function Ar(i){let e=No[ti(i,Fi)];return e?au(e.ports):[]}function as(i,e,t,n){return i.some(s=>s.id!==n&&(s.from===e&&s.fromPort===t||s.to===e&&s.toPort===t))}var Mb=[["\u4E95\u573A\u4E0E\u7AD9\u573A","well","WH","\u4E95\u53E3\u91C7\u6C14\u6811","\u7FFC\u9600\u3001\u4E3B\u9600\u4E0E\u4E95\u53E3\u5782\u76F4\u901A\u9053","M0 13V-13M-12 -6H12M-10 -9V-3M10 -9V-3M-4 2L4 8V2L-4 8ZM-8 13H8"],["\u4E95\u573A\u4E0E\u7AD9\u573A","manifold","MF","\u6C47\u7BA1\u9600\u7EC4","\u591A\u6761\u4E95\u652F\u7EBF\u6C47\u5165\u540C\u4E00\u6839\u6C47\u7BA1","M-16 3H16V7H-16ZM-10 3V-10M0 3V-10M10 3V-10M-13 -6H-7M-3 -6H3M7 -6H13"],["\u4E95\u573A\u4E0E\u7AD9\u573A","station","GS","\u96C6\u6CE8\u7AD9","\u6CE8\u91C7\u5207\u6362\u3001\u5904\u7406\u4E0E\u589E\u538B\u5355\u5143\u7684\u7AD9\u7EA7\u8282\u70B9","M-15 -10H15V10H-15ZM-11 -3H-4L2 3H11M-11 3H-4L2 -3H11"],["\u4E95\u573A\u4E0E\u7AD9\u573A","terminal","MS","\u5916\u8F93\u8BA1\u91CF\u7AD9","\u7AD9\u754C\u4EA4\u63A5\u8BA1\u91CF\u4E0E\u5916\u8F93\u63A5\u53E3","M-16 -10H16V10H-16ZM-12 0H-6A6 6 0 1 1 6 0H12M0 0L4 -4"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","pipe","PL","\u76F4\u7BA1\u6BB5","\u540C\u5F84\u76F4\u7BA1\uFF0C\u4E24\u7AEF\u5BF9\u63A5","M-17 -3H17M-17 3H17"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","elbow","EL","\u5F2F\u5934","\u6539\u53D8\u7BA1\u9053\u8D70\u5411","M-16 3H-5Q3 3 3 -5V-14M-16 8H-5Q8 8 8 -5V-14"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","tee","TE","\u4E09\u901A","\u5E72\u7BA1\u4E0E\u652F\u7BA1\u8FDE\u63A5","M-16 -2H-3V-13H3V-2H16M-16 4H16"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","cross","CR","\u56DB\u901A","\u4E24\u7EC4\u76F8\u4EA4\u7684\u7BA1\u9053\u5171\u7528\u8FDE\u63A5\u8154","M-15 -3H-3V-14M3 -14V-3H15M15 3H3V14M-3 14V3H-15"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","reducer","RD","\u5F02\u5F84\u7BA1","\u540C\u8F74\u8FDE\u63A5\u4E24\u79CD\u7BA1\u5F84","M-16 -7H-9L10 -3H16M-16 7H-9L10 3H16"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","flange","FL","\u6CD5\u5170\u8FDE\u63A5","\u4E00\u5BF9\u6CD5\u5170\u4E0E\u5BC6\u5C01\u57AB\u7247","M-16 0H-3M3 0H16M-3 -10V10M3 -10V10"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","blind","BL","\u76F2\u677F\u6CD5\u5170","\u5C01\u95ED\u7BA1\u9053\u7AEF\u90E8","M-16 0H-2M-2 -10V10M2 -11V11M2 -8L7 -12"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","gate","GV","\u95F8\u9600","\u95F8\u677F\u5207\u65AD\u76F4\u901A\u6D41\u9053","M-13 -7L13 7V-7L-13 7ZM0 0V-12M-5 -12H5"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","ball","BV","\u7403\u9600","\u7403\u82AF\u65CB\u8F6C\u542F\u95ED","M-14 -7L0 0L-14 7ZM14 -7L0 0L14 7ZM-3 0A3 3 0 1 0 3 0A3 3 0 1 0 -3 0M0 -3V-11H8"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","globe","GLV","\u622A\u6B62\u9600","\u9600\u74E3\u538B\u5411\u9600\u5EA7","M-13 -7L13 7V-7L-13 7ZM0 0V-11M-5 -11H5M-3 1H3V4H-3Z"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","check","CV","\u6B62\u56DE\u9600","\u6309\u5B89\u88C5\u65B9\u5411\u9650\u5236\u5012\u6D41","M-13 -7L9 0L-13 7ZM10 -8V8"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","regulator","PCV","\u8C03\u538B\u9600","\u53D6\u538B\u819C\u5934\u9A71\u52A8\u8282\u6D41\u9600\u82AF","M-13 -7L13 7V-7L-13 7ZM0 0V-8M-7 -8Q0 -20 7 -8ZM7 -8H15V0"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","esd","ESDV","\u7D27\u6025\u5207\u65AD\u9600","\u6267\u884C\u673A\u6784\u4E0E\u5207\u65AD\u9600\u7EC4\u5408","M-13 -7L13 7V-7L-13 7ZM0 0V-7M-6 -14H6V-7H-6ZM-4 -9L4 -12"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","choke","CH","\u8282\u6D41\u9600","\u53EF\u8C03\u8282\u6D41\u622A\u9762","M-13 -7L13 7V-7L-13 7ZM-8 11L8 -12M3 -10L8 -12L8 -7"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","relief","PSV","\u5B89\u5168\u6CC4\u538B\u9600","\u5F39\u7C27\u52A0\u8F7D\uFF0C\u8D85\u538B\u65F6\u5411\u6CC4\u653E\u4FA7\u5F00\u542F","M-14 7H0V-3H14M-6 4L0 -4L6 4ZM0 -4L-3 -6L3 -8L-3 -10L3 -12"],["\u7AD9\u5185\u5904\u7406","separator","V","\u6C14\u6DB2\u5206\u79BB\u5668","\u7ACB\u5F0F\u5BB9\u5668\uFF0C\u4E0A\u90E8\u51FA\u6C14\u3001\u4E0B\u90E8\u6392\u6DB2","M-7 -8Q0 -16 7 -8V8Q0 16 -7 8ZM-15 0H-7M7 -5H15M0 12V16"],["\u7AD9\u5185\u5904\u7406","filter","F","\u8FC7\u6EE4\u5668","\u6EE4\u82AF\u622A\u7559\u9897\u7C92\u6742\u8D28","M-10 -8H10V8H-10ZM-8 6L7 -6M-4 7L9 -3M-16 0H-10M10 0H16"],["\u7AD9\u5185\u5904\u7406","dehydrator","T","\u8131\u6C34\u5438\u6536\u5854","\u7ACB\u5F0F\u5854\u5668\u5185\u6C14\u6DB2\u63A5\u89E6\u8131\u6C34","M-5 -12Q0 -16 5 -12V11Q0 15 -5 11ZM-5 -6H3M-3 -2H5M-5 2H3M-3 6H5M-13 8H-5M5 -8H13"],["\u7AD9\u5185\u5904\u7406","heater","H","\u52A0\u70ED\u7089","\u52A0\u70ED\u8282\u6D41\u524D\u7684\u5929\u7136\u6C14","M-12 -9H12V10H-12ZM-16 0H-7V-5H6V3H16M-4 8L0 4L3 8"],["\u7AD9\u5185\u5904\u7406","exchanger","E","\u6362\u70ED\u5668","\u4E24\u80A1\u4ECB\u8D28\u7ECF\u6362\u70ED\u9762\u4F20\u70ED","M-9 0A9 9 0 1 0 9 0A9 9 0 1 0 -9 0M-16 0H-8L-4 -5L4 5L8 0H16M0 -9V-14M0 9V14"],["\u7AD9\u5185\u5904\u7406","cooler","AC","\u7A7A\u51B7\u5668","\u98CE\u673A\u4E0E\u7FC5\u7247\u7BA1\u675F\u51B7\u5374\u6392\u6C14","M-13 -8H13V8H-13ZM-10 5L-5 -5L0 5L5 -5L10 5M-16 0H-13M13 0H16"],["\u589E\u538B\u4E0E\u8BA1\u91CF","compressor","K","\u79BB\u5FC3\u538B\u7F29\u673A","\u79BB\u5FC3\u53F6\u8F6E\u4E0E\u8717\u58F3\u589E\u538B","M-11 -9L10 -5V5L-11 9ZM-16 0H-11M10 0H16"],["\u589E\u538B\u4E0E\u8BA1\u91CF","recip","RC","\u5F80\u590D\u538B\u7F29\u673A","\u66F2\u8F74\u9A71\u52A8\u6C14\u7F38\u5F80\u590D\u538B\u7F29","M-15 -6H-5V6H-15ZM-5 0H1L5 5M5 5A5 5 0 1 0 15 5A5 5 0 1 0 5 5M-11 -6V-12H0"],["\u589E\u538B\u4E0E\u8BA1\u91CF","meter","FE","\u8D85\u58F0\u6D41\u91CF\u8BA1","\u6D4B\u91CF\u7BA1\u6BB5\u4E0E\u6210\u5BF9\u7684\u6362\u80FD\u5668","M-14 -5H14V5H-14ZM-8 -7L6 7M-6 7L8 -7"],["\u589E\u538B\u4E0E\u8BA1\u91CF","orifice","FO","\u5B54\u677F\u6D41\u91CF\u8BA1","\u8282\u6D41\u5B54\u677F\u4E0E\u4E0A\u4E0B\u6E38\u53D6\u538B\u53E3","M-16 0H16M-1 -9V9M2 -9V9M-8 0V-11M8 0V-11"],["\u4EEA\u8868","pressure","PT","\u538B\u529B\u53D8\u9001\u5668","\u7BA1\u9053\u53D6\u538B\u53E3\u3001\u8868\u5934\u548C\u53D8\u9001\u5668","M0 12V4M-8 -4A8 8 0 1 0 8 -4A8 8 0 1 0 -8 -4M-4 0L4 -8"],["\u4EEA\u8868","temperature","TT","\u6E29\u5EA6\u53D8\u9001\u5668","\u6E29\u5957\u7BA1\u4E0E\u6E29\u5EA6\u5143\u4EF6","M0 13V4M-8 -4A8 8 0 1 0 8 -4A8 8 0 1 0 -8 -4M-4 -7H4M0 -7V0"],["\u4EEA\u8868","differential","PDT","\u5DEE\u538B\u53D8\u9001\u5668","\u9AD8\u4F4E\u538B\u4E24\u6839\u5F15\u538B\u7BA1\u63A5\u5165\u8868\u5934","M-9 12V4H-4M9 12V4H4M-7 -3A7 7 0 1 0 7 -3A7 7 0 1 0 -7 -3M-4 -3H0M-2 -5V-1M2 -3H5"],["\u6E05\u7BA1\u4E0E\u8F85\u52A9","launcher","PLR","\u6E05\u7BA1\u53D1\u7403\u7B52","\u5927\u7AEF\u5FEB\u5F00\u76F2\u677F\u3001\u5C0F\u7AEF\u63A5\u4E3B\u7BA1","M-14 -7H4L10 -3H16M-14 7H4L10 3H16M-14 -9V9M-8 7V12M2 7V12"],["\u6E05\u7BA1\u4E0E\u8F85\u52A9","receiver","PRR","\u6E05\u7BA1\u6536\u7403\u7B52","\u63A5\u6536\u6E05\u7BA1\u5668\uFF0C\u7AEF\u90E8\u8BBE\u5FEB\u5F00\u76F2\u677F","M14 -7H-4L-10 -3H-16M14 7H-4L-10 3H-16M14 -9V9M8 7V12M-2 7V12"],["\u6E05\u7BA1\u4E0E\u8F85\u52A9","tank","TK","\u51DD\u6DB2\u50A8\u7F50","\u50A8\u5B58\u5206\u79BB\u51FA\u7684\u51DD\u6790\u6DB2","M-12 10V-7Q0 -14 12 -7V10ZM-12 10H12M12 6H17"],["\u6E05\u7BA1\u4E0E\u8F85\u52A9","drain","DR","\u6392\u6C61\u7F50","\u63A5\u6536\u7AD9\u5185\u8BBE\u5907\u6392\u6C61\u4E0E\u4F4E\u70B9\u6392\u6DB2","M-10 -5Q-17 0 -10 5H10Q17 0 10 -5ZM-6 -5V-12M6 -5V-10M-9 7H9"],["\u6E05\u7BA1\u4E0E\u8F85\u52A9","vent","VS","\u653E\u7A7A\u7ACB\u7BA1","\u653E\u7A7A\u6C14\u4F53\u7ECF\u7ACB\u7BA1\u5F15\u51FA","M-13 10H-2V-12M2 10V-12M-5 -8L0 -14L5 -8"],["\u6E05\u7BA1\u4E0E\u8F85\u52A9","pump","P","\u51DD\u6DB2\u6CF5","\u8F93\u9001\u5206\u79BB\u3001\u6392\u6C61\u7CFB\u7EDF\u4E2D\u7684\u6DB2\u4F53","M-8 0A8 8 0 1 0 8 0A8 8 0 1 0 -8 0M-5 5L6 0L-5 -5ZM6 -6H15M-6 11H6"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","blowdown","BDV","\u653E\u7A7A\u9600","\u5207\u65AD\u9600\u4E0E\u6CC4\u538B\u652F\u8DEF\u8FDE\u63A5","M-14 7H-5L5 -3V7L-5 -3V7M5 2H12V-10M8 -7L12 -12L16 -7M0 2V-9H-7"],["\u9600\u95E8\u4E0E\u4FDD\u62A4","arrestor","FA","\u963B\u706B\u5668","\u58F3\u4F53\u5185\u7684\u963B\u706B\u5143\u4EF6\u4E0E\u4E24\u7AEF\u6CD5\u5170","M-16 0H-9M9 0H16M-9 -6H9V6H-9ZM-6 -5L-3 5L0 -5L3 5L6 -5"],["\u6E05\u7BA1\u4E0E\u8F85\u52A9","flare","FS","\u706B\u70AC\u7ACB\u7BA1","\u706B\u70AC\u5934\u3001\u5F15\u71C3\u7BA1\u4E0E\u652F\u6491\u7ACB\u7BA1","M-10 12H-2V-6M2 12V-6M-5 -6H5L3 -2H-3ZM-2 -8Q-7 -11 0 -16Q0 -12 4 -12Q5 -9 1 -8"],["\u4EEA\u8868","level","LT","\u6DB2\u4F4D\u53D8\u9001\u5668","\u5BB9\u5668\u6DB2\u4F4D\u6D4B\u91CF\u7528\u63A2\u6746\u4E0E\u8868\u5934","M0 13V4M-8 -4A8 8 0 1 0 8 -4A8 8 0 1 0 -8 -4M-2 -8V-1H3M-4 10H4"],["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","support","PS","\u7BA1\u6258","\u7BA1\u978B\u7ECF\u7ACB\u67F1\u56FA\u5B9A\u5728\u5E95\u677F\u4E0A","M-14 -3H14M-14 1H14M-6 2V5H6V2M0 5V11M-7 11H7"]],Gt=Object.fromEntries(Mb.map(([i,e,t,n,s,r])=>[e,{group:i,type:e,tag:t,name:n,detail:s,path:r}])),Sb={"production-wellhead":["\u4E95\u573A\u4E0E\u7AD9\u573A","WHP"],"injection-wellhead":["\u4E95\u573A\u4E0E\u7AD9\u573A","WHI"],"bidirectional-wellhead":["\u4E95\u573A\u4E0E\u7AD9\u573A","WHB"],"gas-source":["\u4E95\u573A\u4E0E\u7AD9\u573A","SRC"],sink:["\u4E95\u573A\u4E0E\u7AD9\u573A","SNK"],junction:["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","JCT"],splitter:["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","SPL"],"network-inlet":["\u4E95\u573A\u4E0E\u7AD9\u573A","IN"],"network-outlet":["\u4E95\u573A\u4E0E\u7AD9\u573A","OUT"],"jet-pump":["\u589E\u538B\u4E0E\u8BA1\u91CF","JP"],"gathering-center":["\u4E95\u573A\u4E0E\u7AD9\u573A","GC"],"two-phase-separator":["\u7AD9\u5185\u5904\u7406","V2"],"three-phase-separator":["\u7AD9\u5185\u5904\u7406","V3"],"component-separator":["\u7AD9\u5185\u5904\u7406","CSP"],"component-splitter":["\u7AD9\u5185\u5904\u7406","CSL"],"pressure-gauge":["\u4EEA\u8868","PI"],valve:["\u9600\u95E8\u4E0E\u4FDD\u62A4","VLV"],"gas-lift-valve":["\u9600\u95E8\u4E0E\u4FDD\u62A4","GLV"],"input-switch":["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","ISW"],"output-switch":["\u7BA1\u7EBF\u4E0E\u8FDE\u63A5","OSW"],flowmeter:["\u589E\u538B\u4E0E\u8BA1\u91CF","FM"]};for(let[i,{name:e,detail:t}]of Object.entries(ou)){let[n,s]=Sb[i];Gt[i]={type:i,name:i==="pressure-gauge"?"\u538B\u529B\u8868":e,detail:t,group:n,tag:s}}var Do=[...new Set(Object.values(Gt).map(i=>i.group))];var _i=Object.fromEntries(Object.entries(Gt).map(([i,e])=>[i,e.name])),Fp=[["W01","\u5317\u4E00\u4E95","well",100,80,0,1300,156],["W02","\u5317\u4E8C\u4E95","well",100,175,630,950,138],["W03","\u5357\u4E00\u4E95","well",100,300,50,350,124],["W04","\u5357\u4E8C\u4E95","well",100,395,440,0,117],["V01","\u5317\u533A\u9600\u7EC4","manifold",340,124,1020,1080,131],["V02","\u5357\u533A\u9600\u7EC4","manifold",340,345,1120,340,120],["CS01","\u4E2D\u5FC3\u96C6\u6CE8\u7AD9","station",575,235,1910,760,126],["M01","\u5916\u8F93\u8BA1\u91CF\u7AD9","terminal",808,235,2680,590,119]],Op=[["P-01","W01","V01",150],["P-02","W02","V01",150],["P-03","W03","V02",150],["P-04","W04","V02",150],["P-05","V01","CS01",250],["P-06","V02","CS01",250],["P-07","CS01","M01",350]];function Dp(i,e,t){return{name:i,pressureMPa:Object.fromEntries(Fp.map(([n],s)=>[n,e[s]])),flow10kSm3d:Object.fromEntries(Op.map(([n],s)=>[n,t[s]]))}}var Up={version:1,name:"\u9752\u5C9A\u50A8\u6C14\u5E93",source:"\u5408\u6210\u793A\u4F8B",standard:"20 \xB0C \xB7 101.325 kPa(a)",nodes:Fp.map(([i,e,t,n,s,r,o,a])=>({id:i,name:e,type:t,diagram:[n,s],enuM:[r,o,a]})),pipes:Op.map(([i,e,t,n],s)=>({id:i,from:e,to:t,dn:n,viaM:[[[360,1350,149],[720,1170,137]],[[810,950,136]],[[430,420,129],[830,420,126]],[[680,90,120]],[[1310,1080,131],[1530,870,128]],[[1380,345,123],[1660,590,125]],[[2130,760,125],[2450,595,121]]][s]})),cases:[Dp("\u51AC\u5B63\u91C7\u6C14",[8.64,8.58,8.51,8.47,8.43,8.36,8.12,8.06],[28,24,22,18,52,40,92]),Dp("\u590F\u5B63\u6CE8\u6C14",[9.05,9.1,9.14,9.18,9.3,9.34,9.57,9.64],[-20,-17,-16,-14,-37,-30,-67])]},Bp={...Up,...Bo([["PT-101","W01","pressure"],["PT-201","V01","pressure"],["FT-201","P-05","flow","\u8FB9\u754C"],["PDT-301","P-07","differential"],["TT-301","CS01","temperature"]],[[8.6,8.47,52,.07,18.7],[9.02,9.34,-37,-.09,23.8]],[{CS01:18.4},{CS01:24.1}],Up.cases)},On=Number.isFinite;function Cr(i){let e=a=>{throw new Error(a)};(i?.version!==1||![i.name,i.standard,i.source].every(a=>typeof a=="string"&&a.trim()))&&e("\u8BF7\u586B\u5199\u7248\u672C\u3001\u9879\u76EE\u540D\u3001\u6765\u6E90\u548C\u6C14\u91CF\u6807\u51C6\u72B6\u6001"),(!Array.isArray(i.nodes)||!Array.isArray(i.cases)||!i.cases.length||!Array.isArray(i.pipes))&&e("\u7F3A\u5C11\u8282\u70B9\u3001\u7BA1\u6BB5\u6216\u5DE5\u51B5");let t=new Set,n=new Set,s=a=>typeof a=="string"&&/^[A-Za-z0-9][\w.-]{0,63}$/.test(a)&&!Object.hasOwn(Object.prototype,a)&&!t.has(a);for(let a of i.nodes)(!a||!s(a.id)||!Object.hasOwn(_i,a.type)||typeof a.name!="string"||!a.name.trim())&&e("\u8282\u70B9\u7F16\u53F7\u91CD\u590D\u6216\u8282\u70B9\u5C5E\u6027\u6709\u8BEF"),[[a.diagram,2],...a.enuM===null?[]:[[a.enuM,3]]].every(([l,c])=>Array.isArray(l)&&l.length===c&&l.every(On))||e(a.id+" \u5750\u6807\u6709\u8BEF"),t.add(a.id),n.add(a.id);let r=new Map(i.nodes.map(a=>[a.id,a])),o=new Set;for(let a of i.pipes){(!a||!s(a.id)||!n.has(a.from)||!n.has(a.to)||a.from===a.to||!On(a.dn)||a.dn<=0)&&e("\u7BA1\u6BB5\u7F16\u53F7\u3001\u7AEF\u70B9\u6216\u516C\u79F0\u76F4\u5F84\u6709\u8BEF"),a.viaM!==void 0&&!(Array.isArray(a.viaM)&&a.viaM.every(l=>Array.isArray(l)&&l.length===3&&l.every(On)))&&e(a.id+" \u7BA1\u6BB5\u8F6C\u6298\u70B9\u5750\u6807\u6709\u8BEF"),t.add(a.id);for(let l of["from","to"]){let c=a[l+"Port"];if(c==null)continue;(!Number.isInteger(c)||!Ar(r.get(a[l]).type)[c])&&e(a.id+" \u8BBE\u5907\u63A5\u53E3\u65E0\u6548");let u=a[l]+":"+c;o.has(u)&&e(a.id+" \u8BBE\u5907\u63A5\u53E3\u5DF2\u5360\u7528"),o.add(u)}a.lengthM!=null&&(!On(a.lengthM)||a.lengthM<=0)&&e(a.id+" \u7BA1\u957F\u987B\u4E3A\u6B63\u6570"),a.roughnessMm!=null&&(!On(a.roughnessMm)||a.roughnessMm<0)&&e(a.id+" \u7C97\u7CD9\u5EA6\u6709\u8BEF"),a.diagramVia!==void 0&&!(Array.isArray(a.diagramVia)&&a.diagramVia.every(l=>Array.isArray(l)&&l.length===2&&l.every(On)))&&e(a.id+" \u56FE\u9762\u6298\u70B9\u6709\u8BEF")}for(let a of i.cases)(!a||typeof a.name!="string"||!a.name.trim()||!a.pressureMPa||!a.flow10kSm3d||!i.nodes.every(l=>{let c=a.pressureMPa[l.id];return c===null||On(c)&&c>0})||!i.pipes.every(l=>{let c=a.flow10kSm3d[l.id];return c===null||On(c)}))&&e("\u5DE5\u51B5\u7F3A\u5C11\u6709\u6548\u7EDD\u538B\u6216\u6709\u7B26\u53F7\u6D41\u91CF");return Nr(i),i}function kp(i,e,t){if(t==="flow"){let r=e.flow10kSm3d[i.id];return On(r)?Math.abs(r):null}let n=e.pressureMPa[i.from],s=e.pressureMPa[i.to];return On(n)&&On(s)?(n+s)/2:null}var lu=["#3679ad","#18899a","#23967d","#b38537"];function zp(i,e,t){let n=i.pipes.map(o=>kp(o,e,t)).filter(On),s=n.length?Math.min(...n):null,r=n.length?Math.max(...n):null;return{lo:s,hi:r,color:o=>{let a=kp(o,e,t);return a===null?"#808b94":lu[r===s?0:Math.min(3,Math.floor(4*(a-s)/(r-s)))]}}}function jl(i){return[0,1,2].map(e=>{let t=i.map(n=>n[e]??0);return[Math.min(...t),Math.max(...t)]})}function Zl(i,e,t){let n=[e,...i.diagramVia??[],t],s=(n.length-1)/2;return n[Math.floor(s)].map((r,o)=>(r+n[Math.ceil(s)][o])/2)}function Vp(i,e){return e.flow10kSm3d[i.id]<0?[i.to,i.from]:[i.from,i.to]}function Hp(i,e){let t=s=>'"'+String(s??"").replaceAll('"','""')+'"';return"\uFEFF"+[["\u5DE5\u51B5","\u7BA1\u6BB5","\u53C2\u8003\u8D77\u70B9","\u53C2\u8003\u7EC8\u70B9","\u8D77\u70B9\u7EDD\u538B_MPa","\u7EC8\u70B9\u7EDD\u538B_MPa","\u6709\u7B26\u53F7\u6D41\u91CF_\u4E07\u6807\u65B9\u6BCF\u5929","\u6C14\u91CF\u6807\u51C6\u72B6\u6001"],...i.pipes.map(s=>[e.name,s.id,s.from,s.to,e.pressureMPa[s.from],e.pressureMPa[s.to],e.flow10kSm3d[s.id],i.standard])].map(s=>s.map(t).join(",")).join(`\r
`)}var ct=window.QwenPaw.host.React;function Fs({label:i,name:e,value:t,required:n}){return ct.createElement("label",null,i,ct.createElement("input",{type:"number",step:"any",name:e,defaultValue:t??"",required:n,placeholder:n?void 0:"\u5F85\u5F55\u5165"}))}function wb({label:i,node:e,index:t,model:n,pipe:s,name:r}){return ct.createElement("label",null,i," \xB7 ",e.id,ct.createElement("select",{name:r,defaultValue:t??""},ct.createElement("option",{value:""},"\u81EA\u52A8\u9009\u62E9"),Ar(e.type).map((o,a)=>ct.createElement("option",{key:a,value:a,disabled:as(n.pipes,e.id,a,s.id)},a+1," \xB7 ",o.role))))}function Gp({model:i,c:e,node:t,pipe:n,apply:s,close:r}){let[o,a]=ct.useState("");function l(c){c.preventDefault();let u=new FormData(c.currentTarget),d=h=>u.get(h)===""?null:Number(u.get(h));try{let h={...i},f={...e};if(t){let x=["east","north","up"].map(d);if(x.some(p=>p!==null)&&!x.every(Number.isFinite))throw Error("\u8BF7\u586B\u5199\u5B8C\u6574\u7684\u4E1C\u3001\u5317\u3001\u9AD8\u5750\u6807\uFF0C\u6216\u540C\u65F6\u7559\u7A7A\u3002");let g={...t,name:u.get("name").trim(),enuM:x[0]===null?null:x};if(h.nodes=i.nodes.map(p=>p.id===t.id?g:p),f.pressureMPa={...e.pressureMPa,[t.id]:d("pressure")},d("pressure")!==null&&d("pressure")<=0)throw Error("\u8282\u70B9\u7EDD\u538B\u987B\u5927\u4E8E\u96F6\u3002");f.temperatureC={...e.temperatureC};let m=d("temperature");m===null?(delete f.temperatureC[t.id],Object.keys(f.temperatureC).length||delete f.temperatureC):f.temperatureC[t.id]=m}else{let x={...n,dn:d("dn")};for(let g of["lengthM","roughnessMm","fromPort","toPort"])d(g)===null?delete x[g]:x[g]=d(g);h.pipes=i.pipes.map(g=>g.id===n.id?x:g),f.flow10kSm3d={...e.flow10kSm3d,[n.id]:d("flow")}}h.cases=i.cases.map(x=>x===e?f:x),s(Cr(h)),r()}catch(h){a(h.message)}}return ct.createElement("form",{className:"sn-property-form",onSubmit:l},t?ct.createElement(ct.Fragment,null,ct.createElement("label",null,"\u8BBE\u5907\u540D\u79F0",ct.createElement("input",{name:"name",defaultValue:t.name,required:!0,maxLength:96})),ct.createElement("fieldset",null,ct.createElement("legend",null,"\u7A7A\u95F4\u5750\u6807 \xB7 m"),["\u4E1C\u5411 E","\u5317\u5411 N","\u9AD8\u7A0B U"].map((c,u)=>ct.createElement(Fs,{key:c,label:c,name:["east","north","up"][u],value:t.enuM?.[u]})))):ct.createElement(ct.Fragment,null,ct.createElement(Fs,{label:"\u516C\u79F0\u76F4\u5F84 DN",name:"dn",value:n.dn,required:!0}),ct.createElement(Fs,{label:"\u7BA1\u957F (m)",name:"lengthM",value:n.lengthM}),ct.createElement(Fs,{label:"\u7EDD\u5BF9\u7C97\u7CD9\u5EA6 (mm)",name:"roughnessMm",value:n.roughnessMm}),["from","to"].map((c,u)=>ct.createElement(wb,{key:c,label:u?"\u7EC8\u70B9\u63A5\u53E3":"\u8D77\u70B9\u63A5\u53E3",name:c+"Port",node:i.nodes.find(d=>d.id===n[c]),index:n[c+"Port"],model:i,pipe:n}))),ct.createElement("fieldset",null,ct.createElement("legend",null,e.name),t?ct.createElement(ct.Fragment,null,ct.createElement(Fs,{label:"\u8282\u70B9\u7EDD\u538B (MPa(a))",name:"pressure",value:e.pressureMPa[t.id]}),ct.createElement(Fs,{label:"\u8282\u70B9\u6E29\u5EA6 (\xB0C)",name:"temperature",value:e.temperatureC?.[t.id]})):ct.createElement(Fs,{label:"\u6709\u7B26\u53F7\u6D41\u91CF (\u4E07\u6807\u65B9/\u65E5)",name:"flow",value:e.flow10kSm3d[n.id]})),o&&ct.createElement("p",{className:"sn-form-error",role:"alert"},o),ct.createElement("div",{className:"sn-form-actions"},ct.createElement("button",{className:"sn-primary"},"\u5E94\u7528\u53C2\u6570"),ct.createElement("button",{type:"button",onClick:r},"\u53D6\u6D88\u7F16\u8F91")))}function Tb(i){let e=new Map(i.nodes.map(s=>[s.id,[]]));for(let s of i.pipes)e.get(s.from).push(s.to),e.get(s.to).push(s.from);let t=new Set,n=[];for(let s of i.nodes){if(t.has(s.id))continue;let r=[s.id];t.add(s.id);for(let o=0;o<r.length;o++)for(let a of e.get(r[o]))t.has(a)||(t.add(a),r.push(a));n.push(r)}return n}function Wp({model:i,c:e,select:t}){let n=ct.useMemo(()=>Tb(i),[i.nodes,i.pipes]),s=[["\u5B64\u7ACB\u8BBE\u5907",n.filter(a=>a.length===1).map(a=>a[0])],["\u8282\u70B9\u7F3A\u5C11\u7EDD\u538B",i.nodes.filter(a=>e.pressureMPa[a.id]==null).map(a=>a.id)],["\u7BA1\u6BB5\u7F3A\u5C11\u6D41\u91CF",i.pipes.filter(a=>e.flow10kSm3d[a.id]==null).map(a=>a.id)],["\u8BBE\u5907\u7F3A\u5C11\u4E09\u7EF4\u5750\u6807",i.nodes.filter(a=>!a.enuM).map(a=>a.id)]],r=n.filter(a=>a.length>1);r.length>1&&s.unshift(["\u72EC\u7ACB\u8FDE\u63A5\u7684\u5B50\u7F51",r.map(a=>a[0])]);let o=s.reduce((a,[,l])=>a+l.length,0);return ct.createElement("section",{className:"sn-check-body","aria-label":"\u6A21\u578B\u68C0\u67E5\u7ED3\u679C"},ct.createElement("h3",null,i.nodes.length?o?o+" \u9879\u5F85\u68C0\u67E5":"\u6A21\u578B\u68C0\u67E5\u901A\u8FC7":"\u6A21\u578B\u4E3A\u7A7A"),ct.createElement("p",null,i.nodes.length," \u4E2A\u8BBE\u5907 \xB7 ",i.pipes.length," \u6761\u7BA1\u6BB5 \xB7"," ",n.length," \u4E2A\u8FDE\u901A\u5206\u91CF"),i.nodes.length===0?ct.createElement("p",null,"\u653E\u7F6E\u8BBE\u5907\u540E\u5373\u53EF\u68C0\u67E5\u7BA1\u7F51\u3002"):s.filter(([,a])=>a.length).map(([a,l])=>ct.createElement("details",{key:a,open:!0},ct.createElement("summary",null,a," ",ct.createElement("b",null,l.length)),ct.createElement("div",{className:"sn-chips"},l.map(c=>ct.createElement("button",{key:c,onClick:()=>t(c)},c))))))}var Ke=window.QwenPaw.host.React;function rn({label:i,children:e}){return Ke.createElement("div",{className:"sn-row"},Ke.createElement("dt",null,i),Ke.createElement("dd",null,e))}function Xp({model:i,c:e,selected:t,sensorTag:n,pick:s,openRegister:r,apply:o}){let[a,l]=Ke.useState("properties"),[c,u]=Ke.useState(null),d=JSON.stringify([t,i.cases.indexOf(e)]),h=c===d;Ke.useEffect(()=>{u(null)},[i]),Ke.useEffect(()=>{u(null),l("properties")},[t,e.name,n]);let f=i.pipes.find(v=>v.id===t),x=new Map(i.nodes.map(v=>[v.id,v])),g=x.get(t),m=i.sensors?.find(v=>v.tag===n),p=m&&Dr(i,e,m),w=f&&e.flow10kSm3d[f.id],E=g&&e.pressureMPa[g.id],b=f?pc(f,e):null,M=f?[f.from,f.to]:i.pipes.filter(v=>v.from===t||v.to===t).map(v=>v.id);return Ke.createElement("aside",{className:"sn-panel sn-inspector","aria-label":"\u5BF9\u8C61\u5C5E\u6027"},Ke.createElement("header",{className:"sn-pane-head"},Ke.createElement("div",{className:"sn-tabs",role:"group","aria-label":"\u6A21\u578B\u9762\u677F"},Ke.createElement("button",{"aria-pressed":a==="properties",onClick:()=>l("properties")},Ke.createElement(Xe,{name:"properties"}),"\u5BF9\u8C61\u5C5E\u6027"),Ke.createElement("button",{"aria-pressed":a==="check",onClick:()=>l("check")},Ke.createElement(Xe,{name:"check"}),"\u6A21\u578B\u68C0\u67E5"))),a==="check"?Ke.createElement(Wp,{model:i,c:e,select:v=>{s(v),l("properties")}}):!f&&!g?Ke.createElement("p",{className:"sn-empty"},"\u8BF7\u9009\u62E9\u5143\u4EF6\u3001\u7BA1\u6BB5\u6216\u6D4B\u70B9\u3002"):Ke.createElement("div",{className:"sn-detail","aria-live":"polite"},Ke.createElement("div",{className:"sn-object-type"},Ke.createElement("code",{className:"sn-code"},t),Ke.createElement("small",null,f?"\u7BA1\u6BB5":_i[g?.type])),Ke.createElement("h3",null,f?x.get(f.from).name+" \u2014 "+x.get(f.to).name:g.name),h?Ke.createElement(Gp,{key:d,model:i,c:e,node:g,pipe:f,apply:o,close:()=>u(null)}):Ke.createElement(Ke.Fragment,null,Ke.createElement("button",{className:"sn-edit-params",onClick:()=>u(d)},Ke.createElement(Xe,{name:"adjustments"}),"\u7F16\u8F91\u53C2\u6570"),m&&Ke.createElement("section",{className:"sn-instrument"},Ke.createElement("h4",null,"\u6D4B\u70B9\u6821\u6838 ",Ke.createElement("code",null,m.tag)),Ke.createElement("dl",null,Ke.createElement(rn,{label:"\u6D4B\u91CF\u91CF"},$t[m.kind].name),Ke.createElement(rn,{label:"\u5B9E\u6D4B\u503C"},ks(p.measured?.value)," ",$t[m.kind].unit),Ke.createElement(rn,{label:"\u6A21\u578B\u503C"},ks(p.predicted)," ",$t[m.kind].unit),Ke.createElement(rn,{label:"\u504F\u5DEE"},ks(p.delta)," ",m.kind==="pressure"?"MPa":$t[m.kind].unit),Ke.createElement(rn,{label:"\u72B6\u6001"},p.status),Ke.createElement(rn,{label:"\u5B9E\u6D4B\u6765\u6E90"},p.measured?.source??"\u2014"))),Ke.createElement("div",{className:"sn-reading"},Ke.createElement("small",null,f?"\u7BA1\u6BB5\u6D41\u91CF":"\u8282\u70B9\u7EDD\u538B"),Ke.createElement("strong",null,f?w===null?"\u5F85\u5F55\u5165":Math.abs(w).toFixed(1):E===null?"\u5F85\u5F55\u5165":E.toFixed(2)," ",Ke.createElement("em",null,f?"\u4E07\u6807\u65B9/\u65E5":"MPa(a)"))),Ke.createElement("dl",null,f?Ke.createElement(Ke.Fragment,null,Ke.createElement(rn,{label:"\u6D41\u52A8\u65B9\u5411"},w===null?"\u5F85\u5F55\u5165\u6D41\u91CF":w?Vp(f,e).join(" \u2192 "):"\u505C\u6D41"),Ke.createElement(rn,{label:"\u516C\u79F0\u76F4\u5F84"},"DN ",f.dn),f.lengthM!=null&&Ke.createElement(rn,{label:"\u7BA1\u957F"},f.lengthM," m"),f.roughnessMm!=null&&Ke.createElement(rn,{label:"\u7EDD\u5BF9\u7C97\u7CD9\u5EA6"},f.roughnessMm," mm"),f.fromPort!=null&&Ke.createElement(rn,{label:"\u8D77\u70B9\u63A5\u53E3"},f.from," \xB7 ",f.fromPort+1),f.toPort!=null&&Ke.createElement(rn,{label:"\u7EC8\u70B9\u63A5\u53E3"},f.to," \xB7 ",f.toPort+1),Ke.createElement(rn,{label:"\u53C2\u8003\u8D77\u70B9\u7EDD\u538B"},e.pressureMPa[f.from]?.toFixed(2)??"\u2014"," MPa(a)"),Ke.createElement(rn,{label:"\u53C2\u8003\u7EC8\u70B9\u7EDD\u538B"},e.pressureMPa[f.to]?.toFixed(2)??"\u2014"," MPa(a)"),Ke.createElement(rn,{label:"\u8D77\u70B9\u51CF\u7EC8\u70B9"},b?.toFixed(2)??"\u2014"," MPa")):["\u4E1C\u5411\u5750\u6807","\u5317\u5411\u5750\u6807","\u9AD8\u7A0B"].map((v,S)=>Ke.createElement(rn,{key:v,label:v},g.enuM?g.enuM[S]+" m":"\u5F85\u5F55\u5165"))),Ke.createElement("h4",{className:"sn-link-title"},f?"\u5173\u8054\u8282\u70B9":"\u76F8\u8FDE\u7BA1\u6BB5"),Ke.createElement("div",{className:"sn-chips"},M.map(v=>Ke.createElement("button",{key:v,"aria-label":v+" \u2197",onClick:()=>s(v)},Ke.createElement("code",null,v),Ke.createElement(Xe,{name:"arrow"})))),g&&Ke.createElement("button",{className:"sn-manual",onClick:()=>r(g.type)},Ke.createElement(Xe,{name:"register"}),"\u67E5\u770B\u8BBE\u5907\u56FE\u4F8B"))))}var Kl=window.QwenPaw.host.React,Yp="surface-network.icon-schemes.v1",cu=[{id:"engineering",name:"\u5DE5\u827A\u7EBF\u7A3F"},{id:"tags",name:"\u4EE3\u53F7\u7B80\u56FE"},Fi],qp={selectedId:cu[0].id,custom:[]};function jp(){return{version:1,id:"my-icons",name:"\u6211\u7684\u56FE\u6807\u65B9\u6848",symbols:Object.fromEntries(Object.values(Gt).filter(i=>i.path).map(i=>[i.type,i.path]))}}function hu(i){let{version:e,id:t,name:n,symbols:s}=i??{};if(e!==1||typeof t!="string"||!/^[a-z][a-z0-9-]{0,39}$/.test(t)||cu.some(o=>o.id===t)||typeof n!="string"||!n.trim()||n.trim().length>40)throw Error("\u8BF7\u586B\u5199\u6709\u6548\u7684\u65B9\u6848\u7248\u672C\u3001\u7F16\u53F7\u548C\u540D\u79F0\u3002");if(!s||typeof s!="object"||Array.isArray(s))throw Error("\u8BF7\u5728 symbols \u4E2D\u586B\u5199\u8BBE\u5907\u7C7B\u578B\u548C SVG \u8DEF\u5F84\u3002");let r=Object.entries(s);if(!r.length)throw Error("\u65B9\u6848\u81F3\u5C11\u9700\u8981\u4E00\u4E2A\u8BBE\u5907\u56FE\u6807\u3002");for(let[o,a]of r){if(!Object.hasOwn(Gt,o))throw Error("\u672A\u77E5\u8BBE\u5907\u7C7B\u578B "+o);if(typeof a!="string"||a.length>8e3||!/^[Mm]\s*[-+.\d][MmZzLlHhVvCcSsQqTtAaEe\s\d+.,-]*$/.test(a.trim()))throw Error(o+" \u7684 SVG \u8DEF\u5F84\u6709\u8BEF\u3002")}return{version:e,id:t,name:n.trim(),symbols:Object.fromEntries(r)}}function Eb(){try{let i=JSON.parse(window.localStorage.getItem(Yp));if(!Array.isArray(i?.custom))return qp;let e=new Map;for(let t of i.custom)try{let n=hu(t);e.set(n.id,n)}catch{}return{selectedId:i.selectedId,custom:[...e.values()]}}catch{return qp}}function Zp(){let[i,e]=Kl.useState(Eb),[t,n]=Kl.useState(!0),s=Kl.useRef(i);Kl.useEffect(()=>{if(i!==s.current)try{window.localStorage.setItem(Yp,JSON.stringify(i)),n(!0)}catch{n(!1)}},[i]);let r=[...cu,...i.custom];return{options:r,current:r.find(o=>o.id===i.selectedId)??r[0],saved:t,select:o=>e(a=>({...a,selectedId:o})),add:o=>e(a=>{let l=a.custom.findIndex(u=>u.id===o.id),c=[...a.custom];return c[l===-1?c.length:l]=o,{selectedId:o.id,custom:c}})}}function uu(i,e){if(e===wh)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),i;if(e===br||e===Po){let t=i.getIndex();if(t===null){let o=[],a=i.getAttribute("position");if(a!==void 0){for(let l=0;l<a.count;l++)o.push(l);i.setIndex(o),t=i.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),i}let n=t.count-2,s=[];if(e===br)for(let o=1;o<=n;o++)s.push(t.getX(0)),s.push(t.getX(o)),s.push(t.getX(o+1));else for(let o=0;o<n;o++)o%2===0?(s.push(t.getX(o)),s.push(t.getX(o+1)),s.push(t.getX(o+2))):(s.push(t.getX(o+2)),s.push(t.getX(o+1)),s.push(t.getX(o)));s.length/3!==n&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.");let r=i.clone();return r.setIndex(s),r.clearGroups(),r}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",e),i}function Kp(i){let e=new Map,t=new Map,n=i.clone();return Jp(i,n,function(s,r){e.set(r,s),t.set(s,r)}),n.traverse(function(s){if(!s.isSkinnedMesh)return;let r=s,o=e.get(s),a=o.skeleton.bones;r.skeleton=o.skeleton.clone(),r.bindMatrix.copy(o.bindMatrix),r.skeleton.bones=a.map(function(l){return t.get(l)}),r.bind(r.skeleton,r.bindMatrix)}),n}function Jp(i,e,t){t(i,e);for(let n=0;n<i.children.length;n++)Jp(i.children[n],e.children[n],t)}var Jl=class extends di{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(t){return new vu(t)}),this.register(function(t){return new _u(t)}),this.register(function(t){return new Cu(t)}),this.register(function(t){return new Pu(t)}),this.register(function(t){return new Iu(t)}),this.register(function(t){return new bu(t)}),this.register(function(t){return new Mu(t)}),this.register(function(t){return new Su(t)}),this.register(function(t){return new wu(t)}),this.register(function(t){return new xu(t)}),this.register(function(t){return new Tu(t)}),this.register(function(t){return new yu(t)}),this.register(function(t){return new Au(t)}),this.register(function(t){return new Eu(t)}),this.register(function(t){return new mu(t)}),this.register(function(t){return new $l(t,pt.EXT_MESHOPT_COMPRESSION)}),this.register(function(t){return new $l(t,pt.KHR_MESHOPT_COMPRESSION)}),this.register(function(t){return new Ru(t)})}load(e,t,n,s){let r=this,o;if(this.resourcePath!=="")o=this.resourcePath;else if(this.path!==""){let c=ki.extractUrlBase(e);o=ki.resolveURL(c,this.path)}else o=ki.extractUrlBase(e);this.manager.itemStart(e);let a=function(c){s?s(c):console.error(c),r.manager.itemError(e),r.manager.itemEnd(e)},l=new pr(this.manager);l.setPath(this.path),l.setResponseType("arraybuffer"),l.setRequestHeader(this.requestHeader),l.setWithCredentials(this.withCredentials),l.load(e,function(c){try{r.parse(c,o,function(u){t(u),r.manager.itemEnd(e)},a)}catch(u){a(u)}},n,a)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,n,s){let r,o={},a={},l=new TextDecoder;if(typeof e=="string")r=JSON.parse(e);else if(e instanceof ArrayBuffer)if(l.decode(new Uint8Array(e,0,4))===nm){try{o[pt.KHR_BINARY_GLTF]=new Lu(e)}catch(d){s&&s(d);return}r=JSON.parse(o[pt.KHR_BINARY_GLTF].content)}else r=JSON.parse(l.decode(e));else r=e;if(r.asset===void 0||r.asset.version[0]<2){s&&s(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}let c=new Bu(r,{path:t||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});c.fileLoader.setRequestHeader(this.requestHeader);for(let u=0;u<this.pluginCallbacks.length;u++){let d=this.pluginCallbacks[u](c);d.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),a[d.name]=d,o[d.name]=!0}if(r.extensionsUsed)for(let u=0;u<r.extensionsUsed.length;++u){let d=r.extensionsUsed[u],h=r.extensionsRequired||[];switch(d){case pt.KHR_MATERIALS_UNLIT:o[d]=new gu;break;case pt.KHR_DRACO_MESH_COMPRESSION:o[d]=new Nu(r,this.dracoLoader);break;case pt.KHR_TEXTURE_TRANSFORM:o[d]=new Du;break;case pt.KHR_MESH_QUANTIZATION:o[d]=new Uu;break;default:h.indexOf(d)>=0&&a[d]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+d+'".')}}c.setExtensions(o),c.setPlugins(a),c.parse(n,s)}parseAsync(e,t){let n=this;return new Promise(function(s,r){n.parse(e,t,s,r)})}};function Ab(){let i={};return{get:function(e){return i[e]},add:function(e,t){i[e]=t},remove:function(e){delete i[e]},removeAll:function(){i={}}}}function Bt(i,e,t){let n=i.json.materials[e];return n.extensions&&n.extensions[t]?n.extensions[t]:null}var pt={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",KHR_MESHOPT_COMPRESSION:"KHR_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"},mu=class{constructor(e){this.parser=e,this.name=pt.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,t=this.parser.json.nodes||[];for(let n=0,s=t.length;n<s;n++){let r=t[n];r.extensions&&r.extensions[this.name]&&r.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,r.extensions[this.name].light)}}_loadLight(e){let t=this.parser,n="light:"+e,s=t.cache.get(n);if(s)return s;let r=t.json,l=((r.extensions&&r.extensions[this.name]||{}).lights||[])[e],c,u=new tt(16777215);l.color!==void 0&&u.setRGB(l.color[0],l.color[1],l.color[2],an);let d=l.range!==void 0?l.range:0;switch(l.type){case"directional":c=new jn(u),c.target.position.set(0,0,-1),c.add(c.target);break;case"point":c=new mo(u),c.distance=d;break;case"spot":c=new po(u),c.distance=d,l.spot=l.spot||{},l.spot.innerConeAngle=l.spot.innerConeAngle!==void 0?l.spot.innerConeAngle:0,l.spot.outerConeAngle=l.spot.outerConeAngle!==void 0?l.spot.outerConeAngle:Math.PI/4,c.angle=l.spot.outerConeAngle,c.penumbra=1-l.spot.innerConeAngle/l.spot.outerConeAngle,c.target.position.set(0,0,-1),c.add(c.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+l.type)}return c.position.set(0,0,0),yi(c,l),l.intensity!==void 0&&(c.intensity=l.intensity),c.name=t.createUniqueName(l.name||"light_"+e),s=Promise.resolve(c),t.cache.add(n,s),s}getDependency(e,t){if(e==="light")return this._loadLight(t)}createNodeAttachment(e){let t=this,n=this.parser,r=n.json.nodes[e],a=(r.extensions&&r.extensions[this.name]||{}).light;return a===void 0?null:this._loadLight(a).then(function(l){return n._getNodeRef(t.cache,a,l)})}},gu=class{constructor(){this.name=pt.KHR_MATERIALS_UNLIT}getMaterialType(){return wn}extendParams(e,t,n){let s=[];e.color=new tt(1,1,1),e.opacity=1;let r=t.pbrMetallicRoughness;if(r){if(Array.isArray(r.baseColorFactor)){let o=r.baseColorFactor;e.color.setRGB(o[0],o[1],o[2],an),e.opacity=o[3]}r.baseColorTexture!==void 0&&s.push(n.assignTexture(e,"map",r.baseColorTexture,Wt))}return Promise.all(s)}},xu=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);return n===null||n.emissiveStrength!==void 0&&(t.emissiveIntensity=n.emissiveStrength),Promise.resolve()}},vu=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];if(n.clearcoatFactor!==void 0&&(t.clearcoat=n.clearcoatFactor),n.clearcoatTexture!==void 0&&s.push(this.parser.assignTexture(t,"clearcoatMap",n.clearcoatTexture)),n.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=n.clearcoatRoughnessFactor),n.clearcoatRoughnessTexture!==void 0&&s.push(this.parser.assignTexture(t,"clearcoatRoughnessMap",n.clearcoatRoughnessTexture)),n.clearcoatNormalTexture!==void 0&&(s.push(this.parser.assignTexture(t,"clearcoatNormalMap",n.clearcoatNormalTexture)),n.clearcoatNormalTexture.scale!==void 0)){let r=n.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new Le(r,r)}return Promise.all(s)}},_u=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_DISPERSION}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);return n===null||(t.dispersion=n.dispersion!==void 0?n.dispersion:0),Promise.resolve()}},yu=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];return n.iridescenceFactor!==void 0&&(t.iridescence=n.iridescenceFactor),n.iridescenceTexture!==void 0&&s.push(this.parser.assignTexture(t,"iridescenceMap",n.iridescenceTexture)),n.iridescenceIor!==void 0&&(t.iridescenceIOR=n.iridescenceIor),t.iridescenceThicknessRange===void 0&&(t.iridescenceThicknessRange=[100,400]),n.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessRange[0]=n.iridescenceThicknessMinimum),n.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessRange[1]=n.iridescenceThicknessMaximum),n.iridescenceThicknessTexture!==void 0&&s.push(this.parser.assignTexture(t,"iridescenceThicknessMap",n.iridescenceThicknessTexture)),Promise.all(s)}},bu=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_SHEEN}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];if(t.sheenColor=new tt(0,0,0),t.sheenRoughness=0,t.sheen=1,n.sheenColorFactor!==void 0){let r=n.sheenColorFactor;t.sheenColor.setRGB(r[0],r[1],r[2],an)}return n.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=n.sheenRoughnessFactor),n.sheenColorTexture!==void 0&&s.push(this.parser.assignTexture(t,"sheenColorMap",n.sheenColorTexture,Wt)),n.sheenRoughnessTexture!==void 0&&s.push(this.parser.assignTexture(t,"sheenRoughnessMap",n.sheenRoughnessTexture)),Promise.all(s)}},Mu=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];return n.transmissionFactor!==void 0&&(t.transmission=n.transmissionFactor),n.transmissionTexture!==void 0&&s.push(this.parser.assignTexture(t,"transmissionMap",n.transmissionTexture)),Promise.all(s)}},Su=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_VOLUME}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];t.thickness=n.thicknessFactor!==void 0?n.thicknessFactor:0,n.thicknessTexture!==void 0&&s.push(this.parser.assignTexture(t,"thicknessMap",n.thicknessTexture)),t.attenuationDistance=n.attenuationDistance||1/0;let r=n.attenuationColor||[1,1,1];return t.attenuationColor=new tt().setRGB(r[0],r[1],r[2],an),Promise.all(s)}},wu=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_IOR}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);return n===null||(t.ior=n.ior!==void 0?n.ior:1.5,t.ior===0&&(t.ior=1e3)),Promise.resolve()}},Tu=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_SPECULAR}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];t.specularIntensity=n.specularFactor!==void 0?n.specularFactor:1,n.specularTexture!==void 0&&s.push(this.parser.assignTexture(t,"specularIntensityMap",n.specularTexture));let r=n.specularColorFactor||[1,1,1];return t.specularColor=new tt().setRGB(r[0],r[1],r[2],an),n.specularColorTexture!==void 0&&s.push(this.parser.assignTexture(t,"specularColorMap",n.specularColorTexture,Wt)),Promise.all(s)}},Eu=class{constructor(e){this.parser=e,this.name=pt.EXT_MATERIALS_BUMP}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];return t.bumpScale=n.bumpFactor!==void 0?n.bumpFactor:1,n.bumpTexture!==void 0&&s.push(this.parser.assignTexture(t,"bumpMap",n.bumpTexture)),Promise.all(s)}},Au=class{constructor(e){this.parser=e,this.name=pt.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){return Bt(this.parser,e,this.name)!==null?pn:null}extendMaterialParams(e,t){let n=Bt(this.parser,e,this.name);if(n===null)return Promise.resolve();let s=[];return n.anisotropyStrength!==void 0&&(t.anisotropy=n.anisotropyStrength),n.anisotropyRotation!==void 0&&(t.anisotropyRotation=n.anisotropyRotation),n.anisotropyTexture!==void 0&&s.push(this.parser.assignTexture(t,"anisotropyMap",n.anisotropyTexture)),Promise.all(s)}},Cu=class{constructor(e){this.parser=e,this.name=pt.KHR_TEXTURE_BASISU}loadTexture(e){let t=this.parser,n=t.json,s=n.textures[e];if(!s.extensions||!s.extensions[this.name])return null;let r=s.extensions[this.name],o=t.options.ktx2Loader;if(!o){if(n.extensionsRequired&&n.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return t.loadTextureImage(e,r.source,o)}},Pu=class{constructor(e){this.parser=e,this.name=pt.EXT_TEXTURE_WEBP}loadTexture(e){let t=this.name,n=this.parser,s=n.json,r=s.textures[e];if(!r.extensions||!r.extensions[t])return null;let o=r.extensions[t],a=s.images[o.source],l=n.textureLoader;if(a.uri){let c=n.options.manager.getHandler(a.uri);c!==null&&(l=c)}return n.loadTextureImage(e,o.source,l)}},Iu=class{constructor(e){this.parser=e,this.name=pt.EXT_TEXTURE_AVIF}loadTexture(e){let t=this.name,n=this.parser,s=n.json,r=s.textures[e];if(!r.extensions||!r.extensions[t])return null;let o=r.extensions[t],a=s.images[o.source],l=n.textureLoader;if(a.uri){let c=n.options.manager.getHandler(a.uri);c!==null&&(l=c)}return n.loadTextureImage(e,o.source,l)}},$l=class{constructor(e,t){this.name=t,this.parser=e}loadBufferView(e){let t=this.parser.json,n=t.bufferViews[e];if(n.extensions&&n.extensions[this.name]){let s=n.extensions[this.name],r=this.parser.getDependency("buffer",s.buffer),o=this.parser.options.meshoptDecoder;if(!o||!o.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return r.then(function(a){let l=s.byteOffset||0,c=s.byteLength||0,u=s.count,d=s.byteStride,h=new Uint8Array(a,l,c);return o.decodeGltfBufferAsync?o.decodeGltfBufferAsync(u,d,h,s.mode,s.filter).then(function(f){return f.buffer}):o.ready.then(function(){let f=new ArrayBuffer(u*d);return o.decodeGltfBuffer(new Uint8Array(f),u,d,h,s.mode,s.filter),f})})}else return null}},Ru=class{constructor(e){this.name=pt.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let t=this.parser.json,n=t.nodes[e];if(!n.extensions||!n.extensions[this.name]||n.mesh===void 0)return null;let s=t.meshes[n.mesh];for(let c of s.primitives)if(c.mode!==Bn.TRIANGLES&&c.mode!==Bn.TRIANGLE_STRIP&&c.mode!==Bn.TRIANGLE_FAN&&c.mode!==void 0)return null;let o=n.extensions[this.name].attributes,a=[],l={};for(let c in o)a.push(this.parser.getDependency("accessor",o[c]).then(u=>(l[c]=u,l[c])));return a.length<1?null:(a.push(this.parser.createNodeMesh(e)),Promise.all(a).then(c=>{let u=c.pop(),d=u.isGroup?u.children:[u],h=c[0].count,f=[];for(let x of d){let g=new rt,m=new L,p=new tn,w=new L(1,1,1),E=new Ss(x.geometry,x.material,h);for(let b=0;b<h;b++)l.TRANSLATION&&m.fromBufferAttribute(l.TRANSLATION,b),l.ROTATION&&p.fromBufferAttribute(l.ROTATION,b),l.SCALE&&w.fromBufferAttribute(l.SCALE,b),E.setMatrixAt(b,g.compose(m,p,w));for(let b in l)if(b==="_COLOR_0"){let M=l[b];E.instanceColor=new li(M.array,M.itemSize,M.normalized)}else b!=="TRANSLATION"&&b!=="ROTATION"&&b!=="SCALE"&&x.geometry.setAttribute(b,l[b]);It.prototype.copy.call(E,x),this.parser.assignFinalMaterial(E),f.push(E)}return u.isGroup?(u.clear(),u.add(...f),u):f[0]}))}},nm="glTF",Uo=12,$p={JSON:1313821514,BIN:5130562},Lu=class{constructor(e){this.name=pt.KHR_BINARY_GLTF,this.content=null,this.body=null;let t=new DataView(e,0,Uo),n=new TextDecoder;if(this.header={magic:n.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==nm)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");let s=this.header.length-Uo,r=new DataView(e,Uo),o=0;for(;o<s;){let a=r.getUint32(o,!0);o+=4;let l=r.getUint32(o,!0);if(o+=4,l===$p.JSON){let c=new Uint8Array(e,Uo+o,a);this.content=n.decode(c)}else if(l===$p.BIN){let c=Uo+o;this.body=e.slice(c,c+a)}o+=a}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}},Nu=class{constructor(e,t){if(!t)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=pt.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){let n=this.json,s=this.dracoLoader,r=e.extensions[this.name].bufferView,o=e.extensions[this.name].attributes,a={},l={},c={};for(let u in o){let d=Fu[u]||u.toLowerCase();a[d]=o[u]}for(let u in e.attributes){let d=Fu[u]||u.toLowerCase();if(o[u]!==void 0){let h=n.accessors[e.attributes[u]],f=Pr[h.componentType];c[d]=f.name,l[d]=h.normalized===!0}}return t.getDependency("bufferView",r).then(function(u){return new Promise(function(d,h){s.decodeDracoFile(u,function(f){for(let x in f.attributes){let g=f.attributes[x],m=l[x];m!==void 0&&(g.normalized=m)}d(f)},a,c,an,h)})})}},Du=class{constructor(){this.name=pt.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){return(t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0||(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),e.needsUpdate=!0),e}},Uu=class{constructor(){this.name=pt.KHR_MESH_QUANTIZATION}},Ql=class extends ui{constructor(e,t,n,s){super(e,t,n,s)}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,s=this.valueSize,r=e*s*3+s;for(let o=0;o!==s;o++)t[o]=n[r+o];return t}interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=a*2,c=a*3,u=s-t,d=(n-t)/u,h=d*d,f=h*d,x=e*c,g=x-c,m=-2*f+3*h,p=f-h,w=1-m,E=p-h+d;for(let b=0;b!==a;b++){let M=o[g+b+a],v=o[g+b+l]*u,S=o[x+b+a],y=o[x+b]*u;r[b]=w*M+E*v+m*S+p*y}return r}},Cb=new tn,ku=class extends Ql{interpolate_(e,t,n,s){let r=super.interpolate_(e,t,n,s);return Cb.fromArray(r).normalize().toArray(r),r}},Bn={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},Pr={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},Qp={9728:Ft,9729:Ot,9984:Ka,9985:xr,9986:Rs,9987:$n},em={33071:Dn,33648:sr,10497:Ji},du={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},Fu={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},ls={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},Pb={CUBICSPLINE:void 0,LINEAR:ys,STEP:_s},fu={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function Ib(i){return i.DefaultMaterial===void 0&&(i.DefaultMaterial=new Tn({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:qn})),i.DefaultMaterial}function Os(i,e,t){for(let n in t.extensions)i[n]===void 0&&(e.userData.gltfExtensions=e.userData.gltfExtensions||{},e.userData.gltfExtensions[n]=t.extensions[n])}function yi(i,e){e.extras!==void 0&&(typeof e.extras=="object"?Object.assign(i.userData,e.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+e.extras))}function Rb(i,e,t){let n=!1,s=!1,r=!1;for(let c=0,u=e.length;c<u;c++){let d=e[c];if(d.POSITION!==void 0&&(n=!0),d.NORMAL!==void 0&&(s=!0),d.COLOR_0!==void 0&&(r=!0),n&&s&&r)break}if(!n&&!s&&!r)return Promise.resolve(i);let o=[],a=[],l=[];for(let c=0,u=e.length;c<u;c++){let d=e[c];if(n){let h=d.POSITION!==void 0?t.getDependency("accessor",d.POSITION):i.attributes.position;o.push(h)}if(s){let h=d.NORMAL!==void 0?t.getDependency("accessor",d.NORMAL):i.attributes.normal;a.push(h)}if(r){let h=d.COLOR_0!==void 0?t.getDependency("accessor",d.COLOR_0):i.attributes.color;l.push(h)}}return Promise.all([Promise.all(o),Promise.all(a),Promise.all(l)]).then(function(c){let u=c[0],d=c[1],h=c[2];return n&&(i.morphAttributes.position=u),s&&(i.morphAttributes.normal=d),r&&(i.morphAttributes.color=h),i.morphTargetsRelative=!0,i})}function Lb(i,e){if(i.updateMorphTargets(),e.weights!==void 0)for(let t=0,n=e.weights.length;t<n;t++)i.morphTargetInfluences[t]=e.weights[t];if(e.extras&&Array.isArray(e.extras.targetNames)){let t=e.extras.targetNames;if(i.morphTargetInfluences.length===t.length){i.morphTargetDictionary={};for(let n=0,s=t.length;n<s;n++)i.morphTargetDictionary[t[n]]=n}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function Nb(i){let e,t=i.extensions&&i.extensions[pt.KHR_DRACO_MESH_COMPRESSION];if(t?e="draco:"+t.bufferView+":"+t.indices+":"+pu(t.attributes):e=i.indices+":"+pu(i.attributes)+":"+i.mode,i.targets!==void 0)for(let n=0,s=i.targets.length;n<s;n++)e+=":"+pu(i.targets[n]);return e}function pu(i){let e="",t=Object.keys(i).sort();for(let n=0,s=t.length;n<s;n++)e+=t[n]+":"+i[t[n]]+";";return e}function Ou(i){switch(i){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function Db(i){return i.search(/\.jpe?g($|\?)/i)>0||i.search(/^data\:image\/jpeg/)===0?"image/jpeg":i.search(/\.webp($|\?)/i)>0||i.search(/^data\:image\/webp/)===0?"image/webp":i.search(/\.ktx2($|\?)/i)>0||i.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}var Ub=new rt,Bu=class{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new Ab,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let n=!1,s=-1,r=!1,o=-1;if(typeof navigator<"u"&&typeof navigator.userAgent<"u"){let a=navigator.userAgent;n=/^((?!chrome|android).)*safari/i.test(a)===!0;let l=a.match(/Version\/(\d+)/);s=n&&l?parseInt(l[1],10):-1,r=a.indexOf("Firefox")>-1,o=r?a.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||n&&s<17||r&&o<98?this.textureLoader=new ho(this.options.manager):this.textureLoader=new xo(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new pr(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){let n=this,s=this.json,r=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(o){return o._markDefs&&o._markDefs()}),Promise.all(this._invokeAll(function(o){return o.beforeRoot&&o.beforeRoot()})).then(function(){return Promise.all([n.getDependencies("scene"),n.getDependencies("animation"),n.getDependencies("camera")])}).then(function(o){let a={scene:o[0][s.scene||0],scenes:o[0],animations:o[1],cameras:o[2],asset:s.asset,parser:n,userData:{}};return Os(r,a,s),yi(a,s),Promise.all(n._invokeAll(function(l){return l.afterRoot&&l.afterRoot(a)})).then(function(){for(let l of a.scenes)l.updateMatrixWorld();e(a)})}).catch(t)}_markDefs(){let e=this.json.nodes||[],t=this.json.skins||[],n=this.json.meshes||[];for(let s=0,r=t.length;s<r;s++){let o=t[s].joints;for(let a=0,l=o.length;a<l;a++)e[o[a]].isBone=!0}for(let s=0,r=e.length;s<r;s++){let o=e[s];o.mesh!==void 0&&(this._addNodeRef(this.meshCache,o.mesh),o.skin!==void 0&&(n[o.mesh].isSkinnedMesh=!0)),o.camera!==void 0&&this._addNodeRef(this.cameraCache,o.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,n){if(e.refs[t]<=1)return n;let s=n.clone(),r=(o,a)=>{let l=this.associations.get(o);l!=null&&this.associations.set(a,l);for(let[c,u]of o.children.entries())r(u,a.children[c])};return r(n,s),s.name+="_instance_"+e.uses[t]++,s}_invokeOne(e){let t=Object.values(this.plugins);t.push(this);for(let n=0;n<t.length;n++){let s=e(t[n]);if(s)return s}return null}_invokeAll(e){let t=Object.values(this.plugins);t.unshift(this);let n=[];for(let s=0;s<t.length;s++){let r=e(t[s]);r&&n.push(r)}return n}getDependency(e,t){let n=e+":"+t,s=this.cache.get(n);if(!s){switch(e){case"scene":s=this.loadScene(t);break;case"node":s=this._invokeOne(function(r){return r.loadNode&&r.loadNode(t)});break;case"mesh":s=this._invokeOne(function(r){return r.loadMesh&&r.loadMesh(t)});break;case"accessor":s=this.loadAccessor(t);break;case"bufferView":s=this._invokeOne(function(r){return r.loadBufferView&&r.loadBufferView(t)});break;case"buffer":s=this.loadBuffer(t);break;case"material":s=this._invokeOne(function(r){return r.loadMaterial&&r.loadMaterial(t)});break;case"texture":s=this._invokeOne(function(r){return r.loadTexture&&r.loadTexture(t)});break;case"skin":s=this.loadSkin(t);break;case"animation":s=this._invokeOne(function(r){return r.loadAnimation&&r.loadAnimation(t)});break;case"camera":s=this.loadCamera(t);break;default:if(s=this._invokeOne(function(r){return r!=this&&r.getDependency&&r.getDependency(e,t)}),!s)throw new Error("Unknown type: "+e);break}this.cache.add(n,s)}return s}getDependencies(e){let t=this.cache.get(e);if(!t){let n=this,s=this.json[e+(e==="mesh"?"es":"s")]||[];t=Promise.all(s.map(function(r,o){return n.getDependency(e,o)})),this.cache.add(e,t)}return t}loadBuffer(e){let t=this.json.buffers[e],n=this.fileLoader;if(t.type&&t.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+t.type+" buffer type is not supported.");if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[pt.KHR_BINARY_GLTF].body);let s=this.options;return new Promise(function(r,o){n.load(ki.resolveURL(t.uri,s.path),r,void 0,function(){o(new Error('THREE.GLTFLoader: Failed to load buffer "'+t.uri+'".'))})})}loadBufferView(e){let t=this.json.bufferViews[e];return this.getDependency("buffer",t.buffer).then(function(n){let s=t.byteLength||0,r=t.byteOffset||0;return n.slice(r,r+s)})}loadAccessor(e){let t=this,n=this.json,s=this.json.accessors[e];if(s.bufferView===void 0&&s.sparse===void 0){let o=du[s.type],a=Pr[s.componentType],l=s.normalized===!0,c=new a(s.count*o);return Promise.resolve(new Ht(c,o,l))}let r=[];return s.bufferView!==void 0?r.push(this.getDependency("bufferView",s.bufferView)):r.push(null),s.sparse!==void 0&&(r.push(this.getDependency("bufferView",s.sparse.indices.bufferView)),r.push(this.getDependency("bufferView",s.sparse.values.bufferView))),Promise.all(r).then(function(o){let a=o[0],l=du[s.type],c=Pr[s.componentType],u=c.BYTES_PER_ELEMENT,d=u*l,h=s.byteOffset||0,f=s.bufferView!==void 0?n.bufferViews[s.bufferView].byteStride:void 0,x=s.normalized===!0,g,m;if(f&&f!==d){let p=Math.floor(h/f),w="InterleavedBuffer:"+s.bufferView+":"+s.componentType+":"+p+":"+s.count,E=t.cache.get(w);E||(g=new c(a,p*f,s.count*f/u),E=new Pi(g,f/u),t.cache.add(w,E)),m=new oi(E,l,h%f/u,x)}else a===null?g=new c(s.count*l):g=new c(a,h,s.count*l),m=new Ht(g,l,x);if(s.sparse!==void 0){let p=du.SCALAR,w=Pr[s.sparse.indices.componentType],E=s.sparse.indices.byteOffset||0,b=s.sparse.values.byteOffset||0,M=new w(o[1],E,s.sparse.count*p),v=new c(o[2],b,s.sparse.count*l);a!==null&&(m=new Ht(m.array.slice(),m.itemSize,m.normalized)),m.normalized=!1;for(let S=0,y=M.length;S<y;S++){let T=M[S];if(m.setX(T,v[S*l]),l>=2&&m.setY(T,v[S*l+1]),l>=3&&m.setZ(T,v[S*l+2]),l>=4&&m.setW(T,v[S*l+3]),l>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}m.normalized=x}return m})}loadTexture(e){let t=this.json,n=this.options,r=t.textures[e].source,o=t.images[r],a=this.textureLoader;if(o.uri){let l=n.manager.getHandler(o.uri);l!==null&&(a=l)}return this.loadTextureImage(e,r,a)}loadTextureImage(e,t,n){let s=this,r=this.json,o=r.textures[e],a=r.images[t],l=(a.uri||a.bufferView)+":"+o.sampler;if(this.textureCache[l])return this.textureCache[l];let c=this.loadImageSource(t,n).then(function(u){u.flipY=!1,u.name=o.name||a.name||"",u.name===""&&typeof a.uri=="string"&&a.uri.startsWith("data:image/")===!1&&(u.name=a.uri);let h=(r.samplers||{})[o.sampler]||{};return u.magFilter=Qp[h.magFilter]||Ot,u.minFilter=Qp[h.minFilter]||$n,u.wrapS=em[h.wrapS]||Ji,u.wrapT=em[h.wrapT]||Ji,u.generateMipmaps=!u.isCompressedTexture&&u.minFilter!==Ft&&u.minFilter!==Ot,s.associations.set(u,{textures:e}),u}).catch(function(){return null});return this.textureCache[l]=c,c}loadImageSource(e,t){let n=this,s=this.json,r=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(d=>d.clone());let o=s.images[e],a=self.URL||self.webkitURL,l=o.uri||"",c=!1;if(o.bufferView!==void 0)l=n.getDependency("bufferView",o.bufferView).then(function(d){c=!0;let h=new Blob([d],{type:o.mimeType});return l=a.createObjectURL(h),l});else if(o.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+e+" is missing URI and bufferView");let u=Promise.resolve(l).then(function(d){return new Promise(function(h,f){let x=h;t.isImageBitmapLoader===!0&&(x=function(g){let m=new Zt(g);m.needsUpdate=!0,h(m)}),t.load(ki.resolveURL(d,r.path),x,void 0,f)})}).then(function(d){return c===!0&&a.revokeObjectURL(l),yi(d,o),d.userData.mimeType=o.mimeType||Db(o.uri),d}).catch(function(d){throw console.error("THREE.GLTFLoader: Couldn't load texture",l),d});return this.sourceCache[e]=u,u}assignTexture(e,t,n,s){let r=this;return this.getDependency("texture",n.index).then(function(o){if(!o)return null;if(n.texCoord!==void 0&&n.texCoord>0&&(o=o.clone(),o.channel=n.texCoord),r.extensions[pt.KHR_TEXTURE_TRANSFORM]){let a=n.extensions!==void 0?n.extensions[pt.KHR_TEXTURE_TRANSFORM]:void 0;if(a){let l=r.associations.get(o);o=r.extensions[pt.KHR_TEXTURE_TRANSFORM].extendTexture(o,a),r.associations.set(o,l)}}return s!==void 0&&(o.colorSpace=s),e[t]=o,o})}assignFinalMaterial(e){let t=e.geometry,n=e.material,s=t.attributes.tangent===void 0,r=t.attributes.color!==void 0,o=t.attributes.normal===void 0;if(e.isPoints){let a="PointsMaterial:"+n.uuid,l=this.cache.get(a);l||(l=new dr,fn.prototype.copy.call(l,n),l.color.copy(n.color),l.map=n.map,l.sizeAttenuation=!1,this.cache.add(a,l)),n=l}else if(e.isLine){let a="LineBasicMaterial:"+n.uuid,l=this.cache.get(a);l||(l=new ws,fn.prototype.copy.call(l,n),l.color.copy(n.color),l.map=n.map,this.cache.add(a,l)),n=l}if(s||r||o){let a="ClonedMaterial:"+n.uuid+":";s&&(a+="derivative-tangents:"),r&&(a+="vertex-colors:"),o&&(a+="flat-shading:");let l=this.cache.get(a);l||(l=n.clone(),r&&(l.vertexColors=!0),o&&(l.flatShading=!0),s&&(l.normalScale&&(l.normalScale.y*=-1),l.clearcoatNormalScale&&(l.clearcoatNormalScale.y*=-1)),this.cache.add(a,l),this.associations.set(l,this.associations.get(n))),n=l}e.material=n}getMaterialType(){return Tn}loadMaterial(e){let t=this,n=this.json,s=this.extensions,r=n.materials[e],o,a={},l=r.extensions||{},c=[];if(l[pt.KHR_MATERIALS_UNLIT]){let d=s[pt.KHR_MATERIALS_UNLIT];o=d.getMaterialType(),c.push(d.extendParams(a,r,t))}else{let d=r.pbrMetallicRoughness||{};if(a.color=new tt(1,1,1),a.opacity=1,Array.isArray(d.baseColorFactor)){let h=d.baseColorFactor;a.color.setRGB(h[0],h[1],h[2],an),a.opacity=h[3]}d.baseColorTexture!==void 0&&c.push(t.assignTexture(a,"map",d.baseColorTexture,Wt)),a.metalness=d.metallicFactor!==void 0?d.metallicFactor:1,a.roughness=d.roughnessFactor!==void 0?d.roughnessFactor:1,d.metallicRoughnessTexture!==void 0&&(c.push(t.assignTexture(a,"metalnessMap",d.metallicRoughnessTexture)),c.push(t.assignTexture(a,"roughnessMap",d.metallicRoughnessTexture))),o=this._invokeOne(function(h){return h.getMaterialType&&h.getMaterialType(e)}),c.push(Promise.all(this._invokeAll(function(h){return h.extendMaterialParams&&h.extendMaterialParams(e,a)})))}r.doubleSided===!0&&(a.side=gn);let u=r.alphaMode||fu.OPAQUE;if(u===fu.BLEND?(a.transparent=!0,a.depthWrite=!1):(a.transparent=!1,u===fu.MASK&&(a.alphaTest=r.alphaCutoff!==void 0?r.alphaCutoff:.5)),r.normalTexture!==void 0&&o!==wn&&(c.push(t.assignTexture(a,"normalMap",r.normalTexture)),a.normalScale=new Le(1,1),r.normalTexture.scale!==void 0)){let d=r.normalTexture.scale;a.normalScale.set(d,d)}if(r.occlusionTexture!==void 0&&o!==wn&&(c.push(t.assignTexture(a,"aoMap",r.occlusionTexture)),r.occlusionTexture.strength!==void 0&&(a.aoMapIntensity=r.occlusionTexture.strength)),r.emissiveFactor!==void 0&&o!==wn){let d=r.emissiveFactor;a.emissive=new tt().setRGB(d[0],d[1],d[2],an)}return r.emissiveTexture!==void 0&&o!==wn&&c.push(t.assignTexture(a,"emissiveMap",r.emissiveTexture,Wt)),Promise.all(c).then(function(){let d=new o(a);return r.name&&(d.name=r.name),yi(d,r),t.associations.set(d,{materials:e}),r.extensions&&Os(s,d,r),d})}createUniqueName(e){let t=Ct.sanitizeNodeName(e||"");return t in this.nodeNamesUsed?t+"_"+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){let t=this,n=this.extensions,s=this.primitiveCache;function r(a){return n[pt.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(a,t).then(function(l){return tm(l,a,t)})}let o=[];for(let a=0,l=e.length;a<l;a++){let c=e[a],u=Nb(c),d=s[u];if(d)o.push(d.promise);else{let h;c.extensions&&c.extensions[pt.KHR_DRACO_MESH_COMPRESSION]?h=r(c):h=tm(new Lt,c,t),s[u]={primitive:c,promise:h},o.push(h)}}return Promise.all(o)}loadMesh(e){let t=this,n=this.json,s=this.extensions,r=n.meshes[e],o=r.primitives,a=[];for(let l=0,c=o.length;l<c;l++){let u=o[l].material===void 0?Ib(this.cache):this.getDependency("material",o[l].material);a.push(u)}return a.push(t.loadGeometries(o)),Promise.all(a).then(function(l){let c=l.slice(0,l.length-1),u=l[l.length-1],d=[];for(let f=0,x=u.length;f<x;f++){let g=u[f],m=o[f],p,w=c[f];if(m.mode===Bn.TRIANGLES||m.mode===Bn.TRIANGLE_STRIP||m.mode===Bn.TRIANGLE_FAN||m.mode===void 0)p=r.isSkinnedMesh===!0?new Jr(g,w):new wt(g,w),p.isSkinnedMesh===!0&&p.normalizeSkinWeights(),m.mode===Bn.TRIANGLE_STRIP?p.geometry=uu(p.geometry,Po):m.mode===Bn.TRIANGLE_FAN&&(p.geometry=uu(p.geometry,br));else if(m.mode===Bn.LINES)p=new es(g,w);else if(m.mode===Bn.LINE_STRIP)p=new Ts(g,w);else if(m.mode===Bn.LINE_LOOP)p=new Qr(g,w);else if(m.mode===Bn.POINTS)p=new Es(g,w);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+m.mode);Object.keys(p.geometry.morphAttributes).length>0&&Lb(p,r),p.name=t.createUniqueName(r.name||"mesh_"+e),yi(p,r),m.extensions&&Os(s,p,m),t.assignFinalMaterial(p),d.push(p)}for(let f=0,x=d.length;f<x;f++)t.associations.set(d[f],{meshes:e,primitives:f});if(d.length===1)return r.extensions&&Os(s,d[0],r),d[0];let h=new Kt;r.extensions&&Os(s,h,r),t.associations.set(h,{meshes:e});for(let f=0,x=d.length;f<x;f++)h.add(d[f]);return h})}loadCamera(e){let t,n=this.json.cameras[e],s=n[n.type];if(!s){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return n.type==="perspective"?t=new Dt(Ls.radToDeg(s.yfov),s.aspectRatio||1,s.znear||1,s.zfar||2e6):n.type==="orthographic"&&(t=new Fn(-s.xmag,s.xmag,s.ymag,-s.ymag,s.znear,s.zfar)),n.name&&(t.name=this.createUniqueName(n.name)),yi(t,n),Promise.resolve(t)}loadSkin(e){let t=this.json.skins[e],n=[];for(let s=0,r=t.joints.length;s<r;s++)n.push(this._loadNodeShallow(t.joints[s]));return t.inverseBindMatrices!==void 0?n.push(this.getDependency("accessor",t.inverseBindMatrices)):n.push(null),Promise.all(n).then(function(s){let r=s.pop(),o=s,a=[],l=[];for(let c=0,u=o.length;c<u;c++){let d=o[c];if(d){a.push(d);let h=new rt;r!==null&&h.fromArray(r.array,c*16),l.push(h)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',t.joints[c])}return new $r(a,l)})}loadAnimation(e){let t=this.json,n=this,s=t.animations[e],r=s.name?s.name:"animation_"+e,o=[],a=[],l=[],c=[],u=[];for(let d=0,h=s.channels.length;d<h;d++){let f=s.channels[d],x=s.samplers[f.sampler],g=f.target,m=g.node,p=s.parameters!==void 0?s.parameters[x.input]:x.input,w=s.parameters!==void 0?s.parameters[x.output]:x.output;g.node!==void 0&&(o.push(this.getDependency("node",m)),a.push(this.getDependency("accessor",p)),l.push(this.getDependency("accessor",w)),c.push(x),u.push(g))}return Promise.all([Promise.all(o),Promise.all(a),Promise.all(l),Promise.all(c),Promise.all(u)]).then(function(d){let h=d[0],f=d[1],x=d[2],g=d[3],m=d[4],p=[];for(let E=0,b=h.length;E<b;E++){let M=h[E],v=f[E],S=x[E],y=g[E],T=m[E];if(M===void 0)continue;M.updateMatrix&&M.updateMatrix();let R=n._createAnimationTracks(M,v,S,y,T);if(R)for(let P=0;P<R.length;P++)p.push(R[P])}let w=new co(r,void 0,p);return yi(w,s),w})}createNodeMesh(e){let t=this.json,n=this,s=t.nodes[e];return s.mesh===void 0?null:n.getDependency("mesh",s.mesh).then(function(r){let o=n._getNodeRef(n.meshCache,s.mesh,r);return s.weights!==void 0&&o.traverse(function(a){if(a.isMesh)for(let l=0,c=s.weights.length;l<c;l++)a.morphTargetInfluences[l]=s.weights[l]}),o})}loadNode(e){let t=this.json,n=this,s=t.nodes[e],r=n._loadNodeShallow(e),o=[],a=s.children||[];for(let c=0,u=a.length;c<u;c++)o.push(n.getDependency("node",a[c]));let l=s.skin===void 0?Promise.resolve(null):n.getDependency("skin",s.skin);return Promise.all([r,Promise.all(o),l]).then(function(c){let u=c[0],d=c[1],h=c[2];h!==null&&u.traverse(function(f){f.isSkinnedMesh&&f.bind(h,Ub)});for(let f=0,x=d.length;f<x;f++)u.add(d[f]);if(u.userData.pivot!==void 0&&d.length>0){let f=u.userData.pivot,x=d[0];u.pivot=new L().fromArray(f),u.position.x-=f[0],u.position.y-=f[1],u.position.z-=f[2],x.position.set(0,0,0),delete u.userData.pivot}return u})}_loadNodeShallow(e){let t=this.json,n=this.extensions,s=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let r=t.nodes[e],o=r.name?s.createUniqueName(r.name):"",a=[],l=s._invokeOne(function(c){return c.createNodeMesh&&c.createNodeMesh(e)});return l&&a.push(l),r.camera!==void 0&&a.push(s.getDependency("camera",r.camera).then(function(c){return s._getNodeRef(s.cameraCache,r.camera,c)})),s._invokeAll(function(c){return c.createNodeAttachment&&c.createNodeAttachment(e)}).forEach(function(c){a.push(c)}),this.nodeCache[e]=Promise.all(a).then(function(c){let u;if(r.isBone===!0?u=new ur:c.length>1?u=new Kt:c.length===1?u=c[0]:u=new It,u!==c[0])for(let d=0,h=c.length;d<h;d++)u.add(c[d]);if(r.name&&(u.userData.name=r.name,u.name=o),yi(u,r),r.extensions&&Os(n,u,r),r.matrix!==void 0){let d=new rt;d.fromArray(r.matrix),u.applyMatrix4(d)}else r.translation!==void 0&&u.position.fromArray(r.translation),r.rotation!==void 0&&u.quaternion.fromArray(r.rotation),r.scale!==void 0&&u.scale.fromArray(r.scale);if(!s.associations.has(u))s.associations.set(u,{});else if(r.mesh!==void 0&&s.meshCache.refs[r.mesh]>1){let d=s.associations.get(u);s.associations.set(u,{...d})}return s.associations.get(u).nodes=e,u}),this.nodeCache[e]}loadScene(e){let t=this.extensions,n=this.json.scenes[e],s=this,r=new Kt;n.name&&(r.name=s.createUniqueName(n.name)),yi(r,n),n.extensions&&Os(t,r,n);let o=n.nodes||[],a=[];for(let l=0,c=o.length;l<c;l++)a.push(s.getDependency("node",o[l]));return Promise.all(a).then(function(l){for(let u=0,d=l.length;u<d;u++){let h=l[u];h.parent!==null?r.add(Kp(h)):r.add(h)}let c=u=>{let d=new Map;for(let[h,f]of s.associations)(h instanceof fn||h instanceof Zt)&&d.set(h,f);return u.traverse(h=>{let f=s.associations.get(h);f!=null&&d.set(h,f)}),d};return s.associations=c(r),r})}_createAnimationTracks(e,t,n,s,r){let o=[],a=e.name?e.name:e.uuid,l=[];function c(f){f.morphTargetInfluences&&l.push(f.name?f.name:f.uuid)}ls[r.path]===ls.weights?(c(e),e.isGroup&&e.children.forEach(c)):l.push(a);let u;switch(ls[r.path]){case ls.weights:u=Li;break;case ls.rotation:u=Ni;break;case ls.translation:case ls.scale:u=ts;break;default:switch(n.itemSize){case 1:u=Li;break;case 2:case 3:default:u=ts;break}break}let d=s.interpolation!==void 0?Pb[s.interpolation]:ys,h=this._getArrayFromAccessor(n);for(let f=0,x=l.length;f<x;f++){let g=new u(l[f]+"."+ls[r.path],t.array,h,d);s.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(g),o.push(g)}return o}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){let n=Ou(t.constructor),s=new Float32Array(t.length);for(let r=0,o=t.length;r<o;r++)s[r]=t[r]*n;t=s}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(n){let s=this instanceof Ni?ku:Ql;return new s(this.times,this.values,this.getValueSize()/3,n)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function kb(i,e,t){let n=e.attributes,s=new Rt;if(n.POSITION!==void 0){let a=t.json.accessors[n.POSITION],l=a.min,c=a.max;if(l!==void 0&&c!==void 0){if(s.set(new L(l[0],l[1],l[2]),new L(c[0],c[1],c[2])),a.normalized){let u=Ou(Pr[a.componentType]);s.min.multiplyScalar(u),s.max.multiplyScalar(u)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;let r=e.targets;if(r!==void 0){let a=new L,l=new L;for(let c=0,u=r.length;c<u;c++){let d=r[c];if(d.POSITION!==void 0){let h=t.json.accessors[d.POSITION],f=h.min,x=h.max;if(f!==void 0&&x!==void 0){if(l.setX(Math.max(Math.abs(f[0]),Math.abs(x[0]))),l.setY(Math.max(Math.abs(f[1]),Math.abs(x[1]))),l.setZ(Math.max(Math.abs(f[2]),Math.abs(x[2]))),h.normalized){let g=Ou(Pr[h.componentType]);l.multiplyScalar(g)}a.max(l)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}s.expandByVector(a)}i.boundingBox=s;let o=new nn;s.getCenter(o.center),o.radius=s.min.distanceTo(s.max)/2,i.boundingSphere=o}function tm(i,e,t){let n=e.attributes,s=[];function r(o,a){return t.getDependency("accessor",o).then(function(l){i.setAttribute(a,l)})}for(let o in n){let a=Fu[o]||o.toLowerCase();a in i.attributes||s.push(r(n[o],a))}if(e.indices!==void 0&&!i.index){let o=t.getDependency("accessor",e.indices).then(function(a){i.setIndex(a)});s.push(o)}return ft.workingColorSpace!==an&&"COLOR_0"in n&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${ft.workingColorSpace}" not supported.`),yi(i,e),kb(i,e,t),Promise.all(s).then(function(){return e.targets!==void 0?Rb(i,e.targets,t):i})}function im(i){let e=new Kt,t=8885914,n=4283751,s=3622476,r=5533300,o=9663302,a=10768954,l=new Map;function c(v,S,y,T,R){l.has(S)||l.set(S,new Tn({color:S,metalness:.25,roughness:.49}));let P=new wt(v,l.get(S));return P.position.set(y,T,R),e.add(P),P}function u(v,S,y,T,R,P,I=n){return c(new ci(T,R,P),I,v,S,y)}function d(v,S,y,T=t,R=y){let P=new L(...v),I=new L(...S).sub(P),N=c(new hi(R,y,I.length(),24),T,0,0,0);return N.position.copy(P).addScaledVector(I,.5),N.quaternion.setFromUnitVectors(new L(0,1,0),I.normalize()),N}function h(v,S,y=.26,T=0,R=0,P=t){return d([v,T,R],[S,T,R],y,P)}function f(v,S,y,T,R,P=t){return d([v,y,S],[v,T,S],R,P)}function x(v,S,y,T,R=n,P=[1,1,1]){let I=c(new oo(T,24,16),R,v,S,y);return I.scale.set(...P),I}function g(v,S=.48,y=0,T=0){h(v-.065,v+.065,S,y,T,n);for(let R=0;R<8;R++){let P=R*Math.PI/4;h(v-.09,v+.09,.043,y+Math.sin(P)*S*.78,T+Math.cos(P)*S*.78,s)}}function m(){h(-1.65,1.65),g(-1.48),g(1.48)}function p(v,S,y,T=.48){let R=c(new As(T,.06,8,32),a,v,S,y);R.rotation.x=Math.PI/2;for(let P=0;P<3;P++){let I=P*2*Math.PI/3;d([v,S,y],[v+T*Math.cos(I),S,y+T*Math.sin(I)],.035,a)}}function w(){for(let v of[-.85,.85])u(v,-.73,0,.26,.55,.88,s)}function E(v,S,y=t){f(0,0,-.48,v,S,y),x(0,v,0,S,y,[1,.45,1]),x(0,-.48,0,S,y,[1,.45,1]);for(let T of[-1,1])for(let R of[-1,1])u(T*S*.56,-.88,R*S*.56,.12,.7,.12,s);h(-1.45,-S*.85,.18,-.05),g(-1.36,.31,-.05),f(0,0,v+.15*S,v+.65*S,.17),h(0,1.45,.16,v+.65*S)}function b(v,S,y){h(v-.65,v+.65,.44,S,y,n);for(let T=0;T<8;T++)h(v-.56+T*.15,v-.51+T*.15,.48,S,y,s);u(v,S+.48,y,.43,.2,.36,n)}function M(v,S,y,T=t){let R=d([v,S,y-.12],[v,S,y+.12],.38,s);return d([v,S,y+.12],[v,S,y+.14],.315,T),d([v,S,y+.16],[v+.19,S+.14,y+.16],.023,s),R}switch(i){case"pipe":h(-1.65,1.65,.31);break;case"elbow":{let v=new fr(new L(-1.55,0,0),new L(.25,0,0),new L(.45,0,.15),new L(.45,0,1.65));c(new ao(v,28,.29,20,!1),t,0,0,0);break}case"tee":case"cross":h(-1.65,1.65,.32),d([0,0,i==="cross"?-1.25:0],[0,0,1.25],.3);break;case"reducer":h(-1.5,-.65,.49),d([-.65,0,0],[.65,0,0],.49,t,.24),h(.65,1.5,.24);break;case"flange":m(),g(-.09,.59),g(.09,.59);break;case"blind":h(-1.45,0,.36),g(-.08,.68),g(.08,.68);break;case"well":f(0,0,-1,1.32,.34,n);for(let v of[-.65,-.22,.46,1])f(0,0,v,v+.13,.54,t);for(let v of[.18,.8])h(-1.1,1.18,.24,v,0,n),g(-.8,.37,v),g(.8,.37,v);f(0,0,1.32,1.59,.12),p(0,1.62,0);break;case"manifold":h(-1.65,1.65,.41),w();for(let v of[-1,0,1])d([v,0,0],[v,0,.99],.21),f(v,.61,0,.64,.13),p(v,.66,.61,.25);g(-1.54,.58),g(1.54,.58);break;case"station":case"terminal":u(0,-.57,0,3.35,.19,1.99,s);for(let v of[-.52,.52])h(-1.6,1.6,.18,0,v),g(-1.28,.31,0,v),g(1.28,.31,0,v),i==="terminal"?(f(.2,v,0,.62,.08),M(.2,.84,v)):(x(-.4,.01,v,.37),f(-.4,v,.17,.55,.1),p(-.4,.56,v,.29));d([-1.5,0,-.52],[-1.5,0,.52],.2),d([1.5,0,-.52],[1.5,0,.52],.2);break;case"gate":case"globe":case"ball":case"choke":case"regulator":case"check":case"esd":case"relief":if(i==="relief"){h(-1.6,0,.29),f(0,0,0,.85,.3),h(0,1.3,.26,.67),f(0,0,.64,1.37,.29,a),g(1.2,.4,.67);break}if(m(),i==="gate"?u(0,.13,0,.78,.83,.69,n):x(0,.02,0,i==="ball"?.62:.5,n,i==="globe"?[1.35,.9,1]:[1,1,1]),i==="check"){f(0,0,.24,.59,.43);break}f(0,0,.28,.66,.28,n),f(0,0,.66,1,.085),i==="ball"?u(.38,1,0,1.05,.11,.19,o):i==="esd"?(u(0,1.03,0,1.25,.54,.61,o),u(.57,1.34,0,.44,.32,.42,s)):i==="regulator"?(x(0,1.02,0,.62,o,[1,.43,1]),d([1.08,0,.1],[1.08,.84,.1],.04),h(.35,1.08,.04,.84,.1)):i==="choke"?(d([0,.4,0],[.56,1.16,0],.16),p(.56,1.16,0,.31)):p(0,1,0);break;case"separator":case"dehydrator":case"filter":{let v=i==="dehydrator"?2.1:i==="separator"?1.13:.8,S=i==="filter"?.62:.7;if(E(v,S),i==="filter")f(0,0,v-.02,v+.11,S*1.13,s),f(0,0,v+.11,v+.19,S*1.12);else if(i==="dehydrator"){for(let y of[-.2,.2])f(y,S+.1,-.65,v+.25,.035,s);for(let y=-.57;y<v+.24;y+=.22)h(-.2,.2,.027,y,S+.1,s)}else f(.62,.32,-.22,.86,.074,o),f(0,0,-1,-.5,.11);break}case"heater":u(0,.05,0,2.8,1.52,1.15,n),f(.92,0,.8,1.78,.19,s);for(let v of[-.9,-.34,.22])x(v,0,.6,.2,s,[1,1,.4]);w();break;case"cooler":u(0,0,0,3,.47,1.72,t);for(let v=-1.3;v<=1.31;v+=.18)u(v,.25,0,.035,.06,1.58,s);for(let v of[-.72,.72]){f(v,0,.27,.47,.58,n);for(let S=0;S<3;S++){let y=u(v,.49,0,.98,.05,.13,s);y.rotation.y=S*Math.PI/3}}w();break;case"exchanger":case"launcher":case"receiver":case"drain":{let v=i==="receiver"?-1:1;h(-1,1,.52),w(),x(-1,0,0,.52,t,[.4,1,1]),x(1,0,0,.52,t,[.4,1,1]),(i==="launcher"||i==="receiver")&&(g(-v*1.04,.65),d([v*.9,0,0],[v*1.55,0,0],.51,t,.23),f(-.47*v,0,.4,.85,.16)),i==="exchanger"&&(g(-.87,.61),g(.87,.61),f(-.66,0,.4,.86,.18),f(.66,0,-.88,-.4,.18),h(-1.55,-1,.19),h(1,1.55,.19)),i==="drain"&&(f(-.6,0,.42,.88,.16),f(.5,0,.42,.77,.26));break}case"tank":f(0,0,-.93,.83,.97),d([0,.83,0],[0,1.17,0],.98,t,.06),h(.84,1.35,.15,-.65);break;case"compressor":case"pump":case"recip":if(u(0,-.68,0,3.52,.18,1.67,s),b(-.83,-.02,0),i==="recip"){u(.68,-.05,0,1.12,.82,.86,n);for(let v of[-1,1])d([.66,.13,v*.18],[.66,.68,v*.86],.33),u(.66,.72,v*.86,.72,.26,.49,s)}else x(.69,.07,0,i==="pump"?.57:.79,n,[.81,1,1]),h(1,1.65,.24,.06),g(1.54,.4,.06),f(.73,0,.39,i==="pump"?.83:1.14,.21),i==="compressor"&&h(.73,1.38,.21,1.14);break;case"meter":case"orifice":if(m(),i==="orifice"){g(-.07,.57),g(.07,.57);for(let v of[-.45,.45])f(v,0,.2,.76,.06)}else{for(let v of[-.54,.54])d([v,.09,-.22],[v+.19,.4,.28],.105,o);u(0,.72,0,.59,.48,.35,n),f(0,0,0,.55,.08)}break;case"pressure":case"temperature":case"differential":if(i==="differential"){for(let v of[-.27,.27])f(v,0,-.67,.25,.066);u(0,.15,0,.84,.35,.36,n)}else f(0,0,-.72,.35,i==="temperature"?.065:.13),f(0,0,-.28,-.15,.24,s);i==="temperature"?(u(0,.57,0,.61,.44,.43,o),u(.35,.57,0,.22,.18,.18,s)):M(0,.59,0);break;case"vent":f(0,0,-.65,2.02,.17),h(-1.26,0,.17,-.51),f(0,0,-.73,-.6,.46,s);break;case"arrestor":m(),d([-.9,0,0],[-.5,0,0],.25,t,.61),h(-.5,.5,.61),d([.5,0,0],[.9,0,0],.61,t,.25),g(-.08,.73),g(.08,.73);break;case"blowdown":m(),x(0,0,0,.48,n),f(0,0,.32,.84,.2),u(0,1,0,.92,.4,.52,o),f(1.34,0,0,.8,.23);break;case"flare":f(0,0,-1,1.5,.21),d([0,1.5,0],[0,1.94,0],.22,s,.38),f(.24,0,-.72,1.79,.052,o);for(let v of[-.6,.6])d([-.42,-1,v],[0,.65,0],.06,s);h(-1.25,0,.2,-.78);break;case"level":f(0,0,-1.35,.25,.055),f(0,0,-.18,.02,.35),u(0,.48,0,.55,.45,.43,n),x(0,-.86,0,.16,t,[1,1.5,1]);break;case"support":h(-1.47,1.47,.35),u(0,-.38,0,.79,.19,.52,n),u(0,-.66,0,.37,.49,.38),u(0,-.96,0,1.08,.13,.78,s);break;default:throw Error("\u672A\u767B\u8BB0\u7684\u8BBE\u5907\u7C7B\u578B "+i)}return e}function Oi(...i){let e=new Set;for(let t of i)t.traverse(n=>{n.geometry&&e.add(n.geometry);for(let s of[n.material].flat())s&&e.add(s)});for(let t of e)t.dispose()}async function Fb(i,e){let{fetch:t,networkKitModels:n}=window.QwenPaw.host,s;if(n?.[i])s=Uint8Array.from(atob(n[i]),o=>o.charCodeAt(0)).buffer;else{if(!t)throw Error("\u8BBE\u5907\u6A21\u578B\u8D44\u6E90\u4E0D\u53EF\u7528");let o=await t("/frontend_plugin/surface-network/files/ui/network-kit/models/"+i+".glb",{signal:e});if(!o.ok)throw Error("\u8BBE\u5907\u6A21\u578B\u8BFB\u53D6\u5931\u8D25");s=await o.arrayBuffer()}e.throwIfAborted();let{scene:r}=await new Jl().parseAsync(s,"");return e.aborted&&(Oi(r),e.throwIfAborted()),r}async function ec(i,e){let t=new Map,n=[];return await Promise.all(i.map(async s=>{try{t.set(s,await Fb(s,e))}catch{e.aborted||n.push(s)}})),{models:t,failed:n}}function tc(i,e,t){let n=ti(i,e),s=t.get(n);if(!s)return{part:Gt[i].path?im(i):new Kt};let r=new Kt;r.add(s.clone());let o=new Rt().setFromObject(r),a=o.getCenter(new L),l=o.getSize(new L),c=3.2/Math.max(l.x,l.y,l.z,.001);r.scale.setScalar(c),r.position.copy(a.multiplyScalar(-c));let u=new Kt;return u.add(r),{part:u,ports:au(No[n].ports).map(({position:d,direction:h,role:f})=>({position:new L(...d).multiplyScalar(c).add(r.position),direction:new L(...h),role:f}))}}var Bi=window.QwenPaw.host.React;function Bs({type:i,scheme:e,mirrored:t}){let n=Gt[i],s=e.symbols?.[i],r=ti(i,e);return r&&e.id!=="tags"&&!s?Bi.createElement("g",{className:"sn-symbol","data-icon-scheme":e.id,"data-kit-asset":r,transform:t?"scale(-1 1)":void 0},Bi.createElement("g",{className:e.id===Fi.id?"sn-kit-symbol":"sn-kit-symbol sn-kit-mono",transform:"translate(-17 -17) scale(.53125)",fill:"none",stroke:"var(--sn-kit-ink)",strokeWidth:"2.8",strokeLinecap:"round",strokeLinejoin:"round"},No[r].shapes.map(([o,a],l)=>Bi.createElement(o,{key:l,...a})))):Bi.createElement("g",{className:"sn-symbol","data-icon-scheme":e.id,fill:"none",stroke:"currentColor",strokeWidth:"1.8",strokeLinejoin:"round",strokeLinecap:"round"},e.id==="tags"?Bi.createElement(Bi.Fragment,null,Bi.createElement("path",{d:"M-18 0H-15M15 0H18M-14-9H14Q15-9 15-8V8Q15 9 14 9H-14Q-15 9 -15 8V-8Q-15 -9 -14 -9Z"}),Bi.createElement("text",{className:"sn-symbol-code",textAnchor:"middle",y:"3"},n.tag)):Bi.createElement("path",{d:s??n.path}))}var De=window.QwenPaw.host.React;function Ob({type:i,scheme:e}){let t=De.useRef(null),[n,s]=De.useState(""),[r,o]=De.useState(!1),[a,l]=De.useState(null),c=ti(i,e);return De.useEffect(()=>{let u=t.current,d=new AbortController,h;s(""),l(null),o(!!c);function f(x){if(d.signal.aborted){Oi(...x.values());return}if(o(!1),c&&!x.has(c)&&!Gt[i].path){s("\u8BBE\u5907\u6A21\u578B\u6682\u4E0D\u53EF\u7528\uFF0C\u53EF\u67E5\u770B\u4E8C\u7EF4\u56FE\u4F8B\u3002");return}let{part:g}=tc(i,e,x);h=Bb(u,g,s),h&&x.has(c)&&l(c),h&&c&&!x.has(c)&&s("\u8BBE\u5907\u6A21\u578B\u6682\u4E0D\u53EF\u7528\uFF0C\u6B63\u5728\u663E\u793A\u539F\u4E09\u7EF4\u793A\u610F\u3002")}return c?ec([c],d.signal).then(({models:x})=>f(x)):f(new Map),()=>{d.abort(),h?.()}},[i,e,c]),De.createElement("div",{className:"sn-part-webgl","aria-label":Gt[i].name+"\u4E09\u7EF4\u6A21\u578B","data-model-asset":a??void 0},De.createElement("div",{className:"sn-part-model",ref:t}),r&&De.createElement("span",{className:"sn-part-status",role:"status"},"\u6B63\u5728\u8F7D\u5165\u8BBE\u5907\u6A21\u578B\u2026"),n&&De.createElement("span",{className:"sn-part-status",role:"alert"},n))}function Bb(i,e,t){let n;try{n=new xi({antialias:!0,alpha:!0})}catch{Oi(e),t("\u4E09\u7EF4\u89C6\u56FE\u9700\u8981 WebGL 2");return}n.setPixelRatio(Math.min(devicePixelRatio,2)),n.setClearColor(0,0),i.appendChild(n.domElement);let s=new Un,r=new Dt(32,1,.05,100);s.add(e);let o=new Rt().setFromObject(e),a=o.getCenter(new L),l=o.getSize(new L).length(),c=new Ps(12,24,7504786,9279649);c.material.transparent=!0,c.material.opacity=.33,c.position.y=o.min.y-.04,s.add(c),s.add(new Ui(16777215,10068905,2.15));let u=new jn(16777215,2.6);u.position.set(-4,7,5),s.add(u);let d=new vi(r,n.domElement);d.target.copy(a),d.maxPolarAngle=Math.PI*.85,d.minDistance=l*.54,d.maxDistance=l*4.8;function h(){let{clientWidth:m,clientHeight:p}=i;!m||!p||(r.aspect=m/p,r.updateProjectionMatrix(),n.setSize(m,p),f())}function f(){n.render(s,r)}r.position.copy(a).addScaledVector(new L(1.2,.83,1.75).normalize(),l*1.85),d.update(),d.addEventListener("change",f);let x=new ResizeObserver(h);x.observe(i),h();let g=m=>{m.preventDefault(),t("\u4E09\u7EF4\u4E0A\u4E0B\u6587\u4E2D\u65AD\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u8BBE\u5907")};return n.domElement.addEventListener("webglcontextlost",g),()=>{x.disconnect(),d.dispose(),Oi(s),n.domElement.removeEventListener("webglcontextlost",g),n.dispose(),n.forceContextLoss(),i.replaceChildren()}}function sm({initial:i="well",schemes:e,download:t}){let[n,s]=De.useState(i),[r,o]=De.useState(""),[a,l]=De.useState(null),c=De.useRef(null),u=De.useRef(null),d=De.useRef(0);De.useEffect(()=>()=>{d.current++},[]);async function h(g){let m=g.target.files[0];if(g.target.value="",!m)return;let p=++d.current;try{if(m.size>256*1024)throw Error("\u65B9\u6848\u6587\u4EF6\u8D85\u8FC7 256 KB\u3002");let w=await m.text();if(p!==d.current)return;let E=hu(JSON.parse(w.replace(/^\uFEFF/,"")));e.add(E),l({text:"\u5DF2\u5E94\u7528\u300C"+E.name+"\u300D\u3002"})}catch(w){if(p===d.current){let E=w instanceof SyntaxError?"\u8BF7\u9009\u62E9\u6709\u6548\u7684 JSON \u6587\u4EF6\u3002":w.message;l({error:!0,text:"\u5BFC\u5165\u5931\u8D25 \xB7 "+E})}}}De.useLayoutEffect(()=>{let g=c.current,m=g.querySelector('[aria-pressed="true"]');if(!m)return;let p=m.getBoundingClientRect(),w=g.getBoundingClientRect();(p.top<w.top||p.bottom>w.bottom)&&(g.scrollTop+=p.top-w.top-g.clientHeight*.35)},[n,r]);let f=Gt[n],x=Object.values(Gt).filter(g=>(g.name+g.tag+g.group).toLowerCase().includes(r.trim().toLowerCase()));return De.createElement("section",{className:"sn-library","aria-label":"\u8BBE\u5907\u56FE\u518C"},De.createElement("header",{className:"sn-page-head"},De.createElement("div",null,De.createElement("div",{className:"sn-context"},De.createElement(Xe,{name:"register"}),"\u5DE5\u7A0B\u8D44\u6599"),De.createElement("h2",null,"\u8BBE\u5907\u56FE\u518C")),De.createElement("span",{className:"sn-library-count"},Do.length," \u4E2A\u5206\u7C7B \xB7 ",Object.keys(Gt).length," \u7C7B\u8BBE\u5907")),De.createElement("div",{className:"sn-icon-scheme"},De.createElement("div",{className:"sn-icon-scheme-controls"},De.createElement("label",null,"\u56FE\u6807\u65B9\u6848",De.createElement("select",{value:e.current.id,onChange:g=>{l(null),e.select(g.target.value)}},e.options.map(g=>De.createElement("option",{key:g.id,value:g.id},g.name)))),De.createElement("div",{className:"sn-icon-scheme-actions"},De.createElement("button",{onClick:()=>u.current.click()},De.createElement(Xe,{name:"upload"}),"\u5BFC\u5165\u56FE\u6807\u65B9\u6848"),De.createElement("button",{onClick:()=>t("\u8BBE\u5907\u56FE\u6807\u65B9\u6848\u6A21\u677F.json",JSON.stringify(jp(),null,2),"application/json")},De.createElement(Xe,{name:"download"}),"\u4E0B\u8F7D\u65B9\u6848\u6A21\u677F")),De.createElement("input",{ref:u,type:"file",hidden:!0,accept:".json,application/json","aria-label":"\u56FE\u6807\u65B9\u6848\u6587\u4EF6",onChange:h})),a&&De.createElement("p",{role:a.error?"alert":"status"},a.text),!e.saved&&De.createElement("p",{role:"alert"},"\u6D4F\u89C8\u5668\u65E0\u6CD5\u4FDD\u5B58\u5F53\u524D\u65B9\u6848\uFF0C\u672C\u6B21\u6253\u5F00\u671F\u95F4\u4ECD\u53EF\u4F7F\u7528\u3002")),De.createElement("div",{className:"sn-register"},De.createElement("nav",{"aria-label":"\u8BBE\u5907\u5206\u7C7B"},De.createElement("div",{className:"sn-index-head"},De.createElement("h3",null,"\u8BBE\u5907\u7D22\u5F15"),De.createElement("label",{className:"sn-search"},De.createElement(Xe,{name:"search"}),De.createElement("input",{type:"search","aria-label":"\u67E5\u627E\u8BBE\u5907",placeholder:"\u540D\u79F0\u6216\u4EE3\u53F7",value:r,onChange:g=>o(g.target.value)}))),De.createElement("div",{className:"sn-index-scroll",ref:c},Do.map(g=>{let m=x.filter(p=>p.group===g);return m.length>0&&De.createElement("div",{key:g},De.createElement("h3",null,g),m.map(p=>De.createElement("button",{key:p.type,"aria-pressed":n===p.type,onClick:()=>s(p.type)},De.createElement("svg",{viewBox:"-18 -16 36 32","aria-hidden":"true"},De.createElement(Bs,{type:p.type,scheme:e.current})),p.name,De.createElement("code",null,p.tag))))}),!x.length&&De.createElement("p",{className:"sn-empty"},"\u65E0\u5339\u914D\u8BBE\u5907"))),De.createElement("article",null,De.createElement("header",null,De.createElement("div",null,De.createElement("small",null,f.group),De.createElement("h3",null,f.name)),De.createElement("code",null,f.tag)),De.createElement("div",{className:"sn-plates"},De.createElement("figure",null,De.createElement("figcaption",null,De.createElement(Xe,{name:"diagram"}),"\u4E8C\u7EF4\u56FE\u4F8B"),De.createElement("svg",{className:"sn-drawing",viewBox:"-38 -32 76 64","aria-label":f.name+"\u4E8C\u7EF4\u7B26\u53F7"},De.createElement("path",{d:"M-35 0H35M0 -29V29",fill:"none",stroke:"#b6bdbf",strokeDasharray:"3 1 .5 1",strokeWidth:".28"}),De.createElement(Bs,{type:n,scheme:e.current}))),De.createElement("figure",null,De.createElement("figcaption",null,De.createElement(Xe,{name:"cube"}),"\u4E09\u7EF4\u5916\u5F62"),De.createElement(Ob,{type:n,scheme:e.current}))),De.createElement("dl",{className:"sn-spec"},De.createElement("dt",null,"\u7ED3\u6784\u7279\u5F81"),De.createElement("dd",null,f.detail),De.createElement("dt",null,"\u5C3A\u5BF8\u8BF4\u660E"),De.createElement("dd",null,"\u793A\u610F\u5916\u5F62\uFF0C\u975E\u6BD4\u4F8B\u7ED8\u5236")))))}var zb=[["WH-01","\u4E95\u573A\u6C47\u7BA1","manifold",70,185,0,80,126],["XV-01","\u91C7\u6C14\u5207\u65AD","esd",180,90,160,160,126],["V-01","\u6C14\u6DB2\u5206\u79BB","separator",317,90,310,160,126],["T-01","\u8131\u6C34\u5854","dehydrator",454,90,405,160,126],["PCV-01","\u5916\u8F93\u8C03\u538B","regulator",591,90,505,145,126],["FE-01","\u53CC\u5411\u8BA1\u91CF","meter",737,185,690,92,126],["BL-01","\u7AD9\u754C\u63A5\u53E3","flange",859,185,815,92,126],["CV-01","\u6CE8\u6C14\u6B62\u56DE","check",180,275,155,0,126],["AC-01","\u6392\u6C14\u7A7A\u51B7","cooler",317,275,281,12,126],["K-01","\u6CE8\u6C14\u538B\u7F29","compressor",454,275,405,0,126],["F-01","\u5438\u6C14\u8FC7\u6EE4","filter",591,275,543,12,126]],Vb=[["WH-01","XV-01"],["XV-01","V-01"],["V-01","T-01"],["T-01","PCV-01"],["PCV-01","FE-01"],["FE-01","BL-01"],["FE-01","F-01"],["F-01","K-01"],["K-01","AC-01"],["AC-01","CV-01"],["CV-01","WH-01"]],am=zb.map(([i,e,t,n,s,r,o,a])=>({id:i,name:e,type:t,diagram:[n,s],enuM:[r,o,a]})),lm=Vb.map(([i,e],t)=>({id:"L-"+String(t+1).padStart(2,"0"),from:i,to:e,dn:t===5?350:250}));function rm(i,e,t){return{name:i,pressureMPa:Object.fromEntries(am.map((n,s)=>[n.id,e[s]])),flow10kSm3d:Object.fromEntries(lm.map((n,s)=>[n.id,t[s]]))}}var om={version:1,name:"\u96C6\u6CE8\u7AD9\u5DE5\u827A\u6D41\u7A0B",source:"\u793A\u4F8B\u5DE5\u51B5",standard:"20 \xB0C \xB7 101.325 kPa(a)",nodes:am,pipes:lm,cases:[rm("\u51AC\u5B63\u91C7\u6C14",[8.45,8.44,8.4,8.33,7.7,7.68,7.64,8.45,8.45,8.45,7.68],[92,92,92,92,92,92,0,0,0,0,0]),rm("\u590F\u5B63\u6CE8\u6C14",[9.42,9.42,9.42,9.42,7.69,7.69,7.73,9.46,9.49,9.54,7.66],[0,0,0,0,0,-67,67,67,67,67,67])]},cm={...om,...Bo([["PT-411","V-01","pressure"],["FT-401","L-06","flow"],["TT-412","AC-01","temperature"],["PDT-413","L-03","differential"]],[[8.38,91.7,16.1,.08],[9.4,-67.3,29.8,0]],[{"AC-01":16},{"AC-01":30.2}],om.cases)};var nc={field:"\u4E95\u573A\u96C6\u8F93",station:"\u7AD9\u5185\u5DE5\u827A",imported:"\u5BFC\u5165\u56FE\u7EB8"};function hm(i,e){return{version:1,name:i,standard:e,source:"\u81EA\u5EFA\u6A21\u578B",nodes:[],pipes:[],sensors:[],cases:[{name:"\u8BBE\u8BA1\u5DE5\u51B5",pressureMPa:{},flow10kSm3d:{}}]}}function um(i){let e=new Map([["field",{id:"field",family:"field",initial:Bp}],["station",{id:"station",family:"station",initial:cm}]]),t="";try{for(let n=0;n<localStorage.length;n++){let s=localStorage.key(n);if(s?.startsWith(i))try{let r=localStorage.getItem(s),{family:o,model:a}=JSON.parse(r),l=s.slice(i.length);if(!Object.hasOwn(nc,o)||["field","station"].includes(l)&&l!==o)throw Error();e.set(l,{id:l,family:o,initial:Cr(a),saved:r})}catch{t="\u6709\u672C\u673A\u6A21\u578B\u672A\u80FD\u8BFB\u53D6\uFF0C\u8BF7\u4ECE JSON \u5907\u4EFD\u5BFC\u5165\u3002"}}}catch{t="\u65E0\u6CD5\u8BFB\u53D6\u672C\u673A\u5B58\u50A8\uFF0C\u8BF7\u4F7F\u7528 JSON \u6587\u4EF6\u4FDD\u5B58\u6A21\u578B\u3002"}return{docs:[...e.values()],warning:t}}function dm(i,e,t){let n=i+e.id;if(localStorage.getItem(n)!==(e.saved??null))throw Error("\u672C\u673A\u526F\u672C\u5DF2\u7ECF\u53D8\u5316\uFF0C\u8BF7\u5BFC\u51FA\u5F53\u524D JSON\uFF0C\u518D\u91CD\u65B0\u6253\u5F00\u6A21\u578B\u3002");let s=JSON.stringify({family:e.family,model:t});localStorage.setItem(n,s),e.saved=s}var mt=window.QwenPaw.host.React,fm={field:["production-wellhead","injection-wellhead","manifold","junction","gathering-center","network-outlet","valve","flowmeter"],station:["separator","dehydrator","compressor","pump","regulator","exchanger","filter","meter"]},ic="application/x-ugsci-equipment";function pm({family:i,scheme:e,active:t,choose:n,model:s,selected:r,locate:o}){let[a,l]=mt.useState(""),[c,u]=mt.useState("\u5E38\u7528"),[d,h]=mt.useState(!1),[f,x]=mt.useState(""),g=a.trim().toLowerCase(),m=c==="\u5E38\u7528"&&!g?(fm[i]??fm.field).map(p=>Gt[p]):Object.values(Gt).filter(p=>(["\u5E38\u7528","\u5168\u90E8"].includes(c)||p.group===c)&&[p.name,p.tag,p.type,p.group].some(w=>w.toLowerCase().includes(g)));return mt.createElement("section",{className:"sn-library","aria-label":"\u5EFA\u6A21\u8BBE\u5907\u5E93"},mt.createElement("header",{className:"sn-library-tabs",role:"group","aria-label":"\u5EFA\u6A21\u5BFC\u822A"},mt.createElement("button",{"aria-pressed":!d,onClick:()=>h(!1)},"\u5143\u4EF6"),mt.createElement("button",{"aria-pressed":d,onClick:()=>h(!0)},"\u6A21\u578B\u6811")),d?mt.createElement(mt.Fragment,null,mt.createElement("div",{className:"sn-library-filter"},mt.createElement("label",{className:"sn-search"},mt.createElement(Xe,{name:"search"}),mt.createElement("input",{type:"search","aria-label":"\u67E5\u627E\u6A21\u578B\u5BF9\u8C61",placeholder:"\u540D\u79F0\u6216\u7F16\u53F7",value:f,onChange:p=>x(p.target.value)}))),mt.createElement("div",{className:"sn-library-scroll sn-object-tree"},[["\u8BBE\u5907",s.nodes],["\u7BA1\u6BB5",s.pipes]].map(([p,w])=>mt.createElement("details",{key:p,open:!0},mt.createElement("summary",null,p," \xB7 ",w.length),w.filter(E=>[E.name,E.id,E.from,E.to].some(b=>b?.toLowerCase().includes(f.trim().toLowerCase()))).map(E=>mt.createElement("button",{key:E.id,"aria-label":"\u67E5\u627E "+E.id,"aria-pressed":E.id===r,onClick:()=>o(E.id)},mt.createElement("code",null,E.id),mt.createElement("span",null,E.name??E.from+" \u2192 "+E.to))))))):mt.createElement(mt.Fragment,null,mt.createElement("div",{className:"sn-library-filter"},mt.createElement("label",{className:"sn-search"},mt.createElement(Xe,{name:"search"}),mt.createElement("input",{type:"search","aria-label":"\u641C\u7D22\u5EFA\u6A21\u8BBE\u5907",placeholder:"\u641C\u7D22\u8BBE\u5907\u6216\u4EE3\u53F7",value:a,onChange:p=>l(p.target.value)})),mt.createElement("select",{"aria-label":"\u8BBE\u5907\u5E93\u5206\u7C7B",value:c,onChange:p=>u(p.target.value)},["\u5E38\u7528","\u5168\u90E8",...Do].map(p=>mt.createElement("option",{key:p},p)))),mt.createElement("div",{className:"sn-library-scroll"},mt.createElement("div",{className:"sn-library-items"},m.map(p=>mt.createElement("button",{key:p.type,type:"button",draggable:!0,"aria-label":"\u653E\u7F6E"+p.name,"aria-pressed":t===p.type,title:p.name+" \xB7 "+p.tag+"\uFF08\u62D6\u5165\u6216\u70B9\u51FB\u653E\u7F6E\uFF09",onDragStart:w=>{w.dataTransfer.effectAllowed="copy",w.dataTransfer.setData(ic,p.type)},onClick:()=>n(p.type)},mt.createElement("svg",{viewBox:"-23 -21 46 42","aria-hidden":"true"},mt.createElement(Bs,{type:p.type,scheme:e})),mt.createElement("span",null,p.name)))),!m.length&&mt.createElement("p",{className:"sn-empty"},"\u672A\u627E\u5230\u8BBE\u5907")),mt.createElement("small",{className:"sn-library-foot"},"\u62D6\u5165\u56FE\u9762\u6216\u70B9\u9009\u653E\u7F6E")))}var zt=window.QwenPaw.host.React,zs=[.5,.67,.8,1,1.25,1.5,2,3,4,6],Hb=zs.indexOf(1);function Ir(i,e){let t=i.getScreenCTM?.()?.inverse();if(!t)return null;let{clientX:n,clientY:s}=e;return!Number.isFinite(n)||!Number.isFinite(s)?null:[t.a*n+t.c*s+t.e,t.b*n+t.d*s+t.f]}function zu([i,e,t,n]){return{level:Hb,width:t,height:n,center:[i+t/2,e+n/2]}}function mm({extent:i,mode:e,onBackground:t,onCanvasMove:n,onCancel:s,onDropEquipment:r,locate:o,children:a}){let[l,c]=zt.useState(()=>zu(i)),[u,d]=zt.useState(!1),h=zt.useRef(null),f=zt.useRef(null),x=zt.useRef(!1),g=zt.useId().replace(/[^a-zA-Z0-9_-]/g,"");zt.useEffect(()=>{o&&c(P=>{let I=zs[P.level];return Math.abs(o[0]-P.center[0])<P.width*.48/I&&Math.abs(o[1]-P.center[1])<P.height*.48/I?P:{...P,center:o}})},[o]);let{level:m,width:p,height:w,center:E}=l,b=zs[m],M=[E[0]-p/(2*b),E[1]-w/(2*b),p/b,w/b],v=zt.useCallback((P,I)=>{c(N=>{let V=Math.max(0,Math.min(zs.length-1,N.level+P));if(V===N.level)return N;let B=zs[N.level]/zs[V];return{...N,level:V,center:I?N.center.map((j,G)=>I[G]+(j-I[G])*B):N.center}})},[]);zt.useEffect(()=>{let P=h.current,I=-1/0;function N(V){V.preventDefault(),!(V.timeStamp-I<45||!V.deltaY||f.current)&&(I=V.timeStamp,v(V.deltaY<0?1:-1,Ir(P,V)))}return P.addEventListener("wheel",N,{passive:!1}),()=>P.removeEventListener("wheel",N)},[v]);function S(P){if(P.isPrimary===!1||f.current||P.button!==1&&(P.button!==0||e!=="pan"&&(e!=="select"||P.target!==P.currentTarget)))return;let I=P.currentTarget.getScreenCTM?.()?.inverse();I&&(P.button===1&&P.preventDefault(),f.current={id:P.pointerId,x:P.clientX,y:P.clientY,inverse:I,center:E})}function y(P){let I=f.current;if(!I||I.id!==P.pointerId){n(P);return}let N=P.clientX-I.x,V=P.clientY-I.y;if(!x.current&&Math.hypot(N,V)<4)return;x.current||(P.currentTarget.setPointerCapture(P.pointerId),d(!0)),x.current=!0;let{a:B,b:j,c:G,d:te}=I.inverse;c(D=>({...D,center:[I.center[0]-B*N-G*V,I.center[1]-j*N-te*V]}))}function T(P){f.current?.id===P.pointerId&&(f.current=null,d(!1))}function R(P){if(P.target!==P.currentTarget)return;let I={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[P.key];if(I)c({...l,center:[E[0]+I[0]*M[2]/6,E[1]+I[1]*M[3]/6]});else if(P.key==="+"||P.key==="=")v(1);else if(P.key==="-")v(-1);else if(P.key==="Home")c(zu(i));else if(P.key==="Enter"&&e==="add")t(E);else return;P.preventDefault()}return zt.createElement("div",{className:"sn-editor-viewport"},zt.createElement("svg",{ref:h,className:"sn-diagram",role:"group","aria-label":"\u4E8C\u7EF4\u7BA1\u7F51\u5DE5\u827A\u56FE",tabIndex:"0",viewBox:M.join(" "),"data-tool":e,"data-panning":u,onPointerDownCapture:()=>{x.current=!1},onKeyDown:R,onDragOver:P=>{Array.from(P.dataTransfer.types).includes(ic)&&(P.preventDefault(),P.dataTransfer.dropEffect="copy")},onDrop:P=>{let I=P.dataTransfer.getData(ic);I&&(P.preventDefault(),r(I,Ir(P.currentTarget,P)))},onPointerDown:S,onPointerMove:y,onPointerUp:T,onPointerCancel:P=>{T(P),s()},onLostPointerCapture:T,onPointerLeave:P=>{P.currentTarget.hasPointerCapture?.(P.pointerId)||T(P)},onClickCapture:P=>{x.current&&P.detail!==0&&(x.current=!1,P.stopPropagation())},onClick:P=>{P.target===P.currentTarget&&t(Ir(P.currentTarget,P))}},zt.createElement("defs",null,zt.createElement("pattern",{id:"sn-grid-"+g,width:"20",height:"20",patternUnits:"userSpaceOnUse"},zt.createElement("path",{d:"M20 0 H0 V20",fill:"none",stroke:"var(--sn-gridline)",strokeWidth:"0.8"}))),zt.createElement("rect",{x:E[0]-M[2]*10,y:E[1]-M[3]*10,width:M[2]*20,height:M[3]*20,style:{pointerEvents:"none"},fill:"url(#sn-grid-"+g+")"}),a),zt.createElement("div",{className:"sn-zoom",role:"group","aria-label":"\u56FE\u9762\u7F29\u653E"},zt.createElement("button",{disabled:m===0,onClick:()=>v(-1),"aria-label":"\u7F29\u5C0F\u4E00\u7EA7",title:"\u7F29\u5C0F\u4E00\u7EA7"},zt.createElement(Xe,{name:"minus"})),zt.createElement("button",{onClick:()=>c(zu(i)),"aria-label":"\u9002\u5408\u56FE\u9762",title:"\u9002\u5408\u56FE\u9762"},Math.round(b*100),"%"),zt.createElement("button",{disabled:m===zs.length-1,onClick:()=>v(1),"aria-label":"\u653E\u5927\u4E00\u7EA7",title:"\u653E\u5927\u4E00\u7EA7"},zt.createElement(Xe,{name:"plus"}))))}function gm(i,e){let t=new Set([...i.nodes,...i.pipes].map(s=>s.id)),n=1;for(;t.has(e+String(n).padStart(2,"0"));)n++;return e+String(n).padStart(2,"0")}function xm(i,e,t,n){let s=gm(i,"N-");return{id:s,model:{...i,nodes:[...i.nodes,{id:s,type:e,name:t,diagram:n,enuM:null}],cases:i.cases.map(r=>({...r,pressureMPa:{...r.pressureMPa,[s]:null}}))}}}function vm(i,e,t,n,s={}){let r=gm(i,"P-");return{id:r,model:{...i,pipes:[...i.pipes,{id:r,from:e,to:t,dn:n,...s}],cases:i.cases.map(o=>({...o,flow10kSm3d:{...o.flow10kSm3d,[r]:null}}))}}}function Vu(i,e,t){return{...i,nodes:i.nodes.map(n=>n.id===e?{...n,diagram:t}:n)}}function _m(i,e){let t=i.pipes.filter(r=>r.id===e||r.from===e||r.to===e),n=new Set([e,...t.map(r=>r.id)]),s=new Set((i.sensors??[]).filter(r=>n.has(r.target)).map(r=>r.tag));return{ids:n,pipes:t,tags:s}}function ym(i,{ids:e,tags:t}){function n(s,r){return Object.fromEntries(Object.entries(s).filter(([o])=>!r.has(o)))}return{...i,nodes:i.nodes.filter(s=>!e.has(s.id)),pipes:i.pipes.filter(s=>!e.has(s.id)),...i.sensors&&{sensors:i.sensors.filter(s=>!t.has(s.tag))},cases:i.cases.map(s=>({...s,pressureMPa:n(s.pressureMPa,e),flow10kSm3d:n(s.flow10kSm3d,e),...s.temperatureC&&{temperatureC:n(s.temperatureC,e)},...s.observations&&{observations:n(s.observations,t)}}))}}var Cn=window.QwenPaw.host.React;function bm({model:i,selected:e,onPick:t,apply:n,undo:s,redo:r}){let[o,a]=Cn.useState("select"),[l,c]=Cn.useState(null),[u,d]=Cn.useState(null),[h,f]=Cn.useState(""),[x,g]=Cn.useState("well"),[m,p]=Cn.useState(""),[w,E]=Cn.useState("150"),[b,M]=Cn.useState(null),v=Cn.useRef(null),S=Cn.useRef(!1),[y,T]=Cn.useState(null),[R,P]=Cn.useState([]),[I,N]=Cn.useState(!1),V=z=>I?Math.round(z/20)*20:z,B=!!e,j=b===e&&B?_m(i,e):null,G=!!(u?.node||j||o!=="select");function te(){v.current=null,c(null),T(null),P([]),d(null),M(null),f("")}function D(z){te(),a(z)}function se(z,Z,pe,ue,ve){if(z===Z){f("\u8BF7\u9009\u62E9\u53E6\u4E00\u5143\u4EF6\u4F5C\u4E3A\u7EC8\u70B9\u3002");return}if(i.pipes.some(Ce=>Ce.from===z&&Ce.to===Z||Ce.from===Z&&Ce.to===z)){f("\u4E24\u5143\u4EF6\u5DF2\u6709\u8FDE\u63A5\uFF0C\u8BF7\u9009\u62E9\u5176\u4ED6\u7EC8\u70B9\u3002");return}let Ae=Number(w);if(!Number.isFinite(Ae)||Ae<=0){f("\u8BF7\u8F93\u5165\u6709\u6548\u7684\u516C\u79F0\u76F4\u5F84\u3002");return}if(pe!=null&&as(i.pipes,z,pe)||ue!=null&&as(i.pipes,Z,ue)){f("\u8FD9\u4E2A\u63A5\u53E3\u5DF2\u5360\u7528\uFF0C\u8BF7\u9009\u62E9\u5176\u4ED6\u63A5\u53E3\u3002");return}let ke=vm(i,z,Z,Ae,{...pe!=null&&{fromPort:pe},...ue!=null&&{toPort:ue},...ve?.length&&{diagramVia:ve}});te(),n(ke.model,ke.id),f("\u5DF2\u65B0\u589E\u7BA1\u6BB5 "+ke.id)}function re(z,Z){if(o==="select")M(null),t(z);else if(o==="connect"){if(Z!=null&&as(i.pipes,z,Z)){f("\u8FD9\u4E2A\u63A5\u53E3\u5DF2\u5360\u7528\uFF0C\u8BF7\u9009\u62E9\u5176\u4ED6\u63A5\u53E3\u3002");return}l?se(l,z,y,Z,R):(c(z),T(Z??null),f(""))}}function fe(z,Z,pe){if(!Object.hasOwn(_i,z)||!Z)return;te();let ue=xm(i,z,pe||_i[z],Z.map(ve=>Math.round(V(ve))));n(ue.model,ue.id),a("select"),p(""),f("\u5DF2\u653E\u7F6E\u5143\u4EF6 "+ue.id)}function We(z){if(o==="connect"&&l&&z){P([...R,z.map(Z=>Math.round(V(Z)))]),f("");return}te(),o==="select"&&t(null),o==="add"&&z&&fe(x,z,m.trim())}function ce(z){return Ir(z.currentTarget.ownerSVGElement,z)}function Ee(z,Z){if(z.button!==0||z.isPrimary===!1||v.current||o!=="select"&&o!=="connect")return;let pe=ce(z);pe&&(z.stopPropagation(),z.currentTarget.focus(),z.currentTarget.setPointerCapture(z.pointerId),v.current={id:z.pointerId,node:Z,xy:pe,client:[z.clientX,z.clientY],moved:!1})}function J(z){let Z=v.current;if(!Z||Z.id!==z.pointerId||!Z.moved&&Math.hypot(z.clientX-Z.client[0],z.clientY-Z.client[1])<4)return;let pe=ce(z);pe&&(z.stopPropagation(),Z.moved||(Z.moved=!0,M(null),f(""),o==="connect"&&(c(Z.node.id),T(null),P([]))),d(o==="connect"?{xy:pe}:{node:Z.node.id,xy:Z.node.diagram.map((ue,ve)=>V(ue+pe[ve]-Z.xy[ve]))}))}function ne(z){let Z=v.current;if(!Z||Z.id!==z.pointerId||(v.current=null,!Z.moved))return;S.current=!0;let pe=ce(z);if(d(null),o==="connect"){let ue=document.elementFromPoint?.(z.clientX,z.clientY)?.closest("[data-sn-node]")?.getAttribute("data-sn-node");ue&&se(Z.node.id,ue,null,null,[])}else if(pe){let ue=Z.node.diagram.map((ve,Ae)=>Math.round(V(ve+pe[Ae]-Z.xy[Ae])*100)/100);ue.some((ve,Ae)=>ve!==Z.node.diagram[Ae])?n(Vu(i,Z.node.id,ue),Z.node.id):t(Z.node.id)}}function q(z){v.current?.id===z.pointerId&&te()}function oe(z){z&&(te(),z())}function _e(z){if(!z.nativeEvent.isComposing){if(z.key==="Escape"&&G)z.stopPropagation(),D("select");else{if(z.target.matches?.("input, select, textarea"))return;if(z.key==="Delete"&&B)D("select"),M(e);else if((z.ctrlKey||z.metaKey)&&["z","y"].includes(z.key.toLowerCase()))oe(z.shiftKey||z.key.toLowerCase()==="y"?r:s),z.stopPropagation();else return}z.preventDefault()}}function ge(z,Z){if(z.key==="Enter"||z.key===" "){z.preventDefault(),re(Z.id);return}let pe={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[z.key];o!=="select"||!pe||(z.preventDefault(),n(Vu(i,Z.id,Z.diagram.map((ue,ve)=>pe[ve]?V(ue+pe[ve]*(I||z.shiftKey?20:5)):ue)),Z.id))}function Y(){j&&(te(),n(ym(i,j),null),f("\u5DF2\u5220\u9664\uFF0C\u53EF\u64A4\u9500\u3002"))}return{mode:o,tool:D,source:l,sourcePort:y,bends:R,snap:I,setSnap:N,place:fe,portClick:re,preview:u,message:h,type:x,setType:g,name:m,setName:p,dn:w,setDn:E,active:G,canDelete:B,pending:j,cancel:te,background:We,keydown:_e,history:oe,remove:Y,requestDelete:()=>{D("select"),M(e)},pointerStart:()=>{S.current=!1},canvasMove:z=>{if(o==="connect"&&l&&!v.current){let Z=Ir(z.currentTarget,z);Z&&d({xy:Z})}},nodeEvents:z=>({onPointerDown:Z=>Ee(Z,z),onPointerMove:J,onPointerUp:ne,onPointerCancel:q,onLostPointerCapture:q,onPointerLeave:Z=>{Z.currentTarget.hasPointerCapture?.(Z.pointerId)||q(Z)},onClick:Z=>{S.current&&Z.detail!==0||re(z.id)},onKeyDown:Z=>ge(Z,z)})}}var je=window.QwenPaw.host.React;function Mm({model:i,c:e,colors:t,selected:n,onPick:s,showSensors:r,sensorTag:o,onSensor:a,apply:l,undo:c,redo:u,iconScheme:d,family:h,locate:f,onLocate:x}){let g=bm({model:i,selected:n,onPick:s,apply:l,undo:c,redo:u}),[m,p]=je.useState(!0),w=i.nodes.map(D=>D.id===g.preview?.node?{...D,diagram:g.preview.xy}:D),E=new Map(w.map(D=>[D.id,D])),b=new Map;for(let D of i.pipes)b.has(D.from)||b.set(D.from,D.to),b.has(D.to)||b.set(D.to,D.from);let M=new Map;for(let D of w){let se=ti(D.type,d)&&d.id!=="tags"&&!d.symbols?.[D.type],re=Ar(D.type),fe=E.get(b.get(D.id)),We=se&&re.length===1&&re[0].diagram&&fe&&(re[0].diagram[0]-32)*(fe.diagram[0]-D.diagram[0])<0;M.set(D.id,{ports:re,mirrored:We,asset:se})}function v(D,se){return[(D.diagram[0]-32)*(se?-.53125:.53125),(D.diagram[1]-32)*.53125]}function S(D,se,re){let fe=M.get(D.id);if(!fe.asset&&re==null)return null;let[We,ce]=D.diagram,J=(re==null?fe.ports:[fe.ports[re]]).filter(q=>q?.diagram).map(q=>{let[oe,_e]=v(q,fe.mirrored);return[We+oe,ce+_e]});if(!J.length)return null;let ne=([q,oe])=>Math.hypot(q-se[0],oe-se[1]);return J.reduce((q,oe)=>ne(q)<=ne(oe)?q:oe)}let[[y,T],[R,P]]=jl(i.nodes.length?[...i.nodes.map(D=>D.diagram),...i.pipes.flatMap(D=>D.diagramVia??[]),...r?(i.sensors??[]).map(D=>D.diagram).filter(Boolean):[]]:[[0,0],[720,370]]),I=new Map(i.pipes.map(D=>[D.id,D])),N=new Map,V=(r?i.sensors??[]:[]).map(D=>{let se=I.get(D.target),re=D.diagram??E.get(D.target)?.diagram??Zl(se,E.get(se.from).diagram,E.get(se.to).diagram),fe=N.get(D.target)??0;return N.set(D.target,fe+1),{s:D,xy:re,y:-36-fe*21,w:Math.max(46,D.tag.length*7.2+10)}}),B=V.reduce((D,se)=>Math.max(D,se.xy[0]+se.w+28),T+72),j=V.reduce((D,se)=>Math.min(D,se.xy[1]+se.y-10),R-57),G=(D,se)=>{(D.key==="Enter"||D.key===" ")&&(D.preventDefault(),s(se))},te=E.get(g.source);return je.createElement("div",{className:"sn-editor","data-gesture":g.active,onKeyDown:g.keydown,onPointerDownCapture:g.pointerStart},je.createElement("div",{className:"sn-editor-tools",role:"group","aria-label":"\u753B\u5E03\u5DE5\u5177"},je.createElement("button",{className:"sn-library-switch","aria-expanded":m,onClick:()=>p(!m)},je.createElement(Xe,{name:"properties"}),"\u8BBE\u5907\u5E93"),je.createElement("div",{className:"sn-tabs",role:"group","aria-label":"\u7F16\u8F91\u6A21\u5F0F"},[["select","\u9009\u62E9","\u70B9\u9009\u5BF9\u8C61\uFF0C\u62D6\u52A8\u5143\u4EF6"],["pan","\u5E73\u79FB","\u62D6\u52A8\u56FE\u9762"],["connect","\u8FDE\u63A5","\u4F9D\u6B21\u70B9\u51FB\u4E24\u4E2A\u5143\u4EF6\uFF0C\u6216\u4ECE\u8D77\u70B9\u62D6\u5230\u7EC8\u70B9"],["add","\u6DFB\u52A0\u5143\u4EF6","\u9009\u62E9\u7C7B\u578B\uFF0C\u518D\u70B9\u51FB\u753B\u5E03\u653E\u7F6E"]].map(([D,se,re])=>je.createElement("button",{key:D,"aria-pressed":g.mode===D,title:re,onClick:()=>g.tool(D)},je.createElement(Xe,{name:D}),se))),je.createElement("div",{className:"sn-editor-actions"},je.createElement("label",{className:"sn-meas-toggle"},je.createElement("input",{type:"checkbox",checked:g.snap,onChange:D=>g.setSnap(D.target.checked)}),"\u7F51\u683C\u5438\u9644"),je.createElement("button",{disabled:!c,onClick:()=>g.history(c),title:"\u64A4\u9500\uFF08Ctrl+Z\uFF09"},"\u64A4\u9500"),je.createElement("button",{disabled:!u,onClick:()=>g.history(u),title:"\u91CD\u505A\uFF08Ctrl+Shift+Z\uFF09"},"\u91CD\u505A"),je.createElement("button",{disabled:!g.canDelete,onClick:g.requestDelete,title:"\u5220\u9664\u6240\u9009\u5BF9\u8C61\uFF08Delete\uFF09"},"\u5220\u9664"))),je.createElement("div",{className:"sn-model-body","data-library":m},m&&je.createElement(pm,{family:h,scheme:d,model:i,selected:n,locate:D=>{g.tool("select"),x(D)},active:g.mode==="add"&&g.type,choose:D=>{g.tool("add"),g.setType(D),g.setName("")}}),je.createElement("div",{className:"sn-drafting-area"},je.createElement("div",{className:"sn-editor-options"},g.mode==="connect"&&je.createElement(je.Fragment,null,je.createElement("label",null,"\u516C\u79F0\u76F4\u5F84 DN"," ",je.createElement("input",{type:"number",min:"1",value:g.dn,onChange:D=>g.setDn(D.target.value)})),je.createElement("span",{role:"status"},g.message||(te?"\u8D77\u70B9 "+te.name+" \xB7 \u70B9\u51FB\u7A7A\u767D\u6DFB\u52A0\u6298\u70B9\uFF0C\u70B9\u51FB\u7EC8\u70B9\u5B8C\u6210":"\u9009\u62E9\u8D77\u70B9\u3001\u7EC8\u70B9\u6216\u6307\u5B9A\u8BBE\u5907\u63A5\u53E3"))),g.mode==="add"&&je.createElement(je.Fragment,null,je.createElement("label",null,"\u5143\u4EF6\u7C7B\u578B"," ",je.createElement("select",{value:g.type,onChange:D=>g.setType(D.target.value)},Object.entries(_i).map(([D,se])=>je.createElement("option",{key:D,value:D},se)))),je.createElement("label",null,"\u540D\u79F0"," ",je.createElement("input",{maxLength:"64",placeholder:_i[g.type],value:g.name,onChange:D=>g.setName(D.target.value)})),je.createElement("span",{role:"status"},"\u70B9\u51FB\u753B\u5E03\u653E\u7F6E\uFF0C\u6216\u805A\u7126\u753B\u5E03\u540E\u6309 Enter \u653E\u5728\u89C6\u56FE\u4E2D\u5FC3\u3002")),g.pending&&je.createElement(je.Fragment,null,je.createElement("span",{role:"status"},"\u5220\u9664 ",n,g.pending.pipes.some(D=>D.id!==n)?" \u53CA\u5176\u76F8\u8FDE\u7BA1\u6BB5":"",g.pending.tags.size?"\uFF0C\u540C\u65F6\u79FB\u9664\u5173\u8054\u6D4B\u70B9\u548C\u8BB0\u5F55":"","\uFF1F"),je.createElement("button",{onClick:g.remove},"\u786E\u8BA4\u5220\u9664"),je.createElement("button",{onClick:g.cancel},"\u53D6\u6D88")),g.message&&g.mode!=="connect"&&je.createElement("span",{role:"status"},g.message),!g.pending&&!g.message&&g.mode==="select"&&je.createElement("span",null,"\u62D6\u52A8\u5143\u4EF6\u8C03\u6574\u4F4D\u7F6E\uFF0C\u62D6\u52A8\u7A7A\u767D\u5904\u5E73\u79FB\uFF0C\u6EDA\u8F6E\u7F29\u653E\u3002"),g.mode==="pan"&&je.createElement("span",null,"\u62D6\u52A8\u56FE\u9762\u5E73\u79FB\uFF0C\u6EDA\u8F6E\u7F29\u653E\u3002")),je.createElement(mm,{extent:[y-72,j,B-y+72,P+70-j],mode:g.mode,onBackground:g.background,onCanvasMove:g.canvasMove,onCancel:g.cancel,onDropEquipment:g.place,locate:f},!w.length&&je.createElement("text",{className:"sn-empty-diagram",x:"360",y:"185",textAnchor:"middle"},"\u4ECE\u8BBE\u5907\u5E93\u653E\u7F6E\u7B2C\u4E00\u4E2A\u5143\u4EF6"),i.pipes.map(D=>{let se=E.get(D.from),re=E.get(D.to),fe=D.diagramVia??[],We=S(re,fe.at(-1)??se.diagram,D.toPort),[ce,Ee]=S(se,fe[0]??re.diagram,D.fromPort)??se.diagram,[J,ne]=We??re.diagram,q=J-ce,oe=ne-Ee,_e=We||fe.length?ne:ne-Math.sign(oe)*7,ge=[[ce,Ee],...fe,[J,_e]],Y=[ce+q*.31,Ee],z=[ce+q*.69,_e];if(fe.length){let ke=-1;for(let Ce=1;Ce<ge.length;Ce++){let qe=Math.hypot(ge[Ce][0]-ge[Ce-1][0],ge[Ce][1]-ge[Ce-1][1]);qe>ke&&(ke=qe,Y=ge[Ce-1],z=ge[Ce])}}let Z=(Y[0]+z[0])/2,pe=(Y[1]+z[1])/2,ue=e.flow10kSm3d[D.id],ve=fe.length?"M "+ge.map(ke=>ke.join(" ")).join(" L "):`M ${ce} ${Ee} L ${ce+q*.31} ${Ee} L ${ce+q*.69} ${_e} L ${J} ${_e}`,Ae=Math.atan2(z[1]-Y[1],z[0]-Y[0])*180/Math.PI+(ue<0?180:0);return je.createElement("g",{key:D.id,role:"button",tabIndex:"0","aria-label":D.id,"aria-pressed":n===D.id,onKeyDown:ke=>g.mode==="select"&&G(ke,D.id),onClick:()=>g.mode==="select"&&s(D.id),className:"sn-hit"},n===D.id&&je.createElement("path",{d:ve,fill:"none",className:"sn-pipe-halo",strokeWidth:"15"}),je.createElement("path",{d:ve,fill:"none",stroke:t.color(D),strokeWidth:1.5+D.dn/220,strokeDasharray:ue===null?"2 4":ue===0?"5 3":void 0,strokeLinejoin:"round"}),je.createElement("path",{d:ve,fill:"none",stroke:"transparent",strokeWidth:"18"}),!!ue&&je.createElement("path",{d:"M-5 -5L5 0L-5 5",transform:`translate(${Z} ${pe}) rotate(${Ae})`,fill:t.color(D),stroke:"var(--sn-sheet)",strokeWidth:"1"}),je.createElement("text",{x:Z,y:pe-12,textAnchor:"middle",className:"sn-pipe-id"},D.id))}),te&&g.preview?.xy&&je.createElement("path",{className:"sn-connection-preview",d:"M "+[S(te,g.preview.xy,g.sourcePort)??te.diagram,...g.bends,g.preview.xy].map(D=>D.join(" ")).join(" L ")}),w.map(D=>je.createElement("g",{key:D.id,className:"sn-hit sn-node","data-sn-node":D.id,"data-source":te?.id===D.id,transform:`translate(${D.diagram.join(" ")})`,role:"button",tabIndex:"0","aria-label":D.name,"aria-pressed":D.id===n,...g.nodeEvents(D)},je.createElement("title",null,D.name," \xB7 ",_i[D.type]," \xB7"," ",e.pressureMPa[D.id]===null?"\u5F85\u5F55\u5165\u7EDD\u538B":e.pressureMPa[D.id]+" MPa(a)"),je.createElement("rect",{x:"-20",y:"-19",width:"40",height:"38",rx:"3",className:M.get(D.id)?.asset?"sn-node-back sn-kit-node-back":"sn-node-back",strokeWidth:"1"}),je.createElement(Bs,{type:D.type,scheme:d,mirrored:M.get(D.id)?.mirrored}),g.mode==="connect"&&M.get(D.id).ports.map((se,re)=>{if(!se.diagram)return null;let[fe,We]=v(se,M.get(D.id).mirrored);return je.createElement("circle",{key:re,className:"sn-connector",r:"3.6",cx:fe,cy:We,"data-occupied":as(i.pipes,D.id,re),role:"button",tabIndex:"0","aria-label":D.id+" \u63A5\u53E3 "+(re+1),onPointerDown:ce=>ce.stopPropagation(),onClick:ce=>{ce.stopPropagation(),g.portClick(D.id,re)},onKeyDown:ce=>{[" ","Enter"].includes(ce.key)&&(ce.stopPropagation(),ce.preventDefault(),g.portClick(D.id,re))}},je.createElement("title",null,D.id," \xB7 \u63A5\u53E3 ",re+1," \xB7 ",se.role))}),je.createElement("text",{textAnchor:"middle",y:"37",className:"sn-node-name"},D.name),je.createElement("text",{textAnchor:"middle",y:"52",className:"sn-pipe-id"},D.id))),V.map(({s:D,xy:se,y:re,w:fe})=>je.createElement("g",{key:D.tag,transform:`translate(${se.join(" ")})`,role:"button",tabIndex:"0","aria-label":"\u6D4B\u70B9 "+D.tag,"aria-pressed":o===D.tag,className:"sn-instrument-tag",onClick:()=>g.mode==="select"&&a(D),onKeyDown:We=>{g.mode==="select"&&(We.key==="Enter"||We.key===" ")&&(We.preventDefault(),a(D))}},je.createElement("circle",{r:"2"}),je.createElement("path",{d:`M0 0 l10 ${re+8} h11`,fill:"none",strokeWidth:".8"}),je.createElement("rect",{x:"21",y:re-4,width:fe,height:"18",rx:"2"}),je.createElement("text",{x:"25",y:re+9},D.tag)))))))}function Gb(i,e){for(let t=0;t<32;t++){let n=new Map,s=!1;for(let[r,o]of i.entries()){let a=Math.floor(o[0]/e),l=Math.floor(o[1]/e);for(let u=a-1;u<=a+1;u++)for(let d=l-1;d<=l+1;d++)for(let h of n.get(`${u},${d}`)??[]){let f=i[h],x=o[0]-f[0],g=o[1]-f[1],m=Math.hypot(x,g);if(m>=e-.01)continue;let p=m?Math.atan2(g,x):(r-h)*2.4,w=(e-m)/2;o[0]+=w*Math.cos(p),o[1]+=w*Math.sin(p),f[0]-=w*Math.cos(p),f[1]-=w*Math.sin(p),s=!0}let c=`${a},${l}`;n.has(c)||n.set(c,[]),n.get(c).push(r)}if(!s)break}}function Sm(i){if(!i.nodes.length)return i;let e=1/0,t=-1/0,n=1/0,s=-1/0;for(let{diagram:[h,f]}of i.nodes)e=Math.min(e,h),t=Math.max(t,h),n=Math.min(n,f),s=Math.max(s,f);let r=t-e,o=s-n,a=Math.max(r,o,1),l=([h,f])=>[(h-e)*100/Math.max(r,a*.55),(n-f)*100/Math.max(o,a*.55),0],c=i.nodes.map(h=>l(h.diagram)),u=c.map(h=>[...h]);Gb(u,Math.min(6,56/Math.sqrt(u.length)));let d=new Map(i.nodes.map((h,f)=>[h.id,f]));return{...i,nodes:i.nodes.map((h,f)=>({...h,enuM:u[f]})),pipes:i.pipes.map(h=>{let f=d.get(h.from),x=d.get(h.to),[g,m]=c[f],p=c[x][0]-g,w=c[x][1]-m,E=p*p+w*w,b=h.diagramVia?.map(M=>{let v=l(M),S=E?Math.max(0,Math.min(1,((v[0]-g)*p+(v[1]-m)*w)/E)):.5;return v.map((y,T)=>y+(1-S)*(u[f][T]-c[f][T])+S*(u[x][T]-c[x][T]))});return{...h,viaM:b}}),sensors:(i.sensors??[]).map(h=>({...h,enuM:h.diagram?l(h.diagram):void 0}))}}var un=window.QwenPaw.host.React,sc=new L(0,1,0);function Wb(i,e,t,n,s){let r=t.clone().sub(e),o=new wt(new hi(n,n,Math.max(r.length(),.001),14),s);return o.position.copy(e).lerp(t,.5),o.quaternion.setFromUnitVectors(sc,r.normalize()),i.add(o),o}function Xb(i,e,t,n,s,r,o,a){let l=new xi({antialias:!0,alpha:!0});l.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),l.setClearColor(0,0),i.appendChild(l.domElement);let c=new Un,u=new Dt(37,1,.1,2e3),d=new vi(u,l.domElement);d.maxPolarAngle=Math.PI*.48,d.minDistance=3,d.maxDistance=330;let[[h,f],[x,g],[m,p]]=jl([...e.nodes.map(Y=>Y.enuM),...(e.sensors??[]).map(Y=>Y.enuM).filter(Boolean),...e.pipes.flatMap(Y=>Y.viaM??[])]),w=80/Math.max(f-h,g-x,p-m,1),E=-1,b=a?.34:1,M=([Y,z,Z])=>new L((Y-(h+f)/2)*w,(Z-m)*w+1.3,((x+g)/2-z)*w),v=new Map(e.nodes.map(Y=>[Y.id,M(Y.enuM)])),S=Y=>new Tn({color:Y,roughness:.55}),y=new Ps(120,30,7504786,9279649);y.material.transparent=!0,y.material.opacity=.33,y.position.y=E,c.add(y),c.add(new Ui(16777215,11257783,2));let T=new jn(16775403,2.2);T.position.set(-30,80,30),c.add(T);let R=[],P=[],I=[],N=[],V=(Y,z)=>(Y.userData.id=z,R.push(Y),Y);function B(Y,z,Z,pe,ue,ve,Ae,ke=0){let Ce=new wt(new ci(Z,pe,ue),S(Ae));return Ce.position.copy(z),Ce.position.x+=ke,Ce.position.y+=ve,c.add(Ce),V(Ce,Y)}let j=new Map(v),G=[],te=new Map;for(let Y of e.nodes){let z=v.get(Y.id),{part:Z,ports:pe}=tc(Y.type,r.get(Y.id),o);Z.scale.setScalar(1.28*b),Z.position.copy(z);let ue=e.pipes.find(Ve=>Ve.from===Y.id||Ve.to===Y.id);if(ue){let Ve=ue.from===Y.id,O=Ve?ue.viaM?.[0]:ue.viaM?.at(-1),Je=(O?M(O):v.get(Ve?ue.to:ue.from)).clone().sub(z);if(pe){let A=pe.filter(F=>Math.hypot(F.direction.x,F.direction.z)>.1),_=Ve?"outlet":"inlet",U=pe[ue[Ve?"fromPort":"toPort"]]??A.find(F=>F.role.includes(_))??A.find(F=>F.direction.x*(Ve?1:-1)>.1)??A[0];U&&(Z.rotation.y=Math.atan2(-Je.z,Je.x)-Math.atan2(-U.direction.z,U.direction.x))}else Je.multiplyScalar(Ve?1:-1),Z.rotation.y=Math.atan2(-Je.z,Je.x)}Z.traverse(Ve=>{Ve.isMesh&&V(Ve,Y.id)}),c.add(Z);let ve=new Rt().setFromObject(Z),Ae=ve.isEmpty()?z.y:ve.min.y,ke=B(Y.id,z,4.8*b,.18,2.9*b,Ae-z.y-.09,12107712);N.push([Y.id,ke]),te.set(Y.id,{part:Z,type:Y.type,ports:pe});let Ce=document.createElement("span");Ce.textContent=Y.id,Ce.className="sn-tag",i.appendChild(Ce);let qe=["junction","valve","splitter"].includes(Y.type);P.push({tag:Ce,anchor:z.clone().addScaledVector(sc,4.4*b),id:Y.id,priority:qe?0:1})}function D(Y,z,Z){let{part:pe,type:ue,ports:ve}=te.get(Y);if(ve?.length)return pe.updateWorldMatrix(!0,!1),ve[Z]?pe.localToWorld(ve[Z].position.clone()):ve.map(({position:Ve,direction:O})=>{let gt=pe.localToWorld(Ve.clone()),Je=z.clone().sub(gt),A=O.clone().transformDirection(pe.matrixWorld).dot(Je.clone().normalize());return{point:gt,score:A*2-Je.length()*.1}}).reduce((Ve,O)=>Ve.score>=O.score?Ve:O).point;let Ae={separator:[[-1.45,-.05,0],[1.45,1.585,0]],dehydrator:[[-1.45,-.05,0],[1.45,2.555,0]],filter:[[-1.45,-.05,0],[1.45,1.203,0]],well:[[-1.1,.18,0],[1.18,.18,0]],manifold:[[-1.65,0,0],[1.65,0,0],[-1,0,.99],[0,0,.99],[1,0,.99]],compressor:[[1.65,.06,0],[1.38,1.14,0]],blind:[[-1.45,0,0]],flange:[[-1.65,0,0],[1.65,0,0]]},ke=["pipe","tee","cross","gate","ball","globe","check","regulator","esd","choke","meter","orifice","support","blowdown","arrestor"];return(Ae[ue]??(ke.includes(ue)?[[-1.45,0,0],[1.45,0,0]]:[[0,0,0]])).map(qe=>pe.localToWorld(new L(...qe))).reduce((qe,Ve)=>qe.distanceToSquared(z)<=Ve.distanceToSquared(z)?qe:Ve)}for(let Y of e.pipes){let z=[v.get(Y.from),...(Y.viaM??[]).map(M),v.get(Y.to)],Z=z[1],pe=z.at(-2);z[0]=D(Y.from,Z,Y.fromPort),z[z.length-1]=D(Y.to,pe,Y.toPort);let ue=S(16777215),ve=Math.min(.39,Math.max(.14,Y.dn/950))*(a?.55:1),Ae=0,ke=z[0],Ce=z.at(-1);for(let O=1;O<z.length;O++){let gt=z[O-1],Je=z[O],A=gt.distanceTo(Je);A>Ae&&(Ae=A,ke=gt,Ce=Je),A>0&&V(Wb(c,gt,Je,ve,ue),Y.id)}let qe=Ce.clone().sub(ke).normalize(),Ve=new wt(new no(ve*2.35,ve*5.8,12),S(16777215));Ve.position.copy(ke).lerp(Ce,.52),c.add(Ve),V(Ve,Y.id),I.push([Y,ue,Ve,qe]),j.set(Y.id,Ve.position)}let se=new Map;for(let Y of e.sensors??[]){let z=Y.enuM?M(Y.enuM):j.get(Y.target),Z=document.createElement("button");Z.className="sn-tag sn-sensor3d",Z.textContent=Y.tag,Z.setAttribute("aria-label","\u6D4B\u70B9 "+Y.tag),Z.onclick=()=>n(Y),i.appendChild(Z);let pe=se.get(Y.target)??0;se.set(Y.target,pe+1),Z.style.marginTop=-15-17*pe+"px",P.push({tag:Z,anchor:z.clone().addScaledVector(sc,2.2*b),priority:2}),G.push([Z,Y.tag])}let re=new wt(new As(2.7*b,.13*b,8,48),new wn({color:1334354}));re.rotation.x=Math.PI/2,c.add(re);let fe=null;if(a){P.sort((Y,z)=>z.priority-Y.priority);for(let Y of P)Y.width=Y.tag.offsetWidth+6,Y.height=Y.tag.offsetHeight+4,Y.marginTop=parseFloat(Y.tag.style.marginTop)||0}function We(){l.render(c,u);let Y=[],z=i.clientWidth,Z=i.clientHeight,pe=u.position.distanceTo(d.target)>72,ue=a&&P.find(Ae=>Ae.id===fe),ve=ue?[ue,...P.filter(Ae=>Ae!==ue)]:P;for(let{tag:Ae,anchor:ke,priority:Ce,id:qe,width:Ve,height:O,marginTop:gt}of ve){let Je=ke.clone().project(u),A=.5+.5*Je.x,_=.5-.5*Je.y,U=Math.abs(Je.x)>1||Math.abs(Je.y)>1||Math.abs(Je.z)>1;if(a&&!U&&(U=Ae.style.display==="none"||pe&&!Ce&&qe!==fe,!U)){let F=A*z-Ve/2,W=_*Z-O*.75+gt;U=Y.some(([le,me,k,K])=>F<le+k&&F+Ve>le&&W<me+K&&W+O>me),U||Y.push([F,W,Ve,O])}Ae.style.left=100*A+"%",Ae.style.top=100*_+"%",Ae.hidden=U}}function ce(){let Y=i.clientWidth,z=i.clientHeight;!Y||!z||(u.aspect=Y/z,u.updateProjectionMatrix(),l.setSize(Y,z),We())}function Ee(){d.target.set(0,(p-m)*w*.45,0);let Y=a?new L(0,.88,.475).multiplyScalar(Math.max(87,145/u.aspect)):new L(24,42,58).multiplyScalar(Math.max(1,1.75/u.aspect));u.position.copy(d.target).add(Y),d.update()}d.addEventListener("change",We);let J=new ResizeObserver(ce);J.observe(i),ce(),Ee();let ne=null,q=l.domElement;function oe(Y){ne=[Y.clientX,Y.clientY]}function _e(Y){if(!ne||Math.hypot(Y.clientX-ne[0],Y.clientY-ne[1])>5)return;let z=q.getBoundingClientRect(),Z=new _o;Z.setFromCamera(new Le(2*(Y.clientX-z.left)/z.width-1,1-2*(Y.clientY-z.top)/z.height),u);let pe=Z.intersectObjects(R,!1)[0];pe&&t(pe.object.userData.id)}let ge=Y=>{Y.preventDefault(),s("\u4E09\u7EF4\u56FE\u5F62\u4E0A\u4E0B\u6587\u4E2D\u65AD\uFF0C\u53EF\u5207\u56DE\u4E8C\u7EF4\u540E\u91CD\u8BD5\u3002")};return q.addEventListener("pointerdown",oe),q.addEventListener("pointerup",_e),q.addEventListener("webglcontextlost",ge),{reset:Ee,update(Y,z,Z,pe,ue){fe=Z;for(let[ve,Ae]of G)ve.style.display=pe?"":"none",ve.setAttribute("aria-pressed",String(ue===Ae));for(let[ve,Ae,ke,Ce]of I)Ae.color.set(z.color(ve)),Ae.emissive.set(ve.id===Z?1393725:0),ke.material.color.copy(Ae.color),ke.visible=!!Y.flow10kSm3d[ve.id],ke.quaternion.setFromUnitVectors(sc,Ce.clone().multiplyScalar(Y.flow10kSm3d[ve.id]<0?-1:1)),ve.id===Z&&re.position.copy(ke.position);re.visible=j.has(Z);for(let[ve,Ae]of N)Ae.material.color.set(ve===Z?5552540:13030860),ve===Z&&re.position.copy(v.get(ve));We()},dispose(){J.disconnect(),d.dispose(),q.removeEventListener("webglcontextlost",ge),q.removeEventListener("pointerdown",oe),q.removeEventListener("pointerup",_e),Oi(c),l.dispose(),l.forceContextLoss(),i.replaceChildren()}}}function wm({model:i,c:e,colors:t,selected:n,onPick:s,onSensor:r,showSensors:o,sensorTag:a,iconScheme:l,expanded:c}){let u=un.useRef(null),d=un.useRef(null),[h,f]=un.useState(""),[x,g]=un.useState(""),m=un.useRef(null);m.current=[e,t,n,o,a];let p=un.useMemo(()=>{if(c)return Sm(i);let w=i.nodes.filter(S=>S.enuM),E=new Set(w.map(S=>S.id)),b=i.pipes.filter(S=>E.has(S.from)&&E.has(S.to)),M=new Set([...E,...b.map(S=>S.id)]),v=(i.sensors??[]).filter(S=>S.enuM||M.has(S.target));return{...i,nodes:w,pipes:b,sensors:v}},[i,c]);return un.useEffect(()=>{if(!p.nodes.length){f(c?"\u8BF7\u5148\u6DFB\u52A0\u5143\u4EF6\u3002":"\u8BF7\u5728\u6A21\u578B\u4E2D\u586B\u5199\u5143\u4EF6\u7684 ENU \u5750\u6807\u540E\u67E5\u770B\u4E09\u7EF4\u7A7A\u95F4\u56FE\u3002");return}f("");let w=new AbortController,E=new Map(p.nodes.map(v=>[v.id,l]));for(let v of p.pipes)v.fromPort!=null&&E.set(v.from,Fi),v.toPort!=null&&E.set(v.to,Fi);let b=[...new Set(p.nodes.map(v=>ti(v.type,E.get(v.id))).filter(Boolean))];g(b.length?"\u6B63\u5728\u8F7D\u5165\u65B9\u6848\u4E09\u7EF4\u6A21\u578B\u2026":"");function M(v,S){if(w.signal.aborted){Oi(...v.values());return}g(S.length?"\u90E8\u5206\u8BBE\u5907\u6A21\u578B\u6682\u4E0D\u53EF\u7528\uFF0C\u5DF2\u4FDD\u7559\u7BA1\u7EBF\u548C\u8BBE\u5907\u4F4D\u7F6E\u3002":"");try{d.current=Xb(u.current,p,s,r,f,E,v,c),d.current.update(...m.current)}catch{Oi(...v.values()),f("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u542F\u7528 WebGL 2\uFF0C\u53EF\u4F7F\u7528\u4E8C\u7EF4\u5DE5\u827A\u56FE\u67E5\u770B\u540C\u4E00\u7EC4\u6570\u636E\u3002")}}return b.length?ec(b,w.signal).then(({models:v,failed:S})=>M(v,S)):M(new Map,[]),()=>{w.abort(),d.current?.dispose(),d.current=null}},[p,s,r,l,c]),un.useEffect(()=>{d.current?.update(e,t,n,o,a)},[e,t,n,i,o,a]),un.createElement("div",{className:"sn-space"},un.createElement("div",{className:"sn-webgl",ref:u}),h?un.createElement("p",{role:"alert"},h):un.createElement(un.Fragment,null,un.createElement("button",{className:"sn-reset",onClick:()=>d.current?.reset()},"\u590D\u4F4D\u89C6\u89D2"),(x||p.nodes.length<i.nodes.length)&&un.createElement("p",{className:"sn-spatial-note",role:"status"},x||"\u4EC5\u663E\u793A\u5DF2\u586B\u5199 ENU \u5750\u6807\u7684\u5143\u4EF6\u53CA\u76F8\u8FDE\u7BA1\u6BB5\u3002")))}var Tm=`/* Workbench chrome shares the console's theme, density and type scale. */
.sn-app {
  --sn-bg: var(--app-bg, #f5f6f8);
  --sn-card: var(--app-surface, #fff);
  --sn-soft: var(--app-surface-subtle, #f7f8fa);
  --sn-inset: var(--app-surface-sunken, #f2f4f6);
  --sn-ink: var(--app-text, #25292e);
  --sn-muted: var(--app-card-muted, var(--app-text-secondary, #626b74));
  --sn-line: var(--app-border, #e0e3e7);
  --sn-rule: var(--app-border-subtle, #ecedef);
  --sn-control-border: var(--app-border-strong, #cbd0d6);
  --sn-accent: var(--app-action-link, var(--app-accent-text, #245caa));
  --sn-selected: color-mix(in srgb, var(--sn-accent) 9%, var(--sn-card));
  --sn-hover: var(--app-state-hover-bg, #eff1f4);
  --sn-caption: var(--app-font-caption, 12px);
  --sn-secondary: var(--app-font-secondary, 13px);
  --sn-body: var(--app-font-body, 14px);
  --sn-subtitle: var(--app-font-subtitle, 16px);
  --sn-title: var(--app-font-title, 20px);
  --sn-control: var(--app-control-sm, 32px);
  --sn-round: min(var(--app-radius, 10px), 9px);
  --sn-mono: "Cascadia Code", Consolas, "SFMono-Regular", monospace;
  --sn-sheet: color-mix(in srgb, var(--sn-card) 96%, #798da1);
  --sn-gridline: color-mix(in srgb, var(--sn-muted) 10%, transparent);
  --sn-draw-ink: color-mix(in srgb, var(--sn-ink) 78%, #4e6c80);
  --sn-tag-ink: color-mix(in srgb, var(--sn-ink) 73%, #3b7088);
  display: block;
  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 0;
  color: var(--sn-ink);
  background: var(--sn-card);
  font:
    var(--sn-body) / 1.5 -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    "Microsoft YaHei UI",
    sans-serif;
  font-variant-numeric: tabular-nums;
  container: sn-workbench / inline-size;
}
.sn-app *,
.sn-app *::before,
.sn-app *::after {
  box-sizing: border-box;
}
.sn-app [hidden] {
  display: none !important;
}
.sn-app :is(h1, h2, h3, h4, p, dl, dt, dd, figure) {
  margin: 0;
}
.sn-app :is(button, select, input) {
  font: inherit;
  color: inherit;
}
.sn-app button,
.sn-app select,
.sn-app input:is([type="search"], :not([type])) {
  border: 1px solid var(--sn-control-border);
  border-radius: 6px;
  background: var(--sn-card);
  min-height: var(--sn-control);
  min-width: 0;
  padding: 4px 9px;
  font-size: var(--sn-secondary);
}
.sn-app button {
  cursor: pointer;
  line-height: 1.4;
}
.sn-app button:enabled:hover {
  background: var(--sn-hover);
}
.sn-app button:disabled {
  opacity: var(--app-disabled-opacity, 0.5);
  cursor: default;
}
.sn-app :is(button, select, input, summary, [tabindex]):focus-visible {
  outline: 2px solid var(--app-focus-ring, var(--sn-accent));
  outline-offset: 2px;
}
.sn-app button.sn-primary {
  background: var(--app-action-bg, var(--sn-accent));
  border-color: transparent;
  color: var(--app-action-fg, #fff);
}
.sn-app button.sn-primary:hover {
  background: var(--app-action-hover, var(--sn-accent));
}
.sn-app select {
  cursor: pointer;
}
.sn-app small {
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-app code,
.sn-code,
.sn-table-link {
  font-family: var(--sn-mono);
}
.sn-icon {
  width: var(--app-icon-md, 16px);
  height: var(--app-icon-md, 16px);
  flex: none;
  vertical-align: middle;
}
.sn-layout {
  display: grid;
  grid-template-columns: 184px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
}
.sn-rail {
  display: flex;
  flex-direction: column;
  background: var(--sn-card);
  border-right: 1px solid var(--sn-line);
  padding: 0 12px 14px;
  min-height: 0;
  overflow: auto;
}
.sn-brand {
  display: flex;
  gap: 10px;
  align-items: center;
  min-height: 78px;
  padding: 8px 6px;
  border-bottom: 1px solid var(--sn-rule);
}
.sn-brand-mark {
  color: var(--sn-card);
  background: var(--sn-ink);
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: grid;
  place-items: center;
}
.sn-brand-mark .sn-icon {
  width: 22px;
  height: 22px;
}
.sn-brand h1 {
  font-size: var(--sn-subtitle);
  font-weight: 680;
  letter-spacing: 0.03em;
}
.sn-nav {
  display: grid;
  gap: 24px;
  padding: 21px 0;
}
.sn-nav-group,
.sn-files {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.sn-nav h2,
.sn-files h2 {
  font-size: var(--sn-caption);
  color: var(--sn-muted);
  font-weight: 550;
  line-height: 1.5;
  padding: 0 9px 5px;
}
.sn-nav button,
.sn-files button {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: var(--app-control-md, 36px);
  border: 0;
  background: transparent;
  text-align: left;
  padding: 7px 10px;
}
.sn-nav button[aria-pressed="true"],
.sn-nav button[aria-pressed="true"]:hover {
  color: var(--sn-accent);
  background: var(--sn-selected);
  font-weight: 650;
}
.sn-files {
  margin-top: auto;
  border-top: 1px solid var(--sn-rule);
  padding-top: 14px;
}
.sn-files button {
  font-size: var(--sn-secondary);
  min-height: var(--sn-control);
}
.sn-content {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0 clamp(14px, 1.6vw, 26px) 14px;
  background: var(--sn-bg);
}
.sn-page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 15px 87px 16px 0;
  min-height: 80px;
}
.sn-page-head h2 {
  font-size: calc(var(--sn-title) * 1.13);
  font-weight: 660;
  letter-spacing: 0.01em;
  line-height: 1.35;
  margin-top: 4px;
}
.sn-context,
.sn-case,
.sn-actions,
.sn-tabs,
.sn-plot-tools,
.sn-meas-toggle,
.sn-chips,
.sn-pane-head h2,
.sn-pane-head h3,
.sn-plates figcaption,
.sn-meas-time > span {
  display: flex;
  align-items: center;
  gap: 7px;
}
.sn-context,
.sn-case,
.sn-library-count {
  font-size: var(--sn-secondary);
  color: var(--sn-muted);
}
.sn-context .sn-icon {
  width: 15px;
  height: 15px;
}
.sn-source {
  border-inline-start: 1px solid var(--sn-control-border);
  line-height: 1;
  padding-inline-start: 9px;
  margin-inline-start: 2px;
}
.sn-case {
  gap: 9px;
}
.sn-case select {
  min-width: 112px;
}
.sn-actions {
  gap: 6px;
  flex-wrap: wrap;
}
.sn-actions button,
.sn-manual,
.sn-chips button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.sn-panel,
.sn-project-strip,
.sn-register {
  border: 1px solid var(--sn-line);
  border-radius: var(--sn-round);
  background: var(--sn-card);
  overflow: hidden;
  min-width: 0;
}
.sn-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(234px, 21%, 295px);
  gap: 12px;
  align-items: stretch;
}
.sn-pane-head,
.sn-plot-head,
.sn-dock-head,
.sn-legend,
.sn-meas-time,
.sn-sheet-footer,
.sn-pager,
.sn-attribute-head,
.sn-staged {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
}
.sn-pane-head,
.sn-plot-head {
  min-height: 51px;
  border-bottom: 1px solid var(--sn-line);
  padding: 9px 12px;
}
.sn-pane-head h2,
.sn-pane-head h3,
.sn-index-head h3 {
  font-size: var(--sn-body);
  font-weight: 640;
}
.sn-plot-head {
  flex-wrap: wrap;
}
.sn-tabs {
  border: 1px solid var(--sn-line);
  border-radius: 7px;
  padding: 2px;
  background: var(--sn-inset);
  gap: 1px;
}
.sn-tabs button {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 5px;
  padding: 3px 8px;
  font-size: var(--sn-secondary);
  color: var(--sn-muted);
}
.sn-tabs button[aria-pressed="true"] {
  background: var(--sn-card);
  border-color: var(--sn-control-border);
  color: var(--sn-ink);
  font-weight: 630;
}
.sn-plot-tools {
  gap: 9px;
  flex-wrap: wrap;
}
.sn-plot-tools select {
  max-width: 12em;
}
.sn-meas-toggle {
  font-size: var(--sn-secondary);
  white-space: nowrap;
  cursor: pointer;
  gap: 4px;
}
.sn-meas-toggle input {
  margin: 0;
  accent-color: var(--app-action-bg, var(--sn-accent));
}
.sn-app button.sn-icon-button {
  display: grid;
  place-items: center;
  width: var(--sn-control);
  padding: 0;
}
.sn-plot {
  display: flex;
  flex-direction: column;
}
.sn-canvas {
  position: relative;
  min-height: 0;
  height: clamp(316px, 44vh, 520px);
}
.sn-legend {
  margin-top: auto;
  border-top: 1px solid var(--sn-line);
  flex-wrap: wrap;
  min-height: 34px;
  padding: 6px 12px;
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-legend > div {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.sn-legend b {
  font: inherit;
  font-family: var(--sn-mono);
  color: var(--sn-ink);
}
.sn-legend i {
  display: inline-flex;
  overflow: hidden;
  border-radius: 2px;
}
.sn-legend u {
  width: 10px;
  height: 5px;
}
.sn-inspector {
  display: flex;
  flex-direction: column;
  position: relative;
  min-height: 0;
}
.sn-inspector .sn-pane-head {
  padding-inline: 15px;
}
.sn-detail {
  padding: 13px 15px 15px;
  overflow: auto;
  flex: 1 1 0;
  min-height: 0;
  scrollbar-width: thin;
}
.sn-code,
.sn-register article header > code,
.sn-object-detail header > code {
  display: inline-block;
  max-width: 100%;
  color: var(--sn-accent);
  background: var(--sn-selected);
  border-radius: 4px;
  padding: 2px 6px;
  font-size: var(--sn-secondary);
  font-weight: 650;
  overflow-wrap: anywhere;
}
.sn-detail h3 {
  font-size: var(--sn-subtitle);
  font-weight: 630;
  line-height: 1.45;
  margin: 6px 0 12px;
}
.sn-reading {
  border-block: 1px solid var(--sn-rule);
  padding: 9px 0 10px;
  margin-bottom: 4px;
}
.sn-reading small {
  display: block;
}
.sn-reading strong {
  display: block;
  font: 600 calc(var(--sn-title) * 1.32) / 1.4 var(--sn-mono);
  letter-spacing: -0.035em;
}
.sn-reading em {
  font:
    normal 400 var(--sn-caption) / 1.4 "Segoe UI",
    "Microsoft YaHei UI",
    sans-serif;
  color: var(--sn-muted);
  letter-spacing: 0;
  white-space: nowrap;
}
.sn-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: baseline;
  gap: 6px;
  padding: 5px 0;
  font-size: var(--sn-secondary);
}
.sn-row dt,
.sn-link-title {
  color: var(--sn-muted);
}
.sn-row dd {
  text-align: right;
  overflow-wrap: anywhere;
}
.sn-detail h4,
.sn-attribute-head h4 {
  font-size: var(--sn-secondary);
  font-weight: 610;
}
.sn-link-title {
  border-top: 1px solid var(--sn-rule);
  padding: 10px 0 6px;
  margin-top: 5px !important;
}
.sn-chips {
  gap: 5px;
  flex-wrap: wrap;
}
.sn-chips button {
  min-height: 26px;
  font-size: var(--sn-caption);
  padding: 2px 7px;
}
.sn-chips .sn-icon {
  width: 11px;
  height: 11px;
  color: var(--sn-muted);
}
.sn-manual {
  margin-top: 10px;
}
.sn-instrument {
  padding: 9px;
  background: var(--sn-selected);
  border-radius: 6px;
  margin-bottom: 10px;
}
.sn-instrument h4 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 7px;
  margin-bottom: 4px;
}
.sn-instrument .sn-row {
  padding: 2px 0;
}
.sn-dock {
  margin-top: 12px;
}
.sn-dock-head {
  flex-wrap: wrap;
  border-bottom: 1px solid var(--sn-line);
  padding: 0 12px;
  min-height: 47px;
}
.sn-data-tabs {
  display: flex;
  align-self: stretch;
  gap: 15px;
}
.sn-data-tabs button {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 43px;
  padding: 0 2px;
  border: 0;
  border-radius: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  font-size: var(--sn-body);
  color: var(--sn-muted);
}
.sn-data-tabs button[aria-selected="true"] {
  color: var(--sn-ink);
  border-bottom-color: var(--sn-accent);
  font-weight: 630;
}
.sn-data-tabs span {
  background: var(--sn-inset);
  color: var(--sn-muted);
  font: 500 var(--sn-caption) / 1.5 var(--sn-mono);
  border-radius: 4px;
  padding: 0 5px;
}
.sn-dock .sn-actions {
  padding: 5px 0;
}
.sn-meas-time,
.sn-ez-caption,
.sn-sheet-footer,
.sn-pager {
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-meas-time {
  padding: 7px 12px;
  flex-wrap: wrap;
}
.sn-meas-time > span {
  flex-wrap: wrap;
}
.sn-meas-time time {
  font-variant-numeric: tabular-nums;
}
.sn-sheet-footer {
  padding: 10px 1px;
  flex-wrap: wrap;
}
.sn-scroll,
.sn-ez-scroll,
.sn-ez-attributes {
  overflow: auto;
}
.sn-app table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: var(--sn-secondary);
  line-height: 1.45;
  white-space: nowrap;
}
.sn-app td,
.sn-app th {
  padding: 6px 12px;
  text-align: left;
  height: var(--app-row-compact, 36px);
  border: 0;
  border-bottom: 1px solid var(--sn-rule);
}
.sn-app th {
  color: var(--sn-muted);
  font-weight: 540;
  background: var(--sn-soft);
}
.sn-app thead th {
  position: sticky;
  top: 0;
  z-index: 1;
}
.sn-app tbody tr:last-child > * {
  border-bottom: 0;
}
.sn-scroll tbody tr,
.sn-object-list tbody tr {
  cursor: pointer;
}
.sn-scroll tbody tr:hover,
.sn-object-list tbody tr:hover {
  background: var(--sn-hover);
}
.sn-app tr.sel {
  background: var(--sn-selected);
}
.sn-app tr.sel td:first-child {
  box-shadow: inset 2px 0 var(--sn-accent);
}
.sn-app .sn-table-link {
  padding: 0;
  min-height: 24px;
  border: 0;
  border-radius: 1px;
  background: transparent;
  color: var(--sn-accent);
  font: 550 var(--sn-secondary) / 1.4 var(--sn-mono);
  text-align: left;
}
.sn-sensor-table :is(th, td):nth-child(n + 5):nth-child(-n + 7),
.sn-pipe-table :is(th, td):nth-child(n + 3) {
  text-align: right;
}
.sn-status {
  white-space: nowrap;
}
.sn-status[data-comparable="true"]::before {
  content: "";
  display: inline-block;
  width: 5px;
  height: 5px;
  background: var(--app-success-text, #39815d);
  border-radius: 50%;
  margin-right: 5px;
  vertical-align: 0.18em;
}
.sn-notice,
.sn-staged {
  padding: 9px 13px;
  border: 1px solid var(--sn-line);
  border-radius: 6px;
  margin-block: 6px !important;
  background: var(--sn-card);
  overflow-wrap: anywhere;
  font-size: var(--sn-secondary);
}
.sn-error {
  color: var(--app-error-text, #bb372a);
}
.sn-empty {
  padding: 20px 14px;
  font-size: var(--sn-secondary);
  color: var(--sn-muted);
}
.sn-layout[data-focus="true"] {
  grid-template-columns: minmax(0, 1fr);
}
.sn-layout[data-focus="true"]
  :is(.sn-rail, .sn-summary, .sn-inspector, .sn-dock, .sn-sheet-footer) {
  display: none;
}
.sn-layout[data-focus="true"] .sn-grid {
  grid-template-columns: minmax(0, 1fr);
}
.sn-layout[data-focus="true"] .sn-content {
  padding-top: 8px;
}
.sn-layout[data-focus="true"] .sn-canvas {
  height: max(310px, calc(100dvh - 156px));
}
.sn-layout[data-focus="true"] .sn-plot-head {
  padding-right: 92px;
}
.sn-layout[data-focus="true"]
  .sn-ez
  > :is(.sn-page-head, .sn-project-strip, .sn-project-views, .sn-relations),
.sn-layout[data-focus="true"] .sn-overview-aside {
  display: none;
}
.sn-layout[data-focus="true"] .sn-ez .sn-overview-grid {
  grid-template-columns: minmax(0, 1fr);
}
.sn-layout[data-focus="true"] .sn-ez .sn-assembly-stage {
  height: max(310px, calc(100dvh - 170px));
}
.sn-layout[data-focus="true"] .sn-assembly-head {
  padding-inline-end: 92px;
}
@container sn-workbench (max-width:1120px) {
  .sn-layout {
    grid-template-columns: 150px minmax(0, 1fr);
  }
  .sn-rail {
    padding-inline: 8px;
  }
  .sn-content {
    padding-inline: 12px;
  }
  .sn-grid {
    grid-template-columns: minmax(0, 1fr) 218px;
    gap: 8px;
  }
  .sn-plot-tools {
    gap: 5px;
  }
  .sn-plot-head {
    padding: 7px 8px;
    gap: 6px;
  }
  .sn-inspector .sn-pane-head,
  .sn-detail {
    padding-inline: 10px;
  }
}
@container sn-workbench (max-width:920px) {
  .sn-layout {
    display: flex;
    flex-direction: column;
  }
  .sn-rail {
    flex: none;
    overflow: visible;
    display: flex;
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 12px;
    border: 0;
    border-bottom: 1px solid var(--sn-line);
    padding: 8px 88px 8px 12px;
  }
  .sn-brand {
    min-height: 0;
    padding: 0;
    border: 0;
  }
  .sn-brand-mark {
    width: 27px;
    height: 27px;
  }
  .sn-nav,
  .sn-nav-group,
  .sn-files {
    display: flex;
    flex-direction: row;
    gap: 3px;
    align-items: center;
    padding: 0;
    margin: 0;
    border: 0;
    flex-wrap: wrap;
  }
  .sn-nav h2,
  .sn-files h2 {
    display: none;
  }
  .sn-nav button,
  .sn-files button {
    width: auto;
    padding: 3px 7px;
    min-height: 31px;
    gap: 4px;
  }
  .sn-files .sn-icon {
    display: none;
  }
  .sn-content {
    flex: 1;
  }
  .sn-page-head {
    padding-right: 0;
    min-height: 68px;
  }
  .sn-detail {
    padding: 10px;
  }
}
@container sn-workbench (max-width:710px) {
  .sn-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .sn-detail {
    flex: auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
    align-content: start;
    align-items: start;
    gap: 4px 15px;
  }
  .sn-detail > :is(.sn-code, h3, .sn-reading) {
    grid-column: 1;
    justify-self: start;
  }
  .sn-detail h3 {
    margin: 0;
  }
  .sn-reading {
    width: 100%;
    border: 0;
  }
  .sn-detail > dl {
    grid-column: 2;
    grid-row: 1 / span 3;
  }
  .sn-row {
    padding: 3px 0;
  }
  .sn-instrument {
    grid-column: 1/-1;
    grid-row: 4;
  }
  .sn-link-title {
    padding: 0;
    border: 0;
    justify-self: start;
  }
  .sn-chips {
    justify-content: end;
  }
  .sn-canvas {
    height: clamp(260px, 43vh, 380px);
  }
  .sn-content {
    padding-inline: 8px;
  }
  .sn-dock {
    margin-top: 8px;
  }
  .sn-dock-head {
    padding-inline: 9px;
    gap: 0 10px;
  }
}
@container sn-workbench (max-width:480px) {
  .sn-rail {
    display: grid;
    gap: 5px;
    padding: 9px;
  }
  .sn-nav {
    flex-wrap: wrap;
  }
  .sn-nav-group {
    display: contents;
  }
  .sn-nav .sn-icon {
    display: none;
  }
  .sn-canvas {
    height: clamp(230px, 62cqw, 300px);
  }
  .sn-nav button,
  .sn-files button {
    white-space: nowrap;
  }
  .sn-files {
    border-top: 1px solid var(--sn-rule);
    padding-top: 3px;
  }
  .sn-page-head {
    padding-block: 11px;
  }
  .sn-legend {
    gap: 4px;
  }
  .sn-meas-time {
    gap: 4px;
  }
  .sn-case {
    gap: 4px;
    font-size: var(--sn-caption);
  }
  .sn-case select {
    min-width: 0;
  }
  .sn-tabs button {
    padding: 4px 6px;
  }
  .sn-layout[data-focus="true"] .sn-plot-head {
    padding-top: 48px;
    padding-right: 8px;
  }
}
`;var Em=`/* Drafting surfaces, the component register and the source-object browser. */
.sn-canvas,
.sn-drawing,
.sn-ez-wells {
  background-color: var(--sn-sheet);
  background-image: linear-gradient(var(--sn-gridline) 1px, transparent 1px),
    linear-gradient(90deg, var(--sn-gridline) 1px, transparent 1px);
  background-size: 32px 32px;
  background-position: center;
}
.sn-diagram,
.sn-space,
.sn-webgl {
  display: block;
  width: 100%;
  height: 100%;
}
.sn-diagram,
.sn-drawing {
  color: var(--sn-draw-ink);
}
.sn-hit,
.sn-instrument-tag {
  cursor: pointer;
}
.sn-node-name {
  font:
    600 14px "Segoe UI",
    "Microsoft YaHei UI",
    sans-serif;
  fill: var(--sn-draw-ink);
}
.sn-kit-symbol {
  --sn-kit-ink: #263445;
  --sn-kit-accent: #2563eb;
  --sn-kit-soft: #eaf1ff;
}
.dark .sn-kit-symbol {
  --sn-kit-ink: #dce6f5;
  --sn-kit-accent: #79a6ff;
  --sn-kit-soft: #172a47;
}
.sn-kit-symbol.sn-kit-mono {
  --sn-kit-ink: currentColor;
  --sn-kit-accent: currentColor;
  --sn-kit-soft: none;
}
.sn-symbol-code {
  fill: currentColor;
  stroke: none;
  font: 700 8.4px var(--sn-mono);
}
.sn-pipe-id {
  font: 12px var(--sn-mono);
  fill: var(--sn-muted);
}
.sn-diagram .sn-pipe-id,
.sn-diagram .sn-node-name {
  paint-order: stroke;
  stroke: var(--sn-sheet);
  stroke-width: 2.5;
  stroke-linejoin: round;
}
.sn-node-back {
  fill: var(--sn-sheet);
  stroke: transparent;
}
.sn-node-back.sn-kit-node-back {
  fill-opacity: 0;
}
.sn-hit[aria-pressed="true"] .sn-kit-node-back {
  fill-opacity: 0.35;
}
.sn-hit[aria-pressed="true"] .sn-node-back {
  fill: var(--sn-selected);
  stroke: var(--sn-accent);
}
.sn-pipe-halo {
  stroke: var(--sn-accent);
  opacity: 0.19;
}
.sn-instrument-tag path,
.sn-instrument-tag rect {
  stroke: var(--sn-tag-ink);
}
.sn-instrument-tag {
  pointer-events: none;
}
.sn-diagram[data-tool="select"] .sn-instrument-tag rect {
  pointer-events: all;
}
.sn-instrument-tag circle,
.sn-instrument-tag text {
  fill: var(--sn-tag-ink);
}
.sn-instrument-tag rect {
  fill: var(--sn-sheet);
  stroke-width: 0.7;
}
.sn-instrument-tag text {
  font: 12px var(--sn-mono);
}
.sn-instrument-tag[aria-pressed="true"] rect {
  fill: var(--sn-selected);
  stroke: var(--sn-accent);
  stroke-width: 1.6;
}
.sn-instrument-tag[aria-pressed="true"] text {
  fill: var(--sn-accent);
}
.sn-space,
.sn-webgl,
.sn-part-webgl,
.sn-ez-scene {
  position: relative;
  overflow: hidden;
  background: var(--sn-sheet);
}
.sn-space canvas,
.sn-part-webgl canvas,
.sn-ez-scene canvas {
  display: block;
  touch-action: none;
}
.sn-reset,
.sn-space p {
  position: absolute;
  top: 9px;
  right: 10px;
}
.sn-space p,
.sn-part-webgl .sn-part-status {
  padding: 8px 12px;
  background: var(--sn-card);
  color: var(--sn-ink);
  font-size: var(--sn-secondary);
}
.sn-part-model {
  width: 100%;
  height: 100%;
}
.sn-part-status {
  position: absolute;
  top: 8px;
  left: 8px;
}
.sn-tag {
  position: absolute;
  transform: translate(-50%, -75%);
  padding: 1px 4px;
  border: 1px solid var(--sn-control-border);
  border-radius: 3px;
  color: var(--sn-draw-ink);
  background: var(--sn-card);
  font: 550 11px var(--sn-mono);
  pointer-events: none;
}
.sn-app button.sn-sensor3d {
  pointer-events: auto;
  min-height: 0;
  color: var(--sn-tag-ink);
  background: var(--sn-sheet);
  border-color: var(--sn-tag-ink);
  font: 11px var(--sn-mono);
  padding: 2px 4px;
  border-radius: 3px;
  transform: translate(8px, -100%);
  z-index: 1;
}
.sn-app button.sn-sensor3d[aria-pressed="true"] {
  background: var(--sn-selected);
  border-color: var(--sn-accent);
  color: var(--sn-accent);
}
.sn-icon-scheme {
  padding: 8px 12px;
  border-block: 1px solid var(--sn-line);
  background: var(--sn-card);
  font-size: var(--sn-secondary);
}
.sn-icon-scheme-controls,
.sn-icon-scheme-controls label,
.sn-icon-scheme-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}
.sn-icon-scheme-controls {
  justify-content: space-between;
}
.sn-icon-scheme-controls select {
  max-width: min(52vw, 22em);
}
.sn-icon-scheme-actions button {
  display: flex;
  align-items: center;
  gap: 5px;
}
.sn-icon-scheme > p {
  margin-top: 6px;
  color: var(--sn-muted);
}
.sn-icon-scheme > p[role="alert"] {
  color: var(--sn-error, var(--sn-ink));
}
.sn-register {
  display: grid;
  grid-template-columns: clamp(190px, 23%, 264px) minmax(0, 1fr);
}
.sn-register nav {
  border-right: 1px solid var(--sn-line);
  min-width: 0;
}
.sn-index-head {
  padding: 14px 12px 11px;
  border-bottom: 1px solid var(--sn-line);
}
.sn-index-head h3 {
  margin-bottom: 8px;
}
.sn-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 9px;
  border: 1px solid var(--sn-control-border);
  border-radius: 6px;
  background: var(--sn-card);
  min-width: 0;
  color: var(--sn-muted);
}
.sn-search:focus-within {
  outline: 2px solid var(--sn-accent);
  outline-offset: 1px;
}
.sn-app .sn-search input {
  min-width: 0;
  width: 100%;
  border: 0;
  padding: 4px 0;
  background: transparent;
  outline: none;
  color: var(--sn-ink);
}
.sn-index-scroll {
  max-height: clamp(315px, calc(100dvh - 235px), 920px);
  overflow: auto;
  padding: 0 7px 12px;
  scrollbar-width: thin;
}
.sn-index-scroll h3 {
  padding: 14px 8px 4px;
  color: var(--sn-muted);
  font-size: var(--sn-caption);
  font-weight: 560;
}
.sn-index-scroll button {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  border: 0;
  min-height: var(--app-row-compact, 36px);
  padding: 5px 7px;
  text-align: left;
  background: transparent;
}
.sn-index-scroll button svg {
  flex: none;
  width: 24px;
  height: 21px;
  color: var(--sn-draw-ink);
}
.sn-index-scroll button code {
  margin-left: auto;
  font-size: var(--sn-caption);
  color: var(--sn-muted);
}
.sn-index-scroll button[aria-pressed="true"] {
  background: var(--sn-selected);
  color: var(--sn-accent);
  font-weight: 620;
}
.sn-index-scroll button[aria-pressed="true"] :is(code, svg) {
  color: inherit;
}
.sn-register article {
  padding: clamp(12px, 2vw, 25px);
  min-width: 0;
}
.sn-register article header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}
.sn-register article header h3 {
  font-size: var(--sn-title);
  margin-top: 3px;
}
.sn-plates {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  border: 1px solid var(--sn-line);
  border-radius: 6px;
  overflow: hidden;
}
.sn-plates figure {
  min-width: 0;
}
.sn-plates figure + figure {
  border-left: 1px solid var(--sn-line);
}
.sn-plates figcaption {
  padding: 9px 12px;
  border-bottom: 1px solid var(--sn-line);
  font-size: var(--sn-secondary);
  font-weight: 580;
}
.sn-drawing,
.sn-part-webgl {
  display: block;
  width: 100%;
  height: clamp(230px, 35vh, 420px);
}
.sn-drawing g {
  stroke-width: 1.1;
  stroke-linecap: butt;
}
.sn-spec {
  display: grid;
  grid-template-columns: auto 1fr;
  margin-top: 13px !important;
  font-size: var(--sn-secondary);
}
.sn-spec > * {
  padding: 9px 7px;
  border-bottom: 1px solid var(--sn-rule);
}
.sn-spec dt {
  color: var(--sn-muted);
  padding-right: 16px;
}
.sn-project-strip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 20px;
  padding: 15px 17px;
}
.sn-project-id {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.sn-project-id > .sn-icon {
  width: 26px;
  height: 26px;
  color: var(--sn-muted);
}
.sn-project-id h3 {
  font-size: var(--sn-subtitle);
  font-weight: 610;
  overflow-wrap: anywhere;
}
.sn-project-strip dl {
  display: flex;
  gap: clamp(12px, 2vw, 32px);
}
.sn-project-strip dl div {
  border-left: 1px solid var(--sn-line);
  padding-left: clamp(10px, 1.3vw, 22px);
}
.sn-project-strip dt,
.sn-attribute-head span {
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-project-strip dd {
  font: 600 var(--sn-title) / 1.4 var(--sn-mono);
}
.sn-project-views {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 14px;
  margin: 8px 2px 12px;
  color: var(--sn-muted);
  font-size: var(--sn-secondary);
}
.sn-project-views details[open] {
  width: 100%;
}
.sn-ez summary {
  cursor: pointer;
  padding: 3px 0;
}
.sn-ez-wells {
  display: block;
  border: 1px solid var(--sn-line);
  border-radius: 6px;
  width: 100%;
  height: 230px;
  margin-top: 6px;
}
.sn-ez-wells text {
  font: 12px sans-serif;
  fill: var(--sn-muted);
}
.sn-ez-wells g {
  cursor: pointer;
}
.sn-well-point {
  fill: var(--sn-tag-ink);
  stroke: var(--sn-sheet);
}
.sn-ez-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.02fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.sn-object-list .sn-pane-head,
.sn-object-detail .sn-pane-head {
  padding: 11px 14px;
}
.sn-ez-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  padding: 9px 12px;
}
.sn-ez-controls .sn-search {
  flex: 1 1 145px;
}
.sn-ez-controls select {
  max-width: 100%;
}
.sn-object-list .sn-ez-controls select {
  min-width: 112px;
  max-width: 48%;
}
.sn-ez-scroll {
  height: clamp(290px, calc(100dvh - 370px), 740px);
}
.sn-ez table {
  white-space: normal;
  overflow-wrap: anywhere;
}
.sn-ez td,
.sn-ez th {
  padding: 6px 11px;
}
.sn-ez-scroll table {
  table-layout: fixed;
}
.sn-ez-scroll th:first-child {
  width: 43%;
}
.sn-ez-scroll th:last-child {
  width: 21%;
}
.sn-ez .sn-table-link {
  word-break: break-word;
}
.sn-pager,
.sn-attribute-head {
  padding: 8px 12px;
  border-top: 1px solid var(--sn-line);
}
.sn-object-detail .sn-pane-head > code {
  max-width: 53%;
}
.sn-object-detail details {
  border-bottom: 1px solid var(--sn-rule);
  padding: 6px 13px;
  font-size: var(--sn-secondary);
}
.sn-object-detail details p {
  padding-block: 5px;
  color: var(--sn-muted);
}
.sn-object-detail details .sn-ez-controls {
  padding-inline: 0;
}
.sn-object-detail > .sn-ez-controls {
  justify-content: space-between;
  font-size: var(--sn-secondary);
}
.sn-ez-scene {
  height: clamp(170px, 23vh, 330px);
}
.sn-ez-caption {
  padding: 5px 12px;
}
.sn-ez-attributes {
  max-height: 280px;
}
.sn-ez-attributes th {
  width: 32%;
}
.sn-ez-empty {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 45px 20px;
  text-align: center;
}
.sn-ez-empty > .sn-icon {
  width: 32px;
  height: 32px;
  color: var(--sn-muted);
}
.sn-ez-empty p {
  color: var(--sn-muted);
  font-size: var(--sn-secondary);
}
@container sn-workbench (max-width:970px) {
  .sn-register {
    grid-template-columns: 182px minmax(0, 1fr);
  }
  .sn-ez-columns {
    gap: 8px;
  }
}
@container sn-workbench (max-width:710px) {
  .sn-ez-columns {
    grid-template-columns: minmax(0, 1fr);
  }
  .sn-ez-scroll {
    height: 270px;
  }
  .sn-project-strip {
    padding: 12px;
  }
  .sn-register {
    grid-template-columns: 155px minmax(0, 1fr);
  }
  .sn-index-scroll button {
    gap: 4px;
  }
  .sn-index-scroll button svg {
    width: 19px;
  }
  .sn-plates {
    grid-template-columns: minmax(0, 1fr);
  }
  .sn-plates figure + figure {
    border-left: 0;
    border-top: 1px solid var(--sn-line);
  }
  .sn-drawing,
  .sn-part-webgl {
    height: 200px;
  }
}
@container sn-workbench (max-width:500px) {
  .sn-register {
    grid-template-columns: minmax(0, 1fr);
  }
  .sn-register nav {
    border: 0;
    border-bottom: 1px solid var(--sn-line);
  }
  .sn-index-scroll {
    max-height: 155px;
  }
  .sn-index-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
  }
  .sn-index-head h3 {
    margin: 0;
  }
  .sn-project-strip dl {
    flex-wrap: wrap;
  }
  .sn-project-strip dl div:first-child {
    border: 0;
    padding-inline-start: 0;
  }
}

.sn-editor {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.sn-editor-tools,
.sn-editor-options,
.sn-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.sn-editor-tools,
.sn-editor-options {
  padding: 5px 10px;
  background: var(--sn-card);
  border-bottom: 1px solid var(--sn-line);
}
.sn-editor-tools {
  justify-content: space-between;
}
.sn-editor-options {
  min-height: 34px;
  gap: 6px 12px;
  font-size: var(--sn-secondary);
  color: var(--sn-muted);
}
.sn-editor-options label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.sn-editor-options input {
  width: 9em;
  min-height: 24px;
  padding: 2px 5px;
  border: 1px solid var(--sn-control-border);
  border-radius: 4px;
  color: var(--sn-ink);
  background: var(--sn-card);
}
.sn-editor-options input[type="number"] {
  width: 5.5em;
}
.sn-editor-viewport {
  position: relative;
  flex: 1;
  min-height: 0;
  background: inherit;
}
.sn-diagram {
  touch-action: none;
  user-select: none;
}
.sn-diagram[data-tool="select"],
.sn-diagram[data-tool="pan"],
.sn-diagram[data-tool="select"] .sn-node {
  cursor: grab;
}
.sn-diagram[data-panning="true"],
.sn-diagram[data-tool="select"] .sn-node:active {
  cursor: grabbing;
}
.sn-diagram:is([data-tool="connect"], [data-tool="add"]),
.sn-diagram[data-tool="connect"] .sn-node {
  cursor: crosshair;
}
.sn-diagram:is([data-tool="pan"], [data-tool="add"])
  :is(.sn-hit, .sn-instrument-tag),
.sn-diagram[data-tool="connect"] :is(.sn-hit:not(.sn-node), .sn-instrument-tag),
.sn-connection-preview {
  pointer-events: none;
}
.sn-connector {
  fill: var(--sn-sheet);
  stroke: var(--sn-accent);
  stroke-width: 1.5;
}
.sn-diagram .sn-node:is([data-source="true"], :hover) .sn-connector {
  fill: var(--sn-accent);
}
.sn-diagram .sn-node[data-source="true"] .sn-node-back {
  stroke: var(--sn-accent);
}
.sn-connection-preview {
  fill: none;
  stroke: var(--sn-accent);
  stroke-width: 2;
  stroke-dasharray: 6 4;
  vector-effect: non-scaling-stroke;
}
.sn-space p.sn-spatial-note {
  inset: auto auto 8px 8px;
}
.sn-zoom {
  display: flex;
  align-items: stretch;
  position: absolute;
  right: 10px;
  bottom: 9px;
  padding: 1px;
  border-radius: 6px;
  border: 1px solid var(--sn-control-border);
  background: var(--sn-card);
}
.sn-app .sn-zoom button {
  display: grid;
  place-items: center;
  border: 0;
  min-height: 26px;
  min-width: 27px;
  border-radius: 4px;
  padding: 2px 4px;
  font: var(--sn-caption) var(--sn-mono);
}
.sn-app .sn-zoom .sn-icon {
  width: 13px;
  height: 13px;
}
`;var Am=`.sn-layout[data-modeling="true"] {
  display: flex;
  flex-direction: column;
  --sn-model-accent: #286595;
  --sn-model-tint: color-mix(
    in srgb,
    var(--sn-model-accent) 9%,
    var(--sn-card)
  );
}
.dark .sn-layout[data-modeling="true"] {
  --sn-model-accent: #83b8df;
}
.sn-layout[data-modeling="true"] > .sn-rail {
  display: flex;
  flex: none;
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 16px;
  overflow: visible;
  padding: 6px 88px 6px 14px;
  border: 0;
  border-bottom: 1px solid var(--sn-line);
}
.sn-layout[data-modeling="true"] .sn-brand {
  min-height: 32px;
  padding: 0;
  border: 0;
}
.sn-layout[data-modeling="true"] .sn-brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 6px;
}
.sn-layout[data-modeling="true"] :is(.sn-nav, .sn-nav-group, .sn-files) {
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: 2px;
  padding: 0;
  margin: 0;
  border: 0;
}
.sn-layout[data-modeling="true"] :is(.sn-nav, .sn-files) h2 {
  display: none;
}
.sn-layout[data-modeling="true"] .sn-files {
  margin-left: auto;
}
.sn-layout[data-modeling="true"] :is(.sn-nav, .sn-files) button {
  width: auto;
  min-height: 30px;
  padding: 3px 8px;
  gap: 5px;
  white-space: nowrap;
}
.sn-layout[data-modeling="true"] .sn-nav button[aria-pressed="true"] {
  background: var(--sn-model-tint);
  color: var(--sn-model-accent);
}
.sn-layout[data-modeling="true"] .sn-content {
  flex: 1;
  padding: 0 12px 10px;
}
.sn-layout[data-modeling="true"] .sn-summary {
  padding: 10px 2px;
  min-height: 62px;
}
.sn-layout[data-modeling="true"] .sn-summary > div:first-child {
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  gap: 16px;
}
.sn-summary .sn-context select {
  max-width: min(34vw, 230px);
  min-height: 27px;
}
.sn-project-actions,
.sn-new-model,
.sn-new-form,
.sn-new-form label,
.sn-edit-params,
.sn-object-type,
.sn-library header,
.sn-library-switch,
.sn-form-actions {
  display: flex;
  align-items: center;
  gap: 7px;
}
.sn-project-actions {
  flex-wrap: wrap;
  gap: 12px;
}
.sn-new-form {
  flex-wrap: wrap;
  padding: 10px;
  margin-bottom: 8px;
  border: 1px solid var(--sn-line);
  border-radius: 5px;
  background: var(--sn-card);
}
.sn-new-form input {
  width: min(190px, 49vw);
}
.sn-layout[data-modeling="true"] .sn-grid {
  gap: 8px;
  grid-template-columns: minmax(0, 1fr) clamp(238px, 20%, 310px);
}
.sn-layout[data-modeling="true"] .sn-plot-head,
.sn-layout[data-modeling="true"] .sn-inspector .sn-pane-head {
  min-height: 42px;
  padding: 5px 9px;
}
.sn-layout[data-modeling="true"] .sn-canvas {
  height: clamp(400px, calc(100dvh - 320px), 920px);
}
.sn-editor-tools {
  justify-content: flex-start;
  gap: 7px 12px;
  padding: 5px 9px;
}
.sn-editor-tools .sn-tabs {
  border: 0;
  padding: 0;
  background: transparent;
  flex-wrap: wrap;
}
.sn-editor-tools .sn-tabs button[aria-pressed="true"] {
  color: var(--sn-model-accent);
  background: var(--sn-model-tint);
  border-color: color-mix(in srgb, var(--sn-model-accent) 30%, var(--sn-line));
}
.sn-editor-actions {
  margin-left: auto;
  gap: 3px;
}
.sn-editor-actions button,
.sn-library-switch {
  min-height: 27px;
  padding: 2px 7px;
}
.sn-model-body {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
}
.sn-library {
  flex: 0 0 clamp(155px, 16%, 204px);
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  color: var(--sn-ink);
  background: var(--sn-soft);
  border-right: 1px solid var(--sn-line);
}
.sn-library header {
  padding: 10px 10px 5px;
}
.sn-library h3 {
  font-size: var(--sn-secondary);
}
.sn-library-filter {
  display: grid;
  gap: 5px;
  padding: 4px 9px 8px;
}
.sn-library-filter select {
  width: 100%;
  min-height: 27px;
  font-size: var(--sn-caption);
}
.sn-library-scroll {
  flex: 1;
  overflow: auto;
  min-height: 0;
  scrollbar-width: thin;
}
.sn-library-items {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  padding: 0 8px 8px;
}
.sn-library-items button {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 3px;
  min-height: 61px;
  padding: 4px 1px;
  background: var(--sn-card);
  border: 1px solid var(--sn-line);
  border-radius: 4px;
  color: var(--sn-draw-ink);
  font-size: var(--sn-caption);
  line-height: 1.3;
  cursor: grab;
}
.sn-library-items svg {
  width: 35px;
  height: 30px;
}
.sn-library-items button:is(:hover, [aria-pressed="true"]) {
  border-color: var(--sn-model-accent);
  color: var(--sn-model-accent);
}
.sn-library-foot {
  text-align: center;
  padding: 6px;
  border-top: 1px solid var(--sn-line);
}
.sn-drafting-area {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.sn-library .sn-library-tabs {
  display: flex;
  padding: 4px 8px;
  gap: 3px;
}
.sn-library-tabs button {
  min-height: 26px;
  border: 0;
  background: transparent;
  font-weight: 560;
}
.sn-library-tabs button[aria-pressed="true"] {
  color: var(--sn-model-accent);
  box-shadow: inset 0 -2px var(--sn-model-accent);
}
.sn-object-tree {
  padding: 0 6px;
}
.sn-object-tree summary {
  padding: 5px;
  font-size: var(--sn-caption);
  font-weight: 600;
  cursor: pointer;
}
.sn-object-tree button {
  display: flex;
  width: 100%;
  gap: 5px;
  align-items: baseline;
  text-align: left;
  border: 0;
  background: transparent;
  font-size: var(--sn-caption);
  min-height: 26px;
}
.sn-object-tree button span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sn-object-tree button[aria-pressed="true"] {
  background: var(--sn-model-tint);
  color: var(--sn-model-accent);
}
.sn-editor-options {
  min-height: 29px;
  padding: 3px 10px;
  font-size: var(--sn-caption);
}
.sn-editor-options select {
  max-width: 138px;
  min-height: 24px;
}
.sn-editor-viewport {
  background-color: var(--sn-sheet);
}
.sn-empty-diagram {
  fill: var(--sn-muted);
  font: 15px sans-serif;
  pointer-events: none;
}
.sn-connector {
  cursor: crosshair;
}
.sn-diagram .sn-node .sn-connector[data-occupied="true"] {
  fill: var(--sn-muted);
  stroke: var(--sn-sheet);
}
.sn-edit-params {
  min-height: 28px;
  color: var(--sn-model-accent);
  margin-block: 8px;
}
.sn-object-type {
  justify-content: space-between;
}
.sn-property-form {
  display: grid;
  gap: 9px;
  padding: 6px 0;
}
.sn-property-form label {
  min-width: 0;
  display: grid;
  gap: 3px;
  font-size: var(--sn-caption);
  color: var(--sn-muted);
}
.sn-property-form :is(input, select) {
  width: 100%;
  min-width: 0;
  min-height: 29px;
  padding: 3px 6px;
  border: 1px solid var(--sn-control-border);
  background: var(--sn-card);
  border-radius: 4px;
  color: var(--sn-ink);
}
.sn-property-form fieldset {
  min-width: 0;
  display: grid;
  gap: 6px;
  border: 0;
  border-top: 1px solid var(--sn-line);
  margin: 3px 0 0;
  padding: 5px 0;
}
.sn-property-form legend {
  font-size: var(--sn-secondary);
  font-weight: 600;
  padding-right: 6px;
}
.sn-form-error {
  font-size: var(--sn-secondary);
  color: var(--app-danger-text, #a83730);
}
.sn-check-body {
  flex: 1 1 0;
  min-height: 0;
  overflow: auto;
  padding: 13px;
}
.sn-check-body h3 {
  font-size: var(--sn-subtitle);
}
.sn-check-body p {
  margin: 4px 0 10px;
  color: var(--sn-muted);
  font-size: var(--sn-caption);
}
.sn-check-body details {
  padding: 8px 0;
  border-top: 1px solid var(--sn-line);
  font-size: var(--sn-secondary);
}
.sn-check-body summary {
  cursor: pointer;
}
.sn-check-body summary b {
  float: right;
}
.sn-check-body .sn-chips {
  padding-top: 6px;
}
.sn-layout[data-modeling="true"][data-focus="true"] .sn-rail {
  display: none;
}
.sn-layout[data-modeling="true"][data-focus="true"] .sn-grid {
  grid-template-columns: 1fr;
}
.sn-layout[data-modeling="true"][data-focus="true"] .sn-canvas {
  height: max(375px, calc(100dvh - 155px));
}
@container sn-workbench (max-width: 1000px) {
  .sn-layout[data-modeling="true"] > .sn-rail {
    gap: 4px 8px;
  }
  .sn-layout[data-modeling="true"] .sn-grid {
    grid-template-columns: minmax(0, 1fr) 215px;
  }
  .sn-library {
    flex-basis: 140px;
  }
}
@container sn-workbench (max-width: 775px) {
  .sn-layout[data-modeling="true"] .sn-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .sn-layout[data-modeling="true"] .sn-detail {
    display: block;
    flex: auto;
  }
  .sn-check-body {
    flex-basis: auto;
  }
  .sn-layout[data-modeling="true"] .sn-canvas {
    height: clamp(440px, 62vh, 720px);
  }
  .sn-layout[data-modeling="true"] .sn-files {
    margin-left: 0;
  }
}
@container sn-workbench (max-width: 560px) {
  .sn-layout[data-modeling="true"] > .sn-rail {
    padding-right: 10px;
  }
  .sn-layout[data-modeling="true"] .sn-content {
    padding-inline: 6px;
  }
  .sn-layout[data-modeling="true"] .sn-summary > div:first-child {
    flex-wrap: wrap;
    flex-direction: row;
    gap: 5px;
  }
  .sn-model-body {
    flex-direction: column;
  }
  .sn-library {
    flex: none;
    display: grid;
    grid-template-columns: 1fr;
    border: 0;
    border-bottom: 1px solid var(--sn-line);
  }
  .sn-library header,
  .sn-library-foot {
    display: none;
  }
  .sn-object-tree {
    max-height: 100px;
  }
  .sn-library-filter {
    grid-template-columns: 1fr 1fr;
    padding: 5px;
  }
  .sn-library-items {
    display: flex;
    width: max-content;
    padding: 0 5px 5px;
  }
  .sn-library-items button {
    width: 66px;
    min-height: 46px;
  }
  .sn-library-items svg {
    width: 28px;
    height: 23px;
  }
  .sn-editor-tools {
    gap: 4px;
  }
  .sn-editor-tools .sn-tabs .sn-icon {
    display: none;
  }
  .sn-layout[data-modeling="true"] .sn-canvas {
    height: 570px;
  }
}
`;var Rr=window.QwenPaw,ae=Rr.host.React;function ko(i,e,t){let n=URL.createObjectURL(new Blob([e],{type:t})),s=document.createElement("a");s.href=n,s.download=i,s.click(),setTimeout(()=>URL.revokeObjectURL(n),2e3)}function Zb(){let i=Rr.host.useSelectedAgent?.()?.id??"default",e=Zp();return ae.createElement(Kb,{key:i,agentId:i,iconSchemes:e})}function Kb({agentId:i,iconSchemes:e}){let t="surface-network.drawings.v1."+encodeURIComponent(i)+"/",[n]=ae.useState(()=>um(t)),[s,r]=ae.useState(n.docs),[o,a]=ae.useState("field"),[l,c]=ae.useState(n.docs[0].initial),[u,d]=ae.useState("2D"),[h,f]=ae.useState(0),x=s.find(k=>k.id===o),[g,m]=ae.useState(null),[p,w]=ae.useState({}),E=Object.keys(p).length>0;ae.useEffect(()=>{if(!E)return;function k(K){K.preventDefault(),K.returnValue=""}return window.addEventListener("beforeunload",k),()=>window.removeEventListener("beforeunload",k)},[E]);let[b,M]=ae.useState(!1),v=ae.useRef({}),[S,y]=ae.useState("pressure"),[T,R]=ae.useState(()=>l.pipes.find(k=>k.id==="P-05")?.id??l.pipes[0]?.id??l.nodes[0]?.id??null),[P,I]=ae.useState(""),[N,V]=ae.useState(null),[B,j]=ae.useState(null),[G,te]=ae.useState(!0),[D,se]=ae.useState(Rr.host.fetch?"opening":"plan"),[re,fe]=ae.useState(void 0),[We,ce]=ae.useState("well"),[Ee,J]=ae.useState([]),[ne,q]=ae.useState(!1),oe=ae.useRef(new Map),_e=ae.useRef(null),ge=ae.useRef(0),Y=ae.useRef(null),z=ae.useRef(null);ae.useEffect(()=>{if(!Rr.host.fetch)return;let k=!0;async function K(){try{let ie=await Rr.host.fetch("/surface-network/ezwalker?agent_id="+encodeURIComponent(i));if(!ie.ok)throw Error("\u65E0\u6CD5\u8BFB\u53D6\u672C\u673A\u5DE5\u533A");let be=await ie.json();if(!k)return;fe(ye=>ye===void 0?be:ye),se(ye=>ye==="opening"?be?"overview":"plan":ye)}catch{k&&se(ie=>ie==="opening"?"overview":ie)}}return K(),()=>{k=!1}},[i]);let Z=ae.useCallback(k=>{R(k),V(null)},[]),pe=ae.useCallback(k=>{R(k.target),V(k.tag),te(!0)},[]);function ue(k){Z(k);let K=l.nodes.find(ie=>ie.id===k);if(K)j([...K.diagram]);else{let ie=l.pipes.find(be=>be.id===k);if(!ie)return;j(Zl(ie,l.nodes.find(be=>be.id===ie.from).diagram,l.nodes.find(be=>be.id===ie.to).diagram))}}function ve(k,K){try{dm(t,k,K),w(ie=>{if(!ie[k.id])return ie;let be={...ie};return delete be[k.id],be})}catch(ie){w(be=>({...be,[k.id]:ie.name==="Error"?ie.message:"\u672C\u673A\u5B58\u50A8\u5199\u5165\u5931\u8D25\u3002"}))}}function Ae(k,K=T){let ie=oe.current.get(o)??{past:[],future:[]};ie.past=[...ie.past.slice(-49),{model:l,selected:T}],ie.future=[],ie.model=k,oe.current.set(o,ie),ve(x,k),c(k),K!==T&&Z(K)}let ke=oe.current.get(o);function Ce(k,K){let ie=ke?.[k].pop();ie&&(ke[K].push({model:l,selected:T}),ke.model=ie.model,ve(x,ie.model),c(ie.model),Z(ie.selected))}let qe=ae.useCallback(k=>{se(k),q(!1),I(""),m(null),z.current&&(z.current.scrollTop=0)},[]),Ve=ae.useCallback(k=>{qe(k==="objects"?"ez":"overview")},[qe]);function O(k){if(!k||(qe("plan"),o===k.id))return;v.current[k.family]=k.id,a(k.id),j(null);let K=oe.current.get(k.id)?.model??k.initial;c(K),f(0),Z(k.id==="field"&&K.pipes.find(ie=>ie.id==="P-05")?.id||K.pipes[0]?.id||K.nodes[0]?.id||null)}function gt(k,K){let ie={id:crypto.randomUUID(),family:K,initial:k};ve(ie,k),r(be=>[...be,ie]),d("2D"),O(ie)}ae.useEffect(()=>{if(!ne)return;function k(K){K.key!=="Escape"||K.target.closest?.(".sn-editor[data-gesture='true']")||K.target!==window&&K.target!==document.body&&!z.current?.contains(K.target)||(K.preventDefault(),K.stopImmediatePropagation(),q(!1),Y.current?.focus())}return window.addEventListener("keydown",k,!0),()=>window.removeEventListener("keydown",k,!0)},[ne]);async function Je(k){let K=Array.from(k.target.files),ie=K[0];if(k.target.value="",!ie)return;let be=++ge.current;if(K.some(ye=>/\.(wlkx|wlp|db|package)$/i.test(ye.name))){J(K),qe("ez");return}try{if(K.length!==1)throw Error("\u8BF7\u9009\u62E9\u4E00\u4E2A JSON \u6A21\u578B");if(ie.size>5*1024*1024)throw Error("\u6587\u4EF6\u8D85\u8FC7 5 MB");let ye=Cr(JSON.parse(await ie.text()));if(be!==ge.current)return;gt(ye,"imported")}catch(ye){be===ge.current&&I("\u5BFC\u5165\u5931\u8D25 \xB7 "+ye.message)}}let A=o,_=l.cases[h],U=zp(l,_,S),F=u==="2D"?Mm:wm,W=ae.createElement("button",{ref:Y,className:"sn-icon-button",title:ne?"\u8FD8\u539F\u5DE5\u4F5C\u53F0\uFF08Esc\uFF09":"\u653E\u5927\u56FE\u9762","aria-label":ne?"\u8FD8\u539F\u5DE5\u4F5C\u53F0":"\u653E\u5927\u56FE\u9762","aria-pressed":ne,onClick:()=>{q(k=>!k),z.current&&(z.current.scrollTop=0)}},ae.createElement(Xe,{name:ne?"collapse":"expand"})),le=D==="plan",me=D==="overview"||D==="ez";return ae.createElement("main",{className:"sn-app","aria-label":"\u5730\u9762\u7BA1\u7F51"},ae.createElement("style",null,Tm+Em+Am),ae.createElement("div",{className:"sn-layout","data-focus":ne,"data-modeling":le},ae.createElement("div",{className:"sn-rail"},ae.createElement("div",{className:"sn-brand"},ae.createElement("span",{className:"sn-brand-mark"},ae.createElement(Xe,{name:"network"})),ae.createElement("h1",null,"\u5730\u9762\u7BA1\u7F51")),ae.createElement("nav",{className:"sn-nav","aria-label":"\u5DE5\u7A0B\u5BFC\u822A"},ae.createElement("div",{className:"sn-nav-group"},ae.createElement("h2",null,"\u5DE5\u7A0B\u56FE\u7EB8"),re&&ae.createElement("button",{"aria-pressed":D==="overview",onClick:()=>qe("overview")},ae.createElement(Xe,{name:"network"}),"\u5DE5\u533A\u603B\u56FE"),Object.entries(nc).filter(([k])=>s.some(K=>K.family===k)).map(([k,K])=>ae.createElement("button",{key:K,"aria-pressed":le&&x.family===k,onClick:()=>O(s.find(ie=>ie.id===v.current[k])??s.find(ie=>ie.family===k))},ae.createElement(Xe,{name:k==="imported"?"file":k}),K))),ae.createElement("div",{className:"sn-nav-group"},ae.createElement("h2",null,"\u5DE5\u7A0B\u8D44\u6599"),ae.createElement("button",{"aria-pressed":D==="ez",onClick:()=>qe("ez")},ae.createElement(Xe,{name:"folder"}),"eZWalker \u5DE5\u533A"),ae.createElement("button",{"aria-pressed":D==="register",onClick:()=>qe("register")},ae.createElement(Xe,{name:"register"}),"\u8BBE\u5907\u56FE\u518C"))),ae.createElement("div",{className:"sn-files"},ae.createElement("h2",null,"\u6A21\u578B\u6587\u4EF6"),ae.createElement("input",{type:"file",multiple:!0,hidden:!0,accept:".json,.wlkx,.wlp,.db,.package","aria-label":"\u7BA1\u7F51\u6A21\u578B\u6587\u4EF6",ref:_e,onChange:Je}),ae.createElement("button",{onClick:()=>_e.current.click()},ae.createElement(Xe,{name:"upload"}),"\u5BFC\u5165\u6A21\u578B"),ae.createElement("button",{disabled:me||D==="opening",onClick:()=>ko(l.name+"-\u7BA1\u7F51\u6A21\u578B.json",JSON.stringify(l,null,2),"application/json")},ae.createElement(Xe,{name:"download"}),"\u5BFC\u51FA\u6A21\u578B"),ae.createElement("button",{disabled:me||D==="opening",onClick:()=>ko(_.name+"-\u7BA1\u6BB5.csv",Hp(l,_),"text/csv;charset=utf-8")},ae.createElement(Xe,{name:"table"}),"\u5BFC\u51FA\u5DE5\u51B5 CSV"))),ae.createElement("div",{className:"sn-content",ref:z},P&&ae.createElement("p",{className:"sn-notice sn-error",role:"alert"},P),n.warning&&ae.createElement("p",{role:"alert"},n.warning),Object.entries(p).map(([k,K])=>{let ie=s.find(ye=>ye.id===k);if(!ie)return null;let be=oe.current.get(k)?.model??ie.initial;return ae.createElement("div",{className:"sn-notice sn-error",role:"alert",key:k},be.name," \u5C1A\u672A\u4FDD\u5B58\u3002",K,ae.createElement("button",{onClick:()=>ve(ie,be)},"\u91CD\u8BD5\u4FDD\u5B58"),ae.createElement("button",{onClick:()=>ko(be.name+".json",JSON.stringify(be,null,2),"application/json")},"\u5BFC\u51FA\u8349\u7A3F"))}),(me||re)&&ae.createElement(Rp,{visible:me,plotActions:W,initialInfo:re,page:D==="ez"?"objects":"overview",onPageChange:Ve,onProjectChange:fe,files:Ee,onFiles:J,agentId:i,model:l,apply:Ae}),D==="opening"?ae.createElement("p",{className:"sn-empty",role:"status"},"\u6B63\u5728\u6253\u5F00\u672C\u673A\u5DE5\u533A\u2026"):me?null:D==="register"?ae.createElement(sm,{initial:We,schemes:e,download:ko}):ae.createElement(ae.Fragment,null,ae.createElement("header",{className:"sn-page-head sn-summary"},ae.createElement("div",null,ae.createElement("div",{className:"sn-context"},ae.createElement(Xe,{name:"folder"}),ae.createElement("select",{"aria-label":"\u5F53\u524D\u6A21\u578B",value:o,onChange:k=>O(s.find(K=>K.id===k.target.value))},s.filter(k=>k.family===x.family).map(k=>ae.createElement("option",{key:k.id,value:k.id},k.initial.name))),ae.createElement("span",{className:"sn-source"},l.source)),ae.createElement("h2",null,nc[x.family])),ae.createElement("div",{className:"sn-project-actions"},ae.createElement("button",{type:"button",className:"sn-new-model","aria-expanded":g!==null,onClick:()=>m(g===null?"":null)},ae.createElement(Xe,{name:"plus"}),"\u65B0\u5EFA\u6A21\u578B"),ae.createElement("label",{className:"sn-case"},"\u8FD0\u884C\u5DE5\u51B5",ae.createElement("select",{value:h,onChange:k=>f(+k.target.value)},l.cases.map((k,K)=>ae.createElement("option",{value:K,key:K},k.name)))))),g!==null&&ae.createElement("form",{className:"sn-new-form",onSubmit:k=>{k.preventDefault(),g.trim()&&gt(hm(g.trim(),l.standard),x.family==="imported"?"field":x.family)}},ae.createElement("label",null,"\u6A21\u578B\u540D\u79F0"," ",ae.createElement("input",{autoFocus:!0,required:!0,maxLength:96,value:g,placeholder:"\u8F93\u5165\u65B0\u6A21\u578B\u540D\u79F0",onChange:k=>m(k.target.value)})),ae.createElement("button",{className:"sn-primary",disabled:!g.trim()},"\u521B\u5EFA\u7A7A\u767D\u6A21\u578B"),ae.createElement("button",{type:"button",onClick:()=>m(null)},"\u53D6\u6D88")),ae.createElement("div",{className:"sn-grid"},ae.createElement("section",{className:"sn-panel sn-plot","aria-label":"\u7BA1\u7F51\u89C6\u56FE"},ae.createElement("header",{className:"sn-plot-head"},ae.createElement("div",{className:"sn-tabs",role:"group","aria-label":"\u56FE\u7EB8\u89C6\u56FE"},[["2D","\u4E8C\u7EF4\u5DE5\u827A\u56FE","diagram"],["3D","\u4E09\u7EF4\u7A7A\u95F4\u56FE","cube"]].map(([k,K,ie])=>ae.createElement("button",{key:k,"aria-pressed":k===u,onClick:()=>d(k)},ae.createElement(Xe,{name:ie}),K))),ae.createElement("div",{className:"sn-plot-tools"},u==="3D"&&ae.createElement("div",{className:"sn-tabs",role:"group","aria-label":"\u4E09\u7EF4\u5E03\u7F6E"},ae.createElement("button",{"aria-pressed":!b,onClick:()=>M(!1)},"ENU \u5750\u6807"),ae.createElement("button",{"aria-pressed":b,onClick:()=>M(!0)},"\u5C55\u5F00\u6392\u5E03")),ae.createElement("label",{className:"sn-meas-toggle"},ae.createElement("input",{type:"checkbox",checked:G,onChange:k=>te(k.target.checked)}),"\u6D4B\u70B9\u4F4D\u53F7"),ae.createElement("select",{"aria-label":"\u7BA1\u6BB5\u7740\u8272",value:S,onChange:k=>y(k.target.value)},ae.createElement("option",{value:"pressure"},"\u5E73\u5747\u7AEF\u538B"),ae.createElement("option",{value:"flow"},"\u6D41\u91CF\u7EDD\u5BF9\u503C")),W)),ae.createElement("div",{className:"sn-canvas"},ae.createElement(F,{key:A,model:l,c:_,colors:U,selected:T,onPick:Z,showSensors:G,sensorTag:N,onSensor:pe,iconScheme:e.current,expanded:b,family:x.family,locate:B,onLocate:ue,apply:Ae,undo:ke?.past.length?()=>Ce("past","future"):void 0,redo:ke?.future.length?()=>Ce("future","past"):void 0})),ae.createElement("div",{className:"sn-legend"},ae.createElement("div",null,ae.createElement("span",null,S==="pressure"?"\u5E73\u5747\u7AEF\u538B / MPa(a)":"\u6D41\u91CF / \u4E07\u6807\u65B9\xB7\u65E5\u207B\xB9"),ae.createElement("b",null,U.lo?.toFixed(2)??"\u2014"),U.lo!==null&&ae.createElement("i",null,lu.map(k=>ae.createElement("u",{key:k,style:{background:k}}))),U.hi!==null&&ae.createElement("b",null,U.hi.toFixed(2))),ae.createElement("span",null,u==="2D"?"\u7BAD\u5934\u793A\u6D41\u5411 \xB7 \u865A\u7EBF\u793A\u505C\u6D41 \xB7 \u70B9\u7EBF\u793A\u5F85\u5F55\u5165\u6D41\u91CF":`${b?"\u793A\u610F\u4F4D\u7F6E":"\u5C40\u90E8 ENU\uFF08m\uFF09"} \xB7 \u62D6\u52A8\u65CB\u8F6C / \u6EDA\u8F6E\u7F29\u653E`))),ae.createElement(Xp,{key:A,model:l,c:_,selected:T,sensorTag:N,pick:ue,apply:Ae,openRegister:k=>{ce(k),qe("register")}})),ae.createElement(Lp,{key:A,model:l,c:_,selected:T,onPick:ue,sensorTag:N,onSensor:k=>{ue(k.target),k.diagram&&j([...k.diagram]),pe(k)},apply:Ae,download:ko}),ae.createElement("footer",{className:"sn-sheet-footer"},ae.createElement("span",null,l.nodes.length," \u4E2A\u8282\u70B9 \xB7 ",l.pipes.length," \u6761\u7BA1\u6BB5"),ae.createElement("span",null,"\u6C14\u91CF\u6807\u51B5\u3000",l.standard))))))}Rr.registerRoutes("surface-network",[{path:"/apps/surface-network",component:Zb,label:"\u5730\u9762\u7BA1\u7F51",icon:"\u25C7"}]);})();
/*! Bundled license information:

three/build/three.core.js:
three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2026 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
