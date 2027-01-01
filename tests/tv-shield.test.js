const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require("playwright-core");

const playerPage = `
  <link rel="preload" href="https://ads.invalid/loader.js" as="script">
  <script src="https://ads.invalid/loader.js"></script>
  <script src="/js/main.js" type="module"></script>
  <iframe src="https://ads.invalid/pop"></iframe>
  <div class="ad-overlay">Ad</div>
  <div role="dialog">Please install Ad Blocker Unlimited to unlock the content</div>
  <video poster="https://ads.invalid/poster.jpg"></video>
  <div id="ap-server-options">
    <button class="ap-menu-option active">👑 Crown Original Audio 1080p</button>
    <button class="ap-menu-option">👑 Crown Tamil 720p</button>
    <button class="ap-menu-option">🌟 Express Original Audio 2160</button>
    <button class="ap-menu-option">🌟 Express Original Audio 1080</button>
    <button class="ap-menu-option">✨ Swift Original Audio Auto</button>
    <button class="ap-menu-option">Unverified 720p</button>
  </div>`;
const moduleCode = `
  const video = document.querySelector("video");
  localStorage.setItem("frameOnly", "yes");
  const script = document.createElement("script");
  script.src = "https://ads.invalid/new.js";
  document.head.append(script);
  const extra = document.createElement("script");
  extra.src = "https://playapi.cyou/js/extra-ad.js";
  document.head.append(extra);
  video.addEventListener("keydown", event => {
    if(event.key !== "x") return;
    document.body.insertAdjacentHTML("beforeend", '<div role="alertdialog">Download a VPN to continue watching</div>');
    document.body.insertAdjacentHTML("beforeend", '<button id="trap" slot="screen">Unknown prompt</button>');
    video.slot = "other";
    video.controls = !video.controls;
    const nested = document.createElement("div");
    nested.innerHTML = "<audio autoplay></audio><video autoplay></video>";
    document.body.append(nested);
    document.body.insertAdjacentHTML("beforeend", '<dialog>Install software</dialog>');
    const cover = document.createElement("div");
    cover.id = "cover";
    Object.assign(cover.style, {position:"fixed",inset:"0",zIndex:9999});
    document.documentElement.append(cover);
    document.querySelector("dialog").showModal();
    window.open("https://ads.invalid/");
  });
  Object.defineProperty(video,"readyState",{get:()=>4});
  const ready=()=>{
    video.dispatchEvent(new Event("loadedmetadata"));
    video.dispatchEvent(new Event("canplay"));
  };
  for (const btn of document.querySelectorAll(".ap-menu-option")) {
    btn.onclick = () => {
      document.querySelector(".active").classList.remove("active");
      btn.classList.add("active");
      setTimeout(ready,10);
    };
  }
  ready();
  document.body.dataset.ready = "yes";`;

async function launch(
  t,
  ua,
  { hasTouch = false, hlsScript = "", playerScript = moduleCode } = {},
) {
  const base = "https://hob32.github.io/MOV732/";
  const boot = (channel) => chromium.launch({ channel, chromiumSandbox: true });
  const browser =
    process.env.WM_WEBKIT === "1"
      ? await webkit.launch()
      : await boot("chrome").catch(() => boot("msedge"));
  t.after(() => browser.close());
  const p = await browser.newPage({
    serviceWorkers: "block",
    hasTouch,
    userAgent: ua,
    viewport: { width: 1280, height: 720 },
  });
  p.setDefaultTimeout(5500);
  const errors = [],
    docs = [],
    embeds = [],
    ads = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("popup", () => errors.push("unexpected popup"));
  t.after(() => {
    assert.deepEqual(ads, []);
    assert.deepEqual(errors, []);
  });
  const headers = { "Access-Control-Allow-Origin": "*" };
  await p.route("**/*", (r) => {
    const q = r.request(),
      u = new URL(q.url());
    if (q.resourceType() === "document") docs.push(u.href);
    if (u.hostname === "ads.invalid" || u.pathname.endsWith("extra-ad.js"))
      ads.push(u.href);
    if (u.href.startsWith(base))
      return r.fulfill({
        path: path.resolve(
          __dirname,
          "..",
          u.pathname.slice(new URL(base).pathname.length) || "index.html",
        ),
      });
    if (u.pathname.includes("/catalog/show/"))
      return r.fulfill({
        headers,
        json: [
          { number: 1, count: 2 },
          { number: 2, count: 2 },
        ],
      });
    if (u.hostname === "cdn.jsdelivr.net" || u.hostname === "playapi.cyou") {
      if (u.pathname.startsWith("/embed/")) {
        if (q.resourceType() === "document")
          return r.fulfill({
            contentType: "text/html",
            body: "Standard player",
          });
        embeds.push(u.pathname);
        return r.fulfill({
          headers,
          contentType: "text/html",
          body: playerPage,
        });
      }
      if (u.pathname === "/style.css")
        return r.fulfill({ headers, contentType: "text/css", body: "" });
      return r.fulfill({
        headers,
        contentType: "application/javascript",
        body:
          u.pathname === "/js/main.js"
            ? playerScript
            : u.hostname === "cdn.jsdelivr.net"
              ? hlsScript
              : "",
      });
    }
    return r.abort();
  });
  await p.goto(base);
  return { p, docs, embeds };
}


const versionFixture = (main,backup)=>moduleCode
  .replace("const ready=()=>", "Object.defineProperty(video,'duration',{get:()=>document.querySelector('.active')===document.querySelector('.ap-menu-option')?"+main+":"+backup+"});const ready=()=>");
test("Wrong title switches a same-length bad copy on request, preserving the episode and viewer preferences", async t => {
  const {p,embeds}=await launch(t,"Android TV",{playerScript:versionFixture(4080,4080)});
  await p.evaluate(()=>{
    savePlayback({fallback:false});
    embedPlayer({id:"t236235",year:"2024",title:"The Gentlemen"});
  });
  await p.waitForSelector('[data-tv-choice="0"][aria-pressed=true]',{state:"attached"});
  if (await p.isVisible(".screenSources")) await p.click(".screenSources");
  await p.click("#wrongTitle");
  await p.frameLocator("#screen iframe").locator("button.ap-menu-option.active").filter({hasText:"Swift"}).waitFor({state:"attached"});
  assert.equal(await p.locator('button[data-tv-choice="0"]').count(),0);
  assert.equal(await p.evaluate(()=>playbackPrefs().fallback),false);
  assert.deepEqual(embeds,["/embed/tv/236235/1/1"]);
});
test("A TV episode under The Gentlemen movie ID is hidden, then a matching film backup is shown", async t=>{
  const {p,embeds}=await launch(t,"Android TV",{playerScript:versionFixture(4080,6772)});
  await p.evaluate(()=>embedPlayer({id:"522627",year:"2020",title:"The Gentlemen",genres:["Comedy"]}));
  await p.waitForSelector('button[data-tv-choice="1"][aria-pressed=true]');
  assert.equal(await p.locator('button[data-tv-choice="0"]').count(),0);
  const v=p.frameLocator("#screen iframe").locator('video[slot="screen"]');
  assert.equal(await v.evaluate(v=>v.duration),6772);
  assert.deepEqual(embeds,["/embed/movie/522627"]);
  assert.equal(await p.evaluate(()=>progress({id:"522627"})?.duration||0),0);
});
test("When every source for the film is an episode the player fails closed, while the actual episode opens", async t=>{
  const {p,embeds}=await launch(t,"Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0)",{playerScript:versionFixture(4080,4080)});
  await p.evaluate(()=>embedPlayer({id:"522627",year:"2020",title:"The Gentlemen",genres:["Comedy"]}));
  await p.waitForSelector(".loadFailure");
  assert.match(await p.innerText(".loadFailure"),/didn’t match The Gentlemen.*film/);
  assert.equal(await p.textContent(".loadFailure .primary"), "Back to details");
  assert.equal(await p.locator("#screen iframe").count(),0);
  await p.click("dialog .close");
  await p.evaluate(()=>embedPlayer({id:"t236235",year:"2024",title:"The Gentlemen",genres:["Comedy"]}));
  const v=p.frameLocator("#screen iframe").locator('video[slot="screen"]');
  await v.waitFor();
  assert.equal(await v.evaluate(v=>v.duration),4080);
  assert.deepEqual(embeds,["/embed/movie/522627","/embed/tv/236235/1/1"]);
});
test("A different movie with an unrelated runtime is blocked using its live catalogue reference",async t=>{
  const {p}=await launch(t,"Android TV",{playerScript:versionFixture(3700,3720)});
  await p.route("**/catalog/identity/movie/1234567",r=>r.fulfill({headers:{"access-control-allow-origin":"*"},json:{path:"movie/1234567",seconds:7150}}));
  await p.evaluate(()=>embedPlayer({id:"1234567",year:"2017",title:"Feature"}));
  await p.waitForSelector(".loadFailure");
  assert.match(await p.innerText(".loadFailure"),/didn’t match Feature/);
});

test("An explicit mismatched ID on a direct player cannot save progress or switch titles", async t=>{
  const {p}=await launch(t,"Mozilla/5.0 Chrome/133");
  await p.route("https://cinesrc.st/**",r=>r.fulfill({contentType:"text/html",body:"Backup"}));
  await p.evaluate(()=>{
    setTVShield(false);
    savePlayback({fallback:true,server:"3"});
    embedPlayer({id:"522627",title:"The Gentlemen",year:"2020"});
  });
  await p.frameLocator("#screen iframe").locator("body").evaluate(()=>parent.postMessage({
    type:"PLAYER_EVENT",data:{event:"timeupdate",tmdbId:236235,mediaType:"tv",currentTime:60,duration:6780}
  },"https://hob32.github.io"));
  await p.waitForSelector('#screen iframe[src*="cinesrc.st/embed/movie/522627"]');
  assert.equal(await p.evaluate(()=>progress({id:"522627"})?.position || 0),0);
  assert.equal(await p.evaluate(()=>playbackPrefs().server),"3");
});
test("A stale film lookup cannot interrupt another movie with the same display title", async t=>{
  const {p}=await launch(t,"Android TV",{playerScript:versionFixture(4080,4080)});
  let release, started;
  const waiting=new Promise(resolve=>{release=resolve});
  const requested=new Promise(resolve=>{started=resolve});
  const headers={"access-control-allow-origin":"*"};
  await p.route("**/catalog/identity/movie/991",async r=>{
    started();
    await waiting;
    await r.fulfill({headers,json:{path:"movie/991",seconds:6900}});
  });
  await p.route("**/catalog/identity/movie/992",r=>r.fulfill({headers,json:{path:"movie/992",seconds:4080}}));
  await p.evaluate(()=>embedPlayer({id:"991",title:"Shared title"}));
  await requested;
  await p.evaluate(()=>embedPlayer({id:"992",title:"Shared title"}));
  const video=p.frameLocator('#screen iframe[src*="id=992"]').locator("video[slot=screen]");
  await video.waitFor();
  release();
  await p.evaluate(()=>playbackReference("movie/991"));
  assert.equal(await video.evaluate(el=>el.duration),4080);
  assert.equal(await p.locator(".loadFailure").count(),0);
});
test("A duration correction after playback starts blocks the incompatible cut and discards only its resume point", async t=>{
  const {p}=await launch(t,"Android TV",{playerScript:versionFixture(6780,4080)
    .replace("?6780:4080","?Number(video.dataset.length||6780):4080")});
  await p.evaluate(()=>{
    savePlayback({fallback:false});
    checkpoint({id:"522627"},51,6780);
    embedPlayer({id:"522627",title:"The Gentlemen",year:"2020"});
  });
  const video=p.frameLocator("#screen iframe").locator("video[slot=screen]");
  await video.evaluate(el=>{
    Object.defineProperty(el,"currentTime",{value:107});
    el.dispatchEvent(new Event("pause"));
  });
  await p.waitForFunction(()=>progress({id:"522627"})?.position===107);
  await video.evaluate(el=>{
    el.dataset.length="4080";
    el.dispatchEvent(new Event("durationchange"));
  });
  await p.waitForSelector(".loadFailure");
  assert.equal(await p.evaluate(()=>progress({id:"522627"})?.position||0),51);
});

