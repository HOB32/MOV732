const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require("playwright-core");
const base = "https://hob32.github.io/MOV732/";
const from = "https://previous.example/";
const example = (tv = false) => ({
  id: tv ? "t236235" : "522627",
  year: tv ? "2024" : "2020",
  title: "The Gentlemen",
  rating: 8,
  genres: ["Comedy"],
  summary: "A title available in two formats",
  lang: "en",
  poster: "assets/icon-192.png",
});
async function open(t, { ua, suffix = "?tv=1", noHistory = false } = {}) {
  const launch = (channel) =>
    chromium.launch({ channel, chromiumSandbox: true, args: ["--mute-audio"] });
  const browser =
    process.env.WM_WEBKIT === "1"
      ? await webkit.launch()
      : await launch("chrome").catch(() => launch("msedge"));
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    serviceWorkers: "block",
    userAgent: ua,
  });
  p.setDefaultTimeout(5700);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  if (noHistory)
    await p.addInitScript(() => {
      history.pushState = () => {
        throw Error("Storage restricted");
      };
    });
  await p.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.href.startsWith(from))
      return r.fulfill({
        contentType: "text/html",
        body: '<a href="' + base + suffix + '">Open TV</a>',
      });
    if (u.href.startsWith(base))
      return r.fulfill({
        path: path.resolve(__dirname, "..", u.pathname.slice(8) || "index.html"),
      });
    const json = (data) =>
      r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: data });
    if (u.pathname.endsWith("/catalog/browse")) {
      const f = u.searchParams,
        n = Number(f.get("page")) || 1;
      const tv = f.get("kind") === "tv";
      const items = Array.from({ length: 20 }, (_, i) => ({
        ...example(tv),
        ...(i ? { id: (tv ? "t" : "") + String(90000 + 20 * n + i), title: "Result " + i } : {}),
      }));
      return json({ page: n, pages: 3, total: 60, items });
    }
    if (u.pathname.endsWith("/catalog/services"))
      return json([{ id: 8, name: "Test service", movie: true, tv: true }]);
    if (u.pathname.endsWith("/catalog/show/236235"))
      return json([
        { number: 1, count: 3 },
        { number: 2, count: 3 },
      ]);
    if (u.pathname.includes("/catalog/show/236235/"))
      return json([
        { number: 1, name: "First" },
        { number: 2, name: "Second" },
      ]);
    if (u.pathname.includes("/catalog/actor/"))
      return json({ profile: require("../discover.json").actors[0], items: [example()] });
    if (u.pathname.includes("/catalog/identity/"))
      return json({ path: u.pathname.split("/identity/")[1], seconds: 0 });
    return r.abort();
  });
  await p.goto(from);
  await p.click("a");
  await p.waitForSelector("nav .active");
  return p;
}
const at = (p, name) =>
  p.waitForFunction(
    (name) => window.location.hostname === "hob32.github.io" && page === name && !frontDialog(),
    name,
  );
const key = (p, code, word = "Unidentified", repeat = false) =>
  p.evaluate(
    ([code, word, repeat]) => {
      const e = new KeyboardEvent("keydown", {
        key: word,
        keyCode: code,
        which: code,
        repeat,
        bubbles: true,
        cancelable: true,
      });
      return !document.activeElement.dispatchEvent(e);
    },
    [code, word, repeat],
  );
