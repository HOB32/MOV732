const { test } = require("node:test");
const assert = require("node:assert/strict");

async function fixture(t, responses) {
  const { api } = await import("../backend/catalog-api.mjs");
  const calls = [];
  t.mock.method(global, "fetch", async (url) => {
    const u = new URL(url);
    const key = u.pathname.slice(3);
    assert.equal(u.origin, "https://api.themoviedb.org");
    assert.ok(key in responses, key);
    calls.push([key, u.searchParams.get("external_source")]);
    return Response.json(responses[key]);
  });
  const get = (key) => api(new URL("https://fixture/api/" + key), "fixture", null);
  return { get, calls };
}

test("Exact search keeps movie and TV IDs distinct and applies kids and adult filtering", async (t) => {
  const movie = { id: 522627, title: "The Gentlemen", genres: [{ id: 80 }] };
  const show = { id: 522627, name: "Another show", genres: [{ id: 10751 }] };
  const { get, calls } = await fixture(t, {
    "movie/522627": movie,
    "tv/522627": show,
    "movie/11": movie,
    "find/tt8367814": {
      movie_results: [
        { ...movie, genre_ids: [80] },
        { ...movie, id: 456, adult: true },
      ],
      tv_results: [],
    },
    "find/tt13210838": {
      movie_results: [],
      tv_results: [{ ...show, id: 236235, genre_ids: [10751] }],
    },
  });
  for (const id of [
    "movie/01",
    "movie/0",
    "movie/12345678901",
    "show/77",
    "tv/77/1",
    "imdb/tt838",
    "imdb/tt8367814/feed",
    "imdb/https://example.org",
  ]) {
    assert.equal(await get("lookup/" + id), null, id);
  }
  assert.deepEqual(calls, []);
  const ids = async (id) => (await get("lookup/" + id)).items.map((t) => t.id);
  assert.deepEqual(await ids("movie/522627"), ["522627"]);
  assert.deepEqual(await ids("tv/522627"), ["t522627"]);
  assert.equal(await get("lookup/movie/11"), null);
  assert.deepEqual(await ids("imdb/tt8367814"), ["522627"]);
  assert.deepEqual(await ids("imdb/tt13210838"), ["t236235"]);
  assert.deepEqual(await ids("imdb/tt8367814?kids=1"), []);
  assert.deepEqual(await ids("movie/522627?kids=1"), []);
  assert.deepEqual(await ids("tv/522627?kids=1"), ["t522627"]);
  assert.deepEqual(
    calls.filter(([key]) => key.startsWith("find/")).map((c) => c[1]),
    ["imdb_id", "imdb_id"],
  );
});
