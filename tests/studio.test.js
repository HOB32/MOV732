const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { chromium } = require("playwright-core");
test("Advanced discovery validates filter combinations and sends provider, dates, runtime and mood", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const run = (query) =>
    api(
      new URL("https://test/api/browse?region=GB&lang=en&" + query),
      "mock",
      null,
    );
  const calls = [];
  t.mock.method(global, "fetch", async (href) => {
    calls.push(new URL(href));
    return Response.json({
      results: [
        {
          id: 11,
          title: "Family",
          genre_ids: [10751],
          original_language: "en",
        },
        {
          id: 12,
          title: "Adult",
          genre_ids: [10751, 27],
          original_language: "en",
        },
      ],
    });
  });
  for (const query of [
    "year=1998&decade=1990",
    "provider=x",
    "cast=25&kind=tv",
    "mood=none",
    "runtime=8",
    "sort=upcoming&provider=8",
    "decade=1999",
  ])
    assert.equal(await run(query), null);
  assert.equal(calls.length, 0);
  await run(
    "kind=movie&mood=fun&decade=1990&runtime=feature&provider=8&sort=recent",
  );
  const f = calls[0].searchParams;
  for (const [key, value] of Object.entries({
    with_genres: "35",
    with_watch_providers: "8",
    "primary_release_date.gte": "1990-01-01",
    "primary_release_date.lte": "1999-12-31",
    "with_runtime.gte": "90",
    "with_runtime.lte": "119",
  }))
    assert.equal(f.get(key), value);
  assert.deepEqual(
    (await run("kids=1&kind=movie")).items.map((x) => x.id),
    ["11"],
  );
});
async function open(t) {
  const launch = (channel) =>
    chromium.launch({ channel, chromiumSandbox: true });
  const b = await launch("chrome").catch(() => launch("msedge"));
  t.after(() => b.close());
  const p = await b.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  const base = "https://hob32.github.io/MOV732/";
  await p.addInitScript({
    path: path.resolve(__dirname, "../blocker/guard.js"),
  });
  p.setDefaultTimeout(9000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.href.startsWith(base))
      return r.fulfill({
        path: path.resolve(
          __dirname,
          "..",
          u.pathname.slice(8) || "index.html",
        ),
      });
    if (u.hostname === "videasy.xyz")
      return r.fulfill({
        contentType: "text/html",
        body: '<video id="v"></video><script>Object.defineProperties(v,{duration:{value:1200},currentTime:{value:0,writable:true}})</script>',
      });
    if (u.pathname.includes("/catalog/show/"))
      return r.fulfill({
        headers: { "Access-Control-Allow-Origin": new URL(base).origin },
        json: [
          { number: 1, count: 2 },
          { number: 2, count: 2 },
        ],
      });
    return r.abort();
  });
  await p.goto(base);
  await p.waitForSelector(".intro h1");
  return p;
}
test("Playback timing, resume, remaining time and cancellable next episode use a simulated frame", async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    const title = {
      id: "t9900099",
      title: "Test series",
      genres: ["Drama"],
      year: "2023",
      language: "en",
    };
    remember([title]);
    embedPlayer(title);
  });
  const frame = p.frameLocator("#screen iframe").locator("video");
  await p.waitForSelector("#episode:enabled");
  await frame.evaluate((v) => {
    v.currentTime = 300;
    v.dispatchEvent(new Event("playing"));
  });
  await p.waitForFunction(() => progress({ id: "t9900099" })?.position === 300);
  await p.click("dialog .close");
  await p.waitForSelector(".resumeCard progress");
  assert.equal(
    await p.locator(".resumeCard progress").first().getAttribute("value"),
    "25",
  );
  assert.match(await p.innerText(".resumeCard"), /15 min left/);
  await p.click(".resumeCard");
  await p.waitForSelector("#episode:enabled");
  await frame.evaluate((v) => v.dispatchEvent(new Event("playing")));
  await p.waitForFunction(() => !!document.querySelector("#screen iframe"));
  await frame.evaluate(
    (v) =>
      new Promise((resolve, reject) => {
        let n = 0;
        const timer = setInterval(() => {
          if (v.currentTime === 300) {
            clearInterval(timer);
            resolve();
          } else if (++n > 100) {
            clearInterval(timer);
            reject(new Error("Resume failed"));
          }
        }, 20);
      }),
  );
  await frame.evaluate((v) => v.dispatchEvent(new Event("ended")));
  await p.click("#upNext .secondary");
  assert.equal(await p.inputValue("#episode"), "1");
  await frame.evaluate((v) => {
    v.dispatchEvent(new Event("playing"));
    v.dispatchEvent(new Event("ended"));
  });
  await p.click("#upNext .primary");
  await p.waitForSelector('iframe[src*="/1/2?"]');
  assert.equal(await p.inputValue("#episode"), "2");
});
test("Preview actions, profile isolation and TV controls work without a media stream", async (t) => {
  const p = await open(t);
  await p.click(".rail [data-peek]");
  await p.click(".quickPanel [data-save]");
  await p.click(".quickClose");
  await p.click("#profile");
  await p.click("#switchViewer");
  await p.click("#addViewer");
  await p.fill('[name="nickname"]', "Kids");
  await p.check('[name="child"]');
  await p.click(".editViewer .primary");
  await p.waitForSelector(".kids .intro");
  assert.equal(await p.locator("nav [data-page=Actors]").count(), 0);
  assert.equal(await p.evaluate(() => saved.length), 0);
  assert.ok(await p.evaluate(() => regionalTitles().every(familyTitle)));
  await p.reload();
  await p.waitForSelector(".kids .intro");
  await p.click("#profile");
  await p.click("#switchViewer");
  await p.click('[data-viewer="0"]');
  await p.waitForSelector("nav [data-page=Actors]");
  assert.equal(await p.evaluate(() => saved.length), 1);
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate(() => {
    window.weeClient = { platform: "tv" };
    window.dispatchEvent(new Event("weeclient"));
  });
  const first = p.locator(".rail .card").first();
  await first.focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(
    await first.evaluate(
      (el) => document.activeElement === el.nextElementSibling,
    ),
    true,
  );
  assert.ok(
    await p.evaluate(() => document.documentElement.classList.contains("lite")),
  );
});

