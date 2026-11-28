import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;

export function resolveAsset(name) {
  const value = String(name || '').trim();
  if (!value || value.includes('\0')) return null;
  if (path.isAbsolute(value) || value.includes('\\') || value.includes('/')) return null;

  const target = path.resolve(config.assetsDir, value);
  const relative = path.relative(config.assetsDir, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return target;
}

export function isImageName(name) {
  return IMAGE_EXT.test(String(name || ''));
}

export async function loadAsset(name) {
  const target = resolveAsset(name);
  if (!target) return null;
  try {
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) return null;
    return { data: await fs.readFile(target), name: path.basename(target) };
  } catch {
    return null;
  }
}
