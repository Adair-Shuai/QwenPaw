// Unformatted, big-endian Eclipse keyword files. No paths or filesystem APIs.
// Offsets in chunks point to payloads, excluding both Fortran record markers.
const MiB = 1024 * 1024;
const windowBytes = 4 * MiB;
const cached = new WeakMap();

function issue(file, message) {
  throw new Error((file.name || "所选文件") + " · " + message);
}

function widthOf(file, type) {
  if (type === "INTE" || type === "REAL" || type === "LOGI") return 4;
  if (type === "DOUB" || type === "CHAR") return 8;
  if (type === "MESS") return 0;
  if (/^C\d{3}$/.test(type) && Number(type.slice(1))) return Number(type.slice(1));
  issue(file, "不支持的 ECL 类型 " + type);
}

function ascii(view, pos, width) {
  let text = "";
  for (let i = 0; i < width; i++) text += String.fromCharCode(view.getUint8(pos + i));
  return text.replace(/[\x00 ]+$/, "");
}

async function windowAt(file, start, length, signal) {
  signal?.throwIfAborted();
  let bytes;
  try {
    bytes = await file.slice(start, start + length).arrayBuffer();
  } catch {
    issue(file, "本地文件已变化或无法读取，请确认已完整下载并重新选择");
  }
  signal?.throwIfAborted();
  if (bytes.byteLength !== length) issue(file, "文件读取不完整，请重新选择");
  return new DataView(bytes);
}

// stopAfter enables a cheap header-only pass on a large series of .X files.
// A file actually used for display must still pass the complete scan.
export async function scanEcl(file, { signal, stopAfter, keywords } = {}) {
  if (!Number.isSafeInteger(file.size) || file.size < 24 || file.size > 8 * 1024 * MiB) {
    issue(file, "文件为空、头部不完整或超过 8 GiB");
  }
  const wanted = keywords ? new Set(keywords) : null;
  const records = [];
  const block = stopAfter ? 64 * 1024 : windowBytes;
  let pos = 0, start = 0, headers = 0, pieces = 0;
  let view = await windowAt(file, 0, Math.min(file.size, block), signal);
  while (pos < file.size) {
    if (++headers > 250000) issue(file, "关键字记录过多");
    if (pos + 24 > file.size) issue(file, "关键字头部被截断");
    if (pos + 24 > start + view.byteLength) {
      start = pos;
      view = await windowAt(file, start, Math.min(file.size - start, block), signal);
    }
    const at = pos - start;
    if (view.getInt32(at) !== 16 || view.getInt32(at + 20) !== 16) {
      issue(file, "偏移 " + pos + " 的记录头无效，请选大端非格式化 ECL 文件");
    }
    const keyword = ascii(view, at + 4, 8);
    if (!/^[ -~]+$/.test(keyword)) issue(file, "关键字名称无效");
    const count = view.getInt32(at + 12);
    const type = ascii(view, at + 16, 4);
    const width = widthOf(file, type);
    const length = count * width;
    if (count < 0 || (!width && count) || pos + 24 + length > file.size) {
      issue(file, keyword + " 数据长度无效或文件被截断");
    }
    const record = { keyword, type, count, offset: pos, chunks: [] };
    const keep = !wanted || wanted.has(keyword);
    pos += 24;
    let left = length;
    while (left > 0) {
      if (++pieces > 1500000) issue(file, "数据分块过多");
      if (pos + 8 > file.size) issue(file, keyword + " 数据块被截断");
      if (pos + 4 > start + view.byteLength) {
        start = pos;
        view = await windowAt(file, start, Math.min(file.size - start, block), signal);
      }
      const bytes = view.getInt32(pos - start);
      if (bytes <= 0 || bytes > left || bytes % width || pos + bytes + 8 > file.size) {
        issue(file, keyword + " 数据块长度无效或文件被截断");
      }
      if (keep) record.chunks.push({ offset: pos + 4, length: bytes });
      pos += 4 + bytes;
      if (pos + 4 > start + view.byteLength) {
        start = pos;
        view = await windowAt(file, start, Math.min(file.size - start, block), signal);
      }
      if (view.getInt32(pos - start) !== bytes) issue(file, keyword + " 前后记录长度不一致");
      pos += 4;
      left -= bytes;
    }
    if (keep) {
      records.push(record);
      // Hold only a single small-file view and only while its index is in use.
      if (!start && (file.size <= windowBytes || stopAfter)) cached.set(record, { file, view });
    }
    if (keyword === stopAfter) break;
  }
  return records;
}

export async function readEcl(file, record, { signal } = {}) {
  return decode(file, record, signal);
}

async function decode(file, record, signal, shared) {
  signal?.throwIfAborted();
  const { type, count, chunks, keyword } = record;
  const width = widthOf(file, type);
  const numeric = { INTE: Int32Array, REAL: Float32Array, DOUB: Float64Array, LOGI: Uint8Array }[type];
  if (count * width > 128 * MiB || (!numeric && count > 1000000)) {
    issue(file, keyword + " 数组超过单次读取上限");
  }
  const values = numeric ? new numeric(count) : new Array(count);
  const entry = cached.get(record);
  let view = entry?.file === file ? entry.view : shared?.view;
  let start = shared?.start || 0, index = 0;
  const end = chunks.length ? chunks[chunks.length - 1].offset + chunks[chunks.length - 1].length : 0;
  for (const chunk of chunks) {
    let pos = chunk.offset;
    const stop = pos + chunk.length;
    while (pos < stop) {
      if (!view || pos < start || pos + width > start + view.byteLength) {
        start = pos;
        view = await windowAt(file, start, Math.min((shared ? file.size : end) - start, windowBytes), signal);
        if (shared) { shared.start = start; shared.view = view; }
      }
      const n = Math.floor((Math.min(stop, start + view.byteLength) - pos) / width);
      if (!n || index + n > count) issue(file, keyword + " 元素边界不一致");
      const offset = pos - start;
      for (let i = 0; i < n; i++) {
        const p = offset + i * width;
        if (type === "REAL") values[index++] = view.getFloat32(p);
        else if (type === "DOUB") values[index++] = view.getFloat64(p);
        else if (type === "INTE") values[index++] = view.getInt32(p);
        else if (type === "LOGI") values[index++] = +!!view.getInt32(p);
        else values[index++] = ascii(view, p, width);
      }
      pos += n * width;
    }
  }
  if (index !== count) issue(file, keyword + " 数据不足");
  return values;
}

export async function readEclRecords(file, keywords = null, options = {}) {
  const records = await scanEcl(file, { ...options, keywords });
  const result = [];
  // In large UNSMRY files thousands of tiny MINISTEP/PARAMS records are adjacent.
  // Reuse one bounded I/O window, releasing it on return.
  const shared = file.size > windowBytes ? {} : null;
  let bytes = 0;
  for (const record of records) {
    bytes += record.count * widthOf(file, record.type);
    if (bytes > 192 * MiB) issue(file, "所选数据过大，请按关键字分次读取");
    result.push({ ...record, values: await decode(file, record, options.signal, shared) });
  }
  return result;
}
