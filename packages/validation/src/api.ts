import { z } from "zod";

export const API_ERROR_CODES = [
  "invalid_json",
  "validation_failed",
  "rate_limited",
  "unauthorized",
  "forbidden",
  "not_found",
  /** Someone changed it first, or a rule of the moment refuses it. */
  "conflict",
  "internal_error",
] as const;

/** Every /api/v1 endpoint returns this shape on failure. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(API_ERROR_CODES),
    message: z.string(),
    /** Field name to its messages, present for validation_failed. */
    fields: z.record(z.string(), z.array(z.string())).optional(),
  }),
});

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];
export type ApiError = z.infer<typeof apiErrorSchema>;
