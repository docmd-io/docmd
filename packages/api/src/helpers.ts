/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/api
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import type { PluginDescriptor, PluginModule } from './types.js';

/**
 * Type-safe helper for authoring a docmd plugin module.
 * Provides full IntelliSense for `plugin` descriptor metadata and lifecycle hooks.
 */
export function definePlugin<T extends PluginModule>(mod: T): T {
  return mod;
}

/**
 * Type-safe helper for authoring a docmd template package.
 * Automatically ensures `'template'` is present in `plugin.capabilities`.
 */
export function defineTemplate<T extends PluginModule & { plugin: PluginDescriptor }>(mod: T): T {
  if (mod?.plugin && Array.isArray(mod.plugin.capabilities) && !mod.plugin.capabilities.includes('template')) {
    mod.plugin.capabilities = ['template', ...mod.plugin.capabilities];
  }
  return mod;
}
