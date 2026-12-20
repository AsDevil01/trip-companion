// Keep your trips: a guest puts an email on their account, then can open the same trips on any phone.
// Supabase emails a link (and, once the email text includes it, a 6-digit code). Either one finishes it.
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Card, Field, Row, T, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme';

type Step = { kind: 'save' | 'signin'; sent: string } | null;

const looksLikeEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

// Off until the Supabase site address and email sender are set up (Dec 20).
// Turn back on by setting this to true.
export const EMAIL_SIGN_IN = false;

export function EmailSignIn() {
  if (!EMAIL_SIGN_IN) return null;
  return <EmailSignInCard />;
}

function EmailSignInCard() {
  const { isGuest, user, saveWithEmail, emailSignIn, verifyEmailCode } = useAuth();
  const { c } = useTheme();
  const toast = useToast();
  const [mode, setMode] = useState<'save' | 'signin'>('save');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<Step>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Saved and confirmed: nothing to ask for.
  if (!isGuest && user?.email) return null;
  // Saved but not confirmed yet: the email was sent from another visit.
  const waiting = step ?? (user?.new_email ? { kind: 'save' as const, sent: user.new_email } : null);

  const send = async (kind: 'save' | 'signin', to: string) => {
    setBusy(true);
    setError(null);
    const err = kind === 'save' ? await saveWithEmail(to) : await emailSignIn(to);
    setBusy(false);
    if (err) return setError(err);
    setStep({ kind, sent: to.trim().toLowerCase() });
    setCode('');
  };

  const check = async () => {
    if (!waiting) return;
    setBusy(true);
    setError(null);
    const err = await verifyEmailCode(waiting.sent, code, waiting.kind);
    setBusy(false);
    if (err) return setError(err);
    setStep(null);
    toast(waiting.kind === 'save' ? 'Your trips are saved to your email' : 'Signed in. Your trips are here.');
  };

  if (waiting)
    return (
      <Card gap={10} style={{ padding: 18 }}>
        <Row gap={10}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mail" size={18} color={c.sunText} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Check your email</T>
            <T v="caption" c="textSecondary">
              {`We sent an email to ${waiting.sent}. Open its link on this phone, or type the code from it here.`}
            </T>
          </View>
        </Row>
        <Field value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" accessibilityLabel="Code from the email" maxLength={6} />
        {error ? (
          <T v="caption" c="danger">
            {error}
          </T>
        ) : null}
        <Button label={waiting.kind === 'save' ? 'Save my trips' : 'Sign in'} grow={false} loading={busy} disabled={code.length !== 6} onPress={check} />
        <Row gap={14}>
          <Pressable accessibilityRole="button" onPress={() => send(waiting.kind, waiting.sent)} disabled={busy} hitSlop={6}>
            <T v="label" c="link">
              Send it again
            </T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setStep(null);
              setError(null);
              setEmail(waiting.sent);
            }}
            hitSlop={6}
          >
            <T v="label" c="link">
              Use another email
            </T>
          </Pressable>
        </Row>
      </Card>
    );

  return (
    <Card gap={10} style={{ padding: 18 }}>
      <Row gap={10}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={mode === 'save' ? 'shield' : 'mail'} size={18} color={c.sunText} />
        </View>
        <View style={{ flex: 1 }}>
          <T v="bodyStrong">{mode === 'save' ? 'Keep your trips on any phone' : 'Open your saved trips'}</T>
          <T v="caption" c="textSecondary">
            {mode === 'save'
              ? 'Right now your trips live only in this browser. Add your email to keep them and open them anywhere. No password.'
              : 'Type the email you saved your trips to. Trips you made here as a guest stay with this browser.'}
          </T>
        </View>
      </Row>
      <Field value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" inputMode="email" autoCapitalize="none" autoComplete="email" autoCorrect={false} accessibilityLabel="Your email" />
      {error ? (
        <T v="caption" c="danger">
          {error}
        </T>
      ) : null}
      <Button label={mode === 'save' ? 'Email me a link' : 'Email me a sign-in link'} grow={false} loading={busy} disabled={!looksLikeEmail(email)} onPress={() => send(mode, email)} />
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setMode(mode === 'save' ? 'signin' : 'save');
          setError(null);
        }}
        hitSlop={6}
        style={{ alignSelf: 'flex-start' }}
      >
        <T v="label" c="link">
          {mode === 'save' ? 'Already saved your trips? Sign in instead' : 'New here? Save this phone’s trips instead'}
        </T>
      </Pressable>
    </Card>
  );
}
