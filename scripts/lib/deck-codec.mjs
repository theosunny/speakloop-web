/**
 * Wire-compatible SpeakLoop Deck Codec (SLDECK1:...)
 * Matches spoken-english-app/src/lib/deckShare.ts byte-for-byte.
 */
export const DECK_CODE_PREFIX = 'SLDECK1:';
export const APP_STORE_URL = 'https://apps.apple.com/app/id6840235105';
export const SITE_BASE_URL = 'https://theosunny.github.io/speakloop-web';
export const DECK_DEEP_LINK_PREFIX = 'speakloop://import?deck=';
export const DECK_WEB_IMPORT_PREFIX = `${SITE_BASE_URL}/import/?deck=`;
export const MAX_SHARED_DECK_CARDS = 40;
export const VALID_LANGUAGES = new Set(['en', 'ja', 'fr', 'zh']);

export function encodeSharedDeck(deck) {
  if (!deck || !VALID_LANGUAGES.has(deck.language)) {
    throw new Error('Invalid or unsupported deck language.');
  }
  const title = String(deck.title || '').trim().slice(0, 60);
  if (!title) throw new Error('Deck title is required.');

  const cards = (deck.cards || [])
    .slice(0, MAX_SHARED_DECK_CARDS)
    .map((c) => {
      const english = String(c.english || '').trim().slice(0, 400);
      if (!english) return null;
      const meaning = String(c.meaning || '').trim().slice(0, 400);
      const scenario = String(c.scenario || 'Daily').trim().slice(0, 32) || 'Daily';
      const keyPhrase = String(c.keyPhrase || '').trim().slice(0, 120);
      const notes = String(c.notes || '').trim().slice(0, 240);
      const tuple = [english, meaning];
      if (notes) tuple.push(scenario, keyPhrase, notes);
      else if (keyPhrase) tuple.push(scenario, keyPhrase);
      else if (scenario !== 'Daily') tuple.push(scenario);
      return tuple;
    })
    .filter(Boolean);

  if (cards.length === 0) throw new Error('Deck must have at least 1 card.');

  const wire = { v: 1, t: title, l: deck.language, c: cards };
  const author = String(deck.author || '').trim().slice(0, 40);
  const description = String(deck.description || '').trim().slice(0, 140);
  if (author) wire.a = author;
  if (description) wire.d = description;

  const b64url = Buffer.from(JSON.stringify(wire), 'utf8').toString('base64url');
  const code = `${DECK_CODE_PREFIX}${b64url}`;
  return {
    code,
    deepLink: `${DECK_DEEP_LINK_PREFIX}${encodeURIComponent(code)}`,
    webImportUrl: `${DECK_WEB_IMPORT_PREFIX}${encodeURIComponent(code)}`,
    cardCount: cards.length,
  };
}

export function extractDeckCode(rawInput) {
  if (typeof rawInput !== 'string') return null;
  let s = rawInput.trim();
  if (!s || s.includes('\u0000') || s.length > 131072) return null;
  const q = s.match(/[?&]deck=([^&\s]+)/i);
  if (q?.[1]) {
    try {
      s = decodeURIComponent(q[1]);
    } catch {
      s = q[1];
    }
  }
  const m = s.match(/SLDECK1:[A-Za-z0-9_-]{8,}/);
  return m ? m[0] : null;
}

export function decodeSharedDeck(rawInput) {
  const code = extractDeckCode(rawInput);
  if (!code) throw new Error('No valid SLDECK1 deck code found.');
  const payload = code.slice(DECK_CODE_PREFIX.length);
  const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!parsed || parsed.v !== 1 || !VALID_LANGUAGES.has(parsed.l) || !Array.isArray(parsed.c) || parsed.c.length === 0) {
    throw new Error('Malformed deck payload.');
  }
  return {
    version: 1,
    title: String(parsed.t || 'Shared Deck'),
    author: String(parsed.a || ''),
    description: String(parsed.d || ''),
    language: parsed.l,
    cards: parsed.c.map((row) => ({
      english: String(row[0] || ''),
      meaning: String(row[1] || ''),
      scenario: String(row[2] || 'Daily'),
      keyPhrase: String(row[3] || ''),
      notes: String(row[4] || ''),
    })),
  };
}
