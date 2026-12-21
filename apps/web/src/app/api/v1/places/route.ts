import { apiError } from "@/lib/api-response";
import { rateLimiter, rateLimitKey } from "@/lib/rate-limit";
import { findPlaces } from "@/modules/search/server";

/** GET /api/v1/places?q=lis : places with homes, for the "Where" box. */
export async function GET(request: Request) {
  const limit = await rateLimiter.check(rateLimitKey(request, "places"));
  if (!limit.allowed) {
    return apiError(429, "rate_limited", "Too many searches. Wait a moment.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 60);
  return Response.json({ data: await findPlaces(q) });
}
