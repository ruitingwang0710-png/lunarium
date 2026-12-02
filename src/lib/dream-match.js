/**
 * 梦境文字 → 意象。浏览器和 Node 脚本共用，不依赖任何库，不发网络请求。
 *
 * 规则（与 db/README.md 一致）：
 *   英文：不分大小写，整词匹配；词尾自动兼容 -s/-es/-ed/-ing，
 *         以 e 结尾的词兼容 -s/-d 和去 e 加 -ing（chase → chased / chasing）。
 *         先删掉 en_not 里的短语再匹配（fall asleep 不算坠落）。
 *   中文：子串匹配；先删掉 zh_not 里的词再匹配（飞机 不算飞翔）。
 */

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function termPattern(term) {
  const t = term.toLowerCase().trim();
  const body = escapeRe(t).replace(/\s+/g, '\\s+');
  if (!/[a-z]$/.test(t)) return body; // 以撇号等结尾的短语
  // chase → chasing；但 bee 不能变成 b-ing（否则 being 会被当成蜜蜂）
  if (t.endsWith('e') && !t.endsWith('ee')) return `(?:${body}(?:s|d)?|${escapeRe(t.slice(0, -1))}ing)`;
  if (t.endsWith('e')) return `${body}(?:s|d)?`;
  return `${body}(?:s|es|ed|ing)?`;
}

/** 把词表预编译成正则，页面加载时做一次 */
export function compileMotifs(motifs) {
  return motifs.map((m) => {
    const en = (m.en_terms ?? []).map((t) => ({
      term: t,
      re: new RegExp(`(?<![a-z])${termPattern(t)}(?![a-z])`, 'i'),
    }));
    const enNot = (m.en_not ?? []).map((t) => new RegExp(`(?<![a-z])${escapeRe(t.toLowerCase()).replace(/\s+/g, '\\s+')}(?![a-z])`, 'gi'));
    return { id: m.id, en, enNot, zh: m.zh_terms ?? [], zhNot: m.zh_not ?? [] };
  });
}

/**
 * 找出文字里出现的意象。
 * @returns {{id: string, hits: string[]}[]} 每个意象命中的词（去重），按首次出现位置排序
 */
export function findMotifs(text, compiled) {
  const out = [];
  const lower = ` ${String(text).toLowerCase()} `;
  for (const m of compiled) {
    let en = lower;
    for (const re of m.enNot) en = en.replace(re, ' ');
    let zh = String(text);
    for (const w of m.zhNot) zh = zh.split(w).join('　');
    const hits = [];
    let first = Infinity;
    for (const { term, re } of m.en) {
      const r = re.exec(en);
      if (r) {
        hits.push(r[0].trim());
        first = Math.min(first, r.index);
      }
    }
    for (const w of m.zh) {
      const i = zh.indexOf(w);
      if (i >= 0) {
        hits.push(w);
        first = Math.min(first, i);
      }
    }
    if (hits.length) out.push({ id: m.id, hits: [...new Set(hits)], first });
  }
  return out.sort((a, b) => a.first - b.first).map(({ id, hits }) => ({ id, hits }));
}

/**
 * 根据选中的意象找原文条目，按出处分组。
 *
 * 排序：每个命中意象按“稀有程度”加权（条目越少的意象越具体，权重越高，
 * 所以“蛇”比“房子”重要），同时命中多个意象的条目分数相加。
 * 为了不让一个宽泛的意象占满结果，每个出处先保证每个意象至少出一条，再按分数补齐。
 *
 * @returns {Map<string, Array<object & {score: number, matched: string[]}>>}
 */
export function findPassages(motifIds, passages, { perSource = 6, includeHidden = false } = {}) {
  const want = [...new Set(motifIds)];
  const wantSet = new Set(want);
  const df = new Map();
  for (const p of passages) for (const m of p.motifs) df.set(m, (df.get(m) ?? 0) + 1);
  const idf = (m) => Math.log(1 + passages.length / (df.get(m) ?? 1));

  const groups = new Map();
  for (const p of passages) {
    if (!includeHidden && p.display === 'hidden') continue;
    const matched = p.motifs.filter((m) => wantSet.has(m));
    if (!matched.length) continue;
    const score = matched.reduce((s, m) => s + idf(m), 0);
    const list = groups.get(p.source) ?? [];
    list.push({ ...p, score: Math.round(score * 100) / 100, matched });
    groups.set(p.source, list);
  }

  const bySource = new Map();
  const order = [...want].sort((a, b) => idf(b) - idf(a));
  // 同分时：作者本人的观点（voice 为 freud 或未标）排在他转述别人观点的前面
  const own = (p) => (!p.voice || !p.voice.startsWith('reported:') ? 0 : 1);
  for (const [src, list] of groups) {
    list.sort((a, b) => b.score - a.score || own(a) - own(b) || a.id.localeCompare(b.id));
    const picked = [];
    for (const m of order) {
      if (picked.length >= perSource) break;
      const hit = list.find((p) => p.matched.includes(m) && !picked.includes(p));
      if (hit) picked.push(hit);
    }
    for (const p of list) {
      if (picked.length >= perSource) break;
      if (!picked.includes(p)) picked.push(p);
    }
    picked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    bySource.set(src, picked);
  }
  return bySource;
}
