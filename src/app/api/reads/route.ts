import { recordRead } from "@/lib/store";
import { ensureVisitorId } from "@/lib/visitor";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let slug = "";
  try {
    const body = (await request.json()) as { slug?: string };
    slug = typeof body.slug === "string" ? body.slug : "";
  } catch {
    return Response.json({ error: "Read could not be recorded." }, { status: 400 });
  }
  if (!/^[\w-]{1,80}$/.test(slug)) {
    return Response.json({ error: "Read could not be recorded." }, { status: 400 });
  }
  const visitorId = await ensureVisitorId();
  const result = await recordRead(slug, visitorId);
  if ("error" in result) return Response.json(result, { status: 404 });
  return Response.json(result);
}
