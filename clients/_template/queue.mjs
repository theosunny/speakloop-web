/**
 * Starter client content queue showing all 3 visual card templates:
 *   - 'comparison': X vs Y contrast card
 *   - 'metric-tip': Pain Point -> Fix -> Impact card
 *   - 'checklist':  3-Step Actionable Framework card
 */
export const CONTENT_QUEUE = [
  {
    id: 'saas-tip-01',
    locale: 'en',
    theme: 'dark',
    template: 'metric-tip',
    badge: 'AcmeApp · Founder Playbook',
    headline: 'Cut Onboarding Drop-off by 40%',
    problem: 'Forcing sign-up before users experience core value kills 60% of first-session conversions.',
    solution: 'Let visitors try 1 interactive workflow immediately in guest mode, then prompt sign-in on save.',
    metric: '+40% activation in 7 days',
    tip: 'Value first, account wall second.',
    targetUrl: 'https://example.com/',
    postText:
      'Forcing sign-up on screen 1 kills indie app activation.\n\nLet users finish 1 real task in guest mode first, then offer 1-tap sync.\n\nFull playbook:\n{url}\n#IndieHackers #SaaS #BuildInPublic',
  },
  {
    id: 'saas-check-01',
    locale: 'en',
    theme: 'light',
    template: 'checklist',
    badge: 'AcmeApp · Launch Checklist',
    headline: '3-Step Global Launch Loop',
    steps: [
      'Publish 5 free SEO landing pages targeting real user pain points',
      'Turn each page into 15 daily high-save visual cards (no hard sells)',
      'Track every channel with UTM links and double down on winners',
    ],
    tip: 'Distribution compounds when every post links to something genuinely useful.',
    targetUrl: 'https://example.com/',
    postText:
      'Our 3-step zero-ad distribution loop for indie apps:\n\n1. Free SEO utility pages\n2. Daily visual cards\n3. UTM-tracked iteration\n\nSee it live:\n{url}\n#BuildInPublic #Growth',
  },
];
