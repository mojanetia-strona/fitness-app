import fs from "node:fs";
import path from "node:path";

// Wersja wdrożenia (krótki sha z .git)
function commit() {
  try {
    const dir = path.join(process.cwd(), ".git");
    const head = fs.readFileSync(path.join(dir, "HEAD"), "utf8").trim();
    if (!head.startsWith("ref:")) return head.slice(0, 7);
    const ref = head.slice(5).trim();
    const f = path.join(dir, ref);
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim().slice(0, 7);
    const packed = fs.readFileSync(path.join(dir, "packed-refs"), "utf8");
    return (packed.split("\n").find((l) => l.endsWith(` ${ref}`)) || "").slice(0, 7) || null;
  } catch {
    return process.env.GIT_SHA?.slice(0, 7) || null;
  }
}
export const WERSJA = commit();
