import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

// Service worker pod adresem bez „.js” (Cloudflare trzyma pliki .js tydzień). Treść = sw.js z repo (kopiowany przy buildzie).
const kod = fs.readFileSync(path.join(process.cwd(), "public", "sw-kod.js"), "utf8");

export function GET() {
  return new Response(kod, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store", "Service-Worker-Allowed": "/" } });
}
