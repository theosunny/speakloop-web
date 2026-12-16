import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CURATED_DECKS } from '../data/curated-decks.mjs';
import { CONTENT_QUEUE } from '../data/content-queue.mjs';
import {
  decodeSharedDeck,
  encodeSharedDeck,
  extractDeckCode,
} from '../scripts/lib/deck-codec.mjs';
import { buildOAuth1Header, rfc3986Encode } from '../scripts/publishers/x.mjs';
import { extractBlueskyFacets } from '../scripts/publishers/bluesky.mjs';
import { buildPostPayload, selectQueueItem } from '../scripts/distribute.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('All curated decks encode and round-trip cleanly with wire-compatible SLDECK1 codes', () => {
  for (const deck of CURATED_DECKS) {
    const encoded = encodeSharedDeck(deck);
    assert.ok(encoded.code.startsWith('SLDECK1:'));
    assert.equal(extractDeckCode(encoded.webImportUrl), encoded.code);
    assert.equal(extractDeckCode(encoded.deepLink), encoded.code);
    const decoded = decodeSharedDeck(encoded.webImportUrl);
    assert.equal(decoded.title, deck.title);
    assert.equal(decoded.language, deck.language);
    assert.equal(decoded.cards.length, deck.cards.length);
  }
});

test('Content queue items reference valid curated decks and respect Bluesky 300-char limit', () => {
  const slugs = new Set(CURATED_DECKS.map((d) => d.slug));
  for (const item of CONTENT_QUEUE) {
    assert.ok(slugs.has(item.deckSlug), `Missing deckSlug: ${item.deckSlug}`);
    const { text, deckUrl } = buildPostPayload(item);
    assert.ok(text.includes(deckUrl));
    assert.ok(text.length <= 298, `Post ${item.id} too long (${text.length} chars)`);
  }

  const day1 = selectQueueItem({ now: new Date('2026-12-16T13:00:00Z') });
  const day2 = selectQueueItem({ now: new Date('2026-12-17T13:00:00Z') });
  assert.notEqual(day1.id, day2.id);
});

test('Bluesky facets compute exact UTF-8 byte offsets for Japanese hashtags and URLs', () => {
  const text = '英語会議の定番：\nhttps://theosunny.github.io/speakloop-web/decks/japan-global-work-english/\n#英語学習 #英会話';
  const facets = extractBlueskyFacets(text);
  assert.equal(facets.length, 3);
  const buf = Buffer.from(text, 'utf8');
  const sliced = facets.map((f) => buf.subarray(f.index.byteStart, f.index.byteEnd).toString('utf8'));
  assert.deepEqual(sliced, [
    'https://theosunny.github.io/speakloop-web/decks/japan-global-work-english/',
    '#英語学習',
    '#英会話',
  ]);
});

test('X OAuth 1.0a header encodes RFC 3986 characters and produces deterministic signature', () => {
  assert.equal(rfc3986Encode("a!b'c(d)e*f"), 'a%21b%27c%28d%29e%2Af');
  const h1 = buildOAuth1Header({
    method: 'POST',
    url: 'https://api.twitter.com/2/tweets',
    apiKey: 'ck',
    apiSecret: 'cs',
    accessToken: 'at',
    accessSecret: 'as',
    timestamp: '1700000000',
    nonce: 'fixednonce123',
  });
  const h2 = buildOAuth1Header({
    method: 'POST',
    url: 'https://api.twitter.com/2/tweets',
    apiKey: 'ck',
    apiSecret: 'cs',
    accessToken: 'at',
    accessSecret: 'as',
    timestamp: '1700000000',
    nonce: 'fixednonce123',
  });
  assert.equal(h1, h2);
  assert.ok(h1.startsWith('OAuth '));
  assert.ok(h1.includes('oauth_signature='));
});

test('build-site generates landing page, universal import page, all deck pages, sitemap, and RSS', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-site.mjs')], { cwd: ROOT });
  const site = path.join(ROOT, 'site');
  assert.ok(fs.existsSync(path.join(site, 'index.html')));
  assert.ok(fs.existsSync(path.join(site, 'import/index.html')));
  assert.ok(fs.existsSync(path.join(site, 'decks/index.html')));
  assert.ok(fs.existsSync(path.join(site, 'sitemap.xml')));
  assert.ok(fs.existsSync(path.join(site, 'feed.xml')));
  for (const deck of CURATED_DECKS) {
    const html = fs.readFileSync(path.join(site, 'decks', deck.slug, 'index.html'), 'utf8');
    assert.ok(html.includes('SLDECK1:'), `Deck page ${deck.slug} missing SLDECK1 code`);
    assert.ok(html.includes('speakloop://import?deck='), `Deck page ${deck.slug} missing deep link`);
  }
});
