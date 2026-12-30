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
// Keep only country codes for short-lived title availability checks. Provider
// lists contain far more data than we need for a search results page.
const markets = new Map();
async function inRegion(items, region, get) {
  const matches = [];
  for (let i = 0; i < items.length; i += 4) {
    const group = items.slice(i, i + 4);
    const checks = await Promise.all(
      group.map(async (item) => {
        let record = markets.get(item.id);
        if (!record || record.until < Date.now()) {
          const path = item.id.startsWith("t")
            ? "tv/" + item.id.slice(1)
            : "movie/" + item.id;
          const request = get(path + "/watch/providers").then(
            (data) =>
              new Set(
                Object.entries(data.results || {})
                  .filter(([, offers]) =>
                    ["ads", "rent", "flatrate", "free", "buy"].some(
                      (type) => offers[type]?.length,
                    ),
                  )
                  .map(([country]) => country),
              ),
          );
          record = { request, until: Date.now() + 3600000 };
          if (markets.size >= 1000) markets.delete(markets.keys().next().value);
          markets.set(item.id, record);
          request.catch(() => markets.delete(item.id));
        }
        return (await record.request).has(region);
      }),
    );
    matches.push(...group.filter((_, index) => checks[index]));
  }
  return matches;
}
function localFields(region, lang) {
  return {
    watch_region: region,
    with_watch_monetization_types: "flatrate|free|ads|rent|buy",
    ...(lang ? { with_original_language: lang } : {}),
  };
}
function weeklyOrder(items, trends) {
  const positions = new Map(clean(trends.results).map((t, i) => [t.id, i]));
  return [...items].sort(
    (a, b) =>
      (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity),
  );
}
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
  if (!route.startsWith("search/") && !route.endsWith("/watch/providers"))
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
      ...(t.release_date || t.first_air_date ? {date:t.release_date || t.first_air_date} : {}),
      genres: (t.genre_ids || []).map((g) => genres[g]).filter(Boolean),
      rating: t.vote_average,
      poster: image(t.poster_path, "w342"),
      back: image(t.backdrop_path, "w780"),
      summary: t.overview,
    }));
}
function actor(person) {
  if (
    !person ||
    person.adult ||
    !person.name ||
    !Number.isSafeInteger(person.id) ||
    person.id < 1
  )
    return null;
  const known = (person.known_for || []).find(
    (t) =>
      !t.adult && ["movie", "tv"].includes(t.media_type) && (t.title || t.name),
  );
  return {
    id: person.id,
    name: person.name,
    photo: image(person.profile_path, "w185"),
    known: known?.title || known?.name || "",
  };
}

function actingCredits(cast) {
  const credits = new Map();
  for (const entry of cast) {
    const [title] = clean([entry]);
    if (!title?.title || entry.id < 1) continue;
    const role = String(entry.character || "").trim();
    if (!credits.has(title.id)) {
      // Give lead roles priority over guest and archive appearances.
      const billing =
        entry.order == null ? 1 : 1 + Math.min(40, entry.order) / 24;
      const weight =
        /^(self|himself|herself|themselves)\b|archive footage/i.test(role)
          ? 0.15
          : 1;
      credits.set(title.id, {
        ...title,
        roles: new Set(),
        relevance: (weight * Math.log1p(entry.vote_count || 0)) / billing,
      });
    }
    if (role) credits.get(title.id).roles.add(role);
  }
  return [...credits.values()]
    .sort((a, b) => b.relevance - a.relevance)
    .map(({ roles, relevance, ...title }) => ({
      ...title,
      character: [...roles].join(" / "),
    }));
}

