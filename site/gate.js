// Password gate. live-config.js carries the TomTom key encrypted with the site password
// (scripts/hail/site_config.mjs); the page's own scripts (data-gated) load only after it decrypts.
(() => {
  "use strict";
  const STORE = "hail-twin-pass";
  const load = () => {
    for (const s of document.querySelectorAll("script[data-gated]")) {
      const n = document.createElement("script"); n.src = s.dataset.gated; n.async = false; document.body.appendChild(n);
    }
  };
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function open(pass) {
    const E = window.HAIL_LIVE_ENC, c = crypto.subtle;
    const base = await c.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const k = await c.deriveKey({ name: "PBKDF2", salt: b64(E.salt), iterations: E.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const pt = await c.decrypt({ name: "AES-GCM", iv: b64(E.iv) }, k, b64(E.ct));
    window.HAIL_LIVE = JSON.parse(new TextDecoder().decode(pt));
  }
  function ask() {
    const g = document.createElement("div");
    g.className = "gate";
    g.innerHTML = `<form class="gate-box" autocomplete="on">
      <h1>التوأم الرقمي<br />لمرور حائل</h1>
      <p>المنصة خاصة. أدخل كلمة المرور للدخول.</p>
      <input type="password" name="password" autocomplete="current-password" placeholder="كلمة المرور" aria-label="كلمة المرور" required />
      <button type="submit">دخول</button>
      <p class="gate-err" role="alert" hidden>كلمة المرور غير صحيحة.</p>
      <p class="gate-credit">تم تطوير هذه المنصة بواسطة سليمان الخطيب 0559965929</p>
    </form>`;
    document.body.appendChild(g);
    document.documentElement.classList.add("gated");
    const f = g.querySelector("form"), inp = f.querySelector("input"), err = f.querySelector(".gate-err"), btn = f.querySelector("button");
    inp.focus();
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      btn.disabled = true; btn.textContent = "يتحقق…"; err.hidden = true;
      try {
        await open(inp.value);
        try { localStorage.setItem(STORE, inp.value); } catch { /* remembered only when storage works */ }
        g.remove(); document.documentElement.classList.remove("gated"); load();
      } catch {
        err.hidden = false; btn.disabled = false; btn.textContent = "دخول"; inp.select();
      }
    });
  }
  async function start() {
    if (!window.HAIL_LIVE_ENC) { load(); return; }
    let saved = null;
    try { saved = localStorage.getItem(STORE); } catch { /* none */ }
    if (saved) { try { await open(saved); load(); return; } catch { try { localStorage.removeItem(STORE); } catch { /* none */ } } }
    ask();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
