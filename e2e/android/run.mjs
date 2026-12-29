// The app in Chrome on an emulated Android phone. What a simulated phone in a desktop browser can't show: the address
// bar sliding away while you scroll, the gesture bar at the bottom, and the keyboard.
import fs from 'node:fs';
import path from 'node:path';
import { Phone, sh, sleep } from './phone.mjs';

const BASE = (process.env.BASE || 'https://trip-companion-five.vercel.app').replace(/\/$/, '');
const OUT = process.env.OUT || path.resolve('results');
fs.mkdirSync(OUT, { recursive: true });
const report = { base: BASE, started: new Date().toISOString(), phone: {}, checks: [], states: [], problems: [] };
const save = () => fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
const check = (name, ok, detail) => {
  report.checks.push({ name, ok: !!ok, detail });
  console.log(ok ? 'ok  ' : 'FAIL', name, detail ?? '');
  save();
};
const step = async (name, go) => {
  const t = Date.now();
  try {
    await go();
    console.log(`-- ${name} (${Math.round((Date.now() - t) / 100) / 10} s)`);
  } catch (e) {
    report.problems.push({ step: name, error: String(e.message ?? e).slice(0, 500) });
    console.log(`!! ${name}: ${e.message}`);
    save();
  }
};

const phone = new Phone(OUT);
const note = async (when) => {
  const s = await phone.state();
  report.states.push({ when, ...s });
  console.log(when, JSON.stringify(s));
  save();
  return s;
};
report.phone = {
  screen: [phone.w, phone.h, phone.dpi],
  android: sh('getprop ro.build.version.release').trim(),
  chrome: (sh('dumpsys package com.android.chrome').match(/versionName=(\S+)/) ?? [])[1],
  gestures: sh('settings get secure navigation_mode').trim(),
};
console.log(JSON.stringify(report.phone));

// The test machine is slow, and Android's own "isn't responding" boxes would cover the site.
sh('settings put global hide_error_dialogs 1');
sh('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS || true');

const atBottom = (s) => Math.abs(s.menuBottom - s.window) <= 1;
const ready = () => phone.until(() => document.body?.classList.contains('tc-ready') && document.getElementById('root')?.children.length > 0, [], 120000);

await step('Home opens', async () => {
  await phone.open(`${BASE}/`);
  await ready();
  await phone.eval(() => localStorage.setItem('consent.v1', 'false'));
  await phone.send('Page.reload');
  await sleep(2000);
  await ready();
  await sleep(12000);
  const s = await note('Home, address bar showing');
  phone.shot('home');
  // The city's photo stands in its layers, with its light on.
  let world = null;
  for (let k = 0; k < 30; k++) {
    world = await phone.eval(() => {
      const e = [...document.querySelectorAll('[data-world]')].find((x) => x.clientWidth);
      const c = e?.querySelector('canvas');
      return e ? [e.dataset.world, e.dataset.place, c?.width ?? 0, c ? getComputedStyle(c).opacity : null] : null;
    });
    if (world?.[0] === 'up' && world[3] === '1') break;
    await sleep(500);
  }
  check('Home: the photo of the city is up', world?.[0] === 'up' && world[2] > 0, JSON.stringify(world));
  check('The menu sits at the bottom edge when Home opens', atBottom(s), `${s.menuBottom} of ${s.window}`);
  check('The menu leaves room for the gesture bar', Math.abs(s.menuBottom - s.menuTop - 62 - s.insetBottom) <= 1, `${s.menuBottom - s.menuTop} high, bar ${s.insetBottom}`);
});

await step('A page turns under the finger', async () => {
  const place = () =>
    phone.eval(() => {
      const e = [...document.querySelectorAll('[data-world]')].find((x) => x.clientWidth);
      return e ? [e.dataset.world, e.dataset.place] : null;
    });
  const until = async (ok) => {
    let p = null;
    for (let k = 0; k < 50; k++) {
      p = await place();
      if (p?.[0] === 'up' && ok(p[1])) break;
      await sleep(400);
    }
    return p;
  };
  const home = (await place())[1];
  phone.sideways(0.8, 0.2);
  const next = await until((id) => id !== home);
  await sleep(2500);
  phone.shot('next-place');
  check('A swipe turns to the next place', next?.[0] === 'up' && next[1] !== home, `${home} then ${JSON.stringify(next)}`);
  phone.sideways(0.2, 0.8);
  const back = await until((id) => id === home);
  await sleep(1500);
  phone.shot('turned-back');
  check('A swipe the other way turns back', back?.[1] === home, JSON.stringify(back));
});

