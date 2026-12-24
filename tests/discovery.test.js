const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");
test("Home shelves, year search and paginated filters work on mobile", async (t) => {
  const base = "https://hob32.github.io/MOV732/";
  const options = { headless: true, chromiumSandbox: true };
  const browser = await chromium
    .launch({ ...options, channel: "chrome" })
    .catch(() => chromium.launch({ ...options, channel: "msedge" }));
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    serviceWorkers: "block",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(7000);
  let offline = false;
  await p.route("**/*", async (r) => {
    const url = new URL(r.request().url());
    if (url.href.startsWith(base))
      return r.fulfill({
        path: path.resolve(
          __dirname,
          "..",
          url.pathname.slice(8) || "index.html",
        ),
      });
    if (!url.pathname.endsWith("/catalog/browse") || offline) return r.abort();
    const filter = url.searchParams,
      n = Number(filter.get("page")) || 1;
    const title = [
      filter.get("kind"),
      filter.get("lang"),
      filter.get("genre"),
      filter.get("q"),
      filter.get("year"),
      n,
    ]
      .filter(Boolean)
      .join(" ");
    const item = {
      id: (filter.get("kind") === "tv" ? "t" : "") + String(900000 + n),
      title,
      year: filter.get("year") || "2026",
      language: "en",
      genres: ["Drama"],
      poster: "assets/11.jpg",
      summary: "Test",
      rating: 7,
    };
    item.id =
      (filter.get("kind") === "tv" ? "t" : "") +
      String([...title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 1));
    const json = { items: [item], page: n, pages: 429, total: 8565 };
    if (filter.get("q") === "slow")
      await new Promise((r) => setTimeout(r, 900));
    return r.fulfill({
      headers: { "Access-Control-Allow-Origin": "https://hob32.github.io" },
      json,
    });
  });
  await p.goto(base);
  const button = (label) => p.getByRole("button", { name: label, exact: true });
  const wait = async (text) =>
    p
      .locator("#results .card > span")
      .filter({ hasText: text })
      .first()
      .waitFor();
  await p.locator('[data-shelf="discover"]').scrollIntoViewIfNeeded();
  await button("Korean dramas").click();
  await p.click('[data-shelf="discover"] [data-expand]');
  await wait("tv ko 18 1");
  await p.selectOption("[data-filter=year]", "2017");
  await wait("tv ko 18 2017 1");
  await button("Next page").click();
  await wait("tv ko 18 2017 2");
  await p.fill(".jump input", "300");
  await button("Go to page").click();
  await wait("tv ko 18 2017 300");
  await p.click("#lookup");
  await p.fill(".query input", "slow");
  await p.waitForTimeout(420);
  await p.fill(".query input", "Fast");
  await wait("tv en Fast 2017 1");
  await p.waitForTimeout(640);
  await wait("tv en Fast 2017 1");
  await p.click(".resetFilters");
  await p.fill(".query input", "Dune 2021");
  await wait("all en Dune 2021 1");
  assert.equal(await p.inputValue("[data-filter=year]"), "2021");
  await p.selectOption("[data-filter=year]", "1984");
  await wait("all en Dune 1984 1");
  assert.equal(await p.inputValue(".query input"), "Dune");
  await p.click("[data-return]");
  await p.locator(".memoryYear").scrollIntoViewIfNeeded();
  await p.selectOption(".memoryYear", "1988");
  await p.click('[data-shelf="era"] [data-expand]');
  await wait("movie en 1988 1");
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  offline = true;
  await p.click('nav [data-page="TV Shows"]');
  await p.waitForSelector("[data-again]");
  assert.equal(await p.locator("#results .card").count(), 20);
  assert.deepEqual(errors, []);
});
