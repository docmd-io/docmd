#!/usr/bin/env bash
# Load one platform at a time so this also works with Docker's classic image store.
set -euo pipefail

arch=${1:?expected amd64 or arm64}
image="docmd:verify-$arch"
docker buildx build --platform "linux/$arch" --load -f docker/Dockerfile -t "$image" .
test "$(docker image inspect --format '{{.Architecture}}' "$image")" = "$arch"
docker image inspect --format '{{.Architecture}} image size: {{.Size}} bytes' "$image"

# Exercise the native module directly. A successful site build can hide a JS fallback.
run=(docker run --rm --platform "linux/$arch" --user 1001:1001)
"${run[@]}" -i --entrypoint node -w /usr/local/lib/node_modules/@docmd/engine-rust \
  "$image" --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRustEngine } from './dist/index.js';

assert.deepEqual(fs.readdirSync('../engine-rust-binaries/bin'), [`docmd-engine-linux-${process.arch}.node`]);
const engine = createRustEngine();
for (const path of ['/etc/os-release', '/missing-file']) {
  const result = await engine.run({ type: 'file:exists', payload: { path } });
  assert.equal(result.success, true, result.error);
  assert.equal(result.data, fs.existsSync(path));
}
console.log(process.arch, 'native Rust checks passed');
NODE

"${run[@]}" --entrypoint sh -w /tmp "$image" -ec '
  cp -r /template/. .
  docmd build
  test -s site/index.html
  wc -c site/index.html
'

# Start the default entrypoint and verify that it serves the seeded demo.
cid=$(docker run -d --platform "linux/$arch" "$image")
trap 'docker logs "$cid"; docker rm -f "$cid"' EXIT
docker exec "$cid" curl -fsS --retry 15 --retry-all-errors --retry-delay 2 --max-time 5 \
  http://127.0.0.1:3000/healthz
docker exec "$cid" curl -fsS --max-time 10 http://127.0.0.1:3000/ -o /tmp/page.html
docker exec "$cid" test -s /tmp/page.html
echo "$arch site build and HTTP checks passed"
