/**
 * 做梦那晚的天象：月亮所在星座、月相、太阳所在星座。全部在浏览器里计算，不发网络请求。
 *
 * 算法：Jean Meeus《Astronomical Algorithms》（第 2 版）
 *   太阳：第 25 章低精度公式（误差约 0.01°）
 *   月亮：第 47 章平黄经加 Table 47.A 中最大的 27 个周期项及 A1、A2 修正（误差约 0.1°）
 * 星座用回归黄道（西方占星通用的划分），每 30° 一个星座。
 * 精度由 scripts/test-sky.mjs 对照 astronomy-engine 检查。
 */

const RAD = Math.PI / 180;
const norm = (deg) => ((deg % 360) + 360) % 360;

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];
export const SIGN_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];

/** 儒略日（UT；ΔT 约一分钟，对星座和月相可以忽略） */
export function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

export function sunLongitude(jd) {
  const T = (jd - 2451545.0) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * RAD;
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * M) +
    0.000289 * Math.sin(3 * M);
  const omega = (125.04 - 1934.136 * T) * RAD;
  return norm(L0 + C - 0.00569 - 0.00478 * Math.sin(omega));
}

// Table 47.A：D, M, M', F 的系数与正弦项振幅（单位 1e-6 度）。含 M 的项要乘 E^|M|。
const MOON_TERMS = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618],
  [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066],
  [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980],
  [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888],
  [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665],
];

export function moonLongitude(jd) {
  const T = (jd - 2451545.0) / 36525;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  let sum = 0;
  for (const [d, m, mp, f, a] of MOON_TERMS) {
    const arg = (d * D + m * M + mp * Mp + f * F) * RAD;
    sum += a * Math.sin(arg) * (m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E);
  }
  const A1 = (119.75 + 131.849 * T) * RAD;
  const A2 = (53.09 + 479264.29 * T) * RAD;
  sum += 3958 * Math.sin(A1) + 1962 * Math.sin((Lp - F) * RAD) + 318 * Math.sin(A2);
  return norm(Lp + sum / 1e6);
}

const PHASES = [
  'New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous',
  'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent',
];

/** 由黄经算星座；距离星座边界不到 margin 度时，标出相邻星座 */
export function signOf(longitude, margin = 0) {
  const i = Math.floor(norm(longitude) / 30);
  const within = norm(longitude) - i * 30;
  let cusp = null;
  if (margin && within < margin) cusp = (i + 11) % 12;
  else if (margin && 30 - within < margin) cusp = (i + 1) % 12;
  return { index: i, name: SIGNS[i], glyph: SIGN_GLYPHS[i], cusp: cusp === null ? null : SIGNS[cusp] };
}

/**
 * 某一夜的天象。wakeDate 是醒来那天（本地日期），取当天本地凌晨 3 点作为“做梦时”。
 * 月亮每小时走约 0.55°，一夜之间可能跨星座，所以距边界 3° 以内时给出 cusp。
 */
export function nightSky(wakeDate) {
  const t = new Date(wakeDate.getFullYear(), wakeDate.getMonth(), wakeDate.getDate(), 3, 0, 0);
  const jd = julianDay(t);
  const moon = moonLongitude(jd);
  const sun = sunLongitude(jd);
  const elong = norm(moon - sun);
  return {
    at: t,
    moon: { longitude: moon, ...signOf(moon, 3) },
    sun: { longitude: sun, ...signOf(sun) },
    phase: {
      index: Math.floor(norm(elong + 22.5) / 45) % 8,
      name: PHASES[Math.floor(norm(elong + 22.5) / 45) % 8],
      illumination: (1 - Math.cos(elong * RAD)) / 2,
      waxing: elong < 180,
      elongation: elong,
    },
  };
}

/** 太阳星座的日期区间（每年会差一天左右，选星座时以访客自己说的为准） */
export const SIGN_DATES = [
  'Mar 21 – Apr 19', 'Apr 20 – May 20', 'May 21 – Jun 20', 'Jun 21 – Jul 22',
  'Jul 23 – Aug 22', 'Aug 23 – Sep 22', 'Sep 23 – Oct 22', 'Oct 23 – Nov 21',
  'Nov 22 – Dec 21', 'Dec 22 – Jan 19', 'Jan 20 – Feb 18', 'Feb 19 – Mar 20',
];
