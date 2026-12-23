/** What a new password needs. The forms show it, and the server insists. */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const rules = {
  length: (password: string) => password.length >= PASSWORD_MIN,
  uppercase: (password: string) => /\p{Lu}/u.test(password),
  lowercase: (password: string) => /\p{Ll}/u.test(password),
  digit: (password: string) => /\p{Nd}/u.test(password),
  symbol: (password: string) => /[^\p{L}\p{M}\p{N}\s]/u.test(password),
};

export type PasswordRule = keyof typeof rules;
export const passwordRules = Object.keys(rules) as PasswordRule[];

/** The rules this password doesn't meet yet, in the order we show them. */
export function unmetPasswordRules(password: string): PasswordRule[] {
  return passwordRules.filter((rule) => !rules[rule](password));
}
