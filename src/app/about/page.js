import { sourceLink } from "@/lib/network.mjs";
import Link from "next/link";
import { Page } from "@/components/Common";
import prisma from "@/lib/prisma";
export const dynamic = "force-dynamic";
export default async function About() {
  const feeds = await prisma.source
    .findMany({ where: { enabled: true }, take: 50, orderBy: { name: "asc" } })
    .catch(() => null);
  return (
    <Page title="About CleanTheStreets">
      <p>
        Find and report damage to US road surfaces. Reports appear here. We
        don’t send them to a city or arrange repairs.
      </p>
      <Link href="/help">How to report and read the map</Link>
      <Link href="/privacy">Privacy & data</Link>
      <h2>Coverage and updates</h2>
      <p>
        Community reports are welcome nationwide. Public feeds cover parts of
        the cities below. A blank map doesn’t mean roads are safe. Times below
        are UTC.
      </p>
      {feeds?.length ? (
        feeds.map((s) => (
          <section key={s.key}>
            <a href={sourceLink(s.dataset)}>{s.name}</a>
            <p>
              {s.license} · {s.cadence}h refresh target ·{" "}
              {new Date().getTime() - Math.min(+s.success, +s.published) >
              s.tolerance * 3600000
                ? "stale"
                : s.health}
              <br />
              Published {s.published?.toISOString()}
              <br />
              Last sync {s.success?.toISOString()}
            </p>
          </section>
        ))
      ) : (
        <p>
          {feeds ? "No municipal feeds enabled." : "Feed health unavailable."}
        </p>
      )}
      <h2>Chicago data notice</h2>
      <p>
        This site provides applications using data that has been modified for
        use from its original source, www.cityofchicago.org, the official
        website of the City of Chicago. The City of Chicago makes no claims as
        to the content, accuracy, timeliness, or completeness of any of the data
        provided at this site. The data provided at this site is subject to
        change at any time. It is understood that the data provided at this site
        is being used at one’s own risk.
      </p>
      <h2>Map and search</h2>
      <p>
        Map data ©{" "}
        <a href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>{" "}
        (ODbL). Postal locations adapted from{" "}
        <a href="https://www.geonames.org/">GeoNames</a> under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. US
        Census Bureau street matches and generalized Census boundaries via US
        Atlas are approximate. Check the exact pin before submitting.
      </p>
    </Page>
  );
}
