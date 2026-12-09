import { WERSJA } from "@/lib/wersja";

export const dynamic = "force-dynamic";

// Wersja (commit) i start procesu: pozwala sprawdzić, czy deploy już wszedł (bez danych, bez logowania)
const started = new Date().toISOString();

export function GET() {
  return Response.json({ ok: true, time: new Date().toISOString(), version: WERSJA, started });
}
