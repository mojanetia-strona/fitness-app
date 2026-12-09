import { query, tx } from "./db";
import { setSetting, logError } from "./settings";
import { claudeCall } from "./claude";
import { dzisPl } from "./dane";

// Wyniki badań wgrywane w apce (09.12.2026, decyzja Łukasza zamiast folderu na Dysku i processLabFolder w Kod.gs):
// zdjęcie albo PDF → Claude (ten sam prompt i narzędzie co labExtract_) → tabele badania i badania_opis, oryginał w badania_pliki.
// Od pierwszego wgrania (`badania_serwer` = 1) synchronizacja z arkusza nie nadpisuje już badań (zArkusza).
const LAB_GROUPS = ["morfologia", "lipidogram", "glukoza", "watroba", "nerki", "tarczyca", "witamina_d", "zelazo", "mocz", "hormony", "hba1c", "crp", "inne"];
const TYPY = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/gif"];

const TOOL = {
  name: "zapisz_wyniki",
  description: "Zapisuje wszystkie wyniki z dokumentu badań laboratoryjnych.",
  input_schema: {
    type: "object",
    properties: {
      date: { type: "string", description: "Data pobrania materiału, YYYY-MM-DD" },
      lab: { type: "string", description: "Nazwa laboratorium, jeśli widoczna" },
      results: {
        type: "array",
        items: {
          type: "object",
          properties: {
            group: { type: "string", enum: LAB_GROUPS },
            code: { type: "string", description: "Krótki standardowy kod, np. WBC, HGB, PLT, CHOL, LDL, HDL, TG, GLU, ALT, AST, GGTP, KREA, EGFR, MOCZNIK, KWAS_MOCZ, TSH, FT4, WIT_D, FERR, FE, HBA1C, TESTO (całkowity), FTESTO (wolny), SHBG, CRP, CK; dla moczu prefiks MOCZ_, np. MOCZ_BIALKO" },
            name: { type: "string", description: "Polska nazwa parametru jak na wyniku" },
            value: { type: "string", description: "Wynik dokładnie jak na dokumencie, liczba z kropką albo tekst (np. ujemny)" },
            unit: { type: "string" },
            ref_low: { type: "number", description: "Dolna granica normy, jeśli podana" },
            ref_high: { type: "number", description: "Górna granica normy, jeśli podana" },
            abnormal: { type: "boolean", description: "Czy wynik jest poza normą" },
          },
          required: ["group", "code", "name", "value", "abnormal"],
        },
      },
      comment: { type: "string", description: "Komentarz po polsku, 3 do 6 zdań" },
    },
    required: ["date", "results", "comment"],
  },
};
const SYSTEM =
  "Odczytujesz polskie wyniki badań laboratoryjnych. Przepisz WSZYSTKIE parametry z dokumentu, z wartościami, jednostkami i normami dokładnie jak na wyniku. " +
  "Grupy: morfologia (pełna morfologia z rozmazem), lipidogram, glukoza, watroba (ALT, AST, GGTP, bilirubina, ALP), nerki (kreatynina, eGFR, mocznik, kwas moczowy, cystatyna), tarczyca (TSH, FT3, FT4), witamina_d, zelazo (ferrytyna, żelazo), mocz (badanie ogólne moczu), hba1c, hormony (testosteron, SHBG, estradiol, prolaktyna), crp, inne. " +
  "Osoba: mężczyzna trenujący siłowo kilka razy w tygodniu, faza budowania masy, dieta 3500-3800 kcal (catering 3500 + dodatki) i ok. 170 g białka dziennie. " +
  "Komentarz: krótko i rzeczowo, bez straszenia. Wymień wyniki poza normą i co mogą oznaczać w kontekście treningu i diety (np. ciężki trening 1 do 2 dni przed badaniem podnosi AST, ALT, CK i kreatyninę, dużo białka podnosi mocznik). " +
  "Porównaj z poprzednimi wynikami, jeśli są. Napisz, z czym warto iść do lekarza. Nie stawiaj diagnoz. " +
  "Zawsze odpowiadaj wyłącznie wywołaniem narzędzia zapisz_wyniki. Jeśli to nie są wyniki badań, zwróć pustą listę results i wyjaśnij w comment.";

