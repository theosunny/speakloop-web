import fs from 'node:fs';

/**
 * Extracts exact UTF-8 byte-offset Bluesky RichText facets for URLs and #hashtags
 * (including multi-byte Japanese/Chinese hashtags like #英語学習).
 */
export function extractBlueskyFacets(text) {
  const facets = [];
  const utf8ByteOffset = (charIdx) => Buffer.byteLength(text.slice(0, charIdx), 'utf8');

  // 1. HTTPS URLs
  for (const m of text.matchAll(/https?:\/\/[^\s<>()]+/g)) {
    const raw = m[0].replace(/[.,!?;:]+$/, '');
    const byteStart = utf8ByteOffset(m.index);
    const byteEnd = byteStart + Buffer.byteLength(raw, 'utf8');
    facets.push({
      index: { byteStart, byteEnd },
      features: [{ $type: 'app.bsky.richtext.facet#link', uri: raw }],
    });
  }

  // 2. Hashtags (Latin + Japanese + CJK)
  for (const m of text.matchAll(/(^|\s)(#[\p{L}\p{N}_]+)/gu)) {
    const tagWithHash = m[2];
    const startChar = m.index + m[1].length;
    const byteStart = utf8ByteOffset(startChar);
    const byteEnd = byteStart + Buffer.byteLength(tagWithHash, 'utf8');
    facets.push({
      index: { byteStart, byteEnd },
      features: [{ $type: 'app.bsky.richtext.facet#tag', tag: tagWithHash.slice(1) }],
    });
  }

  return facets.sort((a, b) => a.index.byteStart - b.index.byteStart);
}

export function isBlueskyConfigured(env = process.env) {
  return Boolean(env.BLUESKY_HANDLE?.trim() && env.BLUESKY_APP_PASSWORD?.trim());
}

/**
 * Publishes an image + rich-text post to Bluesky via Official ATProto API.
 */
export async function publishToBluesky({ text, imagePath, altText, lang = 'en', env = process.env }) {
  if (!isBlueskyConfigured(env)) {
    return { skipped: true, reason: 'Missing BLUESKY_HANDLE or BLUESKY_APP_PASSWORD' };
  }
  const service = (env.BLUESKY_SERVICE || 'https://bsky.social').replace(/\/+$/, '');
  const sessionRes = await fetch(`${service}/xrpc/com.atproto.server.createSession`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: env.BLUESKY_HANDLE.trim(),
      password: env.BLUESKY_APP_PASSWORD.trim(),
    }),
  });
  const session = await sessionRes.json().catch(() => null);
  if (!sessionRes.ok || !session?.accessJwt || !session?.did) {
    throw new Error(`Bluesky login failed (${sessionRes.status}): ${JSON.stringify(session)}`);
  }

  let embed;
  if (imagePath && fs.existsSync(imagePath)) {
    const imgBuf = fs.readFileSync(imagePath);
    const blobRes = await fetch(`${service}/xrpc/com.atproto.repo.uploadBlob`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessJwt}`,
        'Content-Type': 'image/png',
      },
      body: imgBuf,
    });
    const blobJson = await blobRes.json().catch(() => null);
    if (!blobRes.ok || !blobJson?.blob) {
      throw new Error(`Bluesky image upload failed (${blobRes.status}): ${JSON.stringify(blobJson)}`);
    }
    embed = {
      $type: 'app.bsky.embed.images',
      images: [
        {
          alt: String(altText || 'SpeakLoop spoken chunk comparison card').slice(0, 900),
          image: blobJson.blob,
          aspectRatio: { width: 1200, height: 675 },
        },
      ],
    };
  }

  // Bluesky enforces a 300-grapheme post limit
  const safeText = text.length > 298 ? `${text.slice(0, 295)}…` : text;
  const record = {
    $type: 'app.bsky.feed.post',
    text: safeText,
    facets: extractBlueskyFacets(safeText),
    langs: [lang === 'ja' ? 'ja' : 'en'],
    createdAt: new Date().toISOString(),
    ...(embed ? { embed } : {}),
  };

  const postRes = await fetch(`${service}/xrpc/com.atproto.repo.createRecord`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.accessJwt}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      repo: session.did,
      collection: 'app.bsky.feed.post',
      record,
    }),
  });
  const postJson = await postRes.json().catch(() => null);
  if (!postRes.ok || !postJson?.uri) {
    throw new Error(`Bluesky post failed (${postRes.status}): ${JSON.stringify(postJson)}`);
  }
  const rkey = postJson.uri.split('/').pop();
  return {
    skipped: false,
    uri: postJson.uri,
    url: `https://bsky.app/profile/${session.handle || env.BLUESKY_HANDLE.trim()}/post/${rkey}`,
  };
}
