const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("The saved directory has 600 distinct portrait cards with resolvable credits", () => {
  const { actors, all } = require("../discover.json");
  const catalog = vm.runInNewContext(
    fs.readFileSync(require.resolve("../catalog.js"), "utf8") + ";catalog",
  );
  const titles = new Set([...catalog, ...all].map((t) => t.id));
  assert.equal(new Set(actors.map((p) => p.id)).size, actors.length);
  assert.ok(actors.length >= 600);
  for (const person of actors) {
    assert.ok(person.name && person.id > 0 && person.credits.length > 0);
    assert.match(
      person.photo,
      /^https:\/\/image\.tmdb\.org\/t\/p\/w185\/[\w.-]+$/,
    );
    assert.ok(
      person.credits.every(([id]) => titles.has(id)),
      person.name,
    );
  }
});
test("Actor search validates input, filters matches, and limits public fields", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const run = (path) => api(new URL("https://test/api/" + path), "mock", null);
  const calls = [];
  t.mock.method(global, "fetch", async (href) => {
    calls.push(new URL(href));
    const actor = {
      id: 45,
      name: "Test",
      known_for_department: "Acting",
      profile_path: "/p.jpg",
      biography: "private",
      known_for: [{ media_type: "tv", name: "TV Title" }],
    };
    return Response.json({
      results: [
        actor,
        { ...actor, id: 14, adult: true },
        { ...actor, id: 37, known_for_department: "Writing" },
      ],
      total_pages: 800,
    });
  });
  for (const path of [
    "actors",
    "actors?q=%20",
    "actors?q=" + "a".repeat(101),
    "actors?q=a&page=0",
    "actors?q=z&page=501",
    "actor/-30",
    "actor/0",
    "actor/31/combined_credits",
  ])
    assert.equal(await run(path), null);
  assert.equal(calls.length, 0);
  const result = await run("actors?q=Zo%C3%AB+Smith&page=2");
  assert.equal(calls[0].pathname, "/3/search/person");
  assert.equal(calls[0].searchParams.get("query"), "Zoë Smith");
  assert.equal(calls[0].searchParams.get("include_adult"), "false");
  assert.deepEqual(result, {
    page: 2,
    pages: 500,
    items: [
      {
        name: "Test",
        id: 45,
        known: "TV Title",
        photo: "https://image.tmdb.org/t/p/w185/p.jpg",
      },
    ],
  });
});
test("Credits group acting roles by media type and ID, without crew or adult entries", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const film = {
    id: 7,
    title: "Seven",
    media_type: "movie",
    character: "One",
    vote_count: 800,
    order: 1,
    release_date: "1995-01-01",
  };
  t.mock.method(global, "fetch", async (href) => {
    const u = new URL(href);
    assert.equal(u.searchParams.get("append_to_response"), "combined_credits");
    return Response.json({
      id: 82,
      name: "Test",
      adult: u.pathname.endsWith("83"),
      profile_path: "//example.org/test.jpg",
      combined_credits: {
        cast: [
          film,
          { ...film, character: "Two" },
          film,
          {
            id: 7,
            media_type: "tv",
            name: "Show",
            first_air_date: "2020-02-01",
            character: "Self",
            vote_count: 1,
          },
          { ...film, id: 22, adult: true },
        ],
        crew: [{ ...film, id: 33 }],
      },
    });
  });
  const run = (id) =>
    api(new URL("https://test/api/actor/" + id), "mock", null);
  const { profile, items } = await run(82);
  assert.equal(profile.photo, "");
  assert.deepEqual(
    items.map((t) => [t.id, t.title, t.year, t.character]),
    [
      ["7", "Seven", "1995", "One / Two"],
      ["t7", "Show", "2020", "Self"],
    ],
  );
  assert.equal(await run(83), null);
  assert.equal(await run(84), null);
});

test("Mobile actor search opens movie and TV details and restores the directory", async (t) => {
  const { chromium } = require("playwright-core");
  const path = require("node:path");
  const launch = (channel) =>
    chromium.launch({ channel, chromiumSandbox: true });
  const browser = await launch("chrome").catch(() => launch("msedge"));
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(7000);
  const base = "https://hob32.github.io/MOV732/";
  const profile = { id: 90000011, name: "Example Artist", photo: "" };
  const movie = {
    id: "90000012",
    title: "Movie One",
    genres: [],
    character: "Captain",
    year: "2018",
  };
  const items = [
    movie,
    {
      ...movie,
      id: "t90000012",
      title: "Show Two",
      year: "2019",
      character: "Pilot",
    },
  ];
  await p.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.href.startsWith(base))
      return r.fulfill({
        path: path.resolve(
          __dirname,
          "..",
          u.pathname.slice(8) || "index.html",
        ),
      });
    const headers = { "Access-Control-Allow-Origin": new URL(base).origin };
    if (u.pathname.endsWith("/catalog/actors"))
      return r.fulfill({ headers, json: { items: [profile], pages: 1 } });
    if (u.pathname.endsWith("/catalog/actor/" + profile.id))
      return r.fulfill({ headers, json: { profile, items } });
    return r.abort();
  });
  await p.goto(base + "#actors");
  await p.waitForSelector(".actorCard");
  assert.equal(await p.locator(".actorCard").count(), 30);
  await p.click('[aria-label="Next page"]');
  await p.waitForSelector('[aria-current=page][data-pg="2"]');
  await p.click(".actorCard b");
  await p.waitForSelector(".filmography .card");
  await p.click("[data-return]");
  await p.waitForSelector('[aria-current=page][data-pg="2"]');
  await p.fill('[aria-label="Search actors"]', profile.name);
  await p.click('[data-person="90000011"] .headshot');
  await p.click("[data-credit-kind=tv]");
  await p.fill('[aria-label="Search credits"]', "pilot");
  await p.selectOption('[aria-label="Credit year"]', "2019");
  assert.equal(await p.innerText(".filmography .card > span"), "Show Two");
  await p.click(".filmography .card");
  await p.waitForSelector("dialog [data-choose]");
  await p.keyboard.press("Escape");
  await p.click("[data-credit-kind=movie]");
  await p.fill('[aria-label="Search credits"]', "");
  await p.selectOption('[aria-label="Credit year"]', "");
  await p.click(".filmography .card");
  await p.waitForSelector("dialog [data-embed]");
  await p.keyboard.press("Escape");
  await p.click("[data-return]");
  await p.waitForSelector(".actorCard");
  assert.equal(
    await p.inputValue('[aria-label="Search actors"]'),
    profile.name,
  );
});
