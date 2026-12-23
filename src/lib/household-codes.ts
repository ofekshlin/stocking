// Household join codes and invitation tokens.

// Crockford-like alphabet without ambiguous characters (0/O, 1/I/L).
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function randomChars(length: number, alphabet = ALPHABET): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/** e.g. "HOME-7KQ2" */
export function generateJoinCode(): string {
  return "HOME-" + randomChars(4);
}

/** Normalizes user input: trims, uppercases, adds the HOME- prefix if missing. */
export function normalizeJoinCode(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  return cleaned.startsWith("HOME-") ? cleaned : "HOME-" + cleaned.replace(/^HOME/, "");
}

export function isValidJoinCode(code: string): boolean {
  return /^HOME-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/.test(code);
}

/** URL-safe invitation token. */
export function generateInviteToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
