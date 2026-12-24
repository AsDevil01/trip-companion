// Design tokens. Ink and ocean, on cool cotton paper: the same colours the paper pictures are cut from.

export const palette = {
  light: {
    page: '#F1F4F3',
    card: '#FFFFFF',
    sunken: '#E4EBEB',
    selected: '#12244A',
    nav: '#12244A',
    ai: '#FDF1DC',
    tag: '#E2EBF8',
    scrim: 'rgba(15, 27, 46, 0.55)',
    text: '#0F1B2E',
    textSecondary: '#44526A',
    mute: '#5C6A80',
    onSelected: '#FFFFFF',
    onAction: '#FFFFFF',
    navText: '#5C6A80',
    navActive: '#0F1B2E',
    link: '#1B52B0',
    tagText: '#143F8C',
    success: '#1B7550',
    successSoft: '#DFF1E8',
    danger: '#B8392B',
    action: '#1F5CC2',
    border: '#DCE4E5',
    borderStrong: '#C3CFD3',
    accentBorder: '#1F5CC2',
    aiIcon: '#85540C',
    booked: '#1B7550',
    toBook: '#F0A63C',
    elsewhere: '#1F5CC2',
    neutral: '#93A0AF',
    alert: '#D9553F',
    alertSoft: '#FBE6E1',
    sun: '#F0A63C',
    sunText: '#85540C',
    sunSoft: '#FDF1DC',
    hero: '#12244A',
    heroText: '#FFFFFF',
    heroSub: '#C9D3E2',
    heroBtn: '#FFFFFF',
    heroBtnText: '#12244A',
    glass: 'rgba(255, 255, 255, 0.96)',
    glassBorder: 'rgba(15, 27, 46, 0.08)',
    cardShadow: '0 1px 0 rgba(18, 36, 74, 0.16), 0 4px 12px -3px rgba(18, 36, 74, 0.12)',
    /** The same, for paper with a cut edge. */
    billShadow: 'drop-shadow(0 1px 0 rgba(18, 36, 74, 0.18)) drop-shadow(0 4px 5px rgba(18, 36, 74, 0.1))',
    /** The cut edge of a small white tile. */
    edge: 'rgba(18, 36, 74, 0.16)',
    hairline: 'rgba(15, 27, 46, 0.12)',
    press: 'rgba(15, 27, 46, 0.04)',
    segTrack: '#DFE7E8',
    segActive: '#FFFFFF',
    heroShadow: '0 1px 0 rgba(4, 10, 26, 0.6), 0 8px 20px -6px rgba(18, 36, 74, 0.35)',
    tint: '#E9EFEF',
  },
  dark: {
    page: '#0A1228',
    card: '#131F3D',
    sunken: '#1B2B54',
    selected: '#EEF2F8',
    nav: '#131F3D',
    ai: '#37290D',
    tag: '#1B2F5C',
    scrim: 'rgba(5, 8, 15, 0.7)',
    text: '#EEF2F8',
    textSecondary: '#AAB7D0',
    mute: '#94A2BD',
    onSelected: '#0A1228',
    onAction: '#FFFFFF',
    navText: '#94A2BD',
    navActive: '#EEF2F8',
    link: '#93B6F7',
    tagText: '#B3CCFA',
    success: '#4CC38A',
    successSoft: '#13301F',
    danger: '#E5796A',
    action: '#346CD6',
    border: '#22355F',
    borderStrong: '#35497C',
    accentBorder: '#346CD6',
    aiIcon: '#F2C27A',
    booked: '#4CC38A',
    toBook: '#F2B352',
    elsewhere: '#8FB0F5',
    neutral: '#7D8899',
    alert: '#E5796A',
    alertSoft: '#3D2028',
    sun: '#F2B352',
    sunText: '#F2C27A',
    sunSoft: '#37290D',
    hero: '#1B2F5C',
    heroText: '#FFFFFF',
    heroSub: '#BFCCE4',
    heroBtn: '#EEF2F8',
    heroBtnText: '#0A1228',
    glass: 'rgba(19, 31, 61, 0.97)',
    glassBorder: 'rgba(255, 255, 255, 0.08)',
    cardShadow: '0 1px 0 rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.05), 0 5px 16px -4px rgba(0, 0, 0, 0.5)',
    billShadow: 'drop-shadow(0 1px 0 rgba(0, 0, 0, 0.6)) drop-shadow(0 4px 6px rgba(0, 0, 0, 0.4))',
    edge: 'rgba(255, 255, 255, 0.13)',
    hairline: 'rgba(255, 255, 255, 0.12)',
    press: 'rgba(255, 255, 255, 0.05)',
    segTrack: '#0E1833',
    segActive: '#27407A',
    heroShadow: '0 1px 0 rgba(0, 0, 0, 0.6), 0 8px 20px -6px rgba(0, 0, 0, 0.5)',
    tint: '#16244A',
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

// One family, Anek (Ek Type): narrow and heavy for names and numbers, regular widths for everything you read.
export const fonts = {
  display: 'AnekTight_800',
  regular: 'Anek_400',
  medium: 'Anek_500',
  semibold: 'Anek_600',
  bold: 'Anek_700',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 42, lineHeight: 42, letterSpacing: -0.3 },
  display: { fontFamily: fonts.display, fontSize: 32, lineHeight: 34, letterSpacing: -0.2 },
  title: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 26, letterSpacing: -0.1 },
  amount: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 23 },
  caption: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17 },
  eyebrow: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17 },
} as const;

export type TypeName = keyof typeof type;

// Cut paper: small, crisp corners.
export const radius = { card: 10, button: 10, chip: 8, sheet: 16, tile: 8 } as const;
