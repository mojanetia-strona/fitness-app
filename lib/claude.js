import { getSetting, setSetting, logError } from "./settings";

// Claude na serwerze (09.12.2026, zamiast estimate_/aiEan_/offFetch_ w Kod.gs): szacowanie posiłków ze słów i produkty po kodzie EAN.
// Klucz wpisuje Łukasz w apce (Ustawienia → Claude, `claude_key` szyfrowany), model `claude_model` (domyślnie jak w Apps Script).
// Bez klucza serwer przekazuje te akcje do Apps Script jak dotąd.
const MODEL = "claude-sonnet-5-5";
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

export const claudeKey = () => getSetting("claude_key", true);

export async function claudeCall(body, ms = 90000) {
  const key = await claudeKey();
  if (!key) throw new Error("Brak klucza API Claude (Ustawienia → Claude)");
  const model = (await getSetting("claude_model")) || MODEL;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ model, ...body }),
    signal: AbortSignal.timeout(ms),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error("Claude API: " + (j.error?.message || "błąd " + r.status));
    e.status = r.status;
    throw e;
  }
  return j;
}

// tool_use z odpowiedzi, zapasowo JSON z tekstu
function wynik(j, name) {
  let tu = (j.content || []).find((c) => c.type === "tool_use" && (!name || c.name === name));
  if (!tu) {
    const txt = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    const m = txt.match(/\{[\s\S]*\}/);
    try {
      if (m) tu = { input: JSON.parse(m[0]) };
    } catch {}
  }
  return tu?.input || null;
}

// ---------- posiłek opisany słownie (estimate_) ----------
const ESTIMATE_TOOL = {
  name: "zapisz_posilek",
  description: "Zapisuje oszacowane wartości odżywcze posiłku, osobno dla każdego składnika.",
  input_schema: {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: 'Krótka polska nazwa pozycji, np. "Burger wołowy"' },
            grams: { type: "number", description: "Gramatura całej porcji w gramach" },
            kcal: { type: "number", description: "Kalorie całej porcji" },
            protein: { type: "number", description: "Białko w gramach dla całej porcji" },
            carbs: { type: "number", description: "Węglowodany w gramach dla całej porcji" },
            fat: { type: "number", description: "Tłuszcz w gramach dla całej porcji" },
          },
          required: ["name", "grams", "kcal", "protein", "carbs", "fat"],
        },
      },
      note: { type: "string", description: "Jedno krótkie zdanie po polsku o przyjętych założeniach" },
    },
    required: ["items"],
  },
};
const ESTIMATE_SYSTEM =
  "Jesteś dietetykiem. Szacujesz kalorie i makroskładniki posiłków opisanych słownie po polsku. " +
  "Rozbij posiłek na sensowne pozycje (np. burger i frytki osobno; napój osobno). " +
  "Gdy podano gramaturę, użyj jej dokładnie dla tej pozycji. Gdy jej brak, przyjmij typową polską porcję " +
  "(np. frytki z fast foodu: mała ok. 80 g, średnia ok. 115 g, duża ok. 150 g). " +
  "Dania z restauracji i fast foodu szacuj realistycznie, z tłuszczem ze smażenia i sosami. " +
  "Wartości podawaj dla całej porcji, nie na 100 g. Zawsze odpowiadaj wyłącznie wywołaniem narzędzia zapisz_posilek.";

export async function estimate(text) {
  text = String(text || "").trim().slice(0, 600);
  if (!text) return { ok: false, error: "Pusty opis posiłku" };
  let j;
  try {
    j = await claudeCall({ max_tokens: 1024, system: ESTIMATE_SYSTEM, tools: [ESTIMATE_TOOL], tool_choice: { type: "auto" }, messages: [{ role: "user", content: text }] });
  } catch (e) {
    await logError("claude estimate", e.message);
    return { ok: false, error: e.message };
  }
  const inp = wynik(j, "zapisz_posilek");
  if (!inp?.items?.length) return { ok: false, error: "Claude nie zwrócił wyniku. Opisz posiłek dokładniej." };
  const items = inp.items
    .map((x) => ({ name: String(x.name || "").slice(0, 80), g: Math.round(Number(x.grams) || 0), kcal: Math.round(Number(x.kcal) || 0), p: r1(x.protein), c: r1(x.carbs), f: r1(x.fat) }))
    .filter((x) => x.name);
  return { ok: true, items, note: String(inp.note || "").slice(0, 200) };
}

