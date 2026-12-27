# Municipal data register

Local review on December 25, 2026 Pacific time. Eight publishers or data streams were enabled in the isolated cts_map database. A fresh installation starts empty. No commercial subscriptions. The queries below are read-only. No public record links are constructed from addresses. Details link to the actual dataset and identify the publisher and source ID.

## Worker controls and latest checks

The CLI rejects unapproved remote origins and redirects. HTTP processing limits JSON to 16 MiB and streaming CSV to 512 MiB with a 64 KB record budget. Each source has an eight-minute abort signal. Source transactions have a 30-second statement timeout. The worker uses one database connection, a five-second lock timeout and sequential source execution. Compose limits the worker to one CPU and 768 MiB. No HTTP job trigger is installed. See [security review](SECURITY.md).

The hardening review ran npm run sync -- sd,sf,austin,waymo,chi,nyc,la,sea --dry-run against a separate restore. All eight reads passed. Counts below represent the sampled fetch windows, including incremental reads. Accepted rows can already exist in the database. The dry run made no report changes.

| Source | Read | Accepted |
|---|---:|---:|
| San Diego | 3,976 | 3,946 |
| San Francisco | 72 | 72 |
| Austin | 67 | 67 |
| Waymo | 142 | 139 |
| Chicago | 496 | 494 |
| New York City | 621 | 427 |
| Los Angeles | 547 | 546 |
| Seattle | 1,063 | 1,054 |

The NYC window included 194 records without usable coordinates. These rows cannot support map pins. The resumed review worker reported eight healthy feeds.

## Anonymous access

Only the eight reviewed releases below are eligible for scheduling. See [inventory and provider rules](DEPENDENCIES.md). No publisher token is read or attached. The worker uses serialized pages, exponential backoff and published Retry-After delays. Long deferrals on persisted runs survive restarts. Dry runs do not update the ledger, so observe any requested pause before another manual run. On schema, license, snapshot or freshness failure, inspect the ledger and leave the last successful data in place. Disable a source if authorization changes. The worker never files a 311 ticket.

On the independent clean installation a new SF window admitted 793 requests, including 166 reported and 627 administratively closed. The main review database retained 805 SF records including older history. Coverage changes with the cutoff. Real service closures alone are insufficient evidence for repair.

## Local evidence

The last complete reconciliation had zero inserts, zero changes and zero missing retained IDs in every feed. Counts refer to the screened candidate window, including history. For the streamed San Diego snapshot the older rows are discarded before the candidate counter. The overlap column counts valid rows before the UTC window. Rejected rows never get substitute coordinates. Each source had zero repeated IDs in the last run. Duplicate outcomes are administrative classifications, distinct from repeated input rows.

|Key|Fetched|Overlap|Rejected|Stored|Reported|Working|Possible|Closed unverified|Repaired|Duplicate|Referred|Other|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|sd|3976|30|0|3946|521|0|0|2953|0|367|105|0|
|sf|814|9|0|805|167|0|0|638|0|0|0|0|
|austin|992|10|0|982|17|0|0|941|0|24|0|0|
|waymo|142|3|0|139|0|0|9|0|0|0|0|130 archived|
|chi|7628|147|23|7458|961|0|0|4218|0|2279|0|0|
|nyc|15098|146|5188|9764|561|1|0|5336|3542|324|0|0|
|la|11319|96|18|11205|1861|0|0|2953|4888|722|755|26 cancelled|
|sea|1063|7|2|1054|24|0|0|81|902|36|11|0|

NYC's rejected records lacked latitude or longitude. The map omits these reports even where an address exists. The other rejections failed field, time or envelope validation. Totals include records older than the active window. For timestamped local results see [the generated run ledger](RUNS.md).

## Rules shared by adapters

[sources.mjs](../scripts/sources.mjs) is the executable registry with explicit screening bounds, fields, categories and outcomes. [fetch.mjs](../scripts/fetch.mjs) defines the read queries. Geographic rectangles screen obvious outliers and indicate potential city feed coverage. They do not establish a particular street's jurisdiction. Only selected road categories are covered. Exact location accuracy is controlled by the publisher. Multiple requests at one location may be legitimate.

