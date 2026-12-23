import { passkeyClient } from "@better-auth/passkey/client";
import { emailOTPClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** For the browser: sign-in forms, passkeys and 2FA prompts. */
export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [
    emailOTPClient(),
    // The sign-in form sends members on to /sign-in/two-factor itself, so
    // that the page they were heading for isn't lost.
    twoFactorClient(),
    passkeyClient(),
  ],
});
