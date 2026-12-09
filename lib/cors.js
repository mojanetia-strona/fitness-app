// Stara apka z GitHub Pages woła ten serwer przy przenosinach; zwykłe żądania idą z tej samej domeny.
export const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
export const json = (o, status = 200) => Response.json(o, { status, headers: { ...CORS, "Cache-Control": "no-store" } });
export const options = () => new Response(null, { status: 204, headers: CORS });
