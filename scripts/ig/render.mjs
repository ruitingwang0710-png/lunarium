/**
 * 生成 Instagram 用图：头像和快拍精选封面（1080×1080）、“十二个月亮星座”轮播图（1080×1350，4:5），
 * 以及精选里的快拍（1080×1920，文案在 stories.mjs）。
 * 文字取自网站的 src/data/reading-en.js、src/lib/sky.js 和构建出的数据库 src/generated/dream-app.json，
 * 网站改了文案或数据，重新运行即可同步。数据库要先用 npm run db:build 生成。
 *
 * 用本机的 Google Chrome 无头模式截图，不需要额外安装依赖：
 *   npm run ig:render
 * 输出 JPEG 到 marketing/instagram/（没有 sips 的系统输出 PNG）。可用环境变量 CHROME 指定 Chrome 路径。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MOON_SIGNS, PHASES, MOTIF_QUESTIONS, OMEN_FRAMES, SITE } from '../../src/data/reading-en.js';
import { SIGNS, SIGN_GLYPHS } from '../../src/lib/sky.js';
import { STORIES, PHASE_SHORT, ELEMENTS } from './stories.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'marketing/instagram');
const TMP = join(ROOT, '.cache/ig');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIPS = '/usr/bin/sips';

const HANDLE = '@lunarium_dream_readings';
const C = {
  bg1: '#140f2e',
  bg2: '#2b2058',
  bg3: '#5b3a7a',
  ink: '#f6eefc',
  soft: '#cfc3e6',
  faint: '#a99cc6',
  accent: '#f4c6d7',
  gold: '#fbeed6',
  accentInk: '#2a1740',
};
const SERIF = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif";
const SANS = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
// 加 U+FE0E，让星座符号按文字显示，而不是彩色 emoji
const glyph = (i) => `${SIGN_GLYPHS[i]}︎`;

const esc = (s) => String(s).replace(/ — /g, '\u00a0— ').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** 可复现的伪随机数，让每张图的星星位置固定 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stars(w, h, seed, n = 70) {
  const r = rng(seed);
  let dots = '';
  for (let i = 0; i < n; i++) {
    const x = (r() * w).toFixed(1);
    const y = (r() * h).toFixed(1);
    const size = (0.8 + r() * 2.2).toFixed(2);
    const op = (0.25 + r() * 0.6).toFixed(2);
    dots += `<circle cx="${x}" cy="${y}" r="${size}" fill="#fff" opacity="${op}"/>`;
  }
  return `<svg class="stars" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${dots}</svg>`;
}

/** 四角闪光星 */
const sparkle = (x, y, s, fill, op = 1) =>
  `<path d="M${x},${y - s} Q${x},${y} ${x + s},${y} Q${x},${y} ${x},${y + s} Q${x},${y} ${x - s},${y} Q${x},${y} ${x},${y - s}Z" fill="${fill}" opacity="${op}"/>`;

/** 胶片颗粒：灰度噪点叠在最上层，让渐变不那么像电脑画的 */
const grain = (w, h, op) => `<svg class="layer" width="${w}" height="${h}" aria-hidden="true" style="mix-blend-mode:overlay;opacity:${op}">
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  <rect width="${w}" height="${h}" filter="url(#grain)"/>
</svg>`;

/** 细弯月：外圆减去一个几乎一样大、只往右上偏一点的圆，只剩左下一道细边，看得出一整轮圆月的轮廓 */
function thinMoon(size, id) {
  return `<svg class="moon" width="${size}" height="${size}" viewBox="0 0 200 200" aria-hidden="true">
  <defs>
    <radialGradient id="${id}-fill" cx="30%" cy="62%" r="85%"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f3d7a6"/></radialGradient>
    <mask id="${id}-cut"><rect width="200" height="200" fill="#fff"/><circle cx="106" cy="96.5" r="77" fill="#000"/></mask>
  </defs>
  <circle cx="100" cy="100" r="78" fill="url(#${id}-fill)" mask="url(#${id}-cut)"/>
</svg>`;
}

