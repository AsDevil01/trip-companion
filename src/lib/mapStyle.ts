// How the trip map is drawn: pale green land with its hills in relief, blue water, yellow highways, and quiet names.
// Vector tiles come from OpenFreeMap (OpenStreetMap data), the shape of the land from the open Terrain Tiles on AWS.
// Both are free and need no key. Country borders are left out: this is for finding your way between stops.
const TILES = 'https://tiles.openfreemap.org/planet';
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const LAND = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

const LIGHT = {
  land: '#E3ECE1',
  town: '#EFEEE6',
  wood: '#C4DAC0',
  grass: '#D5E5CE',
  farm: '#E6ECD9',
  sand: '#F3EBCF',
  rock: '#DDDFD8',
  ice: '#F5FAFC',
  water: '#9BC8DF',
  river: '#86B9D4',
  building: '#DFDDD0',
  small: '#FFFFFF',
  smallEdge: '#CDD6CB',
  main: '#FFFFFF',
  mainEdge: '#BECABD',
  big: '#FFDE93',
  bigEdge: '#DDB25A',
  path: '#A9B8A4',
  rail: '#A9B1B8',
  text: '#26364B',
  quiet: '#53647A',
  halo: '#F4F8F2',
  sea: '#2F6C8C',
  shade: '#4F6F60',
  shine: '#FFFFFF',
  sky: '#CFE3F2',
  haze: '#EAF1EC',
};
const DARK: typeof LIGHT = {
  land: '#14223A',
  town: '#1A2A45',
  wood: '#15303A',
  grass: '#172C3C',
  farm: '#17273C',
  sand: '#2A2C3C',
  rock: '#1D2A40',
  ice: '#2D3E5C',
  water: '#0A1730',
  river: '#0F2142',
  building: '#22345A',
  small: '#2B3E63',
  smallEdge: '#14223A',
  main: '#3A5080',
  mainEdge: '#0F1A2E',
  big: '#8C7238',
  bigEdge: '#2A2412',
  path: '#33476D',
  rail: '#3A4B6C',
  text: '#DCE5F5',
  quiet: '#9FB0CC',
  halo: '#0F1B30',
  sea: '#6E9CC4',
  shade: '#030814',
  shine: '#5A78A8',
  sky: '#0B1430',
  haze: '#1A2946',
};

const byZoom = (...s: number[]) => ['interpolate', ['exponential', 1.4], ['zoom'], ...s];
const isClass = (...c: string[]) => ['match', ['get', 'class'], c, true, false];
const NAME = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];

