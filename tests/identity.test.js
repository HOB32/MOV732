const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
test("Playback reference keys separate a film, same-number show and each episode", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const calls = [];
  t.mock.method(global, "fetch", async (href) => {
    const u = new URL(href);
    calls.push(u.pathname);
    if (u.pathname.endsWith("movie/77"))
      return Response.json({ id: 77, runtime: 113, imdb_id: "tt8367814" });
    return Response.json({
      episodes: [
        { show_id: 77, season_number: 1, episode_number: 1, runtime: 68 },
        { show_id: 77, season_number: 1, episode_number: 2, runtime: 64 },
        { show_id: 55, season_number: 1, episode_number: 3, runtime: 44 },
      ],
    });
  });
  const get = (key) => api(new URL("https://test/api/identity/" + key), "fixture", null);
  for (const key of [
    "movie/77/1/1",
    "movie/t77",
    "tv/77",
    "tv/77/1/0",
    "tv/77/1/100000",
    "movie/00077",
    "show/77",
    "tv/77/1",
  ])
    assert.equal(await get(key), null);
  assert.deepEqual(calls, []);
  assert.deepEqual(await get("movie/77"), { path: "movie/77", seconds: 6780, imdb: "tt8367814" });
  for (const [n, seconds] of [
    [1, 4080],
    [2, 3840],
  ])
    assert.deepEqual(await get("tv/77/1/" + n), { path: "tv/77/1/" + n, seconds });
  assert.equal(await get("tv/77/1/3"), null);
  assert.equal(await get("tv/77/1/4"), null);
  assert.equal(await get("movie/78"), null);
  assert.deepEqual(calls, ["/3/movie/77", "/3/tv/77/season/1", "/3/movie/78"]);
});
test("The same title is insufficient to match a film, season or episode", () => {
  const guard = vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../assets/player-plus.js"), "utf8") + "\nplayerPlus",
  );
  for (const data of [
    { tmdb_id: 236235 },
    { type: "tv" },
    { mediaType: "series" },
    { title: "The Gentlemen S01E01 (2024)" },
  ])
    assert.equal(guard.wrongMedia("movie/522627", data), true);
  assert.equal(
    guard.wrongMedia("movie/522627", { type: "movie", season: 1, episode: 1, tmdbId: "522627" }),
    false,
  );
  for (const data of [
    { tmdbId: 522627 },
    { media_type: "movie" },
    { season_number: 2 },
    { episode: 2 },
    { title: "The Gentlemen S1 · E3" },
  ])
    assert.equal(guard.wrongMedia("tv/236235/1/1", data), true);
  assert.equal(
    guard.wrongMedia("tv/236235/1/1", {
      type: "tv",
      season: 1,
      episode: "01",
      title: "The Gentlemen S01E01",
    }),
    false,
  );
  for (const duration of [4020, 4080, 4600, 9000])
    assert.equal(guard.wrongLength(6780, duration), true);
  for (const duration of [0, NaN, Infinity, 6700, 6500, 6783])
    assert.equal(guard.wrongLength(6780, duration), false);
  assert.equal(guard.wrongLength(0, 5000), false);
  const reference = { year: 2020, imdb: "tt8367814" };
  for (const data of [
    { title: "The Gentlemen (2024)" },
    { imdbId: "tt13210838" },
    { title: "Season 01 Episode 01" },
    { type: "TV" },
  ])
    assert.equal(guard.wrongMedia("movie/522627", data, reference), true);
  for (const data of [
    { title: "The Gentlemen (2019)" },
    { imdb_id: "tt8367814" },
    { title: "1917" },
    { season: {}, tmdbId: [] },
  ])
    assert.equal(guard.wrongMedia("movie/522627", data, reference), false);
  assert.equal(guard.wrongMedia("tv/236235/1/2", { title: "The_Gentlemen_S01E01_2024" }), true);
});
