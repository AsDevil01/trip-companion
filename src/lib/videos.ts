// Short, silent, looping destination clips (freely licensed, from Wikimedia Commons), served from this site.
// A clip plays behind a screen's top photo when it matches the place or the kind of trip; the photo shows until it plays.
export type Clip = { file: string; themes: string[]; places?: RegExp; credit: string; page: string };

export const CLIPS: Clip[] = [];

export function clipFor(place?: string | null, theme?: string | null): Clip | null {
  const p = (place ?? '').trim();
  return CLIPS.find((c) => c.places && p && c.places.test(p)) ?? CLIPS.find((c) => theme && c.themes.includes(theme)) ?? null;
}
