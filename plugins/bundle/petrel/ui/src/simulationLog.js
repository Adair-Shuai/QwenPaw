// ECLIPSE print logs include echoed inputs, paths, license information and identifiers.
// Return only typed facts from recognized records. Never return any source line.
const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const numeric = "(\\d+(?:\\.\\d*)?(?:[EeDd][+-]?\\d+)?)";
const datePattern = "(\\d{1,2})\\s+([A-Za-z]{3})\\s+(\\d{4})";
const reportHeader = new RegExp("^REPORT\\s+Summary of report step\\s+" + numeric +
  "\\s+Days?\\s+report step\\s+(\\d+),\\s*" + datePattern + "$", "i");
const totalLine = /^Total report steps:\s*(\d+)\s+Total time steps:\s*(\d+)\s+Total non-linear its:\s*(\d+)\s+Total linear its:\s*(\d+)$/i;
const messageHeader = /^@--\s*(Warning|Problem|Error|Bug|Fatal|Abort|Message)(?=\s|:|$)/i;
const messageDate = new RegExp("^@--\\w+\\s+at\\s+" + numeric + "\\s+Days?\\s+" + datePattern + "$", "i");
// A well event is a reported operation, not a solver warning or a cutback.
// Keep only bounded well IDs, known control modes and numeric fields. Neither
// echoed deck lines nor arbitrary @ messages may enter this collection.
const wellStamp = new RegExp("^@--Message\\s+at\\s+" + numeric + "\\s+Days?\\s+" +
  datePattern + "(?:\\s*:\\s*(.*))?$", "i");
const modePattern = "(GAS|OIL|WAT|LIQ|RESV|GRAT|WGRA|RATE|BHP|THP|ORAT|WRAT|LRAT|GRUP)";
const wellID = "([A-Za-z0-9_][A-Za-z0-9_+.-]{0,31})";
const setControl = new RegExp("^Control mode " + modePattern + " set for well " + wellID + "$", "i");
const changeControl = new RegExp("^Control mode change in well " + wellID +
  " from " + modePattern + " to " + modePattern + "$", "i");
const shutWell = new RegExp("^Shutting well " + wellID + "( - Unable to flow)?$", "i");
const historyStop = new RegExp("^Well " + wellID + " shut in (WCONHIST|WCONINJH)$", "i");
const connectionUpdate = new RegExp("^(Opening|Closing) connection ([0-9]{1,8}) in well " + wellID + "$", "i");

const validWellName = name => !name.includes("..") &&
  !/\.(?:pet|inc|e?grid|prt|smspec|lic|dat|data|txt|dll|exe)$/i.test(name);

const classicOpen = new RegExp("^OPENING WELL " + wellID + " AT TIME " + numeric + " DAYS?$", "i");
const classicClosing = new RegExp("^SHUTTING WELL " + wellID + " AT TIME " + numeric + " DAYS?$", "i");
const classicShut = new RegExp("^\\* WELL " + wellID + " IS SHUT AT TIME " + numeric + " DAYS? \\*$", "i");
const classicSwitch = new RegExp("^\\* WELL " + wellID + " HAS CHANGED TO \\*$", "i");
const classicFrom = new RegExp("^\\* FROM TIME " + numeric + " DAYS? \\. \\*$", "i");
const classicModes = new Map([
  ["OIL RATE", "OIL"], ["WATER RATE", "WAT"], ["GAS RATE", "GAS"], ["BOTTOM HOLE PRESSURE", "BHP"],
]);

