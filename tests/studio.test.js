const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { chromium } = require("playwright-core");
test("Advanced discovery validates filter combinations and sends provider, dates, runtime and mood", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const run = (query) =>
    api(
      new URL("https://test/api/browse?region=GB&lang=en&" + query),
      "mock",
      null,
    );
  const calls = [];
  t.mock.method(global, "fetch", async (href) => {
    calls.push(new URL(href));
    return Response.json({
      results: [
        {
          id: 11,
          title: "Family",
          genre_ids: [10751],
          original_language: "en",
        },
        {
          id: 12,
          title: "Adult",
          genre_ids: [10751, 27],
          original_language: "en",
        },
      ],
    });
  });
  for (const query of [
    "year=1998&decade=1990",
    "provider=x",
    "cast=25&kind=tv",
    "mood=none",
    "runtime=8",
    "sort=upcoming&provider=8",
    "decade=1999",
  ])
    assert.equal(await run(query), null);
  assert.equal(calls.length, 0);
  await run(
    "kind=movie&mood=fun&decade=1990&runtime=feature&provider=8&sort=recent",
  );
  const f = calls[0].searchParams;
  for (const [key, value] of Object.entries({
    with_genres: "35",
    with_watch_providers: "8",
    "primary_release_date.gte": "1990-01-01",
    "primary_release_date.lte": "1999-12-31",
    "with_runtime.gte": "90",
    "with_runtime.lte": "119",
  }))
    assert.equal(f.get(key), value);
  assert.deepEqual(
    (await run("kids=1&kind=movie")).items.map((x) => x.id),
    ["11"],
  );
});
async function open(t) {
  const launch = (channel) =>
    chromium.launch({ channel, chromiumSandbox: true });
  const b = await launch("chrome").catch(() => launch("msedge"));
  t.after(() => b.close());
  const p = await b.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  const base = "https://hob32.github.io/MOV732/";
  await p.addInitScript({
    path: path.resolve(__dirname, "../blocker/guard.js"),
  });
  p.setDefaultTimeout(9000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.href.startsWith(base))
      return r.fulfill({
        path: path.resolve(
          __dirname,
          "..",
          u.pathname.slice(8) || "index.html",
        ),
      });
    if (["playapi.cyou", "videasy.xyz"].includes(u.hostname))
      return r.fulfill({
        contentType: "text/html",
        body: '<video id="v"></video><script>Object.defineProperties(v,{duration:{value:1200},currentTime:{value:0,writable:true}})</script>',
      });
    if (u.pathname.includes("/catalog/segments/"))
      return r.fulfill({
        headers: { "Access-Control-Allow-Origin": new URL(base).origin },
        json: [
          { kind: "recap", start: 0, end: 8 },
          { kind: "intro", start: 8, end: 60 },
        ],
      });
    if (u.pathname.includes("/catalog/show/"))
      return r.fulfill({
        headers: { "Access-Control-Allow-Origin": new URL(base).origin },
        json: [
          { number: 1, count: 2 },
          {
            number: 2,
            count: 2,
            name: "Next one",
            summary: "A second chapter.",
            art: "https://image.tmdb.org/t/p/w300/example.jpg",
          },
        ],
      });
    return r.abort();
  });
  await p.goto(base);
  await p.waitForSelector(".intro h1");
  // This suite exercises direct provider frames and their individual protocols.
  // The default video-only player has a separate cross-device suite.
  await p.evaluate(() => setTVShield(false));
  return p;
}

// On compact player surfaces the episodes and servers each have a menu.
async function episodes(p, keepOpen = false) {
  await p.waitForSelector("#screen");
  const menu = p.locator("#screen .screenEpisodes");
  const compact = await menu.isVisible();
  if (compact) await menu.click();
  await p.waitForSelector("#screen #episode:enabled");
  if (compact && !keepOpen) await menu.click();
}
async function sources(p) {
  const menu = p.locator("#screen .screenSources");
  if ((await menu.isVisible()) && (await menu.getAttribute("aria-expanded")) !== "true")
    await menu.click();
  await p.waitForSelector("#screen .serverBar");
}
async function reloadPlayer(p) {
  const settings = p.locator("#screen .playbackSettings");
  const toggle = settings.locator("summary");
  if (!(await p.locator("#retry").isVisible())) await toggle.click();
  await p.click("#retry");
  if (await settings.evaluate((el) => el.open)) await toggle.click();
}

test("Mouse menus are suppressed on app content while editing and keyboard menus work", async (t) => {
  const p = await open(t);
  const original = p.url();
  await p.evaluate(() => {
    document.addEventListener("contextmenu", (event) => {
      window.menuCancelled = event.defaultPrevented;
    });
  });
  await p.locator(".intro h1").click({ button: "right" });
  assert.equal(await p.evaluate(() => window.menuCancelled), true);
  const results = await p.evaluate(() => {
    openDialog(
      '<div class="body"><video></video><input><textarea></textarea><select></select><a href="#test">Link</a><div contenteditable><span>Text</span></div></div>',
    );
    const menu = (selector, button = 2, pointerType = "mouse") =>
      document
        .querySelector("dialog " + selector)
        .dispatchEvent(
          new PointerEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            button,
            pointerType,
          }),
        );
    return [
      menu("video"),
      menu("video", 0, ""),
      menu("video", 2, "touch"),
      menu("input"),
      menu("textarea"),
      menu("select"),
      menu("a"),
      menu("span"),
    ];
  });
  assert.deepEqual(results, [false, true, true, true, true, true, true, true]);
  assert.equal(p.url(), original);
  assert.equal(await p.locator("dialog[open]").count(), 1);
});
test("Playback timing, resume, remaining time and cancellable next episode use a simulated frame", async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    const title = {
      id: "t9900099",
      title: "Test series",
      genres: ["Drama"],
      year: "2023",
      language: "en",
    };
    remember([title]);
    embedPlayer(title);
  });
  const frame = p.frameLocator("#screen iframe").locator("video");
  await episodes(p);
  await frame.evaluate((v) => {
    v.currentTime = 300;
    v.dispatchEvent(new Event("playing"));
  });
  await p.waitForFunction(() => progress({ id: "t9900099" })?.position === 300);
  await p.click("dialog .close");
  await p.waitForSelector(".resumeCard progress");
  assert.equal(
    await p.locator(".resumeCard progress").first().getAttribute("value"),
    "25",
  );
  assert.match(await p.innerText(".resumeCard"), /15 min left/);
  await p.click(".resumeCard");
  await episodes(p);
  await frame.evaluate((v) => v.dispatchEvent(new Event("playing")));
  await p.waitForFunction(() => !!document.querySelector("#screen iframe"));
  await frame.evaluate(
    (v) =>
      new Promise((resolve, reject) => {
        let n = 0;
        const timer = setInterval(() => {
          if (v.currentTime === 300) {
            clearInterval(timer);
            resolve();
          } else if (++n > 100) {
            clearInterval(timer);
            reject(new Error("Resume failed"));
          }
        }, 20);
      }),
  );
  await frame.evaluate((v) => v.dispatchEvent(new Event("ended")));
  await p.click("#upNext .secondary");
  assert.equal(await p.inputValue("#episode"), "1");
  await frame.evaluate((v) => {
    v.dispatchEvent(new Event("playing"));
    v.dispatchEvent(new Event("ended"));
  });
  await p.click("#upNext .primary");
  await p.waitForSelector('iframe[src*="/1/2?"]');
  assert.equal(await p.inputValue("#episode"), "2");
});
test("Preview actions, profile isolation and TV controls work without a media stream", async (t) => {
  const p = await open(t);
  await p.click(".rail [data-peek]");
  await p.click(".quickPanel [data-save]");
  await p.click(".quickClose");
  await p.click("#profile");
  await p.click("#switchViewer");
  await p.click("#addViewer");
  await p.fill('[name="nickname"]', "Kids");
  await p.check('[name="child"]');
  await p.click(".editViewer .primary");
  await p.waitForSelector(".kids .intro");
  assert.equal(await p.locator("nav [data-page=Actors]").count(), 0);
  assert.equal(await p.evaluate(() => saved.length), 0);
  assert.ok(await p.evaluate(() => regionalTitles().every(familyTitle)));
  await p.reload();
  await p.waitForSelector(".kids .intro");
  await p.click("#profile");
  await p.click("#switchViewer");
  await p.click('[data-viewer="0"]');
  await p.waitForSelector("nav [data-page=Actors]");
  assert.equal(await p.evaluate(() => saved.length), 1);
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate(() => {
    window.weeClient = { platform: "tv" };
    window.dispatchEvent(new Event("weeclient"));
  });
  const first = p.locator(".rail .card").first();
  await first.focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(
    await first.evaluate(
      (el) => document.activeElement === el.nextElementSibling,
    ),
    true,
  );
  assert.ok(
    await p.evaluate(() => document.documentElement.classList.contains("lite")),
  );
});

