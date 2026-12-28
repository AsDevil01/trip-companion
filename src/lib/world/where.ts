// What a picture needs to know about a place: which picture, its name in its own script, where it is.
import { placeAt } from '@/lib/places';
import { SPOTS } from '@/lib/foryou';

import { LOCAL, WHERE } from './names';
import { sceneFor } from './match';

export type Where = { id: string; name: string; /** What people call it: the lettering in the picture. */ say: string; local?: string; at: [number, number]; known: boolean; /** The picture is of this very place, not of a neighbour or a kind of place. */ own: boolean };

const India: [number, number] = [20.6, 78.9];
const plain = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

/** The picture for a place. `name` stays as the person wrote it. */
export function whereIs(name: string, theme?: string | null, hint?: string | null): Where {
  const m = sceneFor(`${name} ${hint ?? ''}`, theme);
  const spot = SPOTS.find((s) => plain(s.place) === plain(name) || s.place.toLowerCase() === m.id);
  const at = placeAt(name) ?? spot?.at ?? WHERE[m.id] ?? placeAt(m.id) ?? India;
  // The local script belongs to the place itself, not to a neighbour that shares its picture.
  const own = m.known && !m.id.startsWith('any:') && (plain(name).includes(m.id.split(' ')[0]) || !!SAME[m.id]?.test(plain(name)));
  return { id: m.id, name, say: say(name, own ? m.id : null), local: own ? LOCAL[m.id] : undefined, at, known: m.known, own };
}

/** "Madikeri, Coorg, Karnataka" is Coorg when that's the picture; "Kasol, Himachal Pradesh" is Kasol. */
function say(name: string, id: string | null): string {
  const parts = name
    .split(/\s*[,|]\s*/)
    .map((p) => p.replace(/\s*\([^)]*\)/g, '').trim())
    .filter(Boolean);
  const mine = id ? parts.find((p) => plain(p).includes(id.split(' ')[0]) || SAME[id]?.test(plain(p))) : undefined;
  return mine ?? parts[0] ?? name;
}
// Other spellings of the same place.
const SAME: Record<string, RegExp> = {
  bengaluru: /bangalore/,
  mumbai: /bombay/,
  chennai: /madras/,
  kolkata: /calcutta/,
  kochi: /cochin/,
  coorg: /kodagu/,
  chikmagalur: /chikkamagaluru/,
  ooty: /udhagamandalam/,
  pondicherry: /puducherry|pondy/,
  goa: /goa/,
  alleppey: /alappuzha/,
  mysuru: /mysore/,
  mahabalipuram: /mamallapuram/,
  varanasi: /banaras|kashi/,
  ladakh: /ladakh/,
  'kathmandu and pokhara': /kathmandu/,
  shantiniketan: /santiniketan/,
  vizag: /visakhapatnam/,
  tirupati: /tirumala/,
  rameswaram: /rameshwaram/,
  haridwar: /hardwar/,
  dharamshala: /dharamsala|mcleod ?ganj/,
  kutch: /kachchh/,
};
