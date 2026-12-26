// Only loaded when Sports is opened. Never put private feed keys in the public list.
const names = {
  football: "Soccer",
  amfootball: "American Football",
  race: "Motorsport",
  fight: "Fighting",
  hockey: "Ice Hockey",
};
const featured = ["Formula 1", "Boxing", "Soccer", "American Football"];
const sources = {
  "Formula 1": "https://f1tv.formula1.com/",
  Boxing: "https://www.dazn.com/en-US/sport/Sport:2x2oqzx60orpoeugkd754ga17",
  "American Football": "https://www.nfl.com/ways-to-watch/",
  Soccer: "https://www.fifa.com/en/dazn",
};
function category(label, title) {
  if (/\b(f1|formula (1|one))\b/i.test(title)) return "Formula 1";
  if (/\bboxing\b/i.test(title)) return "Boxing";
  return label;
}
const protectedNative = () => nativePlayback() && window.weeClient.sportPlayer;
function validFeed(src) {
  try {
    const u = new URL(src);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      /\.(m3u8|mp4)$/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}
function directEvents(entries) {
  return entries
    .filter((x) => x?.title && x.sport)
    .map((x) => ({
      sport: String(x.sport),
      title: String(x.title),
      league: "WeeMovies player",
      start: x.start ? Date.parse(x.start) : 0,
      end: x.end ? Date.parse(x.end) : Infinity,
      servers: [x.url, ...(Array.isArray(x.backups) ? x.backups : [])]
        .filter((url) => typeof url === "string" && validFeed(url))
        .map((url) => ({ url, kind: "direct" })),
    }))
    .filter((x) => x.servers.length && x.end > x.start);
}
const providerURL =
  /^https:\/\/streams\.esportex\.site\/playn#[a-zA-Z0-9_+=\/-]{1,256}$/;
function listings(data) {
  const time = (s) => Date.parse(String(s).replace(" ", "T") + "+07:00");
  const items = [];
  for (const [label, events] of Object.entries(data)) {
    if (!Array.isArray(events)) continue;
    for (const x of events) {
      if (typeof x?.tag !== "string" || !Array.isArray(x.iframes)) continue;
      const servers = x.iframes
        .filter((f) => typeof f?.url === "string" && providerURL.test(f.url))
        .map(({ url }) => ({ kind: "frame", url }));
      const start = time(x.kickoff),
        end = time(x.endTime);
      if (!servers.length || !(end > start)) continue;
      items.push({
        title: x.tag,
        league: x.league,
        sport: category(
          names[label] || label[0].toUpperCase() + label.slice(1),
          x.tag + " " + x.league,
        ),
        start,
        end,
        servers,
      });
    }
  }
  return items;
}
const matchURL =
  /^https:\/\/matchora\.(pro|st|cyou)\/embed\/match\/([1-9]\d{0,12})$/;
const channelURL =
  /^https:\/\/matchora\.(pro|st|cyou)\/embed\/channel\/([1-9]\d{0,12})$/;
function extraListings(data) {
  const items = [];
  for (const x of data.events) {
    if (
      !x?.home ||
      typeof x.sport !== "string" ||
      x.finished ||
      !x.channel_count ||
      !Number.isFinite(x.kickoff) ||
      typeof x.embed_url !== "string" ||
      !matchURL.test(x.embed_url)
    )
      continue;
    const title = [x.home, x.away].filter(Boolean).join(" vs ");
    const channels = [];
    if (x.live && Array.isArray(x.channels)) {
      for (const c of x.channels) {
        const id =
          typeof c?.embed_url === "string" &&
          c.embed_url.match(channelURL)?.[2];
        if (
          !id ||
          c.dead ||
          c.playing === false ||
          (c.id != null && String(c.id) !== id)
        )
          continue;
        const language =
          typeof c.lang === "string" &&
          /^[\p{L} -]{2,24}$/u.test(c.lang) &&
          c.lang !== "Other"
            ? c.lang
            : "";
        channels.push({
          kind: "channel",
          url: c.embed_url,
          language,
          playing: !!c.playing,
        });
      }
      channels.sort(
        (a, b) =>
          Number(b.playing) - Number(a.playing) ||
          Number(b.language === "English") - Number(a.language === "English"),
      );
    }
    // Older WebViews only recognise the provider's automatic match link.
    const oldClient =
      window.weeClient?.sportPlayer && !window.weeClient.sportsChannels;
    items.push({
      title,
      sport: category(x.sport, title + " " + x.league),
      league: x.league,
      start: x.kickoff * 1000,
      end: Infinity,
      live: !!x.live,
      score:
        x.live &&
        typeof x.score === "string" &&
        /^\d{1,3}\s*[-:]\s*\d{1,3}$/.test(x.score)
          ? x.score.replace(/\s*[-:]\s*/, " – ")
          : "",
      servers:
        channels.length && !oldClient
          ? channels
          : [{ kind: "channel", url: x.embed_url }],
    });
  }
  return items;
}
// Only join the same sport and participants around the same kickoff.
// Preserve age groups, gender, round and session names to avoid unrelated backups.
function identity(x) {
  const normal = (s) =>
    s
      .normalize("NFKD")
      .toLowerCase()
      .replace(/\p{M}/gu, "")
      .replace(/[^\p{L}\p{N}]/gu, "");
  const teams = x.title
    .split(/\s+(?:v(?:s)?\.?|@|at)\s+/i)
    .map(normal)
    .sort();
  return [normal(x.sport), ...teams].join("|");
}
function combine(entries) {
  const buckets = new Map(),
    result = [];
  const now = Date.now();
  for (const item of entries) {
    if (item.end <= now) continue;
    const key = identity(item);
    if (!buckets.has(key)) buckets.set(key, []);
    const group = buckets.get(key);
    let row = group.find(
      (other) => Math.abs(other.start - item.start) <= 15 * 60000,
    );
    if (!row) {
      row = {
        ...item,
        key: key + "|" + item.start,
        servers: [],
        live: mode(item),
      };
      group.push(row);
      result.push(row);
    }
    if (item.score) {
      row.title = item.title;
      row.score = item.score;
    }
    if (row.league === "WeeMovies player" && item.league)
      row.league = item.league;
    row.live ||= mode(item);
    row.end = Math.max(row.end, item.end);
    // A scheduled feed should never open early because another source is live.
    if (mode(item))
      for (const server of item.servers) {
        if (!row.servers.some((s) => s.url === server.url))
          row.servers.push(server);
      }
  }
  return result;
}
function internal(server) {
  return (
    server.kind === "direct" ||
    !!(
      protectedNative() &&
      (server.kind === "frame" || window.weeClient.sportsChannels)
    )
  );
}
function starts(x) {
  const mins = Math.ceil((x.start - Date.now()) / 60000);
  return mins <= 0
    ? "Awaiting live signal"
    : mins < 60
      ? `Starts in ${mins} min`
      : mins < 1440
        ? `Starts in ${Math.floor(mins / 60)}h ${mins % 60}m`
        : "Upcoming";
}
const requests = new Map();
function schedule(url, convert, ttl = 60000) {
  const cached = requests.get(url);
  if (cached?.expires > Date.now()) return cached.promise;
  const abort = new AbortController(),
    timeout = setTimeout(() => abort.abort(), 12000);
  const promise = fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: abort.signal,
    cache: "no-store",
  })
    .then((r) => {
      if (!r.ok) throw Error("Schedule unavailable");
      return r.json();
    })
    .then(convert)
    .catch((err) => {
      requests.delete(url);
      throw err;
    })
    .finally(() => clearTimeout(timeout));
  requests.set(url, { expires: Date.now() + ttl, promise });
  return promise;
}
const mode = (x) => x.live ?? x.start <= Date.now();
const when = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
function link(url, text) {
  return `<a href="${esc(url)}" target="${window.weeClient?.platform === "android" || window.weeClient?.platform === "tv" ? "_self" : "_blank"}" rel="noopener noreferrer">${text} ↗</a>`;
}
export function guide(root) {
  if (viewer.kids) return;
  root.innerHTML = `<div class="sportsTop"><h1>Live sports</h1><button id="liveRefresh">Refresh</button></div>
 <div class="sportsFilters"><div role="group" aria-label="Schedule">
 <button aria-pressed="true">All events</button><button aria-pressed="false">Live now</button><button aria-pressed="false">Upcoming</button></div>
 <input type="search" aria-label="Search sports" placeholder="Team, league or event"><select aria-label="Sport"></select></div>
 <div id="sportPicks"></div>
 <div class="sportsInfo"><span role="status"></span><button id="openFeed">Open stream link</button></div>
 <section id="eventList" aria-label="Sports events"></section>
 <button id="moreEvents" hidden>Show more</button>
 <p class="sportsNote">Start times are local. Live status and channel availability can change. External players may show ads and open outside WeeMovies protections.</p>`;
  let events = [],
    filter = "All events",
    sport = "All sports",
    limit = 24,
    busy = 0,
    failed = 0;
  const list = $("#eventList"),
    input = root.querySelector("input"),
    select = root.querySelector("select"),
    status = root.querySelector("[role=status]"),
    more = $("#moreEvents"),
    picks = $("#sportPicks"),
    refresh = $("#liveRefresh");
  const options = () => {
    const sports = [
      "All sports",
      ...featured,
      ...[...new Set(events.map((x) => x.sport))]
        .filter((x) => !featured.includes(x))
        .sort(),
    ];
    if (!sports.includes(sport) && !busy) sport = "All sports";
    select.innerHTML = sports
      .map((name) => `<option>${esc(name)}</option>`)
      .join("");
    select.value = sport;
    const focusName = picks.contains(document.activeElement)
      ? document.activeElement.textContent
      : null;
    picks.innerHTML = sports
      .slice(0, 5)
      .map(
        (name) =>
          `<button aria-pressed="${sport === name}">${esc(name)}</button>`,
      )
      .join("");
    if (focusName)
      [...picks.children]
        .find((b) => b.textContent === focusName)
        ?.focus({ preventScroll: true });
  };
  function draw(reset = true) {
    if (!root.isConnected) return;
    if (reset) limit = 24;
    lastDraw = Date.now();
    const term = input.value.trim().toLowerCase();
    const focused = list.contains(document.activeElement)
      ? document.activeElement.closest("article")?.dataset.key
      : null;
    const visible = combine(events)
      .filter(
        (x) =>
          x.end > Date.now() &&
          (sport === "All sports" || x.sport === sport) &&
          (filter === "All events" || mode(x) === (filter === "Live now")) &&
          [x.sport, x.title, x.league].join(" ").toLowerCase().includes(term),
      )
      .sort(
        (a, b) =>
          Number(mode(b)) - Number(mode(a)) ||
          Number(b.servers.some(internal)) - Number(a.servers.some(internal)) ||
          a.start - b.start,
      );
    status.textContent =
      visible.filter(mode).length +
      " live · " +
      visible.length +
      " events" +
      (busy ? " · Updating…" : failed ? " · Some schedules unavailable" : "");
    list.innerHTML =
      visible
        .slice(0, limit)
        .map((x, i) => {
          const live = mode(x);
          const count = x.servers.length;
          const action = !count
            ? ""
            : count === 1 && !internal(x.servers[0])
              ? link(x.servers[0].url, "Server 1 · Ads")
              : `<button data-event="${i}">${icon("play", 14)} ${count > 1 ? count + " servers" : x.servers[0].kind === "direct" ? "Watch here" : "Server 1 · Ads"}</button>`;
          return `<article><div class="eventTime">${live ? "<b>LIVE</b>" + (x.score ? '<span class="eventScore">' + esc(x.score) + "</span>" : "") : esc(when.format(x.start))}</div>
<div><small>${esc(x.sport)}${x.league ? " · " + esc(x.league) : ""}</small><h3>${esc(x.title)}</h3></div>
${live ? action : "<small>" + starts(x) + "</small>"}</article>`;
        })
        .join("") ||
      `<p>${busy ? "Checking listings…" : failed === 3 ? "Guide unavailable. Check your connection." : "No matching events. Try another sport or time."}</p>`;
    if (Object.hasOwn(sources, sport))
      list.insertAdjacentHTML(
        "afterbegin",
        link(sources[sport], "Browse " + esc(sport) + " coverage"),
      );
    list.onclick = (e) => {
      const button = e.target.closest("[data-event]");
      if (!button) return;
      const x = visible[button.dataset.event];
      if (x.end <= Date.now()) {
        draw();
        return;
      }
      sportsPlayer(x);
    };
    more.hidden = visible.length <= limit;
    list.querySelectorAll("article").forEach((article, index) => {
      article.dataset.key = visible[index].key;
      if (focused === article.dataset.key)
        article.querySelector("a,button")?.focus({ preventScroll: true });
    });
  }
  let lastUpdate = 0,
    lastDraw = 0;
  async function update() {
    if (busy || !root.isConnected) return;
    busy = 1;
    lastUpdate = Date.now();
    refresh.disabled = true;
    if (!events.length) {
      options();
      draw();
    }
    const [direct, frames, fixtures, live] = await Promise.allSettled([
      schedule("./assets/sports-feeds.json", directEvents),
      schedule("https://api.esportex.site/api/streams", listings),
      schedule("https://matchora.st/api/v1/schedule", extraListings, 300000),
      schedule("https://matchora.st/api/v1/live", extraListings),
    ]);
    if (!root.isConnected) return;
    // Keep the order independent of provider response time. Replace stale live
    // rows with the smaller live list, even when it is empty.
    const liveNow = live.value ?? fixtures.value?.filter((x) => x.live) ?? [];
    const fixturesAhead = (fixtures.value || []).filter(
      (x) => !x.live && x.start > Date.now() - 15 * 60000,
    );
    events = [
      ...(direct.value || []),
      ...(frames.value || []),
      ...liveNow,
      ...fixturesAhead,
    ];
    failed = [direct, frames, fixtures].filter(
      (r) => r.status === "rejected",
    ).length;
    if (live.status === "rejected" && !failed) failed = 1;
    busy = 0;
    refresh.disabled = false;
    options();
    draw(false);
  }
  refresh.onclick = update;
  more.onclick = () => {
    limit += 24;
    draw(false);
  };
  input.oninput = () => draw();
  select.onchange = () => {
    sport = select.value;
    options();
    draw();
  };
  picks.onclick = (e) => {
    if (e.target.matches("button")) {
      sport = e.target.textContent;
      options();
      draw();
    }
  };
  for (const button of root.querySelectorAll("[role=group] button"))
    button.onclick = () => {
      filter = button.textContent;
      for (const other of button.parentElement.children)
        other.setAttribute("aria-pressed", String(button === other));
      draw();
    };
  $("#openFeed").onclick = () => {
    openDialog(
      `<form class="body handoff" id="feedForm"><h2>Open a live stream</h2><p>Use an authorised HTTPS video link ending in .m3u8 or .mp4. WeeMovies adds no advertising. The broadcast may include commercials.</p><input type="url" placeholder="https://…" aria-label="Stream link" required autocomplete="off"><span role="status"></span><button type="submit" class="primary">Watch here</button></form>`,
    );
    $("#feedForm").onsubmit = (e) => {
      e.preventDefault();
      const feed = e.target.querySelector("input").value.trim();
      if (!validFeed(feed)) {
        e.target.querySelector("[role=status]").textContent =
          "Enter a secure HLS or MP4 video URL.";
        return;
      }
      sportsPlayer({
        title: "Live stream",
        servers: [{ kind: "direct", url: feed }],
      });
    };
  };
  const timer = setInterval(() => {
    if (!root.isConnected) {
      clearInterval(timer);
      return;
    }
    if (modal.open || document.hidden || busy) return;
    if (Date.now() - lastUpdate >= 60000) update();
    else if (
      events.some(
        (x) =>
          (x.start > lastDraw && x.start <= Date.now()) ||
          (x.end > lastDraw && x.end <= Date.now()),
      )
    )
      draw(false);
  }, 15000);
  update();
}

