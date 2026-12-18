import fs from 'node:fs';
import path from 'node:path';
import { loadClientConfig } from './lib/client-loader.mjs';
import { appendUtmParams } from './lib/utm.mjs';
import { publishToBluesky, isBlueskyConfigured } from './publishers/bluesky.mjs';
import { publishToWebhook, isWebhookConfigured } from './publishers/webhook.mjs';
import { publishToX, isXConfigured } from './publishers/x.mjs';
import {
  buildYouTubeShortMetadata,
  isYouTubeConfigured,
  publishToYouTubeShorts,
} from './publishers/youtube.mjs';
import { renderSocialCardPng } from './render-card.mjs';
import { renderVerticalShortVideo } from './render-video.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function parseArgs(argv) {
  const args = { client: 'speakloop', dryRun: false, locale: null, index: null, withVideo: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--with-video') args.withVideo = true;
    else if (a === '--client' && argv[i + 1]) args.client = argv[++i];
    else if (a === '--locale' && argv[i + 1]) args.locale = argv[++i];
    else if (a === '--index' && argv[i + 1]) args.index = Number(argv[++i]);
  }
  return args;
}

/**
 * Deterministic day-number rotation so GitHub Actions cron never needs stateful git commits
 * and automatically rotates items across locales without repeats.
 */
export function selectQueueItem({ queue, locale = null, index = null, now = new Date() } = {}) {
  const pool = locale ? queue.filter((x) => x.locale === locale) : queue;
  if (!pool || pool.length === 0) throw new Error(`No content items match locale=${locale}`);
  if (Number.isInteger(index) && index >= 0) {
    return pool[index % pool.length];
  }
  const epochDays = Math.floor(now.getTime() / 86400000);
  return pool[epochDays % pool.length];
}

export function buildPostPayload(item, brand = {}, channel = null) {
  const base = (brand.siteBaseUrl || 'https://theosunny.github.io/speakloop-web').replace(/\/+$/, '');
  const rawUrl = item.targetUrl || (item.deckSlug ? `${base}/decks/${item.deckSlug}/` : `${base}/`);
  const trackedUrl = channel
    ? appendUtmParams(rawUrl, {
        source: channel,
        medium: brand.defaultUtmMedium || 'social_auto',
        campaign: item.id,
      })
    : rawUrl;

  const text = item.postText.replace('{url}', trackedUrl);
  const altText =
    item.template === 'metric-tip'
      ? `${item.badge}. ${item.headline}. Problem: ${item.problem}. Solution: ${item.solution}.`
      : item.template === 'checklist'
        ? `${item.badge}. ${item.headline}. ${(item.steps || []).join(' / ')}`
        : `${item.badge}. Textbook: ${item.textbook}. Natural spoken: ${item.native}. Chunks: ${(item.chunks || []).join(' / ')}.`;

  return { rawUrl, trackedUrl, text, altText };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const client = await loadClientConfig(args.client);
  const item = selectQueueItem({ queue: client.queue, locale: args.locale, index: args.index });
  const preview = buildPostPayload(item, client.brand);

  const outDir = path.join(ROOT, 'out', client.id);
  const cardPath = path.join(outDir, `${item.id}.png`);
  await renderSocialCardPng(item, cardPath, client.brand);

  let videoInfo = null;
  if (args.withVideo) {
    const videoPath = path.join(outDir, `${item.id}-9x16.mp4`);
    videoInfo = await renderVerticalShortVideo(item, videoPath, client.brand);
  }

  console.log(`=== Automated Growth Distributor [${client.brand.name}] ===`);
  console.log(`Client:   ${client.id}`);
  console.log(`Item:     ${item.id} (${(item.locale || 'en').toUpperCase()} · template=${item.template || 'comparison'})`);
  console.log(`Base URL: ${preview.rawUrl}`);
  console.log(`Card PNG: ${cardPath} (${fs.statSync(cardPath).size} bytes)`);
  if (videoInfo) {
    console.log(
      `Video MP4: ${videoInfo.outMp4Path} (${fs.statSync(videoInfo.outMp4Path).size} bytes, voice=${videoInfo.hasVoiceAudio})`
    );
  }
  console.log('--- Post Copy (Preview) ---');
  console.log(preview.text);
  console.log('---------------------------');

  if (args.dryRun) {
    console.log(
      '[DRY RUN] Skipped live posting.',
      'X:', isXConfigured(),
      '| Bluesky:', isBlueskyConfigured(),
      '| YouTube:', isYouTubeConfigured(),
      '| Webhook:', isWebhookConfigured()
    );
    return;
  }

  const failures = [];

  try {
    const xPayload = buildPostPayload(item, client.brand, 'x');
    const xRes = await publishToX({ text: xPayload.text, imagePath: cardPath, altText: xPayload.altText });
    console.log('[X]', JSON.stringify(xRes));
  } catch (err) {
    console.error('[X] ERROR:', err.message);
    failures.push(`X: ${err.message}`);
  }

  try {
    const bskyPayload = buildPostPayload(item, client.brand, 'bsky');
    // Keep within Bluesky 300-grapheme hard cap; fall back to clean URL if UTM pushes over 300
    const safeBskyText = bskyPayload.text.length <= 298 ? bskyPayload.text : preview.text;
    const bskyRes = await publishToBluesky({
      text: safeBskyText,
      imagePath: cardPath,
      altText: bskyPayload.altText,
      lang: item.locale,
    });
    console.log('[Bluesky]', JSON.stringify(bskyRes));
  } catch (err) {
    console.error('[Bluesky] ERROR:', err.message);
    failures.push(`Bluesky: ${err.message}`);
  }

  try {
    const whPayload = buildPostPayload(item, client.brand, 'webhook');
    const whRes = await publishToWebhook({
      clientId: client.id,
      itemId: item.id,
      locale: item.locale,
      text: whPayload.text,
      targetUrl: whPayload.trackedUrl,
      imagePath: cardPath,
      altText: whPayload.altText,
    });
    console.log('[Webhook]', JSON.stringify(whRes));
  } catch (err) {
    console.error('[Webhook] ERROR:', err.message);
    failures.push(`Webhook: ${err.message}`);
  }

  if (videoInfo?.outMp4Path) {
    try {
      const ytPayload = buildPostPayload(item, client.brand, 'youtube_shorts');
      const ytMeta = buildYouTubeShortMetadata(item, ytPayload.trackedUrl, client.brand);
      const ytRes = await publishToYouTubeShorts({
        videoPath: videoInfo.outMp4Path,
        metadata: ytMeta,
      });
      console.log('[YouTube Shorts]', JSON.stringify(ytRes));
    } catch (err) {
      console.error('[YouTube Shorts] ERROR:', err.message);
      failures.push(`YouTube Shorts: ${err.message}`);
    }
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
