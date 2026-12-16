import crypto from 'node:crypto';
import fs from 'node:fs';

/**
 * RFC 3986 percent-encoding required by OAuth 1.0a (X / Twitter API).
 */
export function rfc3986Encode(str) {
  return encodeURIComponent(String(str)).replace(
    /[!'()*]/g,
    (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase()
  );
}

/**
 * Builds an OAuth 1.0a Authorization header (HMAC-SHA1) using Node's built-in crypto.
 */
export function buildOAuth1Header({
  method,
  url,
  apiKey,
  apiSecret,
  accessToken,
  accessSecret,
  extraParams = {},
  timestamp = Math.floor(Date.now() / 1000).toString(),
  nonce = crypto.randomBytes(16).toString('hex'),
}) {
  const parsed = new URL(url);
  const baseUrl = `${parsed.origin}${parsed.pathname}`;
  const oauthParams = {
    oauth_consumer_key: apiKey,
    oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: timestamp,
    oauth_token: accessToken,
    oauth_version: '1.0',
  };

  const allParams = [];
  for (const [k, v] of parsed.searchParams.entries()) allParams.push([k, v]);
  for (const [k, v] of Object.entries(extraParams)) allParams.push([k, String(v)]);
  for (const [k, v] of Object.entries(oauthParams)) allParams.push([k, v]);

  const normalized = allParams
    .map(([k, v]) => [rfc3986Encode(k), rfc3986Encode(v)])
    .sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');

  const baseString = [
    method.toUpperCase(),
    rfc3986Encode(baseUrl),
    rfc3986Encode(normalized),
  ].join('&');

  const signingKey = `${rfc3986Encode(apiSecret)}&${rfc3986Encode(accessSecret)}`;
  const signature = crypto.createHmac('sha1', signingKey).update(baseString).digest('base64');

  const headerParams = { ...oauthParams, oauth_signature: signature };
  return (
    'OAuth ' +
    Object.keys(headerParams)
      .sort()
      .map((k) => `${rfc3986Encode(k)}="${rfc3986Encode(headerParams[k])}"`)
      .join(', ')
  );
}

export function isXConfigured(env = process.env) {
  return Boolean(
    env.X_API_KEY?.trim() &&
      env.X_API_SECRET?.trim() &&
      env.X_ACCESS_TOKEN?.trim() &&
      env.X_ACCESS_SECRET?.trim()
  );
}

/**
 * Publishes an image + text post to X (Twitter) using Official API v1.1 Media Upload + v2 Tweets.
 */
export async function publishToX({ text, imagePath, altText, env = process.env }) {
  if (!isXConfigured(env)) {
    return { skipped: true, reason: 'Missing X_API_KEY/X_API_SECRET/X_ACCESS_TOKEN/X_ACCESS_SECRET' };
  }
  const creds = {
    apiKey: env.X_API_KEY.trim(),
    apiSecret: env.X_API_SECRET.trim(),
    accessToken: env.X_ACCESS_TOKEN.trim(),
    accessSecret: env.X_ACCESS_SECRET.trim(),
  };

  let mediaId = null;
  if (imagePath && fs.existsSync(imagePath)) {
    const uploadUrl = 'https://upload.twitter.com/1.1/media/upload.json';
    const authHeader = buildOAuth1Header({ method: 'POST', url: uploadUrl, ...creds });
    const form = new FormData();
    const buf = fs.readFileSync(imagePath);
    form.append('media', new Blob([buf], { type: 'image/png' }), 'card.png');

    const upRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: { Authorization: authHeader },
      body: form,
    });
    const upJson = await upRes.json().catch(() => null);
    if (!upRes.ok || !upJson?.media_id_string) {
      throw new Error(`X media upload failed (${upRes.status}): ${JSON.stringify(upJson)}`);
    }
    mediaId = upJson.media_id_string;

    // Attach accessibility alt text (best-effort)
    if (altText) {
      const metaUrl = 'https://upload.twitter.com/1.1/media/metadata/create.json';
      await fetch(metaUrl, {
        method: 'POST',
        headers: {
          Authorization: buildOAuth1Header({ method: 'POST', url: metaUrl, ...creds }),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          media_id: mediaId,
          alt_text: { text: String(altText).slice(0, 900) },
        }),
      }).catch(() => {});
    }
  }

  const tweetUrl = 'https://api.twitter.com/2/tweets';
  const payload = mediaId ? { text, media: { media_ids: [mediaId] } } : { text };
  const tweetRes = await fetch(tweetUrl, {
    method: 'POST',
    headers: {
      Authorization: buildOAuth1Header({ method: 'POST', url: tweetUrl, ...creds }),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const tweetJson = await tweetRes.json().catch(() => null);
  if (!tweetRes.ok || !tweetJson?.data?.id) {
    throw new Error(`X tweet post failed (${tweetRes.status}): ${JSON.stringify(tweetJson)}`);
  }
  return {
    skipped: false,
    tweetId: tweetJson.data.id,
    url: `https://x.com/i/status/${tweetJson.data.id}`,
  };
}
