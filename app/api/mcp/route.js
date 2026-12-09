import { pool, query } from "@/lib/db";
import { dzisPl } from "@/lib/dane";
import { sprawdzKlucz } from "@/lib/lacznik";
import { statystyki, zapiszKomentarz, wyslijRaport, raportStan, poniedzialek } from "@/lib/raport";
import { setSetting, logError } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Łącznik Claude „Żelazny Dziennik” (MCP przez HTTP, 09.12.2026): odczyt bazy apki i zapis komentarza trenera do raportu niedzielnego.
// Adres z kluczem: apka → Ustawienia → Raport niedzielny → „Kopiuj adres łącznika” (ustawienie mcp_key). Wzór: crm /api/mcp/dane.

const ZASADY = `Baza Żelaznego Dziennika Łukasza (trening.ldesk.pl, MySQL). Daty dzienne RRRR-MM-DD w czasie polskim, czasy *_ms w milisekundach UTC.
Tabele: waga (data, kg: ważenie rano), treningi (id, data, dzien: Push A/Pull A/Push B/Pull B/Nogi, start_ms, end_ms; czas treningu = (end_ms-start_ms)/60000 min; wejscie_ms/wyjscie_ms z bramki siłowni), serie (trening_id, data, dzien, cw: nazwa ćwiczenia, nr serii, kg, powt, ex_id, partia: Klatka/Plecy/Barki/Biceps/Triceps/Nogi; e1RM = kg*(1+powt/30), objętość = kg*powt),
pomiary (data, arm, forearm, chest, waist, thigh, calf w cm, bf %), catering (data, posilek, nazwa, kcal, p, c, f, zjedzone 1/0: odznaczone = nie zjedzone, dieta), jedzenie (posiłki poza cateringiem: data, nazwa, ilosc, kcal, p, c, f, zrodlo),
codziennie (data, kroki, sen h, sen_zrodlo, ocena snu 1-5, polozyl, wstal, wybudzenia: pobudki w nocy z domu, wybudzenia_opis: godziny), cardio (data, rodzaj, km, min), badania (data, grupa, kod, nazwa, wynik, jedn, lo, hi, poza), badania_opis, silownia (t_ms, zdarzenie in/out, nazwa), raporty (tydzien: poniedziałek, wpis, komentarz, zalecenia, wyslano).
Dieta dnia (dawna zakładka Dieta): zjedzone kcal = SUM(catering.kcal WHERE zjedzone=1) + SUM(jedzenie.kcal) tego dnia, białko tak samo z p; plan cateringu = SUM(catering.kcal) bez względu na zjedzone. Catering jest wpisany kilka dni naprzód: liczy się tylko do dziś.
Narzędzia: tydzien (gotowe liczby tygodnia, te same co w mailu), dane_opis i dane_sql (tylko odczyt, maks. 2000 wierszy), raport_zapisz (komentarz trenera tego tygodnia; raport wysyła się w niedzielę od 21:00).
raport_podglad i raport_wysylka tylko na wyraźną prośbę Łukasza.`;

const ZAKAZANE_TABELE = /^(settings|errors|lustro|usuniete|schema_migrations|badania_pliki)$/i;
const ZAKAZANE_SQL = /\b(insert|update|delete|replace|drop|alter|create|truncate|grant|revoke|lock|unlock|call|handler|load_file|outfile|dumpfile|sleep|benchmark|get_lock|set\s+@)/i;

