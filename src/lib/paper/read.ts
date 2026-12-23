// Small facts read from what someone types, so the picture can show them: how many people, and how they travel.
import type { Mode } from './kit';

const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const n = (s: string) => NUM[s] ?? Number(s);

/** "4 of us" → 4, "with 5 friends" → 6, "me and my partner" → 2. null when it doesn't say. */
export function peopleIn(text: string): number | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ')} `;
  const N = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)';
  let m = new RegExp(` (?:me|i) (?:and|with|plus) (?:my )?${N} (?:friends|colleagues|cousins|others|people) `).exec(t) ?? new RegExp(` with ${N} (?:friends|colleagues|cousins|others) `).exec(t);
  if (m) return n(m[1]) + 1;
  m = new RegExp(` ${N} of us `).exec(t) ?? new RegExp(` (?:family|group|gang) of ${N} `).exec(t) ?? new RegExp(` ${N} (?:friends|people|adults|persons|pax|members|travellers|travelers|guys|girls|boys|colleagues|cousins|couples) `).exec(t);
  if (m) return n(m[1]) * (/couples $/.test(m[0]) ? 2 : 1);
  if (/ (solo|alone|just me|by myself) /.test(t)) return 1;
  if (/ (couple|honeymoon|(?:my )(?:partner|wife|husband|girlfriend|boyfriend|fiance|fiancee|bf|gf)|the two of us|both of us) /.test(t)) return 2;
  return null;
}

/** How they want to get there, if they say. */
export function modeIn(text: string): Mode | null {
  const t = text.toLowerCase();
  if (/\b(train|rail|shatabdi|rajdhani|vande bharat|sleeper class)\b/.test(t)) return 'train';
  if (/\b(fly|flying|flight|flights|plane|by air)\b/.test(t)) return 'flight';
  if (/\b(bus|volvo|ksrtc)\b/.test(t)) return 'bus';
  if (/\b(car|drive|driving|road ?trip|self[- ]drive|cab|taxi)\b/.test(t)) return 'car';
  return null;
}
/** The usual way to cover a distance (straight line, km) when nobody has said. */
export const modeFor = (km: number, abroad?: boolean): Mode => (abroad || km > 1300 ? 'flight' : km > 620 ? 'train' : km > 330 ? 'bus' : 'car');