For each Socrata URL below, read /api/views/{id}.json for license, field names and rowsUpdatedAt. The resource request uses $select with the listed fields, $where with the category constraints and creation lower bound, $order by external ID then :id, $limit 2500 and increasing $offset. Check for publication changes after paging. First load begins 93 days back. Later fetches include a one-day timezone overlap around the earliest retained report. Incremental Socrata requests additionally match any of the creation, modification or closure dates from three days before the last successful publication watermark. A complete rescan of retained dates runs at least every six days and on --full. Snapshot feeds and Waymo rescan every time. Limits of 150,000 rows per Socrata partition, 175,000 candidates per job, 1.5 million streamed San Diego rows, eight minutes of collection, 90 seconds per download and bounded retries fail closed. Monitor capacity before extending retention. No raw payload, reporter contact, free-form notes or external photos are saved.

All times are stored as UTC. Naive timestamps use America/Los_Angeles for California, America/Chicago for Texas and Chicago, America/New_York for NYC. Explicit offsets win. SDOT date fields use the publisher's epoch milliseconds. Source update and closure dates are administrative evidence. No repair time is inferred from a generic modification. Exact repair rules follow below. Otherwise closed or completed means closed without verified repair. Duplicate, referral and cancellation outcomes have their own history. Open, new, pending, assigned, received, work order or administrative in-progress states stay reported unless the record explicitly identifies work. Unrecognized states become unknown. Confirmations do not change the upstream outcome. No repair propagates by proximity. A reopened case updates in place with history. New IDs remain distinct.

Worker checks every 15 minutes, normally refreshes daily from first success and retries failed feeds hourly. Waymo runs every six hours. Start a daily deployment after local publisher releases, e.g. 16:00 UTC. Feed staleness after 60 hours (18 for Waymo) suppresses default markers. Retained data remain available in history. A recent failed attempt is flagged even when the last good snapshot is still within tolerance. The 7-day vehicle window reflects transient alerts and archival, not a guarantee about road conditions.

## Verified sources and mappings

