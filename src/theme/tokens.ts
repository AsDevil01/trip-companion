// Design tokens from the "Ink and ocean" Figma foundations.

export const palette = {
  light: {
    page: '#F7F4EE',
    card: '#FFFFFF',
    sunken: '#F1ECE3',
    selected: '#0F1B2E',
    nav: '#0F1B2E',
    ai: '#FBEFD9',
    tag: '#E8EEFA',
    scrim: 'rgba(15, 27, 46, 0.55)',
    text: '#0F1B2E',
    textSecondary: '#4A5566',
    mute: '#5F6979',
    onSelected: '#FFFFFF',
    onAction: '#FFFFFF',
    navText: '#5F6979',
    navActive: '#0F1B2E',
    link: '#2457C5',
    tagText: '#163E94',
    success: '#1E7A4C',
    successSoft: '#E3F2EA',
    danger: '#B23A2B',
    action: '#2457C5',
    border: '#ECE6DB',
    borderStrong: '#DCD4C6',
    accentBorder: '#2457C5',
    aiIcon: '#8A5A12',
    booked: '#1E7A4C',
    toBook: '#E3A857',
    elsewhere: '#2457C5',
    neutral: '#9AA3AF',
    alert: '#C8553D',
    sun: '#E3A857',
    sunText: '#8A5A12',
    sunSoft: '#FBEFD9',
    hero: '#0F1B2E',
    heroText: '#FFFFFF',
    heroSub: '#C9D3E2',
    heroBtn: '#FFFFFF',
    heroBtnText: '#0F1B2E',
    glass: 'rgba(255, 255, 255, 0.88)',
    glassBorder: 'rgba(15, 27, 46, 0.08)',
    cardShadow: '0 0 0 0.5px rgba(15, 27, 46, 0.05), 0 1px 2px rgba(15, 27, 46, 0.04), 0 6px 20px rgba(15, 27, 46, 0.05)',
    hairline: 'rgba(15, 27, 46, 0.08)',
    press: 'rgba(15, 27, 46, 0.04)',
    segTrack: '#EDE7DC',
    segActive: '#FFFFFF',
    heroShadow: '0 10px 30px rgba(15, 27, 46, 0.16)',
    tint: '#F2EEE6',
  },
  dark: {
    page: '#0B1220',
    card: '#141D2E',
    sunken: '#1B2639',
    selected: '#EEF2F8',
    nav: '#1B2639',
    ai: '#33270F',
    tag: '#1A2A48',
    scrim: 'rgba(5, 8, 15, 0.7)',
    text: '#EEF2F8',
    textSecondary: '#A3AEC0',
    mute: '#8F9AAC',
    onSelected: '#0B1220',
    onAction: '#FFFFFF',
    navText: '#8F9AAC',
    navActive: '#EEF2F8',
    link: '#8FB0F5',
    tagText: '#A9C4F7',
    success: '#4CC38A',
    successSoft: '#13301F',
    danger: '#E5796A',
    action: '#3D6FDC',
    border: '#243149',
    borderStrong: '#33425E',
    accentBorder: '#3D6FDC',
    aiIcon: '#E9BE7A',
    booked: '#4CC38A',
    toBook: '#E3B062',
    elsewhere: '#8FB0F5',
    neutral: '#7D8899',
    alert: '#E5796A',
    sun: '#E3B062',
    sunText: '#E9BE7A',
    sunSoft: '#33270F',
    hero: '#1B2A44',
    heroText: '#FFFFFF',
    heroSub: '#B8C4D8',
    heroBtn: '#EEF2F8',
    heroBtnText: '#0B1220',
    glass: 'rgba(20, 29, 46, 0.9)',
    glassBorder: 'rgba(255, 255, 255, 0.08)',
    cardShadow: '0 0 0 0.5px rgba(255, 255, 255, 0.06), 0 6px 20px rgba(0, 0, 0, 0.24)',
    hairline: 'rgba(255, 255, 255, 0.08)',
    press: 'rgba(255, 255, 255, 0.05)',
    segTrack: '#141D2E',
    segActive: '#2A3956',
    heroShadow: '0 10px 30px rgba(0, 0, 0, 0.38)',
    tint: '#18223A',
  },
} as const;

