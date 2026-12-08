// The trip's packing list: everyone ticks their own things; shared items (a first-aid kit) need one person.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Back, Button, Card, Chip, Col, Empty, Field, Loading, Row, Screen, Seg, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { addPacking, type PackingCheck, type PackingItem, packingList, removePacking, suggestPacking, tickPacking } from '@/lib/extras';
import { supabase } from '@/lib/supabase';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

// When the AI is busy: a sensible start for the kind of place, so nobody is left with an empty list.
const BASE: [string, string, boolean][] = [
  ['Photo ID (Aadhaar or other)', 'documents', false],
  ['Tickets and hotel bookings (on phone)', 'documents', false],
  ['Phone charger', 'gadgets', false],
  ['Power bank', 'gadgets', true],
  ['Toothbrush and paste', 'toiletries', false],
  ['Sunscreen', 'toiletries', true],
  ['Regular medicines', 'health', false],
  ['First-aid kit', 'health', true],
  ['Comfortable walking shoes', 'clothes', false],
  ['Water bottle', 'other', false],
];
const BY_THEME: Record<string, [string, string, boolean][]> = {
  beach: [['Swimwear', 'clothes', false], ['Flip-flops', 'clothes', false], ['Sunglasses and cap', 'clothes', false], ['Light cotton clothes', 'clothes', false]],
  hills: [['Warm jacket or fleece', 'clothes', false], ['Light rain jacket', 'clothes', false], ['Motion-sickness tablets', 'health', true], ['Mosquito repellent', 'health', true]],
  snow: [['Thermal inners', 'clothes', false], ['Heavy jacket, gloves and cap', 'clothes', false], ['Lip balm and moisturiser', 'toiletries', false], ['Motion-sickness tablets', 'health', true]],
  backwaters: [['Light cotton clothes', 'clothes', false], ['Mosquito repellent', 'health', true], ['Light rain jacket', 'clothes', false]],
  desert: [['Scarf or stole for sun and dust', 'clothes', false], ['Sunglasses and cap', 'clothes', false], ['Warm layer for nights', 'clothes', false]],
  heritage: [['Clothes that cover shoulders and knees', 'clothes', false], ['Hat or cap', 'clothes', false]],
  city: [['Day bag', 'other', false], ['Smart outfit for dinner', 'clothes', false]],
};

const CATS: { value: string; label: string }[] = [
  { value: 'documents', label: 'Documents' },
  { value: 'clothes', label: 'Clothes' },
  { value: 'toiletries', label: 'Toiletries' },
  { value: 'health', label: 'Health' },
  { value: 'gadgets', label: 'Gadgets' },
  { value: 'other', label: 'Other' },
];

