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

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolvePalette(item, brand = {}) {
  const isDark = item.theme === 'dark';
  const theme = brand.theme || {};
  return {
    isDark,
    bg: isDark
      ? theme.darkRadial || 'radial-gradient(circle at 80% 0%, #23232C 0%, #0B0B0E 65%)'
      : theme.lightLinear || 'linear-gradient(180deg, #F8F9FB 0%, #ECEEF2 100%)',
    cardBg: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(17,17,20,0.09)',
    ink: isDark ? '#FFFFFF' : '#111114',
    inkMuted: isDark ? 'rgba(255,255,255,0.60)' : '#6B7280',
    pillBg: isDark ? 'rgba(255,255,255,0.12)' : theme.accent || '#111114',
    pillInk: '#FFFFFF',
    chunkBg: isDark ? 'rgba(255,255,255,0.10)' : '#F2F2F6',
    chunkBorder: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(17,17,20,0.12)',
    badColor: isDark ? '#F87171' : '#DC2626',
    goodColor: isDark ? '#4ADE80' : '#15803D',
    accentColor: isDark ? '#93C5FD' : theme.accent || '#111114',
    footerBrand: brand.footerBrand || 'SpeakLoop · iOS',
  };
}

/**
 * Builds crisp 1200x675 HTML supporting 3 reusable client templates:
 * - 'comparison' (default): Stiff Textbook vs Natural Spoken + chunks
 * - 'metric-tip': Problem -> Actionable Solution -> Metric pill (ideal for SaaS/apps)
 * - 'checklist': 3-Step numbered framework card (ideal for B2B/creator playbooks)
 */
export function buildSocialCardHtml(item, brand = {}) {
  const p = resolvePalette(item, brand);
  const template = item.template || 'comparison';
  const isJa = item.locale === 'ja';

  let stageRight = 'Shadow → Cloze → Blind Recall';
  let panelHtml = '';

  if (template === 'metric-tip') {
    stageRight = item.metric || 'Growth Playbook';
    panelHtml = `
      <div style="display:flex;flex-direction:column;gap:18px;">
        <div style="font-size:38px;font-weight:850;line-height:1.18;letter-spacing:-0.8px;">${escHtml(item.headline || item.badge)}</div>
        <div class="divider"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div class="row-label" style="color:${p.badColor};">✕ Pain Point</div>
            <div style="font-size:21px;line-height:1.42;color:${p.inkMuted};font-weight:500;">${escHtml(item.problem || '')}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div class="row-label" style="color:${p.goodColor};">✓ What Works</div>
            <div style="font-size:21px;line-height:1.42;color:${p.ink};font-weight:650;">${escHtml(item.solution || '')}</div>
          </div>
        </div>
        ${
          item.metric
            ? `<div><span class="chunk" style="color:${p.goodColor};border-color:${p.goodColor}44;">★ ${escHtml(item.metric)}</span></div>`
            : ''
        }
      </div>`;
  } else if (template === 'checklist') {
    stageRight = `${(item.steps || []).length}-Step Framework`;
    panelHtml = `
      <div style="display:flex;flex-direction:column;gap:18px;">
        <div style="font-size:36px;font-weight:850;line-height:1.18;letter-spacing:-0.7px;">${escHtml(item.headline || item.badge)}</div>
        <div class="divider"></div>
        <div style="display:flex;flex-direction:column;gap:14px;">
          ${(item.steps || [])
            .slice(0, 4)
            .map(
              (step, idx) => `
            <div style="display:flex;align-items:flex-start;gap:14px;">
              <span style="min-width:34px;height:34px;border-radius:10px;background:${p.pillBg};color:${p.pillInk};display:inline-flex;align-items:center;justify-content:center;font-size:18px;font-weight:800;">${idx + 1}</span>
              <span style="font-size:23px;line-height:1.38;font-weight:650;color:${p.ink};">${escHtml(step)}</span>
            </div>`
            )
            .join('')}
        </div>
      </div>`;
  } else {
    const badLabel = isJa ? '教科書の硬い表現' : 'Stiff Textbook';
    const goodLabel = isJa ? 'ネイティブの自然な表現' : 'Natural Spoken';
    panelHtml = `
      <div class="bad-row">
        <div class="row-label" style="color:${p.badColor};">✕ ${badLabel}</div>
        <div class="bad-text">${escHtml(item.textbook)}</div>
      </div>
      <div class="divider"></div>
      <div class="good-row">
        <div class="row-label" style="color:${p.goodColor};">✓ ${goodLabel}</div>
        <div class="good-text">${escHtml(item.native)}</div>
        <div class="chunks">
          ${(item.chunks || []).map((c) => `<span class="chunk">${escHtml(c)}</span>`).join('')}
        </div>
      </div>`;
  }

  return `<!DOCTYPE html>
<html lang="${isJa ? 'ja' : 'en'}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px; height: 675px; overflow: hidden;
    background: ${p.bg}; color: ${p.ink};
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
    background: ${p.pillBg}; color: ${p.pillInk};
    font-size: 19px; font-weight: 700; letter-spacing: 0.2px;
  }
  .stage-pill { font-size: 17px; font-weight: 700; color: ${p.inkMuted}; }
  .panel {
    background: ${p.cardBg}; border: 1.5px solid ${p.cardBorder};
    border-radius: 26px; padding: 34px 38px;
    display: flex; flex-direction: column; gap: 22px;
  }
  .bad-row { display: flex; flex-direction: column; gap: 6px; }
  .row-label { font-size: 15px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase; }
  .bad-text {
    font-size: 24px; font-weight: 500; color: ${p.inkMuted};
    text-decoration: line-through; text-decoration-thickness: 2px; line-height: 1.35;
  }
  .divider { height: 1px; background: ${p.cardBorder}; }
  .good-row { display: flex; flex-direction: column; gap: 12px; }
  .good-text { font-size: 36px; font-weight: 800; color: ${p.ink}; line-height: 1.26; letter-spacing: -0.6px; }
  .chunks { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 2px; }
  .chunk {
    background: ${p.chunkBg}; border: 1px solid ${p.chunkBorder};
    border-radius: 12px; padding: 8px 16px;
    font-size: 20px; font-weight: 700; color: ${p.ink};
  }
  .footer {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 18px; color: ${p.inkMuted}; font-weight: 600;
  }
  .tip { max-width: 780px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .brand { font-weight: 800; color: ${p.ink}; }
</style>
</head>
<body>
  <div class="canvas">
    <div class="top-row">
      <div class="badge">${escHtml(item.badge)}</div>
      <div class="stage-pill">${escHtml(stageRight)}</div>
    </div>
    <div class="panel">${panelHtml}</div>
    <div class="footer">
      <div class="tip">${escHtml(item.tip)}</div>
      <div class="brand">${escHtml(p.footerBrand)}</div>
    </div>
  </div>
</body>
</html>`;
}

