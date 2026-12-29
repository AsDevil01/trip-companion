import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Dates, toWindows } from '@/components/Gather';
import { Terms } from '@/components/Go';
import { Icon } from '@/components/Icon';
import { PlaceHead } from '@/components/TripHead';
import { Button, Card, Chip, Col, Field, Row, Screen, SectionTitle, Sheet, T, useToast } from '@/components/ui';
import { startTrip } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateChoices } from '@/lib/dates';
import { askGroup, deadlines, firstWindows } from '@/lib/go';
import { haptic } from '@/lib/haptics';
import { CITIES } from '@/lib/ideas';
import { useTheme } from '@/theme';

/** Ask friends first: no place and no dates yet, only which weekends could work, how many have to say yes, and by when. */
export default function AskFriends() {
  const { user, profile, setName } = useAuth();
  const { c } = useTheme();
  const toast = useToast();
  const [city, setCity] = useState<string | null>(null);
  const from = city ?? profile?.home_city ?? 'Bengaluru';
  const [people, setPeople] = useState(4);
  const [need, setNeed] = useState<number | null>(null);
  const times = useMemo(() => deadlines(null), []);
  const [pick, setPick] = useState(1);
  const [picked, setPicked] = useState(() => firstWindows(dateChoices(null, null, undefined, 10)));
  const [name, setNameText] = useState('');
  const [cities, setCities] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const howMany = Math.min(need ?? Math.max(2, people - 1), people);

  const go = async () => {
    if (!user) return;
    setBusy(true);
    try {
      if (!profile?.name && name.trim()) await setName(name.trim());
      const id = await startTrip({ title: 'Our next trip', start_city: from, travellers: people, owner: user.id });
      await askGroup(id, howMany, times[Math.min(pick, times.length - 1)].at, toWindows(picked));
      haptic.success();
      router.replace(`/trip/${id}/invite` as never);
    } catch (e) {
      toast((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen bleed>
      <PlaceHead
        place="Somewhere good"
        title="A trip that fits everyone"
        line="No place yet, no dates yet. Friends say yes, tick the weekends they can make and set a budget in private. Trip AI finds three trips all of you can make and afford."
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />

      <SectionTitle>How many of you?</SectionTitle>
      <Card flat style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
        <T style={{ fontSize: 16, lineHeight: 21 }}>People, with you</T>
        <Row gap={15}>
          <Step icon="minus" label="Fewer people" off={people <= 2} onPress={() => setPeople(people - 1)} />
          <T v="display" style={{ fontSize: 30, lineHeight: 34, minWidth: 26, textAlign: 'center' }}>
            {String(people)}
          </T>
          <Step icon="plus" label="More people" off={people >= 20} onPress={() => setPeople(people + 1)} />
        </Row>
      </Card>
      <Terms need={howMany} onNeed={(n) => setNeed(Math.min(n, people))} times={times} pick={pick} onPick={setPick} />

      <SectionTitle>Which dates could work?</SectionTitle>
      <T c="textSecondary" style={{ marginTop: -8, fontSize: 15, lineHeight: 21 }}>
        Friends pick from the ones you tick. More dates, better odds.
      </T>
      <Card gap={0} style={{ paddingVertical: 4 }}>
        <Dates picked={picked} onChange={setPicked} />
      </Card>

      <Pressable accessibilityRole="button" accessibilityLabel={`Starting from ${from}. Change`} onPress={() => setCities(true)}>
        <Row gap={10} style={{ paddingVertical: 6 }}>
          <Icon name="map-pin" size={19} color={c.textSecondary} />
          <T style={{ flex: 1, fontSize: 16, lineHeight: 21 }}>{`Starting from ${from}`}</T>
          <T v="label" c="link" style={{ fontSize: 15 }}>
            Change
          </T>
        </Row>
      </Pressable>
      {!profile?.name ? <Field label="Your name, so friends know who’s asking" value={name} onChangeText={setNameText} placeholder="Your name" maxLength={40} /> : null}
      <Button label="Make the link" grow={false} disabled={!picked.length || !user} loading={busy} onPress={go} />
      <T v="caption" c="textSecondary" center>
        You send it on WhatsApp next. Friends need no app and no sign-up.
      </T>

      <Sheet visible={cities} onClose={() => setCities(false)} title="Where do you start from?">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CITIES.map((x) => (
            <Chip
              key={x}
              label={x}
              selected={x === from}
              onPress={() => {
                setCity(x);
                setCities(false);
              }}
            />
          ))}
        </View>
        <Col gap={8}>
          <Field label="Or another city" value={typed} onChangeText={setTyped} placeholder="Mysuru" maxLength={40} />
          <Button
            label="Use it"
            kind="secondary"
            grow={false}
            disabled={!typed.trim()}
            onPress={() => {
              setCity(typed.trim());
              setCities(false);
            }}
          />
        </Col>
      </Sheet>
    </Screen>
  );
}

function Step({ icon, label, onPress, off }: { icon: 'plus' | 'minus'; label: string; onPress: () => void; off: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={off} style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1.4, borderColor: c.borderStrong, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}>
      <Icon name={icon} size={18} color={c.text} />
    </Pressable>
  );
}
