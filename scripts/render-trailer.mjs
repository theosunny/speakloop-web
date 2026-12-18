/**
 * Flagship 25-Second Scenario Launch Trailer Renderer (1080x1920 9:16, 30fps)
 *
 * Combines:
 *  - 3 photorealistic 35mm cinema stills with smooth 30fps Ken Burns camera push-in (zoompan)
 *  - Pixel-accurate antialiased RGBA translucent glass kinetic captions (via Chrome + alphamerge)
 *  - Live Titanium iPhone 16 Pro SpeakLoop 3-Stage Blind Recall UI showcase + real voice-synced showwaves
 *  - 2-voice realistic meeting dialogue + narrator voiceover (CloudBase neural TTS)
 *  - Rising cinematic score (tension -> uplifting resolution) auto-ducked via sidechaincompress + -14 LUFS mastering
 *
 * Usage:
 *   node scripts/render-trailer.mjs
 */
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

function loadSpeakLoopBrand() {
  return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'clients', 'speakloop', 'brand.json'), 'utf8'));
}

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

async function fetchTts(text, baseUrl, outPath, { voiceStyle = 'male', rate = 1.0 } = {}) {
  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SpeakLoop-Cloud-Consent': 'granted',
    },
    body: JSON.stringify({ text, language: 'en', voiceStyle, rate }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`TTS failed (${res.status}) for "${text}"`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  const duration = await probeDurationSec(outPath, 2.5);
  return { path: outPath, duration };
}

/**
 * Renders a pair of PNGs (RGB + Luma Alpha Matte) so FFmpeg `alphamerge`
 * composites crisp antialiased translucent glass captions over live moving cinema footage.
 */
async function renderCaptionOverlayPair({ tmpDir, name, badge, headlineHtml, subtext = '', accent = '#34D399', position = 'top' }) {
  const topCss = position === 'top' ? 'top: 175px;' : 'bottom: 390px;';
  const makeHtml = (isAlpha) => `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; overflow: hidden;
    background: #000000;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Hiragino Sans", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .scrim-top {
    position: absolute; top: 0; left: 0; right: 0; height: 700px;
    background: ${
      isAlpha
        ? 'linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.52) 55%, rgba(0,0,0,0) 100%)'
        : 'linear-gradient(180deg, #06080F 0%, #06080F 100%)'
    };
  }
  .scrim-bottom {
    position: absolute; bottom: 0; left: 0; right: 0; height: 520px;
    background: ${
      isAlpha
        ? 'linear-gradient(0deg, rgba(255,255,255,0.68) 0%, rgba(0,0,0,0) 100%)'
        : 'linear-gradient(0deg, #06080F 0%, #06080F 100%)'
    };
  }
  .box {
    position: absolute; ${topCss} left: 76px; width: 928px;
    display: flex; flex-direction: column; gap: 22px;
  }
  .badge {
    align-self: flex-start;
    padding: 12px 26px; border-radius: 999px;
    background: ${isAlpha ? 'rgba(255,255,255,0.88)' : 'rgba(12, 16, 26, 0.95)'};
    border: 2px solid ${isAlpha ? '#FFFFFF' : accent};
    color: ${isAlpha ? '#FFFFFF' : accent};
    font-size: 26px; font-weight: 850; letter-spacing: 0.8px; text-transform: uppercase;
  }
  .headline {
    font-size: 66px; font-weight: 900; line-height: 1.15; letter-spacing: -1.4px;
    color: #FFFFFF;
    text-shadow: ${isAlpha ? 'none' : '0 10px 34px rgba(0,0,0,0.7)'};
  }
  .hl-accent { color: ${isAlpha ? '#FFFFFF' : accent}; }
  .sub {
    font-size: 32px; font-weight: 700; line-height: 1.38;
    color: ${isAlpha ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.88)'};
  }
</style></head>
<body>
  <div class="scrim-top"></div>
  <div class="scrim-bottom"></div>
  <div class="box">
    ${badge ? `<div class="badge">${escHtml(badge)}</div>` : ''}
    <div class="headline">${headlineHtml}</div>
    ${subtext ? `<div class="sub">${escHtml(subtext)}</div>` : ''}
  </div>
</body></html>`;

  const rgbPath = path.join(tmpDir, `${name}_rgb.png`);
  const alphaPath = path.join(tmpDir, `${name}_alpha.png`);
  await Promise.all([
    renderHtmlToPng({ width: 1080, height: 1920, outPath: rgbPath, html: makeHtml(false) }),
    renderHtmlToPng({ width: 1080, height: 1920, outPath: alphaPath, html: makeHtml(true) }),
  ]);
  return { rgbPath, alphaPath };
}

