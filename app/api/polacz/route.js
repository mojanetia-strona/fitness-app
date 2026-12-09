import { gsConfig } from "@/lib/arkusz";
import { getSetting, setSetting, logError } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Kod połączenia na prywatny mail Łukasza (stały adres, więc obcy nic nie dostaną): nowa ikona na iPhonie ma pustą pamięć.
// Mail przez Make 8159623 (NOTIFY_WEBHOOK w zmiennych serwera). Najwyżej raz na 2 minuty.
const DO = "glowadzkilukasz@gmail.com";

export async function POST() {
  try {
    const cfg = await gsConfig();
    if (!cfg) return Response.json({ ok: false, error: "Serwer nie jest jeszcze połączony z danymi" });
    const ost = Number(await getSetting("polacz_ts")) || 0;
    if (Date.now() - ost < 120000) return Response.json({ ok: false, error: "Kod już poszedł, sprawdź pocztę (kolejny za 2 minuty)" });
    const url = process.env.NOTIFY_WEBHOOK;
    if (!url) throw new Error("brak NOTIFY_WEBHOOK");
    await setSetting("polacz_ts", Date.now());
    const kod = "ZD:" + Buffer.from(JSON.stringify({ url: "https://trening.ldesk.pl/api/gs", token: cfg.token })).toString("base64");
    const tresc = `Kod połączenia Żelaznego Dziennika:\n\n${kod}\n\nSkopiuj cały kod (razem z ZD:) i wklej w apce: Ustawienia → Kod połączenia → Zapisz i sprawdź.\nJeśli to nie Ty prosiłeś o kod, zignoruj tę wiadomość.`;
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: DO, temat: "PRYWATNE - Żelazny Dziennik: kod połączenia", tresc }), signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`mail: HTTP ${r.status}`);
    return Response.json({ ok: true });
  } catch (e) {
    await logError("polacz", e.message);
    return Response.json({ ok: false, error: "Nie udało się wysłać maila" });
  }
}