const sportOrigins = new Set(
  [
    "streams.esportex.site",
    "streamec.st",
    "streamer.st",
    "embedcenter.st",
    "matchora.pro",
    "matchora.st",
    "matchora.cyou",
  ].map((host) => "https://" + host),
);
function sportsPlayer(x) {
  const servers = x.servers;
  const first = servers.findIndex(internal);
  const externalOnly = first < 0;
  const name = (i) => "Server " + (i + 1);
  const meta = [x.sport, x.league, x.score]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
  const heading = externalOnly
    ? `<div class="eventHeading"><small>LIVE · ${meta}</small><h2>${esc(x.title)}</h2><p>Choose a server. These ad-supported players open outside WeeMovies. Return here to switch.</p></div>`
    : `<div class="filmhead"><button data-close>${icon("left", 16)} Sports</button><h2>${esc(x.title)}</h2></div><div id="screen"></div>`;
  openDialog(`<article class="${externalOnly ? "body" : "cinema embed"} livePlayer">${heading}
 <p id="streamNote" role="status"></p>
 <div class="serverBar" role="group" aria-label="Live servers"></div>
 <button id="moreServers" hidden></button>
 <div class="liveActions"></div></article>`);
  const bar = modal.querySelector(".serverBar"),
    note = $("#streamNote"),
    actions = modal.querySelector(".liveActions"),
    more = $("#moreServers");
  const buttons = servers.map((s, i) => {
    const outside = !internal(s);
    const el = document.createElement(outside ? "a" : "button");
    if (outside) {
      el.href = s.url;
      el.rel = "noopener noreferrer";
      el.target = ["android", "tv"].includes(window.weeClient?.platform)
        ? "_self"
        : "_blank";
      el.onclick = () => {
        for (const other of buttons) other.removeAttribute("data-last");
        el.dataset.last = "true";
        note.textContent =
          "Last opened " + name(i) + ". Choose another server if needed.";
      };
    } else el.onclick = () => switchTo(i);
    el.dataset.index = String(i);
    el.innerHTML = `<b>${name(i)}${outside ? " ↗" : ""}</b><small>${esc(s.language || (s.kind === "direct" ? "Direct" : outside ? "External" : "Live"))}</small>`;
    bar.append(el);
    return el;
  });
  let expanded = false,
    active = -1;
  function layout() {
    for (const [i, b] of buttons.entries()) {
      b.hidden = i >= 6 && !expanded && i !== active;
      if (b.tagName === "BUTTON")
        b.setAttribute("aria-pressed", String(i === active));
    }
    more.hidden = servers.length <= 6;
    more.setAttribute("aria-expanded", String(expanded));
    more.textContent = expanded
      ? "Show fewer"
      : "All " + servers.length + " servers";
  }
  more.onclick = () => {
    expanded = !expanded;
    layout();
    if (expanded) buttons[6]?.focus();
  };
  layout();
  if (externalOnly) {
    buttons[0].focus();
    return;
  }
  const screen = $("#screen");
  const attempted = new Set();
  let cleanup = () => {},
    generation = 0;
  function stop() {
    generation++;
    cleanup();
    cleanup = () => {};
    screen.replaceChildren();
  }
  disposePlayer = stop;
  function next() {
    for (let step = 1; step < servers.length; step++) {
      const i = (active + step) % servers.length;
      if (internal(servers[i]) && !attempted.has(i)) return i;
    }
    return -1;
  }
  function switchTo(i, recovery = false) {
    const source = servers[i];
    if (!internal(source) || !screen.isConnected) return;
    closeCast();
    stop();
    if (!recovery) attempted.clear();
    const previous = active;
    active = i;
    attempted.add(i);
    // An older listener may still have queued a message when its frame was removed.
    const revision = generation;
    const current = () =>
      revision === generation && screen.isConnected && modal.open;
    layout();
    note.textContent =
      (recovery ? name(previous) + " unavailable. " : "") +
      "Connecting to " +
      name(i) +
      "…";
    actions.innerHTML = `<button class="retryLive">Retry</button>${servers.some((s, j) => j !== i && internal(s)) ? '<button class="nextLive">Next server</button>' : ""}${source.kind === "direct" ? "" : link(source.url, "Watch outside · Ads")}`;
    actions.querySelector(".retryLive").onclick = () => switchTo(i);
    const advance = actions.querySelector(".nextLive");
    if (advance)
      advance.onclick = () => {
        attempted.clear();
        const j = next();
        if (j !== -1) {
          switchTo(j);
          buttons[j].focus({ preventScroll: true });
        }
      };

    const timeout = setTimeout(() => {
      if (current())
        note.textContent =
          "Still loading? Press play in the video or try another server.";
    }, 18000);
    let detach = () => {};
    cleanup = () => {
      clearTimeout(timeout);
      detach();
    };
    let started = false;
    function playing() {
      if (!current()) return;
      clearTimeout(timeout);
      if (!started) note.textContent = "Playing on " + name(i);
      started = true;
    }
    function failed() {
      if (!current()) return;
      const alternate = next();
      if (playbackPrefs().fallback && alternate >= 0 && attempted.size < 4) {
        switchTo(alternate, true);
        return;
      }
      stop();
      screen.innerHTML = "<p>Stream unavailable</p>";
      note.textContent =
        name(i) +
        " failed. Retry" +
        (servers.length > 1 ? " or select another server." : ".");
    }
    if (source.kind === "direct") {
      detach = directStream(screen, source.url, playing, failed, current);
    } else {
      const frame = document.createElement("iframe");
      frame.title = x.title + " · " + name(i);
      frame.allow =
        "autoplay; fullscreen; picture-in-picture; camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'";
      frame.referrerPolicy = "strict-origin";
      frame.allowFullscreen = true;
      frame.onerror = failed;
      function state(e) {
        if (
          !current() ||
          e.data?.type !== "wee:state" ||
          !sportOrigins.has(e.origin)
        )
          return;
        let peer = e.source;
        try {
          for (
            let depth = 0;
            depth < 5 && peer && peer !== window;
            depth++, peer = peer.parent
          ) {
            if (peer !== frame.contentWindow) continue;
            if (e.data.failed === true) failed();
            else if (e.data.playing === true) playing();
            return;
          }
        } catch {}
      }
      window.addEventListener("message", state);
      detach = () => {
        window.removeEventListener("message", state);
        frame.onerror = null;
        frame.remove();
      };
      frame.src = source.url;
      screen.append(frame);
    }
    floatingTools(screen);
    installCast(null);
  }
  switchTo(first);
}

