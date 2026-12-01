import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Card, Chip, Col, Row, Screen, SectionTitle, Sheet, T } from '@/components/ui';
import { myTrips } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { compactRange, isoDay, nextWeekend, range } from '@/lib/format';
import { CITIES, ideasFrom } from '@/lib/ideas';
import type { Trip } from '@/lib/types';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

export default function Discover() {
  const { c, trip: themeOf } = useTheme();
  const { profile, setHomeCity, problem } = useAuth();
  const city = profile?.home_city || 'Bengaluru';
  const [text, setText] = useState('');
  const [length, setLength] = useState<'weekend' | 'short' | 'week'>('weekend');
  const [pickCity, setPickCity] = useState(false);
  const [next, setNext] = useState<Trip | null>(null);
  const [weekendStart, weekendEnd] = nextWeekend();

  useFocusEffect(
    useCallback(() => {
      const today = isoDay(new Date());
      myTrips()
        .then((ts) => setNext(ts.find((t) => !t.end_date || t.end_date >= today) ?? null))
        .catch(() => {});
    }, []),
  );

  const go = (params: Record<string, string>) => router.push({ pathname: '/plan', params: { length, ...params } });
  const all = ideasFrom(city);
  const longer = all.filter((i) => i.length !== 'weekend');
  const ideas = length === 'weekend' ? all.filter((i) => i.length === 'weekend') : longer.length ? longer : all;

  return (
    <Screen>
      <Row between>
        <T v="display">Where next?</T>
        <Pressable onPress={() => setPickCity(true)} accessibilityRole="button" accessibilityLabel={`Starting from ${city}. Change city`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.card, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: c.border }}>
          <Icon name="map-pin" size={14} color={c.text} />
          <T v="caption">{city}</T>
        </Pressable>
      </Row>
      {problem ? (
        <Card gap={8}>
          <T v="bodyStrong">{"Can't connect right now"}</T>
          <T v="caption" c="textSecondary">
            {problem}
          </T>
          <Button
            label="Try again"
            kind="secondary"
            grow={false}
            onPress={() => {
              if (typeof window !== 'undefined') window.location.reload();
            }}
          />
        </Card>
      ) : null}

      {next ? (
        <Card onPress={() => router.push(`/trip/${next.id}`)} style={{ borderLeftWidth: 4, borderLeftColor: themeOf(next.theme).accent }}>
          <T v="caption" c="textSecondary">
            Your next trip
          </T>
          <Row between>
            <T v="bodyStrong">{next.title}</T>
            <T v="caption" c="textSecondary">
              {compactRange(next.start_date, next.end_date)}
            </T>
          </Row>
        </Card>
      ) : null}

      <Card gap={10}>
        <T v="bodyStrong">Plan a trip</T>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: 1.5, borderColor: c.accentBorder, borderRadius: 14, padding: 12 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Type it: 4 friends, Coorg, next weekend, veg food, bus is fine"
            placeholderTextColor={c.textSecondary}
            style={[type.body, { flex: 1, color: c.text, minHeight: 64, textAlignVertical: 'top', outlineStyle: 'none' } as object]}
          />
        </View>
        <Row gap={6} wrap>
          {(
            [
              ['weekend', 'Weekend'],
              ['short', '4–6 days'],
              ['week', 'A week+'],
            ] as const
          ).map(([v, l]) => (
            <Chip key={v} label={l} selected={length === v} onPress={() => setLength(v)} />
          ))}
        </Row>
        <Button
          label={text.trim() ? 'Plan it' : 'Pick options instead'}
          icon={text.trim() ? 'sparkles' : undefined}
          kind={text.trim() ? 'primary' : 'secondary'}
          grow={false}
          onPress={() => {
            track('discover_plan_tapped', { typed: !!text.trim(), length });
            go(text.trim() ? { text: text.trim() } : {});
          }}
        />
      </Card>

      <SectionTitle>{length === 'weekend' ? `This weekend · ${range(weekendStart, weekendEnd)}` : `Longer trips from ${city}`}</SectionTitle>
      <Col gap={8}>
        {ideas.map((i) => (
          <Card
            key={i.place}
            onPress={() => {
              track('idea_tapped', { place: i.place, city });
              go({ destination: i.place, length: i.length });
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: themeOf(i.theme).far, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={i.theme === 'beach' ? 'sun' : i.theme === 'heritage' ? 'home' : 'compass'} size={20} color={themeOf(i.theme).accent} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <T v="bodyStrong">{i.place}</T>
              <T v="caption" c="textSecondary">
                {i.line}
              </T>
            </View>
            <Icon name="chevron-right" size={16} color={c.textSecondary} />
          </Card>
        ))}
        {!ideas.length ? (
          <T v="caption" c="textSecondary">
            Type a place above and the AI will plan it from {city}.
          </T>
        ) : null}
      </Col>

      <Sheet visible={pickCity} onClose={() => setPickCity(false)} title="Where do you start from?">
        <Row gap={6} wrap>
          {CITIES.map((cty) => (
            <Chip
              key={cty}
              label={cty}
              selected={cty === city}
              onPress={() => {
                setHomeCity(cty);
                setPickCity(false);
                track('home_city_set', { city: cty });
              }}
            />
          ))}
        </Row>
        <T v="caption" c="textSecondary">
          Not listed? Type your city when you plan a trip.
        </T>
      </Sheet>
    </Screen>
  );
}
