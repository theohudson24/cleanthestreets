import { DateTime } from "luxon";
const west = "America/Los_Angeles",
  central = "America/Chicago",
  east = "America/New_York";
const damage = "other_road_damage";
const austin = [30, -98.1, 30.6, -97.45];
// South, west, north, east are screening envelopes, not jurisdiction polygons.
function source(
  name,
  city,
  state,
  bounds,
  zone,
  url,
  license,
  fields,
  types,
  extra = {},
) {
  const [
    id,
    created,
    updated,
    closed,
    status,
    category,
    lat,
    lng,
    address,
    reason,
    parent,
  ] = fields.split(" ");
  const [host, resource] = url.split("/");
  const dataset = url.startsWith("https:")
    ? url
    : "https://" + host + "/d/" + resource;
  return {
    name,
    city,
    state,
    bounds,
    zone,
    dataset,
    license,
    id,
    created,
    updated,
    closed,
    status,
    category,
    lat,
    lng,
    address,
    reason,
    parent,
    types,
    host,
    resource,
    kind: "municipal",
    cadence: 24,
    tolerance: 60,
    ...extra,
  };
}
export const sources = {
  sd: source(
    "San Diego Get It Done",
    "San Diego",
    "CA",
    [32.53, -117.3, 33.12, -116.9],
    west,
    "https://data.sandiego.gov/datasets/get-it-done-potholes/",
    "PDDL",
    "service_request_id date_requested date_closed  status service_name lat lng street_address  service_request_parent_id",
    { Pothole: "pothole" },
    {
      csv: "https://seshat.datasd.org/get_it_done_potholes/get_it_done_pothole_requests_datasd.csv",
    },
  ),
  sf: source(
    "San Francisco 311",
    "San Francisco",
    "CA",
    [37.7, -122.53, 37.84, -122.35],
    west,
    "data.sf.gov/vw6y-z8j6",
    "PDDL",
    "service_request_id requested_datetime updated_datetime closed_date status_description service_subtype lat long street",
    { pavement_defect: damage },
    { where: "service_name='Street Defect'", extra: "service_name" },
  ),
  austin: source(
    "Austin 311",
    "Austin",
    "TX",
    austin,
    central,
    "data.austintexas.gov/xwdj-i9he",
    "PUBLIC_DOMAIN",
    "sr_number sr_created_date sr_updated_date sr_closed_date sr_status_desc sr_type_desc sr_location_lat sr_location_long sr_location_street_name",
    { "TPW - Pothole Repair": "pothole", "TPW - Pavement Failure": damage },
  ),
  waymo: source(
    "Austin • Waymo via Waze",
    "Austin",
    "TX",
    austin,
    central,
    "data.austintexas.gov/u4bn-tiau",
    "PUBLIC_DOMAIN",
    "uuid utc_timestamp archived_date  status subtype   street",
    { HAZARD_ON_ROAD_POT_HOLE: "pothole" },
    {
      extra: "location,confidence,reliability",
      kind: "vehicle",
      cadence: 6,
      tolerance: 18,
    },
  ),
  chi: source(
    "Chicago 311",
    "Chicago",
    "IL",
    [41.63, -87.95, 42.03, -87.5],
    central,
    "data.cityofchicago.org/v6vf-nfxy",
    "SEE_TERMS_OF_USE",
    "sr_number created_date last_modified_date closed_date status sr_type latitude longitude street_address  parent_sr_number",
    { "Pothole in Street Complaint": "pothole" },
    { extra: "duplicate" },
  ),
  nyc: source(
    "NYC 311",
    "New York",
    "NY",
    [40.48, -74.27, 40.93, -73.68],
    east,
    "data.cityofnewyork.us/erm2-nwe9",
    "NYC Open Data",
    "unique_key created_date resolution_action_updated_date closed_date status descriptor latitude longitude street_name resolution_description",
    {
      Pothole: "pothole",
      "Cave-in": damage,
      "Rough, Pitted or Cracked Roads": "cracked_pavement",
      "Failed Street Repair": "failed_repair",
      Hummock: "uneven_surface",
    },
    { where: "complaint_type='Street Condition'", extra: "complaint_type" },
  ),
  la: source(
    "MyLA311",
    "Los Angeles",
    "CA",
    [33.69, -118.68, 34.35, -118.15],
    west,
    "data.lacity.org/2cy6-i7zn",
    "CC0_10",
    "casenumber createddate systemmodstamp closeddate status type geolocation__latitude__s geolocation__longitude__s locator_sr_street_name__c resolution_code__c",
    { "Street Pavement Issues": damage },
  ),
  sea: source(
    "Seattle SDOT",
    "Seattle",
    "WA",
    [47.48, -122.46, 47.75, -122.22],
    west,
    "https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/Pothole_Status/FeatureServer/0",
    "Seattle Open Data",
    "WOKEY INITDT COMPDT COMPDT WO_STATUS PROBLEMCD y x LOCATION RESULTCD",
    { "SM-Pothole": "pothole" },
  ),
  phl: source(
    "Philadelphia 311",
    "Philadelphia",
    "PA",
    [39.86, -75.29, 40.15, -74.95],
    east,
    "https://opendataphilly.org/datasets/311-service-and-information-requests/",
    "Philadelphia license",
    "service_request_id requested_datetime updated_datetime  status service_name lat lon address",
    { "Street Defect": damage, "Cracked Street": "cracked_pavement" },
    {
      blocked:
        "Publisher lag exceeds 60 hours. Confirm license and fresh data.",
    },
  ),
  hou: source(
    "Houston 311",
    "Houston",
    "TX",
    [29.5, -95.9, 30.2, -95],
    central,
    "https://my311.houstontx.gov/servicerequestdata.html",
    "Unverified",
    "",
    {},
    {
      blocked:
        "No explicit redistribution permission found for D365 extracts. Verify terms, delimiter, coordinates, status and ID stability before implementing.",
    },
  ),
};
export function classify(
  key,
  status,
  reason = "",
  duplicate = false,
  repairs = 0,
) {
  const s = status.toLowerCase();
  if (key === "sea" && reason === "Refer") return ["referred"];
  if (
    duplicate ||
    reason === "Duplicate" ||
    s.includes("duplicate") ||
    reason === "DUP-Duplicate SR" ||
    reason.startsWith(
      "The Department of Transportation determined that this complaint is a duplicate",
    )
  )
    return ["duplicate"];
  if (
    s.includes("referred") ||
    reason === "1003-Referral to External Department"
  )
    return ["referred"];
  if (/cancel|reject|outside/.test(s)) return ["cancelled"];
  if (key === "waymo") return [s === "active" ? "possible" : "unknown"];
  if (["closed", "completed"].includes(s)) {
    if (
      key === "nyc" &&
      [
        "The Department of Transportation inspected this complaint and repaired the problem.",
        "The Department of Transportation inspected this complaint and found that the problem was fixed.",
      ].includes(reason)
    )
      return ["fixed", "DOT confirmed repair"];
    if (
      key === "la" &&
      [
        "R-Repaired",
        "SARH-SAR completed-Hot",
        "SARC-Sar completed - Cold",
      ].includes(reason)
    )
      return ["fixed", reason];
    if (key === "sea" && reason === "Done" && repairs > 0)
      return ["fixed", "Potholes filled"];
    return ["closed"];
  }
  if (
    key === "nyc" &&
    s === "open" &&
    reason ===
      "The Department of Transportation's work on this complaint is still in progress."
  )
    return ["in_progress", "DOT reports work in progress"];
  return [
    [
      "new",
      "open",
      "reported",
      "pending",
      "in progress",
      "workorder created",
      "pending work request",
      "assigned",
      "in process",
      "received",
      "submitted",
      "acknowledged",
    ].includes(s)
      ? "reported"
      : "unknown",
  ];
}
export function normalize(key, r, dataset, now = Date.now()) {
  if (
    !r ||
    typeof r !== "object" ||
    Array.isArray(r) ||
    !Object.hasOwn(sources, key)
  )
    return null;
  const spec = sources[key];
  for (const field of [
    spec.id,
    spec.created,
    spec.updated,
    spec.closed,
    spec.status,
    spec.category,
    spec.address,
    spec.reason,
    spec.parent,
    spec.lat,
    spec.lng,
  ]) {
    const value = r[field];
    if (
      value != null &&
      (!["string", "number"].includes(typeof value) ||
        String(value).length > 4096)
    )
      return null;
  }
  if (
    typeof r[spec.category] !== "string" ||
    (spec.reason &&
      r[spec.reason] != null &&
      typeof r[spec.reason] !== "string") ||
    (spec.address &&
      r[spec.address] != null &&
      typeof r[spec.address] !== "string")
  )
    return null;
  if (
    key === "waymo" &&
    (!Array.isArray(r.location?.coordinates) ||
      r.location.coordinates.length < 2 ||
      !r.location.coordinates
        .slice(0, 2)
        .every((v) => typeof v === "number" && Number.isFinite(v)) ||
      [r.confidence, r.reliability].some(
        (v) => v != null && !/^\d{1,3}$/.test(String(v)),
      ))
  )
    return null;
  const s = sources[key],
    originalCategory = r[s.category],
    issueType =
      Object.hasOwn(s.types, originalCategory) && s.types[originalCategory];
  if (
    !issueType ||
    (key === "sf" && r.service_name !== "Street Defect") ||
    (key === "nyc" && r.complaint_type !== "Street Condition")
  )
    return null;
  const externalId = String(r[s.id] ?? "").trim(),
    requestStatus = String(r[s.status] ?? "").trim();
  if (
    !/^[\w-]{1,80}$/.test(externalId) ||
    !/^[-a-z0-9 ()_/]{1,60}$/i.test(requestStatus)
  )
    return null;
  const latitude = Number(r[s.lat] ?? r.location?.coordinates?.[1]),
    longitude = Number(r[s.lng] ?? r.location?.coordinates?.[0]);
  const [south, west, north, east] = s.bounds;
  if (!(
    latitude >= south &&
    latitude <= north &&
    longitude >= west &&
    longitude <= east
  ))
    return null;
  const date = (x) =>
    !x
      ? null
      : typeof x === "number"
        ? new Date(x)
        : DateTime.fromISO(x.replace(" ", "T"), { zone: s.zone }).toJSDate();
  const createdAt = date(r[s.created]),
    sourceUpdated = date(r[s.updated]),
    sourceClosed = date(r[s.closed]);
  if (
    !createdAt ||
    [createdAt, sourceUpdated, sourceClosed].some(
      (x) =>
        x &&
        (!Number.isFinite(+x) ||
          +x > now + 300000 ||
          +x < +createdAt - 86400000),
    )
  )
    return null;
  const parentId =
    r[s.parent] &&
    /^[\w-]{1,80}$/.test(r[s.parent]) &&
    r[s.parent] !== externalId
      ? String(r[s.parent])
      : null;
  const [status, resolution = null] = classify(
    key,
    requestStatus,
    r[s.reason] || "",
    parentId || r.duplicate === true,
    r.TOTALRPRD,
  );
  const street = r[s.address]?.trim();
  const address =
    street &&
    /^[a-z0-9 .,'#&/()-]{2,120}$/i.test(street) &&
    !/(unknown|not available|\d{7}|https|\d{3}.\d{3}.\d{4})/i.test(street)
      ? street
      : null;
  return {
    sourceKey: key,
    externalId,
    parentId,
    originalCategory,
    requestStatus,
    resolution,
    issueType,
    status,
    latitude,
    longitude,
    address,
    city: s.city,
    state: s.state,
    dataset: dataset || s.dataset,
    createdAt,
    sourceUpdated,
    sourceClosed,
    confidence:
      key === "waymo" && r.confidence != null ? Number(r.confidence) : null,
    reliability:
      key === "waymo" && r.reliability != null ? Number(r.reliability) : null,
  };
}
export function mergeRow(rows, conflicts, row) {
  const id = row.externalId,
    prev = rows.get(id);
  const version = (x) => +(x.sourceUpdated || x.sourceClosed || x.createdAt);
  if (!prev || version(row) > version(prev)) {
    rows.set(id, row);
    conflicts.delete(id);
  } else if (
    version(row) === version(prev) &&
    JSON.stringify(row) !== JSON.stringify(prev)
  )
    conflicts.add(id);
}
