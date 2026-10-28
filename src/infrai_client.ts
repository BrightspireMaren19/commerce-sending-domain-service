const baseUrl = process.env.INFRAI_BASE_URL ?? "https://api.infrai.cc";

type InfraiEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string; hint?: string };
  metadata?: Record<string, unknown>;
};

export class InfraiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly detail?: InfraiEnvelope<unknown>["error"];

  constructor(
    code: string,
    status: number,
    detail?: InfraiEnvelope<unknown>["error"],
  ) {
    super(detail?.message ?? detail?.hint ?? code);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

function apiKey(): string {
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("INFRAI_API_KEY is required");
  return key;
}

async function request<T>(
  method: "POST" | "PUT",
  path: string,
  body: Record<string, unknown>,
  idempotencyKey: string,
): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey()}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
    });

    let envelope: InfraiEnvelope<T>;
    try {
      envelope = (await response.json()) as InfraiEnvelope<T>;
    } catch {
      throw new Error(`Infrai returned an unreadable response (${response.status})`);
    }

    if (!envelope.ok) {
      if (response.status === 429 && attempt < 3) {
        const retryAfterHeader = response.headers.get("Retry-After");
        const retryAfter = retryAfterHeader === null ? Number.NaN : Number(retryAfterHeader);
        const delayMs = Number.isFinite(retryAfter) && retryAfter >= 0
          ? retryAfter * 1_000
          : 250 * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw new InfraiError(
        envelope.error?.code ?? "INFRAI_REQUEST_REJECTED",
        response.status,
        envelope.error,
      );
    }

    if (response.status >= 500) {
      throw new Error(`Infrai transport response ${response.status}`);
    }
    return envelope.data as T;
  }
  throw new Error("Retry budget exhausted");
}

export const infrai = {
  dns: {
    domain: {
      add: (body: { domain: string }, key: string) =>
        request<{ zone_id: string }>("POST", "/v1/dns/domain/add", body, key),
      verify: (body: { domain: string }, key: string) =>
        request<Record<string, unknown>>("POST", "/v1/dns/domain/verify", body, key),
    },
    record: {
      upsert: (
        body: {
          zone_id: string;
          record_type: "TXT" | "CNAME";
          name: string;
          content: string;
          ttl?: number;
        },
        key: string,
      ) => request<Record<string, unknown>>("PUT", "/v1/dns/record/upsert", body, key),
    },
  },
  email: {
    domain: {
      verify: (body: { domain: string }, key: string) =>
        request<{ verification: { status: string } }>(
          "POST",
          "/v1/email/domain/verify",
          body,
          key,
        ),
    },
    send: (
      body: { to: string; subject: string; html: string; from?: string },
      key: string,
    ) => request<{ message_id: string }>("POST", "/v1/email/send", body, key),
  },
};