test("A signed-in profile syncs a separate list, region and history without replacing the original", async (t) => {
  const p = await open(t);
  const sync = await p.evaluate(async () => {
    const account = {
      user: { id: "unit-account", email: "viewer@example.org" },
    };
    const table = new Map([["vantaRegion", "GB"]]);
    db.from = (name) =>
      name === "vanta_library"
        ? {
            select: () => ({
              eq: async () => ({
                data: [...table].map(([item_key, data]) => ({
                  item_key,
                  value: { data },
                })),
              }),
            }),
            upsert: async (rows) => {
              for (const item of rows)
                table.set(item.item_key, item.value.data);
              return {};
            },
          }
        : {
            select() {
              return this;
            },
            eq() {
              return this;
            },
            order() {
              return this;
            },
            range() {
              return this;
            },
            throwOnError: async () => ({ data: [] }),
          };
    await switchAccount(account);
    const person = {
      id: crypto.randomUUID(),
      name: "Second",
      avatar: 2,
      kids: false,
    };
    profiles.push(person);
    localStorage.setItem(accountScope() + "profiles", JSON.stringify(profiles));
    sendChanges({ profiles }, true);
    await selectViewer(person);
    const movie = catalog[0];
    saved = [movie];
    saveTitle(movie);
    recordView(movie, false, 45);
    writePref("vantaRegion", "AU");
    savePlayback({ rate: 1.5, binge: false });
    await queue;
    await selectViewer(mainProfile);
    const primary = [
      region,
      saved.length,
      watched().length,
      playbackPrefs().rate,
    ];
    const prefix = accountScope() + "person:" + person.id + ":";
    for (const key of ["vantaRegion", "weeHistory", "vantaList", "playback"])
      localStorage.removeItem(prefix + key);
    await selectViewer(person);
    return {
      primary,
      second: [
        region,
        saved.length,
        watched()[0]?.seconds,
        playbackPrefs().rate,
      ],
      global: table.get("vantaRegion"),
    };
  });
  assert.deepEqual(sync, {
    primary: ["GB", 0, 0, 1],
    second: ["AU", 1, 45, 1.5],
    global: "GB",
  });
});

