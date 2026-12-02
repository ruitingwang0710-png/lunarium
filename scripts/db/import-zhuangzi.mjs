#!/usr/bin/env node
/**
 * 把《庄子》中所有提到“夢”的段落导入数据库。
 *
 * 输入：db/raw/zhuangzi/<篇名>-<修订号>.wiki
 *   维基文库各篇 2023-10-29 的固定修订版（理由见 research/zhuangzi.md）。
 *   9 篇共 30 个“夢”字，落在 12 个段落里，与 Kanripo KR5c0126 的计数一致。
 * 输出：db/passages/zhuangzi.jsonl
 *
 * 每条带 excerpt：从第一个含“夢”的句子的前一句，到最后一个含“夢”的句子的后一句，
 * 是原段落里连续的一截，页面默认显示它，点开再看整段。
 * 意象标签在这里人工指定（哲学文本不能用解梦书那种逐字规则）。
 *
 * 用法：node scripts/db/import-zhuangzi.mjs
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const RAW = `${root}db/raw/zhuangzi`;
const OUT = `${root}db/passages/zhuangzi.jsonl`;
const opencc = OpenCC.Converter({ from: 't', to: 'cn' });
// OpenCC 漏转或转成罕用字的，只影响简体显示
const VARIANTS = { 筴: '策', 䇲: '策', 劔: '剑' };
const toHans = (s) => [...opencc(s)].map((c) => VARIANTS[c] ?? c).join('');

/** 篇名 → 出处 id 与段内意象（用段落里的关键词定位，不靠段号） */
const CHAPTERS = {
  齊物論: { slug: 'qiwulun', source: 'zz-qiwulun', paras: [
    { has: '夢飲酒者', motifs: ['dream-in-dream', 'drinking', 'crying'] },
    { has: '胡蝶', motifs: ['butterfly', 'dream-in-dream'] },
  ] },
  人間世: { slug: 'renjianshi', source: 'zz-renjianshi', paras: [{ has: '櫟社見夢', motifs: ['tree', 'temple'] }] },
  大宗師: { slug: 'dazongshi', source: 'zz-dazongshi', paras: [
    { has: '其寢不夢', motifs: [] },
    { has: '夢爲鳥', motifs: ['flying', 'bird', 'fish', 'water', 'dream-in-dream', 'death'] },
  ] },
  天運: { slug: 'tianyun', source: 'zz-tianyun', paras: [{ has: '數眯', motifs: ['trapped'] }] },
  刻意: { slug: 'keyi', source: 'zz-keyi', paras: [{ has: '其寢不夢', motifs: [] }] },
  至樂: { slug: 'zhile', source: 'zz-zhile', paras: [{ has: '髑髏見夢', motifs: ['death', 'deceased'] }] },
  田子方: { slug: 'tianzifang', source: 'zz-tianzifang', paras: [
    { has: '夢見良人', motifs: ['stranger', 'horse', 'authority'] },
    { has: '何以夢為', motifs: [] },
  ] },
  外物: { slug: 'waiwu', source: 'zz-waiwu', paras: [
    { has: '夢人被髮', motifs: ['turtle', 'stranger', 'door', 'hair'] },
    { has: '神龜能見夢', motifs: ['turtle'] },
  ] },
  列禦寇: { slug: 'lieyukou', source: 'zz-lieyukou', paras: [{ has: '其父夢之', motifs: ['deceased', 'parents', 'family'] }] },
};

const clean = (s) =>
  s
    .replace(/\{\{header2[\s\S]*?\}\}/g, '')
    .replace(/\{\{[Ff]ooter\}\}/g, '')
    .replace(/<span[^>]*>([\s\S]*?)<\/span>/g, '$1') // 生僻字提示框：保留字本身
    .replace(/<[^>]+>/g, '');

/** 按句切开（句末标点和紧随的引号留在句子里） */
const sentences = (p) => p.match(/[^。！？]+[。！？]*[」』]*/g) ?? [p];

const records = [];
const files = (await readdir(RAW)).filter((f) => f.endsWith('.wiki'));
for (const [title, cfg] of Object.entries(CHAPTERS)) {
  const file = files.find((f) => f.startsWith(`${title}-`));
  if (!file) throw new Error(`缺少快照：${title}`);
  const rev = file.match(/-(\d+)\.wiki$/)[1];
  const paras = clean(await readFile(`${RAW}/${file}`, 'utf8'))
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  paras.forEach((p, i) => {
    if (!p.includes('夢')) return;
    const spec = cfg.paras.find((x) => p.includes(x.has));
    if (!spec) throw new Error(`${title} 第 ${i + 1} 段提到“夢”，但 CHAPTERS 里没有对应设置`);
    const ss = sentences(p);
    const hit = ss.map((s, k) => (s.includes('夢') ? k : -1)).filter((k) => k >= 0);
    const excerpt = ss.slice(Math.max(0, hit[0] - 1), Math.min(ss.length, hit.at(-1) + 2)).join('');
    records.push({
      id: `zz-${cfg.slug}-${String(i + 1).padStart(2, '0')}`,
      source: cfg.source,
      kind: 'text',
      loc: `《莊子·${title}》第 ${i + 1} 段（維基文庫 oldid=${rev}）`,
      lang: 'lzh-Hant',
      text: p,
      text_hans: toHans(p),
      excerpt,
      excerpt_hans: toHans(excerpt),
      motifs: spec.motifs,
    });
  });
}
await writeFile(OUT, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
const count = records.reduce((n, r) => n + (r.text.match(/夢/g) ?? []).length, 0);
console.log(`导入 ${records.length} 段，共 ${count} 个“夢”字 → ${OUT.replace(root, '')}`);
