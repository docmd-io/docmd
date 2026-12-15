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

const args = process.argv.slice(2);
const TYPE = args[0];
const skipHeader = args.includes('--skip-header');

const fs = require('fs');
const path = require('path');
const rootPkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));

// TUI Design Tokens (single accent + semantic status)
const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    accent: '\x1b[38;5;39m',
    blue: '\x1b[38;5;39m',
    cyan: '\x1b[38;5;39m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    bgBlue: '\x1b[44m',
    black: '\x1b[30m'
};

const LOGO_LINES = [
    '    _                 _ ',
    '  _| |___ ___ _____ _| |',
    ' | . | . |  _|     | . |',
    ' |___|___|___|_|_|_|___|'
];

/**
 * Modern TUI Components
 */
const TUI = {
    header: (title, context = 'verify') => {
        const sep = `  ${C.dim}│${C.reset}  `;
        console.log(
            '\n' +
            `${C.accent}${LOGO_LINES[0]}${C.reset}\n` +
            `${C.accent}${LOGO_LINES[1]}${C.reset}${sep}${C.bold}v${rootPkg.version}${C.reset}\n` +
            `${C.accent}${LOGO_LINES[2]}${C.reset}${sep}${C.dim}${context}${C.reset}\n` +
            `${C.accent}${LOGO_LINES[3]}${C.reset}${sep}${C.dim}${title.toLowerCase()}${C.reset}\n`
        );
    },
    
    section: (label, color = C.cyan) => {
        console.log(`\n${color}${C.bold}${label.toUpperCase()}${C.reset}\n`);
    },
    
    item: (label, status = 'DONE', color = C.dim) => {
        const indicator = status === 'DONE' ? `\x1b[32m[ DONE ]\x1b[0m` : `\x1b[36m[ ${status} ]\x1b[0m`;
        console.log(`${indicator} ${color}${label}${C.reset}`);
    },
    
    footer: () => {
        console.log('\n');
    },

    alert: (msg, color = C.green) => {
        console.log(`${color}${C.bold}${msg}${C.reset}\n`);
    },

    error: (msg, detail) => {
        console.error(`\n\x1b[31m\x1b[1mFAILURE\x1b[0m\n`);
        console.error(`  ${msg}`);
        if (detail) {
            detail.split('\n').forEach(line => {
                console.error(`  \x1b[2m${line}\x1b[0m`);
            });
        }
        console.error(`\n`);
    }
};

if (TYPE && TYPE.startsWith('start:') && !skipHeader) {
    TUI.header('Monorepo Maintenance Pipeline');
}

if (TYPE === 'start:reset') {
    TUI.section('Resetting Docmd Engine', C.cyan);
} else if (TYPE === 'reset') {
    TUI.footer(C.cyan);
    TUI.alert('Ready for fresh verification.');
} else if (TYPE === 'start:verify') {
    TUI.section('Failsafe Verification', C.blue);
} else if (TYPE === 'verify') {
    //TUI.footer(C.blue);
    TUI.alert('docmd is production-ready.');
} else if (TYPE === 'error') {
    TUI.error(process.argv[3], process.argv[4]);
}