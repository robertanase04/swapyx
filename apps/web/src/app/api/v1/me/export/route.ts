import { exportMemberData } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { apiError } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { getMember } from "@/modules/auth/server";

/**
 * POST /api/v1/me/export: everything we hold about the member, as a file.
 * Open to members who are closing their account or haven't accepted new
 * terms: the data is theirs either way. Not a GET, so that no link on
 * another site can set it off.
 */
export async function POST(request: Request) {
  const member = await getMember();
  if (!member) return apiError(401, "unauthorized", "Sign in again.");
  const limit = await checkRateLimit(request, "dataExport", member.id);
  if (!limit.allowed) {
    return apiError(
      429,
      "rate_limited",
      "You have downloaded your data several times. Try again later.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  try {
    const data = await exportMemberData(getDb(), {
      userId: member.id,
      userAgent: request.headers.get("user-agent"),
    });
    const day = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="swapyx-data-${day}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    // A failed query's message holds its values.
    console.error(
      JSON.stringify({ event: "data_export.failed", userId: member.id }),
      error instanceof Error ? error.name : "",
    );
    return apiError(500, "internal_error", "Something went wrong. Try again.");
  }
}
