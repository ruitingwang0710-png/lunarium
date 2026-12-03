/**
 * 梦境文字 → 意象。浏览器和 Node 脚本共用，不依赖任何库，不发网络请求。
 *
 * 规则（与 db/README.md 一致）：
 *   英文：不分大小写，整词匹配；词尾自动兼容 -s/-es/-ed/-ing，
 *         以 e 结尾的词兼容 -s/-d 和去 e 加 -ing（chase → chased / chasing）。
 *         先删掉 en_not 里的短语再匹配（fall asleep 不算坠落）。
 *   中文：子串匹配；先删掉 zh_not 里的词再匹配（飞机 不算飞翔）。
 *   en_more / zh_more：db/vocab/ 里的扩充词表（WordNet 下位词、常见拼错等），规则同上，
 *         英文部分查表而不是逐条正则，几千个词也不会拖慢手机。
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

// ── 扩充词表（en_more / zh_more）：几千个词，不能每个词一条正则，改成查表 ──
// 英文按词切开（连字符当空格，kitty-cat 和 kitty cat 一样），短语最后一个词还原词尾后查表。
const TOKEN = /[a-z]+(?:'[a-z]+)*/g;
const PLAIN = /^[a-z]+(?:'[a-z]+)*(?:[\s-]+[a-z]+(?:'[a-z]+)*)*$/;
const keyOf = (term) => term.toLowerCase().trim().split(/[\s-]+/).join(' ');

/** 一个词可能的原形：cobras → cobra，strangled → strangle，choking → choke，stabbing → stab */
function stems(w) {
  const out = [w];
  const cut = (n) => w.slice(0, -n);
  if (w.endsWith("'s")) out.push(cut(2));
  if (w.endsWith('s')) out.push(cut(1));
  if (w.endsWith('es')) out.push(cut(2));
  if (w.endsWith('ies') || w.endsWith('ied')) out.push(`${cut(3)}y`);
  if (w.endsWith('d')) out.push(cut(1));
  for (const suf of ['ed', 'ing']) {
    if (!w.endsWith(suf)) continue;
    const b = cut(suf.length);
    out.push(b);
    if (suf === 'ing' && !b.endsWith('e')) out.push(`${b}e`);
    if (/([^aeiou])\1$/.test(b)) out.push(b.slice(0, -1));
  }
  return out;
}

/** 把词表预编译成正则和查找表，页面加载时做一次 */
export function compileMotifs(motifs) {
  const index = new Map(); // 'great white shark' → [意象序号, …]
  let maxWords = 1;
  const compiled = motifs.map((m, i) => {
    const en = (m.en_terms ?? []).map((t) => ({
      term: t,
      re: new RegExp(`(?<![a-z])${termPattern(t)}(?![a-z])`, 'i'),
    }));
    for (const t of m.en_more ?? []) {
      if (!PLAIN.test(t.toLowerCase().trim())) {
        en.push({ term: t, re: new RegExp(`(?<![a-z])${termPattern(t)}(?![a-z])`, 'i') });
        continue;
      }
      const k = keyOf(t);
      const list = index.get(k) ?? [];
      if (!list.includes(i)) list.push(i);
      index.set(k, list);
      maxWords = Math.max(maxWords, k.split(' ').length);
    }
    const enNot = (m.en_not ?? []).map((t) => new RegExp(`(?<![a-z])${escapeRe(t.toLowerCase()).replace(/\s+/g, '\\s+')}(?![a-z])`, 'gi'));
    return { id: m.id, en, enNot, zh: [...(m.zh_terms ?? []), ...(m.zh_more ?? [])], zhNot: m.zh_not ?? [] };
  });
  compiled.index = index;
  compiled.maxWords = maxWords;
  return compiled;
}

/** 在扩充词表里查：返回 [{motif: 序号, start, end}] */
function lookup(lower, compiled) {
  const { index, maxWords } = compiled;
  if (!index?.size) return [];
  const toks = [...lower.matchAll(TOKEN)].map((r) => ({ w: r[0], start: r.index, end: r.index + r[0].length }));
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    let prefix = '';
    for (let n = 1; n <= maxWords && i + n <= toks.length; n++) {
      const last = toks[i + n - 1];
      // 短语中间只能隔空格或连字符，不能跨标点（“snake. Then”不算 snake then）
      if (n > 1 && !/^[\s-]+$/.test(lower.slice(toks[i + n - 2].end, last.start))) break;
      for (const s of new Set(stems(last.w))) {
        for (const motif of index.get(prefix + s) ?? []) out.push({ motif, start: toks[i].start, end: last.end });
      }
      prefix += `${last.w} `;
    }
  }
  return out;
}

/**
 * 找出文字里出现的意象。
 * @returns {{id: string, hits: string[]}[]} 每个意象命中的词（去重），按首次出现位置排序
 */
export function findMotifs(text, compiled) {
  const lower = ` ${String(text).toLowerCase().replace(/[\u2018\u2019]/g, "'")} `;
  const extra = new Map();
  for (const h of lookup(lower, compiled)) {
    const list = extra.get(h.motif) ?? [];
    list.push(h);
    extra.set(h.motif, list);
  }
  const out = [];
  compiled.forEach((m, mi) => {
    // 删掉 en_not 时用等长空格替换，这样查表得到的位置仍然对得上
    let en = lower;
    for (const re of m.enNot) en = en.replace(re, (s) => ' '.repeat(s.length));
    let zh = String(text);
    for (const w of m.zhNot) zh = zh.split(w).join('　');
    const hits = [];
    let first = Infinity;
    for (const { re } of m.en) {
      const r = re.exec(en);
      if (r) {
        hits.push(r[0].trim());
        first = Math.min(first, r.index);
      }
    }
    for (const h of extra.get(mi) ?? []) {
      const word = lower.slice(h.start, h.end);
      if (en.slice(h.start, h.end) !== word) continue; // 落在 en_not 短语里
      hits.push(word);
      first = Math.min(first, h.start);
    }
    for (const w of m.zh) {
      const i = zh.indexOf(w);
      if (i >= 0) {
        hits.push(w);
        first = Math.min(first, i);
      }
    }
    if (hits.length) out.push({ id: m.id, hits: [...new Set(hits)], first });
  });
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
