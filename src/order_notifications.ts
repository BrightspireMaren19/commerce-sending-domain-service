import { z } from "zod";

const money = z.number().int().nonnegative();
const common = {
  orderId: z.string().min(1),
  customerEmail: z.string().email(),
  customerName: z.string().min(1),
};

export const orderEventSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("checkout"), ...common, totalCents: money }),
  z.object({ kind: z.literal("fulfillment"), ...common, trackingNumber: z.string().min(1) }),
  z.object({ kind: z.literal("receipt"), ...common, totalCents: money }),
  z.object({ kind: z.literal("update"), ...common, message: z.string().min(1) }),
]);

export type OrderEvent = z.infer<typeof orderEventSchema>;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  })[character] as string);
}

export function buildOrderEmail(event: OrderEvent) {
  const name = escapeHtml(event.customerName);
  const order = escapeHtml(event.orderId);
  const greeting = `<p>Hi ${name},</p>`;

  switch (event.kind) {
    case "checkout":
      return {
        to: event.customerEmail,
        subject: `Order ${event.orderId} is confirmed`,
        html: `${greeting}<p>We received order <strong>${order}</strong> for $${(event.totalCents / 100).toFixed(2)}.</p>`,
      };
    case "fulfillment":
      return {
        to: event.customerEmail,
        subject: `Order ${event.orderId} has shipped`,
        html: `${greeting}<p>Your order is moving. Tracking: <strong>${escapeHtml(event.trackingNumber)}</strong>.</p>`,
      };
    case "receipt":
      return {
        to: event.customerEmail,
        subject: `Receipt for order ${event.orderId}`,
        html: `${greeting}<p>Your receipt total is <strong>$${(event.totalCents / 100).toFixed(2)}</strong>.</p>`,
      };
    case "update":
      return {
        to: event.customerEmail,
        subject: `Update for order ${event.orderId}`,
        html: `${greeting}<p>${escapeHtml(event.message)}</p>`,
      };
  }
}
