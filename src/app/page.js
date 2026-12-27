import Workspace from "@/components/Workspace";
export default async function Home({ searchParams }) {
  return <Workspace initial={await searchParams} />;
}
