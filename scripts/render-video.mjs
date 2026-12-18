import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { escHtml, renderHtmlToPng } from './render-card.mjs';

const execFileAsync = promisify(execFile);

function buildVerticalSlideHtml({ badge, stepLabel, mainHtml, footer, isDark = true, brand = {} }) {
  const theme = brand.theme || {};
  const bg = isDark
    ? theme.darkRadial || 'radial-gradient(circle at 50% 10%, #24242E 0%, #09090C 70%)'
    : theme.lightLinear || 'linear-gradient(180deg, #F8F9FB 0%, #E9ECF2 100%)';
  const ink = isDark ? '#FFFFFF' : '#111114';
  const muted = isDark ? 'rgba(255,255,255,0.62)' : '#6B7280';
  const pillBg = isDark ? 'rgba(255,255,255,0.12)' : theme.accent || '#111114';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; overflow: hidden;
    background: ${bg}; color: ${ink};
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Hiragino Sans", "Noto Sans CJK JP", "PingFang SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .wrap {
    width: 1080px; height: 1920px;
    padding: 190px 76px 210px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .badge {
    align-self: flex-start;
    padding: 14px 30px; border-radius: 999px;
    background: ${pillBg}; color: #fff;
    font-size: 30px; font-weight: 700;
  }
  .step {
    font-size: 30px; font-weight: 800; letter-spacing: 1px;
    text-transform: uppercase; color: ${muted}; margin-bottom: 28px;
  }
  .center { display: flex; flex-direction: column; gap: 36px; }
  .card {
    background: ${isDark ? 'rgba(255,255,255,0.07)' : '#FFFFFF'};
    border: 2px solid ${isDark ? 'rgba(255,255,255,0.14)' : 'rgba(17,17,20,0.09)'};
    border-radius: 40px; padding: 56px 48px;
    display: flex; flex-direction: column; gap: 32px;
  }
  .chunks { display: flex; flex-wrap: wrap; gap: 16px; }
  .chunk {
    background: ${isDark ? 'rgba(255,255,255,0.12)' : '#F1F2F6'};
    border: 1.5px solid ${isDark ? 'rgba(255,255,255,0.18)' : 'rgba(17,17,20,0.12)'};
    border-radius: 20px; padding: 14px 26px;
    font-size: 32px; font-weight: 750; color: ${ink};
  }
  .footer {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 30px; font-weight: 700; color: ${muted};
  }
  .brand { color: ${ink}; font-weight: 850; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="badge">${escHtml(badge)}</div>
    <div class="center">
      <div class="step">${escHtml(stepLabel)}</div>
      <div class="card">${mainHtml}</div>
    </div>
    <div class="footer">
      <span>${escHtml(footer)}</span>
      <span class="brand">${escHtml(brand.footerBrand || brand.name || 'SpeakLoop')}</span>
    </div>
  </div>
</body>
</html>`;
}

async function fetchNeuralTtsMp3(text, ttsApiBaseUrl, outMp3Path) {
  if (!ttsApiBaseUrl || !text) return null;
  try {
    const res = await fetch(`${ttsApiBaseUrl.replace(/\/+$/, '')}/api/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SpeakLoop-Cloud-Consent': 'granted',
      },
      body: JSON.stringify({ text, language: 'en', voiceStyle: 'female', rate: 1.0 }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('audio')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1500) return null;
    fs.writeFileSync(outMp3Path, buf);
    return outMp3Path;
  } catch {
    return null;
  }
}

/**
 * Generates a 1080x1920 (9:16) Shorts/Reels/TikTok MP4 video with 3 slides
 * (Hook -> Natural Spoken + Neural Voice -> 3s Blind Recall CTA).
 */
