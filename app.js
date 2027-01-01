const $ = (s) => document.querySelector(s);
const hero = $("#hero"),
  browse = $("#browse"),
  modal = $("dialog");

// Keep keyboard menus, touch gestures, links and editing actions available.
document.addEventListener("contextmenu", (event) => {
  const target = event.target;
  if (
    event.button !== 2 ||
    (event.pointerType && event.pointerType !== "mouse") ||
    !(target instanceof Element) ||
    target.closest("a[href],input,textarea,select,[contenteditable]") ||
    !target.closest("main,header,footer,dialog")
  )
    return;
  event.preventDefault();
});

const paths = {
  pause: "M7 5h3v14H7zM14 5h3v14h-3z",
  shrink: "M3 8h5V3M16 3v5h5M3 16h5v5M21 16h-5v5",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  mini: "M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2zM12 11h7v6h-7z",
  nextEpisode: "M5 5l11 7-11 7zM19 5v14",
  preview: "M3 5h13M3 11h9M3 17h6M15 12l6 4-6 4z",
  retry: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  stop: "M5 5h14v14H5z",
  protect: "M12 3 4.5 6v5c0 5 3.6 8 7.5 10 3.9-2 7.5-5 7.5-10V6zM9 12l2 2 4-5",
  adjust: "M3 7h5m4 0h9M3 17h9m4 0h5M8 5h4v4H8zM12 15h4v4h-4z",
  aspect: "M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2zM5 12h14M8 9l-3 3 3 3M16 9l3 3-3 3",
  volume: "M11 4 5 9H2v6h3l6 5zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14",
  mute: "M11 4 5 9H2v6h3l6 5zM16 9l6 6m0-6-6 6",
  sports:
    "M6 3h12v5a6 6 0 0 1-12 0zM6 5H2v2q0 5 6 5M18 5h4v2q0 5-6 5M12 14v6M7 21h10",
  expand: "M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5",
  house: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  film: "M3 9h18v11H3ZM3 9l-1-5 18-2 1 5-18 2Zm4-5 3 4m3-5 3 4",
  actors:
    "M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3a4 4 0 0 1 0 8M17 13a6 6 0 0 1 5 6v1",
  monitor: "M2 5h20v13H2zM8 21h8",
  recent: "M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2",
  bookmark: "M5 3h14v18l-7-5-7 5z",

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
  `<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="${["star", "play","pause"].includes(k) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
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
// Countries with availability information in TMDB's watch provider directory.
const regions =
  "AD AE AG AL AO AR AT AU AZ BA BB BE BF BG BH BM BO BR BS BY BZ CA CD CH CI CL CM CO CR CU CV CY CZ DE DK DO DZ EC EE EG ES FI FJ FR GB GF GH GI GP GQ GR GT GY HK HN HR HU ID IE IL IN IQ IS IT JM JO JP KE KR KW LB LC LI LT LU LV LY MA MC MD ME MG MK ML MT MU MW MX MY MZ NE NG NI NL NO NZ OM PA PE PF PG PH PK PL PS PT PY QA RO RS RU SA SC SE SG SI SK SM SN SV TC TD TH TN TR TT TW TZ UA UG US UY VA VE XK YE ZA ZM ZW".split(
    " ",
  );
const deviceRegion = new Intl.Locale(navigator.language).region;
const defaultRegion = regions.includes(deviceRegion) ? deviceRegion : "US";
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryOptions = Object.fromEntries(
  regions
    .map((k) => [k, regionNames.of(k)])
    .sort((a, b) => a[1].localeCompare(b[1])),
);
let saved = JSON.parse(localStorage.vantaList || "[]"),
  region = regions.includes(localStorage.vantaRegion)
    ? localStorage.vantaRegion
    : defaultRegion,
  preferredLanguage = "en";
const titles = new Map([...saved, ...catalog].map((t) => [t.id, t]));
const series = (t) => t.id.startsWith("t");
const path = (t) => (series(t) ? "tv/" + t.id.slice(1) : "movie/" + t.id);
const has = (t) => saved.some((x) => x.id === t.id);
const score = (t) =>
  t.rating ? `<strong>${icon("star", 16)} ${t.rating.toFixed(1)}</strong>` : "";
function meta(t, featured = false) {
  const facts = [score(t), esc(t.year), series(t) ? (featured ? "" : "TV Series") : esc(t.duration || (featured ? "" : "Film"))].filter(Boolean);
  const genre = t.genres.slice(0, 2).join(" • ").replace("Science Fiction", "Sci-Fi");
  return `<div class="meta">${facts.join("<i></i>")}${genre ? `<span class="metaGenres">${facts.length ? "<i></i>" : ""}${esc(genre)}</span>` : ""}</div>`;
}
const listLabel = (t) =>
  icon(has(t) ? "check" : "bookmark", 18) + (has(t) ? "In My List" : "My List");
const playable = (t) => t.stream || t.episodes;
const actions = (t) =>
  `<div class="actions"><button class="primary" data-${series(t) ? "choose" : playable(t) ? "play" : t.full ? "trailer" : "embed"}="${t.id}">${icon(series(t) ? "film" : "play", 19)} ${series(t) ? "Choose episode" : "Watch here"}</button><button class="secondary" data-save="${t.id}">${listLabel(t)}</button></div>`;
let features = [];
const reducedEffects = () => document.documentElement.classList.contains("lite");
const sceneSize = (url, size) => String(url).replace(
  /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\//,
  "https://image.tmdb.org/t/p/" + size + "/",
);
function featurePicker() {
  if (features.length < 2) return "";
  return `<div class="spotPicker${navigator.connection?.saveData ? " compact" : ""}" role="group" aria-label="Featured titles">
    <button class="spotArrow" data-shift="-1" aria-label="Previous feature">${icon("left",18)}</button>
    ${features.map((item,i) => {
      const thumb = navigator.connection?.saveData ? "" :
        `<picture><source media="(min-width: 961px)" srcset="${esc(sceneSize(item.back, "w300"))}"><img alt="" decoding="async" fetchpriority="low"></picture>`;
      return `<button class="spotTile" data-slide="${i}" aria-label="${esc(item.title)}" title="${esc(item.title)}">${thumb}</button>`;
    }).join("")}
    <button class="spotArrow" data-shift="1" aria-label="Next feature">${icon("right",18)}</button>
  </div>`;
}
function changeFeature(index) {
  if (features.length < 2 || index === slide) return;
  slide = (index + features.length) % features.length;
  feature(true);
}
function showBackdrop(t) {
  // Keep the last loaded still visible while decoding. A slow result from
  // an earlier selection must never cover the current feature.
  const old = hero.querySelector(".scene");
  const previous = hero.querySelector(".leaving");
  const still = old?.naturalWidth ? old : previous;
  for (const el of [old,previous]) {
    if (!el) continue;
    if (el === still) el.className = "leaving";
    else el.remove();
  }
  const scene = new Image();
  scene.alt = "";
  scene.className = "scene pending";
  scene.fetchPriority = "high";
  scene.decoding = "async";
  const original = t.back;
  const large = !constrainedHardware() && innerWidth >= 960;
  const sources = [...new Set([large ? sceneSize(original, "w1280") : original, original, t.poster])];
  const ready = () => {
    if (!scene.isConnected || !scene.classList.contains("scene")) return;
    scene.classList.remove("pending");
    if (!still) return;
    if (reducedEffects() && !document.documentElement.classList.contains("tvFade")) still.remove();
    else {
      scene.addEventListener("animationend", () => still.remove(), {once:true});
      setTimeout(() => still.remove(), 800);
    }
  };
  scene.onload = ready;
  scene.onerror = () => {
    if (!scene.isConnected) return;
    if (sources.length) scene.src = sources.shift();
    else { still?.remove(); scene.hidden = true; }
  };
  hero.querySelector(".shade").before(scene);
  scene.src = sources.shift();
}
function feature(changing = false) {
  if (!features.length) {
    hero.innerHTML = charts
      ? '<div class="emptyFeature"><h2>No featured titles here</h2><button class="secondary" data-market>Change region or language</button></div>'
      : '<div class="emptyFeature" role="status">Loading titles for ' +
        esc(countryOptions[region]) +
        "…</div>";
    return;
  }
  const t = features[slide];
  if (!changing || !hero.querySelector(".shade")) {
    hero.innerHTML = '<div class="shade"></div><div class="intro"></div>' + featurePicker();
  }
  hero.querySelector(".intro").outerHTML = `<div class="intro">
${t.id === "693134" ? `<h1 class="dune" aria-label="Dune Part Two"><svg viewBox="0 0 440 74" fill="none" stroke="currentColor" stroke-width="6"><path d="M3 4h31a33 33 0 0 1 0 66H3M126 4v33a33 33 0 0 0 66 0V4M249 70V37a33 33 0 0 1 66 0v33M438 4h-31a33 33 0 0 0 0 66h31"/><circle cx="413" cy="37" r="6" fill="currentColor" stroke="none"/></svg><span>PART TWO</span></h1>` : `<h1 class="${t.title.length > 30 ? "longTitle" : ""}" title="${esc(t.title)}">${esc(t.title)}</h1>`}
${meta(t,true)}<p>${esc(t.summary)}</p><div class="buttons">${actions(t)}<button class="info round" data-detail="${t.id}" aria-label="Title details">${icon("info", 23)}</button></div></div>`;
  hero.querySelectorAll(".spotTile").forEach((el,i) =>
    el.setAttribute("aria-pressed", String(i === slide)));
  showBackdrop(t);
  decorateFeature(t);
  studio.backdrop(t);
}
const langCodes = {
  aa: "AAR",
  ab: "ABK",
  ae: "AVE",
  af: "AFR",
  ak: "AKA",
  am: "AMH",
  an: "ARG",
  ar: "ARA",
  as: "ASM",
  av: "AVA",
  ay: "AYM",
  az: "AZE",
  ba: "BAK",
  be: "BEL",
  bg: "BUL",
  bh: "BIH",
  bi: "BIS",
  bm: "BAM",
  bn: "BEN",
  bo: "BOD",
  br: "BRE",
  bs: "BOS",
  ca: "CAT",
  ce: "CHE",
  ch: "CHA",
  co: "COS",
  cr: "CRE",
  cs: "CES",
  cu: "CHU",
  cv: "CHV",
  cy: "CYM",
  da: "DAN",
  de: "DEU",
  dv: "DIV",
  dz: "DZO",
  ee: "EWE",
  el: "ELL",
  en: "ENG",
  eo: "EPO",
  es: "SPA",
  et: "EST",
  eu: "EUS",
  fa: "FAS",
  ff: "FUL",
  fi: "FIN",
  fj: "FIJ",
  fo: "FAO",
  fr: "FRA",
  fy: "FRY",
  ga: "GLE",
  gd: "GLA",
  gl: "GLG",
  gn: "GRN",
  gu: "GUJ",
  gv: "GLV",
  ha: "HAU",
  he: "HEB",
  hi: "HIN",
  ho: "HMO",
  hr: "HRV",
  ht: "HAT",
  hu: "HUN",
  hy: "HYE",
  hz: "HER",
  ia: "INA",
  id: "IND",
  ie: "ILE",
  ig: "IBO",
  ii: "III",
  ik: "IPK",
  io: "IDO",
  is: "ISL",
  it: "ITA",
  iu: "IKU",
  ja: "JPN",
  jv: "JAV",
  ka: "KAT",
  kg: "KON",
  ki: "KIK",
  kj: "KUA",
  kk: "KAZ",
  kl: "KAL",
  km: "KHM",
  kn: "KAN",
  ko: "KOR",
  kr: "KAU",
  ks: "KAS",
  ku: "KUR",
  kv: "KOM",
  kw: "COR",
  ky: "KIR",
  la: "LAT",
  lb: "LTZ",
  lg: "LUG",
  li: "LIM",
  ln: "LIN",
  lo: "LAO",
  lt: "LIT",
  lu: "LUB",
  lv: "LAV",
  mg: "MLG",
  mh: "MAH",
  mi: "MRI",
  mk: "MKD",
  ml: "MAL",
  mn: "MON",
  mr: "MAR",
  ms: "MSA",
  mt: "MLT",
  my: "MYA",
  na: "NAU",
  nb: "NOB",
  nd: "NDE",
  ne: "NEP",
  ng: "NDO",
  nl: "NLD",
  nn: "NNO",
  no: "NOR",
  nr: "NBL",
  nv: "NAV",
  ny: "NYA",
  oc: "OCI",
  oj: "OJI",
  om: "ORM",
  or: "ORI",
  os: "OSS",
  pa: "PAN",
  pi: "PLI",
  pl: "POL",
  ps: "PUS",
  pt: "POR",
  qu: "QUE",
  rm: "ROH",
  rn: "RUN",
  ro: "RON",
  ru: "RUS",
  rw: "KIN",
  sa: "SAN",
  sc: "SRD",
  sd: "SND",
  se: "SME",
  sg: "SAG",
  si: "SIN",
  sk: "SLK",
  sl: "SLV",
  sm: "SMO",
  sn: "SNA",
  so: "SOM",
  sq: "SQI",
  sr: "SRP",
  ss: "SSW",
  st: "SOT",
  su: "SUN",
  sv: "SWE",
  sw: "SWA",
  ta: "TAM",
  te: "TEL",
  tg: "TGK",
  th: "THA",
  ti: "TIR",
  tk: "TUK",
  tl: "TGL",
  tn: "TSN",
  to: "TON",
  tr: "TUR",
  ts: "TSO",
  tt: "TAT",
  tw: "TWI",
  ty: "TAH",
  ug: "UIG",
  uk: "UKR",
  ur: "URD",
  uz: "UZB",
  ve: "VEN",
  vi: "VIE",
  vo: "VOL",
  wa: "WLN",
  wo: "WOL",
  xh: "XHO",
  yi: "YID",
  yo: "YOR",
  za: "ZHA",
  zh: "ZHO",
  zu: "ZUL",
};
function badges(t) {
  const lang = langCodes[t.language] || "UND";
  const year = /^\d{4}$/.test(t.year) ? t.year : "TBA";
  return `<div class="badges" title="Original language and release year"><span aria-label="Original language ${lang}">${lang}</span><span aria-label="Release year ${year}">${year}</span></div>`;
}
function cards(items, wide = false) {
  return items
    .map(
      (t) =>
        `<button class="card" data-detail="${t.id}"><div class="poster"><span data-peek aria-hidden="true" title="Quick preview">•••</span>${badges(t)}${playable(t) ? "<em>▶ Watch free</em>" : ""}${t.poster ? `<img alt="" loading="lazy" decoding="async" src="${esc(wide && t.back ? t.back : t.poster)}">` : ""}${score(t)}${has(t) ? "<b>✓</b>" : ""}</div><span>${esc(t.title)}</span><small>${t.castAs ? esc(t.castAs) : t.seenAt ? esc(new Date(t.seenAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })) + (t.episode ? " · S" + esc(t.episode.replace(":", " E")) : "") + (t.seconds ? " · " + viewingTime(t.seconds) : "") : (series(t) ? "TV Show" : "Movie") + (t.genres?.length ? " · " + esc(t.genres[0]) : "")}</small></button>`,
    )
    .join("");
}
const unique = (a) => [...new Map(a.map((t) => [t.id, t])).values()];
function regionalTitles() {
  if (!charts) return [];
  return unique([...live, ...charts.cinema, ...charts.tv]);
}
function collections() {
  const all = regionalTitles();
  return {
    ...categoryRows(all),
    [cinemaRow]: charts?.cinema || [],
    [tvRow]: charts?.tv || [],
    [recentPage]: recentTitles(),
    "Trending Now": live,
    Movies: all.filter((t) => !series(t)),
    "TV Shows": all.filter(series),
    "Top Rated": all
      .slice()
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 16),
    "My List": saved,
  };
}
const cinemaRow = "In Cinemas",
  tvRow = "TV Shows This Week";
let charts = null,
  chartVersion = 0,
  otherTitles = [],
  specials = {},
  lastPick = "",
  picks = [];
const shelfIcons = {
  Home: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  Christian: "M10 2h4v6h6v4h-6v10h-4V12H4V8h6Z",
  "True Story":
    "M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14M5 9h4M5 13h4M15 9h4M15 13h4",
  Action: "M14 2 4 14h7l-1 8 10-12h-7Z",
  Comedy:
    "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M8 14q4 6 8 0M8 9h.1M16 9h.1",
  Drama: "M4 3q8 4 16 0v9q-1 7-8 10-7-3-8-10ZM7 9l2 1m8-1-2 1M9 16q3-3 6 0",
  "Sci-Fi": "M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M5 12Q-6 24 14 14T18 7",
  Horror: "M4 21V10a8 8 0 1 1 16 0v11l-4-3-4 3-4-3Z M9 10v2M15 10v2",
  Romance: "M12 21 3.5 12a5.6 5.6 0 0 1 8.5-7 5.6 5.6 0 0 1 8.5 7Z",
  Family: "M2 11 12 3l10 8M5 9v12h14V9M10 21v-7h4v7",
  Animation: "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z",
};
Object.assign(paths, shelfIcons, {
  shuffle:
    "M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3",
});
function strip() {
  return `<div class="categoryBar"><button class="categoryShift" hidden aria-label="Previous categories">${icon("left", 18)}</button><div class="categories" aria-label="Browse categories"><button data-page="Discover" aria-pressed="${page === "Discover"}"><svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7h5m5 0h10M2 17h10m5 0h5"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>Filters</button><button class="surprise" data-random>${icon("shuffle", 19)} Surprise me</button>${Object.keys(
    shelfIcons,
  )
    .filter(
      (n) =>
        !viewer.kids ||
        [
          "Home",
          "Family",
          "Animation",
          "Action",
          "Comedy",
          "Drama",
          "Sci-Fi",
        ].includes(n),
    )
    .map(
      (name) =>
        `<button data-page="${name}" aria-pressed="${page === name}">${icon(name, 18)}${name === "Home" ? "All" : name}</button>`,
    )
    .join(
      "",
    )}</div><button hidden class="categoryShift" aria-label="More categories">${icon("right", 18)}</button></div>`;
}
function setupCategories(left = 0) {
  const bar = $(".categoryBar");
  if (!bar) return;
  const [prev, row, next] = bar.children;
  const adjust = () => {
    prev.hidden = row.scrollLeft < 2;
    next.hidden = row.scrollWidth - row.clientWidth - row.scrollLeft < 2;
  };
  row.scrollLeft = left;
  const selected = row.querySelector("[aria-pressed=true]");
  if (selected && page !== "Home")
    row.scrollLeft =
      selected.offsetLeft - row.clientWidth / 2 + selected.clientWidth / 2;
  row.onscroll = adjust;
  for (const [index, b] of [prev, next].entries())
    b.onclick = () =>
      row.scrollBy({
        left: (index ? 1 : -1) * row.clientWidth * 0.75,
        behavior: document.documentElement.classList.contains("lite")
          ? "instant"
          : "smooth",
      });
  adjust();
}
window.addEventListener("resize", () => $(".categories")?.onscroll?.());
function homeTools() {
  const button = $("#genreSwitch"), genres = $("#homeGenres");
  const more = $("#moreShortcuts");
  more.onclick = () => {
    const open = more.getAttribute("aria-expanded") === "false";
    more.setAttribute("aria-expanded", String(open));
    if (open && !genres.hidden) button.click();
    if (open && television()) more.nextElementSibling.focus();
    tvNavigation.tools();
  };
  button.onclick = () => {
    const open = genres.hidden;
    button.setAttribute("aria-expanded", String(open));
    genres.hidden = !open;
    if (open) {
      more.setAttribute("aria-expanded", "false");
      if (television()) genres.querySelector("[data-page]").focus({preventScroll:true});
    }
    tvNavigation.tools();
  };
}
function matchesGenre(t, name) {
  return t.genres.some(
    (g) =>
      g === name ||
      (name === "Sci-Fi" &&
        ["Science Fiction", "Sci-Fi & Fantasy"].includes(g)) ||
      (name === "Action" && g === "Action & Adventure"),
  );
}
const recentPage = "Recently Watched";
function watched() {
  try {
    return JSON.parse(readPref("weeHistory") || "[]")
      .filter(
        (x) =>
          x &&
          /^t?\d+$/.test(x.id) &&
          typeof x.title === "string" &&
          Array.isArray(x.genres) &&
          allowed(x),
      )
      .map((x) => ({ ...x, genres: x.genres.map(String) }));
  } catch {
    return [];
  }
}
const deviceID = () => (localStorage.weeDevice ||= crypto.randomUUID());
function recentTitles() {
  return watched().map((x) => {
    const t = titles.get(x.id) || safeTitle(x);
    titles.set(x.id, t);
    return { ...t, seenAt: x.at, seconds: x.seconds, episode: x.episode };
  });
}
function viewingTime(s) {
  s = Math.floor(Number(s) || 0);
  return s < 60
    ? s + "s"
    : (s >= 3600 ? Math.floor(s / 3600) + "h " : "") +
        (Math.floor(s / 60) % 60) +
        "m";
}
function stats() {
  const list = watched(),
    counts = new Map();
  let total = 0;
  for (const t of list) {
    total += Number(t.seconds) || 0;
    for (const genre of new Set(t.genres))
      counts.set(genre, (counts.get(genre) || 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return `<div class="viewStats"><div><small>Watch time</small><strong>${viewingTime(total)}</strong></div><div><small>Titles watched</small><strong>${list.length}</strong></div><div><small>Favourite genres</small><strong>${top.map(([g]) => esc(g)).join(" · ") || "No favourites yet"}</strong></div></div>`;
}
function refreshWatching() {
  if (page === "Home") homeRows();
  else if (page === recentPage) render(page);
}
let refreshAfterPlay = false;
function recordView(t, remove = false, delta = 0) {
  if (window.weeProtected) return;
  const list = watched(),
    old = list.find((x) => x.id === t.id);
  if (remove) {
    writePref("resume:" + t.id, null);
    localWrite(
      "lastOpened",
      JSON.stringify(openings().filter((x) => x.id !== t.id)),
    );
  }
  const keep = list.filter((x) => x.id !== t.id);
  if (!remove) {
    const entry = {
      id: t.id,
      title: t.title.slice(0, 180),
      genres: (t.genres || []).slice(0, 6),
      year: t.year,
      language: t.language,
      poster: t.poster,
      back: t.back,
      summary: t.summary?.slice(0, 1400),
      rating: t.rating,
      episode: series(t) ? readPref("vanta:last:" + t.id + ":episode") : null,
      at: Date.now(),
      seconds: (old?.seconds || 0) + delta,
      own: (old?.own || 0) + delta,
    };
    keep.unshift(entry);
  }
  localWrite("weeHistory", JSON.stringify(keep));
  if (delta) studio.record(t, delta);
  if (user) {
    if (profilePrefix())
      sendChanges({ ["history:" + t.id]: remove ? null : keep[0] });
    else syncWatching({ [t.id]: remove ? null : keep[0] });
  }
  if (delta) refreshAfterPlay = true;
  if (remove || !delta || list[0]?.id !== t.id) refreshWatching();
}
function syncWatching(changes = {}) {
  if (profilePrefix()) return;
  const id = user.id,
    key = scope() + "viewPending",
    read = () => JSON.parse(localStorage.getItem(key) || "{}");
  localStorage.setItem(key, JSON.stringify({ ...read(), ...changes }));
  queue = queue
    .then(async () => {
      if (user?.id !== id) return;
      const batch = read();
      const deleted = Object.keys(batch).filter((k) => !batch[k]);
      if (deleted.length)
        await db
          .from("wee_viewing")
          .delete()
          .eq("user_id", id)
          .in("title_id", deleted)
          .throwOnError();
      const rows = Object.values(batch)
        .filter(Boolean)
        .map(({ seconds, own, at, ...metadata }) => ({
          user_id: id,
          title_id: metadata.id,
          metadata,
          device: deviceID(),
          watched_seconds: own || 0,
          last_played: new Date(at || Date.now()).toISOString(),
        }));
      if (rows.length)
        await db
          .from("wee_viewing")
          .upsert(rows, { onConflict: "user_id,title_id,device" })
          .throwOnError();
      const dirty = read();
      for (const k in batch)
        if (JSON.stringify(dirty[k]) === JSON.stringify(batch[k]))
          delete dirty[k];
      localStorage.setItem(key, JSON.stringify(dirty));
    })
    .catch(() => {
      if (user?.id === id)
        statusLine("Viewing history saved locally · Sync pending");
    });
}
async function loadWatching(gen, legacy) {
  if (profilePrefix()) return;
  const id = user.id,
    entries = new Map();
  for (let start = 0; ; start += 500) {
    const { data } = await db
      .from("wee_viewing")
      .select("title_id,metadata,last_played,device,watched_seconds")
      .eq("user_id", id)
      .order("last_played", { ascending: false })
      .order("title_id")
      .order("device")
      .range(start, start + 499)
      .throwOnError();
    if (gen !== generation) return;
    for (const row of data) {
      const m = row.metadata;
      if (!safeTitle(m) || row.title_id !== m.id) continue;
      const entry = entries.get(m.id) || {
        ...m,
        at: Date.parse(row.last_played),
        seconds: 0,
        own: 0,
      };
      entry.seconds += Number(row.watched_seconds);
      if (row.device === deviceID()) entry.own = Number(row.watched_seconds);
      entries.set(m.id, entry);
    }
    if (data.length < 500) break;
  }
  const pending = JSON.parse(readPref("viewPending") || "{}");
  const migrate =
    legacy && typeof legacy === "string" && !readPref("historyMigrated");
  if (migrate) {
    const older = JSON.parse(legacy);
    if (Array.isArray(older))
      older.slice(0, 40).forEach((x, i) => {
        if (safeTitle(x) && !entries.has(x.id) && !(x.id in pending))
          pending[x.id] = { ...x, at: Date.now() - i, seconds: 0, own: 0 };
      });
  }
  for (const [k, x] of Object.entries(pending))
    x ? entries.set(k, x) : entries.delete(k);
  localWrite(
    "weeHistory",
    JSON.stringify([...entries.values()].sort((a, b) => b.at - a.at)),
  );
  if (Object.keys(pending).length) syncWatching(pending);
  if (migrate) {
    localWrite("historyMigrated", "1");
    sendChanges({ weeHistory: null });
  }
}
let lastViewingCheck = 0;
async function updateRecent() {
  if (!user || modal.open || Date.now() - lastViewingCheck < 60000) return;
  lastViewingCheck = Date.now();
  const gen = generation;
  await queue;
  if (gen !== generation || modal.open) return;
  try {
    const before = readPref("weeHistory");
    await loadWatching(gen);
    if (gen === generation && before !== readPref("weeHistory"))
      refreshWatching();
  } catch {
    if (gen === generation)
      statusLine("Viewing history saved locally · Sync pending");
  }
}
window.addEventListener("focus", updateRecent);
window.addEventListener("online", () => {
  if (user) {
    syncWatching();
    sendChanges({});
    lastViewingCheck = 0;
    updateRecent();
  }
});
function viewingClock(t) {
  let since = null,
    interval,
    remainder = 0;
  function flush() {
    if (since === null) return;
    const now = performance.now();
    remainder += Math.min(35000, now - since);
    since = now;
    const seconds = Math.floor(remainder / 1000);
    if (seconds) {
      recordView(t, false, seconds);
      remainder -= seconds * 1000;
    }
  }
  function pause() {
    flush();
    since = null;
    clearInterval(interval);
    window.removeEventListener("pagehide", pause);
  }
  function start() {
    if (since !== null || window.weeProtected) return;
    since = performance.now();
    recordView(t);
    interval = setInterval(flush, 30000);
    window.addEventListener("pagehide", pause);
  }
  return { start, pause };
}

function surprise() {
  const history = watched().slice(0, 40),
    seen = new Set(history.map((t) => t.id));
  const pool = regionalTitles().filter((t) => t.poster && !seen.has(t.id));
  const preferences = new Map();
  history.forEach((item, i) =>
    item.genres.forEach((g) =>
      preferences.set(g, (preferences.get(g) || 0) + 1 / (i + 1)),
    ),
  );
  const candidates = pool.filter((t) => !picks.includes(t.id));
  const ranked = (
    candidates.length ? candidates : pool.filter((t) => t.id !== lastPick)
  ).map((t) => ({
    t,
    score: t.genres.reduce((a, g) => a + (preferences.get(g) || 0), 0),
  }));
  const related = ranked.filter((x) => x.score > 0);
  const options = related.length ? related : ranked;
  if (!options.length) {
    openDialog(
      '<div class="body"><h2>All caught up</h2><p>No new titles available right now.</p></div>',
    );
    return;
  }
  let draw =
    Math.random() * options.reduce((sum, x) => sum + (x.score || 1), 0);
  const pick = (options.find((x) => (draw -= x.score || 1) < 0) || options[0])
    .t;
  lastPick = pick.id;
  picks = [pick.id, ...picks].slice(0, 6);
  titles.set(pick.id, pick);
  details(pick);
  const similar = history.find((h) =>
    h.genres.some((g) => pick.genres.includes(g)),
  );
  frontDialog()
    .querySelector(".body")
    .insertAdjacentHTML(
      "afterbegin",
      `<div class="because"><span>${similar ? "Because you watched " + esc(similar.title) : "A random pick for you"}</span><button data-random>${icon("shuffle", 16)} Shuffle again</button></div>`,
    );
}
function categoryRows(all) {
  return Object.fromEntries(
    Object.keys(shelfIcons)
      .filter((n) => n !== "Home")
      .map((n) => [n, specials[n] || all.filter((t) => matchesGenre(t, n))]),
  );
}
function weekTitle(name) {
  const cinema = name === cinemaRow;
  const label = cinema ? "in cinemas" : "TV shows";
  const period = "This week";
  return `<span class="topLabel">Top ${Math.min(10, (cinema ? charts?.cinema : charts?.tv)?.length || 10)}</span> ${label}<span class="period">${period} · ${esc(region)}</span>`;
}
function rankedRow(name) {
  return name === cinemaRow || name === tvRow;
}
function marketLabel() {
  return (
    countryOptions[region] +
    " · " +
    (languages[preferredLanguage] || "Any language")
  );
}
function updateMarketControls() {
  if ($("#region")) $("#region").value = region;
  if ($("#catalogLanguage")) $("#catalogLanguage").value = preferredLanguage;
  if ($("#marketStatus"))
    $("#marketStatus").textContent = !charts
      ? "Updating titles…"
      : charts.offline
        ? "Offline · Showing saved titles without regional filtering."
        : "Browsing " + marketLabel();
}
async function loadCharts() {
  const id = ++chartVersion;
  live = [];
  features = [];
  charts = null;
  slide = 0;
  picks = [];
  lastPick = "";
  updateMarketControls();
  if (page === "Home") {
    feature();
    homeRows();
  }
  const data = await api(
    "weekly?" +
      new URLSearchParams({
        region,
        lang: preferredLanguage,
        kids: viewer.kids ? "1" : "0",
      }),
  );
  if (id !== chartVersion) return;
  const offline =
    !Array.isArray(data?.items) ||
    data.region !== region ||
    data.lang !== preferredLanguage;
  const matches = (t) =>
    allowed(t) && (!preferredLanguage || t.language === preferredLanguage);
  const available = offline ? unique([...catalog, ...otherTitles]) : data.items;
  live = remember(available.filter(matches));
  charts = {
    region,
    lang: preferredLanguage,
    offline,
    cinema: offline ? [] : remember(data.cinema.filter(matches)),
    tv: offline ? [] : remember(data.tv.filter(matches)),
  };
  features = studio.featured(regionalTitles().filter(t => t.back && t.poster));
  slide = 0;
  studio.refreshShows();
  updateMarketControls();
  if (page === "Home") {
    feature();
    homeRows();
  } else if (rankedRow(page)) render(page);
}
function changeMarket(nextRegion, lang, refreshPanel = true) {
  if (nextRegion === region && lang === preferredLanguage) return;
  const langChanged = preferredLanguage !== lang;
  preferredLanguage = lang;
  region = nextRegion;
  themeIndex = 0;
  pageCache.clear();
  loadCharts();
  if (refreshPanel)
    $(".catalogPanel")?.dispatchEvent(
      new CustomEvent("market", { detail: { langChanged } }),
    );
}
const yearNow = new Date().getFullYear();
const themes = [
  ["New releases", { kind: "movie", sort: "recent" }],
  ["Fresh on TV", { kind: "tv", sort: "recent" }],
  ["Family night", { kind: "movie", genre: "10751", rating: "6" }],
  ["Korean dramas", { kind: "tv", genre: "18", lang: "ko" }],
  ["Anime", { kind: "tv", genre: "16", lang: "ja" }],
  ["True crime", { kind: "movie", genre: "80", collection: "true_story" }],
  ["Coming soon", { kind: "movie", sort: "upcoming" }],
];
let themeIndex = 0,
  memoryYear = yearNow - 10,
  memoryType = "movie",
  shelfObserver;
function interactiveRow(key) {
  const era = key === "era";
  const title = era ? "Back to" : "Discover";
  const tabs = era ? ["Movies", "TV Shows"] : themes.map(([label]) => label);
  const selected = era ? Number(memoryType === "tv") : themeIndex;
  return `<section class="interactiveRow" data-shelf="${key}">
    <div class="heading"><h2>${title}${era ? ` <select aria-label="Explore a year" class="memoryYear">${yearOptions(memoryYear, 1870, yearNow)}</select>` : ""}</h2>
    <div class="rowTools"><button data-expand>View all ${icon("right", 15)}</button>
    <button data-step="-1" aria-label="Previous ${title} titles">${icon("left", 16)}</button><button data-step="1" aria-label="Next ${title} titles">${icon("right", 16)}</button></div></div>
    <div class="collectionTabs" role="group" aria-label="${era ? "Media type" : "Collections"}">
    ${tabs.map((label, i) => (viewer.kids && label === "True crime" ? "" : `<button data-theme="${i}" aria-pressed="${selected === i}">${label}</button>`)).join("")}
    ${era ? `<button data-year-shuffle>${icon("shuffle", 16)} Random year</button>` : ""}</div>
    <div class="rail ${era ? "landscape" : ""}" data-row="${key}" aria-live="polite"></div></section>`;
}
function bindHomeShelves() {
  shelfObserver?.disconnect();
  function activate(el) {
    shelfObserver?.unobserve(el);
    if (!el.isConnected || el.dataset.bound) return;
    el.dataset.bound = "yes";
    const era = el.dataset.shelf === "era";
    const rail = el.querySelector(".rail");
    const controls = el.querySelector(".collectionTabs");
    const year = el.querySelector("select");
    if (year) memoryYear = Number(year.value);
    let request = 0;
    function current() {
      return era
        ? { kind: memoryType, year: String(memoryYear) }
        : themes[themeIndex][1];
    }
    async function refresh() {
      const id = ++request;
      rail.setAttribute("aria-busy", "true");
      rail.innerHTML = '<span class="shelfMessage">Finding titles…</span>';
      const data = await catalogPage(current());
      if (!el.isConnected || id !== request) return;
      const items = remember(data.items)
        .filter((t) => t.poster)
        .slice(0, 12);
      rail.removeAttribute("aria-busy");
      rail.innerHTML =
        cards(items, era) ||
        `<span class="shelfMessage">${data.offline ? "Offline · No saved titles here" : "No posters available"} <button data-refresh>Retry</button></span>`;
      rail.scrollLeft = 0;
    }
    controls.onclick = (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-year-shuffle")) {
        const years = Array.from(
          { length: yearNow - 1960 + 1 },
          (_, i) => 1960 + i,
        ).filter((y) => y !== memoryYear);
        memoryYear = years[Math.floor(Math.random() * years.length)];
        year.value = String(memoryYear);
      } else {
        if (button.getAttribute("aria-pressed") === "true") return;
        if (era) memoryType = button.dataset.theme === "0" ? "movie" : "tv";
        else themeIndex = Number(button.dataset.theme);
        for (const b of controls.querySelectorAll("[data-theme]"))
          b.setAttribute("aria-pressed", String(b === button));
      }
      refresh();
    };
    if (year)
      year.onchange = () => {
        memoryYear = Number(year.value);
        refresh();
      };
    rail.onclick = (e) => {
      if (e.target.closest("[data-refresh]")) refresh();
    };
    el.querySelector("[data-expand]").onclick = () => {
      const f = current();
      render(
        f.collection === "true_story" ? "True Story" : mediaOptions[f.kind],
        false,
        { ...f },
      );
    };
    refresh();
  }
  shelfObserver =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries)
              if (entry.isIntersecting) activate(entry.target);
          },
          { rootMargin: "550px 0px" },
        )
      : null;
  for (const el of browse.querySelectorAll("[data-shelf]")) {
    if (!shelfObserver) activate(el);
    else {
      shelfObserver.observe(el);
      el.addEventListener("input", () => activate(el), { once: true });
      el.addEventListener("focusin", () => activate(el), { once: true });
      el.addEventListener("pointerdown", () => activate(el), { once: true });
    }
  }
}

function rowHeading(name) {
  if (rankedRow(name)) return weekTitle(name);
  return (
    {
      "Trending Now": "Trending now",

      "TV Shows": "TV shows",
      "Top Rated": "Top rated",
    }[name] || name
  );
}
function homeRows() {
  const rows = collections();
  for (const key of Object.keys(rows)) rows[key] = studio.visible(rows[key]);
  const names = [
    recentPage,
    cinemaRow,
    tvRow,
    "Trending Now",

    "Movies",
    "TV Shows",
    "Top Rated",
  ].filter((n) => rows[n]?.length);
  const active = browse.contains(document.activeElement)
    ? document.activeElement
    : null;
  const prev = active?.dataset.detail || active?.dataset.page;
  const scrolls = Array.from(browse.querySelectorAll("[data-row]"), (el) => [
    el.dataset.row,
    el.scrollLeft,
  ]);
  const expanded = $("#genreSwitch")?.getAttribute("aria-expanded") === "true";
  const extra = $("#moreShortcuts")?.getAttribute("aria-expanded") === "true";
  browse.innerHTML =
    studio.bar() + '<div id="homeGenres" hidden>' + strip() + '</div>' + personalizedRows() +
    (charts?.offline
      ? '<p class="offlineMarket">Saved catalog · Regional listings are unavailable. <button data-refresh-market>Retry</button></p>'
      : "") +
    (!rows["Trending Now"].length && charts
      ? interactiveRow("discover") + interactiveRow("era")
      : "") +
    names
      .map(
        (name) =>
          (name === "Trending Now"
            ? interactiveRow("discover")
            : name === "TV Shows"
              ? interactiveRow("era")
              : "") +
          `<section><div class="heading"><h2>${rowHeading(name)}</h2><div class="rowTools"><button data-page="${name}">View all ${icon("right", 15)}</button><button data-step="-1" aria-label="Previous ${name}">${icon("left", 16)}</button><button data-step="1" aria-label="Next ${name}">${icon("right", 16)}</button></div></div><div data-row="${name}" class="rail ${rankedRow(name) ? "ranked" : name === recentPage ? "landscape" : ""}">${cards(rows[name].slice(0, 12), name === recentPage)}</div></section>`,
      )
      .join("");
  if (rows["Trending Now"].length && !rows["TV Shows"].length)
    browse.insertAdjacentHTML("beforeend", interactiveRow("era"));
  homeTools();
  if (expanded) {
    $("#homeGenres").hidden = false;
    $("#genreSwitch").setAttribute("aria-expanded", "true");
  }
  if (extra) $("#moreShortcuts").setAttribute("aria-expanded", "true");
  bindHomeShelves();
  fillPersonal();
  for (const [name, left] of scrolls) {
    const r = browse.querySelector('[data-row="' + name + '"]');
    if (r) r.scrollLeft = left;
  }
  if (prev)
    Array.from(browse.querySelectorAll("button"))
      .find((b) => b.dataset.detail === prev || b.dataset.page === prev)
      ?.focus({ preventScroll: true });
}

const pageIcons = [
  "house",
  "film",
  "monitor",
  "sports",
  "actors",
  "recent",
  "bookmark",
];
let homeScroll = 0,
  homeOffsets = [];
const pages = [
  "Home",
  "Movies",
  "TV Shows",
  "Sports",
  "Actors",
  recentPage,
  "My List",
];
function updateNavigation() {
  const nav = $("nav");
  const previous = nav.querySelector(".active");
  if (!nav.childElementCount || nav.dataset.kids !== String(!!viewer.kids)) {
    nav.dataset.kids = String(!!viewer.kids);
    nav.innerHTML = pages.map((p,i) =>
      viewer.kids && ["Actors","Sports"].includes(p) ? "" :
        `<button data-page="${p}" aria-label="${p}">${icon(pageIcons[i],21)}<span>${p === recentPage ? "Recent" : p}</span></button>`
    ).join("");
  }
  const next = Array.from(nav.children).find(el => el.dataset.page === page);
  if (previous === next) return;
  if (previous) {
    previous.removeAttribute("aria-current");
    previous.classList.remove("active", "glide");
  }
  if (!next) return;
  next.setAttribute("aria-current","page");
  next.classList.add("active");
  if (previous?.isConnected && !reducedEffects() && innerWidth > 820 && next.offsetWidth) {
    const dx = previous.offsetLeft - next.offsetLeft + (previous.offsetWidth - next.offsetWidth) / 2;
    next.style.setProperty("--from-x", dx + "px");
    next.style.setProperty("--from-scale", previous.offsetWidth / next.offsetWidth);
    next.classList.add("glide");
  }
}
function render(next, restore = false, initial = {}) {
  studio.stopTeaser();
  dismissQuick();
  if (viewer.kids && ["Actors", "Sports"].includes(next)) next = "Home";
  tvNavigation.visit(next, initial);
  if (!tvNavigation.active() && location.hash === "#sports" && next !== "Sports")
    history.replaceState(null, "", location.pathname + location.search);
  if (!tvNavigation.active() && next !== "Actors" && actorRoute())
    history.replaceState(null, "", location.pathname + location.search);
  shelfObserver?.disconnect();
  if (page === "Home" && next !== "Home") {
    homeScroll = scrollY;
    homeOffsets = Array.from(
      document.querySelectorAll(".rail"),
      (el) => el.scrollLeft,
    );
  }
  page = next;
  version++;
  clearTimeout(timer);
  updateNavigation();
  hero.hidden = page !== "Home";
  $(".guideLinks").hidden = viewer.kids;
  browse.className = hero.hidden ? "inner" : "";
  if (!hero.hidden) {
    feature();
    homeRows();
    if (restore) {
      window.scrollTo(0, homeScroll);
      document
        .querySelectorAll(".rail")
        .forEach((el, i) => (el.scrollLeft = homeOffsets[i] || 0));
      return;
    }
  } else if (page === "Sports") {
    browse.innerHTML =
      '<div id="sports"><p role="status">Loading live guide…</p></div>';
    const root = $("#sports");
    import("./assets/sports.js")
      .then(({ guide }) => {
        if (root.isConnected) guide(root, initial.tvView?.sports);
      })
      .catch(() => {
        root.innerHTML =
          '<p>Couldn’t load the sports guide.</p><button class="secondary" data-page="Sports">Try again</button>';
      });
  } else if (page === "Actors") {
    actorScreen(initial.tvView?.credits);
  } else if (
    [
      "Search",
      "Movies",
      "TV Shows",
      "Top Rated",
      "Discover",
      "Trending Now",
    ].includes(page) ||
    Object.hasOwn(shelfIcons, page)
  ) {
    discover(page, {
      ...(page === "Top Rated" ? { sort: "rating" } : {}),
      ...initial,
    });
  } else {
    const items = collections()[page] || [],
      genres = [...new Set(items.flatMap((t) => t.genres))].sort();
    browse.innerHTML = `<div class="heading"><h2>${page}</h2>${genres.length ? `<select aria-label="Genre"><option value="">All genres</option>${genres.map((g) => `<option>${esc(g)}</option>`).join("")}</select>` : ""}</div>${items.length ? `<div class="grid">${cards(items)}</div>` : '<p>Choose My List on a title to save it here.</p><button class="primary" data-page="Home">Browse titles</button>'}`;
    if (page === recentPage) {
      const heading = browse.querySelector(".heading");
      heading.insertAdjacentHTML(
        "afterend",
        stats() +
          '<div class="statsNote"><span>' +
          (user ? "Your account" : "This device") +
          " · Time includes reported playback only.</span>" +
          (items.length
            ? '<button id="manageHistory">Manage history</button>'
            : "") +
          "</div>",
      );
      if (items.length) $("#manageHistory").onclick = historyPanel;
      else
        browse.querySelector("p").textContent =
          "Start watching or mark a title as watched to see it here.";
    }
    if (rankedRow(page)) {
      browse.querySelector("h2").innerHTML = weekTitle(page);
      browse.querySelector("select")?.remove();
      browse.querySelector(".grid")?.classList.add("ranked");
      browse
        .querySelector(".heading")
        .insertAdjacentHTML(
          "afterend",
          '<p class="method">' +
            (page === cinemaRow
              ? "Current cinema listings in your region, ranked by weekly trends and listing order."
              : "Popular TV shows available in your region, ranked by weekly trends.") +
            "</p>",
        );
    }
    if ($("main select"))
      $("main select").onchange = (e) =>
        ($(".grid").innerHTML = cards(
          items.filter(
            (t) => !e.target.value || t.genres.includes(e.target.value),
          ),
        ));
  }
  if (hero.hidden && page !== "Search" && page !== "Actors")
    browse.insertAdjacentHTML(
      "afterbegin",
      '<button class="return" data-return>' +
        icon("left", 15) +
        " Back to browse</button>",
    );
  window.scrollTo(0, 0);
}
let snapshot;
function backupData() {
  return (snapshot ||= fetch("./discover.json").then((r) => r.json()));
}
async function api(endpoint) {
  if (location.protocol === "file:") return null;
  const hosted = location.hostname === "hob32.github.io";
  try {
    const response = await fetch(
      (hosted
        ? "https://ebrgwsdrdypsmosvmoqv.supabase.co/functions/v1/catalog/"
        : "/api/") + endpoint,
      {
        headers: hosted
          ? { apikey: "sb_publishable_Sj6vlCQ1oDy-f4Zr8o_OMg_k__mRP_b" }
          : {},
        signal: AbortSignal.timeout(9000),
      },
    );
    if (response.ok) {
      const value = await response.json();
      if (value) return value;
    }
  } catch {}
  if (
    endpoint.startsWith("segments/") ||
    endpoint.startsWith("identity/") ||
    endpoint.startsWith("lookup/") ||
    /^actors?[/?]/.test(endpoint) ||
    endpoint.startsWith("browse?") ||
    endpoint.startsWith("weekly-list?")
  )
    return null;
  try {
    const data = await backupData();
    if (endpoint.startsWith("weekly?"))
      return { ...data.weekly, offline: true };
    if (endpoint === "trending") return data.all;
    if (endpoint === "christian" || endpoint === "true_story")
      return data[endpoint];
    const show = endpoint.match(/^show\/(\d+)$/);
    if (show) return data.shows[show[1]];
  } catch {
    snapshot = null;
  }
  return null;
}
function remember(items) {
  for (let t of items) if (!titles.has(t.id)) titles.set(t.id, t);
  return items.map((t) => titles.get(t.id));
}
// Server-side discovery keeps a single page of posters mounted.
const genreIds = {
  Action: 28,
  Adventure: 12,
  Animation: 16,
  Comedy: 35,
  Crime: 80,
  Documentary: 99,
  Drama: 18,
  Family: 10751,
  Fantasy: 14,
  History: 36,
  Horror: 27,
  Music: 10402,
  Mystery: 9648,
  Romance: 10749,
  "Sci-Fi": 878,
  Thriller: 53,
  "TV Movie": 10770,
  War: 10752,
  Western: 37,
  Kids: 10762,
  News: 10763,
  Reality: 10764,
  Soap: 10766,
  Talk: 10767,
};
const lists = { Christian: "christian", "True Story": "true_story" };
const mediaOptions = { all: "All", movie: "Movies", tv: "TV Shows" };
const orderOptions = {
  popular: "Most popular",
  recent: "Newest first",
  rating: "Top rated",
  votes: "Most voted",
  oldest: "Oldest first",
  upcoming: "Coming soon",
};
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const languages = Object.fromEntries(
  Object.keys(langCodes)
    .map((k) => [k, languageNames.of(k)])
    .sort((a, b) => a[1].localeCompare(b[1])),
);
function validLanguage(key) {
  return key === "" || Object.hasOwn(languages, key);
}
function languagePreference(key) {
  return validLanguage(key) ? key : "en";
}
preferredLanguage = languagePreference(localStorage.getItem("vantaLanguage"));
function choices(entries, selected) {
  return Object.entries(entries)
    .map(
      ([k, name]) =>
        `<option value="${esc(k)}" ${String(selected) === k ? "selected" : ""}>${esc(name)}</option>`,
    )
    .join("");
}
function yearOptions(selected, first = 1870, last = yearNow + 3) {
  let html = "";
  for (let y = last; y >= first; y--)
    html += `<option ${String(selected) === String(y) ? "selected" : ""}>${y}</option>`;
  return html;
}
function availableGenres(kind) {
  return Object.entries(genreIds)
    .filter(
      ([name]) =>
        !viewer.kids ||
        !["War", "Thriller", "Horror", "Crime", "War & Politics"].includes(
          name,
        ),
    )
    .filter(([name, id]) =>
      id >= 10762
        ? kind === "tv"
        : kind !== "tv" ||
          ![12, 14, 36, 27, 10402, 10749, 53, 10770].includes(id),
    )
    .map(([name, id]) => [
      String(id),
      kind === "tv"
        ? {
            28: "Action & Adventure",
            878: "Sci-Fi & Fantasy",
            10752: "War & Politics",
          }[id] || name
        : name,
    ]);
}
function genreOptions(kind, value) {
  return (
    '<option value="">All genres</option>' +
    availableGenres(kind)
      .map(([k, name]) => choices({ [k]: name }, value))
      .join("")
  );
}
function filterLocally(f) {
  const genre = Object.keys(genreIds).find(
    (k) => String(genreIds[k]) === f.genre,
  );
  const category = Object.keys(lists).find((k) => lists[k] === f.collection);
  const source = category
    ? specials[category] || []
    : unique([...titles.values(), ...catalog]);
  const items = source.filter(
    (t) =>
      allowed(t) &&
      (!f.kind || f.kind === "all" || series(t) === (f.kind === "tv")) &&
      (!f.q || t.title.toLowerCase().includes(f.q.toLowerCase())) &&
      (!f.year || String(t.year) === String(f.year)) &&
      (!genre || matchesGenre(t, genre)) &&
      (!f.lang || t.language === f.lang) &&
      (!f.decade || Math.floor(+t.year / 10) === +f.decade / 10) &&
      !f.provider &&
      !f.runtime &&
      !f.cast &&
      (!f.mood ||
        {
          fun: ["Comedy"],
          uplifting: ["Family", "Comedy"],
          intense: ["Action", "Crime", "Thriller"],
          curious: ["Mystery", "Documentary"],
          romantic: ["Romance", "Drama"],
          escape: ["Adventure", "Fantasy", "Science Fiction"],
        }[f.mood]?.some((g) => t.genres.includes(g))) &&
      (!f.rating || t.rating >= Number(f.rating)) &&
      (f.sort !== "upcoming" || Number(t.year) > yearNow),
  );
  if (f.sort === "rating") items.sort((a, b) => b.rating - a.rating);
  if (["recent", "oldest"].includes(f.sort))
    items.sort(
      (a, b) =>
        (f.sort === "recent" ? -1 : 1) * (Number(a.year) - Number(b.year)),
    );
  const pages = Math.max(1, Math.ceil(items.length / 20)),
    p = Math.min(pages, f.page || 1);
  return {
    items: items.slice((p - 1) * 20, p * 20),
    page: p,
    pages,
    total: items.length,
    offline: true,
  };
}
// Parse title identifiers locally. Tracking queries, fragments and pasted
// hostnames never become part of an exact catalogue request.
function titleLookup(q) {
  if (/^tt\d{7,12}$/i.test(q)) return "imdb/" + q.toLowerCase();
  const imdb = q.match(/^(?:https?:\/\/)?(?:(?:www|m)\.)?imdb\.com\/title\/(tt\d{7,12})(?:[/?#].*)?$/i);
  if (imdb) return "imdb/" + imdb[1].toLowerCase();
  const tmdb = q.match(/^(?:https?:\/\/)?(?:www\.)?themoviedb\.org\/(movie|tv)\/([1-9]\d{0,9})(?:[-/?#].*)?$/i);
  return tmdb ? tmdb[1].toLowerCase() + "/" + tmdb[2] : "";
}
const pageCache = new Map();
async function catalogPage(f) {
  f = { lang: preferredLanguage, ...f };
  const params = new URLSearchParams({
    region,
    lang: f.lang,
    kids: viewer.kids ? "1" : "0",
  });
  for (const k of [
    "kind",
    "year",
    "genre",
    "rating",
    "sort",
    "collection",
    "mood",
    "runtime",
    "decade",
    "provider",
    "cast",
    "q",
    "page",
  ])
    if (f[k]) params.set(k, f[k]);
  if (f.worldwide && f.q) params.delete("region");
  const key = f.lookup
    ? "lookup/" + f.lookup + "?kids=" + params.get("kids")
    : (f.weekly ? "weekly-list?" : "browse?") + params;
  const cached = pageCache.get(key);
  if (cached && Date.now() < cached.until) return cached.request;
  const request = api(key).then((data) => {
    if (data && Array.isArray(data.items))
      return { ...data, items: data.items.filter(allowed) };
    pageCache.delete(key);
    if (f.lookup) {
      const items = unique([...titles.values(), ...catalog]).filter(t =>
        allowed(t) && (path(t) === f.lookup || (t.imdb_id && "imdb/" + t.imdb_id === f.lookup)));
      return { items, page: 1, pages: 1, total: items.length, offline: true };
    }
    return filterLocally(f);
  });
  if (pageCache.size >= 16) pageCache.delete(pageCache.keys().next().value);
  pageCache.set(key, { request, until: Date.now() + 300000 });
  return request;
}
function pageLinks(p, pages) {
  if (pages <= 1) return "";
  const near = [1, p - 1, p, p + 1, pages].filter((n) => n >= 1 && n <= pages);
  const numbers = [...new Set(near)].sort((a, b) => a - b);
  return `<div class="pageLinks" aria-label="Results pages">
    <button data-pg="${p - 1}" ${p === 1 ? "disabled" : ""} aria-label="Previous page">${icon("left", 17)}</button>
    ${numbers.map((n, i) => (i && n > numbers[i - 1] + 1 ? "<span>…</span>" : "") + `<button data-pg="${n}" ${n === p ? 'aria-current="page"' : ""}>${n}</button>`).join("")}
    <button data-pg="${p + 1}" ${p === pages ? "disabled" : ""} aria-label="Next page">${icon("right", 17)}</button>
  </div>`;
}
function discover(name, initial = {}) {
  const searching = name === "Search",
    weekly = name === "Trending Now";
  const fixedKind =
    name === "TV Shows" ? "tv" : name === "Movies" ? "movie" : "all";
  const defaults = {
    kind: fixedKind,
    worldwide: false,
    year: "",
    mood: "",
    runtime: "",
    decade: "",
    provider: "",
    lang: preferredLanguage,
    rating: "",
    genre: String(genreIds[name] || ""),
    sort: name === "Top Rated" ? "rating" : "popular",
    collection: Object.hasOwn(lists, name) ? lists[name] : "",
  };
  const { tvView: view, ...filters } = initial;
  const tvView = view?.catalog;
  const state = { ...defaults, ...filters, weekly, page: 1, ...tvView?.state };
  const tabs = () =>
    Object.entries(mediaOptions)
      .map(
        ([k, label]) =>
          `<button data-kind="${k}" aria-pressed="${k === state.kind}">${label}</button>`,
      )
      .join("");
  const select = (key, label, options) =>
    `<label>${label}<select aria-label="${label}" data-filter="${key}">${options}</select></label>`;
  const types = Object.hasOwn(genreIds, name) || state.collection;
  browse.innerHTML = `${types ? strip() : ""}
  <div class="catalogPanel">
  ${
    searching
      ? `<div class="query">${icon("search")}<input maxlength="150" placeholder="Title, year or IMDb / TMDB link" aria-label="Search titles" type="search"><button data-return aria-label="Close search">${icon("close")}</button></div>`
      : `<div class="heading"><h2>${esc(name)}</h2><button id="lookup">${icon("search", 17)} Search titles</button></div>`
  }
  ${fixedKind === "all" ? `<div class="searchModes" role="group" aria-label="Title type">${tabs()}${searching && !viewer.kids ? '<button data-actor-search data-page="Actors">Actors</button>' : ""}</div>` : ""}
  <div class="filters ${searching ? "byTitle" : ""}" ${weekly ? "hidden" : ""}>
  ${searching || Object.hasOwn(genreIds, name) ? "" : select("genre", "Genre", genreOptions(state.kind, state.genre))}
  ${select("year", "Year", '<option value="">All years</option>' + yearOptions(state.year))}
  ${select("lang", "Original language", choices({ "": "Any language", ...languages }, state.lang))}
  ${
    searching
      ? ""
      : select(
          "rating",
          "Rating",
          choices(
            {
              "": "Any rating",
              5: "5+ stars",
              6: "6+ stars",
              7: "7+ stars",
              8: "8+ stars",
              9: "9+ stars",
            },
            state.rating,
          ),
        ) + select("sort", "Sort by", choices(orderOptions, state.sort))
  }
  ${!searching && !weekly ? '<button type="button" id="moreFilters" aria-expanded="false">More filters ' + icon("down", 15) + "</button>" : ""}
  <button class="resetFilters" type="button">Reset</button></div>
  ${
    !searching && !weekly
      ? `<div class="filters extraFilters" hidden>
  ${select("mood", "Mood", choices({ "": "Any mood", fun: "Light & funny", uplifting: "Feel-good", intense: "Adrenaline", curious: "Curious", romantic: "Romantic", escape: "Escape" }, state.mood))}
  ${select(
    "decade",
    "Decade",
    '<option value="">All decades</option>' +
      Array.from(
        { length: Math.floor((yearNow - 1900) / 10) + 1 },
        (_, i) => Math.floor(yearNow / 10) * 10 - i * 10,
      )
        .map((y) => '<option value="' + y + '">' + y + "s</option>")
        .join(""),
  )}
  ${select("runtime", "Runtime", choices({ "": "Any length", short: "Under 30 min", half: "30–59 min", hour: "60–89 min", feature: "90–119 min", long: "120+ min" }, state.runtime))}
  ${select("provider", "Streaming service", '<option value="">All services</option>')}
  </div>`
      : ""
  }</div>
  <div id="results"></div>`;
  if (types) setupCategories();
  const results = $("#results"),
    input = $(".query input");

  const extra = $(".extraFilters"),
    more = $("#moreFilters");
  let services = [],
    serviceRegion = "";
  function updateExtra() {
    if (!extra) return;
    const count = ["provider", "decade", "runtime", "mood"].filter(
      (k) => state[k],
    ).length;
    more.innerHTML =
      "More filters" + (count ? " (" + count + ")" : "") + icon("down", 15);
    if (serviceRegion !== region) {
      services = [];
      state.provider = "";
      if (!extra.hidden) loadServices();
    }
    const select = extra.querySelector("[data-filter=provider]");
    const options = services.filter(
      (p) => state.kind === "all" || p[state.kind],
    );
    select.innerHTML =
      '<option value="">' +
      (services.length
        ? "All services"
        : serviceRegion === region
          ? "Services unavailable"
          : "All services") +
      "</option>" +
      options
        .map((p) => `<option value="${p.id}">${esc(p.name)}</option>`)
        .join("");
    select.value = state.provider;
    if (select.selectedIndex === -1) {
      state.provider = "";
      select.value = "";
    }
  }
  async function loadServices() {
    const current = (serviceRegion = region);
    const list = await api("services?region=" + region);
    if (!extra.isConnected || current !== region) return;
    services = Array.isArray(list) ? list : [];
    updateExtra();
  }
  if (more)
    more.onclick = () => {
      extra.hidden = !extra.hidden;
      more.setAttribute("aria-expanded", String(!extra.hidden));
      if (!extra.hidden && !services.length) loadServices();
    };

  if (tvNavigation.active()) {
    $(".catalogPanel").tvSnapshot = () => ({
      state: {...state},
      query: input?.value,
      mode: $("#findBy")?.value,
      expanded: !!extra && !extra.hidden,
      provider: extra?.querySelector("[data-filter=provider] option:checked")?.textContent,
      region
    });
    if (tvView) {
      if (state.provider && region !== tvView.region) state.provider = "";
      const provider = extra?.querySelector("[data-filter=provider]");
      if (provider && state.provider) {
        provider.add(new Option(tvView.provider, state.provider));
        serviceRegion = region;
      }
      for (const el of browse.querySelectorAll("[data-filter]")) el.value = state[el.dataset.filter];
      if (tvView.expanded) more?.click();
      else if (provider && state.provider) loadServices();
      if (input) input.value = tvView.query || "";
    }
  }
  const yearSelect = $("[data-filter=year]");
  function read() {
    const f = { ...state };
    if (!input) return f;
    let q = input.value.trim();
    const match = q.match(/(?:^|\s)\(?(\d{4})\)?$/);
    if (!f.year && match && +match[1] >= 1870 && +match[1] <= yearNow + 3) {
      f.year = match[1];
      q = q.slice(0, match.index).trim();
    }
    yearSelect.value = f.year;
    f.q = q.replace(/^"(.+)"$/, "$1");
    if (!f.q || ($("#findBy")?.value || "title") !== "title") {
      state.worldwide = f.worldwide = false;
    } else {
      f.lookup = titleLookup(f.q);
      if (f.lookup) {
        f.worldwide = false;
        f.year = "";
      }
    }
    if (f.worldwide || f.lookup) f.lang = "";
    return f;
  }
  async function populate(f, seq, move) {
    const by = $("#findBy")?.value || "title";
    const data = input ? await studio.search(f,by) : await catalogPage(f);
    if (seq !== version || !results.isConnected) return;
    const items = remember(f.lookup ? data.items : studio.visible(data.items));
    const scopeLabel = f.lookup ? "Exact ID · " : f.worldwide ? "Worldwide · " : "";
    const widen = input && by === "title" && f.q && !f.lookup;
    const market = f.lookup || f.worldwide ? "" :
      `<button data-market class="activeMarket" aria-label="Change viewing region, ${esc(countryOptions[region])}">${esc(countryOptions[region])} · ${esc(languages[f.lang] || "Any language")} ${icon("down", 13)}</button>`;
    const emptyInfo = data.offline
      ? "Live results are unavailable. Try again or browse saved titles."
      : f.lookup ? "Check the title link or ID."
      : widen && !f.worldwide ? "Try all regions and languages without changing your account."
      : data.pageTotal && data.pages > 1 ? "Try another page, year or language."
      : "Try a different year or language.";
    state.page = data.page;
    const total = Number(data.total) || 0;
    const extra = data.offline
      ? "Saved catalog · "
      : data.pages === 500 && total > 10000
        ? "First 500 pages · "
        : "";
    results.removeAttribute("aria-busy");
    results.innerHTML = `<div class="resultLine"><span role="status">${extra}${scopeLabel}${total.toLocaleString()} ${total === 1 ? "title" : "titles"}${data.pageTotal && data.pages > 1 ? " on this page" : ""}${f.year ? " · " + esc(f.year) : ""}</span>
      ${data.offline ? "<button data-again>Retry live</button>" : market}
      ${widen ? `<button data-worldwide class="activeMarket">${f.worldwide ? "Back to " + esc(countryOptions[region]) : "Search all regions &amp; languages"}</button>` : ""}
      ${input && f.year && !state.year ? "<button data-literal>Search as a title</button>" : ""}
      ${data.pages > 1 ? `<form class="jump">Page <input aria-label="Page number" type="number" inputmode="numeric" value="${data.page}" min="1" max="${data.pages}" required> of ${data.pages} <button aria-label="Go to page">Go</button></form>` : ""}</div>
      ${items.length ? `<div class="grid">${cards(items)}</div>` : `<div class="noMatches"><h2>${data.offline ? "No saved matches" : "No matches"}</h2><p>${emptyInfo}</p><button class="secondary" data-clear>Reset filters</button></div>`}
      ${pageLinks(data.page, data.pages)}`;
    if (input && !f.lookup) studio.searchHelp(f,data,results);
    const jump = results.querySelector(".jump");
    if (jump)
      jump.onsubmit = (e) => {
        e.preventDefault();
        changePage(jump.querySelector("input").valueAsNumber);
      };
    if (move) {
      results.scrollIntoView({ block: "start", behavior: "instant" });
      results.querySelector(".card, [data-clear]")?.focus({ preventScroll: true });
    }
  }
  function load(delay = 0, move = false) {
    clearTimeout(timer);
    const seq = ++version;
    results.setAttribute("aria-busy", "true");
    results.innerHTML =
      '<div class="catalogLoading" role="status">Finding titles…</div>';
    const f = read();
    if (input) {
      const lang = $("[data-filter=lang]");
      lang.value = f.lang;
      lang.disabled = !!f.lookup || f.worldwide;
      yearSelect.disabled = !!f.lookup;
      for (const tab of browse.querySelectorAll("[data-kind]")) {
        tab.disabled = !!f.lookup;
        tab.setAttribute("aria-pressed", String(!f.lookup && tab.dataset.kind === f.kind));
      }
    }
    for (const el of browse.querySelectorAll("select[data-filter]"))
      el.classList.toggle("filtered", !!el.value && el.value !== "popular");
    if (delay) timer = setTimeout(() => populate(f, seq, move), delay);
    else populate(f, seq, move);
  }
  function changePage(n) {
    if (n === state.page || !Number.isInteger(n) || n < 1 || n > 500) return;
    tvNavigation.visit(name, {}, true);
    state.page = n;
    load(0, true);
  }
  function sync() {
    updateExtra();
    for (const b of browse.querySelectorAll("[data-kind]"))
      b.setAttribute("aria-pressed", String(b.dataset.kind === state.kind));
    for (const el of browse.querySelectorAll("[data-filter]")) {
      const k = el.dataset.filter;
      if (k === "genre") el.innerHTML = genreOptions(state.kind, state.genre);
      el.value = state[k];
      state[k] = el.value;
    }
    state.page = 1;
    load();
  }
  $(".catalogPanel").addEventListener("market", (e) => {
    defaults.lang = preferredLanguage;
    state.worldwide = false;
    if (e.detail.langChanged) state.lang = preferredLanguage;
    sync();
  });
  $(".catalogPanel").onchange = (e) => {
    if (!e.target.matches("[data-filter]")) return;
    const value = e.target.value;
    if (input && e.target === yearSelect && !state.year) {
      const previous = read();
      if (previous.year) input.value = previous.q;
    }
    state[e.target.dataset.filter] = value;
    if (value) {
      const key = e.target.dataset.filter;
      const clear = (k) => {
        state[k] = "";
        const el = browse.querySelector('[data-filter="' + k + '"]');
        if (el) el.value = "";
      };
      if (key === "year") clear("decade");
      if (key === "decade") clear("year");
      if (key === "sort" && value === "upcoming") {
        clear("provider");
        clear("decade");
      }
      if (["provider", "decade"].includes(key) && state.sort === "upcoming") {
        state.sort = "popular";
        $("[data-filter=sort]").value = "popular";
      }
    }
    updateExtra();

    state.page = 1;
    load();
  };
  function reset() {
    Object.assign(state, defaults);
    if (input) input.value = "";
    sync();
  }
  $(".resetFilters").onclick = reset;
  if ($(".searchModes"))
    $(".searchModes").onclick = (e) => {
      const b = e.target.closest("button[data-kind]");
      if (!b) return;
      state.kind = b.dataset.kind;
      sync();
    };
  results.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.pg) changePage(Number(b.dataset.pg));
    if (b.hasAttribute("data-again")) load();
    if (b.hasAttribute("data-clear")) reset();
    if (input && b.hasAttribute("data-worldwide")) {
      tvNavigation.visit(name, {}, true);
      state.worldwide = !state.worldwide;
      state.page = 1;
      load(0, true);
    }
    if (input && b.hasAttribute("data-literal")) {
      input.value = '"' + input.value.trim() + '"';
      state.page = 1;
      load();
    }
  };
  if (input) {
    studio.suggestions(input,results,()=>{state.page=1;load()});
    if (tvView?.mode && $("#findBy")) $("#findBy").value = tvView.mode;
    input.oninput = () => {
      state.page = 1;
      load(300);
    };
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (television() && e.key === "ArrowDown" && !results.hasAttribute("aria-busy")) {
        e.preventDefault();
        results.querySelector(".card, [data-clear]")?.focus();
      } else if (e.key === "Enter" || (television() && e.key === "ArrowDown")) {
        e.preventDefault();
        state.page = 1;
        load(0, television());
      } else if (television() && e.key === "ArrowUp") {
        e.preventDefault();
        $("#search").focus();
      }
    };
    if (!tvView) input.focus();
  } else
    $("#lookup").onclick = () =>
      render("Search", false, { kind: state.kind, year: state.year });
  load();
}

// The directory is part of the saved catalog. Additional name matches and
// filmographies load on demand, independently of library and account data.
const actorList = {
  query: "",
  sort: "featured",
  page: 1,
  more: [],
  pages: 1,
  remote: 0,
  scroll: 0,
  focus: null,
};
const people = new Map();
const filmographies = new Map();
const normalizeName = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
function profilePicture(person) {
  const letters = person.name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join("");
  return `<span class="headshot" aria-hidden="true">${esc(letters)}${person.photo ? `<img loading="lazy" decoding="async" src="${esc(person.photo)}" alt="">` : ""}</span>`;
}
browse.addEventListener(
  "error",
  (e) => {
    if (e.target.matches?.(".headshot img")) e.target.remove();
  },
  true,
);
function actorRoute() {
  return location.hash.match(/^#actors(?:\/([1-9]\d{0,9}))?$/);
}
function visitActors(id, query = "") {
  if (id) {
    actorList.scroll = scrollY;
    actorList.focus = id;
    if (!tvNavigation.active()) history.pushState({ fromActors: true }, "", "#actors/" + id);
  } else {
    if (query !== actorList.query || page !== "Actors") {
      Object.assign(actorList, {
        query,
        page: 1,
        sort: "featured",
        more: [],
        pages: 1,
        remote: 0,
        scroll: 0,
        focus: null,
      });
    }
    if (!tvNavigation.active()) {
      if (!actorRoute()) history.pushState(null, "", "#actors");
      else history.replaceState(null, "", "#actors");
    }
  }
  render("Actors", false, {actor: id || 0});
}
function backToActors() {
  if (history.state?.fromActors) history.back();
  else {
    history.replaceState(null, "", "#actors");
    render("Actors");
  }
}
window.addEventListener("popstate", () => {
  if (tvNavigation.active()) return;
  const route = actorRoute();
  if (!route && page !== "Actors") return;
  frontDialog()?.close();
  render(route ? "Actors" : "Home", true);
});
async function actorScreen(credits) {
  const id = Number(actorRoute()?.[1] || 0),
    seq = version;
  browse.innerHTML = `<button class="return" data-return>${icon("left", 15)} Back to ${id ? "actors" : "browse"}</button>
    <div id="actorScreen"><p role="status">Loading ${id ? "credits" : "actors"}…</p></div>`;
  const root = $("#actorScreen");
  let directory = [];
  try {
    const data = await backupData();
    directory = data.actors || [];
    remember(data.all || []);
    for (const person of directory) people.set(person.id, person);
  } catch {}
  if (seq !== version || !root.isConnected) return;
  if (id) return showFilmography(root, id, credits);
  root.innerHTML = `<div class="actorTitle"><h2>Actors</h2>
    <div class="query">${icon("search", 20)}<input type="search" autocomplete="off" aria-label="Search actors" maxlength="100" placeholder="Search by actor name" value="${esc(actorList.query)}"></div></div>
    <div class="actorToolbar"><span role="status" class="actorCount"></span>
    <select aria-label="Sort actors"><option value="featured">Featured</option><option value="name">Name A–Z</option></select></div>
    <div class="actorResults"></div>`;
  const follows = favoritePeople();
  if (follows.length)
    root
      .querySelector(".actorTitle")
      .insertAdjacentHTML(
        "afterend",
        '<div class="favPeople">' +
          follows
            .map(
              (p) =>
                '<button data-fav-id="' +
                p.id +
                '">★ ' +
                esc(p.name) +
                "</button>",
            )
            .join("") +
          "</div>",
      );
  for (const button of root.querySelectorAll("[data-fav-id]"))
    button.onclick = () => visitActors(+button.dataset.favId);
  const input = root.querySelector("input"),
    sort = root.querySelector("select"),
    output = root.querySelector(".actorResults"),
    state = actorList;
  sort.value = state.sort;
  let pending = false,
    failed = false,
    token = 0;
  function draw(move = false) {
    const q = normalizeName(state.query);
    const local = directory.filter((p) => normalizeName(p.name).includes(q));
    const combined = unique([...local, ...state.more]).map(
      (person) => people.get(person.id) || person,
    );
    if (state.sort === "name")
      combined.sort((a, b) => a.name.localeCompare(b.name));
    else if (q)
      combined.sort(
        (a, b) =>
          Number(normalizeName(b.name) === q) -
          Number(normalizeName(a.name) === q),
      );
    const size = 30,
      total = combined.length,
      pages = Math.max(1, Math.ceil(total / size));
    state.page = Math.min(pages, state.page);
    const start = (state.page - 1) * size;
    const items = combined.slice(start, start + size);
    const info = total === 1 ? "1 actor" : total.toLocaleString() + " actors";
    root.querySelector(".actorCount").textContent = pending
      ? info + " · Searching…"
      : failed
        ? "Saved matches · " + info
        : info;
    const more = !!q && state.remote < state.pages;
    output.innerHTML = `<div class="portraitGrid">${items
      .map((person) => {
        const known =
          person.known ||
          titles.get(person.credits?.[0]?.[0])?.title ||
          "View credits";
        return `<button class="actorCard" data-person="${person.id}" aria-label="${esc(person.name)}">
       ${profilePicture(person)}<b>${esc(person.name)}</b><small>${esc(known)}</small></button>`;
      })
      .join("")}</div>
    ${!total && !pending ? `<div class="noMatches"><h2>${failed || !directory.length ? "Directory unavailable" : "No actors found"}</h2><p>${failed ? "Live search is unavailable. Try again shortly." : !directory.length ? "Search by name to check live credits." : "Try a different spelling or a shorter name."}</p>${q ? '<button class="secondary" data-clear-actor>Clear search</button>' : ""}</div>` : ""}
    ${pageLinks(state.page, pages)}
    ${more && !pending && state.page === pages ? `<button class="secondary morePeople" data-more-people>${failed ? "Retry search" : "Find more actors"}</button>` : ""}`;
    if (move) {
      root.scrollIntoView({ block: "start", behavior: "instant" });
      output.querySelector("button")?.focus({ preventScroll: true });
    }
  }
  async function fetchPeople(rev) {
    const q = state.query.trim();
    if (!q) return;
    const next = state.remote + 1;
    const result = await api(
      "actors?" + new URLSearchParams({ q, page: next }),
    );
    if (!root.isConnected || rev !== token) return;
    failed = !result?.items;
    pending = false;
    if (!failed) {
      state.remote = next;
      state.pages = result.pages;
      for (const person of result.items)
        if (!people.has(person.id)) people.set(person.id, person);
      state.more = unique([...state.more, ...result.items]);
    }
    draw();
  }
  function update(delay) {
    clearTimeout(timer);
    const rev = ++token;
    Object.assign(state, {
      query: input.value,
      page: 1,
      more: [],
      pages: 1,
      remote: 0,
      focus: null,
      scroll: 0,
    });
    failed = false;
    pending = !!state.query.trim();
    draw();
    if (pending) timer = setTimeout(() => fetchPeople(rev), delay);
  }
  input.oninput = () => update(300);
  input.onkeydown = (e) => {
    if (e.key === "Enter") update(0);
  };
  sort.onchange = () => {
    state.sort = sort.value;
    state.page = 1;
    draw();
  };
  output.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.person) visitActors(Number(b.dataset.person));
    else if (b.dataset.pg) {
      state.page = Number(b.dataset.pg);
      draw(true);
    } else if (b.hasAttribute("data-clear-actor")) {
      input.value = "";
      update(0);
      input.focus();
    } else if (b.hasAttribute("data-more-people") && !pending) {
      pending = true;
      draw();
      fetchPeople(++token);
    }
  };
  pending = !!state.query.trim() && !state.remote;
  draw();
  if (pending) fetchPeople(++token);
  if (state.focus) {
    const target = root.querySelector('[data-person="' + state.focus + '"]');
    window.scrollTo(0, state.scroll);
    target?.focus({ preventScroll: true });
    state.focus = null;
  }
}
async function showFilmography(root, id, credits) {
  const savedActor = people.get(id);
  let result = filmographies.get(id);
  if (!result) {
    result = await api("actor/" + id);
    if (result?.profile && Array.isArray(result.items)) {
      if (filmographies.size >= 6)
        filmographies.delete(filmographies.keys().next().value);
      filmographies.set(id, result);
    }
  }
  if (!root.isConnected) return;
  const profile = result?.profile || savedActor;
  const offline = !result?.profile;
  if (!profile) {
    root.innerHTML =
      '<div class="noMatches" role="status"><h2>Credits unavailable</h2><button class="secondary" data-retry>Try again</button></div>';
    root.querySelector("[data-retry]").onclick = actorScreen;
    return;
  }
  const entries = offline
    ? (profile.credits || []).flatMap(([id, character]) => {
        const item = titles.get(id);
        return item ? [{ ...item, character }] : [];
      })
    : result.items;

  const art = entries.find((t) => t.back)?.back;
  const shows = entries.filter(series).length,
    movies = entries.length - shows;
  root.innerHTML = `<div class="actorHero">
    ${art ? `<img class="creditArt" alt="" src="${esc(art)}">` : ""}
    ${profilePicture(profile)}
    <div><h2>${esc(profile.name)}</h2><p>${movies} ${movies === 1 ? "movie" : "movies"} · ${shows} ${shows === 1 ? "TV show" : "TV shows"}</p><button class="followActor" id="followActor"></button></div>
  </div>
  ${offline ? '<div class="actorToolbar"><span role="status">Showing saved credits only</span><button class="secondary" data-retry>Retry live</button></div>' : ""}
  <div class="searchModes" role="group" aria-label="Acting credits">${Object.entries(
    mediaOptions,
  )
    .map(
      ([kind, label]) =>
        `<button data-credit-kind="${kind}" aria-pressed="${kind === "all"}">${label}</button>`,
    )
    .join("")}</div>
  <div class="creditFilters">
    <div class="query">${icon("search", 18)}<input type="search" aria-label="Search credits" placeholder="Search title or character"></div>
    <select aria-label="Credit year"><option value="">All years</option>${[
      ...new Set(entries.map((t) => t.year).filter((y) => /^\d{4}$/.test(y))),
    ]
      .sort()
      .reverse()
      .map((y) => `<option>${y}</option>`)
      .join("")}</select>
    <select aria-label="Sort credits"><option value="known">Known for</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="rating">Top rated</option></select>
  </div><div class="filmography"></div>`;
  bindFavorite(profile);
  const output = root.querySelector(".filmography"),
    input = root.querySelector("input"),
    [year, sort] = root.querySelectorAll("select");
  let kind = credits?.kind || "all";
  if (credits) {
    input.value = credits.query;
    year.value = credits.year;
    sort.value = credits.sort;
    for (const b of root.querySelectorAll("[data-credit-kind]"))
      b.setAttribute("aria-pressed", String(b.dataset.creditKind === kind));
  }
  function draw(current = 1) {
    if (tvNavigation.active()) root.tvCredits = () => ({
      kind, query:input.value, year:year.value, sort:sort.value, current
    });
    const q = normalizeName(input.value);
    const filtered = entries.filter(
      (t) =>
        (kind === "all" || series(t) === (kind === "tv")) &&
        (!year.value || String(t.year) === year.value) &&
        (!q || normalizeName(t.title + " " + (t.character || "")).includes(q)),
    );
    if (sort.value === "rating")
      filtered.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    if (["newest", "oldest"].includes(sort.value))
      filtered.sort(
        (a, b) =>
          !a.year - !b.year ||
          (Number(a.year) - Number(b.year)) *
            (sort.value === "oldest" ? 1 : -1),
      );
    const count = filtered.length;
    // Only register the current page for details and playback. Keep roles
    // separate so they never appear on another actor's cards or in My List.
    const visible = filtered.slice((current - 1) * 24, current * 24);
    const items = remember(visible.map(({ character, ...title }) => title)).map(
      (item, i) => ({ ...item, castAs: visible[i].character }),
    );
    output.innerHTML = `<div class="creditCount" role="status">${count} ${count === 1 ? "credit" : "credits"}</div>
    ${count ? `<div class="grid">${cards(items)}</div>` : "<p>No matching acting credits.</p>"}
    ${pageLinks(current, Math.ceil(count / 24))}`;
  }
  root.querySelector("[data-retry]")?.addEventListener("click", () => actorScreen());
  root.querySelector(".searchModes").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    kind = b.dataset.creditKind;
    for (const other of root.querySelectorAll("[data-credit-kind]"))
      other.setAttribute("aria-pressed", String(other === b));
    draw();
  };
  input.oninput = year.onchange = sort.onchange = () => draw();
  output.onclick = (e) => {
    const b = e.target.closest("[data-pg]");
    if (!b) return;
    tvNavigation.visit("Actors", {actor:id}, true);
    draw(Number(b.dataset.pg));
    output.scrollIntoView({ block: "start", behavior: "instant" });
    output.querySelector(".card")?.focus({ preventScroll: true });
  };
  draw(credits?.current || 1);
}

// Only the active feature requests a transparent title treatment.
const treatments = new Map();
function decorateFeature(t) {
  const heading = hero.querySelector("h1:not(.dune)");
  if (!heading || navigator.connection?.saveData) return;
  if (!treatments.has(t.id)) {
    if (treatments.size >= 15)
      treatments.delete(treatments.keys().next().value);
    treatments.set(t.id, api("art/" + path(t)));
  }
  treatments.get(t.id).then((data) => {
    if (!heading.isConnected || !data?.logo) return;
    const img = new Image();
    img.decoding = "async";
    img.alt = t.title;
    img.onload = () => {
      if (heading.isConnected) {
        heading.className = "titleTreatment";
        heading.replaceChildren(img);
      }
    };
    img.src = data.logo;
  });
}
function favoritePeople() {
  try {
    return JSON.parse(readPref("favoritePeople") || "[]")
      .filter((x) => Number.isSafeInteger(x.id) && typeof x.name === "string")
      .slice(0, 24);
  } catch {
    return [];
  }
}
function bindFavorite(person) {
  const button = $("#followActor");
  const draw = () => {
    const active = favoritePeople().some((x) => x.id === person.id);
    button.setAttribute("aria-pressed", String(active));
    button.textContent = active ? "✓ Favourite actor" : "+ Favourite actor";
  };
  button.onclick = () => {
    const list = favoritePeople(),
      on = list.some((x) => x.id === person.id);
    const next = on
      ? list.filter((x) => x.id !== person.id)
      : [{ id: person.id, name: person.name }, ...list].slice(0, 24);
    localWrite("favoritePeople", JSON.stringify(next));
    if (user) sendChanges({ favoritePeople: next });
    draw();
  };
  draw();
}
let featuredPerson = 0;
function taste() {
  const history = watched(),
    seen = new Set(history.map((t) => t.id)),
    scores = new Map();
  [...history.slice(0, 35), ...saved.slice(0, 12)].forEach((t, i) => {
    for (const g of t.genres)
      scores.set(
        g,
        (scores.get(g) || 0) +
          (1 + Math.min((t.seconds || 0) / 1800, 1)) / (1 + i / 10),
      );
  });
  const genres = [...scores].sort((a, b) => b[1] - a[1]).map(([g]) => g);
  const favorites = viewer.kids ? [] : favoritePeople();
  const actor = favorites.find((p) => p.id === featuredPerson) || favorites[0];
  const score = (t) => t.genres.reduce((n, g) => n + (scores.get(g) || 0), 0);
  const picks = regionalTitles()
    .filter((t) => !seen.has(t.id) && score(t) > 0)
    .sort((a, b) => score(b) - score(a) || b.rating - a.rating);
  return { seen, picks, actor, genres };
}
function specialRail(label, key, content) {
  return `<section class="personal" data-personal="${key}"><div class="heading"><h2>${esc(label)}</h2><div class="rowTools"><button data-step="-1" aria-label="Previous ${esc(label)}">${icon("left", 16)}</button><button data-step="1" aria-label="Next ${esc(label)}">${icon("right", 16)}</button></div></div><div data-row="${key}" class="rail ${key === "resume" ? "landscape" : ""}">${content}</div></section>`;
}
function personalizedRows() {
  const { picks, actor, genres } = taste();
  const ongoing = unique([...openings(), ...recentTitles().slice(0, 40)])
    .map((t) => ({ t, v: progress(t) }))
    .filter(({ t, v }) => !v?.done && !v?.local && (v || t.seconds > 0))
    .sort((a, b) => (b.v?.at || b.t.seenAt || 0) - (a.v?.at || a.t.seenAt || 0))
    .slice(0, 12)
    .map((item) => item.t);
  remember(ongoing);
  let html = ongoing.length
    ? specialRail(
        "Continue watching",
        "resume",
        ongoing.map(resumeCard).join(""),
      )
    : "";
  html += studio.rails(ongoing);
  if (picks.length || genres.length) {
    const title = genres[0]
      ? "More " + genres[0].toLowerCase() + " for you"
      : "Picked for you";
    html += specialRail(title, "taste", cards(picks.slice(0, 12)));
  }
  if (actor && charts && !charts.offline) {
    const people = favoritePeople();
    const row = specialRail(
      "Starring " + actor.name,
      "favorites",
      "<span class='shelfMessage'>Finding films…</span>",
    );
    const options = people
      .map(
        (p) =>
          "<option value='" +
          p.id +
          "' " +
          (p.id === actor.id ? "selected" : "") +
          ">" +
          esc(p.name) +
          "</option>",
      )
      .join("");
    html +=
      people.length === 1
        ? row
        : row.replace(
            "<h2>Starring " + esc(actor.name) + "</h2>",
            () =>
              '<h2>Starring <select id="favoriteChoice" aria-label="Favourite actor">' +
              options +
              "</select></h2>",
          );
  }
  return html;
}
async function fillPersonal() {
  if (!charts || charts.offline) return;
  const { seen, actor, genres, picks } = taste();
  const rail = $('[data-row="taste"]'),
    stars = $('[data-row="favorites"]');
  async function fill(node, filter, initial = []) {
    const data = await catalogPage(filter);
    if (!node.isConnected) return;
    const items = unique([
      ...initial,
      ...(data.offline ? [] : remember(data.items)),
    ])
      .filter((t) => t.poster && !seen.has(t.id))
      .slice(0, 12);
    if (!items.length) {
      if (node === stars && $("#favoriteChoice"))
        node.innerHTML =
          '<span class="shelfMessage">No new films here. Try another actor.</span>';
      else node.closest("section").remove();
    } else if (!node.contains(document.activeElement))
      node.innerHTML = cards(items);
  }
  const genre = genres
    .map(
      (g) =>
        genreIds[g] ||
        {
          "Action & Adventure": 28,
          "Sci-Fi & Fantasy": 878,
          "Science Fiction": 878,
        }[g],
    )
    .find(Boolean);
  if (rail && picks.length < 12 && genre)
    fill(rail, { kind: "all", genre: String(genre) }, picks);
  if (stars && actor) fill(stars, { kind: "movie", cast: String(actor.id) });
  const chooser = $("#favoriteChoice");
  if (chooser)
    chooser.onchange = () => {
      featuredPerson = Number(chooser.value);
      homeRows();
      $("#favoriteChoice")?.focus({ preventScroll: true });
    };
}
// One still preview for the whole page. Avoid video downloads on hover.
let quickPanel, quickDelay;
function dismissQuick() {
  clearTimeout(quickDelay);
  quickPanel?.remove();
  quickPanel = null;
}
function quickLook(card, explicit = false) {
  dismissQuick();
  if (modal.open || !card.isConnected) return;
  const t = titles.get(card.dataset.detail);
  if (!t || !allowed(t)) return;
  const panel = (quickPanel = document.createElement("aside"));
  panel.className = "quickPanel";
  panel.dataset.top = String(scrollY);
  panel.setAttribute("aria-label", t.title + " preview");
  panel.innerHTML = `<button class="quickClose" aria-label="Close preview">${icon("close", 16)}</button>
 ${t.back ? `<img src="${esc(t.back)}" alt="">` : ""}
 <div><b>${esc(t.title)}</b>${meta(t)}<p>${esc(t.summary || "")}</p>
 <div class="quickButtons"><button class="primary" data-quickplay="${t.id}">${icon("play", 15)} ${progress(t) && !progress(t).done ? "Resume" : "Play"}</button>
 <button class="secondary" data-save="${t.id}">${listLabel(t)}</button>
 <button data-detail="${t.id}" aria-label="More details">${icon("down", 18)}</button></div></div>`;
  document.body.append(panel);
  const r = card.getBoundingClientRect();
  panel.style.left =
    Math.max(
      10,
      Math.min(
        innerWidth - panel.offsetWidth - 10,
        r.left + r.width / 2 - panel.offsetWidth / 2,
      ),
    ) + "px";
  panel.style.top =
    Math.max(
      10,
      Math.min(
        innerHeight - panel.offsetHeight - 10,
        r.top + r.height / 2 - panel.offsetHeight / 2,
      ),
    ) + "px";
  panel.querySelector(".quickClose").onclick = () => {
    dismissQuick();
    card.focus({ preventScroll: true });
  };
  if (explicit) {
    panel.dataset.explicit = "yes";
    panel.querySelector(".primary").focus({ preventScroll: true });
  } else panel.onpointerleave = dismissQuick;
}
browse.addEventListener("pointerover", (e) => {
  const card = e.target.closest(".card[data-detail]");
  if (
    quickPanel?.dataset.explicit ||
    !card ||
    e.pointerType !== "mouse" ||
    card.contains(e.relatedTarget) ||
    document.documentElement.classList.contains("lite") ||
    card.closest(".personal[data-personal=resume]")
  )
    return;
  clearTimeout(quickDelay);
  quickDelay = setTimeout(() => {
    if (card.matches(":hover")) quickLook(card);
  }, 620);
});
document.addEventListener(
  "pointerdown",
  (e) => {
    if (quickPanel && !quickPanel.contains(e.target)) dismissQuick();
  },
  true,
);
document.addEventListener(
  "click",
  (e) => {
    const trigger = e.target.closest("[data-peek]");
    if (trigger) {
      e.stopPropagation();
      quickLook(trigger.closest(".card"), true);
    }
  },
  true,
);
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && quickPanel) {
      e.stopImmediatePropagation();
      quickPanel.querySelector(".quickClose").click();
    }
    if (
      !modal.open &&
      e.key.toLowerCase() === "i" &&
      e.target.matches(".card[data-detail]")
    )
      quickLook(e.target, true);
  },
  true,
);
window.addEventListener(
  "scroll",
  () => {
    if (!quickPanel || quickPanel.dataset.top !== String(scrollY))
      dismissQuick();
  },
  { passive: true },
);
window.addEventListener("resize", dismissQuick);

function openings() {
  try {
    return JSON.parse(readPref("lastOpened") || "[]")
      .map(safeTitle)
      .filter((t) => t && allowed(t));
  } catch {
    return [];
  }
}
function rememberOpening(t) {
  const opened = [
    safeTitle(t),
    ...openings().filter((item) => item.id !== t.id),
  ].slice(0, 12);
  localWrite("lastOpened", JSON.stringify(opened));
}
function progress(t) {
  try {
    const v = JSON.parse(readPref("resume:" + t.id) || "null");
    return v &&
      Number.isFinite(v.at) &&
      (!v.episode || /^\d{1,5}:\d{1,5}$/.test(v.episode))
      ? v
      : null;
  } catch {
    return null;
  }
}
function checkpoint(
  t,
  position,
  duration,
  episode = "",
  done = false,
  local = false,
) {
  if (window.weeProtected) return;
  const valid =
    Number.isFinite(position) &&
    Number.isFinite(duration) &&
    duration > 0 &&
    position >= 0 &&
    position <= duration;
  const old = progress(t);
  if (!valid && !done && old && !old.done && old.episode === episode) return;
  const value = {
    position: valid ? Math.round(position) : 0,
    duration: valid ? Math.round(duration) : 0,
    episode,
    done,
    local,
    at: Date.now(),
  };
  saveResume(t, value);
  return value.at;
}
function saveResume(t, value) {
  localWrite("resume:" + t.id, JSON.stringify(value));
  if (user && !value.local) sendChanges({ ["resume:" + t.id]: value });
  refreshAfterPlay = true;
}
function resumeCard(t) {
  const v = progress(t),
    episode = v?.episode || t.episode;
  const percent = v?.duration
    ? Math.min(100, Math.round((100 * v.position) / v.duration))
    : 0;
  const info = v?.duration
    ? Math.ceil((v.duration - v.position) / 60) + " min left"
    : "Open player";
  return `<button class="card resumeCard" data-quickplay="${t.id}"><div class="poster">${t.back || t.poster ? `<img loading="lazy" src="${esc(t.back || t.poster)}" alt="">` : ""}<i>${icon("play", 21)}</i>${v?.duration ? `<progress aria-label="Playback progress" value="${percent}" max="100"></progress>` : ""}</div><span>${esc(t.title)}</span><small>${episode ? "S" + esc(episode.replace(":", " E")) + " · " : ""}${info}</small></button>`;
}
function quickPlay(t) {
  if (!t || !allowed(t)) return;
  const v = progress(t);
  if (playable(t)) playTitle(t);
  else if (t.full) trailer(t);
  else if (series(t))
    playSelected(t, v?.episode || selectedEpisode(t) || "1:1");
  else startEmbed(t);
}

// Playback preferences are stored as one validated value per profile.
const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function cleanPlayback(value) {
  const p = value || {};
  return {
    rate: rates.includes(p.rate) ? p.rate : 1,
    language:
      p.language === "off" || validLanguage(p.language) ? p.language : "",
    size: ["small", "medium", "large"].includes(p.size) ? p.size : "medium",
    style: ["standard", "contrast", "yellow"].includes(p.style)
      ? p.style
      : "standard",
    binge: p.binge !== false,
    fallback: p.fallback !== false,
    server:
      typeof p.server === "string" &&
      playbackServers.some((_, i) => String(i) === p.server)
        ? p.server
        : "",
    idle: [0, 30, 60, 90, 120].includes(p.idle) ? p.idle : 90,
  };
}
function playbackPrefs() {
  try {
    return cleanPlayback(JSON.parse(readPref("playback") || "{}"));
  } catch {
    return cleanPlayback();
  }
}
function savePlayback(options) {
  const value = cleanPlayback(options);
  localWrite("playback", JSON.stringify(value));
  if (user && !window.weeProtected) sendChanges({ playback: value });
  return value;
}
function nativePlayback() {
  return (
    window.weeClient?.framePolicy === 2 &&
    window.weeClient.filtered === true &&
    ["android", "tv", "windows"].includes(window.weeClient.platform) &&
    location.origin === "https://hob32.github.io" &&
    location.pathname.startsWith("/MOV732/")
  );
}
function playerPreferences(container, embedded = true, onChange) {
  const prefs = playbackPrefs();
  const field = (label, key, items) =>
    `<label>${label}<select data-pref="${key}">${choices(items, String(prefs[key]))}</select></label>`;
  const toggle = (label, key) =>
    `<label class="toggle"><input type="checkbox" data-pref="${key}" ${prefs[key] ? "checked" : ""}>${label}</label>`;
  const options = document.createElement("details");
  options.className = "playbackSettings";
  const serverOptions = availableServers();
  options.innerHTML = `<summary><span>${icon("adjust",18)}Playback settings</span>${icon("down", 16)}</summary>
 <div class="prefGrid">
 ${field("Playback speed", "rate", {})}
 ${field("Still watching check", "idle", { 0: "Off", 30: "30 minutes", 60: "1 hour", 90: "90 minutes", 120: "2 hours" })}
 ${field("Subtitles", "language", { "": "Player default", off: "Off", ...languages })}
 ${field("Text size", "size", { small: "Small", medium: "Medium", large: "Large" })}
 ${field("Subtitle style", "style", { standard: "White · shadow", contrast: "White on black", yellow: "Yellow on black" })}
 ${embedded ? `<label>Preferred server<select data-pref="server"><option value="">Automatic</option>${serverOptions.map(([i, name]) => `<option value="${i}" ${prefs.server === String(i) ? "selected" : ""}>${name}</option>`).join("")}</select></label>` : ""}
 </div>
 <div class="prefToggles">${toggle("Binge mode · Play next episode", "binge")}${embedded ? toggle("Switch servers on failure", "fallback") : ""}</div>
 <small class="prefHint">${embedded ? "Speed, subtitles, skipping and picture-in-picture depend on player support." : "Choose an available caption track or load a WebVTT file."} Skip timings by IntroDB.</small>`;
  const speed = options.querySelector('[data-pref="rate"]');
  if (embedded && tvShield()) {
    options.querySelector('[data-pref="server"]').closest("label").remove();
    options.querySelector('[data-pref="fallback"]').nextSibling.textContent =
      "Try a protected backup on failure";
  }
  if (embedded && !onChange && canFilterTV()) {
    const choice = document.createElement("label");
    choice.className = "toggle";
    choice.innerHTML = '<input type="checkbox" id="tvShield">' + shieldName() + ' · Filter player ads on this device';
    const input = choice.querySelector("input");
    input.checked = tvShield();
    const hint = document.createElement("small");
    hint.className = "prefHint";
    hint.textContent = "Shows only the video and playback controls. Starts on Server 1. Turning this off allows third-party player pages, which may show ads.";
    options.querySelector(".prefToggles").append(choice);
    options.append(hint);
    input.onchange = () => {
      setTVShield(input.checked);
      container.querySelector(".appSettings").textContent = "App settings · " + shieldLabel();
      const next = playerPreferences(container);
      next.open = true;
      options.replaceWith(next);
      next.querySelector("#tvShield").focus({ preventScroll: true });
    };
  }
  speed.innerHTML = rates
    .map(
      (n) =>
        `<option value="${n}" ${prefs.rate === n ? "selected" : ""}>${n === 1 ? "Normal" : n + "×"}</option>`,
    )
    .join("");
  options.onchange = (e) => {
    const key = e.target.dataset.pref;
    if (!key) return;
    const val =
      e.target.type === "checkbox"
        ? e.target.checked
        : ["rate", "idle"].includes(key)
          ? Number(e.target.value)
          : e.target.value;
    const updated = savePlayback({ ...playbackPrefs(), [key]: val });
    onChange?.(key, updated);
  };
  container.append(options);
  return options;
}
const trackDefaults = new WeakMap();
function captionPrefs(video, prefs) {
  if ("preservesPitch" in video) video.preservesPitch = true;
  if (video.defaultPlaybackRate !== prefs.rate) video.defaultPlaybackRate = prefs.rate;
  if (video.playbackRate !== prefs.rate) video.playbackRate = prefs.rate;
  const tracks = Array.from(video.textTracks || []).filter((x) =>
    ["captions", "subtitles"].includes(x.kind),
  );
  const match = tracks.find(
    (x) => x.language?.toLowerCase().split("-")[0] === prefs.language,
  );
  for (const track of tracks) {
    if (!prefs.language) {
      if (trackDefaults.has(track)) {
        track.mode = trackDefaults.get(track);
        trackDefaults.delete(track);
      }
    } else if (match || prefs.language === "off") {
      if (!trackDefaults.has(track)) trackDefaults.set(track, track.mode);
      track.mode = match === track ? "showing" : "disabled";
    }
  }
  video.dataset.cueSize = prefs.size;
  video.dataset.cueStyle = prefs.style;
}
function pipAllowed(video) {
  return !!(
    (document.pictureInPictureEnabled &&
      video.requestPictureInPicture &&
      !video.disablePictureInPicture) ||
    video.webkitSupportsPresentationMode?.("picture-in-picture")
  );
}
async function togglePip(video) {
  if (document.pictureInPictureElement === video)
    return document.exitPictureInPicture();
  if (video.requestPictureInPicture && document.pictureInPictureEnabled)
    return video.requestPictureInPicture();
  if (video.webkitSetPresentationMode)
    return video.webkitSetPresentationMode(
      video.webkitPresentationMode === "picture-in-picture"
        ? "inline"
        : "picture-in-picture",
    );
  throw Error("Picture-in-picture unavailable");
}
const segmentRequests = new Map();
function markerData(t, code) {
  if (!series(t) || !/^[1-9]\d{0,4}:[1-9]\d{0,4}$/.test(code))
    return Promise.resolve([]);
  const key = "segments/" + t.id.slice(1) + "/" + code.replace(":", "/");
  if (!segmentRequests.has(key)) {
    if (segmentRequests.size >= 24)
      segmentRequests.delete(segmentRequests.keys().next().value);
    segmentRequests.set(
      key,
      api(key).then((rows) => (Array.isArray(rows) ? rows : [])),
    );
  }
  return segmentRequests.get(key);
}
function mountPlayback(t, video, actions) {
  const cinema = $(".cinema"),
    screen = $("#screen");
  screen.dataset.titleId=t.id;
  const mixer = mediaBar(screen, {
    qualitySources: actions.qualitySources,
    switchQuality: actions.switchQuality,
  });
  if (video) mixer.bindVideo(video);
  cinema.querySelector(".playbackSettings")?.remove();
  cinema.querySelector(".playTools")?.remove();
  const controls = document.createElement("div");
  controls.className = "playTools";
  controls.innerHTML =
    '<button class="pip" title="Picture-in-picture" aria-label="Picture-in-picture" hidden>'+icon("mini",18)+'<span>Mini player</span></button><button class="episodePreview" hidden>Up next</button><span role="status"></span>';
  const status = controls.querySelector("[role=status]"),
    pip = controls.querySelector(".pip"),
    preview = controls.querySelector(".episodePreview");
  const footer = cinema.querySelector(".playerFooter");
  if (footer) {
    footer.querySelector(".transport").before(controls);
    footer.after(status);
    const episodes = cinema.querySelector(".episodeControls");
    if (episodes) {
      preview.innerHTML = icon("preview", 19);
      preview.title = "Preview next episode";
      preview.setAttribute("aria-label", preview.title);
      episodes.querySelector("#next").before(preview);
    }
  } else cinema.querySelector(".transport").before(controls);
  let opts = playbackPrefs(),
    markers = [],
    episode = "",
    skip,
    peer = null,
    currentTime = 0,
    duration = 0,
    overlay = null,
    trackUrl,
    live = true;
  const cleanup = new AbortController(),
    signal = cleanup.signal;
  function post(command, fields = {}) {
    peer?.source.postMessage(
      { type: "wee:control", command, ...fields },
      peer.origin,
    );
  }
  function apply() {
    if (video) captionPrefs(video, opts);
    else
      post("preferences", {
        rate: opts.rate,
        language: opts.language,
        size: opts.size,
        style: opts.style,
      });
  }
  const panel = playerPreferences(cinema.querySelector(".playerDeck") || cinema, !video, (key, next) => {
    opts = next;
    apply();
    if (key === "idle") reset();
    if (key === "binge" && !opts.binge) cancelCountdown();
    if (key === "server") actions.prefer?.(next.server);
    if (!video && !peer && ["rate", "language", "size", "style"].includes(key))
      status.textContent = "Saved for compatible players.";
  });
  if (footer) {
    const summary = panel.querySelector("summary");
    summary.title = "Playback settings";
    summary.setAttribute("aria-label", summary.title);
    summary.innerHTML = icon("adjust", 21);
    if (video || tvShield()) {
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "restorePlayback";
      restore.innerHTML = icon("retry", 16) + "Restore playback <small>1× · Auto quality · Fit</small>";
      panel.querySelector(".prefHint").before(restore);
      restore.onclick = () => {
        const rate = panel.querySelector('[data-pref="rate"]');
        rate.value = "1";
        rate.dispatchEvent(new Event("change", { bubbles:true }));
        mixer.restore();
        panel.open = false;
        summary.focus({preventScroll:true});
      };
    }
  }
  if (video) {
    const label = document.createElement("label");
    label.className = "addCues";
    label.innerHTML =
      'Load subtitles <input type="file" accept=".vtt,text/vtt">';
    panel.append(label);
    label.querySelector("input").onchange = (e) => {
      const file = e.target.files[0];
      if (!file || !live) return;
      if (!/\.vtt$/i.test(file.name) || file.size > 5e6) {
        status.textContent = "Choose a WebVTT file under 5 MB.";
        return;
      }
      if (trackUrl) URL.revokeObjectURL(trackUrl);
      video.querySelector("track[data-local]")?.remove();
      const track = document.createElement("track");
      track.dataset.local = "";
      track.label = "Local subtitles";
      track.kind = "subtitles";
      track.srclang = (validLanguage(opts.language) && opts.language) || "en";
      trackUrl = URL.createObjectURL(new Blob([file], { type: "text/vtt" }));
      track.src = trackUrl;
      track.onerror = () =>
        (status.textContent = "Could not read these subtitles.");
      track.onload = () => {
        track.track.mode = "showing";
        status.textContent = "Subtitles loaded.";
      };
      video.append(track);
      track.track.mode = "showing";
    };
    video.addEventListener(
      "loadedmetadata",
      () => {
        pip.hidden = !pipAllowed(video);
        apply();
      },
      { signal },
    );
    video.textTracks?.addEventListener("addtrack", apply, { signal });
    pip.hidden = !pipAllowed(video);
    apply();
  }
  pip.onclick = async () => {
    status.textContent = "";
    if (video) {
      try {
        await togglePip(video);
      } catch {
        status.textContent = "Use the device’s picture-in-picture control.";
      }
    } else {
      screen.scrollIntoView({ block: "nearest", behavior: "instant" });
      post("pip");
    }
  };
  preview.onclick = () => countdown($("#next"), actions.upcoming?.(), false);
  function updatePreview() {
    preview.hidden =
      actions.manual?.() ||
      !$("#next") ||
      $("#next").disabled ||
      !actions.upcoming;
  }
  function sync(position, length) {
    if (!Number.isFinite(position) || !Number.isFinite(length) || length <= 0)
      return;
    currentTime = position;
    duration = length;
    const part = markers.find(
      (m) => m.start <= position && m.end > position && m.end < length,
    );
    if (!part || (!video && !peer && !actions.canSeek?.())) {
      skip?.remove();
      skip = null;
      return;
    }
    if (skip?.dataset.part === part.kind) return;
    skip?.remove();
    skip = document.createElement("button");
    skip.className = "skipPart";
    skip.dataset.part = part.kind;
    skip.textContent = part.kind === "intro" ? "Skip intro" : "Skip recap";
    skip.onclick = () => {
      if (video) video.currentTime = part.end;
      else if (peer) post("seek", { position: part.end });
      else actions.seek(part.end, duration);
      skip?.remove();
      skip = null;
    };
    screen.append(skip);
  }
  function attach(e) {
    if (e.data.controls !== true) return;
    mixer.bindPeer(e);
    screen.playbackUI.attach(e);
    if (!peer || peer.source !== e.source || peer.origin !== e.origin) {
      peer = { source: e.source, origin: e.origin };
      apply();
      status.textContent = "";
    }
    pip.hidden = !e.data.pip;
    screen.castPicker = ["AirPlay", "Cast video"].includes(e.data.picker)
      ? { label: e.data.picker, open: () => post("cast") }
      : null;
    if (e.data.castError)
      status.textContent =
        "No compatible device found. Try mirroring this screen.";
    if (e.data.playError) status.textContent = "Press play in the video.";
    if (e.data.pipBlocked)
      status.textContent = "Picture-in-picture is unavailable on this device.";
    if (e.data.pipError)
      status.textContent = "Select Picture-in-picture inside the video.";
    if (e.data.interaction) reset();
  }
  function start(code) {
    screen.dataset.episode=code||"";
    overlay?.remove();
    overlay = null;
    peer = null;
    if (!video) mixer.reset();
    screen.playbackUI.reset(video);
    markers = [];
    screen.castPicker = null;
    currentTime = duration = 0;
    skip?.remove();
    skip = null;
    if (!video) {
      pip.hidden = true;
      status.textContent = "";
    }
    episode = code;
    updatePreview();
    if (code)
      markerData(t, code).then((data) => {
        if (live && episode === code) {
          markers = data;
          sync(currentTime, duration);
        }
      });
  }
  const timer = setInterval(checkIdle, 15000);
  function reset() {
    cinema.lastInput = Date.now();
  }
  if (!cinema.lastInput) reset();
  for (const type of ["keydown", "pointerdown", "touchstart"])
    cinema.addEventListener(type, reset, { signal, passive: true });
  if (video)
    video.addEventListener(
      "timeupdate",
      () => sync(video.currentTime, video.duration),
      { signal },
    );
  function checkIdle() {
    if (
      !live ||
      !opts.idle ||
      overlay ||
      !cinema.isConnected ||
      !modal.open ||
      $("#upNext")?.tick ||
      actions.finished?.() ||
      Date.now() - cinema.lastInput < opts.idle * 60000
    )
      return;
    if (
      (video && (video.paused || video.ended)) ||
      (!video && !screen.querySelector("iframe"))
    )
      return;
    cancelCountdown();
    screen.playbackUI.restorePlayer();
    if (video) video.pause();
    else if (peer) post("pause");
    else actions.stop?.();
    overlay = document.createElement("div");
    overlay.className = "idleCheck";
    overlay.innerHTML =
      '<h3>Are you still watching?</h3><div><button class="primary">Continue watching</button><button class="secondary">Close player</button></div>';
    screen.append(overlay);
    overlay.querySelector(".secondary").onclick = () => modal.close();
    const resume = overlay.querySelector(".primary");
    resume.onclick = () => {
      reset();
      overlay.remove();
      overlay = null;
      if (video)
        video
          .play()
          .catch(() => (status.textContent = "Press play in the video."));
      else if (peer) post("play");
      else actions.restart?.();
    };
    resume.focus({ preventScroll: true });
    overlay.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  function dispose() {
    live = false;
    mixer.dispose();
    clearInterval(timer);
    cleanup.abort();
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    overlay?.remove();
    skip?.remove();
    screen.playbackUI.release();
    panel.remove();
    controls.remove();
    preview.remove();
    status.remove();
  }
  return { start, attach, sync, updatePreview, dispose, checkIdle, reset };
}

function cancelCountdown() {
  const el = $("#upNext");
  if (el) {
    clearInterval(el.tick);
    el.remove();
  }
}
function countdown(next, episode, automatic = playbackPrefs().binge) {
  if (!next || next.disabled || !next.isConnected || $("#upNext")) return;
  $("#screen").playbackUI.restorePlayer();
  const box = document.createElement("div");
  box.id = "upNext";
  box.innerHTML =
    '<img hidden alt=""><div><span role="status"></span><strong>Next episode</strong><p></p></div><section class="previewActions"><button class="secondary">Cancel</button><button class="primary">Play now</button></section>';
  $("#screen").append(box);
  Promise.resolve(episode).then((item) => {
    if (!item || !box.isConnected) return;
    const image = box.querySelector("img");
    if (item.art) {
      image.onerror = () => (image.hidden = true);
      image.src = item.art;
      image.hidden = false;
    }
    box.querySelector("strong").textContent =
      `S${item.season} E${item.number}` + (item.name ? " · " + item.name : "");
    box.querySelector("p").textContent = item.summary || "";
  });
  let left = 8;
  const start = () => {
    cancelCountdown();
    if (next.isConnected && !next.disabled) next.click();
  };
  const cancel = box.querySelector(".secondary");
  cancel.onclick = () => {
    cancelCountdown();
    if (next.isConnected) next.focus({ preventScroll: true });
  };
  box.querySelector(".primary").onclick = start;
  const label = box.querySelector("span");
  const update = () =>
    (label.textContent = automatic
      ? "Next episode in " + left + "s"
      : "Up next");
  update();
  if (automatic)
    box.tick = setInterval(() => {
      if (!box.isConnected) {
        clearInterval(box.tick);
        return;
      }
      if (document.hidden) return;
      if (--left <= 0) start();
      else update();
    }, 1000);
  cancel.focus({ preventScroll: true });
  box.scrollIntoView({ block: "nearest", behavior: "instant" });
}
async function episodeInfo(t, season, number, fallback = {}) {
  const data = await api("show/" + t.id.slice(1) + "/" + season);
  const item = data?.find?.((x) => x.number === number);
  return {
    season,
    number,
    name: item?.name || fallback.name,
    art: item?.art || fallback.art || t.back,
    summary: item?.summary || fallback.summary,
  };
}

// Handoff transfers a catalogue ID and episode only. Never accept remote URLs or commands.
let leaveRoom;
function stopRoom() {
  const previous = leaveRoom;
  leaveRoom = null;
  previous?.();
}
function watchId(t, episode) {
  return t.id + (series(t) ? "/" + episode.replace(":", "/") : "");
}
function receiveTitle(value, checkOnly = false) {
  if (
    typeof value !== "string" ||
    !/^(?:[1-9]\d{0,9}|t[1-9]\d{0,9}\/[1-9]\d{0,4}\/[1-9]\d{0,4})$/.test(value)
  )
    return false;
  const [id, s, e] = value.split("/");
  const known = titles.get(id);
  if (viewer.kids && (!known || !allowed(known))) return false;
  const t =
    known ||
    safeTitle({
      id,
      title: (s ? "Show " : "Movie ") + id.replace(/^t/, ""),
      genres: [],
    });
  if (
    !t ||
    (t.episodes && !t.episodes.some((x) => x.season == s && x.episode == e))
  )
    return false;
  if (checkOnly) return true;
  openDialog(
    `<div class="body handoff"><small>Shared with this device</small><h2>${esc(t.title)}</h2><p>${s ? "Season " + s + " · Episode " + e : "Movie"} · TMDB ${id.replace(/^t/, "")}</p><button class="primary" id="acceptTitle">Watch here</button></div>`,
  );
  $("#acceptTitle").onclick = () => {
    remember([t]);
    if (s) playSelected(t, s + ":" + e);
    else if (playable(t)) playTitle(t);
    else startEmbed(t);
  };
  $("#acceptTitle").focus();
  return true;
}
// Guide links open a catalogue entry, never a player or a supplied URL.
async function guideTitle(id) {
  openDialog(
    '<div class="body"><p role="status">Checking availability…</p></div>',
  );
  const loading = modal.lastElementChild,
    owner = generation,
    market = region,
    language = preferredLanguage;
  const current = () =>
    modal.open && loading.isConnected && !location.hash &&
    owner === generation && market === region && language === preferredLanguage;
  const unavailable = (reason) => {
    if (!current()) return;
    openDialog(`<div class="body"><h2>Title unavailable</h2><p>${esc(reason)}</p>
      <div class="actions"><button class="primary" data-page="Search">Search titles</button>
      <button class="secondary" data-market>Viewing preferences</button></div></div>`);
  };
  const missing = "Check the link or search for a title on this profile.";
  if (!/^t?[1-9]\d{0,9}$/.test(id)) return unavailable(missing);
  let t = catalog.find((item) => item.id === id);
  if (!t) {
    const data = await backupData().catch(() => null);
    if (!current()) return;
    if (!data)
      return unavailable("The catalogue couldn’t load. Check your connection and try again.");
    const entries = [data.all, data.christian, data.true_story].flat();
    t = safeTitle(entries.find((item) => item?.id === id));
  }
  if (!t || !allowed(t)) return unavailable(missing);
  if (language && t.language !== language)
    return unavailable("This title is outside your selected language. Choose Any language in your viewing preferences to include it.");
  const listed = () =>
    charts && !charts.offline && regionalTitles().some((item) => item.id === id);
  if (!playable(t) && !t.full && !listed()) {
    const providers = await api("providers/" + path(t) + "?region=" + market);
    if (!current()) return;
    if (!listed()) {
      const country = countryOptions[market];
      if (!Array.isArray(providers))
        return unavailable(`We couldn’t check availability in ${country}. Try again later.`);
      if (!providers.length)
        return unavailable(`There’s no current listing for this title in ${country}.`);
    }
  }
  // The details panel resolves actions by ID. Prefer the trusted record over a saved copy.
  titles.set(id, t);
  details(t);
}
function sharedLink() {
  if (location.hash.startsWith("#title/")) {
    if (!profileReady) return;
    const id = location.hash.slice(7);
    history.replaceState(tvNavigation.active() ? history.state : null, "", location.pathname + location.search);
    return guideTitle(id);
  }
  if (!location.hash.startsWith("#watch/")) return;
  const value = location.hash.slice(7);
  history.replaceState(tvNavigation.active() ? history.state : null, "", location.pathname + location.search);
  if (!receiveTitle(value))
    openDialog(
      '<div class="body"><h2>Title unavailable</h2><p>Check the link and the active profile.</p></div>',
    );
}
function connectScreen(code, box, title) {
  stopRoom();
  const message = box.querySelector("[role=status]");
  const send = box.querySelector("[type=submit]");
  if (!db?.channel) {
    message.textContent = "Device sharing is offline.";
    return;
  }
  const room = db.channel("screen-" + code, {
    config: { broadcast: { ack: true, self: false } },
  });
  let timer,
    pending = false;
  const nonce = crypto.getRandomValues(new Uint32Array(2)).join("-");
  function finish(text) {
    if (leaveRoom !== close) return;
    message.textContent = text;
    stopRoom();
  }
  function close() {
    clearTimeout(timer);
    if (send) send.disabled = false;
    box.querySelector("output")?.replaceChildren("—");
    db.removeChannel(room);
  }
  leaveRoom = close;
  if (send) send.disabled = true;
  timer = setTimeout(
    () =>
      finish(
        title
          ? "No reply. Check the TV code and try again."
          : "Code expired. Request a new code.",
      ),
    title ? 12000 : 300000,
  );
  if (title)
    room.on("broadcast", { event: "received" }, ({ payload }) => {
      if (payload?.nonce === nonce)
        finish(
          payload.accepted
            ? "Sent. Select Watch here on the other device."
            : "The other device cannot open this title on its active profile.",
        );
    });
  else
    room.on("broadcast", { event: "title" }, async ({ payload }) => {
      if (
        pending ||
        leaveRoom !== close ||
        !box.isConnected ||
        typeof payload?.nonce !== "string" ||
        !/^\d{1,10}-\d{1,10}$/.test(payload.nonce) ||
        typeof payload.value !== "string" ||
        payload.value.length > 24
      )
        return;
      pending = true;
      const value = payload.value;
      const accepted = receiveTitle(value, true);
      await room
        .send({
          type: "broadcast",
          event: "received",
          payload: { nonce: payload.nonce, accepted },
        })
        .catch(() => {});
      if (
        leaveRoom === close &&
        box.isConnected &&
        (!accepted || !receiveTitle(value))
      )
        finish("This title is unavailable on this profile.");
    });
  message.textContent = "Connecting…";
  room.subscribe((status) => {
    if (leaveRoom !== close) return;
    if (status !== "SUBSCRIBED") {
      finish("Connection lost. Please try again.");
      return;
    }
    if (title) {
      message.textContent = "Waiting for the other device…";
      room
        .send({
          type: "broadcast",
          event: "title",
          payload: { value: title(), nonce },
        })
        .catch(() => finish("Couldn’t send. Try again."));
    } else {
      box.querySelector("output").textContent =
        code.slice(0, 4) + " " + code.slice(4);
      message.textContent = "Waiting for a title · Code expires in 5 minutes";
    }
  });
}
function receiveScreen() {
  openDialog(
    `<div class="body handoff" id="receiveScreen"><h2>Watch on this device</h2><p>Open a movie or episode on the other device. Choose Cast and enter this code.</p><output>—</output><p role="status"></p><button id="newCode">New code</button></div>`,
  );
  const fresh = () =>
    connectScreen(
      String(
        10000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000000),
      ),
      $("#receiveScreen"),
    );
  $("#newCode").onclick = fresh;
  fresh();
}
function closeCast() {
  const box = $("#castPanel");
  if (!box) return false;
  stopRoom();
  box.remove();
  const toggle = $("#castToggle");
  toggle.setAttribute("aria-expanded", "false");
  toggle.focus({ preventScroll: true });
  return true;
}
function installCast(t, episode) {
  const button = $("#castToggle");
  if (!button) return;
  button.onclick = () => {
    if (closeCast()) return;
    const video = $("#screen video");
    const framePicker = $("#screen").castPicker;
    const air =
      !!video?.webkitShowPlaybackTargetPicker && !video.disableRemotePlayback;
    const remote = !!video?.remote?.prompt && !video.disableRemotePlayback;
    const android =
      window.weeClient?.platform === "android" && window.weeClient.castSettings;
    const share =
      t && (!series(t) || episode()) ? () => watchId(t, episode()) : null;
    const box = document.createElement("section");
    box.id = "castPanel";
    box.setAttribute("aria-label", "Watch on another screen");
    box.innerHTML = `<div><b>Watch on another screen</b><button id="doneCast">Done</button></div>
    ${framePicker ? `<button id="castFrame">${framePicker.label}</button>` : ""}
    ${air || remote || android ? `<div>${air ? '<button id="airplay">AirPlay</button>' : ""}${remote ? '<button id="remotePlay">Cast video</button>' : ""}${android ? '<a href="weemovies://cast">Open Cast settings</a>' : ""}</div>` : ""}
    ${
      share
        ? `<p>On your TV, open WeeMovies → Account → Receive a title. Enter its code here to open this ${series(t) ? "episode" : "movie"}.</p>
    <form><input aria-label="TV code" placeholder="8-digit TV code" inputmode="numeric" autocomplete="off" pattern="[1-9][0-9]{7}" maxlength="8" required><button type="submit">Send to TV</button></form>
    <div>${navigator.share ? '<button id="shareTitle">Share link</button>' : ""}<button id="copyTitle">Copy link</button></div>`
        : ""
    }
    <span role="status"></span><details><summary>Mirror this screen</summary><p>Use the same Wi-Fi network. On iPhone or iPad, open Control Centre → Screen Mirroring. On Android, use Cast or Smart View in Quick Settings. In desktop Chrome, select Cast → Sources → Cast tab. Mirroring shows your whole screen.</p></details>`;
    button.setAttribute("aria-expanded", "true");
    modal.querySelector(".filmhead").after(box);
    const status = box.querySelector("[role=status]");
    const picker = async (fn) => {
      try {
        await fn();
        closeCast();
      } catch (e) {
        if (e.name !== "AbortError")
          status.textContent =
            "No compatible device found. Try screen mirroring.";
      }
    };
    if (framePicker)
      $("#castFrame").onclick = () => {
        closeCast();
        framePicker.open();
      };
    if (air)
      $("#airplay").onclick = () =>
        picker(() => video.webkitShowPlaybackTargetPicker());
    if (remote)
      $("#remotePlay").onclick = () => picker(() => video.remote.prompt());
    if (share) {
      const url = () => new URL("./#watch/" + share(), location.href).href;
      box.querySelector("form").onsubmit = (e) => {
        e.preventDefault();
        connectScreen(box.querySelector("input").value, box, share);
      };
      if (navigator.share)
        $("#shareTitle").onclick = async () => {
          try {
            await navigator.share({ title: t.title, url: url() });
          } catch (e) {
            if (e.name !== "AbortError")
              status.textContent = "Sharing unavailable. Try Copy link.";
          }
        };
      $("#copyTitle").onclick = async () => {
        const link = url();
        try {
          await navigator.clipboard.writeText(link);
          status.textContent = "Link copied";
        } catch {
          const input = document.createElement("input");
          input.readOnly = true;
          input.value = link;
          input.setAttribute("aria-label", "Title link");
          status.replaceChildren(input);
          input.select();
        }
      };
    }
    $("#doneCast").onclick = closeCast;
    $("#doneCast").focus();
  };
}
function openDialog(html, titleOnly = false, title = null) {
  tvNavigation.panel(title);
  studio.stopTeaser();
  dismissQuick();
  const content =
    `<button class="round close" aria-label="Close" data-close>${icon("close")}</button>` +
    html;
  if (titleOnly && modal.classList.contains("tvDock")) {
    let preview = frontDialog();
    if (!preview) {
      preview = document.createElement("dialog");
      preview.className = "tvDetails";
      preview.setAttribute("aria-label", "Title details");
      preview.onclose = () => preview.remove();
      preview.onclick = closeOutside;
      modal.after(preview);
    }
    preview.innerHTML = content;
    if (!preview.open) preview.showModal();
    preview.scrollTop = 0;
    (preview.querySelector(".actions button") || preview.querySelector(".close")).focus({preventScroll:true});
    return preview;
  }
  stopRoom();
  if (modal.classList.contains("tvDock")) modal.close();
  stopPlayer();
  modal.querySelector("#screen")?.playbackUI?.dispose();
  modal.innerHTML = content;
  modal.classList.remove("theatre");
  if (modal.querySelector(".cinema") && !window.weeProtected) {
    const head = modal.querySelector(".filmhead");
    head.insertAdjacentHTML(
      "beforeend",
      '<button class="theatreToggle" aria-label="Cinema mode" aria-pressed="false" title="Cinema mode"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/></svg><span>Cinema</span></button><button id="castToggle" aria-label="Cast or share" aria-expanded="false" title="Cast or share"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 9V5h20v14h-7M2 12a9 9 0 0 1 9 9M2 16a5 5 0 0 1 5 5M2 20h1v1H2z"/></svg><span>Cast</span></button>',
    );
    const expand = head.querySelector(".theatreToggle");
    expand.onclick = () => {
      closeCast();
      const active = modal.classList.toggle("theatre");
      expand.setAttribute("aria-pressed", String(active));
      expand.querySelector("span").textContent = active
        ? "Exit cinema"
        : "Cinema";
      modal.scrollTop = 0;
      expand.focus({ preventScroll: true });
    };
  }
  if (!modal.open) modal.showModal();
  const screen = modal.querySelector(".cinema #screen");
  if (screen) screen.playbackUI = playerOverlay(screen);
  modal.scrollTop = 0;
  return modal;
}
const external = (url, label) =>
  `<a target="_blank" rel="noopener" class="primary" href="${esc(url)}">${label} ↗</a>`;
// Title panels share the same episode selection as playback.
function episodeKey(t) {
  return "vanta:last:" + t.id + ":episode";
}
function selectedEpisode(t) {
  if (t.episodes) {
    const track = t.episodes.find(
      (x) => x.src === readPref("vanta:last:" + t.id),
    );
    return track ? track.season + ":" + track.episode : "";
  }
  const value = readPref(episodeKey(t));
  return /^\d{1,5}:\d{1,5}$/.test(value) ? value : "";
}
async function showEpisodes(t, panel) {
  const restore = tvNavigation.episodeView();
  panel.innerHTML = '<p role="status">Loading seasons…</p>';
  const source = "show/" + t.id.slice(1);
  const seasons = t.episodes
    ? [...new Set(t.episodes.map((x) => x.season))].map((number) => ({
        number,
      }))
    : await api(source);
  if (!panel.isConnected) return;
  if (!seasons?.length) {
    episodeForm(t, panel);
    return;
  }
  const last = selectedEpisode(t);
  panel.innerHTML = `<div class="seasonHead"><select aria-label="Choose season">${seasons.map(({ number }) => `<option value="${number}">Season ${number}</option>`).join("")}</select><span role="status"></span></div><div class="episodeRows"></div>`;
  const select = panel.querySelector("select"),
    status = panel.querySelector("span"),
    rows = panel.querySelector(".episodeRows");
  const previous = restore?.season || last.split(":")[0];
  if (seasons.some((x) => x.number === Number(previous))) select.value = previous;
  let revision = 0;
  async function update() {
    const request = ++revision,
      season = Number(select.value);
    status.textContent = "Loading…";
    rows.replaceChildren();
    const items = t.episodes
      ? t.episodes
          .filter((x) => x.season === season)
          .map((x) => ({ number: x.episode, name: x.name }))
      : await api(source + "/" + season);
    if (request !== revision || !panel.isConnected) return;
    const episodes = items?.length
      ? items
      : Array.from(
          { length: Math.min(5000, seasons[select.selectedIndex].count || 0) },
          (_, i) => ({ number: i + 1 }),
        );
    status.textContent = episodes.length
      ? episodes.length + " episode" + (episodes.length === 1 ? "" : "s")
      : "Choose an episode in the player";
    if (!episodes.length) {
      status.textContent = "";
      episodeForm(t, rows, season);
      return;
    }
    let offset = 0;
    function more() {
      const count = !offset && request === 1 && restore?.rows ? Math.max(30,restore.rows) : 30;
      rows.querySelector(".moreEpisodes")?.remove();
      rows.insertAdjacentHTML(
        "beforeend",
        episodes
          .slice(offset, offset + count)
          .map((ep) => {
            const code = season + ":" + ep.number;
            const active = code === last;
            return `<button class="episodeRow" data-pick="${code}" ${active ? 'aria-current="true"' : ""}><span>${String(ep.number).padStart(2, "0")}</span><b>${esc(ep.name || "Episode " + ep.number)}${active ? "<small>Last selected</small>" : ""}</b>${icon("play", 15)}</button>`;
          })
          .join(""),
      );
      offset += count;
      if (offset < episodes.length) {
        const button = document.createElement("button");
        button.className = "moreEpisodes";
        button.textContent = "Show more episodes";
        button.onclick = more;
        rows.append(button);
      }
    }
    more();
  }
  rows.onclick = (event) => {
    const code = event.target.closest("[data-pick]")?.dataset.pick;
    if (code) playSelected(t, code);
  };
  select.onchange = update;
  update();
}
function titlePanels(t, modal) {
  const body = modal.querySelector(".titleBody");
  const overview = body.querySelector(".overview");
  const actions = body.querySelector(".actions");

  const tabs = document.createElement("div");
  tabs.className = "detailTabs";
  const options = [
    "Overview",
    ...(series(t) ? ["Episodes"] : []),
    "More like this",
  ];
  const panels = options.map((name, i) => {
    const pane = i ? document.createElement("div") : overview;
    pane.id = "titlePanel" + i;
    pane.hidden = !!i;
    body.append(pane);
    return pane;
  });
  actions.after(tabs);
  tabs.innerHTML = options
    .map(
      (label, i) =>
        `<button aria-controls="titlePanel${i}" aria-pressed="${!i}">${label}</button>`,
    )
    .join("");
  Array.from(tabs.children).forEach((tab, index) => {
    tab.onclick = () => {
      panels.forEach((panel, i) => {
        panel.hidden = i !== index;
        tabs.children[i].setAttribute("aria-pressed", String(i === index));
      });
      const panel = panels[index];
      if (!panel.childElementCount) {
        if (options[index] === "Episodes") showEpisodes(t, panel);
        else {
          const affinity = (x) =>
            x.genres.filter((g) => t.genres.includes(g)).length * 3 +
            Number(series(t) === series(x));
          const matches = regionalTitles()
            .filter((x) => x.id !== t.id && x.poster && affinity(x) >= 3)
            .sort((a, b) => affinity(b) - affinity(a) || b.rating - a.rating)
            .slice(0, 6);
          panel.innerHTML = matches.length
            ? '<div class="grid similarGrid">' + cards(matches) + "</div>"
            : "<p>No related titles available yet.</p>";
        }
      }
      if (
        tabs.getBoundingClientRect().bottom >
        modal.getBoundingClientRect().bottom - 150
      )
        modal.scrollTop +=
          tabs.getBoundingClientRect().top -
          modal.getBoundingClientRect().top -
          48;
    };
  });
}

function details(t) {
  if (!t || !allowed(t) || tvNavigation.returnToTitle(t.id)) return;
  const panel = openDialog(
    `<div class="art" style="background-image:linear-gradient(transparent 32%,#141416),${t.back || t.poster ? `url('${esc(t.back || t.poster)}')` : "none"}"></div><div class="body titleBody"><h2>${esc(t.title)}</h2>${meta(t)}${actions(t)}<div class="overview"><p>${esc(t.summary)}</p></div></div>`,
    true, t,
  );
  addFilePicker(t, null, panel);
  const local = panel.querySelector(".local");
  if (!playable(t) && !t.full) {
    const alternate = document.createElement("button");
    alternate.className = "files";
    alternate.dataset.trailer = t.id;
    alternate.textContent = "Watch trailer";
    alternate.insertAdjacentHTML("afterbegin", icon("film", 16));
    local.prepend(alternate);
  }
  const seenButton = document.createElement("button");
  seenButton.className = "files";
  const refreshSeen = () =>
    (seenButton.innerHTML = watched().some((x) => x.id === t.id)
      ? icon("check", 16) + "Watched"
      : icon("recent", 16) + "Mark watched");
  refreshSeen();
  seenButton.onclick = () => {
    recordView(
      t,
      watched().some((x) => x.id === t.id),
    );
    refreshSeen();
  };
  local.insertBefore(
    seenButton,
    local.querySelector("button:not([data-trailer])"),
  );
  if (playable(t) || t.full) {
    const credit = document.createElement("small");
    credit.textContent = t.full
      ? "Blender open film · YouTube"
      : "Public domain · Internet Archive";
    local.after(credit);
  }
  titlePanels(t, panel);
  studio.detailTools(t,panel);
}
function startEmbed(target) {
  if (
    location.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(location.hostname) &&
    !window.weeProtected
  )
    protectedPlayer(target);
  else embedPlayer(target);
}
function playSelected(t, code) {
  if (t.episodes) {
    const track = t.episodes.find((x) => x.season + ":" + x.episode === code);
    if (!track) return;
    writePref("vanta:last:" + t.id, track.src);
    playTitle(t);
  } else {
    writePref(episodeKey(t), code);
    startEmbed(t);
  }
}
function episodeForm(t, panel, season = 1) {
  const [lastSeason, lastEpisode] = selectedEpisode(t).split(":");
  panel.innerHTML =
    '<form class="manualChoice"><label>Season<input type="number" name="s" min="1" max="99999" required></label><label>Episode<input type="number" name="e" min="1" max="99999" required></label><button class="primary" type="submit">Watch here</button></form>';
  const form = panel.querySelector("form");
  form.elements.s.value = lastSeason || season;
  form.elements.e.value = lastEpisode || 1;
  form.onsubmit = (e) => {
    e.preventDefault();
    playSelected(
      t,
      Number(form.elements.s.value) + ":" + Number(form.elements.e.value),
    );
  };
}
function protectedPlayer(t) {
  const session = crypto.randomUUID(),
    pref = "vanta:last:" + t.id + ":episode";
  let last = readPref(pref) || "1:1",
    timer,
    stopped = false;
  openDialog(
    `<div class="body protected"><h2>${esc(t.title)}</h2><p id="shieldStatus" role="status">Opening the filtered player in a separate window…</p><div class="buttons"><button class="primary" id="shieldOpen" disabled>Show player</button><button class="secondary" data-detail="${t.id}">Back to details</button></div><small>Only this player uses a temporary Chrome or Edge session. Closing this panel also closes the player.</small></div>`,
  );
  const clock = viewingClock(t);
  const status = $("#shieldStatus"),
    button = $("#shieldOpen");
  async function command(action) {
    const response = await fetch("/api/player", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: t.id,
        title: t.title.slice(0, 250),
        session,
        last,
        action,
      }),
      keepalive: action === "close",
    });
    if (!response.ok) throw Error();
    return response.json();
  }
  async function run(action) {
    clearTimeout(timer);
    if (action === "open") button.disabled = true;
    try {
      const state = await command(action);
      if (stopped) {
        if (state.open) command("close").catch(() => {});
        return;
      }
      if (!state.open) {
        clock.pause();
        status.textContent = "Player closed.";
        button.textContent = "Reopen player";
        return;
      }
      if (state.played) clock.start();
      else clock.pause();
      if (series(t) && last !== state.last) {
        last = state.last;
        writePref(pref, last);
      }
      status.textContent =
        "Filtered player open · " + state.blocked + " requests blocked";
      button.textContent = "Show player";
      timer = setTimeout(() => run("status"), 2000);
    } catch {
      clock.pause();
      status.textContent =
        "The filtered player could not connect. Check that the local server and Chrome or Edge are available.";
      button.textContent = "Retry";
    } finally {
      button.disabled = false;
    }
  }
  button.onclick = () => run("open");
  function finish() {
    if (stopped) return;
    clock.pause();
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener("pagehide", finish);
    command("close").catch(() => {});
  }
  disposePlayer = finish;
  window.addEventListener("pagehide", finish);
  run("open");
}

function shieldReady() {
  return (
    window.weeClient?.filtered === true ||
    !!window.weeProtected ||
    /\bWeeShield\/1\b/.test(navigator.userAgent) ||
    document.documentElement.dataset.weeShield === "extension"
  );
}
function canFilterTV() {
  // Earlier WebViews block the local player in their native frame policy.
  return !window.weeProtected && (!window.weeClient || window.weeClient.videoShield === true) &&
    ["https://weemovies.online", "https://www.weemovies.online", "https://hob32.github.io"].includes(location.origin);
}
function shieldName() {
  return television() ? "TV Shield" : "Video Shield";
}
let tvShieldChoice;
function tvShield() {
  if (!canFilterTV()) return false;
  if (tvShieldChoice === undefined) {
    try { tvShieldChoice = localStorage.getItem("weeTVShield"); }
    catch { tvShieldChoice = null; }
  }
  return tvShieldChoice !== "off";
}
function setTVShield(on) {
  tvShieldChoice = on ? "on" : "off";
  try { localStorage.setItem("weeTVShield", tvShieldChoice); } catch {}
}
// Only cache public catalogue metadata. Never cache a provider's chosen file,
// and never share the results of a movie lookup with TV or another episode.
const playbackReferences = new Map();
function playbackReference(key) {
  if (playbackReferences.has(key)) return playbackReferences.get(key);
  const task = api("identity/" + key).then(data => {
    if (data?.path === key && Number.isInteger(data.seconds) &&
        data.seconds > 0 && data.seconds < 86400) return data;
    if (playbackReferences.get(key) === task) playbackReferences.delete(key);
    return null;
  });
  if (playbackReferences.size >= 32)
    playbackReferences.delete(playbackReferences.keys().next().value);
  playbackReferences.set(key, task);
  return task;
}
function savedRuntime(t, key) {
  // Runtime fallback for the confirmed film/series collision if TMDB is down.
  if (key === "movie/522627") return 113 * 60;
  if (key === "tv/236235/1/1") return 68 * 60;
  if (series(t)) return 0;
  const duration = /^(?:(\d+)h\s*)?(?:(\d+)m)?$/.exec(t.duration || "");
  return duration ? ((Number(duration[1]) || 0) * 60 + (Number(duration[2]) || 0)) * 60 : 0;
}
function tvPlayerURL(path) {
  const [type, id, season, episode] = path.split("/");
  const url = new URL("assets/tv-player.html", document.baseURI);
  url.searchParams.set("type", type);
  url.searchParams.set("id", id);
  if (type === "tv") {
    url.searchParams.set("s", season);
    url.searchParams.set("e", episode);
  }
  url.searchParams.set("autoplay", "true");
  url.searchParams.set("check", "1");
  return url;
}
// Keep the saved IDs stable when the order of the server buttons changes.
const playbackServers = [
  { origin: "https://player.vidzee.wtf", nested: "https://vaplayer.ru" },
  { origin: "https://multiembed.mov", nested: "https://streamingnow.mov" },
  { origin: "https://videasy.xyz", nested: "https://vidnest.pro" },
  { origin: "https://playapi.cyou" },
  { origin: "https://cinesrc.st" },
  { origin: "https://embedwave.cc", nested: "https://web.nxsha.app" },
  { origin: "https://embed.vidsrc.pk" },
];
// Called by the Android WebView client for network and HTTP errors. A
// document error inside an iframe doesn't reliably fire iframe.onerror.
function weeFrameError(url, isFrame) {
  if (!["tv", "android"].includes(window.weeClient?.platform) || !modal.open)
    return;
  const player = modal.querySelector(".cinema #screen iframe");
  if (!player || typeof url !== "string") return;
  let failed;
  try { failed = new URL(url); } catch { return; }
  const active = new URL(player.src);
  if (failed.protocol !== "https:" || failed.username || failed.password) return;
  failed.hash = active.hash = "";
  if (failed.href !== active.href) {
    const source = playbackServers.find((item) => item.origin === active.origin);
    if (isFrame !== true || failed.origin !== source?.nested) return;
  }
  player.dispatchEvent(new Event("error"));
}
// Older native installs have a fixed frame allowlist. Do not route
// them to the new player until their bundled Shield supports it.
function availableServers(includeBackups = false) {
  // Shielded sessions start in the video-only frame. A third-party player
  // needs an explicit selection in the current player, never a profile edit.
  if (tvShield() && !includeBackups) return [[3, "Server 1"]];
  const client = window.weeClient;
  const native =
    client && ["windows", "android", "tv"].includes(client.platform);
  let order;
  if (native && !client.playApi) order = nativePlayback() ? [0, 1, 2] : [2, 1];
  else {
    order = native && !client.backupPlayers ? [3, 2, 1] : [3, 4, 5, 6, 2, 1];
    if (nativePlayback()) order.push(0);
  }
  return order.map((id, i) => [id, "Server " + (i + 1)]);
}
function playerURL(server, path, imdbId) {
  const [kind, id, season, episode] = path.split("/");
  if (server === playbackServers[4]) {
    const url = new URL("/embed/" + kind + "/" + id, server.origin);
    if (kind === "tv") {
      url.searchParams.set("s", season);
      url.searchParams.set("e", episode);
    }
    url.searchParams.set("autoplay", "true");
    url.searchParams.set("autonext", "false");
    return url;
  }
  if (server === playbackServers[5])
    return new URL(
      "/embed/" + path + "?server=nxsha&autoplay=1",
      server.origin,
    );
  if (server === playbackServers[6])
    return new URL(
      kind === "movie" ? "/movies/" + id : "/" + path,
      server.origin,
    );

  if (server !== playbackServers[1]) {
    const url = new URL("/embed/" + path, server.origin);
    url.searchParams.set("autoplay", "true");
    return url;
  }
  const url = new URL(server.origin);
  if (typeof imdbId === "string" && /^tt\d{7,12}$/.test(imdbId)) {
    url.searchParams.set("video_id", imdbId);
  } else {
    url.searchParams.set("video_id", id);
    url.searchParams.set("tmdb", "1");
  }
  if (kind === "tv") {
    url.searchParams.set("s", season);
    url.searchParams.set("e", episode);
  }
  url.searchParams.set("autoplay", "1");
  return url;
}
function embedPlayer(t) {
  const tv = series(t),
    id = tv ? t.id.slice(1) : t.id;
  if (!/^[1-9]\d*$/.test(id)) return;
  // Only current native builds enforce frame navigation, permissions and popup
  // policy at the WebView boundary. Never infer this capability from a user agent.
  const nativeFrames = nativePlayback();
  const protectedStart = tvShield();
  let filteredTV = protectedStart;
  const defaultServers = availableServers();
  const optionsById = new Map(defaultServers);
  // Offer regular players that can open in our sandbox. Keep the full
  // legacy server list and its saved IDs separate from this temporary menu.
  const backups = protectedStart
    ? availableServers(true).filter(([id]) => id === 4 || id === 2)
    : [];
  backups.forEach(([id], index) => optionsById.set(id, "Server " + (index + 2)));
  const backupIds = backups.map(([id]) => id);
  let available = defaultServers.map(([id]) => id);
  const disclosure = "Third-party players may show their own ads. WeeMovies doesn’t add them.";
  const serverLabel = (source) =>
    optionsById.get(playbackServers.indexOf(source));
  const selectedServer = (value) =>
    playbackServers[
      value !== "" && available.includes(Number(value))
        ? Number(value)
        : available[0]
    ];
  let server = selectedServer(playbackPrefs().server);
  const pref = episodeKey(t);
  const [initialSeason, initialEpisode] = (
    window.weeProtected?.last ||
    readPref(pref) ||
    "1:1"
  )
    .split(":")
    .map((n) => (Number.isInteger(+n) && +n > 0 && +n <= 99999 ? +n : 1));
  openDialog(`<article class="cinema embed">
 <div class="filmhead"><button aria-label="Back to details" title="Back to details" data-detail="${t.id}">${icon("left", 22)}</button><h2>${esc(t.title)}</h2></div>
 <div id="screen"><p>Loading player…</p></div>
 <div class="playerDeck">
 <div class="playerFooter">
 <div class="transport"><button id="retry" aria-label="Reload player" title="Reload player" hidden>${icon("retry",19)}</button><button id="shieldStop" aria-label="Stop player" title="Stop player" hidden>${icon("stop",19)}</button></div>
 </div>
 <div id="loadHelp" hidden><span role="status"></span><button type="button"></button></div>
 <div class="serverLine">
 <div class="serverBar" role="group" aria-label="Playback server">${available.map((i) => `<button type="button" aria-pressed="${server === playbackServers[i]}" data-server="${i}">${optionsById.get(i)}</button>`).join("")}</div>
 ${backups.length ? '<button type="button" id="backupMenu" aria-haspopup="dialog">Backups · May show ads</button>' : ""}
 <button type="button" id="wrongTitle" title="Stop this copy and try another source for the same title" hidden>Wrong title?</button>
 <div class="shieldInfo" title="${shieldLabel()}">${filteredTV ? icon("protect",16) : ""}<span id="shieldState">${shieldLabel()}</span><span id="embedNote" role="status"></span></div>
 </div>
 ${tv ? '<div class="episodeControls"><div class="selectors"><select id="season" aria-label="Season" disabled><option>Loading seasons…</option></select><select id="episode" aria-label="Episode" disabled><option>Loading episodes…</option></select></div><button id="next" title="Play next episode" aria-label="Play next episode" disabled>'+icon("nextEpisode",18)+'<span>Next episode</span></button></div>' : ""}
 <div class="serverWarning"${protectedStart ? " hidden" : ""}><span>${disclosure} Never install software offered inside a video.</span>${protectedStart ? '<button type="button" id="returnShield">Back to Server 1</button>' : canFilterTV() ? '<button type="button" id="enableTVShield">Use ' + shieldName() + '</button>' : ""}</div>
 </div>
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
  const clock = viewingClock(t);
  const code = () => (tv ? current.split("/").slice(2).join(":") : "");
  installCast(t, code);
  let lastPoint = 0,
    canResume = true;
  const attempted = new Set();
  let loadTimer,
    seasonEpisodes = [];
  function upcoming() {
    if (!tv || next.disabled || manual) return;
    const item = seasonEpisodes[episode.selectedIndex + 1];
    if (item)
      return { ...item, season: +season.value, art: item.art || t.back };
    const following = seasons[season.selectedIndex + 1];
    if (following) return episodeInfo(t, following.number, 1);
  }
  const backupMenu = $("#backupMenu");
  let backupSheet;
  function activeLabel() {
    return protectedStart && !filteredTV ? serverLabel(server) + " · May show ads" : shieldLabel();
  }
  function closeBackupMenu(focus = false) {
    if (!backupSheet) return;
    backupSheet.remove();
    backupSheet = null;
    screen.classList.remove("choosingSource");
    if (frame) frame.inert = false;
    if (focus) (backupMenu.offsetWidth ? backupMenu : screen.querySelector(".screenSources"))?.focus();
  }
  function selectBackup(id) {
    if (!protectedStart || (id !== 3 && !backupIds.includes(id)) || !current) return;
    closeBackupMenu();
    if (screen.querySelector(".sheetOpen")) screen.playbackUI.back();
    filteredTV = id === 3;
    available = filteredTV ? [3] : backupIds;
    server = playbackServers[id];
    // Keep the current screen, episode and fullscreen session. Never change
    // the viewer's saved server or disable protection on another title.
    show(current);
    screen.focus({preventScroll:true});
  }
  function backupButtons(offerShield = true) {
    const group = document.createElement("div");
    group.className = "backupChoices";
    const warning = document.createElement("p");
    warning.id = offerShield ? "backupNotice" : "failureNotice";
    warning.textContent = disclosure;
    const buttons = document.createElement("div");
    buttons.className = "backupList";
    for (const id of offerShield ? [3, ...backupIds] : backupIds) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.backup = id;
      button.textContent = optionsById.get(id) + (id === 3 ? " · Ad-free" : "");
      if (id !== 3) button.setAttribute("aria-describedby", warning.id);
      if (frame && playbackServers[id] === server) button.setAttribute("aria-pressed","true");
      button.onclick = () => selectBackup(id);
      buttons.append(button);
    }
    group.append(warning, buttons);
    return group;
  }
  function openBackupMenu() {
    if (backupSheet || !backups.length || !current) return;
    if (screen.querySelector(".sheetOpen")) screen.playbackUI.back();
    backupSheet = document.createElement("section");
    backupSheet.className = "backupPicker";
    backupSheet.setAttribute("role", "dialog");
    backupSheet.setAttribute("aria-modal", "true");
    if (frame) frame.inert = true;
    backupSheet.setAttribute("aria-label","Choose a server");
    backupSheet.innerHTML = `<div><button type="button" class="files backupBack">${icon("left",17)} Back</button><h3>Choose a server</h3></div>`;
    backupSheet.firstChild.append(backupButtons());
    backupSheet.querySelector(".backupBack").onclick = () => closeBackupMenu(true);
    screen.classList.add("choosingSource");
    screen.prepend(backupSheet);
    (backupSheet.querySelector('[aria-pressed="true"]') ||
      backupSheet.querySelector("[data-backup]")).focus({preventScroll:true});
  }
  if (backupMenu) backupMenu.onclick = openBackupMenu;
  const returnShield = $("#returnShield");
  if (returnShield) returnShield.onclick = () => selectBackup(3);
  function markServer() {
    if (protectedStart) {
      screen.querySelector(".serverWarning").hidden = filteredTV;
      screen.classList.toggle("adBackup", !filteredTV);
      if (backupMenu) backupMenu.textContent = filteredTV ? "Backups · May show ads" : activeLabel();
    }
    for (const item of choices)
      item.setAttribute(
        "aria-pressed",
        String(server === playbackServers[item.dataset.server]),
      );
  }
  function prefer(value) {
    const choice = selectedServer(value);
    if (server === choice) {
      if (!frame && current && !$("#resumePlayer")) show(current);
      return;
    }
    server = choice;
    markServer();
    if (current && !$("#resumePlayer")) show(current);
  }
  const help = $("#loadHelp"),
    hint = help.querySelector("span"),
    switchButton = help.querySelector("button");
  let hintTimer, startupUntil = 0, autoRefreshed = false, playableHere = false;
  // One shared deadline per initial start, including all automatic switches.
  // Only explicit viewer actions or an already-started video get a new budget.
  function beginStartup() {
    startupUntil = Date.now() + 13500;
    autoRefreshed = false;
    playableHere = false;
  }
  function watchStart(delay) {
    const loading = frame;
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => {
      if (frame === loading && screen.isConnected && !ended)
        failed(true, false, false, "timeout");
    }, Math.max(0, Math.min(delay, startupUntil - Date.now())));
  }
  function confirmed() {
    playableHere = true;
    clearStartup();
  }
  function clearStartup() {
    clearTimeout(loadTimer);
    clearTimeout(hintTimer);
    help.hidden = true;
  }
  function alternate() {
    return available
      .slice().sort((a,b)=>playerPlus.rank(a+1)-playerPlus.rank(b+1))
      .map((i) => playbackServers[i])
      .find((s) => !attempted.has(s));
  }
  function tryAnother() {
    const target = alternate();
    if (!target) return show(current);
    server = target;
    show(current, false, true);
  }
  switchButton.onclick = () => filteredTV && backups.length ? openBackupMenu() : tryAnother();
  function offerHelp() {
    if (!frame || ended || !screen.isConnected) return;
    if (filteredTV && backups.length) {
      hint.textContent = autoRefreshed ? "Retrying Server 1…" : "Checking Server 1…";
      switchButton.textContent = "Backups · May show ads";
      help.hidden = false;
      return;
    }
    hint.textContent = "Still loading?";
    const other = alternate();
    switchButton.textContent = other
      ? "Try " + serverLabel(other)
      : "Try again";
    help.hidden = false;
  }
  const expected = {year:t.year, imdb:t.imdb_id};
  let reference, expectedSeconds = 0, reportedDuration = 0, mismatched = false;
  function sendIdentity(owner) {
    owner.contentWindow?.postMessage({
      type: "wee:identity", path: current, seconds: expectedSeconds, year: t.year,
      seriesTitle: tv ? t.title : undefined,
    }, "*");
  }
  const rejectedTV = new Set();
  let previousPoint, lastWritten;
  function beginCopy() {
    previousPoint = progress(t);
    lastWritten = undefined;
  }
  const wrongTitle = $("#wrongTitle");
  wrongTitle.onclick = () => {
    if (wrongTitle.closest(".sheetOpen")) screen.playbackUI.back();
    wrongVersion(tvPending ?? tvActive, true);
  };
  function wrongVersion(source, manual = false, more = false) {
    if (!frame || ended || !screen.isConnected) return;
    if (filteredTV && Number.isInteger(source)) {
      if (rejectedTV.has(source)) return;
      if (!more) rejectedTV.add(source);
      triedTV.add(source);
    }
    mismatched = true;
    const saved = progress(t);
    // Roll back only progress written by this copy. A late correction must
    // leave a prior good position, or a newer sync from another device, alone.
    if (!window.weeProtected && saved && !saved.local && saved.episode === code() &&
        (saved.at === lastWritten || playerPlus.wrongLength(expectedSeconds, saved.duration))) {
      const previous = previousPoint && (previousPoint.episode !== code() ||
        !playerPlus.wrongLength(expectedSeconds, previousPoint.duration)) ? previousPoint : null;
      saveResume(t, {position:0,duration:0,episode:code(),done:false,local:false,
        ...previous,at:Date.now()});
    }
    reportedDuration = 0;
    recentPosition = null;
    // A failed file need not rule out another copy on the same server.
    // Keep the audio track, clear the wrong playhead and check the next copy.
    if (more && playbackPrefs().fallback) {
      switchTV(source, tvAudio, true, undefined, true);
      note.textContent = "Checking another copy…";
      return;
    }
    failed(true, true, manual);
  }
  function failed(allowBackup = false, wrong = false, manual = false, reason = "failed") {
    if (!frame || ended || !screen.isConnected) return;
    // A bad match belongs to this title, not every title on this server.
    if (!wrong) playerPlus.note(sourceId(),"failed");
    // The Shield preference covers protected copies only. A temporary
    // third-party player must not silently send viewers to other providers.
    const auto = (manual || playbackPrefs().fallback) && (!protectedStart || filteredTV);
    savePosition();
    clearStartup();
    clock.pause();
    const remaining = startupUntil - Date.now();
    // On a silent start, rebuild the whole frame once. Its menu can load
    // successfully even if the provider never attaches the video.
    if (filteredTV && !playableHere && !autoRefreshed && !mismatched && remaining > 2000 &&
        (reason === "timeout" || reason === "network") && navigator.onLine !== false) {
      autoRefreshed = true;
      show(current, false, true);
      offerHelp();
      return;
    }
    if (filteredTV && allowBackup && auto && (playableHere || manual || remaining > 400)) {
      const start = tvSources.findIndex((item) => item.id === (tvPending ?? tvActive)) + 1;
      const backup = tvSources.slice(start).concat(tvSources.slice(0,start))
        .sort((a,b)=>playerPlus.rank(10+a.id)-playerPlus.rank(10+b.id))
        .find((item) => !triedTV.has(item.id) && !rejectedTV.has(item.id));
      if (backup) return switchTV(backup.id, tvAudio, true, undefined, wrong);
    }
    if (auto && alternate()) {
      const previous = server;
      tryAnother();
      note.textContent =
        serverLabel(previous) + " failed. Trying " + serverLabel(server) + "…";
      return;
    }
    // A definite failure should never leave an empty cross-origin document.
    note.textContent = filteredTV ? "" : "Playback failed. Reload or choose a server.";
    closeBackupMenu();
    frame.remove();
    frame = null;
    wrongTitle.hidden = true;
    resetTV();
    cancelCountdown();
    tools.start("");
    const failure = document.createElement("div");
    failure.className = "loadFailure";
    failure.innerHTML =
      '<strong role="alert">This server couldn’t start the video.</strong><button class="primary"></button><button class="files" data-detail="' +
      t.id +
      '">Back to details</button>';
    if (filteredTV) {
      const item = tv ? "this episode" : "this film";
      const message = reason === "no-match" ? "No matching ad-free video is available for " + item + "."
        : reason === "empty" || reason === "unavailable"
        ? "No ad-free video is available for " + item + "."
        : reason === "timeout" ? "Ad-free playback didn’t start in time."
        : navigator.onLine === false ? "You’re offline. Reconnect to start playback."
        : "The ad-free player couldn’t start " + item + ".";
      failure.querySelector("strong").textContent = message;
    }
    if (mismatched) {
      const label = tv ? "S" + code().replace(":", " E") : "film";
      failure.querySelector("strong").textContent =
        "The source didn’t match " + t.title + " (" + [t.year,label].filter(Boolean).join(" · ") + "). Playback stopped.";
      note.textContent = "Wrong version blocked";
    }
    const action = failure.querySelector(".primary");
    const detailsButton = failure.querySelector("[data-detail]");
    if (mismatched && !alternate()) {
      // All offered versions failed the match. Don't encourage a retry loop.
      action.remove();
      detailsButton.className = "primary";
    } else {
      action.textContent = alternate()
        ? "Try " + serverLabel(alternate())
        : "Retry playback";
      action.onclick = () => {
        if (alternate()) tryAnother();
        else {
          if (!protectedStart || filteredTV) server = selectedServer(playbackPrefs().server);
          show(current);
        }
      };
    }
    if (backups.length) {
      failure.classList.add("withBackups");
      const actions = document.createElement("div");
      actions.className = "failureActions";
      if (action.parentNode) actions.append(action);
      actions.append(detailsButton);
      if (filteredTV) failure.append(backupButtons(false));
      else {
        const warning = document.createElement("p");
        warning.className = "backupNotice";
        warning.textContent = disclosure;
        failure.append(warning);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "files";
        button.textContent = "Back to Server 1 · Ad-free";
        button.onclick = () => selectBackup(3);
        actions.prepend(button);
      }
      failure.append(actions);
    }
    screen.playbackUI.replace(failure);
    if (!window.weeProtected) addFilePicker(t, failure.querySelector(".failureActions") || failure);
    (action.isConnected ? action : detailsButton).focus({ preventScroll: true });
  }
  function frameBlocked(event) {
    if (
      event.disposition !== "enforce" ||
      event.effectiveDirective !== "frame-src" ||
      !frame ||
      !current
    )
      return;
    // Only the active movie/episode frame is mounted by this dialog.
    if (
      document.querySelectorAll("iframe").length === 1 &&
      event.target === document
    )
      failed();
  }

  const tools = mountPlayback(t, null, {
    upcoming,
    qualitySources: () => filteredTV ? tvSources.flatMap((item, index) => {
      if (item.id === tvActive || item.track !== tvAudio || !item.audio.includes(item.track) ||
          !Array.isArray(item.levels) || item.levels.length > 32 ||
          !item.levels.every(n => n==="2k" || Number.isInteger(n) && n >= 100 && n <= 8640)) return [];
      return [{
        id: item.id, name: index ? "Backup " + index : "Server 1",
        audio: item.track, levels: item.levels, auto: item.auto === true,
      }];
    }) : [],
    switchQuality(id, audio, quality) {
      if (!filteredTV || !frame || tvPending !== undefined || id === tvActive) return false;
      const item = tvSources.find(source => source.id === id);
      if (!item || audio !== tvAudio || item.track !== audio || !item.audio.includes(audio) ||
          !(quality === "auto" ? item.auto === true : item.levels?.includes(quality))) return false;
      switchTV(id, audio, false, quality);
      return true;
    },
    finished: () => ended,
    manual: () => manual,
    prefer,
    stop: () => stop.click(),
    restart: () => show(current),
    canSeek: () =>
      server === playbackServers[4] ||
      (!window.weeProtected &&
        [playbackServers[0], playbackServers[2], playbackServers[3]].includes(
          server,
        )),
    seek(position, duration) {
      if (server === playbackServers[4]) return cineCommand("seek", [position]);
      checkpoint(t, position, duration, code());
      show(current);
    },
  });

  let started=false,recentPosition,lastStall=0;
  const sourceId=()=>filteredTV?10+(tvPending??tvActive??0):playbackServers.indexOf(server)+1;
  function savePosition(){
    if(!ended && recentPosition && recentPosition.episode===code())
      checkpoint(t,recentPosition.position,recentPosition.duration,code());
  }
  function report(data) {
    if (!data || typeof data !== "object" || !current) return;
    const position = Number(data.currentTime ?? data.time),
      duration = Number(data.duration);
    if(Number.isFinite(duration)&&position>0&&position<=duration){
      if(!started && (data.playing===true||data.event==="play"||data.event==="timeupdate")){
        playerPlus.note(sourceId(),"started");started=true;
      }
      if(started && data.playing && data.buffer===0 && recentPosition?.position===position && Date.now()-lastStall>15000){
        playerPlus.note(sourceId(),"stalled");lastStall=Date.now();
      }
      recentPosition={position,duration,episode:code()};
    }
    tools.sync(position, duration);
    // Metadata and pause messages can precede usable video. Shield has an
    // explicit ready event. Advancing playback is also sufficient on older TVs.
    if (Number.isFinite(duration) && duration > 0 &&
        (!filteredTV || (data.playing === true && position > 0))) confirmed();
    if (
      Number.isFinite(position) &&
      Number.isFinite(duration) &&
      duration > 0 &&
      position <= duration &&
      position > 0 &&
      (Date.now() - lastPoint >= 8000 ||
        data.playing === false ||
        data.event === "pause")
    ) {
      lastWritten = checkpoint(t, position, duration, code());
      lastPoint = Date.now();
    }
  }
  let ended = false;
  function finished() {
    if (ended) return;
    screen.playbackUI.updatePlaying(false);
    clearStartup();
    ended = true;
    clock.pause();
    checkpoint(t, 0, 0, code(), true);
    note.textContent = "Finished";
    if(companion.ended(screen))return;
    if (!manual && next && !next.disabled) countdown(next, upcoming());
  }
  function cineCommand(command, args = []) {
    frame?.contentWindow?.postMessage(
      { type: "cinesrc:command", command, args },
      server.origin,
    );
  }
  function message(e) {
    if (!filteredTV && e.data === "wee:frame-ready" && window.weeClient?.frameCheck &&
        frame && e.source === frame.contentWindow &&
        (e.origin === server.origin || e.origin === server.nested)) {
      clearTimeout(loadTimer);
      return;
    }
    if (filteredTV) {
      if (!frame || e.source !== frame.contentWindow || e.origin !== "null") return;
      if (e.data?.type === "wee:tv-check" && e.data.path === current) {
        const owner = frame;
        const respond = () => {
          if (frame === owner && owner.isConnected)
            sendIdentity(owner);
        };
        if (expectedSeconds) respond();
        else reference.then(respond);
        return;
      }
      if (e.data?.type === "wee:tv-wrong-path" && e.data.path === current && !tvSources.length)
        return wrongVersion();
      if (e.data?.type === "wee:tv-mismatch" && e.data.path === current) {
        const id = e.data.id;
        if (id === (tvPending ?? tvActive) && tvSources.some(s => s.id === id))
          wrongVersion(id, false, e.data.more === true);
        return;
      }
      if (e.data?.type === "wee:tv-sources") return showTVSources(e.data);
      if (e.data?.type === "wee:tv-changing") {
        if (playableHere) beginStartup();
        clearStartup();
        clock.pause();
        note.textContent = "Changing quality…";
        watchStart(8000);
        return;
      }
      if (e.data?.type === "wee:tv-unavailable") {
        const { id, path, more, reason } = e.data;
        if (path && path !== current) return;
        if (id !== undefined) {
          if (path !== current || id !== (tvPending ?? tvActive) || !tvSources.some(s => s.id === id)) return;
          if (more === true && playbackPrefs().fallback) return switchTV(id, tvAudio, true);
        }
        return failed(true, false, false, reason === "network" ? "network" : "unavailable");
      }
      if (e.data?.type === "wee:tv-error") {
        if (e.data.path && e.data.path !== current) return;
        return failed(false, false, false, e.data.reason);
      }
      if (e.data?.type === "wee:tv-ready") {
        if (e.data.path && e.data.path !== current) return;
        if (tvPending !== undefined && tvActive !== tvPending) return;
        tvPending = undefined;
        confirmed();
        note.textContent = "";
        return;
      }
      if (tvPending !== undefined) return;
      if (e.data?.type !== "wee:state" || typeof e.data.playing !== "boolean") return;
    }
    if (
      frame &&
      e.source === frame.contentWindow &&
      e.origin === server.origin &&
      server === playbackServers[4] &&
      e.data?.type !== "wee:state"
    ) {
      if (typeof e.data?.type === "string" && e.data.type.startsWith("cinesrc:") && conflict(e.data)) return;
      switch (e.data?.type) {
        case "cinesrc:ready":
          cineCommand("setPlaybackRate", [playbackPrefs().rate]);
          break;
        case "cinesrc:play":
          screen.playbackUI.updatePlaying(true);
          clearStartup();
          ended = false;
          cancelCountdown();
          clock.start();
          note.textContent = "Playing";
          break;
        case "cinesrc:pause":
          screen.playbackUI.updatePlaying(false);
          clock.pause();
          note.textContent = "Paused";
          break;
        case "cinesrc:seeked":
        case "cinesrc:timeupdate":
          if (!ended) report(e.data);
          break;
        case "cinesrc:ended":
          finished();
          break;
        case "cinesrc:error":
          failed();
          break;
      }
      return;
    }
    if (
      frame &&
      e.source === frame.contentWindow &&
      e.origin === server.origin &&
      (server === playbackServers[2] || server === playbackServers[3]) &&
      e.data?.type !== "wee:state"
    ) {
      let msg = e.data;
      if (typeof msg === "string" && msg.length < 4096) {
        try {
          msg = JSON.parse(msg);
        } catch {
          return;
        }
      }

      if (server === playbackServers[3] && msg?.type === "MEDIA_DATA") {
        const item = msg.data?.[id];
        if (
          !item ||
          String(item.id) !== id ||
          item.type !== (tv ? "tv" : "movie")
        )
          return;
        if (tv && [item.season, item.episode].join(":") !== code()) return;
        const pos = item.progress?.watched,
          total = item.progress?.duration;
        if (conflict({duration:total, title:item.title, imdb_id:item.imdb_id, year:item.year})) return;
        if (
          !ended &&
          Number.isFinite(pos) &&
          pos > 0 &&
          Number.isFinite(total) &&
          total >= pos
        )
          report({ currentTime: pos, duration: total });
        return;
      }
      if (msg?.type !== "PLAYER_EVENT") return;
      const evt = msg.data;
      if (conflict(evt)) return;
      if (evt?.event === "error") return failed();
      if (evt?.event === "ended") {
        finished();
        return;
      }
      if (evt?.event === "play") {
        screen.playbackUI.updatePlaying(true);
        clearStartup();
        ended = false;
        cancelCountdown();
        clock.start();
      }
      if (evt?.event === "pause") {
        clock.pause();
        screen.playbackUI.updatePlaying(false);
      }
      if (["play", "pause", "timeupdate"].includes(evt?.event)) report(evt);
      return;
    }
    if (
      frame &&
      (filteredTV || e.origin === server.origin || e.origin === server.nested) &&
      e.data?.type === "wee:state"
    ) {
      let source = e.source;
      try {
        for (
          let i = 0;
          i < 4 && source && source !== window;
          i++, source = source.parent
        ) {
          if (source === frame.contentWindow) {
            if (e.data.failed === true) return failed();
            if (conflict(e.data)) return;
            // Opaque frames have no addressable target origin. Only send media
            // commands to this specific frame, never credentials or user data.
            const peer = filteredTV ? {data:e.data, source:e.source, origin:"*"} : e;
            tools.attach(peer);
            if (e.data.ended) {
              finished();
              return;
            }
            if (e.data.playing && ended) {
              ended = false;
              cancelCountdown();
            }
            if (canResume && e.data.playing === true && e.data.duration > 60) {
              canResume = false;
              const point = progress(t);
              if (
                point &&
                !point.done &&
                point.episode === code() &&
                point.position > 3 &&
                Math.abs(point.duration - e.data.duration) < 3 &&
                e.data.currentTime < 4
              ) {
                e.source.postMessage(
                  { type: "wee:resume", position: point.position },
                  peer.origin,
                );
                lastPoint = Date.now();
              }
            }
            report(e.data);
            if (e.data.playing === true) clock.start();
            else clock.pause();
            note.textContent = e.data.playing === true ? "Playing" : "";
            return;
          }
        }
      } catch {}
      return;
    }
    if (
      !frame ||
      server !== playbackServers[0] ||
      e.source !== frame.contentWindow ||
      e.origin !== server.origin
    )
      return;
    if (conflict(e.data)) return;
    report(e.data);
    switch (e.data?.type) {
      case "vidzee:play":
        screen.playbackUI.updatePlaying(true);
        clearStartup();
        ended = false;
        cancelCountdown();
        clock.start();
        note.textContent = "Playing";
        break;
      case "vidzee:error":
        return failed();
      case "vidzee:pause":
        screen.playbackUI.updatePlaying(false);
        clock.pause();
        note.textContent = "Paused";
        break;
      case "vidzee:ended":
        finished();
        break;
    }
  }
  document.addEventListener("securitypolicyviolation", frameBlocked);
  window.addEventListener("message", message);
  disposePlayer = () => {
    document.removeEventListener("securitypolicyviolation", frameBlocked);
    clock.pause();
    version++;
    window.removeEventListener("message", message);
    clearStartup();
    closeBackupMenu();
    tools.dispose();
    frame?.remove();
    frame = null;
  };

  const stop = $("#shieldStop"),
    retry = $("#retry");
  const sourceBar = screen.parentElement.querySelector(".serverBar");
  const triedTV = new Set();
  let tvSources = [], tvActive, tvAudio, tvPending;
  function conflict(data) {
    if (Number.isFinite(data?.duration) && data.duration > 0) reportedDuration = data.duration;
    if (!playerPlus.wrongMedia(current, data, expected) &&
        !playerPlus.wrongLength(expectedSeconds, reportedDuration)) return false;
    wrongVersion(tvPending ?? tvActive);
    return true;
  }
  function resetTV() {
    if (!protectedStart) return;
    tvSources = [];
    tvActive = tvAudio = tvPending = undefined;
    triedTV.clear();
    sourceBar.replaceChildren();
    sourceBar.hidden = true;
    $("#shieldState").parentElement.title = $("#shieldState").textContent = activeLabel();
  }
  resetTV();
  function switchTV(id, audio, automatic = false, quality, restart = false) {
    if (!frame || rejectedTV.has(id) || !tvSources.some((item) => item.id === id)) return;
    reportedDuration = 0;
    if (!automatic || playableHere) beginStartup();
    if (!automatic) triedTV.clear();
    savePosition();
    beginCopy();
    started=false;canResume=true;
    triedTV.add(id);
    tvPending = id;
    wrongTitle.hidden = true;
    clearStartup();
    clock.pause();
    note.textContent = "Switching source…";
    const loading = frame;
    watchStart(5800);
    hintTimer = setTimeout(offerHelp, 3200);
    loading.contentWindow.postMessage({ type: "wee:tv-select", id, audio, quality, restart }, "*");
  }
  function showTVSources({ list, active, audio }) {
    // Only numeric choices and known audio labels cross the sandbox boundary.
    if (!Array.isArray(list) || !list.length || list.length > 3 ||
        list.some((item, i) => ![0, 1, 2].includes(item?.id) ||
          (i && list[i - 1].id >= item.id) ||
          !Array.isArray(item.audio) || item.audio.length > 7 || !item.audio.length ||
          !item.audio.every((name) => ["Original", "English", "Hindi", "Tamil", "Telugu", "Malayalam", "Kannada"].includes(name)))) return;
    const selected = list.find((item) => item.id === active);
    if (!selected?.audio.includes(audio) || (tvPending !== undefined && active !== tvPending)) return;
    const menu = list;
    list = list.filter(item => !rejectedTV.has(item.id));
    if (rejectedTV.has(active)) return;
    tvSources = list;
    tvActive = active;
    tvAudio = audio;
    wrongTitle.hidden = false;
    triedTV.add(active);
    const focused = sourceBar.contains(document.activeElement) ? document.activeElement.dataset.tvChoice : null;
    sourceBar.replaceChildren();
    if (list.length > 1 || rejectedTV.size) list.forEach(({ id, max }) => {
      const index = menu.findIndex(item => item.id === id);
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.tvChoice = String(id);
      button.textContent = index ? "Backup " + index : "Server 1";
      if (Number.isInteger(max) && max >= 100 && max <= 8640) {
        button.dataset.resolution = max === 2160 ? "4K" : max + "p";
        button.title = "Source listed up to " + max + "p";
      }
      button.setAttribute("aria-pressed", String(id === active));
      button.onclick = () => {
        if (id !== (tvPending ?? tvActive)) switchTV(id, tvAudio);
      };
      sourceBar.append(button);
    });
    if (selected.audio.length > 1) {
      const select = document.createElement("select");
      select.dataset.tvChoice = "audio";
      select.setAttribute("aria-label", "Audio language");
      for (const name of selected.audio) select.add(new Option("Audio · " + name, name));
      select.value = audio;
      select.onchange = () => switchTV(active, select.value);
      sourceBar.append(select);
    }
    sourceBar.hidden = !sourceBar.childElementCount;
    if (focused) Array.from(sourceBar.children).find((el) => el.dataset.tvChoice === focused)?.focus({preventScroll:true});
    const index = menu.indexOf(selected);
    $("#shieldState").parentElement.title = $("#shieldState").textContent = (index ? shieldName() + " · Backup " + index : shieldLabel()) +
      (selected.audio.length === 1 && !["Original","English"].includes(audio) ? " · " + audio : "");
  }
  const protect = $("#enableTVShield");
  if (protect) protect.onclick = () => {
    setTVShield(true);
    if (tv && code()) writePref(pref, code());
    embedPlayer(t);
  };
  const choices = screen.parentElement.querySelectorAll("[data-server]");
  for (const button of choices) {
    button.onclick = () => {
      const value = button.dataset.server;
      if (!available.includes(+value)) return;
      savePlayback({ ...playbackPrefs(), server: value });
      $(".cinema [data-pref=server]").value = value;
      prefer(value);
    };
  }
  stop.onclick = () => {
    frame?.remove();
    frame = null;
    show(current, true);
  };
  function show(path, stopped = false, keepAttempts = false) {
    savePosition();
    recentPosition=null;started=false;
    closeCast();
    if (!keepAttempts) closeBackupMenu();
    clearStartup();
    resetTV();
    if (!keepAttempts) {
      beginStartup();
      attempted.clear();
      rejectedTV.clear();
      mismatched = false;
    }
    reportedDuration = 0;
    ended = false;
    attempted.add(server);
    markServer();
    cancelCountdown();
    lastPoint = 0;
    canResume = true;
    clock.pause();
    current = path;
    beginCopy();
    wrongTitle.hidden = stopped || filteredTV;
    if (stopped) {
      tools.start("");
      stop.hidden = retry.hidden = true;
      note.textContent = "Player stopped";
      const stoppedNotice=document.createElement("div");
      stoppedNotice.className="guardNotice";
      stoppedNotice.innerHTML='<button id="resumePlayer" class="primary">Restart player</button>';
      screen.playbackUI.replace(stoppedNotice);
      $("#resumePlayer").onclick = () => show(current);
      return;
    }
    tools.start(code());
    // Vidzee requires a standard iframe in a locked-down native WebView.
    $("#shieldState").parentElement.title = $("#shieldState").textContent = activeLabel();
    retry.hidden = stop.hidden = false;
    expectedSeconds = savedRuntime(t, path);
    const url = filteredTV ? tvPlayerURL(path) : playerURL(server, path, expected.imdb);
    const language = playbackPrefs().language;
    if (server === playbackServers[0] && /^[a-z]{2}$/.test(language))
      url.searchParams.set("lang", language);
    const savedPoint = progress(t);
    if (
      savedPoint &&
      !savedPoint.done &&
      savedPoint.episode === code() &&
      !playerPlus.wrongLength(expectedSeconds, savedPoint.duration) &&
      savedPoint.position > 3
    ) {
      const time = Math.floor(savedPoint.position);
      if (server === playbackServers[4]) {
        url.searchParams.set("t", time);
        url.searchParams.set("continueprompt", "false");
      } else if (server === playbackServers[0] || server === playbackServers[3])
        url.searchParams.set("startAt", time);
      else if (server === playbackServers[2])
        url.searchParams.set("progress", time);
    }
    if (!window.weeProtected && t.genres) {
      rememberOpening(t);
      lastWritten = checkpoint(t, 0, 0, code());
    }
    frame = document.createElement("iframe");
    if (backupSheet) frame.inert = true;
    frame.title = t.title + " · " + serverLabel(server);
    frame.allow =
      "autoplay; fullscreen; picture-in-picture; encrypted-media; camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'; clipboard-write 'none'";
    frame.allow +=
      "; display-capture 'none'; usb 'none'; serial 'none'; hid 'none'; accelerometer 'none'; gyroscope 'none'; publickey-credentials-get 'none'; browsing-topics 'none'";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin";
    if (filteredTV) {
      frame.setAttribute("sandbox", "allow-scripts");
      frame.referrerPolicy = "no-referrer";
      frame.allow = "autoplay *; fullscreen *; picture-in-picture *; camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'; clipboard-write 'none'; display-capture 'none'";
    } else if (!nativeFrames || server !== playbackServers[0])
      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-presentation",
      );
    frame.src = url.href;
    const loading = frame;
    reference = playbackReference(path).then(data => {
      if (!data || loading !== frame || current !== path || !screen.isConnected) return;
      expectedSeconds = data.seconds;
      if (data.imdb) expected.imdb = data.imdb;
      if (filteredTV) sendIdentity(loading);
      if (playerPlus.wrongLength(expectedSeconds,reportedDuration)) wrongVersion(tvPending ?? tvActive);
    });
    const onError = () => {
      if (frame === loading) failed(false, false, false, "network");
    };
    if (filteredTV) watchStart(6700);
    else loadTimer = setTimeout(() => {
      if (frame === loading) failed(true);
    }, 11000);
    hintTimer = setTimeout(offerHelp, filteredTV ? 3200 : 6500);
    loading.addEventListener("error", onError, { once: true });
    note.textContent = "Starting player…";
    frame.addEventListener(
      "load",
      () => {
        if (frame !== loading) return;
        if (filteredTV) {
          // Any further document navigation leaves the video-only surface.
          loading.addEventListener("load", () => {
            if (frame === loading) failed();
          }, { once: true });
          return;
        }
        clearTimeout(loadTimer);
        if (window.weeClient?.frameCheck) {
          // Never put IDs, credentials or playback state in this liveness probe.
          loadTimer = setTimeout(onError, 3500);
          loading.contentWindow.postMessage("wee:frame-check", "*");
        }
        if (
          note.textContent === "Starting player…" ||
          note.textContent.endsWith("Trying " + serverLabel(server) + "…")
        )
          note.textContent = "";
      },
      { once: true },
    );
    screen.playbackUI.replace(frame);
  }
  // Retrying a backup must not send the next failure back to an already failed server.
  retry.onclick = () =>
    current ? show(current, false, !!frame && !!alternate()) : embedPlayer(t);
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
    if (window.weeProtected) window.weeEpisode(s + ":" + e);
    next.disabled = manual
      ? e >= 99999
      : episode.selectedIndex === episode.length - 1 &&
        season.selectedIndex === season.length - 1;
    tools.updatePreview();
    const path = "tv/" + id + "/" + s + "/" + e;
    if (current !== path) show(path, !!$("#resumePlayer"));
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
    tools.updatePreview();
    episode.innerHTML = "<option>Loading episodes…</option>";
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
    seasonEpisodes = episodes;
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
      season.onchange();
    }
  };
  episode.onchange = play;
  season.onchange = () => {
    show("tv/" + id + "/" + season.value + "/1", !!$("#resumePlayer"));
    loadSeason();
  };
  // Start in the user's selection event. Populate menus separately so a
  // slow metadata request can't delay playback or reload the same episode.
  show("tv/" + id + "/" + initialSeason + "/" + initialEpisode);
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
    `<div class="body"><h3>${esc(t.title)}</h3>${video && location.protocol !== "file:" ? `<iframe sandbox="allow-scripts allow-same-origin allow-presentation" allowfullscreen allow="autoplay; encrypted-media; camera 'none'; microphone 'none'; geolocation 'none'" title="${t.full ? "Film" : "Trailer"}" src="https://www.youtube-nocookie.com/embed/${video}?autoplay=1"></iframe>` : ""}<div class="buttons">${external(video ? "https://www.youtube.com/watch?v=" + video : link, video ? "Play on YouTube" : "Find trailer on YouTube")}<button class="secondary" data-detail="${t.id}">Back to details</button></div></div>`,
  );
}
function historyPanel() {
  const history = watched();
  openDialog(
    `<div class="body"><h2>Watch history</h2><p>Removing a title also removes its watch time and genre counts.</p><div class="historyList">${history.map((x, i) => `<div><span>${esc(x.title)}</span><button data-remove="${i}" aria-label="Remove ${esc(x.title)}">Remove</button></div>`).join("") || "<p>No titles watched yet.</p>"}</div><button id="backProfile" class="secondary">Back to profile</button></div>`,
  );
  $("#backProfile").onclick = profile;
  for (const b of modal.querySelectorAll("[data-remove]"))
    b.onclick = () => {
      recordView(history[+b.dataset.remove], true);
      historyPanel();
    };
}
function profile() {
  openDialog(
    `<div class="body"><h2>${user ? "Your account" : "Welcome to WeeMovies"}</h2><button id="switchViewer">${avatar(viewer)}<span><b>${esc(viewer.name)}</b><small>${viewer.kids ? "Kids · " : ""}Switch or add profiles</small></span>${icon("right", 18)}</button><button id="receiveTitle">Receive a title</button><div id="account"></div>
  <section class="marketSettings">
   <h3>Movies & TV shows</h3>
   <p>Choose where you watch and the original language of the titles you want to see.</p>
   <div><label>Viewing region<select id="region">${choices(countryOptions, region)}</select></label>
   <label>Original language<select id="catalogLanguage">${choices({ "": "Any language", ...languages }, preferredLanguage)}</select></label></div>
   <small role="status" id="marketStatus"></small>
  </section>
  ${stats()}<button class="primary" data-page="My List">My List (${saved.length})</button></div>`,
  );
  modal
    .querySelector(".body")
    .insertAdjacentHTML(
      "beforeend",
      '<button id="historyButton" class="secondary" data-page="Recently Watched">Recently Watched</button>',
    );

  const settings = document.createElement("button");
  settings.className = "appSettings";
  settings.textContent = "App settings · " + shieldLabel();
  settings.onclick = installPanel;
  modal.querySelector(".body").append(settings);
  $("#switchViewer").onclick = profilePicker;
  $("#receiveTitle").onclick = receiveScreen;
  const prefs = playerPreferences(modal.querySelector(".body"));
  modal.querySelector(".marketSettings").after(prefs);
  studio.profileTools(prefs);
  accountPanel();
  $("#region").onchange = (e) => {
    writePref("vantaRegion", e.target.value);
    changeMarket(e.target.value, preferredLanguage);
  };
  updateMarketControls();
  $("#catalogLanguage").onchange = (e) => {
    writePref("vantaLanguage", e.target.value);
    changeMarket(region, e.target.value);
  };
}

