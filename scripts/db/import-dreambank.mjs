#!/usr/bin/env node
/**
 * DreamBank 非商业资料包：为每个意象挑几篇真实的梦境报告，做“别人也梦到过”。
 *
 * 许可：DreamBank（dreambank.net，Adam Schneider & G. William Domhoff，UC Santa Cruz）
 *       官网声明全部数据采用 CC BY-NC-SA 4.0：须署名、禁止商用、改编后相同方式共享。
 *       所以资料包放在 db/packs/dreambank/，有自己的 LICENSE，构建时单独输出，
 *       网站要商用时设置 DREAMBANK=0 即可整包去掉。
 *
 * 数据来源：DreamBank 官网只有检索界面，没有整包下载。本脚本读取 mattbierner/DreamScrape
 *   （GitHub）按系列整理的抓取结果，缓存在 .cache/dreambank/（不进 git）。
 *   2026-12-01 抽查 6 篇：每篇取一个只在该篇出现的词，在官网检索都返回同一编号。
 *
 * 选择规则：
 *   - 只用英文、成年人的系列（排除德语系列和中小学生系列）；
 *   - 长度 120–700 字符；
 *   - 排除含露骨性内容、性侵、自杀自伤或侮辱性词语的报告；
 *   - 每个意象最多 5 篇，尽量来自不同的人，偏好较短的。
 *
 * 用法：node scripts/db/import-dreambank.mjs
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { compileMotifs, findMotifs } from '../../src/lib/dream-match.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const CACHE = `${root}.cache/dreambank`;
const OUT = `${root}db/packs/dreambank/reports.jsonl`;
const BASE = 'https://raw.githubusercontent.com/mattbierner/DreamScrape/HEAD/dreams';
const PER_MOTIF = 5;

// 成年人、英文的系列（DreamScrape 文件名）。排除：*.de 德语；bay_area_girls_*、
// seventh_graders、midwest_teens-*、west_coast_teens、madeline1-hs（未成年人或高中阶段）。
const SERIES = [
  'alta', 'angie', 'arlie', 'b', 'b2', 'b-baseline', 'bea1', 'bea2', 'blind-f', 'blind-m', 'bosnak', 'chris',
  'chuck', 'dahlia', 'david', 'dorothea', 'ed', 'edna', 'elizabeth', 'emma', 'emmas_husband', 'esther',
  'hall_female', 'jasmine1', 'jasmine2', 'jasmine3', 'jasmine4', 'jeff', 'joan', 'kenneth', 'lawrence', 'mack',
  'madeline2-dorms', 'madeline3-offcampus', 'madeline4-postgrad', 'mark', 'melissa', 'melora', 'melvin', 'merri',
  'miami-home', 'miami-lab', 'nancy', 'natural_scientist', 'norman', 'norms-f', 'norms-m', 'pegasus', 'peru-f',
  'peru-m', 'phil1', 'phil2', 'phil3', 'physiologist', 'ringo', 'samantha', 'toby', 'tom', 'ucsc_women', 'vickie',
  'vietnam_vet', 'wedding',
];

const EXCLUDE = new RegExp(
  [
    'sex(ual|ually)?\\b', 'intercourse', 'orgasm', 'penis', 'vagina', 'breasts?\\b', 'nipple', 'masturbat', 'erect',
    'sleep(ing)? with', 'slept with', 'make love', 'made love', 'making love', 'rape', 'raped', 'molest', 'abuse', 'suicide', 'kill (my|him|her)self', 'killed (my|him|her)self', 'cut (my|him|her)self',
    'nigger', 'negro', 'faggot', 'retard', 'spic\\b', 'chink',
  ].join('|'),
  'i',
);

await mkdir(CACHE, { recursive: true });
await mkdir(`${root}db/packs/dreambank`, { recursive: true });
const motifs = YAML.parse(await readFile(`${root}db/motifs.yaml`, 'utf8'));
const compiled = compileMotifs(motifs);

const all = [];
for (const s of SERIES) {
  const file = `${CACHE}/${s}.json`;
  if (!existsSync(file)) {
    const r = await fetch(`${BASE}/${s}.json`);
    if (!r.ok) throw new Error(`下载失败 ${s}: ${r.status}`);
    await writeFile(file, await r.text());
  }
  const d = JSON.parse(await readFile(file, 'utf8'));
  for (const x of d.dreams) {
    const text = x.content.replace(/\s+/g, ' ').trim();
    if (text.length < 120 || text.length > 700 || EXCLUDE.test(text)) continue;
    const found = findMotifs(text, compiled).map((m) => m.id);
    if (!found.length) continue;
    all.push({ series: s, label: d.description, number: x.number, date: x.head ?? '', text, motifs: found });
  }
}

// 每个意象挑 PER_MOTIF 篇：按长度从短到长，同一个人（系列）只取一篇
const picked = new Map();
for (const m of motifs) {
  const cands = all.filter((r) => r.motifs.includes(m.id)).sort((a, b) => a.text.length - b.text.length || a.series.localeCompare(b.series));
  const seen = new Set();
  let n = 0;
  for (const r of cands) {
    if (n >= PER_MOTIF) break;
    if (seen.has(r.series)) continue;
    seen.add(r.series);
    picked.set(`${r.series}-${r.number}`, r);
    n += 1;
  }
}

/** 内容提示：不排除，但让页面默认先给没有提示的报告 */
const FLAGS = {
  violence: /\b(kill(ed|ing|er)?|murder\w*|stab\w*|shot|shoot\w*|gun|knife|attack\w*|blood\w*)\b/i,
  death: /\b(dead|die[ds]?|dying|death|corpse|funeral|coffin)\b/i,
  'self-harm-risk': /\b(jump(s|ed)? (off|from)|jumps\W+or falls)\b/i,
};
const flagsOf = (t) => Object.entries(FLAGS).filter(([, re]) => re.test(t)).map(([k]) => k);

const records = [...picked.values()]
  .sort((a, b) => a.series.localeCompare(b.series) || a.number.localeCompare(b.number, 'en', { numeric: true }))
  .map((r) => ({
    id: `db-${r.series}-${r.number}`,
    source: 'dreambank',
    kind: 'report',
    loc: `${r.label} · #${r.number}${r.date ? ` · ${r.date}` : ''}`,
    lang: 'en',
    text: r.text,
    motifs: r.motifs,
    flags: flagsOf(r.text),
  }));
await writeFile(OUT, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
const covered = new Set(records.flatMap((r) => r.motifs));
console.log(`候选 ${all.length} 篇 → 选入 ${records.length} 篇（${SERIES.length} 个系列），覆盖 ${covered.size}/${motifs.length} 个意象 → ${OUT.replace(root, '')}`);
console.log(`没有选到报告的意象：${motifs.filter((m) => !covered.has(m.id)).map((m) => m.id).join('，') || '无'}`);
