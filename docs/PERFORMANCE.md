# Performance review

December 25, 2026 local comparison. National map SQL used 69% less execution time and the initial JavaScript payload was 16% smaller. First clusters appeared sooner on mobile and on warm desktop visits. The initial desktop load was slower, especially on a newly started server.

## Method

Windows, Node 22.16, Next production build on localhost:3148, PostgreSQL 15.15 in Docker, Playwright Chromium. Each build used a separate restore of the same 35,353 municipal reports. No live provider was load tested. The test substitutes a local raster for every OSM tile. Network counts exclude those tiles. Real basemap latency, label quality and geographic network distance are outside this comparison.

[tests/measure.mjs](../tests/measure.mjs) records two new browser contexts per mode. Each visits the map twice, cold then warm. Desktop is 1366×768. Mobile is 375×812 without device CPU emulation. Slow uses the mobile dimensions with 80 ms added latency, 5 Mbps down and 1.5 Mbps up. Browser results are means. Cold refers to the browser cache. OS, database and server caches were uncontrolled. The baseline server had processed earlier requests during harness setup. The final server started immediately before the run.

To reproduce, restore a protected copy to an unused cts_harden_test, cts_harden_after_test or cts_harden_final_test on 127.0.0.1. Set DATABASE_URL to that copy and APP_ORIGIN to http://localhost:3148 in both terminals. Use a dedicated server with npm start -- -H localhost -p 3148 and an existing ignored tmp directory. Run npm run measure -- comparison with Chromium installed. This creates a synthetic account, three reports and three photos. Use another fresh restore and tag for the second build. Keep raw JSON and plans private. Sample the app PID using Get-Process before and after. This checkout contains the optimized implementation. Baseline samples were captured before editing the prior uncommitted implementation.

## Browser paths

All timings are milliseconds. Load is the navigation load event. Map ready is creation of the Leaflet container, a proxy for readiness. Pins measures the first cluster DOM insertion. Render measures time since the map response ended. List measures an automated click through visibility of the first item including browser automation waits. It does not measure INP. Counts include the document and cached resources.

| Metric | Before | After | Change | Test conditions | Status |
|---|---:|---:|---:|---|---|
| Load | 202.9 | 396.8 | +193.9 | desktop cold | Higher |
| Map ready | 252.9 | 520.7 | +267.8 | desktop cold | Higher |
| Pins | 569.4 | 649.0 | +79.6 | desktop cold | Higher |
| LCP | 288.0 | 572.0 | +284.0 | desktop cold | Higher |
| Render | 4.3 | 7.4 | +3.1 | desktop cold | Higher |
| Map → list | 81.2 | 111.2 | +30.0 | desktop cold | Higher |
| Initial JS bytes | 238679 | 200277 | -38402 | desktop cold | Lower |
| First-party transfer bytes | 255794 | 216882 | -38912 | desktop cold | Lower |
| Map requests including shell | 17 | 15 | -2 | desktop cold | Lower |
| Through opening list | 17 | 15 | -2 | desktop cold | Lower |
| JS heap bytes | 8081112 | 7345621 | -735491 | desktop cold | Lower |
| Load | 41.0 | 75.0 | +34.0 | desktop warm | Higher |
| Map ready | 89.3 | 129.9 | +40.6 | desktop warm | Higher |
| Pins | 404.5 | 197.6 | -206.9 | desktop warm | Lower |
| LCP | 148.0 | 190.0 | +42.0 | desktop warm | Higher |
| Render | 3.1 | 3.8 | +0.7 | desktop warm | Higher |
| Map → list | 38.5 | 56.8 | +18.3 | desktop warm | Higher |
| Initial JS bytes | 238679 | 200277 | -38402 | desktop warm | Lower |
| First-party transfer bytes | 6266 | 6319 | +53 | desktop warm | Within 5% |
| Map requests including shell | 17 | 15 | -2 | desktop warm | Lower |
| Through opening list | 17 | 15 | -2 | desktop warm | Lower |
| JS heap bytes | 12486962 | 12416763 | -70199 | desktop warm | Within 5% |
| Load | 193.3 | 197.8 | +4.5 | mobile cold | Within 5% |
| Map ready | 265.3 | 317.5 | +52.2 | mobile cold | Higher |
| Pins | 569.1 | 395.0 | -174.0 | mobile cold | Lower |
| LCP | 292.0 | 350.0 | +58.0 | mobile cold | Higher |
| Render | 3.1 | 6.7 | +3.7 | mobile cold | Higher |
| Map → list | 97.0 | 105.4 | +8.5 | mobile cold | Higher |
| Load | 50.2 | 71.5 | +21.3 | mobile warm | Higher |
| Map ready | 92.8 | 115.4 | +22.6 | mobile warm | Higher |
| Pins | 392.4 | 221.3 | -171.1 | mobile warm | Lower |
| LCP | 128.0 | 144.0 | +16.0 | mobile warm | Higher |
| Render | 3.5 | 3.2 | -0.3 | mobile warm | Lower |
| Map → list | 43.5 | 44.2 | +0.7 | mobile warm | Within 5% |
| Load | 689.9 | 598.8 | -91.1 | slow cold | Lower |
| Map ready | 926.5 | 815.8 | -110.7 | slow cold | Lower |
| Pins | 1277.8 | 933.9 | -343.9 | slow cold | Lower |
| LCP | 960.0 | 842.0 | -118.0 | slow cold | Lower |
| Render | 6.0 | 5.2 | -0.8 | slow cold | Lower |
| Map → list | 95.8 | 92.3 | -3.5 | slow cold | Within 5% |
| Load | 144.0 | 165.6 | +21.7 | slow warm | Higher |
| Map ready | 271.4 | 286.1 | +14.7 | slow warm | Higher |
| Pins | 602.9 | 403.3 | -199.6 | slow warm | Lower |
| LCP | 304.0 | 310.0 | +6.0 | slow warm | Within 5% |
| Render | 3.3 | 4.1 | +0.8 | slow warm | Higher |
| Map → list | 49.3 | 41.5 | -7.8 | slow warm | Lower |

