#!/usr/bin/env node
/**
 * 构建梦境数据库：校验 → 计算派生字段 → 输出给网站用的 JSON → 打印覆盖率。
 *
 *   输入  db/motifs.yaml              意象词表
 *         db/vocab/*.json             扩充词表（WordNet 下位词、常见拼错等，见 load-motifs.mjs）
 *         db/passages/*.jsonl          原文条目（由 import 脚本生成，不手改）
 *         db/annotations/*.yaml        人工补充：释义、标签增删、展示限制、备注
 *         src/data/sources.yaml        出处登记表（与网站共用）
 *   输出  src/generated/dream-db.json  （不进 git，构建时生成）
 *
 * 用法：node scripts/db/build.mjs [--quiet]
 * 任何校验错误都会让命令以非零状态退出，npm run build 也会随之失败。
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { compileMotifs, findMotifs } from '../../src/lib/dream-match.js';
import { loadMotifs, coreOnly } from './load-motifs.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const quiet = process.argv.includes('--quiet');
const errors = [];
const err = (m) => errors.push(m);

// ── 读取 ────────────────────────────────────────────────
const { motifs, vocab } = await loadMotifs(root);
const sources = YAML.parse(await readFile(`${root}src/data/sources.yaml`, 'utf8'));
const sourceIds = new Set(sources.map((s) => s.id));

const passages = [];
for (const f of (await readdir(`${root}db/passages`)).filter((f) => f.endsWith('.jsonl')).sort()) {
  const lines = (await readFile(`${root}db/passages/${f}`, 'utf8')).split('\n').filter(Boolean);
  lines.forEach((l, i) => {
    try {
      passages.push(JSON.parse(l));
    } catch {
      err(`${f}:${i + 1} 不是合法 JSON`);
    }
  });
}

/** 审核状态：auto（只有程序结果）→ draft（编者初稿）→ checked（另一位编者独立复核过）→ reviewed（网站作者本人确认） */
const REVIEW_LEVELS = ['auto', 'draft', 'checked', 'reviewed'];
const annotations = new Map();
const annDir = `${root}db/annotations`;
if (existsSync(annDir)) {
  for (const f of (await readdir(annDir)).filter((f) => f.endsWith('.yaml')).sort()) {
    // 同一条目可以分散在几个文件里（例如校勘备注一个文件、释义一个文件），
    // 字段合并；同一字段在两处写了不同的值就报错。
    for (const a of YAML.parse(await readFile(`${annDir}/${f}`, 'utf8')) ?? []) {
      const prev = annotations.get(a.id);
      if (!prev) {
        annotations.set(a.id, { ...a, _file: f });
        continue;
      }
      for (const [k, v] of Object.entries(a)) {
        if (k === 'id') continue;
        if (k in prev && JSON.stringify(prev[k]) !== JSON.stringify(v)) {
          // 两处的审核状态不同时，取较低的一级：auto < draft < checked < reviewed
          if (k === 'review') prev.review = REVIEW_LEVELS.indexOf(prev.review) <= REVIEW_LEVELS.indexOf(v) ? prev.review : v;
          else err(`annotations：${a.id} 的 ${k} 在 ${prev._file} 和 ${f} 里写法不同`);
        } else prev[k] = v;
      }
      prev._file = `${prev._file}+${f}`;
    }
  }
}

