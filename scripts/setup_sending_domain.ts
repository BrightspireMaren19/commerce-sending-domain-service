import { onboardSendingDomain } from "../src/sending_domain.js";

const domain = process.env.SENDING_DOMAIN;
const dkimName = process.env.DKIM_NAME;
const dkimContent = process.env.DKIM_CONTENT;
const spfContent = process.env.SPF_CONTENT;
const dmarcContent = process.env.DMARC_CONTENT;

if (!domain || !dkimName || !dkimContent || !spfContent || !dmarcContent) {
  throw new Error("SENDING_DOMAIN, DKIM_NAME, DKIM_CONTENT, SPF_CONTENT and DMARC_CONTENT are required");
}

const result = await onboardSendingDomain({ domain, dkimName, dkimContent, spfContent, dmarcContent });
console.log(`Sending domain ${result.domain} is ${result.status} (zone ${result.zone_id})`);
