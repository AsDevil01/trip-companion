// Choosing where to stay, on the stay's own booking screen: real hotels only. People put a few aside, the group votes,
// and one becomes the trip's pick. Booking it happens on a real booking site.
import { router } from 'expo-router';
import { Pressable, View, ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { Photo, PressScale } from '@/components/photo';
import { Button, Col, Row, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { inr, placeName } from '@/lib/format';
import type { Booking, StayOption, Trip } from '@/lib/types';
import { useTheme } from '@/theme';

export const openStay = (trip: Trip, b: Booking, s: StayOption) =>
  router.push({ pathname: '/trip/[id]/stay/[hid]', params: { id: trip.id, hid: s.id!, bid: b.id, rooms: String(s.rooms) } } as never);

/** One hotel put aside: its photo, rating and guide price, with a way to choose it or let it go. */
function Shortlisted({ trip, b, s, picked, canPost, onPick, onDrop }: { trip: Trip; b: Booking; s: StayOption; picked: boolean; canPost: boolean; onPick: () => void; onDrop: () => void }) {
  const { c } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 10, overflow: 'hidden', borderWidth: 1.5, borderColor: picked ? c.accentBorder : 'transparent' }, { boxShadow: c.cardShadow } as ViewStyle]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${s.name}`} onPress={() => openStay(trip, b, s)}>
        <Photo uri={s.photo ?? null} place={s.photo ? null : trip.destination} theme={trip.theme} style={{ width: 104, minHeight: 118, flex: 1 }} />
      </Pressable>
      <View style={{ flex: 1, padding: 12, gap: 4 }}>
        <Row gap={8} center={false}>
          <T v="bodyStrong" lines={2} style={{ flex: 1 }}>
            {s.name}
          </T>
          {canPost ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Take ${s.name} off the list`} hitSlop={8} onPress={onDrop}>
              <Icon name="x" size={16} color={c.mute} />
            </Pressable>
          ) : null}
        </Row>
        <T v="caption" c="textSecondary">
          {[s.rating ? `${(s.rating > 5 ? s.rating : s.rating * 2).toFixed(1)} rating` : null, `about ${inr(s.price_per_night)} a room a night`].filter(Boolean).join(', ')}
        </T>
        {picked ? (
          <Row gap={5} style={{ marginTop: 'auto' }}>
            <Icon name="check" size={14} color={c.link} />
            <T v="label" c="link">
              Your pick
            </T>
          </Row>
        ) : canPost ? (
          <Row gap={14} style={{ marginTop: 'auto' }}>
            <Pressable accessibilityRole="button" onPress={onPick} hitSlop={8}>
              <T v="label" c="link">
                Make it our pick
              </T>
            </Pressable>
          </Row>
        ) : null}
      </View>
    </View>
  );
}

export function StayPick({ trip, b, canPost, hotelsOn, onSave }: { trip: Trip; b: Booking; canPost: boolean; hotelsOn: boolean; onSave: (patch: Partial<Booking>) => void }) {
  const { c } = useTheme();
  const list = b.details.shortlist ?? [];
  const picked = b.details.option && 'name' in b.details.option && b.details.option.id ? b.details.option : null;
  const all = picked && !list.some((s) => s.id === picked.id) ? [picked, ...list] : list;
  const plan = (trip.plan?.stays ?? []).find((s) => s.best) ?? trip.plan?.stays?.[0];
  if (!hotelsOn && !all.length) return null;
  return (
    <Col gap={10}>
      {all.map((s) => (
        <Shortlisted
          key={s.id}
          trip={trip}
          b={b}
          s={s}
          picked={picked?.id === s.id}
          canPost={canPost}
          onPick={() => {
            track('stay_picked', { from: 'shortlist' });
            onSave({ title: `Stay · ${s.name}`.slice(0, 160), details: { ...b.details, option: s } });
          }}
          onDrop={() => {
            const { option, ...rest } = b.details;
            onSave({ details: { ...(picked?.id === s.id ? rest : { ...rest, option }), shortlist: list.filter((x) => x.id !== s.id) } });
          }}
        />
      ))}
      {hotelsOn ? (
        <PressScale
          label={all.length ? 'Look at more hotels' : 'See hotels with photos'}
          onPress={() => {
            track('stays_opened', { from: 'booking' });
            router.push({ pathname: '/trip/[id]/stays', params: { id: trip.id, bid: b.id } } as never);
          }}
          style={[{ borderRadius: 10, overflow: 'hidden', backgroundColor: c.card }, { boxShadow: c.cardShadow } as object]}>
          <Photo place={trip.destination} theme={trip.theme} shade="bottom" style={{ height: all.length ? 96 : 168 }}>
            <View style={{ position: 'absolute', left: 16, right: 16, bottom: 12, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
              <T v="title" c="#FFFFFF" style={{ flex: 1 }}>
                {all.length ? 'Look at more hotels' : `Find a stay in ${placeName(trip.destination) || 'town'}`}
              </T>
              <Icon name="chevron-right" size={22} color="#FFFFFF" />
            </View>
          </Photo>
          {all.length ? null : (
            <T v="caption" c="textSecondary" style={{ padding: 14 }}>
              {`Real hotels with photos, ratings and guide prices for your dates.${canPost && trip.travellers > 1 ? ' Tap the heart on a few and let the group vote.' : ''}`}
            </T>
          )}
        </PressScale>
      ) : null}
      {plan && !picked ? (
        <T v="caption" c="textSecondary">
          {`The plan sets aside about ${inr(plan.price_per_night)} a night for each room (${plan.kind.toLowerCase()}).`}
        </T>
      ) : null}
    </Col>
  );
}

/** The heart on a hotel: puts it aside for the group, or takes it off again. */
export function Heart({ on, onPress, name }: { on: boolean; onPress: () => void; name: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? `Take ${name} off the shortlist` : `Shortlist ${name}`}
      aria-pressed={on}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', transform: [{ scale: pressed ? 0.94 : 1 }] }, { cursor: 'pointer' } as object]}>
      <Icon name="heart" size={20} color={on ? '#C9432E' : '#0F1B2E'} fill={on ? '#C9432E' : 'none'} />
    </Pressable>
  );
}

/** For a planner with two or more hotels put aside. */
export function VoteOnStays({ n, onPress, loading }: { n: number; onPress: () => void; loading: boolean }) {
  return n >= 2 ? <Button label={`Let the group vote on these ${n}`} icon="poll" kind="secondary" grow={false} loading={loading} onPress={onPress} /> : null;
}
