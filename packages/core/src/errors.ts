/**
 * Every failure a caller should handle. The API layer maps the code to an
 * HTTP status (see httpStatusFor) and shows the message; anything else is
 * a bug and becomes a 500.
 */
export type DomainErrorCode =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "INVALID"
  /** Someone else changed it first: reload and try again. */
  | "STATE_CHANGED"
  | "ALREADY_REQUESTED"
  | "REQUEST_EXPIRED"
  | "DATES_UNAVAILABLE"
  | "INSUFFICIENT_POINTS"
  | "MEMBERSHIP_REQUIRED"
  | "BLOCKED"
  | "CONTACT_LOCKED"
  | "STAY_STARTED"
  /** The 14 days to write a review have passed. */
  | "REVIEW_CLOSED"
  | "ALREADY_REVIEWED";

export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}

export function isDomainError(
  error: unknown,
  code?: DomainErrorCode,
): error is DomainError {
  return (
    error instanceof DomainError && (code === undefined || error.code === code)
  );
}

export function httpStatusFor(code: DomainErrorCode): number {
  switch (code) {
    case "NOT_FOUND":
      return 404;
    case "FORBIDDEN":
    case "BLOCKED":
    case "CONTACT_LOCKED":
      return 403;
    case "INVALID":
      return 422;
    case "INSUFFICIENT_POINTS":
    case "MEMBERSHIP_REQUIRED":
      return 402;
    default:
      return 409;
  }
}
