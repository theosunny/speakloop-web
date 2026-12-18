/**
 * Assembles the 4 real Google Flow Ultra (Omni 1.2 Flash) 24fps cinema clips
 * into a cohesive 28-second 1080x1920 vertical launch commercial:
 *  - Scene 1 (0.0-6.0s): Real conference room freeze (native dialogue + room tension, quiet dramatic opening)
 *  - Scene 2 (6.0-10.0s): SpeakLoop iPhone UI waveform macro (upbeat studio BGM fades in cleanly!)
 *  - Scene 3 (10.0-16.0s): Golden-hour cafe spoken practice (native lip-synced dialogue + studio BGM)
 *  - Scene 4 (16.0-24.0s): Sunlit morning meeting confident payoff + colleagues nodding (native dialogue + BGM)
 *  - Scene 5 (24.0-28.4s): Apple-grade SpeakLoop Hero End Card (real App Icon + studio CTA voiceover + music resolve)
 *
 * Audio is mastered in a decoupled 48kHz stereo PCM WAV pass (ZERO asplit/showwaves/sidechain stutter!).
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { renderHtmlToPng } from './render-card.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function loadAppIconDataUri() {
  const iconPath = path.join(REPO_ROOT, 'assets', 'icon.png');
  return fs.existsSync(iconPath)
    ? `data:image/png;base64,${fs.readFileSync(iconPath).toString('base64')}`
    : '';
}

async function probeDuration(filePath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  return Number.parseFloat(stdout.trim());
}

async function fetchEndCtaTts(outMp3) {
  const brand = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'clients', 'speakloop', 'brand.json'), 'utf8')
  );
  const res = await fetch(`${brand.ttsApiBaseUrl.replace(/\/+$/, '')}/api/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SpeakLoop-Cloud-Consent': 'granted',
    },
    body: JSON.stringify({
      text: 'SpeakLoop. Master full sentences. Free on the App Store.',
      language: 'en',
      voiceStyle: 'male',
      rate: 1.0,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`CTA TTS failed: ${res.status}`);
  fs.writeFileSync(outMp3, Buffer.from(await res.arrayBuffer()));
  return probeDuration(outMp3);
}

function buildEndCardHtml(iconUri) {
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
      radial-gradient(circle at 50% 30%, rgba(52,211,153,0.30) 0%, rgba(52,211,153,0) 48%),
      radial-gradient(circle at 50% 80%, rgba(59,130,246,0.16) 0%, rgba(59,130,246,0) 48%),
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
  <div class="sub">Free work &amp; interview decks in the link ↓</div>
</div></div>
</body></html>`;
}

async function main() {
  const flowDir = path.join(REPO_ROOT, 'assets', 'flow');
  const clips = [
    path.join(flowDir, 'clip1_meeting_freeze.mp4'),
    path.join(flowDir, 'clip2_iphone_waveform.mp4'),
    path.join(flowDir, 'clip3_cafe_practice.mp4'),
    path.join(flowDir, 'clip4_meeting_confident.mp4'),
  ];
  const bgmPath = path.join(REPO_ROOT, 'assets', 'bgm-studio.mp3');
  const outMp4 = path.join(REPO_ROOT, 'out', 'speakloop', 'speakloop-google-flow-commercial-9x16.mp4');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'speakloop-flow-cut-'));
  try {
    const [d1, d2, d3, d4] = await Promise.all(clips.map(probeDuration));
    const ctaMp3 = path.join(tmpDir, 'cta.mp3');
    const endCardPng = path.join(tmpDir, 'endcard.png');
    const [dCta] = await Promise.all([
      fetchEndCtaTts(ctaMp3),
      renderHtmlToPng({
        width: 1080,
        height: 1920,
        outPath: endCardPng,
        html: buildEndCardHtml(loadAppIconDataUri()),
      }),
    ]);

    const dEnd = Number(Math.max(4.4, dCta + 0.65).toFixed(2));
    const scenesDur = Number((d1 + d2 + d3 + d4).toFixed(3));
    const fadeDur = 0.35;
    const endStart = Number((scenesDur - fadeDur).toFixed(3));
    const totalDur = Number((endStart + dEnd).toFixed(2));
    const bgmStart = Number((d1 - 0.15).toFixed(2)); // Quiet dramatic Scene 1 -> upbeat studio groove kicks in right on Scene 2!

    console.log(`Timings: c1=${d1.toFixed(2)}s c2=${d2.toFixed(2)}s c3=${d3.toFixed(2)}s c4=${d4.toFixed(2)}s end=${dEnd}s => total=${totalDur}s`);

    // PASS 1: Clean decoupled 48kHz Stereo PCM Audio Master
    // Concatenates all 4 native Google Omni 1.2 Flash dialogue tracks + CTA voiceover cleanly,
    // then lays studio BGM starting right at Scene 2 (zero stuttering, zero sidechain pumping!).
    const masterWav = path.join(tmpDir, 'master_audio.wav');
    const ctaDelayMs = Math.round((endStart + 0.25) * 1000);
    const bgmDelayMs = Math.round(bgmStart * 1000);
    const bgmDur = Number((totalDur - bgmStart + 0.5).toFixed(2));

    const audioFc = [
      `[0:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=1.95[a0]`,
      `[1:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=1.50[a1]`,
      `[2:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=2.05[a2]`,
      `[3:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=2.10,afade=t=out:st=${Math.max(0.5, d4 - 0.35).toFixed(2)}:d=0.35[a3]`,
      `[a0][a1][a2][a3]concat=n=4:v=0:a=1,apad=whole_dur=${totalDur},atrim=0:${totalDur}[dlg]`,
      `[4:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=1.22,adelay=${ctaDelayMs}|${ctaDelayMs},apad=whole_dur=${totalDur},atrim=0:${totalDur}[cta]`,
      `[5:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,atrim=0:${bgmDur},volume=0.22,afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(0.5, bgmDur - 1.6).toFixed(2)}:d=1.6,adelay=${bgmDelayMs}|${bgmDelayMs},apad=whole_dur=${totalDur},atrim=0:${totalDur}[bgm]`,
      `[dlg][cta][bgm]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.86:attack=5:release=60[aout]`,
    ].join(';');

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i', clips[0],
        '-i', clips[1],
        '-i', clips[2],
        '-i', clips[3],
        '-i', ctaMp3,
        '-stream_loop', '-1', '-i', bgmPath,
        '-filter_complex', audioFc,
        '-map', '[aout]',
        '-t', String(totalDur),
        '-ar', '48000',
        '-ac', '2',
        '-c:a', 'pcm_s16le',
        masterWav,
      ],
      { timeout: 90000 }
    );

    // PASS 2: Clean 1080x1920 24fps Cinema Video Master + Clean PCM->AAC Audio Mux
    const videoFc = [
      `[0:v]scale=1080:1920:flags=lanczos,fps=24,format=yuv420p,setsar=1,setpts=PTS-STARTPTS[v0]`,
      `[1:v]scale=1080:1920:flags=lanczos,fps=24,format=yuv420p,setsar=1,setpts=PTS-STARTPTS[v1]`,
      `[2:v]scale=1080:1920:flags=lanczos,fps=24,format=yuv420p,setsar=1,setpts=PTS-STARTPTS[v2]`,
      `[3:v]scale=1080:1920:flags=lanczos,fps=24,format=yuv420p,setsar=1,setpts=PTS-STARTPTS[v3]`,
      `[v0][v1][v2][v3]concat=n=4:v=1:a=0,settb=AVTB,setpts=PTS-STARTPTS[vscenes]`,
      `[4:v]fps=24,format=yuv420p,setsar=1,settb=AVTB,setpts=PTS-STARTPTS[vend]`,
      `[vscenes][vend]xfade=transition=fadeblack:duration=${fadeDur}:offset=${endStart}[vout]`,
    ].join(';');

    fs.mkdirSync(path.dirname(outMp4), { recursive: true });
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i', clips[0],
        '-i', clips[1],
        '-i', clips[2],
        '-i', clips[3],
        '-loop', '1', '-t', String(dEnd), '-framerate', '24', '-i', endCardPng,
        '-i', masterWav,
        '-filter_complex', videoFc,
        '-map', '[vout]',
        '-map', '5:a',
        '-t', String(totalDur),
        '-r', '24',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '18',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-ar', '48000',
        '-b:a', '192k',
        '-movflags', '+faststart',
        outMp4,
      ],
      { timeout: 180000 }
    );

    const sizeMB = (fs.statSync(outMp4).size / 1024 / 1024).toFixed(2);
    console.log(`✅ Final Google Flow Commercial ready: ${outMp4} (${sizeMB} MB, ${totalDur}s)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
