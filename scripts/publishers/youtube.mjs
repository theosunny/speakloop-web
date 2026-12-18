import fs from 'node:fs';

export function isYouTubeConfigured(env = process.env) {
  return Boolean(
    env.YOUTUBE_CLIENT_ID?.trim() &&
      env.YOUTUBE_CLIENT_SECRET?.trim() &&
      env.YOUTUBE_REFRESH_TOKEN?.trim()
  );
}

/**
 * Builds YouTube Shorts-optimized metadata (title <= 100 chars with #Shorts,
 * description with UTM-tracked deck link at the top, and targeted tags).
 */
export function buildYouTubeShortMetadata(item, trackedUrl, brand = {}) {
  const isJa = item.locale === 'ja';
  const brandName = brand.name || 'SpeakLoop';
  const rawTitle = isJa
    ? `「${item.native}」自然なビジネス英語フレーズ #Shorts`
    : `Stop saying "${item.textbook}" → Say this instead #Shorts`;
  const title = rawTitle.length <= 100 ? rawTitle : `${rawTitle.slice(0, 91)}… #Shorts`;

  const description = isJa
    ? [
        `🎯 3ステップ暗唱でそのまま練習できる無料フレーズ集：`,
        trackedUrl,
        '',
        `✕ 教科書の硬い英語：${item.textbook}`,
        `✓ ネイティブ表現：${item.native}`,
        item.chunks?.length ? `語塊：${item.chunks.join(' / ')}` : '',
        item.tip ? `ポイント：${item.tip}` : '',
        '',
        `📱 ${brandName} (iOS): ${brand.ctaUrl || 'https://apps.apple.com/app/id6840235105'}`,
        '#Shorts #英語学習 #ビジネス英語 #英会話 #シャドーイング',
      ]
        .filter((l) => l !== '')
        .join('\n')
    : [
        `🎯 Practice this full deck with 3-stage blind recall (free):`,
        trackedUrl,
        '',
        `✕ Textbook: ${item.textbook || item.problem || ''}`,
        `✓ Natural Spoken: ${item.native || item.solution || ''}`,
        item.chunks?.length ? `Chunks: ${item.chunks.join(' / ')}` : '',
        item.tip ? `Tip: ${item.tip}` : '',
        '',
        `📱 ${brandName} (iOS): ${brand.ctaUrl || 'https://apps.apple.com/app/id6840235105'}`,
        '#Shorts #SpokenEnglish #LearnEnglish #BusinessEnglish #LanguageLearning',
      ]
        .filter((l) => l !== '')
        .join('\n');

  const tags = isJa
    ? ['Shorts', '英語学習', 'ビジネス英語', '英会話', 'シャドーイング', '外資系英語', brandName]
    : ['Shorts', 'SpokenEnglish', 'LearnEnglish', 'BusinessEnglish', 'EnglishFluency', brandName];

  return {
    title,
    description,
    tags,
    defaultLanguage: isJa ? 'ja' : 'en',
    defaultAudioLanguage: 'en',
    categoryId: '27', // Education
  };
}

async function exchangeRefreshToken({ clientId, clientSecret, refreshToken }) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.access_token) {
    throw new Error(`YouTube OAuth token refresh failed (${res.status}): ${JSON.stringify(json)}`);
  }
  return json.access_token;
}

/**
 * Uploads a 9:16 vertical MP4 as a YouTube Short using YouTube Data API v3 resumable upload.
 * Zero third-party dependencies, 100% official API.
 */
export async function publishToYouTubeShorts({
  videoPath,
  metadata,
  privacyStatus = 'public',
  env = process.env,
}) {
  if (!isYouTubeConfigured(env)) {
    return {
      skipped: true,
      reason: 'Missing YOUTUBE_CLIENT_ID/YOUTUBE_CLIENT_SECRET/YOUTUBE_REFRESH_TOKEN',
    };
  }
  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error(`YouTube Shorts video file not found: ${videoPath}`);
  }

  const accessToken = await exchangeRefreshToken({
    clientId: env.YOUTUBE_CLIENT_ID.trim(),
    clientSecret: env.YOUTUBE_CLIENT_SECRET.trim(),
    refreshToken: env.YOUTUBE_REFRESH_TOKEN.trim(),
  });

  const videoBuf = fs.readFileSync(videoPath);
  const bodyMetadata = {
    snippet: {
      title: metadata.title,
      description: metadata.description,
      tags: metadata.tags,
      categoryId: metadata.categoryId || '27',
      defaultLanguage: metadata.defaultLanguage || 'en',
      defaultAudioLanguage: metadata.defaultAudioLanguage || 'en',
    },
    status: {
      privacyStatus: env.YOUTUBE_PRIVACY_STATUS?.trim() || privacyStatus,
      selfDeclaredMadeForKids: false,
    },
  };

  // Step 1: Initiate resumable upload session
  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(videoBuf.length),
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify(bodyMetadata),
    }
  );
  const uploadUrl = initRes.headers.get('location');
  if (!initRes.ok || !uploadUrl) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(`YouTube resumable init failed (${initRes.status}): ${errText.slice(0, 400)}`);
  }

  // Step 2: Upload MP4 bytes
  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Length': String(videoBuf.length),
      'Content-Type': 'video/mp4',
    },
    body: videoBuf,
  });
  const uploadJson = await uploadRes.json().catch(() => null);
  if (!uploadRes.ok || !uploadJson?.id) {
    throw new Error(`YouTube MP4 upload failed (${uploadRes.status}): ${JSON.stringify(uploadJson)}`);
  }

  return {
    skipped: false,
    videoId: uploadJson.id,
    url: `https://youtube.com/shorts/${uploadJson.id}`,
    privacyStatus: uploadJson.status?.privacyStatus || privacyStatus,
  };
}
