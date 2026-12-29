// End-to-end check of the live site, the way a tester would use it: plan a trip by typing, look around,
// book things, book a stay with the test card, add expenses, chat, invite a friend who joins on an iPhone,
// switch to dark mode and check a few desktop screens. Saves screenshots and a report in OUT.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, devices, webkit } from 'playwright';

const BASE = process.env.BASE || 'https://trip-companion.expo.app';
const OUT = process.env.OUT || path.resolve('results');
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean);
const want = (j) => !ONLY.length || ONLY.includes(j);
fs.mkdirSync(OUT, { recursive: true });

const report = { base: BASE, started: new Date().toISOString(), only: ONLY, steps: [], checks: [], console: [], failedRequests: [], badResponses: [], calls: [], notes: [], images: [] };
let seq = 0;
const save = () => fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, detail) => {
  report.checks.push({ name, ok: !!ok, detail: detail === undefined ? undefined : String(detail).slice(0, 400) });
  save();
};
const note = (s, max = 500) => {
  report.notes.push(String(s).slice(0, max));
  save();
};

const tokens = {}; // trip id -> invite token
let lastHotels = null;
let lastGeo = null;

async function newUser(type, device, label, extra = {}) {
  const browser = await type.launch();
  const context = await browser.newContext({ ...(device ? devices[device] : {}), locale: 'en-IN', timezoneId: 'Asia/Kolkata', ...extra });
  if (type === chromium) await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
  // Keep test runs out of the real analytics.
  await context.route(/posthog\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"status":1}' }));
  // Partner sites: note where the app sends people, but don't load them.
  await context.route(/(abhibus\.com|irctc\.co\.in|google\.com\/(travel|maps)|maps\.google|wa\.me|api\.whatsapp\.com|booking\.com|airbnb\.co)/, (r) => {
    if (r.request().resourceType() === 'document') note(`${label} opened ${r.request().url().slice(0, 300)}`);
    return r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Partner site</h1></body></html>' });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  watch(page, label);
  context.on('page', (p) => watch(p, `${label}-popup`));
  return { browser, context, page, label };
}

function watch(page, label) {
  page.on('console', (m) => {
    if (m.type() === 'error') report.console.push({ who: label, type: m.type(), text: m.text().slice(0, 500), at: page.url().replace(BASE, '') });
  });
  page.on('pageerror', (e) => report.console.push({ who: label, type: 'pageerror', text: String(e.stack || e).slice(0, 800), at: page.url().replace(BASE, '') }));
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (/posthog|redbus|wa\.me|google\.com|booking\.com|airbnb|irctc|abhibus/.test(u)) return;
    report.failedRequests.push({ who: label, url: u.slice(0, 300), error: r.failure()?.errorText, type: r.resourceType() });
  });
  page.on('response', async (r) => {
    const u = r.url();
    const req = r.request();
    if (u.includes('/functions/v1/')) {
      const fn = u.split('/functions/v1/')[1].split('?')[0];
      let body = null;
      try {
        body = req.postDataJSON();
      } catch {
        body = null;
      }
      const t = r.request().timing();
      let json = null;
      try {
        json = await r.json();
      } catch {
        json = null;
      }
      report.calls.push({ who: label, fn, action: body?.action, status: r.status(), ms: Math.round(t.responseEnd > 0 ? t.responseEnd : -1), error: json?.message });
      if (fn === 'hotels' && body?.action === 'search' && json?.hotels) lastHotels = json;
      if (fn === 'geocode' && json?.points) lastGeo = json;
    }
    if (u.includes('/rest/v1/trips') && req.method() === 'GET' && r.status() === 200) {
      try {
        const j = await r.json();
        for (const t of [].concat(j)) if (t?.id && t?.invite_token) tokens[t.id] = t.invite_token;
      } catch {
        // not JSON
      }
    }
    if (r.status() >= 400 && !/posthog|redbus|wa\.me/.test(u)) {
      let body = '';
      try {
        body = (await r.text()).slice(0, 300);
      } catch {
        body = '';
      }
      report.badResponses.push({ who: label, status: r.status(), method: req.method(), url: u.replace(/apikey=[^&]+/, 'apikey=…').slice(0, 300), body });
    }
  });
}

async function shot(page, name) {
  seq++;
  const file = `${String(seq).padStart(3, '0')}-${name}.jpg`;
  await page.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 62 });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => 0);
  if (wide > 2) report.notes.push(`${file}: page is ${wide}px wider than the screen`);
  return file;
}

/** Screenshots down the page's main scrolling area. */
async function scrollShots(page, name, max = 4) {
  await shot(page, `${name}-1`);
  for (let i = 2; i <= max; i++) {
    const moved = await page.evaluate(() => {
      const els = [...document.querySelectorAll('div')].filter((d) => {
        const s = getComputedStyle(d);
        const r = d.getBoundingClientRect();
        return (s.overflowY === 'auto' || s.overflowY === 'scroll') && d.scrollHeight > d.clientHeight + 20 && r.height > 250 && r.width > 200;
      });
      els.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth);
      const el = els[0];
      if (!el) return false;
      const before = el.scrollTop;
      el.scrollTop = before + el.clientHeight * 0.8;
      return el.scrollTop > before + 5;
    });
    if (!moved) break;
    await sleep(800);
    await shot(page, `${name}-${i}`);
  }
  await page.evaluate(() => document.querySelectorAll('div').forEach((d) => d.scrollTop && (d.scrollTop = 0)));
  await sleep(300);
}

async function images(page, where) {
  await page
    .waitForFunction(() => [...document.images].filter((i) => i.getBoundingClientRect().width > 40).every((i) => i.complete), null, { timeout: 15000 })
    .catch(() => {});
  const s = await page.evaluate(() => {
    const imgs = [...document.images].filter((i) => i.getBoundingClientRect().width > 40);
    return { total: imgs.length, loaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length, broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src.slice(0, 160)), pending: imgs.filter((i) => !i.complete).length, hosts: [...new Set(imgs.map((i) => { try { return new URL(i.src).host; } catch { return 'data'; } }))] };
  });
  report.images.push({ where, ...s });
  save();
  return s;
}

/** Opens a trip page with a full page load, waits until the trip has opened, and notes how long it took. */
async function openTrip(p, url, label) {
  const t0 = Date.now();
  await p.goto(url);
  await p
    .waitForFunction(() => { const t = document.body.innerText; return t.length > 80 && !t.includes('Opening your trip'); }, null, { timeout: 30000 })
    .catch(() => {});
  if (label) note(`${label}: trip opened ${Date.now() - t0} ms after starting the page load`);
  await sleep(800);
}

async function step(name, page, fn) {
  const t0 = Date.now();
  try {
    await fn();
    report.steps.push({ name, ok: true, ms: Date.now() - t0 });
  } catch (e) {
    report.steps.push({ name, ok: false, ms: Date.now() - t0, error: String(e?.message || e).split('\n').slice(0, 6).join(' | ').slice(0, 700), at: page.url().replace(BASE, '') });
    try {
      await shot(page, `${name}-FAIL`);
    } catch {
      // page gone
    }
  }
  save();
}

const text = (page) => page.evaluate(() => document.body.innerText);
/** Home is up when its box is there and its picture has been drawn. */
async function homeUp(page) {
  await page.getByLabel('Describe your trip').waitFor({ timeout: 40000 });
  await page.locator('[data-world="up"]').first().waitFor({ timeout: 25000 }).catch(() => note('Home: the picture was not up after 25 s'));
}
const picture = (page) => page.evaluate(() => { const e = [...document.querySelectorAll('[data-world]')].find((x) => x.getBoundingClientRect().width > 0); if (!e) return null; const c = e.querySelector('canvas'); return { state: e.dataset.world, place: e.dataset.place, w: c?.width ?? 0, h: c?.height ?? 0, op: Number(getComputedStyle(c).opacity), label: e.getAttribute('aria-label') }; });
/** Share of the picture's canvas that isn't one flat colour: a blank or failed picture scores near zero. */
async function pictureDetail(page) {
  const box = await page.locator('[data-world="up"]').first().boundingBox().catch(() => null);
  if (!box) return 0;
  const png = await page.screenshot({ clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.min(box.width, 400), height: Math.min(box.height, 400) }, type: 'jpeg', quality: 80 }).catch(() => null);
  return png ? Math.round(png.length / 1024) : 0;
}
const btn = (page, name) => page.getByRole('button', { name, exact: true }).first();
const byText = (page, t) => page.getByText(t, { exact: true }).locator('visible=true').first();
const scrollMainToBottom = (page) => page.evaluate(() => document.querySelectorAll('div').forEach((d) => { const s = getComputedStyle(d); if (s.overflowY === 'auto' || s.overflowY === 'scroll') d.scrollTop = d.scrollHeight; }));

/** Opens a booking from the Bookings tab: its Open or View button sits on the same row as the title. */
/** The steps of the budget slider, as in the app (src/lib/go.ts). */
const SPENDS = [2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 9000, 10000, 11000, 12000, 13500, 15000, 17500, 20000, 25000, 30000, 35000, 40000, 50000, 60000, 80000, 100000];

/**
 * Goes through the private questions, one at a time, to the sealed envelope and on to the trip.
 * dates: true/false for a trip with dates, or the numbers of the ranges to tick. budget: rupees, or null for no limit.
 */
async function answerPrivately(page, o = {}, shots = '') {
  const { dates = true, budget = 10000, wont = [], note: words = '', tastes = false } = o;
  const seen = [];
  for (let i = 0; i < 7; i++) {
    const title = await page
      .waitForFunction(() => { const t = document.body.innerText; return /Which one is you\?|(?:^|\n)Free .*\?|Which of these can you make\?|most you can spend\?|won’t do\?|what do you like\?|(?:^|\n)Sealed(?=\n|$)/.exec(t)?.[0]?.trim() || null; }, null, { timeout: 30000 })
      .then((h) => h.jsonValue());
    seen.push(title);
    if (shots) await shot(page, `${shots}-${seen.length}`);
    if (title === 'Sealed') {
      await sleep(1600);
      if (shots) await shot(page, `${shots}-sealed`);
      await page.getByRole('button', { name: /^(Open the trip|Vote on the dates)$/ }).click();
      await page.waitForURL(/\/trip\/[0-9a-f-]{36}(\/chat)?(\?|$)/, { timeout: 20000 });
      return seen;
    }
    if (/^Free/.test(title)) await page.getByRole('radio', { name: dates ? 'Yes, I’m free' : 'No, not those days' }).click();
    else if (/^Which of these/.test(title)) {
      const boxes = page.getByRole('checkbox');
      if (Array.isArray(dates)) for (const d of dates) await boxes.nth(d).click();
      else await page.getByRole('checkbox', { name: 'None of these work' }).click();
    } else if (/most you can spend/.test(title)) {
      if (budget === null) await page.getByRole('checkbox', { name: /^No limit/ }).click();
      else {
        const s = page.getByRole('slider');
        await s.focus();
        const from = Number(await s.inputValue());
        const to = SPENDS.indexOf(budget);
        // One step past and back, so standing where it starts counts too.
        await page.keyboard.press('ArrowRight');
        for (let k = from + 1; k !== to; k += k > to ? -1 : 1) await page.keyboard.press(k > to ? 'ArrowLeft' : 'ArrowRight');
        await sleep(200);
        const says = `₹${budget.toLocaleString('en-IN')}`;
        check(`${shots || 'private'}: the slider says ${says}`, (await text(page)).includes(says), (await text(page)).slice(0, 200));
      }
    } else if (/won’t do/.test(title)) {
      for (const w of wont) await page.getByRole('checkbox', { name: w }).click();
      if (words) await page.getByLabel('Something else you can’t or won’t do').fill(words);
    } else if (/what do you like/.test(title) && tastes) await page.getByRole('button', { name: 'Veg', exact: true }).click();
    if (shots) await shot(page, `${shots}-${seen.length}-answered`);
    await page.getByRole('button', { name: /^(Next|None of these|Nothing, I’m easy|Save and seal|Skip and seal)$/ }).click();
    await page.waitForFunction((t) => !document.body.innerText.includes(t), title, { timeout: 20000 }).catch(() => {});
    await sleep(500);
  }
  throw new Error(`the private questions did not end: ${seen.join(' | ')}`);
}

/** Joins from an invite: I'm in, then the private questions until the trip opens. */
async function joinTrip(page, answers = {}, shots = '') {
  const open = page.getByRole('button', { name: /^You're in\. Open the trip/ });
  if (await open.count()) {
    await open.first().click();
    await page.waitForURL(/\/trip\/[0-9a-f-]{36}/, { timeout: 30000 });
    return;
  }
  await btn(page, "I'm in").click();
  await page.waitForURL(/\/trip\/[0-9a-f-]{36}\/answers/, { timeout: 30000 });
  await sleep(1800);
  check('nothing covers the private questions', (await page.getByRole('dialog', { name: 'Welcome' }).count()) === 0);
  await answerPrivately(page, answers, shots);
}

async function openBooking(page, re) {
  // Each booking row is one button labelled "<Group> · <name>: <status>".
  const row = page.getByRole('button', { name: re }).first();
  await row.waitFor({ timeout: 20000 }).catch(() => {
    throw new Error(`booking row not found: ${re}`);
  });
  await row.click();
  await sleep(2500);
}

/** Clicks the lowest element on screen with exactly this text (for controls that share a label with content). */
// Waits for Trip AI to finish `done`. When the "couldn't answer" card shows instead (the free AI was busy),
// taps Try again once, like a person would.
const answers = (page) => page.evaluate(() => document.body.innerText.split('Wrong?').length - 1);
async function waitForAI(page, label, done) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const t0 = Date.now();
    const retry = page.getByRole('button', { name: 'Try again' }).last();
    const what = await Promise.race([
      done().then(() => 'done', () => 'timeout'),
      retry.waitFor({ timeout: 150000 }).then(() => 'busy', () => 'timeout'),
    ]);
    if (what !== 'busy') return { what, ms: Date.now() - t0 };
    const card = await text(page);
    note(`${label}: Trip AI couldn't answer after ${Date.now() - t0} ms; tapping Try again`);
    check(`${label}: a busy AI says so and offers Try again`, /Trip AI couldn.t answer/.test(card), card.slice(-200));
    await shot(page, `${label}-busy`);
    await retry.click();
  }
  return { what: 'busy', ms: 0 };
}

async function tapLowest(page, label) {
  const pt = await page.evaluate((t) => {
    const els = [...document.querySelectorAll('div,span')].filter((el) => (el.innerText || '').trim() === t && el.getBoundingClientRect().width > 0);
    els.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top || a.getBoundingClientRect().width - b.getBoundingClientRect().width);
    const r = els[0]?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, label);
  if (!pt) throw new Error(`not found: ${label}`);
  await page.mouse.click(pt.x, pt.y);
  await sleep(600);
}

async function acceptConsent(page) {
  const b = page.getByRole('button', { name: "Got it, let's plan" });
  await b.waitFor({ timeout: 25000 });
  await b.click();
  await sleep(600);
}

async function tripIdFrom(page) {
  const m = /\/trip\/([0-9a-f-]{36})/.exec(page.url());
  return m ? m[1] : null;
}

// The trip tabs were renamed (Plan, Days, Map, Book, Money); the chat opens from the Chat button in the header.
const TAB = { Overview: 'Plan', Timeline: 'Days', Bookings: 'Book', Expenses: 'Money' };
async function openTab(page, name) {
  if (name === 'Chat') {
    if (/\/chat(\?|$)/.test(page.url())) return;
    await page.getByRole('button', { name: /^Chat(,.*)?$/ }).first().click();
    await sleep(1500);
    return;
  }
  await page.evaluate(() => (window.__noReload = 1)).catch(() => {});
  await page.getByRole('tab', { name: TAB[name] ?? name, exact: true }).first().click();
  await sleep(1500);
  const kept = await page.evaluate(() => window.__noReload === 1).catch(() => false);
  if (!kept) check(`switching to ${name} keeps the page (no reload)`, false, page.url());
}

/** Fills the card form the payment provider shows (it lives in iframes). */
async function fillCard(page) {
  const found = [];
  const deadline = Date.now() + 45000;
  let filled = false;
  while (Date.now() < deadline && !filled) {
    for (const f of page.frames()) {
      if (f === page.mainFrame()) continue;
      const fields = await f.locator('input').evaluateAll((els) => els.map((e) => ({ name: e.name, ph: e.placeholder, ac: e.autocomplete, type: e.type }))).catch(() => []);
      if (!fields.length) continue;
      found.push({ frame: f.url().slice(0, 120), fields });
      const num = f.locator('input[name="number"], input[name="cardnumber"], input[autocomplete="cc-number"]');
      if (await num.count()) {
        await num.first().click();
        await num.first().pressSequentially('4242424242424242', { delay: 30 });
        const exp = f.locator('input[name="expiry"], input[name="exp-date"], input[autocomplete="cc-exp"]');
        if (await exp.count()) await exp.first().pressSequentially('1230', { delay: 30 });
        const cvc = f.locator('input[name="cvc"], input[autocomplete="cc-csc"]');
        if (await cvc.count()) await cvc.first().pressSequentially('123', { delay: 30 });
        const zip = f.locator('input[name="postalCode"], input[autocomplete="postal-code"]');
        if (await zip.count()) await zip.first().pressSequentially('560001', { delay: 30 }).catch(() => {});
        filled = true;
        break;
      }
    }
    if (!filled) await sleep(1500);
  }
  note(`card form frames: ${JSON.stringify(found.slice(-3)).slice(0, 900)}`);
  return filled;
}

// ======================================================================
const A = await newUser(chromium, 'Pixel 7', 'A');
const p = A.page;
let tripId = null;
let day1Arrives = false; // the plan's first day opens with a morning arrival (overnight bus the evening before)

