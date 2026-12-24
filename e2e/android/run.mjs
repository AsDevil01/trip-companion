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

const atBottom = (s) => Math.abs(s.menuBottom - s.window) <= 1;
const ready = () => phone.until(() => document.body?.classList.contains('tc-ready') && !!document.querySelector('[role="navigation"][aria-label="Main"]'), [], 120000);

await step('Home opens', async () => {
  await phone.open(`${BASE}/`);
  await ready();
  await phone.eval(() => localStorage.setItem('consent.v1', 'false'));
  await phone.send('Page.reload');
  await sleep(2000);
  await ready();
  await sleep(6000);
  const s = await note('Home, address bar showing');
  phone.shot('home');
  check('The menu sits at the bottom edge when Home opens', atBottom(s), `${s.menuBottom} of ${s.window}`);
});

await step('The address bar slides away', async () => {
  const done = phone.swiping(0.75, 0.35, 5000);
  await sleep(3400);
  phone.shot('finger-still-down');
  await done;
  await sleep(1500);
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

save();
const bad = report.checks.filter((c) => !c.ok).length;
fs.writeFileSync(path.join(OUT, 'summary.md'), [`# Android phone: ${report.checks.length - bad}/${report.checks.length} checks, ${report.problems.length} steps failed`, '', '```', JSON.stringify(report.phone), '```', '', ...report.checks.map((c) => `- ${c.ok ? 'ok' : '**FAIL**'} ${c.name}${c.detail ? ` (${c.detail})` : ''}`), ...report.problems.map((p) => `- **step failed** ${p.step}: ${p.error}`)].join('\n'));
process.exit(0);
