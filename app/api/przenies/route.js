import { json, options } from "@/lib/cors";
import { gsConfig, gsGet, importuj } from "@/lib/arkusz";
import { setSetting, logError } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Przenosiny ze starej apki (GitHub Pages): apka podaje adres i token swojego Apps Script oraz swój stan z telefonu.
// Token sprawdzamy w Apps Script (kto go nie ma, nic tu nie zrobi). Ten sam token zostaje tokenem nowego serwera.
const GS_URL = process.env.PRZENIES_URL_RE ? new RegExp(process.env.PRZENIES_URL_RE) : /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}\/exec$/;

export const OPTIONS = options;

export async function POST(req) {
  let b;
  try {
    b = JSON.parse(await req.text());
  } catch {
    return json({ ok: false, error: "Złe dane" });
  }
  const url = String(b.url || "").trim(), token = String(b.token || "").trim();
  if (!GS_URL.test(url) || !token) return json({ ok: false, error: "Zły adres arkusza albo brak tokenu" });
  const teraz = await gsConfig();
  if (teraz && (teraz.token !== token || teraz.url !== url)) return json({ ok: false, error: "Serwer jest już połączony z innym arkuszem" });
  const cfg = { url, token };
  try {
    const p = await gsGet({ action: "ping" }, 30000, cfg);
    if (!p.ok) return json({ ok: false, error: "Arkusz: " + (p.error || "odmowa") });
    await setSetting("gs_url", url);
    await setSetting("gs_token", token, true);
    if (b.snapshot && typeof b.snapshot === "object") {
      const snap = { ...b.snapshot, settings: { ...(b.snapshot.settings || {}), url: "", token: "" }, queue: [] };
      await setSetting("snapshot", JSON.stringify(snap));
    }
    const stat = await importuj(cfg);
    return json({ ok: true, stat });
  } catch (e) {
    await logError("przenosiny", e.message);
    return json({ ok: false, error: e.message });
  }
}
