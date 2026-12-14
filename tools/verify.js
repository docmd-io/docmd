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

const { execFileSync, spawnSync } = require('child_process');
const path = require('path');

const args = process.argv.slice(2);
const isCI = process.env.CI === 'true' || args.includes('--skip-setup');
const shouldLink = args.includes('--link');
const skipHeader = args.includes('--skip-header');

function runFile(bin, cmdArgs, { silent = true, stream = false } = {}) {
    if (stream) {
        const res = spawnSync(bin, cmdArgs, {
            stdio: process.stdout.isTTY ? 'inherit' : ['ignore', 'pipe', 'pipe'],
            maxBuffer: 64 * 1024 * 1024,
            encoding: 'utf8',
        });
        if (!process.stdout.isTTY) {
            if (res.stdout) process.stdout.write(res.stdout);
            if (res.stderr) process.stderr.write(res.stderr);
        }
        if (res.status !== 0) {
            process.exit(res.status || 1);
        }
        return;
    }

    try {
        const out = execFileSync(bin, cmdArgs, {
            stdio: silent ? 'ignore' : ['ignore', 'pipe', 'pipe'],
            maxBuffer: 64 * 1024 * 1024,
            encoding: 'utf8',
        });
        if (!silent && out) process.stdout.write(out);
    } catch (e) {
        if (e.stdout) process.stderr.write(e.stdout);
        if (e.stderr) process.stderr.write(e.stderr);
        process.exit(1);
    }
}

// 1. Show starting logo (only if not in CI or if user wants it)
if (!isCI) {
    const statusArgs = skipHeader ? ['tools/status.js', 'start:verify', '--skip-header'] : ['tools/status.js', 'start:verify'];
    runFile(process.execPath, statusArgs, { silent: false });
}

// 2. Run CodeQL-aligned AST static security & privacy audit before tests
{
    const auditStart = Date.now();
    const res = spawnSync(process.execPath, ['tools/security-audit.mjs', '--skip-header'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
    });
    const ms = Date.now() - auditStart;
    if (res.status !== 0) {
        console.error('\x1b[31m[ FAIL ]\x1b[0m Static security & privacy audit (CodeQL AST Engine)');
        if (res.stdout) process.stderr.write(res.stdout);
        if (res.stderr) process.stderr.write(res.stderr);
        process.exit(res.status || 1);
    }
    console.log(`\x1b[32m[ DONE ]\x1b[0m \x1b[2mStatic security & privacy audit (24 CodeQL-grade rules · ${ms}ms)\x1b[0m`);
}

// 3. Run the categorised test suite (forwarding arguments like --only=... / --serial)
const runnerArgs = args.filter(a => a !== '--link' && a !== '--skip-header' && a !== '--skip-setup');
runFile(process.execPath, ['tests/runner.js', ...runnerArgs], { stream: true });

// 4. Handle global linking if requested
if (shouldLink) {
    process.stdout.write('\x1b[38;5;39m│\x1b[0m  \x1b[2mLinking docmd globally...\x1b[0m');
    try {
        execFileSync('npm', ['link', '--silent'], { cwd: path.join(process.cwd(), 'packages/core'), stdio: 'ignore' });
        console.log(' \x1b[32m[ DONE ]\x1b[0m');
    } catch {
        console.log(' \x1b[31m[ FAIL ]\x1b[0m');
    }
}

// 5. Show final completion status
if (!isCI) {
    runFile(process.execPath, ['tools/status.js', 'verify'], { silent: false });
} else {
    console.log('\n\x1b[32m\x1b[1m✓ Docmd verification passed!\x1b[0m\n');
}
