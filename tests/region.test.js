const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");
test("Regional availability filters apply to home, browse, TV and title searches", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const run = (q) => api(new URL("https://test/api/" + q), "mock", null);
  const calls = [];
  t.mock.method(global, "fetch", async (href) => {
    const url = new URL(href);
    calls.push(url);
    if (url.pathname.endsWith("/watch/providers"))
      return Response.json({
        results: url.pathname.includes("/tv/")
          ? { GB: { flatrate: [{}] } }
          : { CA: { rent: [{}] } },
      });
    const film = {
      id: 33,
      title: "Example",
      poster_path: "/ok.jpg",
      original_language: "en",
      media_type: "movie",
    };
    return Response.json({
      results: [film, { ...film, id: 34, original_language: "fr" }],
      total_pages: 2,
      total_results: 25,
    });
  });
  for (const path of [
    "weekly?region=foo&lang=en",
    "browse?lang=1&region=GB",
    "weekly-list?region=GB&lang=zzzz",
  ]) {
    assert.equal(await run(path), null);
  }
  assert.equal(calls.length, 0);
  const home = await run("weekly?region=GB&lang=en");
  assert.deepEqual(
    home.tv.map((t) => t.id),
    ["t33"],
  );
  assert.deepEqual(
    home.cinema.map((t) => t.id),
    ["33"],
  );
  assert.equal(home.items.length, 2);
  assert.ok(
    calls
      .filter((u) => u.pathname.includes("now_playing"))
      .every((u) => u.searchParams.get("region") === "GB"),
  );
  for (const method of ["browse", "weekly-list"])
    await run(method + "?region=GB&lang=en&kind=all&page=2");
  const discover = calls.filter((u) => u.pathname.includes("discover/"));
  assert.ok(discover.length >= 4);
  for (const url of discover) {
    assert.equal(url.searchParams.get("with_original_language"), "en");
    assert.equal(url.searchParams.get("watch_region"), "GB");
    assert.match(
      url.searchParams.get("with_watch_monetization_types"),
      /flatrate/,
    );
  }
  const search = (region) =>
    run("browse?kind=all&q=Example&lang=en&region=" + region);
  assert.deepEqual(
    (await search("GB")).items.map((t) => t.id),
    ["t33"],
  );
  assert.deepEqual(
    (await search("CA")).items.map((t) => t.id),
    ["33"],
  );
  assert.equal(
    calls.filter((u) => u.pathname.endsWith("/watch/providers")).length,
    2,
  );
});
test("Account and guest markets remain separate, stale charts are ignored, and direct video can start muted", async (t) => {
  const launch = (channel) =>
    chromium.launch({ channel, chromiumSandbox: true });
  const b = await launch("chrome").catch(() => launch("msedge"));
  t.after(() => b.close());
  const p = await b.newPage({
    serviceWorkers: "block",
    locale: "de-DE",
    viewport: { width: 375, height: 800 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  const base = "https://hob32.github.io/MOV732/";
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
    if (!url.pathname.includes("/catalog/")) return r.abort();
    const region = url.searchParams.get("region"),
      lang = url.searchParams.get("lang");
    const name = region + " " + (lang || "all");
    const item = {
      id: String(
        80000000 + [...name].reduce((x, c) => x * 3 + c.charCodeAt(0), 0),
      ),
      title: name,
      language: lang || "en",
      poster: "assets/11.jpg",
      back: "assets/11.jpg",
      genres: ["Drama"],
    };
    if (region === "FR") await p.waitForTimeout(500);
    return r.fulfill({
      headers: { "Access-Control-Allow-Origin": new URL(base).origin },
      json: {
        items: [item],
        region,
        lang,
        cinema: [],
        tv: [],
        page: 1,
        pages: 1,
        total: 1,
      },
    });
  });
  await p.goto(base);
  const waitHero = (title) =>
    p.waitForFunction(
      (value) => document.querySelector(".intro h1")?.textContent === value,
      title,
    );
  await waitHero("DE en");
  await p.click("#profile");
  await p.selectOption("#region", "FR");
  await p.selectOption("#region", "GB");
  await p.selectOption("#catalogLanguage", "");
  await p.click("dialog .close");
  await waitHero("GB all");
  await p.waitForTimeout(600);
  assert.equal(await p.innerText(".intro h1"), "GB all");
  await p.reload();
  await waitHero("GB all");
  await p.evaluate(async () => {
    window.changes = {};
    db.from = (table) =>
      table === "vanta_library"
        ? {
            select: () => ({
              eq: async () => ({
                data: [
                  { item_key: "vantaRegion", value: { data: "AU" } },
                  { item_key: "vantaLanguage", value: { data: "fr" } },
                ],
              }),
            }),
            upsert: async (rows) => {
              for (const row of rows)
                window.changes[row.item_key] = row.value.data;
              return {};
            },
          }
        : {
            select() {
              return this;
            },
            eq() {
              return this;
            },
            order() {
              return this;
            },
            range() {
              return this;
            },
            throwOnError: async () => ({ data: [] }),
          };
    await switchAccount({
      user: { id: "test-person", email: "test@example.org" },
    });
  });
  await waitHero("AU fr");
  await p.click("nav [data-page=Movies]");
  await p.click(".activeMarket");
  await p.selectOption("#catalogLanguage", "en");
  await p.selectOption("#region", "CA");
  await p.click("dialog .close");
  await p.waitForFunction(
    () =>
      document.querySelector("#results .card > span")?.textContent === "CA en",
  );
  assert.deepEqual(
    await p.evaluate(async () => {
      await queue;
      return window.changes;
    }),
    { vantaRegion: "CA", vantaLanguage: "en" },
  );
  await p.evaluate(() => switchAccount(null));
  await p.waitForFunction(
    () =>
      document.querySelector("#results .card > span")?.textContent === "GB all",
  );
  await p.evaluate(() => {
    window.starts = [];
    HTMLMediaElement.prototype.play = async function () {
      window.starts.push(this.muted);
      if (!this.muted)
        throw new DOMException("Tap required", "NotAllowedError");
    };
    Object.defineProperty(HTMLMediaElement.prototype, "src", { set() {} });
    playTitle({ id: "900001", title: "Example", stream: "test" });
  });
  await p.getByRole("button", { name: "Turn sound on" }).click();
  assert.deepEqual(await p.evaluate(() => window.starts), [false, true]);
  assert.equal(await p.locator("video").evaluate((v) => v.muted), false);
  assert.deepEqual(errors, []);
});