test("Segment lookup validates episode identity, confidence and timing and shares only IDs", async (t) => {
  const { api } = await import("../backend/catalog-api.mjs");
  const run = (season) =>
    api(
      new URL("https://test/api/segments/110012/" + season + "/1"),
      "mock",
      null,
    );
  const calls = [];
  t.mock.method(global, "fetch", async (href) => {
    const url = new URL(href);
    calls.push(url);
    if (url.hostname === "api.themoviedb.org")
      return Response.json({ imdb_id: "tt2223334" });
    assert.equal(url.origin, "https://api.introdb.app");
    assert.equal(
      url.search,
      "?imdb_id=tt2223334&season=" +
        url.searchParams.get("season") +
        "&episode=1",
    );
    const season = Number(url.searchParams.get("season"));
    return Response.json({
      imdb_id: "tt2223334",
      season,
      episode: season === 3 ? 2 : 1,
      intro: { start_sec: 8, end_sec: 60, confidence: season === 2 ? 0.2 : 1 },
      recap: { start_sec: 0, end_sec: season === 2 ? 500 : 8 },
    });
  });
  assert.equal(await run(0), null);
  assert.equal(calls.length, 0);
  const expected = [
    { kind: "recap", start: 0, end: 8 },
    { kind: "intro", start: 8, end: 60 },
  ];
  assert.deepEqual(await run(1), expected);
  assert.deepEqual(await run(1), expected);
  assert.equal(calls.length, 2);
  assert.deepEqual(await run(2), []);
  assert.deepEqual(await run(3), []);
});
test("Guarded frame seeks both segments, applies track and rate, and respects manual up next", async (t) => {
  const p = await open(t);
  await p.evaluate(() => embedPlayer({ id: "t123", title: "Demo" }));
  await episodes(p);
  const frame = p.frameLocator("#screen iframe").locator("video");
  await frame.evaluate((v) => {
    v.addTextTrack("subtitles", "French", "fr");
    v.dispatchEvent(new Event("playing"));
  });
  await p.click(".skipPart[data-part=recap]");
  await frame.evaluate(async (v) => {
    for (let i = 0; i < 100 && v.currentTime !== 8; i++)
      await new Promise((r) => setTimeout(r, 15));
    v.dispatchEvent(new Event("playing"));
  });
  await p.click(".skipPart[data-part=intro]");
  await p.click(".playbackSettings summary");
  for (const [key, value] of Object.entries({
    rate: "1.5",
    language: "fr",
    size: "large",
    style: "yellow",
  }))
    await p.selectOption("[data-pref=" + key + "]", value);
  await p.uncheck("[data-pref=binge]");
  await p.click(".playbackSettings summary");
  await frame.evaluate(async (v) => {
    for (let i = 0; i < 120; i++) {
      if (
        v.currentTime === 60 &&
        v.playbackRate === 1.5 &&
        v.dataset.cueStyle === "yellow" &&
        v.dataset.cueSize === "large" &&
        v.textTracks[0].mode === "showing"
      )
        return;
      await new Promise((r) => setTimeout(r, 15));
    }
    throw Error("Controls did not reach the selected video");
  });
  await frame.evaluate((v) => v.dispatchEvent(new Event("ended")));
  await p.waitForSelector("#upNext");
  assert.equal(await p.innerText("#upNext span"), "Up next");
  assert.match(await p.innerText("#upNext strong"), /Next one/);
  assert.equal(await p.innerText("#upNext p"), "A second chapter.");
  assert.ok(await p.locator("#upNext img").getAttribute("src"));
  assert.equal(
    await p.evaluate(() => !!document.getElementById("upNext").tick),
    false,
  );
  await p.click("#upNext .primary");
  assert.equal(await p.inputValue("#episode"), "2");
  await p.click("dialog .close");
  await p.click("#profile");
  await p.click(".playbackSettings summary");
  assert.equal(await p.inputValue("[data-pref=rate]"), "1.5");
  assert.equal(await p.isChecked("[data-pref=binge]"), false);
});
test("Fallback keeps the episode and preferred server, stops after each source and can be disabled", async (t) => {
  const p = await open(t);
  const start = () =>
    p.evaluate(() => embedPlayer({ id: "t123", title: "Demo" }));
  const fail = () => p.locator("#screen iframe").dispatchEvent("error");
  await start();
  await episodes(p, true);
  await p.selectOption("#episode", "2");
  await sources(p);
  await p.click('[data-server="1"]');
  await p.click("dialog .close");
  await start();
  await p.waitForSelector('iframe[src*="multiembed.mov"]');
  await fail();
  await p.waitForSelector('iframe[src*="playapi.cyou/embed/tv/123/1/2"]');
  for (const expected of [
    "https://cinesrc.st/embed/tv/123?s=1&e=2&autoplay=true&autonext=false",
    "https://embedwave.cc/embed/tv/123/1/2?server=nxsha&autoplay=1",
    "https://embed.vidsrc.pk/tv/123/1/2",
  ]) {
    await fail();
    assert.equal(await p.getAttribute("#screen iframe", "src"), expected);
    assert.equal(await p.locator("#screen iframe").count(), 1);
    assert.equal(
      await p.getAttribute("#screen iframe", "sandbox"),
      "allow-scripts allow-same-origin allow-presentation",
    );
  }
  await fail();
  await p.waitForSelector('iframe[src*="videasy.xyz/embed/tv/123/1/2"]');
  await fail();
  assert.match(await p.innerText("#embedNote"), /Playback failed/);
  assert.equal(await p.inputValue("[data-pref=server]"), "1");
  await p.click(".playbackSettings summary");
  await p.uncheck("[data-pref=fallback]");
  await reloadPlayer(p);
  await fail();
  assert.match(await p.innerText("#embedNote"), /Playback failed/);
  assert.equal(await p.locator("#screen iframe").count(), 0);
  await p.click(".loadFailure .primary");
  await p.waitForSelector("#screen iframe");
});
test("Idle check pauses and resumes a simulated local video, PiP toggles and binge advances", async (t) => {
  const p = await open(t);
  await p.clock.install();
  await p.evaluate(() => {
    playTitle(
      { id: "t123", title: "Demo" },
      [1, 2].map((episode) => ({
        episode,
        season: 1,
        name: "Title",
        src: "https://example.invalid/" + episode,
      })),
    );
    const v = $("#screen video");
    Object.defineProperties(v, {
      paused: { value: false, writable: true },
      duration: { value: 1200 },
      currentTime: { value: 2, writable: true },
    });
    v.pause = () => (v.paused = true);
    v.play = async () => (v.paused = false);
    Object.defineProperty(document, "pictureInPictureEnabled", { value: true });
    v.requestPictureInPicture = async () => (v.dataset.pip = "on");
    v.dispatchEvent(new Event("loadedmetadata"));
    v.dispatchEvent(new Event("timeupdate"));
  });
  await p.click(".playbackSettings summary");
  await p.click(".pip");
  assert.equal(await p.getAttribute("#screen video", "data-pip"), "on");
  await p.click(".playbackSettings summary");
  await p.evaluate(() => ($(".cinema").lastInput = Date.now() - 91 * 60000));
  await p.clock.fastForward(16000);
  await p.waitForSelector(".idleCheck");
  assert.equal(await p.evaluate(() => $("#screen video").paused), true);
  await p.click(".idleCheck .primary");
  assert.equal(await p.evaluate(() => $("#screen video").paused), false);
  await p.locator("#screen video").dispatchEvent("ended");
  await p.waitForSelector("#upNext");
  await p.clock.runFor(8100);
  assert.equal(await p.inputValue("#episode"), "1");
});

test("TV remote can open settings and toggle binge mode, and unconnected frames stop during inactivity", async (t) => {
  const p = await open(t);
  await p.clock.install();
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate(() => {
    window.weeClient = { platform: "tv", framePolicy: 2, filtered: true };
    window.dispatchEvent(new Event("weeclient"));
    embedPlayer({ id: "123", title: "Test", genres: [] });
  });
  await p.focus(".playbackSettings summary");
  await p.keyboard.press("Enter");
  await p.keyboard.press("ArrowDown");
  assert.equal(
    await p.evaluate(() => document.activeElement.dataset.pref),
    "idle",
  );
  await p.keyboard.press("ArrowDown");
  assert.equal(
    await p.evaluate(() => document.activeElement.dataset.pref),
    "style",
  );
  await p.keyboard.press("ArrowDown");
  assert.equal(
    await p.evaluate(() => document.activeElement.dataset.pref),
    "binge",
  );
  await p.keyboard.press("Enter");
  assert.equal(await p.isChecked("[data-pref=binge]"), false);
  await p.evaluate(() => ($(".cinema").lastInput = Date.now() - 91 * 60000));
  await p.clock.fastForward(16000);
  await p.waitForSelector(".idleCheck");
  assert.equal(await p.locator("#screen iframe").count(), 0);
  await p.keyboard.press("Enter");
  await p.waitForSelector("#screen iframe");
  assert.equal(await p.locator(".idleCheck").count(), 0);
});

