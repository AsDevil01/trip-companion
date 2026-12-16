// Rough coordinates for the home cities and the trip ideas, for drawing them on the globe.
// Matching is by the first word of a place name, so "Alleppey and Munnar" finds Alleppey.
const AT: Record<string, [number, number]> = {
  bengaluru: [12.97, 77.59],
  bangalore: [12.97, 77.59],
  mumbai: [19.08, 72.88],
  delhi: [28.61, 77.21],
  'new delhi': [28.61, 77.21],
  hyderabad: [17.39, 78.49],
  chennai: [13.08, 80.27],
  pune: [18.52, 73.86],
  kolkata: [22.57, 88.36],
  ahmedabad: [23.02, 72.57],
  kochi: [9.93, 76.27],
  jaipur: [26.91, 75.79],
  chikmagalur: [13.32, 75.77],
  coorg: [12.42, 75.74],
  madikeri: [12.42, 75.74],
  gokarna: [14.55, 74.32],
  hampi: [15.34, 76.46],
  pondicherry: [11.94, 79.81],
  puducherry: [11.94, 79.81],
  wayanad: [11.69, 76.13],
  alleppey: [9.5, 76.34],
  munnar: [10.09, 77.06],
  goa: [15.5, 73.83],
  lonavala: [18.75, 73.41],
  alibaug: [18.64, 72.87],
  igatpuri: [19.7, 73.56],
  udaipur: [24.58, 73.71],
  rishikesh: [30.09, 78.27],
  mussoorie: [30.46, 78.07],
  agra: [27.18, 78.01],
  manali: [32.24, 77.19],
  araku: [18.33, 82.87],
  mahabalipuram: [12.62, 80.19],
  yercaud: [11.78, 78.21],
  darjeeling: [27.04, 88.26],
  puri: [19.81, 85.83],
  shantiniketan: [23.68, 87.68],
  mahabaleshwar: [17.92, 73.66],
  ooty: [11.41, 76.7],
  kodaikanal: [10.24, 77.49],
  mysuru: [12.3, 76.64],
  mysore: [12.3, 76.64],
  varkala: [8.73, 76.72],
  shimla: [31.1, 77.17],
  leh: [34.15, 77.58],
  ladakh: [34.15, 77.58],
  andaman: [11.62, 92.73],
  kasol: [32.01, 77.31],
  jaisalmer: [26.91, 70.92],
  varanasi: [25.32, 83.01],
  gangtok: [27.33, 88.61],
  shillong: [25.58, 91.89],
};

/** [lat, lon] for a place we know, or null. */
export function placeAt(name?: string | null): [number, number] | null {
  if (!name) return null;
  const s = name.toLowerCase().replace(/[,·].*$/, '').trim();
  if (AT[s]) return AT[s];
  const first = s.split(/\s+(and|&)\s+|\s+/)[0];
  if (AT[first]) return AT[first];
  // "Madikeri, Coorg, Karnataka" and similar: try each part.
  for (const part of name.toLowerCase().split(/[,·]/)) {
    const p = part.trim();
    if (AT[p]) return AT[p];
  }
  return null;
}

/** The first known place named anywhere in some typed text, e.g. "4 of us to Coorg" → Coorg. */
export function placeIn(text?: string | null): [number, number] | null {
  if (!text) return null;
  const t = ` ${text.toLowerCase().replace(/[^a-z\s]/g, ' ')} `;
  let best: { at: [number, number]; i: number } | null = null;
  for (const [name, at] of Object.entries(AT)) {
    const i = t.indexOf(` ${name} `);
    if (i >= 0 && (!best || i < best.i)) best = { at, i };
  }
  return best?.at ?? null;
}
