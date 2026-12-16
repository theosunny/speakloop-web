import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

export function findChromeBinary() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`No Chrome/Chromium binary found. Tried: ${CHROME_CANDIDATES.join(', ')}`);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSocialCardHtml(item) {
  const isDark = item.theme === 'dark';
  const bg = isDark
    ? 'radial-gradient(circle at 80% 0%, #23232C 0%, #0B0B0E 65%)'
    : 'linear-gradient(180deg, #F8F9FB 0%, #ECEEF2 100%)';
  const cardBg = isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF';
  const cardBorder = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(17,17,20,0.09)';
  const ink = isDark ? '#FFFFFF' : '#111114';
  const inkMuted = isDark ? 'rgba(255,255,255,0.58)' : '#6B7280';
  const pillBg = isDark ? 'rgba(255,255,255,0.12)' : '#111114';
  const pillInk = '#FFFFFF';
  const chunkBg = isDark ? 'rgba(255,255,255,0.10)' : '#F2F2F6';
  const chunkBorder = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(17,17,20,0.12)';
  const badColor = isDark ? '#F87171' : '#DC2626';
  const goodColor = isDark ? '#4ADE80' : '#15803D';

  const isJa = item.locale === 'ja';
  const badLabel = isJa ? '教科書の硬い表現' : 'Stiff Textbook';
  const goodLabel = isJa ? 'ネイティブの自然な表現' : 'Natural Spoken';

  return `<!DOCTYPE html>
<html lang="${isJa ? 'ja' : 'en'}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px; height: 675px; overflow: hidden;
    background: ${bg}; color: ${ink};
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", "PingFang SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    width: 1200px; height: 675px;
    padding: 46px 56px 40px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .top-row { display: flex; align-items: center; justify-content: space-between; }
  .badge {
    display: inline-flex; align-items: center; gap: 10px;
    padding: 9px 20px; border-radius: 999px;
    background: ${pillBg}; color: ${pillInk};
    font-size: 19px; font-weight: 700; letter-spacing: 0.2px;
  }
  .stage-pill {
    font-size: 17px; font-weight: 700; color: ${inkMuted};
  }
  .panel {
    background: ${cardBg}; border: 1.5px solid ${cardBorder};
    border-radius: 26px; padding: 34px 38px;
    display: flex; flex-direction: column; gap: 22px;
  }
  .bad-row { display: flex; flex-direction: column; gap: 6px; }
  .row-label {
    font-size: 15px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase;
  }
  .bad-text {
    font-size: 24px; font-weight: 500; color: ${inkMuted};
    text-decoration: line-through; text-decoration-thickness: 2px;
    line-height: 1.35;
  }
  .divider { height: 1px; background: ${cardBorder}; }
  .good-row { display: flex; flex-direction: column; gap: 12px; }
  .good-text {
    font-size: 36px; font-weight: 800; color: ${ink};
    line-height: 1.26; letter-spacing: -0.6px;
  }
  .chunks { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 2px; }
  .chunk {
    background: ${chunkBg}; border: 1px solid ${chunkBorder};
    border-radius: 12px; padding: 8px 16px;
    font-size: 20px; font-weight: 700; color: ${ink};
  }
  .footer {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 18px; color: ${inkMuted}; font-weight: 600;
  }
  .tip { max-width: 780px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .brand { font-weight: 800; color: ${ink}; }
</style>
</head>
<body>
  <div class="canvas">
    <div class="top-row">
      <div class="badge">${esc(item.badge)}</div>
      <div class="stage-pill">Shadow → Cloze → Blind Recall</div>
    </div>
    <div class="panel">
      <div class="bad-row">
        <div class="row-label" style="color:${badColor};">✕ ${badLabel}</div>
        <div class="bad-text">${esc(item.textbook)}</div>
      </div>
      <div class="divider"></div>
      <div class="good-row">
        <div class="row-label" style="color:${goodColor};">✓ ${goodLabel}</div>
        <div class="good-text">${esc(item.native)}</div>
        <div class="chunks">
          ${(item.chunks || []).map((c) => `<span class="chunk">${esc(c)}</span>`).join('')}
        </div>
      </div>
    </div>
    <div class="footer">
      <div class="tip">${esc(item.tip)}</div>
      <div class="brand">SpeakLoop · iOS</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Renders a crisp 1200x675 PNG card to outPath using Chrome's native --screenshot CLI
 * (works identically on macOS and Ubuntu GitHub Actions with zero CDP socket issues).
 */
export async function renderSocialCardPng(item, outPath) {
  const chromeBin = findChromeBinary();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'speakloop-card-'));
  const htmlPath = path.join(tmpDir, 'card.html');
  fs.writeFileSync(htmlPath, buildSocialCardHtml(item));
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  try {
    await execFileAsync(
      chromeBin,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--window-size=1200,675',
        '--virtual-time-budget=1500',
        `--user-data-dir=${path.join(tmpDir, 'profile')}`,
        `--screenshot=${outPath}`,
        `file://${htmlPath}`,
      ],
      { timeout: 30000 }
    );
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 1000) {
      throw new Error(`Chrome exited without producing PNG at ${outPath}`);
    }
    return outPath;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
