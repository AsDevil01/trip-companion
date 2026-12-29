import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Seam, SkyButton, useSky } from '@/components/TripHead';
import { Button, Col, Lamps, T } from '@/components/ui';
import { World } from '@/components/World';
import { track } from '@/lib/analytics';
import { fitTrip, planTrip } from '@/lib/api';
import { useChrome } from '@/lib/chrome';
import { compactRange } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { takePendingFit, takePendingPlan } from '@/lib/pending';
import { niceError } from '@/lib/supabase';
import type { PlanRequest } from '@/lib/types';
import { sceneFor } from '@/lib/world/match';
import { whereIs } from '@/lib/world/where';

const FIRST = 'Reading what you asked';
const STEPS = [FIRST, 'Finding the way there', 'Looking for stays', 'Filling in the days', 'Adding up the costs'];
// When each step starts (seconds). Plans usually take 12–35 s, so the last step waits for the real answer.
const AT = [0, 2, 7, 13, 22];

/** The place goes up piece by piece while the plan is made; the last piece stands up when it's ready. */
export default function Planning() {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  // Either a new trip, or a plan for a trip people have already answered for.
  const [job] = useState(() => takePendingFit());
  const [req] = useState<PlanRequest | null>(() => (job ? { destination: job.destination, start_city: job.start_city, start_date: job.start_date, end_date: job.end_date, travellers: job.travellers, who: 'friends', length: 'weekend' } : takePendingPlan()));
  const [step, setStep] = useState(0);
  const [built, setBuilt] = useState(0.04);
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
    // Quick at first, then slower, and never quite finished until the plan is.
    const rise = setInterval(() => setBuilt(0.04 + 0.86 * (1 - Math.exp(-(Date.now() - t0) / 11_000))), 600);
    const stop = () => {
      timers.forEach(clearTimeout);
      clearInterval(rise);
    };
    (job ? fitTrip(job) : planTrip(req))
      .then(({ trip_id }) => {
        track('plan_ready', { seconds: Math.round((Date.now() - t0) / 1000) });
        haptic.success();
        // Everything stands up and the lamps are all lit, then the trip opens.
        setStep(STEPS.length);
        setBuilt(1);
        setTimeout(() => router.replace(`/trip/${trip_id}?fresh=1`), 1150);
      })
      .catch((e) => {
        const msg = niceError(e);
        track('plan_failed', { reason: msg.slice(0, 80) });
        setError(msg);
      })
      .finally(stop);
    return stop;
  }, [req, job, attempt]);

  const place = req?.destination?.trim() || '';
  const typed = req?.text ?? '';
  const w = useMemo(() => {
    if (place) return whereIs(place, null, typed);
    const m = sceneFor(typed);
    return whereIs(m.word ?? 'Somewhere good', null, typed);
  }, [place, typed]);
  const { ground, top } = useSky(w.at);
  useChrome(top);
  if (!req) return null;

  const panel = error ? 300 : 236;
  const picture = Math.max(300, height - panel - insets.bottom);
  const wide = width >= 760;
  const done = step >= STEPS.length;

  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <World
          id={w.id}
          place={place || w.name}
          name={place ? w.say : 'Somewhere good'}
          local={place ? w.local : undefined}
          at={w.at}
          height={picture}
          build={built}
          lit={step / STEPS.length}
          roof={1 - (insets.top + 58) / picture}
          note={!w.own}
          label={`${place ? w.say : 'Your trip'} going up piece by piece while the plan is made`}
        />
        <Seam colour={ground} />
        <View style={{ position: 'absolute', top: insets.top + 12, left: 14 }}>
          <SkyButton icon="arrow-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan'))} />
        </View>
        <View style={{ width: '100%', maxWidth: wide ? 560 : undefined, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20 + insets.bottom, gap: 14 }}>
          {error ? (
            <Col gap={12}>
              <Col gap={3}>
                <T v="title" c="#FFFFFF" style={{ fontSize: 24, lineHeight: 29 }}>
                  That didn’t work
                </T>
                <T c="#D5DEEE">{error}</T>
              </Col>
              <Button label="Try again" icon="refresh" kind="amber" grow={false} onPress={() => setAttempt((a) => a + 1)} />
              <Button label={job ? 'Back to the trip' : 'Change what I asked'} kind="secondary" grow={false} onPress={() => (router.canGoBack() ? router.back() : router.replace(job ? `/trip/${job.trip_id}` : '/plan'))} />
            </Col>
          ) : (
            <>
              <Lamps done={step} total={STEPS.length} style={{ height: 18 }} />
              <View accessibilityLiveRegion="polite" style={{ gap: 3, minHeight: 74 }}>
                <T v="title" c="#FFFFFF" style={{ fontSize: 26, lineHeight: 31 }}>
                  {done ? 'Your plan is ready' : job && !step ? 'Reading what everyone answered' : STEPS[step]}
                </T>
                <T c="#D5DEEE" style={{ fontSize: 16, lineHeight: 21 }}>
                  {done ? 'Opening it now' : job && !step ? 'It stays private: the plan fits, and that’s all it says' : detail(step, req)}
                </T>
              </View>
              <T v="caption" c="#A9B7D2">
                {slow ? 'The free AI is busy right now; it keeps trying for up to two minutes.' : `${[compactRange(req.start_date, req.end_date), `${req.travellers} ${req.travellers === 1 ? 'person' : 'people'}`, `from ${req.start_city}`].filter(Boolean).join(', ')}. Usually under a minute, and you can change anything after.`}
              </T>
            </>
          )}
        </View>
      </ScrollView>
    </View>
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
      return 'And making your booking checklist';
  }
}
