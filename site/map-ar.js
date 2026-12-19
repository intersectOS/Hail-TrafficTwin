// Arabic on the base map: MapLibre needs the RTL text plugin to join and order Arabic letters, and the
// labels are switched to the Arabic name where the map data has one.
(() => {
  if (!window.maplibregl) return;
  try {
    if (maplibregl.getRTLTextPluginStatus && maplibregl.getRTLTextPluginStatus() === "unavailable")
      maplibregl.setRTLTextPlugin("https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js", true);
  } catch { /* already set */ }
  window.hailArabicLabels = (map) => {
    const apply = () => {
      for (const l of map.getStyle().layers || []) {
        if (l.type !== "symbol" || !l.layout || !l.layout["text-field"]) continue;
        try { map.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:ar"], ["get", "name"]]); } catch { /* layer without names */ }
      }
    };
    if (map.isStyleLoaded()) apply(); else map.once("load", apply);
  };
})();
