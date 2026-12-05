/**
 * 用假的 Gemini 测 worker：不联网、不需要 API key。
 * 运行：cd worker && npm test（或在仓库根目录 npm run test:worker）
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { parseIds, MAX_TEXT } from '../src/index.js';

const SITE = 'https://ruitingwang0710-png.github.io';
const ENV = { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-test', THINKING_LEVEL: 'MINIMAL', ALLOWED_ORIGINS: SITE };

let calls;
let answer; // (body, n) => Response
beforeEach(() => {
  calls = [];
  answer = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"motifs":["teeth","not-a-motif","teeth","water"]}' }] } }] });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: JSON.parse(init.body) });
    return answer(calls.at(-1).body, calls.length);
  };
});

function req(path, { method = 'POST', origin = SITE, country = 'US', body, ip = '203.0.113.5' } = {}) {
  const r = new Request(`https://lunarium-ai.example.workers.dev${path}`, {
    method,
    headers: { ...(origin ? { origin } : {}), 'content-type': 'text/plain;charset=UTF-8', 'cf-connecting-ip': ip },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body ?? { text: 'My teeth fell out on the beach.' })) : undefined,
  });
  Object.defineProperty(r, 'cf', { value: country === 'none' ? undefined : { country } });
  return r;
}
const run = async (r, env = ENV) => {
  const res = await worker.fetch(r, env);
  return { res, data: res.status === 204 ? null : await res.json() };
};

test('读到意象：只留清单里的 id，去重', async () => {
  const { res, data } = await run(req('/read'));
  assert.equal(res.status, 200);
  assert.deepEqual(data, { ok: true, motifs: ['teeth', 'water'] });
  assert.equal(res.headers.get('access-control-allow-origin'), SITE);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('发给 Gemini 的请求：key 在请求头里、不在网址里，带 JSON schema', async () => {
  await run(req('/read'));
  assert.equal(calls.length, 1);
  const { url, init, body } = calls[0];
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
  assert.ok(!url.includes('test-key'));
  assert.equal(init.headers['x-goog-api-key'], 'test-key');
  assert.equal(body.contents[0].parts[0].text, 'My teeth fell out on the beach.');
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  // id 清单不放进 schema（Gemini 嫌 enum 太长），放在系统提示里
  assert.equal(body.generationConfig.responseJsonSchema.properties.motifs.items.enum, undefined);
  assert.deepEqual(body.generationConfig.thinkingConfig, { thinkingLevel: 'MINIMAL' });
  assert.match(body.systemInstruction.parts[0].text, /teeth: Teeth/);
});

test('欧洲经济区、英国、瑞士、查不到国家、Tor：拒绝，而且不发给 Gemini', async () => {
  for (const country of ['GB', 'DE', 'FR', 'IE', 'NO', 'IS', 'LI', 'CH', 'XX', 'T1', 'GI', 'none', null]) {
    const { data } = await run(req('/read', { country }));
    assert.deepEqual(data, { ok: false, reason: 'region' }, String(country));
    const { data: probe } = await run(req('/', { method: 'GET', country }));
    assert.deepEqual(probe, { ai: false }, String(country));
  }
  assert.equal(calls.length, 0);
  for (const country of ['US', 'CA', 'AU', 'NZ']) assert.deepEqual((await run(req('/', { method: 'GET', country }))).data, { ai: true });
});

test('别的网站来的请求：拒绝', async () => {
  const { res } = await run(req('/read', { origin: 'https://evil.example' }));
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.equal((await run(req('/read', { origin: null }))).res.status, 403);
  assert.equal(calls.length, 0);
});

test('CORS 预检', async () => {
  const ok = await worker.fetch(req('/read', { method: 'OPTIONS' }), ENV);
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), SITE);
  assert.equal((await worker.fetch(req('/read', { method: 'OPTIONS', origin: 'https://evil.example' }), ENV)).status, 403);
});

test('太长、空的、不是 JSON：拒绝，不发给 Gemini', async () => {
  assert.equal((await run(req('/read', { body: { text: 'x'.repeat(MAX_TEXT + 1) } }))).res.status, 413);
  assert.equal((await run(req('/read', { body: { text: '   ' } }))).res.status, 400);
  assert.equal((await run(req('/read', { body: 'not json' }))).res.status, 400);
  assert.equal(calls.length, 0);
});

test('Gemini 额度用完、出错、拦截、超时：返回 ok:false', async () => {
  answer = () => new Response('{}', { status: 429 });
  assert.deepEqual((await run(req('/read'))).data, { ok: false, reason: 'quota' });
  answer = () => Response.json({ error: { code: 404, status: 'NOT_FOUND', message: 'models/gemini-test is not found' } }, { status: 404 });
  assert.deepEqual((await run(req('/read'))).data, { ok: false, reason: 'error', status: 404, code: 'NOT_FOUND', msg: 'models/gemini-test is not found' });
  answer = () => new Response('{}', { status: 500 });
  assert.deepEqual((await run(req('/read'))).data, { ok: false, reason: 'error', status: 500, code: null, msg: null });
  answer = () => Response.json({ promptFeedback: { blockReason: 'SAFETY' } });
  assert.deepEqual((await run(req('/read'))).data, { ok: false, reason: 'blocked' });
  answer = () => Response.json({ candidates: [{ finishReason: 'SAFETY' }] });
  assert.deepEqual((await run(req('/read'))).data, { ok: false, reason: 'blocked' });
  answer = () => {
    throw new DOMException('timeout', 'TimeoutError');
  };
  assert.deepEqual((await run(req('/read'))).data, { ok: false, reason: 'error', msg: 'TimeoutError' });
});

test('频率限制', async () => {
  const LIMIT = { limit: async ({ key }) => ({ success: key !== '198.51.100.9' }) };
  assert.equal((await run(req('/read'), { ...ENV, LIMIT })).data.ok, true);
  const { res, data } = await run(req('/read', { ip: '198.51.100.9' }), { ...ENV, LIMIT });
  assert.equal(res.status, 429);
  assert.deepEqual(data, { ok: false, reason: 'busy' });
});

test('没配 API key：ok:false，GET 也说不能用', async () => {
  const env = { ...ENV, GEMINI_API_KEY: undefined };
  assert.deepEqual((await run(req('/read'), env)).data, { ok: false, reason: 'config' });
  assert.deepEqual((await run(req('/', { method: 'GET' }), env)).data, { ai: false });
});

// 这条要放最后：模型不认 thinkingConfig 之后，这个实例就不再带它
test('模型不认 thinkingConfig（400）：自动去掉重试一次', async () => {
  // 别的 400（比如 schema 不对）不该触发去掉 thinkingConfig 的重试
  answer = () => Response.json({ error: { status: 'INVALID_ARGUMENT', message: 'bad schema' } }, { status: 400 });
  assert.deepEqual((await run(req('/read'))).data, { ok: false, reason: 'error', status: 400, code: 'INVALID_ARGUMENT', msg: 'bad schema' });
  assert.equal(calls.length, 1);
  calls = [];
  answer = (body) =>
    body.generationConfig.thinkingConfig
      ? new Response('{"error":{"message":"thinking not supported"}}', { status: 400 })
      : Response.json({ candidates: [{ content: { parts: [{ text: '{"motifs":["snake"]}' }] } }] });
  assert.deepEqual((await run(req('/read'))).data, { ok: true, motifs: ['snake'] });
  assert.equal(calls.length, 2);
  await run(req('/read'));
  assert.equal(calls.length, 3);
  assert.equal(calls[2].body.generationConfig.thinkingConfig, undefined);
});

test('parseIds：思考段落跳过、```json 包裹、数组形式都能读', () => {
  const wrap = (...parts) => ({ candidates: [{ content: { parts } }] });
  assert.deepEqual(parseIds(wrap({ text: 'hmm', thought: true }, { text: '{"motifs":["cat"]}' })), ['cat']);
  assert.deepEqual(parseIds(wrap({ text: '```json\n{"motifs":["dog","cat"]}\n```' })), ['dog', 'cat']);
  assert.deepEqual(parseIds(wrap({ text: '["fish"]' })), ['fish']);
  assert.equal(parseIds(wrap({ text: 'no idea' })), null);
  assert.equal(parseIds({}), null);
  assert.deepEqual(parseIds(wrap({ text: `{"motifs":${JSON.stringify(['sky', 'sun', 'moon', 'stars', 'clouds', 'rain', 'storm', 'snow', 'rainbow', 'mountain'])}}` })).length, 8);
});
