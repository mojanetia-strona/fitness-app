import { query, one, tx } from "./db";
import { getSetting, setSetting, logError } from "./settings";
import { upsertDaily, MEAS_COLS, MUSCLE, dzisPl } from "./dane";

// Okres przejściowy (09.12.2026): dawny Apps Script „Sterowanie domem i Żelazny Dziennik” dalej prowadzi arkusz.
// 1) lustro: każda zmiana z apki idzie też do arkusza (Raport trenera, raport niedzielny, płytka domu czytają arkusz),
// 2) z arkusza wracają rzeczy, które wpisują tam inne automaty: catering, sen i kroki ze Skrótów, waga z wagi, siłownia, badania.
// Adres i token skryptu zapisują się przy przenosinach (/api/przenies), token szyfrowany.
const DAY_NAMES = { pushA: "Push A", pullA: "Pull A", pushB: "Push B", pullB: "Pull B", legs: "Nogi" };
const ymdPl = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date(ms));
const addDays = (s, n) => new Date(Date.parse(s + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

export async function gsConfig() {
  const url = await getSetting("gs_url");
  const token = await getSetting("gs_token", true);
  return url && token ? { url, token } : null;
}

export async function gsGet(params, ms = 30000, cfg = null) {
  cfg = cfg || (await gsConfig());
  if (!cfg) throw new Error("brak połączenia z arkuszem");
  const u = new URL(cfg.url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("token", cfg.token);
  const r = await fetch(u, { signal: AbortSignal.timeout(ms), redirect: "follow" });
  const j = await r.json().catch(() => null);
  if (!j) throw new Error(`arkusz: HTTP ${r.status}`);
  return j;
}

export async function gsPost(body, ms = 60000, cfg = null) {
  cfg = cfg || (await gsConfig());
  if (!cfg) throw new Error("brak połączenia z arkuszem");
  const r = await fetch(cfg.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...body, token: cfg.token }), signal: AbortSignal.timeout(ms), redirect: "follow" });
  const j = await r.json().catch(() => null);
  if (!j) throw new Error(`arkusz: HTTP ${r.status}`);
  return j;
}

// ---------- lustro: apka → arkusz ----------
export async function doLustra(items) {
  if (!items.length || (await getSetting("lustro_wyl")) === "1" || !(await gsConfig())) return;
  await query("INSERT INTO lustro (items) VALUES (?)", [JSON.stringify(items)]);
}

let wysylam = false;
export async function wyslijLustro() {
  if (wysylam) return;
  wysylam = true;
  try {
    const cfg = await gsConfig();
    if (!cfg) return;
    const rows = await query("SELECT id, items, proby FROM lustro ORDER BY id LIMIT 20");
    for (const r of rows) {
      try {
        const j = await gsPost({ items: JSON.parse(r.items) }, 60000, cfg);
        if (!j.ok) throw new Error(j.error || "arkusz odrzucił");
        if (j.errors?.length) await logError("lustro", j.errors.join("; "));
        await query("DELETE FROM lustro WHERE id = ?", [r.id]);
      } catch (e) {
        await query("UPDATE lustro SET proby = proby + 1, blad = ? WHERE id = ?", [String(e.message).slice(0, 500), r.id]);
        if (r.proby + 1 === 10) await logError("lustro", `wpis ${r.id}: ${e.message}`);
        break; // kolejność ma znaczenie: następne czekają
      }
    }
  } finally {
    wysylam = false;
  }
}

