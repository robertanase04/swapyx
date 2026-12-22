import { hitRateLimit, httpStatusFor, isDomainError } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { apiError } from "@/lib/api-response";
import { getMember } from "@/modules/auth/server";
import { storePhoto, toEditorPhoto } from "@/modules/hosting/server";

/** Vercel takes request bodies up to 4.5 MB; the editor sends about 1. */
const BYTES_MAX = 4 * 1024 * 1024;

/** POST /api/v1/me/listings/:id/photos with the picture as the body. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/me/listings/[id]/photos">,
) {
  const member = await getMember();
  if (!member) return apiError(401, "unauthorized", "Sign in again.");
  if (!member.acceptedTerms) {
    return apiError(403, "forbidden", "Accept our terms first.");
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return apiError(404, "not_found", "Home not found.");
  }
  const limit = await hitRateLimit(getDb(), `photo:${member.id}`, 80, 600);
  if (!limit.allowed) {
    return apiError(
      429,
      "rate_limited",
      "Too many photos at once. Wait a few minutes.",
      {
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }
  const tooBig = () =>
    apiError(422, "validation_failed", "This picture is over 4 MB.");
  if (Number(request.headers.get("content-length") ?? 0) > BYTES_MAX) {
    return tooBig();
  }
  const file = Buffer.from(await request.arrayBuffer());
  if (file.byteLength > BYTES_MAX) return tooBig();

  try {
    const photo = await storePhoto({
      ownerId: member.id,
      listingId: id,
      file,
    });
    return Response.json({ data: toEditorPhoto(photo) }, { status: 201 });
  } catch (error) {
    if (isDomainError(error)) {
      const status = httpStatusFor(error.code);
      return apiError(
        status,
        status === 404 ? "not_found" : "validation_failed",
        error.message,
      );
    }
    console.error("Photo upload failed", error);
    return apiError(500, "internal_error", "Something went wrong. Try again.");
  }
}
