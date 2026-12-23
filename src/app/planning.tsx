import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Globe } from '@/components/Globe';
import { Icon } from '@/components/Icon';
import { Icon3D, type Icon3DName } from '@/components/Icon3D';
import { Hero, shadow } from '@/components/photo';
import { Button, Card, Col, Row, Screen, T } from '@/components/ui';
import { planTrip } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { track } from '@/lib/analytics';
import { range } from '@/lib/format';
import { themeForPlace } from '@/lib/ideas';
import { motionTag } from '@/lib/motion';
import { placeAt, placeIn } from '@/lib/places';
import { takePendingPlan } from '@/lib/pending';
import { niceError } from '@/lib/supabase';
import type { PlanRequest } from '@/lib/types';
import { useTheme } from '@/theme';

const STEPS = ['Reading what you asked', 'Route from your city', 'Stays near the plan', 'Day-by-day plan', 'Costs and bookings'];
const STEP_ICON: Icon3DName[] = ['compass', 'bus', 'hotel', 'calendar', 'money'];
// When each step starts (seconds). Plans usually take 12–35 s, so the last step waits for the real answer.
const AT = [0, 2, 7, 13, 22];

export default function Planning() {
  const { c, dark } = useTheme();
  const [req] = useState<PlanRequest | null>(() => takePendingPlan());
  const [step, setStep] = useState(0);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);

  useEffect(() => {
    if (!req) {
      router.replace('/plan');
      return;
    }
    if (started.current === attempt) return;
    started.current = attempt;
    setError(null);
    setStep(0);
    setSlow(false);
    const t0 = Date.now();
    const timers = [...AT.slice(1).map((sec, i) => setTimeout(() => setStep(i + 1), sec * 1000)), setTimeout(() => setSlow(true), 45_000)];
    const timer = { clear: () => timers.forEach(clearTimeout) };
    planTrip(req)
      .then(({ trip_id }) => {
        track('plan_ready', { seconds: Math.round((Date.now() - t0) / 1000) });
        haptic.success();
        router.replace(`/trip/${trip_id}?fresh=1`);
      })
      .catch((e) => {
        const msg = niceError(e);
        track('plan_failed', { reason: msg.slice(0, 80) });
        setError(msg);
      })
      .finally(() => timer.clear());
    return () => timer.clear();
  }, [req, attempt]);

  if (!req) return null;
  const from = placeAt(req.start_city);
  const to = placeAt(req.destination) ?? placeIn(req.text);
  const modeIcon: Icon3DName = req.modes?.[0] === 'train' ? 'train' : req.modes?.[0] === 'flight' ? 'airplane' : req.modes?.[0] === 'drive' ? 'car' : 'bus';
  const progress = error ? 0 : Math.min(0.92, (step + 0.6) / STEPS.length);
  const title = req.destination ? `${req.destination}` : req.text ? 'Your trip' : 'A trip for you';

  return (
    <Screen>
      <Hero place={req.destination ?? null} theme={themeForPlace(req.destination ?? req.text ?? '')} height={250}>
        <T v="label" c="rgba(255,255,255,0.85)">
          {[range(req.start_date, req.end_date), `${req.travellers} ${req.travellers === 1 ? 'person' : 'people'}`, `from ${req.start_city}`].filter(Boolean).join(' · ')}
        </T>
        <T v="display" c="#FFFFFF" style={{ fontSize: 30, lineHeight: 36, marginBottom: 28 }}>
          {title}
        </T>
      </Hero>
      <Card gap={14} style={{ marginTop: -34, padding: 16, overflow: 'hidden', ...shadow(dark ? 0.4 : 0.12) }}>
        <Row gap={10}>
          <Icon3D name={error ? 'map' : 'sparkles'} size={30} float={error ? undefined : 0} pop />
          <T v="title" style={{ flex: 1 }}>
            {error ? 'That didn’t work' : 'Building your plan…'}
          </T>
        </Row>
        {error ? null : (
          // How far along it is: the bar grows with each step.
          <View style={{ height: 4, borderRadius: 2, backgroundColor: c.segTrack, overflow: 'hidden' }}>
            <View
              style={[
                { height: 4, width: '100%', borderRadius: 2, backgroundColor: c.action, transformOrigin: 'left' as never, transform: [{ scaleX: progress }] },
                { transitionProperty: 'transform', transitionDuration: '900ms', transitionTimingFunction: 'var(--spring)' } as object,
              ]}
            />
          </View>
        )}
        {error ? (
          <Col gap={10}>
            <T v="body">{error}</T>
            <Button label="Try again" icon="refresh" grow={false} onPress={() => setAttempt((a) => a + 1)} />
            <Button label="Change what I asked" kind="secondary" grow={false} onPress={() => router.back()} />
          </Col>
        ) : (
          <Col gap={12}>
            {STEPS.map((s, i) => {
              const done = i < step;
              const now = i === step;
              return (
                <Row key={s} gap={12} style={{ opacity: i > step ? 0.45 : 1 }}>
                  <View style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
                    {now ? <View {...motionTag({ breathe: '' })} style={{ position: 'absolute', width: 38, height: 38, borderRadius: 19, backgroundColor: c.ai }} /> : null}
                    <Icon3D key={now ? 'now' : done ? 'done' : 'wait'} name={i === 1 ? modeIcon : STEP_ICON[i]} size={now ? 32 : 26} float={now ? 0 : undefined} pop={now} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v={now ? 'bodyStrong' : 'caption'} c={i <= step ? 'text' : 'textSecondary'}>
                      {s}
                    </T>
                    {now ? (
                      <T v="label" c="textSecondary">
                        {detail(i, req)}
                      </T>
                    ) : null}
                  </View>
                  {done ? (
                    <View {...motionTag({ check: '' })} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="check" size={13} color="#FFFFFF" strokeWidth={3} />
                    </View>
                  ) : null}
                </Row>
              );
            })}
          </Col>
        )}
      </Card>
      {!error ? (
        <>
          {from || to ? (
            // The route on a real globe: from your city to where you're going.
            <Card gap={4} style={{ alignItems: 'center', paddingVertical: 12, overflow: 'hidden' }}>
              <Globe size={250} dark={dark} home={from} places={to ? [{ at: to }] : []} focus={to ?? from} spin={!to} />
              <T v="label" c="textSecondary" center>
                {[req.start_city, req.destination].filter(Boolean).join('  →  ')}
              </T>
            </Card>
          ) : null}
          <T v="caption" c="textSecondary" center>
            {slow ? 'The free AI is busy right now; it keeps trying for up to two minutes.' : 'Usually under a minute. You can change anything after.'}
          </T>
        </>
      ) : null}
    </Screen>
  );
}

/** A line on what each step is doing, in the person's terms. */
function detail(i: number, req: PlanRequest): string {
  const from = req.start_city || 'your city';
  const where = req.destination || 'the best place for you';
  switch (i) {
    case 0:
      return `${req.travellers} ${req.travellers === 1 ? 'person' : 'people'}${req.budget_per_person ? `, about ₹${req.budget_per_person.toLocaleString('en-IN')} each` : ''}`;
    case 1:
      return `Comparing flights, trains, buses and driving from ${from}`;
    case 2:
      return `Budget, mid-range and nicer stays in ${where}`;
    case 3:
      return 'Times, meals and travel between places';
    default:
      return 'Adding it up and making your booking checklist';
  }
}
