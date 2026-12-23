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
const image = (file, size) =>
  file && /^\/[\w.-]+$/.test(file)
    ? "https://image.tmdb.org/t/p/" + size + file
    : "";
const cache = new Map();
async function read(route, fields, key, token) {
  const params = new URLSearchParams({
    language: "en-US",
    include_adult: "false",
    ...fields,
  });
  const index = route + "?" + params;
  const hit = cache.get(index);
  if (hit && Date.now() < hit.until) return hit.promise;
  if (!token) params.set("api_key", key);
  const promise = fetch(
    "https://api.themoviedb.org/3/" + route + "?" + params,
    {
      headers: token ? { Authorization: "Bearer " + token } : {},
      signal: AbortSignal.timeout(6500),
      redirect: "error",
    },
  )
    .then((r) => {
      if (!r.ok) throw Error("TMDB unavailable");
      return r.json();
    })
    .catch((e) => {
      cache.delete(index);
      throw e;
    });
  if (cache.size >= 90) cache.delete(cache.keys().next().value);
  if (!route.startsWith("search/"))
    cache.set(index, { until: Date.now() + 3600000, promise });
  return promise;
}
function clean(results, type) {
  return results
    .filter(
      (t) =>
        !t.adult &&
        ["tv", "movie"].includes(type || t.media_type) &&
        Number.isInteger(t.id),
    )
    .map((t) => ({
      id: ((type || t.media_type) === "tv" ? "t" : "") + t.id,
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
export async function api(url, key, token) {
  if (!key && !token) return null;
  const method = url.pathname.slice(5);
  const get = (route, params = {}) => read(route, params, key, token);
  const region = /^[A-Z]{2}$/.test(url.searchParams.get("region"))
    ? url.searchParams.get("region")
    : "US";
  if (method === "weekly") {
    const [theaters, weekly, television] = await Promise.all([
      Promise.all(
        [1, 2].map((page) => get("movie/now_playing", { region, page })),
      ),
      Promise.all([1, 2].map((page) => get("trending/movie/week", { page }))),
      get("trending/tv/week"),
    ]);
    const pool = new Map(
      theaters
        .flatMap((r) => r.results)
        .filter((t) => !t.adult && t.poster_path)
        .map((t) => [t.id, t]),
    );
    const ranked = new Map();
    for (const film of weekly.flatMap((r) => r.results))
      if (pool.has(film.id)) ranked.set(film.id, pool.get(film.id));
    for (const [id, film] of pool) if (!ranked.has(id)) ranked.set(id, film);
    return {
      region,
      date: new Date().toISOString().slice(0, 10),
      cinema: clean([...ranked.values()], "movie").slice(0, 10),
      tv: clean(
        television.results.filter((t) => t.poster_path),
        "tv",
      ).slice(0, 10),
    };
  }
  const keyword = { christian: "253695|348144|386831", true_story: "9672" };
  if (Object.hasOwn(keyword, method)) {
    const both = await Promise.all(
      ["movie", "tv"].map(async (type) =>
        clean(
          (
            await get("discover/" + type, {
              with_keywords: keyword[method],
              sort_by: "popularity.desc",
            })
          ).results.filter((t) => t.poster_path),
          type,
        ),
      ),
    );
    return both.flatMap((items, i) => items.slice(0, i === 0 ? 20 : 10));
  }
  if (method === "trending")
    return clean((await get("trending/all/week")).results);
  if (method === "search") {
    const query = (url.searchParams.get("q") || "").trim().slice(0, 150);
    return query ? clean((await get("search/multi", { query })).results) : [];
  }
  const show = method.match(/^show\/(\d{1,10})(?:\/(\d{1,5}))?$/);
  const match = method.match(/^(video|providers)\/(movie|tv)\/(\d{1,10})$/);
  if (!show && !match) return null;
  const data = await get(
    show
      ? "tv/" + show[1] + (show[2] ? "/season/" + show[2] : "")
      : match[2] +
          "/" +
          match[3] +
          "/" +
          (match[1] === "video" ? "videos" : "watch/providers"),
  );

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
    const country = results[region];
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

  return null;
}
