import { checkMost } from "@/lib/most";
import { wyslijLustro, zArkusza } from "@/lib/arkusz";
import { cateringTlo } from "@/lib/catering";
import { raportTlo } from "@/lib/raport";
import { logError } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Tło: budzone przez Notatki (ich /api/v1/tlo, które CRM woła co 2 min). Lustro do arkusza i świeże dane z arkusza.
export async function POST(req) {
  if (!checkMost(req)) return Response.json({ blad: "Brak dostępu" }, { status: 401 });
  const out = {};
  for (const [k, f] of [["catering", cateringTlo], ["raport", raportTlo], ["lustro", wyslijLustro], ["arkusz", () => zArkusza()]]) {
    try {
      out[k] = (await f()) || "ok";
    } catch (e) {
      out[k] = "błąd";
      await logError("tło " + k, e.message);
    }
  }
  return Response.json({ ok: true, ...out });
}
