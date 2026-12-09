import { query, tx } from "./db";

// Odczyt i zapis danych apki. Kształty odpowiedzi 1:1 z dawnym Apps Script (Kod.gs: pullAll_, dietRange_, handle_),
// więc index.html działa bez zmian, zmienia się tylko adres.
export const MUSCLE = { smithinc:'Klatka', chestpress:'Klatka', pecdeck:'Klatka', dbfly:'Klatka', dbohp:'Barki', machohp:'Barki', cablelat:'Barki', reardelt:'Barki', ropepush:'Triceps', dbskull:'Triceps', cgbench:'Triceps', machdip:'Triceps', dbcurl:'Biceps', preacher:'Biceps', ezcurl:'Biceps', concurl:'Biceps', tbarchest:'Plecy', dbrow:'Plecy', seatrow:'Plecy', ulat:'Plecy', pullover:'Plecy', pullup:'Plecy', rdl:'Plecy', rackpull:'Plecy', legext:'Nogi', seatcurl:'Nogi', seatcalf:'Nogi', hack:'Nogi', smithsq:'Nogi', lunge:'Nogi', bench:'Klatka', incdb:'Klatka', flatdb:'Klatka', cablefly:'Klatka', ohp:'Barki', latraise:'Barki', facepull:'Barki', cgskull:'Triceps', ohext:'Triceps', pushdown:'Triceps', dips:'Triceps', deadlift:'Plecy', wpullup:'Plecy', bbrow:'Plecy', latpull:'Plecy', csrow:'Plecy', bbcurl:'Biceps', hammer:'Biceps', inclcurl:'Biceps', cablecurl:'Biceps', squat:'Nogi', legpress:'Nogi', legcurl:'Nogi', calf:'Nogi' };
export const MEAS_COLS = ["arm", "forearm", "chest", "waist", "thigh", "calf", "bf"];
const DAY_IDS = { "Push A": "pushA", "Pull A": "pullA", "Push B": "pushB", "Pull B": "pullB", Nogi: "legs" };

const num = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const n = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const dateOf = (s) => {
  if (!isDate(s)) throw new Error("Zła data: " + s);
  return s;
};
const str = (v, n) => String(v ?? "").slice(0, n);
export const dzisPl = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());

async function tomb(q, rodzaj, klucz, on) {
  if (on) await q("INSERT IGNORE INTO usuniete (rodzaj, klucz) VALUES (?, ?)", [rodzaj, String(klucz)]);
  else await q("DELETE FROM usuniete WHERE rodzaj = ? AND klucz = ?", [rodzaj, String(klucz)]);
}

// ---------- zapis (pozycje z kolejki apki) ----------
export async function upsertDaily(q, date, d, src) {
  src = src || "ręcznie";
  const steps = num(d.steps), sleep = num(d.sleep);
  let ocena = num(d.q);
  if (ocena !== null && (ocena < 1 || ocena > 5)) ocena = null;
  const [row] = await q("SELECT * FROM codziennie WHERE data = ?", [date]);
  if (!row) {
    await q("INSERT INTO codziennie (data, kroki, sen, sen_zrodlo, ocena, polozyl, wstal) VALUES (?,?,?,?,?,?,?)",
      [date, steps === null ? null : Math.round(steps), sleep, sleep === null ? "" : src, ocena, str(d.bed, 16), str(d.wake, 16)]);
    return;
  }
  if (steps !== null) await q("UPDATE codziennie SET kroki = ? WHERE data = ?", [Math.round(steps), date]);
  // ręczny sen ma pierwszeństwo: automat go nie nadpisuje
  const manualKept = src !== "ręcznie" && row.sen_zrodlo === "ręcznie" && row.sen !== null;
  if (sleep !== null && !manualKept) await q("UPDATE codziennie SET sen = ?, sen_zrodlo = ? WHERE data = ?", [sleep, src, date]);
  if (ocena !== null) await q("UPDATE codziennie SET ocena = ? WHERE data = ?", [ocena, date]);
  if (d.bed || d.wake) await q("UPDATE codziennie SET polozyl = ?, wstal = ? WHERE data = ?", [str(d.bed, 16), str(d.wake, 16), date]);
}

async function saveWorkout(q, w) {
  const date = dateOf(w.date);
  await q("DELETE FROM serie WHERE trening_id = ?", [str(w.id, 40)]);
  await q("REPLACE INTO treningi (id, data, dzien, day_id, start_ms, end_ms, wejscie_ms, wyjscie_ms, pierwsza_ms, silownia) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [str(w.id, 40), date, str(w.day, 40), w.dayId ? str(w.dayId, 40) : null, Number(w.start) || 0, Number(w.end) || Number(w.start) || 0,
      Number(w.arrive) || null, Number(w.exit) || null, Number(w.first) || null, str(w.gym, 60)]);
  const rows = (w.sets || []).map((s) => [str(w.id, 40), date, str(w.day, 40), str(s.ex, 150), Number(s.set) || 1, num(s.kg), num(s.reps), str(s.exId, 60), str(s.m || MUSCLE[s.exId] || "Inne", 40)]);
  if (rows.length) await q("INSERT INTO serie (trening_id, data, dzien, cw, nr, kg, powt, ex_id, partia) VALUES ?", [rows]);
}

