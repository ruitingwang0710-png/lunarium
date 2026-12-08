#!/usr/bin/env node
/**
 * 测试 src/lib/dream-log.js：访客手机上的梦境记录只存日期和意象 id，坏数据不会弄坏页面。
 * 用法：node --test scripts/test-log.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOG_KEY, MAX_ENTRIES, MAX_IDS, dayKey, fromDayKey, newEntryId, parseLog, upsertEntry, removeEntry,
  loadLog, saveLog, storageWorks, summarize,
} from '../src/lib/dream-log.js';

class MemoryStorage {
  map = new Map();
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}
class BrokenStorage {
  getItem() {
    throw new Error('SecurityError');
  }
  setItem() {
    throw new Error('QuotaExceededError');
  }
  removeItem() {
    throw new Error('SecurityError');
  }
}

test('dayKey and fromDayKey round-trip local dates', () => {
  assert.equal(dayKey(new Date(2026, 11, 9, 23, 30)), '2026-12-09');
  assert.equal(dayKey(fromDayKey('2026-01-05')), '2026-01-05');
  assert.equal(fromDayKey('2026-02-30'), null);
  assert.equal(fromDayKey('9 Dec'), null);
  assert.equal(fromDayKey(undefined), null);
});

test('entry ids are short lowercase strings', () => {
  const id = newEntryId();
  assert.match(id, /^[a-z0-9]{1,24}$/);
  assert.notEqual(id, newEntryId());
});

test('only the date and image ids are kept, whatever else is passed in', () => {
  const list = upsertEntry([], { id: 'a1', d: '2026-12-09', m: ['teeth', 'water'], text: 'my teeth fell out', detail: 'secret', sign: 7 });
  assert.deepEqual(list, [{ id: 'a1', d: '2026-12-09', m: ['teeth', 'water'] }]);
  assert.ok(!JSON.stringify(list).includes('teeth fell out'));
});

test('upsert replaces the same id, sorts by day and caps the list', () => {
  let list = upsertEntry([], { id: 'b', d: '2026-12-08', m: ['fire'] });
  list = upsertEntry(list, { id: 'a', d: '2026-12-01', m: ['snake'] });
  list = upsertEntry(list, { id: 'b', d: '2026-12-08', m: ['fire', 'house'] });
  assert.deepEqual(list.map((e) => e.id), ['a', 'b']);
  assert.deepEqual(list[1].m, ['fire', 'house']);

  let big = [];
  for (let i = 0; i < MAX_ENTRIES + 5; i++) {
    const d = new Date(2025, 0, 1 + i);
    big = upsertEntry(big, { id: `e${i}`, d: dayKey(d), m: ['water'] });
  }
  assert.equal(big.length, MAX_ENTRIES);
  assert.equal(big[0].id, 'e5'); // 最早的 5 条被丢掉
});

test('bad entries are dropped instead of breaking the page', () => {
  const raw = JSON.stringify([
    { id: 'ok', d: '2026-12-09', m: ['teeth', 'teeth', 'Not An Id', 3] },
    { id: 'no-images', d: '2026-12-09', m: [] },
    { id: 'bad date', d: '2026-12-09', m: ['teeth'] },
    { id: 'baddate', d: 'yesterday', m: ['teeth'] },
    { id: 'ok', d: '2026-12-10', m: ['fire'] }, // 重复 id
    null,
    'text',
    { id: 'many', d: '2026-12-07', m: Array.from({ length: 20 }, (_, i) => `m${i}`) },
  ]);
  const list = parseLog(raw);
  assert.deepEqual(list.map((e) => e.id), ['many', 'ok']);
  assert.deepEqual(list[1].m, ['teeth']);
  assert.equal(list[0].m.length, MAX_IDS);
  assert.deepEqual(parseLog('{not json'), []);
  assert.deepEqual(parseLog('{"a":1}'), []);
  assert.deepEqual(parseLog(null), []);
});

test('remove deletes one entry', () => {
  const list = [
    { id: 'a', d: '2026-12-01', m: ['snake'] },
    { id: 'b', d: '2026-12-02', m: ['fire'] },
  ];
  assert.deepEqual(removeEntry(list, 'a').map((e) => e.id), ['b']);
});

test('save and load go through one key; an empty log removes the key', () => {
  const s = new MemoryStorage();
  assert.ok(storageWorks(s));
  const list = upsertEntry([], { id: 'a', d: '2026-12-09', m: ['water'] });
  assert.ok(saveLog(s, list));
  assert.deepEqual([...s.map.keys()], [LOG_KEY]);
  assert.deepEqual(loadLog(s), list);
  assert.ok(saveLog(s, []));
  assert.equal(s.getItem(LOG_KEY), null);
});

test('a browser that refuses storage fails quietly', () => {
  const s = new BrokenStorage();
  assert.equal(storageWorks(s), false);
  assert.deepEqual(loadLog(s), []);
  assert.equal(saveLog(s, [{ id: 'a', d: '2026-12-09', m: ['water'] }]), false);
});

test('summary only counts: repeats and how many of those nights had a mostly lit moon', () => {
  const list = [
    { id: 'a', d: '2026-12-01', m: ['water', 'teeth'] },
    { id: 'b', d: '2026-12-02', m: ['water'] },
    { id: 'c', d: '2026-12-15', m: ['water', 'teeth', 'snake'] },
    { id: 'd', d: '2026-12-20', m: ['fire'] },
  ];
  const lit = { '2026-12-01': 0.9, '2026-12-02': 0.95, '2026-12-15': 0.1, '2026-12-20': 0.5 };
  const sum = summarize(list, (d) => lit[d]);
  assert.equal(sum.total, 4);
  assert.equal(sum.since, '2026-12-01');
  assert.deepEqual(sum.repeats, [
    { id: 'water', count: 3, brighter: 2 },
    { id: 'teeth', count: 2, brighter: 1 },
  ]);
  assert.deepEqual(summarize([], () => 0), { total: 0, since: null, repeats: [] });
});