// ── 校验词表 ────────────────────────────────────────────
const CATS = ['nature', 'body', 'people', 'action', 'place', 'object', 'animal', 'spirit', 'death', 'event', 'feeling'];
const motifIds = new Set();
const symbolDir = `${root}src/content/symbols`;
for (const m of motifs) {
  if (!/^[a-z][a-z0-9-]*$/.test(m.id ?? '')) err(`意象 id 不合法：${m.id}`);
  if (motifIds.has(m.id)) err(`意象 id 重复：${m.id}`);
  motifIds.add(m.id);
  if (!m.en || !m.zh) err(`意象 ${m.id} 缺少 en 或 zh 显示名`);
  if (!CATS.includes(m.cat)) err(`意象 ${m.id} 的 cat 不在 ${CATS.join('/')} 之中`);
  if (!(m.en_terms?.length || m.zh_terms?.length)) err(`意象 ${m.id} 没有任何输入匹配词`);
  for (const k of ['en_terms', 'zh_terms', 'en_more', 'zh_more', 'en_not', 'zh_not', 'lzh', 'lzh_not']) {
    if (m[k] && (!Array.isArray(m[k]) || m[k].some((t) => typeof t !== 'string' || !t.trim()))) err(`意象 ${m.id} 的 ${k} 里有空词或非字符串`);
  }
  if (m.symbol && !existsSync(`${symbolDir}/${m.symbol}.md`)) err(`意象 ${m.id} 的 symbol 指向不存在的页面：${m.symbol}`);
}

// ── 派生字段 ────────────────────────────────────────────
/** 把“X主Y”“X者Y”拆成梦象与断语；没有标记时按前 4 字 / 其余（自动，供标签与吉凶判断用） */
function split(text) {
  const i = text.indexOf('主');
  if (i > 0) return { dream: text.slice(0, i), omen: text.slice(i + 1), how: '主' };
  const j = text.indexOf('者');
  if (j > 0 && j < text.length - 1) return { dream: text.slice(0, j), omen: text.slice(j + 1), how: '者' };
  if (text.length >= 6) return { dream: text.slice(0, 4), omen: text.slice(4), how: '4+' };
  return { dream: text, omen: '', how: 'whole' };
}

// 断语里“坏事消散”的说法算好兆头（如 百憂去、疾病除、凶事散）
const RELIEF = /(憂|凶事|百凶|凶|疾病|病患|病|疾|厄事|厄|災|口舌|灾)[^吉凶]{0,1}(去|除|散|解|消|痊|安|瘥)/g;
const GOOD = ['吉', '富貴', '貴', '財', '喜', '祿', '官', '壽', '長命', '安', '遂', '利', '慶', '和合', '成', '昌', '榮', '福', '聰明', '通達', '助', '恩', '進', '興', '歡', '樂', '得'];
const BAD = ['凶', '病', '疾', '死', '亡', '喪', '失', '憂', '破', '敗', '口舌', '訟', '辱', '厄', '災', '離', '別', '分散', '不成', '不祥', '不吉', '奸', '私情', '外心', '盜', '賊', '孝服', '爭', '鬥', '惡', '困', '傷', '哭'];
// 先按整词判断的说法：官事、官訟是吃官司（坏），不能当成“官”（做官，好）
const BAD_PHRASES = ['官事', '官訟', '是非', '邪祟', '枉屈', '欲空', '欲破', '欲儉', '不常', '惡事', '人所謀', '欺主', '刑獄'];
const GOOD_PHRASES = ['酒食', '遠信', '遠客', '遠人來', '行人至', '遠親來', '添孫', '添丁', '添子', '生女', '生子', '名譽', '文章', '獻物', '王侯', '復合', '美妻', '美妾', '好妻', '百事就', '無憂'];
function tone(omen) {
  if (!omen) return 'neutral';
  let s = omen;
  let good = 0;
  for (const w of GOOD_PHRASES) if (s.includes(w)) (good += 1), (s = s.split(w).join('　'));
  let badPhrase = 0;
  for (const w of BAD_PHRASES) if (s.includes(w)) (badPhrase += 1), (s = s.split(w).join('　'));
  s = s.replace(RELIEF, () => {
    good += 1;
    return '　';
  });
  // 不X 先吃掉，避免“不成”同时算作“成”
  let bad = badPhrase;
  for (const w of ['不成', '不祥', '不吉', '不遂', '不得', '不通', '不利', '不安']) {
    while (s.includes(w)) {
      bad += 1;
      s = s.replace(w, '　');
    }
  }
  for (const w of BAD) if (s.includes(w)) bad += 1;
  for (const w of GOOD) if (s.includes(w)) good += 1;
  if (good && bad) return 'mixed';
  if (good) return 'good';
  if (bad) return 'bad';
  return 'neutral';
}