// Resolve the series ID inside the catalog. No app credentials, viewer data
// or viewing position are sent to the community timestamp service.
const segmentCache = new Map();
async function skipTimes(get, id, s, e) {
  const key = [id, s, e].join("/");
  const cached = segmentCache.get(key);
  if (cached && cached.until > Date.now()) return cached.result;
  const result = (async () => {
    const ids = await get("tv/" + id + "/external_ids");
    if (!/^tt\d{7,12}$/.test(ids.imdb_id)) return [];
    const params = new URLSearchParams({
      imdb_id: ids.imdb_id,
      season: s,
      episode: e,
    });
    const response = await fetch("https://api.introdb.app/segments?" + params, {
      signal: AbortSignal.timeout(3800),
      redirect: "error",
    });
    if (!response.ok) throw Error("Markers unavailable");
    const data = await response.json();
    if (
      data.imdb_id !== ids.imdb_id ||
      Number(data.season) !== Number(s) ||
      Number(data.episode) !== Number(e)
    )
      return [];
    const markers = [];
    for (const kind of ["recap", "intro"]) {
      const segment = data[kind];
      if (!segment || data["no_" + kind]) continue;
      const start = segment.start_sec,
        end = segment.end_sec;
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end - start < 1 ||
        end - start > (kind === "intro" ? 300 : 480)
      )
        continue;
      if (segment.confidence != null && Number(segment.confidence) < 0.5)
        continue;
      markers.push({ kind, start, end });
    }
    return markers.sort((a, b) => a.start - b.start);
  })().catch(() => {
    segmentCache.delete(key);
    return [];
  });
  if (segmentCache.size >= 200)
    segmentCache.delete(segmentCache.keys().next().value);
  segmentCache.set(key, { result, until: Date.now() + 3600000 });
  return result;
}

