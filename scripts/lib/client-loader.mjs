import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

export function listClientIds() {
  const clientsDir = path.join(ROOT, 'clients');
  if (!fs.existsSync(clientsDir)) return ['speakloop'];
  return fs
    .readdirSync(clientsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => d.name)
    .sort();
}

export async function loadClientConfig(clientId = 'speakloop') {
  const safeId = String(clientId || 'speakloop').trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,40}$/.test(safeId)) {
    throw new Error(`Invalid client id: "${safeId}"`);
  }
  const clientDir = path.join(ROOT, 'clients', safeId);
  const brandPath = path.join(clientDir, 'brand.json');
  if (!fs.existsSync(brandPath)) {
    throw new Error(`Client "${safeId}" not found (missing ${brandPath}). Available: ${listClientIds().join(', ')}`);
  }
  const brand = JSON.parse(fs.readFileSync(brandPath, 'utf8'));

  // Load client-specific queue/decks if present, falling back to SpeakLoop root data for client #0
  const clientQueuePath = path.join(clientDir, 'queue.mjs');
  const queuePath = fs.existsSync(clientQueuePath)
    ? clientQueuePath
    : safeId === 'speakloop'
      ? path.join(ROOT, 'data', 'content-queue.mjs')
      : null;
  if (!queuePath) {
    throw new Error(`Client "${safeId}" is missing queue.mjs`);
  }
  const queueMod = await import(pathToFileURL(queuePath).href);
  const queue = queueMod.CONTENT_QUEUE || [];

  const clientDecksPath = path.join(clientDir, 'decks.mjs');
  const decksPath = fs.existsSync(clientDecksPath)
    ? clientDecksPath
    : safeId === 'speakloop'
      ? path.join(ROOT, 'data', 'curated-decks.mjs')
      : null;
  const decks = decksPath ? (await import(pathToFileURL(decksPath).href)).CURATED_DECKS || [] : [];

  return { id: safeId, dir: clientDir, brand, queue, decks };
}
