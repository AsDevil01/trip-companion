// Design tokens from the "Ink and ocean" Figma foundations.

export const palette = {
  light: {
    page: '#FBF8F3',
    card: '#FFFFFF',
    sunken: '#EFEAE1',
    selected: '#16243B',
    nav: '#16243B',
    ai: '#FFF4EF',
    tag: '#EEF2FA',
    scrim: 'rgba(22, 36, 59, 0.55)',
    text: '#16243B',
    textSecondary: '#5F6B7A',
    onSelected: '#FFFFFF',
    onAction: '#FFFFFF',
    navText: '#A9B4C4',
    navActive: '#FFFFFF',
    link: '#285FCB',
    tagText: '#1F4FAF',
    success: '#1F7A4D',
    danger: '#B23A2B',
    action: '#285FCB',
    border: '#E2DCD0',
    borderStrong: '#D9D2C5',
    accentBorder: '#285FCB',
    aiIcon: '#D56E58',
    booked: '#2E8B57',
    toBook: '#D9A13B',
    elsewhere: '#285FCB',
    neutral: '#9AA3AF',
    alert: '#C8553D',
  },
  dark: {
    page: '#0E1626',
    card: '#182437',
    sunken: '#22314A',
    selected: '#EEF1F6',
    nav: '#22314A',
    ai: '#2A1F24',
    tag: '#1C2D4A',
    scrim: 'rgba(5, 8, 15, 0.7)',
    text: '#EEF1F6',
    textSecondary: '#A9B4C4',
    onSelected: '#0E1626',
    onAction: '#FFFFFF',
    navText: '#A9B4C4',
    navActive: '#EEF1F6',
    link: '#8FB0F5',
    tagText: '#A9C4F7',
    success: '#4CC38A',
    danger: '#E5796A',
    action: '#4673CC',
    border: '#26334A',
    borderStrong: '#33425E',
    accentBorder: '#4673CC',
    aiIcon: '#F0A58F',
    booked: '#4CC38A',
    toBook: '#E3B04B',
    elsewhere: '#7FA8F0',
    neutral: '#7D8899',
    alert: '#E5796A',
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
  sans: 'Manrope_400Regular',
  sansMedium: 'Manrope_500Medium',
  sansBold: 'Manrope_600SemiBold',
} as const;

export const type = {
  display: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 31, letterSpacing: -0.26 },
  title: { fontFamily: fonts.serif, fontSize: 22, lineHeight: 27 },
  amount: { fontFamily: fonts.serif, fontSize: 36, lineHeight: 42 },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  bodyStrong: { fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 18 },
  label: { fontFamily: fonts.sansMedium, fontSize: 11.5, lineHeight: 16 },
} as const;

export type TypeName = keyof typeof type;

export const radius = { card: 16, button: 14, chip: 999, sheet: 24 } as const;
