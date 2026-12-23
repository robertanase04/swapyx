import { apiError } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { findAirports } from "@/modules/flights/server";

/** GET /api/v1/airports?q=clu : airports with passenger flights, by code,
 *  town or name, for a member saying where they fly from. */
export async function GET(request: Request) {
  const limit = await checkRateLimit(request, "places");
  if (!limit.allowed) {
    return apiError(429, "rate_limited", "Too many searches. Wait a moment.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }
  const query = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json({ data: await findAirports(query.slice(0, 80)) });
}
