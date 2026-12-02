#!/usr/bin/env node
/**
 * 把《周公解梦》原文导入数据库。
 *
 * 输入：db/raw/zhougong-wikisource-1754751.wiki
 *   维基文库《周公解夢》修订版 oldid=1754751（2019-12-15）的原始 wikitext。
 *   2026-07 的现行版 7907671 与它逐字相同（中间有两次破坏性编辑已被撤销）。
 *   维基文库未注明底本，编辑记录写着“未校對”，所以数据里标为“底本不明”。
 *
 * 输出：db/passages/zhougong.jsonl，一行一条，只含原文和位置。
 *   意象标签、吉凶倾向等派生字段在 build 时根据 db/motifs.yaml 计算；
 *   人工补充的释义与修正写在 db/annotations/，不要直接改这个文件。
 *
 * 用法：node scripts/db/import-zhougong.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const RAW = `${root}db/raw/zhougong-wikisource-1754751.wiki`;
const OUT = `${root}db/passages/zhougong.jsonl`;
const SOURCE = 'zhougong-ws';

const opencc = OpenCC.Converter({ from: 't', to: 'cn' });
// OpenCC 不处理的异体字，只影响简体显示，原文 text 保持不变
const VARIANTS = { 啣: '衔', 鎗: '枪', 蜋: '螂' };
const toHans = (s) => [...opencc(s)].map((c) => VARIANTS[c] ?? c).join('');
const wiki = await readFile(RAW, 'utf8');

const records = [];
let section = 0;
let title = null;
let n = 0;
for (const raw of wiki.split('\n')) {
  const line = raw.trim();
  const h = line.match(/^==\s*(.+?)\s*==$/);
  if (h) {
    section += 1;
    title = h[1];
    n = 0;
    continue;
  }
  if (!title || !line || line.startsWith('{{')) continue; // 序诗、模板
  for (const text of line.split(/[\s　]+/).filter(Boolean)) {
    n += 1;
    const pad = (x, w) => String(x).padStart(w, '0');
    records.push({
      id: `zg-${pad(section, 2)}-${pad(n, 3)}`,
      source: SOURCE,
      section,
      section_title: title,
      n,
      lang: 'lzh-Hant',
      text,
      text_hans: toHans(text),
    });
  }
}

// 自检：条目长度异常的列出来，方便人工核对
const odd = records.filter((r) => r.text.length < 5 || r.text.length > 9);
await writeFile(OUT, records.map((r) => JSON.stringify(r)).join('\n') + '\n');

const perSection = {};
for (const r of records) perSection[r.section_title] = (perSection[r.section_title] ?? 0) + 1;
console.log(`导入 ${records.length} 条，${section} 类 → ${OUT.replace(root, '')}`);
console.log(Object.entries(perSection).map(([k, v]) => `${k} ${v}`).join('；'));
if (odd.length) console.log('长度异常，需人工核对：', odd.map((r) => `${r.id} ${r.text}`).join('；'));