test("Movie sandbox recovers from a blocked frame and keeps the preferred server", async (t) => {
  const p = await open(t);
  await p.route("https://multiembed.mov/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<script>location.replace("https://blocked.invalid/frame")</script>',
    }),
  );
  await p.route("https://playapi.cyou/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "Test" }),
  );
  await p.evaluate(() => {
    savePlayback({ server: "1" });
    embedPlayer({ id: "27205", title: "Test", genres: ["Action"] });
  });
  await p.waitForSelector('#screen iframe[src*="playapi.cyou"]');
  assert.equal(await p.locator("#screen iframe").count(), 1);
  assert.equal(await p.evaluate(() => playbackPrefs().server), "1");
  assert.equal(
    await p.getAttribute("#screen iframe", "sandbox"),
    "allow-scripts allow-same-origin allow-presentation",
  );
});
test("Movie startup offers a manual alternative for a silent frame and respects real progress", async (t) => {
  const p = await open(t);
  await p.clock.install();
  await p.route("https://playapi.cyou/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<main>Player</main>" }),
  );
  await p.evaluate(() =>
    embedPlayer({ id: "27205", title: "Test", genres: [] }),
  );
  await p.waitForSelector('#screen iframe[src*="playapi.cyou"]');
  const player = p.frameLocator("#screen iframe").locator("main");
  await player.waitFor();
  await p.clock.fastForward(8000);
  assert.equal(await p.innerText("#loadHelp button"), "Try Server 2");
  await player.evaluate(() =>
    parent.postMessage(
      {
        type: "MEDIA_DATA",
        data: {
          27205: {
            id: "27205",
            type: "movie",
            progress: { watched: 44, duration: 3600 },
          },
        },
      },
      "https://hob32.github.io",
    ),
  );
  await p.waitForSelector("#loadHelp", { state: "hidden" });
  await p.clock.fastForward(20000);
  assert.equal(await p.locator("#screen iframe").count(), 1);
  await reloadPlayer(p);
  await p.waitForSelector('iframe[src*="startAt=44"]');
  await p.clock.fastForward(8000);
  await p.click("#loadHelp button");
  await p.waitForSelector('#screen iframe[src*="cinesrc.st"]');
  assert.equal(await p.evaluate(() => playbackPrefs().server), "");
});
test("Shield detects a visible terminal player error even when its document loaded normally", async (t) => {
  const p = await open(t);
  await p.route("https://playapi.cyou/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<main>This movie or episode is not available. Change server.</main>",
    }),
  );
  await p.evaluate(() =>
    embedPlayer({ id: "27205", title: "Test", genres: [] }),
  );
  await p.waitForSelector('#screen iframe[src*="cinesrc.st"]');
  assert.equal(await p.locator("#screen iframe").count(), 1);
});

test("Current apps use the same numbered servers for movies, episodes and profile settings", async (t) => {
  const p = await open(t);
  for (const platform of ["web", "android", "tv", "windows"]) {
    const labels = Array.from(
      { length: platform === "web" ? 6 : 7 },
      (_, i) => "Server " + (i + 1),
    );
    await p.evaluate((platform) => {
      localWrite("playback", null);
      if (platform !== "web")
        window.weeClient = {
          platform,
          playApi: true,
          backupPlayers: true,
          filtered: true,
          framePolicy: 2,
        };
      window.dispatchEvent(new Event("weeclient"));
    }, platform);
    await p.click("#profile");
    const options = p.locator('[data-pref="server"] option');
    assert.deepEqual(await options.allTextContents(), ["Automatic", ...labels]);
    await p.click("dialog .close");
    for (const [id, path] of [
      ["27205", "movie/27205"],
      ["t123", "tv/123/1/1"],
    ]) {
      await p.evaluate(
        (id) => embedPlayer({ id, title: "Test", genres: [] }),
        id,
      );
      const buttons = p.locator(".serverBar button");
      const frame = p.locator("#screen iframe");
      await frame.waitFor();
      assert.equal(
        await frame.getAttribute("src"),
        "https://playapi.cyou/embed/" + path + "?autoplay=true",
      );
      assert.equal(await frame.getAttribute("title"), "Test · Server 1");
      assert.deepEqual(await buttons.allTextContents(), labels);
      assert.equal(await buttons.first().getAttribute("aria-pressed"), "true");
      assert.deepEqual(await options.allTextContents(), [
        "Automatic",
        ...labels,
      ]);
      assert.doesNotMatch(
        await p.textContent(".cinema"),
        /vidzee|videasy|multiembed|playapi|vidsrc|cinesrc|embedwave/i,
      );
      await frame.dispatchEvent("error");
      assert.equal(await frame.getAttribute("title"), "Test · Server 2");
      assert.equal(await buttons.nth(1).getAttribute("aria-pressed"), "true");
      assert.doesNotMatch(
        await p.textContent("#embedNote"),
        /vidzee|videasy|multiembed|playapi|vidsrc|cinesrc|embedwave/i,
      );
      await p.click("dialog .close");
    }
  }
});

test("Numbered backup routes work for both content types and older clients keep their supported sources", async (t) => {
  const p = await open(t);
  const result = await p.evaluate(() => {
    const routes = playbackServers
      .slice(4)
      .map((server) => playerURL(server, "movie/27205").href);
    const ids = () => availableServers().map(([id]) => id);
    const web = ids();
    window.weeClient = {
      platform: "tv",
      filtered: true,
      framePolicy: 2,
      playApi: true,
    };
    const older = ids();
    window.weeClient.backupPlayers = true;
    return {
      routes,
      web,
      older,
      current: ids(),
      saved: cleanPlayback({ server: "6" }).server,
      bad: cleanPlayback({ server: "7" }).server,
    };
  });
  assert.deepEqual(result, {
    routes: [
      "https://cinesrc.st/embed/movie/27205?autoplay=true&autonext=false",
      "https://embedwave.cc/embed/movie/27205?server=nxsha&autoplay=1",
      "https://embed.vidsrc.pk/movies/27205",
    ],
    web: [3, 4, 5, 6, 2, 1],
    older: [3, 2, 1, 0],
    current: [3, 4, 5, 6, 2, 1, 0],
    saved: "6",
    bad: "",
  });
});
test("Progress from an active backup resumes at the right time and provider errors advance only once", async (t) => {
  const p = await open(t);
  await p.route("https://cinesrc.st/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<main>Video</main>" }),
  );
  await p.route("https://embedwave.cc/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<iframe src="https://web.nxsha.app/example"></iframe>',
    }),
  );
  await p.route("https://web.nxsha.app/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<main>Backup video</main>" }),
  );
  await p.evaluate(() =>
    embedPlayer({ id: "27205", title: "Test", genres: [] }),
  );
  await p.locator("#screen iframe").dispatchEvent("error");
  const video = p.frameLocator("#screen iframe").locator("main");
  await video.evaluate(() =>
    parent.postMessage(
      { type: "cinesrc:timeupdate", currentTime: 54, duration: 800 },
      "https://hob32.github.io",
    ),
  );
  await p.waitForFunction(() => progress({ id: "27205" })?.position === 54);
  await reloadPlayer(p);
  await p.waitForSelector('iframe[src*="t=54&continueprompt=false"]');
  await video.evaluate(() =>
    parent.postMessage({ type: "cinesrc:error" }, "https://hob32.github.io"),
  );
  await p.waitForSelector('iframe[src*="embedwave.cc"]');
  await p
    .frameLocator("#screen iframe")
    .frameLocator("iframe")
    .locator("main")
    .evaluate(() =>
      top.postMessage(
        { type: "wee:state", playing: true, currentTime: 88, duration: 800 },
        "https://hob32.github.io",
      ),
    );
  await p.waitForFunction(() => progress({ id: "27205" })?.position === 88);
  assert.equal(await p.innerText(".serverBar [aria-pressed=true]"), "Server 3");
  assert.equal(await p.evaluate(() => playbackPrefs().server), "");
});

