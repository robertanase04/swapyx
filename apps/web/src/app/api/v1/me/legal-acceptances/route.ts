import { termsAcceptanceSchema } from "@swapyx/validation";
import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { getSession } from "@/modules/auth/server";
import { currentTermsVersion } from "@/modules/legal";
import { acceptCurrentTerms } from "@/modules/legal/server";

/** The signed-in member accepts the Terms now in force. */
export async function POST(request: Request) {
  const limit = await checkRateLimit(request, "legal");
  if (!limit.allowed) {
    return apiError(
      429,
      "rate_limited",
      "Too many attempts. Try again later.",
      {
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }
  const session = await getSession();
  if (!session) {
    return apiError(401, "unauthorized", "Sign in to accept the terms.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "invalid_json", "The request body must be JSON.");
  }
  const parsed = termsAcceptanceSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "validation_failed", "Tick both boxes to continue.", {
      fields: z.flattenError(parsed.error).fieldErrors,
    });
  }
  // Only the version on screen right now can be accepted.
  if (parsed.data.version !== currentTermsVersion) {
    return apiError(
      422,
      "validation_failed",
      "The terms have changed. Reload the page.",
      {
        fields: { version: ["Outdated version."] },
      },
    );
  }

  const { acceptedAt } = await acceptCurrentTerms({
    userId: session.user.id,
    version: parsed.data.version,
    ip: clientIp(request),
    userAgent: request.headers.get("user-agent"),
  });
  return Response.json({ data: { version: parsed.data.version, acceptedAt } });
}
