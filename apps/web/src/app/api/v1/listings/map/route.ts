import { isDomainError } from "@swapyx/core";
import { mapSearchSchema, searchParamsToObject } from "@swapyx/validation";
import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { rateLimiter, rateLimitKey } from "@/lib/rate-limit";
import { findOnMap } from "@/modules/search/server";

/** GET /api/v1/listings/map?bbox=w,s,e,n&zoom=6 plus any search filter. */
export async function GET(request: Request) {
  const limit = await rateLimiter.check(rateLimitKey(request, "map"));
  if (!limit.allowed) {
    return apiError(429, "rate_limited", "Too many searches. Wait a moment.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }
  const parsed = mapSearchSchema.safeParse(
    searchParamsToObject(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return apiError(422, "validation_failed", "Some filters need fixing.", {
      fields: z.flattenError(parsed.error).fieldErrors,
    });
  }
  try {
    return Response.json({ data: await findOnMap(parsed.data) });
  } catch (error) {
    if (isDomainError(error)) {
      return apiError(422, "validation_failed", error.message);
    }
    throw error;
  }
}
