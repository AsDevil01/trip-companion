"use strict";
var TM = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // ../../home/claude/trip-companion/src/lib/tripMap.ts
  var tripMap_exports = {};
  __export(tripMap_exports, {
    loadMapLibre: () => loadMapLibre,
    tripMap: () => tripMap
  });

  // ../../home/claude/trip-companion/src/lib/mapStyle.ts
  var TILES = "https://tiles.openfreemap.org/planet";
  var GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
  var LAND = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
  var LIGHT = {
    land: "#E3ECE1",
    town: "#EFEEE6",
    wood: "#C4DAC0",
    grass: "#D5E5CE",
    farm: "#E6ECD9",
    sand: "#F3EBCF",
    rock: "#DDDFD8",
    ice: "#F5FAFC",
    water: "#9BC8DF",
    river: "#86B9D4",
    building: "#DFDDD0",
    small: "#FFFFFF",
    smallEdge: "#CDD6CB",
    main: "#FFFFFF",
    mainEdge: "#BECABD",
    big: "#FFDE93",
    bigEdge: "#DDB25A",
    path: "#A9B8A4",
    rail: "#A9B1B8",
    text: "#26364B",
    quiet: "#53647A",
    halo: "#F4F8F2",
    sea: "#2F6C8C",
    shade: "#4F6F60",
    shine: "#FFFFFF",
    sky: "#CFE3F2",
    haze: "#EAF1EC"
  };
  var DARK = {
    land: "#14223A",
    town: "#1A2A45",
    wood: "#15303A",
    grass: "#172C3C",
    farm: "#17273C",
    sand: "#2A2C3C",
    rock: "#1D2A40",
    ice: "#2D3E5C",
    water: "#0A1730",
    river: "#0F2142",
    building: "#22345A",
    small: "#2B3E63",
    smallEdge: "#14223A",
    main: "#3A5080",
    mainEdge: "#0F1A2E",
    big: "#8C7238",
    bigEdge: "#2A2412",
    path: "#33476D",
    rail: "#3A4B6C",
    text: "#DCE5F5",
    quiet: "#9FB0CC",
    halo: "#0F1B30",
    sea: "#6E9CC4",
    shade: "#030814",
    shine: "#5A78A8",
    sky: "#0B1430",
    haze: "#1A2946"
  };
  var byZoom = (...s) => ["interpolate", ["exponential", 1.4], ["zoom"], ...s];
  var isClass = (...c) => ["match", ["get", "class"], c, true, false];
  var NAME = ["coalesce", ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];
  function mapStyle(dark) {
    const p = dark ? DARK : LIGHT;
    const layer = (id, source, type, rest) => ({ id, type, source: "osm", "source-layer": source, ...rest });
    const road = (id, classes, color, width, more = {}) => layer(id, "transportation", "line", { filter: ["all", isClass(...classes), ["!=", ["get", "brunnel"], "tunnel"]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": width }, ...more });
    const place = (id, cls, minzoom, size, font, color, more = {}) => layer(id, "place", "symbol", {
      filter: isClass(cls),
      minzoom,
      layout: { "text-field": NAME, "text-font": [font], "text-size": size, "text-max-width": 8, "text-padding": 4 },
      paint: { "text-color": color, "text-halo-color": p.halo, "text-halo-width": 1.4 },
      ...more
    });
    return {
      version: 8,
      glyphs: GLYPHS,
      sources: {
        osm: { type: "vector", url: TILES, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openstreetmap.org/copyright">\xA9 OpenStreetMap</a>' },
        // Coarse on purpose: hills need no more, and it keeps the download small.
        relief: { type: "raster-dem", tiles: [LAND], encoding: "terrarium", tileSize: 256, maxzoom: 11, attribution: "Terrain: Mapzen" },
        height: { type: "raster-dem", tiles: [LAND], encoding: "terrarium", tileSize: 256, maxzoom: 11 }
      },
      sky: { "sky-color": p.sky, "horizon-color": p.haze, "fog-color": p.haze, "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.85 },
      layers: [
        { id: "land", type: "background", paint: { "background-color": p.land } },
        layer("farm", "landcover", "fill", { filter: isClass("farmland"), paint: { "fill-color": p.farm } }),
        layer("grass", "landcover", "fill", { filter: isClass("grass", "wetland"), paint: { "fill-color": p.grass } }),
        layer("wood", "landcover", "fill", { filter: isClass("wood"), paint: { "fill-color": p.wood, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.7, 12, 1] } }),
        layer("sand", "landcover", "fill", { filter: isClass("sand"), paint: { "fill-color": p.sand } }),
        layer("rock", "landcover", "fill", { filter: isClass("rock"), paint: { "fill-color": p.rock } }),
        layer("ice", "landcover", "fill", { filter: isClass("ice"), paint: { "fill-color": p.ice } }),
        layer("town", "landuse", "fill", { filter: isClass("residential", "suburb", "neighbourhood"), paint: { "fill-color": p.town, "fill-opacity": 0.8 } }),
        layer("park", "park", "fill", { paint: { "fill-color": p.wood, "fill-opacity": 0.45 } }),
        { id: "hills", type: "hillshade", source: "relief", paint: { "hillshade-shadow-color": p.shade, "hillshade-highlight-color": p.shine, "hillshade-accent-color": p.shade, "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 6, 0.35, 10, 0.55, 14, 0.4] } },
        layer("water", "water", "fill", { filter: ["!=", ["get", "brunnel"], "tunnel"], paint: { "fill-color": p.water } }),
        layer("river", "waterway", "line", { minzoom: 7, paint: { "line-color": p.river, "line-width": byZoom(8, 0.5, 14, 2.4, 18, 8) } }),
        layer("building", "building", "fill", { minzoom: 14, paint: { "fill-color": p.building, "fill-opacity": 0.8 } }),
        road("path", ["path", "track"], p.path, byZoom(12, 0.6, 16, 1.6), { minzoom: 12.5, layout: { "line-cap": "butt" }, paint: { "line-color": p.path, "line-width": byZoom(12, 0.7, 16, 1.6), "line-dasharray": [3, 2] } }),
        road("small-edge", ["minor", "service"], p.smallEdge, byZoom(12, 1.4, 16, 7, 18, 16), { minzoom: 12 }),
        road("main-edge", ["primary", "secondary", "tertiary"], p.mainEdge, byZoom(8, 1.1, 12, 3.2, 16, 10, 18, 22), { minzoom: 8 }),
        road("big-edge", ["motorway", "trunk"], p.bigEdge, byZoom(5, 1.2, 9, 2.8, 12, 5, 16, 13, 18, 26), { minzoom: 5 }),
        road("small", ["minor", "service"], p.small, byZoom(12, 0.8, 16, 5, 18, 13), { minzoom: 12 }),
        road("main", ["primary", "secondary", "tertiary"], p.main, byZoom(8, 0.5, 12, 2, 16, 8, 18, 18), { minzoom: 8 }),
        road("big", ["motorway", "trunk"], p.big, byZoom(5, 0.6, 9, 1.7, 12, 3.4, 16, 10, 18, 22), { minzoom: 5 }),
        layer("rail", "transportation", "line", { filter: isClass("rail"), minzoom: 9, paint: { "line-color": p.rail, "line-width": byZoom(9, 0.6, 14, 1.4), "line-dasharray": [4, 2] } }),
        layer("peak", "mountain_peak", "symbol", {
          minzoom: 10.5,
          layout: { "text-field": ["concat", "\u25B2 ", NAME], "text-font": ["Noto Sans Regular"], "text-size": 10.5, "text-max-width": 7, "text-optional": true },
          paint: { "text-color": p.quiet, "text-halo-color": p.halo, "text-halo-width": 1.2 }
        }),
        layer("water-name", "water_name", "symbol", { layout: { "text-field": NAME, "text-font": ["Noto Sans Italic"], "text-size": 11.5, "text-max-width": 6 }, paint: { "text-color": p.sea, "text-halo-color": p.water, "text-halo-width": 1 } }),
        layer("road-name", "transportation_name", "symbol", { filter: isClass("primary", "secondary", "trunk", "motorway"), minzoom: 13, layout: { "symbol-placement": "line", "text-field": ["coalesce", ["get", "ref"], NAME], "text-font": ["Noto Sans Regular"], "text-size": 10.5 }, paint: { "text-color": p.quiet, "text-halo-color": p.halo, "text-halo-width": 1.4 } }),
        place("village", "village", 10.5, 11.5, "Noto Sans Regular", p.quiet),
        place("small-place", "suburb", 12, 11.5, "Noto Sans Regular", p.quiet),
        place("town-name", "town", 7, byZoom(7, 11, 12, 15), "Noto Sans Regular", p.text),
        place("city-name", "city", 4, byZoom(4, 11, 8, 14, 12, 19), "Noto Sans Bold", p.text),
        place("state-name", "state", 4, 11, "Noto Sans Regular", p.quiet, { maxzoom: 6.5 })
      ]
    };
  }

  // ../../home/claude/trip-companion/src/lib/tripMap.ts
  var VERSION = "5.24.1";
  var FILES = `https://cdn.jsdelivr.net/npm/maplibre-gl@${VERSION}/dist/maplibre-gl`;
  var loading = null;
  function loadMapLibre() {
    const w = window;
    if (w.maplibregl) return Promise.resolve(w.maplibregl);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = `${FILES}.css`;
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = `${FILES}.js`;
      s.async = true;
      s.onload = () => resolve(w.maplibregl);
      s.onerror = () => {
        loading = null;
        reject(new Error("map failed to load"));
      };
      document.head.appendChild(s);
    });
    return loading;
  }
  var CSS = `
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
.tc-map .maplibregl-ctrl-top-left{top:54px}
.tc-map .maplibregl-ctrl-attrib{font:11px/15px system-ui,sans-serif}
@media (prefers-reduced-motion:reduce){.tc-pin i,.tc-pin span{transition:none}}
`;
  var LEAN = 68;
  function tripMap(ml, el, o) {
    if (!document.getElementById("tc-map-css")) {
      const s = document.createElement("style");
      s.id = "tc-map-css";
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    el.classList.add("tc-map");
    const map = new ml.Map({
      container: el,
      style: mapStyle(o.dark),
      center: [o.centre[1], o.centre[0]],
      zoom: o.zoom,
      maxPitch: 75,
      maxZoom: 17,
      attributionControl: false,
      dragRotate: true,
      fadeDuration: o.calm ? 0 : 200
    });
    map.addControl(new ml.AttributionControl({ compact: true }), "top-left");
    const move = (ms) => o.calm ? 0 : ms;
    let list = [];
    let marks = /* @__PURE__ */ new Map();
    let on = null;
    let tilted = false;
    let ready = false;
    let roads = [];
    const drawRoads = () => {
      if (!ready) return;
      const data = { type: "FeatureCollection", features: roads.filter((r) => r.line.length > 1).map((r) => ({ type: "Feature", properties: { colour: r.colour, real: r.real }, geometry: { type: "LineString", coordinates: r.line } })) };
      const src = map.getSource("roads");
      if (src) {
        src.setData(data);
        return;
      }
      map.addSource("roads", { type: "geojson", data });
      const wide = (a, b) => ["interpolate", ["linear"], ["zoom"], 8, a, 14, b];
      const line = { "line-cap": "round", "line-join": "round" };
      map.addLayer({ id: "roads-edge", type: "line", source: "roads", filter: ["get", "real"], layout: line, paint: { "line-color": "#FFFFFF", "line-width": wide(5, 8.5), "line-opacity": 0.9 } }, "village");
      map.addLayer({ id: "roads-real", type: "line", source: "roads", filter: ["get", "real"], layout: line, paint: { "line-color": ["get", "colour"], "line-width": wide(2.6, 5) } }, "village");
      map.addLayer({ id: "roads-next", type: "line", source: "roads", filter: ["!", ["get", "real"]], layout: { "line-cap": "round" }, paint: { "line-color": ["get", "colour"], "line-width": 2.6, "line-opacity": 0.75, "line-dasharray": [0.4, 2.2] } }, "village");
    };
    map.once("load", () => {
      ready = true;
      drawRoads();
      setTimeout(() => el.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show")?.classList.remove("maplibregl-compact-show"), 6e3);
    });
    const fit = () => {
      if (!list.length) return;
      const b = new ml.LngLatBounds();
      list.forEach((p) => b.extend([p.lon, p.lat]));
      map.fitBounds(b, { padding: { ...o.pad, top: o.pad.top + 56 }, maxZoom: 13.2, duration: move(700), pitch: tilted ? LEAN : 0 });
    };
    const make = (p) => {
      const b = document.createElement("button");
      b.className = "tc-pin";
      b.type = "button";
      b.setAttribute("aria-label", p.name);
      b.style.setProperty("--c", p.colour);
      b.style.setProperty("--ink", o.dark ? "#EEF2F8" : "#0F1B2E");
      b.style.setProperty("--paper", o.dark ? "#131F3D" : "#FFFFFF");
      const body = document.createElement("i");
      const face = document.createElement("b");
      if (p.photo) face.style.backgroundImage = `url("${p.photo.replace(/"/g, "%22")}")`;
      else {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        p.icon.forEach((d) => {
          const path = document.createElementNS(ns, "path");
          path.setAttribute("d", d);
          svg.appendChild(path);
        });
        face.appendChild(svg);
      }
      const label = document.createElement("span");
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
        m.el.dataset.on = id === on ? "1" : "";
        m.el.dataset.far = far && id !== on ? "1" : "";
        m.el.style.zIndex = id === on ? "5" : "";
      });
    };
    map.on("zoomend", mark);
    return {
      pins(next, refit) {
        list = next;
        const keep = /* @__PURE__ */ new Map();
        for (const p of next) {
          const old = marks.get(p.id);
          if (old && old.pin.photo === p.photo && old.pin.lat === p.lat && old.pin.lon === p.lon && old.pin.colour === p.colour) keep.set(p.id, old);
          else {
            old?.mark.remove();
            const e = make(p);
            keep.set(p.id, { el: e, pin: p, mark: new ml.Marker({ element: e, anchor: "bottom" }).setLngLat([p.lon, p.lat]).addTo(map) });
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
          map.setTerrain(up ? { source: "height", exaggeration: 1.7 } : null);
        } catch {
        }
        map.easeTo({ pitch: up ? LEAN : 0, bearing: up ? -20 : 0, zoom: up ? Math.min(map.getZoom(), 11.6) : map.getZoom(), duration: move(1e3) });
      },
      fit,
      destroy() {
        marks.forEach((m) => m.mark.remove());
        map.remove();
      }
    };
  }
  return __toCommonJS(tripMap_exports);
})();