test("TV browser projects only native video, including after a delayed prompt or a slot injection", async (t) => {
  const { p, docs, embeds } = await launch(
    t,
    "Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0)",
  );
  await p.evaluate(() => {
    savePlayback({ server: "2", fallback: true });
    embedPlayer({ id: "27205", title: "Test movie" });
  });
  const player = p.frameLocator("#screen iframe");
  await player.locator("body[data-ready]").waitFor();
  assert.equal(
    await p.getAttribute("#screen iframe", "sandbox"),
    "allow-scripts",
  );
  assert.equal(await p.innerText("#shieldState"), "TV Shield · Server 1");
  assert.equal(await p.locator("[data-server], [data-pref=server]").count(), 0);
  assert.equal(
    await player.locator("body").evaluate(() => window.origin),
    "null",
  );
  assert.equal(await p.evaluate(() => localStorage.getItem("frameOnly")), null);
  await player.locator("video[slot=screen]:not([controls])").press("x");
  await player.locator("#trap").waitFor({ state: "attached" });
  assert.equal(
    await player
      .locator("iframe,#cover,audio,video:not([slot=screen])")
      .count(),
    0,
  );
  assert.deepEqual(
    await player
      .locator("video")
      .evaluate((v) => [
        v.controls,
        document.elementFromPoint(innerWidth / 2, innerHeight / 2) === v,
        ...Array.from(
          document.querySelectorAll("body > :not(video)"),
          (el) => el.getClientRects().length,
        ),
      ])
      .then(([controls, onTop, ...sizes]) => [
        controls,
        onTop,
        sizes.every((n) => n === 0),
      ]),
    [false, true, true],
  );
  // Native iOS fullscreen moves the video outside the custom controls.
  const projected = player.locator("video[slot=screen]");
  await projected.dispatchEvent("webkitbeginfullscreen");
  assert.equal(await projected.evaluate((v) => v.controls), true);
  await projected.dispatchEvent("webkitendfullscreen");
  assert.equal(await projected.evaluate((v) => v.controls), false);
  await p.evaluate(() => postMessage({ type: "wee:tv-error" }, "*"));
  await p.waitForFunction(() => document.querySelector("#loadHelp").hidden);
  assert.equal(await p.locator("#screen iframe").count(), 1);
  await p.locator("#screen iframe").dispatchEvent("error");
  await p.waitForSelector(".loadFailure");
  assert.equal(await p.locator("#screen iframe").count(), 0);
  await p.click(".loadFailure .primary");
  await player.locator("body[data-ready]").waitFor();
  assert.deepEqual(embeds, ["/embed/movie/27205", "/embed/movie/27205"]);
  assert.equal(await p.evaluate(() => playbackPrefs().server), "2");
  assert.ok(
    docs.every((url) => url.startsWith("https://hob32.github.io/MOV732/")),
  );
});

test("TV source selection groups resolutions, keeps audio separate and never loads other iframe servers", async (t) => {
  const { p, docs, embeds } = await launch(t, "Android TV");
  await p.evaluate(() => embedPlayer({ id: "27205", title: "Movie" }));
  const player = p.frameLocator("#screen iframe");
  const rows = p.locator("button[data-tv-choice]");
  await rows.first().waitFor();
  assert.deepEqual(await rows.allTextContents(), [
    "Server 1",
    "Backup 1",
    "Backup 2",
  ]);
  await p.selectOption('[data-tv-choice="audio"]', "Tamil");
  await player
    .locator(".active")
    .filter({ hasText: "Tamil" })
    .waitFor({ state: "attached" });
  // Different-language backups require an explicit server selection.
  await p.waitForSelector(".resolution select:disabled");
  assert.equal(await p.locator(".resolution optgroup").count(), 0);
  await rows.nth(1).press("Enter");
  await p.waitForSelector('[data-tv-choice="1"][aria-pressed="true"]');
  assert.match(await player.locator(".active").textContent(), /1080/);
  await player.locator("video[slot=screen]").dispatchEvent("error");
  await p.waitForSelector('[data-tv-choice="2"][aria-pressed="true"]');
  assert.equal(await p.innerText("#shieldState"), "TV Shield · Backup 2");
  await player.locator("video[slot=screen]").dispatchEvent("error");
  await p.waitForSelector('[data-tv-choice="0"][aria-pressed="true"]');
  await player.locator("video[slot=screen]").dispatchEvent("error");
  await p.waitForSelector(".loadFailure");
  assert.equal(await rows.count(), 0);
  assert.equal(embeds.length, 1);
  assert.ok(
    docs.every((url) => url.startsWith("https://hob32.github.io/MOV732/")),
  );
});

test("The toolbar controls the active stream and keeps the selected quality, sound and crop on reload", async (t) => {
  const { p } = await launch(t, "Mozilla/5.0 Chrome/133");
  await p.evaluate(() => embedPlayer({ id: "27205", title: "Test film" }));
  const video = p.frameLocator("#screen iframe").locator("video[slot=screen]");
  const quality = p.locator(".resolution select");
  const backup = p.locator('button[data-tv-choice="1"]');
  const source = p.frameLocator("#screen iframe").locator(".active");
  await quality.waitFor();
  await video.evaluate((v) =>
    Object.defineProperty(v, "videoHeight", {
      get: () =>
        document.querySelector(".active").textContent.includes("2160")
          ? 2160
          : 1080,
    }),
  );
  await quality
    .locator('option[value="source-1-2160"]')
    .waitFor({ state: "attached" });
  assert.equal(await quality.isDisabled(), false);
  await backup.click();
  await p.waitForSelector('.resolution option[value="2160"]', {
    state: "attached",
  });
  assert.deepEqual(
    await quality
      .locator(":scope > option")
      .evaluateAll((opts) => opts.map((o) => o.value)),
    ["best", "2160", "1080"],
  );
  await quality.selectOption("2160");
  await source.filter({ hasText: "2160" }).waitFor({ state: "attached" });
  await p.waitForFunction(
    () => JSON.parse(readPref("videoControls") || "{}").quality === 2160,
  );
  await p.locator(".soundLevel").evaluate((el) => {
    el.value = "43";
    el.dispatchEvent(new Event("input"));
    el.dispatchEvent(new Event("change"));
  });
  await p.click(".soundToggle");
  await p.click(".screenFit");
  await p.selectOption(".quickSpeed select", "1.5");
  const verify = () =>
    video.evaluate(async (el) => {
      for (
        let i = 0;
        i < 50 &&
        (el.volume !== 0.43 ||
          !el.muted ||
          el.playbackRate !== 1.5 ||
          el.style.objectFit !== "cover");
        i++
      )
        await new Promise((r) => setTimeout(r, 20));
      return [el.volume, el.muted, el.playbackRate, el.style.objectFit];
    });
  assert.deepEqual(await verify(), [0.43, true, 1.5, "cover"]);
  await p.click("#retry");
  await p.waitForSelector('[data-tv-choice="0"][aria-pressed="true"]');
  await quality.waitFor();
  await backup.click();
  await source.filter({ hasText: "2160" }).waitFor({ state: "attached" });
  assert.deepEqual(await verify(), [0.43, true, 1.5, "cover"]);
  await p.click(".soundToggle");
  await p.waitForSelector('.soundToggle[aria-pressed="false"]');
  await p.evaluate(() =>
    window.postMessage(
      { type: "wee:media", levels: [777, 888], volume: 1, muted: true },
      "*",
    ),
  );
  await p.waitForFunction(
    () => document.querySelector(".resolution select").value === "2160",
  );
  assert.equal(await p.locator(".soundLevel").inputValue(), "43");
  assert.equal(await quality.locator('option[value="777"]').count(), 0);
});

// Keep the real sandbox, postMessage path, and browser input events. Only the
// decoded media clock is simulated, so the tests never depend on a live stream.
async function overlayPlayer(
  t,
  { episode = false, phone = false, tv = false } = {},
) {
  const { p } = await launch(
    t,
    tv ? "Android TV" : phone ? "Android 14" : "Mozilla/5.0 Chrome/133",
    { hasTouch: phone },
  );
  if (phone) await p.setViewportSize({ width: 390, height: 844 });
  await p.clock.install();
  await p.evaluate(
    (id) => embedPlayer({ id, title: "Test player" }),
    episode ? "t1396" : "27205",
  );
  const video = p
    .frameLocator("#screen iframe")
    .locator("video[slot=screen]:not([controls])");
  await video.evaluate((v) => {
    let paused = true;
    Object.defineProperties(v, {
      paused: { get: () => paused },
      duration: { value: 300 },
      currentTime: { writable: true, value: 30 },
    });
    v.play = async () => {
      paused = false;
      v.dispatchEvent(new Event("playing"));
    };
    v.pause = () => {
      paused = true;
      v.dispatchEvent(new Event("pause"));
    };
    v.pause();
  });
  await p.waitForSelector("#screen .screenPlay:enabled");
  await p.waitForSelector('#screen .screenSeek[max="300"]');
  const visible = () =>
    p.waitForSelector("#screen:not(.controlsHidden) .screenPlay:visible");
  async function idle() {
    await p.clock.fastForward(3800);
    await p.waitForSelector("#screen.controlsHidden");
    // A hidden control must not intercept the tap that should wake the video.
    await p.waitForFunction(() => {
      const button = document.querySelector("#screen .screenPlay");
      const r = button.getBoundingClientRect();
      return (
        !r.width ||
        !button.contains(
          document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
        )
      );
    });
  }
  async function start() {
    await video.evaluate((v) => v.play());
    await p.waitForFunction(
      () => document.querySelector("#embedNote").textContent === "Playing",
    );
  }
  return { p, video, visible, idle, start };
}

