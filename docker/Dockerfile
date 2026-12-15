# syntax=docker/dockerfile:1
# --------------------------------------------------------------------
# docmd : the minimalist, zero-config documentation generator.
#
# @package     @docmd/core (and ecosystem)
# @website     https://docmd.io
# @repository  https://github.com/docmd-io/docmd
# @license     MIT
# @copyright   Copyright (c) 2025-present docmd.io
#
# [docmd-source] - Please do not remove this header.
# --------------------------------------------------------------------
#
# Multi-stage Dockerfile for docmd
# Creates a minimal production image with docmd CLI pre-installed
#
# Usage:
#   Quick Start (with demo site, served in production mode):
#     docker run -p 3000:3000 docmd:latest
#
#   Initialize new project in current directory:
#     docker run -v $(pwd):/workspace docmd:latest init
#
#   Serve your docs (default command: `serve --host 0.0.0.0`):
#     docker run -v $(pwd)/my-docs:/docs -p 3000:3000 docmd:latest
#
#   Run the dev server instead (live reload, for writing docs):
#     docker run -v $(pwd)/my-docs:/docs -p 3000:3000 docmd:latest dev --host 0.0.0.0
#
#   Build static site:
#     docker run -v $(pwd)/docs:/docs -v $(pwd)/site:/site docmd:latest build
#
# --------------------------------------------------------------------

# -----------------------------------------------------------------------------
# Stage 1: Build stage - compiles TypeScript and prepares the application
# -----------------------------------------------------------------------------
# Compile and pack once on the build host to avoid running TypeScript under
# emulation. Build the Rust binary separately for each target.
FROM --platform=$BUILDPLATFORM node:20-alpine AS builder

# Install build dependencies for native modules
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    git \
    curl

# Install pnpm directly — avoids corepack version resolution issues in CI.
# Bump the pinned version here whenever the monorepo's packageManager field changes.
RUN npm install -g pnpm@10.33.2

WORKDIR /app
ENV CI=true
# onnxruntime-node (pulled in via docmd-search, used only for dev/tests) runs a
# postinstall that downloads the CUDA 12 provider from NuGet on linux/x64.
# Nothing in the image build needs it.
ENV ONNXRUNTIME_NODE_INSTALL=skip

# Fetch dependencies using only the lockfile, so this layer stays cached
# across source changes and version bumps (workspace deps are `link:` in the
# lockfile, so bumping package versions doesn't change it). `pnpm fetch` needs
# nothing else: overrides and settings are recorded in the lockfile. Copying
# package.json here would bust the cache on every release, since the root
# package.json carries the version.
COPY pnpm-lock.yaml ./
RUN pnpm fetch --frozen-lockfile

# Copy everything (excluding files via .dockerignore)
COPY . .

# pnpm uses the local store. Package postinstall scripts can still download files.
RUN pnpm install --frozen-lockfile --offline

# The dedicated Rust stage handles the Cargo build.
RUN sh tools/docker-prebuild.sh

# Build all packages
RUN pnpm -r run build

# Resolve workspace:* deps to real version numbers for standalone use
RUN node tools/resolve-ws-deps.js

# Pack all packages into tarballs (mimics npm publish)
RUN pnpm -r pack --pack-destination /tarballs

# Generate a package.json listing every external (non-@docmd) runtime dep of
# @docmd/core's transitive tree. The production stage installs from this file
# instead of a hand-rolled list in the Dockerfile, so adding a dep to any
# @docmd/* package automatically propagates to the Docker image.
RUN node tools/print-okf-runtime-deps.js --emit-pkg=/tarballs/runtime-deps.json

# -----------------------------------------------------------------------------
# Stage 2: Cross-compile the Alpine addon without running Cargo under QEMU.
# -----------------------------------------------------------------------------
FROM node:20-alpine AS runtime
FROM --platform=$BUILDPLATFORM rust:1-slim AS rust-engine
# Link against the same musl and GCC runtime libraries as the final image.
COPY --from=runtime /usr/lib/libgcc_s.so.1 /runtime/libgcc_s.so
COPY --from=runtime /lib/ld-musl-*.so.1 /runtime/libc.so
WORKDIR /engine
COPY packages/engines/rust-binaries/native/ ./
ARG TARGETARCH
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/engine/target \
    set -eu; \
    case "$TARGETARCH" in \
      amd64) target=x86_64-unknown-linux-musl; arch=x64 ;; \
      arm64) target=aarch64-unknown-linux-musl; arch=arm64 ;; \
      *) echo "Unsupported architecture: $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    rustup target add "$target"; \
    RUSTFLAGS="-L native=/runtime -C target-feature=-crt-static -C linker=rust-lld -C link-self-contained=yes" \
      cargo build --locked --release --target "$target"; \
    mkdir /bin-out; \
    cp "target/$target/release/libdocmd_engine.so" "/bin-out/docmd-engine-linux-$arch.node"

# -----------------------------------------------------------------------------
# Stage 3: Production stage - minimal image with only runtime dependencies
# -----------------------------------------------------------------------------
FROM runtime AS production

# Install runtime dependencies
RUN apk add --no-cache \
    git \
    curl \
    bash \
    su-exec

# Create non-root user for security
RUN addgroup -g 1001 -S docmd && \
    adduser -S -D -H -u 1001 -h /app -s /bin/bash -G docmd -g docmd docmd

WORKDIR /app