async function odczytaj(dane, typ) {
  const last = {};
  for (const r of await query("SELECT data, kod, wynik, jedn FROM badania WHERE kod <> '' ORDER BY data")) last[r.kod] = `${r.data}: ${r.wynik} ${r.jedn}`;
  const prev = Object.keys(last).slice(0, 80).map((k) => k + " " + last[k]).join("\n");
  const src = { type: "base64", media_type: typ, data: dane };
  const content = [typ === "application/pdf" ? { type: "document", source: src } : { type: "image", source: src }, { type: "text", text: "Odczytaj te wyniki." + (prev ? "\n\nPoprzednie wyniki (kod, data, wynik):\n" + prev : "") }];
  const j = await claudeCall({ max_tokens: 8000, system: SYSTEM, tools: [TOOL], tool_choice: { type: "auto" }, messages: [{ role: "user", content }] }, 240000);
  let tu = (j.content || []).find((c) => c.type === "tool_use");
  if (!tu) {
    const txt = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    const m = txt.match(/\{[\s\S]*\}/);
    try {
      if (m) tu = { input: JSON.parse(m[0]) };
    } catch {}
  }
  const inp = tu?.input;
  if (!inp?.results?.length) throw new Error(inp?.comment || "nie znalazłem wyników badań w pliku");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(inp.date || "") ? inp.date : dzisPl();
  return { date, lab: String(inp.lab || ""), comment: String(inp.comment || ""), results: inp.results };
}

async function zapisz(r, plik, typ, dane) {
  const num = (v) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Number(v));
  await tx(async (q) => {
    const codes = [...new Set(r.results.map((x) => String(x.code || "").toUpperCase()))];
    if (codes.length) await q("DELETE FROM badania WHERE data = ? AND kod IN (?)", [r.date, codes]);
    await q("INSERT INTO badania (data, grupa, kod, nazwa, wynik, jedn, lo, hi, poza, plik) VALUES ?", [
      r.results.map((x) => {
        const v = String(x.value ?? "").replace(",", ".");
        return [r.date, LAB_GROUPS.includes(x.group) ? x.group : "inne", String(x.code || "").toUpperCase().slice(0, 40), String(x.name || "").slice(0, 200), (isNaN(Number(v)) ? String(x.value ?? "") : v).slice(0, 60), String(x.unit || "").slice(0, 40), num(x.ref_low), num(x.ref_high), x.abnormal ? 1 : 0, plik.slice(0, 250)];
      }),
    ]);
    await q("INSERT INTO badania_opis (data, plik, lab, tekst) VALUES (?, ?, ?, ?)", [r.date, plik.slice(0, 250), r.lab.slice(0, 150), r.comment]);
    await q("INSERT INTO badania_pliki (nazwa, typ, data, dane) VALUES (?, ?, ?, ?)", [plik.slice(0, 250), typ, r.date, Buffer.from(dane, "base64")]);
  });
}

// POST {action: "labsUpload", pliki: [{nazwa, typ, dane (base64)}]} → odpowiedź jak dawny labsScan: {ok, done:[{file, date, n}], bad:[tekst]}
export async function wgrajBadania(pliki) {
  const done = [], bad = [];
  for (const p of (Array.isArray(pliki) ? pliki : []).slice(0, 5)) {
    const nazwa = String(p?.nazwa || "plik").slice(0, 200), typ = String(p?.typ || "");
    const dane = String(p?.dane || "");
    if (!TYPY.includes(typ)) { bad.push(`${nazwa}: nieobsługiwany format (PDF albo zdjęcie)`); continue; }
    const bajty = Math.floor((dane.length * 3) / 4);
    if (!dane || bajty > (typ === "application/pdf" ? 20 : 5) * 1024 * 1024) { bad.push(`${nazwa}: plik za duży`); continue; }
    try {
      const r = await odczytaj(dane, typ);
      await zapisz(r, nazwa, typ, dane);
      await setSetting("badania_serwer", "1");
      done.push({ file: nazwa, date: r.date, n: r.results.length });
    } catch (e) {
      await logError("badania", `${nazwa}: ${e.message}`);
      bad.push(`${nazwa}: ${e.message}`);
    }
  }
  return { ok: true, done, bad };
}