// ---------- arkusz → apka ----------
async function zapiszCatering(q, list) {
  const byDate = {};
  for (const m of list) (byDate[m.date] ||= []).push(m);
  for (const [date, meals] of Object.entries(byDate)) {
    await q("DELETE FROM catering WHERE data = ?", [date]);
    await q("INSERT INTO catering (data, posilek, nazwa, kcal, p, c, f, zjedzone, dieta) VALUES ?",
      [meals.map((m) => [date, String(m.meal).slice(0, 60), String(m.name || "").slice(0, 400), Number(m.kcal) || 0, Number(m.p) || 0, Number(m.c) || 0, Number(m.f) || 0, m.eaten === false ? 0 : 1, String(m.diet || "").slice(0, 120)])]);
  }
}
async function zapiszDzienne(q, list) {
  for (const d of list) {
    // bez kasowania wiersza: pobudki w nocy (serwer domu) zostają
    await q(`INSERT INTO codziennie (data, kroki, sen, sen_zrodlo, ocena, polozyl, wstal) VALUES (?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE kroki = VALUES(kroki), sen = VALUES(sen), sen_zrodlo = VALUES(sen_zrodlo), ocena = VALUES(ocena), polozyl = VALUES(polozyl), wstal = VALUES(wstal)`,
      [d.date, d.steps ?? null, d.sleep ?? null, d.src || "", d.q ?? null, d.bed || "", d.wake || ""]);
  }
}
// Bez lustra: dzienne z arkusza dopisywane jak z automatu (ręczne wpisy z apki mają pierwszeństwo, upsertDaily);
// stare wpisy „ręcznie” w arkuszu to kopie z apki, więc z nich bierzemy tylko kroki i godziny snu z ładowarki.
async function scalDzienne(q, list) {
  for (const d of list) {
    if (!d.date) continue;
    if (d.src === "ręcznie") await upsertDaily(q, d.date, { steps: d.steps, bed: d.bed, wake: d.wake }, "auto");
    else await upsertDaily(q, d.date, { steps: d.steps, sleep: d.sleep, bed: d.bed, wake: d.wake }, d.src || "auto");
  }
}
async function zapiszBadania(q, j) {
  if (!j.labs?.length) return;
  await q("DELETE FROM badania");
  await q("INSERT INTO badania (data, grupa, kod, nazwa, wynik, jedn, lo, hi, poza) VALUES ?",
    [j.labs.map((r) => [r.date, String(r.group || "inne").slice(0, 30), String(r.code || "").slice(0, 40), String(r.name || "").slice(0, 200), String(r.value ?? "").slice(0, 60), String(r.unit || "").slice(0, 40), r.lo === "" || r.lo == null ? null : Number(r.lo), r.hi === "" || r.hi == null ? null : Number(r.hi), r.abn ? 1 : 0])]);
  await q("DELETE FROM badania_opis");
  if (j.labNotes?.length) await q("INSERT INTO badania_opis (data, plik, lab, tekst) VALUES ?", [j.labNotes.map((r) => [r.date, String(r.file || "").slice(0, 250), String(r.lab || "").slice(0, 150), String(r.text || "")])]);
}
async function zapiszSilownie(q, list) {
  for (const g of list || []) await q("INSERT IGNORE INTO silownia (t_ms, zdarzenie, nazwa) VALUES (?,?,?)", [g.t, g.e === "in" ? "in" : "out", String(g.g || "").slice(0, 60)]);
}