async function speedStep(p) {
  await step('speed-on-slow-4g', p, async () => {
    // A fresh phone on slow 4G with a 4x slower processor, like a budget Android.
    const S = await newUser(chromium, 'Pixel 7', 'slow4g');
    const cdp = await S.context.newCDPSession(S.page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let bytes = 0;
    const urls = new Map();
    const sizes = [];
    // When each thing was asked for, started to answer and was done, to see what the wait is made of.
    const line = new Map();
    let zero = 0;
    cdp.on('Network.requestWillBeSent', (e) => {
      zero ||= e.timestamp;
      line.set(e.requestId, { u: e.request.url.replace(/^https?:\/\/(www\.)?/, '').replace('trip-companion-five.vercel.app', '').replace(/\?.*$/, '').slice(0, 60), s: e.timestamp });
    });
    cdp.on('Network.responseReceived', (e) => {
      urls.set(e.requestId, e.response.url);
      const x = line.get(e.requestId);
      if (x) Object.assign(x, { r: e.timestamp, p: e.response.protocol, enc: e.response.headers['content-encoding'] ?? '', c: e.response.fromServiceWorker ? 'sw' : '' });
    });
    cdp.on('Network.loadingFinished', (e) => {
      const x = line.get(e.requestId);
      if (x) Object.assign(x, { f: e.timestamp, k: Math.round((e.encodedDataLength || 0) / 1024) });
      bytes += e.encodedDataLength || 0;
      sizes.push([Math.round((e.encodedDataLength || 0) / 1024), (urls.get(e.requestId) || '?').replace(/^https?:\/\/[^/]+/, '').slice(0, 70)]);
    });
    const t0 = Date.now();
    await S.page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await S.page.getByLabel('Describe your trip').waitFor({ timeout: 60000 });
    const shown = Date.now() - t0;
    await S.page.locator('[data-world="up"]').first().waitFor({ timeout: 40000 }).catch(() => {});
    const pictured = Date.now() - t0;
    await sleep(4000);
    const lcp = await S.page.evaluate(
      () =>
        new Promise((res) => {
          let v = 0;
          new PerformanceObserver((l) => l.getEntries().forEach((e) => (v = Math.max(v, e.startTime)))).observe({ type: 'largest-contentful-paint', buffered: true });
          setTimeout(() => res(Math.round(v)), 300);
        }),
    );
    const globe = await S.page.evaluate(() => [...document.querySelectorAll('canvas')].some((c) => c.width >= 300 && Number(getComputedStyle(c).opacity) > 0.5));
    note(`slow 4G + 4x CPU: Home shown in ${shown} ms, its picture in ${pictured} ms, largest paint ${lcp} ms, about ${Math.round(bytes / 1024)} KB fetched (compressed sizes where reported), 3D drawn: ${globe}`);
    const ms = (t) => (t ? Math.round((t - zero) * 1000) : '-');
    // The whole list goes to its own file: it is long, and only needed when the first load gets slower.
    fs.appendFileSync(path.join(OUT, 'waterfall.txt'), `\n== Home shown ${shown} ms, picture ${pictured} ms\n${[...line.values()].filter((x) => !x.u.startsWith('data:')).slice(0, 70).map((x) => `${String(ms(x.s)).padStart(6)} ${String(ms(x.r)).padStart(6)} ${String(ms(x.f)).padStart(6)} ${String(x.k ?? '?').padStart(4)}KB ${x.p ?? ''} ${x.enc ?? ''} ${x.c ?? ''} ${x.u}`).join('\n')}\n`);
    note(`slow 4G biggest files: ${sizes.sort((a, b) => b[0] - a[0]).slice(0, 10).map(([k, u]) => `${k} KB ${u}`).join(' | ')}`);
    check('Home shows within 10 s on slow 4G and a slow phone', shown < 10000, `${shown} ms`);
    await shot(S.page, 'slow-4g-home');
    await S.browser.close();
  });
}

if (want('speed') && !want('plan')) {
  const sp = await newUser(chromium, 'Pixel 7', 'speed-host');
  for (let i = 0; i < 3; i++) await speedStep(sp.page);
  await sp.browser.close();
}

if (want('plan')) {
  await step('open-site', p, async () => {
    const t0 = Date.now();
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await homeUp(p);
    await shot(p, 'first-look');
    await acceptConsent(p).catch(async () => note('no consent slip'));
    check('home loads within 15s', Date.now() - t0 < 15000, `${Date.now() - t0} ms`);
    // The example names a holiday that is still ahead: one of those on the calendar cards below.
    const example = (await p.getByLabel('Describe your trip').first().getAttribute('placeholder')) ?? '';
    const holiday = /, ([A-Z][A-Za-z ]+) weekend/.exec(example)?.[1] ?? '?';
    check('the example trip names a holiday that is still ahead', (await text(p)).includes(holiday), example);
    await sleep(2500);
    await images(p, 'discover');
    await scrollShots(p, 'discover', 5);
  });

  await step('design-and-motion', p, async () => {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await homeUp(p);
    await sleep(1500);
    const first = await picture(p);
    check('Home draws its picture of the city', first?.state === 'up' && first.w >= 300 && first.op > 0.9, JSON.stringify(first));
    const kb = await pictureDetail(p);
    check('the picture has real detail (not blank)', kb >= 25, `${kb} KB for a 400px square`);
    check('the name is real text too', /Where to\s*next/.test(await p.locator('h1[data-name]').first().innerText()), await p.locator('h1[data-name]').first().innerText());
    const sky = await p.getByText(/\d{1,2}:\d{2} (am|pm)/).first().innerText().catch(() => '');
    check('the clock and the real temperature show', /°/.test(sky), sky);
    // Each place has its own picture.
    const tabs = p.getByRole('tab');
    const names = await tabs.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).filter(Boolean));
    const seen = new Set([first?.place]);
    const picks = names.filter((n) => !/^(Home|Trips|Chats|You|Your trip|Your trip now|Bengaluru)$/.test(n));
    note(`places on Home: ${names.join(', ')}`);
    check('Home offers a mix of places', picks.length >= 5, picks.join(', '));
    for (const n of picks.slice(0, 5)) {
      await p.getByRole('tab', { name: n, exact: true }).first().click();
      await sleep(1600);
      const q = await picture(p);
      seen.add(q?.place);
      await shot(p, `page-${n.replace(/\W+/g, '-')}`);
    }
    check('every place has a picture of its own', seen.size === Math.min(5, picks.length) + 1, [...seen].join(', '));
    // Type a place and the world turns to it.
    const box = p.getByLabel('Describe your trip');
    await box.click();
    await sleep(500);
    check('the box offers ready examples', (await p.getByRole('button', { name: 'Hills with friends' }).count()) > 0);
    await shot(p, 'box-examples');
    await box.fill('6 of us to Munnar by train');
    await p.waitForFunction(() => document.querySelector('[data-world]')?.dataset.place === 'munnar', null, { timeout: 8000 }).catch(() => {});
    await sleep(900);
    const typed = await picture(p);
    check('typing a place turns the picture to it', typed?.place === 'munnar', JSON.stringify(typed));
    check('it says what it understood', /Got it: Munnar, 6 people, by train/.test(await text(p)), (await text(p)).slice(0, 400));
    await shot(p, 'typed-munnar');
    await box.fill('');
    await p.keyboard.press('Escape').catch(() => {});
    await box.blur();
    await sleep(600);
    // Smoothness while scrolling Home: count frames for 2 s.
    const fps = await p.evaluate(async () => {
      const sc = [...document.querySelectorAll('div')].find((e) => e.scrollHeight > e.clientHeight + 400 && getComputedStyle(e).overflowY !== 'hidden');
      let frames = 0;
      let worst = 0;
      let last = performance.now();
      const t0 = last;
      await new Promise((res) => {
        const tick = (now) => {
          frames += 1;
          worst = Math.max(worst, now - last);
          last = now;
          if (sc) sc.scrollTop += 9;
          if (now - t0 < 2000) requestAnimationFrame(tick);
          else res();
        };
        requestAnimationFrame(tick);
      });
      return { fps: Math.round(frames / 2), worst: Math.round(worst) };
    });
    note(`scroll smoothness on Home (test runner, no GPU): ${JSON.stringify(fps)}`);
    check('Home scrolls smoothly (30+ frames a second even on the test machine)', fps.fps >= 30, JSON.stringify(fps));
    const homeText = await text(p);
    check('Home suggests trips for you', /Ideas|Picked for you/.test(homeText), homeText.slice(0, 200));
    check('Home shows a clear end of the page', /End of the road/.test(homeText), homeText.slice(-300));
    const stops = await p.getByRole('button', { name: /^Plan a trip to / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    note(`stops on the road: ${stops.join(' | ')}`);
    check('the road has near, far and abroad', stops.length >= 8 && stops.some((x) => /by road|overnight bus|km away/.test(x)) && stops.some((x) => /by air/.test(x)), `${stops.length}`);
    await scrollMainToBottom(p);
    await sleep(2500);
    const st = await p.evaluate(() => ({ up: document.querySelectorAll('[data-still="up"]').length, wait: document.querySelectorAll('[data-still="wait"]').length }));
    note(`small pictures on Home: ${JSON.stringify(st)}`);
    check('the small pictures are drawn', st.up >= 1 && st.wait === 0, JSON.stringify(st));
    // Every picture says what it is a photo of, and the photos come with a long life in the browser's store.
    const label = (await picture(p))?.label ?? '';
    check('the picture says what it shows', /^Photo: \S/.test(label), label);
    const got = await p.evaluate(async () => {
      const seen = performance.getEntriesByType('resource').filter((r) => /\/places\/.*\.pic$/.test(r.name));
      const one = seen[0] ? await fetch(seen[0].name) : null;
      return { n: seen.length, kb: Math.round(seen.reduce((s, r) => s + (r.decodedBodySize || r.transferSize || 0), 0) / 1024), status: one?.status, keep: one?.headers.get('cache-control') };
    });
    note(`place photos fetched on Home: ${JSON.stringify(got)}`);
    check('photos of places arrive', got.n >= 1 && got.status === 200, JSON.stringify(got));
    const way = stops.map((x) => (/by air/.test(x) ? 3 : /by train/.test(x) ? 2 : /overnight bus/.test(x) ? 1 : /by road|km away/.test(x) ? 0 : -1)).filter((x) => x >= 0);
    check('car, then bus, then train, then plane', way.every((x, i) => !i || x >= way[i - 1]), way.join(' '));
    await shot(p, 'home-end');
    // Going to another screen: the page changes inside a view transition.
    await p.evaluate(() => {
      window.__vt = 0;
      if (document.startViewTransition) {
        const o = document.startViewTransition.bind(document);
        document.startViewTransition = (cb) => {
          window.__vt++;
          return o(cb);
        };
      }
    });
    const idea = p.getByRole('button', { name: /^Plan a trip to / }).first();
    await idea.scrollIntoViewIfNeeded();
    await idea.click();
    await sleep(250);
    await shot(p, 'transition-mid');
    await sleep(1200);
    const vt = await p.evaluate(() => window.__vt);
    check('opening a place slides a new page over', vt >= 1, `${vt} transitions, now at ${p.url()}`);
    await shot(p, 'transition-end');
    // An address that doesn't exist.
    await p.goto(`${BASE}/no-such-page`);
    await p.locator('h1[data-name]').first().waitFor({ timeout: 20000 }).catch(() => {});
    await sleep(1500);
    check('a wrong address says so and leads home', /Wrong turn/.test(await text(p)) && (await btn(p, 'Go home').count()) > 0, (await text(p)).slice(0, 200));
    await shot(p, 'wrong-turn');
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await homeUp(p);
    await sleep(800);
  });

  await speedStep(p);

  await step('type-trip', p, async () => {
    const box = p.getByLabel('Describe your trip');
    await box.click();
    await box.pressSequentially('Coorg from 12 to 14 February, 3 of us, veg food, bus is fine', { delay: 15 });
    await shot(p, 'discover-typed');
    const t0 = Date.now();
    await btn(p, 'Plan it').click();
    await p.getByText('Here’s what I got').waitFor({ timeout: 20000 });
    await shot(p, 'review-reading');
    await p.getByRole('button', { name: 'Plan my trip' }).waitFor({ timeout: 30000 });
    await p.waitForFunction(() => !document.body.innerText.includes('Reading your trip'), null, { timeout: 30000 });
    check('typed trip read within 12s', Date.now() - t0 < 12000, `${Date.now() - t0} ms`);
    const t = await text(p);
    check('read: place', /Coorg/.test(t), t.slice(0, 400));
    check('read: dates', /Fri 12\s*–\s*Sun 14 Feb/.test(t), t.slice(0, 400));
    check('read: 3 people', /3 of you/.test(t), t.slice(0, 300));
    check('read: bus', /Getting there\s*\n?\s*Bus/.test(t) || /\bBus\b/.test(t));
    check('read: vegetarian', /Vegetarian/.test(t));
    await scrollShots(p, 'review', 3);
  });

  await step('edit-a-detail', p, async () => {
    await p.getByRole('button', { name: /^Budget:/ }).click();
    await sleep(700);
    await shot(p, 'sheet-budget');
    await byText(p, 'About ₹8k').click();
    await btn(p, 'Done').click();
    await sleep(500);
    check('budget can be changed', /About ₹8,000 each/.test(await text(p)));
  });

  await step('type-a-change', p, async () => {
    // A follow-up typed on the review screen changes only what it mentions.
    const box = p.getByPlaceholder('Make it 5 of us, by train, Gokarna instead');
    await box.click();
    await box.pressSequentially('make it 4 of us, and a relaxed pace', { delay: 15 });
    await box.press('Enter');
    const t0 = Date.now();
    await p.getByText(/^Changed: |I couldn't spot a change/).first().waitFor({ timeout: 25000 });
    check('a typed change is read within 15s', Date.now() - t0 < 15000, `${Date.now() - t0} ms`);
    const t = await text(p);
    await shot(p, 'review-typed-change');
    check('typed change: says what changed', /Changed: .*Who: 4 of you/.test(t), t.slice(-500));
    check('typed change: Who shows 4', /4 of you/.test(t));
    check('typed change: the rest stays (place, dates, budget, bus, veg)', /Coorg/.test(t) && /Fri 12\s*–\s*Sun 14 Feb/.test(t) && /About ₹8,000 each/.test(t) && /\bBus\b/.test(t) && /Vegetarian/.test(t), t.slice(0, 600));
  });

  await step('plan-trip', p, async () => {
    const name = p.getByPlaceholder('Your name');
    if (await name.count()) await name.fill('QA Asha');
    const t0 = Date.now();
    await p.getByRole('button', { name: 'Plan my trip' }).click();
    await p.waitForURL(/\/planning/, { timeout: 15000 });
    await p.getByText(/Finding the way there|Looking for stays/).first().waitFor({ timeout: 15000 });
    await p.locator('[data-world="up"]').first().waitFor({ timeout: 20000 }).catch(() => {});
    const pic = await picture(p);
    check('while it plans, the place goes up', pic?.state === 'up' && pic.place === 'coorg', JSON.stringify(pic));
    await shot(p, 'planning');
    await p.getByText(/Filling in the days|Adding up the costs/).first().waitFor({ timeout: 30000 }).then(() => shot(p, 'planning-later'), () => {});
    await p.waitForURL(/\/trip\/[0-9a-f-]{36}/, { timeout: 170000 });
    const secs = Math.round((Date.now() - t0) / 1000);
    check('plan ready within 90s', secs <= 90, `${secs}s`);
    tripId = await tripIdFrom(p);
    note(`trip ${tripId} planned in ${secs}s`);
    await p.getByRole('tab', { name: 'Plan', exact: true }).waitFor({ timeout: 20000 });
    await sleep(3000);
    await images(p, 'overview');
    const top = await picture(p);
    check('the trip has its place at the top', top?.state === 'up' && top.place === 'coorg', JSON.stringify(top));
    // The header folds to one line as you scroll, and stays folded when you change tab half-way down.
    const room = () => p.evaluate(() => { const h = document.querySelector('[data-head]'); return h ? Math.round(h.getBoundingClientRect().bottom) : 0; });
    const open = await room();
    await p.evaluate(() => { const sc = [...document.querySelectorAll('div')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 200 && e.clientHeight > 300)[0]; if (sc) sc.scrollTop = 420; });
    await sleep(600);
    const folded = await room();
    check('the header folds as you scroll', open > 240 && folded < 130, `${open} → ${folded}`);
    await shot(p, 'overview-folded');
    await p.evaluate(() => document.querySelectorAll('div').forEach((d) => d.scrollTop && (d.scrollTop = 0)));
    await sleep(500);
    check('and opens again at the top', Math.abs((await room()) - open) < 4, `${await room()}`);
    await scrollShots(p, 'overview', 5);
  });
  await step('share-pictures', p, async () => {
    for (const [sub, name] of [['card', 'the plan picture'], ['recap', 'the recap picture']]) {
      await openTrip(p, `${BASE}/trip/${tripId}/${sub}`, null);
      const src = await p.waitForFunction(() => { const i = [...document.images].find((x) => x.naturalWidth === 1080 && x.naturalHeight === 1350); return i ? i.src : null; }, null, { timeout: 40000 }).then((h) => h.jsonValue(), () => null);
      check(`${name} is made at full size`, !!src);
      if (src) {
        const b64 = await p.evaluate(async (u) => { const b = await (await fetch(u)).arrayBuffer(); let o = ''; new Uint8Array(b).forEach((v) => (o += String.fromCharCode(v))); return btoa(o); }, src);
        fs.writeFileSync(path.join(OUT, `share-${sub}.png`), Buffer.from(b64, 'base64'));
        check(`${name} has the place in it`, b64.length > 500000, `${Math.round((b64.length * 0.75) / 1024)} KB`);
      }
      await shot(p, `share-${sub}`);
    }
    await openTrip(p, `${BASE}/trip/${tripId}`, null);
  });
}

if (tripId && want('look')) {
  await step('timeline', p, async () => {
    await openTab(p, 'Timeline');
    await sleep(2500);
    day1Arrives = /\b\d{1,2}:\d{2}\s*AM\s*Arriv/i.test(await text(p));
    note(`day 1 opens with a morning arrival: ${day1Arrives}`);
    await images(p, 'timeline');
    await scrollShots(p, 'timeline-day1', 3);
    const chips = p.getByRole('button', { name: /^Day \d+, / });
    const n = await chips.count();
    check('timeline has a chip per day', n >= 2, n);
    if (n >= 2) {
      await chips.nth(1).click();
      await sleep(2500);
      await images(p, 'timeline-day2');
      const t2 = await text(p);
      check('the day says when the sun is up there', /Daylight \d{1,2}:\d\d AM to \d{1,2}:\d\d PM/.test(t2), t2.slice(0, 300));
      check('the day shows its sunset', (await p.getByLabel(/^Sunset \d/).count()) === 1);
      check('roads or walks between stops are given', /\d+ km, about \d|\d+ min walk/.test(t2), t2.slice(0, 900));
      await scrollShots(p, 'timeline-day2', 5);
      const broken = await p.evaluate(() =>
        [...document.querySelectorAll('[dir=auto]')]
          .filter((e) => e.clientWidth && /^\d{1,2}:\d\d$/.test(e.textContent.trim()))
          .filter((e) => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5 || e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.textContent),
      );
      check('every time stays on one line', broken.length === 0, broken.join(', '));
      const seams = await p.evaluate(() => {
        // Stretches of sky must meet: a gap between two would show as a line.
        const all = [...document.querySelectorAll('[data-turn] > div')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
        return all.slice(1).filter((r, i) => r.top - all[i].bottom > 0.02).length;
      });
      check('the sky has no gaps', seams === 0, seams);
      const items = p.locator('[role="button"]').filter({ hasText: /\d{1,2}:\d{2}\s?(AM|PM)/ });
      if ((await items.count()) > 1) {
        await items.nth(1).click();
        await sleep(1500);
        await shot(p, 'timeline-item-sheet');
        await p.getByRole('button', { name: 'Close' }).first().click().catch(() => p.keyboard.press('Escape'));
        await sleep(600);
      }
      // A swipe turns to the next day, and the other way back; a scroll doesn't.
      const swipe = async (x0, y0, x1, y1) => {
        const cdp = await p.context().newCDPSession(p);
        const pt = (x, y) => [{ x, y, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
        for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6) });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await sleep(1400);
      };
      const openDay = () => p.getByRole('button', { name: /^Day \d+, /, pressed: true }).first().getAttribute('aria-label').catch(() => '');
      const at = await openDay();
      await swipe(330, 480, 90, 492);
      const after = await openDay();
      if (n > 2) check('a swipe opens the next day', /^Day 3/.test(after), `${at} → ${after}`);
      await swipe(90, 480, 330, 490);
      check('and a swipe back the day before', /^Day 2/.test(await openDay()), await openDay());
      await swipe(200, 600, 214, 300);
      check('scrolling down does not turn the day', /^Day 2/.test(await openDay()), await openDay());
      if (n > 2) {
        await p.getByRole('button', { name: /^Next: day 3/ }).click();
        await sleep(1500);
        check('the foot of a day leads to the next one, from its top', /^Day 3/.test(await openDay()) && (await p.getByRole('button', { name: /^Day 1, / }).first().boundingBox())?.y > 60, await openDay());
        await shot(p, 'timeline-day3');
      }
      const onMap = p.getByRole('link', { name: 'See it on the map' });
      if (await onMap.count()) {
        const day = (/^Day (\d)/.exec(await openDay()) ?? [])[1];
        await onMap.first().click();
        await sleep(3000);
        check('the day opens on the map', (await p.getByRole('button', { name: new RegExp(`^Day ${day}, `), pressed: true }).locator('visible=true').count()) > 0, p.url());
      } else note('no stop of the last day is on the map');
    }
  });

  await step('bookings-list', p, async () => {
    await openTab(p, 'Bookings');
    await shot(p, 'bookings');
    const t = await text(p);
    const tickets = await p.getByRole('button', { name: /^(Getting there|Stay|Getting back)\b/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    check('bookings include getting there, stay and getting back', ['Getting there', 'Stay', 'Getting back'].every((x) => tickets.some((l) => l.startsWith(x))), tickets.join(' | '));
    check('blank tickets say what kind of ride and what it usually costs', /₹[\d,]+–[\d,]+ each|₹[\d,]+ each/.test(t), t.slice(0, 500));
    await scrollShots(p, 'bookings-all', 3);
  });
}

if (tripId && want('travel')) {
  await step('book-bus-there', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/bookings`, null);
    await sleep(1200);
    const rupees = (x) => Number(String(x ?? '').replace(/[^\d]/g, ''));
    const each = (x) => rupees(/About ₹([\d,]+) each/.exec(x)?.[1]);
    const before = each(await text(p));
    await openBooking(p, /^Getting there/);
    await scrollShots(p, 'booking-there', 5);
    // Another kind of ride picked by hand: the ticket and the cost per person follow it.
    const cards = p.getByRole('button', { name: /₹[\d,]+(–[\d,]+)? each/ });
    const seen = await cards.evaluateAll((els) => els.map((e) => ({ name: e.getAttribute('aria-label'), mine: e.getAttribute('aria-pressed') === 'true' })).map((x) => ({ ...x, title: x.name.split(', ₹')[0], low: Number((/₹([\d,]+)/.exec(x.name)?.[1] ?? '0').replace(/,/g, '')) })));
    note(`ways there: ${seen.map((x) => x.name).join(' | ')}`);
    check('several ways to get there are offered', seen.length >= 3, seen.length);
    const guessed = seen.filter((x) => /KSRTC|VRL|SRS|Orange|IndiGo|Air India|Akasa|SpiceJet|IntrCity|Zingbus|NueGo/i.test(x.name) && !/\(\d{5}\)/.test(x.name));
    check('no guessed bus company or airline is named', guessed.length === 0, guessed.map((x) => x.name).join(' | '));
    const mine = seen.find((x) => x.mine);
    const other = seen.filter((x) => !x.mine && mine && Math.abs(x.low - mine.low) >= 200).sort((x, y) => Math.abs(y.low - mine.low) - Math.abs(x.low - mine.low))[0];
    if (mine && other) {
      await cards.filter({ has: p.locator(':scope') }).nth(seen.indexOf(other)).click();
      await sleep(1500);
      await openTrip(p, `${BASE}/trip/${tripId}/bookings`, null);
      await sleep(1500);
      const lt = await text(p);
      await shot(p, 'picked-by-hand');
      check('the ticket names the ride picked by hand', lt.includes(other.title.split(' + ')[0]), `${other.title} | ${lt.slice(0, 300)}`);
      check('the cost per person follows the pick', other.low > mine.low ? each(lt) > before : each(lt) < before, `${before} → ${each(lt)}, ride from ₹${mine.low} → ₹${other.low}`);
      await openBooking(p, /^Getting there/);
      await sleep(1200);
      await cards.nth(seen.indexOf(mine)).click();
      await sleep(1500);
    } else note(`picking by hand not tried: ${JSON.stringify(seen).slice(0, 300)}`);
    const bt = await text(p);
    const when = /(Mon|Tue|Wed|Thu|Fri|Sat|Sun),? (\d{1,2}) Feb,? (?:around )?(\d{1,2}:\d{2}\s?(AM|PM))/.exec(bt);
    note(`getting there shows: ${when ? when[0] : 'no date'}`);
    if (day1Arrives && when && /PM/.test(when[3])) check('overnight bus shows the evening before day 1', when[2] === '11', when[0]);
    const book = p.getByRole('button', { name: /^Book on / }).first();
    if (await book.count()) {
      // Remember the address the app asks to open: partner sites often refuse a test browser in a
      // data centre (bot protection), and then the new tab only shows the browser's own error page.
      await p.evaluate(() => {
        const w = window;
        if (w.__tcOpened) return;
        w.__tcOpened = [];
        const o = w.open.bind(w);
        w.open = (u, ...a) => { w.__tcOpened.push(String(u)); return o(u, ...a); };
      });
      const [popup] = await Promise.all([p.context().waitForEvent('page', { timeout: 10000 }).catch(() => null), book.click()]);
      if (popup) {
        const asked = await p.evaluate(() => window.__tcOpened.slice(-1)[0] || '').catch(() => '');
        const target = asked || popup.url();
        note(`partner link: ${target}`);
        check('partner link opens the route', /redbus\.in\/bus-tickets\/|irctc|google\.com\/travel/.test(target), target);
        await popup.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
        await sleep(6000);
        if (/^chrome-error:|^about:blank/.test(popup.url())) note(`partner site did not load in the test browser (${popup.url()}); the link itself is checked above`);
        await shot(popup, 'partner-page').catch(() => {});
        const pt = await popup.evaluate(() => document.title + ' | ' + document.body.innerText.slice(0, 300)).catch(() => '');
        note(`partner page says: ${pt.replace(/\s+/g, ' ').slice(0, 300)}`);
        await popup.close();
      } else check('partner link opens', false, 'no new tab');
      const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
      check('trip details copied before opening the partner', clip.includes('→') || clip.length > 10, clip.slice(0, 200));
    } else check('has a Book on … button', false);
    await scrollMainToBottom(p);
    await btn(p, "I've booked it").click();
    await sleep(600);
    await shot(p, 'did-you-book');
    await btn(p, 'Enter it myself').click();
    await sleep(600);
    const fill = async (label, value) => {
      const el = p.locator(`xpath=//div[normalize-space(.)="${label}"]/following::input[1]`).first();
      await el.fill(value);
    };
    await fill('Operator', 'KSRTC Airavat Club Class');
    await fill('Booking ID', 'KA24009911');
    await fill('Seats / room', '21, 22, 23');
    await p.getByPlaceholder('3120').fill('2340');
    await scrollMainToBottom(p);
    await shot(p, 'manual-ticket');
    await btn(p, 'Looks right').click();
    await sleep(2500);
    await shot(p, 'bus-booked');
    check('bus marked booked', /Booked( by [^,\n]+)?,/.test(await text(p)));
    // Taken back by mistake, and undone.
    await btn(p, 'Not booked').click();
    await p.getByText(/Back on the list/).waitFor({ timeout: 8000 }).catch(() => {});
    const off = await text(p);
    check('Not booked says the cost is still in Money', /₹2,340 is still in Money/.test(off), off.slice(-300));
    await shot(p, 'not-booked');
    await p.getByRole('button', { name: 'Undo' }).last().click();
    await sleep(2000);
    const on = await text(p);
    check('Undo books it again with its ticket', /KA24009911/.test(on) && /₹2,340, paid by you/.test(on), on.slice(0, 400));
  });

  await step('ticket-photo-back', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/bookings`, null);
    await openBooking(p, /^Getting back/);
    await scrollMainToBottom(p);
    await btn(p, "I've booked it").click();
    await sleep(600);
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), btn(p, 'Add ticket photo').click()]);
    await chooser.setFiles(path.resolve('e2e/fixtures/ticket.png'));
    const t0 = Date.now();
    await p.getByText('Check your ticket').waitFor({ timeout: 90000 });
    check('ticket read within 30s', Date.now() - t0 < 30000, `${Date.now() - t0} ms`);
    check('a ticket for another date is pointed out', /This one is for .*Is it the right ticket\?/.test((await text(p)).replace(/\n/g, ' ')), (await text(p)).slice(0, 500));
    await scrollShots(p, 'ticket-read', 3);
    const vals = await p.locator('input').evaluateAll((els) => els.map((e) => e.value).filter(Boolean));
    check('ticket fields filled (PNR, fare)', vals.some((v) => /KA24123456/.test(v)) && vals.some((v) => /2,?340/.test(v)), vals.join(' | ').slice(0, 300));
    await scrollMainToBottom(p);
    await btn(p, 'Looks right').click();
    await sleep(2500);
    await shot(p, 'back-booked');
    check('the saved ticket still says so', /This one is for/.test(await text(p)));
    // A clearer photo later: it can be read again, without paying twice.
    const [again] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), btn(p, 'Scan again').click()]);
    await again.setFiles(path.resolve('e2e/fixtures/ticket.png'));
    const read = await p.getByText('Check your ticket').waitFor({ timeout: 60000 }).then(() => true, () => false);
    check('a second photo of a booked ticket is shown to check', read && /Save ticket/.test(await text(p)) && !/Total paid/.test(await text(p)));
    if (read) {
      await scrollMainToBottom(p);
      await btn(p, 'Save ticket').click();
      await p.getByText('Ticket saved').waitFor({ timeout: 10000 }).catch(() => {});
      await sleep(1000);
      check('its cost is kept', /₹2,340, paid by you/.test(await text(p)));
    }
  });
}

if (tripId && want('stay')) {
  let hotelsOn = false;
  await step('stays-search', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/bookings`, null);
    await openBooking(p, /^Stay\b/);
    await sleep(2500); // the app asks once whether live hotel search works
    await shot(p, 'stay-booking');
    const bt = await text(p);
    check('stay shows check-in to check-out', /\w{3} \d{1,2} \w{3} to \w{3} \d{1,2} \w{3}/.test(bt), bt.slice(0, 400));
    const see = p.getByRole('button', { name: 'See hotels with photos' });
    hotelsOn = (await see.count()) > 0;
    note(`live hotel search: ${hotelsOn ? 'on' : 'off (no accepted hotel key)'}`);
    check('hotel search is on', hotelsOn, bt.slice(0, 300));
    if (!hotelsOn) return;
    check('no hotel is named before the group has looked', !/₹[\d,]+ a room a night/.test(bt), bt.slice(0, 400));
    await see.click();
    const t0 = Date.now();
    await p.waitForFunction(() => /places? with rooms|No rooms match|No rooms around|Couldn’t load hotels|Couldn't load hotels|isn’t switched on|isn't switched on/.test(document.body.innerText), null, { timeout: 60000 });
    check('hotels load within 20s', Date.now() - t0 < 20000, `${Date.now() - t0} ms`);
    note(`hotel answers: ${report.calls.filter((c) => c.fn === 'hotels' && c.action === 'search').length} searches`);
    await sleep(2500);
    const img = await images(p, 'stays');
    const t = await text(p);
    const m = /(\d+) places? with rooms/.exec(t);
    check('at least 8 hotels', m && Number(m[1]) >= 8, m ? m[1] : t.slice(0, 300));
    check('hotel photos load', img.loaded >= 3, JSON.stringify(img).slice(0, 300));
    check('prices are called guide prices, not live ones', /Guide prices/.test(t) && !/Live prices|test/i.test(t), t.slice(0, 400));
    await scrollShots(p, 'stays', 5);
    if (m) {
      await byText(p, 'Lowest price').click();
      await sleep(800);
      await shot(p, 'stays-lowest-price');
      await byText(p, 'Free cancellation').click();
      await sleep(800);
      await shot(p, 'stays-free-cancel');
      await byText(p, 'Free cancellation').click();
      await byText(p, 'Top picks').click();
      await sleep(800);
    }
  });

  if (hotelsOn) {
    await step('hotel-shortlist', p, async () => {
      const hearts = p.getByRole('button', { name: /^Shortlist / });
      note(`hearts: ${await hearts.count()}, first: ${await hearts.first().getAttribute('aria-label').catch(() => '')}`);
      check('hotels can be put aside for the group', (await hearts.count()) >= 2);
      // Each one put aside leaves the list of empty hearts, so the first is always the next hotel.
      await hearts.first().click();
      await sleep(1500);
      await hearts.first().click();
      await sleep(1500);
      check('two hearts are filled', (await p.getByRole('button', { name: /^Take .+ off the shortlist/ }).count()) === 2);
      await shot(p, 'stays-hearts');
      await openTrip(p, `${BASE}/trip/${tripId}/bookings`, null);
      await sleep(2000);
      await shot(p, 'bookings-shortlist');
      check('the blank tag offers the ones put aside', (await p.getByText('Choose one', { exact: true }).count()) > 0, (await text(p)).slice(0, 500));
      await openBooking(p, /^Stay\b/);
      await sleep(1500);
      await scrollShots(p, 'stay-shortlist', 3);
      const t = await text(p);
      check('both are on the stay’s own page, with a vote', (t.match(/Make it our pick/g) ?? []).length === 2 && /Let the group vote on these 2/.test(t), t.slice(0, 700));
    });

    await step('hotel-and-book', p, async () => {
      await p.getByRole('button', { name: /^Open / }).first().click();
      await p.getByText('Rooms for your dates', { exact: true }).waitFor({ timeout: 20000 });
      await p.getByText(/a night, ₹[\d,]+ in all/).first().waitFor({ timeout: 45000 }).catch(() => {});
      await sleep(2000);
      await images(p, 'hotel');
      await scrollShots(p, 'hotel', 5);
      const ht = await text(p);
      check('the hotel page says prices are a guide', /Guide prices/.test(ht) && !/test card|test booking|4242/i.test(ht), ht.slice(0, 500));
      const pick = btn(p, 'Make it our pick');
      if (await pick.count()) await pick.click();
      await sleep(1500);
      check('the hotel becomes the group’s pick', (await btn(p, 'Make it our pick').count()) === 0, (await text(p)).slice(0, 500));
      await shot(p, 'hotel-picked');
      await p.evaluate(() => {
        if (window.__tcOpened) return;
        window.__tcOpened = [];
        const o = window.open.bind(window);
        window.open = (u, ...a) => { window.__tcOpened.push(String(u)); return o(u, ...a); };
      });
      const [pop] = await Promise.all([p.context().waitForEvent('page', { timeout: 10000 }).catch(() => null), p.getByRole('button', { name: /Book on Booking\.com/ }).first().click()]);
      const u = decodeURIComponent((await p.evaluate(() => window.__tcOpened.slice(-1)[0] ?? '').catch(() => '')) || pop?.url() || '');
      note(`booking link: ${u.slice(0, 300)}`);
      const ci = /checkin=(\d{4}-\d{2}-\d{2})/.exec(u)?.[1];
      const co = /checkout=(\d{4}-\d{2}-\d{2})/.exec(u)?.[1];
      check('Booking.com opens on this hotel, with the dates, people and rooms filled in', /booking\.com/.test(u) && !!ci && !!co && ci < co && /group_adults=\d/.test(u) && /no_rooms=\d/.test(u), u.slice(0, 300));
      if (pop) {
        await pop.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
        await sleep(5000);
        await shot(pop, 'booking-com').catch(() => {});
        await pop.close();
      }
      await p.bringToFront();
      // Back from the booking site: the app asks whether it went through.
      await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
      const asked = await p.getByText(/Did you book it/).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
      check('back in the app, it asks whether you booked', asked, (await text(p)).slice(-500));
      await shot(p, 'did-you-book-hotel');
      if (asked) await btn(p, "Yes, it's booked").click();
      else await btn(p, "We've booked it").click();
      await sleep(800);
      await p.getByLabel('Total paid (₹)').fill('16154');
      await shot(p, 'hotel-booked-form');
      await btn(p, 'Save').click();
      await p.waitForURL(/\/bookings/, { timeout: 20000 }).catch(() => {});
      await sleep(2500);
      await shot(p, 'bookings-after-stay');
      const lt = await text(p);
      check('the stay is booked, with its tag stamped', /BOOKED/.test(lt) && /\d of \d booked|All booked/.test(lt), lt.slice(0, 500));
      await openTab(p, 'Expenses');
      await sleep(1500);
      check('what the stay cost is in Money', /₹16,154/.test(await text(p)), (await text(p)).slice(0, 500));
    });
  } else note('hotel steps skipped: live hotel search is off');
}

