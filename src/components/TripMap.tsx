// The trip's places on a map: OpenFreeMap tiles drawn by MapLibre (both free, no key). The map library is
// loaded from a CDN the first time a map is shown, so the app itself stays small. Web only; elsewhere it shows
// nothing and the "Open in Maps" links remain.
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { T } from '@/components/ui';
import type { MapPoint } from '@/lib/extras';
import { useTheme } from '@/theme';

const VERSION = '5.24.1';
const JS = `https://cdn.jsdelivr.net/npm/maplibre-gl@${VERSION}/dist/maplibre-gl.js`;
const CSS = `https://cdn.jsdelivr.net/npm/maplibre-gl@${VERSION}/dist/maplibre-gl.css`;
const STYLE = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/dark', fallback: 'https://tiles.openfreemap.org/styles/liberty' };

type ML = any; // the map library has no types here
let loading: Promise<ML> | null = null;
function loadMapLibre(): Promise<ML> {
  const w = window as unknown as { maplibregl?: ML };
  if (w.maplibregl) return Promise.resolve(w.maplibregl);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = CSS;
    document.head.appendChild(css);
    const s = document.createElement('script');
    s.src = JS;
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

/** Day colours for the pins, so each day reads apart. */
export const DAY_COLOURS = ['#285FCB', '#D56E58', '#1F7A4D', '#8A5E25', '#7B4BB7', '#1B6F73', '#B23A2B'];

type Props = {
  points: MapPoint[];
  centre?: { lat: number; lon: number } | null;
  height?: number;
  /** Highlight one day; the rest fade. */
  day?: number | null;
  /** Connect each day's places in order. */
  route?: boolean;
  onPick?: (p: MapPoint) => void;
  /** Centre on this place and show its name (a card picked below the map). */
  focus?: { lat: number; lon: number } | null;
};

export function TripMap({ points, centre, height = 220, day = null, route = true, onPick, focus = null }: Props) {
  const { c, dark } = useTheme();
  const box = useRef<ML>(null);
  const map = useRef<ML>(null);
  const markers = useRef<ML[]>([]);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const shown = day ? points.filter((p) => p.day === day) : points;
  const key = JSON.stringify(shown.map((p) => [p.lat, p.lon, p.day]));

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let gone = false;
    loadMapLibre()
      .then((maplibregl) => {
        const el = box.current as unknown as HTMLElement | null;
        if (gone || !el || map.current) return;
        const m = new maplibregl.Map({
          container: el,
          style: dark ? STYLE.dark : STYLE.light,
          center: centre ? [centre.lon, centre.lat] : [78.9, 20.6],
          zoom: centre ? 10 : 4,
          attributionControl: { compact: true },
          cooperativeGestures: true,
        });
        let swapped = false;
        m.on('error', () => {
          // A style that won't load falls back to the standard one.
          if (!swapped && !m.isStyleLoaded()) {
            swapped = true;
            m.setStyle(STYLE.fallback);
          }
        });
        m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        map.current = m;
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      map.current?.remove();
      map.current = null;
      setReady(false);
    };
    // The map is made once; points are drawn by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark]);

  useEffect(() => {
    const m = map.current;
    const maplibregl = (window as unknown as { maplibregl?: ML }).maplibregl;
    if (!ready || !m || !maplibregl) return;
    const draw = () => {
      markers.current.forEach((x) => x.remove());
      markers.current = [];
      shown.forEach((p, i) => {
        const dot = document.createElement('button');
        const colour = DAY_COLOURS[(p.day - 1) % DAY_COLOURS.length];
        dot.setAttribute('aria-label', `${p.name}, day ${p.day}`);
        dot.textContent = String(day ? i + 1 : p.day);
        Object.assign(dot.style, {
          width: '24px',
          height: '24px',
          borderRadius: '12px',
          border: '2px solid #fff',
          background: colour,
          color: '#fff',
          font: '600 11px system-ui, sans-serif',
          boxShadow: '0 1px 4px rgba(0,0,0,.35)',
          cursor: 'pointer',
          padding: '0',
        });
        dot.onclick = () => onPick?.(p);
        const pop = new maplibregl.Popup({ offset: 14, closeButton: false }).setText(p.name);
        markers.current.push(new maplibregl.Marker({ element: dot }).setLngLat([p.lon, p.lat]).setPopup(pop).addTo(m));
      });
      const lines = Array.from(new Set(shown.map((p) => p.day))).map((d) => ({
        type: 'Feature',
        properties: { colour: DAY_COLOURS[(d - 1) % DAY_COLOURS.length] },
        geometry: { type: 'LineString', coordinates: shown.filter((p) => p.day === d).map((p) => [p.lon, p.lat]) },
      }));
      const data = { type: 'FeatureCollection', features: route ? lines.filter((l) => l.geometry.coordinates.length > 1) : [] };
      if (m.getSource('route')) m.getSource('route').setData(data);
      else {
        m.addSource('route', { type: 'geojson', data });
        m.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': ['get', 'colour'], 'line-width': 2.5, 'line-opacity': 0.7, 'line-dasharray': [2, 1.5] } });
      }
      if (shown.length > 1) {
        const b = new maplibregl.LngLatBounds();
        shown.forEach((p) => b.extend([p.lon, p.lat]));
        m.fitBounds(b, { padding: 40, maxZoom: 13, duration: 400 });
      } else if (shown.length === 1) m.easeTo({ center: [shown[0].lon, shown[0].lat], zoom: 12, duration: 400 });
    };
    if (m.isStyleLoaded()) draw();
    else m.once('load', draw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, route, ready]);

  // A picked place: fly to it and open its label; the rest close.
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !focus) return;
    m.easeTo({ center: [focus.lon, focus.lat], zoom: Math.max(m.getZoom?.() ?? 12, 13.5), duration: 450 });
    // After the tap has finished: a tap on a pin also toggles its label, and would close it again.
    const t = setTimeout(() => {
      markers.current.forEach((mk) => {
        const at = mk.getLngLat();
        const hit = Math.abs(at.lat - focus.lat) < 1e-6 && Math.abs(at.lng - focus.lon) < 1e-6;
        const pop = mk.getPopup();
        if (hit !== pop.isOpen()) mk.togglePopup();
      });
    }, 80);
    return () => clearTimeout(t);
  }, [focus, ready, key]);

  if (Platform.OS !== 'web') return null;
  if (failed)
    return (
      <View style={{ height: 60, borderRadius: 10, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center' }}>
        <T v="caption" c="textSecondary">
          The map couldn&apos;t load right now.
        </T>
      </View>
    );
  return <View ref={box} accessibilityLabel="Map of the trip's places" style={{ height, borderRadius: 10, overflow: 'hidden', backgroundColor: c.sunken }} />;
}
