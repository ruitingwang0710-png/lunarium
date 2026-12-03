#!/usr/bin/env node
/**
 * 用 Open English WordNet 给意象扩英文匹配词：从 db/vocab/wordnet-anchors.yaml 里每个意象的锚点词义往下展开，
 * 把所有下位词（cobra、python、rattlesnake……）过滤掉有歧义的，写进 db/vocab/wordnet-en.json。
 *
 * 用法：
 *   1. 从 https://github.com/globalwordnet/english-wordnet/releases 下载 english-wordnet-2025-json.zip 并解压
 *   2. node scripts/db/import-wordnet.mjs <解压目录>
 *
 * WordNet 数据不进仓库（80 MB），只提交生成的词表。
 * 许可：Open English WordNet，CC BY 4.0；源自 Princeton WordNet（WordNet License）。
 *
 * 过滤规则（宁可少收，不要误判）：
 *   - 只收这个词最常用的义项就落在锚点下面的词。palm 的第一义是手掌，所以不会被当成“树”。
 *   - 名词锚点下的词，如果这个词同时是动词或形容词，就不收（rose 有形容词义“玫瑰色”，不收）。
 *   - 不收拉丁学名、专有名词、超过 4 个词的短语、含数字或符号的词。
 *   - 动词锚点下的词，如果这个词同时是名词，也不收（dog 追、skin 爬）。
 *   - wordnet-anchors.yaml 的 _drop 里的词（人名、地名、俚语）不收；已在 motifs.yaml 手工词表里的词不重复收。
 *   - 同一个词落在几个意象下面时，只归展开范围最小、也就是最具体的那个。
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = process.argv[2];
if (!dir) {
  console.error('用法：node scripts/db/import-wordnet.mjs <english-wordnet-2025-json 解压目录>');
  process.exit(1);
}

// ── 读 WordNet ──────────────────────────────────────────
const synsets = new Map();
const entries = new Map();
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.json')) continue;
  const data = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  if (f.startsWith('entries-')) for (const [lemma, pos] of Object.entries(data)) entries.set(lemma, pos);
  else for (const [id, s] of Object.entries(data)) synsets.set(id, s);
}
if (!synsets.size || !entries.size) {
  console.error(`${dir} 里没有找到 WordNet JSON 文件`);
  process.exit(1);
}
const children = new Map();
for (const [id, s] of synsets) {
  for (const h of s.hypernym ?? []) {
    if (!children.has(h)) children.set(h, []);
    children.get(h).push(id);
  }
}
const sensesOf = (lemma, pos) => (entries.get(lemma)?.[pos]?.sense ?? []).map((x) => x.synset);
function resolve(ref) {
  const m = /^(.+):([nv])#(\d+)$/.exec(ref);
  if (!m) throw new Error(`锚点写法不对：${ref}`);
  const id = sensesOf(m[1].replace(/_/g, ' '), m[2])[Number(m[3]) - 1];
  if (!id) throw new Error(`WordNet 里找不到 ${ref}`);
  return id;
}
function descendants(roots, skip = new Set()) {
  const out = new Set();
  const stack = [...roots];
  while (stack.length) {
    const id = stack.pop();
    if (out.has(id) || skip.has(id)) continue;
    out.add(id);
    for (const c of children.get(id) ?? []) stack.push(c);
  }
  return out;
}

// ── 过滤 ────────────────────────────────────────────────
const isWord = (w) => entries.has(w) || entries.has(w.toLowerCase()) || entries.has(w[0].toUpperCase() + w.slice(1));
// 多词短语里每个词都得是 WordNet 里的词，这样能去掉 acacia auriculiformis 这类拉丁学名
const isLatinOrProper = (lemma) =>
  (/^[A-Z]/.test(lemma) && !lemma.includes(' ')) || (lemma.includes(' ') && !lemma.split(/[\s-]+/).every((w) => !w || isWord(w)));
// 动词短语大多由常用词组成，容易误判（buy it、dine in、fall out），只收下面这些
const VERB_PHRASES = new Set(['kick the bucket', 'drop dead', 'give up the ghost', 'bump off', 'give chase', 'hole up', 'lie low', 'hide out', 'stow away', 'climb up', 'cash in one\'s chips', 'buy the farm']);
function keep(lemma, pos, tree) {
  if (/[^A-Za-z' -]/.test(lemma)) return false;
  if (lemma.split(/\s+/).length > 4 || lemma.length < 3) return false;
  if (isLatinOrProper(lemma)) return false;
  const e = entries.get(lemma);
  if (!e) return false;
  const first = e[pos]?.sense?.[0]?.synset;
  if (!first || !tree.has(first)) return false;
  // 名词：同时是动词或形容词的不收（rose、fly）。动词：同时是名词的不收（dog 追、skin 爬、earth 躲）
  if (pos === 'n' && (e.v || e.a || e.s)) return false;
  if (pos === 'v' && (e.n || e.a || e.s)) return false;
  if (pos === 'v' && lemma.includes(' ') && !VERB_PHRASES.has(lemma.toLowerCase())) return false;
  return true;
}

// ── 展开 ────────────────────────────────────────────────
const { _drop: globalDrop = [], ...anchors } = YAML.parse(readFileSync(`${root}db/vocab/wordnet-anchors.yaml`, 'utf8'));
const dropAll = new Set(globalDrop.map((t) => String(t).toLowerCase()));
const motifs = YAML.parse(readFileSync(`${root}db/motifs.yaml`, 'utf8'));
const known = new Map(motifs.map((m) => [m.id, new Set((m.en_terms ?? []).map((t) => t.toLowerCase()))]));
// 已经是某个意象手工词表里的词，归那个意象，别的意象不再收
const coreOwner = new Map();
for (const [id, set] of known) for (const t of set) if (!coreOwner.has(t)) coreOwner.set(t, id);

const cand = new Map(); // 意象 → { size: 展开的词义数, terms }
for (const [id, spec] of Object.entries(anchors)) {
  if (!known.has(id)) throw new Error(`wordnet-anchors.yaml 里的意象不存在：${id}`);
  const { anchors: refs, exclude = [], drop = [] } = Array.isArray(spec) ? { anchors: spec } : spec;
  const dropHere = new Set(drop.map((t) => String(t).toLowerCase()));
  const terms = new Set();
  let size = 0;
  for (const pos of ['n', 'v']) {
    const roots = refs.filter((r) => r.includes(`:${pos}#`)).map(resolve);
    if (!roots.length) continue;
    const tree = descendants(roots, new Set(exclude.map(resolve)));
    size += tree.size;
    for (const sid of tree) {
      for (const lemma of synsets.get(sid)?.members ?? []) {
        if (!keep(lemma, pos, tree)) continue;
        const t = lemma.toLowerCase();
        if (/^(family|order|genus|class|suborder|subfamily) /.test(t)) continue; // 分类学名称
        if (dropAll.has(t) || dropHere.has(t) || coreOwner.has(t)) continue;
        terms.add(t);
      }
    }
  }
  cand.set(id, { size, terms });
}

// 同一个词落在几个意象下面时（great white shark 既是鱼也是海洋生物），只归最具体的那个（展开范围最小的）
const owner = new Map();
for (const [id, { size, terms }] of cand) {
  for (const t of terms) {
    const prev = owner.get(t);
    if (!prev || size < cand.get(prev).size) owner.set(t, id);
  }
}
const out = {};
let total = 0;
for (const id of cand.keys()) {
  out[id] = [...cand.get(id).terms].filter((t) => owner.get(t) === id).sort();
  total += out[id].length;
}

writeFileSync(
  `${root}db/vocab/wordnet-en.json`,
  `${JSON.stringify(
    {
      source: 'Open English WordNet 2025 (https://github.com/globalwordnet/english-wordnet), CC BY 4.0; derived from Princeton WordNet (WordNet License)',
      generated_by: 'scripts/db/import-wordnet.mjs',
      motifs: out,
    },
    null,
    1,
  )}\n`,
);
console.log(`✓ ${Object.keys(out).length} 个意象，新增 ${total} 个英文词 → db/vocab/wordnet-en.json`);
for (const [id, t] of Object.entries(out).sort((a, b) => b[1].length - a[1].length)) console.log(`  ${id.padEnd(14)} ${String(t.length).padStart(4)}  ${t.slice(0, 8).join(', ')}`);
