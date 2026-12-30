import {
  researchPair,
  reviewDraft,
  reviewPair,
  type ReviewDraft,
  type ReviewPair,
} from "./text";

export type ReportAction = "schedule" | "reuse" | "details";
export type ReportRequest = {
  id: string;
  version: number;
  action: ReportAction;
  text: string;
};

type Intent =
  | { kind: "mission" | "dispatch"; goal: string }
  | { kind: "report"; action: ReportAction }
  | { kind: "confirm" | "cancel" }
  | { kind: "researchPair"; projects: [string, string] }
  | { kind: "reviewPair"; drafts: ReviewPair }
  | { kind: "review"; draft: ReviewDraft }
  | { kind: "ask"; report?: boolean };

// Only the user's input is routed here. All side effects remain behind
// their existing scope checks, editable drafts and explicit confirmation.
const dispatchCommand =
  /^(?:\/run\b|(?:(?:请|麻烦|帮我|替我)\s*)*(?:交给专家执行|让专家执行|请专家执行|专家执行))\s*[：:]?\s*/iu;
const planCommand =
  /^(?:\/plan\b|(?:(?:请|帮我|麻烦)\s*)*(?:安排任务|制定计划|任务规划|多步任务)|plan a mission)\s*[：:]?\s*/iu;
const multiStep =
  /(?:调研|分析|撰写|整理|让|先|核对|读取|查看|检查).+(?:然后|再让|接着|最后|并验收|交给.+专家|再(?:写|做|跑|执行|整理|生成|检查|汇总))|^(?:research|analyze|first|draft|read)\b.+\b(?:then|finally)\b/isu;
const deliverable =
  /(?:写|给我|做|出一|生成|导出|制作|编制|整理成|汇总成|交付|形成).{0,160}(?:word|docx|pptx?|powerpoint|xlsx|excel|简报|报告|演示文稿)|(?:write|create|make|draft|export)\b.+\b(?:word|report|presentation|spreadsheet|brief|docx|pptx|xlsx)\b/isu;
const toolWork =
  /(?:打开|读取?|查看|检查|修改|编辑|列出|扫描|运行|执行|写入|创建).{0,70}(?:readme|文件|目录|代码|脚本|测试|命令|终端|工作区|仓库)|(?:跑|运行|执行)(?:一下|一遍|完)?(?:单元|自动化|回归|项目|全部)?测试|(?:调用|使用).{0,48}(?:工具|命令行)|^(?:(?:please|can you)\s+)?(?:run|open|read|inspect|edit)\b.{0,72}\b(?:tests?|readme|files?|repo|directory|script)\b/iu;
const reportTerms =
  /(?:这|那|刚才|上面|上一|当前|刚刚|之前|刚完成).{0,12}(?:报告|简报|交付|汇报|稿|任务|结果)|(?:报告|简报|汇报|交付稿)(?:里|中|上|的|改)|\b(?:this|that|the|last|previous) (?:report|mission|draft|delivery)\b/iu;
const transform =
  /改写|改成|变成|再详细|改短|简短|展开|压缩|缩短|整理成|提炼|归纳|保留|改为|制表|列成|总结|改个|改稿|润色|列出|重写|(?:两|三|[1-9])条结论|\b(?:rewrite|summarize|reformat|shorten|table|concise)\b/iu;
const schedule =
  /定时(?:安排|运行|执行|生成|任务|重复)|(?:以后|以后都|改成|改为|设置|按|从|每次|再|^)(?:从现在起)?(?:每周|每星期|每天|每日)|(?:每周|每天|每日|每星期).{0,38}(?:执行|再做|继续|运行|发给|生成|做一份)|\b(?:schedule|daily|every (?:day|week|\w+day)|weekly)\b/iu;
const reuse =
  /(?:沿用|复用|照着|按(?:照)?).{0,25}(?:分工|计划|格式|任务|步骤|模板).{0,25}(?:再|重|执行|做|安排|写|来)|^(?:复用|沿用).{0,16}(?:分工|计划|步骤|模板)|(?:再|重新)(?:做一份|跑一次|跑一遍|执行一次|安排一次)|\b(?:repeat|reuse|rerun)\b/iu;

