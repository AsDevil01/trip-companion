// What the land around each home city looks like, so the island on Home matches where you live:
// sea on the right side for coastal cities, the Western Ghats behind Mumbai and Pune, flat plains and a river
// for Delhi and Kolkata, a dry plateau with lakes and boulders for Bengaluru and Hyderabad, and so on.
// North is away from you, west is on the left.
export type TempleStyle = 'dravida' | 'nagara' | 'dome';
export type HomeLand = {
  /** Which side the sea is on, if any. */
  sea: 'west' | 'east' | 'south' | null;
  relief: 'flat' | 'plateau' | 'ghats' | 'hills';
  river: 'ns' | 'ew' | null;
  lakes: boolean;
  dry: boolean;
  /** Backwaters and canals (Kochi). */
  canals: boolean;
  temple: TempleStyle;
  /** 1 small town … 3 big city */
  skyline: 1 | 2 | 3;
  fort: boolean;
};

const DEFAULT: HomeLand = { sea: null, relief: 'flat', river: null, lakes: false, dry: false, canals: false, temple: 'nagara', skyline: 2, fort: false };

const HOMES: Record<string, Partial<HomeLand>> = {
  bengaluru: { relief: 'plateau', lakes: true, temple: 'dravida', skyline: 3 },
  mumbai: { sea: 'west', relief: 'ghats', temple: 'nagara', skyline: 3 },
  delhi: { relief: 'flat', river: 'ns', temple: 'dome', skyline: 3, fort: true },
  hyderabad: { relief: 'plateau', lakes: true, temple: 'dome', skyline: 3 },
  chennai: { sea: 'east', relief: 'flat', temple: 'dravida', skyline: 3 },
  pune: { relief: 'ghats', river: 'ew', temple: 'nagara', skyline: 2, fort: true },
  kolkata: { sea: 'south', relief: 'flat', river: 'ns', temple: 'nagara', skyline: 3 },
  ahmedabad: { relief: 'flat', river: 'ns', dry: true, temple: 'nagara', skyline: 2 },
  kochi: { sea: 'west', relief: 'flat', canals: true, temple: 'dravida', skyline: 1 },
  jaipur: { relief: 'hills', dry: true, temple: 'nagara', skyline: 1, fort: true },
};
const ALIAS: Record<string, string> = { bangalore: 'bengaluru', 'new delhi': 'delhi', gurgaon: 'delhi', gurugram: 'delhi', noida: 'delhi', 'navi mumbai': 'mumbai', thane: 'mumbai', cochin: 'kochi', ernakulam: 'kochi', madras: 'chennai', calcutta: 'kolkata' };

export function homeLand(city?: string | null): HomeLand {
  const k = (city ?? '').toLowerCase().split(',')[0].trim();
  return { ...DEFAULT, ...(HOMES[ALIAS[k] ?? k] ?? {}) };
}
