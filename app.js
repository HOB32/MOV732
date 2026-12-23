const $ = (s) => document.querySelector(s);
const hero = $("#hero"),
  browse = $("#browse"),
  modal = $("dialog");
const paths = {
  search: "M17 17l5 5 M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  plus: "M12 4v16M4 12h16",
  check: "M3 13l6 6L21 5",
  close: "M5 5l14 14M5 19L19 5",
  play: "M5 4Q5 2 7 3L21 11Q23 12 21 13L7 21Q5 22 5 20Z",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6M12 7v.2",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  trend: "M2 18l7-7 4 4 9-10M15 5h7v7",
  star: "M12 2l3 6.6 7.3.8-5.4 5 1.5 7.3-6.4-3.6-6.4 3.6 1.5-7.3-5.4-5 7.3-.8Z",
};
const icon = (k, w = 21) =>
  `<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="${["star", "play"].includes(k) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
let page = "Home",
  slide = 0,
  live = [],
  timer,
  version = 0;
let saved = JSON.parse(localStorage.vantaList || "[]"),
  region =
    localStorage.vantaRegion ||
    new Intl.Locale(navigator.language).region ||
    "US";
const titles = new Map([...saved, ...catalog].map((t) => [t.id, t]));
const series = (t) => t.id.startsWith("t");
const path = (t) => (series(t) ? "tv/" + t.id.slice(1) : "movie/" + t.id);
const has = (t) => saved.some((x) => x.id === t.id);
const score = (t) =>
  t.rating ? `<strong>${icon("star", 16)} ${t.rating.toFixed(1)}</strong>` : "";
const meta = (t) =>
  `<div class="meta">${[score(t), esc(t.year), series(t) ? "TV Series" : esc(t.duration), esc(t.genres.slice(0, 2).join(" • ").replace("Science Fiction", "Sci-Fi"))].filter(Boolean).join("<i></i>")}</div>`;
const listLabel = (t) =>
  icon(has(t) ? "check" : "plus") + (has(t) ? "In My List" : "My List");
const playable = (t) => t.stream || t.episodes;
const actions = (t) =>
  `<div class="actions"><button class="primary" data-${playable(t) ? "play" : t.full ? "trailer" : "embed"}="${t.id}">${icon("play", 19)} ${playable(t) ? (series(t) ? "Play Series" : "Play Movie") : t.full ? "Play Film" : series(t) ? "Watch Series" : "Watch Movie"}</button><button class="secondary" data-save="${t.id}">${listLabel(t)}</button></div>`;
const features = catalog.slice(0, 5);
function feature() {
  const t = features[slide];
  hero.innerHTML = `<img class="scene" alt="" src="${t.back}"><div class="shade"></div><div class="intro"><div class="featureTag">Featured ${series(t) ? "series" : "movie"}</div>
