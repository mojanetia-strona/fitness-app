import crypto from "node:crypto";
import { getSetting, setSetting } from "./settings";

// Klucz łącznika Claude (/api/mcp): tworzy się sam, szyfrowany w settings (mcp_key). Adres z kluczem kopiuje Łukasz w Ustawieniach apki.
export async function mcpKlucz() {
  let k = await getSetting("mcp_key", true);
  if (!k) {
    k = crypto.randomBytes(24).toString("base64url");
    await setSetting("mcp_key", k, true);
  }
  return k;
}
export const mcpAdres = async () => `https://trening.ldesk.pl/api/mcp?klucz=${await mcpKlucz()}`;

export async function sprawdzKlucz(req) {
  const k = await getSetting("mcp_key", true);
  if (!k || k.length < 20) return false;
  const u = new URL(req.url);
  const podany = req.headers.get("x-api-key") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") || u.searchParams.get("klucz") || "";
  const a = Buffer.from(podany), b = Buffer.from(k);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
