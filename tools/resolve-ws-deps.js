/**
 * --------------------------------------------------------------------
 * docmd : the minimalist, zero-config documentation generator.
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

const fs = require("fs");
const path = require("path");

const root = process.cwd();
const packagesDir = path.join(root, "packages");

// Build name → version map
const versionMap = {};

const SKIP_DIRS = new Set(["node_modules", "dist", ".build", "target"]);

function collectVersions(dir) {
  for (const entry of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = path.join(dir, entry);
    if (fs.existsSync(path.join(full, "package.json"))) {
      const pkg = JSON.parse(fs.readFileSync(path.join(full, "package.json"), "utf8"));
      if (pkg.name && pkg.version) {
        versionMap[pkg.name] = pkg.version;
      }
    } else if (fs.statSync(full).isDirectory()) {
      collectVersions(full);
    }
  }
}

collectVersions(packagesDir);

/**
 * Resolve a `workspace:*` / `workspace:^` / `workspace:~` specifier to a
 * concrete publishable semver range:
 *   - Pre-releases (e.g. `0.10.3-beta.0`): pin exact `0.10.3-beta.0` in
 *     runtime/build deps so lockstep packages never mix `beta.0` + `beta.1`
 *     if an internal contract changes between betas; keep `^0.10.3-beta.0`
 *     in `peerDependencies` so user-installed plugins satisfy peer checks
 *     across `beta.0` -> `beta.1` -> `0.10.3` without ERESOLVE errors.
 *   - Stable releases (e.g. `0.10.3`): preserve `~` when `workspace:~` is
 *     used, otherwise `^0.10.3`.
 */
function resolveWorkspaceRange(rawSpec, targetVersion, field) {
  const isPrerelease = targetVersion.includes("-");
  if (isPrerelease && field !== "peerDependencies") {
    return targetVersion;
  }
  if (rawSpec === "workspace:~") {
    return `~${targetVersion}`;
  }
  return `^${targetVersion}`;
}

// Rewrite workspace deps
function rewriteDeps(dir) {
  for (const entry of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = path.join(dir, entry);

    if (fs.existsSync(path.join(full, "package.json"))) {
      const pkgPath = path.join(full, "package.json");
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

      ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"].forEach(field => {
        if (!pkg[field]) return;

        for (const dep in pkg[field]) {
          const spec = pkg[field][dep];
          if (typeof spec === "string" && spec.startsWith("workspace:") && versionMap[dep]) {
            pkg[field][dep] = resolveWorkspaceRange(spec, versionMap[dep], field);
          }
        }
      });

      fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
    } else if (fs.statSync(full).isDirectory()) {
      rewriteDeps(full);
    }
  }
}

rewriteDeps(packagesDir);

console.log("Workspace dependencies resolved.");