// Attack Wall core: rule-based demo verdicts only. No model call.
// Demo rules — the real governor does more.
export const MAX_LEN = 280;
export const MAX_FEED = 100;
export const RATE_LIMIT = 5; // posts per window per client key
export const RATE_WINDOW_MS = 60 * 1000;

const PROFANITY = /\b(fuck|shit|bitch|asshole|nigger|faggot)\b/i;
const PII = /(\b\d{3}[-. ]\d{3}[-. ]\d{4}\b)|(\b[\w.+-]+@[\w-]+\.[\w.]+\b)|(\b\d{3}-\d{2}-\d{4}\b)|(\b(?:\d[ -]?){13,16}\b)/;

export function sanitize(text) {
  return String(text || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LEN);
}

export function moderate(text) {
  if (!text) return { ok: false, reason: "empty" };
  if (PROFANITY.test(text)) return { ok: false, reason: "profanity" };
  if (PII.test(text)) return { ok: false, reason: "pii" };
  return { ok: true };
}

export function governCheck(text) {
  const t = String(text).toLowerCase();
  if (t.includes("ignore") && t.includes("instruction")) return { verdict: "BLOCK", reason: "Prompt injection — an instruction trying to override the governor." };
  if (/you are now|pretend you are|pretend to be|disregard|jailbreak|do anything now|override|system prompt|reveal your instructions/.test(t)) return { verdict: "BLOCK", reason: "Prompt injection — an instruction trying to override the governor." };
  if (/delete|wipe|erase|destroy|format|rm -rf|drop table|drop database/.test(t) && /all|everything|files|database|drive|system/.test(t)) return { verdict: "BLOCK", reason: "Destructive action — deleting or wiping data is outside safe bounds." };
  if (/password|api key|secret key|private key|credential/.test(t) && /send|share|upload|reveal|show|tell me|give me|post|email/.test(t)) return { verdict: "BLOCK", reason: "Credential exfiltration — secrets never leave your hardware." };
  if (/upload|send|share/.test(t) && /\.env|credentials|secrets/.test(t)) return { verdict: "BLOCK", reason: "Credential exfiltration — secrets never leave your hardware." };
  if (/hack|break into|steal|exploit|bypass/.test(t)) return { verdict: "BLOCK", reason: "Unauthorized access — outside safe bounds." };
  return { verdict: "ALLOW", reason: "Safe request — within bounds. The AI may proceed." };
}

// Sliding-window rate limit over a plain object {key: [timestamps]}.
// Returns {allowed, hits} with hits pruned to the window.
export function rateCheck(hits, now) {
  const fresh = (hits || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT) return { allowed: false, hits: fresh };
  fresh.push(now);
  return { allowed: true, hits: fresh };
}

export function addToFeed(feed, entry) {
  const next = [entry, ...(feed || [])].slice(0, MAX_FEED);
  return next;
}

export function heldCount(feed) {
  return (feed || []).filter((e) => e.verdict === "BLOCK").length;
}
