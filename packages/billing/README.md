# Billing

Swapyx Pro and points packs, paid through Stripe Checkout. Cards, invoices
and cancelling are on Stripe's customer portal, so no card data or invoice
is kept here.

- `catalog.ts`: what is for sale. Prices live in Stripe, found by lookup key.
- `checkout.ts`: starts a purchase. It grants nothing.
- `sync.ts`: applies what Stripe reports, through the webhook at
  `/api/v1/stripe/webhook` or when the member returns to the wallet or the membership page.

Without `STRIPE_SECRET_KEY` both pages show "Coming soon" and sell nothing.

## Setting up a Stripe account

The sandbox "Swapyx sandbox" has steps 1 to 3 done. A live account needs all
of them again.

1. **Tax**: set the head office address, and "inclusive" as the default tax
   behavior. Prices are final prices: once a VAT registration is added under
   Tax > Registrations, VAT comes out of them, with no change in the code.
   Until then Stripe collects no VAT.
2. **Products and prices**, all with inclusive tax:

   | Product ID           | Tax code        | Lookup keys                 |
   | -------------------- | --------------- | --------------------------- |
   | `swapyx_pro`         | `txcd_10103000` | `pro_monthly`, `pro_yearly` |
   | `swapyx_points_500`  | `txcd_10000000` | `points_500`                |
   | `swapyx_points_1200` | `txcd_10000000` | `points_1200`               |
   | `swapyx_points_3000` | `txcd_10000000` | `points_3000`               |

   To change a price, create a new one and move the lookup key to it.
   Members who already subscribed keep the old price.

3. **Customer portal**: invoices, card updates and cancelling at the end of
   the period. Leave changing plans off.
4. **Webhook**: an endpoint at `https://<site>/api/v1/stripe/webhook` with the
   events in `webhookEvents` (`sync.ts`), on the API version of the `stripe`
   package. Its signing secret goes in `STRIPE_WEBHOOK_SECRET`.
5. **Key**: a secret key, in `STRIPE_SECRET_KEY`. Full access (`sk_test_`) is
   fine in a sandbox. For live, choose custom permissions, which gives an
   `rk_live_` key. Write: Customers, Checkout Sessions, Customer portal.
   Read: Prices, Products, Subscriptions, Invoices, Charges, PaymentIntents,
   PaymentMethods, Disputes. A full-access key can't be narrowed later.
6. **E-mails** (Settings > Billing): reminders before a trial ends and before
   a yearly renewal (the Terms promise these), failed payments, and invoices.

## Membership bonuses

The first real payment (not a trial's empty invoice) gives 500 points, and
the first yearly payment 500 more. Each is given once per member and once per
card, kept in `membership_bonuses` by Stripe's card fingerprint. A full refund
or a lost dispute takes them back, up to what the member still has.

## Refunds

Refund in the Stripe dashboard. Points go back in proportion, up to what the
member still has. A refund does not end Pro: cancel the subscription as well.
The server log has a `billing.*` line for what needs a person: a dispute,
refunded points or bonuses that were already spent, or two subscriptions at once.