$("#profile").onclick = profile;
$("#search").innerHTML = icon("search", 21) + "<span>Search</span><kbd>/</kbd>";
function openSearch() {
  if (page !== "Search") render("Search");
  else if (television()) {
    window.scrollTo(0, 0);
    $(".query input")?.focus();
  } else weeBack();
}
$("#search").onclick = openSearch;
window.addEventListener("wee:search", () => {
  if (television() && !frontDialog() && !window.weeProtected) openSearch();
});

// TV air mice send mouse events. Leave touch scrolling and remote clicks native.
let shelfDrag = null;
document.addEventListener("pointerdown", (e) => {
  if (!television() || e.pointerType !== "mouse" || e.button !== 0 || frontDialog()) return;
  const row = e.target.closest(".rail, .categories");
  if (!row || row.scrollWidth <= row.clientWidth) return;
  shelfDrag = {row, id:e.pointerId, x:e.clientX, y:e.clientY, left:row.scrollLeft};
});
document.addEventListener("dragstart", (e) => {
  if (shelfDrag?.row.contains(e.target)) e.preventDefault();
});
document.addEventListener("pointermove", (e) => {
  const drag = shelfDrag;
  if (!drag || drag.id !== e.pointerId) return;
  if (!(e.buttons & 1) || !drag.row.isConnected) return endShelfDrag();
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moving) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
    drag.moving = Math.abs(dx) > Math.abs(dy) ? "row" : "page";
    drag.top = window.scrollY;
    drag.row.setPointerCapture(e.pointerId);
    drag.row.classList.add("dragging");
  }
  if (drag.moving === "row") drag.row.scrollLeft = drag.left - dx;
  else window.scrollTo(0, drag.top - dy);
});
function endShelfDrag(e) {
  const drag = shelfDrag;
  if (!drag || (e?.pointerId != null && e.pointerId !== drag.id)) return;
  shelfDrag = null;
  drag.row.classList.remove("dragging");
  if (!drag.moving || e?.type !== "pointerup") return;
  // Some TV browsers synthesize a click on the button even after capture.
  const suppress = click => {
    if (!click.detail || !drag.row.contains(click.target)) return;
    click.preventDefault();
    click.stopImmediatePropagation();
  };
  window.addEventListener("click", suppress, true);
  setTimeout(() => window.removeEventListener("click", suppress, true), 0);
}
window.addEventListener("pointerup", endShelfDrag, true);
window.addEventListener("pointercancel", endShelfDrag, true);
window.addEventListener("blur", endShelfDrag);
let swipe;
hero.addEventListener(
  "touchstart",
  (e) => {
    swipe = e.touches.length === 1 ? e.touches[0] : null;
  },
  { passive: true },
);
hero.addEventListener(
  "touchend",
  (e) => {
    if (!swipe || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - swipe.clientX,
      dy = e.changedTouches[0].clientY - swipe.clientY;
    swipe = null;
    if (
      features.length &&
      Math.abs(dx) > 65 &&
      Math.abs(dx) > 2 * Math.abs(dy)
    ) {
      changeFeature(slide + (dx < 0 ? 1 : -1));
    }
  },
  { passive: true },
);
document.addEventListener("keydown", (e) => {
  if (
    frontDialog() ||
    window.weeProtected ||
    e.target.matches("input,textarea,select")
  )
    return;
  if (
    e.key === "/" ||
    ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
  ) {
    e.preventDefault();
    if (page === "Actors" && $("#actorScreen input"))
      $("#actorScreen input").focus();
    else render("Search");
  }
});

modal.addEventListener("cancel", (e) => {
  if (modal.querySelector("#screen")?.playbackUI?.back()) {
    e.preventDefault();
    return;
  }
  if (closeCast()) {
    e.preventDefault();
    return;
  }
  if (modal.classList.contains("theatre")) {
    e.preventDefault();
    weeBack();
  }
});
modal.onclose = () => {
  // A queued close event may arrive after the next player has opened.
  if (modal.open) return;
  stopRoom();
  if (window.weeProtected) window.weeClose();
  stopPlayer();
  modal.querySelector("#screen")?.playbackUI?.dispose();
  modal.innerHTML = "";
  if (refreshAfterPlay) {
    refreshAfterPlay = false;
    refreshWatching();
  }
  studio.refocus();
};
function closeOutside(e) {
  const dialog = e.currentTarget;
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    dialog.close();
}
modal.onclick = closeOutside;
document.addEventListener("click", (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  let d = b.dataset;
  if ("return" in d) {
    weeBack();
    return;
  }
  if ("top" in d) window.scrollTo({ top: 0, behavior: reducedEffects() ? "instant" : "smooth" });
  if ("market" in d) profile();
  if ("refreshMarket" in d) loadCharts();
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
      behavior: reducedEffects() ? "instant" : "smooth",
    });
  }
  if ("random" in d) {
    surprise();
    return;
  }
  if (d.page) {
    frontDialog()?.close();
    if (d.page === "Actors")
      visitActors(
        null,
        b.hasAttribute("data-actor-search")
          ? $(".query input")?.value.trim().slice(0, 100) || ""
          : "",
      );
    else render(d.page);
  }
  if ("close" in d) b.closest("dialog")?.close();
  if (d.slide !== undefined) changeFeature(+d.slide);
  if (d.shift !== undefined) changeFeature(slide + Number(d.shift));
  if (d.quickplay) {
    quickPlay(titles.get(d.quickplay));
    return;
  }
  if (d.detail) {
    if (window.weeProtected) modal.close();
    else details(titles.get(d.detail));
  }
  if (d.play) playTitle(titles.get(d.play));
  if (d.embed) startEmbed(titles.get(d.embed));
  if (d.choose) {
    if (!b.closest(".titleBody")) details(titles.get(d.choose));
    const panel = frontDialog();
    const tab = panel.querySelector(".detailTabs button:nth-child(2)");
    tab.click();
    tab.focus({ preventScroll: true });
    panel.scrollTop +=
      tab.getBoundingClientRect().top - panel.getBoundingClientRect().top - 64;
  }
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
        if (c.dataset.detail === t.id) {
          const box = c.querySelector(".poster");
          box.querySelector("b")?.remove();
          if (has(t)) box.insertAdjacentHTML("beforeend", "<b>✓</b>");
        }
      });
  }
});
window.onscroll = () => $("header").classList.toggle("solid", scrollY > 40);
let disposePlayer;
function stopPlayer() {
  cancelCountdown();
  disposePlayer?.();
  disposePlayer = null;
}
function addFilePicker(t, container, panel = modal) {
  const chooser = document.createElement("input");
  chooser.type = "file";
  chooser.accept = "video/mp4,video/webm,video/ogg,.m4v,.mkv";
  chooser.multiple = series(t);
  const button = document.createElement("button");
  button.className = "files";
  button.textContent = series(t)
    ? "Play my episode files"
    : "Play my video file";
  button.insertAdjacentHTML("afterbegin", icon("monitor", 16));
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
  if (container) {
    container.append(button);
    return;
  }
  const area = document.createElement("div");
  area.className = "local";
  area.append(button);
  if (series(t))
    area.insertAdjacentHTML(
      "beforeend",
      "<small>Select multiple files named S01E01, S01E02, etc. to group them by season.</small>",
    );
  panel.querySelector(".overview > p").after(area);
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
  openDialog(`<article class="cinema localPlayer">
 <div class="filmhead"><button id="backTitle" aria-label="Back to details">${icon("left", 22)}</button><h2>${esc(t.title)}</h2></div>
 <div id="screen"></div>
 <div class="playerDeck"><div class="playerFooter"><div class="transport"><button id="restart" aria-label="Start over" title="Start over">${icon("retry",19)}</button></div></div>
 <div id="feedback" role="status"></div>
 ${series(t) ? `<div class="episodeControls"><div class="selectors"><select id="season" aria-label="Season">${[...new Set(tracks.map((x) => x.season))].map((n) => `<option value="${n}">Season ${n}</option>`).join("")}</select><select id="episode" aria-label="Episode"></select></div><button id="next" title="Play next episode" aria-label="Play next episode">${icon("nextEpisode",18)}<span>Next episode</span></button></div>` : ""}
 <small class="mediaCredit">${local ? "Local playback · Files stay on this device." : "Internet Archive · Public domain selection"}</small></div>
 </article>`);
  $("#backTitle").onclick = () => details(t);
  installCast(local ? null : t, () =>
    series(t) ? tracks[index].season + ":" + tracks[index].episode : "",
  );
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
    closeCast();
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
    video.setAttribute("x-webkit-airplay", "allow");
    video.setAttribute("aria-label", t.title + " " + (track.name || ""));
    $("#screen").playbackUI.replace(video);
    const upcoming = () => {
      const item = tracks[n + 1];
      if (item) return episodeInfo(t, item.season, item.episode, item);
    };
    const tools = mountPlayback(t, video, { upcoming });
    tools.start(series(t) ? track.season + ":" + track.episode : "");
    msg.textContent = "Loading video…";
    const src = track.file ? URL.createObjectURL(track.file) : track.src;
    let last = 0;
    function save() {
      if (video.readyState >= 1 && video.currentTime > 0) {
        checkpoint(
          t,
          video.currentTime,
          video.duration,
          series(t) ? track.season + ":" + track.episode : "",
          video.ended || video.currentTime > video.duration - 3,
          !!local,
        );
        if (video.ended || video.currentTime > video.duration - 3)
          writePref(key, null, !!local);
        else writePref(key, String(video.currentTime), !!local);
      }
    }
    video.onloadedmetadata = () => {
      if (resume > 3 && resume < video.duration - 3) video.currentTime = resume;
      msg.textContent = "";
    };
    const clock = viewingClock(t);
    video.onwaiting = video.onseeking = () => clock.pause();
    video.onplaying = () => {
      cancelCountdown();
      clock.start();
      writePref(lastKey, trackKey(track), !!local);
      msg.textContent = "";
    };
    video.ontimeupdate = () => {
      if (Date.now() - last > 12000) {
        save();
        last = Date.now();
      }
    };
    video.onpause = () => {
      clock.pause();
      save();
    };
    video.onended = () => {
      clock.pause();
      save();
      if(companion.ended(video.closest("#screen")))return;
      if (index + 1 < tracks.length) countdown(next, upcoming());
    };
    video.onerror = () => {
      clock.pause();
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
      clock.pause();
      save();
      tools.dispose();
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
    video.play().catch(async (error) => {
      if (!video.isConnected || error.name !== "NotAllowedError") return;
      video.muted = true;
      try {
        await video.play();
        if (!video.isConnected) return;
        const sound = document.createElement("button");
        sound.textContent = "Turn sound on";
        sound.onclick = () => {
          video.muted = false;
          sound.remove();
        };
        video.onvolumechange = () => {
          if (!video.muted) sound.remove();
        };
        msg.replaceChildren(sound);
      } catch {
        video.muted = false;
        if (video.isConnected) msg.textContent = "Press play to start.";
      }
    });
  }
  load(index);
}