// ---------- produkt po kodzie EAN (offFetch_, aiEan_) ----------
export async function offFetch(code) {
  for (const h of ["https://world.openfoodfacts.org", "https://pl.openfoodfacts.org"]) {
    try {
      const r = await fetch(`${h}/api/v2/product/${code}.json?fields=product_name,product_name_pl,brands,nutriments,serving_quantity,product_quantity`, {
        headers: { "User-Agent": "ZelaznyDziennik/2.0 (glowadzkilukasz@gmail.com)" },
        signal: AbortSignal.timeout(15000),
      });
      if (r.status !== 200) continue;
      const j = await r.json();
      if (j.status !== 1 || !j.product) return null;
      const P = j.product, n = P.nutriments || {};
      const name = [P.brands && String(P.brands).split(",")[0], P.product_name_pl || P.product_name].filter(Boolean).join(" ").trim();
      let kcal = n["energy-kcal_100g"] != null ? Number(n["energy-kcal_100g"]) : n["energy-kj_100g"] != null ? n["energy-kj_100g"] / 4.184 : n["energy_100g"] != null ? n["energy_100g"] / 4.184 : null;
      if (kcal === null || isNaN(kcal)) return { name };
      return { name: name || "Produkt " + code, per100: { kcal, p: Number(n.proteins_100g) || 0, c: Number(n.carbohydrates_100g) || 0, f: Number(n.fat_100g) || 0 }, pkg: Number(P.product_quantity) || null, srv: Number(P.serving_quantity) || null };
    } catch {}
  }
  return null;
}

const EAN_TOOL = {
  name: "zapisz_produkt",
  description: "Zapisuje znaleziony produkt i jego wartości odżywcze na 100 g (lub 100 ml).",
  input_schema: {
    type: "object",
    properties: {
      found: { type: "boolean", description: "true tylko gdy znaleziono ten konkretny produkt (ten kod EAN) i jego tabelę wartości odżywczych" },
      name: { type: "string", description: 'Marka i nazwa produktu po polsku, np. "Piątnica Skyr naturalny"' },
      kcal: { type: "number" },
      protein: { type: "number" },
      carbs: { type: "number" },
      fat: { type: "number" },
      package_g: { type: "number", description: "Masa lub objętość całego opakowania w g/ml, jeśli znana" },
    },
    required: ["found"],
  },
};

export async function aiEan(code, hint) {
  const msgs = [
    {
      role: "user",
      content:
        "Kod kreskowy EAN: " + code + (hint ? " (prawdopodobnie: " + hint + ")" : "") + ". Produkt kupiony w Polsce. " +
        "Znajdź w internecie, jaki to produkt, i jego wartości odżywcze na 100 g (dla napojów na 100 ml) z etykiety: kalorie, białko, węglowodany, tłuszcz. " +
        "Szukaj po samym kodzie i po nazwie (sklepy internetowe, strony producentów, bazy produktów). Na koniec wywołaj zapisz_produkt. Jeśli nie masz pewności co do produktu, ustaw found=false.",
    },
  ];
  const tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }, EAN_TOOL];
  for (let turn = 0; turn < 4; turn++) {
    let j;
    try {
      j = await claudeCall({ max_tokens: 2048, tools, messages: msgs }, 120000);
    } catch (e) {
      await logError("claude ean", e.message);
      return { error: e.message };
    }
    const tu = (j.content || []).find((c) => c.type === "tool_use" && c.name === "zapisz_produkt");
    if (tu) {
      const x = tu.input || {};
      if (!x.found || x.kcal == null) return { error: "nie znaleziono" };
      return { name: String(x.name || "Produkt " + code).slice(0, 90), per100: { kcal: Number(x.kcal) || 0, p: Number(x.protein) || 0, c: Number(x.carbs) || 0, f: Number(x.fat) || 0 }, pkg: Number(x.package_g) || null, srv: null };
    }
    if (j.stop_reason === "pause_turn") {
      msgs.push({ role: "assistant", content: j.content });
      continue;
    }
    return { error: "nie znaleziono" };
  }
  return { error: "nie znaleziono" };
}

// ---------- ustawienia ----------
export async function claudeStan() {
  return { ustawiony: !!(await claudeKey()), model: (await getSetting("claude_model")) || MODEL, test: JSON.parse((await getSetting("claude_test")) || "null") };
}

export async function claudeZapisz(klucz) {
  klucz = String(klucz || "").trim();
  if (!/^sk-ant-/.test(klucz)) return { ok: false, error: "To nie wygląda na klucz API Claude (zaczyna się od sk-ant-)." };
  const stary = await getSetting("claude_key");
  await setSetting("claude_key", klucz, true);
  const t = await estimate("banan 120 g");
  if (!t.ok) {
    await setSetting("claude_key", stary === null ? null : stary); // zły klucz: wraca poprzedni (zapisany już zaszyfrowany)
    return { ok: false, error: "Test nie przeszedł: " + t.error };
  }
  await setSetting("claude_test", JSON.stringify({ at: new Date().toISOString(), kcal: t.items[0]?.kcal }));
  return { ok: true, kcal: t.items[0]?.kcal };
}
