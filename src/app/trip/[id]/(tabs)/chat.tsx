import { useLocalSearchParams } from 'expo-router';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Col, Row, T, useToast } from '@/components/ui';
import { askTrip, postSystem, sendMessage, updatePlan, updateProposal } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { clock, day } from '@/lib/format';
import { useTrip } from '@/lib/trip';
import type { Message, PlanItem, Proposal } from '@/lib/types';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

const pointer = Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null;

export default function Chat() {
  const params = useLocalSearchParams<{ ai?: string; q?: string }>();
  const { trip, messages, me, nameOf, canPost, canEdit, refresh } = useTrip();
  const { profile } = useAuth();
  const { c, trip: themeOf } = useTheme();
  const toast = useToast();
  const [text, setText] = useState(params.q ?? '');
  const [ai, setAi] = useState(params.ai === '1' || !!params.q);
  const [priv, setPriv] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [slow, setSlow] = useState(false);
  // The last question Trip AI couldn't answer, so it can be asked again without retyping.
  const [failed, setFailed] = useState<{ q: string; priv: boolean; msg: string } | null>(null);
  const [sending, setSending] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // A new question passed in from another tab (this tab stays mounted).
  const [seenParams, setSeenParams] = useState(`${params.q ?? ''}|${params.ai ?? ''}`);
  if (`${params.q ?? ''}|${params.ai ?? ''}` !== seenParams) {
    setSeenParams(`${params.q ?? ''}|${params.ai ?? ''}`);
    if (params.q) setText(params.q);
    if (params.ai === '1') setAi(true);
  }

  // Stop the thinking indicator when the AI's reply lands.
  const [seenCount, setSeenCount] = useState(messages.length);
  if (messages.length !== seenCount) {
    setSeenCount(messages.length);
    const newest = messages[messages.length - 1];
    if (thinking && newest && (newest.kind === 'ai' || newest.kind === 'proposal')) setThinking(false);
  }

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [messages.length, thinking, failed]);

  // The free AI sometimes needs a minute when it's busy; say so instead of spinning silently.
  useEffect(() => {
    if (!thinking) return;
    const t = setTimeout(() => setSlow(true), 20_000);
    return () => clearTimeout(t);
  }, [thinking]);

  if (!trip) return null;
  const theme = themeOf(trip.theme);

  const ask = (q: string, isPriv: boolean) => {
    setFailed(null);
    setSlow(false);
    setThinking(true);
    askTrip(trip.id, q, isPriv)
      .then(() => refresh())
      .catch((e) => {
        setThinking(false);
        setFailed({ q, priv: isPriv, msg: (e as Error).message });
      });
  };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    const isAi = ai || /^@trip\b/i.test(body);
    // Private only while the Trip AI switch shows "Only me"; an @trip message with the switch off goes to everyone.
    const isPriv = ai && priv;
    setSending(true);
    try {
      await sendMessage(trip.id, me, body, isPriv ? me : null);
      setText('');
      setFailed(null);
      track('chat_sent', { ai: isAi, private: isPriv });
      if (isAi) ask(body.replace(/^@trip\s*/i, ''), isPriv);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const applyProposal = async (m: Message) => {
    const p = m.payload as Proposal;
    if (!trip.plan || !trip.plan.days[p.day_index]) return toast('That day is no longer in the plan.');
    const plan = JSON.parse(JSON.stringify(trip.plan));
    const old: PlanItem[] = plan.days[p.day_index].items;
    plan.days[p.day_index].items = p.items;
    try {
      await updatePlan(trip.id, plan);
      await updateProposal(m.id, { ...p, status: 'applied', applied_by: me, old_items: old });
      await postSystem(trip.id, me, `${profile?.name || 'A planner'} changed ${day(plan.days[p.day_index].date) || 'the plan'}: ${p.summary}`);
      track('proposal_applied');
      toast({
        text: 'Plan updated',
        action: {
          label: 'Undo',
          onPress: async () => {
            const back = JSON.parse(JSON.stringify(plan));
            back.days[p.day_index].items = old;
            await updatePlan(trip.id, back);
            await updateProposal(m.id, { ...p, status: 'undone', old_items: old });
            track('proposal_undone');
          },
        },
      });
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const dismiss = async (m: Message) => {
    await updateProposal(m.id, { ...(m.payload as Proposal), status: 'dismissed' });
    track('proposal_dismissed');
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.wall }}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 20 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {messages.length === 0 ? (
          <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, gap: 6 }}>
            <Row gap={6}>
              <Icon name="sparkles" size={15} color={c.aiIcon} />
              <T v="bodyStrong">Your trip chat</T>
            </Row>
            <T v="caption" c="textSecondary">
              Talk with everyone here. Switch on Trip AI to ask about places, stays and travel, or to change the plan.
            </T>
          </View>
        ) : null}
        {messages.map((m) => (
          <Bubble key={m.id} m={m} me={me} name={nameOf(m.user_id)} accent={theme.accent} canEdit={canEdit} onApply={() => applyProposal(m)} onDismiss={() => dismiss(m)} onFlag={() => { track('ai_flagged', { message_id: m.id }); toast('Thanks. We use these to make answers better.'); }} />
        ))}
        {thinking ? (
          <Row gap={8} style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12 }}>
            <ActivityIndicator size="small" color={c.aiIcon} />
            <T v="caption" c="textSecondary" style={{ flexShrink: 1 }}>
              {slow ? 'Still working on it. The free AI is busy right now, so this can take a minute.' : 'Trip AI is thinking…'}
            </T>
          </Row>
        ) : failed ? (
          <View style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 16, borderBottomLeftRadius: 4, padding: 12, gap: 8 }}>
            <Row gap={5}>
              <Icon name="alert" size={13} color={c.aiIcon} />
              <T v="label" c="textSecondary">
                Trip AI couldn’t answer
              </T>
            </Row>
            <T v="body">{failed.msg}</T>
            <Row>
              <Button label="Try again" icon="refresh" small grow={false} onPress={() => ask(failed.q, failed.priv)} />
            </Row>
          </View>
        ) : null}
      </ScrollView>

      {canPost ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12, gap: 8, backgroundColor: c.page, borderTopWidth: 1, borderTopColor: c.border }}>
          <Row gap={6}>
            <Toggle on={ai} icon="sparkles" label="Trip AI" onPress={() => setAi((v) => !v)} />
            {ai ? <Toggle on={priv} icon="lock" label="Only me" onPress={() => setPriv((v) => !v)} /> : null}
            <T v="caption" c="textSecondary" style={{ flex: 1, textAlign: 'right' }} lines={1}>
              {ai ? (priv ? 'Only you see the answer' : 'Everyone sees the answer') : 'Message the group'}
            </T>
          </Row>
          <Row gap={8}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 22, borderWidth: 1, borderColor: ai ? c.aiIcon : c.border, paddingHorizontal: 14 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={ai ? 'Ask about places, stays or travel' : 'Message, or start with @trip'}
                placeholderTextColor={c.textSecondary}
                onSubmitEditing={send}
                blurOnSubmit={false}
                returnKeyType="send"
                style={[type.body, { flex: 1, color: c.text, paddingVertical: 10, outlineStyle: 'none' } as object]}
              />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={send} disabled={!text.trim() || sending} style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.action : c.sunken, alignItems: 'center', justifyContent: 'center' }, pointer]}>
              <Icon name="arrow-up" size={20} color={text.trim() ? '#FFFFFF' : c.textSecondary} />
            </Pressable>
          </Row>
        </View>
      ) : (
        <View style={{ padding: 14, backgroundColor: c.page }}>
          <T v="caption" c="textSecondary" center>
            You&apos;re a viewer in this trip, so you can read the chat but not post.
          </T>
        </View>
      )}
    </View>
  );
}