test("A listed 1080p source delivering 720p can switch quality with matching audio in fullscreen", async (t) => {
  const { p, video } = await overlayPlayer(t);
  await p.click(".screenFullscreen");
  await video.evaluate((v) => {
    Object.defineProperty(v, "videoHeight", {
      get: () =>
        document.querySelector(".active").textContent.includes("Crown")
          ? 720
          : 1080,
    });
    // The next file starts at zero and attempts autoplay even when paused.
    document
      .querySelector("#ap-server-options")
      .addEventListener("click", () => {
        // The provider can rebuild its entire list on a switch.
        for (const old of document.querySelectorAll(
          "#ap-server-options button",
        )) {
          const copy = old.cloneNode(true);
          old.replaceWith(copy);
          copy.onclick = () => {
            document.querySelector(".active").classList.remove("active");
            copy.classList.add("active");
            setTimeout(() => {
              v.dispatchEvent(new Event("loadedmetadata"));
              v.dispatchEvent(new Event("canplay"));
            }, 10);
          };
        }
        v.currentTime = 0;
        v.addEventListener("canplay", () => v.play(), { once: true });
      });
    v.dispatchEvent(new Event("resize"));
  });
  const quality = p.locator("#screen .resolution select");
  await p.waitForSelector('[data-tv-choice="0"][data-resolution="720p"]');
  assert.equal(await quality.locator("option:checked").textContent(), "720p");
  assert.equal(
    await quality.locator("optgroup").first().getAttribute("label"),
    "Backup 1 · Original",
  );
  assert.equal(
    await quality.locator('option[value="source-1-1080"]').textContent(),
    "1080p",
  );
  await quality.selectOption("source-1-1080");
  await p.waitForSelector('[data-tv-choice="1"][aria-pressed="true"]');
  await p.waitForFunction(
    () => document.querySelector(".resolution select").value === "1080",
  );
  assert.match(
    await p.frameLocator("#screen iframe").locator(".active").textContent(),
    /Original Audio 1080/,
  );
  assert.deepEqual(
    await video.evaluate((v) => [v.currentTime, v.paused, v.videoHeight]),
    [30, true, 1080],
  );
  assert.equal(
    await p.evaluate(
      () =>
        document.fullscreenElement?.id === "screen" ||
        document.querySelector("#screen").classList.contains("screenExpanded"),
    ),
    true,
  );
  assert.equal(
    await p.getAttribute('[data-tv-choice="0"]', "data-resolution"),
    "720p",
  );
  await quality.selectOption("source-0-720");
  await p.waitForSelector('[data-tv-choice="0"][aria-pressed="true"]');
  await p.waitForFunction(
    () => document.querySelector(".resolution select").value === "source",
  );
  assert.deepEqual(
    await video.evaluate((v) => [v.currentTime, v.paused, v.videoHeight]),
    [30, true, 720],
  );
});

test("Identically labelled encodes stay selectable after one decodes at 720p",async t=>{
  const {p,video}=await overlayPlayer(t);
  await video.evaluate(v=>{
    const first=document.querySelector("#ap-server-options .active");
    const second=first.cloneNode(true);second.classList.remove("active");first.after(second);
    Object.defineProperty(v,"videoHeight",{get:()=>second.classList.contains("active")?1080:720});
    second.onclick=()=>{
      first.classList.remove("active");second.classList.add("active");
      v.dispatchEvent(new Event("loadedmetadata"));v.dispatchEvent(new Event("canplay"));
    };
    v.dispatchEvent(new Event("resize"));
  });
  await p.selectOption(".resolution select","1080");
  await p.waitForSelector('[data-tv-choice="0"][data-resolution="1080p"]');
  assert.deepEqual(await video.evaluate(v=>[v.videoHeight,v.currentTime,v.paused]),[1080,30,true]);
});

test("Late menus expose QHD and 2K alongside a single 720p manifest and retain audio",async t=>{
  const {p}=await launch(t,"Android TV",{hlsScript:`
    window.Hls=class {
      static Events={MEDIA_ATTACHED:"attach",MANIFEST_PARSED:"parsed",LEVEL_SWITCHED:"change",MEDIA_DETACHING:"detach"};
      listeners={};levels=[{height:720}];manualLevel=-1;
      on(k,fn){this.listeners[k]=fn}
    }`});
  await p.evaluate(()=>embedPlayer({id:"27205",title:"Test movie"}));
  const video=p.frameLocator("#screen iframe").locator("video[slot=screen]");
  await video.evaluate(v=>{
    const engine=new Hls();engine.listeners.attach("",{media:v});engine.listeners.parsed();
    document.querySelectorAll("#ap-server-options button:not(.active)").forEach(b=>b.remove());
    Object.defineProperty(v,"videoHeight",{get:()=>+(v.dataset.height||720)});
    v.dispatchEvent(new Event("resize"));
    const panel=document.createElement("div");panel.id="ap-quality-options";
    for(const [name,height] of [["Auto",720],["720p HD",720],["2560 × 1440",1440],["2K",1080]]){
      const b=document.createElement("button");b.className="ap-menu-option";b.textContent=name;
      b.onclick=()=>{
        panel.querySelector(".active")?.classList.remove("active");b.classList.add("active");
        v.dataset.height=height;v.dispatchEvent(new Event("resize"));
      };
      panel.append(b);
    }
    document.body.append(panel);
  });
  await p.selectOption(".resolution select","1440");
  await p.waitForSelector(".resolution option[value='2k']",{state:"attached"});
  assert.equal(await video.evaluate(v=>v.videoHeight),1440);
  await p.selectOption(".resolution select","2k");
  assert.equal(await video.evaluate(v=>v.videoHeight),1080);
});

test("Episode quality offers the permitted auto backup and labels a lone stream without invented options", async (t) => {
  const { p, video } = await overlayPlayer(t, { episode: true, phone: true });
  const quality = p.locator(".resolution select");
  await video.evaluate((v) => {
    Object.defineProperty(v, "videoHeight", { value: 720 });
    v.dispatchEvent(new Event("resize"));
  });
  await quality
    .locator('option[value="source-2-auto"]')
    .waitFor({ state: "attached" });
  await p.waitForSelector('[data-tv-choice="0"][data-resolution="720p"]', {
    state: "attached",
  });
  assert.deepEqual(await quality.locator("option").allTextContents(), [
    "720p",
    "Try Auto",
  ]);
  assert.equal(
    await quality.locator("optgroup").getAttribute("label"),
    "Backup 1 · Original",
  );
  await quality.selectOption("source-2-auto");
  await p.waitForSelector('[data-tv-choice="2"][aria-pressed="true"]', {
    state: "attached",
  });
  await video.evaluate(() => {
    document
      .querySelectorAll("#ap-server-options button:not(.active)")
      .forEach((el) => el.remove());
  });
  await p.waitForSelector(".resolution select:disabled");
  assert.deepEqual(await quality.locator("option").allTextContents(), [
    "Now · 720p",
  ]);
});

test("Unknown manifest heights fall back to enabled HD choices, and Auto can coexist with a separate file", async (t) => {
  const { p } = await launch(t, "Android TV", {
    hlsScript: `
    window.Hls = class TestHls {
      static Events = {MEDIA_ATTACHED:"attach",MANIFEST_PARSED:"parsed",LEVEL_SWITCHED:"level",MEDIA_DETACHING:"detach"};
      listeners = {};
      levels = [{height:0}];
      manualLevel = -1;
      get autoLevelEnabled(){ return this.manualLevel === -1; }
      set currentLevel(i){ throw Error("Flushed the playing audio buffer"); }
      set nextLevel(i){ this.manualLevel = i; }
      on(key, fn){ this.listeners[key] = fn; }
    };`,
  });
  await p.evaluate(() => embedPlayer({ id: "27205", title: "Test movie" }));
  const video = p.frameLocator("#screen iframe").locator("video[slot=screen]");
  const quality = p.locator(".resolution select");
  await quality.waitFor();
  await video.evaluate((v) => {
    const hls = (window.qaHls = new Hls());
    hls.listeners.attach("", { media: v });
    const menu = document.createElement("div");
    menu.id = "ap-quality-options";
    for (const name of [
      "Auto",
      "720p HD",
      "1080p FHD",
      "2160p 4K",
      "Show ads",
    ]) {
      const button = document.createElement("button");
      button.textContent = name;
      button.className = "ap-menu-option";
      button.classList.toggle("active", name === "Auto");
      if (name.startsWith("2160")) button.setAttribute("aria-disabled", "true");
      button.onclick = () => {
        menu.querySelector(".active")?.classList.remove("active");
        button.classList.add("active");
        v.dataset.selected = name;
      };
      menu.append(button);
    }
    document.body.append(menu);
    hls.listeners.parsed();
  });
  await quality.selectOption("1080");
  await p
    .frameLocator("#screen iframe")
    .locator('video[data-selected="1080p FHD"]')
    .waitFor();
  assert.deepEqual(
    await quality
      .locator(":scope > option")
      .evaluateAll((opts) => opts.map((o) => o.value)),
    ["auto", "best", "1080", "720"],
  );
  await quality.selectOption("auto");
  await video.evaluate(() => {
    const button = document.querySelector("#ap-server-options .active");
    const file = button.cloneNode(true);
    file.classList.remove("active");
    button.textContent = "Crown Original Audio Auto";
    button.after(file);
    const uhd = file.cloneNode(true);
    uhd.textContent = "Crown Original Audio 4K";
    file.after(uhd);
    for (const btn of [button, uhd]) {
      btn.onclick = () => {
        document
          .querySelector("#ap-server-options .active")
          .classList.remove("active");
        btn.classList.add("active");
        const v = document.querySelector("video");
        if (btn === uhd) window.qaHls.listeners.detach();
        else window.qaHls.listeners.attach("", { media: v });
        Object.defineProperty(v, "videoHeight", {
          value: btn === uhd ? 2160 : 360,
          configurable: true,
        });
        v.dispatchEvent(new Event("loadedmetadata"));
        v.dispatchEvent(new Event("canplay"));
      };
    }
    window.qaHls.levels = [{ height: 360 }, { height: 720 }];
    window.qaHls.listeners.parsed();
  });
  await quality.selectOption("360");
  // Selecting the option is synchronous. The actual level change crosses
  // the sandbox boundary and is acknowledged on the following message.
  const applied = level => p.frame({ url: /\/assets\/tv-player\.html/ }).waitForFunction(
    expected => window.qaHls.manualLevel === expected, level,
  );
  await applied(0);
  assert.equal(await quality.inputValue(), "360");
  assert.equal(await video.evaluate(() => window.qaHls.manualLevel), 0);
  assert.deepEqual(
    await quality
      .locator(":scope > option")
      .evaluateAll((opts) => opts.map((o) => o.value)),
    ["auto", "best", "2160", "1080", "720", "360"],
  );
  await quality.selectOption("2160");
  await p.waitForSelector('[data-tv-choice="0"][data-resolution="4K"]');
  assert.equal(await quality.locator('option[value="360"]').count(), 1);
  await quality.selectOption("720");
  await p
    .frameLocator("#screen iframe")
    .locator("#ap-server-options .active")
    .filter({ hasText: "Auto" })
    .waitFor({ state: "attached" });
  await applied(1);
  assert.equal(await video.evaluate(() => window.qaHls.manualLevel), 1);
  await quality.selectOption("auto");
  await applied(-1);
  assert.equal(await quality.inputValue(), "auto");
  assert.equal(await video.evaluate(() => window.qaHls.manualLevel), -1);
});