test("Cinema keeps the frame, Cast shares a specific episode and Back unwinds controls", async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    const title = {
      id: "t9900099",
      title: "Series with a long name for mobile",
      genres: ["Drama"],
    };
    remember([title]);
    playSelected(title, "2:2");
    Object.defineProperty(navigator, "share", {
      value: ({ url }) => {
        window.shared = url;
        return Promise.resolve();
      },
    });
  });
  await episodes(p);
  const frame = await p.locator("#screen iframe").elementHandle();
  for (const [width, height] of [
    [360, 780],
    [840, 390],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await p.click(".theatreToggle");
    const box = await p.locator("#screen").boundingBox();
    assert.ok(
      box.width > width * 0.65 &&
        box.width <= width + 1 &&
        box.height + box.y <= height + 1,
      JSON.stringify(box),
    );
    assert.ok(
      await frame.evaluate(
        (f) => f === document.querySelector("#screen iframe"),
      ),
    );
    await p.click("#castToggle");
    await p.click("#shareTitle");
    assert.equal(
      await p.evaluate(() => window.shared),
      "https://hob32.github.io/MOV732/#watch/t9900099/2/2",
    );
    await p.keyboard.press("Escape");
    await p.waitForSelector("#castPanel", { state: "detached" });
    assert.equal(await p.locator("dialog.theatre").count(), 1);
    await p.keyboard.press("Escape");
    await p.waitForSelector("dialog:not(.theatre)[open]");
  }
  await p.click("dialog .close");
  await p.evaluate(() => (location.hash = "#watch/t9900099/2/2"));
  await p.waitForSelector("#acceptTitle");
  assert.equal(await p.locator("#screen iframe").count(), 0);
  await p.click("#acceptTitle");
  await episodes(p);
  assert.equal(await p.inputValue("#season"), "2");
  assert.equal(await p.inputValue("#episode"), "2");
  assert.equal(
    await p.evaluate(() => receiveTitle("https://example.org")),
    false,
  );
});
test("Live guide restricts partner origins, separates native embeds, and exposes device pickers only on supported video", async (t) => {
  const p = await open(t);
  const at = (n) =>
    new Date(Date.now() + n * 3600000)
      .toISOString()
      .slice(0, 16)
      .replace("T", " ");
  const headers = { "Access-Control-Allow-Origin": "*" };
  await p.route("**/sports-feeds.json", (r) => r.fulfill({ json: [] }));
  const stream = "https://streams.esportex.site/playn#YQ==";
  await p.route("https://api.esportex.site/**", (r) =>
    r.fulfill({
      headers,
      json: {
        race: [
          {
            tag: "Formula 1 testing",
            kickoff: at(6),
            endTime: at(8),
            iframes: [{ url: stream }, { url: "https://invalid.test/" }],
          },
        ],
        fight: [
          {
            tag: "Boxing final",
            kickoff: at(8),
            endTime: at(9),
            iframes: [{ url: stream }],
          },
        ],
      },
    }),
  );
  await p.route("https://matchora.st/**", (r) =>
    r.fulfill({ headers, json: { events: [] } }),
  );
  await p.route("https://streams.esportex.site/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<p>test</p>" }),
  );
  await p.click("nav [data-page=Sports]");
  await p.waitForSelector("#liveRefresh:enabled");
  assert.equal(await p.locator("#eventList article,#sports a").count(), 0);
  await p.getByRole("button", { name: "Upcoming", exact: true }).click();
  await p.click("#sportPicks button:text('Boxing')");
  assert.match(await p.innerText("#eventList"), /Boxing final/);
  await p.evaluate(
    () =>
      (window.weeClient = {
        platform: "android",
        sportPlayer: true,
        framePolicy: 2,
        filtered: true,
      }),
  );
  await p.getByRole("button", { name: "Watch now", exact: true }).click();
  await p.click("#sportPicks button:text('Formula 1')");
  await p.click("#eventList button");
  assert.equal(await p.getAttribute("#screen iframe", "src"), stream);
  assert.equal(await p.locator(".serverBar button").count(), 1);
  await p.click("dialog .close");
  await p.click("#openFeed");
  await p.fill("#feedForm input", "http://example.org/file.m3u8");
  await p.click("#feedForm button");
  assert.match(await p.innerText("#feedForm [role=status]"), /secure/);
  await p.evaluate(() => {
    // The routing fixture rejects external media. Supply a playing video for this picker test.
    Object.defineProperty(HTMLMediaElement.prototype, "src", {
      set() {
        queueMicrotask(() => this.dispatchEvent(new Event("playing")));
      },
    });
    HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = () =>
      (window.air = true);
    Object.defineProperty(HTMLMediaElement.prototype, "remote", {
      value: { prompt: () => (window.cast = true) },
    });
  });
  await p.fill("#feedForm input", "https://example.org/file.mp4");
  await p.click("#feedForm button");
  await p.click("#castToggle");
  assert.equal(await p.locator("#copyTitle").count(), 0);
  await p.click("#airplay");
  await p.click("#castToggle");
  await p.click("#remotePlay");
  assert.deepEqual(await p.evaluate(() => [window.air, window.cast]), [
    true,
    true,
  ]);
});

test("Shield offers the device picker inside the playing video frame on a viewer gesture", async (t) => {
  const p = await open(t);
  await p.evaluate(() =>
    embedPlayer({ id: "27205", title: "Test", genres: [] }),
  );
  const frame = p.frameLocator("#screen iframe");
  await frame.locator("video").evaluate((v) => {
    v.webkitShowPlaybackTargetPicker = () => {
      v.dataset.opened = "yes";
    };
    v.dispatchEvent(new Event("playing"));
  });
  await p.waitForFunction(
    () => document.querySelector("#screen").castPicker?.label === "AirPlay",
  );
  await p.click("#castToggle");
  await p.click("#castFrame");
  const picker = frame.getByRole("button", { name: "AirPlay" });
  await picker.waitFor();
  assert.equal(await frame.locator("video").getAttribute("data-opened"), null);
  await picker.click();
  assert.equal(await frame.locator("video").getAttribute("data-opened"), "yes");
});