const NARZEDZIA = [
  {
    name: "tydzien",
    description: "Liczby tygodnia (pon. do niedz.) jak w raporcie niedzielnym: średnia waga i tempo, treningi, serie na partie, rekordy e1RM, kalorie i białko, kroki, sen, cardio, pomiary, komentarz trenera. Bez argumentu bieżący tydzień.",
    inputSchema: { type: "object", properties: { tydzien_od: { type: "string", description: "Poniedziałek RRRR-MM-DD" } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "dane_opis",
    description: "Lista tabel bazy Żelaznego Dziennika z kolumnami. Podaj tabela, żeby zobaczyć jedną.",
    inputSchema: { type: "object", properties: { tabela: { type: "string" } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "dane_sql",
    description: "Zapytanie SELECT (albo WITH ... SELECT) do bazy Żelaznego Dziennika, tylko odczyt, maks. 2000 wierszy, limit czasu 25 s.",
    inputSchema: { type: "object", properties: { sql: { type: "string" } }, required: ["sql"] },
    annotations: { readOnlyHint: true },
  },
  {
    name: "raport_zapisz",
    description: "Zapisuje (albo nadpisuje) komentarz trenera do raportu niedzielnego dla tygodnia od podanego poniedziałku. komentarz: akapity rozdzielone znakiem nowej linii; zalecenia: każdy punkt w osobnej linii, bez numeracji. Zwraca zapisany wiersz.",
    inputSchema: {
      type: "object",
      properties: { tydzien_od: { type: "string", description: "Poniedziałek RRRR-MM-DD" }, komentarz: { type: "string" }, zalecenia: { type: "string" } },
      required: ["tydzien_od", "komentarz", "zalecenia"],
    },
  },
  {
    name: "raport_podglad",
    description: "Wysyła podgląd raportu bieżącego tygodnia na prywatny mail Łukasza (temat z dopiskiem „podgląd”). Tylko na jego prośbę.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "raport_wysylka",
    description: "Włącza albo wyłącza automatyczną wysyłkę raportu w niedzielę od 21:00. Tylko na prośbę Łukasza. Bez argumentu zwraca stan.",
    inputSchema: { type: "object", properties: { wlacz: { type: "boolean" } } },
  },
];

async function opis(tabela) {
  const rows = await query(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c, COLUMN_TYPE AS typ FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() " + (tabela ? "AND TABLE_NAME = ? " : "") + "ORDER BY TABLE_NAME, ORDINAL_POSITION",
    tabela ? [tabela] : []
  );
  const out = {};
  for (const r of rows) {
    if (ZAKAZANE_TABELE.test(r.t)) continue;
    (out[r.t] = out[r.t] || []).push(tabela ? `${r.c} ${r.typ}` : r.c);
  }
  return out;
}

async function sql(text) {
  const s = String(text || "").trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(s)) throw new Error("Tylko SELECT albo WITH … SELECT");
  if (s.includes(";")) throw new Error("Jedno zapytanie naraz");
  const bezTekstow = s.replace(/'[^']*'/g, "''");
  if (ZAKAZANE_SQL.test(bezTekstow)) throw new Error("Niedozwolona instrukcja");
  for (const w of bezTekstow.match(/\b\w+\b/g) || []) if (ZAKAZANE_TABELE.test(w)) throw new Error(`Tabela ${w} jest niedostępna (nie używaj też tej nazwy jako aliasu)`);
  if (/information_schema|mysql\.|performance_schema|sys\./i.test(bezTekstow)) throw new Error("Ta tabela jest niedostępna");
  await query("SELECT 1"); // migracje
  const conn = await pool().getConnection();
  try {
    await conn.query("SET SESSION max_statement_time = 25").catch(() => conn.query("SET SESSION MAX_EXECUTION_TIME = 25000").catch(() => {}));
    await conn.query("START TRANSACTION READ ONLY");
    const [rows, fields] = await conn.query({ sql: s, timeout: 30000 });
    await conn.query("ROLLBACK");
    const list = (Array.isArray(rows) ? rows : []).slice(0, 2000);
    return { wiersze: list.length, obcieto: Array.isArray(rows) && rows.length > 2000, kolumny: (fields || []).map((f) => f.name), dane: list };
  } finally {
    await conn.query("ROLLBACK").catch(() => {});
    await conn.query("SET SESSION max_statement_time = 0").catch(() => conn.query("SET SESSION MAX_EXECUTION_TIME = 0").catch(() => {}));
    conn.release();
  }
}

async function tydzien(od) {
  const dzis = dzisPl();
  if (od && !/^\d{4}-\d{2}-\d{2}$/.test(od)) throw new Error("tydzien_od: RRRR-MM-DD");
  const mon = od ? poniedzialek(od) : poniedzialek(dzis);
  const nd = new Date(Date.parse(mon + "T12:00:00Z") + 6 * 864e5).toISOString().slice(0, 10);
  const st = await statystyki(nd < dzis ? nd : dzis);
  const r1 = (v, d = 1) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);
  return {
    tydzien: `${st.from} do ${st.to}`,
    waga: { srednia: r1(st.wNow, 2), poprzedni_tydzien: r1(st.wPrev, 2), tempo: st.wNow !== null && st.wPrev !== null ? r1(st.wNow - st.wPrev, 2) : null, wazen: st.wDays, ostatnia: st.wLast },
    treningi: st.trainings, serie: st.sets, objetosc_kg: Math.round(st.vol), serie_na_partie: st.muscles, rekordy_e1rm: st.prs.map((p) => ({ ...p, d: r1(p.d) })),
    dieta: { kcal_sr: r1(st.kcal, 0), bialko_sr: r1(st.prot, 0), dni: st.dietDays },
    kroki_sr: r1(st.steps, 0), sen_sr: r1(st.sleep), ocena_snu_sr: r1(st.sleepQ), dni_z_wpisem: st.dailyDays,
    cardio: st.cardio, ostatnie_pomiary: st.lastMeas, pierwsze_pomiary: st.firstMeas, badania_termin: st.labsDue, komentarz_trenera: st.coach,
  };
}

const blad = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

async function wywolaj(name, a) {
  switch (name) {
    case "tydzien": return tydzien(a.tydzien_od);
    case "dane_opis": return opis(a.tabela);
    case "dane_sql": return sql(a.sql);
    case "raport_zapisz": return zapiszKomentarz(a.tydzien_od, a.komentarz, a.zalecenia);
    case "raport_podglad": return wyslijRaport({ test: true });
    case "raport_wysylka":
      if (typeof a.wlacz === "boolean") await setSetting("raport_wl", a.wlacz ? "1" : "0");
      return raportStan();
    default: throw new Error(`Nieznane narzędzie ${name}`);
  }
}

async function obsluz(m) {
  const id = m?.id ?? null;
  const metoda = String(m?.method || "");
  const p = m?.params || {};
  if (metoda.startsWith("notifications/")) return null;
  switch (metoda) {
    case "initialize":
      return { jsonrpc: "2.0", id, result: { protocolVersion: p.protocolVersion || "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "zelazny-dziennik", version: "1.0.0" }, instructions: ZASADY } };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: NARZEDZIA } };
    case "tools/call":
      try {
        const wynik = await wywolaj(p.name, p.arguments || {});
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(wynik) }], isError: false } };
      } catch (e) {
        if (p.name === "raport_podglad") await logError("mcp", e.message);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Błąd: ${e.message}` }], isError: true } };
      }
    default:
      return blad(id, -32601, `Nieznana metoda: ${metoda}`);
  }
}

export async function POST(req) {
  if (!(await sprawdzKlucz(req))) return Response.json({ error: "Brak lub zły klucz" }, { status: 401 });
  let m;
  try {
    m = await req.json();
  } catch {
    return Response.json(blad(null, -32700, "Niepoprawny JSON"));
  }
  if (Array.isArray(m)) {
    const out = (await Promise.all(m.map(obsluz))).filter(Boolean);
    return out.length ? Response.json(out) : new Response(null, { status: 202 });
  }
  const r = await obsluz(m);
  return r ? Response.json(r) : new Response(null, { status: 202 });
}

export async function GET() {
  return Response.json({ error: "Użyj POST (MCP)" }, { status: 405 });
}
