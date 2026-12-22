import { httpStatusFor, isDomainError } from "@swapyx/core";
import type { ApiError, ApiErrorCode } from "@swapyx/validation";

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  options: {
    fields?: Record<string, string[]>;
    headers?: HeadersInit;
  } = {},
) {
  const body: ApiError = { error: { code, message, fields: options.fields } };
  return Response.json(body, { status, headers: options.headers });
}

/** A rule the member ran into, as an API answer. Anything else is a bug. */
export function domainApiError(error: unknown): Response {
  if (!isDomainError(error)) {
    console.error("API request failed", error);
    return apiError(
      500,
      "internal_error",
      "Something went wrong. Try again in a moment.",
    );
  }
  const status = httpStatusFor(error.code);
  const code: ApiErrorCode =
    status === 404
      ? "not_found"
      : status === 422
        ? "validation_failed"
        : status === 403
          ? "forbidden"
          : "conflict";
  return apiError(status, code, error.message);
}
