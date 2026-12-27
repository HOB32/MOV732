const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");

const playerPage = `
  <link rel="preload" href="https://ads.invalid/loader.js" as="script">
  <script src="https://ads.invalid/loader.js"></script>
  <script src="/js/main.js" type="module"></script>
  <iframe src="https://ads.invalid/pop"></iframe>
  <div class="ad-overlay">Ad</div>
  <div role="dialog">Please install Ad Blocker Unlimited to unlock the content</div>
  <video></video>
  <button id="play">Play</button>`;
const moduleCode = `
  const video = document.querySelector("video");
  localStorage.setItem("frameOnly", "yes");
  const script = document.createElement("script");
  script.src = "https://ads.invalid/new.js";
  document.head.append(script);
  document.querySelector("#play").onclick = () => {
    document.body.insertAdjacentHTML("beforeend", '<div role="alertdialog">Download a VPN to continue watching</div>');
    document.body.insertAdjacentHTML("beforeend", '<div role="alert">Network error</div>');
    window.open("https://ads.invalid/");
    video.dispatchEvent(new Event("canplay"));
  };
  document.body.dataset.ready = "yes";`;

async function launch(t, ua, base = "https://hob32.github.io/MOV732/") {
  const boot = (channel) => chromium.launch({ channel, chromiumSandbox: true });
  const browser = await boot("chrome").catch(() => boot("msedge"));
  t.after(() => browser.close());
  const p = await browser.newPage({
    serviceWorkers: "block",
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
    if (u.hostname === "ads.invalid") ads.push(u.href);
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
        body: u.pathname === "/js/main.js" ? moduleCode : "",
      });
    }
    return r.abort();
  });
  await p.goto(base);
  return { p, docs, embeds };
}

test("TV browser isolates Server 1 and strips ads and delayed fake prompts without hiding actual errors", async (t) => {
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
  await player.locator("#play").press("Enter");
  await player.locator("[role=alert]").waitFor();
  assert.equal(
    await player
      .locator("iframe,.ad-overlay,[role=dialog],[role=alertdialog]")
      .count(),
    0,
  );
  assert.equal(await player.locator("video").count(), 1);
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

test("TV Shield preserves episode choices and a per-device opt-in from a desktop browser", async (t) => {
  const { p, embeds } = await launch(t, "Mozilla/5.0 Chrome/133");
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

test("The TV frame never loads third-party content as a normal, unsandboxed page", async (t) => {
  const { p, embeds } = await launch(t, "Android TV");
  await p.goto(
    new URL("assets/tv-player.html?type=movie&id=27205", p.url()).href,
  );
  assert.equal(embeds.length, 0);
});
