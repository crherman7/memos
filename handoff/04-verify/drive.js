const { chromium } = require("/opt/playwright/node_modules/playwright");
const fs = require("fs");
const [url, tag, out] = process.argv.slice(2);
// [typed, query the user would search for]
const cases = [
  ["Call the dentist [urgent] before Friday", "[urgent]"],
  ["ticket [ABC-12]", "[ABC-12]"],
  ["wrap x <div> here", "x <div>"],
  ["takes about ~5 minutes", "about ~5"],
  ["glob *.txt files", "glob *.txt"],
  ["name snake_case_ and _lead", "and _lead"],
  ["typed &amp; literally", "typed &amp; literally"],
  ["press the ` key", "the ` key"],
  ["path C:\\new\\[dir] end", "C:\\new\\[dir]"],
  ["shrug ¯\\_(ツ)_/¯ ok", "¯\\_(ツ)_/¯"],
  ["1. not a list [x]", "not a list [x]"],
  ["# heading [draft]", "heading [draft]"],
  ["**bold** word", "bold word"],
  ["inline `a[0]\\[1\\]` code", "a[0]\\[1\\]"],
  ["see https://example.com/a_b~c[1] now", "a_b~c[1]"],
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(url); await p.waitForTimeout(5000);
  const inputs = p.locator("input:visible");
  await inputs.nth(0).fill("admin");
  const pw = p.locator('input[type="password"]');
  for (let i = 0; i < (await pw.count()); i++) await pw.nth(i).fill("Passw0rd!demo");
  await pw.last().press("Enter"); await p.waitForTimeout(5000);
  await p.getByRole("dialog").first().waitFor({ timeout: 10000 }).catch(() => {});
  for (let i = 0; i < 3 && (await p.getByRole("dialog").count()); i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(800); }
  const editor = p.locator('[contenteditable="true"]').first();
  for (const [typed] of cases) {
    await editor.click();
    await p.keyboard.type(typed, { delay: 5 });
    await p.getByRole("button", { name: "Save" }).click();
    await p.waitForTimeout(1500);
  }
  await p.screenshot({ path: `${out}/${tag}-home.png`, fullPage: true });
  const search = async (q) => {
    await p.goto(url); await p.waitForTimeout(1500);
    await p.getByRole("button", { name: "Search", exact: true }).or(p.getByRole("link", { name: "Search", exact: true })).first().click();
    await p.waitForTimeout(500);
    await p.keyboard.type(q, { delay: 10 }); await p.keyboard.press("Enter");
    await p.waitForTimeout(2000);
    const text = await p.locator("main").first().innerText().catch(() => p.locator("body").innerText());
    const hl = await p.evaluate(() => (CSS.highlights ? [...CSS.highlights].flatMap(([, v]) => [...v].map(String)) : []));
    return { none: text.includes("No matching memos"), text, hl };
  };
  const results = [];
  for (const [i, [typed, q]] of cases.entries()) {
    const r = await search(q);
    results.push({ typed, q, found: !r.none, highlights: r.hl });
    if (i === 0) await p.screenshot({ path: `${out}/${tag === "cand" ? "after" : "before"}-search.png` });
  }
  fs.writeFileSync(`${out}/${tag}-results.json`, JSON.stringify(results, null, 1));
  for (const r of results) console.log(tag, JSON.stringify(r.typed), "query", JSON.stringify(r.q), r.found ? "FOUND" : "none", JSON.stringify(r.highlights));
  await b.close();
})();
