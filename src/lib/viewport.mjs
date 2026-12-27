import { Prisma as P } from "@prisma/client";
import { z } from "zod";
import { categories, states } from "./road.mjs";
const num = (a, b) =>
  z
    .string()
    .trim()
    .regex(/^-?(?:\d{1,3})(?:\.\d+)?(?:e-?\d+)?$/i)
    .pipe(z.coerce.number().min(a).max(b));
export const query = z
  .object({
    south: num(-90, 90),
    north: num(-90, 90),
    west: num(-180, 180),
    east: num(-180, 180),
    zoom: num(1, 20).pipe(z.number().int()),
    category: z.enum(Object.keys(categories)).optional(),
    status: z.enum(["active", "all", ...Object.keys(states)]).default("active"),
    source: z
      .string()
      .regex(/^[a-z]{2,20}$/)
      .optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
  })
  .strict()
  .refine(
    (v) =>
      v.north > v.south &&
      v.west !== v.east &&
      !(v.west === 180 && v.east === -180),
    "Invalid bounds",
  );
export function viewportSQL({
  south,
  north,
  west,
  east,
  zoom,
  category,
  source,
  status,
  page,
}) {
  const lon =
    west < east
      ? P.sql`r.longitude BETWEEN ${String(west)}::float8 AND ${String(east)}::float8`
      : P.sql`(r.longitude>=${String(west)}::float8 OR r.longitude<=${String(east)}::float8)`;
  const coverage =
    west < east
      ? P.sql`(bounds->>3)::float>=${String(west)}::float8 AND (bounds->>1)::float<=${String(east)}::float8`
      : P.sql`((bounds->>3)::float>=${String(west)}::float8 OR (bounds->>1)::float<=${String(east)}::float8)`;
  const cell = Math.max(
    (360 / 2 ** zoom) * 0.29,
    (north - south) / 16,
    ((east - west + 360) % 360 || 360) / 24,
  );
  const active = P.sql`r.status IN ('reported','in_progress','possible') AND NOT coalesce(f.stale,false)
    AND coalesce(r."confirmedAt",r."createdAt") >= (now() AT TIME ZONE 'UTC') -
      (CASE WHEN r.status='possible' THEN ${Number(process.env.VEHICLE_DAYS || 7)}::int ELSE ${Number(process.env.ACTIVE_DAYS || 90)}::int END)*interval '1 day'`;
  const filters = [
    category ? P.sql`r."issueType"=${category}::"IssueType"` : P.sql`true`,
    source ? P.sql`coalesce("sourceKey",'community')=${source}` : P.sql`true`,
    status === "all"
      ? P.sql`true`
      : status === "active"
        ? active
        : status === "stale"
          ? P.sql`(f.stale OR (r.status IN ('reported','in_progress','possible') AND coalesce(r."confirmedAt",r."createdAt") < (now() AT TIME ZONE 'UTC')-interval '60 days'))`
          : P.sql`r.status=${status}::"ReportStatus"`,
  ];
  // Keep the grid narrow. Fetch addresses, ages and attribution for visible records only.
  const visible = P.sql`FROM "Report" r LEFT JOIN feeds f ON r."sourceKey"=f.key
 WHERE NOT r.hidden AND (r."sourceKey" IS NULL OR f.key IS NOT NULL)
 AND r."issueType" IN ('pothole','cracked_pavement','uneven_surface','failed_repair','other_road_damage')
 AND r.latitude BETWEEN ${String(south)}::float8 AND ${String(north)}::float8 AND ${lon}`;
  const available =
    category || source || status !== "all"
      ? P.sql`SELECT count(*)::int ${visible}`
      : P.sql`SELECT count(*)::int FROM matches`;
  return P.sql`
 WITH feeds AS MATERIALIZED (SELECT key,name,bounds,health,published,success,
 (health='stale' OR least(published,success)<now()-tolerance*interval '1 hour') stale FROM "Source" WHERE enabled),
 matches AS MATERIALIZED (
 SELECT r.id,r.latitude,r.longitude,r."createdAt" ${visible} AND ${P.join(filters, " AND ")}),
 grid AS MATERIALIZED (SELECT count(*) n,avg(latitude) latitude,avg(longitude) longitude,min(id) id FROM matches
 GROUP BY floor(latitude/${String(cell)}::float8),floor(longitude/${String(cell)}::float8)),
 page AS MATERIALIZED (SELECT id,"createdAt" FROM matches ORDER BY "createdAt" DESC,id DESC LIMIT 30 OFFSET ${(page - 1) * 30}),
 cards AS MATERIALIZED (
 SELECT r.id,r.latitude,r.longitude,r."issueType",r.status,r."sourceKey",r."createdAt" AT TIME ZONE 'UTC' AS "createdAt",r."confirmedAt" AT TIME ZONE 'UTC' AS "confirmedAt",r.address,r.city,r.state,
 coalesce(f.name,'Community') publisher,coalesce(f.stale,false) stale,
 extract(epoch from (now()-coalesce(r."confirmedAt",r."createdAt")))/86400 days
 FROM (SELECT id FROM page UNION SELECT id FROM grid WHERE n=1) ids
 JOIN LATERAL (SELECT * FROM "Report" WHERE id=ids.id OFFSET 0) r ON true
 LEFT JOIN feeds f ON f.key=r."sourceKey"),
 pins AS (SELECT CASE WHEN g.n=1 THEN to_jsonb(m) ELSE jsonb_build_object('count',g.n,'latitude',g.latitude,'longitude',g.longitude) END pin
 FROM grid g LEFT JOIN cards m ON m.id=g.id AND g.n=1)
 SELECT (SELECT count(*)::int FROM matches) total,(${available}) available,
 (SELECT coalesce(jsonb_agg(pin),'[]') FROM pins) pins,
 (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY p."createdAt" DESC,p.id DESC),'[]') FROM page p JOIN cards c ON c.id=p.id) items,
 (SELECT coalesce(jsonb_agg(to_jsonb(f)-'bounds'),'[]') FROM feeds f WHERE (bounds->>2)::float>=${String(south)}::float8 AND (bounds->>0)::float<=${String(north)}::float8 AND ${coverage}) coverage`;
}
