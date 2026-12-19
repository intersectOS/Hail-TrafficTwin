// Operations-room screen: plans sent from «لو صار الآن» wait for the Emirate's approval (or its
// delegate's); approved plans are drawn live on the map. Plans live in localStorage "hail-plans" and the
// screen follows changes from other tabs of the same browser.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const KEY = (window.HAIL_LIVE && window.HAIL_LIVE.tomtomKey) || "";
  const STORE = "hail-plans";
  const ar = (v) => Number(v).toLocaleString("ar-SA");
  const read = () => { try { return JSON.parse(localStorage.getItem(STORE) || "[]"); } catch { return []; } };
  const write = (all) => { try { localStorage.setItem(STORE, JSON.stringify(all)); } catch { /* storage off */ } };
  const ST = { pending: "بانتظار الاعتماد", approved: "معتمدة", rejected: "مرفوضة", done: "منتهية" };
  const KIND = { closure: "🚧", lane: "🚧", works: "🦺", motorcade: "🚔", mc: "🚔", rain: "🌧", flood: "🌊", multi: "🚧" };
  const time = (iso) => new Date(iso).toLocaleString("ar-SA", { weekday: "short", hour: "numeric", minute: "2-digit" });
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // clock and weather
  const tick = () => { $("oclock").textContent = new Date().toLocaleTimeString("ar-SA", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Asia/Riyadh" }); };
  tick(); setInterval(tick, 1000);
  fetch("https://api.open-meteo.com/v1/forecast?latitude=27.52&longitude=41.69&current=precipitation,temperature_2m&timezone=Asia%2FRiyadh")
    .then((r) => r.json()).then((w) => { const p = w.current.precipitation; $("owx").textContent = p > 0 ? `🌧 مطر ${ar(p)} مم/س · ${ar(Math.round(w.current.temperature_2m))}°` : `☀ ${ar(Math.round(w.current.temperature_2m))}° · لا أمطار`; }).catch(() => {});

  // map
  const map = new maplibregl.Map({ container: "omap", style: "https://tiles.openfreemap.org/styles/dark", center: [41.698, 27.52], zoom: 12.3, attributionControl: { compact: true, customAttribution: "© TomTom · © OpenStreetMap" } });
  window.hailArabicLabels && hailArabicLabels(map);
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
  const empty = { type: "FeatureCollection", features: [] };
  let ready = false;
  map.on("load", () => {
    if (KEY) {
      map.addSource("live", { type: "raster", tiles: [`https://api.tomtom.com/traffic/map/4/tile/flow/relative0-dark/{z}/{x}/{y}.png?key=${KEY}&tileSize=256`], tileSize: 512 });
      map.addLayer({ id: "live", type: "raster", source: "live", paint: { "raster-opacity": 0.9, "raster-saturation": 0.15 } });
      setInterval(() => { const s = map.getSource("live"); if (s && s.setTiles) s.setTiles([`https://api.tomtom.com/traffic/map/4/tile/flow/relative0-dark/{z}/{x}/{y}.png?key=${KEY}&tileSize=256&t=${Date.now()}`]); }, 120000);
    }
    for (const id of ["hot", "cut", "route", "junc"]) map.addSource(id, { type: "geojson", data: empty });
    map.addLayer({ id: "hot", type: "line", source: "hot", layout: { "line-cap": "round" }, paint: { "line-color": ["get", "c"], "line-width": 4, "line-opacity": 0.85 } });
    map.addLayer({ id: "route-h", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": 11, "line-opacity": 0.4 } });
    map.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#a06bff", "line-width": 6.5 } });
    map.addLayer({ id: "cut", type: "line", source: "cut", paint: { "line-color": "#111", "line-width": 7 } });
    map.addLayer({ id: "cut-d", type: "line", source: "cut", paint: { "line-color": "#fff", "line-width": 2.5, "line-dasharray": [1.2, 1.2] } });
    map.addLayer({ id: "junc", type: "circle", source: "junc", paint: { "circle-color": "#f2c14e", "circle-radius": 6, "circle-stroke-color": "#3a1d00", "circle-stroke-width": 2 } });
    window.hailLabelsOnTop && hailLabelsOnTop(map);
    document.querySelectorAll("#omap .maplibregl-compact-show").forEach((x) => x.classList.remove("maplibregl-compact-show"));
    ready = true; draw();
  });

  // list
  let filter = "all", selected = null;
  $("ofilter").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.f; $("ofilter").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); list();
  }));
  function list() {
    const all = read();
    $("c-pending").textContent = ar(all.filter((p) => p.status === "pending").length);
    $("c-approved").textContent = ar(all.filter((p) => p.status === "approved").length);
    $("c-done").textContent = ar(all.filter((p) => p.status === "done" || p.status === "rejected").length);
    const shown = all.filter((p) => filter === "all" || p.status === filter);
    if (!shown.length) {
      $("plans").innerHTML = `<p class="empty">ما فيه خطط ${filter === "all" ? "" : "بهذه الحالة "}حالياً. افتح <a href="whatif.html" target="_blank" rel="noopener">«لو صار الآن»</a>، جرّب حدثاً أو خطة موكب، واضغط «أرسل للاعتماد».</p>`;
      return;
    }
    $("plans").innerHTML = shown.map((p) => `
      <article class="plan ${p.id === selected ? "sel" : ""}" data-id="${p.id}">
        <span class="st ${p.status}">${ST[p.status]}</span> <span class="meta">${KIND[p.kind] || "📍"} من ${esc(p.by)} · ${time(p.sentAt)}</span>
        <h3>${esc(p.title)}</h3>
        <div class="meta">${esc(p.when)}</div>
        <div class="detail">
          <p>${esc(p.summary)}</p>
          <div class="kp">${(p.kpis || []).map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("")}</div>
          ${p.junctions && p.junctions.length ? `<table class="jt"><tbody>${p.junctions.slice(0, 12).map((j) => `<tr><td>${esc(j.name)}</td><td>يُغلق ${esc(j.close)}</td><td>يُفتح ${esc(j.open)}</td></tr>`).join("")}</tbody></table>` : ""}
          ${p.approvedBy ? `<p class="trail">${p.status === "rejected" ? "رفضها" : "اعتمدها"}: ${esc(p.approvedBy)} · ${time(p.decidedAt)}${p.note ? ` · «${esc(p.note)}»` : ""}</p>` : ""}
          <div class="act">
            ${p.status === "pending" ? `<button type="button" class="ok" data-a="approve">اعتماد</button><button type="button" class="no" data-a="reject">رفض</button>` : ""}
            ${p.status === "approved" ? `<button type="button" class="end" data-a="done">إنهاء الخطة</button>` : ""}
            <button type="button" class="del" data-a="del">حذف</button>
          </div>
        </div>
      </article>`).join("");
    $("plans").querySelectorAll(".plan").forEach((el) => el.addEventListener("click", (ev) => {
      const a = ev.target.closest("[data-a]");
      if (a) { ev.stopPropagation(); act(el.dataset.id, a.dataset.a); return; }
      selected = selected === el.dataset.id ? null : el.dataset.id; list(); draw(true);
    }));
  }

  // approval
  let pendingAct = null;
  function act(id, a) {
    const all = read(), p = all.find((x) => x.id === id);
    if (!p) return;
    if (a === "approve" || a === "reject") {
      pendingAct = { id, a };
      $("dlg-t").textContent = a === "approve" ? "اعتماد الخطة" : "رفض الخطة";
      $("dlg-ok").textContent = a === "approve" ? "اعتمد" : "ارفض";
      $("dlg-ok").className = a === "approve" ? "ok" : "no";
      $("dlg-plan").textContent = p.title;
      $("dlg").classList.add("on"); $("dlg-name").focus();
      return;
    }
    if (a === "done") p.status = "done";
    if (a === "del") all.splice(all.indexOf(p), 1);
    write(all); list(); draw();
  }
  $("dlg-cancel").addEventListener("click", () => $("dlg").classList.remove("on"));
  $("dlg-f").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const all = read(), p = all.find((x) => x.id === pendingAct.id);
    if (p) {
      p.status = pendingAct.a === "approve" ? "approved" : "rejected";
      p.approvedBy = $("dlg-name").value.trim(); p.note = $("dlg-note").value.trim(); p.decidedAt = new Date().toISOString();
      write(all);
    }
    $("dlg").classList.remove("on"); $("dlg-note").value = "";
    selected = pendingAct.id; list(); draw(true);
  });

  // map drawing: the selected plan, or every approved plan
  const lines = (arr, props) => (arr || []).filter((c) => c.length > 1).map((c) => ({ type: "Feature", properties: props, geometry: { type: "LineString", coordinates: c } }));
  function draw(frame = false) {
    if (!ready) return;
    const all = read();
    const sel = all.find((p) => p.id === selected);
    const show = sel ? [sel] : all.filter((p) => p.status === "approved");
    const fc = (f) => ({ type: "FeatureCollection", features: f });
    map.getSource("hot").setData(fc(show.flatMap((p) => lines(p.hot, { c: p.status === "approved" ? "#ff7a45" : "#e2a93b" }))));
    map.getSource("cut").setData(fc(show.flatMap((p) => lines(p.cut, {}))));
    map.getSource("route").setData(fc(show.filter((p) => p.route && p.route.length > 1).map((p) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: p.route } }))));
    map.getSource("junc").setData(fc(show.flatMap((p) => (p.junctions || []).filter((j) => j.at).map((j) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: j.at } })))));
    const live = all.filter((p) => p.status === "approved");
    $("obanner").classList.toggle("on", live.length > 0);
    $("obanner").textContent = live.length ? `خطط سير معتمدة الآن: ${live.map((p) => p.title).join(" · ")}` : "";
    if (frame && show.length) {
      const b = new maplibregl.LngLatBounds();
      for (const p of show) for (const arr of [...(p.cut || []), ...(p.hot || []).slice(0, 60), p.route || []]) for (const c of arr) if (Array.isArray(c)) b.extend(c);
      if (!b.isEmpty()) map.fitBounds(b, { padding: 60, maxZoom: 15, duration: 800 });
    }
  }

  addEventListener("storage", (e) => { if (e.key === STORE) { list(); draw(); } });
  list();
})();
