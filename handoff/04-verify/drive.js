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
  log("createBob", (await api("/api/users", { username: "bob", password: pass }, admin)).status);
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

  // A: creator, non-admin
  const b = await open("bob");
  const a = await mk("AAA"), a2 = await mk("DET", { vis: "PUBLIC" });
  await b.goto(base + "/archived");
  await probe(b, "AAA", a, "after-creator-archived");
  log("creatorMenu", await menu(b, card(b, "AAA")));
  await b.getByRole("menuitem", { name: "Select" }).click(); await sleep(800);
  log("selectionUI", (await b.locator("button:visible").allInnerTexts()).filter(Boolean));
  log("selectionAria", await b.locator("[aria-checked=true], [aria-pressed=true], [data-selected]").count());
  await b.screenshot({ path: `${out}/after-selection.png` });
  await b.keyboard.press("Escape");
  await b.goto(base + "/" + a2);
  await probe(b, "DET", a2, "after-creator-detail");
  log("detailSidebarEditButtons", await b.getByRole("button", { name: "Edit", exact: true }).count());

  // B: instance admin, not creator, detail page
  const ad = await open("admin");
  await ad.goto(base + "/" + a2);
  await probe(ad, "DET", a2, "after-admin-detail");
  log("adminMenu", await menu(ad, card(ad, "DET")));

  // restore through the menu makes the body writable
  await b.goto(base + "/archived");
  await card(b, "AAA").waitFor();
  await menu(b, card(b, "AAA"));
  await b.getByRole("menuitem", { name: "Restore" }).click(); await sleep(1500);
  await b.goto(base + "/" + a);
  const c = card(b, "AAA"); await c.waitFor();
  await c.locator("input.mbe-checkbox").click(); await sleep(1500);
  const restored = { state: (await get(a)).state, content: (await get(a)).content.split("\n")[0] };
  await c.getByText("Line AAA").dblclick(); await sleep(2500);
  restored.editors = await editors(b);
  await c.getByRole("button", { name: "Cancel" }).click(); await sleep(800);
  await c.getByRole("button", { name: /drawing-2026/ }).first().click(); await sleep(2000);
  restored.drawingButtons = await buttons(b);
  await b.keyboard.press("Escape");
  log("restored", restored);

  // C: archived while the inline editor is open
  const l = await mk("LIVE", { archive: false });
  await b.goto(base + "/" + l);
  await card(b, "LIVE").getByText("Line LIVE").dblclick(); await sleep(2000);
  await card(b, "LIVE").locator(".memo-editor-root").getByText("Line LIVE").click();
  await b.keyboard.press("End"); await b.keyboard.type(" TYPED"); await sleep(1500);
  const live = { editorsBefore: await editors(b) };
  await setState(l, "ARCHIVED"); await sleep(3000);
  live.editorsAfter = await editors(b);
  live.serverContent = (await get(l)).content;
  await b.screenshot({ path: `${out}/after-live-archive.png` });
  await setState(l, "NORMAL"); await sleep(3000);
  live.editorsAfterRestore = await editors(b);
  live.draftShown = await b.getByText("TYPED").count();
  log("liveArchiveEditor", live);

  // D: archived while the drawing editor is open
  const s = await mk("SHEET", { archive: false });
  await b.goto(base + "/" + s);
  await card(b, "SHEET").getByRole("button", { name: /drawing-2026/ }).first().click(); await sleep(2000);
  await b.getByRole("dialog").getByRole("button", { name: "Edit", exact: true }).click(); await sleep(4000);
  const before = await get(s);
  await setState(s, "ARCHIVED"); await sleep(3000);
  const sheet = { buttons: await buttons(b) };
  const w = b.writes.length;
  const save = b.getByRole("dialog").last().getByRole("button", { name: /^Save/ }).first();
  if (await save.count()) { sheet.saveDisabled = await save.isDisabled(); if (!sheet.saveDisabled) await save.click(); await sleep(3000); }
  sheet.after = await buttons(b);
  sheet.updateRequests = b.writes.length - w;
  sheet.attachmentsSame = JSON.stringify(before.attachments.map((x) => [x.name, x.size])) === JSON.stringify((await get(s)).attachments.map((x) => [x.name, x.size]));
  await b.screenshot({ path: `${out}/after-live-drawing.png` });
  log("liveArchiveDrawing", sheet);

  // E: comment under an archived memo (reviewer note)
  const p = await mk("PARENT", { archive: false });
  const cm = (await api(`/api/${p}/comments`, { content: "- [ ] Task COMMENT\n\nLine COMMENT", visibility: "PRIVATE" }, bob)).data.name;
  await setState(p, "ARCHIVED");
  await b.goto(base + "/" + p);
  const k = b.locator("article", { hasText: "Line COMMENT" }).last(); await k.waitFor();
  const com = { disabled: await k.locator("input.mbe-checkbox").isDisabled() };
  await k.getByText("Line COMMENT").dblclick(); await sleep(2000);
  com.editors = await editors(b);
  log("commentUnderArchived", com);

  // F: server side (reviewer note)
  log("apiContentUpdateOnArchived", (await api(`/api/${a2}?updateMask=content`, { name: a2, content: "- [ ] Task DET\n\nLine DET" }, bob, "PATCH")).status);
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
