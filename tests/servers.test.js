const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");
const manifest = require("../blocker/manifest.json");
const rules = require("../blocker/rules.json");

test("Shield covers every playback host and MultiEmbed's redirect", () => {
  for (const host of [
    "player.vidzee.wtf",
    "multiembed.mov",
    "streamingnow.mov",
    "videasy.xyz",
    "playapi.cyou",
    "embed.vidsrc.pk",
    "cinesrc.st",
    "embedwave.cc",
    "web.nxsha.app",
    "vaplayer.ru",
  ]) {
    const match = manifest.content_scripts.find((s) =>
      s.js.includes("guard.js"),
    );
    assert.ok(match.matches.includes("https://" + host + "/*"));
    for (const rule of rules)
      assert.ok(rule.condition.initiatorDomains.includes(host));
    assert.ok(rules[1].condition.excludedRequestDomains.includes(host));
  }
});
test("one sandboxed player follows server and episode selections", async (t) => {
  const options = { headless: true, chromiumSandbox: true };
  const browser = await chromium
    .launch({ ...options, channel: "chrome" })
    .catch(() => chromium.launch({ ...options, channel: "msedge" }));
  t.after(() => browser.close());
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 360, height: 800 },
  });
  page.setDefaultTimeout(6000);
  const base = "https://hob32.github.io/MOV732/";
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.href.startsWith(base))
      return route.fulfill({
        path: path.resolve(
          __dirname,
          "..",
          url.pathname.slice(8) || "index.html",
        ),
      });
    if (url.pathname.includes("/catalog/show/")) {
      const data = url.pathname.endsWith("/114472")
        ? [
            { number: 1, count: 2 },
            { number: 2, count: 2 },
          ]
        : [{ number: 1 }, { number: 2 }];
      return route.fulfill({
        json: data,
        headers: { "Access-Control-Allow-Origin": "https://hob32.github.io" },
      });
    }
    if (route.request().resourceType() === "document")
      return route.fulfill({
        contentType: "text/html",
        body: "Offline player",
      });
    return route.abort();
  });
  await page.goto(base);
  // Exercise the optional original server menu after a device opts out.
  await page.evaluate(() => setTVShield(false));
  async function menu(button, open) {
    const toggle = page.locator("#screen " + button);
    if (((await toggle.getAttribute("aria-expanded")) === "true") !== open)
      await toggle.click();
  }
  async function choose(index) {
    await menu(".screenSources", true);
    await page.click('#screen [data-server="' + index + '"]');
    await menu(".screenSources", false);
  }
  async function transport(selector) {
    const summary = page.locator("#screen .playbackSettings summary");
    await summary.click();
    await page.click("#screen .screenExtras " + selector);
    if (await page.locator("#screen .playbackSettings[open]").count())
      await summary.click();
  }
  async function check(url) {
    const frame = page.locator("#screen iframe");
    await page.waitForSelector('#screen iframe[src="' + url + '"]');
    assert.equal(await frame.count(), 1);
    assert.match(await frame.getAttribute("allow"), /(^|; )autoplay;/);
    assert.equal(
      await frame.getAttribute("sandbox"),
      "allow-scripts allow-same-origin allow-presentation",
    );
    await menu(".screenSources", true);
    await page.waitForSelector("#screen .serverBar button:visible");
    assert.equal(
      await page.locator(".serverBar [aria-pressed=true]").count(),
      1,
    );
    assert.ok(
      await page
        .locator(".serverBar")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    );
    await menu(".screenSources", false);
  }
  await page.evaluate(() => embedPlayer({ id: "522931", title: "Film" }));
  await check("https://playapi.cyou/embed/movie/522931?autoplay=true");
  await choose(1);
  await check("https://multiembed.mov/?video_id=522931&tmdb=1&autoplay=1");
  await choose(2);
  await check("https://videasy.xyz/embed/movie/522931?autoplay=true");
  await page.click("dialog .close");
  await page.evaluate(() => embedPlayer({ id: "t114472", title: "Series" }));
  await check("https://videasy.xyz/embed/tv/114472/1/1?autoplay=true");
  await menu(".screenEpisodes", true);
  await page.waitForSelector("#episode:enabled");
  await page.selectOption("#episode", "2");
  await choose(1);
  await check(
    "https://multiembed.mov/?video_id=114472&tmdb=1&s=1&e=2&autoplay=1",
  );
  await choose(2);
  await check("https://videasy.xyz/embed/tv/114472/1/2?autoplay=true");
  await menu(".screenEpisodes", true);
  await page.click("#next");
  await check("https://videasy.xyz/embed/tv/114472/2/1?autoplay=true");
  await transport("#shieldStop");
  await choose(1);
  assert.equal(await page.locator("#screen iframe").count(), 0);
  await page.click("#resumePlayer");
  await check(
    "https://multiembed.mov/?video_id=114472&tmdb=1&s=2&e=1&autoplay=1",
  );
  await transport("#retry");
  await check(
    "https://multiembed.mov/?video_id=114472&tmdb=1&s=2&e=1&autoplay=1",
  );
  await choose(2);
  await check("https://videasy.xyz/embed/tv/114472/2/1?autoplay=true");
  await page.click("dialog .close");
  for (const platform of ["android", "tv", "windows"]) {
    await page.evaluate((platform) => {
      localWrite("playback", null); // Each native install starts with a fresh profile.
      window.weeClient = { platform, filtered: true, framePolicy: 2 };
      embedPlayer({ id: "522931", title: "Film" });
    }, platform);
    const frame = page.locator("#screen iframe");
    assert.equal(
      await frame.getAttribute("src"),
      "https://player.vidzee.wtf/embed/movie/522931?autoplay=true",
    );
    assert.equal(await frame.getAttribute("sandbox"), null);
    await choose(2);
    await check("https://videasy.xyz/embed/movie/522931?autoplay=true");
    await page.click("dialog .close");
  }
  await page.evaluate(() => {
    window.weeClient = { platform: "android", filtered: true };
    embedPlayer({ id: "522931", title: "Film" });
  });
  assert.equal(await page.locator("[data-server='0']").count(), 0);
  await check("https://videasy.xyz/embed/movie/522931?autoplay=true");
  const urls = await page.evaluate(() => [
    playerURL(playbackServers[1], "movie/522931", "tt8385148").href,
    playerURL(playbackServers[1], "tv/114472/1/2", "tt13157618").href,
    playerURL(playbackServers[1], "movie/522931", "tt1234567&tmdb=1").href,
  ]);
  assert.deepEqual(urls, [
    "https://multiembed.mov/?video_id=tt8385148&autoplay=1",
    "https://multiembed.mov/?video_id=tt13157618&s=1&e=2&autoplay=1",
    "https://multiembed.mov/?video_id=522931&tmdb=1&autoplay=1",
  ]);
  assert.deepEqual(errors, []);
});
