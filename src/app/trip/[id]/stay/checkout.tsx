import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Photo } from '@/components/photo';
import { Back, Button, Card, Col, Field, Notice, Row, Screen, T } from '@/components/ui';
import { prebookHotel } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { cleanBoard, saveCheckout } from '@/lib/hotels';
import { inr, range } from '@/lib/format';
import { SITE } from '@/lib/invite';
import { useTrip } from '@/lib/trip';
import type { Prebook } from '@/lib/types';
import { useTheme } from '@/theme';

const SDK = 'https://payment-wrapper.liteapi.travel/dist/liteAPIPayment.js?v=a1';

// The payment provider draws its own form into #tc-payment. These rules make it use the full card width on a
// phone and give its Pay button the app's look; the card fields themselves are inside the provider's frames.
function payStyles(accent: string) {
  if (document.getElementById('tc-pay-css')) return;
  const st = document.createElement('style');
  st.id = 'tc-pay-css';
  st.textContent = `
    #tc-payment { display: block !important; width: 100% !important; box-sizing: border-box; }
    #tc-payment * { box-sizing: border-box; }
    #tc-payment > *, #tc-payment form, #tc-payment form > *, #tc-payment div:not([class*="Stripe"]) { width: 100% !important; min-width: 0 !important; max-width: 100% !important; }
    #tc-payment form { margin: 0 !important; padding: 0 !important; box-shadow: none !important; border: 0 !important; }
    /* The frames stick out 4px on each side on purpose, so their boxes line up with the card. */
    #tc-payment iframe { max-width: calc(100% + 8px) !important; border-radius: 12px; }
    #tc-payment button { display: block; width: 100%; min-height: 48px; margin: 16px 0 0; padding: 0 16px; border: 0; border-radius: 14px;
      background: ${accent}; color: #fff; font: 600 15px/1.2 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; cursor: pointer; }
    #tc-payment button:disabled { opacity: 0.55; cursor: default; }
  `;
  document.head.appendChild(st);
}

function loadSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as { LiteAPIPayment?: unknown };
    if (w.LiteAPIPayment) return resolve();
    const el = document.createElement('script');
    el.src = SDK;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("The payment form didn't load. Check your connection and try again."));
    document.head.appendChild(el);
  });
}

