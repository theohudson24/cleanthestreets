import { checkedURL, boundedStream, boundedJSON } from "../src/lib/network.mjs";
import { DateTime } from "luxon";
import { parse } from "csv-parse";
import { Readable } from "node:stream";
import { setTimeout as wait } from "node:timers/promises";
import { sources } from "./sources.mjs";
export async function download(url, signal, fetcher = fetch, pause = wait) {
  if (fetcher === fetch) checkedURL(url);
  for (let attempt = 0; attempt < 4; attempt++) {
    signal.throwIfAborted();
    try {
      const r = await fetcher(url, {
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
      });
      if (r.ok) return r;
      await r.body?.cancel();
      if (r.status !== 429 && r.status < 500)
        throw Error("Rejected HTTP " + r.status);
      const retry = r.headers.get("retry-after");
      if (retry) {
        const delay = /^\d+$/.test(retry)
          ? Number(retry) * 1000
          : Date.parse(retry) - Date.now();
        if (delay > 60000 || (attempt === 3 && delay > 0)) {
          throw Object.assign(
            Error("Publisher requested backoff HTTP " + r.status),
            { retryAt: Date.now() + delay },
          );
        }
        if (delay > 0) await pause(delay);
      }
      if (attempt === 3) throw Error("Unavailable HTTP " + r.status);
    } catch (e) {
      if (e.retryAt || attempt === 3 || e.message.startsWith("Rejected"))
        throw e;
    }
    await pause(1000 * 2 ** attempt + Math.random() * 500);
  }
}
export function partitions(results, first, last) {
  const ids = [];
  for (let y = first; y <= last; y++) {
    const entries = results.filter(
      (x) => x.resource.name === "MyLA311 Cases " + y,
    );
    if (entries.length !== 1 || !/^\w{4}-\w{4}$/.test(entries[0].resource.id))
      throw Error("Verify LA partition " + y);
    ids.push(entries[0].resource.id);
  }
  return ids.reverse();
}
export function houstonPartitions(html) {
  return [
    ...html.matchAll(
      /href="(https:\/\/hfdapp\.houstontx\.gov\/311\/311-CRIS-Public-Data-Extract-D365-YTD-compressed-(\d{4})\.txt[^"]*)"/gi,
    ),
  ].map(([, url, year]) => ({ url, year: Number(year) }));
}
export async function collect(key, { since, watermark, signal, accept }) {
  const s = sources[key],
    get = (url) => download(url, signal),
    json = async (url) => boundedJSON(await get(url), 16 * 1024 ** 2);
  if (key === "sea") {
    const info = async () =>
      (await json(s.dataset + "?f=json")).editingInfo.lastEditDate;
    const version = await info();
    const groups = await json(
      "https://www.arcgis.com/sharing/rest/content/items/d78fa65ba9514c808098da1eaf874ef4/groups?f=json",
    );
    if (!groups.other?.some((g) => g.owner === "SeattleData" && g.isOpenData))
      throw Error("Seattle open data status changed");
    for (let offset = 0; ; offset += 1000) {
      if (offset >= 80000) throw Error("Seattle page budget");
      const params = new URLSearchParams({
        where:
          "INITDT >= DATE '" +
          since +
          "' AND PROBLEMCD='SM-Pothole' AND NOTPOTHOLE='N'",
        outFields:
          "WOKEY,WO_STATUS,RESULTCD,TOTALRPRD,PROBLEMCD,LOCATION,INITDT,COMPDT",
        orderByFields: "WOKEY,OBJECTID",
        returnGeometry: true,
        outSR: 4326,
        resultRecordCount: 1000,
        resultOffset: offset,
        f: "json",
      });
      const data = await json(s.dataset + "/query?" + params);
      if (!data.features) throw Error("Invalid SDOT response");
      for (const f of data.features)
        accept({ ...f.attributes, ...f.geometry }, s.dataset);
      if (!data.exceededTransferLimit) break;
      await wait(500);
    }
    if (version !== (await info())) throw Error("SDOT changed during load");
    return new Date(version);
  }
  if (key === "phl") {
    const carto = async (sql) =>
      (
        await json(
          "https://phl.carto.com/api/v2/sql?" + new URLSearchParams({ q: sql }),
        )
      ).rows;
    const [latest] = await carto(
      "SELECT max(requested_datetime) AS latest FROM public_cases_fc",
    );
    const publication = new Date(latest.latest);
    if (Date.now() - publication > 60 * 3600000)
      throw Error("Stale publication " + publication);
    for (let offset = 0; offset < 80000; offset += 1000) {
      const rows = await carto(
        "SELECT service_request_id,requested_datetime,updated_datetime,status,service_name,address,lat,lon FROM public_cases_fc WHERE service_name IN ('Street Defect','Cracked Street') AND requested_datetime>='" +
          since +
          "' ORDER BY service_request_id,cartodb_id LIMIT 1000 OFFSET " +
          offset,
      );
      for (const row of rows) accept(row, s.dataset);
      if (rows.length < 1000) return publication;
      await wait(500);
    }
    throw Error("Philadelphia page budget");
  }
  if (key === "sd") {
    const response = await get(s.csv),
      published = new Date(response.headers.get("last-modified"));
    let count = 0;
    const stream = Readable.fromWeb(boundedStream(response, 512 * 1024 ** 2));
    const csv = parse({
      columns: true,
      bom: true,
      max_record_size: 64000,
      skip_empty_lines: true,
    });
    csv.on("close", () => stream.destroy());
    stream.on("error", (e) => csv.destroy(e)).pipe(csv);
    for await (const row of csv) {
      if (++count > 1500000) throw Error("Snapshot exceeds size budget");
      if (!row.date_requested || row.date_requested.slice(0, 10) >= since)
        accept(row, s.dataset);
    }
    if (count < 10000) throw Error("Incomplete San Diego CSV");
    return published;
  }
  const current = DateTime.now().setZone(s.zone);
  const ids =
    key === "la"
      ? partitions(
          (
            await json(
              "https://api.us.socrata.com/api/catalog/v1?domains=data.lacity.org&q=MyLA311%20Cases",
            )
          ).results,
          Math.max(2026, Number(since.slice(0, 4))),
          current.year,
        )
      : [s.resource];
  let published;
  for (const id of ids) {
    const base = "https://" + s.host;
    const meta = await json(base + "/api/views/" + id + ".json");
    if ((meta.licenseId || "NYC Open Data") !== s.license)
      throw Error("License changed");
    const fields = [
      s.id,
      s.created,
      s.updated,
      s.closed,
      s.status,
      s.category,
      s.lat,
      s.lng,
      s.address,
      s.reason,
      s.parent,
      ...(s.extra || "").split(","),
    ].filter(Boolean);
    if (fields.some((f) => !meta.columns.some((c) => c.fieldName === f)))
      throw Error("Source schema changed");
    published ??= new Date(meta.rowsUpdatedAt * 1000);
    const clauses = [
      s.category +
        " in (" +
        Object.keys(s.types)
          .map((t) => "'" + t + "'")
          .join(",") +
        ")",
      s.created + ">='" + since + "'",
      s.where,
    ].filter(Boolean);
    if (watermark && key !== "waymo") {
      const start = DateTime.fromJSDate(watermark)
        .setZone(s.zone)
        .minus({ days: 3 })
        .toISODate();
      clauses.push(
        "(" +
          [s.created, s.updated, s.closed]
            .filter(Boolean)
            .map((x) => x + ">='" + start + "'")
            .join(" OR ") +
          ")",
      );
    }
    const size = 2500;
    for (let offset = 0; ; offset += size) {
      if (offset >= 150000) throw Error("Partition exceeds page budget");
      const params = new URLSearchParams({
        $select: fields.join(","),
        $where: clauses.join(" AND "),
        $order: s.id + " ASC,:id ASC",
        $offset: offset,
        $limit: size,
      });
      const rows = await json(base + "/resource/" + id + ".json?" + params);
      if (!Array.isArray(rows)) throw Error("Unexpected response");
      for (const r of rows) accept(r, base + "/d/" + id);
      if (rows.length < size) break;
      await wait(400);
    }
    if (
      (await json(base + "/api/views/" + id + ".json")).rowsUpdatedAt !==
      meta.rowsUpdatedAt
    )
      throw Error("Publisher changed during pagination");
  }
  return published;
}
