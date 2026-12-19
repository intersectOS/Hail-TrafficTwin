// «لو صار الآن»: tap a street on Hail's live traffic map, describe an event, and see where the
// traffic goes (whatif-worker.js does the computation on the simulation's routes for that hour).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const KEY = (window.HAIL_LIVE && window.HAIL_LIVE.tomtomKey) || "";
  const BASE = "data/whatif/";
  const ar = (v, d = 0) => Number(v).toLocaleString("ar-SA", { maximumFractionDigits: d });
  const hailHour = () => (new Date().getUTCHours() + 3) % 24;
  const hourLabel = (h) => (h === 0 ? "12 ليلاً" : h < 5 ? `${h} ليلاً` : h < 12 ? `${h} صباحاً` : h === 12 ? "12 ظهراً" : h < 16 ? `${h - 12} ظهراً` : h < 19 ? `${h - 12} عصراً` : `${h - 12} مساءً`);
  // "دقيقة" with the right Arabic number agreement; under one minute reads as words
  const mins = (x) => {
    if (x < 0.95) return "أقل من دقيقة";
    const v = x < 10 ? Math.round(x * 10) / 10 : Math.round(x);
    if (v === 1) return "دقيقة واحدة";
    if (v === 2) return "دقيقتين";
    return `${ar(v, 1)} ${Number.isInteger(v) && v >= 3 && v <= 10 ? "دقائق" : "دقيقة"}`;
  };
  const meters = (m) => (m > 3000 ? "أكثر من ٣ كم" : `${ar(m >= 1000 ? Math.round(m / 50) * 50 : Math.round(m / 10) * 10)} متر`);
  const TYPES = { closure: "حادث يغلق الطريق", lane: "حادث يغلق مساراً", motorcade: "إغلاق لموكب", works: "حفريات", rain: "مطر", flood: "سيل وادي الأديرع" };
  const clockAt = (h, sec) => { const t = h * 3600 + sec, hh = Math.floor(t / 3600) % 24, mm = Math.floor((t % 3600) / 60); return `${ar(hh % 12 || 12)}:${ar(mm).padStart(2, "٠")} ${hh < 12 ? "ص" : "م"}`; };
  const DUR = { 15: "ربع ساعة", 30: "نص ساعة", 60: "ساعة", 120: "ساعتين" };

  // ------------------------------------------------------------ map
  const map = new maplibregl.Map({
    container: "map", style: "https://tiles.openfreemap.org/styles/dark", center: [41.698, 27.52], zoom: 12.4,
    attributionControl: { compact: true, customAttribution: "© TomTom · © OpenStreetMap" },
  });
  const flowUrl = () => `https://api.tomtom.com/traffic/map/4/tile/flow/relative0-dark/{z}/{x}/{y}.png?key=${KEY}&tileSize=256`;
  function addLive() {
    if (!KEY) { $("live-dot").classList.add("off"); $("live-dot").textContent = "بدون بث"; return; }
    if (map.getLayer("live")) { map.removeLayer("live"); map.removeSource("live"); }
    map.addSource("live", { type: "raster", tiles: [flowUrl()], tileSize: 512 });
    map.addLayer({ id: "live", type: "raster", source: "live", paint: { "raster-opacity": 1, "raster-saturation": 0.15, "raster-contrast": 0.15 } }, map.getLayer("chg") ? "chg" : (window.hailFirstLabel && hailFirstLabel(map)));
    const d = new Date();
    $("wi-clock").textContent = `زحمة حائل الآن · ${d.toLocaleTimeString("ar-SA", { hour: "numeric", minute: "2-digit" })}`;
  }
  const empty = { type: "FeatureCollection", features: [] };
  window.hailArabicLabels && hailArabicLabels(map);
  map.on("load", () => {
    pad();
    setInterval(addLive, 120000);
    for (const id of ["sel", "chg", "cut", "q", "dots", "mc", "mcj"]) map.addSource(id, { type: "geojson", data: empty });
    map.addLayer({ id: "mc-alt", type: "line", source: "mc", filter: ["==", ["get", "k"], "alt"], layout: { "line-cap": "round" }, paint: { "line-color": "#9aa3a6", "line-width": 4, "line-opacity": 0.7, "line-dasharray": [1.5, 1.2] } });
    map.addLayer({ id: "mc-best-halo", type: "line", source: "mc", filter: ["==", ["get", "k"], "best"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 11, "line-opacity": 0.45 } });
    map.addLayer({ id: "mc-best", type: "line", source: "mc", filter: ["==", ["get", "k"], "best"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#a06bff", "line-width": 6.5 } });
    map.addLayer({ id: "chg", type: "line", source: "chg", layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": ["get", "c"], "line-width": ["get", "w"], "line-opacity": 0.95 } });
    map.addLayer({ id: "sel-halo", type: "line", source: "sel", paint: { "line-color": "#ffffff", "line-width": 11, "line-opacity": 0.55 } });
    map.addLayer({ id: "sel", type: "line", source: "sel", layout: { "line-cap": "round" }, paint: { "line-color": "#f2c14e", "line-width": 6 } });
    map.addLayer({ id: "cut", type: "line", source: "cut", paint: { "line-color": "#111", "line-width": 7 } });
    map.addLayer({ id: "cut-dash", type: "line", source: "cut", paint: { "line-color": "#fff", "line-width": 2.5, "line-dasharray": [1.2, 1.2] } });
    map.addLayer({ id: "q", type: "circle", source: "q", paint: { "circle-color": "#f2c14e", "circle-opacity": 0.85,
      "circle-radius": ["interpolate", ["linear"], ["get", "m"], 40, 5, 400, 9, 1500, 13], "circle-stroke-color": "#111", "circle-stroke-width": 1.5 } });
    map.addLayer({ id: "mcj", type: "circle", source: "mcj", paint: { "circle-color": "#f2c14e", "circle-radius": 6, "circle-stroke-color": "#3a1d00", "circle-stroke-width": 2 } });
    map.addLayer({ id: "dots", type: "circle", source: "dots", paint: { "circle-color": "#ffb347", "circle-radius": 3.2, "circle-stroke-color": "#3a1d00", "circle-stroke-width": 0.8 } });
    addLive();
    window.hailLabelsOnTop && hailLabelsOnTop(map);
    document.querySelectorAll("#map .maplibregl-compact-show").forEach((x) => x.classList.remove("maplibregl-compact-show"));
  });

  // ------------------------------------------------------------ graph (geometry, names, lookup)
  let G = null, meta = null;
  const worker = new Worker("whatif-worker.js");
  async function loadGraph() {
    meta = await (await fetch(BASE + "graph.json")).json();
    const buf = await (await fetch(BASE + "graph.bin")).arrayBuffer();
    const dv = new DataView(buf);
    const n = dv.getUint32(4, true), m = dv.getUint32(8, true);
    let p = 12;
    const lanes = new Uint8Array(n), cls = new Uint8Array(n), name = new Uint16Array(n), len = new Float32Array(n);
    for (let i = 0; i < n; i++, p += 20) { len[i] = dv.getFloat32(p + 4, true); lanes[i] = dv.getUint8(p + 12); cls[i] = dv.getUint8(p + 13); name[i] = dv.getUint16(p + 16, true); }
    const succOff = new Uint32Array(buf.slice(p, p + 4 * (n + 1))); p += 4 * (n + 1);
    const succ = new Uint32Array(buf.slice(p, p + 4 * m)); p += 4 * m;
    const geoOff = new Uint32Array(buf.slice(p, p + 4 * (n + 1))); p += 4 * (n + 1);
    const geo = new Uint16Array(buf.slice(p, p + 4 * geoOff[n]));
    const [w, , , nn] = meta.bbox, span = meta.span;
    const lonlat = new Float64Array(geo.length);
    for (let i = 0; i < geo.length; i += 2) { lonlat[i] = w + (geo[i] / 65535) * span; lonlat[i + 1] = nn - (geo[i + 1] / 65535) * span; }
    const pred = Array.from({ length: n }, () => []);
    for (let e = 0; e < n; e++) for (let j = succOff[e]; j < succOff[e + 1]; j++) pred[succ[j]].push(e);
    // grid of edge midpoints for tap lookup
    const cell = 0.004, grid = new Map(), mid = new Float64Array(2 * n), head = new Float32Array(n);
    for (let e = 0; e < n; e++) {
      const a = geoOff[e], b = geoOff[e + 1] - 1;
      const k = (a + b) >> 1;
      mid[2 * e] = lonlat[2 * k]; mid[2 * e + 1] = lonlat[2 * k + 1];
      head[e] = Math.atan2(lonlat[2 * b + 1] - lonlat[2 * a + 1], lonlat[2 * b] - lonlat[2 * a]);
      for (let q = a; q <= b; q++) {
        const key = Math.floor(lonlat[2 * q] / cell) + ":" + Math.floor(lonlat[2 * q + 1] / cell);
        let arr = grid.get(key); if (!arr) grid.set(key, (arr = [])); if (arr[arr.length - 1] !== e) arr.push(e);
      }
    }
    G = { n, lanes, cls, name, len, succOff, succ, geoOff, lonlat, pred, grid, cell, mid, head };
    if (location.search.includes("probe")) window.__wiProbe = (e) => { map.jumpTo({ center: [G.mid[2 * e], G.mid[2 * e + 1]], zoom: 15 }); const q = map.project([G.mid[2 * e], G.mid[2 * e + 1]]); return [q.x, q.y]; };
  }
  const coords = (e) => { const out = []; for (let q = G.geoOff[e]; q < G.geoOff[e + 1]; q++) out.push([G.lonlat[2 * q], G.lonlat[2 * q + 1]]); return out; };
  const nameOf = (e) => meta.names[G.name[e]] || "شارع بدون اسم";
  const line = (e, props = {}) => ({ type: "Feature", properties: props, geometry: { type: "LineString", coordinates: coords(e) } });

  function nearestEdge(lngLat, point) {
    const cx = Math.floor(lngLat.lng / G.cell), cy = Math.floor(lngLat.lat / G.cell);
    let best = -1, bd = 22;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const e of G.grid.get(cx + dx + ":" + (cy + dy)) || []) {
        if (G.cls[e] >= 8) continue; // service roads are not offered
        const c = coords(e);
        for (let k = 0; k + 1 < c.length; k++) {
          const a = map.project(c[k]), b = map.project(c[k + 1]);
          const vx = b.x - a.x, vy = b.y - a.y, t = Math.max(0, Math.min(1, ((point.x - a.x) * vx + (point.y - a.y) * vy) / (vx * vx + vy * vy || 1)));
          const d = Math.hypot(point.x - a.x - t * vx, point.y - a.y - t * vy) - (G.cls[e] <= 4 ? 4 : 0);
          if (d < bd) { bd = d; best = e; }
        }
      }
    }
    return best;
  }
  // the tapped edge plus the same street ahead and behind, about 250 m each way
  function chain(e0) {
    const out = [e0], nm = G.name[e0];
    const grow = (e, next, room) => {
      while (room > 0) {
        const cand = next(e).filter((x) => G.name[x] === nm && nm !== 0 && !out.includes(x) && Math.abs(Math.atan2(Math.sin(G.head[x] - G.head[e]), Math.cos(G.head[x] - G.head[e]))) < 0.8);
        if (!cand.length) break;
        e = cand[0]; out.push(e); room -= G.len[e];
      }
    };
    const succs = (e) => Array.from(G.succ.subarray(G.succOff[e], G.succOff[e + 1]));
    grow(e0, succs, 250); grow(e0, (e) => G.pred[e], 250);
    return out;
  }
  // the other carriageway / direction: same name, nearby, heading the other way
  function opposite(edges) {
    const set = new Set(edges), out = [];
    for (const e of edges) {
      const cx = Math.floor(G.mid[2 * e] / G.cell), cy = Math.floor(G.mid[2 * e + 1] / G.cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const x of G.grid.get(cx + dx + ":" + (cy + dy)) || []) {
        if (set.has(x) || G.name[x] !== G.name[e]) continue;
        const dd = Math.hypot((G.mid[2 * x] - G.mid[2 * e]) * 98000, (G.mid[2 * x + 1] - G.mid[2 * e + 1]) * 111000);
        const dh = Math.abs(Math.atan2(Math.sin(G.head[x] - G.head[e]), Math.cos(G.head[x] - G.head[e])));
        if (dd < 70 && dh > 2.2) { set.add(x); out.push(x); }
      }
    }
    return out;
  }

  // ------------------------------------------------------------ state and steps
  const state = { edges: [], extra: [], type: "closure", dir: "one", hour: hailHour(), dur: 30, lngLat: null, mode: "street", rainMm: 12, rainHour: hailHour(),
    mc: { a: -1, b: -1, hour: hailHour(), min: 0, kmh: 70, lead: 180 } };
  const STEPS = ["s-pick", "s-event", "s-result", "s-mc", "s-mcr", "s-rain"];
  const show = (id) => {
    for (const s of STEPS) $(s).hidden = s !== id;
    document.querySelector(".modes").hidden = !["s-pick", "s-mc", "s-rain"].includes(id);
    $("sheet").classList.remove("min"); $("sheet").scrollTop = 0; pad();
  };
  // keep the map's centre above the sheet on phones
  // setPadding stops a running camera move, so it is only called when the value really changes
  let padB = -1;
  const pad = () => {
    if (window.innerWidth >= 900) return;
    const b = Math.round(Math.min($("sheet").offsetHeight, window.innerHeight * 0.62) / 40) * 40;
    if (b !== padB) { padB = b; map.setPadding({ top: 70, bottom: b, left: 0, right: 0 }); }
  };
  window.addEventListener("resize", pad);
  document.querySelector(".grab").addEventListener("click", () => setTimeout(pad, 50));
  // tap the handle to fold the sheet down and see more of the map
  document.querySelector(".grab").addEventListener("click", () => $("sheet").classList.toggle("min"));
  function chips(groupId, key, cast = (x) => x, obj = state) {
    $(groupId).querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
      $(groupId).querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      obj[key] = cast(b.dataset.v); paintSelection();
    }));
  }
  // hour chips: now first, then the usual peaks
  const hours = [...new Set([hailHour(), 7, 13, 17, 21])];
  $("ev-hour").innerHTML = hours.map((h, i) => `<button type="button" class="chip" data-v="${h}" role="radio" aria-checked="${i === 0}">${i === 0 ? `الآن (${hourLabel(h)})` : hourLabel(h)}</button>`).join("");
  const hourChips = (id) => { $(id).innerHTML = hours.map((h, i) => `<button type="button" class="chip" data-v="${h}" role="radio" aria-checked="${i === 0}">${i === 0 ? `الآن (${hourLabel(h)})` : hourLabel(h)}</button>`).join(""); };
  hourChips("mc-hour"); hourChips("rain-hour");
  chips("ev-type", "type"); chips("ev-dir", "dir"); chips("ev-hour", "hour", Number); chips("ev-dur", "dur", Number);
  chips("mc-hour", "hour", Number, state.mc); chips("mc-min", "min", Number, state.mc); chips("mc-speed", "kmh", Number, state.mc); chips("mc-lead", "lead", Number, state.mc);
  chips("rain-mm", "rainMm", Number); chips("rain-hour", "rainHour", Number);
  // modes
  document.querySelectorAll(".mode").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.m)));
  function setMode(m) {
    state.mode = m;
    document.querySelectorAll(".mode").forEach((x) => x.setAttribute("aria-selected", String(x.dataset.m === m)));
    clearResult(); clearMc();
    if (m === "street") { paintSelection(); show("s-pick"); }
    else { map.getSource("sel") && map.getSource("sel").setData(empty); show(m === "mc" ? "s-mc" : "s-rain"); if (m === "mc") paintMc(); }
  }

  function selectedEdges() { return state.dir === "both" ? [...state.edges, ...opposite(state.edges)] : state.edges; }
  const allPoints = () => [...state.extra, ...(state.edges.length ? [{ edges: selectedEdges(), name: nameOf(state.edges[0]) }] : [])];
  function paintSelection() {
    if (!map.getSource("sel") || state.mode !== "street") return;
    map.getSource("sel").setData({ type: "FeatureCollection", features: allPoints().flatMap((p) => p.edges.map((e) => line(e))) });
    const pts = allPoints();
    $("ev-points").hidden = pts.length < 2;
    $("ev-points").innerHTML = pts.map((p, i) => `<li>${p.name}${i < state.extra.length ? ` <button type="button" data-rm="${i}">شيل</button>` : " (الحالية)"}</li>`).join("");
    $("ev-points").querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => { state.extra.splice(Number(b.dataset.rm), 1); paintSelection(); }));
    $("add-pt").textContent = pts.length >= 1 ? `＋ أضف نقطة إغلاق ${["", "ثانية", "ثالثة", "رابعة", "خامسة"][pts.length] || "أخرى"}` : "＋ أضف نقطة إغلاق";
  }
  $("add-pt").addEventListener("click", () => {
    if (state.edges.length) state.extra.push({ edges: selectedEdges(), name: nameOf(state.edges[0]) });
    state.edges = []; paintSelection();
    $("pick-hint").textContent = `معك ${ar(state.extra.length)} ${state.extra.length === 1 ? "نقطة" : "نقاط"}. اضغط على الشارع التالي اللي بينغلق.`;
    $("pick-hint").hidden = false; show("s-pick");
  });
  function clearResult() { for (const id of ["chg", "cut", "q", "dots"]) map.getSource(id) && map.getSource(id).setData(empty); detours = []; }

  function pickEdges(e, lngLat) {
    state.edges = chain(e); state.lngLat = lngLat;
    const lenM = state.edges.reduce((s, x) => s + G.len[x], 0);
    $("st-name").textContent = nameOf(e);
    $("st-meta").textContent = `مقطع طوله ${ar(lenM)} متر، ${ar(G.lanes[e])} ${G.lanes[e] === 1 ? "مسار" : "مسارات"} في هذا الاتجاه`;
    paintSelection(); clearResult(); show("s-event"); liveSpeed(lngLat);
  }
  const PRESETS = [["طريق الملك عبدالعزيز", "طريق الملك عبدالعزيز"], ["طريق الملك فيصل", "طريق الملك فيصل بن عبدالعزيز"], ["شارع الملك خالد", "شارع الملك خالد"],
    ["شارع الأمير مقرن", "شارع الأمير مقرن بن عبدالعزيز"], ["طريق الملك فهد", "طريق الملك فهد بن عبد العزيز"], ["شارع الإمام محمد بن سعود", "شارع الإمام محمد بن سعود"]];
  const usage = new Map();
  async function busiest(nameIdx) {
    const h = state.hour;
    if (!usage.has(h)) {
      const b = await (await fetch(`${BASE}h${String(h).padStart(2, "0")}.bin`)).arrayBuffer();
      const dv = new DataView(b), w = dv.getUint8(4), n = dv.getUint32(8, true), cnt = new Uint32Array(G.n);
      let p = 12;
      for (let i = 0; i < n; i++) { const L = dv.getUint16(p + 2, true); p += 4; for (let k = 0; k < L; k++, p += w) cnt[w === 4 ? dv.getUint32(p, true) : dv.getUint16(p, true)]++; }
      usage.set(h, cnt);
    }
    const cnt = usage.get(h);
    let best = -1;
    for (let e = 0; e < G.n; e++) if (G.name[e] === nameIdx && (best < 0 || cnt[e] > cnt[best])) best = e;
    return best;
  }
  function fillPresets() {
    const list = PRESETS.map(([label, nm]) => [label, meta.names.indexOf(nm)]).filter(([, i]) => i > 0);
    $("presets").innerHTML = list.map(([nm, i]) => `<button type="button" class="chip" data-n="${i}">${nm}</button>`).join("");
    $("presets").querySelectorAll(".chip").forEach((b) => b.addEventListener("click", async () => {
      const e = await busiest(Number(b.dataset.n));
      if (e < 0) return;
      const ll = { lng: G.mid[2 * e], lat: G.mid[2 * e + 1] };
      pickEdges(e, ll);
      map.flyTo({ center: [ll.lng, ll.lat], zoom: 15, duration: 900 });
    }));
  }

  map.on("click", (ev) => {
    if (!G) return;
    if (state.mode === "mc") { if (!$("s-mc").hidden) mcTap(ev); return; }
    if (state.mode !== "street") return;
    if (!$("s-result").hidden) return; // finish or edit the current result first
    const e = nearestEdge(ev.lngLat, ev.point);
    if (e < 0) return;
    pickEdges(e, ev.lngLat);
  });
  $("st-clear").addEventListener("click", () => { state.edges = []; paintSelection(); show("s-pick"); });

  async function liveSpeed(ll) {
    $("st-now").hidden = true;
    if (!KEY) return;
    try {
      const u = `https://api.tomtom.com/traffic/services/4/flowSegmentData/relative0/10/json?key=${KEY}&point=${ll.lat.toFixed(5)},${ll.lng.toFixed(5)}&unit=KMPH`;
      const d = (await (await fetch(u)).json()).flowSegmentData;
      if (!d) return;
      const r = d.currentSpeed / d.freeFlowSpeed;
      $("st-now").textContent = `الآن على هذا الشارع: ${ar(d.currentSpeed)} كم/س، والمعتاد وهو فاضي ${ar(d.freeFlowSpeed)} كم/س (${r > 0.9 ? "سالك" : r > 0.7 ? "تباطؤ خفيف" : "زحمة"}).`;
      $("st-now").hidden = false;
    } catch { /* live speed is a bonus; the experiment works without it */ }
  }

  // ------------------------------------------------------------ run
  $("go").addEventListener("click", () => runEvent(state.type));
  $("r-edit").addEventListener("click", () => { clearResult(); if (state.mode === "rain") show("s-rain"); else { paintSelection(); show(state.edges.length ? "s-event" : "s-pick"); } });
  $("r-new").addEventListener("click", () => { clearResult(); state.edges = []; state.extra = []; $("pick-hint").hidden = true; setMode(state.mode); });
  let busy = false, lastType = "closure";
  // ---------------------------------------------------------- live speeds around the event
  // TomTom flowSegmentData gives the current and free-flow speed of the road segment at a point,
  // with the segment's shape; every model edge lying on that shape takes current / free-flow.
  const liveCache = new Map();
  async function liveRead(lng, lat) {
    const k = lng.toFixed(4) + "," + lat.toFixed(4), hit = liveCache.get(k);
    if (hit && Date.now() - hit.t < 120000) return hit.d;
    const u = `https://api.tomtom.com/traffic/services/4/flowSegmentData/relative0/10/json?key=${KEY}&point=${lat.toFixed(5)},${lng.toFixed(5)}&unit=KMPH`;
    const f = (await (await fetch(u)).json()).flowSegmentData;
    const d = f ? { cur: f.currentSpeed, free: f.freeFlowSpeed, closed: !!f.roadClosure, pts: (f.coordinates?.coordinate || []).map((c) => [c.longitude, c.latitude]) } : null;
    liveCache.set(k, { t: Date.now(), d });
    return d;
  }
  const midOf = (e) => ({ lng: G.mid[2 * e], lat: G.mid[2 * e + 1] });
  function edgesOnShape(pts) {
    const out = new Set();
    for (const [x, y] of pts) {
      const cx = Math.floor(x / G.cell), cy = Math.floor(y / G.cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const e of G.grid.get(cx + dx + ":" + (cy + dy)) || []) {
        if (G.cls[e] >= 7 || out.has(e)) continue;
        if (Math.hypot((G.mid[2 * e] - x) * 98000, (G.mid[2 * e + 1] - y) * 111000) < 35) out.add(e);
      }
    }
    return out;
  }
  async function liveFactors(points) {
    const segs = await Promise.all(points.slice(0, 10).map((p) => liveRead(p.lng, p.lat).catch(() => null)));
    const f = new Map();
    let slow = 0, read = 0;
    for (const d of segs) {
      if (!d || !d.free || !d.pts.length) continue;
      read++;
      const r = d.closed ? 0.05 : Math.min(1, d.cur / d.free);
      if (r < 0.9) slow++;
      for (const e of edgesOnShape(d.pts)) f.set(e, Math.min(f.get(e) ?? 1, r));
    }
    return { list: [...f.entries()], read, slow };
  }
  function livePoints(r) {
    const pts = [];
    if (state.lngLat && r.type !== "rain") pts.push(state.lngLat);
    const names = r.type === "rain" ? PRESETS.map(([, nm]) => meta.names.indexOf(nm)).filter((i) => i > 0) : r.topRoads.map(([nm]) => nm);
    for (const nm of names.slice(0, 6)) {
      let best = -1;
      for (let e = 0; e < G.n; e++) if (G.name[e] === nm && (best < 0 || Math.abs(r.delta[e]) > Math.abs(r.delta[best]) || (r.type === "rain" && G.lanes[e] > G.lanes[best]))) best = e;
      if (best >= 0) pts.push(midOf(best));
    }
    for (const q of r.queues.slice(0, 2)) pts.push(midOf(q.e));
    return pts;
  }

  let phase = "model", liveInfo = null, lastEvent = null, runHour = hailHour();
  function runEvent(type) {
    if (busy || !G) return;
    busy = true; lastType = type; phase = "model"; liveInfo = null;
    $("go").disabled = true; $("go").textContent = "يحسب…";
    if (type === "rain" || type === "flood") {
      runHour = state.rainHour;
      lastEvent = { type, items: [{ type, edges: type === "flood" ? FLOOD.edges : [] }], rainMm: state.rainMm, duration: 60 };
    } else {
      runHour = state.hour;
      const pts = allPoints();
      lastEvent = { type, items: pts.map((p) => ({ type, edges: p.edges })), duration: state.dur, points: pts.length };
    }
    worker.postMessage({ cmd: "run", base: BASE, hour: runHour, event: lastEvent });
  }
  async function liveRerun(r) {
    if (!KEY || runHour !== hailHour()) {
      $("r-live").textContent = KEY ? "محسوبة على الزحمة المعتادة لهذه الساعة. اختر «الآن» عشان تنحسب على زحمة حائل الحية." : "";
      $("r-live").className = "livebar"; $("r-live").hidden = !KEY; return;
    }
    $("r-live").textContent = "يقرأ الزحمة الحية حول الحدث…"; $("r-live").className = "livebar wait"; $("r-live").hidden = false;
    const lf = await liveFactors(livePoints(r));
    if (!lf.read) { $("r-live").textContent = "تعذّرت قراءة الزحمة الحية الآن، فالنتيجة على الزحمة المعتادة لهذه الساعة."; $("r-live").className = "livebar"; return; }
    liveInfo = lf; phase = "live"; busy = true;
    worker.postMessage({ cmd: "run", base: BASE, hour: runHour, event: { ...lastEvent, live: lf.list } });
  }
  worker.onmessage = (m) => {
    const d = m.data;
    if (d.cmd === "ready") { $("engine-status").textContent = "جاهز."; return; }
    if (d.cmd === "progress") { $("mc-status").textContent = d.text; return; }
    if (d.cmd === "plan") { busy = false; $("mc-go").disabled = false; $("mc-go").textContent = "اقترح خطة الموكب"; renderPlan(d); return; }
    if (d.cmd === "error") { busy = false; $("mc-go").disabled = false; $("mc-go").textContent = "اقترح خطة الموكب"; $("mc-status").textContent = "تعذّر الحساب: " + d.message; $("go").disabled = false; $("go").textContent = "شغّل المحاكاة"; $("engine-status").textContent = "تعذّر الحساب: " + d.message; return; }
    if (d.cmd === "result") {
      busy = false; $("go").disabled = false; $("go").textContent = "شغّل المحاكاة";
      if (phase === "model") { render(d.res, true); liveRerun(d.res); }
      else {
        render(d.res, false);
        const { read, slow } = liveInfo;
        $("r-live").textContent = `محسوبة على زحمة حائل الحية الآن: قرأنا ${ar(read)} ${read > 10 ? "مقطعاً" : read > 2 ? "مقاطع" : "مقطع"} حول الحدث، ${slow ? `${ar(slow)} منها فيها تباطؤ الحين` : "وكلها سالكة الحين"}.`;
        $("r-live").className = "livebar on"; $("r-live").hidden = false;
      }
    }
  };
  worker.postMessage({ cmd: "init", base: BASE });


  // ------------------------------------------------------------ rain, floods and the weather
  let FLOOD = { edges: [], names: [] };
  fetch("whatif-flood.json").then((r) => r.json()).then((d) => { FLOOD = d; }).catch(() => {});
  $("rain-go").addEventListener("click", () => { state.edges = []; state.extra = []; state.lngLat = null; runEvent("rain"); });
  $("flood-go").addEventListener("click", () => { state.edges = []; state.extra = []; state.lngLat = null; runEvent("flood"); });
  const WXCODE = (c) => (c >= 95 ? "عواصف رعدية" : c >= 80 ? "زخات مطر" : c >= 61 ? "مطر" : c >= 51 ? "رذاذ" : c >= 45 ? "ضباب" : c >= 3 ? "غائم" : c >= 1 ? "غائم جزئياً" : "صحو");
  async function weather() {
    try {
      const u = "https://api.open-meteo.com/v1/forecast?latitude=27.52&longitude=41.69&current=precipitation,weather_code,temperature_2m&hourly=precipitation,precipitation_probability&forecast_days=2&timezone=Asia%2FRiyadh";
      const w = await (await fetch(u)).json();
      const nowMm = w.current?.precipitation ?? 0, code = w.current?.weather_code ?? 0, temp = w.current?.temperature_2m;
      const t0 = w.hourly.time.findIndex((t) => t >= w.current.time.slice(0, 13));
      let best = null;
      for (let i = Math.max(0, t0); i < Math.min(w.hourly.time.length, t0 + 24); i++) {
        const mm = w.hourly.precipitation[i], pr = w.hourly.precipitation_probability[i];
        if (mm > 0.2 && (!best || mm > best.mm)) best = { i, mm, pr, h: Number(w.hourly.time[i].slice(11, 13)), day: w.hourly.time[i].slice(0, 10) !== w.current.time.slice(0, 10) };
      }
      const nowTxt = nowMm > 0 ? `يمطر الآن في حائل (${ar(nowMm, 1)} مم في الساعة)` : `الآن في حائل: ${WXCODE(code)}${temp != null ? `، ${ar(Math.round(temp))}°` : ""}`;
      const fcTxt = best ? `متوقع مطر ${best.day ? "بكرة" : "اليوم"} ${hourLabel(best.h)}: ${ar(best.mm, 1)} مم في الساعة، احتمال ${ar(best.pr ?? 0)}٪` : "ما فيه أمطار متوقعة خلال ٢٤ ساعة.";
      $("wx").textContent = nowMm > 0 ? `🌧 ${nowTxt}` : best ? `🌦 ${fcTxt}` : `☀ ${nowTxt}`;
      $("wx").hidden = false;
      $("wx-card").innerHTML = `<p><b>${nowTxt}</b></p><p>${fcTxt}</p>${nowMm > 0 || (best && !best.day) ? `<button type="button" class="chip use" id="wx-use">طبّق ${nowMm > 0 ? "المطر الحالي" : "المطر المتوقع"} على المحاكاة</button>` : ""}<p class="fine">المصدر: Open-Meteo، يتحدّث كل ساعة.</p>`;
      const use = $("wx-use");
      if (use) use.addEventListener("click", () => {
        const mm = nowMm > 0 ? nowMm : best.mm, h = nowMm > 0 ? hailHour() : best.h;
        state.rainMm = Math.max(mm, 0.5); state.rainHour = h;
        const pickChip = (id, v) => $(id).querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-checked", String(Number(x.dataset.v) === v)));
        pickChip("rain-mm", mm <= 2.5 ? 1.5 : mm <= 7.6 ? 5 : 12);
        if (![...$("rain-hour").querySelectorAll(".chip")].some((x) => Number(x.dataset.v) === h)) $("rain-hour").insertAdjacentHTML("beforeend", `<button type="button" class="chip" data-v="${h}" role="radio">${hourLabel(h)}</button>`);
        pickChip("rain-hour", h);
        state.lngLat = null; runEvent("rain");
      });
    } catch {
      $("wx-card").innerHTML = "<p>تعذّرت قراءة الطقس الآن. اختر شدة المطر بنفسك.</p>";
    }
  }
  weather(); setInterval(weather, 30 * 60000);

  // ------------------------------------------------------------ motorcade planner
  const AIRPORT = { lng: 41.6858, lat: 27.4375 }; // Hail Regional Airport (HAS)
  let mkA = null, mkB = null;
  const marker = (cls, txt, ll) => { const el = document.createElement("div"); el.className = "mk " + cls; el.textContent = txt; return new maplibregl.Marker({ element: el }).setLngLat([ll.lng, ll.lat]).addTo(map); };
  function nearestMajor(ll) {
    const cx = Math.floor(ll.lng / G.cell), cy = Math.floor(ll.lat / G.cell);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 6 && best < 0; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (const e of G.grid.get(cx + dx + ":" + (cy + dy)) || []) {
      if (G.cls[e] > 6) continue;
      const d = Math.hypot((G.mid[2 * e] - ll.lng) * 98000, (G.mid[2 * e + 1] - ll.lat) * 111000) * (G.cls[e] <= 4 ? 0.7 : 1);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function setMcPoint(which, ll, label) {
    const e = nearestMajor(ll);
    if (e < 0) return;
    const at = midOf(e);
    if (which === "a") { state.mc.a = e; mkA && mkA.remove(); mkA = marker("a", "أ", at); $("mc-a").textContent = label || nameOf(e); $("mc-a").className = "set"; state.mc.aName = label || nameOf(e); }
    else { state.mc.b = e; mkB && mkB.remove(); mkB = marker("b", "ب", at); $("mc-b").textContent = label || nameOf(e); $("mc-b").className = "set"; state.mc.bName = label || nameOf(e); }
    $("mc-go").disabled = !(state.mc.a >= 0 && state.mc.b >= 0);
    if (state.mc.a >= 0 && state.mc.b >= 0) {
      const b = new maplibregl.LngLatBounds(); b.extend([G.mid[2 * state.mc.a], G.mid[2 * state.mc.a + 1]]); b.extend([G.mid[2 * state.mc.b], G.mid[2 * state.mc.b + 1]]);
      map.fitBounds(b, { padding: 60, maxZoom: 14, duration: 700 });
    }
  }
  function mcTap(ev) {
    if (state.mc.a < 0) setMcPoint("a", ev.lngLat);
    else setMcPoint("b", ev.lngLat);
  }
  function clearMc() {
    map.getSource("mc") && map.getSource("mc").setData(empty);
    map.getSource("mcj") && map.getSource("mcj").setData(empty);
    if (state.mode !== "mc") { mkA && mkA.remove(); mkB && mkB.remove(); }
  }
  function paintMc() { if (mkA) mkA.addTo(map); if (mkB) mkB.addTo(map); }
  $("mc-presets").querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.p === "airport-a") { setMcPoint("a", AIRPORT, "مطار حائل"); map.flyTo({ center: [AIRPORT.lng, AIRPORT.lat], zoom: 13 }); }
    else if (b.dataset.p === "airport-b") setMcPoint("b", AIRPORT, "مطار حائل");
    else if (b.dataset.p === "centre-b") busiest(meta.names.indexOf("طريق الملك عبدالعزيز")).then((e) => { if (e >= 0) setMcPoint("b", midOf(e), "وسط حائل، طريق الملك عبدالعزيز"); });
    else { state.mc.a = state.mc.b = -1; mkA && mkA.remove(); mkB && mkB.remove(); mkA = mkB = null; $("mc-a").textContent = "اضغط على الخريطة"; $("mc-b").textContent = "بعدها اضغط النقطة الثانية"; $("mc-a").className = $("mc-b").className = ""; $("mc-go").disabled = true; clearResult(); clearMc(); }
  }));
  $("mc-go").addEventListener("click", () => {
    if (busy || state.mc.a < 0 || state.mc.b < 0) return;
    busy = true; $("mc-go").disabled = true; $("mc-go").textContent = "يخطط…"; $("mc-status").textContent = "يبحث عن المسارات…";
    const m = state.mc;
    worker.postMessage({ cmd: "plan", base: BASE, hour: m.hour, src: m.a, dst: m.b, opts: { kmh: m.kmh, lead: m.lead, trail: 60, start: m.min * 60, both: true } });
  });
  $("mr-edit").addEventListener("click", () => { clearResult(); clearMc(); show("s-mc"); });
  $("mr-new").addEventListener("click", () => { clearResult(); clearMc(); document.querySelector('[data-p="reset"]').click(); show("s-mc"); });
  const viaNames = (path) => {
    const by = new Map();
    for (const e of path) if (G.name[e]) by.set(G.name[e], (by.get(G.name[e]) || 0) + G.len[e]);
    return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => meta.names[n]);
  };
  function renderPlan(d) {
    $("mc-status").textContent = "";
    if (!d.plans.length) { $("mc-status").textContent = "ما لقينا مسار بين النقطتين. جرّب نقطة على شارع رئيسي."; return; }
    const m = state.mc, best = d.plans[0], W = meta.weight;
    // map
    const feats = [];
    d.plans.slice(1).forEach((p) => feats.push({ type: "Feature", properties: { k: "alt" }, geometry: { type: "LineString", coordinates: p.path.flatMap((e) => coords(e)) } }));
    feats.push({ type: "Feature", properties: { k: "best" }, geometry: { type: "LineString", coordinates: best.path.flatMap((e) => coords(e)) } });
    map.getSource("mc").setData({ type: "FeatureCollection", features: feats });
    const js = best.junctions.filter((j) => j.tls || j.names.length);
    map.getSource("mcj").setData({ type: "FeatureCollection", features: js.map((j) => { const c = coords(best.path[j.i]); return { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: c[c.length - 1] } }; }) });
    const ch = [];
    for (let e = 0; e < G.n; e++) { const dv = d.delta[e]; if (dv > Math.max(25, 3 * W) && G.cls[e] < 8) ch.push(line(e, { c: dv > 300 ? "#ff3b2f" : "#ff7a45", w: 2 + Math.min(5, dv / 120), a: dv, e })); }
    map.getSource("chg").setData({ type: "FeatureCollection", features: ch });
    map.getSource("q").setData(empty); detours = [];
    const b = new maplibregl.LngLatBounds();
    for (const f of feats) for (const c of f.geometry.coordinates) b.extend(c);
    map.fitBounds(b, { padding: window.innerWidth > 900 ? { top: 90, bottom: 40, left: 30, right: 470 } : { top: 30, bottom: 30, left: 24, right: 24 }, maxZoom: 15, duration: 900 });
    // text
    const via = viaNames(best.path);
    const startT = clockAt(m.hour, m.min * 60), endT = clockAt(m.hour, m.min * 60 + best.minutes * 60);
    $("mr-sub").textContent = `من ${m.aName || nameOf(m.a)} إلى ${m.bName || nameOf(m.b)}، يتحرك ${startT} ويوصل ${endT} تقريباً، بسرعة ${ar(m.kmh)} كم/س`;
    const roll = best.rolling, full = best.full;
    const save = full && full.vh > 0 ? Math.round((1 - roll.vh / full.vh) * 100) : 0;
    $("mr-head").textContent = `أفضل مسار عبر ${via.join(" ثم ")}: ${ar(best.lenM / 1000, 1)} كم في ${mins(best.minutes)}. الإغلاق المتتابع مع الموكب يكلّف الناس ${ar(Math.round(roll.vh))} ساعة تأخير${full ? `، مقابل ${ar(Math.round(full.vh))} ساعة لو انغلق المسار كله من البداية للنهاية${save > 0 ? `، يعني أقل بـ ${ar(save)}٪` : ""}` : ""}.`;
    $("mk-j").textContent = ar(js.length);
    $("mk-vh").textContent = ar(Math.round(roll.vh));
    $("mk-aff").textContent = ar(Math.round(roll.aff));
    $("mk-q").textContent = roll.q && roll.q.m > 20 ? meters(roll.q.m) : "لا يوجد";
    const lead = m.lead, base = m.min * 60;
    // one row per crossing street: consecutive junctions with the same cross street within 90 s merge
    const routeName = (i) => { for (let k = i; k >= 0; k--) if (G.name[best.path[k]]) return nameOf(best.path[k]); return "مسار الموكب"; };
    const rows = [];
    for (const j of js) {
      const names = j.names.map((x) => meta.names[x]);
      const last = rows[rows.length - 1];
      if (last && j.at - last.to < 45) { last.to = j.at; last.n++; last.tls = last.tls || j.tls; for (const x of names) if (!last.names.includes(x)) last.names.push(x); }
      else rows.push({ names, from: j.at, to: j.at, n: 1, tls: j.tls, on: routeName(j.i) });
    }
    for (const r of rows) r.nm = r.names.length ? r.names.slice(0, 2).join(" و") : `تقاطع ${r.tls ? "بإشارة" : "فرعي"} على ${r.on}`;
    $("mr-sched").innerHTML = rows.slice(0, 30).map((r, k) => `<tr><td>${ar(k + 1)}</td><td>${r.nm}${r.n > 1 ? ` <small>(${ar(r.n)} تقاطعات)</small>` : ""}${r.tls ? " 🚦" : ""}</td><td>${clockAt(m.hour, base + r.from - lead)}</td><td>${clockAt(m.hour, base + r.to + 60)}</td></tr>`).join("") || `<tr><td colspan="4">ما فيه تقاطعات رئيسية على المسار.</td></tr>`;
    $("mr-routes").innerHTML = d.plans.map((p, i) => `<li class="${i ? "" : "best"}">عبر ${viaNames(p.path).slice(0, 2).join(" و")}: ${ar(p.lenM / 1000, 1)} كم، ${ar(p.junctions.filter((j) => j.tls || j.names.length).length)} تقاطع، تأخير ${ar(Math.round(p.rolling.vh))} ساعة على الناس${i ? "" : '<span class="tagb">المقترح</span>'}</li>`).join("");
    $("mr-sent").hidden = true;
    lastPlan = {
      kind: "mc", title: `موكب: من ${m.aName || nameOf(m.a)} إلى ${m.bName || nameOf(m.b)}`, when: `${startT} إلى ${endT} تقريباً، بسرعة ${ar(m.kmh)} كم/س`, hour: m.hour, duration: Math.round(best.minutes),
      summary: $("mr-head").textContent,
      kpis: [[$("mk-j").textContent, "تقاطع يُغلق مؤقتاً"], [$("mk-vh").textContent, "ساعة تأخير على الناس"], [$("mk-aff").textContent, "سيارة تأثرت"], [$("mk-q").textContent, "أطول طابور"]],
      cut: [], hot: geo(ch.sort((a, b) => b.properties.a - a.properties.a).slice(0, 150).map((f) => f.properties.e)),
      route: best.path.flatMap((e) => coords(e)).map(round),
      junctions: rows.slice(0, 30).map((r0) => ({ name: r0.nm, close: clockAt(m.hour, base + r0.from - lead), open: clockAt(m.hour, base + r0.to + 60), at: (() => { const j = js.find((x) => x.at === r0.from); const c = coords(best.path[j.i]); return round(c[c.length - 1]); })() })),
    };
    show("s-mcr");
  }

  // ------------------------------------------------------------ results
  let detours = [], animT = 0;
  // ------------------------------------------------------------ joint committee: send a plan for approval
  // Plans are kept in this browser (localStorage "hail-plans") and shown live on ops.html in any tab of
  // the same browser; a shared server copy comes later.
  let lastPlan = null;
  const PLANS = "hail-plans";
  const readPlans = () => { try { return JSON.parse(localStorage.getItem(PLANS) || "[]"); } catch { return []; } };
  const round = (c) => [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5];
  const geo = (edges) => edges.slice(0, 400).map((e) => coords(e).map(round));
  function sendPlan(pre) {
    if (!lastPlan) return;
    const by = $(pre + "-by").querySelector('[aria-checked="true"]').dataset.v;
    const plan = { ...lastPlan, id: Date.now().toString(36), by, status: "pending", sentAt: new Date().toISOString() };
    try {
      const all = readPlans(); all.unshift(plan); localStorage.setItem(PLANS, JSON.stringify(all.slice(0, 40)));
      $(pre + "-sent").innerHTML = `وصلت للجنة وتنتظر اعتماد الإمارة. <a href="ops.html" target="_blank" rel="noopener">افتح شاشة غرفة العمليات</a>`;
    } catch { $(pre + "-sent").textContent = "تعذّر الحفظ في هذا المتصفح."; }
    $(pre + "-sent").hidden = false;
  }
  ["r", "mr"].forEach((pre) => {
    $(pre + "-by").querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => $(pre + "-by").querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-checked", String(x === b)))));
    $(pre + "-go").addEventListener("click", () => sendPlan(pre));
  });

  function render(r, frame = true) {
    const W = meta.weight;
    const feats = [];
    const thr = Math.max(25, 3 * W);
    for (let e = 0; e < G.n; e++) {
      const dv = r.delta[e];
      if (Math.abs(dv) < thr || G.cls[e] >= 8) continue;
      const up = dv > 0, mag = Math.min(1, Math.abs(dv) / 600);
      feats.push(line(e, { c: up ? (mag > 0.5 ? "#ff3b2f" : "#ff7a45") : "#3d8fd6", w: 2.5 + 5 * mag, a: Math.abs(dv), e }));
    }
    const isRain = r.type === "rain" || r.type === "flood";
    if (isRain) {
      for (let e = 0; e < G.n; e++) if (G.cls[e] <= 4 && r.ratio[e] > 1.2) feats.push(line(e, { c: r.ratio[e] > 1.6 ? "#ff3b2f" : r.ratio[e] > 1.4 ? "#ff7a45" : "#f2c14e", w: r.ratio[e] > 1.6 ? 5 : 3.5 }));
    }
    map.getSource("chg").setData({ type: "FeatureCollection", features: feats });
    const cut = r.type === "flood" ? FLOOD.edges : r.type === "rain" ? [] : allPoints().flatMap((p) => p.edges);
    map.getSource("cut").setData({ type: "FeatureCollection", features: (r.type === "closure" || r.type === "motorcade" || r.type === "flood") ? cut.map((e) => line(e)) : [] });
    map.getSource("sel").setData({ type: "FeatureCollection", features: (r.type === "lane" || r.type === "works") ? cut.map((e) => line(e)) : [] });
    map.getSource("q").setData({ type: "FeatureCollection", features: r.queues.filter((q) => q.m > 40).slice(0, 8).map((q) => {
      const c = coords(q.e); return { type: "Feature", properties: { m: q.m }, geometry: { type: "Point", coordinates: c[c.length - 1] } };
    }) });
    detours = r.detours.filter((x) => x.path.length > 1).map((x) => {
      const pts = []; for (const e of x.path) for (const c of coords(e)) pts.push(c);
      let L = 0; const cum = [0]; for (let k = 1; k < pts.length; k++) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); cum.push(L); }
      return { pts, cum, L, k: Math.max(1, Math.min(6, Math.round(x.n / (4 * W)))) };
    });

    // text
    const pts = allPoints();
    const street = pts.length === 2 ? "نقطتين" : pts.length > 2 ? `${ar(pts.length)} نقاط` : pts.length ? pts[0].name : "حائل";
    const RAINW = state.rainMm <= 2.5 ? "خفيف" : state.rainMm <= 7.6 ? "متوسط" : "غزير";
    $("r-title").textContent = r.type === "rain" ? `مطر ${RAINW} على حائل` : r.type === "flood" ? `سيل وادي الأديرع ومطر ${RAINW}` : `${TYPES[r.type]}: ${street}`;
    $("r-sub").textContent = `${hourLabel(r.hour)} لمدة ${DUR[r.duration] || r.duration + " دقيقة"}`;
    const q0 = r.queues[0];
    const qName = (q) => { if (q.name) return meta.names[q.name]; for (let j = G.succOff[q.e]; j < G.succOff[q.e + 1]; j++) if (G.name[G.succ[j]]) return "تقاطع " + nameOf(G.succ[j]); return "أقرب تقاطع"; };
    $("k-aff").textContent = ar(Math.round(r.affected || r.vehiclesInWindow));
    $("k-min").textContent = ar(Math.max(0, r.type === "rain" ? r.extraPerVehicleMin : r.extraPerAffectedMin), 1);
    $("k-vh").textContent = ar(Math.max(0, r.extraVehHours), r.extraVehHours < 10 ? 1 : 0);
    $("k-q").textContent = q0 && q0.m > 20 ? meters(q0.m) : "لا يوجد";
    let head;
    if (r.type === "flood") head = `الوادي يجري: أُغلقت ${ar(23)} معبراً أرضياً على ${FLOOD.names.map((x) => x.replace(" بن عبدالعزيز", "").replace(" بن عبدالله", "")).join(" و")} وغيرها، والجسور مفتوحة. ${ar(Math.round(r.affected))} سيارة كانت بتعبر الوادي خلال ساعة، تتأخر الوحدة ${mins(Math.max(0, r.extraPerAffectedMin))} في المتوسط وهي تدوّر على جسر${q0 && q0.m > 40 ? `، وأطول طابور ${q0.m > 3000 ? "" : "حوالي "}${meters(q0.m)} عند ${qName(q0)}` : ""}.`;
    else if (r.type === "rain") head = `المطر يبطّئ المدينة كلها: كل سيارة تتأخر في المتوسط ${mins(Math.max(0, r.extraPerVehicleMin))}، والأشد على الطرق الرئيسية الملوّنة في الخريطة.`;
    else if (!r.affected) head = "ما فيه سيارات تمر بهذا المقطع في هذه الساعة حسب المحاكاة، فالأثر لا يُذكر. جرّب شارعاً رئيسياً أو ساعة ذروة.";
    else head = `${ar(Math.round(r.affected))} سيارة كانت بتمر ${pts.length > 1 ? "من هالنقاط" : "من هنا"} خلال ${DUR[r.duration] || r.duration + " دقيقة"}. ${r.type === "lane" || r.type === "works" ? "بعضها يكمل ببطء وبعضها يغيّر طريقه" : "كلها تتحول لطرق بديلة"}، وتتأخر السيارة المتأثرة ${mins(Math.max(0, r.extraPerAffectedMin))} في المتوسط${q0 && q0.m > 40 ? `، ويتكوّن طابور طوله ${q0.m > 3000 ? "" : "حوالي "}${meters(q0.m)} عند ${qName(q0)}` : ""}.`;
    $("r-head").textContent = head;
    $("k-aff-l").textContent = r.type === "rain" ? "سيارة في الشوارع" : r.type === "flood" ? "سيارة كانت بتعبر الوادي" : "سيارة تأثرت";
    $("k-min-l").textContent = r.type === "rain" ? "دقيقة تأخير لكل سيارة" : "دقيقة تأخير للسيارة المتأثرة";
    $("r-roads").innerHTML = r.topRoads.length
      ? r.topRoads.map(([nm, dv]) => `<li>${meta.names[nm] || "شارع"} <small>+${ar(dv >= 100 ? Math.round(dv / 10) * 10 : Math.round(dv))} سيارة/ساعة</small></li>`).join("")
      : `<li>${r.type === "rain" ? "لا تحويلات: المطر يبطّئ الجميع في أماكنهم" : "لا تحويلات تُذكر"}</li>`;
    $("r-sent").hidden = true;
    lastPlan = {
      kind: r.type, title: $("r-title").textContent, when: $("r-sub").textContent, hour: r.hour, duration: r.duration, summary: $("r-head").textContent,
      kpis: [[$("k-aff").textContent, $("k-aff-l").textContent], [$("k-min").textContent, $("k-min-l").textContent], [$("k-vh").textContent, "ساعة تأخير على المدينة"], [$("k-q").textContent, "أطول طابور"]],
      cut: geo(cut), hot: geo(feats.filter((f) => f.properties.c === "#ff3b2f" || f.properties.c === "#ff7a45").sort((a, b) => (b.properties.a || 0) - (a.properties.a || 0)).slice(0, 150).map((f) => f.properties.e)), route: [], junctions: [],
    };
    show("s-result");
    // frame the affected area
    const b = new maplibregl.LngLatBounds();
    const strong = feats.slice().sort((x, y) => (y.properties.a || 0) - (x.properties.a || 0)).slice(0, r.type === "rain" ? 400 : 60);
    for (const f of strong) for (const c of f.geometry.coordinates) b.extend(c);
    for (const e of cut) for (const c of coords(e)) b.extend(c);
    if (frame && !b.isEmpty()) map.fitBounds(b, { padding: window.innerWidth > 900 ? { top: 90, bottom: 40, left: 30, right: 470 } : { top: 30, bottom: 30, left: 24, right: 24 }, maxZoom: 15.5, duration: 900 });
  }

  // detour dots move along the new routes
  function animate(t) {
    if (detours.length && map.getSource("dots")) {
      animT = t / 1000;
      const pts = [];
      for (const d of detours) for (let j = 0; j < d.k; j++) {
        const s = ((animT * 0.0016 + j / d.k) % 1) * d.L;
        let k = 1; while (k < d.cum.length && d.cum[k] < s) k++;
        if (k >= d.pts.length) continue;
        const a = d.pts[k - 1], b = d.pts[k], f = (s - d.cum[k - 1]) / (d.cum[k] - d.cum[k - 1] || 1);
        pts.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] } });
      }
      map.getSource("dots").setData({ type: "FeatureCollection", features: pts });
    }
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  loadGraph().then(fillPresets).catch(() => { $("engine-status").textContent = "تعذّر تحميل شبكة الطرق."; });
})();