const enter = (p, name) => p.click('nav [data-page="' + name + '"]');
test("TV browser Back unwinds the player, title and filtered search, then the preceding section and Home", async (t) => {
  const p = await open(t);
  await enter(p, "Movies");
  await p.selectOption("[data-filter=year]", "2020");
  await p.click("#moreFilters");
  await p.selectOption("[data-filter=runtime]", "feature");
  await p.selectOption("[data-filter=provider]", "8");
  await p.click("#lookup");
  await p.fill(".query input", "Gentlemen");
  await p.keyboard.press("Enter");
  const film = '#results [data-detail="522627"]';
  await p.focus(film);
  await p.keyboard.press("Enter");
  await p.click("dialog [data-embed]");
  await p.waitForSelector("#screen");
  await p.goBack();
  await p.waitForSelector("dialog[open] .titleBody");
  assert.equal(await p.locator("#screen").count(), 0);
  await p.goBack();
  await at(p, "Search");
  await p.waitForSelector(film + ":focus");
  assert.equal(await p.inputValue(".query input"), "Gentlemen");
  await p.goBack();
  await at(p, "Movies");
  await p.waitForSelector("#results .card");
  assert.equal(await p.inputValue("[data-filter=year]"), "2020");
  assert.equal(await p.inputValue("[data-filter=runtime]"), "feature");
  assert.equal(await p.inputValue("[data-filter=provider]"), "8");
  assert.ok(await p.isVisible(".extraFilters"));
  await p.goBack();
  await at(p, "Home");
  await p.goBack();
  assert.equal(p.url(), from);
});
test("Remote Back codes preserve the season, episode row and poster, without extra exits or repeated entries", async (t) => {
  const p = await open(t, { ua: "Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0)", suffix: "" });
  await enter(p, "TV Shows");
  const series = '#results [data-detail="t236235"]';
  await p.focus(series);
  await p.keyboard.press("Enter");
  await p.click("dialog [data-choose]");
  await p.focus('[data-pick="1:2"]');
  await p.keyboard.press("Enter");
  await p.waitForSelector("#screen");
  assert.ok(await key(p, 10009));
  await key(p, 10009, "Unidentified", true);
  await p.waitForSelector('[data-pick="1:2"]:focus');
  assert.ok(await key(p, 461));
  await p.waitForSelector(series + ":focus");
  assert.ok(await key(p, 0, "BrowserBack"));
  await at(p, "Home");
  assert.equal(await key(p, 461), false);
});
test("Pagination, actor routes and native Back work together without losing the search text", async (t) => {
  const p = await open(t, { ua: "Mozilla/5.0 (Web0S; Linux/SmartTV)", suffix: "" });
  await p.click("#search");
  await p.fill(".query input", "Gentlemen");
  await p.keyboard.press("Backspace");
  assert.equal(await p.inputValue(".query input"), "Gentleme");
  await p.keyboard.press("Enter");
  await p.click('[aria-label="Next page"]');
  await p.waitForSelector('[aria-current="page"][data-pg="2"]');
  await enter(p, "Actors");
  await p.click(".actorCard");
  await p.waitForSelector(".filmography .card");
  await p.goBack();
  await p.waitForSelector(".actorCard:focus");
  assert.equal(new URL(p.url()).hash, "#actors");
  await p.goBack();
  await p.waitForSelector('[aria-current="page"][data-pg="2"]');
  assert.equal(await p.inputValue(".query input"), "Gentleme");
  await p.goBack();
  await p.waitForSelector('[aria-current="page"][data-pg="1"]');
  await p.click("[data-return]");
  await at(p, "Home");
});
test("The on-screen Back and close buttons consume the same entries as the TV browser", async (t) => {
  const p = await open(t);
  await enter(p, "Movies");
  await p.click('#results [data-detail="522627"]');
  await p.click("dialog [data-embed]");
  await p.click(".filmhead [data-detail]");
  await p.waitForSelector(".titleBody");
  await p.click("dialog .close");
  await p.waitForFunction(() => !frontDialog() && history.state.step === 1);
  await p.goBack();
  await at(p, "Home");
  await p.click("#sideSwitch");
  await p.click('.sideItems [data-page="Movies"]');
  await at(p, "Movies");
  await p.goBack();
  await at(p, "Home");
});
test("Restricted browser still handles remote keys, and non-TV pages keep their normal browser history", async (t) => {
  const p = await open(t, { noHistory: true });
  await enter(p, "Movies");
  await p.click("#search");
  assert.ok(await key(p, 4));
  await at(p, "Movies");
  await p.keyboard.press("Escape");
  await at(p, "Home");
  await p.goto(base);
  const length = await p.evaluate(() => history.length);
  await enter(p, "Movies");
  await p.click("#search");
  assert.equal(await p.evaluate(() => history.length), length);
  assert.equal(await key(p, 461), false);
});

