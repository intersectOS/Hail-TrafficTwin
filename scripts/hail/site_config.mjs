// Writes <out>/live-config.js. With SITE_PASSWORD set, the TomTom key is encrypted with it
// (PBKDF2-SHA256 + AES-GCM) and the pages stay locked until the password is entered (site/gate.js).
//   TOMTOM_KEY=... SITE_PASSWORD=... node scripts/hail/site_config.mjs _site/live-config.js
import { writeFileSync } from "node:fs";
const [out] = process.argv.slice(2);
const key = process.env.TOMTOM_KEY || "", pass = process.env.SITE_PASSWORD || "";
const ITER = 310000;
if (!pass) {
  writeFileSync(out, `window.HAIL_LIVE = { tomtomKey: ${JSON.stringify(key)} };\n`);
} else {
  const c = globalThis.crypto, enc = new TextEncoder();
  const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
  const base = await c.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const k = await c.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const ct = new Uint8Array(await c.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(JSON.stringify({ tomtomKey: key }))));
  const b64 = (u) => Buffer.from(u).toString("base64");
  writeFileSync(out, `window.HAIL_LIVE_ENC = ${JSON.stringify({ v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) })};\n`);
}
console.log(`live-config: ${pass ? "locked with a password" : "open"}${key ? "" : " (no TomTom key)"}`);
