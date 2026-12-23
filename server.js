const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
if (fs.existsSync(path.join(__dirname, ".env")))
  process.loadEnvFile(path.join(__dirname, ".env"));
const key = process.env.TMDB_API_KEY,
  token = process.env.TMDB_READ_TOKEN;
const genres = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
  10759: "Action & Adventure",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
};
async function api(url) {
  const show = url.pathname.match(/^\/api\/show\/(\d{1,10})(?:\/(\d{1,5}))?$/);

  if (!key && !token) return null;
  const method = url.pathname.slice(5),
    params = new URLSearchParams({ language: "en-US", include_adult: "false" });
  let route;
  const match = method.match(/^(video|providers)\/(movie|tv)\/(\d+)$/);
  if (show) route = "tv/" + show[1] + (show[2] ? "/season/" + show[2] : "");
  else if (method === "search") {
    params.set("query", (url.searchParams.get("q") || "").slice(0, 150));
    route = "search/multi";
  } else if (method === "trending") route = "trending/all/week";
  else if (match)
    route =
      match[2] +
      "/" +
      match[3] +
      "/" +
      (match[1] === "video" ? "videos" : "watch/providers");
  else return null;
  if (!token) params.set("api_key", key);
  const response = await fetch(
    "https://api.themoviedb.org/3/" + route + "?" + params,
    {
      headers: token ? { Authorization: "Bearer " + token } : {},
      signal: AbortSignal.timeout(7000),
    },
  );
  if (!response.ok) throw Error();
  const data = await response.json();
  if (show) {
    const field = show[2] ? "episodes" : "seasons",
      key = show[2] ? "episode_number" : "season_number";
    return (data[field] || [])
      .filter((x) => Number.isSafeInteger(x[key]) && x[key] > 0)
      .map((x) => ({
        number: x[key],
        name: String(x.name || ""),
        count: Number(x.episode_count) || 0,
      }))
      .sort((a, b) => a.number - b.number);
  }
  const { results } = data;
  if (match) {
    if (match[1] === "video") {
      const videos = results.filter(
        (v) =>
          v.site === "YouTube" &&
          v.type === "Trailer" &&
          /^[\w-]{11}$/.test(v.key),
      );
      return { video: (videos.find((v) => v.official) || videos[0])?.key };
    }
    const country = results[url.searchParams.get("region")];
    return Object.entries({
      flatrate: "Stream",
      free: "Free",
      ads: "With ads",
      rent: "Rent",
      buy: "Buy",
    })
      .filter(([k]) => country?.[k]?.length)
      .map(([k, label]) => [
        label,
        country[k].map((x) => x.provider_name).join(", "),
      ]);
  }
  const image = (file, size) =>
    file && /^\/[\w.-]+$/.test(file)
      ? "https://image.tmdb.org/t/p/" + size + file
      : "";
  return results
    .filter((t) => ["movie", "tv"].includes(t.media_type) && !t.adult)
    .map((t) => ({
      id: (t.media_type === "tv" ? "t" : "") + t.id,
      title: t.title || t.name,
      language: t.original_language,
      year: (t.release_date || t.first_air_date || "").slice(0, 4),
      genres: (t.genre_ids || []).map((g) => genres[g]).filter(Boolean),
      rating: t.vote_average,
      poster: image(t.poster_path, "w342"),
      back: image(t.backdrop_path, "w780"),
      summary: t.overview,
    }));
}
const types = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  jpg: "image/jpeg",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  txt: "text/plain",
  png: "image/png",
  json: "application/json",
  webmanifest: "application/manifest+json",
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/player") {
      return await require("./shield.js").handle(
        req,
        res,
        server.address().port,
        process.env.WEE_PLAYER_TEST === "1",
      );
    }
    if (url.pathname.startsWith("/api/")) {
      const data = await api(url);
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(data));
    }
    const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (
      !/^(assets\/supabase\.js|manifest\.webmanifest|sw\.js|discover\.json|index\.html|style\.css|app\.js|catalog\.js|assets\/[\w-]+\.(jpg|svg|woff2|txt|png))$/.test(
        file,
      )
    ) {
      res.writeHead(404);
      return res.end();
    }
    const body = await fs.promises.readFile(path.join(__dirname, file));
    res.setHeader("Content-Type", types[file.split(".").pop()]);
    res.end(body);
  } catch {
    res.writeHead(502);
    res.end("Unavailable");
  }
});
server.listen(Number(process.env.PORT || 3030), "127.0.0.1", () =>
  console.log("WeeMovies running at http://127.0.0.1:" + server.address().port),
);
