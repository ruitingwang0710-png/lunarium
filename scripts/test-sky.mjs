#!/usr/bin/env node
/**
 * 检查 src/lib/sky.js 的精度：随机取 1950–2060 年的 3000 个时刻，
 * 与 astronomy-engine（完整 VSOP87/ELP 模型，开发依赖，不进网站）比较
 * 太阳、月亮的视黄经，以及星座与月相的判断。
 * 用法：node scripts/test-sky.mjs
 */
import * as Astronomy from 'astronomy-engine';
import { moonLongitude, sunLongitude, julianDay, signOf } from '../src/lib/sky.js';

const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
let maxSun = 0;
let maxMoon = 0;
let signMiss = 0;
let signMissFar = 0;
let phaseMiss = 0;
const N = 3000;
for (let i = 0; i < N; i++) {
  const t = new Date(Date.UTC(1950, 0, 1) + rand() * 110 * 365.25 * 86400000);
  const jd = julianDay(t);
  const time = Astronomy.MakeTime(t);
  const sunRef = Astronomy.SunPosition(time).elon;
  // EclipticGeoMoon 直接给出“当日真黄道”上的月亮黄经，与 Meeus 的结果同一坐标系
  const moonRef = Astronomy.EclipticGeoMoon(time).lon;
  const s = sunLongitude(jd);
  const m = moonLongitude(jd);
  maxSun = Math.max(maxSun, diff(s, sunRef));
  maxMoon = Math.max(maxMoon, diff(m, moonRef));
  if (signOf(m).index !== signOf(moonRef).index) {
    signMiss++;
    // 离边界超过 0.5° 还判错，才算真正的错误
    const within = moonRef % 30;
    if (within > 0.5 && within < 29.5) signMissFar++;
  }
  const phaseRef = Math.floor((((Astronomy.MoonPhase(time) + 22.5) % 360) / 45)) % 8;
  const phase = Math.floor(((((m - s + 360) % 360) + 22.5) % 360) / 45) % 8;
  if (phase !== phaseRef) phaseMiss++;
}
console.log(`太阳黄经最大误差 ${maxSun.toFixed(4)}°；月亮黄经最大误差 ${maxMoon.toFixed(4)}°`);
console.log(`月亮星座判断不同 ${signMiss}/${N}（其中离边界超过 0.5° 的 ${signMissFar}）；月相分档不同 ${phaseMiss}/${N}`);
const ok = maxSun < 0.05 && maxMoon < 0.5 && signMissFar === 0;
console.log(ok ? '✓ 精度满足星座与月相判断' : '✗ 精度不够');
process.exit(ok ? 0 : 1);
