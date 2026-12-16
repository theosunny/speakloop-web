import fs from 'node:fs';
import path from 'node:path';
import { CURATED_DECKS } from '../data/curated-decks.mjs';
import {
  APP_STORE_URL,
  encodeSharedDeck,
  SITE_BASE_URL,
} from './lib/deck-codec.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SITE_DIR = path.join(ROOT, 'site');

fs.rmSync(SITE_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(SITE_DIR, 'import'), { recursive: true });
fs.mkdirSync(path.join(SITE_DIR, 'decks'), { recursive: true });

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SHARED_CSS = `
:root {
  --bg: #F5F5F7;
  --surface: #FFFFFF;
  --subtle: #F0F0F4;
  --ink: #111114;
  --ink2: #4B4F5A;
  --muted: #7B808C;
  --border: rgba(17, 17, 20, 0.09);
  --accent: #111114;
  --good: #15803D;
  --good-bg: #DCFCE7;
  --warn-bg: #FEF3C7;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  background: var(--bg);
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Hiragino Sans", "PingFang SC", "Helvetica Neue", sans-serif;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
a { color: inherit; text-decoration: none; }
.wrap { max-width: 960px; margin: 0 auto; padding: 0 20px; }
.nav {
  position: sticky; top: 0; z-index: 20;
  background: rgba(245, 245, 247, 0.85);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border-bottom: 1px solid var(--border);
}
.nav-inner {
  max-width: 960px; margin: 0 auto; padding: 14px 20px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 17px; letter-spacing: -0.3px; }
.brand-mark {
  width: 30px; height: 30px; border-radius: 8px; background: #111114; color: #fff;
  display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 800;
}
.nav-links { display: flex; align-items: center; gap: 14px; font-size: 14px; font-weight: 600; color: var(--ink2); }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 12px 20px; border-radius: 12px; font-weight: 700; font-size: 14.5px;
  border: 1px solid transparent; cursor: pointer; transition: opacity .15s, transform .15s;
}
.btn:hover { opacity: 0.88; }
.btn-primary { background: var(--accent); color: #fff; }
.btn-secondary { background: var(--surface); color: var(--ink); border-color: var(--border); }
.btn-sm { padding: 8px 14px; font-size: 13px; border-radius: 10px; }
.pill {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 12px; border-radius: 999px; background: var(--subtle);
  color: var(--ink2); font-size: 12.5px; font-weight: 700;
}
.card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 18px; padding: 22px;
  box-shadow: 0 6px 24px rgba(17, 17, 20, 0.04);
}
.hero { padding: 64px 0 40px; text-align: center; }
.hero h1 { font-size: clamp(32px, 5.5vw, 52px); font-weight: 850; line-height: 1.12; letter-spacing: -1.2px; margin: 16px auto; max-width: 760px; }
.hero p { font-size: clamp(16px, 2.2vw, 19px); color: var(--ink2); max-width: 620px; margin: 0 auto 28px; }
.cta-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
.grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin: 28px 0; }
.grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; margin: 24px 0; }
.section-title { font-size: 24px; font-weight: 800; letter-spacing: -0.5px; margin: 40px 0 8px; }
.section-sub { font-size: 15px; color: var(--ink2); margin-bottom: 18px; }
.phrase-item {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 14px; padding: 16px 18px; display: flex; gap: 12px; align-items: flex-start;
}
.phrase-num { font-size: 13px; font-weight: 800; color: var(--muted); min-width: 24px; padding-top: 2px; }
.phrase-en { font-size: 16.5px; font-weight: 750; color: var(--ink); line-height: 1.4; }
.phrase-meaning { font-size: 14px; color: var(--ink2); margin-top: 4px; }
.phrase-note { font-size: 12.5px; color: var(--muted); margin-top: 6px; }
.key-tag {
  display: inline-block; margin-top: 8px; padding: 3px 9px; border-radius: 999px;
  background: var(--subtle); font-size: 12px; font-weight: 700; color: var(--ink);
}
.footer {
  margin-top: 64px; padding: 28px 0 44px; border-top: 1px solid var(--border);
  color: var(--muted); font-size: 13px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px;
}
@media (max-width: 600px) {
  .hero { padding: 40px 0 28px; }
  .nav-links .hide-sm { display: none; }
}
`;

