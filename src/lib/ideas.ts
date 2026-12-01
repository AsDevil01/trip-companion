import type { TripThemeName } from '@/theme/tokens';

export type Idea = { place: string; line: string; theme: TripThemeName; length: 'weekend' | 'short' | 'week' };

// Starting points for people who don't have a place in mind. The AI checks routes and costs when they plan.
const FROM: Record<string, Idea[]> = {
  bengaluru: [
    { place: 'Chikmagalur', line: 'Coffee hills · about 5 h by road', theme: 'hills', length: 'weekend' },
    { place: 'Coorg', line: 'Estates and waterfalls · night bus or a 5–6 h drive', theme: 'hills', length: 'weekend' },
    { place: 'Gokarna', line: 'Quiet beaches · overnight bus', theme: 'beach', length: 'weekend' },
    { place: 'Hampi', line: 'Ruins and boulders · overnight bus or train', theme: 'heritage', length: 'weekend' },
    { place: 'Pondicherry', line: 'French quarter and the sea · about 6 h by road', theme: 'beach', length: 'weekend' },
    { place: 'Wayanad', line: 'Forests and tea · about 6 h by road', theme: 'hills', length: 'weekend' },
    { place: 'Alleppey and Munnar', line: 'Houseboats and tea hills · fly to Kochi', theme: 'backwaters', length: 'short' },
    { place: 'Goa', line: 'Beaches, cafés and old churches · fly or night bus', theme: 'beach', length: 'short' },
  ],
  mumbai: [
    { place: 'Lonavala', line: 'Hills and forts · 2 h by train', theme: 'hills', length: 'weekend' },
    { place: 'Alibaug', line: 'Beaches · ferry from Gateway', theme: 'beach', length: 'weekend' },
    { place: 'Igatpuri', line: 'Valleys and lakes · 3 h by train', theme: 'hills', length: 'weekend' },
    { place: 'Goa', line: 'Beaches and old churches · fly or overnight train', theme: 'beach', length: 'short' },
    { place: 'Udaipur', line: 'Lakes and palaces · fly or overnight train', theme: 'heritage', length: 'short' },
  ],
  delhi: [
    { place: 'Rishikesh', line: 'River, cafés and rafting · 6 h by road', theme: 'hills', length: 'weekend' },
    { place: 'Jaipur', line: 'Forts and bazaars · 5 h by train', theme: 'heritage', length: 'weekend' },
    { place: 'Mussoorie', line: 'Hill station · Shatabdi to Dehradun', theme: 'hills', length: 'weekend' },
    { place: 'Agra', line: 'Taj Mahal · 2 h by train', theme: 'heritage', length: 'weekend' },
    { place: 'Manali', line: 'Snow and mountains · overnight bus', theme: 'snow', length: 'short' },
  ],
  hyderabad: [
    { place: 'Hampi', line: 'Ruins and boulders · overnight bus', theme: 'heritage', length: 'weekend' },
    { place: 'Araku Valley', line: 'Coffee and hills · via Vizag', theme: 'hills', length: 'short' },
    { place: 'Goa', line: 'Beaches · fly or overnight bus', theme: 'beach', length: 'short' },
  ],
  chennai: [
    { place: 'Pondicherry', line: 'French quarter and the sea · 3 h by road', theme: 'beach', length: 'weekend' },
    { place: 'Mahabalipuram', line: 'Shore temples · 1.5 h by road', theme: 'heritage', length: 'weekend' },
    { place: 'Yercaud', line: 'Hills and lakes · 5 h by road', theme: 'hills', length: 'weekend' },
    { place: 'Munnar', line: 'Tea hills · overnight bus', theme: 'hills', length: 'short' },
  ],
  pune: [
    { place: 'Lonavala', line: 'Hills and forts · 1.5 h by road', theme: 'hills', length: 'weekend' },
    { place: 'Mahabaleshwar', line: 'Strawberries and viewpoints · 3 h by road', theme: 'hills', length: 'weekend' },
    { place: 'Goa', line: 'Beaches · overnight bus or drive', theme: 'beach', length: 'short' },
  ],
  kolkata: [
    { place: 'Darjeeling', line: 'Tea and mountain views · fly to Bagdogra', theme: 'hills', length: 'short' },
    { place: 'Shantiniketan', line: 'Art and Baul music · 3 h by train', theme: 'heritage', length: 'weekend' },
    { place: 'Puri', line: 'Beach and temple · overnight train', theme: 'beach', length: 'weekend' },
  ],
};

export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune', 'Kolkata', 'Ahmedabad', 'Kochi', 'Jaipur'];

export function ideasFrom(city?: string | null): Idea[] {
  const key = (city ?? 'Bengaluru').toLowerCase().split(',')[0].trim();
  return FROM[key] ?? FROM[key === 'bangalore' ? 'bengaluru' : key === 'new delhi' || key === 'gurgaon' || key === 'noida' ? 'delhi' : 'bengaluru'] ?? [];
}

export function themeForPlace(text: string): TripThemeName {
  const t = text.toLowerCase();
  if (/beach|goa|gokarna|pondi|varkala|andaman|alibaug|puri/.test(t)) return 'beach';
  if (/backwater|alleppey|alappuzha|kumarakom/.test(t)) return 'backwaters';
  if (/jaisalmer|desert|rann|bikaner/.test(t)) return 'desert';
  if (/manali|ladakh|leh|spiti|snow|gulmarg|auli/.test(t)) return 'snow';
  if (/hampi|jaipur|udaipur|agra|fort|temple|heritage|varanasi|mysuru|mysore/.test(t)) return 'heritage';
  if (/mumbai|delhi|bengaluru|kolkata|city|singapore|dubai/.test(t)) return 'city';
  if (/hill|coorg|chikmagalur|munnar|ooty|wayanad|darjeeling|lonavala|mussoorie|coffee|tea/.test(t)) return 'hills';
  return 'plain';
}
