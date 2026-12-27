# CleanTheStreets

**A shared map of road damage across the United States, built from community reports and municipal open data.**

A cyclist spots a pothole on the way to work. The city has already closed a service request for that block. Is the pothole still there? The ticket alone can't answer that question.

CleanTheStreets puts the city's record and recent observations on the same map. People can see who published a record, what changed and whether anyone has reported a repair. Bringing these accounts together helps residents discuss road safety and maintenance across city boundaries while keeping the evidence behind each report visible.

**Project status** · Runs locally. Public hosting is planned. Reports stay in CleanTheStreets and do not open city service requests. The map is for awareness and should never guide safety-critical navigation.

[Explore the features](#explore-the-map) · [Architecture](#how-it-works) · [Local results](#local-results) · [Meet the team](#meet-the-team) · [Run locally](#run-locally)

## Explore the map

| Task | What you can do |
| --- | --- |
| Find damage | Search for a place, pan or zoom, and switch between clustered markers and a matching results list on desktop or mobile. Filter by category, status and source, then share the map view. |
| Report a problem | Sign in, mark a location and add a description and photos. Choose from potholes, cracked pavement, uneven surfaces, failed repairs and other road damage. |
| Check what changed | Inspect a report's source and status. Add a **Still here** or **Appears fixed** observation without overwriting the publisher's record. Include historical reports to see past activity. |
| Manage your account | Create an account, edit your profile and review your own reports and their status. |

**Before posting**, check the photo and description for identifying details. Report text, exact coordinates and attached photos are public to anyone using the instance. Account email addresses stay out of public report responses.

### Where the data comes from

Community reporting works without imports. The optional worker supports eight feeds across **Austin, Chicago, Los Angeles, New York City, San Diego, San Francisco and Seattle**. Austin includes a separate stream of possible vehicle detections. Coverage varies by publisher and does not extend uniformly across the country.

A closed ticket can mean a city processed a request. CleanTheStreets keeps administrative closure, repair evidence and community observations distinct. A possible detection also retains its source so a reader can judge how much weight to give it. See the [source register](docs/SOURCES.md) for queries, update schedules and attribution.

## How it works

```mermaid
flowchart LR
    UI["React + Leaflet"] -->|Map tiles| OSM["OpenStreetMap"]
    UI <-->|Viewport queries and reports| API["Next.js route handlers"]
    API <-->|Prisma and SQL| DB[("PostgreSQL")]
    Feeds["Public data feeds"] -->|Scheduled reads| Worker["Sync worker"]
    Worker -->|Normalized records and checkpoints| DB
```

### Keeping the map responsive

The browser sends the visible bounds, zoom and filters to Next.js. PostgreSQL groups matching reports across the viewport and returns a page of up to **30** list entries alongside the groups. Leaflet clusters nearby markers again when they would be hard to select. This keeps the map representative of the whole view even when the list shows only its first page.

### Reconciling different city records

The worker translates each publisher's fields and status codes into a common model. It checks for due imports every 15 minutes and processes sources sequentially. A per-source database lock prevents overlapping jobs. Each successful transaction saves the changes and the import checkpoint together, so a failed run can resume from the last committed position.

A unique key pairs the source with its external record ID. Repeated imports update that record while preserving distinct reports at the same address. Community submissions use a separate per-user submission ID to handle retries.

### Protecting accounts and photos

- **Identity and access.** The server checks bcrypt passwords and uses HTTP-only session cookies. It verifies ownership or role permissions on protected actions. Registration returns the same response for new and existing email addresses.
- **Abuse prevention.** Write requests require origin and CSRF checks. Persistent rate limits, request size limits and bounded queries constrain expensive operations.
- **Image privacy.** Sharp validates and re-encodes JPEG, PNG and WebP uploads as WebP, stripping embedded metadata. PostgreSQL stores the processed images with the application data. Anything visible in the picture remains visible.

Local image processing, local place lookup and open data keep the project free of paid service dependencies and external API keys. Public map tiles and data providers still have [usage limits and attribution requirements](docs/DEPENDENCIES.md).

## Local results

| Experiment | Measurement |
| --- | --- |
| Municipal data import | **35,353** imported records in a local database snapshot, including historical records |
| Map API on a separate synthetic dataset of 35,353 reports | **38 ms** median and **63 ms** p95 over 16 local requests |
| Map API during a simulated 10,000-row sync | **247 ms** p95 over 12 local requests |

The higher latency during imports makes concurrent reads and writes a priority for further testing. These small local samples exclude public provider latency. They measure neither production capacity nor the number of active road defects. See the [benchmark methods and limitations](docs/PERFORMANCE.md) and [import results](docs/RUNS.md).

## Meet the team

CleanTheStreets is a collaborative university engineering project. The team combines software engineering, computer engineering and data science perspectives to connect questions about data quality with practical decisions about storage, performance and interface design.

| Team member | University | Field of study |
| --- | --- | --- |
| Theo Hudson | UC Santa Cruz | Computer Engineering |
| Ghisuh Na | UC Santa Cruz | Computer Science |
| Amrith Krishnakumar | UC San Diego, formerly UC Santa Cruz | Data Science |
| Ernesto Quintanilla | UC Santa Cruz | Computer Engineering |

## What's next

- **Broader coverage.** Review additional municipal datasets for licensing, geographic accuracy and the meaning of their closure codes before adding cities.
- **Community participation.** Work with drivers, cyclists and neighborhood groups to learn which observations help them assess older reports. Better context could help infrastructure teams identify locations worth inspecting.
- **Public access.** Evaluate a zero-cost hosting option and verify backups, privacy controls, provider limits and performance under sustained load before opening a public instance.

## Run locally

For a **fresh checkout**, use Node.js 22, npm 10 and Docker Engine with Compose v2 for PostgreSQL 15. Start Docker and run these commands from the repository root in PowerShell. For an existing installation, [back up and rehearse the upgrade](https://github.com/theohudson24/cleanthestreets/blob/cfce3b2bb2f98dca06a74ead12f3248b4e022169/README.md#migrations-and-existing-accounts) first.

```powershell
$env:CHECKPOINT_DISABLE = "1"
npm.cmd run setup:local
npm.cmd ci
npm.cmd run db:up
npm.cmd run db:test
npm.cmd run prisma:generate
npm.cmd run prisma -- migrate deploy
npm.cmd run dev
```

Open `http://localhost:3000`. Setup generates private settings in `.env.local`. Keep that file out of Git. A new database starts empty. Try creating a local report or follow the [initial import and worker guide](https://github.com/theohudson24/cleanthestreets/blob/cfce3b2bb2f98dca06a74ead12f3248b4e022169/README.md#initial-import-and-scheduling) to enable selected feeds.

## Developer guides

| Topic | References |
| --- | --- |
| Architecture | [Product and API map](https://github.com/theohudson24/cleanthestreets/blob/cfce3b2bb2f98dca06a74ead12f3248b4e022169/README.md#product-and-api-map) · [Database schema](prisma/schema.prisma) · [Endpoint inventory](docs/SECURITY.md) |
| Contributing | [Project rules](AGENTS.md) · [Git hooks and private security reporting](SECURITY.md) · [Testing and isolated fixtures](docs/QA.md) |
| Deployment planning | [Local containers and self-hosting](https://github.com/theohudson24/cleanthestreets/blob/cfce3b2bb2f98dca06a74ead12f3248b4e022169/README.md#local-containers-and-self-hosting) · [Hosting constraints](docs/DEPENDENCIES.md#hosting-decisions) · [Release audit](docs/SECURITY-AUDIT.md) |
