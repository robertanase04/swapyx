import { hitRateLimit, submitHomeCheck } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { z } from "zod";
import { apiError, domainApiError } from "@/lib/api-response";
import { getMember } from "@/modules/auth/server";
import { cleanCheckPhoto } from "@/modules/hosting/server";

/** Vercel takes request bodies up to 4.5 MB; the form sends about 1. */
const BYTES_MAX = 4 * 1024 * 1024;

const placeSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

/** POST /api/v1/me/listings/:id/home-check with the two photos. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/me/listings/[id]/home-check">,
) {
  const member = await getMember();
  if (!member) return apiError(401, "unauthorized", "Sign in again.");
  if (!member.acceptedTerms) {
    return apiError(403, "forbidden", "Accept our terms first.");
  }
  if (member.status !== "active") {
    return apiError(
      403,
      "forbidden",
      "Your account is closing. To do this, keep it first under Account, Privacy.",
    );
  }
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return apiError(404, "not_found", "Home not found.");
  }
  const limit = await hitRateLimit(getDb(), `check:${member.id}`, 20, 3600);
  if (!limit.allowed) {
    return apiError(429, "rate_limited", "Too many tries. Wait an hour.", {
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }
  const tooBig = () =>
    apiError(422, "validation_failed", "This picture is over 4 MB.");
  if (Number(request.headers.get("content-length") ?? 0) > BYTES_MAX) {
    return tooBig();
  }
  const form = await request.formData().catch(() => null);
  const inside = form?.get("inside");
  const door = form?.get("door");
  if (!(inside instanceof File) || !(door instanceof File)) {
    return apiError(422, "validation_failed", "Take both photos first.");
  }
  if (inside.size + door.size > BYTES_MAX) return tooBig();
  const place = placeSchema.safeParse({
    latitude: form!.get("latitude") ?? undefined,
    longitude: form!.get("longitude") ?? undefined,
  });

  try {
    const [insidePhoto, doorPhoto] = await Promise.all(
      [inside, door].map(async (file) =>
        cleanCheckPhoto(Buffer.from(await file.arrayBuffer())),
      ),
    );
    await submitHomeCheck(getDb(), {
      ownerId: member.id,
      listingId: id,
      photos: { inside: insidePhoto!, door: doorPhoto! },
      position: place.success ? place.data : null,
    });
    return Response.json({ data: { status: "submitted" } }, { status: 201 });
  } catch (error) {
    return domainApiError(error);
  }
}