test("File changes restore the viewer's mix, correct false 4K listings and recover normal playback on request", async (t) => {
  const { p, video } = await overlayPlayer(t);
  await p.click(".screenFullscreen");
  await p.locator(".soundLevel").evaluate((el) => {
    el.value = "43";
    el.dispatchEvent(new Event("input"));
    el.dispatchEvent(new Event("change"));
  });
  await p.click(".soundToggle");
  await p.selectOption(".quickSpeed select", "1.5");
  await p.click(".screenFit");
  await video.evaluate((v) => {
    document
      .querySelector("#ap-server-options")
      .addEventListener("click", () => {
        // Model a provider that overwrites the volume and rate on a file load.
        v.volume = 1;
        v.muted = false;
        v.playbackRate = 0.75;
        v.preservesPitch = false;
        v.style.objectFit = "fill";
        Object.defineProperty(v, "videoHeight", {
          value: 720,
          configurable: true,
        });
      });
  });
  await p.selectOption(".resolution select", "source-1-2160");
  await p.waitForSelector(
    '[data-tv-choice="1"][aria-pressed="true"][data-resolution="720p"]',
  );
  await p.waitForFunction(
    () => document.querySelector(".resolution select").value === "720",
  );
  assert.equal(await p.locator('.resolution option[value="2160"]').count(), 0);
  assert.equal(
    await p.evaluate(() => JSON.parse(readPref("videoControls")).quality),
    "auto",
  );
  const mix = () =>
    video.evaluate((v) => [
      v.volume,
      v.muted,
      v.playbackRate,
      v.defaultPlaybackRate,
      v.preservesPitch,
      v.style.objectFit,
    ]);
  assert.deepEqual(await mix(), [0.43, true, 1.5, 1.5, true, "cover"]);
  await p.click(".playbackSettings summary");
  await p.click(".restorePlayback");
  await p.waitForFunction(
    () =>
      JSON.parse(readPref("videoControls")).quality === "auto" &&
      playbackPrefs().rate === 1,
  );
  await p.waitForSelector('.screenFit[aria-pressed="false"]');
  assert.deepEqual(await mix(), [0.43, true, 1, 1, true, "contain"]);
  assert.deepEqual(
    await p.evaluate(() => JSON.parse(readPref("videoControls"))),
    { volume: 43, muted: true, fit: "contain", quality: "auto" },
  );
});

test("Inactive playback hides the overlay, mouse movement restores it, and pause and settings keep it open", async (t) => {
  const { p, video, start, idle, visible } = await overlayPlayer(t);
  await start();
  await p.clock.fastForward(1000);
  await visible();
  await p.hover(".screenSeek");
  await p.mouse.down();
  await p.clock.fastForward(4000);
  await visible();
  await p.mouse.up();
  await video.hover();
  await idle();
  await video.evaluate((v) => v.dispatchEvent(new Event("timeupdate")));
  await p.evaluate(() =>
    window.postMessage({ type: "wee:interaction", action: "move" }, "*"),
  );
  await p.clock.fastForward(100);
  assert.equal(await p.locator("#screen.controlsHidden").count(), 1);
  await video.hover({ position: { x: 220, y: 155 } });
  await visible();
  await p.click(".screenPlay");
  await p.waitForFunction(
    () => document.querySelector("#embedNote").textContent !== "Playing",
  );
  assert.ok(await video.evaluate((v) => v.paused));
  await video.hover();
  await p.clock.fastForward(5000);
  await visible();
  await p.locator(".screenSeek").evaluate((el) => {
    el.value = "105";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await video.evaluate(async (v) => {
    for (let n = 0; n < 30 && v.currentTime !== 105; n++)
      await new Promise((r) => setTimeout(r, 15));
  });
  assert.equal(await video.evaluate((v) => v.currentTime), 105);
  await p.click(".screenPlay");
  await p.waitForFunction(
    () => document.querySelector("#embedNote").textContent === "Playing",
  );
  await p.click(".playbackSettings summary");
  await p.waitForSelector(".playbackSettings[open]");
  await p.clock.fastForward(5000);
  await visible();
  await p.click(".playbackSettings summary");
  await p.click("dialog .close");
  await p.clock.fastForward(5000);
  assert.equal(await p.locator("dialog[open] #screen").count(), 0);
  assert.equal(await p.locator("#screen iframe").count(), 0);
});

test("TV settings honour a fixed mini-player corner, commands and sleep timer",async t=>{
  const {p,video,start}=await overlayPlayer(t,{tv:true});
  await start();
  await p.click(".playbackSettings summary");
  await p.waitForSelector(".weeBuffer:has-text('buffered')");
  await p.selectOption(".weeCorner","tl");
  await p.selectOption(".weeSleep","15");
  await p.evaluate(()=>document.querySelector("#screen").playbackUI.command("forward10"));
  await p.waitForFunction(()=>Number(document.querySelector(".screenSeek").value)===40);
  await p.click(".playbackSettings summary");
  await p.click(".tvMinimise");
  await p.waitForSelector('dialog.tvDock[data-corner="tl"]');
  const bounds=await p.locator("dialog.tvDock").boundingBox();
  assert.ok(bounds.x<100&&bounds.y<100);
  await p.clock.fastForward(900100);
  await p.waitForSelector('.tvDock .tvToggle[aria-label="Play"]');
  assert.ok(await video.evaluate(v=>v.paused));
});

test("A touch reveals the controls without pausing and the phone menus stay inside the screen", async (t) => {
  const { p, video, start, idle, visible } = await overlayPlayer(t, {
    episode: true,
    phone: true,
  });
  await start();
  await idle();
  await video.tap();
  await visible();
  assert.equal(await video.evaluate((v) => v.paused), false);
  assert.equal(await p.locator("#screen .serverBar").isVisible(), false);
  await p.tap("#screen .screenSources");
  await p.waitForSelector("#screen .serverBar button[data-tv-choice]");
  await p.waitForSelector('#screen .serverBar [data-tv-choice="audio"]');
  await p.clock.fastForward(4500);
  await visible();
  await p.tap("#screen .screenSources");
  assert.equal(await p.locator("#screen .episodeControls").isVisible(), false);
  await p.tap("#screen .screenEpisodes");
  await p.waitForSelector("#screen .episodeControls #episode:enabled");
  await p.selectOption("#screen #episode", "2");
  await p.waitForSelector('#screen iframe[src*="s=1&e=2"]');
});

test("TV Back in a menu or focused video consumes just one layer without leaving the domain", async t => {
  const {p,video,start} = await overlayPlayer(t, {tv:true});
  await start();
  await p.click(".playbackSettings summary");
  await p.waitForSelector(".playbackSettings[open]");
  await p.goBack();
  await p.waitForSelector(".playbackSettings:not([open])");
  assert.ok(await video.isVisible());
  assert.equal(await video.evaluate(v=>v.paused),false);
  await video.press("Backspace");
  await p.waitForSelector("dialog[open]", {state:"hidden"});
  assert.equal(await p.evaluate(()=>page),"Home");
  assert.equal(new URL(p.url()).hostname,"hob32.github.io");
});

test("Remote keys inside the protected video wake the overlay without changing playback", async (t) => {
  const { p, video, start, idle, visible } = await overlayPlayer(t, {
    tv: true,
  });
  await start();
  for (const key of ["ArrowDown", "Enter"]) {
    await idle();
    await video.press(key);
    await visible();
    assert.equal(await video.evaluate((v) => v.paused), false);
    await video.focus();
  }
  await p.focus(".soundLevel");
  await p.keyboard.press("ArrowLeft");
  await p.clock.fastForward(4500);
  await visible();
  assert.equal(await p.locator(".soundLevel").inputValue(), "99");
});

test("Fullscreen keeps the same player and exposes transport, quality, servers, audio and episodes", async (t) => {
  const { p, video, start, idle, visible } = await overlayPlayer(t, {
    episode: true,
  });
  await video.evaluate((v) => (v.dataset.marker = "original"));
  await p.click("#screen .screenFullscreen");
  const expanded = () =>
    p.waitForFunction(
      () =>
        document.fullscreenElement === document.querySelector("#screen") ||
        document.querySelector("#screen.screenExpanded"),
    );
  await expanded();
  if (await p.evaluate(() => document.fullscreenEnabled))
    assert.equal(
      await p.evaluate(() => document.fullscreenElement?.id),
      "screen",
    );
  await start();
  await idle();
  await video.hover();
  await visible();
  for (const selector of [
    ".filmhead",
    ".screenPlay",
    ".screenSeek",
    ".resolution select",
    ".soundLevel",
    ".serverBar button",
    '[data-tv-choice="audio"]',
    "#season",
    "#episode",
    ".playbackSettings summary",
  ])
    await p
      .locator("#screen " + selector)
      .first()
      .waitFor();
  await p.selectOption('#screen [data-tv-choice="audio"]', "Tamil");
  await p.waitForSelector(
    '#screen [data-tv-choice="0"][data-resolution="720p"]',
  );
  await p.click('#screen button[data-tv-choice="2"]');
  await p.waitForSelector('#screen [data-tv-choice="2"][aria-pressed="true"]');
  await expanded();
  assert.equal(await video.getAttribute("data-marker"), "original");
  await p.click("#screen .screenFullscreen");
  await p.waitForFunction(
    () =>
      !document.fullscreenElement &&
      !document.querySelector("#screen.screenExpanded"),
  );
  assert.equal(await video.getAttribute("data-marker"), "original");

  // Some mobile browsers and embedded app views decline element fullscreen.
  await p.locator("#screen").evaluate((screen) => {
    screen.requestFullscreen = async () => {
      throw new DOMException("Fullscreen unavailable", "NotAllowedError");
    };
  });
  await p.click("#screen .screenFullscreen");
  await p.waitForSelector("#screen.screenExpanded .screenSeek");
  await p.selectOption("#screen #episode", "2");
  await p.waitForSelector('#screen.screenExpanded iframe[src*="s=1&e=2"]');
  await video.waitFor();
  await p.waitForSelector("#screen.screenExpanded .screenPlay:enabled");
  await p.keyboard.press("Escape");
  await p.waitForSelector("dialog[open] #screen:not(.screenExpanded)");
  assert.equal(await p.locator("#screen #episode").inputValue(), "2");
});

test("Movie controls align with the video and stay within the dialog from small phones to TV", async (t) => {
  const { p } = await launch(t, "Mozilla/5.0 Chrome/133");
  await p.evaluate(() =>
    embedPlayer({
      id: "27205",
      title: "A movie with a very long title ".repeat(4),
    }),
  );
  await p.waitForSelector(".mediaBar:visible");
  for (const width of [320, 360, 390, 600, 681, 768, 1280, 1920]) {
    await p.setViewportSize({ width, height: 800 });
    // WebKit commits resize and dialog centering on separate frames.
    await p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    });
    const sizes = await p.evaluate(() => {
      const deck = document
        .querySelector(".playerDeck")
        .getBoundingClientRect();
      const screen = document.querySelector("#screen").getBoundingClientRect();
      const buttons = Array.from(
        document.querySelectorAll("#screen :is(button,select,input,summary)"),
      )
        .filter(
          (el) => el.matches("summary") || !el.closest("details:not([open])"),
        )
        .map((el) => el.getBoundingClientRect())
        .filter((b) => b.width && b.height);
      return {
        edges:
          Math.abs(deck.left - screen.left) < 2 &&
          Math.abs(deck.right - screen.right) < 2,
        fits: buttons.every(
          (b) =>
            b.left >= screen.left - 1 &&
            b.right <= screen.right + 1 &&
            b.top >= screen.top - 1 &&
            b.bottom <= screen.bottom + 1,
        ),
        clear: buttons.every(
          (b, i) =>
            !buttons
              .slice(i + 1)
              .some(
                (a) =>
                  a.left < b.right - 1 &&
                  a.right > b.left + 1 &&
                  a.top < b.bottom - 1 &&
                  a.bottom > b.top + 1,
              ),
        ),
      };
    });
    assert.deepEqual(
      sizes,
      { edges: true, fits: true, clear: true },
      "Player at " + width + "px",
    );
  }
});

