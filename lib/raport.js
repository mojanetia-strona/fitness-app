import { query, one } from "./db";
import { getSetting, setSetting, logError } from "./settings";
import { MUSCLE, dzisPl, cardioRows } from "./dane";
import { mostHeader, NOTE_URL } from "./most";

// Raport niedzielny (09.12.2026, zamiast sendWeeklyReport w Apps Script): mail w niedzielę od 21:00 na prywatny,
// ten sam wygląd i treść co dawniej, komentarz trenera z tabeli raporty (zapisuje go zadanie Claude „Raport trenera” przez łącznik /api/mcp).
// Wysyłka z tła tylko przy raport_wl = 1 (włączane w Ustawieniach apki albo łącznikiem), raz na tydzień (raport_wyslany = poniedziałek).
// Błąd: do 5 prób z tła, potem zadanie „Naprawić: raport niedzielny” w Notatkach (mail idzie tą samą drogą, więc go nie dublujemy).
const MAIL = "glowadzkilukasz@gmail.com";
const NADAWCA = "Żelazny Dziennik <powiadomienia@ldesk.pl>";
const APP_URL = "https://trening.ldesk.pl/";
const OD = "21:00";
const ZADANIE = "Naprawić: raport niedzielny";
const LAB_PANEL = [
  { g: "morfologia", n: "Morfologia", m: 6 }, { g: "lipidogram", n: "Lipidogram", m: 6 }, { g: "glukoza", n: "Glukoza", m: 6 },
  { g: "watroba", n: "Wątroba", m: 6 }, { g: "nerki", n: "Nerki", m: 6 }, { g: "tarczyca", n: "TSH", m: 6 },
  { g: "witamina_d", n: "Witamina D", m: 6 }, { g: "zelazo", n: "Ferrytyna", m: 6 }, { g: "mocz", n: "Badanie moczu", m: 6 },
  { g: "hormony", n: "Testosteron i wolny testosteron", m: 6 },
  { g: "hba1c", n: "HbA1c", m: 12 }, { g: "crp", n: "CRP", m: 12 },
];
const MIES = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const DNI = ["niedz.", "pon.", "wt.", "śr.", "czw.", "pt.", "sob."];

