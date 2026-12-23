/*
 * Rome Stop - adattatore della mappa.
 *
 * L'app era scritta per Leaflet. Per far ruotare la mappa (due dita, e un tasto per tornare a Nord) il motore
 * e' ora MapLibre GL JS, che disegna mappe vettoriali (OpenFreeMap, dati OpenStreetMap). Invece di riscrivere
 * tutta l'app, questo file offre sotto il nome "L" le poche funzioni di Leaflet che app.js usa (mappa, segnaposto,
 * cerchi, linee, gruppi di livelli) e le traduce in MapLibre.
 *
 * Differenze da ricordare:
 *  - lo zoom di MapLibre e' quello di Leaflet meno 1 (tessere da 512 pixel): qui si converte, cosi' le soglie dell'app
 *    ("da zoom 16 in su") restano quelle di prima;
 *  - cerchi e linee di un gruppo sono disegnati dalla scheda video (livelli GeoJSON), i segnaposto con icona sono
 *    elementi HTML veri;
 *  - i segnaposto restano dritti quando la mappa gira; le frecce dei mezzi (data-bearing) si correggono da sole.
 */
(function () {
  "use strict";

  const ml = window.maplibregl;
  if (!ml) throw new Error("MapLibre non caricato");

  const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
  // Se lo stile non si scarica (nessuna rete), resta uno sfondo piatto: fermate, percorsi e mezzi si vedono lo stesso.
  const BLANK_STYLE = { version: 8, sources: {}, layers: [{ id: "sfondo", type: "background", paint: { "background-color": "#e8ebf0" } }] };
  const Z = 1;
  let counter = 0;

  /* Tema scuro: si ridipinge la base (sfondo, acqua, strade, nomi). Fermate, linee e mezzi restano dei loro colori. */
  function darkPaint(layer) {
    const id = layer.id;
    if (layer.type === "background") return { "background-color": "#2b3449" };
    if (layer.source !== "openmaptiles" && layer.source !== "ne2_shaded") return null;
    if (layer.type === "symbol") return { "text-color": "#d3dbea", "text-halo-color": "#1d2436" };
    if (layer.type === "raster") return { "raster-brightness-max": 0.35 };
    if (layer.type === "fill") {
      if (/water/.test(id)) return { "fill-color": "#1b2c4a" };
      if (/park|wood/.test(id)) return { "fill-color": "#2c4340" };
      if (id === "building") return { "fill-color": "#374158", "fill-outline-color": "#414c65" };
      return { "fill-color": "#303a50" };
    }
    if (layer.type === "line") {
      if (/waterway/.test(id)) return { "line-color": "#1b2c4a" };
      if (/railway|boundary/.test(id)) return { "line-color": /dashline/.test(id) ? "#2b3449" : "#626f8b" };
      if (/casing/.test(id)) return { "line-color": "#222a3c" };
      if (/motorway/.test(id)) return { "line-color": "#6a7b9d" };
      if (/path|minor|pier|taxiway/.test(id)) return { "line-color": "#46526c" };
      return { "line-color": "#566481" };
    }
    return null;
  }

  function paintBase(map) {
    if (!map._styleOk) return;
    const ml_ = map._ml;
    ml_.getStyle().layers.forEach((layer) => {
      const paint = darkPaint(layer);
      if (!paint) return;
      Object.keys(paint).forEach((name) => {
        const key = layer.id + " " + name;
        if (!(key in map._lightPaint)) map._lightPaint[key] = ml_.getPaintProperty(layer.id, name);
        ml_.setPaintProperty(layer.id, name, map._dark ? paint[name] : map._lightPaint[key]);
      });
    });
  }

  const toLngLat = (point) => (Array.isArray(point) ? [point[1], point[0]] : [point.lng !== undefined ? point.lng : point.lon, point.lat]);

  class Bounds {
    constructor(south, west, north, east) {
      this.s = south; this.w = west; this.n = north; this.e = east;
    }
    getSouth() { return this.s; }
    getNorth() { return this.n; }
    getWest() { return this.w; }
    getEast() { return this.e; }
    contains(point) {
      const lat = Array.isArray(point) ? point[0] : point.lat;
      const lng = Array.isArray(point) ? point[1] : point.lng !== undefined ? point.lng : point.lon;
      return lat >= this.s && lat <= this.n && lng >= this.w && lng <= this.e;
    }
    pad(ratio) {
      const h = (this.n - this.s) * ratio;
      const w = (this.e - this.w) * ratio;
      return new Bounds(this.s - h, this.w - w, this.n + h, this.e + w);
    }
  }

  function boundsOf(input) {
    if (input instanceof Bounds) return input;
    let s = 90, w = 180, n = -90, e = -180;
    input.forEach((p) => {
      const lat = Array.isArray(p) ? p[0] : p.lat;
      const lng = Array.isArray(p) ? p[1] : p.lng !== undefined ? p.lng : p.lon;
      s = Math.min(s, lat); n = Math.max(n, lat); w = Math.min(w, lng); e = Math.max(e, lng);
    });
    return new Bounds(s, w, n, e);
  }

  /* ---------------------------------------------------------------- elementi */

  class Layer {
    constructor() {
      this._uid = ++counter;
      this._group = null;
      this._handlers = {};
    }
    on(types, handler) {
      String(types).split(/\s+/).forEach((type) => { (this._handlers[type] = this._handlers[type] || []).push(handler); });
      return this;
    }
    off(types, handler) {
      String(types).split(/\s+/).forEach((type) => {
        this._handlers[type] = (this._handlers[type] || []).filter((fn) => fn !== handler);
      });
      return this;
    }
    _fire(type, event) {
      (this._handlers[type] || []).slice().forEach((fn) => fn(event || {}));
    }
    addTo(target) {
      (target._root || target)._add(this);
      return this;
    }
    remove() {
      if (this._group) this._group._remove(this);
      return this;
    }
    bindTooltip(text, options) { this._tip = { text, options: options || {} }; return this; }
    bindPopup(content, options) { this._popup = { content, options: options || {} }; return this; }
  }

  class Marker extends Layer {
    constructor(latlng, options) {
      super();
      this._ll = latlng;
      this._o = options || {};
      this._mk = null;
    }
    setLatLng(latlng) {
      this._ll = latlng;
      if (this._mk) this._mk.setLngLat(toLngLat(latlng));
      return this;
    }
    getLatLng() { return { lat: this._ll[0], lng: this._ll[1] }; }
    getElement() { return this._mk ? this._mk.getElement() : null; }
    _mount(map) {
      const icon = this._o.icon || {};
      const element = document.createElement("div");
      element.className = icon.className || "";
      element.innerHTML = icon.html || "";
      const size = icon.iconSize;
      let anchor = "top-left";
      let offset = [0, 0];
      if (size) {
        element.style.width = size[0] + "px";
        element.style.height = size[1] + "px";
        const a = icon.iconAnchor || [size[0] / 2, size[1] / 2];
        anchor = "center";
        offset = [size[0] / 2 - a[0], size[1] / 2 - a[1]];
      }
      element.style.zIndex = String(this._o.zIndexOffset || 0);
      if (this._o.interactive === false) element.style.pointerEvents = "none";
      this._mk = new ml.Marker({ element, anchor, offset }).setLngLat(toLngLat(this._ll)).addTo(map._ml);
      syncArrows(element, map._ml.getBearing());

      if (this._o.interactive !== false) {
        element.addEventListener("click", (event) => {
          // Come in Leaflet, il tocco su un segnaposto non arriva alla mappa sotto.
          event.stopPropagation();
          if (this._popup) this._openPopup(map);
          this._fire("click", { latlng: this.getLatLng(), originalEvent: event });
        });
      }
      if (this._tip && window.matchMedia("(hover: hover)").matches) {
        let tip = null;
        element.addEventListener("mouseenter", () => {
          const o = this._tip.options;
          tip = new ml.Popup({ closeButton: false, closeOnClick: false, className: o.className || "", offset: o.offset ? [o.offset[0], o.offset[1]] : [0, -8], focusAfterOpen: false })
            .setLngLat(toLngLat(this._ll)).setText(String(this._tip.text)).addTo(map._ml);
        });
        element.addEventListener("mouseleave", () => { if (tip) tip.remove(); tip = null; });
      }
    }
    _openPopup(map) {
      const o = this._popup.options;
      const html = typeof this._popup.content === "function" ? this._popup.content() : this._popup.content;
      if (!html) return;
      new ml.Popup({ closeButton: o.closeButton !== false, className: o.className || "", offset: o.offset ? [o.offset[0], o.offset[1]] : [0, 0], maxWidth: "280px", focusAfterOpen: false })
        .setLngLat(toLngLat(this._ll)).setHTML(html).addTo(map._ml);
    }
    _unmount() {
      if (this._mk) this._mk.remove();
      this._mk = null;
    }
  }

  class CircleMarker extends Layer {
    constructor(latlng, options) {
      super();
      this._ll = latlng;
      this._o = options || {};
    }
    _feature() {
      const o = this._o;
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: toLngLat(this._ll) },
        properties: {
          i: this._uid,
          r: o.radius || 10,
          fill: o.fillColor || o.color || "#3388ff",
          stroke: o.color || "#3388ff",
          sw: o.weight === undefined ? 3 : o.weight,
          fo: o.fillOpacity === undefined ? 0.2 : o.fillOpacity,
        },
      };
    }
  }

  class Polyline extends Layer {
    constructor(points, options) {
      super();
      this._pts = points;
      this._o = options || {};
    }
    _feature() {
      const o = this._o;
      return {
        type: "Feature",
        geometry: { type: "LineString", coordinates: this._pts.map(toLngLat) },
        properties: { color: o.color || "#3388ff", weight: o.weight || 3, opacity: o.opacity === undefined ? 1 : o.opacity, dashed: o.dashArray ? 1 : 0 },
      };
    }
  }

  /* ---------------------------------------------------------------- gruppi */

  class LayerGroup {
    constructor() {
      this._id = "g" + ++counter;
      this._items = new Set();
      this._map = null;
      this._queued = false;
      this._ready = false;
    }
    addTo(map) {
      this._map = map;
      this._items.forEach((item) => item._mount && item._mount(map));
      this._queue();
      return this;
    }
    remove() {
      this._items.forEach((item) => item._unmount && item._unmount());
      if (this._map && this._ready) this._dropLayers();
      this._map = null;
      return this;
    }
    addLayer(item) { this._add(item); return this; }
    removeLayer(item) { this._remove(item); return this; }
    _add(item) {
      if (item._group && item._group !== this) item._group._remove(item);
      item._group = this;
      this._items.add(item);
      if (this._map) {
        if (item._mount) item._mount(this._map);
        this._queue();
      }
    }
    _remove(item) {
      if (!this._items.delete(item)) return;
      item._group = null;
      if (item._unmount) item._unmount();
      this._queue();
    }
    clearLayers() {
      this._items.forEach((item) => {
        if (item._unmount) item._unmount();
        item._group = null;
      });
      this._items.clear();
      this._queue();
    }
    // Cerchi e linee si disegnano tutti insieme, una volta sola per ogni "giro" di operazioni.
    _queue() {
      if (!this._map || this._queued) return;
      this._queued = true;
      Promise.resolve().then(() => {
        this._queued = false;
        if (this._map) this._map._whenStyle(() => this._flush());
      });
    }
    _flush() {
      const ml_ = this._map._ml;
      const circles = [];
      const lines = [];
      this._byUid = new Map();
      this._items.forEach((item) => {
        if (item instanceof CircleMarker) { circles.push(item._feature()); this._byUid.set(item._uid, item); }
        else if (item instanceof Polyline) lines.push(item._feature());
      });
      if (!this._ready) {
        if (!circles.length && !lines.length) return;
        this._ready = true;
        const id = this._id;
        ml_.addSource(id + "-lines", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        ml_.addSource(id + "-circles", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        ml_.addLayer({ id: id + "-lines", type: "line", source: id + "-lines", filter: ["==", ["get", "dashed"], 0],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ["get", "color"], "line-width": ["get", "weight"], "line-opacity": ["get", "opacity"] } });
        // Linee tratteggiate (a piedi): puntini rotondi, come "1 8" in Leaflet con tratto da 4 pixel.
        ml_.addLayer({ id: id + "-dash", type: "line", source: id + "-lines", filter: ["==", ["get", "dashed"], 1],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ["get", "color"], "line-width": ["get", "weight"], "line-opacity": ["get", "opacity"], "line-dasharray": [0.25, 2] } });
        ml_.addLayer({ id: id + "-circles", type: "circle", source: id + "-circles",
          paint: { "circle-radius": ["get", "r"], "circle-color": ["get", "fill"], "circle-opacity": ["get", "fo"],
            "circle-stroke-color": ["get", "stroke"], "circle-stroke-width": ["get", "sw"], "circle-stroke-opacity": 1 } });
        ml_.on("click", id + "-circles", (event) => {
          const feature = event.features && event.features[0];
          const item = feature && this._byUid.get(feature.properties.i);
          if (item) item._fire("click", { latlng: { lat: event.lngLat.lat, lng: event.lngLat.lng } });
        });
        ml_.on("mouseenter", id + "-circles", () => { ml_.getCanvas().style.cursor = "pointer"; });
        ml_.on("mouseleave", id + "-circles", () => { ml_.getCanvas().style.cursor = ""; });
      }
      ml_.getSource(this._id + "-lines").setData({ type: "FeatureCollection", features: lines });
      ml_.getSource(this._id + "-circles").setData({ type: "FeatureCollection", features: circles });
    }
    _dropLayers() {
      const ml_ = this._map._ml;
      ["-circles", "-dash", "-lines"].forEach((suffix) => { if (ml_.getLayer(this._id + suffix)) ml_.removeLayer(this._id + suffix); });
      ["-lines", "-circles"].forEach((suffix) => { if (ml_.getSource(this._id + suffix)) ml_.removeSource(this._id + suffix); });
      this._ready = false;
    }
  }

  /* ---------------------------------------------------------------- mappa */

  // Le frecce dei mezzi puntano a una direzione geografica: quando la mappa gira vanno corrette.
  function syncArrows(root, bearing) {
    root.querySelectorAll("[data-bearing]").forEach((el) => {
      el.style.transform = "rotate(" + Math.round(Number(el.dataset.bearing) - bearing) + "deg)";
    });
    if (root.dataset && root.dataset.bearing !== undefined) root.style.transform = "rotate(" + Math.round(Number(root.dataset.bearing) - bearing) + "deg)";
  }

  class LMap {
    constructor(container, options) {
      const opts = options || {};
      this._ml = new ml.Map({
        container,
        style: STYLE_URL,
        center: [12.4964, 41.9028],
        zoom: 12 - Z,
        maxZoom: 19 - Z,
        attributionControl: false,
        pitchWithRotate: false,
        maxPitch: 0,
        touchPitch: false,
        dragRotate: true,
        renderWorldCopies: false,
        fadeDuration: 0,
      });
      this._root = new LayerGroup().addTo(this);
      this._styleOk = false;
      this._styleQueue = [];
      this._styleFallback = false;
      this._lastLongPress = 0;
      this.dragging = {
        enabled: () => this._ml.dragPan.isEnabled(),
        enable: () => this._ml.dragPan.enable(),
        disable: () => this._ml.dragPan.disable(),
      };
      this._ml.on("style.load", () => {
        this._styleOk = true;
        this._lightPaint = {};
        if (this._dark) paintBase(this);
        const queue = this._styleQueue.splice(0);
        queue.forEach((fn) => fn());
      });
      this._ml.on("error", (event) => {
        // Stile non scaricabile: sfondo piatto al posto della mappa, il resto continua a funzionare.
        const url = event && event.error && event.error.url;
        if (!this._styleOk && !this._styleFallback && url && String(url).indexOf("/styles/") !== -1) {
          this._styleFallback = true;
          this._ml.setStyle(BLANK_STYLE);
        }
      });
      this._ml.on("rotate", () => this._syncBearing());
      this._ml.addControl(new ml.AttributionControl({ compact: true }), "bottom-left");
      this._wireLongPress();
      if (opts.center) this.setView(opts.center, opts.zoom);
    }

    _whenStyle(fn) {
      if (this._styleOk) fn();
      else this._styleQueue.push(fn);
    }

    _syncBearing() {
      const bearing = this._ml.getBearing();
      document.querySelectorAll("#map .maplibregl-marker").forEach((el) => syncArrows(el, bearing));
    }

    // Pressione lunga sul telefono: nelle mappe web e' il "contextmenu", qui lo ricostruiamo (iPhone non lo manda).
    _wireLongPress() {
      const container = this._ml.getCanvasContainer();
      let timer = null;
      let start = null;
      const cancel = () => { window.clearTimeout(timer); timer = null; };
      container.addEventListener("pointerdown", (event) => {
        if (event.pointerType !== "touch" || !event.isPrimary) return cancel();
        const rect = container.getBoundingClientRect();
        start = { x: event.clientX, y: event.clientY, rx: event.clientX - rect.left, ry: event.clientY - rect.top };
        cancel();
        timer = window.setTimeout(() => {
          timer = null;
          const ll = this._ml.unproject([start.rx, start.ry]);
          this._lastLongPress = Date.now();
          this._emitContext({ latlng: { lat: ll.lat, lng: ll.lng } });
        }, 520);
      });
      container.addEventListener("pointermove", (event) => {
        if (timer && start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) cancel();
      });
      ["pointerup", "pointercancel", "pointerleave"].forEach((type) => container.addEventListener(type, cancel));
      container.addEventListener("touchstart", (event) => { if (event.touches.length > 1) cancel(); }, { passive: true });
    }

    _emitContext(event) {
      (this._contextHandlers || []).slice().forEach((fn) => fn(event));
    }

    on(types, handler) {
      String(types).split(/\s+/).forEach((type) => {
        if (type === "contextmenu") {
          this._contextHandlers = this._contextHandlers || [];
          this._contextHandlers.push(handler);
          // Android manda il suo contextmenu dopo la pressione lunga, il computer col tasto destro: si evita il doppio.
          this._ml.on("contextmenu", (event) => {
            if (Date.now() - this._lastLongPress < 900) return;
            handler({ latlng: { lat: event.lngLat.lat, lng: event.lngLat.lng }, originalEvent: event.originalEvent });
          });
        } else if (type === "click") {
          this._ml.on("click", (event) => {
            if (Date.now() - this._lastLongPress < 700) return;
            handler({ latlng: { lat: event.lngLat.lat, lng: event.lngLat.lng }, originalEvent: event.originalEvent });
          });
        } else {
          this._ml.on(type, handler);
        }
      });
      return this;
    }

    setView(latlng, zoom, options) {
      const target = { center: toLngLat(latlng) };
      if (zoom !== undefined && zoom !== null) target.zoom = zoom - Z;
      if (options && options.animate) this._ml.easeTo(Object.assign(target, { duration: 450 }));
      else this._ml.jumpTo(target);
      return this;
    }
    setDark(dark) {
      if (Boolean(this._dark) === dark) return this;
      this._dark = dark;
      paintBase(this);
      return this;
    }
    setZoom(zoom) { this._ml.setZoom(zoom - Z); return this; }
    getZoom() { return this._ml.getZoom() + Z; }
    getCenter() { return this._ml.getCenter(); }
    getBounds() {
      const b = this._ml.getBounds();
      return new Bounds(b.getSouth(), b.getWest(), b.getNorth(), b.getEast());
    }
    getSize() {
      const c = this._ml.getContainer();
      return { x: c.clientWidth, y: c.clientHeight };
    }
    getBearing() { return this._ml.getBearing(); }
    resetNorth() { this._ml.easeTo({ bearing: 0, duration: 350 }); return this; }
    invalidateSize() { this._ml.resize(); return this; }
    latLngToContainerPoint(latlng) {
      const p = this._ml.project(toLngLat(latlng));
      return { x: p.x, y: p.y };
    }
    panBy(offset, options) {
      this._ml.panBy([offset[0], offset[1]], { duration: options && options.animate ? 350 : 0 });
      return this;
    }
    // Porta il punto in alto, lasciando libera la parte bassa (dove sale la scheda): "fraction" e' la quota di altezza.
    centerAbove(latlng, zoom, fraction) {
      const size = this.getSize();
      this._ml.easeTo({ center: toLngLat(latlng), zoom: zoom - Z, offset: [0, -size.y * fraction], duration: 450 });
      return this;
    }
    fitBounds(input, options) {
      const o = options || {};
      const b = boundsOf(input);
      let left = 0, right = 0, top = 0, bottom = 0;
      if (o.padding) { left = right = o.padding[0]; top = bottom = o.padding[1]; }
      if (o.paddingTopLeft) { left = o.paddingTopLeft[0]; top = o.paddingTopLeft[1]; }
      if (o.paddingBottomRight) { right = o.paddingBottomRight[0]; bottom = o.paddingBottomRight[1]; }
      const size = this.getSize();
      // Margini troppo grandi per lo schermo: MapLibre rifiuterebbe; si riducono.
      const maxV = Math.max(0, size.y / 2 - 10);
      const maxH = Math.max(0, size.x / 2 - 10);
      const camera = {
        padding: { left: Math.min(left, maxH), right: Math.min(right, maxH), top: Math.min(top, maxV), bottom: Math.min(bottom, maxV) },
        duration: 350,
      };
      // Con maxZoom "undefined" MapLibre calcola NaN: la chiave si mette solo se c e'.
      if (o.maxZoom !== undefined && o.maxZoom !== null) camera.maxZoom = o.maxZoom - Z;
      this._ml.fitBounds([[b.w, b.s], [b.e, b.n]], camera);
      return this;
    }
  }

  const L = {
    map: (container, options) => new LMap(container, options),
    marker: (latlng, options) => new Marker(latlng, options),
    circleMarker: (latlng, options) => new CircleMarker(latlng, options),
    polyline: (points, options) => new Polyline(points, options),
    layerGroup: () => new LayerGroup(),
    divIcon: (options) => options || {},
    tileLayer: () => ({ addTo() { return this; } }),
    DomEvent: { disableScrollPropagation() {}, disableClickPropagation() {} },
  };
  window.L = L;
})();
