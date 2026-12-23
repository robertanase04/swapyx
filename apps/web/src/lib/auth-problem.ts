/** What to tell a member when Better Auth refuses a change: a key in the
 *  messages. */
export function authProblem(error: { status?: number; code?: string }) {
  if (error.status === 429) return "errors.tooMany" as const;
  switch (error.code) {
    case "INVALID_PASSWORD":
      return "security.wrongPassword" as const;
    case "PASSWORD_TOO_WEAK":
      return "newPassword.weak" as const;
    case "INVALID_CODE":
    case "INVALID_BACKUP_CODE":
      return "security.wrongCode" as const;
    case "ACCOUNT_TEMPORARILY_LOCKED":
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
      return "security.locked" as const;
    case "INVALID_TWO_FACTOR_COOKIE":
      return "security.stepExpired" as const;
    case "SESSION_NOT_FRESH":
    case "SESSION_EXPIRED":
      return "security.signInAgain" as const;
    default:
      return error.status === 401
        ? ("security.signInAgain" as const)
        : ("errors.general" as const);
  }
}