/** A MapLibre style. */
export function mapStyle(dark: boolean): object {
  const p = dark ? DARK : LIGHT;
  const layer = (id: string, source: string, type: string, rest: object) => ({ id, type, source: 'osm', 'source-layer': source, ...rest });
  const road = (id: string, classes: string[], color: string, width: unknown, more: object = {}) =>
    layer(id, 'transportation', 'line', { filter: ['all', isClass(...classes), ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width }, ...more });
  const place = (id: string, cls: string, minzoom: number, size: unknown, font: string, color: string, more: object = {}) =>
    layer(id, 'place', 'symbol', {
      filter: isClass(cls),
      minzoom,
      layout: { 'text-field': NAME, 'text-font': [font], 'text-size': size, 'text-max-width': 8, 'text-padding': 4 },
      paint: { 'text-color': color, 'text-halo-color': p.halo, 'text-halo-width': 1.4 },
      ...more,
    });
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      osm: { type: 'vector', url: TILES, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>' },
      // Coarse on purpose: hills need no more, and it keeps the download small.
      relief: { type: 'raster-dem', tiles: [LAND], encoding: 'terrarium', tileSize: 256, maxzoom: 11, attribution: 'Terrain: Mapzen' },
      height: { type: 'raster-dem', tiles: [LAND], encoding: 'terrarium', tileSize: 256, maxzoom: 11 },
    },
    sky: { 'sky-color': p.sky, 'horizon-color': p.haze, 'fog-color': p.haze, 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85 },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': p.land } },
      layer('farm', 'landcover', 'fill', { filter: isClass('farmland'), paint: { 'fill-color': p.farm } }),
      layer('grass', 'landcover', 'fill', { filter: isClass('grass', 'wetland'), paint: { 'fill-color': p.grass } }),
      layer('wood', 'landcover', 'fill', { filter: isClass('wood'), paint: { 'fill-color': p.wood, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 12, 1] } }),
      layer('sand', 'landcover', 'fill', { filter: isClass('sand'), paint: { 'fill-color': p.sand } }),
      layer('rock', 'landcover', 'fill', { filter: isClass('rock'), paint: { 'fill-color': p.rock } }),
      layer('ice', 'landcover', 'fill', { filter: isClass('ice'), paint: { 'fill-color': p.ice } }),
      layer('town', 'landuse', 'fill', { filter: isClass('residential', 'suburb', 'neighbourhood'), paint: { 'fill-color': p.town, 'fill-opacity': 0.8 } }),
      layer('park', 'park', 'fill', { paint: { 'fill-color': p.wood, 'fill-opacity': 0.45 } }),
      { id: 'hills', type: 'hillshade', source: 'relief', paint: { 'hillshade-shadow-color': p.shade, 'hillshade-highlight-color': p.shine, 'hillshade-accent-color': p.shade, 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 6, 0.35, 10, 0.55, 14, 0.4] } },
      layer('water', 'water', 'fill', { filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': p.water } }),
      layer('river', 'waterway', 'line', { minzoom: 7, paint: { 'line-color': p.river, 'line-width': byZoom(8, 0.5, 14, 2.4, 18, 8) } }),
      layer('building', 'building', 'fill', { minzoom: 14, paint: { 'fill-color': p.building, 'fill-opacity': 0.8 } }),
      road('path', ['path', 'track'], p.path, byZoom(12, 0.6, 16, 1.6), { minzoom: 12.5, layout: { 'line-cap': 'butt' }, paint: { 'line-color': p.path, 'line-width': byZoom(12, 0.7, 16, 1.6), 'line-dasharray': [3, 2] } }),
      road('small-edge', ['minor', 'service'], p.smallEdge, byZoom(12, 1.4, 16, 7, 18, 16), { minzoom: 12 }),
      road('main-edge', ['primary', 'secondary', 'tertiary'], p.mainEdge, byZoom(8, 1.1, 12, 3.2, 16, 10, 18, 22), { minzoom: 8 }),
      road('big-edge', ['motorway', 'trunk'], p.bigEdge, byZoom(5, 1.2, 9, 2.8, 12, 5, 16, 13, 18, 26), { minzoom: 5 }),
      road('small', ['minor', 'service'], p.small, byZoom(12, 0.8, 16, 5, 18, 13), { minzoom: 12 }),
      road('main', ['primary', 'secondary', 'tertiary'], p.main, byZoom(8, 0.5, 12, 2, 16, 8, 18, 18), { minzoom: 8 }),
      road('big', ['motorway', 'trunk'], p.big, byZoom(5, 0.6, 9, 1.7, 12, 3.4, 16, 10, 18, 22), { minzoom: 5 }),
      layer('rail', 'transportation', 'line', { filter: isClass('rail'), minzoom: 9, paint: { 'line-color': p.rail, 'line-width': byZoom(9, 0.6, 14, 1.4), 'line-dasharray': [4, 2] } }),
      layer('peak', 'mountain_peak', 'symbol', {
        minzoom: 10.5,
        layout: { 'text-field': ['concat', '▲ ', NAME], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-max-width': 7, 'text-optional': true },
        paint: { 'text-color': p.quiet, 'text-halo-color': p.halo, 'text-halo-width': 1.2 },
      }),
      layer('water-name', 'water_name', 'symbol', { layout: { 'text-field': NAME, 'text-font': ['Noto Sans Italic'], 'text-size': 11.5, 'text-max-width': 6 }, paint: { 'text-color': p.sea, 'text-halo-color': p.water, 'text-halo-width': 1 } }),
      layer('road-name', 'transportation_name', 'symbol', { filter: isClass('primary', 'secondary', 'trunk', 'motorway'), minzoom: 13, layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'ref'], NAME], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5 }, paint: { 'text-color': p.quiet, 'text-halo-color': p.halo, 'text-halo-width': 1.4 } }),
      place('village', 'village', 10.5, 11.5, 'Noto Sans Regular', p.quiet),
      place('small-place', 'suburb', 12, 11.5, 'Noto Sans Regular', p.quiet),
      place('town-name', 'town', 7, byZoom(7, 11, 12, 15), 'Noto Sans Regular', p.text),
      place('city-name', 'city', 4, byZoom(4, 11, 8, 14, 12, 19), 'Noto Sans Bold', p.text),
      place('state-name', 'state', 4, 11, 'Noto Sans Regular', p.quiet, { maxzoom: 6.5 }),
    ],
  };
}
