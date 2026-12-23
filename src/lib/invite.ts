// The link friends open. It goes through a tiny page for the place (public/to/<place>.html), so WhatsApp and other
// apps show that place as the preview card; the page itself goes straight on to /join/<token>.
// There is one page and picture per paper picture (see lib/paper/scenes.ts), drawn by the same engine.
import { sceneFor } from './paper/match';
import { whereIs } from './paper/where';
import type { Trip } from './types';

export const SITE = 'https://trip-companion-five.vercel.app';
export const siteOrigin = () => (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : SITE);

/** "gokarna", "sri-lanka", or a kind of place ("hills") when there's no picture of that very place. */
export function previewOf(place: string, theme?: string | null, hint?: string | null): string {
  const w = whereIs(place, theme, hint);
  const id = w.own || w.id.startsWith('any:') || w.id === 'wild' ? w.id : sceneFor('', theme).id;
  return id.replace('any:', '').replace(/ /g, '-');
}

export const inviteLink = (trip: Pick<Trip, 'destination' | 'title' | 'theme' | 'invite_token'>) => `${siteOrigin()}/to/${previewOf(trip.destination ?? trip.title, trip.theme, trip.title)}.html?j=${trip.invite_token}`;
