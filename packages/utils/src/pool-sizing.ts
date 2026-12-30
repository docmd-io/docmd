/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/utils (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

/**
 * Container-aware sizing for the build worker pool.
 *
 * `os.cpus()` reports host cores and ignores container CPU quotas, so a
 * 64-core CI runner inside a `--cpus=2 --memory=2g` container would size
 * the pool for 63 workers and OOM the cgroup. These helpers resolve the
 * *effective* budget instead:
 *
 *   1. `DOCMD_MAX_WORKERS` env override (explicit escape hatch)
 *   2. cgroup v2 unified hierarchy (`/sys/fs/cgroup/cpu.max`)
 *   3. cgroup v1 (`cpu.cfs_quota_us` / `cpu.cfs_period_us`)
 *   4. `os.availableParallelism() - 1` (bare-metal fallback)
 *
 * All reads are best-effort: any failure falls through to the next step.
 */

import * as os from 'node:os';
import fsSync from 'node:fs';

/** Default cgroup file reader (repo convention: static import, not require). */
const readFileSyncDefault: ReadFileFn = (p) => fsSync.readFileSync(p, 'utf8');

export interface PoolSizingEnv {
  DOCMD_MAX_WORKERS?: string;
}

export type ReadFileFn = (path: string) => string;

export const CGROUP_V2_CPU_MAX = '/sys/fs/cgroup/cpu.max';
export const CGROUP_V1_CPU_QUOTA = '/sys/fs/cgroup/cpu/cpu.cfs_quota_us';
export const CGROUP_V1_CPU_PERIOD = '/sys/fs/cgroup/cpu/cpu.cfs_period_us';
export const CGROUP_V2_MEMORY_MAX = '/sys/fs/cgroup/memory.max';
export const CGROUP_V1_MEMORY_LIMIT = '/sys/fs/cgroup/memory/memory.limit_in_bytes';

export const POOL_SIZE_MIN = 1;
export const POOL_SIZE_MAX = 64;

export const WORKER_HEAP_MIN_MB = 256;
export const WORKER_HEAP_MAX_MB = 512;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/**
 * Parse a cgroup v2 `cpu.max` line ("$MAX $PERIOD", MAX may be "max").
 * Returns the CPU count or null when unlimited/unparseable.
 */
export function parseCgroupV2CpuMax(line: string): number | null {
  const parts = line.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] === 'max') return null;
  const quota = Number(parts[0]);
  const period = Number(parts[1]);
  if (!Number.isFinite(quota) || !Number.isFinite(period) || quota <= 0 || period <= 0) {
    return null;
  }
  const cpus = quota / period;
  return Number.isFinite(cpus) && cpus > 0 ? cpus : null;
}

/**
 * Parse cgroup v1 quota/period files. Returns the CPU count or null.
 */
export function parseCgroupV1CpuQuota(quotaContent: string, periodContent: string): number | null {
  const quota = Number(quotaContent.trim());
  const period = Number(periodContent.trim());
  if (!Number.isFinite(quota) || !Number.isFinite(period)) return null;
  if (quota <= 0 || period <= 0) return null; // -1 quota = unlimited
  const cpus = quota / period;
  return Number.isFinite(cpus) && cpus > 0 ? cpus : null;
}

/**
 * Effective CPU budget for the current process, in priority order:
 * env override → cgroup v2 → cgroup v1 → host parallelism.
 */
export function resolveDefaultPoolSize(
  env: PoolSizingEnv = process.env,
  readFile: ReadFileFn = readFileSyncDefault,
  availableParallelism: () => number = () => os.availableParallelism(),
): number {
  // 1. Explicit override wins.
  const overrideRaw = env.DOCMD_MAX_WORKERS;
  if (overrideRaw) {
    const override = Number(overrideRaw);
    if (Number.isInteger(override) && override > 0) {
      return clamp(override, POOL_SIZE_MIN, POOL_SIZE_MAX);
    }
  }

  // 2. cgroup v2 (unified hierarchy).
  try {
    const cpus = parseCgroupV2CpuMax(readFile(CGROUP_V2_CPU_MAX));
    if (cpus !== null) return clamp(Math.floor(cpus), POOL_SIZE_MIN, POOL_SIZE_MAX);
  } catch { /* no cgroup v2 — fall through */ }

  // 3. cgroup v1 (legacy).
  try {
    const cpus = parseCgroupV1CpuQuota(readFile(CGROUP_V1_CPU_QUOTA), readFile(CGROUP_V1_CPU_PERIOD));
    if (cpus !== null) return clamp(Math.floor(cpus), POOL_SIZE_MIN, POOL_SIZE_MAX);
  } catch { /* no cgroup v1 — fall through */ }

  // 4. Host fallback (bare-metal behaviour unchanged).
  return clamp(availableParallelism() - 1, POOL_SIZE_MIN, POOL_SIZE_MAX);
}

/**
 * Parse a cgroup memory limit file ("max" or "number of bytes").
 * Returns megabytes, or null when unlimited/unparseable.
 */
export function parseCgroupMemoryLimit(content: string): number | null {
  const raw = content.trim();
  if (!raw || raw === 'max') return null;
  const bytes = Number(raw);
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  // Kernel may report absurd near-SYSMAX values for "unlimited" on v1.
  if (bytes > Number.MAX_SAFE_INTEGER / 2) return null;
  const mb = Math.floor(bytes / (1024 * 1024));
  return mb > 0 ? mb : null;
}

/**
 * Container memory budget in megabytes, or null when not detectable.
 */
export function resolveMemoryBudgetMb(readFile: ReadFileFn = readFileSyncDefault): number | null {
  try {
    const mb = parseCgroupMemoryLimit(readFile(CGROUP_V2_MEMORY_MAX));
    if (mb !== null) return mb;
  } catch { /* fall through */ }
  try {
    const mb = parseCgroupMemoryLimit(readFile(CGROUP_V1_MEMORY_LIMIT));
    if (mb !== null) return mb;
  } catch { /* fall through */ }
  return null;
}

/**
 * Per-worker old-generation heap cap, clamped to [128, 512] MB.
 * Derives from the container memory budget divided by the pool size so the
 * combined worker heap cannot exceed the cgroup limit.
 */
export function resolveWorkerHeapCapMb(memoryBudgetMb: number | null, poolSize: number): number {
  if (!memoryBudgetMb || poolSize <= 0) return WORKER_HEAP_MAX_MB;
  return clamp(Math.floor(memoryBudgetMb / poolSize), WORKER_HEAP_MIN_MB, WORKER_HEAP_MAX_MB);
}
