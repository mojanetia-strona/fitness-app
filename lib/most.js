import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

// Most CRM ↔ Notatki ↔ Trening: aplikacje działają na tym samym koncie serwera i czytają wspólny klucz
// z pliku ~/.ldesk-keys/most.key (tworzy go ta, która wystartuje pierwsza). Klucz nie jest w repo ani w bazie.
// Ten sam plik jest w repo crm (lib/most.js): zmieniać w obu.
export const CRM_URL = process.env.CRM_URL || "https://crm.ldesk.pl";
export const NOTE_URL = process.env.NOTE_URL || "https://note.ldesk.pl";

let cached = null;
export function mostKey() {
  if (cached) return cached;
  // katalog konta z systemu, nie ze zmiennej HOME (na hostingu każda strona może mieć inną)
  const dir = process.env.LDESK_KEYS_DIR || path.join(os.userInfo().homedir, ".ldesk-keys");
  const file = path.join(dir, "most.key");
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    // zapis do pliku tymczasowego i link: drugi proces nigdy nie przeczyta pustego pliku
    const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
    fs.writeFileSync(tmp, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
    try {
      fs.linkSync(tmp, file);
    } catch {}
    fs.unlinkSync(tmp);
  }
  const k = fs.readFileSync(file, "utf8").trim();
  if (k.length < 64) throw new Error("Zły klucz mostu ldesk");
  cached = k;
  // odcisk do porównania w logach obu aplikacji (z niego nie da się odtworzyć klucza)
  console.log(`[most] klucz z ${file}, odcisk ${crypto.createHash("sha256").update(`odcisk:${k}`).digest("hex").slice(0, 8)}, HOME ${os.homedir()}`);
  return k;
}

const hmac = (cel, s) => crypto.createHmac("sha256", mostKey()).update(`${cel}:${s}`).digest("hex");
const same = (a, b) => {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Zapytania serwer → serwer: nagłówek = skrót klucza dla danego celu (sam klucz nie wychodzi z serwera)
export const mostHeader = () => ({ "X-Ldesk-Most": hmac("api", "v1") });
export function checkMost(req) {
  try {
    return same(req.headers.get("x-ldesk-most"), hmac("api", "v1"));
  } catch {
    return false;
  }
}

// Podpisany, krótko ważny bilet (logowanie kontem CRM)
export function signTicket(data) {
  const p = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${p}.${hmac("bilet", p)}`;
}
export function readTicket(t) {
  const [p, s] = String(t || "").split(".");
  if (!p || !s || !same(s, hmac("bilet", p))) return null;
  try {
    const d = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    return d.exp > Date.now() ? d : null;
  } catch {
    return null;
  }
}
