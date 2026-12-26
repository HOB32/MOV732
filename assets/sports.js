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
    .filter((x) => x?.title && x.sport && validFeed(x.url))
    .map((x) => ({
      sport: String(x.sport),
      title: String(x.title),
      league: "WeeMovies player",
      start: Date.parse(x.start) || 0,
      end: Date.parse(x.end) || Infinity,
      feed: x.url,
    }));
}
const providerURL =
  /^https:\/\/streams\.esportex\.site\/playn#[a-zA-Z0-9_+=\/-]{1,256}$/;
function listings(data) {
  const time = (s) => Date.parse(String(s).replace(" ", "T") + "+07:00");
  const items = [];
  for (const [label, events] of Object.entries(data)) {
    if (!Array.isArray(events)) continue;
    for (const x of events) {
      if (!x?.tag || !Array.isArray(x.iframes)) continue;
      const frames = [
        ...new Set(
          x.iframes
            .map((f) => f?.url)
            .filter((url) => typeof url === "string" && providerURL.test(url)),
        ),
      ];
      const start = time(x.kickoff),
        end = time(x.endTime);
      if (!frames.length || !Number.isFinite(start) || !Number.isFinite(end))
        continue;
      items.push({
        title: x.tag,
        league: x.league,
        sport: category(
          names[label] || label[0].toUpperCase() + label.slice(1),
          x.tag + " " + x.league,
        ),
        start,
        end,
        frames,
      });
    }
  }
  return items;
}
function extraListings(data) {
  const items = [];
  for (const x of data.events) {
    if (
      !x?.home ||
      !x.sport ||
      x.finished ||
      !x.channel_count ||
      !Number.isFinite(x.kickoff) ||
      !/^https:\/\/matchora\.(pro|st|cyou)\/embed\/match\/[1-9]\d{0,12}$/.test(
        x.embed_url,
      )
    )
      continue;
    const title = [x.home, x.away].filter(Boolean).join(" vs ");
    items.push({
      title,
      sport: category(x.sport, title + " " + x.league),
      league: x.league,
      start: x.kickoff * 1000,
      end: Infinity,
      live: !!x.live,
      link: x.embed_url,
    });
  }
  return items;
}
const requests = new Map();
function schedule(url, convert) {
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
  requests.set(url, { expires: Date.now() + 60000, promise });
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
    const term = input.value.trim().toLowerCase();
    const visible = events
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
          Number(!!b.feed) - Number(!!a.feed) ||
          Number(!!b.frames) - Number(!!a.frames) ||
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
          const action =
            x.feed || (x.frames && protectedNative())
              ? `<button data-event="${i}">${icon("play", 14)} ${x.feed ? "Watch here" : "Watch · Ads"}</button>`
              : link(x.link || x.frames[0], "Watch outside · Ads");
          return `<article><div class="eventTime">${live ? "<b>LIVE</b>" : esc(when.format(x.start))}</div>
    <div><small>${esc(x.sport)}${x.league ? " · " + esc(x.league) : ""}</small><h3>${esc(x.title)}</h3></div>
    ${live ? action : "<small>Upcoming</small>"}</article>`;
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
      if (x.feed) directPlayer(x);
      else if (protectedNative()) partnerPlayer(x);
    };
    more.hidden = visible.length <= limit;
  }
  function update() {
    if (busy) return;
    busy = 3;
    failed = 0;
    const next = [];
    refresh.disabled = true;
    if (!events.length) {
      options();
      draw();
    }
    for (const [url, convert] of [
      ["./assets/sports-feeds.json", directEvents],
      ["https://api.esportex.site/api/streams", listings],
      ["https://matchora.st/api/v1/schedule", extraListings],
    ]) {
      schedule(url, convert)
        .then((data) => next.push(...data))
        .catch(() => failed++)
        .finally(() => {
          busy--;
          if (!root.isConnected) return;
          refresh.disabled = !!busy;
          if (busy && events.length) return;
          events = next;
          options();
          draw(false);
        });
    }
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
      directPlayer({ title: "Live stream", feed });
    };
  };
  const timer = setInterval(() => {
    if (!root.isConnected) {
      clearInterval(timer);
      return;
    }
    if (
      !modal.open &&
      !document.hidden &&
      !root.contains(document.activeElement)
    )
      update();
  }, 90000);
  update();
}
function sportsShell(title) {
  openDialog(
    `<article class="cinema embed"><div class="filmhead"><button data-close>${icon("left", 16)} Sports</button><h2>${esc(title)}</h2></div><div id="screen"></div><p id="streamNote" role="status"></p><div class="serverBar"></div></article>`,
  );
  installCast(null);
  return $("#screen");
}
function partnerPlayer(x) {
  const screen = sportsShell(x.title);
  const controls = modal.querySelector(".serverBar");
  controls.innerHTML = x.frames
    .map((_, i) => `<button>Server ${i + 1}</button>`)
    .join("");
  function change(src) {
    const frame = document.createElement("iframe");
    frame.title = x.title;
    frame.allow =
      "autoplay; fullscreen; picture-in-picture; camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'";
    frame.referrerPolicy = "strict-origin";
    frame.allowFullscreen = true;
    frame.src = src;
    screen.replaceChildren(frame);
    floatingTools(screen);
    for (const [i, b] of [...controls.children].entries()) {
      b.setAttribute("aria-pressed", String(x.frames[i] === src));
      b.onclick = () => change(x.frames[i]);
    }
    $("#streamNote").innerHTML =
      "Ad-supported · If the stream is unavailable, try another server. " +
      link(src, "Watch outside");
  }
  change(x.frames[0]);
  disposePlayer = () => screen.replaceChildren();
}
let hlsLibrary;
async function directPlayer(x) {
  const screen = sportsShell(x.title),
    note = $("#streamNote"),
    video = document.createElement("video");
  let engine;
  video.controls = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute("x-webkit-airplay", "allow");
  screen.append(video);
  floatingTools(screen);
  note.textContent = "Connecting to stream…";
  const failed = () => {
    if (!screen.isConnected) return;
    note.textContent =
      "Stream unavailable. Check the link and whether the broadcaster allows playback here. ";
    const retry = document.createElement("button");
    retry.textContent = "Retry";
    retry.onclick = () => directPlayer(x);
    note.append(retry);
  };
  const timeout = setTimeout(failed, 18000);
  video.onplaying = () => {
    clearTimeout(timeout);
    note.textContent = "";
  };
  video.onerror = failed;
  disposePlayer = () => {
    clearTimeout(timeout);
    video.onplaying = video.onerror = null;
    engine?.destroy();
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
  if (
    video.canPlayType("application/vnd.apple.mpegurl") ||
    /\.mp4$/i.test(new URL(x.feed).pathname)
  ) {
    video.src = x.feed;
    return;
  }
  try {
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
    if (!video.isConnected) return;
    if (!window.Hls?.isSupported()) {
      failed();
      return;
    }
    engine = new Hls({ maxBufferLength: 20, capLevelToPlayerSize: true });
    engine.on(Hls.Events.ERROR, (_, err) => {
      if (err.fatal) failed();
    });
    engine.loadSource(x.feed);
    engine.attachMedia(video);
  } catch {
    failed();
  }
}
