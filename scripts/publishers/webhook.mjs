import fs from 'node:fs';

export function isWebhookConfigured(env = process.env) {
  return Boolean(env.WEBHOOK_POST_URL?.trim());
}

/**
 * Generic JSON Webhook publisher for Postiz, Buffer, Make, Zapier, Discord, or Slack bridges.
 * Enables agency multi-client publishing without managing raw social passwords.
 */
export async function publishToWebhook({
  clientId,
  itemId,
  locale,
  text,
  targetUrl,
  imagePath,
  altText,
  env = process.env,
}) {
  if (!isWebhookConfigured(env)) {
    return { skipped: true, reason: 'Missing WEBHOOK_POST_URL' };
  }
  const url = env.WEBHOOK_POST_URL.trim();
  const headers = { 'Content-Type': 'application/json' };
  if (env.WEBHOOK_AUTH_TOKEN?.trim()) {
    headers.Authorization = `Bearer ${env.WEBHOOK_AUTH_TOKEN.trim()}`;
  }

  const payload = {
    clientId,
    itemId,
    locale,
    text,
    url: targetUrl,
    altText,
    imageBase64: imagePath && fs.existsSync(imagePath) ? fs.readFileSync(imagePath).toString('base64') : null,
    publishedAt: new Date().toISOString(),
  };

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Webhook post failed (${res.status}): ${body.slice(0, 300)}`);
  }
  return { skipped: false, status: res.status };
}
