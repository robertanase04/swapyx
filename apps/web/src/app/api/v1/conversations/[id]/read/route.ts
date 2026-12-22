import { markRead } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { z } from "zod";
import { apiError, domainApiError } from "@/lib/api-response";
import { getMember } from "@/modules/auth/server";

const readSchema = z.object({ upTo: z.int().nonnegative() });

/** Everything up to this seq has been on the member's screen. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/conversations/[id]/read">,
) {
  const member = await getMember();
  if (!member) return apiError(401, "unauthorized", "Sign in again.");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return apiError(404, "not_found", "Conversation not found.");
  const body = readSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(422, "validation_failed", "upTo must be a number.");
  }
  try {
    const readUpTo = await markRead(getDb(), {
      conversationId: id.data,
      userId: member.id,
      upToSeq: body.data.upTo,
    });
    return Response.json({ data: { readUpTo } });
  } catch (error) {
    return domainApiError(error);
  }
}
