/**
 * Publishes a pre-rendered vertical MP4 (e.g. Google Flow Ultra launch commercial)
 * to YouTube Shorts using the official YouTube Data API v3 publisher.
 *
 * Usage:
 *   node scripts/publish-trailer.mjs --video <path-to-mp4> [--title "..."] [--campaign "..."]
 */
import fs from 'node:fs';
import { publishToYouTubeShorts } from './publishers/youtube.mjs';

function argValue(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

async function main() {
  const videoPath = argValue('--video');
  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error(`Missing or unreadable --video file: ${videoPath}`);
  }

  const campaign = argValue('--campaign', 'flow_commercial_v1');
  const title = argValue(
    '--title',
    'You know 5,000 English words… so why freeze in meetings? | SpeakLoop #Shorts'
  );

  const deckUrl = `https://theosunny.github.io/speakloop-web/decks/polite-pushback-work/?utm_source=youtube_shorts&utm_medium=launch_trailer&utm_campaign=${encodeURIComponent(campaign)}`;
  const hubUrl = `https://theosunny.github.io/speakloop-web/?utm_source=youtube_shorts&utm_medium=launch_trailer&utm_campaign=${encodeURIComponent(campaign)}`;

  const description = [
    '🎯 Practice real meeting & interview sentences with 3-stage blind recall (Shadow → Cloze → Blind Recall):',
    deckUrl,
    '',
    'Flashcards train your eyes — not your mouth.',
    'SpeakLoop helps you master whole natural spoken sentences in English, Japanese, French, and Chinese with 18 neural voices and 1-tap shareable decks.',
    '',
    '📱 Download SpeakLoop Free on iOS App Store:',
    'https://apps.apple.com/app/id6840235105',
    '',
    '🌐 Free Spoken Decks Web Hub:',
    hubUrl,
    '',
    '#Shorts #SpokenEnglish #BusinessEnglish #LearnEnglish #LanguageLearning #SpeakLoop #iOSApp',
  ].join('\n');

  const result = await publishToYouTubeShorts({
    videoPath,
    metadata: {
      title,
      description,
      tags: [
        'Shorts',
        'SpokenEnglish',
        'BusinessEnglish',
        'LearnEnglish',
        'EnglishFluency',
        'SpeakLoop',
        'TechCareers',
        'MeetingEnglish',
      ],
      defaultLanguage: 'en',
      defaultAudioLanguage: 'en',
      categoryId: '27',
    },
    privacyStatus: 'public',
  });

  console.log('[YouTube Shorts Trailer]', JSON.stringify(result));
  if (result.skipped) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
