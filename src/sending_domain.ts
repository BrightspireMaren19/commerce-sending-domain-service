import { z } from "zod";
import { infrai } from "./infrai_client.js";

export const sendingDomainSchema = z.object({
  domain: z.string().min(3),
  dkimName: z.string().min(1),
  dkimContent: z.string().min(1),
  spfContent: z.string().startsWith("v=spf1"),
  dmarcContent: z.string().startsWith("v=DMARC1"),
});

export type SendingDomainInput = z.infer<typeof sendingDomainSchema>;

export async function onboardSendingDomain(raw: unknown) {
  const input = sendingDomainSchema.parse(raw);
  const operation = `sending-domain:${input.domain}`;
  const { zone_id } = await infrai.dns.domain.add(
    { domain: input.domain },
    `${operation}:zone`,
  );

  const records = [
    { record_type: "TXT" as const, name: "@", content: input.spfContent },
    { record_type: "CNAME" as const, name: input.dkimName, content: input.dkimContent },
    { record_type: "TXT" as const, name: "_dmarc", content: input.dmarcContent },
  ];

  await Promise.all(
    records.map((record) =>
      infrai.dns.record.upsert(
        { zone_id, ...record, ttl: 300 },
        `${operation}:${record.name}`,
      ),
    ),
  );
  await infrai.dns.domain.verify({ domain: input.domain }, `${operation}:dns-check`);
  const result = await infrai.email.domain.verify(
    { domain: input.domain },
    `${operation}:email-check`,
  );

  return { domain: input.domain, zone_id, status: result.verification.status };
}
