import { homeCheckPhoto } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { z } from "zod";
import { getMember } from "@/modules/auth/server";

/** A photo of a home check. To everyone but our team it doesn't exist. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/v1/admin/home-check-photos/[id]">,
) {
  const missing = () => new Response("Not found", { status: 404 });
  const { id } = await params;
  const member = await getMember();
  if (!member?.isStaff || !z.uuid().safeParse(id).success) return missing();
  const image = await homeCheckPhoto(getDb(), {
    photoId: id,
    staffId: member.id,
  });
  if (!image) return missing();
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      // Gone from here means gone: no copy in a browser or on the way.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
