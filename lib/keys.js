import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

// Klucze szyfrowania trzymamy w pliku poza bazą i poza katalogiem aplikacji
// (przetrwa wdrożenia). Tworzone automatycznie przy pierwszym uruchomieniu.
const DIR = process.env.TRENING_KEYS_DIR || path.join(os.homedir(), ".trening-keys");
const FILE = path.join(DIR, "keys.json");

let cached = null;

export function keys() {
  if (cached) return cached;
  if (process.env.TRENING_KEYS_JSON) {
    cached = JSON.parse(process.env.TRENING_KEYS_JSON);
    return cached;
  }
  if (fs.existsSync(FILE)) {
    cached = JSON.parse(fs.readFileSync(FILE, "utf8"));
    return cached;
  }
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const k = {
    enc: crypto.randomBytes(32).toString("base64"),
    hmac: crypto.randomBytes(32).toString("base64"),
    created: new Date().toISOString(),
  };
  // wx: nie nadpisuj, jeśli inny proces właśnie utworzył plik
  try {
    fs.writeFileSync(FILE, JSON.stringify(k), { mode: 0o600, flag: "wx" });
    cached = k;
  } catch {
    cached = JSON.parse(fs.readFileSync(FILE, "utf8"));
  }
  return cached;
}
