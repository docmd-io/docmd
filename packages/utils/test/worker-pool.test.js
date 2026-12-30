import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import url from 'node:url';
import { WorkerPool } from '../dist/worker-pool.js';
import { resolveMemoryBudgetMb, resolveWorkerHeapCapMb } from '../dist/pool-sizing.js';

const here = path.dirname(url.fileURLToPath(import.meta.url));

// Minimal worker script: echoes back any task payload after a tick.
const echoWorker = path.join(here, 'fixtures', 'echo-worker.mjs');

test('single task spawns exactly one worker (lazy scaling)', async () => {
  const pool = new WorkerPool(echoWorker, {}, 4);
  try {
    const result = await pool.runTask({ type: 'echo', value: 42 });
    assert.equal(result.value, 42);
    assert.equal(pool['workers'].length, 1, 'only 1 worker should exist after 1 task');
  } finally {
    await pool.terminateAll();
  }
});

test('spec rule: no over-spawn while queued <= live workers', async () => {
  // 2 workers busy with long-ish tasks; 1 more task queued afterwards must
  // NOT spawn a 3rd worker (queued 1 <= live 2). Echo is fast, so we rely on
  // the assertion after draining: total workers must be <= 2.
  const pool = new WorkerPool(echoWorker, {}, 4);
  try {
    // Fire two tasks first (2 live workers), then one more.
    const p1 = pool.runTask({ type: 'echo', value: 1 });
    const p2 = pool.runTask({ type: 'echo', value: 2 });
    const p3 = pool.runTask({ type: 'echo', value: 3 });
    const all = await Promise.all([p1, p2, p3]);
    assert.deepEqual(all.map((r) => r.value), [1, 2, 3]);
    assert.ok(pool['workers'].length <= 2,
      `queued 1 while 2 live: expected <= 2 workers, got ${pool['workers'].length}`);
  } finally {
    await pool.terminateAll();
  }
});

test('burst larger than poolSize spawns exactly poolSize workers', async () => {
  const pool = new WorkerPool(echoWorker, {}, 3);
  try {
    const tasks = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => pool.runTask({ type: 'echo', value: n }));
    const results = await Promise.all(tasks);
    assert.deepEqual(results.map((r) => r.value), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(pool['workers'].length, 3, 'pool must saturate at poolSize');
  } finally {
    await pool.terminateAll();
  }
});

test('worker created with resourceLimits derived from budget', async () => {
  const budget = resolveMemoryBudgetMb(() => { throw new Error('no cgroup'); }); // null in test env
  const expectedCap = resolveWorkerHeapCapMb(budget, 1);
  const pool = new WorkerPool(echoWorker, {}, 1);
  try {
    await pool.runTask({ type: 'echo', value: 1 });
    const limits = pool['workers'][0].resourceLimits;
    assert.ok(limits, 'resourceLimits must be set');
    assert.equal(limits.maxOldGenerationSizeMb, expectedCap);
    assert.ok(expectedCap >= 128 && expectedCap <= 512);
  } finally {
    await pool.terminateAll();
  }
});

test('pool size from env via real default path (DOCMD_MAX_WORKERS=2)', async () => {
  process.env.DOCMD_MAX_WORKERS = '2';
  let pool;
  try {
    pool = new WorkerPool(echoWorker); // no explicit poolSize
    await Promise.all([pool.runTask({ type: 'echo', value: 1 }), pool.runTask({ type: 'echo', value: 2 })]);
    assert.ok(pool['workers'].length <= 2);
  } finally {
    delete process.env.DOCMD_MAX_WORKERS; // also on constructor/test failure
    if (pool) await pool.terminateAll();
  }
});