Desktop cold loads in the final run took 577 and 217 ms. First clusters took 910 and 389 ms. The first start affects the mean substantially. Per-request CSP and dynamic rendering add server work. Retain the script policy and recheck startup on the intended host. List opening adds zero requests in every mode. Heap snapshots depend on garbage collection. Slow mobile transfer fell from 255,776 to 216,851 bytes cold.

The largest observed local CLS was 0.00031, previously zero. Use [Web Vitals guidance](https://web.dev/articles/vitals) for field targets of LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1. These short synthetic visits cannot establish field compliance. No field data or INP distribution was collected.

## API, storage and database

Milliseconds unless marked. HTTP samples include response consumption, including initial calls. Median is the upper middle sample, p95 uses nearest rank. Small samples make most p95 values maxima. SQL times use EXPLAIN ANALYZE with buffers, one warm-up and three measured executions. National bounds cover 13–70° N, 180–62° W at zoom 4. City bounds are the San Diego fixture at zoom 12. Synthetic runs use analyzed session-local tables with copied indexes.

| Metric | Before | After | Change | Test conditions | Status |
|---|---:|---:|---:|---|---|
| Map HTTP median | 93.80 | 64.00 | -29.80 | 16 national reads | Lower |
| Map HTTP p95 | 128.10 | 97.30 | -30.80 | 16 national reads | Lower |
| Search median | 6.40 | 9.30 | +2.90 | 8 local San Diego searches | Higher |
| Search p95 | 171.70 | 172.10 | +0.40 | 8 local San Diego searches | Within 5% |
| Mixed HTTP median | 92.50 | 62.70 | -29.80 | 24 reads above | Lower |
| Mixed HTTP p95 | 128.10 | 97.30 | -30.80 | 24 reads above | Lower |
| National SQL median | 59.48 | 18.43 | -41.05 | 35,353 imported | Lower |
| City SQL median | 10.01 | 2.62 | -7.39 | 35,353 imported | Lower |
| National SQL median | 23.18 | 13.38 | -9.80 | 10000 synthetic | Lower |
| National SQL median | 79.87 | 60.59 | -19.28 | 35000 synthetic | Lower |
| National SQL median | 230.00 | 134.48 | -95.52 | 100000 synthetic | Lower |
| Upload and process median | 132.80 | 132.90 | +0.10 | 3 photos with CSRF fetch | Within 5% |
| Submit report median | 48.50 | 46.70 | -1.80 | 3 submissions with CSRF fetch | Within 5% |
| Retrieve WebP median | 10.20 | 12.90 | +2.70 | 3 body reads | Higher |
| Map during sync median | 91.30 | 64.00 | -27.30 | 12 reads with 10k import | Lower |
| Map during sync p95 | 445.10 | 469.40 | +24.30 | 12 reads with 10k import | Higher |
| Photo bytes | 3502 | 3502 | 0 | Per 1600×1200 solid JPEG | Same |

The derivative added 10,506 payload bytes across the three photos, before row and backup overhead. Real street scenes will compress differently. Persistent read quotas add database work, including on local search and photo reads. The first local search loads directory data. Search uses a local index and explicit submission. No Census latency is included.

## Resource use

| Metric | Before | After | Change | Test conditions | Status |
|---|---:|---:|---:|---|---|
| Web CPU seconds | 2.516 | 2.891 | +0.375 | Whole test, Node PID | Higher |
| Web RSS MiB before | 96.1 | 69.7 | -26.4 | Process snapshot | Lower |
| Web RSS MiB after | 160.3 | 160.4 | +0.1 | Process snapshot | Within 5% |
| Elapsed ms | 1456.5 | 1180.7 | -275.8 | Import plus 12 reads | Lower |
| CPU ms | 687.0 | 704.0 | +17.0 | Import plus client | Within 5% |
| RSS growth MiB | 35.5 | 28.2 | -7.3 | Import plus client | Lower |
| Peak RSS MiB | 138.8 | 134.9 | -4.0 | Full harness | Within 5% |

The worker sample runs the actual sync function against 10,000 generated NYC inputs in temporary tables while reading the main copy. The client and sync share a Node process. These figures exclude Chromium, Postgres and real publisher transfer. The standalone review worker used 43.3 MiB resident and no measurable CPU over ten idle seconds after startup. The concurrent read p95 grew by 24 ms despite lower median time. Keep imports sequential, restrict the worker separately, and test sustained overlap, real storage contention and tail latency on the target host before public use.

## Engineering decisions

- The baseline materialized wide rows for the entire visible region. The national plan wrote 507 temporary blocks overall. Narrow matches now carry only IDs, points and creation times. A bounded adaptive grid and a 30-row page share those matches. Only single pins and page rows need card details. Separate counts keep totals accurate. The final national plan wrote zero temporary blocks. The city plan used the existing latitude/longitude index. No extra index or migration was justified.
- Report form and boundary code load separately from the initial map. Visible pin layout is memoized. The first viewport loads immediately. Later movements settle before fetching. Obsolete requests are cancelled or ignored. The existing map stays in place during refresh and retry. Hidden and repaired records can change, so the client refreshes active views and the API avoids shared stale caches.
- Internal navigation preserves the map context and draft through sign-in. The browser tests exercise history, filter clearing, offline recovery, personal history and submission. See [QA](QA.md). More timing samples, real mobile hardware, assistive technology and a normal interactive tile review remain useful before launch.

## Synthetic recheck on 2026-12-26

A separate production-mode loopback process served a dense, synthetic 35,353-report fixture. The dataset distribution differs from the earlier review. Public provider timings were excluded. Map API median was 38 ms over 16 requests, with 63 ms p95. Local city search median was 7 ms over eight, with 166 ms p95. Three samples each gave median upload 105 ms, report submission 35 ms and image fetch 8 ms. The first cold desktop sample reached map initialization at 310 ms and pins at 416 ms, with 85 ms to list display. Initial JS was 200,502 bytes compared with the earlier 200,277.

Temporary SQL fixtures at 10k, 35k and 100k rows gave medians of 12.4, 42.4 and 120.7 ms across three measured plans each. The earlier synthetic 100k result was 134.5 ms. A simulated 10k-row worker run took 652 ms wall time with 516 ms process CPU and about 30 MB RSS growth in the measuring process. Map p95 during this work reached 247 ms across 12 requests. These small samples cannot establish fleet capacity or a statistically reliable speedup. Authentication was exercised functionally without a dedicated latency sample.