await step('The address bar slides away', async () => {
  const done = phone.swiping(0.75, 0.35, 5000);
  await sleep(3400);
  phone.shot('finger-still-down');
  await done;
  phone.swipe(0.75, 0.45, 400);
  await sleep(2000);
  const s = await note('Scrolled down, address bar gone');
  phone.shot('bar-gone');
  check('Scrolling down hides the address bar', s.window > report.states[0].window + 20, `${report.states[0].window} then ${s.window}`);
  check('The menu is still at the bottom edge', atBottom(s), `${s.menuBottom} of ${s.window}`);
  check('The app fills the taller screen', Math.abs(s.app - s.window) <= 1, `${s.app} of ${s.window}`);
});

await step('Down the road', async () => {
  for (let i = 0; i < 3; i++) phone.swipe(0.8, 0.2, 350);
  await sleep(4000);
  phone.shot('road-1');
  for (let i = 0; i < 3; i++) phone.swipe(0.8, 0.2, 350);
  await sleep(4000);
  const s = await note('On the road');
  phone.shot('road-2');
  check('On the road, the menu is at the bottom edge', atBottom(s), `${s.menuBottom} of ${s.window}`);
});

await step('The address bar comes back', async () => {
  const done = phone.swiping(0.4, 0.6, 5000);
  await sleep(3400);
  phone.shot('coming-back');
  await done;
  await sleep(1500);
  const s = await note('Scrolled up a little');
  phone.shot('bar-back');
  check('With the address bar back, the menu is at the bottom edge', atBottom(s), `${s.menuBottom} of ${s.window}`);
});

await step('Other screens while the bar is away', async () => {
  for (let i = 0; i < 2; i++) phone.swipe(0.75, 0.25, 350);
  await sleep(1500);
  await note('Bar away again');
  for (const name of ['Trips', 'Chats', 'You']) {
    await phone.tap(`[role="navigation"] [aria-label="${name}"]`);
    await sleep(3500);
    const s = await note(name);
    phone.shot(name.toLowerCase());
    check(`${name}: the menu is at the bottom edge`, atBottom(s), `${s.menuBottom} of ${s.window}`);
    check(`${name}: the app fills the screen`, Math.abs(s.app - s.window) <= 1, `${s.app} of ${s.window}`);
  }
});

const inView = (t) => t.top >= -1 && t.bottom <= t.see + 1;

await step('Typing a trip on Home', async () => {
  await phone.tap('[role="navigation"] [aria-label="Home"]');
  await sleep(2500);
  await phone.press('/^Back to /').catch(() => {});
  await sleep(2500);
  // Pulling down at the very top makes Chrome reload the page, so only pull when there's something above.
  const above = await phone.eval(() => Math.max(0, ...[...document.querySelectorAll('div')].filter((d) => /(auto|scroll)/.test(getComputedStyle(d).overflowY)).map((d) => d.scrollTop)));
  if (above > 40) phone.swipe(0.3, 0.85, 200);
  await sleep(2500);
  await ready();
  await phone.until(() => !!document.querySelector('[aria-label="Describe your trip"]'), [], 60000);
  phone.shot('home-again');
  await phone.tap('[aria-label="Describe your trip"]');
  await sleep(3500);
  phone.shot('home-keyboard');
  const t = await phone.typing();
  check('The keyboard comes up on Home', phone.keyboardUp(), JSON.stringify(t));
  check('The box you type in stays in view', inView(t), `${t.top} to ${t.bottom} of ${t.see}`);
  const send = await phone.eval(() => document.querySelector('[aria-label="Plan it"]').getBoundingClientRect().bottom - visualViewport.offsetTop);
  check('The send button is above the keyboard', send <= t.see, `${Math.round(send)} of ${t.see}`);
  check('The menu makes room for the keyboard', await phone.eval(() => getComputedStyle(document.querySelector('[role="navigation"][aria-label="Main"]').closest('[data-nav]')).display === 'none'));
  await phone.type('Coorg from 12 to 14 February, 3 of us, veg food, bus is fine');
  await sleep(1500);
  phone.shot('home-typed');
  await phone.press('Plan it');
  await phone.until(() => location.pathname === '/plan', [], 30000);
  await phone.until(() => !/Reading your trip/.test(document.body.innerText) && /Plan my trip/.test(document.body.innerText), [], 40000);
  await sleep(2500);
  phone.shot('plan');
  await note('Plan form');
  for (let i = 0; i < 2; i++) phone.swipe(0.75, 0.25, 350);
  await sleep(1800);
  phone.shot('plan-down');
  const s = await note('Plan form, scrolled');
  check('Plan: the app fills the screen', Math.abs(s.app - s.window) <= 1, `${s.app} of ${s.window}`);
});

