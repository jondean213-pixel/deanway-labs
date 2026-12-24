// Optional email backup for key delivery. DISABLED unless env vars are set.
// The success page is the primary delivery; this only sends a copy by email
// so a buyer who closes the page still has their key. Never log the key.
//
// Two free routes, first configured wins:
//  1. Resend HTTP API (free tier): LICENSE_EMAIL_API_KEY + LICENSE_EMAIL_FROM
//     e.g. LICENSE_EMAIL_FROM="DeanWay Labs <jon@deanwaylabs.com>"
//     Requires a Resend account + deanwaylabs.com domain verified in Resend
//     (DKIM/SPF DNS records). No npm dependency; plain fetch.
//  2. Zoho Mail SMTP (jon@deanwaylabs.com already exists):
//     ZOHO_SMTP_USER + ZOHO_SMTP_PASS (Zoho app password if 2FA is on),
//     optional LICENSE_EMAIL_FROM. Raw SMTP-over-TLS via node:tls, no deps.
//     UNTESTED against live Zoho from Netlify (no credentials on the bench);
//     verify with one real purchase/test before relying on it.
// Netlify itself has no transactional-email product, so there is no
// Netlify-native route. Stripe receipt emails cannot carry a custom key.
import { connect as tlsConnect } from "node:tls";

export function emailConfigured(env = process.env) {
  return Boolean(
    (env.LICENSE_EMAIL_API_KEY && env.LICENSE_EMAIL_FROM) ||
    (env.ZOHO_SMTP_USER && env.ZOHO_SMTP_PASS),
  );
}

export function buildKeyEmail({ planName, key, downloadUrl }) {
  const lines = [
    "Thank you for buying from DeanWay Labs.",
    "",
    `Your ${planName} license key:`,
    "",
    key,
    "",
    "Save this key somewhere safe. Paste it into the product under License.",
  ];
  if (downloadUrl) lines.push("", "Your download:", downloadUrl);
  // downloadUrl === null: one-time product whose download Jon still emails.
  // downloadUrl === false/undefined: subscription key, no download line.
  else if (downloadUrl === null) lines.push("", "Jon emails your download instructions within 24 hours.");
  lines.push("", "Questions? Reply to this email or write jon@deanwaylabs.com.", "", "— DeanWay Labs");
  return { subject: `Your DeanWay Labs license key — ${planName}`, text: lines.join("\n") };
}

export function buildOnboardingEmail({ planName }) {
  return {
    subject: `Welcome to DeanWay Labs — ${planName}`,
    text: [
      "Thank you for starting with DeanWay Labs.",
      "",
      `Jon emails your onboarding and portal details for ${planName} within 24 hours.`,
      "",
      "Questions? Reply to this email or write jon@deanwaylabs.com.",
      "",
      "— DeanWay Labs",
    ].join("\n"),
  };
}

async function sendViaResend({ to, subject, text }, env, fetchImpl) {
  const r = await fetchImpl(env.LICENSE_EMAIL_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.LICENSE_EMAIL_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: env.LICENSE_EMAIL_FROM, to: [to], subject, text }),
  });
  if (!r.ok) throw new Error(`email api failed: ${r.status}`);
}

// Minimal SMTP client for Zoho (implicit TLS, port 465, AUTH LOGIN).
// Message is plain text; subject is ASCII-folded to avoid header encoding.
function sendViaZohoSmtp({ to, subject, text }, env) {
  const user = env.ZOHO_SMTP_USER;
  const from = env.LICENSE_EMAIL_FROM || user;
  const fromAddr = (from.match(/<([^>]+)>/) || [null, from])[1].trim();
  const host = env.ZOHO_SMTP_HOST || "smtp.zoho.com";
  const port = Number(env.ZOHO_SMTP_PORT || 465);
  const body = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject.replace(/[^\x20-\x7e]/g, "-")}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="utf-8"',
    "",
    text.replace(/\r?\n/g, "\r\n").replace(/^\./gm, ".."),
    ".",
  ].join("\r\n");

  return new Promise((resolve, reject) => {
    const socket = tlsConnect({ host, port, servername: host }, () => {});
    socket.setTimeout(15000, () => { socket.destroy(); reject(new Error("smtp timeout")); });
    let buf = "";
    const steps = [
      { expect: /^220/, send: `EHLO deanwaylabs.com\r\n` },
      { expect: /^250[ -]/, send: `AUTH LOGIN\r\n`, multiline: true },
      { expect: /^334/, send: `${Buffer.from(user).toString("base64")}\r\n` },
      { expect: /^334/, send: `${Buffer.from(env.ZOHO_SMTP_PASS).toString("base64")}\r\n` },
      { expect: /^235/, send: `MAIL FROM:<${fromAddr}>\r\n` },
      { expect: /^250/, send: `RCPT TO:<${to}>\r\n` },
      { expect: /^250/, send: `DATA\r\n` },
      { expect: /^354/, send: `${body}\r\n` },
      { expect: /^250/, send: `QUIT\r\n` },
      { expect: /^221/, send: null },
    ];
    let i = 0;
    socket.on("data", (chunk) => {
      buf += chunk.toString();
      // Wait for a complete reply: last line "NNN " (space, not hyphen).
      if (!/^\d{3} /m.test(buf.split("\r\n").slice(-2).join("\r\n")) && !buf.endsWith("\r\n")) return;
      const lines = buf.trim().split("\r\n");
      const last = lines[lines.length - 1];
      if (!/^\d{3} /.test(last)) return; // multiline reply still arriving
      buf = "";
      const step = steps[i];
      if (!step) return;
      if (!step.expect.test(last)) {
        socket.destroy();
        reject(new Error(`smtp unexpected reply at step ${i}: ${last.slice(0, 80)}`));
        return;
      }
      i += 1;
      if (step.send) socket.write(step.send);
      else { socket.end(); resolve(); }
    });
    socket.on("error", reject);
  });
}

// Returns {status:"disabled"|"sent"|"no_recipient"}. Throws on send failure
// so the caller can decide (webhook: log without the key, still return 200 —
// the key is already issued and claimable on the success page).
export async function sendBackupEmail({ to, subject, text }, env = process.env, fetchImpl = fetch) {
  if (!emailConfigured(env)) return { status: "disabled" };
  if (!to || !String(to).includes("@")) return { status: "no_recipient" };
  if (env.LICENSE_EMAIL_API_KEY && env.LICENSE_EMAIL_FROM) {
    await sendViaResend({ to, subject, text }, env, fetchImpl);
  } else {
    await sendViaZohoSmtp({ to, subject, text }, env);
  }
  return { status: "sent" };
}
