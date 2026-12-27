import Link from "next/link";
import { Page } from "@/components/Common";
export default function Help() {
  return (
    <Page title="Using the road map">
      <p>
        Never use the app while driving or step into traffic. Call 911 from a
        safe place for an immediate danger such as a road collapse. This map
        cannot guide safe navigation or dispatch help.
      </p>
      <h2>Find a report</h2>
      <p>
        Search a US city and state, ZIP or numbered street address. Press Enter
        to search, use arrow keys and press Enter again to select. Choose a
        numbered cluster to zoom, or View list to browse without using the map.
        Filters include older reports.
      </p>
      <h2>Read the status</h2>
      <p>
        Reported means a request or observation exists. Only explicit evidence
        supports a repair. A closed or referred ticket can still have road
        damage. Vehicle detections are possibilities, shown for seven days.
        After 30 days active reports have dashed edges. After 60 days they need
        confirmation and after 90 days they move to history. A publisher refresh
        never confirms the surface.
      </p>
      <h2>Report road damage</h2>
      <p>
        Choose a location by search, pin or GPS. Check for nearby reports and
        add a dated observation if you recognize the same damage. Otherwise pick
        a category and sign in to publish. Use your city’s official service to
        request a repair.
      </p>
      <Link href="/report">Report road damage</Link>
      <Link href="/about">About the sources</Link>
    </Page>
  );
}
