/**
 * 读意象词表：db/motifs.yaml（手工核心词表）+ db/vocab/*.json（扩充词表）。
 *
 * 扩充词表的格式：
 *   {
 *     "source": "从哪来、什么许可",
 *     "lang": "en" 或 "zh"（不写就是 en），
 *     "motifs": { "意象 id": ["词", …] }
 *   }
 * 英文词并进每个意象的 en_more，中文词并进 zh_more；已经在核心词表或前面文件里的词不重复收。
 * 核心词表管“一定要认出”的常用说法，扩充词表管长尾（cobra、great white shark、asphyxiate……）。
 *
 * build / test / search 都通过这里读词表，保证三者看到的是同一份。
 * 原文条目的自动打标签（import-*.mjs）仍然只用核心词表，免得长尾词带进噪音。
 */
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import YAML from 'yaml';

/** @returns {Promise<{motifs: object[], vocab: {file: string, source: string, lang: string, terms: number}[]}>} */
export async function loadMotifs(root) {
  const motifs = YAML.parse(await readFile(`${root}db/motifs.yaml`, 'utf8'));
  const byId = new Map(motifs.map((m) => [m.id, m]));
  const dir = `${root}db/vocab`;
  const files = existsSync(dir) ? (await readdir(dir)).filter((f) => f.endsWith('.json')).sort() : [];
  const vocab = [];
  for (const f of files) {
    const v = JSON.parse(await readFile(`${dir}/${f}`, 'utf8'));
    const lang = v.lang ?? 'en';
    if (!['en', 'zh'].includes(lang)) throw new Error(`db/vocab/${f}：lang 只能是 en 或 zh`);
    if (!v.source) throw new Error(`db/vocab/${f}：缺少 source（出处和许可）`);
    const [core, more] = lang === 'zh' ? ['zh_terms', 'zh_more'] : ['en_terms', 'en_more'];
    let n = 0;
    for (const [id, terms] of Object.entries(v.motifs ?? {})) {
      const m = byId.get(id);
      if (!m) throw new Error(`db/vocab/${f}：意象不存在 ${id}`);
      if (!Array.isArray(terms)) throw new Error(`db/vocab/${f}：${id} 的词表不是数组`);
      const have = new Set([...(m[core] ?? []), ...(m[more] ?? [])].map((t) => t.toLowerCase()));
      for (const raw of terms) {
        const t = String(raw).trim();
        if (!t || have.has(t.toLowerCase())) continue;
        have.add(t.toLowerCase());
        (m[more] ??= []).push(t);
        n += 1;
      }
    }
    vocab.push({ file: f, source: v.source, lang, terms: n });
  }
  return { motifs, vocab };
}

/** 只留核心词表（去掉 en_more / zh_more），给需要保守匹配的地方用 */
export const coreOnly = (motifs) => motifs.map(({ en_more, zh_more, ...m }) => m);