let hlsLibrary;
function directStream(screen, url, playing, failed, current) {
  const video = document.createElement("video");
  video.controls = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute("x-webkit-airplay", "allow");
  screen.append(video);
  let engine, stall;
  video.onplaying = () => {
    clearTimeout(stall);
    playing();
  };
  video.onwaiting = () => {
    clearTimeout(stall);
    stall = setTimeout(() => {
      if (!video.paused && video.readyState < 2 && !video.seeking) failed();
    }, 20000);
  };
  video.onerror = failed;
  async function connect() {
    if (
      video.canPlayType("application/vnd.apple.mpegurl") ||
      /\.mp4$/i.test(new URL(url).pathname)
    ) {
      video.src = url;
      return;
    }
    hlsLibrary ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/hls-light.js";
      script.onload = resolve;
      script.onerror = () => {
        hlsLibrary = null;
        reject();
      };
      document.head.append(script);
    });
    await hlsLibrary;
    if (!current()) return;
    if (!window.Hls?.isSupported()) {
      failed();
      return;
    }
    engine = new Hls({ maxBufferLength: 20, capLevelToPlayerSize: true });
    engine.on(Hls.Events.ERROR, (_, err) => {
      if (err.fatal) failed();
    });
    engine.loadSource(url);
    engine.attachMedia(video);
  }
  connect().catch(failed);
  return () => {
    clearTimeout(stall);
    video.onplaying = video.onwaiting = video.onerror = null;
    engine?.destroy();
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
}
