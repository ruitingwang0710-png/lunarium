#!/usr/bin/env node
/**
 * 用 db/examples/*.yaml 检查意象识别：该认出的要认出，不该认出的不能出现。
 * 用法：node scripts/db/test-match.mjs
 */
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { compileMotifs, findMotifs } from '../../src/lib/dream-match.js';
import { loadMotifs } from './load-motifs.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { motifs } = await loadMotifs(root);
const ids = new Set(motifs.map((m) => m.id));
const compiled = compileMotifs(motifs);
let total = 0;
const fails = [];
for (const f of (await readdir(`${root}db/examples`)).filter((f) => f.endsWith('.yaml'))) {
  for (const ex of YAML.parse(await readFile(`${root}db/examples/${f}`, 'utf8'))) {
    total += 1;
    for (const id of [...(ex.expect ?? []), ...(ex.reject ?? [])]) if (!ids.has(id)) fails.push(`${f}: 样例引用了不存在的意象 ${id}`);
    const got = findMotifs(ex.text, compiled).map((m) => m.id);
    const missing = (ex.expect ?? []).filter((id) => !got.includes(id));
    const wrong = (ex.reject ?? []).filter((id) => got.includes(id));
    if (missing.length || wrong.length) {
      fails.push(`“${ex.text}”\n    认出：${got.join(', ') || '（无）'}${missing.length ? `\n    漏掉：${missing.join(', ')}` : ''}${wrong.length ? `\n    误判：${wrong.join(', ')}` : ''}`);
    }
  }
}
if (fails.length) {
  console.error(fails.map((f) => '✗ ' + f).join('\n'));
  console.error(`\n${total - fails.length}/${total} 条样例通过。`);
  process.exit(1);
}
console.log(`✓ ${total} 条检索样例全部通过。`);