async function sportsFixtures(
  p,
  { native = false, direct = [], offset = -60 } = {},
) {
  const now = Date.now() + offset * 60000;
  const at = (ms) =>
    new Date(now + ms + 7 * 3600000)
      .toISOString()
      .slice(0, 16)
      .replace("T", " ");
  const a = "https://streams.esportex.site/playn#YWJj";
  const b = "https://streams.esportex.site/playn#ZGVm";
  const c = "https://matchora.pro/embed/channel/";
  const headers = { "Access-Control-Allow-Origin": "*" };
  const game = {
    tag: "Alpha vs Beta",
    league: "NFL",
    kickoff: at(0),
    endTime: at(2 * 3600000),
    iframes: [
      { url: a },
      { url: a },
      { url: b },
      { url: "https://other.example/" },
    ],
  };
  const match = {
    home: "Beta",
    away: "Alpha",
    sport: "American Football",
    league: "NFL",
    kickoff: now / 1000,
    score: "20-13",
    channel_count: 6,
    embed_url: "https://matchora.pro/embed/match/111",
    live: offset < 0,
    channels: [
      { id: 1, embed_url: c + "1", lang: "Spanish", playing: true },
      { id: 2, embed_url: c + "2", lang: "English", playing: true },
      { id: 2, embed_url: c + "2", lang: "English", playing: true },
      { id: 3, embed_url: c + "3", dead: true },
      { id: 4, embed_url: c + "4", playing: false },
      { id: 5, embed_url: c + "5?next=https://bad.test" },
      { id: 7, embed_url: "https://matchora.pro.evil.example/embed/channel/7" },
      { id: 8, embed_url: c + "9" },
    ],
  };
  await p.route("https://api.esportex.site/**", (r) =>
    r.fulfill({
      headers,
      json: {
        amfootball: [
          game,
          { ...game, kickoff: at(86400000), endTime: at(93600000) },
        ],
      },
    }),
  );
  await p.route("https://matchora.st/api/**", (r) =>
    r.fulfill({ headers, json: { events: [match] } }),
  );
  await p.route("**/sports-feeds.json", (r) => r.fulfill({ json: direct }));
  for (const pattern of [
    "https://streams.esportex.site/**",
    "https://matchora.pro/**",
  ])
    await p.route(pattern, (r) =>
      r.fulfill({ contentType: "text/html", body: "<video></video>" }),
    );
  if (native)
    await p.evaluate(
      () =>
        (window.weeClient = {
          platform: "tv",
          sportPlayer: true,
          sportsChannels: true,
          filtered: true,
          framePolicy: 2,
        }),
    );
  await p.click("nav [data-page=Sports]");
  await p.waitForSelector("#liveRefresh:enabled");
  return { a, b, c };
}
test("Live servers merge opposite home orders, align scores and exclude duplicate or dead channels", async (t) => {
  const p = await open(t);
  await sportsFixtures(p);
  assert.equal(await p.locator("#eventList article,#sports a").count(), 0);
  await p.getByRole("button", { name: "Live scores", exact: true }).click();
  assert.match(
    await p.innerText("#eventList"),
    /20 – 13[\s\S]*Beta vs Alpha[\s\S]*Score only/,
  );
  assert.equal(
    await p.locator("#sports a,#eventList button,iframe").count(),
    0,
  );
  await p.getByRole("button", { name: "Upcoming", exact: true }).click();
  assert.equal(await p.locator("#eventList article").count(), 1);
  await p.getByRole("button", { name: "Watch now", exact: true }).click();
  await p.evaluate(
    () =>
      (window.weeClient = {
        platform: "tv",
        sportPlayer: true,
        sportsChannels: true,
        framePolicy: 2,
        filtered: true,
      }),
  );
  await p.click("#sportPicks button:text('American Football')");
  assert.match(await p.innerText("#eventList"), /4 servers/);
  await p.click("#eventList button");
  assert.equal(await p.locator(".serverBar button").count(), 4);
  assert.equal(await p.locator(".livePlayer a").count(), 0);
});
test("Native live playback tries one server at a time, checks the sender and honours manual fallback settings", async (t) => {
  const p = await open(t);
  const { a, b, c } = await sportsFixtures(p, { native: true });
  await p.click("#eventList button");
  const frame = p.locator("#screen iframe");
  assert.equal(await frame.getAttribute("src"), a);
  await p.evaluate(() =>
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "https://streams.esportex.site",
        source: window,
        data: { type: "wee:state", failed: true },
      }),
    ),
  );
  assert.equal(await frame.getAttribute("src"), a);
  const report = () =>
    p
      .frameLocator("#screen iframe")
      .locator("video")
      .evaluate(() =>
        top.postMessage(
          { type: "wee:state", failed: true },
          "https://hob32.github.io",
        ),
      );
  await report();
  await p.waitForSelector("#screen iframe[src='" + b + "']");
  await report();
  await p.waitForSelector("#screen iframe[src='" + c + "2']");
  assert.equal(await frame.count(), 1);
  await p.evaluate(() => savePlayback({ fallback: false }));
  await report();
  await p.waitForSelector("#screen iframe", { state: "detached" });
  assert.match(await p.innerText("#streamNote"), /Server 3 failed/);
  await sources(p);
  await p.getByRole("button", { name: /Server 4/ }).click();
  assert.equal(await frame.getAttribute("src"), c + "1");
  await sources(p);
  await p.click(".nextLive");
  assert.equal(await frame.getAttribute("src"), a);
  await p.click("dialog .close");
  await p.waitForSelector("#screen", { state: "detached" });
});
test("Scheduled sports become playable at kickoff without losing the active search", async (t) => {
  const p = await open(t);
  await p.clock.install();
  await sportsFixtures(p, { native: true, offset: 2 });
  await p.fill("#sports input", "Alpha");
  assert.equal(await p.locator("#eventList [data-event]").count(), 0);
  await p.clock.fastForward(135000);
  await p.waitForSelector("#eventList [data-event]");
  assert.equal(await p.inputValue("#sports input"), "Alpha");
  assert.equal(await p.locator("#eventList [data-event]").count(), 1);
});
test("Direct sports feed failures try only distinct HTTPS backups and never open an external link", async (t) => {
  const p = await open(t);
  const requests = [];
  await p.route("https://media.example/**", (r) => {
    requests.push(r.request().url());
    return r.abort();
  });
  const base = "https://media.example/";
  await sportsFixtures(p, {
    direct: [
      {
        title: "My race",
        sport: "Formula 1",
        url: base + "a.mp4",
        backups: [base + "a.mp4", "http://insecure.test/v.mp4", base + "b.mp4"],
      },
    ],
  });
  await p.waitForFunction(
    () =>
      !document.querySelector(".streamCheck") &&
      !document.querySelector("#liveRefresh").disabled,
  );
  assert.equal(await p.locator("#eventList article, #sports a").count(), 0);
  assert.deepEqual(requests, [base + "a.mp4", base + "b.mp4"]);
  assert.equal(
    await p
      .locator(".livePlayer video,.livePlayer iframe,.livePlayer a")
      .count(),
    0,
  );
});

