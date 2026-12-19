// Mobile walk-through of the live site: screenshots, console errors and failed requests.
import puppeteer from "puppeteer";
import fs from "fs";
const SITE = process.env.SITE || "https://intersectos.github.io/Hail-TrafficTwin/";
const OUT = "shots"; fs.mkdirSync(OUT, { recursive: true });
const log = [];
const b = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(name) {
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  p.on("console", (m) => { if (["error", "warning"].includes(m.type())) log.push(`[${name}] console.${m.type()}: ${m.text().slice(0, 300)}`); });
  p.on("pageerror", (e) => log.push(`[${name}] pageerror: ${e.message.slice(0, 300)}`));
  p.on("requestfailed", (r) => log.push(`[${name}] failed: ${r.url().replace(/key=[^&]+/, "key=K").slice(0, 200)} ${r.failure()?.errorText}`));
  p.on("response", (r) => { if (r.status() >= 400) log.push(`[${name}] HTTP ${r.status()}: ${r.url().replace(/key=[^&]+/, "key=K").slice(0, 200)}`); });
  const goto = p.goto.bind(p);
  p.goto = async (u, o) => { const r = await goto(u, o); await login(p); return r; };
  return p;
}
async function login(p) {
  if (!(await p.$(".gate input"))) return;
  if (!process.env.SITE_PASSWORD) { log.push("gate shown but no password"); return; }
  await p.type(".gate input", process.env.SITE_PASSWORD); await p.click(".gate button");
  await p.waitForSelector(".gate", { hidden: true, timeout: 15000 }).catch(() => log.push("login failed"));
  await wait(3000);
}
const shot = (p, f, full = false) => p.screenshot({ path: `${OUT}/${f}.png`, fullPage: full });
const goto0 = (p, u) => Object.getPrototypeOf(p).goto.call(p, u, { waitUntil: "networkidle2", timeout: 60000 });
const step = async (n, fn) => { try { await fn(); log.push(`OK ${n}`); } catch (e) { log.push(`FAIL ${n}: ${e.message.slice(0, 300)}`); } };

await step("gate", async () => { const p = await page("gate"); await goto0(p, SITE); await wait(2000); await shot(p, "00-gate"); log.push("gate visible: " + !!(await p.$(".gate"))); });
await step("index", async () => { const p = await page("index"); await p.goto(SITE, { waitUntil: "networkidle2", timeout: 60000 }); await wait(3000); await shot(p, "01-index-top"); for (let i = 1; i <= 6; i++) { await p.evaluate((k) => scrollTo(0, k * 800), i); await wait(700); await shot(p, `02-index-${i}`); }
  log.push("index overflow: " + await p.evaluate(() => document.documentElement.scrollWidth + " vs " + innerWidth)); });
await step("try", async () => { const p = await page("try"); await p.goto(SITE + "try.html", { waitUntil: "networkidle2", timeout: 90000 }); await wait(8000); await shot(p, "03-try");
  log.push("try text: " + (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 600)); });
await step("actual", async () => { const p = await page("actual"); await p.goto(SITE + "actual.html", { waitUntil: "networkidle2", timeout: 60000 }); await wait(5000); await shot(p, "04-actual"); await shot(p, "05-actual-full", true);
  const live = await p.$$eval("button", (bs) => { const x = bs.find((b) => b.textContent.trim() === "الآن"); if (x) { x.click(); return true; } return false; });
  log.push("actual live button: " + live); await wait(9000); await shot(p, "06-actual-live"); });
