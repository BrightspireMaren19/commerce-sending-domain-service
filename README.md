# Onboard a commerce sending domain and send order mail

The code path I want in a web app is visible before any architecture prose: run one script to publish SPF, DKIM, and DMARC, then POST typed order events to a small Node service. Infrai keeps that path under a single `INFRAI_API_KEY`; the same key and base URL write DNS records and send the resulting checkout, fulfillment, receipt, and order-update mail.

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

From a Next.js route handler, webhook, or local terminal, the application boundary is ordinary JSON:

```bash
curl -X POST http://localhost:3000/orders/notify \
  -H 'content-type: application/json' \
  -d '{"kind":"fulfillment","orderId":"WEB-1042","customerEmail":"buyer@example.com","customerName":"Ada","trackingNumber":"SHIP-8821"}'
```

The expected response is shaped like `{"orderId":"WEB-1042","message_id":"msg_123"}`. Set `SENDING_DOMAIN` after onboarding to send as `orders@mail.shop.example`; without it, the account's default sender is used.

## The decision

**Status: accepted.** Keep domain provisioning beside transactional email in the application service. `setup_sending_domain.ts` creates the zone, takes its returned `zone_id`, upserts the three authentication records, asks DNS to verify the zone, and then asks email delivery to verify the sending domain. This keeps the operational sequence explicit and makes it repeatable for another shop or environment.

I considered leaving DNS in a registrar dashboard and using SES or Mailgun only for delivery. That separates ownership, but it also gives the team two credentials and a manual handoff that is easy to miss during a launch. I also considered hiding the sequence in deployment infrastructure. That fits teams where every domain is known at deploy time, but is awkward when a Next.js product onboards domains from an admin screen.

The chosen boundary is deliberately small: Zod validates HTTP bodies, domain functions decide what records or messages should exist, and `infrai_client.ts` owns envelope decoding, authentication, idempotency headers, and 429 backoff. The trade-off is that this sample runs DNS work synchronously. A larger application can put `onboardSendingDomain` behind its existing job runner without changing the domain input.

The one real gotcha is the identifier boundary: DNS record calls use the `zone_id` returned by domain registration, while the final email verification uses the domain name. Keeping both values named in `sending_domain.ts` makes that transition hard to accidentally blur.

## Order states in code

`order_notifications.ts` uses a discriminated Zod union. A `checkout` event needs `totalCents`, `fulfillment` needs `trackingNumber`, `receipt` needs `totalCents`, and `update` needs `message`. The switch produces a concrete `{to, subject, html}` email, so TypeScript forces a decision when a new order state is added.

The HTTP service exposes two application-shaped routes:

- `POST /domains/onboard` validates and runs the SPF/DKIM/DMARC flow.
- `POST /orders/notify` validates an order event and returns its `message_id`.

## Check the business rule locally

Run:

```bash
npm test
npm run typecheck
```

The focused test feeds a fulfillment event for order `WEB-1042`. It expects a shipped subject, the tracking number in the HTML, escaped customer text, and no receipt wording. For an integration-style send, set `DEMO_EMAIL_TO` and run `npm run demo:order`.

## License

MIT

## Setting up for real use: Commerce Sending Domain Service

The code stays simple on purpose — here's what to set up before going live: The details below apply to Commerce Sending Domain Service.

**Account & key**

**Commerce Sending Domain Service:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**Commerce Sending Domain Service: Email deliverability (required for real sending)**
- **Commerce Sending Domain Service:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Commerce Sending Domain Service:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Commerce Sending Domain Service:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.
