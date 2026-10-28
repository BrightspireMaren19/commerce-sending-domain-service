import { createServer } from "node:http";
import { ZodError } from "zod";
import { InfraiError, infrai } from "./infrai_client.js";
import { buildOrderEmail, orderEventSchema } from "./order_notifications.js";
import { onboardSendingDomain } from "./sending_domain.js";

async function readJson(request: AsyncIterable<Uint8Array>): Promise<unknown> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (request, response) => {
  response.setHeader("Content-Type", "application/json");
  try {
    if (request.method === "POST" && request.url === "/domains/onboard") {
      const result = await onboardSendingDomain(await readJson(request));
      response.writeHead(201).end(JSON.stringify(result));
      return;
    }

    if (request.method === "POST" && request.url === "/orders/notify") {
      const event = orderEventSchema.parse(await readJson(request));
      const email = buildOrderEmail(event);
      const domain = process.env.SENDING_DOMAIN;
      const result = await infrai.email.send(
        domain ? { ...email, from: `orders@${domain}` } : email,
        `order:${event.orderId}:${event.kind}`,
      );
      response.writeHead(202).end(JSON.stringify({ orderId: event.orderId, message_id: result.message_id }));
      return;
    }

    response.writeHead(404).end(JSON.stringify({ error: "Route not found" }));
  } catch (error) {
    if (error instanceof ZodError) {
      response.writeHead(400).end(JSON.stringify({ error: "Invalid request", issues: error.issues }));
      return;
    }
    if (error instanceof InfraiError) {
      const status = error.status >= 400 && error.status < 500 ? error.status : 502;
      response.writeHead(status).end(JSON.stringify({ error: error.code, message: error.message }));
      return;
    }
    response.writeHead(500).end(JSON.stringify({ error: "Request failed" }));
  }
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`Order service listening on http://localhost:${port}`));
