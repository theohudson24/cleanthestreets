import { connection } from "next/server";
import "leaflet/dist/leaflet.css";
import "@/styles/globals.css";
export const metadata = {
  title: "CleanTheStreets · Road damage map",
  description:
    "Find and report potholes and road surface damage in the US. Explore community and public records.",
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
export default async function Layout({ children }) {
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
