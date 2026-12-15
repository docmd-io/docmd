/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/tui
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import chalk from 'chalk';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const pkgUrl = new URL('../package.json', import.meta.url);
const { version: PKG_VERSION } = JSON.parse(readFileSync(pkgUrl, 'utf-8'));

const LOGO =
  '    _                 _ \n' +
  '  _| |___ ___ _____ _| |\n' +
  ' | . | . |  _|     | . |\n' +
  ' |___|___|___|_|_|_|___|';

export interface BannerMeta {
  /** Line 3 right of wordmark, e.g. "js engine · dev" */
  context?: string;
  /** Line 4 right of wordmark, e.g. "default · 7 locales" */
  summary?: string;
}

// Cohesive single-accent palette + strictly semantic status colors
const accent = chalk.hex('#0ea5e9');
const okColor = chalk.green;
const warnColor = chalk.yellow;
const errColor = chalk.red;
const muted = chalk.dim;

/* ── Progress bar ───────────────────────────────────────────── */

const BAR_WIDTH = 20;
const BAR_FULL  = '█';
const BAR_EMPTY = '░';

function renderBar(current: number, total: number): string {
  const ratio  = total > 0 ? Math.min(current / total, 1) : 0;
  const filled = Math.round(ratio * BAR_WIDTH);
  const pct    = Math.round(ratio * 100);
  return `${accent(BAR_FULL.repeat(filled))}${muted(BAR_EMPTY.repeat(BAR_WIDTH - filled))} ${muted(`${pct}%`)}`;
}

/* ── Spinner ────────────────────────────────────────────────── */

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

/* ── TTY helpers ────────────────────────────────────────────── */

function isTTY(): boolean { return process.stdout.isTTY === true; }

function eraseLines(n: number): void {
  for (let i = 0; i < n; i++) process.stdout.write('\x1b[1A\x1b[2K');
}

/* ── Duration ───────────────────────────────────────────────── */

function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

let _waitLine: string | null = null;
let _progressLines = 0;
let _sectionOpen = false;

function clearProgressArea(): void {
  if (_progressLines > 0 && isTTY()) {
    eraseLines(_progressLines);
    _progressLines = 0;
  }
}

function commitState(): void {
  clearProgressArea();
  _progressLines = 0;
}

/* ── Semantic Status Glyphs ─────────────────────────────────── */

function glyph(status: string): string {
  switch (status) {
    case 'DONE': return okColor('✓');
    case 'FAIL': return errColor('✖');
    case 'SKIP': return muted('○');
    case 'WAIT': return accent('●');
    case 'INFO': return accent('›');
    case 'WARN': return warnColor('▲');
    default:     return accent('·');
  }
}

export interface ScopedLogger {
  step: (label: string, status?: 'DONE'|'WAIT'|'SKIP'|'FAIL'|string) => void;
  info: (msg: string) => void;
  success: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string, detail?: string) => void;
  progress: (label: string, current: number, total: number) => void;
}

export function createLogger(scope: string): ScopedLogger {
  const prefix = muted(`[${scope}]`).padEnd(10);
  return {
    step: (label: string, status: 'DONE'|'WAIT'|'SKIP'|'FAIL'|string = 'WAIT') => {
      TUI.step(`${prefix} ${label}`, status);
    },
    info: (msg: string) => {
      commitState();
      console.log(`  ${glyph('INFO')} ${prefix} ${msg}`);
    },
    success: (msg: string) => {
      commitState();
      console.log(`  ${glyph('DONE')} ${prefix} ${chalk.bold(msg)}`);
    },
    warn: (msg: string) => {
      commitState();
      console.log(`  ${glyph('WARN')} ${prefix} ${msg}`);
    },
    error: (msg: string, detail?: string) => {
      commitState();
      console.error(`  ${glyph('FAIL')} ${prefix} ${errColor(msg)}`);
      if (detail) {
        detail.split('\n').forEach(l => console.error(`      ${prefix} ${muted(l)}`));
      }
    },
    progress: (label: string, current: number, total: number) => {
      TUI.progress(`${prefix} ${label}`, current, total);
    }
  };
}

/**
 * Minimal Accent Terminal UI (docmd v0.11.0)
 * Single accent color for active progress and headings, strictly semantic
 * colors for status (green = ok, yellow = warn, red = error, dim = metadata).
 */