let trip = '';
await step('Planning', async () => {
  const name = await phone.eval(() => !!document.querySelector('[placeholder="Your name"]'));
  if (name) {
    await phone.eval(() => document.querySelector('[placeholder="Your name"]').scrollIntoView({ block: 'center' }));
    await phone.tap('[placeholder="Your name"]');
    await sleep(2500);
    const t = await phone.typing();
    phone.shot('plan-name-keyboard');
    check('Plan: the name box stays in view over the keyboard', inView(t), `${t.top} to ${t.bottom} of ${t.see}`);
    await phone.type('QA Phone');
    sh('input keyevent 111');
    await sleep(1200);
  }
  await phone.press('Plan my trip');
  await phone.until(() => location.pathname.startsWith('/planning'), [], 20000);
  await sleep(9000);
  phone.shot('planning');
  await phone.until(() => /^\/trip\/[0-9a-f-]{36}/.test(location.pathname), [], 170000);
  trip = await phone.eval(() => location.pathname.split('/')[2]);
  report.trip = trip;
  await sleep(7000);
  phone.shot('trip');
  const s = await note('Trip');
  check('Trip: the app fills the screen', Math.abs(s.app - s.window) <= 1, `${s.app} of ${s.window}`);
});

const bottomOf = (label) => phone.eval((l) => {
  const e = [...document.querySelectorAll('input,textarea')].find((x) => (x.getAttribute('aria-label') || x.placeholder || '').includes(l));
  return e ? Math.round(e.getBoundingClientRect().bottom) : null;
}, label);

await step('A trip under your thumb', async () => {
  const before = await bottomOf('Ask Trip AI');
  const done = phone.swiping(0.7, 0.3, 4000);
  await sleep(2600);
  phone.shot('trip-finger-down');
  await done;
  await sleep(1500);
  phone.shot('trip-down');
  const s = await note('Trip, scrolled');
  check('Trip: still fills the screen after scrolling', Math.abs(s.app - s.window) <= 1, `${s.app} of ${s.window}`);
  check('Trip: the ask bar stays put', Math.abs((await bottomOf('Ask Trip AI')) - before) <= 60, `${before} then ${await bottomOf('Ask Trip AI')}`);
  for (const t of ['Days', 'Book', 'Money']) {
    await phone.press(t, 'tab');
    await sleep(3500);
    phone.shot(`trip-${t.toLowerCase()}`);
  }
});

const chatBox = '[placeholder="Ask, or tell it what to change"], [placeholder="Message, or start with @trip"]';
/** Where the trip's tabs, the newest message and the message box are on the part of the page you can see. */
const chatView = () => phone.eval((sel) => {
  const up = visualViewport.offsetTop;
  const tab = [...document.querySelectorAll('[role="tab"], [role="link"], a')].find((x) => /^Chat/.test((x.innerText || '').trim()) && x.getBoundingClientRect().width);
  const box = document.querySelector(sel);
  const text = [...document.querySelectorAll('div[dir="auto"]')].filter((x) => x.getBoundingClientRect().height && x.closest('[data-testid="messages"], div') && x.innerText.trim());
  const above = text.filter((x) => x.getBoundingClientRect().bottom <= box.getBoundingClientRect().top && x.getBoundingClientRect().top - up > 60);
  const n = (x) => (x == null ? null : Math.round(x - up));
  return { tabs: n(tab?.getBoundingClientRect().top), lines: above.length, box: n(box.getBoundingClientRect().top), tall: Math.round(box.getBoundingClientRect().height), value: box.value };
}, chatBox);

