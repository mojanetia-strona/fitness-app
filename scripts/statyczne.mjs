// Przed buildem: apka z katalogu głównego repo (ta sama, co na GitHub Pages) trafia do public/.
// Service worker wydawany pod /sw (app/sw/route.js), bo pliki .js Cloudflare trzyma długo w pamięci.
import fs from "node:fs";
fs.mkdirSync("public", { recursive: true });
for (const f of ["manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"]) fs.copyFileSync(f, `public/${f}`);
const html = fs.readFileSync("index.html", "utf8").replace("register('sw.js'", "register('sw'");
if (!html.includes("register('sw'")) throw new Error("index.html: nie znalazłem rejestracji service workera");
fs.writeFileSync("public/index.html", html);
fs.copyFileSync("sw.js", "public/sw-kod.js");
fs.writeFileSync("public/robots.txt", "User-agent: *\nDisallow: /\n");
console.log("statyczne: skopiowane do public/");
