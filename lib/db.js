import mysql from "mysql2/promise";
import { runMigrations } from "./migrations";

// Baza MySQL na tym samym serwerze (DATABASE_URL). Czasy w UTC, daty dzienne jako tekst RRRR-MM-DD.
const g = globalThis;

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Brak zmiennej DATABASE_URL");
  const p = mysql.createPool({ uri: url, connectionLimit: 5, waitForConnections: true, charset: "utf8mb4", timezone: "Z", dateStrings: ["DATE"], supportBigNumbers: true, bigNumberStrings: false, decimalNumbers: true });
  p.pool.on("connection", (conn) => conn.query("SET time_zone = '+00:00'"));
  return p;
}
export function pool() {
  if (!g.__trPool) g.__trPool = createPool();
  return g.__trPool;
}
async function ready() {
  if (!g.__trMigrated) g.__trMigrated = runMigrations(pool()).catch((e) => { g.__trMigrated = null; throw e; });
  return g.__trMigrated;
}
export async function query(sql, params = []) {
  await ready();
  const [rows] = await pool().query(sql, params);
  return rows;
}
export async function one(sql, params = []) {
  return (await query(sql, params))[0] || null;
}
export async function tx(fn) {
  await ready();
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const r = await fn(async (sql, params = []) => (await conn.query(sql, params))[0]);
    await conn.commit();
    return r;
  } catch (e) {
    await conn.rollback().catch(() => {});
    throw e;
  } finally {
    conn.release();
  }
}
