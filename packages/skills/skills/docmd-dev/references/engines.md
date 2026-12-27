---
title: Engines Architecture (js, rust, python)
description: Pluggable build engine architecture and configuration for JS, Rust N-API (with 5 per-platform optionalDependencies and decoupled binary-publish.yml release flow), and Python 3 stdio engines.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Engines Architecture (`js`, `rust`, `python`)

Full docs:
- Engines Overview: https://docs.docmd.io/development/engines/overview
- JavaScript Engine: https://docs.docmd.io/development/engines/js
- Rust Engine: https://docs.docmd.io/development/engines/rust
- Python Engine: https://docs.docmd.io/development/engines/python

## 1. Available Engines {#available-engines}

docmd decouples build orchestration from heavy I/O and vector computation through three pluggable engines under `packages/engines/`:

| Engine | ID | Package | Default | Target Use Case | Key Strength |
|:--|:--|:--|:--|:--|:--|
| **JavaScript** | `"js"` | `@docmd/engine-js` | **Yes** | Standard sites (<1,000 files), local `dev`, universal CI portability | Zero-config, zero cross-process serialisation tax, runs everywhere Node.js >=20 runs |
| **Rust** | `"rust"` | `@docmd/engine-rust` (+ 5 per-platform `optionalDependencies`) | No | Large repos (1,000+ files), cold CI/CD builds, deep Git logs | Tokio multi-threaded file discovery/reads and `git:log` harvesting (~1.24x faster Git, ~25% cold build speedup) |
| **Python** | `"python"` | `@docmd/engine-python` | No | Large repos, semantic vector search (`docmd-search`), zero-binary cross-platform acceleration | Persistent Python 3.8+ `ThreadPoolExecutor` stdio worker; native `search:chunk`, `search:chunkBatch`, Float32->Int8 `search:quantize`, and `search:cosine` |

## 2. Configuration & Loud Fallback {#configuration}

Configure in `docmd.config.json`:

```json "docmd.config.json"
{
  "engine": "js"
}
```

Valid values are `"js"`, `"rust"`, and `"python"`. Or override via environment variable:

```bash
DOCMD_ENGINE=rust npx @docmd/core build
DOCMD_ENGINE=python npx @docmd/core build
```

**Auto-install and loud fallback contract:**
- When `"engine": "rust"` or `"engine": "python"` is configured, docmd's pre-flight dependency manager (`preflightEnsureRuntimeDeps` in `@docmd/runtime`) or `loadEngine()` auto-installs `@docmd/engine-rust` or `@docmd/engine-python` if missing.
- If no matching native platform binary is available (Rust) or Python 3.8+ is not on `PATH` (Python), `loadEngine()` **emits a visible warning** explaining the reason and falls back to `"js"` so the build still succeeds deterministically. Never fail silently without a warning.

## 3. Architectural Trade-Offs: The Double-Serialisation Tax {#double-serialisation-tax}

Both external engines cross a process or FFI boundary:

- **Rust Engine (`@docmd/engine-rust`)**:
  `JS Worker -> JSON.stringify() -> N-API Boundary -> Serde Deserialise -> [Rust Tokio Task] -> Serde Serialise -> N-API -> JSON.parse()`
  - **Wins on**: `file:discover`, `file:readBatch`, `git:log`, cold-start disk I/O.
  - **Loses on**: CPU-bound full-text `search:index` over large document arrays where N-API JSON serialisation costs more than V8 JIT string handling.

- **Python Engine (`@docmd/engine-python`)**:
  `JS Worker -> JSON.stringify() -> stdio Pipe -> Python Worker (runner.py) -> [Python Task] -> Serialise -> stdio Pipe -> JSON.parse()`
  - **Wins on**: `file:discover`, `file:readBatch`, `git:log` (~1.20x faster), and batch semantic vector tasks (`search:chunk`, `search:chunkBatch`, `search:quantize`, `search:cosine`).
  - **Loses on**: Single tiny file reads (`file:read`) or iterative micro-tasks where IPC round-trip latency exceeds V8 in-memory execution.

## 4. Rust Per-Platform `optionalDependencies` & Decoupled `binary-publish.yml` {#rust-platform-packages}

`@docmd/engine-rust` declares 5 platform-specific packages in `optionalDependencies` so npm/pnpm installs only the native `.node` addon matching the host OS and CPU architecture:

| Platform Package | Rust Target Triple | Binary Filename | Host Platform |
|:--|:--|:--|:--|
| `@docmd/engine-rust-darwin-arm64` | `aarch64-apple-darwin` | `docmd-engine-darwin-arm64.node` | macOS Apple Silicon |
| `@docmd/engine-rust-darwin-x64` | `x86_64-apple-darwin` | `docmd-engine-darwin-x64.node` | macOS Intel |
| `@docmd/engine-rust-linux-x64` | `x86_64-unknown-linux-gnu` | `docmd-engine-linux-x64.node` | Linux x64 (glibc) |
| `@docmd/engine-rust-linux-arm64` | `aarch64-unknown-linux-gnu` | `docmd-engine-linux-arm64.node` | Linux ARM64 (glibc) |
| `@docmd/engine-rust-win32-x64` | `x86_64-pc-windows-msvc` | `docmd-engine-win32-x64.node` | Windows x64 (MSVC) |

