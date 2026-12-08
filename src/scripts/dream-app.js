/**
 * 写梦页的全部交互。只在浏览器里运行：
 *   - 梦境文字只存在内存里，不写入任何存储；
 *   - 访客点“Save to my dream log”时，只把醒来的日期和意象 id 存进这个浏览器的 localStorage（src/lib/dream-log.js），
 *     不存梦的原文、细节、心情和星座，也不上传；
 *   - 默认不发网络请求（生产环境 CSP 也禁止）。只有打开了 AI 解读（src/data/ai.js），而且访客勾选同意时，
 *     才把梦发给我们的中转（worker/），由它转给 Google Gemini，只取回意象 id；
 *   - 数据随页面脚本下载；DreamBank 资料包在页面打开后、访客输入前就预先加载，
 *     这样写下梦之后不会再有任何请求。
 * 所有文字都用 textContent 写进页面，不拼接 HTML。
 */
import app from '../generated/dream-app.json';
import { compileMotifs, findMotifs, findPassages } from '../lib/dream-match.js';
import { nightSky } from '../lib/sky.js';
import {
  dayKey, fromDayKey, newEntryId, loadLog, saveLog, upsertEntry, removeEntry, storageWorks, summarize,
} from '../lib/dream-log.js';
import {
  SITE, PHASES, MOON_SIGNS, SUN_SIGNS, FEELINGS, MOTIF_QUESTIONS, CATEGORY_QUESTIONS,
  GENERAL_QUESTIONS, OMEN_FRAMES, CRISIS, INTERLUDE, AI, LOG,
} from '../data/reading-en.js';
import { AI_URL } from '../data/ai.js';

const $ = (sel) => document.querySelector(sel);
const motifById = new Map(app.motifs.map((m) => [m.id, m]));
const compiled = compileMotifs(app.motifs);

// DreamBank 资料包：页面空闲时预取（与访客写了什么无关）
let packPromise = null;
const loadPack = () =>
  (packPromise ??= import('../generated/dreambank-pack.json').then((m) => m.default).catch(() => ({ reports: [] })));

const state = {
  text: '',
  detail: '',
  removed: new Set(),
  added: [],
  feelings: new Set(),
  sign: null,
  wake: null,
  cycle: {}, // 每张卡片当前显示第几条
  ai: null, // { key: 发出去的文字, ids: AI 挑出的意象 }
  logId: null, // 这次解读存进梦境记录后的编号；之后改了意象，记录跟着改
};

/* ───────────── 小工具 ───────────── */
function el(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c) n.append(c);
  return n;
}
let enterTimer;
let current = 'write';
const show = (id) => {
  current = id;
  for (const s of ['write', 'reading', 'share', 'log']) $(`#${s}`).hidden = s !== id;
  syncLogButton();
  const target = $(`#${id}`);
  // 进场：卡片依次升起一点（样式在 dream.css，系统关了动画就不放）。前 6 张错开，后面的同时出现。
  // 过一会儿去掉 enter，之后删标签、加意象时重画的卡片就不再重放动画。
  [...target.querySelectorAll('.card, #card-img')].forEach((c, i) => c.style.setProperty('--i', String(Math.min(i, 6))));
  target.classList.add('enter');
  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => target.classList.remove('enter'), 2400);
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (id !== 'write') target.focus({ preventScroll: true });
};

/* ───────────── 过场 ───────────── */
// 换页前盖一层夜空：那晚真实的月相，下面一句句换着字。只是动画，不影响结果；系统关了动画就直接跳过。
const motionOK = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function interlude(lines, phase, perLine = 700) {
  if (!motionOK()) return;
  const veil = $('#veil');
  $('#veil-moon').replaceChildren(moonIcon(phase, 120));
  veil.classList.remove('leaving');
  veil.hidden = false;
  const line = $('#veil-line');
  for (const t of lines) {
    line.textContent = t;
    line.classList.remove('swap');
    void line.offsetWidth; // 重新触发这一句的淡入
    line.classList.add('swap');
    await wait(perLine);
  }
}
function liftVeil() {
  const veil = $('#veil');
  if (veil.hidden) return;
  veil.classList.add('leaving');
  setTimeout(() => {
    veil.hidden = true;
    veil.classList.remove('leaving');
  }, 500);
}
const truncate = (s, n) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);