export const TUI = {
  // Semantic palette
  accent,
  blue:   accent,
  cyan:   accent,
  green:  okColor,
  yellow: warnColor,
  red:    errColor,
  dim:    muted,
  bold:   chalk.bold,

  banner: (logo: string = LOGO, version: string = PKG_VERSION, meta?: BannerMeta) => {
    commitState();
    if (process.env.NO_COLOR || process.env.DOCMD_NO_BANNER) return;
    const lines = logo.split('\n');
    const padWidth = Math.max(...lines.map((l) => l.length));
    const sep = `  ${muted('│')}  `;
    const line2Meta = chalk.bold(`v${version}`);
    const line3Meta = meta?.context ? muted(meta.context) : '';
    const line4Meta = meta?.summary ? muted(meta.summary) : '';

    const rendered = lines.map((line, idx) => {
      const padded = line.padEnd(padWidth);
      const art = accent(padded);
      if (idx === 1) return `${art}${sep}${line2Meta}`;
      if (idx === 2 && line3Meta) return `${art}${sep}${line3Meta}`;
      if (idx === 3 && line4Meta) return `${art}${sep}${line4Meta}`;
      return art;
    });
    console.log(`\n${rendered.join('\n')}\n`);
  },

  section: (label: string, color = accent) => {
    commitState();
    _sectionOpen = true;
    let formattedLabel = label;
    if (label.includes(':')) {
      const idx = label.indexOf(':');
      formattedLabel = label.slice(0, idx).toUpperCase() + label.slice(idx);
    } else {
      formattedLabel = label.toUpperCase();
    }
    console.log(`\n  ${color.bold(formattedLabel)}`);
  },

  divider: (label: string, color = accent) => {
    commitState();
    console.log(`  ${color.bold(label.toUpperCase())}`);
  },

  step: (label: string, status: 'DONE'|'WAIT'|'SKIP'|'FAIL'|string = 'WAIT', _barColor = accent, _statusFirst?: boolean) => {
    const g = glyph(status);
    const text = status === 'FAIL' ? errColor(label) : status === 'SKIP' ? muted(label) : muted(label);
    const line = `  ${g} ${text}`;

    if (status === 'WAIT') {
      if (isTTY() && _waitLine !== null) {
        eraseLines(_progressLines + 1);
      } else {
        clearProgressArea();
      }
      console.log(line);
      _waitLine = label;
      _progressLines = 0;
    } else {
      if (isTTY() && _waitLine !== null) {
        eraseLines(_progressLines + 1);
      } else {
        clearProgressArea();
      }
      console.log(line);
      _waitLine = null;
      _progressLines = 0;
    }
  },

  item: (label: string, value: string, labelColor = muted, _barColor = accent) => {
    commitState();
    const formattedLabel = label ? label.padEnd(15) : ''.padEnd(15);
    console.log(`  ${labelColor(formattedLabel)} ${value}`);
  },

  pluginTree: (
    pluginName: string,
    entries: Array<{ msg: string; status: 'DONE'|'SKIP'|'FAIL'|'WAIT' }>,
    _color = accent,
  ) => {
    commitState();
    if (!entries || entries.length === 0) return;

    const key = muted(pluginName.padEnd(9));
    for (const e of entries) {
      if (e.status === 'SKIP') continue;
      console.log(`  ${glyph(e.status)} ${key} ${muted(e.msg)}`);
    }
  },

  createLogger,
  scoped: createLogger,

  footer: (_color = accent) => {
    commitState();
    _sectionOpen = false;
  },

  info: (msg: string) => {
    commitState();
    console.log(`  ${glyph('INFO')} ${msg}`);
  },

  success: (msg: string) => {
    commitState();
    console.log(`  ${glyph('DONE')} ${chalk.bold(msg)}`);
  },

  warn: (msg: string) => {
    commitState();
    console.log(`  ${glyph('WARN')} ${warnColor(msg)}`);
  },

  error: (msg: string, detail?: string) => {
    commitState();
    console.error(`  ${glyph('FAIL')} ${errColor(msg)}`);
    if (detail) {
      detail.split('\n').forEach(l => console.error(`    ${muted(l)}`));
    }
  },

  /**
   * Compact single-line project result for workspace & standalone builds.
   * Prints a second indented line ONLY when warnings/doctor concerns or errors exist.
   */
  projectLine: (opts: {
    label: string;
    pages?: number;
    duration?: string;
    concerns?: number;
    error?: string;
  }) => {
    clearProgressArea();
    if (opts.error) {
      console.error(`  ${errColor('✖')} ${chalk.bold(opts.label)} ${muted('·')} ${errColor('failed')}`);
      console.error(`    ${errColor(opts.error)}`);
      return;
    }
    const metaParts: string[] = [];
    if (typeof opts.pages === 'number') {
      metaParts.push(`${opts.pages} ${opts.pages === 1 ? 'page' : 'pages'}`);
    }
    if (opts.duration) metaParts.push(opts.duration);
    const meta = metaParts.length ? `  ${muted(metaParts.join(' · '))}` : '';
    console.log(`  ${okColor('✓')} ${opts.label.padEnd(22)}${meta}`);
    if (opts.concerns && opts.concerns > 0) {
      console.log(`    ${warnColor('▲')} ${warnColor(`Doctor: ${opts.concerns} ${opts.concerns === 1 ? 'concern' : 'concerns'} found`)} ${muted("- run 'docmd doctor' to inspect")}`);
    }
  },

  /**
   * Single-line live progress bar with percentage (clears cleanly when finished).
   */
  liveProgress: (label: string, current: number, total: number) => {
    const bar = renderBar(current, total);
    const line = `  ${bar}  ${muted(label)}`;
    if (!isTTY()) return;
    if (_progressLines > 0) eraseLines(_progressLines);
    process.stdout.write(`${line}\n`);
    _progressLines = 1;
  },

  clearLiveProgress: () => {
    clearProgressArea();
  },

  // ── Progress Bar ───────────────────────────────────────────

  progress: (label: string, current: number, total: number, _barColor = accent) => {
    const bar  = renderBar(current, total);
    const line = `  ${bar}  ${muted(label)}`;

    if (!isTTY()) {
      const pct = total > 0 ? Math.round((current / total) * 100) : 0;
      if (current >= total || pct === 50) {
        console.log(line);
      }
      return;
    }

    if (_progressLines > 0) eraseLines(_progressLines);
    process.stdout.write(`${line}\n`);
    _progressLines = 1;
  },

  // ── Spinner ────────────────────────────────────────────────

  spinner: (label: string, _barColor = accent) => {
    let frameIndex   = 0;
    let currentLabel = label;
    let stopped      = false;

    const waitLine = `  ${accent(SPINNER_FRAMES[0])} ${muted(currentLabel)}`;
    console.log(waitLine);
    _waitLine      = currentLabel;
    _progressLines = 0;

    const render = () => {
      if (stopped || !isTTY()) return;
      const frame = accent(SPINNER_FRAMES[frameIndex++ % SPINNER_FRAMES.length]);
      process.stdout.write('\x1b[1A\r\x1b[2K');
      process.stdout.write(`  ${frame} ${muted(currentLabel)}\n`);
    };

    const interval = isTTY() ? setInterval(render, 80) : null;
    if (interval) interval.unref();

    const finish = (status: 'DONE' | 'FAIL', finalLabel?: string) => {
      stopped = true;
      if (interval) clearInterval(interval);
      const fl = finalLabel || currentLabel;
      if (isTTY()) eraseLines(1);
      const g = status === 'DONE' ? okColor('✓') : errColor('✖');
      console.log(`  ${g} ${muted(fl)}`);
      _waitLine      = null;
      _progressLines = 0;
    };

    return {
      update: (newLabel: string) => { currentLabel = newLabel; },
      done:   (doneLabel?: string, _statusFirst?: boolean) => finish('DONE', doneLabel),
      fail:   (failLabel?: string, _statusFirst?: boolean) => finish('FAIL', failLabel),
    };
  },

  // ── Counter ────────────────────────────────────────────────

  counter: (label: string, count: number, _barColor = accent) => {
    const line = `  ${muted(label)} ${chalk.bold(String(count))}`;
    if (isTTY()) process.stdout.write(`\r\x1b[K${line}`);
  },

  commitLine: (label: string, _barColor = accent) => {
    commitState();
    console.log(`  ${muted(label)}`);
  },

  // ── Timer ──────────────────────────────────────────────────

  formatDuration,

  timer: () => {
    const start = Date.now();
    return () => formatDuration(Date.now() - start);
  },

  // ── Centralised Project Details ────────────────────────────

  projectDetails: (opts: {
    source?:   string;
    output?:   string;
    engine?:   string;
    versions?: { count: number; labels: string };
    locales?:  { count: number; labels: string };
    threads?:  number;
    barColor?: typeof chalk.cyan;
  }) => {
    if (opts.source && opts.output) {
      console.log(`  ${muted(`${opts.source} → ${opts.output}`)}`);
    }
  },

  extractProjectDetails: (config: any, outputDir: string, cwd: string) => {
    const details: {
      source: string;
      output: string;
      engine?: string;
      versions?: { count: number; labels: string };
      locales?:  { count: number; labels: string };
    } = {
      source: (() => {
        const src = config.src || 'docs';
        if (path.isAbsolute(src)) {
          const rel = path.relative(cwd, src);
          const upCount = (rel.match(/\.\.\//g) || []).length;
          if (upCount > 3) {
            return src.endsWith('/') ? src : src + '/';
          }
          return rel.endsWith('/') ? rel : rel + '/';
        }
        return src.endsWith('/') ? src : src + '/';
      })(),
      output: (() => {
        const rel = path.relative(cwd, outputDir);
        const upCount = (rel.match(/\.\.\//g) || []).length;
        if (upCount > 3) {
          return outputDir.endsWith('/') ? outputDir : outputDir + '/';
        }
        return rel.endsWith('/') ? rel : rel + '/';
      })(),
    };

    if (config.engine && config.engine !== 'js') {
      details.engine = config.engine;
    }

    if (config.versions?.all?.length > 0) {
      details.versions = {
        count:  config.versions.all.length,
        labels: config.versions.all.map((v: any) => v.id).join(', '),
      };
    }

    if (config.i18n?.locales?.length > 0) {
      details.locales = {
        count:  config.i18n.locales.length,
        labels: config.i18n.locales.map((l: any) => l.id).join(', '),
      };
    }

    return details;
  },
};
