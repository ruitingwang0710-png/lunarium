#!/usr/bin/env node
/**
 * 把 Das 等（2025）的 Reddit 梦境主题分类接到意象词表上。
 *
 * 输入：db/raw/das2025/*.csv（figshare CC BY 4.0 数据，说明见同目录 README.md）
 *       db/motifs.yaml
 * 输出：db/taxonomy/das2025.json
 *   themes：22 个主题（名称、话题数、报告数、发帖人数）
 *   topics：217 个话题（关键词、报告数、所属主题、自动对应到的意象）
 *   unmatched：报告数较多、却没对应到任何意象的话题，供扩充词表参考
 *
 * 对应方法：把话题的 10 个关键词当作一句英文，用网站同一套匹配规则找意象。
 * 这是自动结果，只用于“这个意象在 Reddit 梦境里有多常见”的参考数字。
 *
 * 用法：node scripts/db/import-das2025.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { compileMotifs, findMotifs } from '../../src/lib/dream-match.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = `${root}db/raw/das2025`;

/** 够用的 CSV 解析：支持双引号包裹、字段内换行与 "" 转义 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell), rows.push(row), (row = []), (cell = '');
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const themesCsv = parseCsv(await readFile(`${dir}/discovered-themes.csv`, 'utf8'));
const topicsCsv = parseCsv(await readFile(`${dir}/discovered-dreaming-topics.csv`, 'utf8'));
const motifs = YAML.parse(await readFile(`${root}db/motifs.yaml`, 'utf8'));
const compiled = compileMotifs(motifs);

const topicTheme = new Map();
const themes = themesCsv.map((t) => {
  const no = Number(t['Theme No.']);
  const topicNos = [...t['Constituent Topics (Topic No. + Top-4 Topic Words)'].matchAll(/^\s*(\d+)\s/gm)].map((m) => Number(m[1]));
  for (const n of topicNos) topicTheme.set(n, no);
  return {
    no,
    name: t['Theme Name'],
    topics: Number(t['No. of topics']),
    reports: Number(t['No. of dream reports']),
    dreamers: Number(t['No. of dreamers']),
  };
});

const topics = topicsCsv.map((t) => {
  const no = Number(t['Topic No.']);
  const words = t['Topic Words (10)'].split(',').map((w) => w.trim());
  // 只用话题名里的前 4 个关键词：后面的词常是泛用词（如 dress、wearing），会把话题错配到意象上
  const sentence = words.slice(0, 4).map((w) => w.replace(/-/g, ' ')).join(' ; ');
  return {
    no,
    words,
    reports: Number(t['No. of dream reports']),
    dreamers: Number(t['No. of dreamers']),
    theme: topicTheme.get(no) ?? null,
    motifs: findMotifs(sentence, compiled).map((m) => m.id),
  };
});

const unmatched = topics.filter((t) => !t.motifs.length && t.reports >= 300).sort((a, b) => b.reports - a.reports);
await writeFile(
  `${root}db/taxonomy/das2025.json`,
  JSON.stringify({ source: 'das2025', total_reports: 44213, themes, topics, unmatched: unmatched.map((t) => t.no) }, null, 1) + '\n',
);

const covered = new Set(topics.flatMap((t) => t.motifs));
console.log(`主题 ${themes.length} 个，话题 ${topics.length} 个；${topics.filter((t) => t.motifs.length).length} 个话题对应到了意象，覆盖 ${covered.size}/${motifs.length} 个意象。`);
console.log(`没对应上、且报告数 ≥ 300 的话题（${unmatched.length} 个）：`);
for (const t of unmatched) console.log(`  ${String(t.reports).padStart(5)}  #${t.no} ${t.words.slice(0, 6).join(', ')}`);