test("TV category drawer can be closed using browser history at Home and restored at the selected genre", async (t) => {
  const p = await open(t);
  await p.click("#genreSwitch");
  await p.click('#homeGenres [data-page="Comedy"]');
  await at(p, "Comedy");
  await p.goBack();
  await p.waitForSelector('#homeGenres [data-page="Comedy"]:focus');
  await p.goBack();
  await p.waitForSelector("#genreSwitch:focus");
  assert.equal(await p.isVisible("#homeGenres"), false);
  assert.equal(p.url(), base + "?tv=1");
});
test("Returning to Live restores the highlighted channel without starting a second video", async (t) => {
  const p = await open(t);
  await p.click('.stStrip [data-st="channels"]');
  const channel = '.wlGuide [data-channel="2"]';
  await p.focus(channel);
  await p.keyboard.press("Enter");
  await p.waitForSelector("#screen");
  await p.goBack();
  await p.waitForSelector(channel + ":focus[aria-pressed=true]");
  assert.equal(await p.locator("#screen").count(), 0);
  await key(p, 461);
  await at(p, "Home");
});
test("TV returns to a sports tab with its search and to filtered acting credits", async (t) => {
  const p = await open(t);
  await enter(p, "Sports");
  await p.click(".sportsFilters [aria-label='Upcoming']");
  await p.fill(".sportsFilters input", "arsenal");
  await p.selectOption(".sportsFilters select", { index: 1 });
  const sport = await p.inputValue(".sportsFilters select");
  await p.click("#search");
  await p.goBack();
  await p.waitForSelector(".sportsFilters [aria-label='Upcoming'][aria-pressed=true]");
  assert.equal(await p.inputValue(".sportsFilters input"), "arsenal");
  assert.equal(await p.inputValue(".sportsFilters select"), sport);
  await enter(p, "Actors");
  await p.click(".actorCard");
  await p.waitForSelector(".filmography .card");
  await p.click('[data-credit-kind="movie"]');
  await p.fill('[aria-label="Search credits"]', "Gentlemen");
  await p.selectOption('[aria-label="Credit year"]', "2020");
  await p.selectOption('[aria-label="Sort credits"]', "rating");
  await enter(p, "Movies");
  await p.goBack();
  await p.waitForSelector(".filmography .card");
  assert.equal(await p.inputValue('[aria-label="Search credits"]'), "Gentlemen");
  assert.equal(await p.inputValue('[aria-label="Credit year"]'), "2020");
  assert.equal(await p.inputValue('[aria-label="Sort credits"]'), "rating");
});
test("Remote Back can restore a row beyond the initial 30 episodes even after changing seasons in the player", async (t) => {
  const p = await open(t);
  const headers = { "access-control-allow-origin": "*" };
  await p.route("**/catalog/show/236235/*", (r) =>
    r.fulfill({
      headers,
      json: Array.from({ length: 50 }, (_, i) => ({ number: i + 1, name: "Part " + (i + 1) })),
    }),
  );
  await enter(p, "TV Shows");
  await p.click('#results [data-detail="t236235"]');
  await p.click("dialog [data-choose]");
  await p.click(".moreEpisodes");
  await p.focus('[data-pick="1:33"]');
  await p.keyboard.press("Enter");
  await p.waitForSelector("#season:enabled");
  await p.selectOption("#season", "2");
  await p.waitForFunction(() => selectedEpisode({ id: "t236235" }) === "2:1");
  await key(p, 461);
  await p.waitForSelector('[data-pick="1:33"]:focus');
  assert.equal(await p.inputValue(".seasonHead select"), "1");
});

