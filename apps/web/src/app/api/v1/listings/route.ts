import { isDomainError } from "@swapyx/core";
import { listingSearchSchema, searchParamsToObject } from "@swapyx/validation";
import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { rateLimiter, rateLimitKey } from "@/lib/rate-limit";
import { findListings } from "@/modules/search/server";

/** GET /api/v1/listings?q=lisbon&checkIn=…&checkOut=…&amenities=bikes,garden */
export async function GET(request: Request) {
  const limit = await rateLimiter.check(rateLimitKey(request, "search"));
  if (!limit.allowed) {
    return apiError(429, "rate_limited", "Too many searches. Wait a moment.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }
  const parsed = listingSearchSchema.safeParse(
    searchParamsToObject(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return apiError(422, "validation_failed", "Some filters need fixing.", {
      fields: z.flattenError(parsed.error).fieldErrors,
    });
  }
  try {
    const page = await findListings(parsed.data);
    return Response.json({ data: page });
  } catch (error) {
    if (isDomainError(error)) {
      return apiError(422, "validation_failed", error.message);
    }
    throw error;
  }
}
