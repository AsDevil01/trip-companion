import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { PlaceHead } from '@/components/TripHead';
import { Avatar, Button, Card, Col, ListRow, Notice, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { removeMember, setRole } from '@/lib/api';
import { track } from '@/lib/analytics';
import { compactRange, inr, range } from '@/lib/format';
import { inviteLink } from '@/lib/invite';
import { whatsappShare } from '@/lib/partners';
import { balances } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Member, Role } from '@/lib/types';

const ROLES: [Role, string, string][] = [
  ['planner', 'Co-planner', 'Can change the plan and approve AI changes'],
  ['member', 'Member', 'Can chat, book, and add expenses'],
  ['viewer', 'Viewer', 'Can read the plan and chat, but not post'],
];

export default function Invite() {
  const { trip, members, me, myRole, refresh, putMember, expenses, settlements, notJoined } = useTrip();
  const toast = useToast();
  const [edit, setEditRaw] = useState<Member | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const setEdit = (m: Member | null) => {
    setSure(false);
    setEditRaw(m);
  };
  if (!trip) return null;
  const owed = edit ? (balances(expenses, settlements).get(edit.user_id) ?? 0) : 0;
  const link = inviteLink(trip);
  const message = `Join my trip "${trip.title}" (${range(trip.start_date, trip.end_date)}). See the plan, chat and split costs: ${link}`;

  return (
    <Screen bleed>
      {/* Only the people who have joined stand in the picture, so there's a gap to fill. */}
      <PlaceHead
        place={trip.destination ?? trip.title}
        theme={trip.theme}
        hint={trip.title}
        people={members.length}
        title="Invite friends"
        line={`${trip.title}, ${compactRange(trip.start_date, trip.end_date)}. ${trip.travellers > members.length ? `${members.length} of ${trip.travellers} have joined.` : `${members.length} ${members.length === 1 ? 'person' : 'people'} in it.`}`}
        backLabel={`Back to ${trip.title}`}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}`))}
      />
      <Button
        label="Share on WhatsApp"
        icon="whatsapp"
        grow={false}
        onPress={() => {
          track('invite_shared', { via: 'whatsapp', from: 'invite' });
          Linking.openURL(whatsappShare(message));
        }}
      />
      <Row gap={8}>
        <Button
          label="Copy link"
          icon="copy"
          kind="secondary"
          onPress={async () => {
            await Clipboard.setStringAsync(link);
            track('invite_shared', { via: 'copy' });
            toast('Link copied');
          }}
        />
        <Button
          label="More apps"
          icon="share"
          kind="secondary"
          onPress={async () => {
            track('invite_shared', { via: 'share_sheet' });
            const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: object) => Promise<void> }) : null;
            if (nav?.share) await nav.share({ title: trip.title, text: message, url: link }).catch(() => {});
            else {
              await Clipboard.setStringAsync(message);
              toast('Invite copied. Paste it anywhere.');
            }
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