${slide === 0 ? `<h1 class="dune" aria-label="Dune Part Two"><svg viewBox="0 0 440 74" fill="none" stroke="currentColor" stroke-width="6"><path d="M3 4h31a33 33 0 0 1 0 66H3M126 4v33a33 33 0 0 0 66 0V4M249 70V37a33 33 0 0 1 66 0v33M438 4h-31a33 33 0 0 0 0 66h31"/><circle cx="413" cy="37" r="6" fill="currentColor" stroke="none"/></svg><span>PART TWO</span></h1>` : `<h1>${esc(t.title)}</h1>`}
${meta(t)}<p>${esc(t.summary)}</p><div class="buttons">${actions(t)}<button class="info round" data-detail="${t.id}" aria-label="More information and where to watch">${icon("info", 23)}</button></div></div>
<div class="pager"><button class="round" aria-label="Previous feature" data-slide="${(slide + 4) % 5}">${icon("left")}</button>
${features.map((x, i) => `<button class="dot ${slide === i ? "on" : ""}" data-slide="${i}" aria-label="${esc(x.title)}" aria-pressed="${slide === i}" title="${esc(x.title)}"><img src="${x.back}" alt=""></button>`).join("")}
<button class="round" aria-label="Next feature" data-slide="${(slide + 1) % 5}">${icon("right")}</button></div>`;
}
function cards(items) {
  return items
    .map(
      (t) =>
        `<button class="card" data-detail="${t.id}"><div class="poster">${playable(t) ? "<em>▶ Watch free</em>" : ""}${t.poster ? `<img alt="" loading="lazy" src="${esc(t.poster)}">` : ""}${score(t)}${has(t) ? "<b>✓</b>" : ""}</div><span>${esc(t.title)}</span><small>${esc(t.year)} · ${series(t) ? "TV Show" : "Movie"}</small></button>`,
    )
    .join("");
}
const unique = (a) => [...new Map(a.map((t) => [t.id, t])).values()];
function collections() {
  const all = unique([...live, ...catalog]);
  return {
    "Free to Watch": [
      ...catalog.filter(playable),
      ...catalog.filter((t) => t.full),
    ],
    "Trending Now": live.length
      ? live
      : [1, 2, 3, 9, 5, 4, 7, 11, 8, 15, 37, 13].map((i) => catalog[i]),
    Movies: all.filter((t) => !series(t)),
    "TV Shows": all.filter(series),
    "Top Rated": all
      .slice()
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 16),
    "My List": saved,
  };
}
function homeRows() {
  const rows = collections();
  browse.innerHTML = [
    "Trending Now",
    "Free to Watch",
    "Movies",
    "TV Shows",
    "Top Rated",
  ]
    .map(
      (name) =>
        `<section><div class="heading"><h2>${name === "Trending Now" ? icon("trend", 25) : ""}${name}</h2><div class="rowTools"><button data-page="${name}">View all ${icon("right", 15)}</button><button data-step="-1" aria-label="Previous ${name}">${icon("left", 16)}</button><button data-step="1" aria-label="Next ${name}">${icon("right", 16)}</button></div></div><div class="rail">${cards(rows[name].slice(0, 12))}</div></section>`,
    )
    .join("");
}
const pages = ["Home", "Movies", "TV Shows", "Free to Watch", "My List"];
function render(next) {
  page = next;
  version++;
  clearTimeout(timer);
  $("nav").innerHTML = pages
    .map(
      (p) =>
        `<button data-page="${p}" class="${p === page ? "active" : ""}">${p}</button>`,
    )
    .join("");
  hero.hidden = page !== "Home";
  browse.className = hero.hidden ? "inner" : "";
  if (!hero.hidden) {
    feature();
    homeRows();
  } else if (page === "Search") {
    browse.innerHTML = `<div class="query">${icon("search")}<input placeholder="Search movies and TV shows" aria-label="Search titles" type="search"><button data-page="Home" aria-label="Close search">${icon("close")}</button></div><div id="results"></div>`;
    $("input").oninput = search;
    $("input").focus();
    search();
  } else {
    const items = collections()[page],
      genres = [...new Set(items.flatMap((t) => t.genres))].sort();
    browse.innerHTML = `<div class="heading"><h2>${page}</h2>${genres.length ? `<select aria-label="Genre"><option value="">All genres</option>${genres.map((g) => `<option>${esc(g)}</option>`).join("")}</select>` : ""}</div>${items.length ? `<div class="grid">${cards(items)}</div>` : '<p>Use + My List on a title to save it here.</p><button class="primary" data-page="Home">Browse titles</button>'}`;
    if ($("main select"))
      $("main select").onchange = (e) =>
        ($(".grid").innerHTML = cards(
          items.filter(
            (t) => !e.target.value || t.genres.includes(e.target.value),
          ),
        ));
  }
  window.scrollTo(0, 0);
}
async function api(endpoint) {
  if (location.protocol === "file:") return null;
  try {
    let r = await fetch("/api/" + endpoint, {
      signal: AbortSignal.timeout(8000),
    });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}
function remember(items) {
  for (let t of items) if (!titles.has(t.id)) titles.set(t.id, t);
  return items.map((t) => titles.get(t.id));
}
function search() {
  clearTimeout(timer);
  const v = ++version,
    q = $("input").value.trim(),
    items = [...titles.values()].filter((t) =>
      t.title.toLowerCase().includes(q.toLowerCase()),
    );
  function results(a) {
    $("#results").innerHTML =
      `<h2>${q ? "Search results" : "Popular picks"}</h2><div class="grid">${cards(a)}</div>${q ? `<p>${a.length ? "Looking for another title?" : "No matching titles here."} <a target="_blank" rel="noopener" href="https://www.themoviedb.org/search?query=${encodeURIComponent(q)}">More results ↗</a></p>` : ""}`;
  }
  results(q ? items : collections()["Trending Now"]);
  if (q)
    timer = setTimeout(async () => {
      let data = await api("search?q=" + encodeURIComponent(q));
      if (v === version && data) results(unique([...remember(data), ...items]));
    }, 300);
}
function openDialog(html) {
  stopPlayer();
  modal.innerHTML =
    `<button class="round close" aria-label="Close" data-close>${icon("close")}</button>` +
    html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
const external = (url, label) =>
  `<a target="_blank" rel="noopener" class="primary" href="${esc(url)}">${label} ↗</a>`;
function details(t) {
  openDialog(
    `<div class="art" style="background-image:linear-gradient(transparent 55%,#18191e),url('${t.back || t.poster}')"></div><div class="body"><h2>${esc(t.title)}</h2>${meta(t)}<p>${esc(t.summary)}</p>${actions(t)}<h3>Where to watch · ${esc(region)}</h3><div id="services"></div>${external("https://www.themoviedb.org/" + path(t) + "/watch?locale=" + region, "See watch options")}<small>Availability by JustWatch. A subscription or rental may be required.</small></div>`,
  );
  addFilePicker(t);
  const alternate = document.createElement("button");
  alternate.className = "files";
  if (playable(t) || t.full) {
    alternate.dataset.embed = t.id;
    alternate.textContent = "Try Vidzee";
  } else {
    alternate.dataset.trailer = t.id;
    alternate.textContent = "Watch Trailer";
  }
  modal.querySelector(".local").prepend(alternate);
  if (playable(t)) {
    modal.querySelector("h3").textContent = series(t)
      ? "30 episodes · 2 seasons"
      : "Full movie";
    modal.querySelector(".body > small").textContent =
      "Public domain selection from Internet Archive.";
    modal.querySelector("a").remove();
    return;
  }
  if (t.full) {
    modal.querySelector("h3").textContent = "Blender open film";
    modal.querySelector("a").remove();
    modal.querySelector(".body > small").textContent =
      "Watch the complete short film for free on YouTube.";
    return;
  }
  const services = $("#services");
  api("providers/" + path(t) + "?region=" + region).then((data) => {
    if (data)
      services.innerHTML = data
        .map(([k, names]) => `<p><b>${k}</b> · ${esc(names)}</p>`)
        .join("");
  });
}
function embedPlayer(t) {
  const tv = series(t),
    id = tv ? t.id.slice(1) : t.id;
  if (!/^[1-9]\d*$/.test(id)) return;
  const origin = "https://vidzee.site";
  const pref = "vanta:last:" + t.id + ":episode";
  const [initialSeason, initialEpisode] = (readPref(pref) || "1:1")
    .split(":")
    .map((n) => (Number.isInteger(+n) && +n > 0 && +n <= 99999 ? +n : 1));
  openDialog(`<article class="cinema embed">
 <div class="filmhead"><button data-detail="${t.id}">${icon("left", 16)} Details</button><h2>${esc(t.title)}</h2></div>
 <div id="screen"><p>Loading player…</p></div>
 ${tv ? '<div class="selectors"><select id="season" aria-label="Season" disabled><option>Loading seasons…</option></select><select id="episode" aria-label="Episode" disabled><option>Loading episodes…</option></select></div>' : ""}
 <div class="transport"><button id="retry">Reload player</button><span id="embedNote" role="status">Vidzee</span>${tv ? '<button class="primary" id="next" disabled>Next episode ›</button>' : ""}</div>
 </article>`);
  const screen = $("#screen"),
    note = $("#embedNote"),
    next = $("#next");
  let season = $("#season"),
    episode = $("#episode"),
    version = 0,
    frame = null,
    current = "",
    manual = false;
  function message(e) {
    if (!frame || e.source !== frame.contentWindow || e.origin !== origin)
      return;
    switch (e.data?.type) {
      case "vidzee:play":
        note.textContent = "Playing";
        break;
      case "vidzee:pause":
        note.textContent = "Paused";
        break;
      case "vidzee:ended":
        note.textContent = "Finished";
        if (next && !next.disabled && !manual) next.click();
        break;
    }
  }
  window.addEventListener("message", message);
  disposePlayer = () => {
    version++;
    window.removeEventListener("message", message);
    frame?.remove();
    frame = null;
  };
  function show(path) {
    current = path;
    const url = new URL("/embed/" + path, origin);
    url.search = new URLSearchParams({
      autoplay: "true",
      theme: "e50914",
      color: "e50914",
      showRelated: "false",
    });
    frame = document.createElement("iframe");
    frame.title = t.title + " · Vidzee";
    frame.allow =
      "autoplay; fullscreen; picture-in-picture; encrypted-media; camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'; clipboard-write 'none'";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin";
    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-presentation",
    );
    frame.src = url.href;
    note.textContent = "Vidzee";
    screen.replaceChildren(frame);
  }
  $("#retry").onclick = () => (current ? show(current) : embedPlayer(t));
  if (!tv) {
    show("movie/" + id);
    return;
  }
  function options(items, label) {
    return items
      .map(
        (x) =>
          `<option value="${x.number}">${label} ${x.number}${label === "E" && x.name ? " · " + esc(x.name) : ""}</option>`,
      )
      .join("");
  }
  function play() {
    const s = Number(season.value),
      e = Number(episode.value);
    if (![s, e].every((n) => Number.isInteger(n) && n >= 1 && n <= 99999))
      return;
    writePref(pref, s + ":" + e);
    next.disabled = manual
      ? e >= 99999
      : episode.selectedIndex === episode.length - 1 &&
        season.selectedIndex === season.length - 1;
    show("tv/" + id + "/" + s + "/" + e);
  }
  function manualMenu(s, e) {
    manual = true;
    $(".embed .selectors").innerHTML =
      `<label>Season <input id="season" type="number" min="1" max="99999" required value="${s}"></label><label>Episode <input id="episode" type="number" min="1" max="99999" required value="${e}"></label>`;
    season = $("#season");
    episode = $("#episode");
    season.onchange = () => {
      episode.value = 1;
      play();
    };
    episode.onchange = play;
    play();
  }
  let seasons = [];
  async function loadSeason(preferred = 1) {
    const v = ++version,
      s = Number(season.value);
    next.disabled = true;
    episode.disabled = true;
    current = "";
    frame = null;
    episode.innerHTML = "<option>Loading episodes…</option>";
    screen.innerHTML = "<p>Loading episodes…</p>";
    const data = await api("show/" + id + "/" + s);
    if (v !== version || !screen.isConnected) return;
    const count = seasons[season.selectedIndex].count;
    const episodes = data?.length
      ? data
      : Array.from({ length: Math.min(count, 5000) }, (_, i) => ({
          number: i + 1,
        }));
    if (!episodes.length) {
      manualMenu(s, preferred);
      return;
    }
    episode.innerHTML = options(episodes, "E");
    episode.disabled = false;
    if (episodes.some((x) => x.number === preferred))
      episode.value = String(preferred);
    play();
  }
  next.onclick = () => {
    if (manual) {
      episode.stepUp();
      play();
    } else if (episode.selectedIndex + 1 < episode.length) {
      episode.selectedIndex++;
      play();
    } else if (season.selectedIndex + 1 < season.length) {
      season.selectedIndex++;
      loadSeason();
    }
  };
  episode.onchange = play;
  season.onchange = () => loadSeason();
  api("show/" + id).then((data) => {
    if (!screen.isConnected) return;
    if (!data?.length) {
      manualMenu(initialSeason, initialEpisode);
      return;
    }
    seasons = data;
    season.innerHTML = options(seasons, "Season");
    season.disabled = false;
    if (seasons.some((x) => x.number === initialSeason)) {
      season.value = String(initialSeason);
      loadSeason(initialEpisode);
    } else loadSeason();
  });
}

async function trailer(t) {
  const link =
    "https://www.youtube.com/results?search_query=" +
    encodeURIComponent(t.title + " " + t.year + " official trailer");
  openDialog('<div class="body">Loading trailer…</div>');
  const current = modal.lastChild;
  let video = t.full || t.video || (await api("video/" + path(t)))?.video;
  if (current !== modal.lastChild || !modal.open) return;
  openDialog(
    `<div class="body"><h3>${esc(t.title)}</h3>${video && location.protocol !== "file:" ? `<iframe allowfullscreen allow="autoplay; encrypted-media" title="${t.full ? "Film" : "Trailer"}" src="https://www.youtube-nocookie.com/embed/${video}?autoplay=1"></iframe>` : ""}<div class="buttons">${external(video ? "https://www.youtube.com/watch?v=" + video : link, video ? "Play on YouTube" : "Find trailer on YouTube")}<button class="secondary" data-detail="${t.id}">Where to watch</button></div></div>`,
  );
}
function profile() {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  openDialog(
    `<div class="body"><h2>${user ? "Your account" : "Welcome to WeeMovies"}</h2><div id="account"></div><label>Viewing region <select id="region">${[...new Set([region, ..."US GB IN CA AU NZ IE DE FR ES IT NL PL PT BR MX AR ZA SE NO FI DK JP KR SG PH ID MY TH HK TW AE SA TR CH AT BE GR CZ HU RO IL PK EG NG CL CO PE UA".split(" ")])].map((r) => `<option value="${esc(r)}">${esc(names.of(r))}</option>`).join("")}</select></label><button class="primary" data-page="My List">My List (${saved.length})</button></div>`,
  );
  accountPanel();
  $("#region").onchange = (e) =>
    writePref("vantaRegion", (region = e.target.value));
}
$("#profile").innerHTML += icon("down", 15);
$("#profile").onclick = profile;
$("#about").onclick = () =>
  openDialog(
    '<div class="body credits"><h2>About WeeMovies</h2><p>Discover movies and shows, save your favorites, and play selected films and episodes.</p><h3>Credits</h3><a href="https://www.themoviedb.org" target="_blank" rel="noopener"><img src="assets/tmdb.svg" width="98" alt="TMDB"></a><p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p><p>Watch availability by JustWatch. Public domain selections from Internet Archive. Open films by Blender.</p></div>',
  );
$("#search").innerHTML = icon("search", 25);
$("#search").onclick = () => render("Search");
modal.onclose = () => {
  stopPlayer();
  modal.innerHTML = "";
};
modal.onclick = (e) => {
  if (e.target !== modal) return;
  const r = modal.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    modal.close();
};
document.addEventListener("click", (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  let d = b.dataset;
  if ("top" in d) window.scrollTo({ top: 0, behavior: "smooth" });
  if (d.step) {
    const rail = b.closest("section").querySelector(".rail");
    const end = rail.scrollWidth - rail.clientWidth;
    const dir = Number(d.step);
    rail.scrollTo({
      left:
        dir < 0 && rail.scrollLeft < 2
          ? end
          : dir > 0 && rail.scrollLeft >= end - 2
            ? 0
            : rail.scrollLeft + dir * rail.clientWidth,
      behavior: "smooth",
    });
  }
  if (d.page) {
    modal.close();
    render(d.page);
  }
  if ("close" in d) modal.close();
  if (d.slide !== undefined) {
    slide = +d.slide;
    feature();
  }
  if (d.detail) details(titles.get(d.detail));
  if (d.play) playTitle(titles.get(d.play));
  if (d.embed) embedPlayer(titles.get(d.embed));
  if (d.trailer) trailer(titles.get(d.trailer));
  if (d.save) {
    const t = titles.get(d.save);
    saved = has(t) ? saved.filter((x) => x.id !== t.id) : [t, ...saved];
    saveTitle(t);
    document
      .querySelectorAll("[data-save]")
      .forEach((x) => (x.innerHTML = listLabel(titles.get(x.dataset.save))));
    if (page === "My List") render(page);
    else
      document.querySelectorAll(".card").forEach((c) => {
        if (c.dataset.detail === t.id) c.outerHTML = cards([t]);
      });
  }
});
window.onscroll = () => $("header").classList.toggle("solid", scrollY > 40);
let disposePlayer;
function stopPlayer() {
  disposePlayer?.();
  disposePlayer = null;
}
function addFilePicker(t) {
  const chooser = document.createElement("input");
  chooser.type = "file";
  chooser.accept = "video/mp4,video/webm,video/ogg,.m4v,.mkv";
  chooser.multiple = series(t);
  const button = document.createElement("button");
  button.className = "files";
  button.textContent = series(t)
    ? "Play my episode files"
    : "Play my video file";
  button.onclick = () => chooser.click();
  chooser.onchange = () => {
    if (!chooser.files.length) return;
    const files = [...chooser.files].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    const tracks = files
      .map((file, i) => {
        const match =
          file.name.match(/s(\d+)[ ._-]*e(\d+)/i) ||
          file.name.match(/(\d+)x(\d+)/i);
        return {
          file,
          season: match ? +match[1] : 1,
          episode: match ? +match[2] : i + 1,
          name: file.name,
        };
      })
      .sort((a, b) => a.season - b.season || a.episode - b.episode);
    playTitle(t, tracks);
  };
  const area = document.createElement("div");
  area.className = "local";
  area.append(button);
  if (series(t))
    area.insertAdjacentHTML(
      "beforeend",
      "<small>Select multiple files named S01E01, S01E02, etc. to group them by season.</small>",
    );
  modal.querySelector(".actions").after(area);
}
function playTitle(t, local) {
  const tracks = local || t.episodes || [{ src: t.stream }];
  const lastKey = "vanta:last:" + t.id + (local ? ":files" : "");
  const trackKey = (x) =>
    x.file
      ? x.file.name + ":" + x.file.size + ":" + x.file.lastModified
      : x.src;
  let index = Math.max(
    0,
    tracks.findIndex((x) => trackKey(x) === readPref(lastKey)),
  );
  openDialog(`<article class="cinema">
 <div class="filmhead"><button id="backTitle">${icon("left", 16)} Details</button><h2>${esc(t.title)}</h2></div>
 <div id="screen"></div><div id="feedback" role="status"></div>
 ${series(t) ? `<div class="selectors"><select id="season" aria-label="Season">${[...new Set(tracks.map((x) => x.season))].map((n) => `<option value="${n}">Season ${n}</option>`).join("")}</select><select id="episode" aria-label="Episode"></select></div>` : ""}
 <div class="transport"><button id="restart">Start over</button>${series(t) ? '<button id="next" class="primary">Next episode ›</button>' : ""}</div>
 <small>${local ? "Local playback · Files stay on this device." : "Internet Archive · Public domain selection"}</small>
 </article>`);
  $("#backTitle").onclick = () => details(t);
  const season = $("#season"),
    episode = $("#episode"),
    next = $("#next");
  if (season) {
    season.onchange = () =>
      load(tracks.findIndex((x) => x.season === +season.value));
    episode.onchange = () => load(+episode.value);
    next.onclick = () => load(index + 1);
  }
  function load(n) {
    stopPlayer();
    index = n;
    const track = tracks[n],
      key = "vanta:time:" + t.id + ":" + trackKey(track);
    const resume = Number(readPref(key)) || 0;
    if (season) {
      season.value = track.season;
      episode.innerHTML = tracks
        .map((x, i) =>
          x.season === track.season
            ? `<option value="${i}">E${x.episode} · ${esc(x.name)}</option>`
            : "",
        )
        .join("");
      episode.value = n;
      next.disabled = n === tracks.length - 1;
    }
    const video = document.createElement("video"),
      msg = $("#feedback");
    video.controls = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute("aria-label", t.title + " " + (track.name || ""));
    $("#screen").replaceChildren(video);
    msg.textContent = "Loading video…";
    const src = track.file ? URL.createObjectURL(track.file) : track.src;
    let last = 0;
    function save() {
      if (video.readyState >= 1 && video.currentTime > 0) {
        if (video.ended || video.currentTime > video.duration - 3)
          writePref(key, null, !!local);
        else writePref(key, String(video.currentTime), !!local);
      }
    }
    video.onloadedmetadata = () => {
      if (resume > 3 && resume < video.duration - 3) video.currentTime = resume;
      msg.textContent = "";
    };
    video.onplaying = () => {
      writePref(lastKey, trackKey(track), !!local);
      msg.textContent = "";
    };
    video.ontimeupdate = () => {
      if (Date.now() - last > 4000) {
        save();
        last = Date.now();
      }
    };
    video.onpause = save;
    video.onended = () => {
      save();
      if (index + 1 < tracks.length) load(index + 1);
    };
    video.onerror = () => {
      msg.textContent = track.file
        ? "This browser cannot play the file. Try an H.264 MP4."
        : "Could not load the stream. Check your connection or try again.";
      if (!track.file) {
        const retry = document.createElement("button");
        retry.textContent = "Retry";
        retry.onclick = () => load(n);
        msg.append(retry);
      }
    };
    $("#restart").onclick = () => {
      writePref(key, null, !!local);
      video.currentTime = 0;
      video.play().catch(() => {});
    };
    window.addEventListener("pagehide", save);
    disposePlayer = () => {
      save();
      window.removeEventListener("pagehide", save);
      video.onerror =
        video.onended =
        video.onpause =
        video.ontimeupdate =
        video.onplaying =
        video.onloadedmetadata =
          null;
      video.pause();
      video.removeAttribute("src");
      video.load();
      if (track.file) URL.revokeObjectURL(src);
    };
    video.src = src;
    video.play().catch((e) => {
      if (e.name === "NotAllowedError")
        msg.textContent = "Press play to start.";
    });
  }
  load(index);
}

const db = window.supabase?.createClient(
  "https://ebrgwsdrdypsmosvmoqv.supabase.co",
  "sb_publishable_Sj6vlCQ1oDy-f4Zr8o_OMg_k__mRP_b",
);
let user = null,
  syncStatus = "",
  generation = 0,
  queue = Promise.resolve();
const defaultRegion = new Intl.Locale(navigator.language).region || "US";
const scope = () => (user ? "vanta:user:" + user.id + ":" : "");
const readPref = (k) => localStorage.getItem(scope() + k);
const localWrite = (k, v) =>
  v == null
    ? localStorage.removeItem(scope() + k)
    : localStorage.setItem(scope() + k, v);
function writePref(k, v, localOnly = false) {
  localWrite(k, v);
  if (!user || localOnly) return;
  sendChanges({ [k]: v });
}
function statusLine(s) {
  syncStatus = s;
  if ($("#sync")) $("#sync").textContent = s;
}
function sendChanges(changes) {
  const id = user.id,
    gen = generation;
  const dirty = scope() + "pending";
  const pending = {
    ...JSON.parse(localStorage.getItem(dirty) || "{}"),
    ...changes,
  };
  localStorage.setItem(dirty, JSON.stringify(pending));
  queue = queue
    .then(async () => {
      if (gen !== generation) return;
      const batch = JSON.parse(localStorage.getItem(dirty) || "{}");
      if (!Object.keys(batch).length) return;
      const { error } = await db.from("vanta_library").upsert(
        Object.entries(batch).map(([item_key, data]) => ({
          user_id: id,
          item_key,
          value: { data },
        })),
        { onConflict: "user_id,item_key" },
      );
      if (gen !== generation) return;
      if (error) throw error;
      const next = JSON.parse(localStorage.getItem(dirty) || "{}");
      for (let k in batch)
        if (JSON.stringify(batch[k]) === JSON.stringify(next[k]))
          delete next[k];
      localStorage.setItem(dirty, JSON.stringify(next));
      statusLine("Cloud sync active");
    })
    .catch(() => {
      if (gen === generation)
        statusLine("Saved on this device · Cloud sync unavailable");
    });
}
function saveTitle(t) {
  localWrite("vantaList", JSON.stringify(saved));
  if (!user) return;
  const item = catalog.find((x) => x.id === t.id) ? { id: t.id } : t;
  sendChanges({
    ["title:" + t.id]: has(t) ? { ...item, added: Date.now() } : null,
  });
}
function safeTitle(t) {
  if (!t || typeof t.id !== "string" || !/^t?\d+$/.test(t.id)) return null;
  const known = catalog.find((x) => x.id === t.id);
  if (known) return known;
  if (typeof t.title !== "string" || !Array.isArray(t.genres)) return null;
  const art = (s) =>
    typeof s === "string" &&
    /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[\w.-]+$/.test(s)
      ? s
      : "";
  return {
    id: t.id,
    title: t.title,
    genres: t.genres.map(String),
    summary: String(t.summary || ""),
    rating: Number(t.rating) || 0,
    year: String(t.year || ""),
    poster: art(t.poster),
    back: art(t.back),
  };
}
function refreshLibrary() {
  saved = JSON.parse(readPref("vantaList") || "[]")
    .map(safeTitle)
    .filter(Boolean);
  region = readPref("vantaRegion") || defaultRegion;
  titles.clear();
  for (const t of [...saved, ...catalog, ...live]) titles.set(t.id, t);
  if (page === "Search") search();
  else if (page === "Home") {
    feature();
    homeRows();
  } else render(page);
}
async function switchAccount(session) {
  const incoming = session?.user || null;
  if (incoming?.id === user?.id) return;
  const gen = ++generation;
  if (modal.open) {
    stopPlayer();
    modal.close();
  }
  user = incoming;
  $("#profile").classList.toggle("signed", !!user);
  $("#profile").title = user?.email || "Sign in or create an account";
  refreshLibrary();
  if (!user) return;
  statusLine("Checking cloud library…");
  try {
    const { data, error } = await db
      .from("vanta_library")
      .select("item_key,value")
      .eq("user_id", user.id);
    if (gen !== generation) return;
    if (error) throw error;
    const pending = JSON.parse(readPref("pending") || "{}");
    const rows = {
      ...Object.fromEntries(data.map((r) => [r.item_key, r.value.data])),
      ...pending,
    };
    const list = [];
    for (const [key, value] of Object.entries(rows)) {
      if (key.startsWith("title:") && value) list.push(value);
      if (key === "vantaRegion" && /^[A-Z]{2}$/.test(value))
        localWrite(key, value);
      if (/^vanta:(time|last):t?\d+/.test(key)) localWrite(key, value);
    }
    localWrite(
      "vantaList",
      JSON.stringify(
        list
          .sort((x, y) => y.added - x.added)
          .map(safeTitle)
          .filter(Boolean),
      ),
    );
    refreshLibrary();
    statusLine("Cloud sync active");
    if (Object.keys(pending).length) sendChanges({});
  } catch {
    if (gen === generation)
      statusLine("Saved on this device · Cloud sync unavailable");
  }
}
function accountPanel() {
  const area = $("#account");
  if (!db) {
    area.textContent = "Account service unavailable";
    return;
  }
  if (user) {
    area.innerHTML = `<p>${esc(user.email)}</p><small id="sync">${esc(syncStatus)}</small><button class="secondary" id="logout">Sign out</button>`;
    $("#logout").onclick = async () => {
      await queue;
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) statusLine(error.message);
    };
    return;
  }
  function form(create = false) {
    area.innerHTML = `<form id="auth"><label>Email<input type="email" autocomplete="email" required maxlength="254" name="email"></label><label>Password<input type="password" autocomplete="${create ? "new-password" : "current-password"}" required minlength="${create ? 8 : 1}" name="password" placeholder="${create ? "At least 8 characters" : "Your password"}"></label><p role="status" id="notice"></p><div class="buttons"><button class="primary" type="submit">${create ? "Create account" : "Sign in"}</button><button type="button" id="mode">${create ? "Sign in" : "Create account"}</button></div></form>`;
    $("#mode").onclick = () => form(!create);
    $("#auth").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target,
        note = f.querySelector("#notice"),
        button = f.querySelector("[type=submit]");
      button.disabled = true;
      note.textContent = "Please wait…";
      try {
        const fields = Object.fromEntries(new FormData(f));
        const { data, error } = create
          ? await db.auth.signUp(fields)
          : await db.auth.signInWithPassword(fields);
        if (error) throw error;
        if (!data.session) {
          f.reset();
          note.textContent =
            "Check your email to confirm your account, then return here to sign in.";
        }
      } catch (err) {
        note.textContent = err.message || "Could not reach Supabase.";
      } finally {
        button.disabled = false;
      }
    };
  }
  form();
}
db?.auth.onAuthStateChange((event, session) => {
  setTimeout(() => switchAccount(session), 0);
});

render(location.hash === "#watch" ? "Free to Watch" : "Home");
api("trending").then((data) => {
  if (Array.isArray(data) && data.length) {
    live = remember(data);
    if (page === "Home") homeRows();
  }
});
