// The link friends open. It goes through a tiny page for the place (public/to/<place>.html), so WhatsApp and other
// apps show that place as the preview card; the page itself goes straight on to /join/<token>.
// There is one page and picture per place we have a photo of (see lib/world/pics.ts), drawn by the same engine.
import { sceneFor } from './world/match';
import { whereIs } from './world/where';
import type { Trip } from './types';

export const SITE = 'https://trip-companion-five.vercel.app';
export const siteOrigin = () => (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : SITE);

// Pictures of a whole region or country: their name on the card is right for every place inside it.
const REGIONS = ['ladakh', 'spiti', 'kashmir', 'kutch', 'goa', 'coorg', 'andaman', 'bali', 'sri lanka', 'maldives', 'kathmandu and pokhara', 'bhutan', 'vietnam', 'japan', 'turkey', 'egypt', 'switzerland'];

/** "gokarna", "sri-lanka", or a kind of place ("hills") when there's no picture of that very place. */
export function previewOf(place: string, theme?: string | null, hint?: string | null): string {
  const w = whereIs(place, theme, hint);
  const id = w.own || w.id.startsWith('any:') || w.id === 'wild' || REGIONS.includes(w.id) ? w.id : sceneFor('', theme).id;
  return id.replace('any:', '').replace(/ /g, '-');
}

/** A trip without a place yet has no picture of its own: its link goes straight to the invite, with the app's own card. */
export const inviteLink = (trip: Pick<Trip, 'destination' | 'title' | 'theme' | 'invite_token'>) =>
  trip.destination ? `${siteOrigin()}/to/${previewOf(trip.destination, trip.theme, trip.title)}.html?j=${trip.invite_token}` : `${siteOrigin()}/join/${trip.invite_token}`;
