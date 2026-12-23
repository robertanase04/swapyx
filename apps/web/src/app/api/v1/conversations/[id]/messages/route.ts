import { sendMessage } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { z } from "zod";
import { apiError, domainApiError } from "@/lib/api-response";
import { getKnown } from "@/lib/known-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getMember } from "@/modules/auth/server";
import { MESSAGE_MAX } from "@/modules/messages";
import { getThreadPage, toThreadMessage } from "@/modules/messages/server";

const seq = z.coerce.number().int().nonnegative().optional();
const pageSchema = z.object({ before: seq, after: seq });

/**
 * Messages of a conversation, oldest first: the newest page, or those
 * before or after a seq.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/v1/conversations/[id]/messages">,
) {
  const member = await getMember();
  if (!member) return apiError(401, "unauthorized", "Sign in again.");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return apiError(404, "not_found", "Conversation not found.");
  const query = pageSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) {
    return apiError(422, "validation_failed", "before and after are numbers.");
  }
  try {
    const page = await getThreadPage({
      conversationId: id.data,
      viewerId: member.id,
      beforeSeq: query.data.before,
      afterSeq: query.data.after,
    });
    return Response.json({ data: page });
  } catch (error) {
    return domainApiError(error);
  }
}

const sendSchema = z.object({
  body: z.string().trim().min(1).max(MESSAGE_MAX),
  /** Made by the device; sending twice with the same one writes once. */
  clientId: z.uuid(),
});

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/conversations/[id]/messages">,
) {
  const member = await getMember();
  if (!member) {
    return apiError(401, "unauthorized", "Sign in again to send this.");
  }
  if (!member.acceptedTerms) {
    return apiError(403, "forbidden", "Accept our terms first.");
  }
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return apiError(404, "not_found", "Conversation not found.");
  const limit = await checkRateLimit(request, "sendMessage", member.id);
  if (!limit.allowed) {
    return apiError(
      429,
      "rate_limited",
      "That's a lot of messages. Wait a minute and try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "invalid_json", "The request body must be JSON.");
  }
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      422,
      "validation_failed",
      `Write a message of up to ${MESSAGE_MAX} characters.`,
      { fields: z.flattenError(parsed.error).fieldErrors },
    );
  }
  try {
    const { message, duplicate } = await sendMessage(getDb(), {
      conversationId: id.data,
      senderId: member.id,
      ...parsed.data,
    });
    return Response.json(
      { data: toThreadMessage(message, member.id, await getKnown()) },
      { status: duplicate ? 200 : 201 },
    );
  } catch (error) {
    return domainApiError(error);
  }
}
