const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { FiltersEngine } = require("@ghostery/adblocker");
const { protect, handle } = require("../shield");

test("reject off-site calls before opening any window", async () => {
  let code;
  await handle(
    {
      method: "POST",
      headers: { origin: "https://unrelated.example", host: "localhost:3030" },
    },
    {
      writeHead(status) {
        code = status;
      },
      end() {},
    },
    3030,
    true,
  );
  assert.equal(code, 403);
});

test("player guard removes repeated installation pitches and keeps playback errors", async () => {
  const options = { headless: true, chromiumSandbox: true };
  const browser = await chromium
    .launch({ ...options, channel: "chrome" })
    .catch(() => chromium.launch({ ...options, channel: "msedge" }));
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const origin = "http://127.0.0.1:3030";
    // Serve an offline test page containing a nested, sandboxed player.
    await context.route("**/*", (route) => {
      const host = new URL(route.request().url()).hostname;
      const body =
        host === "127.0.0.1"
          ? '<iframe sandbox="allow-scripts allow-same-origin" src="https://player.vidzee.wtf/test"></iframe>'
          : host === "player.vidzee.wtf"
            ? '<iframe src="https://vaplayer.ru/test"></iframe>'
            : '<video controls></video><div role="alert">Cannot play this file</div><script src="https://ad.example/pitch.js"></script>';
      return route.fulfill({ contentType: "text/html", body });
    });
    const count = await protect(
      context,
      page,
      origin,
      FiltersEngine.parse("||ad.example^"),
    );
    await page.goto(origin);
    const child = page
      .frames()
      .find((f) => f.url().startsWith("https://vaplayer.ru"));
    assert.ok(child);
    assert.equal(count(), 1);
    for (let attempt = 0; attempt < 3; attempt++) {
      await child.evaluate((attempt) => {
        document.querySelector("video").style.filter = "blur(4px)";
        const layer = document.createElement("div");
        layer.style.cssText = "position:fixed;inset:0";
        document.body.appendChild(layer);
        const container =
          attempt === 1 ? layer.attachShadow({ mode: "open" }) : layer;
        container.innerHTML =
          '<section role="dialog">Please install <b>Ad Blocker Unlimited</b> to unlock the content.<button>OK</button></section>';
      }, attempt);
      assert.equal(await child.locator("[role=dialog]").count(), 0);
      assert.equal(await child.locator("video").count(), 1);
      assert.equal(
        await child
          .locator("video")
          .evaluate((v) => getComputedStyle(v).filter),
        "none",
      );
      assert.equal(
        await child.locator("[role=alert]").innerText(),
        "Cannot play this file",
      );
    }

    await child.evaluate(async () => {
      const overlay = document.createElement("aside");
      overlay.style.position = "absolute";
      document.body.append(overlay);
      for (const value of [
        "Please install ",
        "Ad Blo",
        "cker Unlimited",
        " to unlock the content.",
      ]) {
        const span = document.createElement("span");
        span.textContent = value;
        overlay.append(span);
        await Promise.resolve();
      }
      const ad = document.createElement("aside");
      document.body.append(ad);
      ad.className = "ad-interstitial";
      document.body.insertAdjacentHTML(
        "beforeend",
        '<aside role="alertdialog">Allow notifications to watch now</aside><div id="subtitles" role="dialog">English subtitles</div>',
      );
      const player = document.createElement("div");
      player.append(document.querySelector("video"));
      document.body.append(player);
      player.className = "ad-overlay";
    });
    assert.equal(await child.locator("aside").count(), 0);
    await child.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<aside role="dialog">Download a VPN now</aside><aside data-popunder></aside><aside role="alertdialog">Click Allow to continue</aside>',
      );
    });
    await child
      .locator("aside")
      .first()
      .waitFor({ state: "detached", timeout: 1800 });
    const denied = count();
    await child.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<script src="https://sub.cdn4ads.com/a.js"></script><iframe src="https://adv.example/offer"></iframe><img src="https://sub.cdn4ads.com/a.gif">',
      );
    });
    await page.waitForLoadState("load");
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.ok(count() >= denied + 2);
    const before = count();
    await child.evaluate(() => {
      const lure = document.createElement("a");
      lure.style.cssText = "position:fixed; inset:0; opacity:0.01";
      lure.id = "lure";
      document.body.append(lure);
      lure.href = "https://advertising.example/deal";
      const delayed = document.createElement("aside");
      delayed.textContent = "Update your security plugin to unlock this video";
      document.body.append(delayed);
      delayed.setAttribute("role", "alertdialog");
      const ad = document.createElement("div");
      document.body.append(ad);
      ad.setAttribute("data-ad-placement", "click");
      const script = document.createElement("script");
      script.referrerPolicy = "no-referrer";
      script.src = "https://unlisted.example/tracker.js";
      document.body.append(script);
      document.body.insertAdjacentHTML(
        "beforeend",
        '<a href="#subtitles" id="menu">Choose subtitles</a>',
      );
    });
    await page.waitForTimeout(150);
    assert.equal(count(), before + 1);
    assert.equal(
      await child.locator("#lure,aside,[data-ad-placement]").count(),
      0,
    );
    assert.equal(await child.locator("#menu").innerText(), "Choose subtitles");
    await child.evaluate(async () => {
      const lure = document.createElement("a");
      lure.style.cssText = "position:absolute; inset:0";
      lure.setAttribute("aria-label", "Play");
      lure.innerHTML = "<span>▶</span>";
      lure.id = "labelledLure";
      document.body.append(lure);
      await Promise.resolve();
      lure.href = "https://advertising.example/claim";
      const pitch = document.createElement("div");
      pitch.setAttribute("role", "dialog");
      document.body.append(pitch);
      pitch.setAttribute("aria-label", "Install a VＰN to continue watching");
      const host = document.createElement("div");
      document.body.append(host);
      host.attachShadow({ mode: "open" }).innerHTML =
        '<div id="redirect" style="position:fixed;inset:0" data-redirect="https://advertising.example/push">Unlock</div>';
      document.body.insertAdjacentHTML(
        "beforeend",
        '<a id="help" href="https://help.example/" style="position:fixed;top:0;left:0">Help</a>' +
          '<button id="pause" style="position:absolute;inset:0">Pause</button>',
      );
    });
    assert.deepEqual(
      await child
        .locator("#labelledLure,#redirect,[role=dialog]")
        .evaluateAll((nodes) => nodes.map((el) => el.id)),
      ["subtitles"],
    );
    assert.equal(await child.locator("#pause,#help,#menu").count(), 3);
    assert.equal(await child.locator("video[controls]").count(), 1);
    assert.equal(
      await child.locator("#subtitles").textContent(),
      "English subtitles",
    );
  } finally {
    await browser.close();
  }
});
