// Only loaded when Sports is opened. Never put private feed keys in the public list.
const names = {
  football: "Soccer",
  amfootball: "American Football",
  race: "Motorsport",
  fight: "Fighting",
  hockey: "Ice Hockey",
};
const featured = ["Formula 1", "Boxing", "Soccer", "American Football"];
// A provider's "live" status and a successful manifest request say nothing
// about decoding on this device. Probe direct video serially, without sound.
const checks = new Map();
function rememberHealth(url, ok) {
  if (checks.size >= 100) checks.delete(checks.keys().next().value);
  checks.set(url, { ok, until: Date.now() + (ok ? 600000 : 120000) });
}
function health(url) {
  const entry = checks.get(url);
  if (entry?.until > Date.now()) return entry.ok;
}
function probe(url, root, done) {
  const host = document.createElement("div");
  host.className = "streamCheck";
  host.inert = true;
  host.setAttribute("aria-hidden", "true");
  root.append(host);
  let alive = true,
    first,
    detach = () => {};
  const timer = setTimeout(() => finish(false), 12000);
  function finish(ok) {
    if (!alive) return;
    alive = false;
    clearTimeout(timer);
    detach();
    host.remove();
    if (
      ok !== undefined &&
      root.isConnected &&
      !document.hidden &&
      !modal.open
    ) {
      rememberHealth(url, ok);
      done();
    }
  }
  detach = directStream(
    host,
    url,
    () => {},
    () => finish(false),
    () => alive && host.isConnected,
    true,
  );
  const video = host.querySelector("video");
  video.ontimeupdate = () => {
    if (
      !video.videoWidth ||
      !video.videoHeight ||
      video.readyState < 2 ||
      video.paused ||
      video.seeking
    )
      return;
    first ??= video.currentTime;
    if (video.currentTime - first >= 0.55) finish(true);
  };
  return () => finish();
}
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
      league: x.channel ? "Sports channel" : "WeeMovies player",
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
  if (x.league === "Sports channel") return "channel|" + normal(x.title);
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
export function guide(root) {
  if (viewer.kids) return;
  root.innerHTML = `<div class="sportsTop"><h1>Live sports</h1><button id="liveRefresh">Refresh</button></div>
 <div class="sportsFilters"><div role="group" aria-label="Schedule">
 <button aria-pressed="true">Watch now</button><button aria-pressed="false">Live scores</button><button aria-pressed="false">Upcoming</button></div>
 <input type="search" aria-label="Search sports" placeholder="Team, league or event"><select aria-label="Sport"></select></div>
 <div id="sportPicks"></div>
 <div class="sportsInfo"><span role="status"></span><button id="openFeed">Open stream link</button></div>
 <section id="eventList" aria-label="Sports events"></section>
 <button id="checkMore" hidden>Check more channels</button><button id="moreEvents" hidden>Show more</button>
 <p class="sportsNote">Channels play here and may include commercials or replays. Live scores and upcoming fixtures are separate from video coverage. All times are local.</p>`;
  let events = [],
    filter = "Watch now",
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
    const highlights =
      filter === "Watch now" && !protectedNative()
        ? [
            ...new Set(
              events
                .filter((x) => x.servers.some(internal))
                .map((x) => x.sport),
            ),
          ].slice(0, 4)
        : [];
    const shortlist = highlights.length ? highlights : featured;
    const sports = [
      "All sports",
      ...shortlist,
      ...[...new Set(events.map((x) => x.sport))]
        .filter((x) => !shortlist.includes(x))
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
  const checkMore = $("#checkMore");
  let checking = null,
    waiting = false,
    budget = 3;
  function cancelProbe() {
    checking?.stop();
    checking = null;
  }
  const observer = new MutationObserver(() => {
    if (root.isConnected) return;
    cancelProbe();
    observer.disconnect();
    clearInterval(timer);
    document.removeEventListener("visibilitychange", resume);
    modal.removeEventListener("close", resume);
  });
  observer.observe(root.parentElement, { childList: true });
  function resume() {
    if (!root.isConnected) return;
    if (document.hidden || modal.open) cancelProbe();
    else draw(false);
  }
  document.addEventListener("visibilitychange", resume);
  modal.addEventListener("close", resume);
  function draw(reset = true) {
    if (!root.isConnected) return;
    if (reset) limit = 24;
    lastDraw = Date.now();
    const term = input.value.trim().toLowerCase();
    const focused = list.contains(document.activeElement)
      ? document.activeElement.closest("article")?.dataset.key
      : null;
    const watch = filter === "Watch now";
    const matching = combine(events).filter(
      (x) =>
        x.end > Date.now() &&
        (sport === "All sports" || x.sport === sport) &&
        (filter === "Upcoming" ? !mode(x) : mode(x)) &&
        (watch || x.league !== "Sports channel") &&
        [x.sport, x.title, x.league].join(" ").toLowerCase().includes(term),
    );
    const visible = [];
    const queue = new Set();
    for (const x of matching) {
      if (!watch) {
        x.servers = [];
        visible.push(x);
        continue;
      }
      const valid = [];
      for (const s of x.servers) {
        if (!internal(s)) continue;
        if (s.kind !== "direct" || health(s.url)) valid.push(s);
        else if (health(s.url) === undefined) queue.add(s.url);
      }
      if (valid.length) visible.push({ ...x, servers: valid });
    }
    visible.sort(
      (a, b) =>
        Number(b.servers[0]?.kind === "direct") -
          Number(a.servers[0]?.kind === "direct") || a.start - b.start,
    );
    if (reset)
      budget = Math.max(
        3,
        visible.filter((x) => x.servers[0]?.kind === "direct").length,
      );
    if (checking && !queue.has(checking.url)) cancelProbe();
    // Load only a few checks per visit. Don't compete with the main player.
    waiting =
      watch &&
      queue.size > 0 &&
      visible.filter((x) => x.servers[0]?.kind === "direct").length < budget;
    const pending = waiting || !!checking;
    checkMore.hidden = !watch || !queue.size || waiting;
    if (waiting && !checking && !modal.open && !document.hidden) {
      const url = queue.values().next().value;
      checking = {
        url,
        stop: probe(url, root, () => {
          checking = null;
          draw(false);
        }),
      };
    }
    status.textContent = watch
      ? visible.length + " available" + (pending ? " · Checking playback…" : "")
      : visible.length +
        (filter === "Upcoming" ? " upcoming" : " live") +
        (busy ? " · Updating…" : failed ? " · Some schedules unavailable" : "");
    list.innerHTML =
      visible
        .slice(0, limit)
        .map((x, i) => {
          const live = mode(x);
          const count = x.servers.length;
          const action = !count
            ? "<small>Score only</small>"
            : `<button data-event="${i}">${icon("play", 14)} ${count > 1 ? count + " servers" : x.servers[0].kind === "direct" ? "Watch here" : "Watch · Ads"}</button>`;
          return `<article><div class="eventTime">${live ? "<b>LIVE</b>" + (x.score ? '<span class="eventScore">' + esc(x.score) + "</span>" : "") : esc(when.format(x.start))}</div>
<div><small>${esc(x.sport)}${x.league ? " · " + esc(x.league) : ""}</small><h3>${esc(x.title)}</h3></div>
${live ? action : "<small>" + starts(x) + "</small>"}</article>`;
        })
        .join("") ||
      `<p>${busy || pending ? "Checking available video…" : failed === 3 ? "Guide unavailable. Check your connection." : watch ? "No streams passed the playback check for this selection. Try another sport or refresh." : "No matching events. Try another sport or time."}</p>`;
    list.onclick = (e) => {
      const button = e.target.closest("[data-event]");
      if (!button) return;
      const x = visible[button.dataset.event];
      if (x.end <= Date.now()) {
        draw();
        return;
      }
      cancelProbe();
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
    const directRequest = schedule("./assets/sports-feeds.json", directEvents);
    if (!events.length)
      directRequest.then(
        (rows) => {
          if (root.isConnected && busy && rows.length) {
            events = rows;
            options();
            draw(false);
          }
        },
        () => {},
      );
    const [direct, frames, fixtures, live] = await Promise.allSettled([
      directRequest,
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
  refresh.onclick = () => {
    cancelProbe();
    checks.clear();
    budget = 3;
    update();
  };
  checkMore.onclick = () => {
    budget += 3;
    draw(false);
  };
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
      options();
      for (const other of button.parentElement.children)
        other.setAttribute("aria-pressed", String(button === other));
      draw();
    };
  $("#openFeed").onclick = () => {
    cancelProbe();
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
    if (modal.open || document.hidden) {
      cancelProbe();
      return;
    }
    if (Date.now() - lastUpdate >= 60000) update();
    else if (filter === "Watch now" && !checking && waiting) draw(false);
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
  const servers = x.servers.filter(internal);
  if (!servers.length) return;
  const name = (i) => "Server " + (i + 1);
  openDialog(`<article class="cinema embed livePlayer">
    <div class="filmhead"><button data-close>${icon("left", 16)} Sports</button><h2>${esc(x.title)}</h2></div><div id="screen"></div>
    <div class="playerDeck"><div class="playerFooter"><div class="transport"></div></div>
    <div class="serverLine">
    <p id="streamNote" role="status"></p>
    <div class="serverBar" role="group" aria-label="Live servers"></div>
    <button id="moreServers" hidden></button>
    <div class="liveActions"></div></div></div></article>`);
  const bar = modal.querySelector(".serverBar"),
    note = $("#streamNote"),
    actions = modal.querySelector(".liveActions"),
    more = $("#moreServers");
  const buttons = servers.map((s, i) => {
    const el = document.createElement("button");
    el.onclick = () => switchTo(i);
    el.dataset.index = String(i);
    el.innerHTML = `<b>${name(i)}</b><small>${esc(s.language || (s.kind === "direct" ? "Direct" : "Live"))}</small>`;
    bar.append(el);
    return el;
  });
  let expanded = false,
    active = -1;
  function layout() {
    for (const [i, b] of buttons.entries()) {
      b.hidden =
        (servers[i].kind === "direct" && health(servers[i].url) === false) ||
        (i >= 6 && !expanded && i !== active);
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
  const screen = $("#screen");
  const mixer = mediaBar(screen,{live:true});
  const attempted = new Set();
  let cleanup = () => {},
    generation = 0;
  function stop() {
    generation++;
    mixer.reset();
    cleanup();
    cleanup = () => {};
    screen.playbackUI.reset();
    screen.playbackUI.replace();
  }
  disposePlayer = () => { stop(); mixer.dispose(); };
  function next() {
    for (let step = 1; step < servers.length; step++) {
      const i = (active + step) % servers.length;
      if (
        internal(servers[i]) &&
        !attempted.has(i) &&
        health(servers[i].url) !== false
      )
        return i;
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
    actions.innerHTML = `<button class="retryLive">Retry</button>${servers.some((s, j) => j !== i && internal(s)) ? '<button class="nextLive">Next server</button>' : ""}`;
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
      if (!current()) return;
      const video = screen.querySelector("video");
      if (video && video.readyState < 2) {
        failed();
        return;
      }
      note.textContent = "Still loading? Press play in the video or retry.";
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
      if (
        !started &&
        source.kind === "direct" &&
        health(source.url) === false
      ) {
        const video = screen.querySelector("video");
        const start = video.currentTime;
        video.ontimeupdate = () => {
          if (
            current() &&
            video.videoWidth &&
            video.currentTime - start >= 0.55
          ) {
            rememberHealth(source.url, true);
            video.ontimeupdate = null;
            layout();
          }
        };
      }
      if (!started) note.textContent = "Playing on " + name(i);
      started = true;
    }
    function failed() {
      if (!current()) return;
      if (source.kind === "direct") {
        rememberHealth(source.url, false);
        buttons[i].hidden = true;
      }
      const alternate = next();
      if (playbackPrefs().fallback && alternate >= 0 && attempted.size < 4) {
        switchTo(alternate, true);
        return;
      }
      stop();
      const message = document.createElement("p");
      message.textContent = "Stream unavailable";
      screen.playbackUI.replace(message);
      note.textContent =
        name(i) +
        " failed. Retry" +
        (servers.length > 1 ? " or select another server." : ".");
    }
    if (source.kind === "direct") {
      detach = directStream(screen, source.url, playing, failed, current, false, mixer);
      screen.playbackUI.reset(screen.querySelector("video"));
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
            mixer.bindPeer(e);
            screen.playbackUI.attach(e);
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
      screen.playbackUI.replace(frame);
    }
    installCast(null);
  }
  switchTo(0);
}

let hlsLibrary;
function directStream(screen, url, playing, failed, current, checking = false, mixer) {
  const video = document.createElement("video");
  video.controls = !checking;
  video.muted = checking;
  if (checking) {
    video.defaultMuted = true;
    video.tabIndex = -1;
    video.addEventListener(
      "canplay",
      () => {
        if (current()) video.play().catch(failed);
      },
      { once: true },
    );
  }
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute("x-webkit-airplay", "allow");
  screen.append(video);
  mixer?.bindVideo(video);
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
    engine = new Hls({
      maxBufferLength: checking ? 3 : 20,
      capLevelToPlayerSize: true,
      ...(checking ? { startLevel: 0, maxMaxBufferLength: 6 } : {}),
    });
    mixer?.bindHls(engine);
    engine.on(Hls.Events.ERROR, (_, err) => {
      if (err.fatal) failed();
    });
    engine.loadSource(url);
    engine.attachMedia(video);
  }
  connect().catch(failed);
  return () => {
    clearTimeout(stall);
    video.onplaying =
      video.onwaiting =
      video.ontimeupdate =
      video.onerror =
        null;
    engine?.destroy();
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
}
