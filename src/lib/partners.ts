import type { BookingKind } from './types';

// Partner sites open in the browser with the search already filled in where the site allows it.
// We never take payments; people book and pay on the partner's site.

const ALIAS: Record<string, string> = {
  bengaluru: 'bangalore',
  mysuru: 'mysore',
  mangaluru: 'mangalore',
  coorg: 'madikeri',
  kodagu: 'madikeri',
  ooty: 'ooty',
  udhagamandalam: 'ooty',
  kochi: 'kochi',
  gurugram: 'gurgaon',
};

const city = (s?: string | null) => (s ?? '').split(',')[0].trim();
const slug = (s: string) => {
  const base = city(s).toLowerCase().replace(/\(.*?\)/g, '').trim();
  const a = ALIAS[base] ?? base;
  return a.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
};
const enc = encodeURIComponent;

export type PartnerLink = { name: string; url: string; note: string };

export function partnerLinks(kind: BookingKind, o: { from?: string | null; to?: string | null; date?: string | null; checkout?: string | null; people?: number; rooms?: number; query?: string | null }): PartnerLink[] {
  const from = city(o.from);
  const to = city(o.to);
  const people = Math.max(1, o.people ?? 1);
  switch (kind) {
    case 'bus':
      return [
        { name: 'redBus', url: from && to ? `https://www.redbus.in/bus-tickets/${slug(from)}-to-${slug(to)}${o.date ? `?onward=${redbusDate(o.date)}` : ''}` : 'https://www.redbus.in/', note: o.date ? 'Opens your route; check the date and pick a bus' : 'Pick the date and bus there' },
        { name: 'AbhiBus', url: 'https://www.abhibus.com/', note: 'Compare another bus site' },
      ];
    case 'train':
      return [
        { name: 'IRCTC', url: 'https://www.irctc.co.in/nget/train-search', note: 'Search trains and book with your IRCTC login' },
        { name: 'Google Maps', url: `https://www.google.com/maps/dir/?api=1&origin=${enc(from)}&destination=${enc(to)}&travelmode=transit`, note: 'See train times on the map' },
      ];
    case 'flight':
      return [
        { name: 'Google Flights', url: `https://www.google.com/travel/flights?q=${enc(`Flights from ${from} to ${to}${o.date ? ` on ${o.date}` : ''}`)}`, note: 'Compares airlines, then sends you to book' },
      ];
    case 'stay': {
      const q = city(o.query) || to;
      const rooms = Math.max(1, o.rooms ?? Math.ceil(people / 2));
      const dates = o.date && o.checkout ? `&checkin=${o.date}&checkout=${o.checkout}` : '';
      return [
        { name: 'Booking.com', url: `https://www.booking.com/searchresults.html?ss=${enc(q)}${dates}&group_adults=${people}&no_rooms=${rooms}`, note: 'Hotels and homestays with free-cancel filters' },
        { name: 'Airbnb', url: `https://www.airbnb.co.in/s/${enc(q)}/homes?adults=${people}${o.date && o.checkout ? `&checkin=${o.date}&checkout=${o.checkout}` : ''}`, note: 'Whole homes and estate stays' },
      ];
    }
    case 'drive':
    case 'cab':
      return [{ name: 'Google Maps', url: `https://www.google.com/maps/dir/?api=1&origin=${enc(from)}&destination=${enc(to)}&travelmode=driving`, note: 'Route, time and tolls' }];
    default:
      return o.query ? [{ name: 'Google Maps', url: mapsSearch(o.query), note: 'Find it on the map' }] : [];
  }
}

/** Where one hotel can be booked for real: its name, the dates and the group are filled in. */
export function hotelLinks(o: { name: string; town?: string | null; date?: string | null; checkout?: string | null; people?: number; rooms?: number }): PartnerLink[] {
  const people = Math.max(1, o.people ?? 1);
  const town = city(o.town);
  const q = town && !o.name.toLowerCase().includes(town.toLowerCase()) ? `${o.name}, ${town}` : o.name;
  const dates = o.date && o.checkout ? `&checkin=${o.date}&checkout=${o.checkout}` : '';
  return [
    { name: 'Booking.com', url: `https://www.booking.com/searchresults.html?ss=${enc(q)}${dates}&group_adults=${people}&no_rooms=${Math.max(1, o.rooms ?? Math.ceil(people / 2))}`, note: 'Your dates and group are filled in' },
    { name: 'Google', url: `https://www.google.com/travel/search?q=${enc(q)}`, note: 'Compares its price on every site' },
  ];
}

export function mapsSearch(q: string) {
  return `https://www.google.com/maps/search/?api=1&query=${enc(q)}`;
}

export function whatsappShare(text: string) {
  return `https://wa.me/?text=${enc(text)}`;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-25 → 25-Dec-2026, the date style redBus links use. */
function redbusDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${MON[Number(m[2]) - 1]}-${m[1]}` : '';
}

/** A WhatsApp chat with one person, with the message typed in. */
export function whatsappTo(number: string, text: string) {
  return `https://wa.me/${number.replace(/[^\d]/g, '')}?text=${enc(text)}`;
}