// E100 uses a two-line opening message and plain or framed notices for closing or
// switching. Do not infer the previous mode or reason from a control change.
function classicWellLine(msg, body, line) {
  if (msg.day == null || !msg.date || msg.wellEvent) return null;
  const text = body.replace(/[ \t]+/g, " ").trim();
  const n = line - msg.line;
  if (n === 1) {
    const shut = classicClosing.exec(text);
    if (shut && real(shut[2]) === msg.day && validWellName(shut[1])) {
      return { kind: "shut", well: shut[1] };
    }
    const m = classicOpen.exec(text);
    if (m && real(m[2]) === msg.day && validWellName(m[1])) msg.opening = m[1];
    else msg.box = /^\*{4,200}$/.test(text);
  } else if (n === 2 && msg.opening) {
    const m = /^CONTROLLED BY (.{1,40})$/i.exec(text);
    const mode = m && classicModes.get(m[1].toUpperCase());
    if (mode) return { kind: "open", well: msg.opening, mode };
  } else if (n === 2 && msg.box) {
    const closed = classicShut.exec(text);
    if (closed && real(closed[2]) === msg.day && validWellName(closed[1])) {
      msg.action = { kind: "shut", well: closed[1] };
    } else {
      const m = classicSwitch.exec(text);
      if (m && validWellName(m[1])) msg.action = { kind: "change", well: m[1] };
    }
  } else if (msg.action?.kind === "shut" && n === 3 && /^\*{4,200}$/.test(text)) {
    return msg.action;
  } else if (msg.action?.kind === "change") {
    if (n === 3) {
      const m = /^\* CONTROL BY (.{1,40}) \*$/i.exec(text);
      msg.action.mode = m && classicModes.get(m[1].toUpperCase());
    } else if (n === 4 && msg.action.mode) {
      const m = classicFrom.exec(text);
      msg.timeMatches = m && real(m[1]) === msg.day;
    } else if (n === 5 && msg.timeMatches && /^\*{4,200}$/.test(text)) {
      return msg.action;
    }
  }
  return null;
}

function wellOperation(text) {
  const body = text.replace(/[ \t]+/g, " ").trim();
  let parts, item;
  if ((parts = changeControl.exec(body))) {
    item = { kind: "change", well: parts[1], from: parts[2].toUpperCase(), mode: parts[3].toUpperCase() };
  } else if ((parts = setControl.exec(body))) {
    item = { kind: "set", well: parts[2], mode: parts[1].toUpperCase() };
  } else if ((parts = shutWell.exec(body))) {
    item = { kind: parts[2] ? "blocked" : "shut", well: parts[1] };
  } else if ((parts = historyStop.exec(body))) {
    item = { kind: "history", well: parts[1], keyword: parts[2].toUpperCase() };
  } else if ((parts = connectionUpdate.exec(body)) && Number(parts[2]) > 0) {
    item = { kind: parts[1].toLowerCase() === "opening" ? "openConnection" : "closeConnection",
      well: parts[3], connection: Number(parts[2]) };
  }
  return item && validWellName(item.well) ? item : null;
}

const residual = new RegExp("^Residual too large by a factor of\\s+" + numeric + "$", "i");
const reduction = new RegExp("^Reducing\\s+.{1,40}?\\s+timestep to\\s+" + numeric + "\\s+due to:$", "i");
const throughput = new RegExp("^Throughput\\s+" + numeric + "\\s*>\\s*limit\\s+" + numeric + "$", "i");
const cpu = new RegExp("^Final cpu\\s+" + numeric + "\\s+elapsed\\s+" + numeric + "$", "i");
// The black-oil solver prints an ECLIPSE banner. Its END/REPORT pair may
// appear even after a fatal input error. Only accept printed balance reports
// linked to completed STEP records and verify the terminal counters separately.
const classicMessage = new RegExp("^@--\\s*\\w+\\s+AT TIME\\s+" + numeric +
  "\\s+DAYS?\\s*\\(\\s*(\\d{1,2})-([A-Z]{3})-(\\d{4})\\):$", "i");
const classicStep = new RegExp("^STEP\\s+(\\d+)\\s+TIME=\\s*" + numeric +
  "\\s+DAYS?\\s+\\([^()]*\\)\\s*\\(\\s*(\\d{1,2})-([A-Z]{3})-(\\d{4})\\)$", "i");
const classicHead = new RegExp("^(BALANCE|END)\\s+AT\\s+" + numeric +
  "\\s+DAYS?\\s*\\*[^*]{0,200}\\*\\s*ECLIPSE\\s+VERSION\\s+2022\\.2$", "i");