/* ───────────── 天象 ───────────── */
function moonSvgPath(phase, r = 40) {
  const e = (phase.elongation * Math.PI) / 180;
  const rx = Math.abs(Math.cos(e)) * r;
  const right = phase.waxing; // 北半球：上弦月亮面在右
  const outer = right ? 1 : 0;
  const inner = phase.illumination < 0.5 ? (right ? 0 : 1) : right ? 1 : 0;
  return `M 0 ${-r} A ${r} ${r} 0 0 ${outer} 0 ${r} A ${rx} ${r} 0 0 ${inner} 0 ${-r} Z`;
}
function moonIcon(phase, size = 72) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-44 -44 88 88');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  const dark = document.createElementNS(NS, 'circle');
  dark.setAttribute('r', '40');
  dark.setAttribute('class', 'moon-dark');
  const lit = document.createElementNS(NS, 'path');
  lit.setAttribute('d', moonSvgPath(phase));
  lit.setAttribute('class', 'moon-lit');
  svg.append(dark, lit);
  return svg;
}
function wakeDate() {
  if (document.querySelector('input[name="when"]:checked')?.value === 'pick') {
    const v = $('#wake-date').value;
    if (v) {
      const [y, m, d] = v.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
  }
  return new Date();
}

/* ───────────── AI（可选） ───────────── */
// 只有这个访客所在地区能用（worker 说了算）才显示勾选框
let aiReady = false;
const AI_PREF = 'lunarium-ai-ok'; // 只记“同意过”这一个勾，不记梦
const aiChecked = () => aiReady && $('#ai-ok')?.checked === true;
function timeoutSignal(ms) {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}
const AI_FETCH = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', mode: 'cors' };
async function probeAI() {
  try {
    const r = await fetch(`${AI_URL}/`, { ...AI_FETCH, signal: timeoutSignal(5000) });
    aiReady = (await r.json())?.ai === true;
  } catch {
    aiReady = false;
  }
  if (!aiReady) return;
  $('#ai-box').hidden = false;
  try {
    $('#ai-ok').checked = localStorage.getItem(AI_PREF) === '1';
  } catch {}
  syncPrivacy();
}
function syncPrivacy() {
  $('#privacy').textContent = aiChecked() ? AI.privacyOn : SITE.privacy;
}
// 发出去之前去掉邮箱、网址、电话号码和 @账号
const redact = (s) =>
  s
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]')
    .replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]')
    .replace(/(^|[^\w])@[\w.]{2,30}/g, '$1[handle]');
async function readWithAI() {
  const text = `${state.text}\n${state.detail}`.trim();
  // 没勾选、或者梦里有危机词：一律不发
  if (!aiChecked() || CRISIS.pattern.test(text)) {
    state.ai = null;
    return;
  }
  if (state.ai?.key === text) return;
  state.ai = { key: text, ids: [] };
  try {
    const r = await fetch(`${AI_URL}/read`, {
      ...AI_FETCH,
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ text: redact(text) }),
      signal: timeoutSignal(10000),
    });
    const data = await r.json();
    if (data?.ok && Array.isArray(data.motifs)) state.ai.ids = data.motifs.filter((id) => motifById.has(id));
  } catch {
    // 超时、断网、地区不能用、额度用完：安静地只用关键词解读
  }
}