test("Shield reports real visible live-player errors, then the replacement frame reports live playback", async (t) => {
  const p = await open(t);
  const { b } = await sportsFixtures(p, { native: true });
  await p.click("#eventList button");
  const video = p.frameLocator("#screen iframe").locator("video");
  await video.evaluate((v) => {
    const msg = document.createElement("p");
    msg.textContent = "Channel unavailable";
    v.after(msg);
  });
  await p.waitForSelector("#screen iframe[src='" + b + "']");
  await video.evaluate((v) => {
    v.style.cssText = "width:250px;height:130px";
    Object.defineProperty(v, "duration", { value: Infinity });
    v.dispatchEvent(new Event("playing"));
  });
  await p.waitForFunction(
    () =>
      document.querySelector("#streamNote").textContent ===
      "Playing on Server 2",
  );
  assert.equal(await p.locator("#screen iframe").count(), 1);
  await p.click(".theatreToggle");
  await sources(p);
  await p.click(".nextLive");
  assert.equal(await p.locator("dialog.theatre #screen iframe").count(), 1);
});

test("Watch now requires advancing video, excludes unverified links and plays inline", async (t) => {
  const p = await open(t);
  let tabs = 0;
  p.on("popup", () => tabs++);
  await p.evaluate(() => {
    Object.defineProperty(HTMLVideoElement.prototype, "src", {
      set(url) {
        window.feedRequests ??= [];
        window.feedRequests.push(url);
        this.dataset.src = url;
        if (!this.closest(".streamCheck")) return;
        for (const [key, value] of Object.entries({
          readyState: 4,
          videoWidth: 640,
          videoHeight: 360,
          paused: false,
          currentTime: 0,
        }))
          Object.defineProperty(this, key, { value, writable: true });
        queueMicrotask(() => this.dispatchEvent(new Event("timeupdate")));
      },
    });
  });
  const urls = [
    "https://stream.example/still.mp4",
    "https://stream.example/sport.mp4",
  ];
  await sportsFixtures(p, {
    direct: [
      { sport: "Boxing", title: "Live ring", url: urls[0], backups: [urls[1]] },
    ],
  });
  await p.waitForSelector(".streamCheck video", { state: "attached" });
  assert.equal(await p.locator("#eventList button").count(), 0);
  const probe = p.locator(".streamCheck video");
  assert.equal(await probe.evaluate((v) => v.muted), true);
  await probe.evaluate((v) => v.dispatchEvent(new Event("error")));
  await p.waitForFunction(() =>
    document
      .querySelector(".streamCheck video")
      ?.dataset.src.endsWith("/sport.mp4"),
  );
  assert.equal(await p.locator("#eventList button").count(), 0);
  await probe.evaluate((v) => {
    v.currentTime = 1;
    v.dispatchEvent(new Event("timeupdate"));
  });
  await p.click("#eventList button");
  await sources(p);
  assert.equal(await p.locator(".serverBar button:visible").count(), 1);
  assert.equal(
    await p.locator("#screen video").getAttribute("data-src"),
    urls[1],
  );
  assert.equal(
    await p
      .locator("#sports a, .livePlayer a, .livePlayer iframe, .streamCheck")
      .count(),
    0,
  );
  assert.equal(tabs, 0);
  await p
    .locator("#screen video")
    .evaluate((v) => v.dispatchEvent(new Event("error")));
  await p.click("dialog .close");
  await p.waitForFunction(() => !document.querySelector("#eventList button"));
  assert.deepEqual(await p.evaluate(() => window.feedRequests), [
    ...urls,
    urls[1],
  ]);
});

test("Sports retries a native HLS decoder error once and uses the verified engine in the player", async t => {
  const p = await open(t);
  await p.evaluate(() => {
    window.nativeTries = 0;
    window.engineTries = [];
    HTMLVideoElement.prototype.canPlayType = () => "maybe";
    Object.defineProperty(HTMLVideoElement.prototype, "src", {
      set() {
        nativeTries++;
        queueMicrotask(() => {
          this.dispatchEvent(new Event("playing"));
          this.dispatchEvent(new Event("error"));
        });
      },
    });
  });
  await p.route("**/assets/hls-light.js", r => r.fulfill({
    contentType: "application/javascript",
    body: `window.Hls = class {
      static isSupported() { return true }
      static Events = {ERROR:"error"};
      on() {}
      destroy() {}
      loadSource(url) { window.engineTries.push(url) }
      attachMedia(v) {
        if(!v.closest(".streamCheck")) return;
        for(const [key,value] of Object.entries({readyState:4,videoWidth:640,videoHeight:360,paused:false,currentTime:0}))
          Object.defineProperty(v,key,{value,writable:true});
        v.dispatchEvent(new Event("timeupdate"));
        v.currentTime=1;
        v.dispatchEvent(new Event("timeupdate"));
      }
    }`,
  }));
  const url = "https://stream.example/f1.m3u8";
  await sportsFixtures(p, {direct:[{title:"Test race", sport:"Formula 1", channel:true, url}]});
  await p.click("#eventList [data-event]");
  await p.waitForFunction(() => engineTries.length === 2);
  await p.locator("#screen video").evaluate(v => v.dispatchEvent(new Event("error")));
  await p.waitForSelector("#screen video", {state:"detached"});
  assert.deepEqual(await p.evaluate(() => [nativeTries, engineTries]), [1, [url, url]]);
});

