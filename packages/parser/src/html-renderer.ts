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

import fs from 'node:fs/promises';
import path from 'node:path';
import tpl from 'lite-template';
import { renderIcon } from './utils/icon-renderer.js';
import { renderTagBadge } from './utils/tag-badge.js';

const FM_REGEX = /^(?:---[\r\n]+)([\s\S]*?)(?:[\r\n]+---(?:[\r\n]+|$))/;

function stripFrontmatterPreprocessor(content: string): string {
  const fmMatch = content.match(FM_REGEX);
  if (fmMatch) {
    return content.slice(fmMatch[0].length);
  }
  return content;
}

const COMPILED_TEMPLATE_CACHE = new Map<string, (data: any) => Promise<string>>();
const MAX_COMPILED_CACHE_SIZE = 64;

const PARTIAL_FILE_CACHE = new Map<string, { mtimeMs: number; content: string }>();
const MAX_PARTIAL_CACHE_SIZE = 128;

function getCompiled(templateString: string): (data: any) => Promise<string> {
  let compiled = COMPILED_TEMPLATE_CACHE.get(templateString);
  if (!compiled) {
    compiled = (tpl as any).compile(templateString);
    if (COMPILED_TEMPLATE_CACHE.size >= MAX_COMPILED_CACHE_SIZE) {
      const oldestKey = COMPILED_TEMPLATE_CACHE.keys().next().value;
      if (oldestKey !== undefined) COMPILED_TEMPLATE_CACHE.delete(oldestKey);
    }
    COMPILED_TEMPLATE_CACHE.set(templateString, compiled!);
  }
  return compiled!;
}

async function readPartialCached(targetPath: string, preprocessor: (c: string, p?: string) => string): Promise<string> {
  const stat = await fs.stat(targetPath);
  const cached = PARTIAL_FILE_CACHE.get(targetPath);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.content;
  }
  let content = await fs.readFile(targetPath, 'utf8');
  content = preprocessor(content, targetPath);
  if (PARTIAL_FILE_CACHE.size >= MAX_PARTIAL_CACHE_SIZE) {
    const oldestKey = PARTIAL_FILE_CACHE.keys().next().value;
    if (oldestKey !== undefined) PARTIAL_FILE_CACHE.delete(oldestKey);
  }
  PARTIAL_FILE_CACHE.set(targetPath, { mtimeMs: stat.mtimeMs, content });
  return content;
}

async function renderCached(
  templateString: string,
  data: any,
  options: any,
  preprocessor: (c: string, p?: string) => string,
): Promise<string> {
  const fn = getCompiled(templateString);
  const filename = options.filename || data.__filename || null;
  const enriched: any = {
    locals: data,
    ...data,
    __filename: filename,
  };

  if ((filename || options.includer) && !enriched.include) {
    enriched.include = async (name: string, includeData: any = {}) => {
      const extName = !name.endsWith('.ejs') ? name + '.ejs' : name;
      if (options.includer) {
        const res = options.includer(extName, filename);
        if (res && res.template) {
          const mergedData = { ...enriched, ...includeData };
          delete mergedData.include;
          return await renderCached(res.template, mergedData, { ...options, filename: res.filename || filename }, preprocessor);
        }
      }
      const targetPath = filename
        ? path.resolve(path.dirname(filename), extName)
        : path.resolve(extName);
      const content = await readPartialCached(targetPath, preprocessor);
      const mergedData = { ...enriched, ...includeData };
      delete mergedData.include;
      return await renderCached(content, mergedData, { ...options, filename: targetPath }, preprocessor);
    };
  }

  return await fn(enriched);
}

/**
 * Renders an EJS template string with provided data.
 *
 * This module is purely a template renderer — it contains NO URL logic.
 * Every URL transformation goes through the single source of truth in
 * `utils/url-utils.ts` (buildContextualUrl, buildRootRelativeUrl,
 * rewriteHtmlLinks). The generator binds those functions to the current
 * page's UrlContext and passes them in as `buildRelativeUrl` /
 * `buildAbsoluteUrl` template helpers.
 *
 * Uses lite-template natively with compiled-template and partial caching,
 * plus a preprocessor hook to strip YAML frontmatter from recursive includes.
 */
async function renderTemplateAsync(templateString: string, data: any, options: any = {}) {
  const fullData: any = {
    ...data,
    renderIcon,
    renderTagBadge,
  };

  try {
    const preprocessor = options.preprocessor || stripFrontmatterPreprocessor;
    if (options.cache !== false && typeof (tpl as any).compile === 'function') {
      return await renderCached(templateString, fullData, options, preprocessor);
    }

    const finalOptions = {
      ...options,
      async: true,
      preprocessor,
    };

    return await tpl.render(templateString, fullData, finalOptions);
  } catch (e: any) {
    throw new Error(`Template Render Error: ${e.message}`);
  }
}

export { renderTemplateAsync };