- **sd** — San Diego Get It Done [publisher and PDDL](https://data.sandiego.gov/datasets/get-it-done-potholes/), [CSV](https://seshat.datasd.org/get_it_done_potholes/get_it_done_pothole_requests_datasd.csv), [dictionary](https://seshat.datasd.org/get_it_done_reports/get_it_done_requests_dictionary_datasd.csv). Stream date_requested, service_request_id, service_request_parent_id, service_name Pothole, status, lat/lng, street_address. Parent means duplicate. date_closed is last modification including referrals. Last-Modified establishes publication.
- **sf** — [San Francisco 311](https://data.sf.gov/resource/vw6y-z8j6.json), [PDDL metadata](https://data.sf.gov/api/views/vw6y-z8j6.json). service_request_id, requested_datetime, updated_datetime, closed_date, status_description, lat/long, street. service_name = Street Defect AND service_subtype = pavement_defect maps to Other road damage. The plural category stopped yielding new cases in 2024. Sidewalk and curb records excluded.
- **austin** — [Austin 311](https://data.austintexas.gov/resource/xwdj-i9he.json), [public domain](https://data.austintexas.gov/api/views/xwdj-i9he.json). sr_number, sr_created_date, sr_updated_date, sr_closed_date, sr_status_desc, sr_location_lat/sr_location_long, sr_location_street_name. sr_type_desc TPW - Pothole Repair maps to Pothole, TPW - Pavement Failure to Other road damage. Duplicate (open) and Duplicate (closed) are duplicates.
- **waymo** — [Austin's Waymo via Waze log](https://data.austintexas.gov/resource/u4bn-tiau.json), [public domain city release](https://data.austintexas.gov/api/views/u4bn-tiau.json). Only this city dataset is used. uuid, utc_timestamp, archived_date, status, subtype HAZARD_ON_ROAD_POT_HOLE, location GeoJSON lon/lat, street, confidence, reliability. Historical log includes archived rows. Active means possible only, archived means unknown. Scores never set severity.
- **chi** — [Chicago 311](https://data.cityofchicago.org/resource/v6vf-nfxy.json), [city terms](https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html). Required notice on /about. sr_number, created_date, last_modified_date, closed_date, status, latitude/longitude, street_address, duplicate, parent_sr_number. sr_type Pothole in Street Complaint only. Completed is unconfirmed.
- **nyc** — [NYC 311](https://data.cityofnewyork.us/resource/erm2-nwe9.json), [NYC Open Data terms](https://opendata.cityofnewyork.us/overview/#termsofuse). unique_key, created_date, resolution_action_updated_date, closed_date, status, latitude/longitude, street_name. complaint_type Street Condition plus descriptor Pothole, Cave-in, Rough, Pitted or Cracked Roads, Failed Street Repair and Hummock respectively map to pothole, other, cracked, failed and uneven. Test resolution_description against exact DOT repair, found fixed, work in progress or duplicate wording. Retain only short normalized evidence.
- **la** — [MyLA311](https://data.lacity.org/resource/2cy6-i7zn.json), [CC0 metadata](https://data.lacity.org/api/views/2cy6-i7zn.json). [Catalog](https://api.us.socrata.com/api/catalog/v1?domains=data.lacity.org&q=MyLA311%20Cases) must return one MyLA311 Cases YYYY partition per retained year from 2026 through the current Pacific year, including previous open tickets. casenumber, createddate, systemmodstamp, closeddate, status, geolocation__latitude__s/geolocation__longitude__s, locator_sr_street_name__c. type Street Pavement Issues maps to Other road damage. Closed plus resolution_code__c R-Repaired, SARH-SAR completed-Hot or SARC-Sar completed - Cold supports repair. DUP-Duplicate SR and 1003-Referral to External Department are separate. Last publication rechecked directly.
- **sea** — [Seattle SDOT feature layer](https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/Pothole_Status/FeatureServer/0), [SeattleData Open Data membership](https://www.arcgis.com/sharing/rest/content/items/d78fa65ba9514c808098da1eaf874ef4/groups?f=json), [city open license policy](https://www.seattle.gov/documents/Departments/Tech/OpenData/COS_OpenDataPolicy.pdf). City does not warrant map accuracy. Daily /query with INITDT lower bound, PROBLEMCD SM-Pothole and NOTPOTHOLE N, WOKEY then OBJECTID order, 1,000 per page, outSR 4326. WOKEY identifies the work order. LOCATION, INITDT, COMPDT, WO_STATUS, RESULTCD, TOTALRPRD and point y/x. Only completed Done with positive repair count qualifies. Duplicate and Refer outcomes are distinct. Verify lastEditDate before and after.

## Disabled candidates

- **hou** — [Houston download list](https://my311.houstontx.gov/servicerequestdata.html) exposes annual D365 compressed text and month-to-date links. No explicit reuse grant established for these extracts. No row import or working adapter claimed. Obtain publisher permission, verify compression, dictionary, category, time zone, genuine points, IDs and closure evidence, then use houstonPartitions for all retained years, add fixtures, dry run and review before enabling.
- **phl** — [Philadelphia 311 directory](https://opendataphilly.org/datasets/311-service-and-information-requests/) links to [city terms](https://metadata.phila.gov/#help/help-faqs/what-are-the-terms-of-use/) and [CARTO](https://phl.carto.com/api/v2/sql). public_cases_fc max requested_datetime was December 23 at 09:49 UTC, beyond 60 hours. Street Defect and Cracked Street appear, no Pothole class was found. Disabled collector selects service_request_id, requested_datetime, updated_datetime, status, service_name, address, lat/lon in ID order. Verify explicit redistribution conditions, confirm Street Defect scope and fresh dates, remove the registry block and run a dry run before enabling. Neither disabled source was imported or scheduled.

## Publication review on 2026-12-26

The eight enabled adapters were reviewed against this register using local fixtures. Synthetic records exercised lifecycle changes, stale data, failure rollback, missing rows and duplicate handling. The worker records fixed failure categories instead of persisting upstream exception text. Publisher changes and current portal availability were not tested live. Recheck usage rights, schema and dates before enabling a new import deployment. Houston and Philadelphia remain disabled.

Keep municipal downloads, raw rows, photographs, backups and operational logs out of releases. The local search directory contains 41,490 adapted GeoNames US postal rows. The [publisher's license](https://download.geonames.org/export/zip/readme.txt) is CC BY 4.0. Preserve the attribution and adaptation notice on About. Historical third-party basemap captures remain local.
