import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { GlassIcon, Hero } from '@/components/photo';
import { Avatar, Button, Card, Col, ListRow, Notice, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { removeMember, setRole } from '@/lib/api';
import { track } from '@/lib/analytics';
import { range } from '@/lib/format';
import { whatsappShare } from '@/lib/partners';
import { useTrip } from '@/lib/trip';
import type { Member, Role } from '@/lib/types';

const ROLES: [Role, string, string][] = [
  ['planner', 'Co-planner', 'Can change the plan and approve AI changes'],
  ['member', 'Member', 'Can chat, book, and add expenses'],
  ['viewer', 'Viewer', 'Can read the plan and chat, but not post'],
];

export default function Invite() {
  const { trip, members, me, myRole, refresh } = useTrip();
  const toast = useToast();
  const [edit, setEdit] = useState<Member | null>(null);
  if (!trip) return null;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://trip-companion.expo.app';
  const link = `${origin}/join/${trip.invite_token}`;
  const message = `Join my trip "${trip.title}" (${range(trip.start_date, trip.end_date)}). See the plan, chat and split costs: ${link}`;

  return (
    <Screen>
      <Hero
        place={trip.destination ?? trip.title}
        theme={trip.theme}
        height={210}
        top={<GlassIcon icon="arrow-left" label={`Back to ${trip.title}`} onPress={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}`))} />}>
        <T v="label" c="rgba(255,255,255,0.88)">
          {`${trip.title} · ${range(trip.start_date, trip.end_date)}`}
        </T>
        <T v="display" c="#FFFFFF">
          Invite friends
        </T>
      </Hero>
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
      <T v="caption" c="textSecondary">
        {`${members.length} ${members.length === 1 ? 'person' : 'people'}`}
      </T>
      <Card gap={0} style={{ paddingVertical: 2 }}>
        {members.map((m, i) => (
          <ListRow
            key={m.user_id}
            left={<Avatar name={m.name} />}
            title={m.user_id === me ? 'You' : m.name}
            right={ROLES.find((r) => r[0] === m.role)?.[1] ?? (m.role === 'owner' ? 'Owner' : m.role)}
            onPress={myRole === 'owner' && m.user_id !== me ? () => setEdit(m) : undefined}
            chevron={myRole === 'owner' && m.user_id !== me}
            last={i === members.length - 1}
          />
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
            <Button
              label="Remove from trip"
              kind="danger"
              icon="x"
              onPress={async () => {
                try {
                  await removeMember(trip.id, edit.user_id);
                  track('member_removed');
                  setEdit(null);
                  refresh();
                } catch (e) {
                  toast((e as Error).message);
                }
              }}
            />
          </Col>
        ) : null}
      </Sheet>
    </Screen>
  );
}
