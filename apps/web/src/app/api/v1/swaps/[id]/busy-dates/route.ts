import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { getMember } from "@/modules/auth/server";
import { getBusyDates } from "@/modules/swaps/server";

/** When the homes in a swap are already taken, to choose dates around. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/v1/swaps/[id]/busy-dates">,
) {
  const member = await getMember();
  if (!member) return apiError(401, "unauthorized", "Sign in again.");
  const id = z.uuid().safeParse((await params).id);
  const homes = id.success ? await getBusyDates(member.id, id.data) : null;
  if (!homes) return apiError(404, "not_found", "Swap not found.");
  return Response.json({ data: homes });
}