test("A signed-in profile syncs a separate list, region and history without replacing the original", async (t) => {
  const p = await open(t);
  const sync = await p.evaluate(async () => {
    const account = {
      user: { id: "unit-account", email: "viewer@example.org" },
    };
    const table = new Map([["vantaRegion", "GB"]]);
    db.from = (name) =>
      name === "vanta_library"
        ? {
            select: () => ({
              eq: async () => ({
                data: [...table].map(([item_key, data]) => ({
                  item_key,
                  value: { data },
                })),
              }),
            }),
            upsert: async (rows) => {
              for (const item of rows)
                table.set(item.item_key, item.value.data);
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
    await switchAccount(account);
    const person = {
      id: crypto.randomUUID(),
      name: "Second",
      avatar: 2,
      kids: false,
    };
    profiles.push(person);
    localStorage.setItem(accountScope() + "profiles", JSON.stringify(profiles));
    sendChanges({ profiles }, true);
    await selectViewer(person);
    const movie = catalog[0];
    saved = [movie];
    saveTitle(movie);
    recordView(movie, false, 45);
    writePref("vantaRegion", "AU");
    await queue;
    await selectViewer(mainProfile);
    const primary = [region, saved.length, watched().length];
    const prefix = accountScope() + "person:" + person.id + ":";
    for (const key of ["vantaRegion", "weeHistory", "vantaList"])
      localStorage.removeItem(prefix + key);
    await selectViewer(person);
    return {
      primary,
      second: [region, saved.length, watched()[0]?.seconds],
      global: table.get("vantaRegion"),
    };
  });
  assert.deepEqual(sync, {
    primary: ["GB", 0, 0],
    second: ["AU", 1, 45],
    global: "GB",
  });
});
