const { chromium } = require("playwright");
const url = "http://127.0.0.1:5276";
async function trial(browser, size, width) {
  const page = await browser.newPage({ viewport: { width, height: width > 500 ? 850 : 844 }, serviceWorkers: "block", locale: "pl-PL" });
  page.setDefaultTimeout(3500);
  await page.addInitScript(n => {
    window.sampleSize = n;
    window.books = 0;
    window.samples = [];
    document.addEventListener("click", () => { window.clicked = performance.now(); }, true);
  }, size);
  const button = name => page.getByRole("button", { name, exact: true });
  const books = () => page.evaluate(() => window.books);
  const timed = async (target, selector) => {
    await target.click();
    return page.evaluate(async css => {
      const start = window.clicked;
      while (performance.now() - start < 3000) {
        await new Promise(requestAnimationFrame);
        if (document.querySelector(css)) return Math.round(performance.now() - start);
      }
      throw Error(css);
    }, selector);
  };
  try {
    if (process.argv.includes("--tasks")) {
      await page.goto(url + "/projects");
      const links = page.locator('.project-card-link[href="/projects/p0"]');
      await links.first().waitFor();
      if (await links.count() !== 2) throw Error("missing second category");
      await links.first().click();
      await page.locator(".project-detail-head").waitFor();
      await page.goBack();
      await links.first().waitFor();
      for (const id of ["p0", "p2", "p1"]) {
        await page.goto(url + "/projects/" + id + "?view=knowledge");
        await page.getByText("Replikacja " + id[1] + "-1", { exact: true }).first().waitFor();
        console.log(width, id, await books());
      }
      await button("Połącz książkę").click();
      await page.locator('[role="dialog"] .entity-card').first().waitFor();
      console.log(width, "open", await books());
      await page.keyboard.press("Escape");
      await button("Dodaj książkę").click();
      await page.getByLabel("Nazwa materiału").fill("Replikacja lokalna");
      await page.locator(".quick-add-footer [type=submit]").first().click();
      await page.getByText("Replikacja lokalna", { exact: true }).first().waitFor();
      await page.goto(url + "/knowledge");
      const input = page.getByRole("combobox", { name: "Szukaj w Bibliotece" });
      await input.fill("replikacja 0-9");
      await page.getByRole("option").filter({ hasText: "Replikacja 0-9" }).first().click();
      await page.getByText("Utwórz Działanie", { exact: true }).click();
      await button("Nowe Działanie").click();
      await page.locator("#quick-add-title").fill("Test kroku");
      await page.locator(".quick-add-footer [type=submit]").first().click();
      await page.locator(".knowledge-context-row a").filter({ hasText: "Test kroku" }).waitFor({ state: "attached" });
      await page.goBack();
      await input.waitFor();
      await page.evaluate(() => localStorage.setItem("command-center-language", "en"));
      await page.goto(url + "/projects/p1");
      const trigger = button("Link book");
      await trigger.waitFor();
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await trigger.focus();
      await page.keyboard.press("Enter");
      await button("Load older entries").click();
      await button("Load older entries").waitFor({ state: "hidden" });
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      console.log(width, "ok", await trigger.evaluate(el => el === document.activeElement));
      return;
    }
    for (let i = 0; i < 6; i++) {
      await page.goto(url + "/?perf=1");
      await button("Dodaj nowe Działanie na Starcie").click();
      await page.locator("#quick-add-title").waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.evaluate(() => { window.samples = []; });
      const list = await timed(page.locator('a[href="/projects"]:visible').first(), size ? ".project-card" : ".projects-index");
      const samples = await page.evaluate(() => window.samples);
      const row = { size, width, i, list, samples };
      if (size) {
        for (const id of ["p0", "p2", "p1"]) {
          const before = await books();
          row[id] = await timed(page.locator('.project-card-link[href="/projects/' + id + '"]').first(), ".project-detail-head");
          await page.waitForTimeout(70);
          row[id + "reads"] = await books() - before;
          if (id !== "p1") {
            await page.goBack();
            await page.locator(".project-card").first().waitFor();
          }
        }
        const before = await books();
        row.dialog = await timed(button("Połącz książkę"), '[role="dialog"] .entity-card');
        await page.waitForTimeout(70);
        row.dialogReads = await books() - before;
        await page.keyboard.press("Escape");
      }
      row.metrics = await page.evaluate(() => window.__commandPerformance());
      console.log(JSON.stringify(row));
    }
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  console.error(browser.version());
  try {
    if (process.argv.includes("--tasks")) {
      for (const width of [330, 390, 1366]) await trial(browser, 10, width);
      return;
    }
    for (const size of [10, 100, 0]) for (const width of [390, 1366]) await trial(browser, size, width);
  } finally { await browser.close(); }
})();