Native Cargo sources live under `packages/engines/rust-binaries/native/`, and each platform stub lives under `packages/engines/rust-<platform>/`.

### Decoupled Native Release Pipeline (`.github/workflows/binary-publish.yml`)

Native Rust binary compilation is decoupled from the main JS/TS npm release so slow native cross-compiles never block releasing `@docmd/*` JavaScript packages:

1. **Parallel trigger**: `binary-publish.yml` triggers automatically on GitHub `release: published` in parallel with the JS release workflow, or manually via `workflow_dispatch`.
2. **Dynamic `plan` job**: Queries `npmjs` first (`npm view <pkg>@<ver>`) and emits a matrix containing **only unpublished platform legs**, avoiding wasted CI runners on re-runs.
3. **Independent OIDC publishing (`fail-fast: false`)**: Each platform leg (`darwin-universal` building both `arm64` and `x64`, `linux-x64`, `linux-arm64`, `win32-x64`) compiles its Cargo release target, stages the `.node` binary, and publishes immediately via npm OIDC `--provenance`.
4. **Automatic Stage 2 retry**: If any Stage 1 leg fails or times out, `plan-retry` waits 90 seconds, re-checks `npmjs` so only still-missing platforms re-run, and switches the macOS universal leg between `macos-26` and `macos-15`.
5. **Zero-downtime install window**: `@docmd/engine-rust` uses a compatible minor floor range in `optionalDependencies` when published, so users resolve the latest already-published compatible binary until the new native build finishes landing.
6. **Stage 3 verification**: `verify-binaries` checks all 5 platform packages on `npmjs` with polling retries and writes a status table to `$GITHUB_STEP_SUMMARY`.

## 5. Security Allowlist & Plugin Task API (`@docmd/runtime`) {#plugin-task-api}

Plugins do not call `engine.run()` with arbitrary task names. `@docmd/runtime` enforces `ALLOWED_TASK_TYPES` and provides `createScopedEngine()` to sandbox paths to the project, output, and plugin cache roots while denying secret files (`isDeniedSecretPath`):

- **File tasks**: `file:discover`, `file:read`, `file:readBatch`, `file:write`, `file:exists`
- **Git tasks**: `git:log`, `git:status`
- **Search & Vector tasks**: `search:index`, `search:query`, `search:chunk`, `search:chunkBatch`, `search:quantize`, `search:cosine`

Use the typed convenience helpers from `@docmd/runtime`:

```typescript
import {
  resolveEngine,
  discoverFiles,
  readFilesBatch,
  getGitLog,
  buildSearchIndex,
  chunkText,
  chunkTextBatch,
  quantizeVectors,
  cosineSimilarity,
  shutdownEngines,
} from '@docmd/runtime';

// Try preferred accelerators in order; falls back to 'js'
const engine = await resolveEngine(['rust', 'python', 'js']);

// File & Git operations
const files    = await discoverFiles(engine, './docs', ['.md', '.mdx'], ['drafts/**']);
const contents = await readFilesBatch(engine, files.map(f => f.path));
const gitLogs  = await getGitLog(engine, files.map(f => f.path), 5);

// Vector operations (Python engine or JS fallback)
const chunks = await chunkText(engine, markdownSource, 'guide.md', 256, 32);
const { quantized, mins, ranges } = await quantizeVectors(engine, embeddings, 384);
const topK = await cosineSimilarity(engine, queryEmbedding, corpusEmbeddings, 10);
```

## 6. Engine Lifecycle & Resource Cleanup {#engine-lifecycle}

All engines implement optional `shutdown()` and `destroy()` hooks on the `Engine` interface:
- Core `build` and `dev` pipelines call `await shutdownEngines()` on completion to terminate persistent subprocesses (such as the Python stdio worker pool) and release native handles cleanly so Node exits without hanging.
- When writing a custom CLI script or test runner that calls `loadEngine()` or `resolveEngine()` directly, always call `await shutdownEngines()` in a `finally` block.

## 7. Registering a Custom Engine {#custom-engines}

```typescript
import type { Engine } from '@docmd/api';
import { registerEngine } from '@docmd/runtime';

const customEngine: Engine = {
  name: 'custom',
  version: '1.0.0',
  async run(task) {
    return { success: true, data: {} };
  },
  async shutdown() {
    // Clean up workers
  },
};

registerEngine('custom', async () => customEngine);
```

Built-in engine IDs (`'js'`, `'rust'`, `'python'`) must not be silently hijacked by plugins; pick a unique identifier for custom engines.

## See Also {#see-also}

- [api-dev.md#engine-loader-api](./api-dev.md#engine-loader-api): full TypeScript signatures for engine helpers.
- [plugin-development.md](./plugin-development.md): `engine` and `runWorkerTask` inside `BeforeBuildContext`, `PostBuildContext`, and `ActionContext`.
- [security-and-regression-checklist.md](./security-and-regression-checklist.md): engine fallback and subprocess security rules.