await step('Chat with the keyboard', async () => {
  await phone.press('/^Chat(,.*)?$/');
  await sleep(3500);
  phone.shot('chat');
  await phone.tap(chatBox);
  await sleep(3500);
  phone.shot('chat-keyboard');
  const t = await phone.typing();
  check('Chat: the box stays in view over the keyboard', inView(t), `${t.top} to ${t.bottom} of ${t.see}`);
  let v = await chatView();
  check('Chat: the trip’s tabs are still there over the keyboard', v.tabs >= 0 && v.tabs < 140, JSON.stringify(v));
  check('Chat: messages are still there over the keyboard', v.lines > 0, String(v.lines));
  await phone.type('What should we pack for Coorg in February? There are three of us and one gets cold easily');
  await sleep(800);
  // The last word goes in through the phone's own keyboard, then its own send key.
  await phone.keys('space', 'h', 'i');
  await sleep(700);
  phone.shot('chat-typed');
  v = await chatView();
  check('Chat: the box grows with a long message', v.tall > 60, `${v.tall} high`);
  check('Chat: the phone’s keyboard writes in the box', / hi ?$/i.test(v.value), v.value.slice(-12));
  await phone.keys('send');
  await sleep(700);
  phone.shot('chat-sent');
  v = await chatView();
  const shown = await phone.eval(() => /one gets cold easily/.test(document.body.innerText));
  check('Chat: the keyboard’s send key sends it', v.value === '' && shown, `left in the box: "${v.value}"`);
  await sleep(1800);
  check('Chat: the keyboard steps aside for the answer', !phone.keyboardUp());
  await sleep(16000);
  phone.shot('chat-answer');
  const over = await phone.eval(() => ({ chip: /New message/.test(document.body.innerText), thinking: /Trip AI is thinking|Next in line/.test(document.body.innerText) }));
  check('Chat: the answer is in view, with nothing left to scroll to', !over.chip, JSON.stringify(over));
  // A message to the group: the keyboard stays, ready for the next one.
  await phone.press('Trip AI', 'switch', 'last');
  await sleep(600);
  await phone.tap(chatBox);
  await sleep(2500);
  await phone.keys('h', 'i');
  await phone.keys('send');
  await sleep(900);
  await phone.keys('o', 'k');
  await sleep(500);
  phone.shot('chat-group');
  v = await chatView();
  check('Chat: after a message to the group the keyboard stays', phone.keyboardUp() && /^ok$/i.test(v.value.trim()), `in the box: "${v.value}"`);
  await phone.press('Send');
  await sleep(1500);
  phone.shot('chat-group-sent');
  check('Chat: Send with a finger keeps it up too', phone.keyboardUp() && (await chatView()).value === '');
  sh('input keyevent 4'); // Back puts the keyboard away
  await sleep(1800);
  phone.shot('chat-keyboard-gone');
  const s = await note('Chat, keyboard gone');
  check('Chat: the app fills the screen again', Math.abs(s.app - s.window) <= 1, `${s.app} of ${s.window}`);
});

await step('Off to another app and back', async () => {
  await phone.eval(() => {
    performance.clearResourceTimings();
    window.__seen = [];
    document.addEventListener('visibilitychange', () => window.__seen.push([document.visibilityState, Math.round(performance.now() / 100) / 10]));
  });
  sh('input keyevent 3');
  await sleep(14000);
  sh('am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.android.chrome/com.google.android.apps.chrome.Main');
  await sleep(7000);
  const got = await phone.eval(() => [performance.getEntriesByType('resource').filter((r) => r.name.includes('/rpc/trip_names')).length, document.visibilityState, window.__seen]);
  phone.shot('back-in-the-app');
  check('Back from another app: the trip is fetched again', got[0] > 0, JSON.stringify(got));
});

