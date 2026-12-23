// Reads what someone typed ("3 of us, Coorg, next long weekend, veg, bus") and returns trip details
// the app can fill in, so they don't have to pick them again. They can also paste a link (a blog, a reel, a video)
// or share a screenshot of a travel post: the place it is about becomes the destination and the spots it shows go
// into "also" for the planner. Dates and people come only from what they typed.
import { ahead, exactDates } from './dates.ts';
import { askAI, caller, cors, fail, json, logCall, underQuota } from './shared.ts';

type Parsed = {
  destination: string;
  start_city: string;
  start_date: string;
  end_date: string;
  date_label: string;
  travellers: number;
  who: '' | 'solo' | 'couple' | 'friends' | 'family';
  budget_per_person: number;
  food: '' | 'veg' | 'any';
  pace: '' | 'relaxed' | 'packed';
  modes: string[];
  wishes: string;
};

const schema = {
  type: 'object',
  properties: {
    destination: { type: 'string', description: 'Place they want to visit, as they wrote it (e.g. "Coorg"). Empty if they did not name one.' },
    start_city: { type: 'string', description: 'Where they start from, only if they said so. Otherwise empty.' },
    start_date: { type: 'string', description: 'First day of the trip, YYYY-MM-DD, or empty if they gave no timing at all.' },
    end_date: { type: 'string', description: 'Last day of the trip, YYYY-MM-DD, or empty.' },
    date_label: { type: 'string', description: 'Short label for how the dates were chosen, in their terms, e.g. "Christmas long weekend", "next weekend", "4 days in January". Empty if no dates.' },
    travellers: { type: 'integer', description: 'Total number of people going, including the person typing. 0 if not said.' },
    who: { type: 'string', enum: ['', 'solo', 'couple', 'friends', 'family'] },
    budget_per_person: { type: 'integer', description: 'Budget in rupees per person for the whole trip. 0 if not said. Convert a group total to per person.' },
    food: { type: 'string', enum: ['', 'veg', 'any'] },
    pace: { type: 'string', enum: ['', 'relaxed', 'packed'] },
    modes: { type: 'array', items: { type: 'string', enum: ['bus', 'train', 'flight', 'drive'] }, description: 'Ways of travel they asked for. Empty if none.' },
    wishes: { type: 'string', description: 'Anything else they asked for, in a few words (e.g. "not too much driving, coffee estates"). Empty if nothing.' },
  },
  required: ['destination', 'start_city', 'start_date', 'end_date', 'date_label', 'travellers', 'who', 'budget_per_person', 'food', 'pace', 'modes', 'wishes'],
};

// ---------- dates ----------
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
const weekday = (s: string) => new Date(`${s}T00:00:00Z`).getUTCDay(); // 0 Sun … 6 Sat
const dayName = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

/** Long weekends from fixed-date national holidays (and Good Friday), next six months. */
function longWeekends(today: string) {
  const y = Number(today.slice(0, 4));
  const out: { label: string; start: string; end: string }[] = [];
  for (const yr of [y, y + 1]) {
    const hols: [string, string][] = [
      [`${yr}-01-01`, 'New Year'],
      [`${yr}-01-26`, 'Republic Day'],
      [addDays(easter(yr), -2), 'Good Friday'],
      [`${yr}-05-01`, 'May Day'],
      [`${yr}-08-15`, 'Independence Day'],
      [`${yr}-10-02`, 'Gandhi Jayanti'],
      [`${yr}-12-25`, 'Christmas'],
    ];
    for (const [d, label] of hols) {
      const wd = weekday(d);
      let start = '', end = '';
      if (wd === 5) [start, end] = [d, addDays(d, 2)]; // Fri–Sun
      else if (wd === 1) [start, end] = [addDays(d, -2), d]; // Sat–Mon
      else if (wd === 4) [start, end] = [d, addDays(d, 3)]; // Thu–Sun, take Friday off
      else if (wd === 2) [start, end] = [addDays(d, -3), d]; // Sat–Tue, take Monday off
      else if (wd === 6) [start, end] = [addDays(d, -1), addDays(d, 1)]; // a normal weekend that has the holiday
      else if (wd === 0) [start, end] = [addDays(d, -2), d];
      else continue; // Wednesday holidays don't make a long weekend
      // New Year is celebrated on the night of 31 December, so its trip starts there by the 31st.
      if (label === 'New Year' && start > `${yr - 1}-12-31`) start = `${yr - 1}-12-31`;
      if (start > today) out.push({ label: `${label} long weekend`, start, end });
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start)).filter((w) => w.start <= addDays(today, 200)).slice(0, 6);
}

