#!/usr/bin/env node
/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/core (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');

const targetVersion = process.argv[2];

if (!targetVersion) {
  console.error('Usage: node tools/bump.js <new-version>');
  process.exit(1);
}

// Strict semver validation (e.g. 0.10.3, 0.11.0-beta.1, 1.0.0)
const semverRegex = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
if (!semverRegex.test(targetVersion)) {
  console.error(`Invalid semver version: "${targetVersion}". Expected valid semver (e.g. 0.10.3 or 0.11.0-beta.1).`);
  process.exit(1);
}

const root = process.cwd();
const packagesDir = path.join(root, 'packages');

let packageCount = 0;

// 1. Update a package.json file cleanly via JSON parse/stringify
function updatePackageJson(pkgPath) {
  const content = fs.readFileSync(pkgPath, 'utf8');
  const pkg = JSON.parse(content);
  pkg.version = targetVersion;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  packageCount++;
  console.log(`  ✓ ${pkg.name || path.relative(root, pkgPath)} → ${targetVersion}`);
}

// 2. Update Cargo.toml and Cargo.lock for native Rust engine
function updateCargoVersion() {
  const cargoPath = path.join(packagesDir, 'engines', 'rust-binaries', 'native', 'Cargo.toml');
  if (fs.existsSync(cargoPath)) {
    let content = fs.readFileSync(cargoPath, 'utf8');
    content = content.replace(/^version\s*=\s*["'][^"']+["']/m, `version     = "${targetVersion}"`);
    fs.writeFileSync(cargoPath, content);
    console.log(`  ✓ Cargo.toml (docmd-engine) → ${targetVersion}`);
  }

  const cargoLockPath = path.join(packagesDir, 'engines', 'rust-binaries', 'native', 'Cargo.lock');
  if (fs.existsSync(cargoLockPath)) {
    let lockContent = fs.readFileSync(cargoLockPath, 'utf8');
    const engineBlockRegex = /(\[\[package\]\]\s*name\s*=\s*"docmd-engine"\s*version\s*=\s*")[^"]+(")/;
    if (engineBlockRegex.test(lockContent)) {
      lockContent = lockContent.replace(engineBlockRegex, `$1${targetVersion}$2`);
      fs.writeFileSync(cargoLockPath, lockContent);
      console.log(`  ✓ Cargo.lock (docmd-engine) → ${targetVersion}`);
    }
  }
}

console.log(`Bumping monorepo to ${targetVersion}...`);

// Update root package.json
updatePackageJson(path.join(root, 'package.json'));

// Recursively find and update all package.json files under packages/
function walk(dir) {
  for (const entry of fs.readdirSync(dir)) {
    if (['node_modules', 'dist', '.build', 'target'].includes(entry)) continue;
    const full = path.join(dir, entry);
    if (entry === 'package.json') {
      updatePackageJson(full);
    } else if (fs.statSync(full).isDirectory()) {
      walk(full);
    }
  }
}

walk(packagesDir);
updateCargoVersion();

console.log(`\nVersion bump complete! Updated ${packageCount} packages to ${targetVersion}.\n`);
