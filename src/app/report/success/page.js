import { redirect } from "next/navigation";
export default async function Success({ searchParams }) {
  const q = await searchParams;
  const id = Number(q.id || q.reportId);
  redirect(id ? "/?success=" + id : "/");
}