/* ───────────── 匹配 ───────────── */
function currentMotifs() {
  const text = `${state.text}\n${state.detail}`;
  const found = findMotifs(text, compiled).map((m) => m.id);
  const ai = state.ai?.ids ?? [];
  const ids = [...found, ...ai, ...state.added].filter((id, i, a) => a.indexOf(id) === i && !state.removed.has(id));
  state.aiOnly = new Set(ai.filter((id) => !found.includes(id) && !state.added.includes(id)));
  for (const f of state.feelings) {
    const m = FEELINGS.find((x) => x.id === f)?.motif;
    if (m && !ids.includes(m) && !state.removed.has(m)) ids.push(m);
  }
  return ids;
}

// 解梦书条目：面向女性访客，第一眼尽量不选“妻妾”视角的断语；先好兆头，后其他
const MALE_FRAME = /\b(wife|wives|concubines?|maidservants?)\b/i;
function pick(source, ids) {
  const groups = findPassages(ids, app.passages, { perSource: 40 });
  const out = [];
  for (const [src, list] of groups) {
    if (app.sources[src]?.group !== source) continue;
    out.push(...list.filter((p) => !p.caution));
  }
  // 加权：解梦书先给好兆头、少给“妻妾”视角；弗洛伊德先给他本人的观点。
  // 权重不大，一条明显更贴切（同时命中更多意象）的条目仍会排在前面。
  const weight = (p) => {
    let w = p.score;
    if (source === 'folk') {
      w += { good: 1.2, mixed: 0.4, neutral: 0, bad: -2 }[p.tone] ?? 0;
      if (MALE_FRAME.test(p.gloss)) w -= 1.5;
    }
    if (source === 'freud' && !p.voice?.startsWith('reported:')) w += 1.5;
    // 讲死亡、重病的段落不放第一眼（访客点“Show another”仍能看到）
    if (p.heavy) w -= 2;
    return w;
  };
  out.sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id));
  return out;
}

/* ───────────── 卡片 ───────────── */
function card(cls, title, ...body) {
  return el('article', { class: `card ${cls}` }, el('h3', { text: title }), ...body);
}
function sourceLine(p) {
  const s = app.sources[p.source];
  const label = [s.label, s.note].filter(Boolean).join(', ');
  return el('p', { class: 'source' }, s.url ? el('a', { href: s.url, rel: 'noopener noreferrer', target: '_blank', text: label }) : label);
}
function cycler(key, list, render) {
  const box = el('div', { class: 'cycle' });
  const draw = () => {
    box.replaceChildren(render(list[state.cycle[key] % list.length]));
    if (list.length > 1) {
      box.append(
        el('button', {
          type: 'button',
          class: 'ghost small',
          text: `Another (${(state.cycle[key] % list.length) + 1}/${list.length})`,
          onclick: () => {
            state.cycle[key] += 1;
            draw();
          },
        }),
      );
    }
  };
  state.cycle[key] ??= 0;
  draw();
  return box;
}

function skyCard() {
  const sky = nightSky(state.wake);
  const phase = PHASES[sky.phase.index];
  const lit = `${Math.round(sky.phase.illumination * 100)}% lit`;
  const hint = sky.moon.cusp ? `${lit}, near the line between ${sky.moon.name} and ${sky.moon.cusp}` : lit;
  const body = [
    el('div', { class: 'sky-row' }, moonIcon(sky.phase, 80), el('div', {}, el('p', { class: 'sky-name', text: `${phase.name} in ${sky.moon.name}` }), el('p', { class: 'hint', text: hint }))),
    el('p', { text: phase.line }),
    el('p', { text: `In astrology, a Moon in ${sky.moon.name} is linked with dreams that are ${MOON_SIGNS[sky.moon.index]}.` }),
  ];
  if (state.sign !== null) body.push(el('p', { text: SUN_SIGNS[state.sign] }));
  body.push(el('p', { class: 'source', text: 'The Moon’s position is real — calculated on your phone for 3 a.m. that night. The meaning is tradition.' }));
  return { el: card('sky', 'That night’s sky', ...body), sky };
}

