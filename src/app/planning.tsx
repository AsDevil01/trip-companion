import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Hero, shadow } from '@/components/photo';
import { Button, Card, Col, Row, Screen, Skeleton, T } from '@/components/ui';
import { planTrip } from '@/lib/api';
import { track } from '@/lib/analytics';
import { range } from '@/lib/format';
import { themeForPlace } from '@/lib/ideas';
import { takePendingPlan } from '@/lib/pending';
import { niceError } from '@/lib/supabase';
import type { PlanRequest } from '@/lib/types';
import { useTheme } from '@/theme';

const STEPS = ['Reading what you asked', 'Route from your city', 'Stays near the plan', 'Day-by-day plan', 'Costs and bookings'];

export default function Planning() {
  const { c, dark } = useTheme();
  const [req] = useState<PlanRequest | null>(() => takePendingPlan());
  const [step, setStep] = useState(0);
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
    const t0 = Date.now();
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 4500);
    planTrip(req)
      .then(({ trip_id }) => {
        track('plan_ready', { seconds: Math.round((Date.now() - t0) / 1000) });
        router.replace(`/trip/${trip_id}`);
      })
      .catch((e) => {
        const msg = niceError(e);
        track('plan_failed', { reason: msg.slice(0, 80) });
        setError(msg);
      })
      .finally(() => clearInterval(timer));
    return () => clearInterval(timer);
  }, [req, attempt]);

  if (!req) return null;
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
      <Card gap={12} style={{ marginTop: -34, padding: 16, ...shadow(dark ? 0.4 : 0.12) }}>
        <Row gap={8}>
          <Icon name="sparkles" size={20} color={c.aiIcon} />
          <T v="title">{error ? 'That didn’t work' : 'Building your plan…'}</T>
        </Row>
        {error ? (
          <Col gap={10}>
            <T v="body">{error}</T>
            <Button label="Try again" icon="refresh" grow={false} onPress={() => setAttempt((a) => a + 1)} />
            <Button label="Change what I asked" kind="secondary" grow={false} onPress={() => router.back()} />
          </Col>
        ) : (
          <Col gap={8}>
            {STEPS.map((s, i) => (
              <Row key={s} gap={8}>
                {i < step ? (
                  <Icon name="check" size={15} color={c.success} />
                ) : (
                  <View style={{ width: 15, height: 15, borderRadius: 8, borderWidth: 1.5, borderColor: i === step ? c.action : c.borderStrong }} />
                )}
                <T v="caption" c={i <= step ? 'text' : 'textSecondary'}>
                  {s}
                </T>
              </Row>
            ))}
          </Col>
        )}
      </Card>
      {!error ? (
        <>
          {[0.45, 0.7, 0.35].map((w, i) => (
            <Card key={i} gap={8}>
              <Skeleton w={`${Math.round(w * 100)}%` as `${number}%`} h={10} />
              <Skeleton w={`${Math.round((w + 0.25) * 100)}%` as `${number}%`} h={13} />
            </Card>
          ))}
          <T v="caption" c="textSecondary" center>
            Usually under a minute. You can change anything after.
          </T>
        </>
      ) : null}
    </Screen>
  );
}