function nextWeekend(today: string) {
  const fri = addDays(today, (5 - weekday(today) + 7) % 7);
  return { start: fri, end: addDays(fri, 2) };
}

// "goa" -> "Goa", "ooty or kodaikanal" -> "Ooty or Kodaikanal". Leaves names that already have capitals alone.
function tidyPlace(s: string): string {
  const t = s.trim().replace(/\s+/g, ' ');
  if (!t || t !== t.toLowerCase()) return t;
  const small = new Set(['or', 'and', 'of', 'the', 'in', 'near', 'to', 'via']);
  return t
    .split(' ')
    .map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

// ---------- quick backup reading, used when the AI is slow ----------
/** `typed` is only their own words: a date in a shared page's title isn't when they want to go. */
function quickRead(text: string, today: string, typed = text): Partial<Parsed> & { withMe?: boolean; exact?: 'range' | 'start' } {
  const t = text.toLowerCase();
  const out: Partial<Parsed> & { withMe?: boolean; exact?: 'range' | 'start' } = {};
  // Well-known places, in the order they were typed: "Ooty or Kodaikanal" stays a choice of two.
  // A place after "from" is where they start, not where they go.
  const fromPlace = PLACES.find((p) => new RegExp(`\\b(?:from|leaving|starting at|starting from)\\s+${p}\\b`).test(t));
  if (fromPlace) out.start_city = tidyPlace(fromPlace);
  const found = PLACES.map((p) => ({ p, i: t.search(new RegExp(`(?<!(?:from|leaving|at|of|not|skip|than)\\s)\\b${p}\\b`)) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.p)
    .filter((p, i, all) => !all.some((q, j) => j !== i && q.includes(p) && q !== p)); // "goa" inside "south goa"
  if (found.length) {
    const two = found.slice(0, 3);
    const between = two.length > 1 ? t.slice(t.indexOf(two[0]) + two[0].length, t.indexOf(two[1])) : '';
    out.destination = two.join(/\bor\b|\//.test(between) ? ' or ' : ' and ');
  }
  // "with 4 friends", "me and 3 friends", "me + 2 others": the person typing goes too.
  const plus =
    /(?:\bwith|\bme and|\bme \+|\bme &|\bmyself and|\bi and)\s+(?:my\s+)?(\d{1,2})\s*(?:friends|buddies|colleagues|cousins|others|guys|girls)\b/.exec(t) ??
    /\b(\d{1,2})\s*(?:friends|buddies|colleagues|cousins|others|guys|girls)\s+(?:and|\+|&)\s+(?:me|myself|i)\b/.exec(t);
  const n = /(\d{1,2})\s*(?:people|persons?|pax|friends|of us|adults|members|guys|girls)/.exec(t) ?? /(?:we are|we're|group of|family of)\s*(\d{1,2})/.exec(t);
  if (plus) [out.travellers, out.withMe] = [Number(plus[1]) + 1, true];
  else if (n) out.travellers = Number(n[1]);
  else if (/\b(solo|alone|just me|by myself)\b/.test(t)) [out.travellers, out.who] = [1, 'solo'];
  else if (/\b(couple|wife|husband|girlfriend|boyfriend|partner|honeymoon)\b/.test(t)) [out.travellers, out.who] = [2, 'couple'];
  if (/\bfamily|kids|parents\b/.test(t)) out.who = 'family';
  else if (/\bfriends|buddies|gang\b/.test(t)) out.who = 'friends';
  if (/\b(veg|vegetarian|jain)\b/.test(t) && !/non[- ]?veg/.test(t)) out.food = 'veg';
  const modes = (['bus', 'train', 'flight', 'drive'] as const).filter((m) => (m === 'flight' ? /\b(flight|fly|plane)\b/ : m === 'drive' ? /\b(drive|car|road trip|self[- ]drive)\b/ : new RegExp(`\\b${m}\\b`)).test(t));
  if (modes.length) out.modes = modes;
  const k = /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:[,\d]{0,7})?)\s*(k|000)?\s*(?:each|per person|per head|a head|pp|\/person|\/head)/.exec(t);
  if (k) out.budget_per_person = Number(k[1].replace(/,/g, '')) * (k[2] === 'k' ? 1000 : 1);
  // How long: "4 days", "3 nights", "a week".
  const dm = /(\d{1,2})\s*days?\b/.exec(t);
  const nm = /(\d{1,2})\s*nights?\b/.exec(t);
  const days = dm ? Number(dm[1]) : nm ? Number(nm[1]) + 1 : /\b(a|one|1)\s*week\b/.test(t) ? 7 : 0;
  // "may" is also an everyday word, so it only counts as a month after "in", "this", "next" and the like.
  const namedMonth = MONTHS.findIndex((m, i) => new RegExp(`${m === 'may' ? '\\b(in|this|next|during|early|mid|late|end of)\\s+' : '\\b'}${m}(${FULL[i].slice(3)})?\\b`).test(t));
  // "next month" works like naming that month.
  const month = namedMonth >= 0 ? namedMonth : /\bnext month\b/.test(t) ? Number(today.slice(5, 7)) % 12 : -1;
  // A holiday they name picks its own long weekend ("republic day", "for new year"), not just the next one.
  const HOLIDAY: [RegExp, string][] = [[/\bnew year|\bnye\b|\b31st\b/, 'New Year'], [/\bchristmas|\bxmas\b/, 'Christmas'], [/\brepublic day\b/, 'Republic Day'], [/\bgood friday|\beaster\b/, 'Good Friday'], [/\bindependence day\b/, 'Independence Day'], [/\bgandhi jayanti\b/, 'Gandhi Jayanti'], [/\bmay day\b/, 'May Day']];
  const holiday = HOLIDAY.find(([re]) => re.test(t))?.[1];
  const namedHoliday = holiday ? longWeekends(today).find((x) => x.label.startsWith(holiday)) : undefined;
  // Plain dates beat everything else: "New Year, 30 Dec to 3 Jan" means 30 Dec to 3 Jan.
  const exact = exactDates(typed, today, days);
  if (exact) [out.start_date, out.end_date, out.date_label, out.exact] = [exact.start, exact.end, '', exact.range ? 'range' : 'start'];
  else if (namedHoliday) [out.start_date, out.end_date, out.date_label] = [namedHoliday.start, namedHoliday.end, namedHoliday.label];
  else if (/long weekend/.test(t)) {
    const w = longWeekends(today)[0];
    if (w) [out.start_date, out.end_date, out.date_label] = [w.start, w.end, w.label];
  } else if (/(this|next|coming) weekend/.test(t)) {
    const w = nextWeekend(today);
    [out.start_date, out.end_date, out.date_label] = [w.start, w.end, `${/(this|next|coming) weekend/.exec(t)![1]} weekend`];
  } else if (month >= 0) {
    // "4 days in January": the first Friday of that month that is still ahead.
    const y = Number(today.slice(0, 4));
    let first = `${y}-${String(month + 1).padStart(2, '0')}-01`;
    if (addDays(first, 27) < today) first = `${y + 1}-${String(month + 1).padStart(2, '0')}-01`;
    let fri = addDays(first, (5 - weekday(first) + 7) % 7);
    if (fri <= today) fri = nextWeekend(today).start;
    const len = days || 3;
    [out.start_date, out.end_date, out.date_label] = [fri, addDays(fri, len - 1), `${days ? `${days} days in ` : ''}${FULL[month]}`];
  } else if (days) {
    const fri = nextWeekend(today).start;
    [out.start_date, out.end_date, out.date_label] = [fri, addDays(fri, days - 1), `${days} days from next Friday`];
  }
  return out;
}

const PLACES = [
  'goa', 'north goa', 'south goa', 'gokarna', 'coorg', 'madikeri', 'chikmagalur', 'sakleshpur', 'hampi', 'mysuru', 'mysore', 'kabini', 'bandipur',
  'ooty', 'kodaikanal', 'coonoor', 'yercaud', 'munnar', 'wayanad', 'alleppey', 'alappuzha', 'kochi', 'varkala', 'kovalam', 'thekkady',
  'pondicherry', 'puducherry', 'mahabalipuram', 'rameswaram', 'kanyakumari', 'madurai', 'udupi', 'mangaluru', 'murudeshwar', 'dandeli',
  'agumbe', 'nandi hills', 'lonavala', 'mahabaleshwar', 'alibaug', 'matheran', 'nashik', 'udaipur', 'jaipur', 'jaisalmer', 'jodhpur',
  'pushkar', 'rishikesh', 'haridwar', 'mussoorie', 'nainital', 'manali', 'kasol', 'shimla', 'dharamshala', 'mcleodganj', 'spiti',
  'leh', 'ladakh', 'srinagar', 'gulmarg', 'darjeeling', 'gangtok', 'shillong', 'andaman', 'havelock', 'varanasi', 'agra', 'amritsar',
  'hyderabad', 'chennai', 'mumbai', 'delhi', 'kolkata', 'bengaluru', 'bangalore', 'pune', 'auroville', 'tirupati', 'araku', 'vizag',
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ---------- links ----------
const URL_RE = /https?:\/\/[^\s<>"']+/i;

/** Only public web addresses: no local names or bare IP addresses. */
function publicUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase();
    if (!h.includes('.') || h.includes(':') || /^[\d.]+$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(h)) return null;
    if (u.username || u.password) return null;
    return u;
  } catch {
    return null;
  }
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

/** The title, description and readable text of a public page (following up to 3 redirects to public pages). */
async function readPage(raw: string): Promise<{ title: string; text: string } | null> {
  let u = publicUrl(raw);
  for (let hop = 0; u && hop < 4; hop++) {
    const r = await fetch(u, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TripCompanion/1.0; +https://trip-companion.expo.app)', Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-IN,en;q=0.8' },
      signal: AbortSignal.timeout(8000),
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      u = publicUrl(new URL(r.headers.get('location')!, u).toString());
      continue;
    }
    if (!r.ok || !/html|text/i.test(r.headers.get('content-type') ?? '')) return null;
    // Read at most about 1.5 MB.
    const reader = r.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < 1_500_000) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
    }
    reader.cancel().catch(() => {});
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.length;
    }
    const html = new TextDecoder().decode(all);
    const meta = (name: string) => {
      const m = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i').exec(html)?.[0];
      return m ? decode(/content=["']([^"']*)["']/i.exec(m)?.[1] ?? '').trim() : '';
    };
    const title = meta('og:title') || decode(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? '').trim();
    const desc = meta('og:description') || meta('description') || meta('twitter:description');
    const body = decode(
      html
        .replace(/<(header|head|script|style|noscript|svg|nav|footer|form)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, '\n')
        .replace(/<[^>]+>/g, ' '),
    )
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .trim();
    const text = [desc, body].filter(Boolean).join('\n').slice(0, 5000);
    return title || text ? { title: title.slice(0, 200), text } : null;
  }
  return null;
}

const SHARED_RULES = `They shared a travel post, page, video or screenshot. The destination is the main place it is about (a town or area in India, as people call it, e.g. "Hampi" or "Gokarna"); if it covers several, use them joined with "and" in the order shown. In wishes, write "From the post: " and up to 6 specific places, stays, food or activities it shows, comma separated, under 180 characters. Take dates, people, budget, food and pace only from what they typed, never from the post. If it is not about travel, leave everything empty.`;

const SYSTEM = (today: string, from: string) => {
  const w = nextWeekend(today);
  const lw = longWeekends(today);
  return `You read trip requests typed into an Indian travel app and pull out the details. Today is ${dayName(today)} (${today}). The person lives in ${from}.
"This weekend" or "next weekend" means ${dayName(w.start)} to ${dayName(w.end)} (${w.start} to ${w.end}) unless they clearly mean the one after.
Upcoming long weekends: ${lw.map((x) => `${x.label}: ${x.start} to ${x.end}`).join('; ') || 'none known'}.
"Long weekend" with no other hint means the first one in that list. A month or festival they name decides the dates. "For New Year" or "New Year's Eve" means being there on the night of 31 December, so the trip starts on 31 December at the latest (the New Year long weekend above already does).
If they give a length ("4 days", "a week") but no dates, start on the next weekend's Friday. If they give no timing at all, leave the dates empty.
Count everyone going: "3 of us" is 3, "me and my wife" is 2 (couple), "4 friends" means a group of 4, but "with 4 friends" or "me and 4 friends" is 5 (the person typing goes too), "family of 5" is 5. Leave travellers 0 if not said.
Budgets are in rupees: "10k each" is 10000 per person; a group total is divided by the number of people.
Only fill what they actually said or clearly implied. Never invent a destination.
They may be changing an earlier request ("make it 5 of us", "by train instead", "Gokarna instead of Coorg"): fill only what this message says. In "X instead of Y" or "not Y, X", the destination is X.`;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Use POST', 405);
  const who = await caller(req);
  if (!who) return fail('Please reload the app and try again.', 401);

  let body: { text?: string; home_city?: string; today?: string; image?: string; mime?: string };
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  const raw = String(body.text ?? '').trim().slice(0, 600);
  const image = typeof body.image === 'string' && body.image.length > 100 ? body.image : '';
  const mime = /^image\/(jpeg|png|webp|heic|heif)$/.test(String(body.mime)) ? String(body.mime) : 'image/jpeg';
  if (image.length > 3_000_000) return fail('That picture is too big. Try a smaller screenshot.');
  if (!raw && !image) return fail('Type a few words about the trip first.');
  // A link: read the page so the place and spots in it can be used. Their own words are what's left.
  const link = URL_RE.exec(raw)?.[0] ?? '';
  const text = link ? raw.replace(link, ' ').replace(/\s+/g, ' ').trim() : raw;
  let page: { title: string; text: string } | null = null;
  if (link) {
    try {
      page = await readPage(link);
    } catch (e) {
      console.error(`parse-trip link: ${String(e).slice(0, 200)}`);
    }
  }
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? '') ? body.today! : iso(new Date(Date.now() + 5.5 * 3600 * 1000));
  const from = String(body.home_city ?? 'Bengaluru').slice(0, 60);
  // The quick reading uses their words, plus the page's title for the place when there is one.
  const quick = quickRead(page ? `${text} ${page.title}` : text, today, text);
  const shared = !!image || !!page;
  const parts = shared
    ? [
        { text: `What they typed: ${text || '(nothing)'}${page ? `\n\nThe page they shared (${new URL(link).hostname}):\nTitle: ${page.title}\n${page.text}` : ''}` },
        ...(image ? [{ inlineData: { mimeType: mime, data: image } }] : []),
      ]
    : [{ text }];

  let ai: Partial<Parsed> = {};
  let aiOk = false;
  if ((text || shared) && (await underQuota(who.user.id))) {
    try {
      const r = await askAI<Parsed>({
        task: image ? 'ticket' : shared ? 'chat' : 'parse',
        system: shared ? `${SYSTEM(today, from)}\n${SHARED_RULES}` : SYSTEM(today, from),
        parts,
        schema,
        maxTokens: 1200,
        temperature: 0,
        deadlineMs: shared ? 30_000 : 10_000,
      });
      ai = r.data;
      aiOk = true;
      await logCall(who.user.id, 'parse-trip', true, { model: r.model, ms: r.ms });
    } catch (e) {
      const msg = String((e as Error).message);
      console.error(`parse-trip AI failed: ${msg.slice(0, 300)}`);
      await logCall(who.user.id, 'parse-trip', false, { error: msg });
    }
  }

  // Merge: the AI's reading first, the quick reading fills gaps.
  const pick = <K extends keyof Parsed>(k: K) => (ai[k] !== undefined && ai[k] !== '' && ai[k] !== 0 && !(Array.isArray(ai[k]) && !(ai[k] as unknown[]).length) ? ai[k] : quick[k]);
  const okDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= today;
  // The AI sometimes puts a date in the year that's ending; the next one is always meant.
  for (const k of ['start_date', 'end_date'] as const) if (typeof ai[k] === 'string' && ai[k]) ai[k] = ahead(ai[k]!, today);
  let start = pick('start_date') as string | undefined;
  let end = pick('end_date') as string | undefined;
  // Dates they wrote out are taken as written; with only a first day, the AI may know how long they meant.
  if (quick.exact === 'range' || (quick.exact === 'start' && start !== quick.start_date)) [start, end] = [quick.start_date, quick.end_date];
  if (!okDate(start)) start = undefined;
  if (!start) end = undefined;
  else if (!okDate(end) || end! < start) end = addDays(start, 2);
  const travellers = Math.max(0, Math.min(30, Math.round(Number((quick.withMe ? quick.travellers : pick('travellers')) ?? 0) || 0)));
  let whoGoing = (pick('who') as Parsed['who']) || '';
  if (!whoGoing && travellers === 1) whoGoing = 'solo';
  if (!whoGoing && travellers === 2) whoGoing = 'couple';
  if (!whoGoing && travellers > 2) whoGoing = 'friends';

  return json({
    // The quick reading only names a place when the AI couldn't answer; the AI saying "none" wins.
    destination: tidyPlace(String((aiOk ? ai.destination : quick.destination) ?? '')).slice(0, 80),
    start_city: String(pick('start_city') ?? '').slice(0, 60),
    start_date: start ?? null,
    end_date: end ?? null,
    date_label: start && !quick.exact ? String(pick('date_label') ?? '').slice(0, 60) : '',
    travellers: travellers || null,
    who: whoGoing || null,
    budget_per_person: Number(pick('budget_per_person')) > 0 ? Math.round(Number(pick('budget_per_person'))) : null,
    food: pick('food') || null,
    pace: pick('pace') || null,
    modes: ((pick('modes') as string[] | undefined) ?? []).filter((m) => ['bus', 'train', 'flight', 'drive'].includes(m)),
    wishes: String(pick('wishes') ?? '').slice(0, 200),
    // What they shared, and whether it could be read (a link that wouldn't open, or a picture the AI couldn't read).
    source: link || image ? { kind: image ? 'image' : 'link', title: page?.title ?? '', ok: image ? aiOk : !!page } : null,
    long_weekends: longWeekends(today),
    next_weekend: nextWeekend(today),
  });
});
