import { useEffect, useState } from 'react';

import { Back, Button, Card, Col, ListRow, Notice, Row, Screen, Skeleton, T, Toggle, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { DEFAULT_PREFS, PushState, pushState, reminderPrefs, ReminderPrefs, saveReminderPrefs, sendTestReminder, turnOffPush, turnOnPush } from '@/lib/push';

const KINDS: { key: keyof ReminderPrefs; title: string; sub: string }[] = [
  { key: 'go', title: 'Who’s in', sub: 'The day before a deadline if you haven’t answered, and when a trip is on' },
  { key: 'day', title: 'Each trip morning', sub: "7:30 AM: the day's first stop and how many there are" },
  { key: 'travel', title: 'Before you travel', sub: 'About 45 minutes before a bus, train or flight leaves' },
  { key: 'packing', title: 'Packing', sub: '2 days before you leave, and the evening before if it isn’t done' },
  { key: 'settle', title: 'Settle up', sub: 'The morning after a trip, if you owe or are owed money' },
];

// Phone reminders: turn them on for this phone and pick which ones.
export default function Reminders() {
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [prefs, setPrefs] = useState<ReminderPrefs>(DEFAULT_PREFS);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([pushState().catch(() => 'unsupported' as PushState), reminderPrefs().catch(() => DEFAULT_PREFS)]).then(([s, p]) => {
      if (!live) return;
      setState(s);
      setPrefs(p);
    });
    return () => {
      live = false;
    };
  }, []);

  const on = async () => {
    setBusy(true);
    try {
      const s = await turnOnPush();
      setState(s);
      track('reminders_on', { result: s });
      if (s === 'on') toast('Reminders are on for this phone');
      else if (s === 'blocked') toast('Notifications are blocked for this site in your browser settings');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const off = async () => {
    setBusy(true);
    try {
      setState(await turnOffPush());
      track('reminders_off');
      toast('Reminders are off for this phone');
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    try {
      const r = await sendTestReminder();
      track('reminders_test', { sent: r.sent });
      toast(r.sent ? 'Sent. It should show on this phone in a few seconds.' : 'It couldn’t be sent. Try turning reminders off and on again.');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const flip = async (key: keyof ReminderPrefs, v: boolean) => {
    const next = { ...prefs, [key]: v };
    setPrefs(next);
    try {
      await saveReminderPrefs(next);
      track('reminder_kind_changed', { key, on: v });
    } catch (e) {
      setPrefs(prefs);
      toast((e as Error).message);
    }
  };

  return (
    <Screen>
      <Back label="You" href="/you" />
      <Col gap={4}>
        <T v="display">Reminders</T>
        <T v="caption" c="textSecondary">
          A nudge on this phone when something on your trip needs you. Nothing else, and never ads.
        </T>
      </Col>

      {state === null ? (
        <Card>
          <Skeleton w="60%" h={18} />
          <Skeleton w="80%" h={12} />
        </Card>
      ) : state === 'ios-home' ? (
        <Card gap={8}>
          <T v="bodyStrong">Add the app to your Home Screen first</T>
          <T v="caption" c="textSecondary">
            On iPhone, reminders work once Trip Companion is on your Home Screen. In Safari, tap Share, then Add to Home Screen, then open the app from there and come back to this page.
          </T>
        </Card>
      ) : state === 'unsupported' ? (
        <Notice icon="info">This browser can’t show reminders. Chrome on Android, or Safari on an iPhone with the app on the Home Screen, can.</Notice>
      ) : (
        <Card gap={10}>
          <Row between>
            <Col gap={1} style={{ flex: 1 }}>
              <T v="bodyStrong">Reminders on this phone</T>
              <T v="caption" c="textSecondary">
                {state === 'on' ? 'On. Each phone you use is turned on separately.' : state === 'blocked' ? 'Notifications are blocked for this site. Allow them in your browser’s site settings, then come back.' : 'Off'}
              </T>
            </Col>
            {state === 'blocked' ? null : <Toggle on={state === 'on'} onChange={(v) => (busy ? null : v ? on() : off())} label="Reminders on this phone" />}
          </Row>
          {state === 'on' ? <Button label="Send a test reminder" icon="bell" kind="secondary" grow={false} loading={busy} onPress={test} /> : null}
          {state === 'off' ? <Button label="Turn on reminders" icon="bell" grow={false} loading={busy} onPress={on} /> : null}
        </Card>
      )}

      <Card gap={0} style={{ paddingVertical: 2 }}>
        {KINDS.map((k, i) => (
          <ListRow key={k.key} title={k.title} sub={k.sub} right={<Toggle on={prefs[k.key]} onChange={(v) => flip(k.key, v)} label={k.title} />} last={i === KINDS.length - 1} />
        ))}
      </Card>
      <T v="caption" c="textSecondary">
        Times are India time. Everyone on a trip gets their own reminders on the phones they turned on.
      </T>
    </Screen>
  );
}