const addDays = (s, n) => new Date(Date.parse(s + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const dow = (s) => new Date(s + "T12:00:00Z").getUTCDay();
const [Y, M, D] = [(s) => +s.slice(0, 4), (s) => +s.slice(5, 7), (s) => +s.slice(8, 10)];
const dMMM = (s) => `${D(s)} ${MIES[M(s) - 1]}`;
const dMM = (s) => `${D(s)}.${String(M(s)).padStart(2, "0")}`;
const eeeDMM = (s) => `${DNI[dow(s)]} ${dMM(s)}`;
const godzinaPl = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" }).format(new Date());
const avg = (a) => {
  const b = a.filter((x) => typeof x === "number" && !isNaN(x));
  return b.length ? b.reduce((x, y) => x + y, 0) / b.length : null;
};
const f1 = (n, d) => (n === null || n === undefined || isNaN(n) ? "–" : Number(n).toFixed(d === undefined ? 1 : d).replace(".", ","));
const e1rm = (kg, r) => (!kg || !r ? 0 : r === 1 ? kg : Math.round(kg * (1 + r / 30) * 10) / 10);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const nn = (v) => (v === null || v === undefined ? NaN : Number(v));
export const poniedzialek = (dzis = dzisPl()) => addDays(dzis, -((dow(dzis) + 6) % 7));

// Liczby tygodnia: te same reguły co weekStats_ w Kod.gs
export async function statystyki(dzis = dzisPl()) {
  const from = poniedzialek(dzis), to = addDays(from, 6), pFrom = addDays(from, -7), pTo = addDays(from, -1);
  const inW = (k) => k >= from && k <= to, inP = (k) => k >= pFrom && k <= pTo;
  // waga
  const W = (await query("SELECT data, kg FROM waga ORDER BY data")).map((r) => ({ k: r.data, kg: Number(r.kg) }));
  const wNow = avg(W.filter((x) => inW(x.k)).map((x) => x.kg)), wPrev = avg(W.filter((x) => inP(x.k)).map((x) => x.kg));
  const wLast = W.length ? W[W.length - 1].kg : null;
  // treningi i serie
  const TR = await query(
    "SELECT t.dzien, t.data, t.start_ms, t.end_ms, (SELECT COUNT(*) FROM serie s WHERE s.trening_id = t.id) AS sets FROM treningi t WHERE t.data BETWEEN ? AND ? ORDER BY t.data, t.start_ms",
    [from, to]
  );
  const SE = await query("SELECT data, cw, kg, powt, ex_id, partia FROM serie ORDER BY id");
  const muscles = {}, best = {}, bestBefore = {};
  let sets = 0, vol = 0;
  for (const r of SE) {
    const kg = Number(r.kg) || 0, reps = Number(r.powt) || 0, e = e1rm(kg, reps);
    if (inW(r.data)) {
      sets++;
      vol += kg * reps;
      const m = MUSCLE[r.ex_id] || r.partia || "Inne";
      muscles[m] = (muscles[m] || 0) + 1;
      if (!best[r.cw] || e > best[r.cw].e) best[r.cw] = { e, kg, reps };
    } else if (r.data < from) bestBefore[r.cw] = Math.max(bestBefore[r.cw] || 0, e);
  }
  const prs = Object.keys(best)
    .filter((ex) => bestBefore[ex] && best[ex].e > bestBefore[ex] + 0.01)
    .map((ex) => ({ ex, kg: best[ex].kg, reps: best[ex].reps, d: best[ex].e - bestBefore[ex] }))
    .sort((a, b) => b.d - a.d);
  // dieta (arkusz „Dieta”: zjedzony catering + własne posiłki; tylko dni do dziś z kaloriami)
  const DI = await query(
    `SELECT x.data,
      COALESCE((SELECT SUM(kcal) FROM catering c WHERE c.data = x.data AND c.zjedzone = 1), 0) + COALESCE((SELECT SUM(kcal) FROM jedzenie j WHERE j.data = x.data), 0) AS kcal,
      COALESCE((SELECT SUM(p) FROM catering c WHERE c.data = x.data AND c.zjedzone = 1), 0) + COALESCE((SELECT SUM(p) FROM jedzenie j WHERE j.data = x.data), 0) AS p
     FROM (SELECT data FROM catering WHERE data BETWEEN ? AND ? UNION SELECT data FROM jedzenie WHERE data BETWEEN ? AND ?) x ORDER BY x.data`,
    [from, to, from, to]
  );
  const Dd = DI.filter((r) => r.data <= dzis && Number(r.kcal) > 0);
  // kroki i sen
  const DL = await query("SELECT kroki, sen, ocena FROM codziennie WHERE data BETWEEN ? AND ?", [from, to]);
  // pomiary
  const MS = await query("SELECT * FROM pomiary ORDER BY data");
  // komentarz trenera
  const rap = await one("SELECT komentarz, zalecenia FROM raporty WHERE tydzien = ?", [from]);
  // badania: termin kolejnych
  const last = Object.fromEntries((await query("SELECT grupa, MAX(data) AS d FROM badania GROUP BY grupa")).map((r) => [r.grupa, r.d]));
  const soon = addDays(dzis, 14);
  const labsDue = LAB_PANEL.filter((p) => last[p.g])
    .map((p) => {
      const d = new Date(Date.UTC(Y(last[p.g]), M(last[p.g]) - 1 + p.m, D(last[p.g]), 12));
      const due = d.toISOString().slice(0, 10);
      return { n: p.n, due, over: due < dzis };
    })
    .filter((x) => x.due <= soon);
  return {
    from, to, wNow, wPrev, wLast, wDays: W.filter((x) => inW(x.k)).length,
    trainings: TR.map((r) => ({ day: r.dzien, date: r.data, sets: Number(r.sets), min: Math.round((Number(r.end_ms) - Number(r.start_ms)) / 60000) })),
    sets, vol, muscles, prs,
    kcal: avg(Dd.map((r) => Number(r.kcal))), prot: avg(Dd.map((r) => Number(r.p))), dietDays: Dd.length,
    steps: avg(DL.map((r) => nn(r.kroki))), sleep: avg(DL.map((r) => nn(r.sen))), sleepQ: avg(DL.map((r) => nn(r.ocena))), dailyDays: DL.length,
    cardio: await cardioRows(from, to),
    lastMeas: MS.length ? MS[MS.length - 1] : null, firstMeas: MS.length ? MS[0] : null,
    coach: rap ? { text: String(rap.komentarz || ""), tips: String(rap.zalecenia || "") } : null,
    labsDue,
  };
}

export const temat = (st) => `Żelazny Dziennik · tydzień ${dMM(st.from)} do ${dMM(st.to)}`;

// HTML 1:1 z reportHtml_ w Kod.gs (zmiana: przycisk prowadzi do trening.ldesk.pl, bez linku do arkusza)
export function html(st) {
  const NAVY = "#00283D", BLUE = "#0079C2", PINK = "#EE1264", TEAL = "#00B8C7", MUTED = "#5B6770", LINE = "#E3E7EA", BG = "#F5F5F5";
  const font = "font-family:'Source Sans 3','Source Sans Pro',Arial,sans-serif;";
  const rate = st.wNow !== null && st.wPrev !== null ? st.wNow - st.wPrev : null;
  let rateTxt = "za mało danych", rateCol = MUTED;
  if (rate !== null) {
    if (rate < 0.2) { rateTxt = "za wolno"; rateCol = "#B26B00"; }
    else if (rate <= 0.35) { rateTxt = "w celu"; rateCol = BLUE; }
    else if (rate <= 0.5) { rateTxt = "szybko"; rateCol = "#B26B00"; }
    else { rateTxt = "za szybko"; rateCol = PINK; }
  }
  const tile = (label, value, sub, col) => '<td width="33%" style="padding:6px;vertical-align:top"><div style="background:#fff;border:1px solid ' + LINE + ';padding:12px 12px 10px">'
    + '<div style="' + font + "font-size:11px;color:" + MUTED + ';text-transform:uppercase;letter-spacing:.06em;font-weight:700">' + label + "</div>"
    + '<div style="' + font + "font-size:26px;font-weight:800;color:" + (col || NAVY) + ';line-height:1.2;margin-top:2px">' + value + "</div>"
    + '<div style="' + font + "font-size:12px;color:" + MUTED + '">' + sub + "</div></div></td>";
  const h3 = (t) => '<div style="' + font + "font-size:17px;font-weight:800;color:" + NAVY + ';margin:22px 0 8px">' + t + "</div>";
  let h = '<div style="background:' + BG + ';padding:16px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:' + BG + '"><tr><td style="padding:0 10px">';
  h += '<div style="background:' + NAVY + ";padding:18px 18px 16px;border-bottom:4px solid " + PINK + '"><div style="' + font + 'color:#B9C7D0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;font-weight:700">Raport tygodnia</div>'
    + '<div style="' + font + 'color:#fff;font-size:24px;font-weight:800;margin-top:2px">Żelazny Dziennik</div><div style="' + font + 'color:#B9C7D0;font-size:14px">' + dMMM(st.from) + " do " + dMMM(st.to) + "</div></div>";
  // przypomnienie o badaniach
  if (st.labsDue && st.labsDue.length) {
    const over = st.labsDue.some((x) => x.over);
    h += '<div style="background:' + (over ? "#FDE7EF" : "#FFF3DF") + ";border-left:4px solid " + (over ? PINK : "#B26B00") + ";padding:12px 14px;margin-top:10px;" + font + "font-size:14px;color:" + NAVY + '">'
      + "<b>Czas na badania krwi.</b> " + st.labsDue.map((x) => esc(x.n) + " (" + (x.over ? "po terminie od " : "termin ") + dMM(x.due) + ")").join(", ")
      + ". Wyniki wrzuć do folderu „Żelazny Dziennik - Badania” i kliknij w apce „Pobierz badania”.</div>";
  }
  // kafle
  h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px"><tr>'
    + tile("Waga śr.", f1(st.wNow) + " kg", st.wDays + " wpisów" + (st.wLast ? ", ostatni " + f1(st.wLast) : ""))
    + tile("Tempo", rate === null ? "–" : (rate > 0 ? "+" : "") + f1(rate, 2) + " kg", '<span style="color:' + rateCol + ';font-weight:700">' + rateTxt + "</span> · cel 0,2 do 0,35", rateCol)
    + tile("Treningi", st.trainings.length + " / 5", st.sets + " serii · " + f1(st.vol / 1000) + " t") + "</tr><tr>"
    + tile("Kalorie śr.", st.kcal === null ? "–" : Math.round(st.kcal), "cel 3500-3800 · " + st.dietDays + " dni")
    + tile("Białko śr.", st.prot === null ? "–" : Math.round(st.prot) + " g", "cel 170 g", st.prot !== null && st.prot < 170 ? PINK : NAVY)
    + tile("Kroki · sen", st.steps === null ? "–" : Math.round(st.steps).toLocaleString("pl-PL"), "sen śr. " + (st.sleep === null ? "–" : f1(st.sleep) + " h")) + "</tr></table>";
  // komentarz trenera
  if (st.coach && st.coach.text) {
    h += h3("Komentarz trenera") + '<div style="background:#fff;border:1px solid ' + LINE + ";border-left:4px solid " + BLUE + ';padding:14px 16px">'
      + st.coach.text.split(/\n+/).filter(Boolean).map((p) => '<p style="' + font + 'font-size:15px;line-height:1.5;color:#1D1D1D;margin:0 0 10px">' + esc(p) + "</p>").join("");
    const tips = st.coach.tips.split(/\n+/).map((x) => x.replace(/^[-•\d.\s]+/, "").trim()).filter(Boolean);
    if (tips.length) h += '<div style="' + font + "font-size:12px;font-weight:700;color:" + PINK + ';text-transform:uppercase;letter-spacing:.06em;margin:4px 0 6px">Na ten tydzień</div>'
      + tips.map((x) => '<div style="' + font + "font-size:15px;line-height:1.45;color:" + NAVY + ";padding:6px 0;border-top:1px solid " + LINE + '">→ ' + esc(x) + "</div>").join("");
    h += "</div>";
  }
  // treningi
  h += h3("Treningi");
  const td = (s, extra) => '<td style="' + font + "padding:9px 12px;border-bottom:1px solid " + LINE + ";" + extra + '">' + s + "</td>";
  if (st.trainings.length) h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ' + LINE + '">'
    + st.trainings.map((t) => "<tr>" + td(esc(t.day), "font-weight:700;color:" + NAVY) + td(eeeDMM(t.date), "color:" + MUTED) + td(t.sets + " serii · " + t.min + " min", "text-align:right;color:#1D1D1D") + "</tr>").join("") + "</table>";
  else h += '<div style="' + font + "color:" + MUTED + ";background:#fff;border:1px dashed " + LINE + ';padding:12px">Brak zapisanych treningów w tym tygodniu.</div>';
  // cardio
  if (st.cardio && st.cardio.length) {
    const km = st.cardio.reduce((a, c) => a + (Number(c.km) || 0), 0), mn = st.cardio.reduce((a, c) => a + (Number(c.min) || 0), 0);
    h += h3("Cardio · " + st.cardio.length + " " + (st.cardio.length === 1 ? "sesja" : "sesje") + (km ? " · " + f1(km) + " km" : "") + " · " + Math.round(mn) + " min")
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ' + LINE + '">'
      + st.cardio.map((c) => "<tr>" + td(esc(c.type), "font-weight:700;color:" + NAVY) + td(eeeDMM(c.date), "color:" + MUTED) + td((c.km ? f1(Number(c.km)) + " km · " : "") + Math.round(c.min) + " min", "text-align:right;color:#1D1D1D") + "</tr>").join("") + "</table>";
  }
  // partie
  const order = ["Klatka", "Plecy", "Barki", "Biceps", "Triceps", "Nogi"];
  const maxM = Math.max(1, ...order.map((m) => st.muscles[m] || 0));
  if (st.sets) h += h3("Serie na partie") + '<div style="background:#fff;border:1px solid ' + LINE + ';padding:10px 14px">' + order.map((m) => {
    const n = st.muscles[m] || 0;
    const col = m === "Biceps" || m === "Triceps" ? PINK : BLUE;
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:5px 0"><tr><td width="80" style="' + font + "font-size:13px;color:" + NAVY + ';font-weight:700">' + m + '</td><td><div style="background:' + BG + ';height:10px"><div style="background:' + col + ";height:10px;width:" + Math.round((n / maxM) * 100) + '%"></div></div></td><td width="36" style="' + font + 'font-size:13px;text-align:right;color:#1D1D1D">' + n + "</td></tr></table>";
  }).join("")
    + '<div style="' + font + "font-size:12px;color:" + MUTED + ';margin-top:4px">Priorytet bloku: ramiona (różowe), cel ok. 14 serii tygodniowo na biceps i triceps.</div></div>';
  // rekordy
  if (st.prs.length) h += h3("Rekordy tygodnia") + '<div style="background:#fff;border:1px solid ' + LINE + ';padding:4px 14px">' + st.prs.slice(0, 6).map((p) => '<div style="' + font + "font-size:15px;padding:8px 0;border-bottom:1px solid " + LINE + '"><b style="color:' + NAVY + '">' + esc(p.ex) + "</b> · " + f1(p.kg) + " kg × " + p.reps + ' <span style="color:' + TEAL + ';font-weight:700">+' + f1(p.d) + " kg e1RM</span></div>").join("") + "</div>";
  // pomiary
  if (st.lastMeas) {
    const L = st.lastMeas, F = st.firstMeas;
    const k = ["arm", "forearm", "chest", "waist", "thigh", "calf"], nm = ["Ramię", "Przedramię", "Klatka", "Talia", "Udo", "Łydka"];
    h += h3("Ostatnie pomiary · " + dMM(L.data)) + '<div style="background:#fff;border:1px solid ' + LINE + ";padding:10px 14px;" + font + 'font-size:14px;color:#1D1D1D">'
      + nm.map((n, i) => {
        const l = L[k[i]], f = F ? F[k[i]] : null;
        if (l === null || l === undefined) return "";
        const diff = f !== null && f !== undefined && F.data !== L.data ? Number(l) - Number(f) : null;
        return n + " <b>" + f1(Number(l)) + "</b>" + (diff !== null ? ' <span style="color:' + MUTED + '">(' + (diff >= 0 ? "+" : "") + f1(diff) + ")</span>" : "");
      }).filter(Boolean).join(" · ") + "</div>";
  }
  h += '<div style="text-align:center;margin:24px 0 8px"><a href="' + APP_URL + '" style="' + font + "display:inline-block;background:" + NAVY + ';color:#fff;text-decoration:none;font-weight:700;padding:12px 26px;border-radius:999px">Otwórz apkę</a></div>'
    + '<div style="' + font + "text-align:center;font-size:12px;color:" + MUTED + '">Raport wysyła się w każdą niedzielę</div>';
  h += "</td></tr></table></div>";
  return h;
}

async function mail(temat, tresc) {
  const url = process.env.NOTIFY_WEBHOOK;
  if (!url) throw new Error("brak NOTIFY_WEBHOOK");
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: MAIL, temat, html: tresc, nadawca: NADAWCA }), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`mail: HTTP ${r.status}`);
}

