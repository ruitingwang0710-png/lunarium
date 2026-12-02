#!/usr/bin/env node
/**
 * 在命令行里试一个梦：先认出意象，再列出数据库里的相关原文。
 * 先运行 node scripts/db/build.mjs 生成数据库。
 *
 * 用法：node scripts/db/search.mjs "I was chased by a snake into my childhood home"
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { compileMotifs, findMotifs, findPassages } from '../../src/lib/dream-match.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const db = JSON.parse(await readFile(`${root}src/generated/dream-db.json`, 'utf8'));
const text = process.argv.slice(2).join(' ');
if (!text) {
  console.error('用法：node scripts/db/search.mjs "梦的内容"');
  process.exit(1);
}
const compiled = compileMotifs(db.motifs);
const byId = new Map(db.motifs.map((m) => [m.id, m]));
const found = findMotifs(text, compiled);
console.log(`梦：${text}`);
if (!found.length) {
  console.log('没有认出意象。');
  process.exit(0);
}
console.log('认出：' + found.map((f) => `${byId.get(f.id).en} / ${byId.get(f.id).zh}（${f.hits.join('、')}）${byId.get(f.id).symbol ? ' → 详情页 ' + byId.get(f.id).symbol : ''}`).join('；'));
const res = findPassages(found.map((f) => f.id), db.passages, { perSource: 5 });
for (const [src, list] of res) {
  const s = db.sources.find((x) => x.id === src);
  console.log(`\n${s.short}`);
  for (const p of list) console.log(`  ${(p.excerpt_hans ?? p.text_hans ?? p.text).slice(0, 80)}${p.gloss_en ? `\n      ${p.gloss_en.slice(0, 140)}` : ''}\n     　〔${p.loc}｜${p.tone}｜${p.matched.join("+")}${p.display !== 'normal' ? '｜' + p.display + ':' + p.flags.join(',') : ''}｜命中 ${p.score}〕`);
}
const none = found.filter((f) => !db.passages.some((p) => p.motifs.includes(f.id)));
if (none.length) console.log(`\n暂无原文对应：${none.map((f) => byId.get(f.id).zh).join('、')}`);
