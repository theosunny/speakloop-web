# SpeakLoop Global Web Hub & Automated Distribution

- **Live Web Hub**: https://theosunny.github.io/speakloop-web/
- **Universal Deck Import**: https://theosunny.github.io/speakloop-web/import/
- **Curated Spoken Decks**: https://theosunny.github.io/speakloop-web/decks/
- **App Store**: https://apps.apple.com/app/id6840235105

## Enable Hands-Free Daily X + Bluesky Posting (2-Minute Setup)

Go to **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**:

### 1. Bluesky (100% Free, 30-second setup)
1. Open Bluesky → Settings → Privacy & Security → **App Passwords** → Add App Password.
2. Add 2 GitHub Secrets:
   - `BLUESKY_HANDLE` (e.g. `speakloop.bsky.social`)
   - `BLUESKY_APP_PASSWORD` (e.g. `xxxx-xxxx-xxxx-xxxx`)

### 2. X / Twitter (Official Free Tier — 500 posts/month)
1. Open https://developer.x.com → Create Project/App → User authentication settings (**Read and write**).
2. Generate Keys & Tokens and add 4 GitHub Secrets:
   - `X_API_KEY`
   - `X_API_SECRET`
   - `X_ACCESS_TOKEN`
   - `X_ACCESS_SECRET`

Once added, `.github/workflows/daily-distribute.yml` automatically runs **every day at 13:00 UTC (9:00 AM EST / 22:00 JST)**, renders a fresh `1200×675` Textbook-vs-Native visual card, alternates **Global English** & **Japan English**, and posts to X + Bluesky with clickable Web Deck import links.

You can also trigger a test run anytime from **GitHub → Actions → Daily SpeakLoop Global Auto-Distribution → Run workflow** (`dry_run: true` to preview without posting).