function page(w, h, seed, body, extraCss = '', starCount = 70) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}
body{position:relative;background:linear-gradient(170deg,${C.bg1} 0%,${C.bg2} 55%,${C.bg3} 100%);color:${C.ink};font-family:${SERIF};-webkit-font-smoothing:antialiased}
.stars{position:absolute;inset:0}
.moon{filter:drop-shadow(0 0 28px rgba(251,238,214,.55))}
.frame{position:absolute;inset:96px 96px 88px;display:flex;flex-direction:column}
.top{display:flex;justify-content:space-between;align-items:baseline;font:600 30px/1 ${SANS};letter-spacing:.22em;text-transform:uppercase}
.kicker{color:${C.accent}}
.count{color:${C.faint};letter-spacing:.1em}
.nw{white-space:nowrap}
h1{text-wrap:balance}
p{text-wrap:pretty}
.mid{flex:1;display:flex;flex-direction:column;justify-content:center;padding-bottom:40px}
.foot{display:flex;justify-content:space-between;align-items:baseline;margin-top:auto}
.brand{font-size:40px;color:${C.gold};letter-spacing:.02em}
.handle{font:400 26px/1 ${SANS};color:${C.faint}}
${extraCss}
</style></head><body>${stars(w, h, seed, starCount)}${body}</body></html>`;
}

const footer = `<div class="foot"><span class="brand">☾ Lunarium</span><span class="handle">${HANDLE}</span></div>`;

function coverSlide(total) {
  return page(
    1080,
    1350,
    7,
    `<div class="frame">
  <div class="top"><span class="kicker">Moon lore</span><span class="count">1 / ${total}</span></div>
  <div class="hero">${thinMoon(300, 'cover')}</div>
  <h1>The moon changes sign every <span class="nw">2–3 days.</span></h1>
  <p class="sub">Your dreams might change with it.</p>
  <p class="swipe">Swipe through all twelve →</p>
  ${footer}
</div>`,
    `.hero{margin:70px 0 40px}
h1{font-weight:500;font-size:104px;line-height:1.06;margin:0 0 36px;color:${C.ink}}
.sub{font-style:italic;font-size:54px;line-height:1.25;margin:0;color:${C.soft}}
.swipe{font:600 32px/1 ${SANS};color:${C.accent};margin:56px 0 0;letter-spacing:.02em}`,
  );
}

function signSlide(i, total) {
  const [mood, rest] = MOON_SIGNS[i].split(' — ');
  return page(
    1080,
    1350,
    100 + i,
    `<div class="frame">
  <div class="top"><span class="kicker">Moon in</span><span class="count">${i + 2} / ${total}</span></div>
  <div class="mid">
    <div class="glyph">${glyph(i)}</div>
    <h1>${esc(SIGNS[i])}</h1>
    <p class="mood">${esc(cap(mood))}.</p>
    <p class="rest">${esc(cap(rest))}.</p>
  </div>
  ${footer}
</div>`,
    `.glyph{font-family:'Apple Symbols','Segoe UI Symbol','Noto Sans Symbols 2',serif;font-size:220px;line-height:1;color:${C.gold};margin:0 0 24px;text-shadow:0 0 30px rgba(251,238,214,.45)}
h1{font-weight:500;font-size:150px;line-height:1;margin:0 0 56px;letter-spacing:-.01em}
.mood{font-style:italic;font-size:66px;line-height:1.15;margin:0 0 28px;color:${C.accent}}
.rest{font-size:52px;line-height:1.3;margin:0;color:${C.soft};max-width:860px}`,
  );
}

function endSlide(total) {
  return page(
    1080,
    1350,
    99,
    `<div class="frame">
  <div class="top"><span class="kicker">Last night</span><span class="count">${total} / ${total}</span></div>
  <h1>Which sign was the moon in when you dreamed?</h1>
  <p class="body">Lunarium works it out from the real sky, then reads your dream three ways: an old Chinese dream book, Freud, and the moon.</p>
  <p class="pill">Link in bio</p>
  <p class="small">Free. Your dream stays on your phone.<br>Astrology as tradition — for fun and reflection, not a forecast.</p>
  ${footer}
