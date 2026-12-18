/**
 * One-time local helper to obtain a YouTube Data API v3 refresh_token via localhost OAuth 2.0.
 *
 * Usage:
 *   YOUTUBE_CLIENT_ID=... YOUTUBE_CLIENT_SECRET=... node scripts/youtube-auth.mjs
 */
import http from 'node:http';
import { execFile } from 'node:child_process';

const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
if (!clientId || !clientSecret) {
  console.error('Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET first.');
  process.exit(1);
}

const PORT = 48192;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/oauth2callback`;
const SCOPE = 'https://www.googleapis.com/auth/youtube.upload';

const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
  }).toString();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  if (url.pathname !== '/oauth2callback') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const code = url.searchParams.get('code');
  const err = url.searchParams.get('error');
  if (err || !code) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end(`Authorization failed: ${err || 'missing code'}`);
    server.close();
    process.exit(1);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });
    const json = await tokenRes.json();
    if (!tokenRes.ok || !json.refresh_token) {
      throw new Error(`Token exchange failed: ${JSON.stringify(json)}`);
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h2>✅ YouTube Upload Authorized! You can close this tab and check your terminal.</h2>');

    console.log('\n✅ Success! Run these 3 commands to save secrets to GitHub Actions:\n');
    console.log(`printf '%s' "$YOUTUBE_CLIENT_ID" | gh secret set YOUTUBE_CLIENT_ID -R theosunny/speakloop-web`);
    console.log(`printf '%s' "$YOUTUBE_CLIENT_SECRET" | gh secret set YOUTUBE_CLIENT_SECRET -R theosunny/speakloop-web`);
    console.log(`printf '%s' "${json.refresh_token}" | gh secret set YOUTUBE_REFRESH_TOKEN -R theosunny/speakloop-web`);
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end(String(e.message || e));
    console.error(e);
  } finally {
    server.close();
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('Opening Google OAuth consent screen in your browser...');
  console.log(authUrl);
  if (process.platform === 'darwin') {
    execFile('open', [authUrl], () => {});
  }
});
