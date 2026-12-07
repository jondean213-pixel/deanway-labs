// DeanWay Labs — public ticket status lookup.
// Proxies the Command Center Apps Script doGet (action=status) server-side
// so the page stays same-origin. No new secret: the Apps Script URL is
// already public, and the lookup only returns a status + subject when the
// ticket number AND the email on the intake row match — otherwise
// { found: false }. It never returns an email, phone, or message.
// Mirror of the chat.js handler shape and error handling: a failed
// upstream call returns a JSON error the page can show, never a crash.

const COMMAND_CENTER_URL = "https://script.google.com/macros/s/AKfycbw_qVZWlqwZgmK0D1LeK-D8RJUQGmvRGDVgkzg2MDxKN5yT768-TuXmc0x6Fpc0Q_mu/exec";

export const handler = async (event) => {
  if (event.httpMethod !== "GET") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const params = event.queryStringParameters || {};
  const ticket = String(params.ticket || "").trim();
  const email = String(params.email || "").trim();
  if (!ticket || !email) {
    return { statusCode: 400, body: JSON.stringify({ error: "A ticket number and an email are both needed." }) };
  }

  const url =
    COMMAND_CENTER_URL +
    "?action=status&ticket=" + encodeURIComponent(ticket) +
    "&email=" + encodeURIComponent(email);

  let upstream;
  try {
    upstream = await fetch(url);
  } catch (e) {
    return { statusCode: 502, body: JSON.stringify({ error: "Couldn't reach the ticket lookup just now — try again in a bit." }) };
  }

  if (!upstream.ok) {
    return { statusCode: 502, body: JSON.stringify({ error: "The ticket lookup didn't answer — try again in a bit." }) };
  }

  const data = await upstream.json().catch(() => null);
  if (!data || typeof data !== "object") {
    return { statusCode: 502, body: JSON.stringify({ error: "The ticket lookup gave an unreadable answer — try again in a bit." }) };
  }

  return { statusCode: 200, body: JSON.stringify(data) };
};