/** 内容提示：决定页面怎么展示。hidden 永不展示；其余只是提示前端温和处理 */
function flags(p, sp) {
  const f = [];
  if (/自殺/.test(p.text)) f.push('self-harm');
  else if (/自傷|自以杖/.test(p.text)) f.push('self-injury');
  if (/[死亡喪]/.test(sp.omen)) f.push('death-omen');
  if (/[病疾]/.test(sp.omen.replace(RELIEF, ''))) f.push('illness-omen');
  if (/殺|斫|砍|刺(?!史)|打|鬥/.test(sp.dream)) f.push('violence');
  if (/交接|婦人交|尼姑交|神女通|婦人陰|奸|交懽/.test(p.text)) f.push('sexual');
  if (/私情|外心|奸/.test(sp.omen)) f.push('infidelity-omen');
  return f;
}

/** 哲学、理论文本与梦境报告的内容提示：导入时给的 flags 加上自动检查 */
function textFlags(p) {
  const f = new Set(p.flags ?? []);
  if (/自殺|suicide|killed (him|her)self|kill (my|him|her)self/i.test(p.text)) f.add('suicide-mention');
  if (/rape|sexual(ly)? assault|molest/i.test(p.text)) f.add('sexual');
  return [...f];
}

const compiledLzh = motifs
  .filter((m) => m.lzh?.length)
  .map((m) => ({ id: m.id, lzh: m.lzh, not: m.lzh_not ?? [] }));

const out = [];
const seen = new Set();
for (const p of passages) {
  for (const k of ['id', 'source', 'text', 'lang']) if (!p[k]) err(`条目缺少 ${k}：${JSON.stringify(p).slice(0, 80)}`);
  if (seen.has(p.id)) err(`条目 id 重复：${p.id}`);
  seen.add(p.id);
  if (!sourceIds.has(p.source)) err(`条目 ${p.id} 的 source "${p.source}" 不在 src/data/sources.yaml`);

  // kind：omen = 解梦书条目（梦象 + 断语，自动打标签、判断吉凶）；
  //       text = 哲学或理论文本（意象在导入时人工指定，没有吉凶）；
  //       report = 梦境报告（非商业资料包）
  const kind = p.kind ?? 'omen';
  if (!['omen', 'text', 'report'].includes(kind)) err(`条目 ${p.id} 的 kind 只能是 omen/text/report`);
  const isOmen = kind === 'omen';
  const sp = isOmen ? split(p.text) : { dream: '', omen: '' };
  const tags = new Set();
  if (Array.isArray(p.motifs)) {
    for (const id of p.motifs) {
      if (!motifIds.has(id)) err(`条目 ${p.id} 引用了不存在的意象 ${id}`);
      tags.add(id);
    }
  } else if (isOmen) {
    for (const m of compiledLzh) {
      let d = sp.dream;
      for (const w of m.not) d = d.split(w).join('　');
      if (m.lzh.some((t) => d.includes(t))) tags.add(m.id);
    }
  }
  const a = annotations.get(p.id);
  for (const id of a?.motifs_add ?? []) tags.add(id);
  for (const id of a?.motifs_remove ?? []) tags.delete(id);
  for (const id of [...(a?.motifs_add ?? []), ...(a?.motifs_remove ?? [])]) {
    if (!motifIds.has(id)) err(`annotations ${a._file}：${p.id} 引用了不存在的意象 ${id}`);
  }
  const fl = isOmen ? flags(p, sp) : textFlags(p);
  const defaultDisplay = isOmen
    ? fl.includes('self-harm') || fl.includes('self-injury')
      ? 'hidden'
      : fl.length
        ? 'caution'
        : 'normal'
    : fl.some((f) => ['suicide-mention', 'sexual', 'violence'].includes(f))
      ? 'caution'
      : 'normal';
  const display = a?.display ?? defaultDisplay;
  if (!['normal', 'caution', 'hidden'].includes(display)) err(`annotations：${p.id} 的 display 只能是 normal/caution/hidden`);

  out.push({
    id: p.id,
    source: p.source,
    kind,
    loc: p.section_title ? `${p.section_title} · ${p.n}` : p.loc ?? '',
    voice: p.voice ?? null,
    lang: p.lang,
    text: p.text,
    text_hans: p.text_hans ?? null,
    excerpt: p.excerpt ?? null,
    excerpt_hans: p.excerpt_hans ?? null,
    dream: sp.dream,
    omen: sp.omen,
    tone: isOmen ? a?.tone ?? tone(sp.omen) : null,
    motifs: [...tags],
    flags: fl,
    display,
    gloss_en: a?.gloss_en ?? null,
    gloss_zh: a?.gloss_zh ?? null,
    highlight_en: a?.highlight_en ?? null,
    note: a?.note ?? null,
    review: a?.review ?? 'auto',
  });
}
for (const id of annotations.keys()) if (!seen.has(id)) err(`annotations 里的 ${id} 找不到对应条目`);

