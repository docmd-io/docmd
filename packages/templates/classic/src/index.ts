/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/template-classic
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PluginDescriptor, PluginModule, TemplateHook, TemplateAssetHook } from '@docmd/api';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function pathOf(rel: string): string {
  return path.resolve(__dirname, rel);
}

export const plugin: PluginDescriptor = {
  name: 'template-classic',
  capabilities: ['template', 'assets'],
};

const templates: TemplateHook[] = [
  { type: 'layout', templatePath: pathOf('../templates/layout.ejs') },
];

const templateAssets: TemplateAssetHook[] = [
  {
    type: 'css',
    path: pathOf('../assets/css/docmd-classic.css'),
    priority: 10,
    position: 'head',
  },
];

const CLASSIC_PALETTES = ['sky', 'ruby', 'retro'] as const;

export function getAssets() {
  return CLASSIC_PALETTES.map((name) => ({
    type: 'static' as const,
    src: pathOf(`../assets/css/docmd-classic-${name}.css`),
    dest: `assets/template/docmd-classic-${name}.css`,
  }));
}

const classicTemplate: PluginModule & {
  templates: TemplateHook[];
  templateAssets: TemplateAssetHook[];
  getAssets: typeof getAssets;
} = {
  plugin,
  templates,
  templateAssets,
  getAssets,
};

export default classicTemplate;
