import { infrai } from "../src/infrai_client.js";
import { buildOrderEmail, orderEventSchema } from "../src/order_notifications.js";

const customerEmail = process.env.DEMO_EMAIL_TO;
if (!customerEmail) throw new Error("DEMO_EMAIL_TO is required");

const event = orderEventSchema.parse({
  kind: "fulfillment",
  orderId: "WEB-1042",
  customerEmail,
  customerName: "Ada",
  trackingNumber: "SHIP-8821",
});
const email = buildOrderEmail(event);
const domain = process.env.SENDING_DOMAIN;
const result = await infrai.email.send(
  domain ? { ...email, from: `orders@${domain}` } : email,
  `order:${event.orderId}:${event.kind}`,
);
console.log(`Sent ${event.kind} update as message ${result.message_id}`);