</div>`,
    `h1{font-weight:500;font-size:96px;line-height:1.08;margin:110px 0 48px}
.body{font-size:50px;line-height:1.32;margin:0 0 64px;color:${C.soft}}
.pill{align-self:flex-start;margin:0 0 56px;padding:26px 54px;border-radius:999px;background:linear-gradient(90deg,${C.accent},${C.gold});color:${C.accentInk};font:700 38px/1 ${SANS};box-shadow:0 10px 40px rgba(244,198,215,.3)}
.small{font:400 28px/1.5 ${SANS};color:${C.faint};margin:0}`,
  );
}

/** 头像：夜空渐变到粉色地平线，细弯月挂在上方，下面一团柔软的云。不放字，头像太小，字看不清 */
function avatar() {
  return page(
    1080,
    1080,
    3,
    `<svg class="layer" width="1080" height="1080" aria-hidden="true">${sparkle(260, 260, 22, C.gold)}${sparkle(830, 330, 14, '#fff', 0.85)}</svg>
<div class="moonpos">${thinMoon(430, 'av')}</div>
<div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div><div class="cloud c4"></div>
${grain(1080, 1080, 0.07)}`,
    `body{background:linear-gradient(180deg,#1a1340 0%,#43296e 50%,#c98bb6 82%,#f2c3cf 100%)}
.layer{position:absolute;inset:0}
.moonpos{position:absolute;left:325px;top:150px}
.moon{filter:drop-shadow(0 0 40px rgba(251,238,214,.6))}
.cloud{position:absolute;border-radius:50%;filter:blur(22px)}
.c1{left:120px;top:760px;width:520px;height:220px;background:#f7d3e0;opacity:.85}
.c2{left:470px;top:720px;width:520px;height:250px;background:#fbe3ea;opacity:.9}
.c3{left:260px;top:830px;width:620px;height:260px;background:#fff1f4;opacity:.95}
.c4{left:-60px;top:860px;width:420px;height:220px;background:#e9c3dc;opacity:.8}`,
    40,
  );
}

/**
 * 快拍精选封面的线条图标：画在 200×200 的画布里，中心在 (100,100)，金色描边。
 * 线条要够粗：精选在手机上只显示约 64pt 大，太细会糊掉。
 */
const ICONS = {
  // 和头像同款的细月，只是缩小
  moon: `<defs>
    <radialGradient id="hl-moon-fill" cx="30%" cy="62%" r="85%"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f3d7a6"/></radialGradient>
    <mask id="hl-moon-cut"><rect width="200" height="200" fill="#fff"/><circle cx="104" cy="97.7" r="51.3" fill="#000"/></mask>
  </defs>
  <circle cx="100" cy="100" r="52" fill="url(#hl-moon-fill)" stroke="none" mask="url(#hl-moon-cut)"/>`,
  teeth: `<path d="M68 66 C68 50 86 48 100 58 C114 48 132 50 132 66 C132 84 125 96 123 114 C121 132 117 148 110 148 C103 148 104 124 100 124 C96 124 97 148 90 148 C83 148 79 132 77 114 C75 96 68 84 68 66 Z"/>`,
  exes: `<path d="M100 142 C62 116 52 92 60 74 C69 56 91 56 100 74 C109 56 131 56 140 74 C148 92 138 116 100 142 Z"/>
  <path d="M100 74 L92 94 L106 106 L96 124 L100 142"/>`,
  water: `<path d="M58 80 q10.5 -11 21 0 t21 0 t21 0 t21 0"/>
  <path d="M58 100 q10.5 -11 21 0 t21 0 t21 0 t21 0"/>
  <path d="M58 120 q10.5 -11 21 0 t21 0 t21 0 t21 0"/>`,
  falling: `<path d="M136 58 C104 66 80 96 74 136 C106 128 130 98 136 58 Z"/>
  <path d="M66 146 L118 84"/>`,
  about: `<path d="M100 76 C88 67 72 65 56 67 L56 133 C72 131 88 133 100 142 C112 133 128 131 144 133 L144 67 C128 65 112 67 100 76 Z"/>
  <path d="M100 76 L100 142"/>`,
  private: `<rect x="70" y="94" width="60" height="50" rx="10"/>
  <path d="M82 94 V80 A18 18 0 0 1 118 80 V94"/>
  <path d="M100 112 V124"/>`,
};

/** 精选封面：和头像同一片夜空，正中一个金色线条图标。主体留在中间一半以内，裁成圆形也完整 */
function highlightCover(icon, seed) {
  return page(
    1080,
    1080,
    seed,
    `<div class="center"><svg class="icon" width="1040" height="1040" viewBox="0 0 200 200" aria-hidden="true">${ICONS[icon]}</svg></div>
${grain(1080, 1080, 0.06)}`,
    `body{background:radial-gradient(circle at 50% 42%,#3d2c73 0%,#241a52 55%,${C.bg1} 100%)}
.layer{position:absolute;inset:0}
.center{position:absolute;inset:0;display:grid;place-items:center}
.icon{fill:none;stroke:${C.gold};stroke-width:5;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 22px rgba(251,238,214,.5))}`,
    30,
  );
}

// ---------- 精选里的快拍（1080×1920） ----------

/** 网站构建出的数据库：快拍里的原文、译文和 Reddit 数字都从这里取，和网站上显示的一致 */
function loadDb() {
  const path = join(ROOT, 'src/generated/dream-app.json');
  if (!existsSync(path)) {
    console.error('src/generated/dream-app.json not found. Run `npm run db:build` first.');
    process.exit(1);
  }
  const db = JSON.parse(readFileSync(path, 'utf8'));
  const topics = JSON.parse(readFileSync(join(ROOT, 'db/taxonomy/das2025.json'), 'utf8')).topics;
  return {
    passages: new Map(db.passages.map((p) => [p.id, p])),
    motifs: new Map(db.motifs.map((m) => [m.id, m])),
    sources: db.sources,
    total: db.redditTotal,
    topics: [...topics].sort((a, b) => b.reports - a.reports),
  };
}

const num = (n) => n.toLocaleString('en');
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
// 数据库译文里的直引号换成弯引号，排出来好看些
const smart = (s) => String(s).replace(/(\w)'(\w)/g, '$1’$2').replace(/'([^']*)'/g, '‘$1’');

function passage(db, id) {
  const p = db.passages.get(id);
  if (!p) throw new Error(`stories.mjs: passage ${id} not found in the database`);
  return p;
}

function sourceLine(db, p) {
  const s = db.sources[p.source];
  return s ? `${s.label}${s.note ? ` · ${s.note}` : ''}` : p.source;
}

/** 月相小图：外圈是整轮月亮的轮廓，亮的部分用金色填满（北半球看到的样子） */
function phaseIcon(i, size) {
  const elong = i * 45;
  const k = Math.cos((elong * Math.PI) / 180);
  let lit = '';
  if (i === 4) lit = '<circle cx="50" cy="50" r="40"/>';
  else if (i !== 0) {
    const waxing = elong < 180;
    const outer = waxing ? 1 : 0; // 渐盈时右半边亮，渐亏时左半边亮
    const inner = waxing === k > 0 ? 0 : 1; // 明暗交界线往哪边鼓
    lit = `<path d="M50 10 A40 40 0 0 ${outer} 50 90 A${Math.abs(40 * k).toFixed(2)} 40 0 0 ${inner} 50 10Z"/>`;
  }
  return `<svg class="phase" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><circle class="disc" cx="50" cy="50" r="40"/>${lit ? `<g class="lit">${lit}</g>` : ''}</svg>`;
}

const STORY_CSS = `.layer{position:absolute;inset:0}
.story{position:absolute;inset:250px 96px 300px;display:flex;flex-direction:column}
.head{display:flex;align-items:center;gap:22px;font:600 30px/1 ${SANS};letter-spacing:.22em;text-transform:uppercase;color:${C.faint}}
.hicon{fill:none;stroke:${C.gold};stroke-width:5;stroke-linecap:round;stroke-linejoin:round}
.body{flex:1;display:flex;flex-direction:column;justify-content:center}
.brand{font-size:36px;color:${C.gold};opacity:.85}
.label{font:600 30px/1.2 ${SANS};letter-spacing:.18em;text-transform:uppercase;color:${C.accent};margin:0 0 48px}
h1{font-weight:500;font-size:100px;line-height:1.07;margin:0 0 44px;color:${C.ink};text-wrap:balance}
p{margin:0;text-wrap:pretty}
.big{fill:none;stroke:${C.gold};stroke-width:4;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 20px rgba(251,238,214,.5));margin:0 0 64px -6px}
.sub{font-style:italic;font-size:56px;line-height:1.28;color:${C.soft}}
.lead{font-size:50px;line-height:1.34;color:${C.soft};margin:0 0 48px}
blockquote{margin:0 0 48px;font-style:italic;font-size:68px;line-height:1.22;color:${C.ink};text-wrap:pretty}
.after{font-size:50px;line-height:1.3;color:${C.accent}}
.src{font:400 28px/1.45 ${SANS};color:${C.faint};margin-top:60px}
.omen{margin:0 0 60px}
.zh{font-family:'Songti SC','STSong','Noto Serif CJK SC',serif;font-size:66px;letter-spacing:.14em;color:${C.gold};margin:0 0 16px}
.en{font-size:52px;line-height:1.3;color:${C.ink}}
.verdict{font-style:italic;font-size:56px;line-height:1.25;color:${C.accent}}
.num{font-size:260px;line-height:1;color:${C.gold};margin:0 0 36px;font-variant-numeric:lining-nums;letter-spacing:-.02em;text-shadow:0 0 40px rgba(251,238,214,.35)}
.stxt{font-size:56px;line-height:1.28;color:${C.ink};margin:0 0 36px}
.note{font-style:italic;font-size:50px;line-height:1.3;color:${C.accent}}
.qs{list-style:none;margin:0;padding:0}
.qs li{font-size:66px;line-height:1.2;color:${C.ink};padding:0 0 56px;margin:0 0 56px;border-bottom:2px solid rgba(207,195,230,.25);text-wrap:pretty}
.qs li:last-child{border:0;margin:0;padding:0}
.list{list-style:none;margin:0;padding:0}
.list li{position:relative;padding-left:56px;font-size:52px;line-height:1.3;color:${C.soft};margin:0 0 36px}
.list li::before{content:'';position:absolute;left:4px;top:24px;width:14px;height:14px;border-radius:50%;background:${C.gold}}
.rows{display:flex;flex-direction:column;gap:60px}
.row{display:flex;align-items:center;gap:44px}
.phase{flex:none}
.phase .disc{fill:rgba(251,238,214,.07);stroke:rgba(251,238,214,.45);stroke-width:1.5}
.phase .lit{fill:${C.gold}}
.rname{font-size:52px;line-height:1.1;color:${C.gold};margin:0 0 10px}
.rline{font-size:42px;line-height:1.3;color:${C.soft}}
.glyphs{font-family:'Apple Symbols','Segoe UI Symbol','Noto Sans Symbols 2',serif;font-size:64px;line-height:1;color:${C.gold};letter-spacing:.08em;min-width:250px}
.rwords{font-style:italic}
.pill{align-self:flex-start;margin:20px 0 60px;padding:30px 60px;border-radius:999px;background:linear-gradient(90deg,${C.accent},${C.gold});color:${C.accentInk};font:700 42px/1 ${SANS};box-shadow:0 10px 40px rgba(244,198,215,.3)}`;

// 快拍里的图标只取画布中间有图的部分（各图标都在 48–152 之间），不留大片空白
const ICON_SVG = (icon, cls, size) =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="44 44 112 112" overflow="visible" aria-hidden="true">${ICONS[icon]}</svg>`;

/** 一张快拍：顶部是精选的小图标和标题，中间是这一帧的内容，底部署名。上 250、下 300 像素留给 Instagram 的头像栏和回复栏 */
function storyFrame(st, f, db, seed) {
  const label = (t) => `<p class="label">${esc(t)}</p>`;
  let inner;
  switch (f.type) {
    case 'title':
      inner = `${ICON_SVG(st.icon, 'big', 260)}<h1>${esc(f.h1)}</h1><p class="sub">${esc(f.sub)}</p>`;
      break;
    case 'omens': {
      const ps = f.ids.map((id) => passage(db, id));
      const verdict = OMEN_FRAMES[f.verdict] ?? f.verdict;
      inner = `${label('The old Chinese dream book')}
${ps.map((p) => `<div class="omen"><p class="zh">${esc(p.original)}</p><p class="en">${esc(smart(p.gloss))}</p></div>`).join('')}
<p class="verdict">${esc(verdict)}</p><p class="src">${esc(sourceLine(db, ps[0]))}</p>`;
      break;
    }
    case 'quote': {
      const p = passage(db, f.id);
      const hay = [p.original, p.gloss, p.highlight].filter(Boolean).join('\n');
      if (!hay.includes(f.excerpt)) throw new Error(`stories.mjs: excerpt not found in ${f.id}: ${f.excerpt}`);
      let q = f.excerpt;
      if (/^[a-z]/.test(q)) q = '…' + q;
      if (!q.startsWith('“')) q = `“${q}”`;
      inner = `${label(f.label)}${f.lead ? `<p class="lead">${esc(f.lead)}</p>` : ''}<blockquote>${esc(q)}</blockquote>
${f.after ? `<p class="after">${esc(f.after)}</p>` : ''}<p class="src">${esc(sourceLine(db, p))}</p>`;
      break;
    }
    case 'text': {
      const body = Array.isArray(f.body)
        ? `<ul class="list">${f.body.map((b) => `<li>${esc(fill(b, { total: num(db.total) }))}</li>`).join('')}</ul>`
        : `<p class="lead">${esc(fill(f.body, { total: num(db.total) }))}</p>`;
      inner = `${label(f.label)}<h1>${esc(f.h1)}</h1>${body}`;
      break;
    }
    case 'stat': {
      const m = db.motifs.get(f.motif);
      if (!m?.reddit) throw new Error(`stories.mjs: motif ${f.motif} has no Reddit count`);
      const n = m.reddit.reports;
      const rank = db.topics.findIndex((t) => t.reports === n && t.words.slice(0, 4).join() === m.reddit.words.join()) + 1;
      const vars = { oneIn: `1 in ${Math.round(db.total / n)}`, rank: ordinal(rank), topics: db.topics.length };
      inner = `${label('Reddit’s r/Dreams')}<p class="num">${num(n)}</p>
<p class="stxt">of ${num(db.total)} dreams shared on Reddit’s r/Dreams ${esc(f.what)}</p>
${f.note ? `<p class="note">${esc(fill(f.note, vars))}</p>` : ''}
<p class="src">Das et al. (2025), EPJ Data Science. Counts only; no posts are shown.</p>`;
      break;
    }
    case 'ask':
      inner = `${label('Ask yourself')}<ul class="qs">${MOTIF_QUESTIONS[f.motif].map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`;
      break;
    case 'phases':
      inner = `${label(f.label)}<div class="rows">${PHASES.slice(f.from, f.to)
        .map((ph, k) => {
          const i = f.from + k;
          return `<div class="row">${phaseIcon(i, 130)}<div><p class="rname">${esc(ph.name)}</p><p class="rline">${esc(PHASE_SHORT[i])}</p></div></div>`;
        })
        .join('')}</div>`;
      break;
    case 'signs':
      inner = `${label(f.label)}<h1 style="font-size:84px">${esc(f.h1)}</h1><div class="rows" style="gap:48px">${ELEMENTS.map(
        (e) =>
          `<div class="row"><span class="glyphs">${e.signs.map(glyph).join(' ')}</span><div><p class="rname">${e.name}</p><p class="rline rwords">${esc(e.words)}</p></div></div>`,
      ).join('')}</div>`;
      break;
    case 'end':
      inner = `<h1>${esc(f.h1)}</h1><p class="lead">${esc(f.body)}</p><p class="pill">Link in bio</p><p class="src">${esc(SITE.disclaimer)}</p>`;
      break;
    default:
      throw new Error(`stories.mjs: unknown frame type ${f.type}`);
  }
  return page(
    1080,
    1920,
    seed,
    `<div class="story">
  <div class="head">${ICON_SVG(st.icon, 'hicon', 64)}<span>${esc(st.title)}</span></div>
  <div class="body">${inner}</div>
  <div class="brand">☾ Lunarium</div>
</div>${grain(1080, 1920, 0.05)}`,
    STORY_CSS,
    90,
  );
}

/** Chrome 截出 PNG（放在 .cache），再用 macOS 自带的 sips 转成 JPEG：Instagram 本来就会转 JPEG，文件也小得多 */
function render(name, html, w, h) {
  const base = name.replace(/\//g, '_');
  const htmlPath = join(TMP, base + '.html');
  const pngPath = join(TMP, base + '.png');
  writeFileSync(htmlPath, html);
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--force-device-scale-factor=1',
      // 等所有图层画完再截图，否则颗粒滤镜这类重图层可能留下没画的白块
      '--run-all-compositor-stages-before-draw',
      `--user-data-dir=${join(TMP, 'chrome-profile')}`,
      `--window-size=${w},${h}`,
      '--virtual-time-budget=1500',
      `--screenshot=${pngPath}`,
      pathToFileURL(htmlPath).href,
    ],
    { stdio: 'ignore' },
  );
  if (!existsSync(pngPath)) throw new Error(`Chrome did not write ${pngPath}`);
  let outPath = join(OUT, name + '.jpg');
  if (existsSync(SIPS)) {
    execFileSync(SIPS, ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', pngPath, '--out', outPath], { stdio: 'ignore' });
  } else {
    outPath = join(OUT, name + '.png');
    copyFileSync(pngPath, outPath);
  }
  console.log('wrote', outPath.replace(ROOT + '/', ''));
}

if (!existsSync(CHROME)) {
  console.error(`Chrome not found at ${CHROME}. Set CHROME=/path/to/chrome.`);
  process.exit(1);
}
rmSync(join(OUT, 'moon-signs'), { recursive: true, force: true });
rmSync(join(OUT, 'highlights'), { recursive: true, force: true });
rmSync(join(OUT, 'stories'), { recursive: true, force: true });
rmSync(join(OUT, 'avatar.png'), { force: true });
mkdirSync(join(OUT, 'moon-signs'), { recursive: true });
mkdirSync(join(OUT, 'highlights'), { recursive: true });
mkdirSync(TMP, { recursive: true });

const total = SIGNS.length + 2;
render('avatar', avatar(), 1080, 1080);
render('moon-signs/01-cover', coverSlide(total), 1080, 1350);
SIGNS.forEach((s, i) => {
  render(`moon-signs/${String(i + 2).padStart(2, '0')}-${s.toLowerCase()}`, signSlide(i, total), 1080, 1350);
});
render(`moon-signs/${total}-end`, endSlide(total), 1080, 1350);
const db = loadDb();
STORIES.forEach((st, i) => {
  const dir = `${String(i + 1).padStart(2, '0')}-${st.icon}`;
  render(`highlights/${dir}`, highlightCover(st.icon, 200 + i), 1080, 1080);
  mkdirSync(join(OUT, 'stories', dir), { recursive: true });
  st.frames.forEach((f, j) => {
    render(`stories/${dir}/${String(j + 1).padStart(2, '0')}`, storyFrame(st, f, db, 300 + i * 10 + j), 1080, 1920);
  });
});
