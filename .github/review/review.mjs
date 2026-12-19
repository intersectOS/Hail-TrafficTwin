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
    await p.evaluate(() => document.querySelector("#sheet").scrollTo(0, 9999)); await wait(800); await shot(p, "11-whatif-result-bottom"); }
  await p.evaluate(() => document.querySelector("#r-new")?.click()); await wait(800); await shot(p, "11b-whatif-pick");
  log.push("presets: " + await p.$$eval("#presets .chip", (es) => es.map((e) => e.textContent).join(" | ")));
  await p.evaluate(() => document.querySelector("#presets .chip:nth-child(2)")?.click()); await wait(3000);
  log.push("preset picked: " + await p.$eval("#st-name", (e) => e.textContent));
  await p.evaluate(() => document.querySelector('#ev-type .chip[data-v="motorcade"]').click()); await p.click("#go"); await wait(6000); await shot(p, "11c-whatif-motorcade");
  log.push("motorcade: " + await p.$eval("#r-head", (e) => e.textContent));
  await p.evaluate(() => document.querySelector("#r-new")?.click()); await wait(800);
  await p.evaluate(() => document.querySelector('[data-city="rain"]').click()); await wait(6000); await shot(p, "12-whatif-rain");
  log.push("rain: " + await p.$eval("#r-head", (e) => e.textContent)); });
await step("viewer", async () => { const p = await page("viewer"); await p.goto(SITE + "viewer/", { waitUntil: "networkidle2", timeout: 90000 }); await wait(8000); await shot(p, "13-viewer"); });
await step("desktop", async () => { const p = await page("desk"); await p.setViewport({ width: 1440, height: 900 }); await p.goto(SITE + "whatif.html", { waitUntil: "networkidle2", timeout: 90000 }); await wait(8000); await shot(p, "14-whatif-desktop");
  await p.goto(SITE, { waitUntil: "networkidle2" }); await wait(2000); await shot(p, "15-index-desktop"); });
fs.writeFileSync(`${OUT}/log.txt`, log.join("\n") + "\n");
await b.close();