test("Live streams switch HLS levels and detach controls on source changes", async (t) => {
  const { p } = await launch(t, "Mozilla/5.0 Chrome/133");
  const result = await p.evaluate(() => {
    const box = document.createElement("div"),
      screen = document.createElement("div");
    box.append(screen);
    document.body.append(box);
    const video = document.createElement("video");
    screen.append(video);
    const events = {};
    window.Hls = {
      Events: { MANIFEST_PARSED: "parsed", LEVEL_SWITCHED: "switch" },
    };
    const engine = {
      levels: [{ height: 360 }, { height: 1080 }, { height: 720 }],
      manualLevel: -1,
      get autoLevelEnabled() {
        return this.manualLevel === -1;
      },
      set currentLevel(i) {
        this.manualLevel = i;
      },
      on(type, fn) {
        events[type] = fn;
      },
    };
    const mixer = mediaBar(screen, { live: true });
    mixer.bindVideo(video);
    mixer.bindHls(engine);
    events.parsed();
    const menu = box.querySelector(".resolution select");
    const choices = Array.from(menu.options, (o) => o.value);
    const selected = ["best", "720", "auto"].map((mode) => {
      menu.value = mode;
      menu.dispatchEvent(new Event("change"));
      events.switch();
      return [engine.manualLevel, engine.capLevelToPlayerSize, menu.value];
    });
    mixer.reset();
    events.parsed();
    const hidden = box.querySelector(".mediaBar").hidden;
    mixer.dispose();
    return {
      choices,
      selected,
      hidden,
      removed: !box.querySelector(".mediaBar"),
    };
  });
  assert.deepEqual(result, {
    choices: ["auto", "best", "1080", "720", "360"],
    selected: [
      [1, false, "best"],
      [2, false, "720"],
      [-1, true, "auto"],
    ],
    hidden: true,
    removed: true,
  });
});

test("TV Shield honors disabled fallback and rejects unknown menu sources, even after playing", async (t) => {
  const { p } = await launch(t, "Android TV");
  await p.evaluate(() => {
    savePlayback({ server: "4", fallback: false });
    embedPlayer({ id: "t1396", title: "Episode" });
  });
  const player = p.frameLocator("#screen iframe");
  await p.waitForSelector('[data-tv-choice="0"][aria-pressed="true"]');
  assert.deepEqual(
    await p.locator("button[data-tv-choice]").allTextContents(),
    ["Server 1", "Backup 1"],
  );
  await player.locator("video[slot=screen]").dispatchEvent("error");
  await p.waitForSelector(".loadFailure");
  await p.click(".loadFailure .primary");
  await player.locator("video[slot=screen]").waitFor();
  await player
    .locator(".ap-menu-option")
    .last()
    .evaluate((el) => el.click());
  await p.waitForSelector(".loadFailure");
  assert.equal(await p.locator("#screen iframe").count(), 0);
});

test("TV Shield preserves episode choices and a per-device opt-in from a desktop browser", async (t) => {
  const { p, embeds } = await launch(t, "Mozilla/5.0 Chrome/133");
  assert.equal(await p.evaluate(() => tvShield()), true);
  await p.evaluate(() => setTVShield(false));
  const open = () =>
    p.evaluate(() => embedPlayer({ id: "t1396", title: "Test series" }));
  await open();
  await p.waitForSelector("#episode:enabled");
  await p.selectOption("#episode", "2");
  await p.click("#enableTVShield");
  const ready = () =>
    p.frameLocator("#screen iframe").locator("body[data-ready]").waitFor();
  await ready();
  assert.equal(embeds.at(-1), "/embed/tv/1396/1/2");
  await p.selectOption("#season", "2");
  await p.waitForSelector('#screen iframe[src*="s=2&e=1"]');
  await ready();
  assert.equal(embeds.at(-1), "/embed/tv/1396/2/1");
  await p.reload();
  assert.equal(await p.evaluate(() => tvShield()), true);
  await p.click("#profile");
  await p.click(".playbackSettings summary");
  await p.uncheck("#tvShield");
  assert.equal(await p.locator("[data-pref=server]").count(), 1);
  await p.reload();
  assert.equal(await p.evaluate(() => tvShield()), false);
});

test("Video Shield defaults to the isolated surface on desktop, mobile, extension and current native apps", async (t) => {
  const { p, docs, embeds } = await launch(t, "Mozilla/5.0 Chrome/133");
  for (const platform of ["web", "extension", "windows", "android", "tv"]) {
    await p.setViewportSize(
      platform === "android"
        ? { width: 390, height: 844 }
        : { width: 1280, height: 720 },
    );
    await p.evaluate((platform) => {
      document.documentElement.dataset.weeShield =
        platform === "extension" ? "extension" : "";
      window.weeClient = ["windows", "android", "tv"].includes(platform)
        ? {
            platform,
            filtered: true,
            framePolicy: 2,
            videoShield: true,
            frameCheck: true,
            playApi: true,
            backupPlayers: true,
          }
        : undefined;
      savePlayback({ server: "4", fallback: true });
      embedPlayer({ id: "27205", title: "Movie" });
    }, platform);
    const player = p.frameLocator("#screen iframe");
    await player.locator("video[slot=screen]").waitFor();
    assert.equal(
      await p.getAttribute("#screen iframe", "sandbox"),
      "allow-scripts",
    );
    assert.match(await p.innerText("#shieldState"), /Shield · Server 1$/);
    assert.equal(await p.locator("[data-server]").count(), 0);
    await player.locator("video[slot=screen]:not([controls])").press("x");
    await player.locator("#trap").waitFor({ state: "attached" });
    assert.equal(await player.locator("#trap").isVisible(), false);
    assert.equal(await player.locator("video,audio").count(), 1);
    await p.click("dialog .close");
  }
  assert.equal(embeds.length, 5);
  assert.ok(
    docs.every((url) => url.startsWith("https://hob32.github.io/MOV732/")),
  );
});

test("Video Shield keeps fullscreen, device picking and PiP under viewer control", async (t) => {
  const { p } = await launch(t, "Mozilla/5.0 Chrome/133");
  await p.evaluate(() => embedPlayer({ id: "27205", title: "Movie" }));
  const video = p.frameLocator("#screen iframe").locator("video[slot=screen]");
  await video.evaluate((v) => {
    Object.defineProperty(document, "pictureInPictureEnabled", { value: true });
    Object.defineProperty(v, "disablePictureInPicture", { value: false });
    Object.defineProperty(v, "disableRemotePlayback", { value: false });
    v.webkitShowPlaybackTargetPicker = () => (v.dataset.picked = "yes");
    v.requestPictureInPicture = async () => (v.dataset.mini = "yes");
    v.dispatchEvent(new Event("playing"));
  });
  await p.waitForSelector(".playTools .pip:visible");
  await p.click("#castToggle");
  await p.click("#castFrame");
  const confirm = async (name) => {
    await p.waitForFunction(
      () => document.activeElement === document.querySelector("#screen iframe"),
    );
    assert.equal(await video.getAttribute("data-" + name), null);
    await p.keyboard.press("Enter");
    await p
      .frameLocator("#screen iframe")
      .locator("video[data-" + name + "=yes]")
      .waitFor();
  };
  await confirm("picked");
  await p.click(".playTools .pip");
  await confirm("mini");
  await p.hover("#screen");
  await p.click(".fullPlayer");
  await p.waitForFunction(
    () =>
      document.fullscreenElement === document.querySelector("#screen") ||
      document.querySelector("#screen.screenExpanded"),
  );
  assert.equal(await video.count(), 1);
});

async function installAndroidBridge(p) {
  const fs = require("node:fs");
  const bridge = fs.readFileSync(
    path.resolve(__dirname, "../android/pip.js"),
    "utf8",
  );
  await p.addInitScript({
    content: `if(self===top){
    window.weeClient={platform:"android",framePolicy:2,filtered:true,videoShield:true,frameCheck:true,playApi:true};
    window.signals=[];
    window.WeeMini={postMessage: msg=>signals.push(msg)};
    (${bridge})([],true);
  }`,
  });
  await p.reload();
}

test("Android protected video arms PiP and wake signals, excluding other opaque windows", async (t) => {
  const { p } = await launch(t, "Android 14");
  await installAndroidBridge(p);
  await p.evaluate(() => embedPlayer({ id: "27205", title: "Test film" }));
  const media = p.frameLocator("#screen iframe").locator("video[slot=screen]");
  await media.waitFor();
  await p.evaluate(() => {
    dispatchEvent(
      new MessageEvent("message", {
        data: { type: "wee:state", controls: true, playing: true },
        origin: "null",
        source: window,
      }),
    );
  });
  assert.deepEqual(await p.evaluate(() => signals), []);
  await media.evaluate((v) => {
    Object.defineProperty(v, "paused", { configurable: true, value: false });
    v.dispatchEvent(new Event("playing"));
  });
  await p.waitForFunction(
    () => signals.includes("screen:on") && signals.at(-1).startsWith("on:"),
  );
  await p.evaluate(() => dispatchEvent(new Event("wee:mini-enter")));
  assert.equal(await p.locator(".filmhead").isVisible(), false);
  await p.evaluate(() => dispatchEvent(new Event("wee:mini-exit")));
  await p.click("dialog .close");
  // The Android bridge releases PiP in a MutationObserver when the dialog closes.
  await p.waitForFunction(() => !document.querySelector("dialog[open] #screen") && signals.at(-1) === "off");
  assert.deepEqual(await p.evaluate(() => signals.slice(-2)), [
    "screen:off",
    "off",
  ]);
});

async function movingPlayer(t, userAgent) {
  // Replace only the provider script. Let the browser generate all media events.
  const { p } = await launch(t, userAgent, {
    hasTouch: true,
    playerScript: `
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d");
      const video = document.querySelector("video");
      video.muted = true;
      video.srcObject = canvas.captureStream(24);
      function draw(ms) {
        const x = Math.floor(ms / 4) % canvas.width;
        ctx.fillStyle = "blue";
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = "red";
        ctx.fillRect(x, 0, 160, 180);
        ctx.fillRect(x - 320, 0, 160, 180);
        requestAnimationFrame(draw);
      }
      requestAnimationFrame(draw);
      video.play();`,
  });
  if (!(await p.evaluate(() => !!HTMLCanvasElement.prototype.captureStream))) {
    t.skip("This browser build lacks canvas video capture");
    return;
  }
  return p;
}