await step('A bill with the keyboard', async () => {
  await phone.send('Page.navigate', { url: `${BASE}/trip/${trip}/add-expense` });
  await sleep(4000);
  await ready().catch(() => {});
  await sleep(5000);
  phone.shot('bill');
  await phone.tap('[placeholder="What was it for? Lunch, jeep, tickets…"]');
  await sleep(3000);
  phone.shot('bill-keyboard');
  const t = await phone.typing();
  check('Bill: the box stays in view over the keyboard', inView(t), `${t.top} to ${t.bottom} of ${t.see}`);
  sh('input keyevent 111');
  await sleep(1000);
});

await step('A sheet, and going back', async () => {
  await phone.send('Page.navigate', { url: `${BASE}/plan` });
  await sleep(4000);
  await ready().catch(() => {});
  await sleep(4000);
  await phone.press('/^(Who|Budget)/');
  await sleep(2500);
  phone.shot('sheet');
  const low = await phone.eval(() => {
    const d = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    const b = [...(d?.querySelectorAll('[role="button"],button') ?? [])].filter((x) => x.getBoundingClientRect().height).at(-1);
    return b ? [Math.round(b.getBoundingClientRect().bottom), innerHeight] : null;
  });
  check('Sheet: its last button is clear of the gesture bar', low && low[0] <= low[1] - 24, JSON.stringify(low));
});

await step('A sheet with the keyboard', async () => {
  await phone.send('Page.navigate', { url: `${BASE}/you` });
  await sleep(4000);
  await ready().catch(() => {});
  await sleep(4000);
  await phone.press('Edit name');
  await sleep(1500);
  await phone.tap('[role="dialog"] input');
  await sleep(3000);
  phone.shot('sheet-keyboard');
  const t = await phone.typing();
  check('Sheet: the box stays in view over the keyboard', inView(t), `${t.top} to ${t.bottom} of ${t.see}`);
  const save = await phone.eval(() => {
    const b = [...document.querySelectorAll('[role="dialog"] [role="button"], [role="dialog"] button')].find((x) => /^Save/.test(x.innerText));
    return b ? Math.round(b.getBoundingClientRect().bottom - visualViewport.offsetTop) : null;
  });
  check('Sheet: Save is above the keyboard', save && save <= t.see, `${save} of ${t.see}`);
  sh('input keyevent 111');
  await sleep(1200);
});

await step('Stays', async () => {
  await phone.send('Page.navigate', { url: `${BASE}/trip/${trip}/stays` });
  await sleep(4000);
  await ready().catch(() => {});
  await sleep(9000);
  phone.shot('stays');
  for (let i = 0; i < 3; i++) phone.swipe(0.75, 0.25, 350);
  await sleep(2500);
  phone.shot('stays-down');
  const s = await note('Stays, scrolled');
  check('Stays: the app fills the screen', Math.abs(s.app - s.window) <= 1, `${s.app} of ${s.window}`);
});