# Mount only the dependency manifest so changes to the packed source can
# reuse this layer. Keep npm's download cache outside the production image.
RUN --mount=type=bind,from=builder,source=/tarballs/runtime-deps.json,target=/tarballs/runtime-deps.json \
    --mount=type=cache,target=/root/.npm \
    node -e "\
  const p=JSON.parse(require('fs').readFileSync('/tarballs/runtime-deps.json','utf8')); \
  const args=Object.entries(p.dependencies).map(([k,v])=>k+'@'+v); \
  const {execFileSync}=require('child_process'); \
  execFileSync('npm',['install','-g','--omit=dev','--no-audit','--no-fund',...args],{stdio:'inherit'}); \
"

# Install @docmd/* packages from packed tarballs into /usr/local/lib/node_modules.
# We read `name` and `private` directly from each tarball's package.json instead
# of parsing filenames so pre-release versions (e.g. 0.10.3-beta.0), build
# metadata, and multi-hyphen package names extract reliably, while skipping the
# private monorepo root and legacy wrappers (doc.md, @mgks/docmd).
RUN --mount=type=bind,from=builder,source=/tarballs,target=/tarballs \
    node -e "\
  const fs = require('fs'); \
  const os = require('os'); \
  const path = require('path'); \
  const { execFileSync } = require('child_process'); \
  const tarDir = '/tarballs'; \
  const nmDir = '/usr/local/lib/node_modules'; \
  fs.mkdirSync(nmDir, { recursive: true }); \
  for (const file of fs.readdirSync(tarDir).filter(f => f.endsWith('.tgz'))) { \
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docmd-pkg-')); \
    try { \
      execFileSync('tar', ['-xzf', path.join(tarDir, file), '-C', tmp]); \
      const pkgDir = path.join(tmp, 'package'); \
      const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')); \
      if (pkg.private || !pkg.name || !pkg.name.startsWith('@docmd/')) continue; \
      const dest = path.join(nmDir, pkg.name); \
      fs.rmSync(dest, { recursive: true, force: true }); \
      fs.mkdirSync(path.dirname(dest), { recursive: true }); \
      fs.cpSync(pkgDir, dest, { recursive: true }); \
    } finally { \
      fs.rmSync(tmp, { recursive: true, force: true }); \
    } \
  } \
"

COPY --from=rust-engine /bin-out/ /usr/local/lib/node_modules/@docmd/engine-rust-binaries/bin/

# Symlink the docmd CLI onto PATH (chmod +x on the script too — some
# base images strip the executable bit during COPY).
RUN ln -sf /usr/local/lib/node_modules/@docmd/core/dist/bin/docmd.js /usr/local/bin/docmd \
 && chmod +x /usr/local/bin/docmd /usr/local/lib/node_modules/@docmd/core/dist/bin/docmd.js

# Create directories for user content
RUN mkdir -p /docs /site && chown -R docmd:docmd /docs /site

# Seed the default template by running docmd init non-interactively.
# This ensures the image ships exactly what a real `docmd init` produces.
#
# Build does NOT fail on init failure: the image still publishes (so users
# who mount their own /docs are unaffected), but the demo experience is
# degraded and a clear warning is printed. Full stderr from `docmd init`
# is in the build log above this block for diagnosis.
RUN mkdir -p /template && \
    cd /template && \
    if docmd init --yes; then \
      if [ ! -f /template/docmd.config.json ]; then \
        printf '\n[docmd-docker] WARNING: docmd init exited 0 but /template/docmd.config.json is missing.\n' >&2; \
        printf '[docmd-docker] Demo seeding will not work. Mount your own /docs.\n' >&2; \
      fi; \
    else \
      printf '\n[docmd-docker] WARNING: docmd init failed during image build.\n' >&2; \
      printf '[docmd-docker] The `docker run` demo experience will not work. Mount your own /docs.\n' >&2; \
      printf '[docmd-docker] Full error from docmd init is in the build log above this block.\n' >&2; \
    fi

# Install entrypoint + healthcheck scripts (see docker/docker-entrypoint.sh
# and docker/docker-healthcheck.sh). The entrypoint seeds /docs from
# /template when /docs is empty, so `docker run` with no volume mount
# still works out of the box. The healthcheck asks `docmd serve` for
# GET /healthz on ${PORT:-3000}; for `dev` it falls back to probing ports.
COPY docker/docker-entrypoint.sh /usr/local/bin/docmd-entrypoint.sh
COPY docker/docker-healthcheck.sh /usr/local/bin/docmd-healthcheck.sh
RUN chmod +x /usr/local/bin/docmd-entrypoint.sh /usr/local/bin/docmd-healthcheck.sh

# Set environment variables
ENV NODE_ENV=production
ENV DOCMD_CONTAINER=true

# Run as root so the entrypoint can inspect /docs ownership and use
# su-exec to re-exec as the correct uid:gid. The entrypoint never stays
# as root — it always drops to the detected uid before exec-ing docmd.
# This is the same pattern used by postgres, redis, and other official images.

# Set working directory to docs (where user content will be mounted)
WORKDIR /docs

# Expose default port (`docmd serve` binds exactly PORT, default 3000)
EXPOSE 3000

# Health check — GET /healthz on ${PORT:-3000} (see docker-healthcheck.sh)
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 CMD ["/usr/local/bin/docmd-healthcheck.sh"]

# Default command — entrypoint detects /docs uid, drops privileges, then
# seeds /docs if empty and execs the supplied command.
ENTRYPOINT ["/usr/local/bin/docmd-entrypoint.sh"]
CMD ["serve", "--host", "0.0.0.0"]