function folkCard(list) {
  return card(
    'folk',
    'The old dream book',
    cycler('folk', list, (p) =>
      el(
        'div',
        {},
        el('p', { class: 'quote', text: p.gloss }),
        el('p', { class: 'original', lang: 'zh-Hant', text: p.original }),
        el('p', { class: 'frame', text: OMEN_FRAMES[p.tone] ?? '' }),
        sourceLine(p),
      ),
    ),
  );
}
function zhuangziCard(list) {
  return card(
    'zz',
    'Zhuangzi, 300 BCE',
    cycler('zz', list, (p) =>
      el(
        'div',
        {},
        el('p', { class: 'quote', text: p.highlight ?? truncate(p.gloss, 280) }),
        el('details', {}, el('summary', { text: 'The full passage' }), el('p', { class: 'original en', text: p.gloss })),
        sourceLine(p),
      ),
    ),
  );
}
function freudCard(list) {
  return card(
    'freud',
    'Freud, 1913',
    cycler('freud', list, (p) =>
      el(
        'div',
        {},
        el('p', { class: 'quote', text: p.gloss }),
        el('details', {}, el('summary', { text: p.voice?.startsWith('reported:') ? `His words (quoting ${p.voice.slice(9)})` : 'His words' }), el('p', { class: 'original en', text: p.original })),
        sourceLine(p),
      ),
    ),
  );
}
async function notAloneCard(ids) {
  const parts = [];
  const withStats = ids.map((id) => motifById.get(id)).find((m) => m?.reddit);
  if (withStats) {
    parts.push(
      el('p', {
        text: `In a study of ${app.redditTotal.toLocaleString('en')} dreams shared on Reddit’s r/Dreams, ${withStats.reddit.reports.toLocaleString('en')} were about ${withStats.en.toLowerCase()}.`,
      }),
      el('p', {
        class: 'source',
        text: `Das et al. (2025), EPJ Data Science — topic “${withStats.reddit.words.slice(0, 4).map((w) => w.replace(/-/g, ' ')).join(', ')}”. Counts only; no posts are shown or stored.`,
      }),
    );
  }
  const pack = await loadPack();
  const reports = (pack.reports ?? []).filter((r) => !r.flags?.length && r.motifs.some((m) => ids.includes(m)));
  reports.sort((a, b) => b.motifs.filter((m) => ids.includes(m)).length - a.motifs.filter((m) => ids.includes(m)).length || a.id.localeCompare(b.id));
  if (reports.length) {
    parts.push(
      cycler('bank', reports.slice(0, 12), (r) =>
        el('div', {}, el('p', { class: 'quote', text: `“${truncate(r.text, 360)}”` }), el('p', { class: 'source', text: `A real dream report, ${r.loc.replaceAll(' · ', ', ')}. DreamBank (dreambank.net), CC BY-NC-SA 4.0` })),
      ),
    );
  }
  return parts.length ? card('alone', 'Not just you', ...parts) : null;
}
function questionsCard(ids) {
  const qs = [];
  for (const id of ids) for (const q of MOTIF_QUESTIONS[id] ?? []) if (qs.length < 3 && !qs.includes(q)) qs.push(q);
  for (const id of ids) {
    const cat = motifById.get(id)?.cat;
    for (const q of CATEGORY_QUESTIONS[cat] ?? []) if (qs.length < 3 && !qs.includes(q)) qs.push(q);
  }
  for (const q of GENERAL_QUESTIONS) if (qs.length < 3 && !qs.includes(q)) qs.push(q);
  return card('questions', 'Ask yourself', el('ul', {}, qs.map((q) => el('li', { text: q }))));
}

