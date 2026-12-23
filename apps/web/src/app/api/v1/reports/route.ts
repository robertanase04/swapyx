import { contentReportSchema } from "@swapyx/validation";
import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { getSession } from "@/modules/auth/server";
import { saveReport } from "@/modules/legal/server";

/** A notice about illegal content or a rule break (DSA art. 16). */
export async function POST(request: Request) {
  const limit = await checkRateLimit(request, "report");
  if (!limit.allowed) {
    return apiError(
      429,
      "rate_limited",
      "You have sent several reports in a short time. Try again later.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "invalid_json", "The request body must be JSON.");
  }
  const parsed = contentReportSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "validation_failed", "Some answers need fixing.", {
      fields: z.flattenError(parsed.error).fieldErrors,
    });
  }

  // Anyone may report; a signed-in reporter is linked to their account.
  const session = await getSession().catch(() => null);
  try {
    const { id } = await saveReport(
      {
        ...parsed.data,
        reporterId: session?.user.id ?? null,
        ip: clientIp(request),
      },
      request.headers.get("host"),
    );
    return Response.json({ data: { id, status: "received" } }, { status: 201 });
  } catch {
    console.error(JSON.stringify({ event: "report.failed" }));
    return apiError(
      500,
      "internal_error",
      `We couldn't save your report. Try again, or e-mail it to us.`,
    );
  }
}