export async function renderVerticalShortVideo(item, outMp4Path, brand = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'speakloop-vid-'));
  const isJa = item.locale === 'ja';
  const isDark = item.theme !== 'light';

  try {
    const slide1Path = path.join(tmpDir, 's1.png');
    const slide2Path = path.join(tmpDir, 's2.png');
    const slide3Path = path.join(tmpDir, 's3.png');

    const hookText = item.textbook || item.problem || item.headline || item.badge;
    const heroText = item.native || item.solution || (item.steps || [])[0] || item.headline;
    const chunks = item.chunks || (item.steps || []).slice(0, 3);

    await renderHtmlToPng({
      width: 1080,
      height: 1920,
      outPath: slide1Path,
      html: buildVerticalSlideHtml({
        badge: item.badge,
        stepLabel: isJa ? '01 · こう言ってませんか？' : '01 · Stop saying this',
        mainHtml: `
          <div style="font-size:34px;font-weight:800;color:#F87171;">✕ ${isJa ? '教科書の硬い英語' : 'Stiff Textbook'}</div>
          <div style="font-size:58px;font-weight:750;line-height:1.25;text-decoration:line-through;opacity:0.78;">${escHtml(hookText)}</div>`,
        footer: isJa ? 'もっと自然な言い方 →' : 'Try this instead →',
        isDark,
        brand,
      }),
    });

    await renderHtmlToPng({
      width: 1080,
      height: 1920,
      outPath: slide2Path,
      html: buildVerticalSlideHtml({
        badge: item.badge,
        stepLabel: isJa ? '02 · ネイティブの自然な語塊' : '02 · Natural Spoken Chunks',
        mainHtml: `
          <div style="font-size:34px;font-weight:800;color:#4ADE80;">✓ ${isJa ? 'そのまま使える表現' : 'Say This Instead'}</div>
          <div style="font-size:60px;font-weight:850;line-height:1.24;letter-spacing:-1px;">${escHtml(heroText)}</div>
          <div class="chunks">${chunks.map((c) => `<span class="chunk">${escHtml(c)}</span>`).join('')}</div>`,
        footer: isJa ? '語塊ごと声に出して練習' : 'Shadow the natural chunks',
        isDark,
        brand,
      }),
    });

    await renderHtmlToPng({
      width: 1080,
      height: 1920,
      outPath: slide3Path,
      html: buildVerticalSlideHtml({
        badge: item.badge,
        stepLabel: isJa ? '03 · 3秒暗唱チャレンジ' : '03 · 3-Second Blind Recall',
        mainHtml: `
          <div style="font-size:48px;font-weight:850;line-height:1.3;">${
            isJa ? '画面を見ずに\nいま声に出して言ってみよう' : 'Look away and say it\nout loud from memory'
          }</div>
          <div style="font-size:34px;line-height:1.45;opacity:0.78;">${escHtml(item.tip || '')}</div>
          <div class="chunk" style="align-self:flex-start;">${
            isJa ? 'プロフィールのリンクから無料練習 →' : 'Free 1-tap deck in link →'
          }</div>`,
        footer: brand.ctaLabel || 'Download on App Store',
        isDark: !isDark,
        brand,
      }),
    });

    // Optional real neural voice for Slide 2 (gracefully falls back to silent track if offline)
    const ttsMp3 = await fetchNeuralTtsMp3(
      item.native,
      brand.ttsApiBaseUrl,
      path.join(tmpDir, 'voice.mp3')
    );

    const concatList = path.join(tmpDir, 'slides.txt');
    fs.writeFileSync(
      concatList,
      [
        `file '${slide1Path}'`,
        'duration 3.0',
        `file '${slide2Path}'`,
        'duration 6.0',
        `file '${slide3Path}'`,
        'duration 4.0',
        `file '${slide3Path}'`,
      ].join('\n') + '\n'
    );

    fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
    const ffArgs = ['-y', '-f', 'concat', '-safe', '0', '-i', concatList];
    if (ttsMp3) {
      // Slide 2 (3.2s): Play real neural voice + Slide 3 (9.2s): Play subtle 880Hz chime cue for 3s blind recall
      ffArgs.push(
        '-i',
        ttsMp3,
        '-f',
        'lavfi',
        '-t',
        '0.18',
        '-i',
        'sine=frequency=880:sample_rate=44100',
        '-filter_complex',
        '[1:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=3200|3200[v1];[2:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.14,afade=t=out:st=0.05:d=0.13,adelay=9200|9200[chime];[v1][chime]amix=inputs=2:duration=longest:normalize=0,apad=whole_dur=13[aout]',
        '-map',
        '0:v',
        '-map',
        '[aout]'
      );
    } else {
      ffArgs.push(
        '-f',
        'lavfi',
        '-i',
        'anullsrc=r=44100:cl=stereo',
        '-map',
        '0:v',
        '-map',
        '1:a'
      );
    }
    ffArgs.push(
      '-t',
      '13',
      '-r',
      '30',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      outMp4Path
    );

    await execFileAsync('ffmpeg', ffArgs, { timeout: 60000 });
    return { outMp4Path, hasVoiceAudio: Boolean(ttsMp3) };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
