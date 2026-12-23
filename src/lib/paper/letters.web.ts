/* eslint-disable @typescript-eslint/no-require-imports */
// The big lettering for paper place names: two wider cuts of Anek, and the names in their own scripts.
// Each file holds only the letters those names use (1 to 12 KB) and is fetched the first time a name needs it.
const SCRIPTS: [string, string][] = [
  ['U+0C80-0CFF', require('../../../assets/fonts/local/kannada.woff2')],
  ['U+0900-097F', require('../../../assets/fonts/local/devanagari.woff2')],
  ['U+0D00-0D7F', require('../../../assets/fonts/local/malayalam.woff2')],
  ['U+0B80-0BFF', require('../../../assets/fonts/local/tamil.woff2')],
  ['U+0C00-0C7F', require('../../../assets/fonts/local/telugu.woff2')],
  ['U+0980-09FF', require('../../../assets/fonts/local/bangla.woff2')],
  ['U+0A80-0AFF', require('../../../assets/fonts/local/gujarati.woff2')],
  ['U+0B00-0B7F', require('../../../assets/fonts/local/odia.woff2')],
  ['U+0A00-0A7F', require('../../../assets/fonts/local/gurmukhi.woff2')],
  ['U+0E00-0E7F', require('../../../assets/fonts/local/thai.woff2')],
  ['U+0D80-0DFF', require('../../../assets/fonts/local/sinhala.woff2')],
  ['U+0780-07BF', require('../../../assets/fonts/local/thaana.woff2')],
  ['U+0F00-0FFF', require('../../../assets/fonts/local/tibetan.woff2')],
  ['U+0600-06FF', require('../../../assets/fonts/local/arabic.woff2')],
  ['U+1B00-1B7F', require('../../../assets/fonts/local/balinese.woff2')],
  ['U+0400-04FF', require('../../../assets/fonts/local/cyrillic.woff2')],
  ['U+3000-9FFF', require('../../../assets/fonts/local/japanese.woff2')],
];
const WIDE: [string, string][] = [
  ['Anek_800', require('../../../assets/fonts/Anek_800.woff2')],
  ['AnekWide_800', require('../../../assets/fonts/AnekWide_800.woff2')],
];

let added = false;
function add() {
  if (added || typeof document === 'undefined' || typeof FontFace === 'undefined') return;
  added = true;
  for (const [name, uri] of WIDE) document.fonts.add(new FontFace(name, `url(${uri})`, { display: 'swap' }));
  for (const [range, uri] of SCRIPTS) document.fonts.add(new FontFace('AnekLocal', `url(${uri})`, { display: 'swap', unicodeRange: range }));
}

/** Resolves once the letters for this name are ready to draw (or can't be fetched). */
export async function letters(name?: string, local?: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  add();
  const want: Promise<unknown>[] = [];
  if (name) for (const f of ['AnekTight_800', 'Anek_800', 'AnekWide_800']) want.push(document.fonts.load(`100px ${f}`, name));
  if (local) want.push(document.fonts.load('100px AnekLocal', local));
  // A slow font never holds the picture back for long.
  await Promise.race([Promise.all(want).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
}

/** The font for a place's name in its own script, in ordinary text. */
export function localFace(): string {
  add();
  return 'AnekLocal, system-ui, sans-serif';
}