const db = !window.weeProtected
  ? window.supabase?.createClient(
      "https://ebrgwsdrdypsmosvmoqv.supabase.co",
      "sb_publishable_Sj6vlCQ1oDy-f4Zr8o_OMg_k__mRP_b",
    )
  : null;
let user = null,
  syncStatus = "",
  generation = 0,
  queue = Promise.resolve();

// Profiles use a separate key prefix within the owning account. The first
// profile retains all keys from earlier releases, including its device history.
const accountScope = () => (user ? "vanta:user:" + user.id + ":" : "");
const faces = [
  "#be253e",
  "#2863ae",
  "#137768",
  "#9c5826",
  "#7e48af",
  "#b53574",
];
const mainProfile = { id: "main", name: "Main", avatar: 0, kids: false };
let profiles = [mainProfile],
  viewer = mainProfile;
function loadProfiles() {
  try {
    const list = JSON.parse(
      localStorage.getItem(accountScope() + "profiles") || "[]",
    );
    profiles = list
      .filter(
        (p) =>
          p &&
          typeof p.name === "string" &&
          p.name.trim() &&
          Number.isInteger(p.avatar) &&
          faces[p.avatar] &&
          /^(main|[a-f0-9-]{36})$/.test(p.id),
      )
      .slice(0, 6);
  } catch {
    profiles = [];
  }
  if (!profiles.some((p) => p.id === "main")) profiles.unshift(mainProfile);
  viewer =
    profiles.find(
      (p) => p.id === localStorage.getItem(accountScope() + "active"),
    ) || profiles[0];
  $("#profile").innerHTML = avatar(viewer);
  $("#profile").title = "Account · " + viewer.name;
  document.body.classList.toggle("kids", !!viewer.kids);
}
const profilePrefix = () =>
  viewer.id === "main" ? "" : "person:" + viewer.id + ":";
