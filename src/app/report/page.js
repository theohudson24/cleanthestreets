import Workspace from "@/components/Workspace";
export default async function Home({ searchParams }) {
  return <Workspace compose initial={await searchParams} />;
}
