import { apiError } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { largestCity, searchCities } from "@/modules/hosting/server";

/**
 * GET /api/v1/cities?q=clu : towns in the world, for a member saying where
 * their home is. (/api/v1/places only knows places that have homes.)
 * GET /api/v1/cities?country=RO : the country's largest town.
 */
export async function GET(request: Request) {
  const limit = await checkRateLimit(request, "places");
  if (!limit.allowed) {
    return apiError(429, "rate_limited", "Too many searches. Wait a moment.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }
  const params = new URL(request.url).searchParams;
  const country = params.get("country");
  if (country) {
    const city = await largestCity(country.toUpperCase());
    return Response.json({ data: city ? [city] : [] });
  }
  return Response.json({
    data: await searchCities((params.get("q") ?? "").slice(0, 80)),
  });
}
