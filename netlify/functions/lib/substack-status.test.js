import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pollAndRecord } from '../poll-substack.js';
import { getPollStatus } from '../get-substack-posts.js';

const now = () => Date.parse('2026-12-21T12:00:00.000Z');
function memory() {
  const data = new Map();
  return {
    data,
    getJSONFn: async (s, k, fallback = null) => data.get(`${s}/${k}`) ?? fallback,
    setJSONFn: async (s, k, v) => { data.set(`${s}/${k}`, v); },
  };
}

test('a successful poll is recorded and readable', async () => {
  const mem = memory();
  await pollAndRecord({ runFn: async () => ({ bodyFailures: 0 }), setJSONFn: mem.setJSONFn, now });
  assert.deepEqual(await getPollStatus(mem), { lastSuccessAt: '2026-12-21T12:00:00.000Z' });
});

test('a failed poll is not recorded', async () => {
  const mem = memory();
  await assert.rejects(pollAndRecord({ runFn: async () => { throw new Error('403'); }, setJSONFn: mem.setJSONFn, now }), /403/);
  assert.equal(mem.data.size, 0);
});

test('a poll that could not store article text is not recorded as healthy', async () => {
  const mem = memory();
  await pollAndRecord({ runFn: async () => ({ bodyFailures: 1 }), setJSONFn: mem.setJSONFn, now });
  assert.equal(mem.data.size, 0);
});

test('a status write failure does not fail the poll', async () => {
  const orig = console.error;
  console.error = () => {};
  try {
    const result = await pollAndRecord({ runFn: async () => ({ bodyFailures: 0 }), setJSONFn: async () => { throw new Error('blobs'); }, now });
    assert.equal(result.bodyFailures, 0);
  } finally {
    console.error = orig;
  }
});

test('status with no poll yet is null', async () => {
  assert.deepEqual(await getPollStatus(memory()), { lastSuccessAt: null });
});
