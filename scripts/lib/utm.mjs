/**
 * Deterministic UTM attribution helper for multi-channel growth tracking.
 * Preserves existing query parameters and hash fragments safely.
 */
export function appendUtmParams(
  rawUrl,
  { source, medium = 'social_auto', campaign, content } = {}
) {
  const url = new URL(rawUrl);
  if (source) url.searchParams.set('utm_source', String(source).trim());
  if (medium) url.searchParams.set('utm_medium', String(medium).trim());
  if (campaign) url.searchParams.set('utm_campaign', String(campaign).trim());
  if (content) url.searchParams.set('utm_content', String(content).trim());
  return url.toString();
}