function avatar(p) {
  const photo=p.id&&localStorage.getItem(accountScope()+"photo:"+p.id);
  if(photo&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))
    return '<img class="face stPhoto" alt="" src="'+photo+'">';
  return `<span aria-hidden="true" class="face face${p.avatar}" style="background:${faces[p.avatar]}"><i></i></span>`;
}
function profilePicker() {
  openDialog(
    `<div class="body picker"><h2>Who’s watching?</h2><div class="viewers">${profiles.map((p, i) => `<div><button data-viewer="${i}" aria-pressed="${p.id === viewer.id}">${avatar(p)}<b>${esc(p.name)}</b><small>${p.kids ? "Kids" : p.id === viewer.id ? "Watching now" : "Switch"}</small></button><button data-edit-viewer="${i}" aria-label="Edit ${esc(p.name)}">Edit</button></div>`).join("")}${profiles.length < 6 ? '<button id="addViewer"><span>+</span>Add profile</button>' : ""}</div><button class="secondary" id="accountBack">Back to account</button></div>`,
  );
  $("#accountBack").onclick = profile;
  $("#addViewer")?.addEventListener("click", () => editViewer());
  for (const b of modal.querySelectorAll("[data-viewer]"))
    b.onclick = () => studio.unlock(profiles[+b.dataset.viewer],()=>selectViewer(profiles[+b.dataset.viewer]));
  for (const b of modal.querySelectorAll("[data-edit-viewer]"))
    b.onclick = () => studio.unlock(profiles[+b.dataset.editViewer],()=>editViewer(+b.dataset.editViewer));
}
async function selectViewer(p) {
  const owner = accountScope();
  await queue;
  if (owner !== accountScope() || !p) return;
  localStorage.setItem(owner + "active", p.id);
  modal.close();
  await switchAccount(user ? { user } : null, true);
}
function editViewer(i) {
  const original = profiles[i],
    p = original || {
      id: crypto.randomUUID(),
      avatar: profiles.length % faces.length,
      name: "",
      kids: false,
    };
  openDialog(`<form class="body editViewer"><h2>${original ? "Edit profile" : "New profile"}</h2>
 <label>Profile name<input required maxlength="24" autocomplete="off" name="nickname" value="${esc(p.name)}"></label>
 <label>Photo on this device<input type="file" accept="image/jpeg,image/png,image/webp" name="photo"></label>
 <small class="photoNote" role="status">Choose an avatar below to use it instead of a photo.</small>
 <fieldset><legend>Choose an avatar</legend>${faces.map((_, n) => `<label><input type="radio" name="face" value="${n}" aria-label="Avatar ${n + 1}" ${p.avatar === n ? "checked" : ""}>${avatar({ avatar: n })}</label>`).join("")}</fieldset>
 ${!original ? '<label class="child"><input name="child" type="checkbox"> Kids profile</label>' : ""}
 <p>${p.kids || !original ? "Kids profiles browse Family and Kids titles. This is a browsing filter, not a parental lock." : "Each profile has its own list, preferences and history."}</p>
 <div class="buttons"><button class="primary" type="submit">Save profile</button><button class="secondary" type="button" id="cancelViewer">Cancel</button></div></form>`);
  $("#cancelViewer").onclick = profilePicker;
  const form = $(".editViewer");
  const photoKey=accountScope()+"photo:"+p.id,photo=form.elements.photo;
  let newPhoto,revision=0;
  form.querySelector("fieldset").onclick=()=>{
    revision++;newPhoto=null;photo.value="";
    form.querySelector(".photoNote").textContent="Using selected avatar";
    form.querySelector("[type=submit]").disabled=false;
  };
  photo.onchange=async()=>{
    const rev=++revision,file=photo.files[0],submit=form.querySelector("[type=submit]");
    if(!file)return;
    submit.disabled=true;
    const url=URL.createObjectURL(file);
    try{
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5000000)throw Error();
      const img=new Image();img.src=url;await img.decode();
      if(rev!==revision)return;
      const canvas=document.createElement("canvas"),size=Math.min(img.naturalWidth,img.naturalHeight);
      canvas.width=canvas.height=96;
      canvas.getContext("2d").drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,96,96);
      newPhoto=canvas.toDataURL("image/jpeg",.82);
      form.querySelector(".photoNote").textContent="Photo ready to save on this device";
    }catch{
      if(rev===revision){newPhoto=undefined;form.querySelector(".photoNote").textContent="Choose a JPG, PNG or WebP under 5 MB."}
    }finally{URL.revokeObjectURL(url);if(rev===revision)submit.disabled=false}
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = form.elements.nickname.value.trim();
    if (!name) {
      form.elements.nickname.focus();
      return;
    }
    const updated = {
      ...p,
      name,
      avatar: Number(form.elements.face.value),
      kids: original ? original.kids : form.elements.child.checked,
    };
    if(newPhoto)localStorage.setItem(photoKey,newPhoto);
    else if(newPhoto===null)localStorage.removeItem(photoKey);
    if (original) profiles[i] = updated;
    else profiles.push(updated);
    localStorage.setItem(accountScope() + "profiles", JSON.stringify(profiles));
    if (user) sendChanges({ profiles }, true);
    selectViewer(updated);
  };
}
function familyTitle(t) {
  return (
    t.genres.some((g) => g === "Family" || g === "Kids") &&
    !t.genres.some((g) =>
      ["Horror", "Crime", "Thriller", "War", "War & Politics"].includes(g),
    )
  );
}
function allowed(t) {
  return !viewer.kids || familyTitle(t);
}
function initViewer() {
  loadProfiles();
  saved = JSON.parse(readPref("vantaList") || "[]")
    .map(safeTitle)
    .filter((t) => t && allowed(t));
  titles.clear();
  for (const t of [...saved, ...catalog]) titles.set(t.id, t);
  const r = readPref("vantaRegion");
  region = regions.includes(r) ? r : defaultRegion;
  preferredLanguage = languagePreference(readPref("vantaLanguage"));
}

