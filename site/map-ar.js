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
        try {
          map.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:ar"], ["get", "name"]]);
          // brighter labels with a dark halo so street names read over the traffic colours
          map.setPaintProperty(l.id, "text-color", "#eef1ec");
          map.setPaintProperty(l.id, "text-halo-color", "rgba(10, 16, 18, 0.95)");
          map.setPaintProperty(l.id, "text-halo-width", 1.6);
          if (/road|street|transportation/i.test(l.id)) map.setLayoutProperty(l.id, "text-size", ["interpolate", ["linear"], ["zoom"], 12, 11, 15, 14, 17, 16]);
        } catch { /* layer without names */ }
      }
    };
    if (map.isStyleLoaded()) apply(); else map.once("load", apply);
  };
})();
