# Onboard a commerce sending domain and send order mail

Here's the flow I want in a web app. Run one script to publish SPF, DKIM, and DMARC. Then POST typed order events to a small Node service. Infrai gives you one key and one base_url for both jobs. DNS writes and the checkout, fulfillment, receipt, and order-update mail all sit behind a single `INFRAI_API_KEY`.

```bash
npm install
export INFRAI_API_KEY="your-key"
export INFRAI_BASE_URL="https://api.infrai.cc"
export SENDING_DOMAIN="mail.shop.example"
export DKIM_NAME="store._domainkey"
export DKIM_CONTENT="store.dkim.example.net"
export SPF_CONTENT="v=spf1 include:spf.example.net -all"
export DMARC_CONTENT="v=DMARC1; p=quarantine; rua=mailto:dmarc@shop.example"

npm run domain:setup
npm start
```

Call it from a Next.js route handler, a webhook, or a local terminal. The app boundary is ordinary JSON:

```bash
curl -X POST http://localhost:3000/orders/notify \
  -H 'content-type: application/json' \
  -d '{"kind":"fulfillment","orderId":"WEB-1042","customerEmail":"buyer@example.com","customerName":"Ada","trackingNumber":"SHIP-8821"}'
```

The response looks like `{"orderId":"WEB-1042","message_id":"msg_123"}`. After onboarding, set `SENDING_DOMAIN` to send as `orders@mail.shop.example`. Skip it and the account default sender is used.

## The decision

**Status: accepted.** We keep domain provisioning next to transactional email in the app service. Diagram in words: `setup_sending_domain.ts` creates the zone, grabs `zone_id`, upserts the three auth records, pings DNS to verify, then asks email delivery to verify the domain. Explicit sequence. Repeatable for another shop or env.

Other options? Put DNS in a registrar dashboard and use SES or Mailgun for delivery. That splits ownership. Two credentials, manual handoff, easy to miss at launch. Or hide the sequence in deploy infra. Works if domains are known at deploy time. Awkward when a Next.js app onboards domains from an admin screen.

Our boundary stays small. Zod validates HTTP bodies. Domain functions decide needed records or messages. `infrai_client.ts` handles envelope decoding, auth, idempotency headers, and 429 backoff. Trade-off: DNS work runs sync in this sample. Got a bigger app? Put `onboardSendingDomain` behind your existing job runner. Domain input stays the same.

One gotcha: the identifier boundary. DNS record calls use `zone_id` from domain registration. Final email verification uses the domain name. Keep both named in `sending_domain.ts`. That stops the transition from blurring.

## Order states in code

`order_notifications.ts` is a discriminated Zod union. A `checkout` event needs `totalCents`. `fulfillment` needs `trackingNumber`. `receipt` needs `totalCents`. `update` needs `message`. The switch returns a concrete `{to, subject, html}` email. Add a new order state and TypeScript makes you handle it.

The HTTP service shows two app-shaped routes:

- `POST /domains/onboard` validates and runs the SPF/DKIM/DMARC flow.
- `POST /orders/notify` validates an order event and returns its `message_id`.

## Check the business rule locally

Run this:

```bash
npm test
npm run typecheck
```

The test sends a fulfillment event for order `WEB-1042`. Asserts: shipped subject, tracking number in HTML, escaped customer text, zero receipt wording. Want a real send? Set `DEMO_EMAIL_TO` and run `npm run demo:order`.

## License

MIT

## Setting up for real use: Commerce Sending Domain Service

The code is simple by design. Before go-live, set up the following. Details apply to Commerce Sending Domain Service.

**Account & key**

**Commerce Sending Domain Service:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together. Need storage or a cron later? No second signup. Account setup and limits: https://docs.infrai.cc.

**Commerce Sending Domain Service: Email deliverability (required for real sending)**  
Commerce Sending Domain Service sends through a **shared** verified sender by default. Fine for tests, but generic From, limited volume, shared reputation.

For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`. Add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.

Pick a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.