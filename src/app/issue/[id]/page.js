import Workspace from "@/components/Workspace";
export default async function Issue({ params, searchParams }) {
  return (
    <Workspace
      initial={{ ...(await searchParams), selected: (await params).id }}
    />
  );
}
