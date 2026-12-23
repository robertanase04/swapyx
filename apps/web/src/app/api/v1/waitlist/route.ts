import { waitlistSignupSchema } from "@swapyx/validation";
import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { checkRateLimit, rateLimitKey } from "@/lib/rate-limit";
import { joinWaitlist } from "@/modules/waitlist/server";

export async function POST(request: Request) {
  const limit = checkRateLimit(rateLimitKey(request, "waitlist"));
  if (!limit.allowed) {
    return apiError(
      429,
      "rate_limited",
      "Too many attempts. Wait a little and try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "invalid_json", "The request body must be JSON.");
  }

  const parsed = waitlistSignupSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "validation_failed", "Some answers need fixing.", {
      fields: z.flattenError(parsed.error).fieldErrors,
    });
  }

  try {
    const result = await joinWaitlist(parsed.data);
    if (result === "too_busy") {
      console.error(JSON.stringify({ event: "waitlist.too_busy" }));
      return apiError(
        429,
        "rate_limited",
        "Many people are joining right now. Try again in ten minutes.",
        { headers: { "Retry-After": "600" } },
      );
    }
    console.info(
      JSON.stringify({
        event: "waitlist.joined",
        created: result === "created",
      }),
    );
  } catch (error) {
    // Log the database error code only: the full error contains the signup's
    // personal data as query parameters.
    const cause = error instanceof Error ? (error.cause ?? error) : error;
    const code =
      typeof cause === "object" && cause !== null && "code" in cause
        ? String(cause.code)
        : "unknown";
    console.error(JSON.stringify({ event: "waitlist.failed", code }));
    return apiError(
      500,
      "internal_error",
      "We couldn’t save your signup. Try again in a moment.",
    );
  }

  // Same answer for new and repeat signups, so the endpoint does not reveal
  // who is already on the list.
  return Response.json({ data: { status: "joined" } });
}
