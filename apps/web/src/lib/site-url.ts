/**
 * The site's address, without a trailing slash. Vercel previews use their
 * branch address, so sign-in and links work there with no extra settings.
 */
export function siteUrl(): string {
  const env = process.env;
  if (env.BETTER_AUTH_URL) return env.BETTER_AUTH_URL;
  if (env.NEXT_PUBLIC_SITE_URL) return env.NEXT_PUBLIC_SITE_URL;
  if (env.VERCEL_ENV === "preview" && env.VERCEL_BRANCH_URL) {
    return `https://${env.VERCEL_BRANCH_URL}`;
  }
  if (env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
}
