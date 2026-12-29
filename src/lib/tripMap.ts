// The full-screen trip map (web): photo pins, the roads between stops, and a tilt that stands the hills up. Plain DOM and
// MapLibre, no React, so moving the map never waits for a render.
import { mapStyle } from './mapStyle';

export type Pin = {
  id: string;
  lat: number;
  lon: number;
  name: string;
  colour: string;
  photo?: string | null;
  /** SVG paths on a 24-unit grid, for stops without a photo. */
  icon: string[];
};
export type Road = { colour: string; line: [number, number][]; /** Along real roads; otherwise only which stop comes next. */ real: boolean };
export type Pad = { top: number; bottom: number; left: number; right: number };

const VERSION = '5.24.1';
const FILES = `https://cdn.jsdelivr.net/npm/maplibre-gl@${VERSION}/dist/maplibre-gl`;

type ML = any; // the map library has no types here
let loading: Promise<ML> | null = null;
export function loadMapLibre(): Promise<ML> {
  const w = window as unknown as { maplibregl?: ML };
  if (w.maplibregl) return Promise.resolve(w.maplibregl);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${FILES}.css`;
    document.head.appendChild(css);
    const s = document.createElement('script');
    s.src = `${FILES}.js`;
    s.async = true;
    s.onload = () => resolve(w.maplibregl);
    s.onerror = () => {
      loading = null;
      reject(new Error('map failed to load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

const CSS = `
.tc-map.maplibregl-map{position:absolute;inset:0}
.tc-pin{all:unset;box-sizing:border-box;cursor:pointer;width:44px;height:52px;position:absolute;top:0;left:0;will-change:transform;-webkit-tap-highlight-color:transparent}
.tc-pin i{position:absolute;left:0;top:0;width:44px;height:52px;transform-origin:50% 100%;transition:transform .28s cubic-bezier(.22,.9,.28,1);filter:drop-shadow(0 1px 0 rgba(10,20,45,.35)) drop-shadow(0 4px 5px rgba(10,20,45,.28))}
.tc-pin i::after{content:"";position:absolute;left:16px;top:41px;border:6px solid transparent;border-top:9px solid var(--c);border-bottom:0}
.tc-pin b{position:absolute;inset:0 0 8px 0;border-radius:9px;background:var(--c) center/cover no-repeat;border:2.5px solid var(--c);box-shadow:inset 0 0 0 1.5px #fff;display:flex;align-items:center;justify-content:center;overflow:hidden}
.tc-pin b svg{width:22px;height:22px;fill:none;stroke:#fff;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.tc-pin span{position:absolute;left:50%;top:56px;transform:translateX(-50%);white-space:nowrap;max-width:190px;overflow:hidden;text-overflow:ellipsis;font:600 13px/17px Anek_600,system-ui,sans-serif;color:var(--ink);background:var(--paper);border-radius:5px;padding:3px 8px;opacity:0;pointer-events:none;transition:opacity .16s linear}
.tc-pin[data-on="1"]{z-index:5}
.tc-pin[data-on="1"] i{transform:scale(1.42)}
.tc-pin[data-on="1"] span{opacity:1}
.tc-pin[data-far="1"] i{transform:scale(.66)}
.tc-pin:focus-visible b{outline:3px solid #f0a63c;outline-offset:1px}
.tc-map .maplibregl-ctrl-bottom-left{bottom:128px;left:4px}
.tc-map .maplibregl-ctrl-attrib{font:11px/15px system-ui,sans-serif}
@media (prefers-reduced-motion:reduce){.tc-pin i,.tc-pin span{transition:none}}
`;

/** How far the map leans back in 3D, in degrees. */
const LEAN = 68;

export type TripMapHandle = {
  pins: (list: Pin[], fit: boolean) => void;
  roads: (list: Road[]) => void;
  select: (id: string | null, move?: boolean) => void;
  tilt: (on: boolean) => void;
  fit: () => void;
  destroy: () => void;
};

export function tripMap(ml: ML, el: HTMLElement, o: { centre: [number, number]; zoom: number; dark: boolean; pad: Pad; calm: boolean; onPick: (id: string) => void }): TripMapHandle {
  if (!document.getElementById('tc-map-css')) {
    const s = document.createElement('style');
    s.id = 'tc-map-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  el.classList.add('tc-map');
  const map = new ml.Map({
    container: el,
    style: mapStyle(o.dark),
    center: [o.centre[1], o.centre[0]],
    zoom: o.zoom,
    maxPitch: 75,
    maxZoom: 17,
    attributionControl: false,
    dragRotate: true,
    fadeDuration: o.calm ? 0 : 200,
  });
  map.addControl(new ml.AttributionControl({ compact: true, customAttribution: '<a href="https://www.geoapify.com/">Powered by Geoapify</a>' }), 'bottom-left');
  const move = (ms: number) => (o.calm ? 0 : ms);
  let list: Pin[] = [];
  let marks = new Map<string, { mark: ML; el: HTMLElement; pin: Pin }>();
  let on: string | null = null;
  let tilted = false;
  let ready = false;
  let roads: Road[] = [];

  const drawRoads = () => {
    if (!ready) return;
    const data = { type: 'FeatureCollection', features: roads.filter((r) => r.line.length > 1).map((r) => ({ type: 'Feature', properties: { colour: r.colour, real: r.real }, geometry: { type: 'LineString', coordinates: r.line } })) };
    const src = map.getSource('roads');
    if (src) {
      src.setData(data);
      return;
    }
    map.addSource('roads', { type: 'geojson', data });
    const wide = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 8, a, 14, b];
    const line = { 'line-cap': 'round', 'line-join': 'round' };
    map.addLayer({ id: 'roads-edge', type: 'line', source: 'roads', filter: ['get', 'real'], layout: line, paint: { 'line-color': '#FFFFFF', 'line-width': wide(5, 8.5), 'line-opacity': 0.9 } }, 'village');
    map.addLayer({ id: 'roads-real', type: 'line', source: 'roads', filter: ['get', 'real'], layout: line, paint: { 'line-color': ['get', 'colour'], 'line-width': wide(2.6, 5) } }, 'village');
    map.addLayer({ id: 'roads-next', type: 'line', source: 'roads', filter: ['!', ['get', 'real']], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'colour'], 'line-width': 2.6, 'line-opacity': 0.75, 'line-dasharray': [0.4, 2.2] } }, 'village');
  };
  map.once('load', () => {
    ready = true;
    drawRoads();
    // The map makers' names fold into the (i) once they've been on show for a moment.
    setTimeout(() => el.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'), 6000);
  });

  const fit = () => {
    if (!list.length) return;
    const b = new ml.LngLatBounds();
    list.forEach((p) => b.extend([p.lon, p.lat]));
    map.fitBounds(b, { padding: { ...o.pad, top: o.pad.top + 56 }, maxZoom: 13.2, duration: move(700), pitch: tilted ? LEAN : 0 });
  };

  const make = (p: Pin) => {
    const b = document.createElement('button');
    b.className = 'tc-pin';
    b.type = 'button';
    b.setAttribute('aria-label', p.name);
    b.style.setProperty('--c', p.colour);
    b.style.setProperty('--ink', o.dark ? '#EEF2F8' : '#0F1B2E');
    b.style.setProperty('--paper', o.dark ? '#131F3D' : '#FFFFFF');
    const body = document.createElement('i');
    const face = document.createElement('b');
    if (p.photo) face.style.backgroundImage = `url("${p.photo.replace(/"/g, '%22')}")`;
    else {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      p.icon.forEach((d) => {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', d);
        svg.appendChild(path);
      });
      face.appendChild(svg);
    }
    const label = document.createElement('span');
    label.textContent = p.name;
    body.appendChild(face);
    b.append(body, label);
    b.onclick = (e) => {
      e.stopPropagation();
      o.onPick(p.id);
    };
    return b;
  };

  const mark = () => {
    const far = list.length > 9 && map.getZoom() < 10.5;
    marks.forEach((m, id) => {
      m.el.dataset.on = id === on ? '1' : '';
      m.el.dataset.far = far && id !== on ? '1' : '';
      m.el.style.zIndex = id === on ? '5' : '';
    });
  };
  map.on('zoomend', mark);

  return {
    pins(next, refit) {
      list = next;
      const keep = new Map<string, { mark: ML; el: HTMLElement; pin: Pin }>();
      for (const p of next) {
        const old = marks.get(p.id);
        if (old && old.pin.photo === p.photo && old.pin.lat === p.lat && old.pin.lon === p.lon && old.pin.colour === p.colour) keep.set(p.id, old);
        else {
          old?.mark.remove();
          const e = make(p);
          keep.set(p.id, { el: e, pin: p, mark: new ml.Marker({ element: e, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map) });
        }
      }
      marks.forEach((m, id) => {
        if (keep.get(id) !== m) m.mark.remove();
      });
      marks = keep;
      mark();
      if (refit) fit();
    },
    roads(next) {
      roads = next;
      drawRoads();
    },
    select(id, go = true) {
      on = id;
      mark();
      const p = list.find((x) => x.id === id);
      if (p && go) map.easeTo({ center: [p.lon, p.lat], zoom: tilted ? Math.min(map.getZoom(), 12.2) : Math.max(map.getZoom(), 12.4), padding: o.pad, duration: move(650), pitch: tilted ? LEAN : 0 });
    },
    tilt(up) {
      tilted = up;
      try {
        map.setTerrain(up ? { source: 'height', exaggeration: 1.7 } : null);
      } catch {
        // The land's shape hasn't come in; the map still leans.
      }
      if (!up) {
        map.setBearing(0);
        fit();
        return;
      }
      // Hills only show from a little way off, with the stops in the middle of the view.
      const [lats, lons] = [list.map((p) => p.lat), list.map((p) => p.lon)];
      const mid = list.length ? { center: [(Math.min(...lons) + Math.max(...lons)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2] as [number, number] } : {};
      map.easeTo({ ...mid, offset: [0, 30], pitch: LEAN, bearing: -20, zoom: Math.min(map.getZoom(), 11.4), duration: move(1000) });
    },
    fit,
    destroy() {
      marks.forEach((m) => m.mark.remove());
      map.remove();
    },
  };
}