function buildIphoneTrailerSlideHtml({ stage = 1, activeChunkIdx = 0, iconUri }) {
  const chunks = ['definitely fit that in', 'which existing priority', 'should we bump?'];
  const stageMeta =
    stage === 1
      ? { kicker: 'STAGE 1 · HEAR & SHADOW REAL CHUNKS', sub: 'Train whole spoken phrases with studio neural voices', label: '1/3 · Shadow' }
      : stage === 2
        ? { kicker: 'STAGE 2 · CORE-CHUNK CLOZE', sub: 'Key chunks disappear so your brain retrieves them live', label: '2/3 · Cloze' }
        : { kicker: 'STAGE 3 · FULL BLIND RECALL', sub: 'Say it 3× from memory until it flows in real meetings', label: '3/3 · Mastered' };

  const sentenceHtml =
    stage === 1
      ? 'We can definitely fit that in — which existing priority should we bump?'
      : stage === 2
        ? 'We can <span class="slot" style="width:240px;">&nbsp;</span> — <span class="slot" style="width:230px;">&nbsp;</span> should we bump?'
        : 'We can definitely fit that in — which existing priority should we bump?';

  const dots = [1, 2, 3]
    .map((n) => `<span class="dot ${n < stage ? 'done' : n === stage ? 'active' : ''}"></span>`)
    .join('');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; overflow: hidden; background: #07080D; color: #FFFFFF;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative; width: 1080px; height: 1920px;
    background:
      radial-gradient(circle at 22% 14%, rgba(52,211,153,0.24) 0%, rgba(52,211,153,0) 45%),
      radial-gradient(circle at 82% 76%, rgba(99,102,241,0.22) 0%, rgba(99,102,241,0) 46%),
      linear-gradient(180deg, #0D111A 0%, #06070B 100%);
  }
  .safe {
    position: absolute; top: 150px; left: 84px; width: 912px; height: 1350px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .kicker { font-size: 28px; font-weight: 850; letter-spacing: 0.7px; color: #34D399; }
  .sub { font-size: 40px; font-weight: 850; line-height: 1.22; margin-top: 10px; }
  .iphone {
    width: 790px; height: 1090px; margin: 0 auto;
    border-radius: 68px; padding: 18px;
    background: linear-gradient(145deg, #4B5563 0%, #1F2430 45%, #374151 100%);
    box-shadow: 0 36px 90px rgba(0,0,0,0.68), 0 0 0 2px rgba(255,255,255,0.12) inset;
  }
  .screen {
    width: 100%; height: 100%; border-radius: 52px; background: #F6F7FA; color: #111114;
    padding: 26px 34px 34px; display: flex; flex-direction: column; justify-content: space-between;
  }
  .status { display: flex; justify-content: space-between; align-items: center; font-size: 22px; font-weight: 750; padding: 0 12px; }
  .island { width: 170px; height: 40px; border-radius: 999px; background: #0B0C10; }
  .nav { display: flex; justify-content: space-between; align-items: center; margin-top: 16px; }
  .brand-row { display: flex; align-items: center; gap: 12px; }
  .mini-icon { width: 40px; height: 40px; border-radius: 10px; }
  .brand-title { font-size: 28px; font-weight: 850; }
  .streak { background: #FFF7ED; color: #EA580C; border: 1.5px solid #FED7AA; padding: 8px 18px; border-radius: 999px; font-size: 22px; font-weight: 800; }
  .sbar { display: flex; justify-content: space-between; align-items: center; background: #FFF; border: 1.5px solid #E5E7EB; border-radius: 20px; padding: 14px 22px; }
  .dots { display: flex; gap: 10px; }
  .dot { width: 44px; height: 10px; border-radius: 999px; background: #E5E7EB; }
  .dot.done { background: #10B981; }
  .dot.active { background: #111114; width: 64px; }
  .stext { font-size: 22px; font-weight: 800; }
  .card {
    position: relative; background: #FFF; border: 2px solid ${stage === 3 ? '#10B981' : '#E5E7EB'};
    border-radius: 34px; padding: 36px 34px; box-shadow: 0 14px 36px rgba(17,17,20,0.06);
    display: flex; flex-direction: column; gap: 24px;
  }
  .clabel { font-size: 22px; font-weight: 800; color: #059669; text-transform: uppercase; letter-spacing: 0.4px; }
  .sentence { font-size: 42px; font-weight: 850; line-height: 1.28; letter-spacing: -0.6px; ${stage === 3 ? 'filter: blur(18px); opacity: 0.2;' : ''} }
  .slot { display: inline-block; vertical-align: middle; height: 48px; border-radius: 14px; background: rgba(16,185,129,0.14); border: 2.5px dashed #10B981; margin: 0 6px; }
  .chunks { display: flex; flex-wrap: wrap; gap: 12px; }
  .chip { padding: 12px 20px; border-radius: 16px; font-size: 25px; font-weight: 800; background: #F3F4F6; color: #374151; border: 2px solid #E5E7EB; }
  .chip.lit { background: #111114; color: #FFF; border-color: #111114; }
  .chip.masked { background: rgba(16,185,129,0.12); color: #047857; border: 2px dashed #10B981; }
  .blind {
    position: absolute; inset: 0; display: ${stage === 3 ? 'flex' : 'none'};
    flex-direction: column; align-items: center; justify-content: center; gap: 18px;
    background: rgba(255,255,255,0.94); border-radius: 32px; text-align: center; padding: 28px;
  }
  .check {
    width: 140px; height: 140px; border-radius: 999px;
    background: linear-gradient(135deg, #10B981, #059669); color: #FFF;
    display: flex; align-items: center; justify-content: center; font-size: 76px; font-weight: 900;
    box-shadow: 0 20px 44px rgba(16,185,129,0.35);
  }
  .btitle { font-size: 36px; font-weight: 900; color: #111114; }
  .bsub { font-size: 26px; font-weight: 700; color: #059669; }
  .tip { font-size: 24px; font-weight: 700; color: #4B5563; background: #FFF; border-radius: 20px; padding: 16px 22px; border: 1.5px solid #E5E7EB; }
  .dock { background: #111114; border-radius: 26px; padding: 18px 24px; height: 152px; display: flex; flex-direction: column; justify-content: space-between; }
  .dtop { display: flex; justify-content: space-between; font-size: 21px; font-weight: 750; color: rgba(255,255,255,0.78); }
  .dbadge { color: #34D399; font-weight: 850; }
  .dslot { height: 84px; width: 100%; border-radius: 14px; background: rgba(255,255,255,0.04); }
</style></head>
<body>
<div class="canvas"><div class="safe">
  <div>
    <div class="kicker">${stageMeta.kicker}</div>
    <div class="sub">${stageMeta.sub}</div>
  </div>
  <div class="iphone"><div class="screen">
    <div>
      <div class="status"><span>9:41</span><div class="island"></div><span>5G · 100%</span></div>
      <div class="nav">
        <div class="brand-row">${iconUri ? `<img class="mini-icon" src="${iconUri}" />` : ''}<span class="brand-title">SpeakLoop</span></div>
        <div class="streak">🔥 7 Day Streak</div>
      </div>
    </div>
    <div class="sbar"><div class="dots">${dots}</div><div class="stext">${stageMeta.label}</div></div>
    <div class="card">
      <div class="clabel">${stage === 1 ? '✓ Diplomatic Work English' : stage === 2 ? '◐ Fill the Missing Chunks' : '● Full Blind Recall'}</div>
      <div class="sentence">${sentenceHtml}</div>
      <div class="chunks">
        ${chunks
          .map((c, idx) => {
            const cls = stage === 1 ? (idx === activeChunkIdx ? 'lit' : '') : stage === 2 && idx < 2 ? 'masked' : '';
            return `<span class="chip ${cls}">${stage === 2 && idx < 2 ? '••••••' : escHtml(c)}</span>`;
          })
          .join('')}
      </div>
      <div class="blind">
        <div class="check">✓</div>
        <div class="btitle">3/3 · Mastered Blind!</div>
        <div class="bsub">Ready for real meetings — zero hesitation</div>
      </div>
    </div>
    <div class="tip">💡 Turns a defensive “no” into a calm priority trade-off.</div>
    <div class="dock">
      <div class="dtop"><span>${stage === 3 ? '🎙 Muscle Memory Locked In' : '🔊 Neural Studio Voice · 1.0×'}</span><span class="dbadge">SPEAKLOOP</span></div>
      <div class="dslot"></div>
    </div>
  </div></div>
</div></div>
</body></html>`;
}

function buildHeroEndCardHtml(iconUri) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; overflow: hidden; background: #05060A; color: #FFFFFF;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative; width: 1080px; height: 1920px;
    background:
      radial-gradient(circle at 50% 30%, rgba(52,211,153,0.32) 0%, rgba(52,211,153,0) 48%),
      radial-gradient(circle at 50% 80%, rgba(59,130,246,0.18) 0%, rgba(59,130,246,0) 48%),
      linear-gradient(180deg, #0D111A 0%, #040508 100%);
  }
  .wrap {
    position: absolute; top: 170px; left: 84px; width: 912px; height: 1320px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 38px; text-align: center;
  }
  .halo {
    padding: 20px; border-radius: 60px;
    background: rgba(52,211,153,0.14); border: 2px solid rgba(52,211,153,0.38);
    box-shadow: 0 28px 90px rgba(52,211,153,0.32);
  }
  .icon { width: 220px; height: 220px; border-radius: 48px; display: block; }
  .title { font-size: 86px; font-weight: 900; letter-spacing: -2.4px; }
  .tag { font-size: 48px; font-weight: 800; line-height: 1.24; color: rgba(255,255,255,0.94); }
  .accent { color: #34D399; }
  .pills { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; }
  .pill { background: rgba(255,255,255,0.09); border: 1.5px solid rgba(255,255,255,0.18); border-radius: 999px; padding: 14px 26px; font-size: 26px; font-weight: 750; }
  .cta {
    margin-top: 10px; background: #FFFFFF; color: #090A0F;
    border-radius: 999px; padding: 30px 58px; font-size: 38px; font-weight: 900;
    box-shadow: 0 22px 54px rgba(255,255,255,0.25);
  }
  .sub { font-size: 30px; font-weight: 750; color: #6EE7B7; }
</style></head>
<body>
<div class="canvas"><div class="wrap">
  <div class="halo">${iconUri ? `<img class="icon" src="${iconUri}" />` : ''}</div>
  <div class="title">SpeakLoop</div>
  <div class="tag">Speak <span class="accent">Whole Sentences.</span><br/>Not Isolated Words.</div>
  <div class="pills">
    <span class="pill">3-Stage Blind Recall</span>
    <span class="pill">18 Neural Voices</span>
    <span class="pill">EN · JA · FR · ZH</span>
  </div>
  <div class="cta"> Download Free on App Store</div>
  <div class="sub">Try free work &amp; interview decks in the link ↓</div>
</div></div>
</body></html>`;
}

async function main() {
  const brand = loadSpeakLoopBrand();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'speakloop-trailer-'));
  const iconUri = loadAppIconDataUri();
  const outMp4 = path.join(REPO_ROOT, 'out', 'speakloop', 'speakloop-launch-trailer-9x16.mp4');

  const shot1 = path.join(REPO_ROOT, 'assets', 'trailer', 'shot1-freeze.jpg');
  const shot2 = path.join(REPO_ROOT, 'assets', 'trailer', 'shot2-practice.jpg');
  const shot3 = path.join(REPO_ROOT, 'assets', 'trailer', 'shot3-confident.jpg');

  try {
    console.log('1/4 Generating studio multi-voice dialogue & narration...');
    const [vo1, vo2, vo3, vo4, vo5, vo6, vo7, vo8] = await Promise.all([
      fetchTts('So, can we still ship this feature on Friday?', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo1.mp3'), { voiceStyle: 'female', rate: 1.06 }),
      fetchTts('You know five thousand English words. So why do you freeze in real meetings?', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo2.mp3'), { voiceStyle: 'male', rate: 1.06 }),
      fetchTts('Because flashcards train your eyes, not your mouth.', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo3.mp3'), { voiceStyle: 'male', rate: 1.04 }),
      fetchTts('We can definitely fit that in — which existing priority should we bump?', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo4.mp3'), { voiceStyle: 'female', rate: 0.98 }),
      fetchTts('Hide the core chunks.', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo5.mp3'), { voiceStyle: 'male', rate: 1.06 }),
      fetchTts('Then say it blind until it becomes muscle memory.', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo6.mp3'), { voiceStyle: 'male', rate: 1.06 }),
      fetchTts('We can definitely fit that in — which existing priority should we bump?', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo7.mp3'), { voiceStyle: 'male', rate: 1.02 }),
      fetchTts('SpeakLoop. Speak whole sentences, not isolated words. Free on the App Store.', brand.ttsApiBaseUrl, path.join(tmpDir, 'vo8.mp3'), { voiceStyle: 'male', rate: 1.04 }),
    ]);

    console.log('2/4 Rendering RGBA kinetic caption overlays & iPhone 16 Pro UI frames...');
    const [cap1a, cap1b, cap2, cap4] = await Promise.all([
      renderCaptionOverlayPair({
        tmpDir,
        name: 'cap1a',
        badge: 'LIVE MEETING · 9:14 AM',
        headlineHtml: '“Can we still ship<br/>this by <span class="hl-accent">Friday?</span>”',
        accent: '#F87171',
      }),
      renderCaptionOverlayPair({
        tmpDir,
        name: 'cap1b',
        badge: 'THE FLUENCY GAP',
        headlineHtml: 'You know 5,000 words.<br/>So why do you <span class="hl-accent">freeze?</span>',
        accent: '#F87171',
      }),
      renderCaptionOverlayPair({
        tmpDir,
        name: 'cap2',
        badge: 'THE TRUTH',
        headlineHtml: 'Flashcards train your eyes.<br/><span class="hl-accent">Not your mouth.</span>',
        subtext: 'Real fluency comes from whole-sentence muscle memory.',
        accent: '#34D399',
      }),
      renderCaptionOverlayPair({
        tmpDir,
        name: 'cap4',
        badge: '✓ ZERO HESITATION',
        headlineHtml: '“We can definitely fit that in — <span class="hl-accent">which priority should we bump?</span>”',
        accent: '#34D399',
      }),
    ]);

    const uiFiles = [
      { name: 'ui1a', html: buildIphoneTrailerSlideHtml({ stage: 1, activeChunkIdx: 0, iconUri }) },
      { name: 'ui1b', html: buildIphoneTrailerSlideHtml({ stage: 1, activeChunkIdx: 1, iconUri }) },
      { name: 'ui1c', html: buildIphoneTrailerSlideHtml({ stage: 1, activeChunkIdx: 2, iconUri }) },
      { name: 'ui2', html: buildIphoneTrailerSlideHtml({ stage: 2, iconUri }) },
      { name: 'ui3', html: buildIphoneTrailerSlideHtml({ stage: 3, iconUri }) },
      { name: 'end', html: buildHeroEndCardHtml(iconUri) },
    ];
    for (let i = 0; i < uiFiles.length; i += 3) {
      await Promise.all(
        uiFiles.slice(i, i + 3).map(async (u) => {
          u.path = path.join(tmpDir, `${u.name}.png`);
          await renderHtmlToPng({ width: 1080, height: 1920, outPath: u.path, html: u.html });
        })
      );
    }

    // Precision segment durations derived from real voiceover durations (tight commercial pacing)
    const d1a = Number((vo1.duration + 0.15).toFixed(2));
    const d1b = Number((vo2.duration + 0.15).toFixed(2));
    const d2 = Number((vo3.duration + 0.25).toFixed(2));
    const dUi1Total = Number((vo4.duration + 0.25).toFixed(2));
    const dUi1 = Number((dUi1Total / 3).toFixed(2));
    const dUi2 = Number(Math.max(1.9, vo5.duration + 0.25).toFixed(2));
    const dUi3 = Number(Math.max(2.5, vo6.duration + 0.25).toFixed(2));
    const d4 = Number((vo7.duration + 0.35).toFixed(2));
    const dEnd = Number((vo8.duration + 0.55).toFixed(2));

    const segs = [
      { id: 's1a', dur: d1a, tr: null },
      { id: 's1b', dur: d1b, tr: { name: 'fade', dur: 0.2 } },
      { id: 's2', dur: d2, tr: { name: 'fadeblack', dur: 0.32 } },
      { id: 'u1a', dur: dUi1, tr: { name: 'smoothup', dur: 0.34 } },
      { id: 'u1b', dur: dUi1, tr: { name: 'fade', dur: 0.14 } },
      { id: 'u1c', dur: dUi1, tr: { name: 'fade', dur: 0.14 } },
      { id: 'u2', dur: dUi2, tr: { name: 'fade', dur: 0.26 } },
      { id: 'u3', dur: dUi3, tr: { name: 'smoothleft', dur: 0.26 } },
      { id: 's4', dur: d4, tr: { name: 'fadeblack', dur: 0.34 } },
      { id: 'end', dur: dEnd, tr: { name: 'fadeblack', dur: 0.42 } },
    ];

    const starts = [0];
    let cur = segs[0].dur;
    for (let i = 1; i < segs.length; i += 1) {
      const off = Number((cur - segs[i].tr.dur).toFixed(3));
      starts.push(off);
      cur = off + segs[i].dur;
    }
    const totalDur = Number(cur.toFixed(2));

    console.log(`3/4 Compositing 30fps cinema trailer (${totalDur}s, 1080x1920)...`);
    console.log(
      'ACT_STARTS:',
      JSON.stringify(segs.map((s, idx) => ({ id: s.id, start: starts[idx], mid: Number((starts[idx] + s.dur * 0.5).toFixed(2)) })))
    );

    // Build FFmpeg command
    // Inputs:
    // 0: shot1, 1: shot2, 2: shot3
    // 3..10: cap1a rgb/a, cap1b rgb/a, cap2 rgb/a, cap4 rgb/a
    // 11..16: ui1a, ui1b, ui1c, ui2, ui3, end
    // 17..24: vo1..vo8
    // 25: cinema BGM, 26: chime SFX, 27: progress bar
    const ffArgs = [
      '-y',
      '-loop', '1', '-t', String(d1a + d1b + 0.5), '-i', shot1, // 0
      '-loop', '1', '-t', String(d2 + 0.5), '-i', shot2, // 1
      '-loop', '1', '-t', String(d4 + 0.5), '-i', shot3, // 2
      '-loop', '1', '-t', String(d1a), '-framerate', '30', '-i', cap1a.rgbPath, // 3
      '-loop', '1', '-t', String(d1a), '-framerate', '30', '-i', cap1a.alphaPath, // 4
      '-loop', '1', '-t', String(d1b), '-framerate', '30', '-i', cap1b.rgbPath, // 5
      '-loop', '1', '-t', String(d1b), '-framerate', '30', '-i', cap1b.alphaPath, // 6
      '-loop', '1', '-t', String(d2), '-framerate', '30', '-i', cap2.rgbPath, // 7
      '-loop', '1', '-t', String(d2), '-framerate', '30', '-i', cap2.alphaPath, // 8
      '-loop', '1', '-t', String(d4), '-framerate', '30', '-i', cap4.rgbPath, // 9
      '-loop', '1', '-t', String(d4), '-framerate', '30', '-i', cap4.alphaPath, // 10
    ];

    const uiDurs = [dUi1, dUi1, dUi1, dUi2, dUi3, dEnd];
    uiFiles.forEach((u, idx) => {
      ffArgs.push('-loop', '1', '-t', String(uiDurs[idx]), '-framerate', '30', '-i', u.path); // 11..16
    });

    [vo1, vo2, vo3, vo4, vo5, vo6, vo7, vo8].forEach((v) => {
      ffArgs.push('-i', v.path); // 17..24
    });

    // Cinema ambient score: minor tension early -> lush uplifting chord progression
    const scoreExpr =
      '0.07*sin(2*PI*196*t)*(0.6+0.4*sin(2*PI*0.2*t))' +
      '+0.055*sin(2*PI*246.94*t)*(0.5+0.5*cos(2*PI*0.25*t))' +
      '+0.05*sin(2*PI*293.66*t)' +
      '+0.045*sin(2*PI*392.00*t)*(0.5+0.5*sin(2*PI*0.33*t))' +
      '+0.12*sin(2*PI*58*t)*exp(-13*mod(t\\,0.58))';
    ffArgs.push(
      '-f', 'lavfi', '-t', String(totalDur + 0.5), '-i', `aevalsrc=exprs='${scoreExpr}|${scoreExpr}':s=44100`, // 25
      '-f', 'lavfi', '-t', '0.26', '-i', 'sine=frequency=880:sample_rate=44100', // 26
      '-f', 'lavfi', '-t', String(totalDur), '-i', 'color=c=0x34D399:s=1080x10:r=30' // 27
    );

    const fc = [];

    // Smooth 30fps Ken Burns slow push-in on all 3 photorealistic cinema shots
    const f1a = Math.ceil(d1a * 30);
    const f1b = Math.ceil(d1b * 30);
    const f2 = Math.ceil(d2 * 30);
    const f4 = Math.ceil(d4 * 30);

    fc.push(
      `[0:v]scale=1242:2208:force_original_aspect_ratio=increase,crop=1242:2208,zoompan=z='min(1.12,1+0.00045*on)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${f1a + f1b}:s=1080x1920:fps=30,format=yuv420p,split=2[bg1_a][bg1_b]`,
      `[bg1_a]trim=0:${d1a},setpts=PTS-STARTPTS[bg1a]`,
      `[bg1_b]trim=${d1a}:${(d1a + d1b).toFixed(2)},setpts=PTS-STARTPTS[bg1b]`,
      `[1:v]scale=1242:2208:force_original_aspect_ratio=increase,crop=1242:2208,zoompan=z='min(1.10,1+0.0005*on)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${f2}:s=1080x1920:fps=30,format=yuv420p,trim=0:${d2},setpts=PTS-STARTPTS[bg2]`,
      `[2:v]scale=1242:2208:force_original_aspect_ratio=increase,crop=1242:2208,zoompan=z='min(1.10,1+0.00045*on)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${f4}:s=1080x1920:fps=30,format=yuv420p,trim=0:${d4},setpts=PTS-STARTPTS[bg4]`
    );

    // Composite antialiased RGBA glass captions over live Ken Burns cinema footage
    fc.push(
      `[3:v][4:v]alphamerge[ov1a];[bg1a][ov1a]overlay=0:0:shortest=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v0]`,
      `[5:v][6:v]alphamerge[ov1b];[bg1b][ov1b]overlay=0:0:shortest=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v1]`,
      `[7:v][8:v]alphamerge[ov2];[bg2][ov2]overlay=0:0:shortest=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v2]`,
      `[9:v][10:v]alphamerge[ov4];[bg4][ov4]overlay=0:0:shortest=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v8]`
    );

    // UI frames (inputs 11..16 -> v3..v7 and v9)
    fc.push(
      `[11:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v3]`,
      `[12:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v4]`,
      `[13:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v5]`,
      `[14:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v6]`,
      `[15:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v7]`,
      `[16:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v9]`
    );

    // Chain xfade transitions
    let prev = 'v0';
    for (let i = 1; i < segs.length; i += 1) {
      const out = i === segs.length - 1 ? 'vchain' : `vx${i}`;
      fc.push(`[${prev}][v${i}]xfade=transition=${segs[i].tr.name}:duration=${segs[i].tr.dur}:offset=${starts[i]}[${out}]`);
      prev = out;
    }

    // Live voice-synced waveform inside iPhone during Stage 1 (starts[3]..starts[6])
    const tVo4 = Number((starts[3] + 0.14).toFixed(2));
    fc.push(
      `[20:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=${Math.round(tVo4 * 1000)}|${Math.round(tVo4 * 1000)},apad=whole_dur=${totalDur},asplit=2[vo4_aud][vo4_wave]`,
      `[vo4_wave]volume=2.2,showwaves=s=636x72:mode=cline:rate=30:colors=0x34D399:scale=cbrt,format=rgba,colorkey=0x000000:0.08:0.15[wavev]`,
      `[vchain][wavev]overlay=x=221:y=1346:enable='between(t,${tVo4},${starts[6]})'[vwave]`,
      `[vwave][27:v]overlay=x='-W+(W*t/${totalDur})':y=0:shortest=1[vout]`
    );

    // Voiceover timeline
    const voSchedule = [
      { inIdx: 17, start: 0.12, vol: 1.18, lbl: 'a1' },
      { inIdx: 18, start: starts[1] + 0.08, vol: 1.18, lbl: 'a2' },
      { inIdx: 19, start: starts[2] + 0.12, vol: 1.18, lbl: 'a3' },
      // vo4 already delayed in [vo4_aud]
      { inIdx: 21, start: starts[6] + 0.1, vol: 1.18, lbl: 'a5' },
      { inIdx: 22, start: starts[7] + 0.12, vol: 1.18, lbl: 'a6' },
      { inIdx: 23, start: starts[8] + 0.18, vol: 1.22, lbl: 'a7' },
      { inIdx: 24, start: starts[9] + 0.18, vol: 1.18, lbl: 'a8' },
    ];
    for (const v of voSchedule) {
      const ms = Math.round(v.start * 1000);
      fc.push(`[${v.inIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${v.vol},adelay=${ms}|${ms}[${v.lbl}]`);
    }
    fc.push(`[vo4_aud]volume=1.22[a4]`);
    fc.push(
      `[a1][a2][a3][a4][a5][a6][a7][a8]amix=inputs=8:duration=longest:normalize=0,apad=whole_dur=${totalDur},asplit=2[voice_mix][voice_sc]`
    );

    // Chime at Stage 3 mastery
    const chimeMs = Math.round((starts[7] + 0.06) * 1000);
    fc.push(`[26:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.18,afade=t=out:st=0.06:d=0.18,adelay=${chimeMs}|${chimeMs}[sfx_chime]`);

    // Auto-ducked cinema score + EBU R128 -14 LUFS mastering
    fc.push(
      `[25:a]lowpass=f=1900,volume=0.25,afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(1, totalDur - 1.1).toFixed(2)}:d=1.1[bgm_clean]`,
      `[bgm_clean][voice_sc]sidechaincompress=threshold=0.03:ratio=5:attack=15:release=260[bgm_ducked]`,
      `[voice_mix][bgm_ducked][sfx_chime]amix=inputs=3:duration=longest:normalize=0,atrim=0:${totalDur},loudnorm=I=-14:TP=-1.5:LRA=9[aout]`
    );

    fs.mkdirSync(path.dirname(outMp4), { recursive: true });
    ffArgs.push(
      '-filter_complex', fc.join(';'),
      '-map', '[vout]',
      '-map', '[aout]',
      '-t', String(totalDur),
      '-r', '30',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-ar', '48000',
      '-b:a', '160k',
      '-movflags', '+faststart',
      outMp4
    );

    await execFileAsync('ffmpeg', ffArgs, { timeout: 180000 });
    const size = fs.statSync(outMp4).size;
    console.log(`4/4 Done! Flagship Launch Trailer: ${outMp4} (${(size / 1024 / 1024).toFixed(2)} MB, ${totalDur}s)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