// test = podgląd na prywatny mail (temat z dopiskiem, bez znacznika wysłania)
export async function wyslijRaport({ test = false, dzis = dzisPl() } = {}) {
  const st = await statystyki(dzis);
  await mail(temat(st) + (test ? " (podgląd)" : ""), html(st));
  if (!test) {
    await query("UPDATE raporty SET wyslano = UTC_TIMESTAMP() WHERE tydzien = ?", [st.from]);
    await setSetting("raport_wyslany", st.from);
  }
  await setSetting("raport_ostatnio", JSON.stringify({ at: new Date().toISOString(), tydzien: st.from, test, komentarz: !!(st.coach && st.coach.text) }));
  return { ok: true, tydzien: st.from, komentarz: !!(st.coach && st.coach.text) };
}

async function zadanie(d) {
  const r = await fetch(`${NOTE_URL}/api/v1/zadania`, { method: "POST", headers: { ...mostHeader(), "Content-Type": "application/json" }, body: JSON.stringify(d), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Notatki: HTTP ${r.status}`);
}

// Tło: niedziela od 21:00, raz na tydzień
export async function raportTlo() {
  if ((await getSetting("raport_wl")) !== "1") return "wyłączony";
  const dzis = dzisPl();
  if (dow(dzis) !== 0 || godzinaPl() < OD) return "nie teraz";
  const mon = poniedzialek(dzis);
  if ((await getSetting("raport_wyslany")) === mon) return "wysłany";
  const kp = `raport_proby_${mon}`;
  const proby = Number(await getSetting(kp)) || 0;
  if (proby >= 5) return "błąd";
  await setSetting(kp, proby + 1);
  try {
    await wyslijRaport({ dzis });
    if (proby) await zadanie({ akcja: "zamknij", klucz: ZADANIE }).catch(() => {});
    return "ok";
  } catch (e) {
    await logError("raport", e.message);
    if (proby + 1 >= 5) await zadanie({ akcja: "dodaj", tytul: ZADANIE, opis: String(e.message).slice(0, 60), lista: "dom", klucz: ZADANIE }).catch((x) => logError("raport", "zadanie: " + x.message));
    return "błąd";
  }
}

export async function raportStan() {
  return { wl: (await getSetting("raport_wl")) === "1", ostatnio: JSON.parse((await getSetting("raport_ostatnio")) || "null") };
}

export async function zapiszKomentarz(tydzien, komentarz, zalecenia) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tydzien || "")) || dow(tydzien) !== 1) throw new Error("tydzien_od musi być poniedziałkiem RRRR-MM-DD");
  if (!String(komentarz || "").trim()) throw new Error("pusty komentarz");
  await query(
    "INSERT INTO raporty (tydzien, wpis, komentarz, zalecenia) VALUES (?, UTC_TIMESTAMP(), ?, ?) ON DUPLICATE KEY UPDATE wpis = VALUES(wpis), komentarz = VALUES(komentarz), zalecenia = VALUES(zalecenia)",
    [tydzien, String(komentarz).trim(), String(zalecenia || "").trim()]
  );
  return one("SELECT tydzien, wpis, komentarz, zalecenia, wyslano FROM raporty WHERE tydzien = ?", [tydzien]);
}
