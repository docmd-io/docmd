import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCgroupV2CpuMax,
  parseCgroupV1CpuQuota,
  parseCgroupMemoryLimit,
  resolveDefaultPoolSize,
  resolveMemoryBudgetMb,
  resolveWorkerHeapCapMb,
  CGROUP_V2_CPU_MAX,
  CGROUP_V1_CPU_QUOTA,
  CGROUP_V1_CPU_PERIOD,
  CGROUP_V2_MEMORY_MAX,
} from '../dist/pool-sizing.js';

// ─── parseCgroupV2CpuMax ─────────────────────────────────────────────────

test('v2 cpu.max: 2 cpu quota parses to 2', () => {
  assert.equal(parseCgroupV2CpuMax('200000 100000\n'), 2);
});

test('v2 cpu.max: fractional quota parses to floor-friendly fraction', () => {
  assert.equal(parseCgroupV2CpuMax('150000 100000\n'), 1.5);
});

test('v2 cpu.max: "max" means unlimited → null', () => {
  assert.equal(parseCgroupV2CpuMax('max 100000\n'), null);
});

test('v2 cpu.max: malformed input → null', () => {
  assert.equal(parseCgroupV2CpuMax('garbage'), null);
  assert.equal(parseCgroupV2CpuMax('0 100000'), null);
  assert.equal(parseCgroupV2CpuMax(''), null);
});

// ─── parseCgroupV1CpuQuota ───────────────────────────────────────────────

test('v1 quota/period: 2 cpus', () => {
  assert.equal(parseCgroupV1CpuQuota('200000\n', '100000\n'), 2);
});

test('v1 quota=-1 means unlimited → null', () => {
  assert.equal(parseCgroupV1CpuQuota('-1\n', '100000\n'), null);
});

test('v1 malformed → null', () => {
  assert.equal(parseCgroupV1CpuQuota('abc', '100000'), null);
  assert.equal(parseCgroupV1CpuQuota('200000', '0'), null);
});

// ─── resolveDefaultPoolSize ──────────────────────────────────────────────

const fakeFs = (files) => (p) => {
  if (p in files) return files[p];
  throw new Error('ENOENT');
};

test('env override DOCMD_MAX_WORKERS wins over cgroup', () => {
  const size = resolveDefaultPoolSize(
    { DOCMD_MAX_WORKERS: '1' },
    fakeFs({ [CGROUP_V2_CPU_MAX]: '800000 100000\n' }),
    () => 64,
  );
  assert.equal(size, 1);
});

test('env override clamps to 64 max', () => {
  const size = resolveDefaultPoolSize({ DOCMD_MAX_WORKERS: '500' }, fakeFs({}), () => 64);
  assert.equal(size, 64);
});

test('env override ignores non-integer garbage → falls to cgroup', () => {
  const size = resolveDefaultPoolSize(
    { DOCMD_MAX_WORKERS: 'abc' },
    fakeFs({ [CGROUP_V2_CPU_MAX]: '200000 100000\n' }),
    () => 64,
  );
  assert.equal(size, 2);
});

test('cgroup v2 quota on 64-core host → 2 workers', () => {
  const size = resolveDefaultPoolSize({}, fakeFs({ [CGROUP_V2_CPU_MAX]: '200000 100000\n' }), () => 64);
  assert.equal(size, 2);
});

test('cgroup v1 quota used when v2 missing', () => {
  const size = resolveDefaultPoolSize({}, fakeFs({
    [CGROUP_V1_CPU_QUOTA]: '400000\n',
    [CGROUP_V1_CPU_PERIOD]: '100000\n',
  }), () => 64);
  assert.equal(size, 4);
});

test('no cgroup files → host parallelism minus 1', () => {
  const size = resolveDefaultPoolSize({}, fakeFs({}), () => 10);
  assert.equal(size, 9);
});

test('host parallelism clamped to at least 1', () => {
  const size = resolveDefaultPoolSize({}, fakeFs({}), () => 1);
  assert.equal(size, 1);
});

test('v2 "max" (unlimited cpu) → host fallback', () => {
  const size = resolveDefaultPoolSize({}, fakeFs({ [CGROUP_V2_CPU_MAX]: 'max 100000\n' }), () => 8);
  assert.equal(size, 7);
});

// ─── parseCgroupMemoryLimit / resolveMemoryBudgetMb ─────────────────────

test('memory.max in bytes → megabytes', () => {
  assert.equal(parseCgroupMemoryLimit('2147483648\n'), 2048);
});

test('memory.max "max" → null', () => {
  assert.equal(parseCgroupMemoryLimit('max\n'), null);
});

test('memory.max absurd near-SYSMAX value (v1 unlimited) → null', () => {
  assert.equal(parseCgroupMemoryLimit('18446744073709551615\n'), null);
});

test('resolveMemoryBudgetMb reads v2 then falls back to null', () => {
  assert.equal(resolveMemoryBudgetMb(fakeFs({ [CGROUP_V2_MEMORY_MAX]: '1073741824\n' })), 1024);
  assert.equal(resolveMemoryBudgetMb(fakeFs({})), null);
});

// ─── resolveWorkerHeapCapMb ──────────────────────────────────────────────

test('2GB budget / 2 workers → 1024 clamped to 512 max', () => {
  assert.equal(resolveWorkerHeapCapMb(2048, 2), 512);
});

test('512MB budget / 4 workers → 256 (clamped min floor)', () => {
  assert.equal(resolveWorkerHeapCapMb(512, 4), 256);
});

test('no budget → default 512', () => {
  assert.equal(resolveWorkerHeapCapMb(null, 2), 512);
});
