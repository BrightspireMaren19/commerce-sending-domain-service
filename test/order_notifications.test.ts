import assert from "node:assert/strict";
import test from "node:test";
import { buildOrderEmail, orderEventSchema } from "../src/order_notifications.js";

test("the fulfillment decision produces a tracking email and escapes customer data", () => {
  const event = orderEventSchema.parse({
    kind: "fulfillment",
    orderId: "WEB-1042",
    customerEmail: "buyer@example.com",
    customerName: "Ada <Admin>",
    trackingNumber: "SHIP-8821",
  });

  const email = buildOrderEmail(event);
  assert.equal(email.subject, "Order WEB-1042 has shipped");
  assert.match(email.html, /Tracking: <strong>SHIP-8821<\/strong>/);
  assert.match(email.html, /Ada &lt;Admin&gt;/);
  assert.doesNotMatch(email.html, /receipt total/);
});