await step("whatif", async () => { const p = await page("whatif"); await p.goto(SITE + "whatif.html?probe", { waitUntil: "networkidle2", timeout: 90000 }); await wait(9000); await shot(p, "07-whatif");
  log.push("whatif status: " + await p.$eval("#engine-status", (e) => e.textContent));
  const xy = await p.evaluate(() => window.__wiProbe ? window.__wiProbe(35970) : null); log.push("probe " + JSON.stringify(xy));
  await wait(4000); await shot(p, "08-whatif-zoom");
  if (xy) { await p.mouse.click(xy[0], xy[1]); await wait(3000); await shot(p, "09-whatif-picked");
    log.push("picked: " + await p.$eval("#st-name", (e) => e.textContent) + " | " + await p.$eval("#st-now", (e) => e.hidden + " " + e.textContent));
    await p.evaluate(() => document.querySelector('#ev-hour .chip[data-v="7"]')?.click()); await p.click("#go"); await wait(8000); await shot(p, "10-whatif-result");
    log.push("result: " + await p.$eval("#r-head", (e) => e.textContent)); log.push("kpi: " + (await p.$$eval(".kpis b", (es) => es.map((e) => e.textContent))).join(" | "));
    await p.evaluate(() => document.querySelector("#sheet").scrollTo(0, 9999)); await wait(800); await shot(p, "11-whatif-result-bottom");
    await p.evaluate(() => document.querySelector("#r-go").click()); await wait(500); log.push("sent: " + await p.$eval("#r-sent", (e) => e.textContent)); }
  await p.evaluate(() => document.querySelector("#r-new")?.click()); await wait(800); await shot(p, "11b-whatif-pick");
  log.push("presets: " + await p.$$eval("#presets .chip", (es) => es.map((e) => e.textContent).join(" | ")));
  await p.evaluate(() => document.querySelector("#presets .chip:nth-child(2)")?.click()); await wait(3000);
  log.push("preset picked: " + await p.$eval("#st-name", (e) => e.textContent));
  await p.evaluate(() => document.querySelector('#ev-type .chip[data-v="motorcade"]').click()); await p.click("#go"); await wait(6000); await shot(p, "11c-whatif-motorcade");
  log.push("motorcade: " + await p.$eval("#r-head", (e) => e.textContent));
  await p.evaluate(() => document.querySelector("#r-new")?.click()); await wait(800);
  });
await step("motorcade", async () => { const p = await page("mc"); await p.goto(SITE + "whatif.html", { waitUntil: "networkidle2", timeout: 90000 }); await wait(8000);
  await p.evaluate(() => document.querySelector('.mode[data-m="mc"]').click()); await wait(800);
  await p.evaluate(() => document.querySelector('[data-p="airport-a"]').click()); await wait(2500);
  await p.evaluate(() => document.querySelector('[data-p="centre-b"]').click()); await wait(2500);
  log.push("mc points: " + await p.$eval("#mc-a", (e) => e.textContent) + " -> " + await p.$eval("#mc-b", (e) => e.textContent));
  await p.evaluate(() => document.querySelector('#mc-hour .chip[data-v="7"]')?.click()); await wait(300);
  await shot(p, "16-mc-setup");
  await p.evaluate(() => document.querySelector("#mc-go").click());
  await p.waitForFunction(() => !document.querySelector("#s-mcr").hidden || /تعذّر|ما لقينا/.test(document.querySelector("#mc-status").textContent), { timeout: 90000 }).catch(() => log.push("plan timeout"));
  await wait(2000); await shot(p, "17-mc-plan");
  await p.evaluate(() => document.querySelector("#mr-go").click()); await wait(500);
  log.push("plan: " + await p.$eval("#mr-head", (e) => e.textContent) + " | status " + await p.$eval("#mc-status", (e) => e.textContent));
  log.push("sched rows: " + await p.$$eval("#mr-sched tr", (r) => r.length));
  await p.evaluate(() => document.querySelector("#sheet").scrollTo(0, 600)); await wait(600); await shot(p, "18-mc-sched");
  await p.evaluate(() => document.querySelector('.mode[data-m="rain"]')?.click());
  await p.evaluate(() => { document.querySelector("#mr-edit").click(); }); await wait(500);
  await p.evaluate(() => document.querySelector('.mode[data-m="rain"]').click()); await wait(1500); await shot(p, "19-rain-panel");
  log.push("wx: " + await p.$eval("#wx-card", (e) => e.textContent.slice(0, 200)));
  await p.evaluate(() => document.querySelector("#flood-go").click()); await wait(9000); await shot(p, "20-flood");
  log.push("flood: " + await p.$eval("#r-head", (e) => e.textContent)); });
