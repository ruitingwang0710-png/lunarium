#!/usr/bin/env node
/**
 * 弗洛伊德《梦的解析》Brill 1913 英译本（第三版的授权译本，公有领域）里
 * 谈到具体梦境内容的段落。
 *
 * 输入：db/raw/freud/gutenberg-66048.txt  古登堡计划 #66048 全文快照
 *       db/raw/freud/selection.jsonl      人工挑选的摘录：text（逐字）、chapter、section、
 *                                          voice（freud 或 reported:某人）、motifs、flags、
 *                                          gloss_en、gloss_zh
 * 输出：db/passages/freud.jsonl
 *       db/annotations/freud.yaml（只在文件不存在时生成，之后人工维护）
 *
 * 每条摘录都要在全文里逐字找到（只把连续空白和换行视为一个空格），否则报错退出。
 * 条目 id 用摘录在快照里的起始行号，快照不变，id 就不变。
 *
 * 用法：node scripts/db/import-freud.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = fileURLToPath(new URL('../../', import.meta.url));
const RAW = `${root}db/raw/freud/gutenberg-66048.txt`;
const SEL = `${root}db/raw/freud/selection.jsonl`;
const OUT = `${root}db/passages/freud.jsonl`;
const ANN = `${root}db/annotations/freud.yaml`;

const raw = await readFile(RAW, 'utf8');
const lines = raw.split('\n');
// 规整后的全文，以及每个字符对应的原始行号
let norm = '';
const lineOf = [];
lines.forEach((l, i) => {
  const t = l.trim();
  if (!t) return;
  const piece = (norm ? ' ' : '') + t.replace(/\s+/g, ' ');
  for (let k = 0; k < piece.length; k++) lineOf.push(i + 1);
  norm += piece;
});

const sel = (await readFile(SEL, 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
const motifIds = new Set(YAML.parse(await readFile(`${root}db/motifs.yaml`, 'utf8')).map((m) => m.id));
const problems = [];
const records = [];
const glosses = [];
const seen = new Set();
for (const s of sel) {
  const t = s.text.replace(/\s+/g, ' ').trim();
  const at = norm.indexOf(t);
  if (at < 0) {
    problems.push(`找不到逐字原文：${t.slice(0, 80)}…`);
    continue;
  }
  if (norm.indexOf(t, at + 1) >= 0) problems.push(`摘录在全文里出现不止一次，取第一次：${t.slice(0, 60)}…`);
  const line = lineOf[at];
  const id = `fr-${String(line).padStart(5, '0')}`;
  if (seen.has(id)) {
    problems.push(`两条摘录从同一行开始（${id}），请合并或调整`);
    continue;
  }
  seen.add(id);
  for (const m of s.motifs ?? []) if (!motifIds.has(m)) problems.push(`${id} 引用了不存在的意象 ${m}`);
  records.push({
    id,
    source: 'freud-brill',
    kind: 'text',
    loc: [s.chapter, s.section].filter(Boolean).join(' · ') + `（Gutenberg #66048，第 ${line} 行）`,
    voice: s.voice ?? 'freud',
    lang: 'en',
    text: t,
    motifs: s.motifs ?? [],
    flags: s.flags ?? [],
  });
  glosses.push({ id, gloss_en: s.gloss_en, gloss_zh: s.gloss_zh, review: 'draft' });
}
if (problems.some((p) => !p.startsWith('摘录在全文里出现不止一次'))) {
  for (const p of problems) console.error('✗', p);
  process.exit(1);
}
for (const p of problems) console.warn('⚠️ ', p);

records.sort((a, b) => a.id.localeCompare(b.id));
await writeFile(OUT, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
if (!existsSync(ANN)) {
  glosses.sort((a, b) => a.id.localeCompare(b.id));
  const head = `# 弗洛伊德摘录的释义：gloss_en 是对 Brill 英文的白话概括，gloss_zh 是本站自译（不是现行中译本）。\n# 初稿，标为 draft。之后人工维护；重新导入不会覆盖本文件。\n`;
  await writeFile(ANN, head + YAML.stringify(glosses, { lineWidth: 0 }));
  console.log(`已生成 ${ANN.replace(root, '')}`);
} else {
  const have = new Set((YAML.parse(await readFile(ANN, 'utf8')) ?? []).map((a) => a.id));
  const missing = records.filter((r) => !have.has(r.id)).map((r) => r.id);
  if (missing.length) console.warn(`⚠️  这些新条目在 freud.yaml 里还没有释义：${missing.join('，')}`);
}
console.log(`导入 ${records.length} 条弗洛伊德摘录（逐字核对通过）→ ${OUT.replace(root, '')}`);
