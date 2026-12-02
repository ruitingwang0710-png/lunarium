#!/usr/bin/env node
/**
 * 检查构建产物 dist/ 里的所有链接。
 *   - 站内链接：目标文件必须存在；带 #锚点 的，目标页面里必须有这个 id。
 *   - 站外链接（引用、DOI）：逐个请求，报告无法访问的。
 *
 * 用法：
 *   npm run build && npm run check:links                 # 站内 + 站外
 *   npm run check:links -- --internal-only               # 只查站内（CI 用，不依赖外网）
 * 部署到子路径时设置 BASE_PATH（与构建时一致），例如 BASE_PATH=/repo
 */
import { readdir, readFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const internalOnly = process.argv.includes('--internal-only');
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const base = `/${(process.env.BASE_PATH || '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');

const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

function toFile(pathname) {
  let rel = decodeURIComponent(pathname);
  if (!rel.startsWith(base)) return null;
  rel = rel.slice(base.length);
  let f = join(dist, rel);
  if (rel === '' || rel.endsWith('/')) f = join(f, 'index.html');
  else if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  return f;
}

const pages = await walk(dist);
const ids = new Map();
const links = [];
for (const file of pages) {
  const html = await readFile(file, 'utf8');
  ids.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => decode(m[1]))));
  for (const m of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) links.push({ from: file, href: decode(m[1]) });
}

const problems = [];
const external = new Map();

for (const { from, href } of links) {
  const where = relative(dist, from);
  if (/^(mailto:|tel:)/.test(href)) continue;
  if (/^https?:\/\//.test(href)) {
    if (!external.has(href)) external.set(href, new Set());
    external.get(href).add(where);
    continue;
  }
  const pagePath = base + where.split('\\').join('/').replace(/index\.html$/, '');
  const u = new URL(href, `http://site${encodeURI(pagePath)}`);
  const target = href.startsWith('#') ? from : toFile(u.pathname);
  if (!target || !existsSync(target)) {
    problems.push(`站内链接失效：${where} → ${href}`);
    continue;
  }
  const frag = u.hash ? decodeURIComponent(u.hash.slice(1)) : '';
  if (frag && !ids.get(target)?.has(frag)) problems.push(`锚点不存在：${where} → ${href}`);
}

console.log(`检查了 ${pages.length} 个页面、${links.length} 个链接（站外唯一链接 ${external.size} 个）。`);

if (!internalOnly) {
  const warn = [];
  const check = async (href) => {
    // DOI 链接：直接问 doi.org 的 Handle API 是否已注册，
    // 避免出版社页面拒绝脚本访问（403）造成误报。
    const doi = href.match(/^https:\/\/doi\.org\/(.+)$/)?.[1];
    if (doi) {
      try {
        const r = await fetch(`https://doi.org/api/handles/${doi}`, { signal: AbortSignal.timeout(25000) });
        const j = await r.json();
        if (j.responseCode !== 1) problems.push(`DOI 无法解析：${doi}（见 ${[...external.get(href)][0]}）`);
      } catch (e) {
        problems.push(`DOI 检查失败：${doi}（${e.cause?.code || e.name}）`);
      }
      return;
    }
    const opts = {
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
      headers: { 'user-agent': 'Mozilla/5.0 (link-check; static site)', accept: 'text/html,application/xhtml+xml,*/*' },
    };
    try {
      let r = await fetch(href, { ...opts, method: 'HEAD' });
      if (r.status >= 400) r = await fetch(href, { ...opts, method: 'GET' });
      if (r.status === 403 || r.status === 429) warn.push(`站外链接拒绝自动访问（${r.status}，请人工确认）：${href}`);
      else if (r.status >= 400) problems.push(`站外链接 ${r.status}：${href}（见 ${[...external.get(href)][0]}）`);
    } catch (e) {
      problems.push(`站外链接无法访问：${href}（${e.cause?.code || e.name}）`);
    }
  };
  const queue = [...external.keys()];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (queue.length) await check(queue.shift());
    }),
  );
  for (const w of warn) console.warn('⚠️ ', w);
}

if (problems.length) {
  for (const p of problems) console.error('✗', p);
  process.exit(1);
}
console.log('✓ 没有发现失效链接。');