export default function Checkout() {
  const p = useLocalSearchParams<{ hid: string; offerId: string; room: string; board?: string; total: string; currency?: string; refundable?: string; name: string; photo?: string; rooms?: string; bid?: string }>();
  const { trip } = useTrip();
  const { profile } = useAuth();
  const { c, dark } = useTheme();
  const parts = (profile?.name ?? '').trim().split(/\s+/);
  const [first, setFirst] = useState(parts[0] ?? '');
  const [last, setLast] = useState(parts.slice(1).join(' '));
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pre, setPre] = useState<Prebook | null>(null);
  // The card form: still loading, showing, or didn't show up. Each "Try again" draws it once more.
  const [form, setForm] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const drawn = useRef(-1);
  const watch = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => () => clearInterval(watch.current), []);

  const total = Number(p.total) || 0;
  const rooms = Number(p.rooms) || 1;
  const web = Platform.OS === 'web';
  const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const okPhone = phone.replace(/\D/g, '').length >= 10;
  const ready = first.trim().length > 0 && okEmail && okPhone;

  // Once the room is held, show the card form inside the page.
  useEffect(() => {
    if (!pre || !web || !trip || drawn.current === attempt) return;
    drawn.current = attempt;
    const box = document.getElementById('tc-payment');
    if (box) box.innerHTML = '';
    payStyles(c.accentBorder);
    // The card fields come from the payment provider inside frames. If they haven't shown up after 30 s (no
    // connection to it, an ad blocker, an old browser), say so instead of leaving a Pay button with nothing to fill in.
    clearInterval(watch.current);
    const t0 = Date.now();
    watch.current = setInterval(() => {
      const shown = [...document.querySelectorAll('#tc-payment iframe')].some((f) => f.getBoundingClientRect().height > 80);
      if (!shown && Date.now() - t0 < 30_000) return;
      clearInterval(watch.current);
      setForm(shown ? 'ready' : 'failed');
      if (!shown) track('hotel_payment_form_missing', { attempt });
    }, 800);
    loadSdk()
      .then(() => {
        const Pay = (window as unknown as { LiteAPIPayment: new (cfg: object) => { handlePayment: () => void } }).LiteAPIPayment;
        const returnUrl = `${window.location.origin}/trip/${trip.id}/stay/done?pid=${encodeURIComponent(pre.prebookId)}&tid=${encodeURIComponent(pre.transactionId)}`;
        new Pay({
          publicKey: pre.mode === 'live' ? 'live' : 'sandbox',
          secretKey: pre.secretKey,
          returnUrl,
          targetElement: '#tc-payment',
          appearance: { theme: dark ? 'night' : 'flat', variables: { colorPrimary: c.accentBorder, colorDanger: c.danger, borderRadius: '10px', ...(dark ? { colorBackground: c.sunken, colorText: c.text } : {}) } },
          options: { business: { name: 'Trip Companion' } },
          submitButton: { text: `Pay ${inr(pre.price || total)}` },
        }).handlePayment();
        track('hotel_payment_shown', { mode: pre.mode });
      })
      .catch(() => {
        clearInterval(watch.current);
        setForm('failed');
      });
  }, [pre, web, trip, c, dark, total, attempt]);

  if (!trip) return null;
  const checkin = trip.start_date ?? '';
  const checkout = trip.end_date ?? '';

  const hold = async () => {
    setBusy(true);
    setError('');
    try {
      const out = await prebookHotel(p.offerId);
      saveCheckout({
        tripId: trip.id,
        bookingId: p.bid,
        hotelId: p.hid,
        hotelName: p.name,
        photo: p.photo || null,
        room: p.room,
        board: p.board,
        total: out.price || total,
        currency: out.currency || p.currency || 'INR',
        checkin,
        checkout,
        guests: Math.max(1, trip.travellers ?? 2),
        rooms,
        refundable: p.refundable === '1',
        holder: { firstName: first.trim(), lastName: last.trim(), email: email.trim(), phone: phone.trim() },
        prebookId: out.prebookId,
        transactionId: out.transactionId,
        mode: out.mode,
      });
      track('hotel_prebooked', { mode: out.mode, price: out.price, changed: !!out.price && Math.abs(out.price - total) > 1 });
      setPre(out);
    } catch (e) {
      setError((e as Error).message);
      track('hotel_prebook_failed', { reason: (e as Error).message.slice(0, 80) });
    } finally {
      setBusy(false);
    }
  };

  const price = pre?.price || total;

  return (
    <Screen keyboard>
      <Back label="Rooms" href={`/trip/${trip.id}/stay/${p.hid}`} />
      <T v="display">{pre ? 'Pay and confirm' : 'Book this stay'}</T>

      <Card pad={false} style={{ overflow: 'hidden', flexDirection: 'row' }}>
        <Photo uri={p.photo || null} theme={trip.theme} style={{ width: 104, minHeight: 112 }} />
        <View style={{ flex: 1, padding: 12, gap: 3 }}>
          <T v="bodyStrong" lines={2}>
            {p.name}
          </T>
          <T v="caption" c="textSecondary" lines={2}>
            {[p.room, cleanBoard(p.board)].filter(Boolean).join(', ')}
          </T>
          <T v="caption" c="textSecondary">{`${range(checkin, checkout)}, ${trip.travellers} guests, ${rooms} ${rooms === 1 ? 'room' : 'rooms'}`}</T>
          <Row gap={4}>
            <Icon name={p.refundable === '1' ? 'undo' : 'lock'} size={13} color={p.refundable === '1' ? c.success : c.textSecondary} />
            <T v="caption" c={p.refundable === '1' ? 'success' : 'textSecondary'}>
              {p.refundable === '1' ? 'Free cancellation' : 'Non-refundable'}
            </T>
          </Row>
        </View>
      </Card>

      <Card gap={4}>
        <Row between>
          <T v="body">Total for the stay</T>
          <T v="title">{inr(price)}</T>
        </Row>
        <T v="caption" c="textSecondary">
          {`Taxes included, about ${inr(Math.round(price / Math.max(1, trip.travellers ?? 1)))} each if you split it`}
        </T>
        {pre && Math.abs(pre.price - total) > 1 ? (
          <T v="caption" c="alert">
            {`The hotel updated the price from ${inr(total)}.`}
          </T>
        ) : null}
      </Card>

      <Notice icon="info">
        {(pre?.mode ?? 'sandbox') === 'sandbox'
          ? 'This is a test booking. Pay with the test card 4242 4242 4242 4242, any future date and any CVV. No room is reserved and no money is taken.'
          : 'You pay the hotel price securely. You get an email confirmation.'}
      </Notice>

      {!pre ? (
        <>
          <Col gap={10}>
            <T v="bodyStrong">Who&apos;s checking in</T>
            <Row gap={10} center={false}>
              <View style={{ flex: 1 }}>
                <Field label="First name" value={first} onChangeText={setFirst} autoComplete="given-name" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Last name" value={last} onChangeText={setLast} autoComplete="family-name" />
              </View>
            </Row>
            <Field label="Email for the confirmation" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" />
            {email && !okEmail ? (
              <T v="caption" c="danger">
                Check the email address
              </T>
            ) : null}
            <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="+91 98765 43210" />
          </Col>
          {error ? (
            <T v="caption" c="danger">
              {error}
            </T>
          ) : null}
          {web ? (
            <Button label="Continue to payment" icon="card" loading={busy} disabled={!ready} onPress={hold} />
          ) : (
            <Card gap={8}>
              <T v="body">Test bookings finish on the web version of the app for now.</T>
              <Button label="Open on the web" icon="external-link" kind="secondary" grow={false} onPress={() => Linking.openURL(`${SITE}/trip/${trip.id}/stays`)} />
            </Card>
          )}
          <Row gap={6}>
            <Icon name="lock" size={14} color={c.textSecondary} />
            <T v="caption" c="textSecondary" style={{ flex: 1 }}>
              Card details go straight to the payment provider. We never see or keep them.
            </T>
          </Row>
        </>
      ) : (
        <>
          <Card gap={8}>
            <T v="caption" c="textSecondary">
              Room held for a few minutes. Enter the card below.
            </T>
            {form === 'loading' ? (
              <Row gap={8}>
                <ActivityIndicator size="small" color={c.textSecondary} />
                <T v="caption" c="textSecondary">
                  Loading the secure card form…
                </T>
              </Row>
            ) : null}
            {form === 'failed' ? (
              <Col gap={10}>
                <Notice icon="alert" tone="warn">
                  The card form didn’t load. Check your connection, or turn off any ad blocker for this page, then try again.
                </Notice>
                <Row gap={8}>
                  <Button
                    label="Try again"
                    icon="refresh"
                    grow={false}
                    onPress={() => {
                      setForm('loading');
                      setAttempt((a) => a + 1);
                    }}
                  />
                  <Button label="Back to rooms" kind="secondary" grow={false} onPress={() => router.back()} />
                </Row>
              </Col>
            ) : null}
            {form !== 'failed' ? <View nativeID="tc-payment" style={{ minHeight: 320, width: '100%', alignSelf: 'stretch' }} /> : null}
          </Card>
          {error ? (
            <Col gap={8}>
              <T v="caption" c="danger">
                {error}
              </T>
              <Button label="Start again" kind="secondary" grow={false} onPress={() => router.back()} />
            </Col>
          ) : null}
        </>
      )}
    </Screen>
  );
}