export function routeInput(
  subject: string,
  options: {
    agent: string;
    pairs: boolean;
    hasReport: boolean;
    preferReport: boolean;
  },
): Intent {
  if (dispatchCommand.test(subject))
    return { kind: "dispatch", goal: subject.replace(dispatchCommand, "") };
  if (planCommand.test(subject))
    return { kind: "mission", goal: subject.replace(planCommand, "") };
  const approval = subject.replace(/[。.!！]$/u, "").trim();
  if (/^(确认|就这样办|confirm|go ahead)$/iu.test(approval))
    return { kind: "confirm" };
  if (/^(取消|取消委托|cancel|cancel it)$/iu.test(approval))
    return { kind: "cancel" };
  const plain = subject.replace(/[。.!！?？]+$/u, "").trim();
  const projects = options.pairs && researchPair(plain);
  if (projects) return { kind: "researchPair", projects };
  if (!options.agent) {
    const drafts = options.pairs && reviewPair(plain);
    if (drafts) return { kind: "reviewPair", drafts };
    const draft = reviewDraft(subject);
    if (draft && draft.goal.length <= 500) return { kind: "review", draft };
  }
  // A quoted lookup or a question about a past action must not turn into
  // another task because a project happens to contain an action verb.
  if (
    /^(?:请问|帮我)?(?:检索|搜索|查找|谁|为什么|如何|怎么|能否介绍|有没有|是否|不要|不用|别|查一下历史|search\b|why\b|how (?:to|do|can)\b)|(?:了吗|过吗|是否成功|了没有)$/iu.test(
      plain,
    )
  )
    return { kind: "ask" };
  if (options.hasReport) {
    if (schedule.test(plain)) return { kind: "report", action: "schedule" };
    if (reuse.test(plain)) return { kind: "report", action: "reuse" };
    if (
      /(?:打开|下载|导出|查看).{0,12}(?:交付|任务详情|这份报告|原任务|刚才的报告)/u.test(
        plain,
      )
    )
      return { kind: "report", action: "details" };
    if (
      reportTerms.test(plain) ||
      (options.preferReport &&
        transform.test(plain) &&
        !/(?:「|项目|调研|专家|实际执行)/u.test(plain))
    )
      return { kind: "ask", report: true };
  }
  if (multiStep.test(plain) || deliverable.test(plain))
    return { kind: "mission", goal: subject };
  if (toolWork.test(plain)) return { kind: "dispatch", goal: subject };
  return { kind: "ask" };
}

function numeric(value: string) {
  if (/^\d+$/.test(value)) return Number(value);
  const digits = "零一二三四五六七八九";
  const [tens, units] = value.split("十");
  return units === undefined
    ? digits.indexOf(tens)
    : (tens ? digits.indexOf(tens) : 1) * 10 + digits.indexOf(units);
}

// Pre-fill only an unambiguous future local time. A partial request keeps
// the date field blank and cannot schedule work by itself.
export function scheduleDraft(
  text: string,
  now = new Date(),
): { mode: "daily" | "weekly" | "once"; when: string } {
  const mode = /每周|每星期|weekly|every (?:week|\w+day)/iu.test(text)
    ? "weekly"
    : /每天|每日|daily|every day/iu.test(text)
    ? "daily"
    : "once";
  const day = /(?:每周|每星期)([一二三四五六日天1-7])/u.exec(text)?.[1];
  const time =
    /(?:^|[^\d])(?:(早上|上午|下午|晚上|中午|凌晨)\s*)?([零一二三四五六七八九十]{1,3}|\d{1,2})(?:[：:](\d{2})|[点时](半|[零一二三四五六七八九十]{1,3}|\d{1,2})?分?)/u.exec(
      text,
    );
  if (
    !time ||
    (mode === "weekly" && !day) ||
    mode === "once" ||
    /下周|下个月|下月|开始|截至|时区|时间|月\d|明天|隔周|工作日/u.test(text)
  )
    return { mode, when: "" };
  let hours = numeric(time[2]);
  const minutes = time[4] === "半" ? 30 : numeric(time[3] || time[4] || "0");
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59)
    return { mode, when: "" };
  if (hours < 12 && /下午|晚上|中午/u.test(time[1] || "")) hours += 12;
  if (hours === 12 && time[1] === "凌晨") hours = 0;
  const next = new Date(now);
  next.setHours(hours, minutes, 0, 0);
  if (day) {
    const weekday = day === "天" || day === "日" ? 0 : numeric(day) % 7;
    next.setDate(next.getDate() + ((weekday - now.getDay() + 7) % 7));
  }
  if (next <= now) next.setDate(next.getDate() + (day ? 7 : 1));
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    mode,
    when:
      next.getFullYear() +
      "-" +
      pad(next.getMonth() + 1) +
      "-" +
      pad(next.getDate()) +
      "T" +
      pad(hours) +
      ":" +
      pad(minutes),
  };
}