const classicReport = new RegExp("^REPORT\\s+(\\d+)\\s+" + datePattern + "\\s+\\*\\s*RUN\\s*\\*", "i");
const countKeys = ["comments", "warnings", "problems", "errors", "bugs"];
const issueKinds = [
  [/^KEYWORD RVCONSTT CAN ONLY BE USED IF THE\b/i, "rvconst"],
  [/^SPURIOUS DATA BEFORE PVDG\s+KEYWORD\b/i, "pvdg"],
  [/^THE NUMBER OF WELLS HAS BEEN DEFAULTED TO ZERO\b/i, "noWells"],
  [/^CPR Solver Non-Linear Convergence problem/i, "cpr"],
  [/^No NNC information \(TRANNNC/i, "nnc"],
  [/^off processor connection found/i, "connection"],
  [/^THE TUNING FOR THE CPR LINEAR SOLVER HAS BEEN RELAXED/i, "relaxed"],
  [/^Equilibration depth of\b/i, "depth"],
  [/^Unable to honour specified saturations\b/i, "initial"],
];
const real = (s) => {
  const n = Number(s.replace(/[dD]/, "E"));
  if (!Number.isFinite(n)) throw new Error("日志数值超出范围");
  return n;
};
const integer = (s) => {
  const n = Number(s);
  if (!Number.isSafeInteger(n)) throw new Error("日志计数超出范围");
  return n;
};

function dateOf(day, month, year) {
  const m = months.indexOf(month.toUpperCase());
  const date = new Date(Date.UTC(+year, m, +day));
  if (m < 0 || date.getUTCMonth() !== m || date.getUTCDate() !== +day || +year < 1000) return null;
  return date.toISOString().slice(0, 10);
}

function accumulator() {
  const result = {
    family: null, version: null, lines: 0, reports: [], events: [], wellEvents: [],
    counts: {}, summaryLine: null, cpuSeconds: null, elapsedSeconds: null,
    finalLine: null, forced: null, forcedLine: null, unconverged: {},
    reasons: [], status: "unknown",
  };
  let classic = false, classicTitle = null, step = null, ended = false;
  let pendingReport = null, pendingMessage = null, lastReport = null;
  let multiple = false, badOrder = false, lastContent = 0, currentStart = 0;
  let firstUnassignedWell = 0;
  function recordWell(msg, op, detailLine) {
    if (!op) return;
    if (result.wellEvents.length >= 50000) throw new Error("井控事件超过 5 万条，未进行不完整统计");
    const event = { ...op, level: "well", day: msg.day, date: msg.date, line: msg.line, detailLine };
    result.wellEvents.push(event);
    msg.wellEvent = event;
  }
  function assignReport(item) {
    // The next printed report can have a different time from the event.
    for (; firstUnassignedWell < result.wellEvents.length; firstUnassignedWell++) {
      result.wellEvents[firstUnassignedWell].following = item.number;
    }
    for (; currentStart < result.events.length; currentStart++) {
      result.events[currentStart].following = item.number;
    }
    result.reports.push(item);
    lastReport = item;
  }
  function add(event) {
    if (result.events.length >= 50000) throw new Error("诊断事件超过 5 万条，未进行不完整统计");
    result.events.push(event);
  }
  function accept(raw) {
    const line = ++result.lines;
    if (line > 12000000 || raw.length > 65536) throw new Error("日志行数或单行长度超过安全读取范围");
    const s = raw.trim();
    if (!s) return;
    lastContent = line;
    let m;
    if (s[0] === "E" && (m = /^(E100|E300|ECLIPSE)\s*\|[^|]*\|[^|]*\|\s*(\d{4}\.\d{1,3})\s*\|/.exec(s))) {
      if (result.family) multiple = true;
      if (!result.family && line <= 256) {
        classic = m[1] === "ECLIPSE";
        result.family = classic ? "E100" : m[1];
        result.version = m[2];
      }
      return;
    }
    if (result.family !== "E300" && !classic) return;
    if (s[0] === "@") {
      if ((m = messageHeader.exec(s))) {
        const level = m[1].toLowerCase() === "abort" ? "fatal" : m[1].toLowerCase();
        const stamp = (classic ? classicMessage : messageDate).exec(s);
        pendingMessage = {
          level, line, kind: "other", day: stamp ? real(stamp[1]) : null,
          date: stamp ? dateOf(stamp[2], stamp[3], stamp[4]) : null,
        };
        if (level !== "message") add(pendingMessage);
        else if (result.family === "E300" && result.version === "2022.2") {
          const match = wellStamp.exec(s);
          const date = match && dateOf(match[2], match[3], match[4]);
          if (date) {
            pendingMessage.date = date;
            pendingMessage.day = real(match[1]);
            if (match[5]) recordWell(pendingMessage, wellOperation(match[5]), line);
            else pendingMessage.expectsControl = true;
          }
        }
        return;
      }
      if (!pendingMessage || line - pendingMessage.line > 10) return;
      const msg = pendingMessage, body = s.slice(1).trim();
      if (msg.level === "message") {
        if (classic && result.version === "2022.2") {
          const op = classicWellLine(msg, body, line);
          if (op) recordWell(msg, op, msg.line + (msg.box ? 2 : 1));
        } else if (msg.expectsControl && line === msg.line + 1) {
          recordWell(msg, wellOperation(body), line);
        }
        if (msg.wellEvent) {
          const event = msg.wellEvent;
          if (event.kind === "blocked" && line === event.detailLine + 1 &&
              (m = /^(Injector|Producer) cannot flow at limiting bhp\.?$/i.exec(body))) {
            event.bhpRole = m[1].toLowerCase();
          }
          return;
        }
        if (msg.kind === "other" && (m = reduction.exec(body))) {
          msg.kind = "cutback";
          msg.reducedDays = real(m[1]);
          add(msg);
        } else if (msg.kind === "cutback" && (m = throughput.exec(body))) {
          msg.kind = "throughput";
          msg.ratio = real(m[1]);
          msg.limit = real(m[2]);
        } else if (msg.kind === "cutback" && (m = /^Reaching the maximum number of Newton iterations\s*\(\s*(\d+)\s*\)/i.exec(body))) {
          msg.kind = "newton";
          msg.limit = integer(m[1]);
        }
      } else if (msg.kind === "other") {
        msg.kind = issueKinds.find(([pattern]) => pattern.test(body))?.[1] || "other";
      } else if (msg.kind === "cpr" && (m = residual.exec(body))) {
        msg.factor = real(m[1]);
      }
      return;
    }
    pendingMessage = null;
    if (/^(?:\*+\s*)?(?:(?:FATAL|ABORT(?:ED)?|RUN ABORTED)\b|ERROR\s*:)/i.test(s)) {
      add({ level: "fatal", kind: "other", line, day: null, date: null });
      return;
    }
    if (classic) {
      if (classicTitle) {
        const title = classicTitle;
        classicTitle = null;
        const row = classicReport.exec(s);
        if (!row) { badOrder = true; }
        else {
          const number = integer(row[1]), date = dateOf(row[2],row[3],row[4]);
          if (!date || ended) badOrder = true;
          if (title.end) {
            ended = true;
            if (!lastReport || lastReport.number !== number || lastReport.date !== date ||
                title.day !== lastReport.day || lastReport.steps !== step?.count) badOrder = true;
            result.endLine = line;
          } else if (!number) {
            if (title.day || step) badOrder = true;
          } else if (!step || step.day !== title.day || step.date !== date) {
            badOrder = true;
          } else if (number === lastReport?.number && date === lastReport.date &&
                     step.count === lastReport.steps && step.day === lastReport.day) {
            // Some long balance tables repeat the same header on each page.
          } else {
            if (number !== (lastReport?.number || 0) + 1 ||
                (lastReport && (step.count <= lastReport.steps || date < lastReport.date))) badOrder = true;
            if (result.reports.length >= 50000) throw new Error("报告超过 5 万份，无法完整展示");
            const item = {number, date, line, day: title.day, steps: step.count, stepLine: step.line, totalsLine: line};
            assignReport(item);
          }
          return;
        }
      }
      if (s.startsWith("STEP ") && (m = classicStep.exec(s))) {
        const next = {line, count:integer(m[1]), day:real(m[2]), date:dateOf(m[3],m[4],m[5])};
        if (ended || !next.date || next.count !== (step?.count || 0) + 1 ||
            (step && (next.day < step.day || next.date < step.date))) badOrder = true;
        step = next;
        return;
      }
      if (s.startsWith("STEP ") && /^STEP\s+\d+\s+TIME=/i.test(s)) badOrder = true;
      if ((s.startsWith("BALANCE") || s.startsWith("END ")) && (m = classicHead.exec(s))) {
        classicTitle = {end:m[1].toUpperCase() === "END", day:real(m[2])};
        return;
      }
    }
    if (!classic && s.startsWith("REPORT") && (m = reportHeader.exec(s))) {
      const item = {
        line, day: real(m[1]), number: integer(m[2]), date: dateOf(m[3], m[4], m[5]),
      };
      if (pendingReport || !item.date || (lastReport &&
          (item.number <= lastReport.number || item.day < lastReport.day || item.date < lastReport.date))) {
        badOrder = true;
      }
      pendingReport = item;
      return;
    }
    if (!classic && s.startsWith("Total report steps:") && (m = totalLine.exec(s))) {
      if (!pendingReport || integer(m[1]) !== pendingReport.number) { badOrder = true; return; }
      const item = pendingReport;
      pendingReport = null;
      item.totalsLine = line;
      item.steps = integer(m[2]);
      item.nonlinear = integer(m[3]);
      item.linear = integer(m[4]);
      if (result.reports.length >= 50000) throw new Error("报告超过 5 万份，无法完整展示");
      for (const key of ["steps", "nonlinear", "linear"]) {
        if (lastReport && item[key] < lastReport[key]) badOrder = true;
      }
      assignReport(item);
      return;
    }
    if (s[0] === "U" && (m = /^Unconverged\s+(stability checks|flash calculations|Psat\s+calculations|well\s+model calls)\s+(\d+)(?:\s+(\d+))?$/i.exec(s))) {
      const key = m[1].split(/\s/)[0].toLowerCase();
      result.unconverged[key] = { line, values: m.slice(2).filter(Boolean).map(integer) };
      return;
    }
    if (/^Error summary\s*:?$/i.test(s)) {
      if (result.summaryLine) multiple = true;
      result.summaryLine = line;
      return;
    }
    if (result.summaryLine && !result.finalLine && line - result.summaryLine <= 12 &&
        (m = /^(Comments|Warnings|Problems|Errors|Bugs)\s*:?\s*(\d+)$/i.exec(s))) {
      const key = m[1].toLowerCase();
      if (key in result.counts) badOrder = true;
      result.counts[key] = integer(m[2]);
    } else if (s.startsWith("Final cpu") && (m = cpu.exec(s))) {
      if (!result.summaryLine || result.finalLine) badOrder = true;
      result.cpuSeconds = real(m[1]);
      result.elapsedSeconds = real(m[2]);
      result.finalLine = line;
    } else if (s.startsWith("Total number of time steps") &&
        (m = /^Total number of time steps forced to be accepted\s+(\d+)$/i.exec(s))) {
      if (!result.finalLine || result.forcedLine) badOrder = true;
      result.forced = integer(m[1]);
      result.forcedLine = line;
    }
  }
  function finish() {
    const { events, reasons, counts } = result;
    const tally = { warning: 0, problem: 0, error: 0, bug: 0, fatal: 0, message: 0 };
    const stats = { cpr: 0, throughput: 0, newton: 0, cutback: 0, residuals: [0, 0, 0, 0, 0], peak: null };
    for (const e of events) {
      tally[e.level]++;
      if (e.kind === "cpr") {
        stats.cpr++;
        if (e.factor != null) {
          stats.residuals[[2, 5, 10, 100, Infinity].findIndex((limit) => e.factor < limit)]++;
          if (!stats.peak || stats.peak.factor < e.factor) stats.peak = e;
        }
      }
      if (e.level === "message") stats[e.kind]++;
    }
    result.stats = stats;
    result.tally = tally;
    if ((!classic && result.family !== "E300") || result.version !== "2022.2" || multiple) {
      reasons.push(multiple ? "存在多个程序头或终止汇总，请选择单次运行的完整日志。" :
        "未识别受支持的 ECLIPSE 100 或 300 2022.2 程序头，不能判断终止状态。");
      return result;
    }
    if (classic && (!ended || classicTitle || (result.summaryLine && result.summaryLine <= result.endLine))) {
      reasons.push("未核实 E100 的 END 与 REPORT 结束记录。");
    }
    if (pendingReport || badOrder || !lastReport || lastReport.steps < 1 ||
        (result.summaryLine && result.summaryLine < lastReport.totalsLine)) {
      reasons.push("报告时间、编号或累计步数不完整，或顺序异常。");
    }
    if (!countKeys.every((key) => key in counts)) reasons.push("缺少完整的末尾 Error summary 计数表。");
    if (!result.finalLine) reasons.push("未见末尾 Final cpu 行。");
    if (!result.forcedLine || lastContent !== result.forcedLine) reasons.push("末行强制接受步计数缺失，或后方仍有其他内容。");
    if (["warning", "problem", "error", "bug"].some((k) => counts[k + "s"] != null && counts[k + "s"] !== tally[k])) {
      reasons.push("汇总计数与已定位的诊断事件不一致，请核对原始报告是否完整。");
    }
    if (counts.errors || counts.bugs || tally.error || tally.bug || tally.fatal) {
      result.status = "failed";
      reasons.push("存在错误、致命错误或程序缺陷记录，请检查对应行。");
      if (events.some(e=>e.kind==="rvconst")) reasons.push("RVCONSTT 与相态设置冲突。核对 RUNSPEC 中的 OIL、GAS 和流体表设置，修正方案后在独立目录重新导出并复查日志。");
    } else if (reasons.length) {
      result.status = "incomplete";
    } else {
      result.status = "terminated";
      const blocked = result.wellEvents.some(e => e.kind === "blocked");
      if (blocked || counts.problems || counts.warnings || result.forced ||
          Object.values(result.unconverged).some((u) => u.values.some(Boolean))) {
        result.status = "review";
        if (blocked) reasons.push("有井因无法流动而关闭。请按井名查看井控事件，核对井底压力、开关井记录和后续注采量。");
        if (counts.problems) reasons.push("日志有 Problem 记录，需核查收敛性及物质平衡。");
        if (result.forced) reasons.push("存在强制接受的时间步，请复查数值可靠性。");
        if (counts.warnings) reasons.push("请复核警告及对应的运行条件。");
      }
    }
    return result;
  }
  return { accept, finish };
}

// One window and one partial line in memory. No text or filename is persisted.
export async function readSimulationLog(file, { signal, onProgress } = {}) {
  if (!/\.prt$/i.test(file.name)) throw new Error("请选择单个 .PRT 计算日志");
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > 512 * 1024 * 1024) {
    throw new Error("日志为空或超过 512 MiB，请选择完整的单次运行日志");
  }
  const parser = accumulator();
  const block = 1024 * 1024;
  const decoder = new TextDecoder("windows-1252");
  let tail = "";
  for (let start = 0; start < file.size; start += block) {
    signal?.throwIfAborted();
    const end = Math.min(start + block, file.size);
    let bytes;
    try {
      bytes = await file.slice(start, end).arrayBuffer();
    } catch {
      throw new Error("日志已变动或无法读取，请等待文件写完后重新选择");
    }
    signal?.throwIfAborted();
    if (bytes.byteLength !== end - start) throw new Error("日志读取不完整，请重新选择");
    const text = tail + decoder.decode(bytes);
    if (text.includes("\0")) throw new Error("不支持二进制或 UTF-16 日志，请选择 E100 或 E300 原始文本 PRT");
    const lines = text.split("\n");
    tail = lines.pop();
    if (tail.length > 65536) throw new Error("日志单行过长，无法安全读取");
    for (const line of lines) parser.accept(line);
    onProgress?.(Math.round(100 * end / file.size));
  }
  if (tail) parser.accept(tail);
  return parser.finish();
}
