/**
 * 访客自己的梦境记录：只存在访客手机浏览器里（localStorage），不上传，我们看不到。
 *
 * 只存两样：醒来那天的日期（YYYY-MM-DD）和这次解读里的意象 id。
 * 不存梦的原文、补充的细节、心情按钮、星座、时间点，也不存 AI 有没有参与。
 * 月相不存，显示时按日期重新算（和解读页同一个算法）。
 *
 * 这里的函数不碰页面，存取都通过传进来的 storage，方便在 Node 里测试（scripts/test-log.mjs）。
 */
export const LOG_KEY = 'lunarium-log-v1';
export const MAX_ENTRIES = 366;
export const MAX_IDS = 12;
export const MIN_REPEAT = 2;
export const MAX_REPEATS = 5;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MOTIF_ID = /^[a-z0-9-]{1,40}$/;
const ENTRY_ID = /^[a-z0-9]{1,24}$/;

const pad = (n) => String(n).padStart(2, '0');

/** 本地日期 → "2026-12-09" */
export const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** "2026-12-09" → 当天本地零点；格式不对返回 null */
export function fromDayKey(key) {
  const m = DAY.exec(key ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dayKey(d) === key ? d : null;
}

export const newEntryId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** 校验一条记录；不合格返回 null。不认识的意象 id 照样保留（以后词表变了也不丢），显示时再过滤 */
function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  if (typeof e.id !== 'string' || !ENTRY_ID.test(e.id)) return null;
  if (!fromDayKey(e.d)) return null;
  if (!Array.isArray(e.m)) return null;
  const m = [...new Set(e.m.filter((x) => typeof x === 'string' && MOTIF_ID.test(x)))].slice(0, MAX_IDS);
  if (!m.length) return null;
  return { id: e.id, d: e.d, m };
}

/** 按日期从早到晚排；同一天按保存先后（数组里原来的顺序） */
const byDay = (list) => list.map((e, i) => [e, i]).sort((a, b) => a[0].d.localeCompare(b[0].d) || a[1] - b[1]).map(([e]) => e);

/** 把存着的 JSON 变回记录列表；坏数据一律丢掉 */
export function parseLog(raw) {
  if (typeof raw !== 'string' || !raw) return [];
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const seen = new Set();
  const out = [];
  for (const x of data) {
    const e = cleanEntry(x);
    if (e && !seen.has(e.id)) {
      seen.add(e.id);
      out.push(e);
    }
  }
  return byDay(out).slice(-MAX_ENTRIES);
}

/** 新增或更新一条（同 id 覆盖）；超过上限时丢掉最早的 */
export function upsertEntry(entries, entry) {
  const e = cleanEntry(entry);
  if (!e) return entries;
  const rest = entries.filter((x) => x.id !== e.id);
  return byDay([...rest, e]).slice(-MAX_ENTRIES);
}

export const removeEntry = (entries, id) => entries.filter((x) => x.id !== id);

/** 这个浏览器让不让存（Safari 无痕模式、关掉存储时会报错） */
export function storageWorks(storage) {
  try {
    const k = `${LOG_KEY}-probe`;
    storage.setItem(k, '1');
    storage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function loadLog(storage) {
  try {
    return parseLog(storage.getItem(LOG_KEY));
  } catch {
    return [];
  }
}

/** 存回去；空列表就整个删掉这个键。存不进去返回 false */
export function saveLog(storage, entries) {
  try {
    if (entries.length) storage.setItem(LOG_KEY, JSON.stringify(entries));
    else storage.removeItem(LOG_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * 只做计数，不下结论：哪些意象出现了不止一次，以及那几晚月亮是不是过半亮。
 * brightness(dayKey) 返回那晚月亮被照亮的比例（0–1），由调用方用 sky.js 算。
 */
export function summarize(entries, brightness) {
  const counts = new Map();
  for (const e of entries) {
    const lit = brightness(e.d) > 0.5;
    for (const id of e.m) {
      const c = counts.get(id) ?? { id, count: 0, brighter: 0 };
      c.count += 1;
      if (lit) c.brighter += 1;
      counts.set(id, c);
    }
  }
  const repeats = [...counts.values()]
    .filter((c) => c.count >= MIN_REPEAT)
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .slice(0, MAX_REPEATS);
  return { total: entries.length, since: entries[0]?.d ?? null, repeats };
}