test("A delayed Back from closing a title cannot close a newly picked movie", async t => {
  const p = await open(t);
  await enter(p, "Movies");
  await p.click('#results [data-detail="522627"]');
  await p.evaluate(() => {
    const navigate = history.go.bind(history);
    history.go = distance => {
      window.finishClose = () => {
        history.go = navigate;
        navigate(distance);
      };
    };
  });
  await p.click("dialog .close");
  await p.waitForFunction(() => !!window.finishClose);
  await p.click('#results [data-detail="90021"]');
  await p.evaluate(() => new Promise(resolve => {
    addEventListener("popstate", () => requestAnimationFrame(() => resolve()), {once:true});
    window.finishClose();
  }));
  assert.equal(await p.locator("dialog[open] .titleBody h2").textContent(), "Result 1");
  await p.goBack();
  await at(p, "Movies");
  await p.goBack();
  await at(p, "Home");
});
test("A worldwide search finds missing titles without changing preferences and TV Back restores the local query", async (t) => {
  const p = await open(t);
  const initial = await p.evaluate(() => [region, preferredLanguage]);
  const calls = [];
  await p.route("**/catalog/browse?**", (r) => {
    const params = new URL(r.request().url()).searchParams;
    if (!params.get("q")) return r.fallback();
    calls.push([params.get("region"), params.get("lang"), params.get("q"), params.get("kids")]);
    const items = params.has("region") ? [] : [example(), example(true)];
    return r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { items, page: 1, pages: 1, total: items.length },
    });
  });
  await p.click("#search");
  await p.fill(".query input", "The Gentlemen");
  await p.keyboard.press("Enter");
  await p.waitForSelector("#results .noMatches");
  await p.click("[data-worldwide]");
  await p.waitForSelector('#results [data-detail="522627"]');
  await p.waitForSelector('#results [data-detail="t236235"]');
  assert.match(await p.textContent(".resultLine"), /Worldwide/);
  assert.deepEqual(calls, [
    [...initial, "The Gentlemen", "0"],
    [null, "", "The Gentlemen", "0"],
  ]);
  assert.deepEqual(await p.evaluate(() => [region, preferredLanguage]), initial);
  await p.goBack();
  await p.waitForSelector("#results .noMatches");
  assert.equal(await p.inputValue(".query input"), "The Gentlemen");
  assert.equal(await p.inputValue("[data-filter=lang]"), initial[1]);
  assert.equal(await p.isEnabled("[data-filter=lang]"), true);
  assert.ok(await p.isVisible(".resultLine [data-market]"));
  await p.click("[data-worldwide]");
  await p.waitForSelector('#results [data-detail="t236235"]');
  await p.fill(".query input", "");
  await p.waitForSelector("#results .card");
  assert.equal(await p.inputValue("[data-filter=lang]"), initial[1]);
  assert.equal(await p.locator("[data-worldwide]").count(), 0);
});
test("IMDb and TMDB links return only the selected type without sending pasted tracking data", async (t) => {
  const p = await open(t);
  const calls = [];
  await p.route("**/catalog/lookup/**", (r) => {
    const url = new URL(r.request().url());
    const lookup = url.pathname.split("/lookup/")[1];
    calls.push(lookup + url.search);
    const tv = lookup.includes("tv/") || lookup.includes("tt13210838");
    return r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { items: [example(tv)], page: 1, pages: 1, total: 1 },
    });
  });
  await p.click("#search");
  await p.click('[data-kind="movie"]');
  for (const [q, key, id] of [
    ["https://www.imdb.com/title/tt8367814/?ref_=private", "imdb/tt8367814", "522627"],
    ["tt13210838", "imdb/tt13210838", "t236235"],
    [
      "https://www.themoviedb.org/movie/522627-the-gentlemen?language=en-GB",
      "movie/522627",
      "522627",
    ],
    ["themoviedb.org/tv/236235-the-gentlemen", "tv/236235", "t236235"],
  ]) {
    await p.fill(".query input", q);
    await p.keyboard.press("Enter");
    await p.waitForSelector('#results [data-detail="' + id + '"]');
    assert.match(await p.textContent(".resultLine"), /Exact ID/);
    assert.equal(await p.locator("#results .card").count(), 1);
    assert.equal(calls.at(-1), key + "?kids=0");
  }
  assert.equal(
    await p.evaluate(() => studio.get("search").some((q) => q.includes("private"))),
    false,
  );
  assert.deepEqual(
    await p.evaluate(() =>
      [
        "www.imdb.com.example/title/tt8367814",
        "https://www.themoviedb.org@evil.example/movie/522627",
        "tt12",
      ].map(titleLookup),
    ),
    ["", "", ""],
  );
  await p.fill(".query input", "The Gentlemen");
  await p.waitForSelector("[data-worldwide]");
  assert.equal(await p.isEnabled('[data-kind="movie"]'), true);
});