test("TV browser mini player preserves actual video from fullscreen, pauses, restores and replaces", async (t) => {
  const p = await movingPlayer(t, "Mozilla/5.0 (SMART-TV; Tizen 7.0)");
  if (!p) return;
  await p.evaluate(() => embedPlayer({ id: "27205", title: "Test film" }));
  const v = p.frameLocator("#screen iframe").locator("video[slot=screen]");
  await p.waitForSelector('.screenPlay[aria-label="Pause"]');
  await v.evaluate(el => el.dataset.session = "first");
  await p.click(".screenFullscreen");
  await p.waitForFunction(() => document.fullscreenElement || document.querySelector("#screen.screenExpanded"));
  await p.click(".tvMinimise");
  await p.waitForSelector(".tvDock .tvRestore");
  const before = await v.evaluate(el => el.currentTime);
  for (const width of [854, 1280, 1920]) {
    const height = Math.round(width * 9/16);
    await p.setViewportSize({width, height});
    const box = await v.boundingBox();
    assert.ok(box.x > width/2 && box.x + box.width <= width && box.y + box.height <= height);
    assert.ok(Math.abs(box.width / box.height - 16/9) < 0.025);
  }
  await p.click(".tvToggle");
  await p.waitForSelector('.tvToggle[aria-label="Play"]');
  assert.ok(await v.evaluate(el => el.paused && el.currentTime > 0));
  await p.click(".tvToggle");
  await p.waitForSelector('.tvToggle[aria-label="Pause"]');
  assert.ok(await v.evaluate((el, at) => !el.paused && el.currentTime > at, before));
  await p.click(".tvRestore");
  await p.waitForSelector("dialog.theatre:not(.tvDock) .tvMinimise");
  assert.equal(await v.getAttribute("data-session"),"first");
  await p.click(".tvMinimise");
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", {value:true, configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForSelector('.tvToggle[aria-label="Play"]');
  assert.ok(await v.evaluate(el => el.paused));
  await p.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    embedPlayer({id:"522931",title:"Next film"});
  });
  await p.waitForSelector('.screenPlay[aria-label="Pause"]');
  assert.equal(await p.locator("#screen iframe").count(),1);
  assert.equal(await v.getAttribute("data-session"),null);
  assert.equal(await p.locator("dialog.tvDock").count(),0);
});

test("Android protected playback arms auto PiP and renders moving video in the mini player", async (t) => {
  const p = await movingPlayer(t, "Android 14");
  if (!p) return;
  await p.setViewportSize({ width: 390, height: 844 });
  await installAndroidBridge(p);
  await p.evaluate(() => embedPlayer({ id: "27205", title: "Test film" }));
  const video = p.frameLocator("#screen iframe").locator("video[slot=screen]");
  await video.waitFor();
  const armed = () =>
    p.waitForFunction(
      () => signals.includes("screen:on") && signals.at(-1)?.startsWith("on:"),
    );
  await armed();
  await video.evaluate((v) => v.pause());
  await p.waitForFunction(() => signals.at(-1) === "off");
  await video.evaluate((v) => v.play());
  await armed();
  const before = await video.evaluate((v) => v.currentTime);
  await p.evaluate(() => dispatchEvent(new Event("wee:mini-enter")));
  await p.setViewportSize({ width: 320, height: 180 });
  await p.locator(".playerDeck").waitFor({ state: "hidden" });

  // Check the composited window, since a playing video can still be obscured.
  const colours = new Set();
  const deadline = Date.now() + 5500;
  while (colours.size < 2 && Date.now() < deadline) {
    const png = await p.screenshot({
      clip: { x: 160, y: 90, width: 1, height: 1 },
    });
    const [r, g, b] = await p.evaluate(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      const pixel = await createImageBitmap(
        new Blob([bytes], { type: "image/png" }),
      );
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.drawImage(pixel, 0, 0);
      pixel.close();
      return [...ctx.getImageData(0, 0, 1, 1).data];
    }, png.toString("base64"));
    if (r > 200 && g < 50 && b < 50) colours.add("red");
    if (b > 200 && g < 50 && r < 50) colours.add("blue");
  }
  assert.deepEqual(colours, new Set(["red", "blue"]));
  assert.ok(
    await video.evaluate(
      (v, start) => !v.paused && v.currentTime > start,
      before,
    ),
  );
  await p.evaluate(() => dispatchEvent(new Event("wee:mini-stop")));
  await p.waitForFunction(() => signals.at(-1) === "off");
  // No activity or floating window is visible. Simulate a late autoplay
  // attempt from a stream that just finished buffering.
  const child = await (await p.locator("#screen iframe").elementHandle()).contentFrame();
  const paused = () => child.waitForFunction(() => document.querySelector("video[slot=screen]")?.paused);
  await paused();
  await video.evaluate((v) => v.play());
  await paused();
  assert.equal(await p.evaluate(() => signals.at(-1)), "off");
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.evaluate(() => dispatchEvent(new Event("wee:mini-exit")));
  await video.evaluate((v) => v.play());
  await armed();
  await p.locator(".screenFullscreen").click();
  await p.waitForFunction(() => document.fullscreenElement || document.querySelector("#screen.screenExpanded"));
  await p.setViewportSize({ width: 384, height: 216 });
  await p.evaluate(() => dispatchEvent(new Event("wee:mini-enter")));
  await p.locator(".playerDeck").waitFor({ state: "hidden" });
  assert.deepEqual(await video.boundingBox(), {x:0, y:0, width:384, height:216});
  assert.equal(await video.evaluate((v) => v.paused), false);
});

test("The TV frame never loads third-party content as a normal, unsandboxed page", async (t) => {
  const { p, embeds } = await launch(t, "Android TV");
  await p.goto(
    new URL("assets/tv-player.html?type=movie&id=27205", p.url()).href,
  );
  assert.equal(embeds.length, 0);
});

// Different provider files can carry exactly the same quality label.
const alternateFiles = moduleCode.replace(
  "const ready=()=>",
  `
  const initial=document.querySelector("#ap-server-options .active");
  const second=initial.cloneNode(true);
  second.classList.remove("active");
  second.dataset.copy="second";
  const third=second.cloneNode(true);
  third.dataset.copy="third";
  third.textContent="Crown Original Audio 720p";
  initial.after(second,third);
  document.body.dataset.checked="";
  const active=()=>document.querySelector("#ap-server-options .active");
  document.addEventListener("click",e=>{
    if(e.target.matches("button.ap-menu-option"))
      document.body.dataset.checked+=e.target.dataset.copy||"unexpected";
  },true);
  Object.defineProperty(video,"duration",{get:()=>active()===second ? 6776 : 4080});
  const ready=()=>`,
);

test("A second copy with identical quality and audio can save a movie without leaving Server 1", async (t) => {
  const { p, embeds } = await launch(t, "Android TV", { playerScript: alternateFiles });
  await p.evaluate(() =>
    embedPlayer({ id: "522627", year: "2020", title: "The Gentlemen", genres: ["Comedy"] }),
  );
  const frame = p.frameLocator("#screen iframe");
  const v = frame.locator('video[slot="screen"]');
  await v.waitFor();
  assert.equal(await v.evaluate((el) => el.duration), 6776);
  assert.equal(await frame.locator("body").getAttribute("data-checked"), "second");
  assert.equal(await p.getAttribute('[data-tv-choice="0"]', "aria-pressed"), "true");
  assert.deepEqual(embeds, ["/embed/movie/522627"]);
  assert.equal(await p.locator(".loadFailure").count(), 0);
});

test("Server 1 checks the same-language lower resolution when two identical labels are both wrong", async (t) => {
  const { p, embeds } = await launch(t, "Mozilla/5.0 Chrome/133", {
    playerScript: alternateFiles.replace("active()===second", "active()===third"),
  });
  await p.evaluate(() => embedPlayer({ id: "522627", year: "2020", title: "The Gentlemen" }));
  const frame = p.frameLocator("#screen iframe");
  await frame.locator('video[slot="screen"]').waitFor();
  assert.equal(await frame.locator("body").getAttribute("data-checked"), "secondthird");
  assert.equal(await p.getAttribute('[data-tv-choice="0"]', "data-resolution"), "720p");
  assert.equal(await p.getAttribute('[data-tv-choice="0"]', "aria-pressed"), "true");
  assert.deepEqual(embeds, ["/embed/movie/522627"]);
});

test("Turning off automatic fallback also stops retries on the same server", async (t) => {
  const { p, embeds } = await launch(t, "Android TV", { playerScript: alternateFiles });
  await p.evaluate(() => {
    savePlayback({ fallback: false });
    embedPlayer({ id: "522627", year: "2020", title: "The Gentlemen" });
  });
  await p.waitForSelector(".loadFailure");
  assert.match(await p.innerText(".loadFailure"), /didn’t match The Gentlemen/);
  assert.equal(await p.locator("#screen iframe").count(), 0);
  assert.deepEqual(embeds, ["/embed/movie/522627"]);
});

test("An offline label and a matching error skip only one bad duplicate and keep the episode", async (t) => {
  const script = alternateFiles.replace("active()===second ? 6776 : 4080", "4080").replace(
    'document.body.dataset.ready = "yes";',
    `
       document.body.dataset.ready="yes";
       setTimeout(()=>{
         initial.disabled=true;
         initial.textContent="Crown Original Audio 🔒 Offline";
         video.dispatchEvent(new Event("error"));
       },20);
    `,
  );
  const { p, embeds } = await launch(t, "Android TV", { playerScript: script });
  await p.evaluate(() => embedPlayer({ id: "t236235", year: "2024", title: "The Gentlemen" }));
  const frame = p.frameLocator("#screen iframe");
  await frame.locator("body[data-checked=second]").waitFor({ state: "attached" });
  await frame.locator('video[slot="screen"]').waitFor();
  assert.equal(await frame.locator("body").getAttribute("data-checked"), "second");
  assert.equal(await p.getAttribute('[data-tv-choice="0"]', "aria-pressed"), "true");
  assert.deepEqual(embeds, ["/embed/tv/236235/1/1"]);
  assert.equal(await p.locator(".loadFailure").count(), 0);
});

test("When a known file becomes Offline without a media error the existing backup still takes over", async (t) => {
  const { p, embeds } = await launch(t, "Android TV", { playerScript: versionFixture(6780, 6780) });
  await p.evaluate(() => embedPlayer({ id: "522627", year: "2020", title: "The Gentlemen" }));
  const frame = p.frameLocator("#screen iframe");
  await frame.locator('video[slot="screen"]').waitFor();
  await frame.locator("button.ap-menu-option.active").evaluate((el) => {
    el.textContent = "👑 Crown English 🔒 Offline";
  });
  await p.waitForSelector('[data-tv-choice="1"][aria-pressed=true]', { state: "attached" });
  await frame.locator('video[slot="screen"]').waitFor();
  assert.deepEqual(embeds, ["/embed/movie/522627"]);
});
test("An existing backup that accepts IMDb uses the verified film ID when switching", async (t) => {
  const { p } = await launch(t, "Mozilla/5.0 Chrome/133");
  await p.route("https://multiembed.mov/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "Backup" }),
  );
  await p.route("**/catalog/identity/movie/522627", (r) =>
    r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { path: "movie/522627", seconds: 6780, imdb: "tt8367814" },
    }),
  );
  await p.evaluate(async () => {
    setTVShield(false);
    savePlayback({ server: "3" });
    embedPlayer({ id: "522627", title: "The Gentlemen", year: "2020" });
    await playbackReference("movie/522627");
  });
  await p.locator('[data-server="1"]').evaluate((b) => b.click());
  await p.waitForSelector('#screen iframe[src*="multiembed.mov/?video_id=tt8367814"]');
  const search = new URL(await p.getAttribute("#screen iframe", "src")).searchParams;
  assert.equal(search.has("tmdb"), false);
  assert.equal(search.has("s"), false);
  assert.equal(search.has("e"), false);
});

