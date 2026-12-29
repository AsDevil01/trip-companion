import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { MARIGOLD, Rings, SlipCard, Terms } from '@/components/Go';
import { PlaceHead } from '@/components/TripHead';
import { Avatar, Button, Card, Col, ListRow, Notice, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { removeMember, setRole } from '@/lib/api';
import { track } from '@/lib/analytics';
import { compactRange, firstName, inr, range } from '@/lib/format';
import { askGroup, askText, byText, deadlines, goVersion, leftText, useGo } from '@/lib/go';
import { inviteLink } from '@/lib/invite';
import { phaseOf } from '@/lib/journey';
import { whatsappShare } from '@/lib/partners';
import { perPerson } from '@/lib/picks';
import { balances } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Member, Role } from '@/lib/types';
import { useTheme } from '@/theme';

const ROLES: [Role, string, string][] = [
  ['planner', 'Co-planner', 'Can change the plan and approve AI changes'],
  ['member', 'Member', 'Can chat, book, and add expenses'],
  ['viewer', 'Viewer', 'Can read the plan and chat, but not post'],
];

/** Ask the group: how many have to say yes and by when, then one link on WhatsApp. */
export default function Invite() {
  const { trip, members, messages, bookings, me, myRole, canEdit, refresh, putMember, expenses, settlements, notJoined, realName } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const { go, yes, ready, reload } = useGo(trip?.id, me, goVersion(messages));
  const [edit, setEditRaw] = useState<Member | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [need, setNeed] = useState<number | null>(null);
  const [pick, setPick] = useState(1);
  const [changing, setChanging] = useState(false);
  const times = useMemo(() => deadlines(trip?.start_date), [trip?.start_date]);
  const setEdit = (m: Member | null) => {
    setSure(false);
    setEditRaw(m);
  };
  if (!trip) return null;
  const owed = edit ? (balances(expenses, settlements).get(edit.user_id) ?? 0) : 0;
  const link = inviteLink(trip);
  const phase = phaseOf(trip, bookings).k;
  // Counting yeses is for a trip that's still ahead, with someone to ask.
  const counts = trip.travellers > 1 && (phase === 'ahead' || phase === 'none');
  const open = go?.state === 'asking' && !!leftText(go.by);
  // The planner sets the terms before the first link goes out, or changes them.
  const setting = counts && canEdit && ready && (!go || go.state === 'off' || (go.state === 'asking' && !open) || changing);
  const howMany = need ?? (go && go.state !== 'off' ? go.need : trip.travellers > 3 ? trip.travellers - 1 : Math.max(2, trip.travellers));
  const when = times[Math.min(pick, times.length - 1)].at;
  const each = perPerson(trip, bookings)?.total ?? null;
  const terms = setting ? { need: howMany, by: when } : open && go ? { need: go.need, by: new Date(go.by) } : null;
  const message = terms ? askText({ trip, ...terms, each, link }) : trip.plan ? `Join my trip "${trip.title}" (${range(trip.start_date, trip.end_date)}). See the plan, chat and split costs: ${link}` : `Let’s plan a trip together: ${link}`;
  const said = yes.filter((y) => y.yes && members.some((m) => m.user_id === y.user_id)).map((y) => firstName(realName(y.user_id)) || 'Guest');

  // The terms are saved while WhatsApp opens: waiting first would make some phones block the new window.
  const save = async () => {
    if (!setting) return;
    try {
      await askGroup(trip.id, howMany, when, trip.plan ? undefined : go?.windows);
      setChanging(false);
      await reload();
    } catch (e) {
      toast((e as Error).message);
    }
  };
  const send = () => {
    track('invite_shared', { via: 'whatsapp', from: 'invite', terms: !!terms });
    Linking.openURL(whatsappShare(message));
    return save();
  };

  return (
    <Screen bleed>
      <PlaceHead
        place={trip.destination ?? 'Somewhere good'}
        theme={trip.theme}
        hint={trip.destination ? trip.title : undefined}
        title={counts && canEdit ? 'Ask the group' : 'Invite friends'}
        line={`${trip.title}${trip.start_date ? `, ${compactRange(trip.start_date, trip.end_date)}` : ''}. ${trip.travellers > members.length ? `${members.length} of ${trip.travellers} have joined.` : `${members.length} ${members.length === 1 ? 'person' : 'people'} in it.`}`}
        backLabel={`Back to ${trip.title}`}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}`))}
      />

      {setting ? (
        <Terms need={howMany} onNeed={setNeed} times={times} pick={pick} onPick={setPick} />
      ) : counts && go && go.state !== 'off' ? (
        <SlipCard
          slip={go.state === 'on' ? { bg: '#FFFFFF', ink: '#0F1B2E', sub: '#44526A', soft: '' } : { bg: MARIGOLD, ink: '#0F1B2E', sub: '#3A3524', soft: '' }}
          top={
            <>
              <Row between center={false} gap={12}>
                <T v="display" c="#0F1B2E" style={{ flex: 1, fontSize: 28, lineHeight: 31 }}>
                  {go.state === 'on' ? `It’s on, ${said.length} said yes` : `${said.length} of ${go.need} said yes`}
                </T>
                {canEdit && go.state === 'asking' ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Change how many or by when" onPress={() => setChanging(true)} style={{ padding: 6, margin: -6 }}>
                    <T v="label" c="#0F1B2E" style={{ fontSize: 15, textDecorationLine: 'underline' }}>
                      Change
                    </T>
                  </Pressable>
                ) : null}
              </Row>
              <Rings names={said} need={go.state === 'on' ? said.length : go.need} slip={{ bg: go.state === 'on' ? '#FFFFFF' : MARIGOLD, ink: '#0F1B2E', sub: '', soft: '' }} size={36} />
              {go.state === 'asking' ? <T c="#3A3524" style={{ fontSize: 15, lineHeight: 20 }}>{`Until ${byText(new Date(go.by))}`}</T> : null}
            </>
          }
        />
      ) : null}

      <Col gap={6}>
        <T v="label" c="textSecondary">
          What they get
        </T>
        <View style={{ backgroundColor: c.tag, borderRadius: 14, borderTopLeftRadius: 3, padding: 13 }}>
          <T c={c.text} style={{ fontSize: 15, lineHeight: 21 }}>
            {message.replace(link, link.replace(/^https?:\/\//, ''))}
          </T>
        </View>
      </Col>
      <Button label={setting ? 'Send it on WhatsApp' : 'Share on WhatsApp'} icon="whatsapp" grow={false} onPress={send} />
      <Row gap={8}>
        <Button
          label="Copy link"
          icon="copy"
          kind="secondary"
          onPress={async () => {
            await Clipboard.setStringAsync(link);
            track('invite_shared', { via: 'copy', terms: !!terms });
            toast('Link copied');
            await save();
          }}
        />
        <Button
          label="More apps"
          icon="share"
          kind="secondary"
          onPress={async () => {
            track('invite_shared', { via: 'share_sheet', terms: !!terms });
            const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: object) => Promise<void> }) : null;
            const saving = save();
            if (nav?.share) await nav.share({ title: trip.title, text: message.replace(link, '').trim(), url: link }).catch(() => {});
            else {
              await Clipboard.setStringAsync(message);
              toast('Invite copied. Paste it anywhere.');
            }
            await saving;
          }}
        />
      </Row>
      <Card gap={0} style={{ paddingVertical: 2 }}>
        {members.map((m, i) => (
          <ListRow
            key={m.user_id}
            left={<Avatar name={m.name} />}
            title={m.user_id === me ? 'You' : m.name}
            right={ROLES.find((r) => r[0] === m.role)?.[1] ?? (m.role === 'owner' ? 'Owner' : m.role)}
            onPress={myRole === 'owner' && m.user_id !== me ? () => setEdit(m) : undefined}
            chevron={myRole === 'owner' && m.user_id !== me}
            last={i === members.length - 1 && !notJoined.length}
          />
        ))}
        {notJoined.map((p, i) => (
          <ListRow key={p.id} left={<Avatar name={p.name} />} title={p.name} right="Not joined yet" last={i === notJoined.length - 1} />
        ))}
      </Card>
      <Notice icon="users">Anyone with the link can join as a member. The owner can make people co-planners or viewers.</Notice>

      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.name}>
        {edit ? (
          <Col gap={10}>
            {ROLES.map(([r, label, sub]) => (
              <Card key={r} accent={edit.role === r} onPress={async () => {
                try {
                  await setRole(trip.id, edit.user_id, r);
                  putMember(edit.user_id, { role: r });
                  setEdit(null);
                  refresh();
                } catch (e) {
                  toast((e as Error).message);
                }
              }}>
                <T v="bodyStrong">{label}</T>
                <T v="caption" c="textSecondary">
                  {sub}
                </T>
              </Card>
            ))}
            {!sure ? <Button label="Remove from trip" kind="danger" icon="x" onPress={() => setSure(true)} /> : null}
            {sure ? (
              <Col gap={8}>
                <T v="body">{`Remove ${edit.name}? They won't see the plan, chat or expenses any more. They can join again with the invite link.`}</T>
                {Math.abs(owed) > 0.004 ? (
                  <Notice icon="wallet">{`${edit.name} still ${owed < 0 ? 'owes' : 'gets back'} ${inr(Math.abs(owed))}. That stays in Settle up.`}</Notice>
                ) : null}
                <Button
                  label="Yes, remove"
                  kind="danger"
                  grow={false}
                  loading={busy}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      await removeMember(trip.id, edit.user_id);
                      track('member_removed', { owed: Math.abs(owed) > 0.004 });
                      putMember(edit.user_id, null);
                      setEdit(null);
                      refresh();
                    } catch (e) {
                      toast((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                <Button label="Keep them" kind="secondary" grow={false} onPress={() => setSure(false)} />
              </Col>
            ) : null}
          </Col>
        ) : null}
      </Sheet>
    </Screen>
  );
}
