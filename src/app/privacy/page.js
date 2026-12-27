import Link from "next/link";
import { Page } from "@/components/Common";
export default function Privacy() {
  return (
    <Page title="Privacy & data">
      <p>
        Your report location, dates, text, photos and status are public. Leave
        out personal information, faces and number plates. Photos are re-encoded
        to remove metadata and stored in our database. Unattached uploads expire
        after two hours. Deleting your report removes its photos from the live
        database. Backups and saved copies may persist.
      </p>
      <p>
        We store profile information, email, password hashes, session records,
        observations and moderation history. Reports and observations are linked
        internally to accounts. Public report responses omit account details.
        Authentication and security use cookies. Technical logs can include
        request information.
      </p>
      <p>
        Location permission is optional. The map requests tiles from
        OpenStreetMap and sends view bounds to our server. ZIP, state and city
        searches use a local directory. Numbered street queries go to the US
        Census geocoder. Street matches are temporarily cached in memory.
        Searches may appear in server logs. Map links can contain view
        coordinates.
      </p>
      <p>
        Report drafts use this tab’s storage and expire after an hour. Selected
        files stay in memory until navigation or discard. Discard drafts and
        sign out on shared devices. You can edit or delete your own reports in
        My reports. For corrections to imported records, contact the listed
        publisher.
      </p>
      <Link href="/about">Sources & coverage</Link>
    </Page>
  );
}
