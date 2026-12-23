import { httpStatusFor, isDomainError } from "@swapyx/core";
import { apiError } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { removeAvatar, saveAvatar } from "@/modules/account/server";
import { getMember } from "@/modules/auth/server";

/** Vercel takes request bodies up to 4.5 MB; the page sends far less. */
const BYTES_MAX = 4 * 1024 * 1024;

async function change(
  request: Request,
  save: (memberId: string) => Promise<string | null>,
) {
  const member = await getMember();
  if (!member) return apiError(401, "unauthorized", "Sign in again.");
  if (!member.acceptedTerms) {
    return apiError(403, "forbidden", "Accept our terms first.");
  }
  const limit = await checkRateLimit(request, "avatar", member.id);
  if (!limit.allowed) {
    return apiError(
      429,
      "rate_limited",
      "Too many photos at once. Wait a few minutes.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  try {
    return Response.json({ data: { url: await save(member.id) } });
  } catch (error) {
    if (isDomainError(error)) {
      return apiError(
        httpStatusFor(error.code),
        "validation_failed",
        error.message,
      );
    }
    console.error("Profile photo failed", error);
    return apiError(500, "internal_error", "Something went wrong. Try again.");
  }
}

/** POST /api/v1/me/avatar with the picture as the body. */
export async function POST(request: Request) {
  const tooBig = () =>
    apiError(422, "validation_failed", "This picture is over 4 MB.");
  if (Number(request.headers.get("content-length") ?? 0) > BYTES_MAX) {
    return tooBig();
  }
  const file = Buffer.from(await request.arrayBuffer());
  if (file.byteLength > BYTES_MAX) return tooBig();
  return change(request, (memberId) => saveAvatar(memberId, file));
}

export function DELETE(request: Request) {
  return change(request, removeAvatar);
}