test("Sports keeps prefixed match IDs, late channel assignments and schedules missing from the live response",async t=>{
  const p=await open(t);
  const headers={"Access-Control-Allow-Origin":"*"};
  let revision=0;
  const event=(id,sport,league,home,live,channel)=>({
    id,home,away:"Visitors",league,sport,live,channel_count:channel?1:0,
    kickoff:Date.now()/1000+(live?-200:3600),
    embed_url:"https://matchora.pro/embed/match/"+id,
    channels:channel?[{id:channel,embed_url:"https://matchora.pro/embed/channel/"+channel,playing:true}]:[],
  });
  await p.route("**/sports-feeds.json",r=>r.fulfill({json:[]}));
  await p.route("https://api.esportex.site/**",r=>r.fulfill({headers,json:{}}));
  await p.route("https://matchora.st/api/v1/live",r=>r.fulfill({headers,json:{events:[]}}));
  await p.route("https://matchora.st/api/v1/schedule",r=>r.fulfill({headers,json:{events:[
    event("esc123","American Football","NFL","Lions",true,"sb-76c9e8dd6c3834a840e3"),
    event("ls234","Soccer","Cup","City",true,"4904"),
    event("345","Basketball","NBA","Bulls",true),
    event("456","Baseball","MLB","Mets "+(++revision),false),
    event("567","Motorsport","Formula 1","Grand Prix",false),
    event("ls345?host=bad","Soccer","Fake","Invalid",true,"76"),
  ]}}));
  await p.route("https://matchora.pro/**",r=>r.fulfill({contentType:"text/html",body:"<video></video>"}));
  await p.click("nav [data-page=Sports]");await p.waitForSelector("#liveRefresh:enabled");
  await p.click('.sportsFilters button:text("Live scores")');
  assert.equal(await p.locator("#eventList article").count(),3);
  assert.equal(await p.locator("#eventList button").count(),0);
  await p.click('#sportPicks button:text-is("NFL")');
  assert.equal(await p.locator("#eventList article").count(),1);
  assert.match(await p.innerText("#eventList"),/Lions/);
  await p.click('.sportsFilters button:text("Upcoming")');
  await p.click('#sportPicks button:text-is("Baseball")');
  assert.match(await p.innerText("#eventList"),/Mets 1/);
  await p.click("#liveRefresh");await p.waitForSelector("#eventList article:has-text('Mets 2')");
  await p.click('#sportPicks button:text-is("Formula 1")');
  await p.fill("#sports input","F1");
  assert.match(await p.innerText("#eventList"),/Grand Prix/);
  await p.fill("#sports input","");
  await p.evaluate(()=>window.weeClient={platform:"tv",sportPlayer:true,sportsChannels:true,filtered:true,framePolicy:2});
  await p.click('#sportPicks button:text-is("NFL")');
  await p.click('.sportsFilters button:text("Watch now")');
  await p.click("#eventList button");
  assert.equal(await p.getAttribute("#screen iframe","src"),"https://matchora.pro/embed/channel/sb-76c9e8dd6c3834a840e3");
});

test("Sports channel directory separates app feeds and validates every provider address",async t=>{
  const p=await open(t);await p.setViewportSize({width:360,height:800});
  const host="https://matchora.st/embed/channel/";
  await p.route("https://matchora.st/api/v1/channels",r=>r.fulfill({
    headers:{"Access-Control-Allow-Origin":"*"},json:{channels:[
      {name:"NFL Channel",feeds:[{embed_url:host+"111"},{embed_url:host+"111"},{embed_url:host+"112",dead:true},{embed_url:host+"113?x=1"}]},
      {name:"MLB Network",feeds:[{embed_url:"https://matchora.st.example/embed/channel/3"}]},
      {name:"NBA TV",feeds:[{embed_url:host+"222"}]},
      {name:"Philadelphia 76ERS (NBA)",feeds:[{embed_url:host+"223"}]},
      {name:"EPL Arsenal",feeds:[{embed_url:host+"224"}]},
      {name:"Unrelated TV",feeds:[{embed_url:host+"4"}]},
    ]}}));
  await p.route("**/sports-feeds.json",r=>r.fulfill({json:[]}));
  await p.route("https://api.esportex.site/**",r=>r.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{}}));
  for(const key of ["schedule","live"])await p.route("https://matchora.st/api/v1/"+key,r=>r.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{events:[]}}));
  await p.route(host+"*",r=>r.fulfill({contentType:"text/html",body:"<video></video>"}));
  await p.click("nav [data-page=Sports]");await p.waitForSelector("#liveRefresh:enabled");
  await p.getByRole("button",{name:"Channels",exact:true}).click();
  await p.waitForSelector("#eventList .appOnly");
  assert.equal(await p.locator("#eventList article").count(),4);
  await p.fill("#sports input","Premier League");
  assert.equal(await p.locator("#eventList article").count(),1);
  assert.match(await p.innerText("#eventList"),/EPL Arsenal/);
  await p.fill("#sports input","");
  assert.equal(await p.locator("#eventList button,#sports iframe").count(),0);
  assert(await p.locator("#sports").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await p.evaluate(()=>window.weeClient={platform:"tv",sportPlayer:true,sportsChannels:true,filtered:true,framePolicy:2});
  await p.click('#sportPicks button:text-is("NFL")');
  await p.click("#eventList button");
  assert.equal(await p.getAttribute("#screen iframe","src"),host+"111");
  assert.equal(await p.locator(".serverBar button").count(),1);
  await p.frameLocator("#screen iframe").locator("video").evaluate(() =>
    top.postMessage({type:"wee:state",failed:true},"https://hob32.github.io"));
  await p.waitForSelector("#screen iframe",{state:"detached"});
  await p.click("dialog .close");
  await p.waitForSelector("#eventList article",{state:"detached"});
  assert.equal(await p.locator("#eventList .appOnly").count(),0);
  await p.click("#liveRefresh");
  await p.waitForSelector("#eventList article button");
});
test("Sports verifies more than three feeds in sequence without simultaneous probes",async t=>{
  const p=await open(t);
  await p.evaluate(()=>{
    window.probeCount=0;
    Object.defineProperty(HTMLVideoElement.prototype,"src",{set(url){
      if(!this.closest(".streamCheck"))return;
      window.probeCount=Math.max(window.probeCount,document.querySelectorAll(".streamCheck").length);
      for(const [key,value] of Object.entries({readyState:4,videoWidth:640,videoHeight:360,paused:false,currentTime:0}))
        Object.defineProperty(this,key,{value,writable:true});
      queueMicrotask(()=>{
        this.dispatchEvent(new Event("timeupdate"));
        this.currentTime=1;this.dispatchEvent(new Event("timeupdate"));
      });
    }});
  });
  const direct=Array.from({length:6},(_,i)=>({title:"Court "+i,sport:"Basketball",channel:true,url:"https://stream.example/"+i+".mp4"}));
  await sportsFixtures(p,{direct});
  await p.waitForFunction(()=>document.querySelectorAll("#eventList [data-event]").length===6);
  assert.equal(await p.evaluate(()=>window.probeCount),1);
  await p.click('#sportPicks button:text-is("Basketball")');
  assert.equal(await p.locator("#eventList [data-event]").count(),6);
});

test("Changing sport tabs or leaving Sports cancels the muted probe", async (t) => {
  const p = await open(t);
  await p.evaluate(() =>
    Object.defineProperty(HTMLVideoElement.prototype, "src", { set() {} }),
  );
  await sportsFixtures(p, {
    direct: [
      {
        sport: "Soccer",
        title: "Fixture",
        url: "https://stream.example/test.mp4",
      },
    ],
  });
  await p.waitForSelector(".streamCheck video", { state: "attached" });
  await p.getByRole("button", { name: "Live scores", exact: true }).click();
  assert.equal(await p.locator(".streamCheck").count(), 0);
  await p.getByRole("button", { name: "Watch now", exact: true }).click();
  await p.waitForSelector(".streamCheck video", { state: "attached" });
  await p.click("nav [data-page=Movies]");
  assert.equal(await p.locator(".streamCheck").count(), 0);
});
