// Only loaded when Sports is opened. Never put private feed keys in the public list.
const names = {
  football: "Soccer",
  amfootball: "American Football",
  race: "Motorsport",
  fight: "Fighting",
  hockey: "Ice Hockey",
};
const featured = ["Soccer", "NFL", "Basketball", "Baseball", "Formula 1", "American Football", "Boxing"];
// A provider's "live" status and a successful manifest request say nothing
// about decoding on this device. Probe direct video serially, without sound.
const checks = new Map();
function rememberHealth(url, ok, preferHls = false) {
  if (checks.size >= 180) checks.delete(checks.keys().next().value);
  checks.set(url, { ok, preferHls, until: Date.now() + (ok ? 600000 : 120000) });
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
      rememberHealth(url, ok, ok && video.dataset.hlsFallback === "true");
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
  if (/\b(f1|formula\s*(1|one))\b/i.test(title+" "+label)) return "Formula 1";
  if (/\b(nfl|national football league|american football)\b/i.test(title+" "+label)) return "American Football";
  if (/\b(wnba|nba|basketball)\b/i.test(title+" "+label)) return "Basketball";
  if (/\b(mlb|baseball)\b/i.test(title+" "+label)) return "Baseball";
  if (/^(soccer|football)$/i.test(label)) return "Soccer";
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
      sport: category(String(x.sport), String(x.title)),
      sports: Array.isArray(x.sports) ? x.sports.filter(s => typeof s === "string") : [],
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
  /^https:\/\/matchora\.(pro|st|cyou)\/embed\/match\/((?:ls|esc)?[1-9]\d{0,12})$/;
const channelURL =
  /^https:\/\/matchora\.(pro|st|cyou)\/embed\/channel\/([1-9]\d{0,12}|sb-[a-f0-9]{20})$/;
function extraListings(data) {
  const items = [];
  for (const x of data.events) {
    if (
      typeof x?.home !== "string" || !x.home.trim() ||
      typeof x.sport !== "string" ||
      x.finished ||
      !Number.isFinite(x.kickoff) ||
      typeof x.embed_url !== "string" ||
      !matchURL.test(x.embed_url) ||
      (x.id != null && String(x.id) !== x.embed_url.match(matchURL)[2])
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
      eventId: x.embed_url.match(matchURL)[2],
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
          : x.channel_count > 0 && (oldClient || !x.channels?.length)
            ? [{ kind: "channel", url: x.embed_url }] : [],
    });
  }
  return items;
}
// Only include recognisable sports networks, never the entire mixed directory.
// The channel endpoint lists broadcasters, not a guarantee of a live event.
const networks = [
  ["Soccer", /^(?:FIFA\+|Ligue 1\+|LaLiga Hypermotion TV|Bundesliga \(DAZN Stream\)|LA Liga|(?:LA Liga\||EPL|MLS) [\p{L}0-9 .'-]+)$/iu],
  ["Soccer", /^(?:Sky Sports (?:Football|Premier League)|Sky Sport (?:Football|Calcio|Bundesliga)|TNT Sports(?: [1-4])?|ASTRO (?:Football|Premier League)|DAZN (?:LaLiga|Diretta GOL Serie A)|beIN Sports?(?: [1-9])?(?: English| EN| Premium| AFC)?|Chelsea TV|LFCTV|MUTV|Real Madrid TV|Premier Sports(?: [12])?|LaLiga TV|MLS Season Pass|Fox Soccer Plus)$/i],
  ["American Football", /^(?:NFL(?: Channel| Network| RedZone)?|DAZN NFL(?: Network)?|Sky Sports NFL|[A-Za-z0-9 .'-]+ \(NFL\))$/i],
  ["Basketball", /^(?:NBA(?: TV(?: International)?| Fast Channel)?|WNBA(?: on ION)?|DAZN NBA|beIN Sports NBA|DAZN Baloncesto|[A-Za-z0-9 .'-]+ \(NBA\))$/i],
  ["Baseball", /^(?:MLB(?: Network| Strike Zone| EI)?|MLB [A-Za-z .'-]+ \(MLB\))$/i],
  ["Formula 1", /^(?:Sky Sports? (?:F1|Formula 1)(?: DE| IT)?|DAZN F1|F1(?: TV(?: Germany| Live| Main (?:English|France)| Spanish)?)?|Formula 1 TV|ANT1\+ F1)$/i],
  ["Motorsport", /^(?:Motorsport TV|DAZN MotoGP|MotoGP|Fox Sports Racing|Sky Sports Racing|Eurosport [12])$/i],
  ["Ice Hockey", /^(?:NHL Network|NHL|[A-Za-z .'-]+ \(NHL\))$/i],
  ["Boxing", /^(?:DAZN (?:Boxing TV|Matchroom Boxing|Ringside)|Sky Sports Box Office|BoxNation)$/i],
  ["Combat sports", /^(?:WWE Network|UFC|DAZN Combat)$/i],
  ["Cricket", /^(?:Sky Sports Cricket|Willow(?: TV)?|Star Sports [1-3])$/i],
  ["Golf", /^(?:Sky Sports Golf|Golf Channel|DAZN PGA Tour)$/i],
  ["Tennis", /^(?:Sky Sports Tennis|Tennis Channel)$/i],
  ["Multisport", /^(?:ESPN(?:2| Deportes|U|ews| Ocho)?|Fox Sports(?: [12])?|Sky Sports (?:Mix|News|Action|Main Event))$/i],
];
function channelListings(data) {
  if (!Array.isArray(data?.channels)) throw Error("No channel directory");
  const rows = [];
  for (const group of data.channels) {
    if (typeof group?.name !== "string" || !Array.isArray(group.feeds)) continue;
    const title = group.name.trim();
    const sport = networks.find(([, pattern]) => pattern.test(title))?.[0];
    if (!sport || title.length > 90) continue;
    const servers = [];
    for (const feed of group.feeds) {
      if (typeof feed?.embed_url !== "string" || !channelURL.test(feed.embed_url) ||
          feed.dead || feed.playing === false || servers.some(s => s.url === feed.embed_url)) continue;
      const country = /^[A-Z]{2}$/.test(feed.country) ? feed.country : "";
      servers.push({kind:"channel", url:feed.embed_url, language:country});
    }
    if (!servers.length) continue;
    const priority = c => c.language === region ? 0 : ["GB","UK","US","CA","AU"].includes(c.language) ? 1 : 2;
    servers.sort((a,b) => priority(a) - priority(b));
    rows.push({sport, title, league:"Sports channel", start:0, end:Infinity,
      directory:true, servers:servers.slice(0,16)});
  }
  return rows.sort((a,b) => Number(a.title.includes("("))-Number(b.title.includes("(")) || a.title.localeCompare(b.title));
}
function matchesSport(x, sport) {
  if (sport === "All sports") return true;
  if (sport === "NFL") return x.sport === "American Football" &&
    /\b(?:nfl|national football league)\b/i.test(x.title+" "+x.league);
  return x.sport === sport || x.sports?.includes(sport);
}
function searchTerms(x) {
  return [x.sport, x.title, x.league, ...(x.sports || []),
    x.sport==="Formula 1"?"F1 Formula One":"",
    x.sport==="Soccer"?"football":"",
    /^EPL /i.test(x.title)?"Premier League":"",
    /^MLS /i.test(x.title)?"Major League Soccer":"",
    /^LA Liga/i.test(x.title)?"LaLiga":"",
    matchesSport(x,"NFL")?"NFL National Football League":""].join(" ").toLowerCase();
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
  if (x.league === "Sports channel") return "channel|" + normal(x.sport) + "|" + normal(x.title);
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
function schedule(url, convert, ttl = 60000, force = false) {
  const cached = requests.get(url);
  if (!force && cached?.expires > Date.now()) return cached.promise;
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
      if (requests.get(url)?.promise === promise) requests.delete(url);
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
export function guide(root, previous) {
  if (viewer.kids) return;
  root.innerHTML = `<div class="sportsTop"><h1>Live sports</h1><button id="liveRefresh">Refresh</button></div>
 <div class="sportsFilters"><div role="group" aria-label="Schedule">
 <button aria-pressed="true">Watch now</button><button aria-pressed="false">Channels</button><button aria-label="Live scores" aria-pressed="false">Live scores</button><button aria-label="Upcoming" aria-pressed="false">Upcoming</button></div>
 <input type="search" aria-label="Search sports" placeholder="Team, channel, league or event"><select aria-label="Sport"></select></div>
 <div id="sportPicks"></div>
 <div class="sportsInfo"><span role="status"></span><button id="openFeed">Open stream link</button></div>
 <p id="sportHint" hidden></p>
 <button id="browseSports" hidden></button>
 <section id="eventList" aria-label="Sports events"></section>
 <button id="checkMore" hidden>Check more channels</button><button id="moreEvents" hidden>Show more</button>
 <p class="sportsNote">Channels play here and may include commercials or replays. Live scores and upcoming fixtures are separate from video coverage. All times are local.</p>`;
  let events = [], guideRows = [], directory = [], loadingChannels=false, directoryFailed=false, lastMarkup="",
    filter = previous?.tab || "Watch now",
    sport = previous?.sport || "All sports",
    limit = 24,
    busy = 0,
    failed = 0;
  const tabs = Array.from(root.querySelectorAll(".sportsFilters [role=group] button"));
  const list = $("#eventList"),
    input = root.querySelector("input"),
    select = root.querySelector("select"),
    status = root.querySelector("[role=status]"),
    more = $("#moreEvents"),
    picks = $("#sportPicks"),
    refresh = $("#liveRefresh");
  if (previous) {
    input.value = previous.query || "";
    for (const button of tabs)
      button.setAttribute("aria-pressed", String(button.textContent === filter));
  }
  const options = () => {
    const shortlist=featured;
    const sports = [
      "All sports", ...shortlist,
      ...[...new Set([...events,...directory].map(x=>x.sport).concat(sport))]
        .filter(x=>x!=="All sports"&&!shortlist.includes(x)).sort(),
    ];
    select.innerHTML = sports
      .map((name) => `<option>${esc(name)}</option>`)
      .join("");
    select.value = sport;
    const focusName = picks.contains(document.activeElement)
      ? document.activeElement.textContent
      : null;
    picks.innerHTML = sports
      .slice(0, 1+featured.length)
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
  const browse = $("#browseSports");
  browse.onclick = () => {
    const target = tabs[filter === "Channels" ? 3 : 1];
    target.click();
    target.focus();
  };
  const metered = !!navigator.connection?.saveData;
  const batch = metered ? 4 : 8;
  let pagination, lastDirect, checking = null,
    waiting = false,
    budget = batch;
  function cancelProbe() {
    checking?.stop();
    checking = null;
  }
  const observer = new MutationObserver(() => {
    if (root.isConnected) return;
    cancelProbe();
    observer.disconnect();
    pagination?.disconnect();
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
    const channels = filter === "Channels";
    const watch = channels || filter === "Watch now";
    const rows = channels ? combine([...events.filter(x=>x.league==="Sports channel"), ...directory]) : guideRows;
    const matches = x => matchesSport(x,sport) && (!term || searchTerms(x).includes(term));
    const eligible = guideRows.filter(x=>x.league!=="Sports channel" && matches(x));
    const liveCount = eligible.filter(mode).length;
    const upcomingCount = eligible.length-liveCount;
    for(const [key,n] of [["Live scores",liveCount],["Upcoming",upcomingCount]]){
      const tab=tabs.find(b=>b.textContent===key);
      tab.dataset.count=String(n);
    }
    const matching = rows.filter(x=>x.end>Date.now() && matches(x) &&
      (channels || (filter==="Upcoming" ? !mode(x) : mode(x))) &&
      (watch || x.league!=="Sports channel"));
    const visible = [], appOnly = [];
    const queue = new Set();
    for (const x of matching) {
      if (!watch) {
        visible.push({...x,servers:[]});
        continue;
      }
      const valid = x.servers.filter(s=>internal(s) && (s.kind==="direct" ? health(s.url)===true : health(s.url)!==false));
      if (!valid.some(s=>s.kind==="direct")) {
        const next=x.servers.find(s=>s.kind==="direct" && health(s.url)===undefined);
        if(next)queue.add(next.url);
      }
      if (valid.length) visible.push({ ...x, servers: valid });
      else if(channels && x.servers.some(s=>s.kind==="channel" && !internal(s)))appOnly.push({...x,servers:[],appOnly:true});
    }
    visible.sort((a,b)=>
      Number(a.league==="Sports channel")-Number(b.league==="Sports channel") ||
      Number(b.servers[0]?.kind==="direct")-Number(a.servers[0]?.kind==="direct") ||
      a.start-b.start);
    const directCount=visible.filter(x=>x.servers[0]?.kind==="direct").length;
    const available=visible.length;
    visible.push(...appOnly);
    if(reset)budget=Math.max(batch,directCount);
    if(checking&&!queue.has(checking.url))cancelProbe();
    // One decoder at a time. Extend the batch as viewers scroll, or on demand on metered devices.
    waiting=watch&&queue.size>0&&directCount<budget;
    checkMore.hidden=!watch||!queue.size||waiting;
    if(waiting&&!checking&&!modal.open&&!document.hidden){
      const url=queue.values().next().value;
      checking={url,stop:probe(url,root,()=>{checking=null;draw(false)})};
    }
    const pending=waiting||!!checking;
    const modeBusy=busy||(channels&&loadingChannels);
    const summary=channels
      ? directCount+" verified here"+(available>directCount?" · "+(available-directCount)+" provider listings":"")+
          (appOnly.length?" · "+appOnly.length+" in the app":"")+(directoryFailed?" · Channel directory unavailable":"")
      : watch ? available+" available" : visible.length+(filter==="Upcoming"?" upcoming":" live");
    const message=summary+(pending?" · Checking playback…":modeBusy?" · Updating…":failed?" · Some listings unavailable":"");
    if(status.textContent!==message)status.textContent=message;
    const hint=channels
      ? appOnly.length?"App only listings can be tried in WeeMovies for Android, TV or Windows. Coverage varies.":"Provider listings are unverified and may include ads or replays."
      : watch&&!available&&!pending&&!busy?"No verified video here right now. Check Channels, Live scores or Upcoming.":"";
    const help=$("#sportHint");
    help.hidden=!hint;help.textContent=hint;
    browse.hidden = !watch || visible.length > 0 || !!modeBusy || pending;
    browse.textContent = channels ? "See upcoming events" : "Browse channels";
    const markup =
      visible.slice(0,limit).map((x,i)=>{
        const live=mode(x),count=x.servers.length,channel=x.league==="Sports channel";
        const direct=x.servers[0]?.kind==="direct";
        const action=x.appOnly?'<small class="appOnly">App only</small>'
          : !count?"<small>Score only</small>"
          : '<button data-event="'+i+'">'+icon("play",14)+" "+
            (count>1?count+" servers":direct?"Watch here":channel?"Try channel":"Watch · Ads")+"</button>";
        const badge=channel?(direct?'<b class="isReady">ON AIR</b>':"<small>Channel</small>"):
          live?"<b>LIVE</b>"+(x.score?'<span class="eventScore">'+esc(x.score)+"</span>":""):esc(when.format(x.start));
        return '<article><div class="eventTime">'+badge+'</div><div><small>'+esc(x.sport)+
          (x.league?" · "+esc(x.league):"")+'</small><h3>'+esc(x.title)+'</h3></div>'+
          (live?action:"<small>"+starts(x)+"</small>")+"</article>";
      }).join("") ||
      (modeBusy || pending ? "<p>Checking available listings…</p>" :
       failed===3 ? "<p>Guide unavailable. Check your connection.</p>" :
       watch ? "" :
       "<p>No matching events. Try another sport or time.</p>");
    if(markup!==lastMarkup){
      list.innerHTML=markup;lastMarkup=markup;
    }
    // In Channels, hundreds of provider listings may follow the last direct
    // feed. Start the next batch before those listings scroll into view.
    const boundary = channels && !checkMore.hidden && directCount > 0
      ? list.children[directCount - 1] : null;
    if (pagination && lastDirect !== boundary) {
      if (lastDirect) pagination.unobserve(lastDirect);
      if (boundary) pagination.observe(boundary);
      lastDirect = boundary;
    }
    list.onclick=e=>{
      const button=e.target.closest("[data-event]");
      if(!button)return;
      const x=visible[button.dataset.event];
      if(!x||x.appOnly||x.end<=Date.now()){draw();return}
      cancelProbe();sportsPlayer(x);
    };
    more.hidden=visible.length<=limit;
    list.querySelectorAll("article").forEach((article,index)=>{
      article.dataset.key=visible[index].key;
      if(focused===article.dataset.key&&!article.contains(document.activeElement))
        article.querySelector("button")?.focus({preventScroll:true});
    });
  }
  async function readDirectory(force=false) {
    if(loadingChannels)return;
    loadingChannels=true;directoryFailed=false;
    try {
      directory=await schedule("https://matchora.st/api/v1/channels",channelListings,600000,force);
    }catch{directoryFailed=true}
    loadingChannels=false;
    if(!root.isConnected)return;
    options();draw(false);
  }
  function populate(){
    guideRows=combine(events);
    options();draw(false);
  }
  let lastUpdate=0,lastDraw=0;
  const sources=[
    ["./assets/sports-feeds.json",directEvents,300000],
    ["https://api.esportex.site/api/streams",listings,60000],
    ["https://matchora.st/api/v1/schedule",extraListings,300000],
    ["https://matchora.st/api/v1/live",extraListings,60000],
  ];
  const saved=new Map();
  function merge(){
    const read=i=>saved.get(i)?.rows||[];
    const live=read(3);
    const ids=new Set(live.map(x=>x.eventId));
    // The limited live endpoint omits score-only events, sometimes entire leagues.
    // Never let an empty live response erase all the games in the schedule.
    const fixtures=read(2).filter(x=>!ids.has(x.eventId)&&
      (x.live || x.start>Date.now()-15*60000));
    events=[...read(0),...read(1),...live,...fixtures];
    populate();
  }
  async function update(force=false) {
    if(busy||!root.isConnected)return;
    busy=sources.length;failed=0;
    lastUpdate=Date.now();refresh.disabled=true;
    if(filter==="Channels")readDirectory(force);
    if(!events.length)populate();
    await Promise.all(sources.map(async([url,convert,ttl],i)=>{
      try {
        const rows=await schedule(url,convert,ttl,force);
        saved.set(i,{rows,at:Date.now()});
      }catch{
        if(i!==3)failed++;
        // Retain recent answers across a transient outage, never indefinitely.
        if(Date.now()-(saved.get(i)?.at||0)>ttl*2)saved.delete(i);
      }
      if(!root.isConnected)return;
      busy--;
      if(!busy)refresh.disabled=false;
      merge();
    }));
  }
  refresh.onclick=()=>{
    cancelProbe();checks.clear();budget=batch;update(true);
  };
  function extend(){
    if(checkMore.hidden||!root.isConnected||modal.open||document.hidden)return;
    budget+=batch;draw(false);
  }
  checkMore.onclick=extend;
  // Do not spend data testing the entire catalogue on entry.
  if(!metered&&window.IntersectionObserver){
    pagination=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting))extend();
    },{rootMargin:"0px 0px 320px 0px"});
    pagination.observe(checkMore);
  }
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
  for (const button of tabs)
    button.onclick = () => {
      filter = button.textContent;
      if(filter==="Channels")readDirectory();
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
    else if (!checking && waiting) draw(false);
    else if (
      events.some(
        (x) =>
          (x.start > lastDraw && x.start <= Date.now()) ||
          (x.end > lastDraw && x.end <= Date.now()),
      )
    )
      populate();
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
  function next(manual = false) {
    for (let step = 1; step < servers.length; step++) {
      const i = (active + step) % servers.length;
      if (
        internal(servers[i]) &&
        !attempted.has(i) &&
        (health(servers[i].url) !== false || (manual && servers[i].kind !== "direct"))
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
        const j = next(true);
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
      if (!started && source.kind !== "direct") rememberHealth(source.url, true);
      if (!started) note.textContent = "Playing on " + name(i);
      started = true;
    }
    function failed() {
      if (!current()) return;
      rememberHealth(source.url, false);
      if (source.kind === "direct") buttons[i].hidden = true;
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
  const mp4 = /\.mp4$/i.test(new URL(url).pathname);
  let nativeHls = !mp4 && !!video.canPlayType("application/vnd.apple.mpegurl") &&
    !(health(url) && checks.get(url)?.preferHls);
  video.controls = !checking;
  video.muted = checking;
  if (checking) {
    video.defaultMuted = true;
    video.tabIndex = -1;
    video.addEventListener(
      "canplay",
      () => {
        const initial = nativeHls;
        if (current()) video.play().catch(() => {
          if (current() && initial === nativeHls) onMediaError();
        });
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
  // Some mobile browsers advertise HLS and even emit "playing" before
  // rejecting the media. Try the same URL once through our bundled decoder.
  function onMediaError() {
    if (!current()) return;
    if (!nativeHls || !(window.MediaSource || window.ManagedMediaSource)) {
      failed();
      return;
    }
    nativeHls = false;
    video.dataset.hlsFallback = "true";
    clearTimeout(stall);
    video.removeAttribute("src");
    video.load();
    connect().catch(failed);
  }
  video.onerror = onMediaError;
  async function connect() {
    if (mp4 || nativeHls) {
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