export async function saveCatering(q, d) {
  const date = dateOf(d.date);
  const keep = new Set((await q("SELECT posilek FROM catering WHERE data = ? AND zjedzone = 0", [date])).map((r) => r.posilek));
  await q("DELETE FROM catering WHERE data = ?", [date]);
  const rows = (d.meals || []).map((m) => [date, str(m.meal, 60), str(m.name, 400), num(m.kcal), num(m.p), num(m.c), num(m.f), keep.has(str(m.meal, 60)) ? 0 : 1, str(d.diet, 120)]);
  if (rows.length) await q("INSERT INTO catering (data, posilek, nazwa, kcal, p, c, f, zjedzone, dieta) VALUES ?", [rows]);
}

export async function saveProduct(q, code, p, src) {
  const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
  await q("REPLACE INTO produkty (ean, nazwa, kcal, p, c, f, opak, porcja, zrodlo) VALUES (?,?,?,?,?,?,?,?,?)",
    [str(code, 20), str(p.name, 200), Math.round(Number(p.per100.kcal) || 0), r1(p.per100.p), r1(p.per100.c), r1(p.per100.f), num(p.pkg), num(p.srv), str(src, 60)]);
}

async function saveFood(q, f) {
  await q("REPLACE INTO jedzenie (id, data, czas_ms, zrodlo, nazwa, ilosc, kcal, p, c, f, ean) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    [str(f.id, 40), dateOf(f.date), Number(f.time) || null, str(f.source || "Ręcznie", 60), str(f.name, 300), str(f.amount, 60), num(f.kcal) || 0, num(f.p) || 0, num(f.c) || 0, num(f.f) || 0, f.ean ? str(f.ean, 20) : ""]);
  await tomb(q, "food", f.id, false);
  if (f.ean && f.per100 && f.per100.kcal != null) await saveProduct(q, String(f.ean), { name: f.name, per100: f.per100, pkg: f.amount || "" }, "potwierdzone w apce");
}

async function saveCardio(q, c) {
  const km = num(c.km), mn = num(c.min);
  await q("REPLACE INTO cardio (id, data, rodzaj, km, min) VALUES (?,?,?,?,?)", [str(c.id, 40), dateOf(c.date), str(c.type || "Inne", 60), km, mn]);
  await tomb(q, "cardio", c.id, false);
}

export async function handle(it) {
  const d = it.data || {};
  await tx(async (q) => {
    switch (it.type) {
      case "workout": return saveWorkout(q, d);
      case "delWorkout": await q("DELETE FROM serie WHERE trening_id = ?", [str(d.id, 40)]); await q("DELETE FROM treningi WHERE id = ?", [str(d.id, 40)]); return tomb(q, "workout", d.id, true);
      case "weight": { const kg = num(d.kg); if (kg === null) throw new Error("brak wagi"); await q("REPLACE INTO waga (data, kg) VALUES (?, ?)", [dateOf(d.date), kg]); return tomb(q, "weight", d.date, false); }
      case "delWeight": await q("DELETE FROM waga WHERE data = ?", [dateOf(d.date)]); return tomb(q, "weight", d.date, true);
      case "measure": await q("REPLACE INTO pomiary (data, " + MEAS_COLS.join(", ") + ") VALUES (?" + ",?".repeat(MEAS_COLS.length) + ")", [dateOf(d.date), ...MEAS_COLS.map((k) => num(d[k]))]); return tomb(q, "measure", d.date, false);
      case "delMeasure": await q("DELETE FROM pomiary WHERE data = ?", [dateOf(d.date)]); return tomb(q, "measure", d.date, true);
      case "catering": return saveCatering(q, d);
      case "eat": return q("UPDATE catering SET zjedzone = ? WHERE data = ? AND posilek = ?", [d.eaten ? 1 : 0, dateOf(d.date), str(d.meal, 60)]);
      case "food": return saveFood(q, d);
      case "daily": return upsertDaily(q, dateOf(d.date), d, "ręcznie");
      case "delFood": await q("DELETE FROM jedzenie WHERE id = ?", [str(d.id, 40)]); return tomb(q, "food", d.id, true);
      case "cardio": return saveCardio(q, d);
      case "delCardio": await q("DELETE FROM cardio WHERE id = ?", [str(d.id, 40)]); return tomb(q, "cardio", d.id, true);
      default: throw new Error("Nieznany typ: " + it.type);
    }
  });
}

// ---------- odczyt ----------
const n0 = (v) => (v === null || v === undefined ? 0 : Number(v));

export async function pullAll() {
  const tr = await query("SELECT * FROM treningi ORDER BY data, start_ms");
  const se = await query("SELECT * FROM serie ORDER BY id");
  const byId = {};
  for (const r of tr) byId[r.id] = { id: r.id, dayId: r.day_id || DAY_IDS[r.dzien] || r.dzien, start: Number(r.start_ms), end: Number(r.end_ms) || Number(r.start_ms), ex: [],
    ...(r.wejscie_ms ? { arrive: Number(r.wejscie_ms) } : {}), ...(r.wyjscie_ms ? { exit: Number(r.wyjscie_ms) } : {}), ...(r.silownia ? { gym: r.silownia } : {}) };
  for (const r of se) {
    const w = byId[r.trening_id];
    if (!w) continue;
    let e = w.ex.find((x) => x.exId === r.ex_id);
    if (!e) w.ex.push((e = { exId: r.ex_id, name: r.cw, m: r.partia || MUSCLE[r.ex_id] || "Inne", sets: [] }));
    e.sets.push({ kg: n0(r.kg), reps: n0(r.powt), done: true });
  }
  const weights = (await query("SELECT data, kg FROM waga ORDER BY data")).map((r) => ({ date: r.data, kg: Number(r.kg) }));
  const measures = (await query("SELECT * FROM pomiary ORDER BY data")).map((r) => {
    const o = { date: r.data };
    for (const k of MEAS_COLS) if (r[k] !== null) o[k] = Number(r[k]);
    return o;
  });
  return { workouts: Object.values(byId), weights, measures, cardio: await cardioRows() };
}

export async function cardioRows(from = "", to = "") {
  return (await query("SELECT * FROM cardio WHERE (? = '' OR data >= ?) AND (? = '' OR data <= ?) ORDER BY data", [from, from, to, to]))
    .map((r) => ({ id: r.id, date: r.data, type: r.rodzaj, km: r.km === null ? "" : Number(r.km), min: n0(r.min) }));
}

export async function labsData() {
  const labs = (await query("SELECT * FROM badania ORDER BY data, grupa, id")).map((r) => {
    const v = Number(String(r.wynik).replace(",", "."));
    return { date: r.data, group: r.grupa, code: r.kod, name: r.nazwa, value: r.wynik !== "" && Number.isFinite(v) ? v : r.wynik, unit: r.jedn, lo: r.lo === null ? null : Number(r.lo), hi: r.hi === null ? null : Number(r.hi), abn: !!r.poza };
  });
  const labNotes = (await query("SELECT * FROM badania_opis ORDER BY data, id")).map((r) => ({ date: r.data, file: r.plik, lab: r.lab, text: r.tekst || "" }));
  const folder = process.env.LAB_FOLDER_ID || "1dOgnkqM5IOa_v8cAQup33SJmkBnL5RYB";
  return { labs, labNotes, labFolder: "https://drive.google.com/drive/folders/" + folder };
}

export async function dietRange(from = "", to = "") {
  const w = (col) => `(? = '' OR ${col} >= ?) AND (? = '' OR ${col} <= ?)`;
  const p = [from, from, to, to];
  const catering = (await query(`SELECT * FROM catering WHERE ${w("data")} ORDER BY data, posilek`, p))
    .map((r) => ({ date: r.data, meal: r.posilek, name: r.nazwa, kcal: n0(r.kcal), p: n0(r.p), c: n0(r.c), f: n0(r.f), eaten: !!r.zjedzone, diet: r.dieta }));
  const foods = (await query(`SELECT * FROM jedzenie WHERE ${w("data")} ORDER BY data, czas_ms`, p))
    .map((r) => ({ id: r.id, date: r.data, time: r.czas_ms === null ? null : Number(r.czas_ms), source: r.zrodlo, name: r.nazwa, amount: r.ilosc, kcal: n0(r.kcal), p: n0(r.p), c: n0(r.c), f: n0(r.f), ean: r.ean || "" }));
  const daily = (await query(`SELECT * FROM codziennie WHERE ${w("data")} ORDER BY data`, p))
    .map((r) => ({ date: r.data, steps: r.kroki === null ? null : Number(r.kroki), sleep: r.sen === null ? null : Number(r.sen), src: r.sen_zrodlo || "", q: r.ocena === null ? null : Number(r.ocena), bed: r.polozyl || "", wake: r.wstal || "", night: r.wybudzenia === null || r.wybudzenia === undefined ? null : Number(r.wybudzenia), nightTxt: r.wybudzenia_opis || "" }));
  const weights = (await query(`SELECT data, kg FROM waga WHERE ${w("data")} ORDER BY data`, p)).map((r) => ({ date: r.data, kg: Number(r.kg) }));
  return { catering, foods, daily, weights, ...(await labsData()) };
}

export async function gymRecent() {
  return (await query("SELECT * FROM silownia WHERE t_ms >= ? ORDER BY t_ms", [Date.now() - 2 * 864e5])).map((r) => ({ t: Number(r.t_ms), e: r.zdarzenie, g: r.nazwa }));
}

export async function getProduct(code) {
  const [r] = await query("SELECT * FROM produkty WHERE ean = ? AND kcal IS NOT NULL", [code]);
  return r ? { name: r.nazwa, per100: { kcal: n0(r.kcal), p: n0(r.p), c: n0(r.c), f: n0(r.f) }, pkg: r.opak === null ? null : Number(r.opak), srv: r.porcja === null ? null : Number(r.porcja), src: r.zrodlo || "baza" } : null;
}
