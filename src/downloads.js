import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

const MAX_JAR_BYTES = 25 * 1024 * 1024;
const VERSION_RE = /^V\d{1,3}(?:[._-][A-Za-z0-9]{1,16})?$/i;
const BLOCKED_WORDS = [
  'skibidi',
  'debug',
  'sub3larp',
  'loader',
  'payload',
  'backup',
  'old',
  'test',
];

const root = () => path.resolve(config.downloadsDir);
const manifestFile = () => path.join(root(), 'manifest.json');

function emptyManifest() {
  return { versions: {} };
}

async function readManifest() {
  try {
    const parsed = JSON.parse(await fs.readFile(manifestFile(), 'utf8'));
    if (!parsed || typeof parsed !== 'object' || typeof parsed.versions !== 'object' || !parsed.versions) {
      return emptyManifest();
    }
    return { versions: parsed.versions };
  } catch {
    return emptyManifest();
  }
}

async function writeManifest(manifest) {
  await fs.mkdir(root(), { recursive: true });
  const file = manifestFile();
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
}

export function normalizeVersion(value) {
  const version = String(value || '').trim().toUpperCase();
  if (!VERSION_RE.test(version)) {
    throw new Error('Version must look like V1, V2 or V3_RC1.');
  }
  return version;
}

function cleanFileName(value) {
  const base = path.posix.basename(String(value || '').replace(/\\/g, '/'));
  return base.replace(/[^A-Za-z0-9._-]/g, '_').replace(/_+/g, '_').replace(/^\.+/, '');
}

function validateJarName(originalName) {
  const base = path.posix.basename(String(originalName || '').replace(/\\/g, '/'));
  const lower = base.toLowerCase();

  if (!lower.endsWith('.jar')) throw new Error('Unsupported file type.');
  if (!lower.startsWith('krozy')) throw new Error('Unsupported file name.');
  if (BLOCKED_WORDS.some((word) => lower.includes(word))) {
    throw new Error('Unsupported file name.');
  }

  const name = cleanFileName(base);
  if (!name || name.length > 120) throw new Error('Invalid file name.');
  return name;
}

function withinRoot(relative) {
  const value = String(relative || '').replace(/\\/g, '/');
  if (!value || value.startsWith('/') || value.includes('\0')) return null;
  if (value.split('/').some((part) => part === '..' || part === '.')) return null;

  const target = path.resolve(root(), value);
  const rel = path.relative(root(), target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return target;
}

async function downloadAttachment(attachment) {
  const declared = Number(attachment.size || 0);
  if (declared > MAX_JAR_BYTES) throw new Error('Jar is larger than 25 MB.');

  const response = await fetch(attachment.url);
  if (!response.ok) throw new Error(`Could not read attachment: HTTP ${response.status}`);

  const declaredLength = Number(response.headers.get('content-length') || 0);
  if (declaredLength > MAX_JAR_BYTES) throw new Error('Jar is larger than 25 MB.');

  const data = Buffer.from(await response.arrayBuffer());
  if (data.length === 0 || data.length > MAX_JAR_BYTES) throw new Error('Jar is empty or too large.');
  if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error('File is not a jar archive.');
  return data;
}

export async function publishJar(attachment, rawVersion, publisherId, note = '') {
  const version = normalizeVersion(rawVersion);
  const safeBase = validateJarName(attachment?.name);
  const data = await downloadAttachment(attachment);

  const fileName = `${version}-${safeBase}`;
  const relative = `${version}/${fileName}`;
  const target = withinRoot(relative);
  if (!target) throw new Error('Refused unsafe download path.');

  const sha256 = crypto.createHash('sha256').update(data).digest('hex');
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, data);

  const manifest = await readManifest();
  const bucket = manifest.versions[version] || { files: [] };
  if (!Array.isArray(bucket.files)) bucket.files = [];
  bucket.files = bucket.files.filter((entry) => entry?.file !== relative);
  bucket.files.push({
    file: relative,
    name: fileName,
    size: data.length,
    sha256,
    note: String(note || '').slice(0, 300),
    publishedBy: String(publisherId || 'unknown'),
    publishedAt: new Date().toISOString(),
  });
  manifest.versions[version] = bucket;
  await writeManifest(manifest);

  return { version, name: fileName, size: data.length, sha256, note };
}

export async function listVersions() {
  const manifest = await readManifest();
  return Object.keys(manifest.versions)
    .filter((version) => Array.isArray(manifest.versions[version]?.files) && manifest.versions[version].files.length)
    .sort((a, b) => {
      const an = Number(a.replace(/^V/, '')) || 0;
      const bn = Number(b.replace(/^V/, '')) || 0;
      return an - bn || a.localeCompare(b);
    });
}

export async function getJar(rawVersion) {
  const version = normalizeVersion(rawVersion);
  const manifest = await readManifest();
  const bucket = manifest.versions[version];
  const entry = Array.isArray(bucket?.files) ? bucket.files[0] : null;
  if (!entry) return null;

  const target = withinRoot(entry.file);
  if (!target) return null;

  const stat = await fs.lstat(target).catch(() => null);
  if (!stat || !stat.isFile()) return null;

  const data = await fs.readFile(target).catch(() => null);
  if (!data) return null;

  return {
    version,
    name: entry.name || path.basename(target),
    data,
    size: data.length,
    sha256: entry.sha256 || null,
    note: entry.note || '',
    publishedBy: entry.publishedBy || null,
  };
}

export const DOWNLOAD_LIMITS = {
  maxBytes: MAX_JAR_BYTES,
};