export type Colors = { [K in keyof typeof palette.light]: string };

export const THEME_NAMES = ['hills', 'beach', 'backwaters', 'desert', 'snow', 'heritage', 'city', 'plain'] as const;
export type TripThemeName = (typeof THEME_NAMES)[number];

type ThemeSet = { accent: string; wall: string; sky: string; far: string; near: string };

// accent, wall, sky, far, near — light then dark
const raw: Record<TripThemeName, [string, [string, string, string, string, string], [string, string, string, string, string]]> = {
  hills: ['Hills and coffee', ['#2F5D46', '#EEF2EA', '#E3EADD', '#B9CBB0', '#7FA076'], ['#3A7458', '#0F1A15', '#132219', '#1E3A2D', '#2A5244']],
  beach: ['Beach', ['#1B6F73', '#EAF4F3', '#DDEEF0', '#8CC7C4', '#EAD9B8'], ['#1E7478', '#0A1A20', '#0E2730', '#14424B', '#1B5C63']],
  backwaters: ['Backwaters', ['#1F6B5C', '#E9F2EC', '#E2EEE6', '#6E9E7C', '#3E8A74'], ['#23786A', '#0C1A16', '#10221D', '#1B3A31', '#23574A']],
  desert: ['Desert', ['#A3473C', '#F7EEE4', '#F7EEE4', '#E3C49A', '#C98F5E'], ['#A84E43', '#1E1410', '#241812', '#4A3424', '#6E4A30']],
  snow: ['Snow peaks', ['#2D5B87', '#EDF2F8', '#E6EEF7', '#9DB8D6', '#4E7BA8'], ['#3A6B9E', '#0C1520', '#0F1A28', '#1F3550', '#2D4F78']],
  heritage: ['Heritage stone', ['#7E5622', '#F5EFE3', '#F5EFE3', '#D8BE92', '#B08A57'], ['#8A5E25', '#1A140C', '#201810', '#4A3A22', '#6E5230']],
  city: ['City lights', ['#3B4A6B', '#EEF0F4', '#E6E9F0', '#8E9AB5', '#56658A'], ['#4A5A80', '#0E1220', '#121828', '#2A3550', '#3B4A6B']],
  plain: ['Plain', ['#285FCB', '#FBF8F3', '#E9E1D3', '#C9D3C4', '#9FB3A0'], ['#4673CC', '#0E1626', '#16243B', '#1F3A33', '#2A5244']],
};

const toSet = ([accent, wall, sky, far, near]: string[]): ThemeSet => ({ accent, wall, sky, far, near });

export const TRIP_THEMES: Record<TripThemeName, { label: string; light: ThemeSet; dark: ThemeSet }> = Object.fromEntries(
  Object.entries(raw).map(([k, [label, l, d]]) => [k, { label, light: toSet(l), dark: toSet(d) }]),
) as never;

export const isThemeName = (t: unknown): t is TripThemeName => typeof t === 'string' && (THEME_NAMES as readonly string[]).includes(t);

// Type scale (Fraunces for headings and amounts, Manrope for everything else)
export const fonts = {
  serif: 'Fraunces_400Regular',
  serifMedium: 'Fraunces_500Medium',
  sans: 'Manrope_400Regular',
  sansMedium: 'Manrope_500Medium',
  sansBold: 'Manrope_600SemiBold',
  sansHeavy: 'Manrope_700Bold',
} as const;

export const type = {
  hero: { fontFamily: fonts.serifMedium, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  display: { fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 33, letterSpacing: -0.5 },
  title: { fontFamily: fonts.serifMedium, fontSize: 21, lineHeight: 26, letterSpacing: -0.2 },
  amount: { fontFamily: fonts.serifMedium, fontSize: 36, lineHeight: 42, letterSpacing: -0.6 },
  body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.sansBold, fontSize: 12, lineHeight: 16 },
  eyebrow: { fontFamily: fonts.sansHeavy, fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: 'uppercase' as const },
} as const;

export type TypeName = keyof typeof type;

export const radius = { card: 20, button: 14, chip: 999, sheet: 28, tile: 14 } as const;