const testMovie = { id: "27205", title: "Test film", year: "2010", genres: ["Drama"] };
const noSourceMarkup =
  '<div id="app-error" class="app-error hidden"><p id="app-error-msg">This movie or episode is not available. Change server.</p></div>';
const preparedPage =
  '<script src="/js/main.js" type="module"></script><video playsinline></video><div id="ap-server-options"></div>' +
  noSourceMarkup;
const readyBeforeMenu = `
  const video=document.querySelector("video");
  let starts=0;
  video.play=()=>{document.body.dataset.starts=String(++starts);return Promise.resolve()};
  Object.defineProperty(video,"readyState",{get:()=>4});
  Object.defineProperty(video,"duration",{get:()=>8880});
  video.dispatchEvent(new Event("loadedmetadata"));
  video.dispatchEvent(new Event("canplay"));
  setTimeout(()=>{
    document.querySelector("#ap-server-options").innerHTML='<button class="ap-menu-option active">Crown Original Audio 1080p</button>';
  },75);
`;
const embedResponse = (body, status = 200) => ({
  status,
  headers: { "access-control-allow-origin": "*" },
  contentType: "text/html",
  body,
});
test("A ready video starts even when its server menu arrives after canplay", async (t) => {
  const { p } = await launch(t, "Android TV", { playerScript: readyBeforeMenu });
  await p.route("https://playapi.cyou/embed/**", (r) => r.fulfill(embedResponse(preparedPage)));
  await p.evaluate((t) => embedPlayer(t), testMovie);
  const child = p.frameLocator("#screen iframe");
  await child.locator("video[slot=screen]").waitFor();
  await child.locator('body[data-starts="1"]').waitFor({ state: "attached", timeout: 1400 });
  await p.waitForSelector("#screen .screenPlay:visible");
  await child.locator("video").dispatchEvent("canplay");
  assert.equal(await child.locator("body").getAttribute("data-starts"), "1");
  assert.equal(await p.locator(".loadFailure").count(), 0);
});

test("Server 1 explicitly reporting no video gives an immediate warning without reloading or opening an ad server", async (t) => {
  const { p, docs } = await launch(t, "Android TV", {
    playerScript: 'document.querySelector("#app-error").classList.remove("hidden")',
  });
  let loads = 0;
  await p.route("https://playapi.cyou/embed/**", (r) => {
    loads++;
    return r.fulfill(embedResponse(preparedPage));
  });
  await p.evaluate((t) => embedPlayer(t), testMovie);
  await p.waitForSelector(".loadFailure", { timeout: 2450 });
  assert.match(await p.innerText(".loadFailure"), /No ad-free/i);
  assert.match(await p.innerText(".loadFailure"), /third-party.*ads/i);
  assert.ok(await p.isVisible(".loadFailure [data-backup]"));
  assert.equal(loads, 1);
  assert.equal(await p.locator("#screen iframe").count(), 0);
  assert.ok(docs.every((url) => url.startsWith("https://hob32.github.io/MOV732/")));
});

test("A transient start failure automatically refreshes the same movie once, then leaves healthy playback alone", async (t) => {
  const { p } = await launch(t, "Desktop", { playerScript: readyBeforeMenu });
  const paths = [];
  await p.route("https://playapi.cyou/embed/**", (r) => {
    paths.push(new URL(r.request().url()).pathname);
    return r.fulfill(embedResponse(preparedPage, paths.length === 1 ? 503 : 200));
  });
  await p.clock.install();
  await p.evaluate((t) => embedPlayer(t), testMovie);
  const viewer = p.frameLocator("#screen iframe").locator('body[data-starts="1"]');
  await viewer.waitFor({ state: "attached" });
  await p.clock.fastForward(24000);
  assert.equal(await viewer.count(), 1);
  assert.deepEqual(paths, ["/embed/movie/27205", "/embed/movie/27205"]);
  assert.equal(await p.isVisible("#loadHelp"), false);
  assert.equal(await p.locator(".loadFailure").count(), 0);
});

test("A silent Server 1 offers backups early, refreshes once and ends within one bounded start window", async (t) => {
  const { p, docs } = await launch(t, "Android TV", {
    playerScript: 'document.body.dataset.waiting="yes"',
  });
  let loads = 0;
  await p.route("https://playapi.cyou/embed/**", (r) => {
    loads++;
    return r.fulfill(embedResponse(preparedPage));
  });
  await p.clock.install();
  await p.evaluate((t) => embedPlayer(t), testMovie);
  const loading = p.frameLocator("#screen iframe").locator('body[data-waiting="yes"]');
  await loading.waitFor({ state: "attached" });
  await p.clock.fastForward(3300);
  assert.match(await p.innerText("#loadHelp"), /may show ads/i);
  assert.ok(await p.isVisible("#loadHelp button"));
  await p.clock.fastForward(3500);
  await loading.waitFor({ state: "attached" });
  assert.equal(loads, 2);
  assert.match(await p.innerText("#loadHelp"), /retrying/i);
  await p.clock.fastForward(6800);
  assert.match(await p.innerText(".loadFailure"), /didn’t start in time/i);
  await p.clock.fastForward(50000);
  assert.equal(loads, 2);
  assert.equal(await p.locator("#screen iframe").count(), 0);
  assert.ok(docs.every((url) => url.startsWith("https://hob32.github.io/MOV732/")));
});

test("A manual stop cancels pending startup recovery and a stale error is ignored", async (t) => {
  const { p, embeds } = await launch(t, "Tizen", {
    playerScript: 'document.body.dataset.waiting="yes"',
  });
  await p.clock.install();
  await p.evaluate((t) => embedPlayer(t), testMovie);
  await p
    .frameLocator("#screen iframe")
    .locator('body[data-waiting="yes"]')
    .waitFor({ state: "attached" });
  await p.evaluate(() => {
    const oldFrame = document.querySelector("#screen iframe");
    document.querySelector("#shieldStop").click();
    oldFrame.dispatchEvent(new Event("error"));
  });
  await p.clock.fastForward(30000);
  assert.ok(await p.isVisible("#resumePlayer"));
  assert.equal(await p.locator("#screen iframe,.loadFailure").count(), 0);
  assert.equal(embeds.length, 1);
});

test("An unavailable episode offers disclosed phone backups on demand and keeps the same episode on return", async (t) => {
  const { p } = await launch(t, "Android 14", { hasTouch: true });
  await p.setViewportSize({ width: 360, height: 800 });
  const paths = [],
    thirdParty = [];
  await p.route("https://playapi.cyou/embed/**", (r) => {
    paths.push(new URL(r.request().url()).pathname);
    return r.fulfill(paths.length === 1 ? embedResponse("", 404) : embedResponse(playerPage));
  });
  await p.route("https://cinesrc.st/**", (r) => {
    thirdParty.push(r.request().url());
    return r.fulfill(embedResponse("<body>Player</body>"));
  });
  const before = await p.evaluate(() => {
    const item = { id: "t114472", title: "Test series", year: "2021", genres: ["Drama"] };
    writePref(episodeKey(item), "2:2");
    const pref = playbackPrefs().server;
    embedPlayer(item);
    return pref;
  });
  await p.waitForSelector(".loadFailure.withBackups");
  assert.match(await p.innerText(".loadFailure strong"), /no ad-free video.*episode/i);
  assert.match(
    await p.innerText("#failureNotice"),
    /third-party players may show their own ads.*WeeMovies doesn’t add them/i,
  );
  assert.equal(thirdParty.length, 0);
  assert.equal(paths.length, 1);
  await p.waitForFunction(() => {
    const f = document.querySelector(".loadFailure");
    return (
      f.clientHeight >= f.scrollHeight - 1 &&
      [...f.querySelectorAll("button")].every((b) => {
        const r = b.getBoundingClientRect();
        return (
          !r.width || b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        );
      })
    );
  });
  await p.tap('.loadFailure [data-backup="4"]');
  await p.frameLocator("#screen iframe").getByText("Player", { exact: true }).waitFor();
  assert.equal(thirdParty.length, 1);
  const backup = new URL(thirdParty[0]);
  assert.equal(backup.pathname, "/embed/tv/114472");
  assert.equal(backup.searchParams.get("s"), "2");
  assert.equal(backup.searchParams.get("e"), "2");
  assert.equal(backup.searchParams.get("autonext"), "false");
  assert.equal(
    await p.getAttribute("#screen iframe", "sandbox"),
    "allow-scripts allow-same-origin allow-presentation",
  );
  await p.tap(".screenSources");
  assert.match(await p.innerText("#backupMenu"), /Server 2.*May show ads/i);
  assert.match(await p.innerText(".serverWarning"), /third-party.*ads/i);
  assert.equal(await p.evaluate(() => tvShield()), true);
  assert.equal(await p.evaluate(() => playbackPrefs().server), before);
  await p.tap("#returnShield");
  await p.frameLocator("#screen iframe").locator("video[slot=screen]").waitFor();
  assert.deepEqual(paths, ["/embed/tv/114472/2/2", "/embed/tv/114472/2/2"]);
  assert.equal(await p.getAttribute("#screen iframe", "sandbox"), "allow-scripts");
  assert.equal(await p.isVisible(".serverWarning"), false);
});

test("TV Back closes the backup menu first and choosing another player stays fullscreen without changing defaults", async (t) => {
  const { p } = await launch(t, "Android TV");
  await p.route("https://cinesrc.st/**", (r) => r.fulfill(embedResponse("<body>Player</body>")));
  await p.evaluate((t) => embedPlayer(t), testMovie);
  const video = p.frameLocator("#screen iframe").locator("video[slot=screen]");
  await video.waitFor();
  await video.evaluate((v) => (v.dataset.marker = "original"));
  await p.click("#screen .screenFullscreen");
  const fullscreen = () =>
    p.evaluate(
      () =>
        !!(
          document.fullscreenElement === document.querySelector("#screen") ||
          document.querySelector("#screen.screenExpanded")
        ),
    );
  await p.waitForFunction(
    () =>
      document.fullscreenElement === document.querySelector("#screen") ||
      document.querySelector("#screen.screenExpanded"),
  );
  await p.focus("#backupMenu");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".backupPicker");
  assert.deepEqual(
    await p
      .locator(".backupPicker [data-backup]")
      .evaluateAll((list) => list.map((b) => b.dataset.backup)),
    ["3", "4", "2"],
  );
  assert.equal(await p.getAttribute(".backupPicker [aria-pressed=true]", "data-backup"), "3");
  assert.equal(await p.evaluate(() => document.querySelector("#screen iframe").inert), true);
  // WebKit consumes the OS Escape key itself in native fullscreen. Exercise
  // the actual TV Back event delivered to the web player on both engines.
  await p.evaluate(() =>
    document.activeElement.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "GoBack",
        keyCode: 10009,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  await p.waitForSelector("#backupMenu:focus");
  assert.equal(await fullscreen(), true);
  assert.equal(await video.getAttribute("data-marker"), "original");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".backupPicker");
  await p.keyboard.press("ArrowRight");
  await p.waitForSelector('.backupPicker [data-backup="4"]:focus');
  await p.keyboard.press("Enter");
  await p.frameLocator("#screen iframe").getByText("Player", { exact: true }).waitFor();
  assert.equal(await fullscreen(), true);
  assert.equal(await p.locator("#screen iframe").count(), 1);
  assert.equal(await p.evaluate(() => tvShield()), true);
  assert.ok(await p.isVisible("#returnShield"));
  await p.evaluate(() => embedPlayer({ id: "155", year: "2008", title: "Other film" }));
  await p.frameLocator("#screen iframe").locator("video[slot=screen]").waitFor();
  assert.equal(await p.getAttribute("#screen iframe", "sandbox"), "allow-scripts");
});

