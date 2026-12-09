import { tx, query } from "./db";
import { getSetting, setSetting, logError } from "./settings";
import { saveCatering, dzisPl } from "./dane";
import { doLustra, wyslijLustro } from "./arkusz";
import { mostHeader, NOTE_URL } from "./most";

// Catering Kuchnia Vikinga (09.12.2026, zamiast Make 8119069): logowanie do panelu klienta, menu dostaw od dziś do +7 dni.
// Dane logowania wpisuje Łukasz w apce (Ustawienia → Catering), szyfrowane (kv_email, kv_haslo). Codziennie od 6:17 z tła
// i przyciskiem w apce. Błąd = mail na prywatny + zadanie „Naprawić: catering KV” w Notatkach (raz dziennie), udany przebieg je odhacza.
const KV = "https://panel.kuchniavikinga.pl";
const OD = "06:17";
const MAIL = "glowadzkilukasz@gmail.com";
const ZADANIE = "Naprawić: catering KV";
const godzinaPl = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" }).format(new Date());
const dataPl = (d) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date(d));
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

function sesja() {
  const jar = {};
  const zbierz = (r) => {
    for (const c of r.headers.getSetCookie?.() || []) {
      const [nv] = c.split(";");
      const i = nv.indexOf("=");
      if (i > 0) jar[nv.slice(0, i).trim()] = nv.slice(i + 1).trim();
    }
  };
  const naglowki = (extra = {}) => ({
    "X-Launcher-Type": "BROWSER_PANEL",
    Accept: "application/json",
    ...(jar["XSRF-TOKEN"] ? { "X-XSRF-TOKEN": decodeURIComponent(jar["XSRF-TOKEN"]) } : {}),
    Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "),
    ...extra,
  });
  return {
    async get(path) {
      const r = await fetch(KV + path, { headers: naglowki(), signal: AbortSignal.timeout(30000) });
      zbierz(r);
      if (!r.ok) throw new Error(`KV ${path}: HTTP ${r.status}`);
      return r.json();
    },
    async start() {
      const r = await fetch(KV + "/api/open/feature-flags", { headers: naglowki(), signal: AbortSignal.timeout(30000) });
      zbierz(r);
    },
    async login(email, haslo) {
      const r = await fetch(KV + "/api/auth/login", {
        method: "POST",
        headers: naglowki({ "Content-Type": "application/x-www-form-urlencoded" }),
        body: new URLSearchParams({ username: email, password: haslo }),
        redirect: "manual",
        signal: AbortSignal.timeout(30000),
      });
      zbierz(r);
      if (r.status === 401 || r.status === 403) throw new Error("KV: złe dane logowania");
      if (r.status >= 400) throw new Error(`KV logowanie: HTTP ${r.status}`);
    },
  };
}

export async function pobierzCatering() {
  const email = await getSetting("kv_email");
  const haslo = await getSetting("kv_haslo", true);
  if (!email || !haslo) throw new Error("brak danych logowania do panelu KV (Ustawienia → Catering)");
  const s = sesja();
  await s.start();
  await s.login(email, haslo);
  const ids = await s.get("/api/company/customer/order/active-ids");
  const dzis = dzisPl();
  const koniec = dataPl(Date.now() + 7 * 864e5);
  const dni = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    const o = await s.get(`/api/company/customer/order/${id}`);
    const diet = [o?.diet?.dietName, o?.diet?.calories ? o.diet.calories + " kcal" : ""].filter(Boolean).join(", ").trim();
    for (const d of o?.deliveries || []) {
      if (d.deleted === true || String(d.deleted) === "true") continue;
      const data = dataPl(d.date);
      if (data < dzis || data > koniec) continue;
      const menu = await s.get(`/api/company/general/menus/delivery/${d.deliveryId}/new`);
      const meals = (menu?.deliveryMenuMeal || [])
        .filter((x) => (Number(x.amount) || 0) > 0)
        .sort((a, b) => (a.mealPriority || 0) - (b.mealPriority || 0))
        .map((x) => ({ meal: String(x.mealName || "").toUpperCase(), name: x.menuMealName, kcal: r1(x.nutrition?.calories), p: r1(x.nutrition?.protein), c: r1(x.nutrition?.carbohydrate), f: r1(x.nutrition?.fat) }));
      if (meals.length) dni.push({ date: data, diet: diet || null, meals });
    }
  }
  const items = [];
  for (const d of dni) {
    await tx((q) => saveCatering(q, d));
    items.push({ qid: "kv" + d.date, type: "catering", data: d });
  }
  await doLustra(items);
  await wyslijLustro();
  await setSetting("kv_ostatnio", JSON.stringify({ at: new Date().toISOString(), dni: dni.length, posilki: dni.reduce((a, d) => a + d.meals.length, 0) }));
  return { dni: dni.length };
}

async function zadania(d) {
  const r = await fetch(`${NOTE_URL}/api/v1/zadania`, { method: "POST", headers: { ...mostHeader(), "Content-Type": "application/json" }, body: JSON.stringify(d), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Notatki: HTTP ${r.status}`);
}

async function awaria(e) {
  await logError("catering", e.message);
  const klucz = `kv_awaria_${dzisPl()}`;
  if (await getSetting(klucz)) return;
  await setSetting(klucz, "1");
  try {
    await zadania({ akcja: "dodaj", tytul: ZADANIE, opis: String(e.message).slice(0, 60), lista: "dom", klucz: ZADANIE });
  } catch (x) {
    await logError("catering", "zadanie: " + x.message);
  }
  try {
    const url = process.env.NOTIFY_WEBHOOK;
    if (url) await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: MAIL, temat: "PRYWATNE - Żelazny Dziennik: catering KV nie pobrany", tresc: `Nie udało się pobrać menu z panelu Kuchni Vikinga.\n\n${e.message}\n\nW apce: Ustawienia → Catering → Pobierz teraz.` }), signal: AbortSignal.timeout(30000) });
  } catch {}
}

// Ręcznie z apki albo z tła; sukces zamyka zadanie naprawy
export async function cateringTeraz() {
  try {
    const r = await pobierzCatering();
    try {
      await zadania({ akcja: "zamknij", klucz: ZADANIE });
    } catch {}
    return { ok: true, ...r };
  } catch (e) {
    await awaria(e);
    return { ok: false, error: e.message };
  }
}

// Tło: raz dziennie od 6:17, gdy są dane logowania
export async function cateringTlo() {
  if (!(await getSetting("kv_email"))) return "brak danych";
  const dzis = dzisPl();
  if (godzinaPl() < OD || (await getSetting("kv_dzien")) === dzis) return "nie teraz";
  await setSetting("kv_dzien", dzis);
  return (await cateringTeraz()).ok ? "ok" : "błąd";
}

export async function cateringStan() {
  return { ustawione: !!(await getSetting("kv_email")), email: (await getSetting("kv_email")) || "", ostatnio: JSON.parse((await getSetting("kv_ostatnio")) || "null") };
}

export async function cateringZapisz(email, haslo) {
  email = String(email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !haslo) return { ok: false, error: "Podaj e-mail i hasło do panelu KV" };
  await setSetting("kv_email", email);
  await setSetting("kv_haslo", String(haslo), true);
  return cateringTeraz();
}
