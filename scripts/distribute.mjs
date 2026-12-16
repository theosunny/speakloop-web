import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_QUEUE } from '../data/content-queue.mjs';
import { SITE_BASE_URL } from './lib/deck-codec.mjs';
import { publishToBluesky, isBlueskyConfigured } from './publishers/bluesky.mjs';
import { publishToX, isXConfigured } from './publishers/x.mjs';
import { renderSocialCardPng } from './render-card.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function parseArgs(argv) {
  const args = { dryRun: false, locale: null, index: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--locale' && argv[i + 1]) args.locale = argv[++i];
    else if (a === '--index' && argv[i + 1]) args.index = Number(argv[++i]);
  }
  return args;
}

/**
 * Deterministic day-number rotation so GitHub Actions cron never needs stateful git commits
 * and automatically alternates EN Global & JA Japan daily without repeats.
 */
export function selectQueueItem({ locale = null, index = null, now = new Date() } = {}) {
  const pool = locale ? CONTENT_QUEUE.filter((x) => x.locale === locale) : CONTENT_QUEUE;
  if (pool.length === 0) throw new Error(`No content items match locale=${locale}`);
  if (Number.isInteger(index) && index >= 0) {
    return pool[index % pool.length];
  }
  const epochDays = Math.floor(now.getTime() / 86400000);
  return pool[epochDays % pool.length];
}

export function buildPostPayload(item) {
  const deckUrl = `${SITE_BASE_URL}/decks/${item.deckSlug}/`;
  const text = item.postText.replace('{url}', deckUrl);
  const altText = `${item.badge}. Textbook: ${item.textbook}. Natural spoken: ${item.native}. Chunks: ${(item.chunks || []).join(' / ')}.`;
  return { deckUrl, text, altText };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const item = selectQueueItem({ locale: args.locale, index: args.index });
  const { deckUrl, text, altText } = buildPostPayload(item);

  const outDir = path.join(ROOT, 'out');
  const cardPath = path.join(outDir, `${item.id}.png`);
  await renderSocialCardPng(item, cardPath);

  console.log('=== SpeakLoop Automated Distributor ===');
  console.log(`Item:     ${item.id} (${item.locale.toUpperCase()})`);
  console.log(`Deck URL: ${deckUrl}`);
  console.log(`Card PNG: ${cardPath} (${fs.statSync(cardPath).size} bytes)`);
  console.log('--- Post Copy ---');
  console.log(text);
  console.log('-----------------');

  if (args.dryRun) {
    console.log('[DRY RUN] Skipped live posting. X configured:', isXConfigured(), '| Bluesky configured:', isBlueskyConfigured());
    return;
  }

  const failures = [];

  try {
    const xRes = await publishToX({ text, imagePath: cardPath, altText });
    console.log('[X]', JSON.stringify(xRes));
  } catch (err) {
    console.error('[X] ERROR:', err.message);
    failures.push(`X: ${err.message}`);
  }

  try {
    const bskyRes = await publishToBluesky({
      text,
      imagePath: cardPath,
      altText,
      lang: item.locale,
    });
    console.log('[Bluesky]', JSON.stringify(bskyRes));
  } catch (err) {
    console.error('[Bluesky] ERROR:', err.message);
    failures.push(`Bluesky: ${err.message}`);
  }

  if (failures.length > 0) {
    throw new Error(`One or more channels failed:\n${failures.join('\n')}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