export default function Packing() {
  const { trip, me, canPost, canEdit, members, nameOf } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [items, setItems] = useState<PackingItem[] | null>(null);
  const [checks, setChecks] = useState<PackingCheck[]>([]);
  const [text, setText] = useState('');
  const [cat, setCat] = useState('other');
  const [shared, setShared] = useState(false);
  const [view, setView] = useState<'mine' | 'group'>('mine');
  const [asking, setAsking] = useState(false);
  const id = trip?.id;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const r = await packingList(id);
      setItems(r.items);
      setChecks(r.checks);
    } catch (e) {
      toast((e as Error).message);
      setItems([]);
    }
  }, [id, toast]);

  useEffect(() => {
    if (!id) return;
    const first = setTimeout(load, 0);
    const ch = supabase
      .channel(`packing-${id}-${Math.random().toString(36).slice(2, 7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_items', filter: `trip_id=eq.${id}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_checks', filter: `trip_id=eq.${id}` }, () => load())
      .subscribe();
    return () => {
      clearTimeout(first);
      supabase.removeChannel(ch);
    };
  }, [id, load]);

  const checked = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const x of checks) {
      if (!m.has(x.item_id)) m.set(x.item_id, new Set());
      m.get(x.item_id)!.add(x.user_id);
    }
    return m;
  }, [checks]);

  if (!trip) return null;
  const list = items ?? [];
  const mineDone = list.filter((i) => (i.shared ? (checked.get(i.id)?.size ?? 0) > 0 : checked.get(i.id)?.has(me))).length;

  const toggle = async (it: PackingItem) => {
    const on = !checked.get(it.id)?.has(me);
    // Show the tick at once; the list reloads from the server anyway.
    setChecks((cs) => (on ? [...cs, { item_id: it.id, user_id: me }] : cs.filter((x) => !(x.item_id === it.id && x.user_id === me))));
    try {
      await tickPacking(trip.id, it.id, me, on);
    } catch (e) {
      toast((e as Error).message);
      load();
    }
  };

  const add = async () => {
    const t = text.trim();
    if (!t) return;
    try {
      await addPacking(trip.id, me, [{ title: t, category: cat, shared }]);
      track('packing_added', { shared });
      setText('');
      load();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const suggest = async () => {
    setAsking(true);
    try {
      const r = await suggestPacking(trip.id);
      track('packing_suggested', { added: r.added });
      toast(r.added ? `Added ${r.added} things to pack` : 'Nothing new to add');
      load();
    } catch (e) {
      // The free AI is busy: start them off with a list for this kind of place instead.
      if (!list.length) {
        const have = new Set(list.map((i) => i.title.toLowerCase()));
        const rows = [...BASE, ...(BY_THEME[trip.theme] ?? [])].filter(([t]) => !have.has(t.toLowerCase())).map(([title, category, shared]) => ({ title, category, shared }));
        try {
          await addPacking(trip.id, me, rows);
          track('packing_starter', { reason: 'ai_busy' });
          toast('The AI is busy, so here’s a starter list. Ask for more later.');
          load();
        } catch {
          toast((e as Error).message);
        }
      } else toast((e as Error).message);
    } finally {
      setAsking(false);
    }
  };

  return (
    <Screen>
      <Back label="Trip" href={`/trip/${trip.id}`} />
      <T v="display">Packing list</T>
      <T v="caption" c="textSecondary">
        {list.length ? `${mineDone} of ${list.length} packed by you · shared items need one person` : 'One list for the whole group. Everyone ticks their own things.'}
      </T>

      {items === null ? (
        <Loading label="Loading the list" />
      ) : (
        <>
          {canPost ? (
            <Button label={asking ? 'Thinking of what you need…' : list.length ? 'Suggest more with AI' : 'Make a list with AI'} icon="sparkles" kind={list.length ? 'secondary' : 'primary'} grow={false} loading={asking} onPress={suggest} />
          ) : null}

          {list.length > 0 && members.length > 1 ? (
            <Seg
              items={[
                { value: 'mine', label: 'My packing' },
                { value: 'group', label: 'Who has packed' },
              ]}
              value={view}
              onChange={setView}
            />
          ) : null}

          {list.length === 0 ? (
            <Empty icon="luggage" title="Nothing on the list yet" sub="Let AI suggest things for this place and season, or add your own below." />
          ) : (
            CATS.filter((k) => list.some((i) => i.category === k.value)).map((k) => (
              <Col key={k.value} gap={6}>
                <T v="label" c="textSecondary">
                  {k.label.toUpperCase()}
                </T>
                <Card gap={0} style={{ paddingVertical: 2 }}>
                  {list
                    .filter((i) => i.category === k.value)
                    .map((it, n, arr) => {
                      const who = checked.get(it.id) ?? new Set<string>();
                      const done = it.shared ? who.size > 0 : who.has(me);
                      return (
                        <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: n < arr.length - 1 ? 1 : 0, borderBottomColor: c.border }}>
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: who.has(me) }}
                            accessibilityLabel={it.title}
                            onPress={() => toggle(it)}
                            hitSlop={6}
                            style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: done ? c.success : c.borderStrong, backgroundColor: who.has(me) ? c.success : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                            {who.has(me) ? <Icon name="check" size={15} color="#fff" /> : null}
                          </Pressable>
                          <View style={{ flex: 1, gap: 2 }}>
                            <T v="body" style={{ textDecorationLine: done && view === 'mine' ? 'line-through' : 'none', opacity: done && view === 'mine' ? 0.6 : 1 }}>
                              {it.title}
                            </T>
                            {it.shared || view === 'group' ? (
                              <T v="label" c="textSecondary">
                                {[it.shared ? 'For the group' : '', view === 'group' || it.shared ? (who.size ? `Packed by ${[...who].map((u) => nameOf(u)).join(', ')}` : 'Nobody yet') : ''].filter(Boolean).join(' · ')}
                              </T>
                            ) : null}
                          </View>
                          {it.created_by === me || canEdit ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Remove ${it.title}`}
                              hitSlop={8}
                              onPress={async () => {
                                try {
                                  await removePacking(it.id);
                                  load();
                                } catch (e) {
                                  toast((e as Error).message);
                                }
                              }}>
                              <Icon name="x" size={16} color={c.textSecondary} />
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })}
                </Card>
              </Col>
            ))
          )}

          {canPost ? (
            <Card gap={8}>
              <T v="bodyStrong">Add something</T>
              <Field value={text} onChangeText={setText} placeholder="e.g. Trek shoes" maxLength={80} onSubmitEditing={add} returnKeyType="done" />
              <Row gap={6} wrap>
                {CATS.map((k) => (
                  <Chip key={k.value} label={k.label} selected={cat === k.value} onPress={() => setCat(k.value)} />
                ))}
              </Row>
              <Row gap={6}>
                <Chip label="One each" selected={!shared} onPress={() => setShared(false)} />
                <Chip label="One for the group" selected={shared} onPress={() => setShared(true)} />
              </Row>
              <Button label="Add to list" icon="plus" grow={false} disabled={!text.trim()} onPress={add} />
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}
