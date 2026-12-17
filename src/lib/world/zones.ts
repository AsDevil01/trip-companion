// Which corner of the Home island a trip belongs to, from its theme or from words in what someone types.
import type { Idea } from '@/lib/ideas';
import type { TripThemeName } from '@/theme/tokens';

export type Zone = Exclude<TripThemeName, 'plain'>;

const WORDS: [Zone, RegExp][] = [
  ['beach', /\b(beach|beaches|sea|goa|gokarna|varkala|andaman|pondicherry|puducherry|alibaug|diu|sand|surf)\b/i],
  ['snow', /\b(snow|ski|manali|ladakh|leh|kashmir|gulmarg|spiti|himalaya|himalayas|auli|sikkim|gangtok|tawang)\b/i],
  ['backwaters', /\b(backwater|backwaters|alleppey|alappuzha|kumarakom|houseboat|kerala)\b/i],
  ['desert', /\b(desert|rajasthan|jaisalmer|jaipur|jodhpur|udaipur|bikaner|pushkar|camel|fort|forts|rann|kutch)\b/i],
  ['heritage', /\b(temple|temples|hampi|varanasi|heritage|ruins|pilgrim|pilgrimage|madurai|khajuraho|agra|taj|tirupati|mahabalipuram)\b/i],
  ['hills', /\b(hill|hills|coorg|munnar|ooty|kodaikanal|chikmagalur|wayanad|coffee|tea|trek|trekking|forest|waterfall|lonavala|mahabaleshwar|shimla|mussoorie|darjeeling|rishikesh)\b/i],
  ['city', /\b(city|cities|mumbai|delhi|kolkata|bangalore|bengaluru|hyderabad|chennai|nightlife|shopping|museums|food walk)\b/i],
];

export function zoneFor(text: string, ideas: Idea[]): Zone | null {
  const t = text.trim();
  if (!t) return null;
  const idea = ideas.find((i) => i.place.split(/ and |,/).some((p) => p.trim() && new RegExp(`\\b${p.trim()}\\b`, 'i').test(t)));
  if (idea && idea.theme !== 'plain') return idea.theme;
  for (const [z, re] of WORDS) if (re.test(t)) return z;
  return null;
}

/** The place names from the ideas, grouped by corner of the island. */
export function namesByZone(ideas: Idea[]): Partial<Record<Zone, string[]>> {
  const out: Partial<Record<Zone, string[]>> = {};
  for (const i of ideas) if (i.theme !== 'plain') (out[i.theme] ??= []).push(i.place);
  return out;
}
