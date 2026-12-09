import crypto from "node:crypto";
import { keys } from "./keys";

// AES-256-GCM. Format: v1:iv:tag:dane (base64)
export function encrypt(text) {
  if (text === null || text === undefined || text === "") return null;
  const key = Buffer.from(keys().enc, "base64");
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(String(text), "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decrypt(payload) {
  if (!payload) return null;
  const [v, iv, tag, data] = payload.split(":");
  if (v !== "v1") return null;
  const key = Buffer.from(keys().enc, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}
