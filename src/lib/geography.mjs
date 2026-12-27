import nation from "us-atlas/nation-10m.json" with { type: "json" };
import { feature } from "topojson-client";
const rings = feature(
  nation,
  nation.objects.nation,
).features[0].geometry.coordinates.map(([points]) => {
  const x = points.map((p) => p[0]),
    y = points.map((p) => p[1]);
  return {
    points,
    s: Math.min(...y) - 0.015,
    n: Math.max(...y) + 0.015,
    w: Math.min(...x) - 0.015,
    e: Math.max(...x) + 0.015,
  };
});
export function validUS(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return false;
  // Small coastal/border margin for the generalized Census coastline and bridges.
  return rings.some(({ points, s, n, e, w }) => {
    if (lat < s || lat > n || lng < w || lng > e) return false;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [x, y] = points[i],
        [u, v] = points[j];
      const t = Math.max(
        0,
        Math.min(
          1,
          ((lng - x) * (u - x) + (lat - y) * (v - y)) /
            ((u - x) ** 2 + (v - y) ** 2 || 1),
        ),
      );
      if (
        (lng - x - t * (u - x)) ** 2 + (lat - y - t * (v - y)) ** 2 <
        0.000225
      )
        return true;
      if (y > lat !== v > lat && lng < ((u - x) * (lat - y)) / (v - y) + x)
        inside = !inside;
    }
    return inside;
  });
}