if (errors.length) {
  for (const e of errors) console.error('✗', e);
  console.error(`\n数据库校验失败：${errors.length} 个问题。`);
  process.exit(1);
}

// ── 输出 ────────────────────────────────────────────────
// Das 等（2025）的 Reddit 话题：每个意象附上关联报告最多的 3 个话题，作为“有多常见”的参考
const taxPath = `${root}db/taxonomy/das2025.json`;
const tax = existsSync(taxPath) ? JSON.parse(await readFile(taxPath, 'utf8')) : null;
if (tax && !sourceIds.has('das2025')) err('db/taxonomy/das2025.json 存在，但 src/data/sources.yaml 里没有登记 das2025');
const redditFor = (id) =>
  tax
    ? tax.topics
        .filter((t) => t.motifs.includes(id))
        .sort((a, b) => b.reports - a.reports)
        .slice(0, 3)
        .map((t) => ({ topic: t.no, words: t.words.slice(0, 4), reports: t.reports, theme: tax.themes.find((x) => x.no === t.theme)?.name ?? null }))
    : [];
if (errors.length) {
  for (const e of errors) console.error('✗', e);
  process.exit(1);
}

const usedSources = [...new Set([...out.map((p) => p.source), ...(tax ? ['das2025'] : [])])];
const db = {
  version: 1,
  motifs: motifs.map(({ id, en, zh, cat, en_terms, zh_terms, en_more, zh_more, en_not, zh_not, symbol }) => ({
    id, en, zh, cat, en_terms, zh_terms, en_more, zh_more, en_not, zh_not, symbol, reddit: redditFor(id),
  })),
  reddit: tax ? { source: 'das2025', total_reports: tax.total_reports, themes: tax.themes } : null,
  sources: sources
    .filter((s) => usedSources.includes(s.id))
    .map(({ id, short, citation, url, edition, rights }) => ({ id, short, citation, url, edition, rights })),
  passages: out,
};
await mkdir(`${root}src/generated`, { recursive: true });
const json = JSON.stringify(db);
await writeFile(`${root}src/generated/dream-db.json`, json);