const scope = () => accountScope() + profilePrefix();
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
function sendChanges(changes, shared = false) {
  const id = user.id,
    gen = generation;
  const dirty = accountScope() + "pending";
  if (!shared && profilePrefix())
    changes = Object.fromEntries(
      Object.entries(changes).map(([k, v]) => [profilePrefix() + k, v]),
    );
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
    language: String(t.language || ""),
    poster: art(t.poster),
    back: art(t.back),
  };
}
function refreshLibrary() {
  saved = JSON.parse(readPref("vantaList") || "[]")
    .map(safeTitle)
    .filter((t) => t && allowed(t));
  const savedRegion = readPref("vantaRegion");
  changeMarket(
    regions.includes(savedRegion) ? savedRegion : defaultRegion,
    languagePreference(readPref("vantaLanguage")),
    false,
  );
  picks = [];
  lastPick = "";

  titles.clear();
  for (const t of [
    ...saved,
    ...catalog,
    ...otherTitles,
    ...live,
    ...Object.values(specials).flat(),
    ...(charts?.tv || []),
    ...(charts?.cinema || []),
  ])
    titles.set(t.id, t);
  pageCache.clear();
  if ($(".catalogPanel"))
    $(".catalogPanel").dispatchEvent(
      new CustomEvent("market", { detail: { langChanged: true } }),
    );
  else if (page === "Home") {
    feature();
    homeRows();
  } else render(page);
}
async function switchAccount(session, changed = false) {
  const incoming = session?.user || null;
  if (!changed && incoming?.id === user?.id) return;
  links.disconnect();
  const gen = generation + 1;
  if (modal.open) {
    stopPlayer();
    modal.close();
  }
  generation = gen;
  user = incoming;
  $("#profile").classList.toggle("signed", !!user);
  featuredPerson = 0;
  const priorKids = !!viewer.kids;
  loadProfiles();
  if (changed || !!viewer.kids !== priorKids) {
    if (actorRoute())
      history.replaceState(null, "", location.pathname + location.search);
    page = "Home";
    homeScroll = 0;
    homeOffsets = [];
    themeIndex = 0;
    charts = null;
    live = [];
    features = [];
    slide = 0;
    pageCache.clear();
    render("Home");
    loadCharts();
  }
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
    const pending = JSON.parse(
      localStorage.getItem(accountScope() + "pending") || "{}",
    );
    const records = {
      ...Object.fromEntries(data.map((r) => [r.item_key, r.value.data])),
      ...pending,
    };
    if (Array.isArray(records.profiles)) {
      localStorage.setItem(
        accountScope() + "profiles",
        JSON.stringify(records.profiles),
      );
      loadProfiles();
    }
    const prefix = profilePrefix();
    const rows = Object.fromEntries(
      Object.entries(records)
        .filter(([k]) =>
          prefix ? k.startsWith(prefix) : !k.startsWith("person:"),
        )
        .map(([k, v]) => [k.slice(prefix.length), v]),
    );
    if (prefix)
      localWrite(
        "weeHistory",
        JSON.stringify(
          Object.entries(rows)
            .filter(([k, v]) => k.startsWith("history:") && safeTitle(v))
            .map(([, v]) => v)
            .sort((a, b) => b.at - a.at),
        ),
      );
    const list = [];
    for (const [key, value] of Object.entries(rows)) {
      if (/^studio:(lists|list:[\w-]+|hide|previews|tonight|following|shared|days:[\w:-]+|note:t?\d+)$/.test(key) && typeof value==="string")
        localWrite(key,value);
      if (key.startsWith("title:") && value) list.push(value);
      if (
        (key === "vantaRegion" && regions.includes(value)) ||
        (key === "vantaLanguage" && validLanguage(value))
      )
        localWrite(key, value);

      if (key === "playback" && value)
        localWrite(key, JSON.stringify(cleanPlayback(value)));
      if (key === "favoritePeople" && Array.isArray(value))
        localWrite(key, JSON.stringify(value));
      if (/^resume:t?\d+$/.test(key))
        localWrite(key, value ? JSON.stringify(value) : null);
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
    await loadWatching(gen, rows.weeHistory);
    if (gen !== generation) return;
    studio.refreshShows();
    refreshWatching();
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
    if(television()&&!viewer.kids)area.insertAdjacentHTML("afterbegin",'<button class="secondary" data-tvlogin>Sign in with your phone</button>');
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
// A signed-in viewer can have different kids and region settings from the guest.
let profileReady = !db;
db?.auth.onAuthStateChange((event, session) => {
  setTimeout(async () => {
    await switchAccount(session);
    if (event === "INITIAL_SESSION") {
      profileReady = true;
      links.startInvite();
      if (location.hash.startsWith("#title/")) sharedLink();
    }
  }, 0);
});

let installPrompt = null,
  installedHere = false,
  awaitingInstall = false;
const packaged = () =>
  !!window.weeClient || /WeeMovies(App|TV)/.test(navigator.userAgent);
const standalone = () =>
  navigator.standalone ||
  matchMedia(
    "(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)",
  ).matches;
const tvBrowserMode = new URLSearchParams(location.search).get("tv") === "1";
const television = () =>
  window.weeClient?.platform === "tv" ||
  (!window.weeClient && tvBrowserMode) ||
  /WeeMoviesTV|Smart[ -]?TV|Android[ -]?TV|Google[ -]?TV|TV[ -]?Bro|Tizen|Web[0O]S|HbbTV|NetCast|Viera|BRAVIA|VIDAA|NetTV|\bAFT[A-Z0-9]+\b|Silk\/.*\bTV\b/i.test(navigator.userAgent);
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const constrainedHardware = () =>
  navigator.connection?.saveData ||
  navigator.deviceMemory <= 4 ||
  navigator.hardwareConcurrency <= 4;
const liteMode = () => motionPreference.matches || constrainedHardware() || television();
function setMotion() {
  const off = motionPreference.matches || constrainedHardware() || localStorage.weeLite === "yes";
  document.documentElement.classList.toggle("lite", off || television());
  // Keep TV focus instant. Only fade stills on displays with known headroom.
  document.documentElement.classList.toggle("tvFade", television() && navigator.hardwareConcurrency > 4 && !off);
}
motionPreference.addEventListener?.("change", setMotion);
function syncClient() {
  setMotion();
  document.body.classList.toggle("tv", television());
  $("#install").hidden = !!(
    installedHere ||
    packaged() ||
    window.weeProtected ||
    standalone()
  );
  const tag = $("#shieldState");
  if (tag) tag.textContent = shieldLabel();
}
syncClient();
window.addEventListener("weeclient", syncClient);
const releaseBase = "https://github.com/HOB32/MOV732/releases/latest/download/";

function updateInstallUI() {
  const button = $("#installNow");
  const ready =
    !!installPrompt && !packaged() && !standalone() && !installedHere;
  if (installedHere) $("#install").hidden = true;
  if (!button) return;
  button.hidden = !ready;
  $("#installSteps").hidden = ready || installedHere || awaitingInstall;
  $("#installStatus").textContent = installedHere
    ? "WeeMovies installed. Open it from your apps."
    : awaitingInstall
      ? "Confirm installation in your browser."
      : "";
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installedHere = false;
  updateInstallUI();
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installedHere = true;
  updateInstallUI();
});
async function installWebApp() {
  const request = installPrompt;
  if (!request || awaitingInstall) return;
  installPrompt = null;
  awaitingInstall = true;
  updateInstallUI();
  try {
    await request.prompt();
    await request.userChoice;
  } catch {
    // The event can expire. Keep the browser's own instructions available.
  } finally {
    awaitingInstall = false;
    updateInstallUI();
  }
}
function shieldLabel() {
  if (tvShield()) return shieldName() + " · Server 1";
  if (shieldReady()) return "Shield on";
  return window.weeClient
    ? "Network filtering only"
    : "Browser pop-up protection";
}
function installPanel() {
  const ua = navigator.userAgent;
  const ios =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const tv = television();
  const windows = /Windows NT/.test(ua) && !android;
  const settings = packaged() || standalone();
  const edge = /Edg\//.test(ua);
  const chrome = /Chrome\//.test(ua) && !edge;
  const steps = ios
    ? "In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>."
    : android
      ? "In Chrome, open <b>⋮</b>, choose <b>Add to Home screen</b>, then <b>Install</b>."
      : edge
        ? "In Edge, open <b>…</b> → <b>More tools</b> → <b>Apps</b> → <b>Install this site as an app</b>."
        : chrome
          ? "In Chrome, open <b>⋮</b> → <b>Cast, save and share</b> → <b>Install page as app</b>."
          : "Open this page in Chrome or Edge and choose the install icon in the address bar.";
  const web = `<section class="webInstall">
    <div><img src="assets/wee.svg" width="34" height="30" alt=""><h3>Install the web app</h3></div>
    <p>${android || ios ? "Add WeeMovies to your home screen." : "Launch WeeMovies in its own window."} Your browser handles installation and updates.</p>
    <button class="primary" id="installNow" hidden>${icon("down", 17)} Install WeeMovies</button>
    <p id="installSteps">${steps}</p><p id="installStatus" role="status"></p>
    <small>${tvShield() ? shieldName() + " is on for movies and episodes. No extension required." : shieldReady() ? "Shield is active in this browser." : "Browser pop-up protection is on. Embedded players can show ads."}</small>
  </section>`;
  const apk = `<details class="deviceOptions" ${tv ? "open" : ""}>
    <summary>Android &amp; Android TV · APK with Shield</summary>
    <div class="installGrid"><div class="nativeOption">
      <p>${tv ? "Use the remote or drag a row with a mouse. Press Up from the main menu to reach Search." : "Keep watching in a floating mini player on supported Android 8+ phones and tablets."}</p>
      <p>Signed APK for Android 7+ with an updated WebView. This download is outside Google Play. Android may show a security warning.</p>
      <a class="primary" href="${releaseBase}WeeMovies.apk">${icon("down", 17)} Download APK</a>
    </div><figure><img width="114" height="114" src="assets/install.png" alt="Open WeeMovies on your phone"><figcaption>Scan on your phone</figcaption></figure></div>
  </details>`;
  const exe = `<details class="deviceOptions"><summary>Windows with Shield · Unsigned EXE</summary>
    <div class="nativeOption"><p>Portable app for Windows 10 or 11 (64-bit) with Edge WebView2. SmartScreen may warn about an unknown publisher. If you see that warning, cancel and use the web app.</p>
    <a class="primary" href="${releaseBase}WeeMovies-Windows.exe">${icon("down", 17)} Download unsigned EXE</a></div></details>`;
  const status = tvShield()
    ? "Movies and episodes use the video-only player. Protected backups vary by title."
    : window.weeClient?.extension === true
      ? "The Shield extension is installed and active inside WeeMovies."
      : shieldReady()
        ? "Shield starts automatically with playback. No separate install is needed."
        : window.weeClient
          ? "Network blocking is active. Update Android System WebView to enable in-player filtering."
          : "Player pop-ups are restricted. Messages inside videos can still appear.";
  openDialog(`<div class="body installBody">
    <h2>${settings ? "App settings" : "Get WeeMovies"}</h2>
    ${settings ? `<h3>${shieldLabel()}</h3><p>${status}</p>` : tv ? "" : web}
    ${
      packaged()
        ? ""
        : `
      ${windows ? exe + apk : apk + exe}
      <details class="deviceOptions"><summary>Other devices</summary>
      ${ios ? "" : "<h3>iPhone &amp; iPad</h3><p>In Safari, tap Share, then Add to Home Screen.</p>"}
      <h3>TV browser</h3><p>Bookmark weemovies.online/?tv=1. Select Mini player to keep watching while you browse WeeMovies. Press Back to return to the video.</p>
      ${!android && !ios && !tv && !shieldReady() ? `<h3>Optional desktop extension</h3><p>For Chrome or Edge, <a href="${releaseBase}WeeMovies-Shield.zip">download the Shield extension</a>, unzip it, then load the unpacked folder from the extensions page in Developer mode.</p>` : ""}
      </details>`
    }
    <label class="liteOption"><input id="lightMode" type="checkbox"> Reduce motion and visual effects</label>
    <small class="sources">This product uses the TMDB API but is not endorsed or certified by TMDB. Watch availability by JustWatch. Public domain selections from Internet Archive. Open films by Blender.</small></div>`);
  const button = $("#installNow");
  if (button) {
    button.onclick = installWebApp;
    updateInstallUI();
  }

  const box = $("#lightMode");
  box.checked = document.documentElement.classList.contains("lite");
  box.disabled = !!liteMode();
  box.onchange = () => {
    localStorage.weeLite = box.checked ? "yes" : "no";
    setMotion();
  };
}
$("#install").onclick = installPanel;
if (location.protocol === "https:" && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .catch(() => {});
function consumeOverlay() {
  const pairing = document.querySelector("dialog.wrPairDialog[open]");
  if (pairing) {
    pairing.close();
    return true;
  }
  if (modal.classList.contains("tvDock")) {
    const preview = frontDialog();
    if (preview && tvNavigation.active()) return false;
    if (preview) preview.close();
    else modal.querySelector("#screen")?.playbackUI?.restorePlayer();
    return true;
  }
  if (modal.open) {
    if (modal.querySelector("#screen")?.playbackUI?.back()) return true;
    if (closeCast()) return true;
    if ($("#upNext")) {
      cancelCountdown();
      return true;
    }
    if (modal.classList.contains("theatre")) {
      modal.querySelector(".theatreToggle").click();
      return true;
    }
  }
  return false;
}
function weeBack() {
  if (consumeOverlay()) return true;
  if (modal.open) {
    if (tvNavigation.back()) return true;
    modal.close();
    return true;
  }
  if (!tvNavigation.active() && page === "Actors" && actorRoute()?.[1]) {
    backToActors();
    return true;
  }
  const openTools = $(".stStrip [aria-expanded=true]");
  if (page === "Home" && openTools?.offsetWidth) {
    openTools.click();
    openTools.focus();
    return true;
  }
  if (tvNavigation.back()) return true;
  if (page !== "Home") {
    render("Home", true);
    $(".brand").focus({ preventScroll: true });
    return true;
  }
  return false;
}
// Use the remote's D-pad without taking arrow keys away from the player or form controls.
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const el = document.activeElement;
  const foreground = frontDialog();
  if (television() && !foreground && !window.weeProtected) {
    if (e.key === "BrowserSearch" || e.key === "Search") {
      e.preventDefault();
      openSearch();
      return;
    }
    if (e.key === "ArrowUp" && (el === document.body || el.closest("header"))) {
      e.preventDefault();
      $("#search").focus({preventScroll:true});
      return;
    }
    const firstResultRow = e.key === "ArrowUp" && el.matches("#results .card") &&
      el.offsetTop === $("#results .card")?.offsetTop;
    if (page === "Search" && (firstResultRow ||
        (el.id === "search" && e.key === "ArrowDown") ||
        (el.matches("#results [data-clear]") && e.key === "ArrowUp"))) {
      e.preventDefault();
      openSearch();
      return;
    }
  }
  if (
    television() &&
    e.key === "Enter" &&
    el.matches(".playbackSettings input[type=checkbox]")
  ) {
    e.preventDefault();
    el.click();
    return;
  }
  if (
    foreground &&
    !document.fullscreenElement &&
    (e.key === "Escape" || e.key === "GoBack") &&
    ($("#castPanel") || modal.classList.contains("theatre"))
  ) {
    e.preventDefault();
    if (!e.repeat) weeBack();
    return;
  }
  if ((e.key === "Escape" || e.key === "GoBack") &&
      (!foreground || modal.classList.contains("tvDock"))) {
    if (weeBack()) e.preventDefault();
    return;
  }
  if (
    !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) ||
    el.matches("video,iframe,input:not([type=checkbox],[type=range]),textarea") ||
    (el.matches("input[type=range]") && ["ArrowLeft","ArrowRight"].includes(e.key)) ||
    (el.matches("select") &&
      (!television() || !el.closest(".playbackSettings,.mediaBar,.serverLine,.episodeControls")))
  )
    return;
  if (
    television() &&
    !foreground &&
    el.closest(".rail") &&
    el.matches(".card") &&
    ["ArrowLeft", "ArrowRight"].includes(e.key)
  ) {
    e.preventDefault();
    const other =
      e.key === "ArrowRight"
        ? el.nextElementSibling
        : el.previousElementSibling;
    if (other) {
      other.focus({ preventScroll: true });
      other.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant",
      });
    }
    return;
  }
  // A remote must be able to leave the grid even when a checkbox
  // is far from the centre of the last focused select.
  const settings = el.closest(".playbackSettings");
  if (television() && settings) {
    const grid = [...settings.querySelectorAll(".prefGrid select")];
    let dest;
    if (settings.open && el.matches("summary") && e.key === "ArrowDown")
      dest = grid[1] || grid[0];
    if (el.matches("select")) {
      if (e.key === "ArrowDown" && el.offsetTop === grid.at(-1).offsetTop)
        dest = settings.querySelector(".prefToggles input");
      if (e.key === "ArrowUp" && el.offsetTop === grid[0].offsetTop)
        dest = settings.querySelector("summary");
      e.preventDefault();
    }
    if (el.matches(".prefToggles input") && e.key === "ArrowUp")
      dest = grid.find((x) => x.offsetTop === grid.at(-1).offsetTop);
    if (dest) {
      e.preventDefault();
      dest.focus({ preventScroll: true });
      dest.scrollIntoView({ block: "nearest", behavior: "instant" });
      return;
    }
  }
  const parent = foreground
    ? $(".idleCheck") || $("#upNext") || foreground
    : document;
  const targets = [
    ...parent.querySelectorAll(
      "button:not(:disabled),a[href],select:not(:disabled),input:not(:disabled),iframe,video,summary",
    ),
  ].filter((x) => x.getClientRects().length && getComputedStyle(x).visibility !== "hidden" &&
    !x.closest(".tvDock #screen") && !x.matches("#screen.customPlayback > :is(iframe,video)"));
  const horizontal = ["ArrowLeft", "ArrowRight"].includes(e.key);
  const sign = ["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : 1;
  let best,
    score = Infinity;
  if (el === document.body)
    best = television() && !foreground ? $("nav .active") : targets[0];
  else if (
    horizontal &&
    ((el.matches(".card") && el.closest(".rail")) ||
      el.closest(".spotPicker") ||
      (el.closest(".categories") && !el.closest("#homeGenres")))
  )
    best = sign === 1 ? el.nextElementSibling : el.previousElementSibling;
  else {
    const r = el.getBoundingClientRect();
    for (const item of targets) {
      if (item === el) continue;
      const b = item.getBoundingClientRect();
      if (b.left >= innerWidth || b.right <= 0) continue;
      const dx = b.left + b.width / 2 - r.left - r.width / 2,
        dy = b.top + b.height / 2 - r.top - r.height / 2;
      const distance = sign * (horizontal ? dx : dy),
        offset = Math.abs(horizontal ? dy : dx);
      if (distance < 5 || offset > Math.max(70, distance * 2)) continue;
      const cost = distance + offset * 2.4;
      if (cost < score) {
        best = item;
        score = cost;
      }
    }
  }
  if (best) {
    e.preventDefault();
    best.focus({ preventScroll: true });
    best.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "instant",
    });
  }
});

if (window.weeProtected) {
  document.body.classList.add("isolated");
  embedPlayer(window.weeProtected);
  $(".filmhead button").textContent = "Close player";
} else {
  initViewer();
  tvNavigation.start();
  window.addEventListener("weeclient",tvNavigation.start);
  studio.init();
  render(
    location.hash === "#sports"
      ? "Sports"
      : actorRoute()
        ? "Actors"
        : location.hash === "#recent"
          ? recentPage
          : "Home",
  );
  sharedLink();
  window.addEventListener("hashchange", sharedLink);
  if (location.hash === "#install" && !packaged() && !standalone())
    installPanel();
  loadCharts();
  backupData()
    .then((data) => {
      otherTitles = remember(data.all);
      specials["Christian"] ||= remember(data.christian || []);
      specials["True Story"] ||= remember(data.true_story || []);
    })
    .catch(() => {});
}
