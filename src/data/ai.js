/**
 * AI 解读开关：Google Gemini 免费版，经 worker/ 里的 Cloudflare Worker 中转。
 *
 * DEPLOYED 留空 = 关闭。关闭时页面和以前完全一样：梦境文字不发出去，生产环境的 CSP 也禁止任何联网。
 * 部署好 worker 后把它的地址填在这里（例如 https://lunarium-ai.xxx.workers.dev）。地址不是秘密，会出现在网页源码里。
 * 本地测试可以用环境变量 PUBLIC_LUNARIUM_AI_URL 临时指向别的地址。
 *
 * 打开后：
 *   - 页面先问 worker 这个访客能不能用（只看地区：欧洲经济区、英国、瑞士不能用免费版），能用才显示 AI 选项；
 *   - 访客勾选“我已满 18 岁，同意把梦发给 Google Gemini”才发送；危机词命中时一律不发；
 *   - 发出去之前去掉邮箱、网址、电话号码；
 *   - AI 只回意象 id，页面上的文字仍然全部来自有出处的资料；出任何错都安静地回到关键词解读。
 */
const DEPLOYED = 'https://lunarium-ai.rtwang0710.workers.dev';

export const AI_URL = (import.meta.env?.PUBLIC_LUNARIUM_AI_URL || DEPLOYED).replace(/\/$/, '');