test("Older app allowlists only expose sandboxed backups supported by that build", async (t) => {
  const { p } = await launch(t, "Android TV");
  await p.evaluate((t) => {
    window.weeClient = {
      platform: "tv",
      videoShield: true,
      playApi: true,
      backupPlayers: false,
      nativePlayback: true,
    };
    embedPlayer(t);
  }, testMovie);
  await p.frameLocator("#screen iframe").locator("video[slot=screen]").waitFor();
  await p.click("#backupMenu");
  assert.deepEqual(
    await p
      .locator(".backupPicker [data-backup]")
      .evaluateAll((list) => list.map((b) => b.dataset.backup)),
    ["3", "2"],
  );
});

test("A populated menu without video also refreshes and keeps a viewer's open picker in place", async (t) => {
  const { p } = await launch(t, "Android TV");
  let loads = 0;
  await p.route("https://playapi.cyou/js/main.js", (r) =>
    r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/javascript",
      body: ++loads === 1 ? 'document.body.dataset.hung="1"' : moduleCode,
    }),
  );
  await p.clock.install();
  await p.evaluate((t) => embedPlayer(t), testMovie);
  await p
    .frameLocator("#screen iframe")
    .locator('body[data-hung="1"]')
    .waitFor({ state: "attached" });
  await p.waitForSelector('[data-tv-choice="0"]');
  await p.click("#backupMenu");
  await p.clock.fastForward(6800);
  await p
    .frameLocator("#screen iframe")
    .locator("video[slot=screen]")
    .waitFor({ state: "attached" });
  assert.equal(loads, 2);
  assert.equal(await p.isVisible(".backupPicker"), true);
  await p.click(".backupBack");
  assert.equal(await p.evaluate(() => document.querySelector("#screen iframe").inert), false);
  await p.clock.fastForward(20000);
  assert.equal(await p.isVisible(".loadFailure"), false);
  assert.equal(loads, 2);
});

test("Offline options end promptly, while a brief menu rebuild and a hidden error are ignored", async (t) => {
  const { p } = await launch(t, "Android TV", {
    playerScript: `
    const menu=document.querySelector("#ap-server-options");
    menu.innerHTML='<button class="ap-menu-option active" disabled>Crown Original Audio Offline</button>';
    if(location.search.includes("id=155")) {
      setTimeout(()=>{menu.innerHTML=""},25);
      setTimeout(()=>{${readyBeforeMenu}},220);
    }
  `,
  });
  await p.route("https://playapi.cyou/embed/**", (r) => r.fulfill(embedResponse(preparedPage)));
  await p.evaluate((t) => embedPlayer(t), testMovie);
  await p.waitForSelector(".loadFailure", { timeout: 2500 });
  assert.match(await p.innerText(".loadFailure strong"), /No ad-free video/);
  await p.evaluate(() => embedPlayer({ id: "155", title: "Second film", year: "2008" }));
  await p
    .frameLocator("#screen iframe")
    .locator('body[data-starts="1"]')
    .waitFor({ state: "attached" });
  assert.equal(await p.isVisible(".loadFailure"), false);
});

test("A failing ad-supported backup waits for the viewer before contacting another provider", async (t) => {
  const { p } = await launch(t, "Android TV");
  const visits = [];
  await p.route("https://playapi.cyou/embed/**", (r) => r.fulfill(embedResponse("", 410)));
  await p.route(/https:\/\/(cinesrc\.st|embedwave\.|vidsrc\.|videasy\.|multiembed\.)/, (r) => {
    visits.push(r.request().url());
    return r.fulfill(
      embedResponse('<script>parent.postMessage({type:"cinesrc:error"},"*")</script>'),
    );
  });
  await p.evaluate((t) => embedPlayer(t), testMovie);
  await p.click('.loadFailure [data-backup="4"]');
  await p.waitForSelector(".adBackup .loadFailure .primary");
  assert.match(await p.innerText(".loadFailure .primary"), /Try Server [3-6]/);
  assert.match(await p.innerText(".serverWarning"), /their own ads/);
  assert.equal(visits.length, 1);
  assert.equal(await p.locator("#screen iframe").count(), 0);
});

test("An unverified episode stays hidden and a late compatible episode source can start", async (t) => {
  const { p } = await launch(t, "Android TV", {
    playerScript: `
    const menu=document.querySelector("#ap-server-options"), video=document.querySelector("video");
    menu.innerHTML='<button class="ap-menu-option active">🌟 Express Original Audio 480</button>';
    if(location.search.includes("id=1396"))setTimeout(()=>{
      const option=document.createElement("button");
      option.className="ap-menu-option";
      option.textContent="Swift Original Audio Auto";
      option.onclick=()=>{
        document.body.dataset.early=video.slot||"empty";
        menu.firstChild.classList.remove("active");
        option.classList.add("active");
        Object.defineProperty(video,"readyState",{get:()=>4});
        video.dispatchEvent(new Event("loadedmetadata"));
        video.dispatchEvent(new Event("canplay"));
      };
      menu.append(option);
    },50);
  `,
  });
  await p.route("https://playapi.cyou/embed/**", (r) => r.fulfill(embedResponse(preparedPage)));
  await p.evaluate(() => embedPlayer({ id: "t236235", title: "Test show" }));
  await p.waitForSelector(".loadFailure strong", { timeout: 2500 });
  assert.match(await p.innerText(".loadFailure strong"), /No matching ad-free video.*episode/i);
  assert.equal(await p.locator("#screen iframe").count(), 0);
  await p.evaluate(() => embedPlayer({ id: "t1396", title: "Next series" }));
  const frame = p.frameLocator("#screen iframe");
  await frame.locator("video[slot=screen]").waitFor();
  assert.equal(await frame.locator("body").getAttribute("data-early"), "empty");
  assert.match(await frame.locator(".ap-menu-option.active").textContent(), /Swift/);
});

test("The optional episode source needs a matching series, episode and catalogue runtime before display", async (t) => {
  const { p } = await launch(t, "Android TV", {
    playerScript: `
    const video=document.querySelector("video");
    Object.defineProperty(video,"readyState",{get:()=>4});
    Object.defineProperty(video,"duration",{get:()=>Number(document.querySelector("#runtime").textContent)});
    video.dispatchEvent(new Event("loadedmetadata"));
    video.dispatchEvent(new Event("canplay"));
  `,
  });
  const item = { id: "t236235", title: "The Gentlemen", year: "2024" };
  let sourceTitle = "The Gentlemen S1 E1 - Test",
    runtime = 4080;
  await p.route("https://playapi.cyou/embed/**", (r) =>
    r.fulfill(
      embedResponse(
        preparedPage.replace(
          '<div id="ap-server-options"></div>',
          '<div id="ap-server-options"><button class="ap-menu-option active">🌟 Express Original Audio 480</button></div>',
        ) +
          '<p id="ap-video-title">' +
          sourceTitle +
          '</p><span id="runtime">' +
          runtime +
          "</span>",
      ),
    ),
  );
  await p.evaluate((t) => embedPlayer(t), item);
  await p.frameLocator("#screen iframe").locator("video[slot=screen]").waitFor();
  await p.waitForSelector("#screen .screenPlay:visible");
  for (const title of [
    "Different Show S1 E1",
    "The Gentlemen S1 E2",
    "The Gentlemen S2 E1",
    "The Gentlemen",
  ]) {
    sourceTitle = title;
    await p.evaluate((t) => embedPlayer(t), item);
    await p.waitForSelector(".loadFailure strong", { timeout: 2450 });
    assert.match(await p.innerText(".loadFailure strong"), /No matching ad-free video/);
    assert.equal(await p.locator("#screen iframe").count(), 0);
  }
  sourceTitle = "The Gentlemen S01 E01";
  runtime = 6775;
  await p.evaluate((t) => embedPlayer(t), item);
  await p.waitForSelector(".loadFailure strong");
  assert.match(await p.innerText(".loadFailure strong"), /didn’t match/);
  assert.equal(await p.locator("#screen iframe").count(), 0);
});

test("A menu that never selects a server starts its first compatible video without a reload", async (t) => {
  const { p } = await launch(t, "Android TV", {
    playerScript: `
    const menu=document.querySelector("#ap-server-options"), video=document.querySelector("video");
    const option=document.createElement("button");
    option.className="ap-menu-option";
    option.textContent="Crown Original Audio 1080p";
    let tries=0;
    option.onclick=()=>{
      document.body.dataset.tries=String(++tries);
      option.classList.add("active");
      Object.defineProperty(video,"readyState",{get:()=>4});
      video.dispatchEvent(new Event("loadedmetadata"));
      video.dispatchEvent(new Event("canplay"));
    };
    menu.append(option);
  `,
  });
  let loads = 0;
  await p.route("https://playapi.cyou/embed/**", (r) => {
    loads++;
    return r.fulfill(embedResponse(preparedPage));
  });
  await p.evaluate((t) => embedPlayer(t), testMovie);
  const frame = p.frameLocator("#screen iframe");
  await frame.locator("video[slot=screen]").waitFor({ timeout: 2900 });
  assert.equal(await frame.locator("body").getAttribute("data-tries"), "1");
  assert.equal(loads, 1);
});

test("An uninstrumented ad-supported frame exposes its own controls and the WeeMovies buttons can be restored", async (t) => {
  const { p } = await launch(t, "Android 14", { hasTouch: true });
  await p.setViewportSize({ width: 375, height: 812 });
  await p.route("https://playapi.cyou/embed/**", (r) => r.fulfill(embedResponse("", 404)));
  await p.route("https://cinesrc.st/**", (r) =>
    r.fulfill(
      embedResponse('<button style="position:fixed;bottom:4px;left:8px">Player controls</button>'),
    ),
  );
  await p.clock.install();
  await p.evaluate((t) => embedPlayer(t), testMovie);
  await p.tap(".loadFailure [data-backup='4']");
  const child = p.frameLocator("#screen iframe");
  await child.getByText("Player controls").waitFor();
  await p.clock.fastForward(7000);
  await p.waitForSelector(".adBackup.controlsHidden .screenReveal");
  await p.waitForSelector(".playerDeck", { state: "hidden" });
  assert.equal(
    await p.evaluate(() => {
      const video = document.querySelector("#screen iframe");
      const r = video.getBoundingClientRect();
      return document.elementFromPoint(r.x + 35, r.bottom - 14) === video;
    }),
    true,
  );
  await p.tap(".screenReveal");
  await p.tap(".screenSources");
  await p.waitForSelector("#returnShield");
  await p.clock.fastForward(4500);
  assert.equal(await p.isVisible("#returnShield"), true);
  assert.equal(await p.isVisible(".serverWarning"), true);
});
