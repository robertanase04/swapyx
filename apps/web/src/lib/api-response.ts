import { httpStatusFor, isDomainError } from "@swapyx/core";
import type { ApiError, ApiErrorCode } from "@swapyx/validation";
import { getKnown } from "./known-server";

/** `message` is written in English and sent in the reader's language. */
export async function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  options: {
    fields?: Record<string, string[]>;
    headers?: HeadersInit;
  } = {},
) {
  const body: ApiError = {
    error: {
      code,
      message: (await getKnown())(message),
      fields: options.fields,
    },
  };
  return Response.json(body, { status, headers: options.headers });
}

/** A rule the member ran into, as an API answer. Anything else is a bug. */
export async function domainApiError(error: unknown): Promise<Response> {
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
