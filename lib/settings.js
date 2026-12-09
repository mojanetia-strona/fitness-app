import { query, one } from "./db";
import { encrypt, decrypt } from "./crypto";

// Ustawienia klucz-wartość; sekrety szyfrowane kluczem z ~/.trening-keys.
export async function getSetting(k, secret = false) {
  const r = await one("SELECT v FROM settings WHERE k = ?", [k]);
  if (!r || r.v === null) return null;
  return secret ? decrypt(r.v) : r.v;
}
export async function setSetting(k, v, secret = false) {
  const val = v === null || v === undefined ? null : secret ? encrypt(String(v)) : String(v);
  await query("INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [k, val]);
}
export async function logError(zrodlo, tresc) {
  try {
    await query("INSERT INTO errors (zrodlo, tresc) VALUES (?, ?)", [String(zrodlo).slice(0, 60), String(tresc).slice(0, 5000)]);
    await query("DELETE FROM errors WHERE created_at < UTC_TIMESTAMP() - INTERVAL 60 DAY");
  } catch {}
}
