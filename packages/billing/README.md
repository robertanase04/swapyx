# Billing

Swapyx Pro and the points missing for a stay, paid through Stripe Checkout. Cards, invoices
and cancelling are on Stripe's customer portal, so no card data or invoice
is kept here.

- `catalog.ts`: the plans for sale. Their prices live in Stripe, found by
  lookup key.
- `checkout.ts`: starts a purchase. It grants nothing.
- `sync.ts`: applies what Stripe reports, through the webhook at
  `/api/v1/stripe/webhook` or when the member returns to their swaps or the membership page.
- `withdrawals.ts`: a member withdraws from a purchase within 14 days
  (`deadline.ts`).
- `closing.ts`: stops the subscription of a member who closes their account.
- `refunds.ts`: sends back the money of stays that didn't happen.

Without `STRIPE_SECRET_KEY` nothing is for sale, and a guest needs all the
points before they can ask for a stay.

## Points for a stay

Points are sold only for a stay, never to keep. A guest who is short asks as
usual and pays nothing. When the host accepts, the request waits up to 24
hours with the dates kept; the guest pays for the missing points, and that payment credits them
and confirms the stay in one transaction. If the host suggested the dates, the
guest can pay at once.

The price is worked out in `missingPointsPrice` (`@swapyx/validation`), so
these points have no product in Stripe. If the stay can't be confirmed any
more when the payment arrives, or is cancelled later, the bought points leave
the wallet and the full price is refunded.

The card is not held at the request: Stripe's holds end after about 7 days
and can't be combined with the invoices Checkout makes.

## Setting up a Stripe account

The sandbox "Swapyx sandbox" has steps 1 to 3 done. A live account needs all
of them again.

1. **Tax**: set the head office address, and "inclusive" as the default tax
   behavior. Prices are final prices: once a VAT registration is added under
   Tax > Registrations, VAT comes out of them, with no change in the code.
   Until then Stripe collects no VAT.
2. **Products and prices**, all with inclusive tax:

   | Product ID   | Tax code        | Lookup keys                 |
   | ------------ | --------------- | --------------------------- |
   | `swapyx_pro` | `txcd_10103000` | `pro_monthly`, `pro_yearly` |

   To change a price, create a new one and move the lookup key to it.
   Members who already subscribed keep the old price.

3. **Customer portal**: invoices, card updates and cancelling at the end of
   the period. Leave changing plans off.
4. **Webhook**: an endpoint at `https://<site>/api/v1/stripe/webhook` with the
   events in `webhookEvents` (`sync.ts`), on the API version of the `stripe`
   package. Its signing secret goes in `STRIPE_WEBHOOK_SECRET`.
5. **Key**: a secret key, in `STRIPE_SECRET_KEY`. Full access (`sk_test_`) is
   fine in a sandbox. For live, choose custom permissions, which gives an
   `rk_live_` key. Write: Customers, Checkout Sessions, Customer portal,
   Refunds, Subscriptions.
   Read: Prices, Products, Invoices, Invoice payments, Charges, PaymentIntents,
   PaymentMethods, Disputes. A full-access key can't be narrowed later.
6. **E-mails** (Settings > Billing): reminders before a trial ends and before
   a yearly renewal (the Terms promise these), failed payments, and invoices.

## When membership is required

`MEMBERSHIP_REQUIRED=true` turns these rules on (`packages/core/src/membership.ts`):

- Publishing a home and asking for a stay need a membership; the trial is enough.
- Confirming needs one that is paid. If the guest's isn't when the host
  accepts, they get up to 24 hours, with the dates kept, as for missing points.
  A member in their trial can pay at once: the trial then ends.
- The first 100 members to publish a home without a membership get 6 months
  free, with no card.

When a membership ends, a timed job hides its member's public homes
(`matchHomesToMemberships`) and e-mails them; confirmed swaps go ahead. The
homes come back by themselves with the next membership, but not the ones the
owner had paused. A failed payment hides nothing while Stripe is still trying.
Members get an e-mail 14 and 3 days before free months or a cancelled plan
end. All of this is off while the rules are.

A home that was already public when the rules are turned on, of a member who
never had a membership, stays public. Decide what to do with those first.

## Closing an account

Closing stops the renewal at once; after the 30 days to change one's mind the
subscription is cancelled at Stripe. One with a failed payment is cancelled at
once. `/api/v1/cron/tick` tries again what Stripe missed. Coming back doesn't
turn renewing on again.

Once the cancellation is through, the same job erases the member's data
(`packages/core/src/erasing.ts`) and deletes their customer at Stripe, with the
saved cards. Stripe keeps the invoices and payments, which accounting needs,
and a refund still works.

## Withdrawing from a purchase

EU law (in Romania OUG 34/2014, art. 11^1, since 19 June 2026) asks for a way
to withdraw online: a link on every page, a statement, a separate button that
confirms it, and an e-mail at once with what was sent and when. That is
`/withdraw`. It must work without an account, and without accepting new Terms.

- **Membership**: from the start of the trial until 14 days after the first
  payment. It ends at once; whole days used are kept from the price and the
  bonuses of that payment are taken back.
- **Points for a stay**: 14 days, but only until the first check-in. The stay
  is cancelled and the full price goes back.

Each one is a row in `contract_withdrawals`, saved before Stripe is called.
`/api/v1/cron/tick` tries again what Stripe missed. One sent without signing
in, or in the member's own words, waits at `/admin/withdrawals`, and
`OPERATOR_EMAIL` gets an e-mail: the money has to go back within 14 days of it.

## Membership bonuses

The first real payment (not a trial's empty invoice) gives 500 points, and
the first yearly payment 500 more. Each is given once per member and once per
card, kept in `membership_bonuses` by Stripe's card fingerprint. A full refund
or a lost dispute takes them back, up to what the member still has.

## Refunds

A stay that doesn't happen is refunded by itself: right after the
cancellation, and again from `/api/v1/cron/tick` if Stripe couldn't be
reached. For anything else, refund in the Stripe dashboard. Points go back in proportion, up to what the
member still has. A refund does not end Pro: cancel the subscription as well.
The server log has a `billing.*` line for what needs a person: a dispute,
refunded points or bonuses that were already spent, two
subscriptions at once, or a refund that failed.