// ── 英文写梦页用的精简数据：只留页面要显示和匹配的字段，手机上加载更快 ──
const ZZ_TITLES = {
  'zz-qiwulun': 'Qiwulun (Seeing Things as Equal)',
  'zz-renjianshi': 'Renjianshi (In the Human World)',
  'zz-dazongshi': 'Dazongshi (The Great Teacher)',
  'zz-tianyun': 'Tianyun (The Turning of Heaven)',
  'zz-keyi': 'Keyi (Constrained in Mind)',
  'zz-zhile': 'Zhile (Utmost Joy)',
  'zz-tianzifang': 'Tian Zifang',
  'zz-waiwu': 'Waiwu (Outside Things)',
  'zz-lieyukou': 'Lie Yukou',
};
const appSource = (id) => {
  if (id === 'zhougong-ws') return { group: 'folk', label: 'The Duke of Zhou’s Book of Dreams', note: 'a Chinese folk dream book, centuries old' };
  if (id === 'freud-brill') return { group: 'freud', label: 'Sigmund Freud, The Interpretation of Dreams', note: 'A. A. Brill’s 1913 translation' };
  if (id.startsWith('zz-')) return { group: 'zhuangzi', label: `Zhuangzi, “${ZZ_TITLES[id] ?? id}”`, note: 'Chinese philosophy, c. 300 BCE' };
  return { group: 'other', label: id, note: '' };
};
// 挑 Reddit 话题只用核心词表：扩充词表太宽，会把不相干的话题算进来
const compiledAll = compileMotifs(coreOnly(motifs));
const app = {
  motifs: db.motifs.map(({ id, en, cat, en_terms, zh_terms, en_more, zh_more, en_not, zh_not, symbol, reddit }) => ({
    id, en, cat, en_terms, zh_terms, en_more, zh_more, en_not, zh_not, symbol,
    // 只用“话题名前两个词就能认出这个意象”的话题，避免拿“北极熊、篱笆、开始追”这种话题代表“被追赶”
    reddit: (() => {
      const t = reddit?.find((r) => findMotifs(r.words.slice(0, 2).join(' ; ').replace(/-/g, ' '), compiledAll).some((m) => m.id === id));
      return t ? { words: t.words, reports: t.reports } : null;
    })(),
  })),
  redditTotal: db.reddit?.total_reports ?? null,
  // 扩充词表的出处和许可声明（WordNet 许可要求声明随数据一起分发）
  notices: [
    ...vocab.map((v) => `db/vocab/${v.file}: ${v.source}`),
    ...(vocab.some((v) => v.file === 'wordnet-en.json') ? [await readFile(`${root}db/vocab/LICENSE-wordnet.txt`, 'utf8')] : []),
  ],
  sources: Object.fromEntries(
    [...new Set(out.map((p) => p.source))].map((id) => {
      const s = sources.find((x) => x.id === id);
      return [id, { ...appSource(id), url: s?.url ?? null }];
    }),
  ),
  passages: out
    .filter((p) => p.display !== 'hidden' && p.gloss_en && p.motifs.length)
    .map((p) => ({
      id: p.id,
      source: p.source,
      kind: p.kind,
      motifs: p.motifs,
      tone: p.tone,
      caution: p.display === 'caution',
      gloss: p.gloss_en,
      highlight: p.highlight_en ?? null,
      heavy: p.flags.some((f) => ['death', 'death-omen', 'illness-omen'].includes(f)),
      // 解梦书条目短，附上原文（繁体）做装饰；弗洛伊德附英文原文；《庄子》段落长，只用译文
      original: p.kind === 'omen' ? p.text : p.lang === 'en' ? p.text : null,
      voice: p.voice,
    })),
};
await writeFile(`${root}src/generated/dream-app.json`, JSON.stringify(app));

