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

/**
 * Returns the text of the first `# H1` in a page, or `undefined` if it has none.
 * Lines inside fenced code are skipped: `# install dependencies` in a shell
 * sample is a comment, not a heading.
 */
export function findFirstH1(markdown: string): string | undefined {
  let fence = '';
  for (const line of markdown.split('\n')) {
    const marker = line.match(/^\s*(`{3,}|~{3,})(.*)/);
    if (marker) {
      const [, run, rest] = marker;
      if (!fence) {
        // A backtick fence cannot have backticks after it: that is inline code.
        if (run[0] === '~' || !rest.includes('`')) fence = run;
      } else if (run[0] === fence[0] && run.length >= fence.length && !rest.trim()) {
        fence = '';
      }
      continue;
    }
    const heading = fence ? null : line.match(/^#\s+(\S.*)/);
    if (heading) return heading[1].trim();
  }
  return undefined;
}
