# Identity

Checks who a member is. Both ways end in the same Verified badge:

- **ID and selfie**, on Stripe Identity's page. Uses biometric data, so it
  needs the separate consent in `consent.ts`.
- **Video call** with a person at Swapyx, for members who don't want that.

The badge is about the person. It doesn't compare the name on the document
with the profile, and says nothing about the home.

- `provider.ts`: what we need from a provider. To change it, write another
  file like `stripe.ts` and put it first in `providers`. Keep the old one in
  the list until its photos are deleted.
- `checks.ts`: the rules, the results and the deletion of photos.

## Settings

- `IDENTITY_PROVIDER=stripe` turns checks on. Previews and dev servers with a
  test key have them on without it.
- `IDENTITY_REQUIRED=true` lets only verified members publish a home or
  request a swap. Off otherwise.

## Video calls

`OPERATOR_EMAIL` gets an e-mail about each request, and they wait at
`/admin/calls`. The same from a terminal, with `DATABASE_URL` set:

    pnpm --filter @swapyx/identity calls
    pnpm --filter @swapyx/identity calls pass <id>
    pnpm --filter @swapyx/identity calls fail <id> "The passport has expired."

Don't record the call, take pictures or write down the document number.

## Setting up a Stripe account

1. Fill in the application: https://dashboard.stripe.com/identity/application
2. Add `identityEvents` (`stripe.ts`) to the webhook endpoint of
   `packages/billing/README.md`. "All events" leaves out `redacted`.
3. A live key with custom permissions also needs Write on Identity
   verification sessions. It doesn't need the detailed results or Files.

## Deleting photos

Stripe keeps the photos for 7 years unless told otherwise. We have them
deleted 30 days after the last step, when the member asks, or when the
account is gone. **This runs in `/api/v1/cron/tick`, so nothing is
deleted on time where the schedule is off** (see the main README). Stripe's own face measurements, kept up to a
year against fraud, are not ours to delete; the consent and the Privacy
Policy say so.

## Before real members

- Stripe's written answer on whether a home exchange counts as "Travel",
  which needs approval outside the US and the UK.
- A lawyer's review of the consent, section 7 of the Privacy Policy, the 30
  days and the impact assessment (DPIA).
- The schedule running in production, with `CRON_SECRET` set there.