/* ───────────── 渲染解读 ───────────── */
let lastReading = null;
async function render() {
  state.wake = wakeDate();
  const ids = currentMotifs();

  // 危机提示：只在本地检查
  const crisis = $('#crisis');
  const hit = CRISIS.pattern.test(`${state.text}\n${state.detail}`);
  crisis.hidden = !hit;
  crisis.replaceChildren();
  if (hit) {
    crisis.append(
      el('h3', { text: CRISIS.title }),
      el('p', { text: CRISIS.body }),
      el('ul', {}, CRISIS.lines.map((l) => el('li', {}, el('a', { href: l.href, rel: 'noopener noreferrer', target: l.href.startsWith('http') ? '_blank' : undefined, text: l.label })))),
    );
  }

  // 意象标签（AI 找到、关键词没找到的，用虚线边）
  const byAI = (id) => state.aiOnly?.has(id);
  $('#chips').replaceChildren(
    ...ids.map((id) =>
      el(
        'li',
        { class: byAI(id) ? 'chip ai' : 'chip' },
        el('span', { text: motifById.get(id)?.en ?? id }),
        el('button', {
          type: 'button',
          'aria-label': `Remove ${motifById.get(id)?.en ?? id}${byAI(id) ? ` (${AI.chipLabel})` : ''}`,
          text: '×',
          onclick: () => {
            state.removed.add(id);
            state.added = state.added.filter((x) => x !== id);
            state.cycle = {};
            render();
          },
        }),
      ),
    ),
  );
  $('#nothing').hidden = ids.length > 0;
  $('#ai-legend').hidden = !ids.some(byAI);

  // 卡片
  const cards = $('#cards');
  cards.replaceChildren();
  const sky = skyCard();
  cards.append(sky.el);
  const folk = hit ? [] : pick('folk', ids);
  const zz = pick('zhuangzi', ids);
  const fr = hit ? [] : pick('freud', ids);
  if (folk.length) cards.append(folkCard(folk));
  if (zz.length) cards.append(zhuangziCard(zz));
  if (fr.length) cards.append(freudCard(fr));
  if (ids.length && !hit) {
    const alone = await notAloneCard(ids);
    if (alone) cards.append(alone);
  }
  cards.append(questionsCard(ids));

  lastReading = { ids, sky: sky.sky, folk: folk[state.cycle.folk % (folk.length || 1)], zz: zz[0], fr: fr[0] };
  syncSavedEntry();
}

/* ───────────── 梦境记录（只在这台手机的浏览器里，只有日期和意象） ───────────── */
let store = null;
let logOK = false;
let logFrom = 'write';
// 显示时只用还认识的意象；词表以后变了，存着的旧 id 不显示但也不删
const visibleLog = () =>
  (logOK ? loadLog(store) : []).map((e) => ({ ...e, m: e.m.filter((id) => motifById.has(id)) })).filter((e) => e.m.length);

