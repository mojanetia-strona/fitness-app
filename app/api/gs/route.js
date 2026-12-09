import { after } from "next/server";
import crypto from "node:crypto";
import { json, options } from "@/lib/cors";
import { handle, pullAll, dietRange, gymRecent, getProduct, saveProduct } from "@/lib/dane";
import { gsConfig, gsGet, gsPost, doLustra, wyslijLustro, zArkusza } from "@/lib/arkusz";
import { getSetting, logError } from "@/lib/settings";
import { tx } from "@/lib/db";
import { cateringTeraz, cateringStan, cateringZapisz } from "@/lib/catering";
import { raportStan, wyslijRaport } from "@/lib/raport";
import { mcpAdres } from "@/lib/lacznik";
import { claudeKey, estimate, offFetch, aiEan, claudeStan, claudeZapisz } from "@/lib/claude";
import { wgrajBadania } from "@/lib/badania";
import { setSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// API apki: te same akcje i odpowiedzi co dawny Apps Script (?action=…, POST {token, items}). Token = token apki.
async function sprawdz(token) {
  const cfg = await gsConfig();
  if (!cfg) return { blad: "Apka nie jest jeszcze przeniesiona na serwer" };
  const a = Buffer.from(String(token || "")), b = Buffer.from(cfg.token);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? { cfg } : { blad: "Zły token" };
}
const wTle = (f) => after(() => f().catch((e) => logError("tło", e.message)));

export const OPTIONS = options;

export async function GET(req) {
  const p = Object.fromEntries(new URL(req.url).searchParams);
  const s = await sprawdz(p.token);
  if (s.blad) return json({ ok: false, error: s.blad });
  try {
    if (p.action === "ping" || !p.action) return json({ ok: true, name: "Żelazny Dziennik (trening.ldesk.pl)" });
    if (p.action === "pull") {
      wTle(() => zArkusza());
      return json({ ok: true, ...(await pullAll()), ...(await dietRange("", "")) });
    }
    if (p.action === "diet") {
      wTle(() => zArkusza());
      return json({ ok: true, ...(await dietRange(p.from || "", p.to || "")), gym: await gymRecent() });
    }
    if (p.action === "kv") return json({ ok: true, ...(await cateringStan()) });
    if (p.action === "claude") return json({ ok: true, ...(await claudeStan()) });
    if (p.action === "raport") return json({ ok: true, ...(await raportStan()), lacznik: await mcpAdres() });
    if (p.action === "snapshot") return json({ ok: true, snapshot: JSON.parse((await getSetting("snapshot")) || "null") });
    // reszta (Skróty: daily, gym, phone; dom) na razie jak dawniej w Apps Script
    const { token, ...rest } = p;
    return json(await gsGet(rest, 60000, s.cfg));
  } catch (e) {
    await logError("gs GET " + p.action, e.message);
    return json({ ok: false, error: e.message });
  }
}

export async function POST(req) {
  let body;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return json({ ok: false, error: "Złe dane" });
  }
  const s = await sprawdz(body.token);
  if (s.blad) return json({ ok: false, error: s.blad });
  try {
    if (body.action === "ean") {
      const code = String(body.code || "").replace(/\D/g, "");
      const mam = code && (await getProduct(code));
      if (mam) return json({ ok: true, product: mam });
      if (!(await claudeKey())) {
        const j = await gsPost({ action: "ean", code }, 90000, s.cfg);
        if (j.ok && j.product?.per100) await tx((q) => saveProduct(q, code, j.product, j.product.src || "arkusz"));
        return json(j);
      }
      // jak eanLookup_ w Kod.gs: baza produktów → Open Food Facts → Claude z wyszukiwarką
      if (!code) return json({ ok: false, error: "Brak kodu" });
      const off = await offFetch(code);
      if (off?.per100) {
        await tx((q) => saveProduct(q, code, off, "Open Food Facts"));
        return json({ ok: true, product: { ...off, src: "Open Food Facts" } });
      }
      const hint = off?.name || "";
      const ai = await aiEan(code, hint);
      if (ai?.per100) {
        await tx((q) => saveProduct(q, code, ai, "Claude (internet)"));
        return json({ ok: true, product: { ...ai, src: "Claude (internet)" } });
      }
      return json({ ok: true, product: null, hint, note: ai?.error || "" });
    }
    if (body.action === "kvZapisz") return json(await cateringZapisz(body.email, body.haslo));
    if (body.action === "kvTeraz") return json(await cateringTeraz());
    if (body.action === "raportPodglad") return json(await wyslijRaport({ test: true }));
    if (body.action === "raportWl") {
      await setSetting("raport_wl", body.wl ? "1" : "0");
      return json({ ok: true, ...(await raportStan()) });
    }
    if (body.action === "estimate") return json((await claudeKey()) ? await estimate(body.text) : await gsPost({ action: "estimate", text: body.text }, 60000, s.cfg));
    if (body.action === "claudeZapisz") return json(await claudeZapisz(body.klucz));
    if (body.action === "labsUpload") {
      if (!(await claudeKey())) return json({ ok: false, error: "Najpierw wpisz klucz Claude w Ustawieniach." });
      return json(await wgrajBadania(body.pliki));
    }
    if (body.action === "labsScan") {
      const j = await gsPost({ action: "labsScan" }, 290000, s.cfg);
      wTle(() => zArkusza(true));
      return json(j);
    }
    const done = [], errors = [], ok = [];
    for (const it of body.items || []) {
      try {
        await handle(it);
        done.push(it.qid);
        ok.push(it);
      } catch (e) {
        errors.push(it.qid + ": " + e.message);
      }
    }
    if (errors.length) await logError("zapis", errors.join("; "));
    await doLustra(ok);
    wTle(wyslijLustro);
    return json({ ok: true, done, errors });
  } catch (e) {
    await logError("gs POST", e.message);
    return json({ ok: false, error: e.message });
  }
}