await step('A stay, paid with the test card', async () => {
  // Test bookings only: nothing is reserved and no money moves.
  const hotel = await phone.until(() => [...document.querySelectorAll('[role="button"]')].find((b) => b.getAttribute('aria-label') && /\/night/.test(b.innerText))?.getAttribute('aria-label'), [], 40000);
  await phone.press(hotel);
  await phone.until(() => [...document.querySelectorAll('[role="button"]')].some((b) => b.innerText.trim() === 'Choose'), [], 50000);
  await sleep(2500);
  phone.shot('hotel');
  await phone.press('Choose');
  await phone.until(() => /Who's checking in/.test(document.body.innerText), [], 20000);
  await sleep(1500);
  for (const [label, words] of [['Last name', 'Tester'], ['Email for the confirmation', 'qa.tester@example.com'], ['Mobile number', '+919000000000']]) {
    const there = await phone.eval((l) => {
      const e = document.evaluate(`//div[normalize-space(.)="${l}"]/following::input[1]`, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
      document.querySelectorAll('[data-qa]').forEach((x) => x.removeAttribute('data-qa'));
      e?.setAttribute('data-qa', 'now');
      e?.scrollIntoView({ block: 'center' });
      return !!e;
    }, label);
    if (!there) throw new Error(`No box for ${label}`);
    await sleep(900);
    await phone.tap('[data-qa="now"]');
    await sleep(1500);
    await phone.type(words);
    await sleep(400);
  }
  phone.shot('checkout-keyboard');
  const t = await phone.typing();
  check('Checkout: the box stays in view over the keyboard', inView(t), `${t.top} to ${t.bottom} of ${t.see}`);
  if (phone.keyboardUp()) sh('input keyevent 4');
  await sleep(1500);
  phone.shot('checkout-filled');
  await phone.press('Continue to payment');
  await phone.until(() => /Pay and confirm/.test(document.body.innerText), [], 60000);
  const frame = await phone.until(() => {
    const f = [...document.querySelectorAll('#tc-payment iframe')].find((x) => x.getBoundingClientRect().height > 80);
    return f ? Math.round(f.getBoundingClientRect().width) : 0;
  }, [], 60000);
  await sleep(5000);
  await phone.eval(() => document.getElementById('tc-payment').scrollIntoView({ block: 'start' }));
  await sleep(1200);
  phone.shot('card-form');
  const wide = await phone.eval(() => Math.round(document.getElementById('tc-payment').getBoundingClientRect().width));
  check('Card form: as wide as its card', frame >= wide * 0.9, `${frame} of ${wide}`);
  const at = async (name) => {
    const f = await phone.inFrames((k) => {
      const e = document.querySelector(`input[name="${k}"]`);
      const b = e?.getBoundingClientRect();
      return b && b.width ? [b.left, b.top, b.width, b.height, innerWidth] : null;
    }, name);
    if (!f) return null;
    const h = await phone.eval(() => {
      const b = [...document.querySelectorAll('#tc-payment iframe')].find((x) => x.getBoundingClientRect().height > 80).getBoundingClientRect();
      return [b.left, b.top, b.width];
    });
    return { x: h[0] + f[0] + f[2] / 2, y: h[1] + f[1] + f[3] / 2, w: Math.round(f[2]) };
  };
  console.log('frames', JSON.stringify([...phone.frames.values()].map((u) => u.slice(0, 90))));
  const number = await at('number');
  check('Card form: the card number box is wide enough to read', number && number.w >= 200, JSON.stringify(number));
  for (const [name, digits] of [['number', '4242424242424242'], ['expiry', '1230'], ['cvc', '123'], ['postalCode', '560001']]) {
    const spot = await at(name);
    if (!spot) continue;
    await phone.finger(spot.x, spot.y);
    await sleep(1800);
    sh(`input text ${digits}`);
    await sleep(900);
    if (name === 'number') phone.shot('card-keyboard');
  }
  if (phone.keyboardUp()) sh('input keyevent 4');
  await sleep(1500);
  phone.shot('card-filled');
  await phone.press('/^Pay /');
  await phone.until(() => location.pathname.includes('/stay/done') && /booking confirmed|Booked|go through/i.test(document.body.innerText), [], 120000);
  await sleep(2500);
  phone.shot('stay-booked');
  const said = await phone.eval(() => document.body.innerText.slice(0, 260));
  check('Stay: the test booking is confirmed on the phone', /booking confirmed|Booked/i.test(said) && !/didn.t go through/i.test(said), said.replace(/\s+/g, ' '));
});

save();
const bad = report.checks.filter((c) => !c.ok).length;
fs.writeFileSync(path.join(OUT, 'summary.md'), [`# Android phone: ${report.checks.length - bad}/${report.checks.length} checks, ${report.problems.length} steps failed`, '', '```', JSON.stringify(report.phone), '```', '', ...report.checks.map((c) => `- ${c.ok ? 'ok' : '**FAIL**'} ${c.name}${c.detail ? ` (${c.detail})` : ''}`), ...report.problems.map((p) => `- **step failed** ${p.step}: ${p.error}`)].join('\n'));
process.exit(0);
