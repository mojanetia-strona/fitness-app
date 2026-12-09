import { checkMost } from "@/lib/most";
import { query, tx } from "@/lib/db";
import { upsertDaily } from "@/lib/dane";
import { logError } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Serwer domu (dom.ldesk.pl, most ldesk) wpisuje tu to, co dawniej szło przez arkusz:
// waga z wagi (pierwsze ważenie dnia), sen i kroki (telefon na ładowarce, Skrót „daily”), wejścia na siłownię, pobudki w nocy.
const okData = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
const usuniete = async (q, rodzaj, klucz) => (await q("SELECT 1 FROM usuniete WHERE rodzaj = ? AND klucz = ?", [rodzaj, klucz])).length > 0;

export async function POST(req) {
  if (!checkMost(req)) return Response.json({ blad: "Brak dostępu" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  try {
    await tx(async (q) => {
      if (b.typ === "waga") {
        if (!okData(b.data) || !(b.kg >= 30 && b.kg <= 250)) throw new Error("zła waga");
        if (!(await usuniete(q, "weight", b.data))) await q("INSERT IGNORE INTO waga (data, kg) VALUES (?, ?)", [b.data, b.kg]);
      } else if (b.typ === "dzienne") {
        if (!okData(b.data)) throw new Error("zła data");
        await upsertDaily(q, b.data, { steps: b.kroki, sleep: b.sen, bed: b.bed, wake: b.wake }, b.src || "auto");
        if (b.kg >= 30 && b.kg <= 250 && !(await usuniete(q, "weight", b.data))) await q("REPLACE INTO waga (data, kg) VALUES (?, ?)", [b.data, b.kg]);
      } else if (b.typ === "noc") {
        // pobudki w nocy (tryb noc → poranek), liczy serwer domu z drzwi sypialni i ruchu w łazience
        const n = Number(b.wybudzenia);
        if (!okData(b.data) || !(n >= 0 && n <= 30)) throw new Error("złe pobudki");
        await q(`INSERT INTO codziennie (data, wybudzenia, wybudzenia_opis) VALUES (?, ?, ?)
          ON DUPLICATE KEY UPDATE wybudzenia = VALUES(wybudzenia), wybudzenia_opis = VALUES(wybudzenia_opis)`, [b.data, Math.round(n), String(b.opis || "").slice(0, 200)]);
      } else if (b.typ === "silownia") {
        const t = Number(b.t);
        if (!t) throw new Error("zły czas");
        if (b.usun) await q("DELETE FROM silownia WHERE t_ms = ?", [t]);
        else await q("INSERT IGNORE INTO silownia (t_ms, zdarzenie, nazwa) VALUES (?,?,?)", [t, b.e === "in" ? "in" : "out", String(b.g || "").slice(0, 60)]);
      } else throw new Error("nieznany typ");
    });
    return Response.json({ ok: true });
  } catch (e) {
    await logError("dom " + b.typ, e.message);
    return Response.json({ ok: false, blad: e.message }, { status: 400 });
  }
}
