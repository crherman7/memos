const { chromium } = require("/opt/playwright/node_modules/playwright");
const fs = require("fs");
const [, , base, out] = process.argv;
const pass = "demo-pass-123";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (path, body, token, method = "POST") => {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};
const signin = async (u) => (await api("/api/auth/signin", { passwordCredentials: { username: u, password: pass } })).data.accessToken;
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  await api("/api/users", { username: "admin", password: pass });
  const admin = await signin("admin");
  
  const bob = await signin("bob");
  const png = fs.readFileSync("/home/agent/workspace/web/tests/fixtures/canvas/v1.canvas.png").toString("base64");
  const mk = async (tag, { archive = true, vis = "PRIVATE" } = {}) => {
    const d = (await api("/api/attachments", { filename: "drawing-20261106-101500.canvas.png", type: "image/png", content: png }, bob)).data;
    const p = (await api("/api/attachments", { filename: "photo.png", type: "image/png", content: png }, bob)).data;
    const m = (await api("/api/memos", { content: `- [ ] Task ${tag}\n\nLine ${tag}`, visibility: vis, attachments: [{ name: d.name }, { name: p.name }] }, bob)).data;
    if (archive) await api(`/api/${m.name}?updateMask=state`, { name: m.name, state: "ARCHIVED" }, bob, "PATCH");
    return m.name;
  };
  const get = async (n) => (await api("/api/" + n, undefined, bob, "GET")).data;
  const setState = (n, state) => api(`/api/${n}?updateMask=state`, { name: n, state }, bob, "PATCH");

  const browser = await chromium.launch();
  const open = async (user) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem("memos-device-preferences", JSON.stringify({ doubleClickEdit: true })));
    const page = await ctx.newPage();
    page.writes = [];
    page.on("request", (r) => /UpdateMemo$/.test(r.url()) && page.writes.push(r.postData()?.slice(0, 80)));
    page.on("pageerror", (e) => console.error("pageerror", e.message));
    await page.goto(base + "/auth");
    await page.locator('input[autocomplete="username"], input[name="username"]').first().fill(user);
    await page.locator('input[type="password"]').fill(pass);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.startsWith("/auth"));
    return page;
  };
  const editors = (page) => page.locator('article .memo-editor-root[contenteditable="true"]').count();
  const card = (page, tag) => page.locator("article", { hasText: `Line ${tag}` }).first();
  const buttons = (page) => page.getByRole("dialog").getByRole("button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") || e.textContent));
  const menu = async (page, c) => {
    await c.locator('[data-slot="memo-header-actions"] button[aria-haspopup="menu"]').last().click();
    await page.getByRole("menu").waitFor();
    return page.getByRole("menuitem").allTextContents();
  };
  const probe = async (page, tag, name, label) => {
    const c = card(page, tag);
    await c.waitFor({ timeout: 20000 });
    const box = c.locator("input.mbe-checkbox");
    const before = page.writes.length;
    const res = { disabled: await box.isDisabled() };
    await box.click({ force: true }); await sleep(1200);
    res.checked = await box.isChecked();
    await c.getByText(`Line ${tag}`).dblclick(); await sleep(2000);
    res.editors = await editors(page);
    res.selectedText = await page.evaluate(() => String(getSelection()).trim());
    res.updateRequests = page.writes.length - before;
    res.serverContent = (await get(name)).content.split("\n")[0];
    await page.screenshot({ path: `${out}/${label}.png` });
    for (const file of [/drawing-2026/, /photo/]) {
      await c.getByRole("button", { name: file }).first().click();
      await page.getByRole("dialog").waitFor(); await sleep(2000);
      res[String(file)] = await buttons(page);
      await page.screenshot({ path: `${out}/${label}-${file.source.slice(0, 5)}.png` });
      await page.keyboard.press("Escape"); await sleep(700);
    }
    log(label, res);
  };


  const b = await open("bob");
  const p = await mk("PARENT", { archive: false });
  const cr = await api(`/api/memos`, { parent: p, content: "- [ ] Task COMMENT\n\nLine COMMENT", visibility: "PRIVATE" }, bob);
  const cm = cr.data.name; log("comment", [cr.status, cm]);
  await setState(p, "ARCHIVED");
  await b.goto(base + "/" + p);
  await sleep(5000);
  await b.screenshot({ path: `${out}/comment-under-archived.png`, fullPage: true });
  log("articles", await b.locator("article").allInnerTexts());
  const k = b.locator("article", { hasText: "COMMENT" }).last();
  if (await k.count()) {
    const box = k.locator("input.mbe-checkbox");
    const com = { disabled: await box.isDisabled() };
    await k.getByText("Line COMMENT").dblclick(); await sleep(2000);
    com.editors = await editors(b);
    log("commentUnderArchived", com);
  }
  // positive control: what a NORMAL memo offers in the photo viewer and on the Archived page's inline images
  const n = await mk("CTRL", { archive: false });
  await b.goto(base + "/" + n);
  await card(b, "CTRL").getByRole("button", { name: /photo/ }).first().click(); await sleep(2500);
  log("normalPhotoViewer", await buttons(b));
  await b.screenshot({ path: `${out}/control-photo.png` });
  const a = await mk("APIX");
  log("apiContentUpdateOnArchived", (await api(`/api/${a}?updateMask=content`, { name: a, content: "changed" }, bob, "PATCH")).status);
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