// ── AI 解读中转（worker/）用的意象清单：id、英文名、中文名、几个例词 ──
// AI 只能从这份清单里挑 id。意象有增删时要重新部署 worker（cd worker && npx wrangler deploy）。
const workerList = db.motifs.map((m) => ({ id: m.id, en: m.en, zh: m.zh, eg: (m.en_terms ?? []).filter((t) => !/[^a-z' -]/i.test(t)).slice(0, 4) }));
await mkdir(`${root}worker/src`, { recursive: true });
await writeFile(
  `${root}worker/src/motifs.js`,
  `// 由 scripts/db/build.mjs 生成，不要手改。\nexport default ${JSON.stringify(workerList, null, 1)};\n`,
);

// ── 非商业资料包（单独输出，DREAMBANK=0 时不生成） ──────────
const packFile = `${root}db/packs/dreambank/reports.jsonl`;
const packOut = `${root}src/generated/dreambank-pack.json`;
let packCount = 0;
if (process.env.DREAMBANK !== '0' && existsSync(packFile)) {
  const reports = (await readFile(packFile, 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  for (const r of reports) {
    if (r.source !== 'dreambank' || r.kind !== 'report') err(`资料包条目 ${r.id} 的 source/kind 不对`);
    for (const id of r.motifs) if (!motifIds.has(id)) err(`资料包条目 ${r.id} 引用了不存在的意象 ${id}`);
  }
  if (errors.length) {
    for (const e of errors) console.error('✗', e);
    process.exit(1);
  }
  const src = sources.find((s) => s.id === 'dreambank');
  await writeFile(
    packOut,
    JSON.stringify({
      license: 'CC BY-NC-SA 4.0',
      attribution: 'Dream reports from DreamBank (dreambank.net), Adam Schneider & G. William Domhoff, CC BY-NC-SA 4.0.',
      source: src ? { id: src.id, short: src.short, url: src.url, rights: src.rights } : null,
      reports: reports.map(({ id, loc, text, motifs: m, flags }) => ({ id, loc, text, motifs: m, flags: flags ?? [] })),
    }),
  );
  packCount = reports.length;
} else if (existsSync(packOut)) {
  await writeFile(packOut, JSON.stringify({ license: null, reports: [] }));
}

// ── 覆盖率报告 ──────────────────────────────────────────
const tagged = out.filter((p) => p.motifs.length);
const perMotif = new Map(motifs.map((m) => [m.id, 0]));
for (const p of out) for (const m of p.motifs) perMotif.set(m, perMotif.get(m) + 1);
const toneCount = out.reduce((acc, p) => ((acc[p.tone] = (acc[p.tone] ?? 0) + 1), acc), {});
const displayCount = out.reduce((acc, p) => ((acc[p.display] = (acc[p.display] ?? 0) + 1), acc), {});
const lzhUnused = [];
for (const m of compiledLzh) for (const t of m.lzh) if (!out.some((p) => p.dream.includes(t))) lzhUnused.push(`${m.id}:${t}`);

console.log(`✓ 数据库：${motifs.length} 个意象，${out.length} 条原文（${usedSources.length} 个出处），${annotations.size} 条人工补充 → src/generated/dream-db.json（${(json.length / 1024).toFixed(0)} KB）；DreamBank 资料包 ${packCount} 篇`);
if (!quiet) {
  const count = (k) => motifs.reduce((n, m) => n + (m[k]?.length ?? 0), 0);
  console.log(`  匹配词：英文 ${count('en_terms')} 核心 + ${count('en_more')} 扩充，中文 ${count('zh_terms')} 核心 + ${count('zh_more')} 扩充`);
  for (const v of vocab) console.log(`    db/vocab/${v.file}（${v.lang}）${v.terms} 个词`);
  console.log(`  有意象标签的条目：${tagged.length}/${out.length}（${((tagged.length / out.length) * 100).toFixed(1)}%）`);
  console.log(`  吉凶倾向（自动）：${Object.entries(toneCount).map(([k, v]) => `${k} ${v}`).join('，')}`);
  console.log(`  展示：${Object.entries(displayCount).map(([k, v]) => `${k} ${v}`).join('，')}`);
  const top = [...perMotif].sort((a, b) => b[1] - a[1]);
  console.log(`  条目最多的意象：${top.slice(0, 12).map(([k, v]) => `${k} ${v}`).join('，')}`);
  console.log(`  没有任何原文的意象（${top.filter(([, v]) => !v).length} 个）：${top.filter(([, v]) => !v).map(([k]) => k).join('，')}`);
  if (lzhUnused.length) console.log(`  从未命中的古籍标签词（检查字形）：${lzhUnused.join('，')}`);
}
