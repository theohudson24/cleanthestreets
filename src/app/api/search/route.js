import { boundedJSON, checkedURL } from "@/lib/network.mjs";
import { guardRead } from "@/lib/security";
import { applyRateLimit, jsonError } from "@/lib/security";
import places from "@/lib/places.json";
const clean = (s) =>
  s.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ").trim();
const regions = new Map();
const cities = new Map(),
  zip = new Map();
for (const [code, city, state, abbr, lat, lng] of places) {
  if (state && abbr) {
    const region = regions.get(abbr) || {
      name: state,
      abbr,
      lat: 0,
      lng: 0,
      count: 0,
    };
    region.lat += lat;
    region.lng += lng;
    region.count++;
    regions.set(abbr, region);
  }
  const name = city + ", " + abbr;
  zip.set(code, { name: name + " " + code, lat, lng, zoom: 14 });
  const entry = cities.get(name) || {
    name,
    keys: [city, city + " " + state, name].map(clean),
    lat: 0,
    lng: 0,
    count: 0,
  };
  entry.lat += lat;
  entry.lng += lng;
  entry.count++;
  cities.set(name, entry);
}
// Group by the shortest accepted query prefix. Only inspect that bucket on submission.
const prefixes = new Map();
for (const city of cities.values()) {
  for (const prefix of new Set(city.keys.map((k) => k.slice(0, 2)))) {
    if (!prefixes.has(prefix)) prefixes.set(prefix, []);
    prefixes.get(prefix).push(city);
  }
}
export async function GET(request) {
  const blocked = await guardRead(request, "search", 20);
  if (blocked) return blocked;
  const text = new URL(request.url).searchParams.get("q")?.trim();
  if (
    !text ||
    text.length < 2 ||
    text.length > 150 ||
    /[\p{Cc}<>]/u.test(text) ||
    new URL(request.url).searchParams.size !== 1
  )
    return jsonError("Enter a city, state, ZIP or street address.", 400);
  const q = clean(text);
  if (/^\d{5}$/.test(q)) return Response.json(zip.has(q) ? [zip.get(q)] : []);
  if (!/^\d+\s/.test(q)) {
    const state = [...regions.values()].find(
      (r) => clean(r.name) === q || clean(r.abbr) === q,
    );
    const matches = (prefixes.get(q.slice(0, 2)) || []).filter((c) =>
      c.keys.some((k) => k.startsWith(q)),
    );
    matches.sort(
      (a, b) =>
        Number(b.keys.includes(q)) - Number(a.keys.includes(q)) ||
        b.count - a.count,
    );
    const results = matches.slice(0, 8).map((c) => ({
      name: c.name,
      lat: c.lat / c.count,
      lng: c.lng / c.count,
      zoom: 12,
    }));
    if (state)
      results.unshift({
        name: state.name + " (state)",
        lat: state.lat / state.count,
        lng: state.lng / state.count,
        zoom: state.abbr === "AK" ? 4 : 6,
      });
    return Response.json(results.slice(0, 8));
  }
  try {
    const now = Date.now();
    for (const [key, entry] of streets)
      if (entry.until <= now) streets.delete(key);
    const key = text.toLowerCase().replace(/\s+/g, " ");
    if (!streets.has(key)) {
      if (streets.size >= 256) streets.delete(streets.keys().next().value);
      streets.set(key, {
        until: now + 15 * 60000,
        promise: address(request, text),
      });
    }
    const value = await streets.get(key).promise;
    if (value instanceof Response) {
      streets.delete(key);
      return value.clone();
    }
    return Response.json(value, { headers: { "Cache-Control": "no-store" } });
  } catch {
    streets.delete(text.toLowerCase().replace(/\s+/g, " "));
    return jsonError("Address service unavailable. Try a city or ZIP.", 503);
  }
}
const streets = new Map();
async function address(request, text) {
  const denied =
    (await applyRateLimit(request, {
      bucket: "census",
      limit: 10,
      windowMs: 60000,
    })) ||
    (await applyRateLimit(request, {
      identity: "global",
      bucket: "census-total",
      limit: 25,
      windowMs: 60000,
    }));
  if (denied) return denied;
  const params = new URLSearchParams({
    address: text,
    benchmark: "Public_AR_Current",
    format: "json",
  });
  const r = await fetch(
    checkedURL(
      "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?" +
        params,
      "census",
    ),
    { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000) },
  );
  if (!r.ok) throw Error();
  const data = await boundedJSON(r, 512 * 1024);
  return data.result.addressMatches
    .slice(0, 8)
    .filter(
      (m) =>
        typeof m?.matchedAddress === "string" &&
        m.matchedAddress.length <= 200 &&
        Number.isFinite(m.coordinates?.x) &&
        Number.isFinite(m.coordinates?.y) &&
        Math.abs(m.coordinates.x) <= 180 &&
        Math.abs(m.coordinates.y) <= 85,
    )
    .map((m) => ({
      name: m.matchedAddress,
      lat: m.coordinates.y,
      lng: m.coordinates.x,
      zoom: 17,
    }));
}
