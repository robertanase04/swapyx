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