await step("multi", async () => { const p = await page("multi"); await p.goto(SITE + "whatif.html", { waitUntil: "networkidle2", timeout: 90000 }); await wait(8000);
  await p.evaluate(() => document.querySelector("#presets .chip:nth-child(1)").click()); await wait(2500);
  await p.evaluate(() => document.querySelector("#add-pt").click()); await wait(500);
  await p.evaluate(() => document.querySelector("#presets .chip:nth-child(3)").click()); await wait(2500);
  log.push("points: " + await p.$eval("#ev-points", (e) => e.textContent));
  await p.evaluate(() => document.querySelector("#go").click()); await wait(9000); await shot(p, "21-multi");
  log.push("multi: " + await p.$eval("#r-title", (e) => e.textContent) + " | " + await p.$eval("#r-head", (e) => e.textContent)); });
await step("pitch", async () => { const p = await page("pitch"); await p.goto(SITE + "pitch.html", { waitUntil: "networkidle2", timeout: 60000 }); await wait(2500);
  for (let i = 0; i < 13; i++) { await shot(p, `30-pitch-${String(i + 1).padStart(2, "0")}`); await p.keyboard.press("ArrowLeft"); await wait(1500); }
  log.push("pitch overflow: " + await p.evaluate(() => [...document.querySelectorAll(".slide")].map((s) => s.scrollHeight > s.clientHeight ? 1 : 0).join(""))); });
await step("pitch-desktop", async () => { const p = await page("pitchd"); await p.setViewport({ width: 1440, height: 900 }); await p.goto(SITE + "pitch.html#6", { waitUntil: "networkidle2", timeout: 60000 }); await wait(2500); await shot(p, "31-pitch-desk-6");
  await p.evaluate(() => document.querySelector('[data-mc="full"]').click()); await wait(1500); await shot(p, "32-pitch-desk-6-full");
  await p.goto(SITE + "pitch.html#4", { waitUntil: "networkidle2" }); await wait(2000); await shot(p, "33-pitch-desk-4"); await p.goto(SITE + "pitch.html#1", { waitUntil: "networkidle2" }); await wait(2500); await shot(p, "34-pitch-desk-1"); });
await step("ops", async () => { const p = await page("ops"); await p.goto(SITE + "ops.html", { waitUntil: "networkidle2", timeout: 60000 }); await wait(6000); await shot(p, "40-ops");
  log.push("ops plans: " + await p.$$eval(".plan", (e) => e.length));
  await p.evaluate(() => document.querySelector(".plan").click()); await wait(1500); await shot(p, "41-ops-sel");
  await p.evaluate(() => document.querySelector('.plan.sel [data-a="approve"]').click()); await wait(500);
  await p.type("#dlg-name", "وكيل الإمارة (تجربة)"); await p.click("#dlg-ok"); await wait(2500); await shot(p, "42-ops-approved");
  log.push("ops banner: " + await p.$eval("#obanner", (e) => e.textContent));
  const d = await page("opsd"); await d.setViewport({ width: 1920, height: 1080 }); await d.goto(SITE + "ops.html", { waitUntil: "networkidle2", timeout: 60000 }); await wait(6000); await shot(d, "43-ops-wall"); });
await step("viewer", async () => { const p = await page("viewer"); await p.goto(SITE + "viewer/", { waitUntil: "networkidle2", timeout: 90000 }); await wait(8000); await shot(p, "13-viewer"); });
await step("desktop", async () => { const p = await page("desk"); await p.setViewport({ width: 1440, height: 900 }); await p.goto(SITE + "whatif.html", { waitUntil: "networkidle2", timeout: 90000 }); await wait(8000); await shot(p, "14-whatif-desktop");
  await p.goto(SITE, { waitUntil: "networkidle2" }); await wait(2000); await shot(p, "15-index-desktop"); });
fs.writeFileSync(`${OUT}/log.txt`, log.join("\n") + "\n");
await b.close();