function Toggle({ on, icon, label, onPress }: { on: boolean; icon: 'sparkles' | 'lock'; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="switch" aria-checked={on} accessibilityLabel={label} onPress={onPress} style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: on ? c.selected : c.card, borderWidth: on ? 0 : 1, borderColor: c.borderStrong }, pointer]}>
      <Icon name={icon} size={13} color={on ? c.onSelected : icon === 'sparkles' ? c.aiIcon : c.text} />
      <T v="label" c={on ? 'onSelected' : 'text'}>
        {label}
      </T>
    </Pressable>
  );
}

function Bubble({ m, me, name, accent, canEdit, onApply, onDismiss, onFlag }: { m: Message; me: string; name: string; accent: string; canEdit: boolean; onApply: () => void; onDismiss: () => void; onFlag: () => void }) {
  const { c } = useTheme();
  if (m.kind === 'system')
    return (
      <T v="caption" c="textSecondary" center style={{ paddingVertical: 2 }}>
        {m.body}
      </T>
    );

  if (m.kind === 'proposal') {
    const p = m.payload as Proposal;
    return (
      <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 12, gap: 8, maxWidth: '92%' }}>
        <Row gap={5}>
          <Icon name="sparkles" size={13} color={c.aiIcon} />
          <T v="caption" c="textSecondary">
            Suggested change
          </T>
        </Row>
        <T v="bodyStrong">{p.summary}</T>
        <Row gap={8} center={false}>
          <View style={{ flex: 1, backgroundColor: c.sunken, borderRadius: 10, padding: 8, gap: 3 }}>
            <T v="label" c="textSecondary">
              Before
            </T>
            {(p.before ?? []).map((b, i) => (
              <T key={i} v="caption" c="textSecondary" style={{ textDecorationLine: 'line-through' }}>
                {b}
              </T>
            ))}
          </View>
          <View style={{ flex: 1, backgroundColor: c.tag, borderRadius: 10, padding: 8, gap: 3 }}>
            <T v="label" c="tagText">
              After
            </T>
            {(p.after ?? []).map((b, i) => (
              <T key={i} v="caption">
                {b}
              </T>
            ))}
          </View>
        </Row>
        {p.status === 'pending' ? (
          canEdit ? (
            <Row gap={8}>
              <Button label="Apply change" small onPress={onApply} />
              <Button label="Not now" kind="secondary" small onPress={onDismiss} />
            </Row>
          ) : (
            <T v="caption" c="textSecondary">
              A planner can apply this.
            </T>
          )
        ) : (
          <T v="caption" c={p.status === 'applied' ? 'success' : 'textSecondary'}>
            {p.status === 'applied' ? 'Applied to the plan' : p.status === 'undone' ? 'Undone' : 'Not applied'}
          </T>
        )}
      </View>
    );
  }

  if (m.kind === 'ai') {
    const basis = m.payload?.basis;
    return (
      <View style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 16, borderBottomLeftRadius: 4, padding: 12, gap: 6 }}>
        <Row gap={5}>
          <Icon name="sparkles" size={13} color={c.aiIcon} />
          <T v="label" c="textSecondary">
            {`Trip AI${m.visible_to ? ' · only you' : ''}`}
          </T>
        </Row>
        <T v="body" selectable mask>
          {m.body}
        </T>
        <Row gap={6}>
          <T v="caption" c="textSecondary">
            {basis === 'plan' ? 'From your plan' : basis === 'mixed' ? 'From your plan and general knowledge' : 'General knowledge · check before you go'}
          </T>
          <Pressable onPress={onFlag} style={pointer} accessibilityRole="button">
            <T v="caption" c="link">
              Wrong?
            </T>
          </Pressable>
        </Row>
      </View>
    );
  }

  const mine = m.user_id === me;
  return (
    <Col gap={3} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
      {!mine ? (
        <T v="label" c="textSecondary">
          {name}
        </T>
      ) : null}
      <View style={{ backgroundColor: mine ? accent : c.card, borderRadius: 16, borderBottomRightRadius: mine ? 4 : 16, borderBottomLeftRadius: mine ? 16 : 4, paddingVertical: 9, paddingHorizontal: 12 }}>
        <T v="body" c={mine ? '#FFFFFF' : 'text'} selectable mask>
          {m.body}
        </T>
      </View>
      <T v="label" c="textSecondary" style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}>
        {`${clock(m.created_at)}${m.visible_to ? ' · only you' : ''}`}
      </T>
    </Col>
  );
}