export async function api(url, key, token) {
  if (!key && !token) return null;
  const method = url.pathname.slice(5);
  const get = (route, params = {}) => read(route, params, key, token);
  const region = /^[A-Z]{2}$/.test(url.searchParams.get("region"))
    ? url.searchParams.get("region")
    : "US";
  const regional = url.searchParams.has("region");
  const language = url.searchParams.get("lang") ?? "";
  if (
    (regional && !/^[A-Z]{2}$/.test(url.searchParams.get("region"))) ||
    (language && !/^[a-z]{2}$/.test(language))
  )
    return null;

  const kids = url.searchParams.get("kids") === "1";
  function familyTitle(t) {
    return (
      t.genres.some((g) => g === "Kids" || g === "Family") &&
      !t.genres.some((g) =>
        ["Crime", "Horror", "Thriller", "War", "War & Politics"].includes(g),
      )
    );
  }
  // Exact searches take validated identifiers, never URLs to fetch. Keep the
  // film and series namespaces independent even for equal numeric IDs.
  const lookup = method.match(/^lookup\/(?:(movie|tv)\/([1-9]\d{0,9})|imdb\/(tt\d{7,12}))$/);
  if (lookup) {
    const [, kind, id, imdb] = lookup;
    let records;
    if (imdb) {
      const data = await get("find/" + imdb, { external_source:"imdb_id" });
      records = [
        ...clean(data.movie_results || [], "movie"),
        ...clean(data.tv_results || [], "tv")
      ];
    } else {
      const title = await get(kind + "/" + id);
      if (title.id !== Number(id)) return null;
      records = clean([{ ...title, genre_ids: (title.genres || []).map(g => g.id) }], kind);
    }
    const items = records.filter(t => t.title && (!kids || familyTitle(t)));
    return { items, page:1, pages:1, total:items.length };
  }

  // Look up exactly the film or episode requested. TMDB film and series IDs
  // occupy separate namespaces. A series average cannot identify an episode.
  const identity = method.match(/^identity\/(movie|tv)\/([1-9]\d{0,9})(?:\/([1-9]\d{0,4})\/([1-9]\d{0,4}))?$/);
  if (identity) {
    const [, type, id, season, episode] = identity;
    const tv = type === "tv";
    if (tv !== Boolean(season)) return null;
    // Reuse the season response cached for the episode picker. The standalone
    // episode endpoint doesn't include the parent show's ID.
    const entry = await get(tv ? "tv/" + id + "/season/" + season : "movie/" + id);
    const data = tv ? entry.episodes?.find(x => x.episode_number === Number(episode)) : entry;
    if (!data || data.adult || (tv
      ? data.show_id !== Number(id) || data.season_number !== Number(season)
      : data.id !== Number(id))) return null;
    return {
      path: identity[0].slice(9),
      seconds: Number.isInteger(data.runtime) && data.runtime > 0 && data.runtime < 1440
        ? data.runtime * 60 : 0,
      ...(!tv && /^tt\d{7,12}$/.test(data.imdb_id) ? { imdb: data.imdb_id } : {}),
    };
  }
  const episodes = method.match(/^airing\/([1-9]\d{0,9})$/);
  if (episodes) {
    const data = await get("tv/" + episodes[1]);
    if (data.adult) return null;
    const episode = e => e?.episode_number && e.season_number && e.air_date
      ? {code:e.season_number + ":" + e.episode_number, date:e.air_date, name:String(e.name || "")}
      : null;
    return {latest:episode(data.last_episode_to_air),next:episode(data.next_episode_to_air)};
  }
  if (method === "tonight" && regional) {
    const minutes = Number(url.searchParams.get("minutes"));
    const mood = url.searchParams.get("mood") || "any";
    const family = kids || url.searchParams.get("family") === "1";
    const moods = {any:"",laugh:"35",escape:"12|14|878|10759|10765",intense:"28|53|80|9648",
      gentle:"16|10751|35|10402",love:"10749|18",real:"99|36"};
    if (![30,45,60,90,120,150,180,240].includes(minutes) || !Object.hasOwn(moods,mood)) return null;
    const groups = await Promise.all(["movie","tv"].map(async type => {
      const tv = type === "tv";
      const result = await get("discover/"+type,{
        ...localFields(region,language),sort_by:"popularity.desc",
        "with_runtime.gte":tv ? 8 : Math.min(minutes,40),"with_runtime.lte":minutes,
        "vote_count.gte":5,[tv ? "first_air_date.lte" : "primary_release_date.lte"]:new Date().toISOString().slice(0,10),
        with_genres:family ? (tv?"10762|10751":"10751") : moods[mood],
        ...(family ? {without_genres:"27,80,53,10752,10768"} : {})
      });
      return clean(result.results||[],type).filter(t=>t.poster && (!family||familyTitle(t)));
    }));
    return {items:groups.flat()};
  }
  if (method === "find" && regional && !kids) {
    const kind = url.searchParams.get("by"), query = (url.searchParams.get("q")||"").trim();
    const route = {director:"person",studio:"company",franchise:"collection"};
    if (!Object.hasOwn(route,kind) || query.length < 2 || query.length>80) return null;
    const results = (await get("search/"+route[kind],{query})).results || [];
    const best = (kind==="director" && results.find(p=>p.known_for_department==="Directing" && !p.adult)) ||
      results.find(p=>!p.adult);
    if (!best?.id) return {items:[]};
    let list;
    if (kind==="studio") {
      const groups = await Promise.all(["movie","tv"].map(async type =>
        clean((await get("discover/"+type,{...localFields(region,language),with_companies:best.id})).results||[],type)));
      list = groups.flat();
    } else {
      const data = await get(kind==="director" ? "person/"+best.id+"/combined_credits" : "collection/"+best.id);
      const entries = kind==="director" ? clean((data.crew||[]).filter(e=>e.job==="Director")) : clean(data.parts||[],"movie");
      list = await inRegion(entries.filter(t=>!language||t.language===language).slice(0,16),region,get);
    }
    return {label:String(best.name || query),items:[...new Map(list.map(t=>[t.id,t])).values()]};
  }
  if (method === "services" && regional) {
    const list = await Promise.all(
      ["movie", "tv"].map((type) =>
        get("watch/providers/" + type, { watch_region: region }),
      ),
    );
    const providers = new Map();
    for (const [index, data] of list.entries())
      for (const row of data.results || []) {
        if (!Number.isSafeInteger(row.provider_id) || !row.provider_name)
          continue;
        const id = row.provider_id;
        if (!providers.has(id))
          providers.set(id, {
            id,
            name: row.provider_name,
            movie: false,
            tv: false,
          });
        providers.get(id)[index ? "tv" : "movie"] = true;
      }
    return [...providers.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  const art = method.match(/^art\/(movie|tv)\/([1-9]\d{0,9})$/);
  if (art) {
    const data = await get(art[1] + "/" + art[2] + "/images", {
      include_image_language: "en,null",
      language: "en",
    });
    const logo = (data.logos || []).find(
      (x) =>
        x.iso_639_1 === "en" && x.aspect_ratio >= 1.25 && x.aspect_ratio <= 8,
    );
    return { logo: image(logo?.file_path, "w500") };
  }

  if (method === "actors") {
    const query = (url.searchParams.get("q") || "").trim();
    const page = Number(url.searchParams.get("page") || "1");
    if (
      !query ||
      query.length > 100 ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 500
    )
      return null;
    const data = await get("search/person", { query, page });
    return {
      items: data.results
        .filter((p) => p.known_for_department === "Acting")
        .map(actor)
        .filter(Boolean),
      page,
      pages: Math.min(500, Math.max(1, data.total_pages || 1)),
    };
  }
  const person = method.match(/^actor\/([1-9]\d{0,9})$/);
  if (person) {
    const data = await get("person/" + person[1], {
      append_to_response: "combined_credits",
    });
    const profile = actor(data);
    if (
      !profile ||
      String(profile.id) !== person[1] ||
      !Array.isArray(data.combined_credits?.cast)
    )
      return null;
    return { profile, items: actingCredits(data.combined_credits.cast) };
  }
  if (method === "weekly" && url.searchParams.has("lang")) {
    const discover = (type) =>
      get("discover/" + type, {
        page: 1,
        ...localFields(region, language),
        ...(kids
          ? {
              with_genres: type === "movie" ? "10751" : "10762|10751",
              without_genres: "27|53|80|10768|10752",
            }
          : {}),
        sort_by: "popularity.desc",
      });
    const [movies, shows, trends, cinemas] = await Promise.all([
      discover("movie"),
      discover("tv"),
      get("trending/all/week", { page: 1 }),
      kids
        ? []
        : Promise.all(
            [1, 2].map((page) => get("movie/now_playing", { region, page })),
          ),
    ]);
    const valid = (t) =>
      t.poster &&
      t.title &&
      (!language || t.language === language) &&
      (!kids || familyTitle(t));
    const film = clean(movies.results, "movie").filter(valid);
    const tv = clean(shows.results, "tv").filter(valid);
    const now = clean(
      cinemas.flatMap((data) => data.results),
      "movie",
    ).filter(valid);
    const cinema = weeklyOrder(
      [...new Map(now.map((t) => [t.id, t])).values()],
      trends,
    ).slice(0, 10);
    const mixed = Array.from(
      { length: Math.max(film.length, tv.length) },
      (_, i) => [film[i], tv[i]],
    )
      .flat()
      .filter(Boolean);
    return {
      region,
      lang: language,
      date: new Date().toISOString().slice(0, 10),
      cinema,
      tv: weeklyOrder(tv, trends).slice(0, 10),
      items: weeklyOrder(mixed, trends),
    };
  }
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
  if (method === "browse" || (method === "weekly-list" && regional)) {
    const param = (name) => url.searchParams.get(name) || "";
    const kind = param("kind") || "all";
    const query = param("q").trim();
    const page = Number(param("page") || "1");
    const year = param("year"),
      genre = param("genre"),
      lang = param("lang");
    const score = param("rating"),
      sort = param("sort") || "popular";
    const collection = param("collection");
    const moods = {
      fun: "35",
      uplifting: "35|10751",
      intense: "28|53|80",
      curious: "99|9648",
      romantic: "10749|18",
      escape: "12|14|878",
    };
    const lengths = {
      short: [1, 29],
      half: [30, 59],
      hour: [60, 89],
      feature: [90, 119],
      long: [120, 500],
    };
    const decade = param("decade"),
      runtime = param("runtime"),
      mood = param("mood"),
      provider = param("provider"),
      cast = param("cast");
    if (
      (decade &&
        (!/^\d{3}0$/.test(decade) ||
          +decade < 1870 ||
          +decade > new Date().getFullYear() ||
          year ||
          sort === "upcoming")) ||
      (runtime && !Object.hasOwn(lengths, runtime)) ||
      (mood && !Object.hasOwn(moods, mood)) ||
      (provider &&
        (!regional || !/^\d{1,6}$/.test(provider) || sort === "upcoming")) ||
      (cast && (kind !== "movie" || !/^\d{1,10}$/.test(cast))) ||
      (query && (decade || runtime || mood || provider || cast))
    )
      return null;

    const today = new Date().toISOString().slice(0, 10);
    if (
      !["movie", "tv", "all"].includes(kind) ||
      query.length > 150 ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 500 ||
      (year &&
        (!/^\d{4}$/.test(year) ||
          +year < 1870 ||
          +year > +today.slice(0, 4) + 3)) ||
      (genre && !Object.hasOwn(genres, genre)) ||
      (lang && !/^[a-z]{2}$/.test(lang)) ||
      !["", "5", "6", "7", "8", "9"].includes(score) ||
      !["popular", "rating", "recent", "oldest", "votes", "upcoming"].includes(
        sort,
      ) ||
      (collection && !Object.hasOwn(keyword, collection)) ||
      (query &&
        ((!regional && lang) ||
          genre ||
          score ||
          collection ||
          sort !== "popular"))
    )
      return null;
    const types = kind === "all" ? ["movie", "tv"] : [kind];
    const groups = await Promise.all(
      types.map(async (type) => {
        const tv = type === "tv",
          date = tv ? "first_air_date" : "primary_release_date";
        const fields = { page };
        if (year)
          fields[tv ? "first_air_date_year" : "primary_release_year"] = year;
        if (regional) {
          if (query) {
            if (!tv) fields.region = region;
          } else if (sort === "upcoming") {
            if (tv) fields.with_origin_country = region;
            else {
              fields.region = region;
              fields.with_release_type = "2|3|4|5|6";
              fields["release_date.gte"] = new Date(Date.now() + 86400000)
                .toISOString()
                .slice(0, 10);
            }
          } else Object.assign(fields, localFields(region, lang));
        }
        if (query) fields.query = query;
        else {
          const otherGenre = tv
            ? { 28: 10759, 12: 10759, 878: 10765, 14: 10765, 10752: 10768 }
            : {};
          if (genre) fields.with_genres = otherGenre[genre] || genre;
          if (collection) fields.with_keywords = keyword[collection];

          if (provider) fields.with_watch_providers = provider;
          if (cast) fields.with_cast = cast;
          if (decade) {
            const begin = decade + "-01-01",
              end = +decade + 9 + "-12-31";
            fields[date + ".gte"] = begin;
            fields[date + ".lte"] = end;
          }
          if (runtime) {
            fields["with_runtime.gte"] = lengths[runtime][0];
            fields["with_runtime.lte"] = lengths[runtime][1];
          }
          if (mood) {
            const ids = moods[mood]
              .split("|")
              .map((g) => String(otherGenre[g] || g));
            const theme = [...new Set(ids)].join("|");
            if (!fields.with_genres) fields.with_genres = theme;
            else if (!ids.includes(String(fields.with_genres)))
              fields.with_genres += "," + ids[0];
          }
          if (kids) {
            fields.with_genres =
              fields.with_genres && fields.with_genres !== "10751"
                ? fields.with_genres.split("|")[0] + ",10751"
                : tv
                  ? "10751|10762"
                  : "10751";
            fields.without_genres = "27|53|80|10768|10752";
          }

          if (lang) fields.with_original_language = lang;
          if (score) fields["vote_average.gte"] = score;
          if (tv) fields.include_null_first_air_dates = false;
          fields.sort_by = {
            popular: "popularity.desc",
            rating: "vote_average.desc",
            votes: "vote_count.desc",
            recent: date + ".desc",
            oldest: date + ".asc",
            upcoming: date + ".asc",
          }[sort];
          if (sort === "upcoming")
            fields[date + ".gte"] = new Date(Date.now() + 86400000)
              .toISOString()
              .slice(0, 10);
          if (sort === "recent" || sort === "oldest")
            fields[date + ".lte"] = [
              fields[date + ".lte"] || today,
              today,
            ].sort()[0];
          if (["rating", "recent", "oldest"].includes(sort) || score)
            fields["vote_count.gte"] =
              sort === "rating" ? 100 : sort === "oldest" ? 25 : 10;
        }
        const data = await get(
          (query ? "search/" : "discover/") + type,
          fields,
        );
        const items = clean(data.results || [], type).filter(
          (t) =>
            t.title &&
            (!year || t.year === year) &&
            (!regional || !lang || t.language === lang) &&
            (!kids || familyTitle(t)),
        );
        return {
          items,
          pages: Math.min(500, Number(data.total_pages) || 0),
          total: Number(data.total_results) || 0,
        };
      }),
    );
    // Each type advances one TMDB page. Alternate results in the combined view.
    const items = [];
    for (let i = 0; i < Math.max(...groups.map((g) => g.items.length)); i++)
      for (const group of groups)
        if (group.items[i]) items.push(group.items[i]);
    if (regional && query) {
      // TMDB search does not have discovery's watch-region filter. Check actual
      // offers for this page instead of presenting worldwide results as local.
      const matches = await inRegion(items, region, get);
      return {
        items: matches,
        page,
        pages: Math.max(1, ...groups.map((g) => g.pages)),
        total: matches.length,
        pageTotal: true,
      };
    }
    if (method === "weekly-list" && page === 1) {
      const trending = await get("trending/all/week", { page });
      items.splice(0, items.length, ...weeklyOrder(items, trending));
    }
    if (sort === "rating") items.sort((a, b) => b.rating - a.rating);
    return {
      items,
      page,
      pages: Math.max(1, ...groups.map((g) => g.pages)),
      total: groups.reduce((n, g) => n + g.total, 0),
    };
  }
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
  if (method === "weekly-list") {
    const page = Number(url.searchParams.get("page") || 1);
    const kind = url.searchParams.get("kind") || "all";
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 500 ||
      !["movie", "tv", "all"].includes(kind)
    )
      return null;
    const data = await get("trending/" + kind + "/week", { page });
    return {
      items: clean(data.results, kind === "all" ? undefined : kind),
      page,
      pages: Math.max(1, Math.min(500, data.total_pages || 0)),
      total: data.total_results || 0,
    };
  }
  if (method === "trending")
    return clean((await get("trending/all/week")).results);
  if (method === "search") {
    const query = (url.searchParams.get("q") || "").trim().slice(0, 150);
    return query ? clean((await get("search/multi", { query })).results) : [];
  }
  const timing = method.match(
    /^segments\/([1-9]\d{0,9})\/([1-9]\d{0,4})\/([1-9]\d{0,4})$/,
  );
  if (timing) return skipTimes(get, ...timing.slice(1));
  const cast = method.match(/^cast\/(movie|tv)\/([1-9]\d{0,9})$/);
  if(cast){
    const data=await get(cast[1]+"/"+cast[2]+"/credits");
    return (data.cast||[]).filter(p=>actor(p)).slice(0,16).map(p=>({
      ...actor(p),role:String(p.character||"").slice(0,100)
    }));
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
        ...(show[2]
          ? {
              art: image(x.still_path, "w300"),
              summary: String(x.overview || "").slice(0, 420),
              runtime: Number(x.runtime) || 0,
            }
          : {}),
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
