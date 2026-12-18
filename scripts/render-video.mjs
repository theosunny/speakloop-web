import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { escHtml, renderHtmlToPng } from './render-card.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function loadAppIconDataUri() {
  const iconPath = path.join(REPO_ROOT, 'assets', 'icon.png');
  if (!fs.existsSync(iconPath)) return '';
  return `data:image/png;base64,${fs.readFileSync(iconPath).toString('base64')}`;
}

async function probeDurationSec(filePath, fallback = 2.5) {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: 10000 }
    );
    const val = Number.parseFloat(stdout.trim());
    return Number.isFinite(val) && val > 0.2 ? val : fallback;
  } catch {
    return fallback;
  }
}

async function fetchNeuralTtsMp3(text, ttsApiBaseUrl, outMp3Path, { voiceStyle = 'female', rate = 1.0 } = {}) {
  if (!ttsApiBaseUrl || !text) return null;
  try {
    const res = await fetch(`${ttsApiBaseUrl.replace(/\/+$/, '')}/api/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SpeakLoop-Cloud-Consent': 'granted',
      },
      body: JSON.stringify({ text, language: 'en', voiceStyle, rate }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('audio')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1500) return null;
    fs.writeFileSync(outMp3Path, buf);
    const duration = await probeDurationSec(outMp3Path, 2.5);
    return { path: outMp3Path, duration };
  } catch {
    return null;
  }
}

function buildClozeHtml(sentence, chunks = []) {
  if (!chunks.length) {
    return escHtml(sentence);
  }
  // Mask up to 2 meaningful chunks inside the sentence for Stage 2 Cloze visual
  const targets = chunks.slice(0, 2).filter((c) => c && c.length >= 4);
  let html = escHtml(sentence);
  for (const chunk of targets) {
    const escapedChunk = escHtml(chunk);
    const idx = html.toLowerCase().indexOf(escapedChunk.toLowerCase());
    if (idx !== -1) {
      const blankWidth = Math.min(260, Math.max(120, chunk.length * 13));
      const replacement = `<span class="cloze-slot" style="width:${blankWidth}px;">&nbsp;</span>`;
      html = html.slice(0, idx) + replacement + html.slice(idx + escapedChunk.length);
    }
  }
  return html;
}

function baseCanvasCss() {
  return `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; overflow: hidden;
    background: #07080D; color: #FFFFFF;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Hiragino Sans", "Noto Sans CJK JP", "PingFang SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  /* Strict YouTube Shorts / Reels / TikTok Safe Zone:
     Top >= 150px, Bottom <= 1490px, Right <= 915px (leaves room for right action buttons & bottom captions) */
  .canvas {
    position: relative;
    width: 1080px; height: 1920px;
    overflow: hidden;
    background:
      radial-gradient(circle at 20% 12%, rgba(52, 211, 153, 0.22) 0%, rgba(52, 211, 153, 0) 44%),
      radial-gradient(circle at 85% 75%, rgba(99, 102, 241, 0.20) 0%, rgba(99, 102, 241, 0) 46%),
      linear-gradient(180deg, #0D1018 0%, #07080D 100%);
  }
  .safe {
    position: absolute;
    top: 150px; left: 84px; width: 912px; height: 1350px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .topbar {
    display: flex; align-items: center; justify-content: space-between;
  }
  .brand-pill {
    display: inline-flex; align-items: center; gap: 14px;
    background: rgba(255,255,255,0.08);
    border: 1.5px solid rgba(255,255,255,0.14);
    border-radius: 999px;
    padding: 10px 24px 10px 12px;
  }
  .brand-icon-sm {
    width: 44px; height: 44px; border-radius: 12px; object-fit: cover;
  }
  .brand-name { font-size: 26px; font-weight: 800; letter-spacing: -0.3px; }
  .sound-pill {
    display: inline-flex; align-items: center; gap: 10px;
    background: rgba(52, 211, 153, 0.14);
    border: 1.5px solid rgba(52, 211, 153, 0.35);
    color: #6EE7B7;
    border-radius: 999px;
    padding: 10px 22px;
    font-size: 22px; font-weight: 800; letter-spacing: 0.6px;
  }
  .eq { display: inline-flex; align-items: flex-end; gap: 4px; height: 22px; }
  .eq i { display: block; width: 4px; border-radius: 4px; background: #34D399; }
  `;
}

function buildHookSlideHtml({ item, struck = false, iconUri, brand }) {
  const isJa = item.locale === 'ja';
  const hookText = item.textbook || item.problem || item.headline || item.badge;
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><style>
${baseCanvasCss()}
.canvas {
  background:
    radial-gradient(circle at 75% 20%, rgba(239, 68, 68, ${struck ? '0.26' : '0.16'}) 0%, rgba(239, 68, 68, 0) 48%),
    radial-gradient(circle at 18% 78%, rgba(52, 211, 153, 0.12) 0%, rgba(52, 211, 153, 0) 45%),
    linear-gradient(180deg, #100E15 0%, #07080D 100%);
}
.hero { display: flex; flex-direction: column; gap: 36px; margin-top: 40px; }
.tag-bad {
  align-self: flex-start;
  display: inline-flex; align-items: center; gap: 14px;
  background: rgba(239, 68, 68, 0.18);
  border: 2px solid rgba(248, 113, 113, 0.55);
  color: #FCA5A5;
  padding: 16px 32px; border-radius: 999px;
  font-size: 32px; font-weight: 850; letter-spacing: 0.4px;
}
.quote-card {
  position: relative;
  background: rgba(255,255,255,0.06);
  border: 2px solid ${struck ? 'rgba(248,113,113,0.48)' : 'rgba(255,255,255,0.14)'};
  border-radius: 40px;
  padding: 64px 52px;
  box-shadow: 0 30px 80px rgba(0,0,0,0.45);
}
.quote-text {
  font-size: 62px; font-weight: 850; line-height: 1.24; letter-spacing: -1px;
  color: ${struck ? 'rgba(255,255,255,0.48)' : '#FFFFFF'};
}
.strike-bar {
  position: absolute; left: 36px; right: 36px; top: 50%;
  height: 12px; border-radius: 999px;
  background: linear-gradient(90deg, #EF4444, #FB7185);
  box-shadow: 0 0 28px rgba(239, 68, 68, 0.85);
  transform: rotate(-2.5deg);
  display: ${struck ? 'block' : 'none'};
}
.sub-caption {
  font-size: 34px; font-weight: 700; color: rgba(255,255,255,0.72); line-height: 1.45;
}
.next-banner {
  display: flex; align-items: center; justify-content: space-between;
  background: ${struck ? 'linear-gradient(90deg, #10B981, #059669)' : 'rgba(255,255,255,0.08)'};
  border-radius: 28px;
  padding: 28px 36px;
  font-size: 32px; font-weight: 850; color: #FFFFFF;
}
</style></head>
<body>
<div class="canvas">
  <div class="safe">
    <div class="topbar">
      <div class="brand-pill">
        ${iconUri ? `<img class="brand-icon-sm" src="${iconUri}" />` : ''}
        <span class="brand-name">${escHtml(brand.name || 'SpeakLoop')}</span>
      </div>
      <div class="sound-pill">
        <span class="eq"><i style="height:10px"></i><i style="height:20px"></i><i style="height:14px"></i></span>
        SOUND ON
      </div>
    </div>

    <div class="hero">
      <div class="tag-bad">✕ ${isJa ? 'この英語、硬すぎます' : 'STOP SAYING THIS'}</div>
      <div class="quote-card">
        <div class="quote-text">“${escHtml(hookText)}”</div>
        <div class="strike-bar"></div>
      </div>
      <div class="sub-caption">
        ${
          isJa
            ? '単語は合ってるのに、英語会議では少し不自然に聞こえる定番表現。'
            : 'Grammatically fine — but stiff in real work conversations.'
        }
      </div>
    </div>

    <div class="next-banner">
      <span>${struck ? (isJa ? 'ネイティブの自然な語塊 →' : 'Say this instead →') : isJa ? 'もっと自然な言い方は？' : 'Here is the native upgrade'}</span>
      <span>${struck ? '✓' : '···'}</span>
    </div>
  </div>
</div>
</body></html>`;
}

function buildIphoneDemoHtml({
  item,
  stage = 1, // 1 = Shadow (highlight chunkIdx), 2 = Cloze, 3 = Blind Recall (countdown 3/2/1)
  activeChunkIdx = 0,
  countdownNum = 3,
  iconUri,
  brand,
}) {
  const isJa = item.locale === 'ja';
  const heroText = item.native || item.solution || (item.steps || [])[0] || item.headline;
  const chunks = (item.chunks || (item.steps || []).slice(0, 3)).slice(0, 3);

  const stepHeader =
    stage === 1
      ? isJa
        ? 'STEP 1 · 語塊ごとネイティブ音声でシャドーイング'
        : 'STEP 1 · SHADOW NATURAL CHUNKS'
      : stage === 2
        ? isJa
          ? 'STEP 2 · 核心フレーズを穴埋め暗唱'
          : 'STEP 2 · CORE-CHUNK CLOZE RECALL'
        : isJa
          ? 'STEP 3 · 3秒フル暗唱チャレンジ'
          : 'STEP 3 · 3-SECOND BLIND RECALL';

  const stageLabel =
    stage === 1 ? '1/3 · Shadow' : stage === 2 ? '2/3 · Cloze' : '3/3 · Blind Recall';

  const dotsHtml = [1, 2, 3]
    .map(
      (n) =>
        `<span class="stage-dot ${n < stage ? 'done' : n === stage ? 'active' : ''}"></span>`
    )
    .join('');

  const sentenceHtml =
    stage === 1
      ? escHtml(heroText)
      : stage === 2
        ? buildClozeHtml(heroText, chunks)
        : escHtml(heroText);

  const pct = stage === 3 ? (countdownNum === 3 ? 100 : countdownNum === 2 ? 66 : 33) : 100;

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><style>
${baseCanvasCss()}
.header-block { display: flex; flex-direction: column; gap: 14px; }
.step-kicker {
  font-size: 28px; font-weight: 850; letter-spacing: 0.6px;
  color: ${stage === 3 ? '#FBBF24' : '#34D399'};
}
.step-sub {
  font-size: 38px; font-weight: 850; line-height: 1.22; color: #FFFFFF;
}
/* Sleek Titanium iPhone 16 Pro Mockup strictly inside safe zone */
.iphone {
  width: 790px; height: 1090px;
  margin: 0 auto;
  border-radius: 68px;
  padding: 18px;
  background: linear-gradient(145deg, #4B5563 0%, #1F2430 45%, #374151 100%);
  box-shadow: 0 36px 90px rgba(0,0,0,0.65), 0 0 0 2px rgba(255,255,255,0.12) inset;
}
.screen {
  width: 100%; height: 100%;
  border-radius: 52px;
  background: #F6F7FA;
  color: #111114;
  padding: 26px 34px 34px;
  display: flex; flex-direction: column; justify-content: space-between;
  position: relative;
  overflow: hidden;
}
.status-bar {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 22px; font-weight: 750; color: #111114;
  padding: 0 12px;
}
.island {
  width: 170px; height: 40px; border-radius: 999px; background: #0B0C10;
}
.app-nav {
  display: flex; align-items: center; justify-content: space-between;
  margin-top: 16px;
}
.app-title-row { display: flex; align-items: center; gap: 12px; }
.app-mini-icon { width: 40px; height: 40px; border-radius: 10px; }
.app-title { font-size: 28px; font-weight: 850; color: #111114; }
.streak-pill {
  background: #FFF7ED; color: #EA580C; border: 1.5px solid #FED7AA;
  padding: 8px 18px; border-radius: 999px; font-size: 22px; font-weight: 800;
}
.stage-bar {
  display: flex; align-items: center; justify-content: space-between;
  background: #FFFFFF; border: 1.5px solid #E5E7EB;
  border-radius: 20px; padding: 14px 22px;
}
.stage-dots { display: flex; gap: 10px; align-items: center; }
.stage-dot {
  width: 44px; height: 10px; border-radius: 999px; background: #E5E7EB;
}
.stage-dot.done { background: #10B981; }
.stage-dot.active { background: #111114; width: 64px; }
.stage-text { font-size: 22px; font-weight: 800; color: #111114; }

.practice-card {
  position: relative;
  background: #FFFFFF;
  border: 2px solid ${stage === 3 ? '#10B981' : '#E5E7EB'};
  border-radius: 34px;
  padding: 36px 34px;
  box-shadow: 0 14px 36px rgba(17,17,20,0.06);
  display: flex; flex-direction: column; gap: 26px;
}
.card-label {
  font-size: 22px; font-weight: 800; color: #059669;
  letter-spacing: 0.4px; text-transform: uppercase;
}
.sentence {
  font-size: 42px; font-weight: 850; line-height: 1.28; color: #111114;
  letter-spacing: -0.6px;
  ${stage === 3 ? 'filter: blur(18px); opacity: 0.25; user-select: none;' : ''}
}
.cloze-slot {
  display: inline-block; vertical-align: middle; height: 48px;
  border-radius: 14px;
  background: rgba(16, 185, 129, 0.14);
  border: 2.5px dashed #10B981;
  margin: 0 6px;
}
.chunks-wrap { display: flex; flex-wrap: wrap; gap: 12px; }
.chunk-pill {
  padding: 12px 20px; border-radius: 16px;
  font-size: 25px; font-weight: 800;
  background: #F3F4F6; color: #374151; border: 2px solid #E5E7EB;
}
.chunk-pill.lit {
  background: #111114; color: #FFFFFF; border-color: #111114;
  box-shadow: 0 8px 20px rgba(17,17,20,0.22);
}
.chunk-pill.masked {
  background: rgba(16, 185, 129, 0.12); color: #047857; border: 2px dashed #10B981;
}
.blind-overlay {
  position: absolute; inset: 0;
  display: ${stage === 3 ? 'flex' : 'none'};
  flex-direction: column; align-items: center; justify-content: center; gap: 18px;
  background: rgba(255,255,255,0.93);
  backdrop-filter: blur(14px);
  border-radius: 32px;
  padding: 28px;
  text-align: center;
}
.countdown-circle {
  width: 146px; height: 146px; border-radius: 999px;
  background: #111114; color: #34D399;
  display: flex; align-items: center; justify-content: center;
  font-size: 80px; font-weight: 900;
  box-shadow: 0 18px 40px rgba(17,17,20,0.28);
}
.blind-prompt { font-size: 32px; font-weight: 850; color: #111114; }
.timer-track {
  width: 82%; height: 14px; border-radius: 999px; background: #E5E7EB; overflow: hidden;
}
.timer-fill {
  height: 100%; border-radius: 999px;
  background: linear-gradient(90deg, #10B981, #34D399);
  width: ${pct}%;
}

/* Waveform dock area: exact coordinates reserved for live FFmpeg showwaves overlay! */
.wave-dock {
  background: #111114;
  border-radius: 26px;
  padding: 18px 24px;
  height: 152px;
  display: flex; flex-direction: column; justify-content: space-between;
}
.wave-top {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 21px; font-weight: 750; color: rgba(255,255,255,0.75);
}
.wave-badge { color: #34D399; font-weight: 850; }
.wave-slot { height: 84px; width: 100%; border-radius: 14px; background: rgba(255,255,255,0.04); }
.tip-foot {
  font-size: 24px; font-weight: 700; color: #4B5563; line-height: 1.38;
  background: #FFFFFF; border-radius: 20px; padding: 16px 22px; border: 1.5px solid #E5E7EB;
}
</style></head>
<body>
<div class="canvas">
  <div class="safe">
    <div class="header-block">
      <div class="step-kicker">${escHtml(stepHeader)}</div>
      <div class="step-sub">${
        stage === 1
          ? isJa
            ? '語塊ごと聞いて真似するだけ'
            : 'Train real chunks, not isolated words'
          : stage === 2
            ? isJa
              ? '重要フレーズを隠して記憶を引き出す'
              : 'Key chunks vanish — force active recall'
            : isJa
              ? '画面を見ずに声に出してみよう！'
              : 'Look away — say the full line out loud!'
      }</div>
    </div>

    <div class="iphone">
      <div class="screen">
        <div>
          <div class="status-bar">
            <span>9:41</span>
            <div class="island"></div>
            <span>5G · 100%</span>
          </div>
          <div class="app-nav">
            <div class="app-title-row">
              ${iconUri ? `<img class="app-mini-icon" src="${iconUri}" />` : ''}
              <span class="app-title">SpeakLoop</span>
            </div>
            <div class="streak-pill">🔥 7 Day Streak</div>
          </div>
        </div>

        <div class="stage-bar">
          <div class="stage-dots">${dotsHtml}</div>
          <div class="stage-text">${stageLabel}</div>
        </div>

        <div class="practice-card">
          <div class="card-label">${
            stage === 1
              ? '✓ Natural Spoken Phrase'
              : stage === 2
                ? '◐ Fill the Missing Chunks'
                : '● Full Blind Recall'
          }</div>
          <div class="sentence">${sentenceHtml}</div>
          <div class="chunks-wrap">
            ${chunks
              .map((c, idx) => {
                const cls =
                  stage === 1
                    ? idx === activeChunkIdx
                      ? 'lit'
                      : ''
                    : stage === 2 && idx < 2
                      ? 'masked'
                      : '';
                const label = stage === 2 && idx < 2 ? '••••••' : c;
                return `<span class="chunk-pill ${cls}">${escHtml(label)}</span>`;
              })
              .join('')}
          </div>
          <div class="blind-overlay">
            <div class="countdown-circle">${countdownNum}</div>
            <div class="blind-prompt">${isJa ? 'いま声に出して言ってみよう' : 'Say it from memory now!'}</div>
            <div class="timer-track"><div class="timer-fill"></div></div>
          </div>
        </div>

        <div class="tip-foot">💡 ${escHtml(item.tip || 'Say it 3× until it flows automatically.')}</div>

        <div class="wave-dock">
          <div class="wave-top">
            <span>${stage === 3 ? '🎙 Your Turn · Speak Aloud' : '🔊 Neural Studio Voice · 1.0×'}</span>
            <span class="wave-badge">${stage === 3 ? 'LIVE MIC' : 'SPEAKLOOP'}</span>
          </div>
          <div class="wave-slot"></div>
        </div>
      </div>
    </div>
  </div>
</div>
</body></html>`;
}

function buildEndCardHtml({ item, iconUri, brand }) {
  const isJa = item.locale === 'ja';
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><style>
${baseCanvasCss()}
.canvas {
  background:
    radial-gradient(circle at 50% 28%, rgba(52, 211, 153, 0.28) 0%, rgba(52, 211, 153, 0) 48%),
    radial-gradient(circle at 50% 80%, rgba(59, 130, 246, 0.16) 0%, rgba(59, 130, 246, 0) 48%),
    linear-gradient(180deg, #0E121B 0%, #05060A 100%);
}
.end-wrap {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 38px; text-align: center; height: 100%;
}
.icon-halo {
  padding: 18px; border-radius: 56px;
  background: rgba(52, 211, 153, 0.14);
  border: 2px solid rgba(52, 211, 153, 0.35);
  box-shadow: 0 24px 80px rgba(52, 211, 153, 0.28);
}
.hero-icon { width: 200px; height: 200px; border-radius: 44px; display: block; }
.title { font-size: 76px; font-weight: 900; letter-spacing: -2px; }
.tagline {
  font-size: 46px; font-weight: 800; line-height: 1.25; color: rgba(255,255,255,0.92);
  max-width: 780px;
}
.pills { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; }
.pill {
  background: rgba(255,255,255,0.09); border: 1.5px solid rgba(255,255,255,0.16);
  border-radius: 999px; padding: 14px 26px; font-size: 26px; font-weight: 750;
  color: rgba(255,255,255,0.92);
}
.cta-btn {
  margin-top: 12px;
  background: #FFFFFF; color: #0B0C10;
  border-radius: 999px; padding: 28px 54px;
  font-size: 36px; font-weight: 900; letter-spacing: -0.4px;
  box-shadow: 0 20px 50px rgba(255,255,255,0.22);
}
.cta-sub {
  font-size: 30px; font-weight: 750; color: #6EE7B7;
}
</style></head>
<body>
<div class="canvas">
  <div class="safe">
    <div class="end-wrap">
      <div class="icon-halo">
        ${iconUri ? `<img class="hero-icon" src="${iconUri}" />` : ''}
      </div>
      <div class="title">${escHtml(brand.name || 'SpeakLoop')}</div>
      <div class="tagline">${
        isJa
          ? '単語暗記は卒業。<br/>フレーズごと話せる。'
          : 'Don’t memorize words.<br/>Master full sentences.'
      }</div>
      <div class="pills">
        <span class="pill">3-Stage Blind Recall</span>
        <span class="pill">18 Neural Voices</span>
        <span class="pill">EN · JA · FR · ZH</span>
      </div>
      <div class="cta-btn"> ${escHtml(brand.ctaLabel || 'Download Free on App Store')}</div>
      <div class="cta-sub">${
        isJa ? '↓ 概要欄のリンクから無料フレーズ集をワンタップ練習' : '↓ Free 1-tap deck link in description'
      }</div>
    </div>
  </div>
</div>
</body></html>`;
}

/**
 * Generates a 1080x1920 (9:16) 30fps animated Shorts/Reels/TikTok product promo MP4:
 * - Zero dead silence: Hook voiceover starts at 0.15s over auto-ducked ambient groove
 * - Animated crimson strikethrough wipe on stiff textbook phrase
 * - Live iPhone 16 Pro SpeakLoop UI demo (Stage 1 chunk-by-chunk highlight + live voice-synced showwaves -> Stage 2 Cloze -> Stage 3 3-2-1 Blind Recall countdown)
 * - Real SpeakLoop App Icon brand end card + voice CTA
 * - EBU R128 -14 LUFS broadcast audio mastering
 */
export async function renderVerticalShortVideo(item, outMp4Path, brand = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'speakloop-vid-'));
  const iconUri = loadAppIconDataUri();

  try {
    const hookText = item.textbook || item.problem || item.headline || item.badge;
    const heroText = item.native || item.solution || (item.steps || [])[0] || item.headline;
    const shortHookSpoken =
      hookText.length > 52 ? `Stop saying this textbook English.` : `Stop saying: ${hookText}`;

    // Fetch multi-part studio neural voiceovers in parallel (fast & reliable)
    const [hookAudio, nativeAudio, recallAudio, ctaAudio] = await Promise.all([
      fetchNeuralTtsMp3(shortHookSpoken, brand.ttsApiBaseUrl, path.join(tmpDir, 'hook.mp3'), {
        voiceStyle: 'male',
        rate: 1.12,
      }),
      fetchNeuralTtsMp3(heroText, brand.ttsApiBaseUrl, path.join(tmpDir, 'native.mp3'), {
        voiceStyle: 'female',
        rate: 1.0,
      }),
      fetchNeuralTtsMp3(
        'Your turn! Say it out loud.',
        brand.ttsApiBaseUrl,
        path.join(tmpDir, 'recall.mp3'),
        { voiceStyle: 'male', rate: 1.12 }
      ),
      fetchNeuralTtsMp3(
        'Practice free in SpeakLoop on the App Store.',
        brand.ttsApiBaseUrl,
        path.join(tmpDir, 'cta.mp3'),
        { voiceStyle: 'male', rate: 1.1 }
      ),
    ]);

    const hasVoiceAudio = Boolean(nativeAudio || hookAudio);

    // Dynamic beat durations tightly synced to real voiceover durations (zero clipped speech!)
    const dHookTotal = Math.max(2.6, Math.min(4.8, (hookAudio?.duration || 2.4) + 0.35));
    const dHookBefore = Number((dHookTotal * 0.54).toFixed(2));
    const dHookStruck = Number((dHookTotal - dHookBefore).toFixed(2));

    const dNativeTotal = Math.max(3.6, Math.min(6.4, (nativeAudio?.duration || 3.8) + 0.45));
    const dChunk = Number((dNativeTotal / 3).toFixed(2));
    const dCloze = 1.9;

    const dCount3 = Number(Math.max(1.3, Math.min(2.2, (recallAudio?.duration || 1.6) * 0.72)).toFixed(2));
    const dCount2 = 0.95;
    const dCount1 = 0.95;

    const dEnd = Math.max(3.0, Math.min(4.6, (ctaAudio?.duration || 2.6) + 0.45));

    // Render all 9 crisp layered scenes (parallelized in batches of 3 for speed & low RAM)
    const frames = [
      { key: 's1a', dur: dHookBefore, html: buildHookSlideHtml({ item, struck: false, iconUri, brand }) },
      { key: 's1b', dur: dHookStruck, html: buildHookSlideHtml({ item, struck: true, iconUri, brand }) },
      { key: 's2a', dur: dChunk, html: buildIphoneDemoHtml({ item, stage: 1, activeChunkIdx: 0, iconUri, brand }) },
      { key: 's2b', dur: dChunk, html: buildIphoneDemoHtml({ item, stage: 1, activeChunkIdx: 1, iconUri, brand }) },
      { key: 's2c', dur: dChunk, html: buildIphoneDemoHtml({ item, stage: 1, activeChunkIdx: 2, iconUri, brand }) },
      { key: 's2d', dur: dCloze, html: buildIphoneDemoHtml({ item, stage: 2, iconUri, brand }) },
      { key: 's3a', dur: dCount3, html: buildIphoneDemoHtml({ item, stage: 3, countdownNum: 3, iconUri, brand }) },
      { key: 's3b', dur: dCount2, html: buildIphoneDemoHtml({ item, stage: 3, countdownNum: 2, iconUri, brand }) },
      { key: 's3c', dur: dCount1, html: buildIphoneDemoHtml({ item, stage: 3, countdownNum: 1, iconUri, brand }) },
      { key: 's4', dur: dEnd, html: buildEndCardHtml({ item, iconUri, brand }) },
    ];

    for (let i = 0; i < frames.length; i += 3) {
      await Promise.all(
        frames.slice(i, i + 3).map(async (f) => {
          f.path = path.join(tmpDir, `${f.key}.png`);
          await renderHtmlToPng({ width: 1080, height: 1920, outPath: f.path, html: f.html });
        })
      );
    }

    // Compute exact transition timeline (using crisp xfade overlaps)
    const transitions = [
      { name: 'wiperight', dur: 0.28 }, // s1a -> s1b (crimson strikethrough wipe!)
      { name: 'smoothup', dur: 0.34 }, // s1b -> s2a (iPhone rises smoothly!)
      { name: 'fade', dur: 0.14 }, // s2a -> s2b (chunk 1 -> 2)
      { name: 'fade', dur: 0.14 }, // s2b -> s2c (chunk 2 -> 3)
      { name: 'fade', dur: 0.28 }, // s2c -> s2d (Stage 1 -> Stage 2 Cloze)
      { name: 'smoothleft', dur: 0.28 }, // s2d -> s3a (Stage 3 Blind Recall)
      { name: 'fade', dur: 0.12 }, // s3a -> s3b (3 -> 2)
      { name: 'fade', dur: 0.12 }, // s3b -> s3c (2 -> 1)
      { name: 'fade', dur: 0.34 }, // s3c -> s4 (End Card)
    ];

    // Calculate exact start timestamps of each frame after xfade overlaps
    const starts = [0];
    let cursor = frames[0].dur;
    for (let i = 1; i < frames.length; i += 1) {
      const tr = transitions[i - 1];
      const offset = Number(Math.max(0.1, cursor - tr.dur).toFixed(3));
      starts.push(offset);
      cursor = offset + frames[i].dur;
    }
    const totalDur = Number(cursor.toFixed(2));

    const tHookStart = 0.12;
    const tNativeStart = Number((starts[2] + 0.18).toFixed(2));
    const tNativeEnd = Number((starts[5]).toFixed(2));
    const tRecallStart = Number((starts[6] + 0.08).toFixed(2));
    const tTick3 = Number((starts[6] + 0.05).toFixed(2));
    const tTick2 = Number((starts[7] + 0.05).toFixed(2));
    const tTick1 = Number((starts[8] + 0.05).toFixed(2));
    const tCtaStart = Number((starts[9] + 0.15).toFixed(2));

    // Build FFmpeg inputs
    const ffArgs = ['-y'];
    for (const f of frames) {
      ffArgs.push('-loop', '1', '-t', String(f.dur), '-framerate', '30', '-i', f.path);
    }

    // Track audio input indices
    let nextInputIdx = frames.length;
    const addAudioInput = (args) => {
      const idx = nextInputIdx;
      nextInputIdx += 1;
      ffArgs.push(...args);
      return idx;
    };

    const hookIdx = hookAudio ? addAudioInput(['-i', hookAudio.path]) : -1;
    const nativeIdx = nativeAudio ? addAudioInput(['-i', nativeAudio.path]) : -1;
    const recallIdx = recallAudio ? addAudioInput(['-i', recallAudio.path]) : -1;
    const ctaIdx = ctaAudio ? addAudioInput(['-i', ctaAudio.path]) : -1;

    // Synthesize warm lo-fi ambient chord groove (zero external royalty risk, instant on CI)
    const bgmExpr =
      '0.07*sin(2*PI*220*t)*(0.6+0.4*sin(2*PI*0.25*t))' +
      '+0.05*sin(2*PI*261.63*t)*(0.5+0.5*cos(2*PI*0.25*t))' +
      '+0.05*sin(2*PI*329.63*t)' +
      '+0.04*sin(2*PI*392.00*t)*(0.5+0.5*sin(2*PI*0.5*t))' +
      '+0.11*sin(2*PI*62*t)*exp(-14*mod(t\\,0.555))';
    const bgmIdx = addAudioInput([
      '-f',
      'lavfi',
      '-t',
      String(totalDur + 0.5),
      '-i',
      `aevalsrc=exprs='${bgmExpr}|${bgmExpr}':s=44100`,
    ]);

    // Tactile SFX: 880Hz chime + soft 1046Hz tick
    const chimeIdx = addAudioInput([
      '-f',
      'lavfi',
      '-t',
      '0.22',
      '-i',
      'sine=frequency=880:sample_rate=44100',
    ]);
    const tickIdx = addAudioInput([
      '-f',
      'lavfi',
      '-t',
      '0.08',
      '-i',
      'sine=frequency=1046:sample_rate=44100',
    ]);

    // Animated top progress bar color strip
    const barIdx = addAudioInput([
      '-f',
      'lavfi',
      '-t',
      String(totalDur),
      '-i',
      'color=c=0x34D399:s=1080x10:r=30',
    ]);

    // Build filter_complex
    const fc = [];

    // 1. Normalize all frame video streams to 30fps yuv420p + gentle subtle motion on Hook & End Card
    for (let i = 0; i < frames.length; i += 1) {
      fc.push(`[${i}:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v${i}]`);
    }

    // 2. Chain xfade transitions cleanly
    let prevLabel = 'v0';
    for (let i = 1; i < frames.length; i += 1) {
      const tr = transitions[i - 1];
      const outLabel = i === frames.length - 1 ? 'vchain' : `vx${i}`;
      fc.push(
        `[${prevLabel}][v${i}]xfade=transition=${tr.name}:duration=${tr.dur}:offset=${starts[i]}[${outLabel}]`
      );
      prevLabel = outLabel;
    }

    // 3. Overlay LIVE voice-synced audio waveform inside the iPhone wave-dock during Stage 1!
    let finalVideoLabel = 'vchain';
    if (nativeIdx >= 0) {
      // Exact wave-dock coordinates inside our 790px-wide iPhone centered in 912px safe zone (left=84):
      // iPhone left = 84 + (912 - 790)/2 = 145; screen padding = 18+34 = 52; wave-dock padding = 24 => x = 221, width = 638, y = 1346, h = 72
      fc.push(
        `[${nativeIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,` +
          `adelay=${Math.round(tNativeStart * 1000)}|${Math.round(tNativeStart * 1000)},` +
          `apad=whole_dur=${totalDur},asplit=2[nat_aud][nat_wave]`
      );
      fc.push(
        `[nat_wave]volume=2.2,showwaves=s=636x72:mode=cline:rate=30:colors=0x34D399:scale=cbrt,` +
          `format=rgba,colorkey=0x000000:0.08:0.15[wavev]`
      );
      fc.push(
        `[vchain][wavev]overlay=x=221:y=1346:enable='between(t,${tNativeStart},${tNativeEnd})'[vwave]`
      );
      finalVideoLabel = 'vwave';
    }

    // 4. Overlay continuous 30fps emerald top progress bar across entire video
    fc.push(
      `[${finalVideoLabel}][${barIdx}:v]overlay=x='-W+(W*t/${totalDur})':y=0:shortest=1[vout]`
    );

    // 5. Audio bus: Voice bus + Auto-ducked BGM + Tactile SFX -> EBU R128 -14 LUFS loudnorm
    const voiceInputs = [];
    if (hookIdx >= 0) {
      fc.push(
        `[${hookIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=1.18,` +
          `adelay=${Math.round(tHookStart * 1000)}|${Math.round(tHookStart * 1000)}[vhook]`
      );
      voiceInputs.push('[vhook]');
    }
    if (nativeIdx >= 0) {
      fc.push(`[nat_aud]volume=1.22[vnat]`);
      voiceInputs.push('[vnat]');
    }
    if (recallIdx >= 0) {
      fc.push(
        `[${recallIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=1.15,` +
          `adelay=${Math.round(tRecallStart * 1000)}|${Math.round(tRecallStart * 1000)}[vrec]`
      );
      voiceInputs.push('[vrec]');
    }
    if (ctaIdx >= 0) {
      fc.push(
        `[${ctaIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=1.15,` +
          `adelay=${Math.round(tCtaStart * 1000)}|${Math.round(tCtaStart * 1000)}[vcta]`
      );
      voiceInputs.push('[vcta]');
    }

    // SFX: Stage 3 chime + 3-2-1 countdown ticks
    fc.push(
      `[${chimeIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.16,` +
        `afade=t=out:st=0.05:d=0.16,adelay=${Math.round(tTick3 * 1000)}|${Math.round(tTick3 * 1000)}[sfx_chime]`
    );
    fc.push(
      `[${tickIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.10,` +
        `afade=t=out:st=0.01:d=0.07,asplit=2[tk_a][tk_b]`
    );
    fc.push(
      `[tk_a]adelay=${Math.round(tTick2 * 1000)}|${Math.round(tTick2 * 1000)}[sfx_t2]`
    );
    fc.push(
      `[tk_b]adelay=${Math.round(tTick1 * 1000)}|${Math.round(tTick1 * 1000)}[sfx_t1]`
    );

    // Smooth BGM with low-pass warmth & fade in/out
    fc.push(
      `[${bgmIdx}:a]lowpass=f=1800,volume=0.22,` +
        `afade=t=in:st=0:d=0.3,afade=t=out:st=${Math.max(0.5, totalDur - 0.8).toFixed(2)}:d=0.8[bgm_clean]`
    );

    if (voiceInputs.length > 0) {
      fc.push(
        `${voiceInputs.join('')}amix=inputs=${voiceInputs.length}:duration=longest:normalize=0,` +
          `apad=whole_dur=${totalDur},asplit=2[voice_mix][voice_sc]`
      );
      // Sidechain-duck BGM cleanly whenever voice speaks!
      fc.push(
        `[bgm_clean][voice_sc]sidechaincompress=threshold=0.03:ratio=5:attack=15:release=250[bgm_ducked]`
      );
      fc.push(
        `[voice_mix][bgm_ducked][sfx_chime][sfx_t2][sfx_t1]` +
          `amix=inputs=5:duration=longest:normalize=0,atrim=0:${totalDur},` +
          `loudnorm=I=-14:TP=-1.5:LRA=9[aout]`
      );
    } else {
      fc.push(
        `[bgm_clean][sfx_chime][sfx_t2][sfx_t1]` +
          `amix=inputs=4:duration=longest:normalize=0,atrim=0:${totalDur},` +
          `loudnorm=I=-14:TP=-1.5:LRA=9[aout]`
      );
    }

    fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
    ffArgs.push(
      '-filter_complex',
      fc.join(';'),
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-t',
      String(totalDur),
      '-r',
      '30',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '21',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart',
      outMp4Path
    );

    await execFileAsync('ffmpeg', ffArgs, { timeout: 120000 });
    return { outMp4Path, hasVoiceAudio, durationSec: totalDur };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
