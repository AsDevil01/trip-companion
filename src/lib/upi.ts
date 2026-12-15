// UPI requests. The app never holds or moves money: it only writes a message with your UPI ID and the amount,
// which friends pay on any UPI app. Your UPI ID stays on this device; it is not sent to our servers.
import { getItem, setItem } from './storage';

const KEY = 'tc.upi';

export const getUpi = () => getItem<string>(KEY, '');
export const saveUpi = (v: string) => setItem(KEY, v.trim());

/** name@bank, the shape every UPI app uses. */
export function validUpi(v: string): boolean {
  return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,63}$/.test(v.trim());
}

/** A UPI pay link: phones with a UPI app open it straight to the payment, with the amount filled in. */
export function upiLink(vpa: string, name: string, amount: number, note: string): string {
  const q = new URLSearchParams({ pa: vpa.trim(), pn: name.slice(0, 40), am: amount.toFixed(2), cu: 'INR', tn: note.slice(0, 50) });
  return `upi://pay?${q.toString()}`;
}

/** A web page that opens the UPI payment: chat apps don't make upi:// links tappable, but they do make web links tappable. */
export function payPage(origin: string, vpa: string, name: string, amount: number, trip: string): string {
  const q = new URLSearchParams({ pa: vpa.trim(), pn: name.slice(0, 40), am: amount.toFixed(2), tn: trip.slice(0, 50) });
  // After the #, so the details stay in the link and never reach a server's logs.
  return `${origin}/pay#${q.toString()}`;
}

/** The WhatsApp text asking one friend to pay. */
export function askText(o: { to: string; amount: string; trip: string; vpa: string; page: string }): string {
  return `Hi ${o.to}, your share for ${o.trip} comes to ${o.amount}. Pay me in one tap: ${o.page}\nOr on any UPI app to ${o.vpa}`;
}
