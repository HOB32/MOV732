const { test } = require("node:test");
const assert = require("node:assert/strict");
test("Catalog passes validated filters to both TMDB endpoints and caps page counts", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const calls = [];
  t.mock.method(global, "fetch", async (href) => {
    const u = new URL(href);
    calls.push(u);
    const tv = u.pathname.includes("/tv");
    const good = {
      id: 17,
      title: "Test",
      release_date: "2022-03-12",
      genre_ids: [18],
      original_language: "en",
      vote_average: 8,
    };
    if (tv) {
      good.first_air_date = good.release_date;
      delete good.release_date;
    }
    return Response.json({
      results: [good, { ...good, id: 55, adult: true }],
      total_pages: 603,
      total_results: 12059,
    });
  });
  const run = (q) => api(new URL("https://test/api/browse?" + q), "mock", null);
  for (const q of [
    "kind=people",
    "year=2100",
    "page=0",
    "page=501",
    "genre=9999",
    "lang=path",
    "sort=none",
    "q=test&lang=en",
    "page=1.5",
    "collection=no",
  ])
    assert.equal(await run(q), null);
  assert.equal(calls.length, 0);
  const r = await run(
    "kind=all&year=2022&genre=28&lang=ko&rating=7&sort=rating&page=17",
  );
  assert.equal(r.pages, 500);
  assert.equal(r.page, 17);
  assert.deepEqual(
    r.items.map((t) => t.id),
    ["17", "t17"],
  );
  for (const [i, u] of calls.entries()) {
    assert.equal(u.pathname, i ? "/3/discover/tv" : "/3/discover/movie");
    assert.equal(u.searchParams.get("with_genres"), i ? "10759" : "28");
    assert.equal(u.searchParams.get("sort_by"), "vote_average.desc");
    assert.equal(u.searchParams.get("vote_average.gte"), "7");
    assert.equal(u.searchParams.get("with_original_language"), "ko");
    assert.equal(u.searchParams.get("page"), "17");
    assert.equal(
      u.searchParams.get(i ? "first_air_date_year" : "primary_release_year"),
      "2022",
    );
  }
  await run("kind=all&q=test&year=2022");
  assert.equal(calls[2].pathname, "/3/search/movie");
  assert.equal(calls[3].pathname, "/3/search/tv");
  assert.equal(calls[3].searchParams.get("first_air_date_year"), "2022");
  assert.equal(calls[2].searchParams.get("primary_release_year"), "2022");
});