if (tripId && want('money')) {
  await step('add-expense', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/expenses`, null);
    await sleep(2000);
    await shot(p, 'expenses');
    await btn(p, 'Add a spend').click();
    await sleep(800);
    await p.getByPlaceholder('0').first().fill('1250');
    await p.getByPlaceholder('What was it for? Lunch, jeep, tickets…').fill('Dinner at the homestay');
    await byText(p, 'Food').click();
    await shot(p, 'add-expense');
    const ts = Date.now();
    await btn(p, 'Save expense').click();
    // Back on Money, with the new spend already in the list.
    const kept = await p.waitForFunction(() => /Spent so far/.test(document.body.innerText) && /Dinner at the homestay/.test(document.body.innerText), null, { timeout: 15000 }).then(() => true, () => false);
    note(`a new spend was in the list after ${Date.now() - ts} ms`);
    await sleep(800);
    await shot(p, 'expenses-after');
    check('expense saved', kept, (await text(p)).slice(0, 300));
  });
  await step('scan-a-bill', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/add-expense`, null);
    await sleep(2500);
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), btn(p, 'Scan a bill or UPI screenshot').click()]);
    await chooser.setFiles(path.resolve('e2e/fixtures/bill.jpg'));
    const t0 = Date.now();
    const read = await p.getByText(/Read from the bill|Couldn’t see a total/).first().waitFor({ timeout: 60000 }).then(() => true).catch(() => false);
    check('bill read within 30s', read && Date.now() - t0 < 30000, `${Date.now() - t0} ms`);
    const vals = await p.locator('input, textarea').evaluateAll((els) => els.map((e) => e.value).filter(Boolean));
    check('bill total filled in (1249.5)', vals.some((v) => /^1249\.50?$/.test(v)), vals.join(' | '));
    check('bill shop or meal filled in', vals.some((v) => /vinayaka|dinner|lunch|meal|food/i.test(v)), vals.join(' | '));
    check('bill set as Food', (await p.getByRole('button', { name: 'Food', pressed: true }).count()) > 0);
    await shot(p, 'scan-a-bill');
    await btn(p, 'Save expense').click();
    await sleep(2500);
    check('scanned bill saved', /1,249\.50/.test(await text(p)), (await text(p)).slice(0, 300));
  });
  await step('settle', p, async () => {
    // "Settle up" when someone owes, "See payments" when everyone is square.
    await p.getByRole('button', { name: /^(Settle up|See payments)$/ }).first().click();
    await sleep(2000);
    await shot(p, 'settle');
  });
  await step('delete-expense', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/add-expense`, null);
    await sleep(2500);
    await p.getByPlaceholder('0').first().fill('99');
    await p.getByPlaceholder('What was it for? Lunch, jeep, tickets…').fill('Wrong entry');
    await btn(p, 'Save expense').click();
    const saved = await p.getByText('Wrong entry').first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    await sleep(800);
    check('throwaway expense saved', saved && /Wrong entry/.test(await text(p)));
    await p.getByText('Wrong entry').first().click();
    await sleep(900);
    await btn(p, 'Delete expense').click();
    await sleep(500);
    await shot(p, 'delete-expense-confirm');
    check('deleting an expense asks first', /Delete it for everyone/.test(await text(p)));
    await btn(p, 'Keep it').click();
    await sleep(500);
    check('Keep it keeps the expense', /Wrong entry/.test(await text(p)));
    await btn(p, 'Delete expense').click();
    await sleep(500);
    await btn(p, 'Yes, delete it').click();
    await p.waitForFunction(() => !document.body.innerText.includes('Wrong entry'), null, { timeout: 15000 }).catch(() => {});
    await sleep(800);
    await shot(p, 'expenses-after-delete');
    check('expense deleted', !/Wrong entry/.test(await text(p)));
  });
}

if (tripId && want('chat')) {
  await step('chat-and-ai', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/chat`, 'chat');
    // Alone in the trip, there's no one else to message, so Trip AI starts on.
    check('Trip AI is on when you are alone in the trip', (await p.getByPlaceholder('Ask, or tell it what to change').count()) > 0);
    await tapLowest(p, 'Trip AI');
    await sleep(500);
    const box = p.getByPlaceholder('Message, or start with @trip');
    await box.fill('Booked the stay and the buses. Anything we should carry?');
    await p.getByRole('button', { name: 'Send' }).click();
    await sleep(1500);
    // A group message that reads like a change offers to hand it to Trip AI.
    await box.fill('Can we add a sunset point on day 2?');
    await p.getByRole('button', { name: 'Send' }).click();
    await p.getByText('That went to the group. Want Trip AI to make the change in the plan?').waitFor({ timeout: 8000 }).then(
      () => check('a change sent to the group offers Ask Trip AI', true),
      () => check('a change sent to the group offers Ask Trip AI', false),
    );
    await shot(p, 'chat-hand-over');
    await p.getByRole('button', { name: 'No', exact: true }).click().catch(() => {});
    await tapLowest(p, 'Trip AI').catch(() => note('no Trip AI toggle'));
    await sleep(500);
    const ai = p.getByPlaceholder('Ask, or tell it what to change');
    const had = await answers(p);
    await ai.fill('Suggest a good veg lunch place near Abbey Falls');
    await p.getByRole('button', { name: 'Send' }).click();
    await shot(p, 'chat-asked');
    const t0 = Date.now();
    const r = await waitForAI(p, 'chat', () => p.waitForFunction((n) => document.body.innerText.split('Wrong?').length - 1 > n, had, { timeout: 150000 }));
    check('Trip AI answers', r.what === 'done', r.what);
    check('Trip AI answers within 45s', Date.now() - t0 < 45000, `${Date.now() - t0} ms`);
    await sleep(1500);
    check('asking for ideas changes nothing by itself', !/Trip AI changed the plan/.test(await text(p)), (await text(p)).slice(-300));
    await scrollMainToBottom(p);
    await shot(p, 'chat-ai-answer');
  });
  await step('ai-changes-plan', p, async () => {
    const ai = p.getByPlaceholder('Ask, or tell it what to change');
    if (!(await ai.count())) await tapLowest(p, 'Trip AI');
    await p.getByPlaceholder('Ask, or tell it what to change').fill('On the second day, move lunch to 2 PM and add a coffee estate walk before it.');
    await p.getByRole('button', { name: 'Send' }).click();
    const t0 = Date.now();
    // The owner's own small change is made straight away, with Undo.
    const undo = p.getByRole('button', { name: 'Undo' }).last();
    const r = await waitForAI(p, 'change', () => undo.waitFor({ timeout: 150000 }));
    if (r.what !== 'done') throw new Error(`no change made (${r.what})`);
    check('Trip AI makes the change within 60s', Date.now() - t0 < 60000, `${Date.now() - t0} ms`);
    await scrollMainToBottom(p);
    await sleep(800);
    await shot(p, 'change-made');
    const card = await text(p);
    check('change card says what changed', /Trip AI changed the plan/.test(card) && /Day 2/.test(card), card.slice(-400));
    const said = card.slice(card.lastIndexOf('add a coffee estate walk before it.'));
    const reply = said.slice(0, said.indexOf('Trip AI changed the plan'));
    check('it answers the latest message only', !/umbrella|rain ?coat|wool|jacket|shoes|\bpack(ing)?\b/i.test(reply), reply.slice(0, 500));
    check('an idea nobody approved stays out of the plan', /moved to 2:00 PM/.test(said), said.slice(0, 700));
    await undo.click();
    await p.getByText('Change undone').last().waitFor({ timeout: 20000 }).catch(() => {});
    check('Undo puts the plan back', /Change undone/.test(await text(p)));
    await shot(p, 'change-undone');
    // Ask again so the timeline below shows the change.
    await p.getByPlaceholder('Ask, or tell it what to change').fill('Yes, do that change again: on day 2 move lunch to 2 PM and add a coffee estate walk before it.');
    await p.getByRole('button', { name: 'Send' }).click();
    await waitForAI(p, 'change-again', () => p.getByRole('button', { name: 'Undo' }).last().waitFor({ timeout: 150000 }));
    await sleep(1500);
    await scrollMainToBottom(p);
    await shot(p, 'change-made-again');
    // Report a wrong answer: the short form saves to feedback.
    await p.getByRole('button', { name: 'Wrong?' }).last().click();
    await p.getByRole('button', { name: 'Didn’t do what I asked' }).click();
    await shot(p, 'report-sheet');
    await p.getByRole('button', { name: 'Send report' }).click();
    await p.getByText(/Thanks\. We read every report/).waitFor({ timeout: 10000 }).catch(() => {});
    check('AI report is sent', /We read every report/.test(await text(p)));
    await openTab(p, 'Timeline');
    await p.getByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+/ }).nth(1).click().catch(() => {});
    await sleep(1500);
    await scrollShots(p, 'timeline-after-change', 2);
  });
  await step('ai-people-and-travel', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/chat`, null);
    await sleep(2500);
    const ai = p.getByPlaceholder('Ask, or tell it what to change');
    if (!(await ai.count())) await tapLowest(p, 'Trip AI');
    const applies = await p.getByRole('button', { name: 'Apply change' }).count();
    // The way back is booked (its ticket photo was read earlier), so switching it waits for a tap that says why.
    await p.getByPlaceholder('Ask, or tell it what to change').fill('We are 5 people now, and let\'s come back by train');
    await p.getByRole('button', { name: 'Send' }).click();
    const t0 = Date.now();
    const r = await waitForAI(p, 'people-travel', () => p.waitForFunction((n) => [...document.querySelectorAll('[role="button"]')].filter((b) => b.innerText.trim() === 'Apply change').length > n, applies, { timeout: 150000 }));
    check('a change to a booked journey asks first', r.what === 'done', r.what);
    note(`people + travel took ${Date.now() - t0} ms`);
    await sleep(1500);
    await scrollMainToBottom(p);
    await shot(p, 'chat-people-travel');
    let t = await text(p);
    check('it says why it asks: the way back is booked', /already booked/.test(t), t.slice(-600));
    check('card: people → 5', /People: \d → 5/.test(t), t.slice(-600));
    check('card: way back by train', /Getting back: |Travel: by train/.test(t), t.slice(-600));
    await p.getByRole('button', { name: 'Apply change' }).last().click();
    await p.getByText('Plan updated').last().waitFor({ timeout: 20000 }).catch(() => {});
    await sleep(1500);
    t = await text(p);
    check('Apply makes the change', /Plan updated/.test(t) || (await p.getByRole('button', { name: 'Undo' }).count()) > 0);
    await openTab(p, 'Bookings');
    await sleep(1500);
    const b = await text(p);
    await shot(p, 'bookings-after-train');
    check('bookings: the way back is a train now', /Getting back\s*\n\s*[^\n]*(Express|Exp|Train|train|Mail|Shatabdi|Intercity|Vande)/i.test(b), b.slice(0, 600));
    check('header: 5 going', /(5 (travellers|going)|for 5\b)/.test(b), b.slice(0, 200));
    check('the train is not paid for yet', /To book, nobody yet(?!\s*\n+\s*₹)/.test(b.split(/Getting back\s*\n/)[1] ?? ''), b.slice(0, 700));
  });
  await step('ai-stay-filters', p, async () => {
    await openTab(p, 'Chat');
    const ai = p.getByPlaceholder('Ask, or tell it what to change');
    if (!(await ai.count())) await tapLowest(p, 'Trip AI');
    const had = await p.getByRole('button', { name: 'See stays' }).count();
    await p.getByPlaceholder('Ask, or tell it what to change').fill('Show me stays under 4000 a night with breakfast');
    await p.getByRole('button', { name: 'Send' }).click();
    const r = await waitForAI(p, 'stay-filters', () => p.waitForFunction((n) => [...document.querySelectorAll('[role="button"]')].filter((b) => b.innerText.trim() === 'See stays').length > n, had, { timeout: 150000 }));
    check('stay filters set from chat', r.what === 'done', r.what);
    await scrollMainToBottom(p);
    await shot(p, 'chat-stay-filters');
    await p.getByRole('button', { name: 'See stays' }).last().click();
    await p.getByText(/Stays in /).first().waitFor({ timeout: 20000 });
    await sleep(4000);
    const t = await text(p);
    await shot(p, 'stays-filtered-from-chat');
    check('stays: price cap chip from chat', /Under ₹4,000\/night/.test(t), t.slice(0, 600));
    check('stays: says filters came from Trip AI', /Filters set from what you asked Trip AI/.test(t));
    const sel = await p.evaluate(() => [...document.querySelectorAll('[role="button"],[role="checkbox"]')].filter((b) => /^Breakfast$/.test(b.innerText.trim())).map((b) => b.getAttribute('aria-selected') ?? b.getAttribute('aria-checked') ?? b.getAttribute('aria-pressed')));
    note(`breakfast chip state: ${JSON.stringify(sel)}`);
    await p.goBack();
    await sleep(1500);
  });
  await step('ai-new-place', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/chat`, null);
    await sleep(2500);
    const ai = p.getByPlaceholder('Ask, or tell it what to change');
    if (!(await ai.count())) await tapLowest(p, 'Trip AI');
    await p.getByPlaceholder('Ask, or tell it what to change').fill('Actually, let\'s go to Gokarna instead of Coorg');
    await p.getByRole('button', { name: 'Send' }).click();
    const t0 = Date.now();
    const r = await waitForAI(p, 'new-place', () => p.getByText(/Making a new plan for/).first().waitFor({ timeout: 150000 }));
    check('a new place starts a new plan', r.what === 'done', r.what);
    await shot(p, 'chat-replanning');
    await p.getByText(/New plan for Gokarna/).first().waitFor({ timeout: 170000 });
    note(`new place planned in ${Math.round((Date.now() - t0) / 1000)}s`);
    await sleep(2000);
    await scrollMainToBottom(p);
    await shot(p, 'chat-new-place');
    const t = await text(p);
    check('card: place changed to Gokarna', /Place: .*Coorg.* → .*Gokarna/.test(t), t.slice(-700));
    check('card: says what was booked for the old place', /Booked for (Madikeri|Coorg): .*Cancel what you don't need/.test(t), t.slice(-700));
    await openTab(p, 'Bookings');
    await sleep(2500);
    const nb = await text(p);
    await scrollShots(p, 'bookings-new-place', 2);
    check('Book: the new place starts unbooked', /\d to book/.test(nb) && !/\d of \d booked/.test(nb), nb.slice(0, 300));
    check('Book: the old bookings are kept apart, to cancel', /Booked for (Madikeri|Coorg)\s/.test(nb) && /The plan changed after these were booked/.test(nb), nb.slice(-900));
    await openTab(p, 'Overview');
    await sleep(2500);
    const o = await text(p);
    await shot(p, 'overview-gokarna');
    check('overview shows Gokarna', /Gokarna/.test(o), o.slice(0, 300));
    check('people kept at 5 after the new plan', /(5 (travellers|going)|for 5\b)/.test(o), o.slice(0, 200));
    // Undo puts the Coorg trip back, so the rest of the run uses it.
    await openTab(p, 'Chat');
    await p.getByRole('button', { name: 'Undo' }).last().click();
    const tu = Date.now();
    await p.getByText('Change undone').last().waitFor({ timeout: 45000 }).catch(() => {});
    note(`undo of the new place took ${Date.now() - tu} ms`);
    await openTab(p, 'Overview');
    const back = await p.getByText(/Coorg|Madikeri/).locator('visible=true').first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    check('Undo brings back Coorg', back, (await text(p)).slice(0, 200));
    await openTab(p, 'Bookings');
    await sleep(2500);
    const ub = await text(p);
    check('Undo brings its bookings back too', !/Booked for /.test(ub) && /\d of \d booked|All booked/.test(ub), ub.slice(0, 500));
  });
  await step('map-and-weather', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}`, null);
    await sleep(2500);
    const weather = await p.getByText('Weather', { exact: true }).waitFor({ timeout: 25000 }).then(() => true).catch(() => false);
    check('overview shows the weather for the trip dates', weather);
    if (weather) {
      const wt = (await text(p)).split(/\nWeather\n/)[1]?.slice(0, 90) ?? '';
      check("the weather is for the trip's own days", /Fri 12[\s\S]*Sat 13[\s\S]*Sun 14/.test(wt), wt.replace(/\n/g, ' / '));
    }
    const map = await p.getByLabel("Map of the trip's places").first().waitFor({ timeout: 60000 }).then(() => true).catch(() => false);
    check('overview shows a map of the places', map);
    if (map) {
      await p.getByLabel("Map of the trip's places").first().scrollIntoViewIfNeeded();
      await sleep(5000); // tiles
      const pins = await p.locator('.maplibregl-marker').count();
      note(`map pins: ${pins}`);
      check('the map has pins for the places', pins >= 2, `${pins}`);
    }
    await scrollShots(p, 'overview-map-weather', 4);
  });
  await step('map-tab', p, async () => {
    await openTab(p, 'Map');
    await sleep(2000);
    check('Map tab has a day picker', (await p.getByRole('button', { name: 'All days' }).count()) > 0);
    const all = p.getByRole('button', { name: /, day \d+(, show on map)?$/ });
    await p.getByRole('button', { name: /, day \d+, show on map$/ }).first().waitFor({ timeout: 30000 }).catch(() => {});
    const n = await all.count();
    check('Map tab lists the places as cards', n >= 3, `${n}`);
    await sleep(6000);
    const pins = await p.locator('.tc-pin').count();
    check('Map tab shows the pins', pins >= 2, `${pins}`);
    const size = await p.locator('.maplibregl-canvas').last().boundingBox();
    check('the map fills the screen under the header', !!size && size.width >= 380 && size.height > 480, JSON.stringify(size));
    await shot(p, 'map-tab');
    const onMap = p.getByRole('button', { name: /, show on map$/ });
    if (await onMap.count()) {
      await onMap.last().click();
      await sleep(2500);
      check('picking a card marks its pin and names it', (await p.locator('.tc-pin[data-on="1"]').count()) === 1, await p.locator('.tc-pin[data-on="1"]').count());
      await shot(p, 'map-tab-picked');
    }
    await p.getByRole('button', { name: '3D map' }).click();
    await sleep(6000);
    await shot(p, 'map-tab-3d');
    await p.getByRole('button', { name: 'Flat map' }).click();
    await sleep(1500);
    await p.getByRole('button', { name: /^Day 2, / }).locator('visible=true').first().click().catch(() => {});
    await sleep(2500);
    const labels = await all.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || ''));
    check('picking a day shows only its stops', labels.length > 0 && labels.every((l) => /, day 2\b/.test(l)), labels.join(' | ').slice(0, 300));
    await shot(p, 'map-tab-day2');
    note(`road legs from the server: ${lastGeo?.roads?.length ?? 0}, points ${lastGeo?.points?.length ?? 0}`);
    check('the stops are joined by real roads', (lastGeo?.roads?.length ?? 0) > 0, JSON.stringify((lastGeo?.roads ?? []).slice(0, 2)).slice(0, 200));
  });
  await step('packing', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}`, null);
    await sleep(2500);
    await p.getByRole('button', { name: /^Packing:/ }).first().click();
    await sleep(2000);
    await p.getByRole('button', { name: /Make my list|Make a list with AI|Suggest more with AI/ }).click();
    const got = await p.getByRole('checkbox').first().waitFor({ timeout: 90000 }).then(() => true).catch(() => false);
    check('AI makes a packing list', got);
    const n = await p.getByRole('checkbox').count();
    note(`packing items: ${n}`);
    check('packing list has 10+ things', n >= 10, `${n}`);
    await sleep(2500); // let the new list settle before ticking
    await p.getByRole('checkbox').first().click();
    await p.getByText(/\b1 of \d+\b/).first().waitFor({ timeout: 8000 }).catch(() => {});
    check('ticking an item counts it', /\b1 of \d+\b/.test(await text(p)), (await text(p)).slice(0, 200));
    await p.getByPlaceholder('e.g. Trek shoes').fill('QA umbrella');
    await p.getByRole('button', { name: 'Add to list' }).click();
    await p.getByText('QA umbrella').waitFor({ timeout: 10000 }).catch(() => {});
    check('adding your own item works', /QA umbrella/.test(await text(p)));
    await scrollShots(p, 'packing', 3);
  });
  await step('calendar', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}`, null);
    await sleep(2500);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }).catch(() => null), p.getByRole('button', { name: /^Calendar:/ }).first().click()]);
    if (dl) {
      const path = await dl.path();
      const ics = path ? (await import('node:fs')).readFileSync(path, 'utf8') : '';
      const events = (ics.match(/BEGIN:VEVENT/g) || []).length;
      note(`calendar file ${dl.suggestedFilename()}: ${events} events`);
      check('calendar file has the trip and its plan', /BEGIN:VCALENDAR/.test(ics) && events >= 4, `${events}`);
    } else check('Add to calendar downloads a file', false);
  });
  await step('poll-create', p, async () => {
    await openTab(p, 'Chat');
    await sleep(1500);
    if (await p.getByPlaceholder('Ask, or tell it what to change').count()) await tapLowest(p, 'Trip AI');
    await p.getByRole('switch', { name: 'Poll' }).click();
    await p.getByPlaceholder('Which stay should we book?').fill('Which day for the waterfall?');
    await p.getByPlaceholder('Choice 1').fill('Saturday');
    await p.getByPlaceholder('Choice 2').fill('Sunday');
    await shot(p, 'poll-new');
    await p.getByRole('button', { name: 'Post poll' }).click();
    await p.getByText('Which day for the waterfall?').last().waitFor({ timeout: 10000 });
    await p.getByRole('button', { name: /^Saturday/ }).last().click();
    await sleep(250);
    check('own vote shows on the poll at once', /1 vote/.test(await text(p)), (await text(p)).slice(-300));
    await sleep(2500);
    check('and stays after the server answers', /1 vote/.test(await text(p)));
    await scrollMainToBottom(p);
    await shot(p, 'poll-voted');
  });
  await step('private-ai', p, async () => {
    await openTab(p, 'Chat');
    await sleep(1500);
    if (!(await p.getByPlaceholder('Ask, or tell it what to change').count())) await tapLowest(p, 'Trip AI');
    await tapLowest(p, 'Only me');
    check('private mode says only you see it', /Only you see the answer/.test(await text(p)));
    const had = await answers(p);
    await p.getByPlaceholder('Ask, or tell it what to change').fill('Private: is 2000 rupees enough for my own shopping there?');
    await p.getByRole('button', { name: 'Send' }).click();
    const r = await waitForAI(p, 'private', () => p.waitForFunction((n) => document.body.innerText.split('Wrong?').length - 1 > n, had, { timeout: 150000 }));
    check('private question gets an answer', r.what === 'done', r.what);
    await sleep(1500);
    await scrollMainToBottom(p);
    await shot(p, 'chat-private-answer');
    check('private answer is marked only you', /only you/.test(await text(p)));
    const own = (await text(p)).split('my own shopping there?').pop() ?? '';
    check('it answers for the trip as it is now, not the plan that was undone', !/Gokarna/.test(own), own.slice(0, 500));
    await tapLowest(p, 'Only me');
  });
  await step('ask-bar', p, async () => {
    // Every trip tab has an ask bar; sending opens the chat and Trip AI answers there.
    await openTrip(p, `${BASE}/trip/${tripId}/bookings`, null);
    await sleep(2500);
    const bar = p.getByLabel('Ask Trip AI or change the plan');
    check('Book tab has the ask bar', (await bar.count()) > 0);
    const had = await answers(p).catch(() => 0);
    await bar.fill('What time should we leave home on day 1?');
    await shot(p, 'ask-bar-typed');
    await bar.press('Enter');
    await p.waitForURL(/\/chat/, { timeout: 15000 });
    check('the chat has no second ask bar', (await p.getByLabel('Ask Trip AI or change the plan').count()) === 0);
    const asked = await p.getByText('What time should we leave home on day 1?').first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    check('the question is sent to Trip AI', asked);
    const r = await waitForAI(p, 'ask-bar', () => p.waitForFunction((n) => document.body.innerText.split('Wrong?').length - 1 > n, had, { timeout: 150000 }));
    check('Trip AI answers a question from the ask bar', r.what === 'done', r.what);
    await scrollMainToBottom(p);
    await shot(p, 'ask-bar-answer');
  });

}

let B = null;
let shareLink = null;
if (tripId && want('friend')) {
  await step('invite', p, async () => {
    await openTrip(p, `${BASE}/trip/${tripId}/invite`, null);
    await sleep(2000);
    await shot(p, 'invite');
    const [popup] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.getByRole('button', { name: /^(Send it|Share) on WhatsApp$/ }).first().click()]);
    if (popup) {
      const u = decodeURIComponent(popup.url());
      shareLink = /https?:\/\/\S+\/to\/[\w-]+\.html\?j=[\w-]+/.exec(u)?.[0] ?? null;
      check('WhatsApp share has the invite link for this place', !!shareLink && /\/to\/coorg\.html/.test(shareLink), u.slice(0, 300));
      if (shareLink) {
        // What WhatsApp reads for its preview card.
        const html = await p.request.get(shareLink).then((r) => r.text(), () => '');
        check('its preview card names the place', /og:title" content="Come to Coorg with us"/.test(html), html.slice(0, 200));
        const img = /og:image" content="([^"]+)"/.exec(html)?.[1];
        const res = img ? await p.request.get(img.replace(/^https:\/\/[^/]+/, BASE)).catch(() => null) : null;
        check('its preview picture is there and small enough for WhatsApp', !!res && res.ok() && (await res.body()).length < 300000, `${img} ${res ? res.status() : 'no answer'}`);
      }
      await popup.close();
    }
  });
  const token = tokens[tripId];
  if (token) B = await newUser(webkit, 'iPhone 13', 'B');
  else check('invite token seen', false);
  if (B) {
    const b = B.page;
    await step('friend-joins-on-iphone', b, async () => {
      await b.goto(shareLink ?? `${BASE}/join/${token}`);
      await b.waitForURL(/\/join\//, { timeout: 20000 }).catch(() => {});
      check('the link opens the invite', /\/join\//.test(b.url()), b.url());
      await b.locator('[data-world="up"]').first().waitFor({ timeout: 30000 }).catch(() => note('B: the picture was not up after 30 s'));
      // Watch it for a few seconds: a wiped canvas would be empty for a moment.
      const least = await b.evaluate(async () => {
        const c = [...document.querySelectorAll('[data-world] canvas')].find((x) => x.clientWidth);
        if (!c) return 'no canvas';
        const g = c.getContext('webgl2');
        const px = new Uint8Array(4);
        let min = 99;
        for (let k = 0; k < 40; k++) {
          await new Promise((r) => setTimeout(r, 90));
          let lit = 0;
          for (let i = 0; i < 25; i++) {
            g.readPixels(Math.floor(((i % 5) + 0.5) * (c.width / 5)), Math.floor((Math.floor(i / 5) + 0.5) * (c.height / 5)), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
            if (px[0] + px[1] + px[2] > 12) lit++;
          }
          min = Math.min(min, lit);
        }
        return min;
      }).catch((e) => String(e));
      check('the invite picture never goes empty', typeof least === 'number' && least >= 15, `at least ${least} of 25 points lit`);
      await shot(b, 'B-join');
      const jt = await text(b);
      check('the invite says who asked, where and when', /invited you/.test(jt) && /Coorg|Madikeri/.test(jt) && /Feb/.test(jt), jt.slice(0, 300));
      check('nothing covers the invite', !/Got it, let's plan/.test(jt));
      await btn(b, "I'm in").click();
      check('I’m in without a name points to the name box', await b.getByText('Type your name first').waitFor({ timeout: 4000 }).then(() => true, () => false));
      await shot(b, 'B-join-needs-name');
      // The picture is still there after the page has moved (an emptied canvas photographs as black).
      const dark = await b.evaluate(async () => {
        const c = [...document.querySelectorAll('[data-world] canvas')].find((x) => x.clientWidth);
        const g = c.getContext('webgl2');
        const px = new Uint8Array(4 * 25);
        let lit = 0;
        for (let i = 0; i < 25; i++) {
          g.readPixels(Math.floor(((i % 5) + 0.5) * (c.width / 5)), Math.floor((Math.floor(i / 5) + 0.5) * (c.height / 5)), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px, i * 4);
          if (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2] > 12) lit++;
        }
        return lit;
      }).catch((e) => String(e));
      check('the picture stays on an iPhone after a tap', typeof dark === 'number' && dark >= 15, `${dark} of 25 points lit`);
      const n = b.getByPlaceholder('Your name, so they know it’s you');
      if (await n.count()) await n.fill('QA Ben');
      await joinTrip(b);
      await b.waitForURL(/\/trip\/[0-9a-f-]{36}/, { timeout: 30000 });
      await acceptConsent(b).catch(() => note('B: no consent slip'));
      await sleep(3000);
      await images(b, 'B-overview');
      await scrollShots(b, 'B-overview', 3);
      // Bookings the host made read from the friend's point of view.
      await openTab(b, 'Bookings');
      await sleep(2500);
      await shot(b, 'B-bookings');
      const bt = await text(b);
      check('friend sees who booked, by name', /Booked by QA Asha/.test(bt) && !/from your ticket|added by you|Booked by you/.test(bt), bt.slice(0, 400));
    });
    await step('who-is-here', p, async () => {
      // The host opens the plan while the friend has the trip open: the header says so.
      await openTrip(p, `${BASE}/trip/${tripId}`, null);
      const here = await p.getByText(/QA here now|Ben here now|1 people here now|here now/).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      check('host sees the friend is here now', here, (await text(p)).slice(0, 200));
      check('a green dot marks who is here', (await p.getByLabel(/is here now$/).count()) > 0);
      await shot(p, 'A-here-now');
    });
    await step('live-chat', b, async () => {
      // The host keeps the chat open; the friend's message should appear without a reload.
      await openTrip(p, `${BASE}/trip/${tripId}/chat`, 'host chat');
      await openTab(b, 'Chat');
      await b.getByText(/Anything we should carry/).first().waitFor({ timeout: 15000 }).catch(() => {});
      await sleep(800);
      await shot(b, 'B-chat');
      check('friend sees the chat history', /Anything we should carry/.test(await text(b)));
      check('friend does not see a private AI question', !/Private: is 2000 rupees/.test(await text(b)));
      await b.getByPlaceholder('Message, or start with @trip').fill('Count me in! I can drive back if needed.');
      await b.getByRole('button', { name: 'Send' }).click();
      await sleep(1500);
      await shot(b, 'B-chat-sent');
      const t0 = Date.now();
      const seen = await p.getByText('Count me in! I can drive back if needed.').waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      check('host sees the friend’s message live (no reload)', seen, `${Date.now() - t0} ms`);
      await scrollMainToBottom(p);
      await shot(p, 'A-sees-B-live');
    });
    await step('chat-button-count', p, async () => {
      // Away from the chat, a new message from the friend shows on the Chat button.
      await openTrip(p, `${BASE}/trip/${tripId}/timeline`, null);
      await sleep(2500);
      await b.getByPlaceholder('Message, or start with @trip').fill('See you at the bus stand');
      await b.getByRole('button', { name: 'Send' }).click();
      const got = await p.getByRole('button', { name: /^Chat, \d+ new$/ }).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      check('Chat button counts new messages', got);
      await shot(p, 'A-chat-count');
      await openTab(p, 'Chat');
      await sleep(1500);
      await openTrip(p, `${BASE}/trip/${tripId}/timeline`, null);
      await sleep(2500);
      check('the count clears after reading the chat', (await p.getByRole('button', { name: /^Chat, \d+ new$/ }).count()) === 0);
      await openTrip(p, `${BASE}/trip/${tripId}/chat`, null);
      await sleep(2000);
    });
    await step('friend-votes', b, async () => {
      await scrollMainToBottom(b);
      const opt = b.getByRole('button', { name: /^Sunday/ }).last();
      const has = await opt.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
      check('friend sees the poll', has);
      if (has) {
        await opt.click();
        const t0 = Date.now();
        const live = await p.getByText('2 votes').first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
        check('host sees the friend’s vote live', live, `${Date.now() - t0} ms`);
        await scrollMainToBottom(p);
        await shot(p, 'A-sees-poll-votes');
      }
    });
    await step('friend-adds-expense', b, async () => {
      await b.goto(`${BASE}/trip/${tripId}/add-expense`);
      await sleep(2500);
      await b.getByPlaceholder('0').first().fill('600');
      await b.getByPlaceholder('What was it for? Lunch, jeep, tickets…').fill('Snacks for the bus');
      await shot(b, 'B-add-expense');
      await btn(b, 'Save expense').click();
      await sleep(2500);
      await shot(b, 'B-expenses');
      await openTrip(p, `${BASE}/trip/${tripId}/expenses`, null);
      await sleep(3000);
      await shot(p, 'A-expenses-after-B');
      check('host sees friend’s expense', /Snacks for the bus/.test(await text(p)));
    });
    await step('settle-two-people', p, async () => {
      await btn(p, 'Settle up').click();
      await sleep(2500);
      await shot(p, 'settle-2');
      const r = btn(p, 'Remind everyone on WhatsApp');
      if (await r.count()) {
        const [popup] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), r.click()]);
        const u = popup ? decodeURIComponent(popup.url()) : '';
        check('reminder opens WhatsApp with the amounts', /wa\.me|whatsapp/.test(u) && /₹/.test(u), u.slice(0, 300));
        check('reminder uses real names, not "You"', !/\bYou →|→ You\b/.test(u), u.slice(0, 300));
        if (popup) await popup.close();
      } else check('settle shows a reminder button when someone owes', false);
      const mark = p.getByRole('button', { name: 'Mark paid' }).first();
      if (await mark.count()) {
        await mark.click();
        await sleep(1500);
        await shot(p, 'settle-marked');
      } else note('nothing to mark paid');
    });
    await step('travel-and-story', p, async () => {
      await openTrip(p, `${BASE}/trip/${tripId}/travel`, null);
      await sleep(3000);
      await scrollShots(p, 'travel-mode', 2);
      await openTrip(p, `${BASE}/trip/${tripId}/story`, null);
      await sleep(3000);
      await images(p, 'story');
      await scrollShots(p, 'story', 2);
      const [popup] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), btn(p, 'Send the story as text').click()]);
      const u = popup ? decodeURIComponent(popup.url()) : '';
      check('story share opens WhatsApp with the trip', /wa\.me|whatsapp/.test(u) && /of us/.test(u), u.slice(0, 300));
      if (popup) await popup.close();
    });
    await step('friend-leaves', b, async () => {
      await b.goto(`${BASE}/trip/${tripId}`);
      await sleep(3500);
      await btn(b, 'Leave this trip').scrollIntoViewIfNeeded();
      await btn(b, 'Leave this trip').click();
      await sleep(700);
      await shot(b, 'B-leave-confirm');
      check('leaving asks first', /Leave this trip\?/.test(await text(b)));
      await btn(b, 'Leave trip').click();
      await b.waitForURL(/\/trips/, { timeout: 15000 });
      await sleep(2500);
      await shot(b, 'B-trips-after-leaving');
      await openTrip(p, `${BASE}/trip/${tripId}/expenses`, null);
      await sleep(3500);
      await shot(p, 'A-expenses-after-B-left');
      const t = await text(p);
      check('host still sees the friend’s expense with their name', /QA Ben \(left\)/.test(t) || /Snacks for the bus/.test(t), t.slice(0, 400));
      check('a friend who left keeps their name', /\(left\)/.test(t), t.slice(0, 400));
    });
    await step('friend-rejoins-and-is-removed', b, async () => {
      await b.goto(`${BASE}/join/${token}`);
      await sleep(3000);
      await joinTrip(b);
      await b.waitForURL(/\/trip\/[0-9a-f-]{36}/, { timeout: 30000 });
      await sleep(2500);
      await openTrip(p, `${BASE}/trip/${tripId}/invite`, null);
      await sleep(3000);
      await p.getByText('QA Ben').first().click();
      await sleep(800);
      await btn(p, 'Remove from trip').click();
      await sleep(600);
      await shot(p, 'remove-confirm');
      check('removing someone asks first', /Remove QA Ben\?/.test(await text(p)));
      await btn(p, 'Yes, remove').click();
      await sleep(2500);
      await shot(p, 'invite-after-remove');
      const people = await p.evaluate(() => document.body.innerText);
      check('removed friend is gone from the list', !/QA Ben\s*\n?\s*(Member|Co-planner|Viewer)/.test(people), people.slice(0, 400));
      await b.reload();
      await sleep(4000);
      await shot(b, 'B-after-removed');
      check('removed friend can no longer open the trip', /Can.t open this trip/.test(await text(b)), (await text(b)).slice(0, 200));
    });
  }
}

// How far some days off and some money go.
if (want('leaves')) {
  await step('leave-planner', p, async () => {
    await p.goto(BASE);
    await homeUp(p);
    const open = p.getByRole('button', { name: 'Pick your leaves and budget' });
    await open.waitFor({ timeout: 20000 });
    await open.scrollIntoViewIfNeeded();
    await sleep(1500);
    await shot(p, 'home-how-far');
    const cal = await p.evaluate(() => [...document.querySelectorAll('button[aria-label*="days if you take"], button[aria-label*="no leave needed"]')].map((b) => b.getAttribute('aria-label')));
    note(`holiday breaks on Home: ${cal.join(' | ')}`);
    check('Home shows the holiday breaks ahead', cal.length >= 4, cal.join(' | '));
    await open.click();
    await p.waitForURL(/\/leaves/, { timeout: 10000 });
    await sleep(1800);
    await shot(p, 'leaves-1');
    const count = async () => Number(/(\d+) places? within reach/.exec(await text(p))?.[1] ?? 0);
    const one = await count();
    check('one leave and ₹8,000 reach some places', one >= 5, String(one));
    await p.getByRole('button', { name: 'More leaves' }).click();
    await p.getByRole('button', { name: 'More leaves' }).click();
    await sleep(1200);
    await shot(p, 'leaves-3-days-off');
    const three = await count();
    check('three leaves reach at least as many', three >= one, `${one} then ${three}`);
    const on = await p.evaluate(() => [...document.querySelectorAll('[role="radio"][aria-checked="true"]')].map((x) => x.getAttribute('aria-label')).join(' | '));
    note(`three leaves open on: ${on}`);
    const slider = p.getByRole('slider');
    await slider.focus();
    for (let i = 0; i < 8; i++) await p.keyboard.press('ArrowRight');
    await sleep(1200);
    const rich = await count();
    check('more money reaches more', rich > three, `${three} then ${rich}`);
    await shot(p, 'leaves-more-money');
    // Tap a lit lamp: the card below follows.
    const before = await p.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.trim()).find((t) => /^Plan /.test(t)));
    const box = await p.getByRole('img', { name: /places within/ }).boundingBox();
    let after = before;
    for (const [x, y] of [[0.3, 0.55], [0.5, 0.8], [0.7, 0.6], [0.35, 0.3]]) {
      await p.mouse.click(box.x + box.width * x, box.y + box.height * y);
      await sleep(500);
      after = await p.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.trim()).find((t) => /^Plan /.test(t)));
      if (after !== before) break;
    }
    check('tapping a lamp opens that place', after !== before, `${before} then ${after}`);
    await scrollShots(p, 'leaves-down', 4);
    const go = p.getByRole('button', { name: /^Plan (?!a trip)/ }).first();
    const label = (await go.innerText()).trim();
    await go.click();
    await p.waitForURL(/\/plan\?/, { timeout: 10000 });
    await sleep(2000);
    await shot(p, 'leaves-to-plan');
    const url = new URL(p.url());
    const form = await text(p);
    check('the plan form knows the place, the days and the money', !!url.searchParams.get('destination') && !!url.searchParams.get('start') && form.includes(url.searchParams.get('destination')), `${label}: ${url.search} ${form.slice(0, 200)}`);
  });
  await step('holiday-card-to-planner', p, async () => {
    await p.goto(BASE);
    await homeUp(p);
    const card = p.getByRole('button', { name: /^Republic Day/ }).first();
    if (!(await card.count())) return note('no Republic Day card today');
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await p.waitForURL(/\/leaves\?/, { timeout: 10000 });
    await sleep(1500);
    await shot(p, 'leaves-from-holiday');
    const on = await p.evaluate(() => [...document.querySelectorAll('[role="radio"][aria-checked="true"]')].map((x) => x.getAttribute('aria-label')).join(' | '));
    check('a holiday card opens the planner on those days', /Republic Day/.test(on), on);
  });
}

// The group trip that happens: ask by a deadline, answer in private, see whether it fits, make it fit; and a trip that
// starts with the people, before there is a place.
if (want('together')) {
  const rest = {};
  const spy = (page, key) => page.on('request', (r) => {
    const h = r.headers();
    if (/\/rest\/v1\//.test(r.url()) && h.authorization && h.apikey) rest[key] = { base: r.url().split('/rest/v1/')[0], headers: { apikey: h.apikey, authorization: h.authorization, 'content-type': 'application/json' } };
  });
  /** Reads a table as that person, through the same door the app uses. */
  const read = async (key, page, q) => (await page.context().request.get(`${rest[key].base}/rest/v1/${q}`, { headers: rest[key].headers })).json();
  const fitOf = async (key, page, id) => (await page.context().request.post(`${rest[key].base}/functions/v1/fit`, { headers: rest[key].headers, data: { action: 'status', trip_id: id } })).json();
  spy(p, 'A');
  const E = await newUser(webkit, 'iPhone 13', 'E');
  const F = await newUser(chromium, 'Pixel 5', 'F');
  const [e, f] = [E.page, F.page];
  spy(e, 'E');
  spy(f, 'F');
  let gid = null;

  if (tripId) {
    let link = null;
    await step('ask-the-group', p, async () => {
      await openTrip(p, `${BASE}/trip/${tripId}`, null);
      await p.getByRole('button', { name: 'Ask the group', exact: true }).waitFor({ timeout: 20000 });
      check('the card about who’s in is there as soon as the trip opens', true);
      await shot(p, 'together-is-everyone-in');
      await p.getByRole('button', { name: 'Ask the group', exact: true }).click();
      await p.getByRole('button', { name: 'Send it on WhatsApp' }).waitFor({ timeout: 15000 });
      await sleep(1200);
      check('ask: four going starts at three yeses', (await p.getByLabel('3 have to say yes').count()) > 0);
      await p.getByRole('button', { name: 'More have to say yes' }).click();
      check('ask: plus makes it four', (await p.getByLabel('4 have to say yes').count()) > 0);
      await p.getByRole('button', { name: 'Fewer have to say yes' }).click();
      await p.getByRole('radio', { name: 'Tomorrow' }).click();
      await shot(p, 'together-terms');
      const [popup] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.getByRole('button', { name: 'Send it on WhatsApp' }).click()]);
      const u = popup ? decodeURIComponent(popup.url()) : '';
      link = /https?:\/\/\S+\/to\/[\w-]+\.html\?j=[\w-]+/.exec(u)?.[0] ?? null;
      check('ask: the message has place, cost, how many and by when', /Coorg/.test(u) && /about ₹[\d,]+ each/.test(u) && /It’s on if 3 of us say yes by \w{3} \d+ \w{3}, 9 PM/.test(u) && !!link, u.slice(0, 400));
      if (popup) await popup.close();
      await sleep(2000);
      const go = await read('A', p, `trip_go?trip_id=eq.${tripId}&select=need,by,state`);
      check('ask: the terms are saved', go[0]?.need === 3 && go[0]?.state === 'asking', JSON.stringify(go));
      await shot(p, 'together-asked');
      await openTrip(p, `${BASE}/trip/${tripId}`, null);
      await p.getByText('1 of 3 said yes').first().waitFor({ timeout: 15000 });
      await shot(p, 'together-slip-1-of-3');
    });
    await step('private-answers', p, async () => {
      await p.getByRole('button', { name: 'Answer in private' }).click();
      const seen = await answerPrivately(p, { dates: true, budget: 9000, wont: ['Treks'], tastes: true }, 'answers-A');
      check('answers: dates, money, what you won’t do, tastes, sealed', seen.length === 5, seen.join(' | '));
      await sleep(2500);
      await shot(p, 'together-slip-answered');
      const t = await text(p);
      check('one answer says nothing yet about whether it fits', !/Fits everyone|Costs too much/.test(t), t.slice(0, 500));
    });
    await step('friends-say-yes', e, async () => {
      const go = link ?? `${BASE}/join/${tokens[tripId]}`;
      await e.goto(go);
      await e.waitForURL(/\/join\//, { timeout: 20000 }).catch(() => {});
      await e.getByText('It’s on if 3 say yes').waitFor({ timeout: 25000 });
      await sleep(1500);
      await shot(e, 'E-invite-with-deadline');
      check('invite: how many so far and until when', /1 so far, until \w{3} \d+ \w{3}, 9 PM/.test(await text(e)), (await text(e)).slice(0, 400));
      await e.getByLabel('Your name').fill('Esha QA');
      // A tight budget and no overnight buses: the plan for four by sleeper bus shouldn't fit any more.
      await joinTrip(e, { dates: true, budget: 4500, wont: ['Overnight buses'], note: 'Bad knee, so no long walks' }, 'E-answers');
      await acceptConsent(e).catch(() => {});
      await sleep(2500);
      await shot(e, 'E-plan-after-joining');
      const two = await text(e);
      check('two answers out of four say nothing yet, or each would know the other’s', !/Costs too much|Fits everyone|won’t do/.test(two), two.slice(0, 600));
      await f.goto(go);
      await f.getByText('Your yes makes it happen').waitFor({ timeout: 25000 });
      await shot(f, 'F-last-yes');
      await f.getByLabel('Your name').fill('Farid QA');
      await joinTrip(f, { dates: true, budget: null });
      await acceptConsent(f).catch(() => {});
      const live = await p.getByText('3 of you are going').first().waitFor({ timeout: 25000 }).then(() => true).catch(() => false);
      check('it’s on: the planner sees it without reloading', live, (await text(p)).slice(0, 400));
      await p.getByText('Costs too much for at least one of you').first().waitFor({ timeout: 70000 }).catch(() => {});
      await shot(p, 'together-its-on');
      const t = await text(p);
      check('it says it costs too much for at least one', /Costs too much for at least one of you/.test(t), t.slice(0, 700));
      check('it says somebody won’t do the overnight bus', /At least one of you won’t do/.test(t), t.slice(0, 700));
      check('no number or name with it', !/4,500|Bad knee/.test(t) && !/Esha[^\n]*(won’t|budget|can’t)/.test(t), t.slice(0, 700));
      const chat = await read('A', p, `messages?trip_id=eq.${tripId}&kind=eq.system&select=body&order=created_at`);
      const lines = chat.map((m) => m.body).join(' | ');
      check('chat: asked, yeses, and it’s on, in order', /asked who's in.*Esha said yes.*Farid said yes.*It's on! 3 people said yes/.test(lines), lines.slice(-500));
      check('chat never carries a private answer', !/4,?500|knee|overnight/i.test(lines), lines.slice(-500));
    });
    await step('answers-stay-private', p, async () => {
      for (const [k, page, name] of [['A', p, 'planner'], ['E', e, 'friend'], ['F', f, 'other friend']]) {
        const rows = await read(k, page, `trip_answers?trip_id=eq.${tripId}&select=*`);
        check(`private: the ${name} can only read their own answers`, Array.isArray(rows) && rows.length === 1, JSON.stringify(rows).slice(0, 300));
        const fit = await fitOf(k, page, tripId);
        check(`private: what the server tells the ${name} has no numbers or names`, fit.ready === true && fit.budget === 'over' && !/4500|9000|knee|Esha/.test(JSON.stringify(fit)), JSON.stringify(fit));
      }
      const w = await p.context().request.patch(`${rest.A.base}/rest/v1/trip_answers?trip_id=eq.${tripId}`, { headers: rest.A.headers, data: { max_budget: 1 } });
      check('private: nobody can write someone’s answers', w.status() >= 400, String(w.status()));
      const x = await p.context().request.get(`${rest.A.base}/rest/v1/trip_answers?select=*`, { headers: { apikey: rest.A.headers.apikey } });
      check('private: without signing in there is nothing to read', x.status() >= 400 || (await x.json()).length === 0, String(x.status()));
    });
    await step('make-it-fit', p, async () => {
      await p.getByRole('button', { name: 'Make it fit everyone' }).click();
      await p.getByText('Reading what everyone answered').waitFor({ timeout: 10000 }).catch(() => {});
      await shot(p, 'together-making-it-fit');
      const t0 = Date.now();
      await p.waitForURL(/\/trip\/[0-9a-f-]{36}\?fresh=1/, { timeout: 170000 });
      note(`made it fit in ${Math.round((Date.now() - t0) / 1000)}s`);
      await sleep(5000);
      await shot(p, 'together-fits-now');
      const [trip] = await read('A', p, `trips?id=eq.${tripId}&select=plan,destination,budget_per_person,request`);
      const pp = trip.plan.per_person;
      const on = (l) => (l ?? []).find((o) => o.best) ?? l?.[0];
      note(`fits: ₹${pp.total} each, there ${on(trip.plan.getting_there)?.title} ${on(trip.plan.getting_there)?.depart}, back ${on(trip.plan.getting_back)?.title} ${on(trip.plan.getting_back)?.depart}, stay ${on(trip.plan.stays)?.name} ₹${on(trip.plan.stays)?.price_per_night}`);
      const fit = await fitOf('A', p, tripId);
      check('made to fit: the budget fits', fit.budget === 'fits', JSON.stringify(fit));
      check('made to fit: no overnight bus', !fit.clash.length, JSON.stringify(fit.clash));
      const words = JSON.stringify({ ...trip.plan, per_person: 0 });
      check('the new plan never says why', !/4,?500|\bbudget (of|limit|is|under|cap)|someone|knee|private/i.test(words), (/.{60}(4,?500|budget (?:of|limit|is|under|cap)|someone|knee|private).{60}/i.exec(words) ?? [''])[0]);
      check('the lowest budget isn’t written on the trip', trip.budget_per_person !== 4500 && !/4500/.test(JSON.stringify(trip.request)), JSON.stringify(trip.request).slice(0, 300));
      const t = await text(p);
      check('the slip says it fits', /Fits everyone’s budget/.test(t), t.slice(0, 600));
      const names = [...(trip.plan.getting_there ?? []), ...(trip.plan.getting_back ?? [])].filter((o) => !o.rail).map((o) => o.title).join(' | ');
      note(`ways: ${names}`);
      check('the plan names kinds of ride, not companies', !/KSRTC|VRL|SRS|IndiGo|Air India|Orange|Akasa|SpiceJet|Airavat/i.test(names), names);
    });
  } else note('together: no planned trip, so only the trip that starts with people');

  await step('ask-friends-first', p, async () => {
    await p.goto(BASE);
    await homeUp(p);
    const b = p.getByRole('button', { name: 'Ask your friends' });
    await b.scrollIntoViewIfNeeded();
    await sleep(800);
    await shot(p, 'home-together');
    await b.click();
    await p.waitForURL(/\/ask$/, { timeout: 10000 });
    await sleep(1500);
    await scrollShots(p, 'ask', 3);
    const name = p.getByPlaceholder('Your name', { exact: true });
    if (await name.count()) await name.fill('QA Asha');
    await p.getByRole('button', { name: 'Make the link' }).click();
    await p.waitForURL(/\/trip\/[0-9a-f-]{36}\/invite/, { timeout: 20000 });
    gid = await tripIdFrom(p);
    await sleep(2000);
    await shot(p, 'gather-invite');
    const t = await text(p);
    check('the message says let’s go somewhere, and the link opens the invite', /Let’s go somewhere together/.test(t) && /\/join\/[\w-]+/.test(t), t.slice(0, 600));
    const [go] = await read('A', p, `trip_go?trip_id=eq.${gid}&select=need,by,state,windows`);
    check('dates on offer are saved with it', go?.windows?.length >= 4 && go.need === 3, JSON.stringify(go).slice(0, 300));
    await openTrip(p, `${BASE}/trip/${gid}`, null);
    await sleep(1500);
    await scrollShots(p, 'gather-alone', 3);
    check('a trip without a place shows only who’s in and the chat', (await p.getByRole('tab').evaluateAll((els) => els.filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.innerText.trim()))).join() === 'Who’s in,Chat');
  });
  if (gid) {
    const token = tokens[gid];
    await step('friends-tick-their-weekends', e, async () => {
      await openTrip(p, `${BASE}/trip/${gid}/answers`, null);
      await answerPrivately(p, { dates: [0, 1, 2], budget: 9000 }, 'gather-A');
      for (const [page, who, name, a] of [[e, 'E', 'Esha QA', { dates: [1, 2], budget: 8000, wont: ['Flying', 'Cold places'] }], [f, 'F', 'Farid QA', { dates: [1, 3], budget: null }]]) {
        await page.goto(`${BASE}/join/${token}`);
        await page.getByRole('button', { name: "I'm in" }).waitFor({ timeout: 30000 });
        await sleep(800);
        if (who === 'E') await shot(page, 'gather-E-invite');
        const n = page.getByLabel('Your name');
        if (await n.count()) await n.fill(name);
        await joinTrip(page, a, who === 'E' ? 'gather-E' : '');
      }
      await openTrip(p, `${BASE}/trip/${gid}`, null);
      await p.getByText('Works for all').first().waitFor({ timeout: 20000 });
      await scrollShots(p, 'gather-ready', 3);
      const t = await text(p);
      check('one weekend works for all three, and it comes first', /Dates on offer\s*\n[\s\S]{0,80}Works for all/.test(t), t.slice(0, 900));
      check('it’s on with three yeses', /3 of you are going/.test(t), t.slice(0, 500));
    });
    await step('three-trips-that-fit', p, async () => {
      await p.getByLabel('What the group is in the mood for').fill('beach and good food');
      await p.getByRole('button', { name: 'Find trips that fit' }).click();
      const t0 = Date.now();
      await p.getByText('Three trips that fit').first().waitFor({ timeout: 90000 });
      note(`three trips found in ${Math.round((Date.now() - t0) / 1000)}s`);
      await sleep(2500);
      await p.getByText('Three trips that fit').first().scrollIntoViewIfNeeded();
      await scrollShots(p, 'gather-ideas', 4);
      const [m] = await read('A', p, `messages?trip_id=eq.${gid}&kind=eq.poll&select=id,payload&order=created_at.desc&limit=1`);
      const picks = m?.payload?.picks ?? [];
      note(`ideas: ${picks.map((x) => `${x.place} ${x.start} ₹${x.cost} ${x.ride} (${x.why})`).join(' | ')}`, 900);
      check('three different places, each under the lowest budget', picks.length === 3 && new Set(picks.map((x) => x.place)).size === 3 && picks.every((x) => x.cost <= 8000), JSON.stringify(picks.map((x) => [x.place, x.cost])));
      check('on the weekend everyone can make, and nobody flies', picks.every((x) => x.free === x.of && !/^Flight/.test(x.ride)), JSON.stringify(picks.map((x) => [x.free, x.of, x.ride])));
      check('the reasons are about the place, not the people', picks.every((x) => x.why.length > 15 && !/budget|afford|₹|someone|fly|cold/i.test(x.why)), picks.map((x) => x.why).join(' | '));
      await openTrip(e, `${BASE}/trip/${gid}`, null);
      await e.getByRole('button', { name: 'Vote for this' }).nth(1).click();
      const got = await p.getByText(/1 vote: Esha|1 vote: QA/).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      check('a friend’s vote shows live', got);
      await shot(e, 'gather-E-voted');
    });
    await step('plan-the-winner', p, async () => {
      await p.getByRole('button', { name: 'Plan this one' }).nth(1).click();
      const t0 = Date.now();
      await p.waitForURL(/\/trip\/[0-9a-f-]{36}\?fresh=1/, { timeout: 170000 });
      note(`the winner planned in ${Math.round((Date.now() - t0) / 1000)}s`);
      await sleep(5000);
      await scrollShots(p, 'gather-planned', 3);
      const [trip] = await read('A', p, `trips?id=eq.${gid}&select=title,destination,start_date,end_date,travellers,plan`);
      note(`planned: ${trip.title}, ${trip.destination}, ${trip.start_date} to ${trip.end_date}, for ${trip.travellers}, ₹${trip.plan?.per_person?.total}`);
      check('the trip has a place, dates, three people and a plan', !!trip.destination && !!trip.start_date && trip.travellers === 3 && trip.plan?.days?.length > 1, JSON.stringify(trip).slice(0, 200));
      const fit = await fitOf('A', p, gid);
      check('it fits what they ticked before there was a plan', fit.dates === 'all' && fit.budget === 'fits', JSON.stringify(fit));
      check('all five tabs are there now', (await p.getByRole('tab', { name: 'Money', exact: true }).locator('visible=true').count()) > 0);
    });
  }
  await E.browser.close();
  await F.browser.close();
}

// Someone who said no to analytics still gets feedback through, then deletes all their data.
if (tripId && want('privacy')) {
  const D = await newUser(chromium, 'Pixel 5', 'D');
  const d = D.page;
  await step('analytics-off-and-feedback', d, async () => {
    await d.goto(BASE, { waitUntil: 'domcontentloaded' });
    const no = d.getByRole('button', { name: 'Use it without recording' });
    await no.waitFor({ timeout: 25000 });
    await shot(d, 'D-welcome');
    await no.click();
    await sleep(800);
    await d.reload();
    await sleep(4000);
    check('welcome does not come back after saying no', !(await d.getByRole('button', { name: "Got it, let's plan" }).isVisible().catch(() => false)));
    await d.goto(`${BASE}/privacy`);
    await sleep(2500);
    const sw = d.getByRole('switch', { name: 'Help improve the app' });
    check('analytics shows as off', (await sw.getAttribute('aria-checked')) === 'false', await sw.getAttribute('aria-checked'));
    await sw.click();
    await sleep(500);
    check('analytics switch turns on', (await sw.getAttribute('aria-checked')) === 'true', await sw.getAttribute('aria-checked'));
    await sw.click();
    await sleep(500);
    check('analytics switch turns off', (await sw.getAttribute('aria-checked')) === 'false', await sw.getAttribute('aria-checked'));
    await d.goto(`${BASE}/you`);
    await sleep(2500);
    check('welcome does not come back after turning analytics off', !(await d.getByRole('button', { name: "Got it, let's plan" }).isVisible().catch(() => false)));
    await shot(d, 'D-analytics-off');
    await d.getByPlaceholder('The bookings screen was confusing because…').fill('QA run 4: feedback with analytics off');
    await btn(d, 'Send feedback').click();
    const ok = await d.getByText('Thanks! We read every note.').waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
    check('feedback sends with analytics off', ok);
  });
  const token = tokens[tripId];
  await step('join-chat-then-delete-everything', d, async () => {
    if (!token) throw new Error('no invite token');
    await d.goto(`${BASE}/join/${token}`);
    await sleep(3000);
    const n = d.getByPlaceholder('Your name, so they know it’s you');
    if (await n.count()) await n.fill('QA Dee');
    await joinTrip(d);
    await d.waitForURL(/\/trip\/[0-9a-f-]{36}/, { timeout: 30000 });
    await sleep(2500);
    await openTab(d, 'Chat');
    await sleep(2000);
    await d.getByPlaceholder('Message, or start with @trip').fill('Hi from Dee, delete me later');
    await d.getByRole('button', { name: 'Send' }).click();
    await sleep(2000);
    await d.goto(`${BASE}/privacy`);
    await sleep(2500);
    await d.getByText('Delete my data').first().click();
    await sleep(700);
    await shot(d, 'D-delete-confirm');
    await btn(d, 'Delete everything').click();
    const ok = await d.getByText('Your trips, messages and name were deleted.').waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    check('delete everything finishes', ok);
    await sleep(2000);
    await shot(d, 'D-after-delete');
    await openTrip(p, `${BASE}/trip/${tripId}/chat`, null);
    await sleep(3500);
    const t = await text(p);
    check('deleted person’s messages are gone for others', !/Hi from Dee/.test(t));
    await openTrip(p, `${BASE}/trip/${tripId}/invite`, null);
    await sleep(3000);
    check('deleted person left the trip', !/QA Dee/.test(await text(p)));
  });
  await D.browser.close().catch(() => {});
}

if (want('you')) {
  await step('feedback', p, async () => {
    await p.goto(`${BASE}/you`);
    await sleep(2500);
    await p.getByPlaceholder('The bookings screen was confusing because…').fill('QA run 4: the plan screen reads well');
    await btn(p, 'Send feedback').click();
    const ok = await p.getByText('Thanks! We read every note.').waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
    check('feedback sends', ok);
  });
  await step('you-and-dark', p, async () => {
    await p.goto(`${BASE}/you`);
    // Until the trips are here the passport says nothing: someone with a trip never reads that their first is still to come.
    const early = await p.evaluate(async () => {
      let said = false;
      for (const t0 = Date.now(); Date.now() - t0 < 12000; await new Promise((r) => setTimeout(r, 40))) {
        if (/Your first trip leaves/.test(document.body.innerText)) said = true;
        if (document.querySelector('svg text')) break;
      }
      return said;
    });
    check('the passport never forgets a trip while it loads', !early);
    await sleep(800);
    await shot(p, 'you');
    const stamps = await p.evaluate(() => [...document.querySelectorAll('svg text')].filter((t) => /Tight/.test(getComputedStyle(t).fontFamily)).map((t) => [t.textContent, Math.round(parseFloat(getComputedStyle(t).fontSize) * 10) / 10]));
    check('passport stamps are readable', stamps.length > 0 && stamps.every(([t, px]) => px >= 7.5 && !/,/.test(t)), JSON.stringify(stamps));
    await btn(p, 'Edit name').click().catch(() => note('no Edit name on You'));
    await sleep(700);
    await shot(p, 'you-edit');
    await p.keyboard.press('Escape').catch(() => {});
    await p.goto(`${BASE}/appearance`);
    await sleep(1200);
    await p.getByRole('button', { name: 'dark mode' }).click();
    await sleep(800);
    await shot(p, 'appearance-dark');
    await p.goto(BASE);
    await sleep(3500);
    await shot(p, 'dark-discover');
    if (tripId) {
      await openTrip(p, `${BASE}/trip/${tripId}`, null);
      await sleep(3500);
      await scrollShots(p, 'dark-overview', 2);
      await openTrip(p, `${BASE}/trip/${tripId}/stays`, null);
      await sleep(8000);
      await shot(p, 'dark-stays');
    }
    await p.goto(`${BASE}/appearance`);
    await sleep(1000);
    await p.getByRole('button', { name: 'system mode' }).click().catch(() => {});
    await p.goto(`${BASE}/privacy`);
    await sleep(1200);
    await scrollShots(p, 'privacy', 2);
    await p.goto(`${BASE}/about`);
    await sleep(1200);
    await scrollShots(p, 'about', 2);
  });
}

if (want('more')) {
  await step('idea-card', p, async () => {
    await p.goto(BASE);
    await sleep(3000);
    const card = p.getByRole('button', { name: /^Plan a trip to / }).first();
    await card.scrollIntoViewIfNeeded();
    const label = await card.getAttribute('aria-label');
    await card.click();
    await p.getByText('Your trip', { exact: true }).locator('visible=true').first().waitFor({ timeout: 15000 });
    await sleep(600);
    const place = /^Plan a trip to ([^.]+)\./.exec(label || '')?.[1] ?? '?';
    check('a stop on the road opens the plan with that place', (await text(p)).includes(place), `${label}`);
    await sleep(2500);
    await shot(p, 'idea-review');
  });
  await step('long-weekend-card', p, async () => {
    await p.goto(BASE);
    await homeUp(p);
    await sleep(2500);
    const lw = p.getByRole('button', { name: /long weekend,/ }).first();
    await lw.scrollIntoViewIfNeeded();
    await lw.click();
    await sleep(2500);
    await shot(p, 'long-weekend-review');
    check('long weekend dates carried over', !/You didn’t say, so I picked/.test(await text(p)));
  });
  await step('place-choices', p, async () => {
    await p.goto(BASE);
    await sleep(2500);
    const box = p.getByLabel('Describe your trip');
    await box.fill('Ooty or Kodaikanal, me and 2 friends, sometime in feb');
    await btn(p, 'Plan it').click();
    await p.getByRole('button', { name: 'Plan my trip' }).waitFor({ timeout: 30000 });
    await p.waitForFunction(() => !document.body.innerText.includes('Reading your trip'), null, { timeout: 30000 });
    await sleep(800);
    const t = await text(p);
    await shot(p, 'review-choices');
    check('review offers to pick between places', /pick the better fit/.test(t), t.slice(0, 400));
    check('"me and 2 friends" is 3 people', /3 of you/.test(t), t.slice(0, 400));
    await p.getByRole('button', { name: /^Where:/ }).click();
    await sleep(700);
    await shot(p, 'where-choices');
    await byText(p, 'Kodaikanal').click();
    await btn(p, 'Done').click();
    await sleep(600);
    check('picking a place sets it', /Where\s*\n?\s*Kodaikanal/.test(await text(p)), (await text(p)).slice(0, 300));
  });
  await step('pick-options', p, async () => {
    await p.goto(BASE);
    await homeUp(p);
    await p.getByLabel('Describe your trip').click();
    await btn(p, 'Step by step').click();
    await sleep(2500);
    await scrollShots(p, 'pick-options', 2);
    await p.getByRole('button', { name: /^Who:/ }).click();
    await sleep(700);
    await shot(p, 'sheet-who');
    await p.getByRole('button', { name: 'Close' }).first().click().catch(() => p.keyboard.press('Escape'));
  });
  await step('cities', p, async () => {
    for (const city of ['Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune', 'Kolkata', 'Bengaluru']) {
      await p.goto(BASE);
      await homeUp(p);
      await sleep(1000);
      await p.locator('[role="button"][aria-label]').filter({ hasText: /^(From )?(Bengaluru|Mumbai|Delhi|Hyderabad|Chennai|Pune|Kolkata|Ahmedabad|Kochi|Jaipur)$/ }).first().click();
      await sleep(700);
      await byText(p, city).click();
      await sleep(3500);
      if (city !== 'Bengaluru') {
        const pic = await picture(p);
        check(`Home shows ${city} itself`, pic?.state === 'up' && pic.place === city.toLowerCase(), JSON.stringify(pic));
        await shot(p, `home-${city}`);
        await p.evaluate(() => document.querySelectorAll('div').forEach((d) => { const s = getComputedStyle(d); if (s.overflowY === 'auto' || s.overflowY === 'scroll') d.scrollTop = 560; }));
        await sleep(1500);
        await shot(p, `city-${city}`);
      }
    }
  });
  await step('no-destination-plan', p, async () => {
    await p.goto(BASE);
    await sleep(2000);
    const box = p.getByLabel('Describe your trip');
    await box.fill('beach weekend with 4 friends next weekend, under 8k each, we love seafood');
    await btn(p, 'Plan it').click();
    await p.getByRole('button', { name: 'Plan my trip' }).waitFor({ timeout: 30000 });
    await p.waitForFunction(() => !document.body.innerText.includes('Reading your trip'), null, { timeout: 30000 });
    await shot(p, 'beach-review');
    await p.getByRole('button', { name: 'Plan my trip' }).click();
    await p.waitForURL(/\/trip\/[0-9a-f-]{36}/, { timeout: 170000 });
    await sleep(3500);
    await scrollShots(p, 'beach-overview', 2);
    const id = await tripIdFrom(p);
    note(`beach trip ${id}`);
    // Clean up this one through the app's own delete.
    await scrollMainToBottom(p);
    await sleep(500);
    const del = btn(p, 'Delete this trip');
    if (await del.count()) {
      await del.click();
      await sleep(700);
      await shot(p, 'delete-confirm');
      await btn(p, 'Delete trip').click();
      await sleep(2500);
      await shot(p, 'after-delete');
    } else note('no delete button found');
  });
  await step('my-trips', p, async () => {
    await p.goto(`${BASE}/trips`);
    await sleep(3000);
    await shot(p, 'my-trips');
  });
  if (tripId) {
    // The trip as it would look on the evening the group leaves: same trip, its dates moved so it leaves tonight.
    await step('the-evening-you-leave', p, async () => {
      const L = await A.context.newPage();
      const ist = (d) => new Date(d + 330 * 60_000).toISOString().slice(0, 10);
      const plus = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
      const now = new Date(Date.now() + 330 * 60_000);
      const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
      const goes = Math.min(mins + 150, 1435);
      const clock = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;
      const today = ist(Date.now());
      const move = (t) => {
        if (t.id !== tripId || !t.plan) return t;
        t.start_date = plus(today, 1);
        t.end_date = plus(today, (t.plan.days?.length ?? 3));
        (t.plan.days ?? []).forEach((d, i) => (d.date = plus(today, i + 1)));
        t.plan.getting_there = [{ mode: 'bus', title: 'KSRTC sleeper from Majestic', depart: clock(goes), arrive: '6:00 AM', duration: '', price_per_person: 900, best: true, depart_date: today }];
        return t;
      };
      await L.route(/\/rest\/v1\/trips\?/, async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        const r = await route.fetch();
        const j = await r.json().catch(() => null);
        if (!j) return route.fulfill({ response: r });
        await route.fulfill({ response: r, json: Array.isArray(j) ? j.map(move) : move(j) });
      });
      // Bookings made earlier in this test have their own times; the plan's bus is the one to go by here.
      await L.route(/\/rest\/v1\/bookings\?/, async (route) => (route.request().method() === 'GET' ? route.fulfill({ json: [], headers: { 'content-range': '*/0' } }) : route.continue()));
      const says = goes >= 1020 ? 'tonight' : 'today';
      await L.goto(`${BASE}/trips`);
      await L.getByText(`Leaving ${says}`).first().waitFor({ timeout: 25000 });
      await shot(L, 'leaving-trips');
      await L.goto(`${BASE}/`);
      await L.getByText(new RegExp(`You leave ${says} at ${clock(goes)}`)).first().waitFor({ timeout: 25000 });
      await shot(L, 'leaving-home');
      await L.goto(`${BASE}/trip/${tripId}`);
      await L.getByText(`KSRTC sleeper from Majestic, ${clock(goes)}`).first().waitFor({ timeout: 25000 });
      await shot(L, 'leaving-plan');
      await L.getByRole('button', { name: 'Open today' }).click();
      await L.waitForURL(/\/travel/, { timeout: 15000 });
      await L.getByText('Tomorrow, day 1').first().waitFor({ timeout: 25000 });
      const t = await text(L);
      check('the evening you leave: Today is about the ride', /Leaves at/.test(t) && /Leaves in|should be leaving now/.test(t) && /Tomorrow, day 1/.test(t) && /Directions/.test(t), t.slice(0, 300));
      await sleep(1500);
      await shot(L, 'leaving-today');
      await L.close();
    });

    await step('deep-links', p, async () => {
      for (const sub of ['timeline', 'bookings', 'stays', 'expenses']) {
        await openTrip(p, `${BASE}/trip/${tripId}/${sub}`, null);
        await sleep(3500);
        await shot(p, `deeplink-${sub}`);
      }
    });
  }
}

// One person tells Trip AI what they want in many ways, one message after another. After each one the trip itself has
// to say what was asked, and nothing else may have moved: this is what people judge the app by.
if (want('asks')) {
  const S = await newUser(chromium, 'Pixel 7', 'S');
  const s = S.page;
  let mine = null;
  let rest = null;
  let perRoom = 2;
  s.on('request', (r) => {
    const h = r.headers();
    if (/\/rest\/v1\//.test(r.url()) && h.authorization && h.apikey) rest = { base: r.url().split('/rest/v1/')[0], headers: { apikey: h.apikey, authorization: h.authorization } };
  });
  /** The trip as it is stored, read as this person (the app reads the same row). */
  const now = async () => {
    const r = await S.context.request.get(`${rest.base}/rest/v1/trips?id=eq.${mine}&select=destination,start_date,end_date,travellers,request,plan`, { headers: rest.headers });
    const t = (await r.json())[0];
    const on = (l) => ((l ?? []).find((o) => o.best) ?? l?.[0])?.mode ?? null;
    const f = t.request?.stay_filters ?? {};
    return { place: t.destination, start: t.start_date, end: t.end_date, people: t.travellers, there: on(t.plan?.getting_there), back: on(t.plan?.getting_back), food: t.request?.food ?? 'any', cap: f.max_price ?? null, breakfast: !!f.breakfast, days: t.plan?.days?.length ?? 0, rooms: ((t.plan?.stays ?? []).find((o) => o.best) ?? t.plan?.stays?.[0])?.rooms ?? null };
  };
  const whole = async (table, col) => (await S.context.request.get(`${rest.base}/rest/v1/${table}?${col}=eq.${mine}&select=*`, { headers: rest.headers })).json();
  const sent = (x) => {
    try {
      return /functions\/v1\/trip-ai/.test(x.url()) && x.request().method() === 'POST' ? x.request().postDataJSON() : null;
    } catch {
      return null;
    }
  };
  const answersTo = (x, words) => x.status() === 200 && sent(x)?.text === words;
  const say = async (words, label) => {
    const box = s.getByPlaceholder('Ask, or tell it what to change');
    if (!(await box.count())) await tapLowest(s, 'Trip AI');
    await s.getByPlaceholder('Ask, or tell it what to change').fill(words);
    await s.getByRole('button', { name: 'Send' }).click();
    const t0 = Date.now();
    const r = await waitForAI(s, label, () => s.waitForResponse((x) => answersTo(x, words), { timeout: 150000 }));
    await sleep(2500);
    await scrollMainToBottom(s);
    await sleep(400);
    await shot(s, label);
    const t = await text(s);
    return { ...r, ms: Date.now() - t0, said: t.slice(Math.max(0, t.lastIndexOf(words))).replace(/\s*\n+\s*/g, ' / ').slice(0, 420) };
  };
  await step('asks-plan-a-trip', s, async () => {
    await s.goto(BASE);
    await acceptConsent(s).catch(() => {});
    await homeUp(s);
    await s.getByLabel('Describe your trip').fill('Goa from Bengaluru, 12 to 14 February, 4 of us, by bus, 15k each');
    await btn(s, 'Plan it').click();
    await s.getByRole('button', { name: 'Plan my trip' }).waitFor({ timeout: 30000 });
    await s.waitForFunction(() => !document.body.innerText.includes('Reading your trip'), null, { timeout: 30000 });
    const name = s.getByPlaceholder('Your name');
    if (await name.count()) await name.fill('QA Sana');
    await s.getByRole('button', { name: 'Plan my trip' }).click();
    await s.waitForURL(/\/trip\/[0-9a-f-]{36}/, { timeout: 170000 });
    mine = await tripIdFrom(s);
    await sleep(3000);
    const t = await now();
    note(`asks: trip ${mine} ${JSON.stringify(t)}`);
    perRoom = Math.max(2, Math.ceil(t.people / Math.max(1, t.rooms ?? 1)));
    check('asks: the trip is planned for 4 to Goa by bus', t.people === 4 && /Goa/.test(t.place) && t.there === 'bus', JSON.stringify(t));
  });
  const y = new Date().getMonth() >= 2 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  // What is asked, what the trip must say afterwards, and what may also have moved because of the wording.
  const ASKS = [
    ['We are 5 people now, and let\'s come back by train', { people: 5, back: 'train' }],
    ['actually 6 of us, and we will fly there', { people: 6, there: 'flight' }],
    ['make it 2 people and both ways by train', { people: 2, there: 'train', back: 'train' }],
    ['hum 4 log hain aur bus se jaana hai', { people: 4, there: 'bus' }, ['back']],
    ['3 of us, veg food only, return by flight', { people: 3, food: 'veg', back: 'flight' }],
    ['Can you move it to 19 to 21 February and make it 4 of us', { start: `${y}-02-19`, end: `${y}-02-21`, people: 4 }],
    ['one more friend is joining, and we are coming back by bus', { people: 5, back: 'bus' }],
    ['two people dropped out so let\'s drive both ways', { people: 3, there: ['drive', 'cab'], back: ['drive', 'cab'] }],
    ['4 people. come back by train. hotels under 3000 with breakfast', { people: 4, back: 'train', cap: 3000, breakfast: true }],
    ['go by bus and come back by flight, 6 people', { people: 6, there: 'bus', back: 'flight' }],
  ];
  const good = (have, w) => (Array.isArray(w) ? w.includes(have) : have === w);
  for (const [i, [words, wants, may = []]] of mine ? ASKS.entries() : []) {
    await step(`ask-${i + 1}`, s, async () => {
      if (!/\/chat/.test(s.url())) {
        await openTrip(s, `${BASE}/trip/${mine}/chat`, null);
        await sleep(2000);
      }
      const was = await now();
      const r = await say(words, `ask-${i + 1}`);
      const is = await now();
      note(`asked "${words}" (${r.ms} ms): ${JSON.stringify(is)} :: ${r.said}`, 900);
      const wrong = Object.entries(wants).filter(([k, v]) => !good(is[k], v)).map(([k, v]) => `${k} is ${is[k]}, asked for ${v}`);
      const moved = Object.keys(is).filter((k) => k !== 'rooms' && !(k in wants) && !may.includes(k) && is[k] !== was[k]).map((k) => `${k} went ${was[k]} → ${is[k]} unasked`);
      check(`"${words}": all of it is in the trip`, r.what === 'done' && !wrong.length, `${r.what}. ${wrong.join('; ')} :: ${r.said}`);
      check(`"${words}": nothing else moved`, !moved.length, moved.join('; '));
      // As many to a room as it was planned with: the rooms follow the group and don't creep up with every change.
      check(`"${words}": rooms fit the group`, is.rooms === Math.ceil(is.people / perRoom), `${is.people} people, ${is.rooms} rooms, planned ${perRoom} to a room`);
    });
  }
  if (mine) {
    await step('ask-a-question', s, async () => {
      const was = await now();
      const r = await say('Should we come back by train? What do you think?', 'ask-question');
      const is = await now();
      check('a question changes nothing by itself', r.what === 'done' && JSON.stringify(is) === JSON.stringify(was), `${JSON.stringify(was)} → ${JSON.stringify(is)} :: ${r.said}`);
    });
    await step('asks-seen-everywhere', s, async () => {
      const is = await now();
      await openTab(s, 'Bookings');
      await sleep(1500);
      const b = await text(s);
      await shot(s, 'asks-book');
      check('asks: the header says how many are going', new RegExp(`(${is.people} (travellers|going)|for ${is.people}\\b)`).test(b), b.slice(0, 200));
      const back = b.split(/Getting back\s*\n/)[1] ?? '';
      check('asks: Book shows the way back that was asked for', /flight|IndiGo|Air India|Akasa|SpiceJet|Air/i.test(back.slice(0, 200)), back.slice(0, 200));
      await openTab(s, 'Overview');
      await sleep(1500);
      await scrollShots(s, 'asks-plan', 2);
    });
    await step('asks-undo', s, async () => {
      await openTab(s, 'Chat');
      await sleep(1500);
      const was = await now();
      const undone = s.waitForResponse((x) => sent(x)?.action === 'undo', { timeout: 60000 });
      await s.getByRole('button', { name: 'Undo' }).last().click();
      await undone;
      await sleep(2500);
      const is = await now();
      await shot(s, 'asks-undo');
      check('asks: Undo puts the last change back', is.people === 4 && is.back === 'train', `${JSON.stringify(was)} → ${JSON.stringify(is)}`);
    });
    // Everything else people say to it: days, money, single stops, where they start from.
    const plus = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
    const names = (t, d) => (t.plan.days[d]?.items ?? []).map((x) => `${x.time} ${x.title}`);
    const MORE = [
      ['make it one day longer', (a, z) => z.trip.end_date === plus(a.trip.end_date, 1) && z.trip.start_date === a.trip.start_date && z.trip.plan.days.length === a.trip.plan.days.length + 1, (z) => `${z.trip.start_date} to ${z.trip.end_date}, ${z.trip.plan.days.length} days`],
      ['budget is 10k each now', (a, z) => z.trip.budget_per_person === 10000, (z) => `budget ${z.trip.budget_per_person}`],
      ['add a candlelight dinner on day 2 at 8 pm', (a, z) => z.trip.plan.days[1].items.some((x) => /candle/i.test(`${x.title} ${x.note ?? ''}`) && /^0?8:00 ?PM/i.test(x.time)), (z) => names(z.trip, 1).join(' | ')],
      ['remove the first thing on day 3', (a, z) => z.trip.plan.days[2].items.length === a.trip.plan.days[2].items.length - 1 && !names(z.trip, 2).includes(names(a.trip, 2)[0]), (z, a) => `${names(a.trip, 2).join(' | ')} → ${names(z.trip, 2).join(' | ')}`],
      ['I paid 2400 for dinner', (a, z) => z.money.length === a.money.length + 1 && z.money.some((e) => Number(e.amount) === 2400), (z) => JSON.stringify(z.money.map((e) => [e.title, e.amount]))],
      ['what should we do if it rains on day 2?', (a, z) => JSON.stringify(a.trip.plan) === JSON.stringify(z.trip.plan), () => 'the plan moved'],
    ];
    const all = async () => ({ trip: (await whole('trips', 'id'))[0], money: await whole('expenses', 'trip_id') });
    for (const [i, [words, ok, tell]] of MORE.entries()) {
      await step(`ask-more-${i + 1}`, s, async () => {
        const a = await all();
        const r = await say(words, `ask-more-${i + 1}`);
        const z = await all();
        note(`asked "${words}" (${r.ms} ms) :: ${r.said}`, 900);
        check(`"${words}": it is so`, r.what === 'done' && ok(a, z), `${r.what}. ${tell(z, a)} :: ${r.said}`);
      });
    }
    await step('ask-rooms', s, async () => {
      const was = await now();
      const want = was.rooms === 3 ? 2 : 3;
      const r = await say(`we need ${want === 2 ? 'only ' : ''}${want} rooms`, 'ask-rooms');
      const is = await now();
      note(`asked for ${want} rooms: ${was.rooms} → ${is.rooms} :: ${r.said}`, 900);
      check('a number of rooms can be asked for', is.rooms === want && is.people === was.people, `${was.rooms} → ${is.rooms} :: ${r.said}`);
      await openTrip(s, `${BASE}/trip/${mine}/stays`, null);
      await s.getByText(new RegExp(`${want} rooms`)).first().waitFor({ timeout: 40000 }).catch(() => {});
      const t = await text(s);
      await shot(s, 'ask-rooms-stays');
      check('and Stays searches for that many', new RegExp(`${want} rooms`).test(t) || /Nobody has/.test(t), t.slice(0, 500));
      await openTrip(s, `${BASE}/trip/${mine}/chat`, null);
      await sleep(1500);
    });
    // Times, single rides and part of the group: the group and the journey stay as they are.
    for (const [i, words] of ['Dinner on day 2 is too early, make it 9', 'take a cab to the beach on day 2', 'only 2 of us going for scuba on day 2, add it at 3 pm', 'thanks!'].entries()) {
      await step(`ask-quiet-${i + 1}`, s, async () => {
        const was = await now();
        const r = await say(words, `ask-quiet-${i + 1}`);
        const is = await now();
        note(`asked "${words}" (${r.ms} ms) :: ${r.said}`, 700);
        check(`"${words}": the group, the journey, the dates and the rooms stay as they were`, r.what === 'done' && JSON.stringify(is) === JSON.stringify(was), `${JSON.stringify(was)} → ${JSON.stringify(is)} :: ${r.said}`);
      });
    }
    // Sent one after another without waiting, as people do: every one of them counts, and counts once.
    await step('asks-in-a-row', s, async () => {
      const was = await now();
      const a = await all();
      const four = ['I paid 500 for tea', `we are ${was.people + 2} now`, 'add a cafe stop on day 1 at 5 pm', 'come back by bus'];
      const allOf = four.map((w) => s.waitForResponse((x) => answersTo(x, w), { timeout: 170000 }));
      for (const w of four) {
        await s.getByPlaceholder('Ask, or tell it what to change').fill(w);
        await s.getByRole('button', { name: 'Send' }).click();
        await sleep(700);
      }
      check('the ones that wait say so', /Next in line/.test(await text(s)), (await text(s)).slice(-300));
      await shot(s, 'asks-in-a-row-waiting');
      const t0 = Date.now();
      await Promise.all(allOf);
      note(`four in a row answered in ${Date.now() - t0} ms`);
      await sleep(2500);
      await scrollMainToBottom(s);
      await shot(s, 'asks-in-a-row');
      const z = await all();
      const is = await now();
      const t = await text(s);
      const teas = (x) => x.money.filter((e) => Number(e.amount) === 500).length;
      const cafes = (x) => x.trip.plan.days[0].items.filter((k) => /caf[eé]/i.test(`${k.title} ${k.note ?? ''}`)).length;
      check('four messages in a row: the group and the way back are as asked', is.people === was.people + 2 && is.back === 'bus', JSON.stringify(is));
      check('four messages in a row: the tea is in the expenses once', teas(z) === teas(a) + 1, `${teas(a)} → ${teas(z)}: ${JSON.stringify(z.money.map((e) => [e.title, e.amount]))}`);
      check('four messages in a row: the cafe stop is on day 1 once', cafes(z) === cafes(a) + 1, `${cafes(a)} → ${cafes(z)}: ${names(z.trip, 0).join(' | ')}`);
      check('four messages in a row: nobody is told to ask again', !/Someone changed the plan while I was working/.test(t.slice(t.lastIndexOf(four[0]))), t.slice(-600));
      check('four messages in a row: it stops thinking at the end', !/Trip AI is thinking|Next in line/.test(t), t.slice(-300));
    });
    await step('ask-place-people-travel', s, async () => {
      const was = await now();
      const words = "let's go to Gokarna instead, 5 of us, and by train";
      const r = await say(words, 'ask-all-three');
      let is = was;
      for (const t0 = Date.now(); Date.now() - t0 < 170000; await sleep(4000)) {
        is = await now();
        if (/Gokarna/.test(is.place ?? '')) break;
      }
      await sleep(3000);
      await scrollMainToBottom(s);
      await shot(s, 'ask-all-three-done');
      note(`place, people and travel at once: ${JSON.stringify(was)} → ${JSON.stringify(is)} :: ${r.said}`, 900);
      check('place, people and travel in one message: all three are in the new plan', /Gokarna/.test(is.place ?? '') && is.people === 5 && is.there === 'train' && is.back === 'train', `${JSON.stringify(is)} :: ${r.said}`);
      check('and the dates stay', is.start === was.start && is.end === was.end, `${was.start}–${was.end} → ${is.start}–${is.end}`);
    });
    await step('ask-start-city', s, async () => {
      const a = (await all()).trip;
      const r = await say('we are starting from Pune now', 'ask-start-city');
      let z = a;
      for (const t0 = Date.now(); Date.now() - t0 < 170000; await sleep(4000)) {
        z = (await all()).trip;
        if (/Pune/.test(z.start_city ?? '')) break;
      }
      await sleep(3000);
      await scrollMainToBottom(s);
      await shot(s, 'ask-start-city-done');
      check('it says it is planning from Pune, in plain words', !/plan for from/.test(await text(s)));
      note(`from Pune: ${z.start_city} → ${z.destination}, ${z.start_date} to ${z.end_date}, ${z.travellers} people :: ${r.said}`, 700);
      check('starting from another city plans it again from there', /Pune/.test(z.start_city ?? '') && z.plan.getting_there.some((o) => /Pune/i.test(JSON.stringify(o))), `${z.start_city} :: ${JSON.stringify(z.plan.getting_there.slice(0, 2)).slice(0, 300)}`);
      check('and keeps the place, the people and the dates', z.destination === a.destination && z.travellers === a.travellers && z.start_date === a.start_date && z.end_date === a.end_date, `${a.destination} ${a.travellers} ${a.start_date}–${a.end_date} → ${z.destination} ${z.travellers} ${z.start_date}–${z.end_date}`);
    });
    // Leaves nothing behind: the trip is deleted through the app's own button.
    await step('asks-clean-up', s, async () => {
      await openTab(s, 'Overview');
      await scrollMainToBottom(s);
      await sleep(600);
      await btn(s, 'Delete this trip').click();
      await sleep(700);
      await btn(s, 'Delete trip').click();
      await sleep(3000);
      check('asks: the trip is really gone', (await whole('trips', 'id')).length === 0);
      await s.goto(`${BASE}/trips`);
      await sleep(2500);
      await shot(s, 'asks-gone');
    });
  }
  await S.browser.close();
}

if (want('desktop')) {
  const D = await newUser(chromium, null, 'D', { viewport: { width: 1366, height: 800 } });
  const d = D.page;
  await step('ai-memory', p, async () => {
    await p.goto(`${BASE}/you`);
    await sleep(2500);
    await p.getByRole('button', { name: /What Trip AI remembers/ }).click();
    await sleep(1500);
    await byText(p, 'Vegetarian').click();
    await byText(p, 'Train').click();
    await p.getByPlaceholder(/No early starts/).fill('No early starts please');
    await shot(p, 'ai-memory');
    await btn(p, 'Save').click();
    await sleep(2000);
    check('You shows what Trip AI remembers', /Vegetarian/.test(await text(p)), (await text(p)).slice(0, 300));
    await p.goto(`${BASE}/plan?text=${encodeURIComponent('Gokarna next weekend, 2 of us')}`);
    await p.getByRole('button', { name: 'Plan my trip' }).waitFor({ timeout: 30000 });
    await p.waitForFunction(() => !document.body.innerText.includes('Reading your trip'), null, { timeout: 30000 }).catch(() => {});
    await sleep(1000);
    const t = await text(p);
    check('a new plan starts from memory: vegetarian and train', /Vegetarian/.test(t) && /Train/.test(t), t.slice(0, 500));
    check('the plan form says it used the memory', /Started from what Trip AI remembers/.test(t));
    await shot(p, 'plan-from-memory');
    await p.goto(`${BASE}/memory`);
    await sleep(2000);
    await btn(p, 'Forget all of this').click();
    await sleep(2000);
    await p.goto(`${BASE}/you`);
    await sleep(2500);
    check('forgetting clears it', /Nothing yet/.test(await text(p)), (await text(p)).slice(0, 300));
  });
  await step('desktop', d, async () => {
    await d.goto(BASE);
    await acceptConsent(d).catch(() => {});
    await sleep(3500);
    await shot(d, 'desktop-discover');
    if (tripId && tokens[tripId]) {
      await d.goto(`${BASE}/join/${tokens[tripId]}`);
      await sleep(3000);
      await shot(d, 'desktop-join');
    }
  });
  await D.browser.close();
}

const wide = report.notes.filter((n) => /wider than the screen/.test(n));
check('no page is wider than the screen', !wide.length, wide.join(' | '));
report.finished = new Date().toISOString();
const failed = report.steps.filter((s) => s.ok === false);
const badChecks = report.checks.filter((c) => !c.ok);
report.summary = { steps: report.steps.length, failedSteps: failed.length, checks: report.checks.length, failedChecks: badChecks.length, consoleErrors: report.console.length, badResponses: report.badResponses.length };
save();
const md = [
  `# E2E run on ${BASE}`,
  `${report.started} → ${report.finished}`,
  '',
  `Steps: ${report.steps.length - failed.length}/${report.steps.length} passed. Checks: ${report.checks.length - badChecks.length}/${report.checks.length} passed.`,
  '',
  '## Failed steps',
  ...failed.map((s) => `- ${s.name}: ${s.error} (at ${s.at})`),
  '',
  '## Failed checks',
  ...badChecks.map((c) => `- ${c.name}: ${c.detail ?? ''}`),
  '',
  '## Notes',
  ...report.notes.map((n) => `- ${n}`),
].join('\n');
fs.writeFileSync(path.join(OUT, 'summary.md'), md);
console.log(md);
if (B) await B.browser.close();
await A.browser.close();