function syncLogButton() {
  const n = visibleLog().length;
  const b = $('#open-log');
  b.hidden = n === 0 || current === 'log';
  b.textContent = LOG.open(n);
}
function syncSave(message) {
  const b = $('#save-log');
  const hint = $('#log-hint');
  b.hidden = hint.hidden = !logOK;
  if (!logOK) return;
  b.textContent = state.logId ? LOG.saved : LOG.save;
  hint.textContent = message ?? (state.logId ? LOG.savedNote : LOG.note);
}
function saveReading() {
  const ids = lastReading?.ids ?? [];
  if (!ids.length) return syncSave(LOG.nothing);
  const id = state.logId ?? newEntryId();
  if (!saveLog(store, upsertEntry(loadLog(store), { id, d: dayKey(state.wake), m: ids }))) return syncSave(LOG.failed);
  state.logId = id;
  syncSave();
  syncLogButton();
}
// 已经存过的这次解读：删标签、加意象、再读一次之后，记录跟着更新；意象删光了就把这条删掉
function syncSavedEntry() {
  if (logOK && state.logId) {
    const ids = lastReading?.ids ?? [];
    const list = loadLog(store);
    saveLog(store, ids.length ? upsertEntry(list, { id: state.logId, d: dayKey(state.wake), m: ids }) : removeEntry(list, state.logId));
    if (!ids.length) state.logId = null;
  }
  syncSave();
  syncLogButton();
}
function dayLabel(key, weekday = true) {
  const d = fromDayKey(key);
  const opts = { month: 'short', day: 'numeric' };
  if (weekday) opts.weekday = 'short';
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('en-US', opts);
}
const name = (id) => motifById.get(id)?.en ?? id;
function renderLog() {
  const entries = visibleLog();
  $('#log-clear').hidden = entries.length === 0;
  if (!entries.length) {
    $('#log-body').replaceChildren(card('log-empty', LOG.emptyTitle, el('p', { class: 'hint', text: LOG.empty })));
    return;
  }
  const sum = summarize(entries, (d) => nightSky(fromDayKey(d)).phase.illumination);
  const counted = el('p', { class: 'hint', text: LOG.counted(sum.total, dayLabel(sum.since, false)) });
  const repeats = sum.repeats.length
    ? card(
        'log-repeats',
        LOG.repeatsTitle,
        counted,
        el(
          'ul',
          { class: 'repeats' },
          sum.repeats.map((r) =>
            el('li', {}, el('p', { class: 'repeat-name', text: name(r.id) }), el('p', { class: 'hint', text: `${LOG.repeat(r.count)}. ${LOG.moon(r.brighter, r.count)}` })),
          ),
        ),
        el('p', { class: 'source', text: LOG.honest }),
      )
    : card('log-repeats', LOG.repeatsTitle, counted, el('p', { class: 'hint', text: LOG.notYet }));
  const list = card(
    'log-list-card',
    LOG.listTitle,
    el(
      'ul',
      { class: 'log-list' },
      [...entries].reverse().map((e) => {
        const sky = nightSky(fromDayKey(e.d));
        return el(
          'li',
          {},
          moonIcon(sky.phase, 32),
          el(
            'div',
            { class: 'log-text' },
            el('p', { class: 'log-date' }, el('span', { text: dayLabel(e.d) }), el('span', { class: 'log-phase', text: PHASES[sky.phase.index].name })),
            el('ul', { class: 'log-tags', 'aria-label': 'Images' }, e.m.map((id) => el('li', { text: name(id) }))),
          ),
          el('button', {
            type: 'button',
            class: 'icon-btn',
            'aria-label': LOG.remove(dayLabel(e.d)),
            text: '×',
            onclick: () => {
              if (!saveLog(store, removeEntry(loadLog(store), e.id))) return;
              if (state.logId === e.id) state.logId = null;
              syncSave();
              renderLog();
              syncLogButton();
              $('#log').focus({ preventScroll: true });
            },
          }),
        );
      }),
    ),
  );
  $('#log-body').replaceChildren(repeats, list);
}
function openLog() {
  if (current !== 'log') logFrom = current;
  renderLog();
  show('log');
}