function renderLayout({ title, description, canonicalPath, lang = 'en', bodyHtml, ogImage }) {
  const canonicalUrl = `${SITE_BASE_URL}${canonicalPath}`;
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  ${ogImage ? `<meta property="og:image" content="${esc(ogImage)}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <link rel="alternate" type="application/rss+xml" title="SpeakLoop Spoken Decks" href="${SITE_BASE_URL}/feed.xml" />
  <style>${SHARED_CSS}</style>
</head>
<body>
  <header class="nav">
    <div class="nav-inner">
      <a class="brand" href="${SITE_BASE_URL}/">
        <span class="brand-mark">SL</span>
        <span>SpeakLoop</span>
      </a>
      <nav class="nav-links">
        <a class="hide-sm" href="${SITE_BASE_URL}/decks/">Decks</a>
        <a class="hide-sm" href="${SITE_BASE_URL}/import/">Import</a>
        <a class="btn btn-primary btn-sm" href="${APP_STORE_URL}" target="_blank" rel="noopener">App Store</a>
      </nav>
    </div>
  </header>
  <main class="wrap">
    ${bodyHtml}
    <footer class="footer">
      <div>© ${new Date().getFullYear()} SpeakLoop · Speak Whole Sentences in EN / JA / FR / ZH</div>
      <div style="display:flex;gap:16px;flex-wrap:wrap">
        <a href="${SITE_BASE_URL}/decks/">Curated Decks</a>
        <a href="${SITE_BASE_URL}/import/">Import Deck</a>
        <a href="https://theosunny.github.io/speakloop-legal/privacy.html" target="_blank" rel="noopener">Privacy</a>
        <a href="https://theosunny.github.io/speakloop-legal/support.html" target="_blank" rel="noopener">Support</a>
      </div>
    </footer>
  </main>
  <script>
    (function () {
      var p = new URLSearchParams(window.location.search);
      var src = (p.get('utm_source') || '').replace(/[^a-zA-Z0-9_-]/g, '');
      var cmp = (p.get('utm_campaign') || '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!src && !cmp) return;
      var ct = [src, cmp].filter(Boolean).join('_').slice(0, 40);
      document.querySelectorAll('a[href*="apps.apple.com"]').forEach(function (a) {
        try {
          var u = new URL(a.href);
          u.searchParams.set('ct', ct);
          u.searchParams.set('mt', '8');
          a.href = u.toString();
        } catch (e) {}
      });
    })();
  </script>
</body>
</html>`;
}

// 1. Pre-encode all curated decks so every page has live SLDECK1 + deepLink + webImportUrl
const encodedDecks = CURATED_DECKS.map((deck) => ({
  ...deck,
  encoded: encodeSharedDeck(deck),
}));

// 2. Render each dedicated SEO Deck Page (/decks/<slug>/index.html)
for (const deck of encodedDecks) {
  const deckDir = path.join(SITE_DIR, 'decks', deck.slug);
  fs.mkdirSync(deckDir, { recursive: true });
  const isJa = deck.locale === 'ja';

  const bodyHtml = `
    <section style="padding: 36px 0 18px;">
      <a href="${SITE_BASE_URL}/decks/" style="font-size:13.5px;font-weight:700;color:var(--muted);">← ${isJa ? 'すべてのフレーズ集へ' : 'All Curated Spoken Decks'}</a>
      <div style="margin-top:16px;"><span class="pill">${esc(deck.badge)}</span></div>
      <h1 style="font-size:clamp(26px,4.5vw,38px);font-weight:850;letter-spacing:-0.8px;line-height:1.18;margin:14px 0 10px;">${esc(deck.title)}</h1>
      <p style="font-size:16px;color:var(--ink2);max-width:680px;">${esc(deck.description)}</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:22px;">
        <a class="btn btn-primary" href="${esc(deck.encoded.deepLink)}">
          ${isJa ? `SpeakLoop で ${deck.cards.length} 文を一括インポート` : `Open All ${deck.cards.length} Phrases in SpeakLoop`}
        </a>
        <button class="btn btn-secondary" id="copyCodeBtn" type="button">
          ${isJa ? 'インポートコードをコピー' : 'Copy Deck Code'}
        </button>
        <a class="btn btn-secondary" href="${APP_STORE_URL}" target="_blank" rel="noopener">
          ${isJa ? 'App Store で無料入手' : 'Get SpeakLoop on iOS'}
        </a>
      </div>
      <p id="copyHint" style="font-size:12.5px;color:var(--muted);margin-top:10px;">
        ${isJa ? '※ iPhone に SpeakLoop が入っていればワンタップでインポート画面が開きます。' : 'Tap "Open in SpeakLoop" on iPhone to import directly, or paste the copied code in Notebook → Import Deck.'}
      </p>
    </section>

    <section style="display:flex;flex-direction:column;gap:12px;margin-top:16px;">
      ${deck.cards
        .map(
          (c, i) => `
        <article class="phrase-item">
          <div class="phrase-num">${i + 1}.</div>
          <div style="flex:1;min-width:0;">
            <div class="phrase-en">${esc(c.english)}</div>
            <div class="phrase-meaning">${esc(c.meaning)}</div>
            ${c.keyPhrase ? `<span class="key-tag">${esc(c.keyPhrase)}</span>` : ''}
            ${c.notes ? `<div class="phrase-note">${esc(c.notes)}</div>` : ''}
          </div>
        </article>`
        )
        .join('\n')}
    </section>

    <section class="card" style="margin-top:28px;text-align:center;">
      <h2 style="font-size:20px;font-weight:800;margin-bottom:8px;">
        ${isJa ? '読むだけで終わらせない：3ステップ暗唱で口に覚えさせる' : 'Don’t just read them — lock them in with 3-Stage Blind Recall'}
      </h2>
      <p style="font-size:14.5px;color:var(--ink2);max-width:560px;margin:0 auto 18px;">
        ${isJa ? '1回目シャドーイング → 2回目重要語塊の穴埋め → 3回目日本語のみを見て暗唱。18種のネイティブ音声＆エビングハウス復習付き。' : 'Pass 1 Shadowing → Pass 2 Core-Chunk Cloze → Pass 3 Full Blind Recall from memory. 18 authentic neural voices & Ebbinghaus review built in.'}
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${esc(deck.encoded.deepLink)}">${isJa ? 'SpeakLoop で練習開始' : 'Import into SpeakLoop'}</a>
        <a class="btn btn-secondary" href="${APP_STORE_URL}" target="_blank" rel="noopener">App Store</a>
      </div>
    </section>

    <script>
      const DECK_CODE = ${JSON.stringify(deck.encoded.code)};
      document.getElementById('copyCodeBtn').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(DECK_CODE);
          document.getElementById('copyCodeBtn').textContent = ${JSON.stringify(isJa ? 'コピーしました！' : 'Copied SLDECK1 Code!')};
        } catch {
          prompt('Copy deck code:', DECK_CODE);
        }
      });
    </script>
  `;

  fs.writeFileSync(
    path.join(deckDir, 'index.html'),
    renderLayout({
      title: `${deck.title} | SpeakLoop`,
      description: deck.description,
      canonicalPath: `/decks/${deck.slug}/`,
      lang: deck.locale,
      bodyHtml,
    })
  );
}

// 3. Render Curated Decks Index (/decks/index.html)
const decksIndexHtml = `
  <section style="padding: 40px 0 12px;">
    <span class="pill">Free Curated Spoken Decks · 1-Tap Import</span>
    <h1 style="font-size:clamp(28px,5vw,42px);font-weight:850;letter-spacing:-1px;margin:14px 0 10px;">SpeakLoop Curated Decks</h1>
    <p style="font-size:16px;color:var(--ink2);max-width:640px;">Real-world spoken sentences broken into natural chunks. Import any deck into SpeakLoop in 1 tap and train with 3-stage blind recall.</p>
  </section>
  <section class="grid-2">
    ${encodedDecks
      .map(
        (d) => `
      <a class="card" href="${SITE_BASE_URL}/decks/${d.slug}/" style="display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span class="pill">${esc(d.badge)}</span>
          <span style="font-size:12.5px;font-weight:700;color:var(--muted);">${d.cards.length} phrases</span>
        </div>
        <h2 style="font-size:19px;font-weight:800;line-height:1.3;">${esc(d.title)}</h2>
        <p style="font-size:14px;color:var(--ink2);flex:1;">${esc(d.description)}</p>
        <div style="font-size:13.5px;font-weight:700;color:var(--ink);margin-top:4px;">Preview & Import →</div>
      </a>`
      )
      .join('\n')}
  </section>
`;

fs.writeFileSync(
  path.join(SITE_DIR, 'decks', 'index.html'),
  renderLayout({
    title: 'Curated Spoken Decks | SpeakLoop',
    description: 'Free real-world spoken English & business decks ready for 1-tap import into SpeakLoop.',
    canonicalPath: '/decks/',
    bodyHtml: decksIndexHtml,
  })
);

// 4. Render Universal Smart Deck Import Redirect Page (/import/index.html)
const importPageHtml = `
  <section style="padding: 36px 0 12px;">
    <span class="pill">SpeakLoop Universal Deck Import</span>
    <h1 id="deckTitle" style="font-size:clamp(26px,4.5vw,38px);font-weight:850;letter-spacing:-0.8px;margin:14px 0 8px;">Import Spoken Deck</h1>
    <p id="deckMeta" style="font-size:15px;color:var(--ink2);">Paste or open a shared SpeakLoop deck link to preview and launch directly in the iOS app.</p>
  </section>

  <section id="actionBar" style="display:none;flex-wrap:wrap;gap:10px;margin:18px 0 22px;">
    <a id="openAppBtn" class="btn btn-primary" href="#">Open in SpeakLoop App</a>
    <button id="copyBtn" class="btn btn-secondary" type="button">Copy Deck Code</button>
    <a class="btn btn-secondary" href="${APP_STORE_URL}" target="_blank" rel="noopener">Get SpeakLoop on App Store</a>
  </section>

  <section id="pasteCard" class="card" style="margin:18px 0;display:none;">
    <label for="manualInput" style="display:block;font-size:13.5px;font-weight:700;margin-bottom:8px;">Paste SLDECK1 code or shared message</label>
    <textarea id="manualInput" rows="4" style="width:100%;padding:12px;border-radius:12px;border:1px solid var(--border);font:inherit;font-size:13.5px;" placeholder="SLDECK1:..."></textarea>
    <div style="margin-top:10px;">
      <button id="decodeBtn" class="btn btn-primary btn-sm" type="button">Preview Deck</button>
    </div>
  </section>

  <div id="errBox" style="display:none;background:#FEE2E2;color:#B91C1C;padding:12px 16px;border-radius:12px;font-size:14px;font-weight:600;margin-bottom:16px;"></div>
  <section id="cardsList" style="display:flex;flex-direction:column;gap:10px;"></section>

  <script>
    const FLAGS = { en: '🇺🇸 English', ja: '🇯🇵 Japanese', fr: '🇫🇷 French', zh: '🇨🇳 Chinese' };
    function b64urlToUtf8(b64url) {
      let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    }
    function extractCode(raw) {
      if (!raw) return null;
      let s = raw.trim();
      const q = s.match(/[?&]deck=([^&\\s]+)/i);
      if (q && q[1]) { try { s = decodeURIComponent(q[1]); } catch {} }
      const m = s.match(/SLDECK1:[A-Za-z0-9_-]{8,}/);
      return m ? m[0] : null;
    }
    function escapeHtml(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    }
    function renderFromInput(raw) {
      const errBox = document.getElementById('errBox');
      const cardsList = document.getElementById('cardsList');
      const actionBar = document.getElementById('actionBar');
      errBox.style.display = 'none';
      cardsList.innerHTML = '';
      const code = extractCode(raw);
      if (!code) {
        document.getElementById('pasteCard').style.display = 'block';
        if (raw && raw.trim()) {
          errBox.textContent = 'No valid SpeakLoop deck code (SLDECK1:...) found.';
          errBox.style.display = 'block';
        }
        return;
      }
      try {
        const parsed = JSON.parse(b64urlToUtf8(code.slice(8)));
        if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.c) || parsed.c.length === 0) {
          throw new Error('Malformed deck payload.');
        }
        document.getElementById('deckTitle').textContent = parsed.t || 'Shared Spoken Deck';
        const author = parsed.a ? ' · Curated by ' + parsed.a : '';
        document.getElementById('deckMeta').textContent = (FLAGS[parsed.l] || parsed.l) + ' · ' + parsed.c.length + ' sentences' + author;
        const deepLink = 'speakloop://import?deck=' + encodeURIComponent(code);
        document.getElementById('openAppBtn').href = deepLink;
        document.getElementById('copyBtn').onclick = async () => {
          try {
            await navigator.clipboard.writeText(code);
            document.getElementById('copyBtn').textContent = 'Copied!';
          } catch { prompt('Copy deck code:', code); }
        };
        actionBar.style.display = 'flex';
        cardsList.innerHTML = parsed.c.map((row, idx) =>
          '<article class="phrase-item"><div class="phrase-num">' + (idx + 1) + '.</div><div style="flex:1;min-width:0;">' +
          '<div class="phrase-en">' + escapeHtml(row[0]) + '</div>' +
          (row[1] ? '<div class="phrase-meaning">' + escapeHtml(row[1]) + '</div>' : '') +
          (row[3] ? '<span class="key-tag">' + escapeHtml(row[3]) + '</span>' : '') +
          (row[4] ? '<div class="phrase-note">' + escapeHtml(row[4]) + '</div>' : '') +
          '</div></article>'
        ).join('');
      } catch (e) {
        document.getElementById('pasteCard').style.display = 'block';
        errBox.textContent = 'Could not decode deck: ' + (e.message || 'Invalid code');
        errBox.style.display = 'block';
      }
    }
    const params = new URLSearchParams(window.location.search);
    const initial = params.get('deck') || window.location.hash.replace(/^#/, '');
    if (initial) {
      renderFromInput(initial);
    } else {
      document.getElementById('pasteCard').style.display = 'block';
    }
    document.getElementById('decodeBtn').addEventListener('click', () => {
      renderFromInput(document.getElementById('manualInput').value);
    });
  </script>
`;

fs.writeFileSync(
  path.join(SITE_DIR, 'import', 'index.html'),
  renderLayout({
    title: 'Import Spoken Deck | SpeakLoop',
    description: 'Preview and import shared SpeakLoop spoken sentence decks in 1 tap.',
    canonicalPath: '/import/',
    bodyHtml: importPageHtml,
  })
);

// 5. Render Global Landing Page (/index.html)
const landingHtml = `
  <section class="hero">
    <span class="pill">iOS · English · 日本語 · Français · 中文</span>
    <h1>Speak Whole Sentences.<br/>Not Isolated Words.</h1>
    <p>Turn the phrases you actually want to say into muscle memory with natural chunks, 3-stage blind recall, 18 authentic neural voices, and Ebbinghaus review.</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="${APP_STORE_URL}" target="_blank" rel="noopener">Download Free on App Store</a>
      <a class="btn btn-secondary" href="${SITE_BASE_URL}/decks/">Explore Free Decks →</a>
    </div>
  </section>

  <section class="grid-3">
    <div class="card">
      <span class="pill">Pass 1 → Pass 2 → Pass 3</span>
      <h2 style="font-size:18px;font-weight:800;margin:12px 0 6px;">3-Stage Blind Recall</h2>
      <p style="font-size:14px;color:var(--ink2);">Shadow the full sentence first, fill hidden core chunks on pass 2, then speak completely blind from memory on pass 3.</p>
    </div>
    <div class="card">
      <span class="pill">18 Native Neural Voices</span>
      <h2 style="font-size:18px;font-weight:800;margin:12px 0 6px;">Natural Chunks & Speed Dial</h2>
      <p style="font-size:14px;color:var(--ink2);">Tap any chunk to hear native cadence, tap any word for dictionary usages, and adjust speed from 0.6× to 2.0× smoothly.</p>
    </div>
    <div class="card">
      <span class="pill">No Account Required</span>
      <h2 style="font-size:18px;font-weight:800;margin:12px 0 6px;">Shareable Decks & PDF</h2>
      <p style="font-size:14px;color:var(--ink2);">Start practicing offline immediately. Import community decks in 1 tap, export clean PDF booklets, and sync optionally.</p>
    </div>
  </section>

  <h2 class="section-title">Featured Spoken Decks</h2>
  <p class="section-sub">Click any deck to preview every sentence and import directly into SpeakLoop.</p>
  <section class="grid-2">
    ${encodedDecks
      .map(
        (d) => `
      <a class="card" href="${SITE_BASE_URL}/decks/${d.slug}/" style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="pill">${esc(d.badge)}</span>
          <span style="font-size:12px;font-weight:700;color:var(--muted);">${d.cards.length} sentences</span>
        </div>
        <h3 style="font-size:17.5px;font-weight:800;line-height:1.3;">${esc(d.title)}</h3>
        <p style="font-size:13.5px;color:var(--ink2);">${esc(d.description)}</p>
      </a>`
      )
      .join('\n')}
  </section>
`;

fs.writeFileSync(
  path.join(SITE_DIR, 'index.html'),
  renderLayout({
    title: 'SpeakLoop: Spoken Fluency — Practice Whole Sentences with 3-Stage Blind Recall',
    description:
      'Build real spoken fluency in English, Japanese, French, and Chinese with natural chunks, 3-stage blind recall, 18 neural voices, and shareable decks.',
    canonicalPath: '/',
    bodyHtml: landingHtml,
  })
);

// 6. SEO sitemap.xml, robots.txt, and RSS feed.xml
const todayIso = new Date().toISOString().slice(0, 10);
const urls = [
  `${SITE_BASE_URL}/`,
  `${SITE_BASE_URL}/decks/`,
  `${SITE_BASE_URL}/import/`,
  ...encodedDecks.map((d) => `${SITE_BASE_URL}/decks/${d.slug}/`),
];

fs.writeFileSync(
  path.join(SITE_DIR, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${esc(u)}</loc><lastmod>${todayIso}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`
);

fs.writeFileSync(
  path.join(SITE_DIR, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${SITE_BASE_URL}/sitemap.xml\n`
);

const rssItems = encodedDecks
  .map(
    (d) => `  <item>
    <title>${esc(d.title)}</title>
    <link>${SITE_BASE_URL}/decks/${d.slug}/</link>
    <guid>${SITE_BASE_URL}/decks/${d.slug}/</guid>
    <description>${esc(d.description)}</description>
    <pubDate>${new Date().toUTCString()}</pubDate>
  </item>`
  )
  .join('\n');

fs.writeFileSync(
  path.join(SITE_DIR, 'feed.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n  <title>SpeakLoop Spoken Fluency Decks</title>\n  <link>${SITE_BASE_URL}/</link>\n  <description>Natural spoken chunks and 1-tap decks for English, Japanese, French, and Chinese.</description>\n${rssItems}\n</channel>\n</rss>\n`
);

fs.writeFileSync(path.join(SITE_DIR, '.nojekyll'), '');

console.log(`Built SpeakLoop Web Hub (${urls.length} URLs, ${encodedDecks.length} curated decks) -> ${SITE_DIR}`);