// Co kilka minut z tła: ostatnie 10 dni i 2 tygodnie naprzód. Gdy w lustrze czekają zmiany, czekamy (arkusz jeszcze ich nie ma).
export async function zArkusza(sila = false) {
  if (!(await gsConfig())) return { pominieto: "brak arkusza" };
  const ost = Number(await getSetting("z_arkusza_ts")) || 0;
  if (!sila && Date.now() - ost < 4 * 60000) return { pominieto: "niedawno" };
  if ((await one("SELECT COUNT(*) n FROM lustro")).n) return { pominieto: "lustro czeka" };
  await setSetting("z_arkusza_ts", Date.now());
  const t = dzisPl();
  const j = await gsGet({ action: "diet", from: addDays(t, -10), to: addDays(t, 14) }, 45000);
  if (!j.ok) throw new Error(j.error || "arkusz: błąd");
  const tomb = new Set((await query("SELECT CONCAT(rodzaj, ':', klucz) k FROM usuniete")).map((r) => r.k));
  const labsNaSerwerze = (await getSetting("badania_serwer")) === "1"; // od pierwszego wgrania w apce badania są tylko w bazie
  // Koniec lustra (`lustro_wyl` = 1, 09.12.2026): arkusz nie dostaje już zmian z apki, więc z arkusza bierzemy tylko to,
  // co wpisują tam automaty domu (sen i kroki ze Skrótów i ładowarki, waga z wagi, siłownia), bez nadpisywania wpisów z apki.
  const bezLustra = (await getSetting("lustro_wyl")) === "1";
  await tx(async (q) => {
    if (!bezLustra) {
      await zapiszCatering(q, j.catering || []);
      await zapiszDzienne(q, j.daily || []);
    } else await scalDzienne(q, j.daily || []);
    for (const w of j.weights || []) if (w.kg && !tomb.has("weight:" + w.date)) await q(`${bezLustra ? "INSERT IGNORE" : "REPLACE"} INTO waga (data, kg) VALUES (?, ?)`, [w.date, w.kg]);
    if (!bezLustra)
    for (const f of j.foods || []) if (!tomb.has("food:" + f.id))
      await q("INSERT IGNORE INTO jedzenie (id, data, czas_ms, zrodlo, nazwa, ilosc, kcal, p, c, f, ean) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        [f.id, f.date, f.time || null, f.source || "", f.name || "", String(f.amount || ""), f.kcal || 0, f.p || 0, f.c || 0, f.f || 0, f.ean || ""]);
    if (!labsNaSerwerze && !bezLustra) await zapiszBadania(q, j);
    await zapiszSilownie(q, j.gym);
  });
  return { ok: true, catering: (j.catering || []).length, dni: (j.daily || []).length };
}

// Jednorazowo przy przenosinach: cała historia z arkusza (treningi, waga, pomiary, cardio, dieta, sen, badania).
export async function importuj(cfg) {
  const [p, d] = await Promise.all([gsGet({ action: "pull" }, 120000, cfg), gsGet({ action: "diet" }, 120000, cfg)]);
  if (!p.ok || !d.ok) throw new Error(p.error || d.error || "arkusz: błąd");
  await tx(async (q) => {
    for (const t of ["treningi", "serie", "waga", "pomiary", "cardio", "catering", "jedzenie", "codziennie"]) await q(`DELETE FROM ${t}`);
    for (const w of p.workouts) {
      const date = ymdPl(w.start), day = DAY_NAMES[w.dayId] || w.dayId;
      await q("INSERT INTO treningi (id, data, dzien, day_id, start_ms, end_ms) VALUES (?,?,?,?,?,?)", [String(w.id), date, day, w.dayId, w.start, w.end || w.start]);
      const rows = [];
      for (const e of w.ex) e.sets.forEach((s, i) => rows.push([String(w.id), date, day, e.name || "", i + 1, s.kg, s.reps, e.exId || "", e.m || MUSCLE[e.exId] || "Inne"]));
      if (rows.length) await q("INSERT INTO serie (trening_id, data, dzien, cw, nr, kg, powt, ex_id, partia) VALUES ?", [rows]);
    }
    for (const w of p.weights) if (w.kg) await q("REPLACE INTO waga (data, kg) VALUES (?, ?)", [w.date, w.kg]);
    for (const m of p.measures) await q("REPLACE INTO pomiary (data, " + MEAS_COLS.join(", ") + ") VALUES (?" + ",?".repeat(MEAS_COLS.length) + ")", [m.date, ...MEAS_COLS.map((k) => (m[k] === undefined ? null : m[k]))]);
    for (const c of p.cardio || []) await q("REPLACE INTO cardio (id, data, rodzaj, km, min) VALUES (?,?,?,?,?)", [String(c.id), c.date, c.type || "Inne", c.km === "" ? null : c.km, c.min || null]);
    await zapiszCatering(q, d.catering || []);
    for (const f of d.foods || [])
      await q("REPLACE INTO jedzenie (id, data, czas_ms, zrodlo, nazwa, ilosc, kcal, p, c, f, ean) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        [f.id, f.date, f.time || null, f.source || "", f.name || "", String(f.amount || ""), f.kcal || 0, f.p || 0, f.c || 0, f.f || 0, f.ean || ""]);
    await zapiszDzienne(q, d.daily || []);
    await zapiszBadania(q, d);
    await zapiszSilownie(q, d.gym);
  });
  const stat = { treningi: p.workouts.length, wagi: p.weights.length, pomiary: p.measures.length, cardio: (p.cardio || []).length, catering: (d.catering || []).length, jedzenie: (d.foods || []).length, dni: (d.daily || []).length, badania: (d.labs || []).length };
  await setSetting("import", JSON.stringify({ ...stat, at: new Date().toISOString() }));
  await setSetting("z_arkusza_ts", Date.now());
  return stat;
}

export { upsertDaily };
