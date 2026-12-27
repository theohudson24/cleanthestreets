import { guardRead } from "@/lib/security";
export async function GET(request) {
  const blocked = await guardRead(request);
  if (blocked) return blocked;
  return Response.json([]);
}