export async function renderHtmlToPng({ html, width, height, outPath }) {
  const chromeBin = findChromeBinary();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'speakloop-shot-'));
  const htmlPath = path.join(tmpDir, 'frame.html');
  fs.writeFileSync(htmlPath, html);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const maxAttempts = 3;
  let lastError = null;
  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const profileDir = path.join(tmpDir, `profile-${attempt}`);
      try {
        if (fs.existsSync(outPath)) fs.rmSync(outPath, { force: true });
        const { stderr } = await execFileAsync(
          chromeBin,
          [
            '--headless=new',
            '--no-sandbox',
            '--disable-gpu',
            '--disable-dev-shm-usage',
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-background-networking',
            '--disable-extensions',
            '--disable-sync',
            '--disable-crash-reporter',
            '--metrics-recording-only',
            '--mute-audio',
            '--hide-scrollbars',
            '--force-device-scale-factor=1',
            `--window-size=${width},${height}`,
            '--virtual-time-budget=1500',
            `--user-data-dir=${profileDir}`,
            `--screenshot=${outPath}`,
            `file://${htmlPath}`,
          ],
          { timeout: 45000 }
        );
        if (fs.existsSync(outPath) && fs.statSync(outPath).size >= 1000) {
          return outPath;
        }
        lastError = new Error(
          `Chrome exited without producing PNG at ${outPath} (attempt ${attempt}/${maxAttempts})${
            stderr ? `: ${stderr.trim().slice(0, 400)}` : ''
          }`
        );
      } catch (err) {
        lastError = err;
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
    throw lastError || new Error(`Chrome failed to render PNG at ${outPath}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function renderSocialCardPng(item, outPath, brand = {}) {
  return renderHtmlToPng({
    html: buildSocialCardHtml(item, brand),
    width: 1200,
    height: 675,
    outPath,
  });
}