/* ───────────── 分享卡（快拍尺寸 1080×1920，只含意象与天象，不含梦境原文） ───────────── */
function wrapText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function drawCard() {
  const { ids, sky, folk, zz } = lastReading;
  const W = 1080;
  const H = 1920;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#140f2e');
  g.addColorStop(0.55, '#3a2a6b');
  g.addColorStop(1, '#a8638f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 星星：用固定种子，同一张卡每次一样
  let seed = ids.join('').length * 9301 + 49297;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 160; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.6;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H * 0.8, rnd() * 2.4 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 月亮
  ctx.save();
  ctx.translate(W / 2, 430);
  ctx.scale(4.2, 4.2);
  ctx.shadowColor = 'rgba(255,240,210,0.6)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbeed6';
  ctx.fill(new Path2D(moonSvgPath(sky.phase)));
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6eefc';
  ctx.font = '500 46px Georgia, "Times New Roman", serif';
  ctx.fillText(`${PHASES[sky.phase.index].name} · Moon in ${sky.moon.name}`, W / 2, 760);

  ctx.font = 'italic 52px Georgia, "Times New Roman", serif';
  ctx.fillText('Last night I dreamed of', W / 2, 900);
  // 更具体的意象在场时，去掉笼统的那个（如“童年的家”在，就不再列“房子”）；感受类不上卡片
  const GENERAL = { house: ['childhood-home', 'hidden-room'], death: ['deceased'] };
  const shown = ids.filter((id) => !(GENERAL[id] ?? []).some((x) => ids.includes(x)) && motifById.get(id)?.cat !== 'feeling');
  const names = shown.slice(0, 3).map((id) => motifById.get(id)?.en ?? id);
  ctx.font = '600 64px Georgia, "Times New Roman", serif';
  wrapText(ctx, names.join(' · ') || 'something I can’t name', W - 160).forEach((l, i) => ctx.fillText(l, W / 2, 990 + i * 80));

  const quote = zz ? zz.highlight ?? truncate(zz.gloss, 210) : folk ? folk.gloss : null;
  if (quote) {
    ctx.font = 'italic 40px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(246,238,252,0.92)';
    const lines = wrapText(ctx, `“${quote}”`, W - 200).slice(0, 7);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 1260 + i * 56));
    ctx.font = '32px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(246,238,252,0.7)';
    ctx.fillText(zz ? '— Zhuangzi' : '— The Duke of Zhou’s Book of Dreams', W / 2, 1290 + lines.length * 56);
  }
  ctx.font = '600 38px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#fbeed6';
  ctx.fillText(`☾ ${SITE.name}`, W / 2, H - 150);
  ctx.font = '30px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(246,238,252,0.75)';
  ctx.fillText(location.host + location.pathname.replace(/\/$/, ''), W / 2, H - 100);
  return c;
}
async function openShare() {
  const veil = interlude(INTERLUDE.share, lastReading.sky.phase, 900);
  try {
    await prepareShare();
    await veil;
    show('share');
  } finally {
    liftVeil();
  }
}
async function prepareShare() {
  const canvas = drawCard();
  $('#card-img').src = canvas.toDataURL('image/png');
  const shareBtn = $('#share-btn');
  shareBtn.hidden = true;
  if (navigator.canShare) {
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const file = new File([blob], 'my-dream.png', { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      shareBtn.hidden = false;
      shareBtn.onclick = () => navigator.share({ files: [file] }).catch(() => {});
    }
  }
}

/* ───────────── 启动 ───────────── */
export function start() {
  // 梦境记录：这个浏览器让存才显示“Save to my dream log”
  try {
    store = window.localStorage;
  } catch {}
  logOK = storageWorks(store);
  syncLogButton();
  syncSave();
  $('#save-log').addEventListener('click', () => (state.logId ? openLog() : saveReading()));
  $('#open-log').addEventListener('click', openLog);
  $('#log-back').addEventListener('click', () => show(logFrom));
  $('#log-clear').addEventListener('click', () => {
    if (!window.confirm(LOG.confirmClear)) return;
    saveLog(store, []);
    state.logId = null;
    syncSave();
    renderLog();
    syncLogButton();
  });

  // 品牌标记换成今晚真实的月相
  $('.brand-moon')?.replaceChildren(moonIcon(nightSky(new Date()).phase, 20));

  // datalist：可以手动添加的意象
  $('#motif-list').replaceChildren(...app.motifs.map((m) => el('option', { value: m.en })));

  // 页面空闲时预取 DreamBank 资料包
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 1200)))(() => loadPack());

  // AI 解读：打开了才问 worker 这个访客能不能用（不带任何内容）
  if (AI_URL) {
    probeAI();
    $('#ai-ok').addEventListener('change', () => {
      try {
        if ($('#ai-ok').checked) localStorage.setItem(AI_PREF, '1');
        else localStorage.removeItem(AI_PREF);
      } catch {}
      syncPrivacy();
    });
  }

  for (const r of document.querySelectorAll('input[name="when"]')) {
    r.addEventListener('change', () => {
      const pickDate = document.querySelector('input[name="when"]:checked').value === 'pick';
      $('.date-pick').hidden = !pickDate;
      if (pickDate && !$('#wake-date').value) $('#wake-date').valueAsDate = new Date(Date.now() - 86400000);
    });
  }
  for (const b of document.querySelectorAll('.sign')) {
    b.addEventListener('click', () => {
      const i = Number(b.dataset.sign);
      state.sign = state.sign === i ? null : i;
      for (const x of document.querySelectorAll('.sign')) x.setAttribute('aria-pressed', String(Number(x.dataset.sign) === state.sign));
    });
  }
  $('#dream-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.text = $('#dream').value.trim();
    if (!state.text) {
      $('#dream').focus();
      $('#dream').setAttribute('aria-invalid', 'true');
      return;
    }
    $('#dream').removeAttribute('aria-invalid');
    Object.assign(state, { detail: '', removed: new Set(), added: [], feelings: new Set(), cycle: {}, ai: null, logId: null });
    $('#detail').value = '';
    for (const f of document.querySelectorAll('.feel')) f.setAttribute('aria-pressed', 'false');
    const veil = interlude(aiChecked() ? INTERLUDE.readingAI : INTERLUDE.reading, nightSky(wakeDate()).phase);
    try {
      await readWithAI();
      await render();
      await veil;
      show('reading');
    } finally {
      liftVeil();
    }
  });
  for (const b of document.querySelectorAll('.feel')) {
    b.addEventListener('click', () => {
      const id = b.dataset.feel;
      if (state.feelings.has(id)) state.feelings.delete(id);
      else state.feelings.add(id);
      b.setAttribute('aria-pressed', String(state.feelings.has(id)));
    });
  }
  const addMotif = () => {
    const v = $('#add-motif').value.trim().toLowerCase();
    if (!v) return;
    const m = app.motifs.find((x) => x.en.toLowerCase() === v) ?? findMotifs(v, compiled)[0] ?? null;
    const id = m?.id;
    if (id && motifById.has(id)) {
      state.removed.delete(id);
      if (!state.added.includes(id)) state.added.push(id);
      $('#add-motif').value = '';
      state.cycle = {};
      render();
    } else {
      $('#add-motif').setAttribute('aria-invalid', 'true');
    }
  };
  $('#add-btn').addEventListener('click', addMotif);
  $('#add-motif').addEventListener('keydown', (e) => {
    $('#add-motif').removeAttribute('aria-invalid');
    if (e.key === 'Enter') {
      e.preventDefault();
      addMotif();
    }
  });
  $('#again').addEventListener('click', async () => {
    state.detail = $('#detail').value.trim();
    state.cycle = {};
    const veil = interlude(INTERLUDE.again, nightSky(wakeDate()).phase, 900);
    try {
      await readWithAI();
      await render();
      await veil;
      show('reading');
    } finally {
      liftVeil();
    }
  });
  $('#make-card').addEventListener('click', openShare);
  $('#back').addEventListener('click', () => show('reading'));
  $('#start-over').addEventListener('click', () => {
    $('#dream').value = '';
    $('#detail').value = '';
    Object.assign(state, { text: '', detail: '', removed: new Set(), added: [], feelings: new Set(), cycle: {}, ai: null, logId: null });
    show('write');
    $('#dream').focus();
  });
  // 从后退缓存返回时清空文字：梦只留在这一次的页面里
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      $('#dream').value = '';
      $('#detail').value = '';
      state.ai = null;
      state.logId = null;
      show('write');
    }
  });
}
