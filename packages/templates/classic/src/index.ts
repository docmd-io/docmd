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
  capabilities: ['template'],
  palettes: ['default', 'sky', 'ruby', 'retro'],
  fonts: ['default', 'editorial', 'mono', 'geometric'],
  paletteCss: pathOf('../assets/css/classic-palettes.css'),
};

const templates: TemplateHook[] = [
  { type: 'layout', templatePath: pathOf('../templates/layout.ejs') },
  { type: '404', templatePath: pathOf('../templates/404.ejs') },
];

const templateAssets: TemplateAssetHook[] = [
  {
    type: 'css',
    path: pathOf('../assets/css/docmd-classic.css'),
    priority: 10,
    position: 'head',
  },
];

const classicTemplate: PluginModule & {
  templates: TemplateHook[];
  templateAssets: TemplateAssetHook[];
} = {
  plugin,
  templates,
  templateAssets,
};

export default classicTemplate;
