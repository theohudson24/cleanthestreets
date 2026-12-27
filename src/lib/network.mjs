const feedHosts = new Set([
  "seshat.datasd.org",
  "data.sf.gov",
  "data.austintexas.gov",
  "data.cityofchicago.org",
  "data.cityofnewyork.us",
  "data.lacity.org",
  "api.us.socrata.com",
  "services.arcgis.com",
  "www.arcgis.com",
]);
export function checkedURL(value, kind = "feed") {
  const url = new URL(value);
  const allowed =
    kind === "census"
      ? url.hostname === "geocoding.geo.census.gov" &&
        url.pathname === "/geocoder/locations/onelineaddress"
      : feedHosts.has(url.hostname) ||
        (kind === "link" && url.hostname === "data.sandiego.gov");
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !allowed
  )
    throw Error("Unapproved destination");
  return url.href;
}
export function sourceLink(value) {
  try {
    return checkedURL(value, "link");
  } catch {
    return undefined;
  }
}
export function boundedStream(response, max) {
  const stream = response.body;
  if (!stream || Number(response.headers.get("content-length")) > max) {
    stream?.cancel().catch(() => {});
    throw Error("Invalid response size");
  }
  let bytes = 0;
  return stream.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > max) throw Error("Response size exceeded");
        controller.enqueue(chunk);
      },
    }),
  );
}
export async function boundedJSON(response, max) {
  return new Response(boundedStream(response, max)).json();
}
