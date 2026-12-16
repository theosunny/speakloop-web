# SpeakLoop Multi-Client Global Growth & Auto-Distribution Engine

- **Live Web Hub**: https://theosunny.github.io/speakloop-web/
- **Universal Deck Import**: https://theosunny.github.io/speakloop-web/import/
- **Curated Spoken Decks**: https://theosunny.github.io/speakloop-web/decks/
- **App Store**: https://apps.apple.com/app/id6840235105

## Capabilities
- **Multi-Client Architecture (`clients/<id>/`)**: Onboard any indie app or SaaS client in 10 minutes with `npm run init:client -- <id> "<Brand Name>" https://their-site.com`.
- **3 Brand-Aware Visual Card Templates (`1200×675`)**: `comparison` (Before/After), `metric-tip` (Pain → Fix → Metric), `checklist` (3-Step Framework).
- **9:16 Vertical Shorts/Reels/TikTok Video (`1080×1920` H.264/AAC MP4)**: Auto-renders 3-slide vertical hook → spoken chunks (+ neural voice audio) → 3-second blind recall CTA.
- **Full UTM + Apple App Store `ct=` Attribution**: Every distributed link carries per-channel `utm_source` & `utm_campaign`, and the Web Hub automatically forwards them into Apple's App Store Analytics `ct=` campaign token.
- **Official Multi-Channel Publishers**: X API v2, Bluesky ATProto (UTF-8 Japanese/CJK hashtags + links), and generic JSON Webhook (`WEBHOOK_POST_URL` for Postiz / Buffer / Make / Zapier / Discord).

## GitHub Actions Secrets (`Settings → Secrets and variables → Actions`)
- **Bluesky**: `BLUESKY_HANDLE`, `BLUESKY_APP_PASSWORD`
- **X (Twitter)**: `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`
- **Webhook / Postiz / Buffer (optional)**: `WEBHOOK_POST_URL`, `WEBHOOK_AUTH_TOKEN`
