const { chromium } = require("playwright-core");
const { FiltersEngine, Request } = require("@ghostery/adblocker");
const fs = require("node:fs/promises");
const path = require("node:path");
const https = require("node:https");
const cache = path.join(__dirname, "node_modules", ".weemovies-easylist.txt");
let engine,
  loaded = 0,
  loading;
function download() {
  return new Promise((resolve, reject) => {
    const req = https.get(
      "https://easylist.to/easylist/easylist.txt",
      { signal: AbortSignal.timeout(8000) },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(Error("List unavailable"));
          return;
        }
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          data += chunk;
          if (data.length > 12000000) res.destroy(Error("Oversize list"));
        });
        res.on("error", reject);
        res.on("end", () =>
          data.startsWith("[Adblock") && data.length > 100000
            ? resolve(data)
            : reject(Error("Invalid list")),
        );
      },
    );
    req.on("error", reject);
  });
}
async function filters() {
  if (engine && Date.now() - loaded < 86400000) return engine;
  if (!loading)
    loading = (async () => {
      let list = "";
      try {
        list = await fs.readFile(cache, "utf8");
        if (Date.now() - (await fs.stat(cache)).mtimeMs > 86400000)
          throw Error("Refresh");
      } catch {
        try {
          list = await download();
          await fs.writeFile(cache, list);
        } catch {
          if (!list) throw Error("No filter list");
        }
      }
      // Parse declarative network rules only. No remote code or scriptlets.
      engine = FiltersEngine.parse(list, { loadCosmeticFilters: false });
      loaded = Date.now();
      return engine;
    })().finally(() => {
      loading = null;
    });
  return loading;
}
// Runs before scripts in each third-party document, including nested frames.
function guard() {
  if (window === window.top) return;
  document.addEventListener(
    "playing",
    (event) => {
      if (
        event.target instanceof HTMLVideoElement &&
        event.target.duration > 60
      )
        window.weePlayed?.();
    },
    true,
  );
  // The player is isolated. Do not give its scripts access to normal browser tabs.
  const ads = [
    "[data-ad-slot]",
    "[data-ad-client]",
    "ins.adsbygoogle",
    '[id^="google_ads_"]',
    '[id^="div-gpt-ad"]',
    ".ad-banner",
    ".ad-overlay",
    ".popup-ad",
    ".popunder",
    ".ad-container",
    'iframe[src*="doubleclick.net"]',
  ].join(",");
  const pitch =
    /ad\s*blocker\s*pro|(?:please\s+)?install.{0,80}(?:unlock|continue watching|play (?:this |the )?video)/i;
  const observeRoot = (root) =>
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["id", "data-ad-slot", "data-ad-client"],
    });
  function removePitch(node) {
    let el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || !pitch.test((el.textContent || "").trim().slice(0, 700))) return;
    let layer;
    while (el && el !== document.body && el !== document.documentElement) {
      if (
        el.matches("video,audio") ||
        el.querySelector('video,audio,[role="region"],iframe')
      )
        break;
      if (
        el.matches("[role=dialog],dialog,[role=alertdialog]") ||
        ["fixed", "absolute"].includes(getComputedStyle(el).position)
      )
        layer = el;
      el = el.parentElement || el.getRootNode().host;
    }
    if (layer) layer.remove();
  }
  function inspect(node) {
    if (node.nodeType === 3) {
      removePitch(node);
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.matches(ads)) {
      node.remove();
      return;
    }
    for (const ad of node.querySelectorAll(ads)) ad.remove();
    if (node.shadowRoot) observeRoot(node.shadowRoot);
    if (pitch.test(node.textContent || "")) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const matches = [];
      while (walker.nextNode())
        if (pitch.test(walker.currentNode.data))
          matches.push(walker.currentNode);
      for (const match of matches) removePitch(match);
      removePitch(node);
    }
  }
  const observer = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type !== "childList") inspect(c.target);
      else for (const node of c.addedNodes) inspect(node);
    }
  });
  observeRoot(document);
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attach.call(this, init);
    observeRoot(root);
    return root;
  };
  function prevent(event) {
    const link = event
      .composedPath()
      .find(
        (el) =>
          el instanceof HTMLAnchorElement || el instanceof HTMLAreaElement,
      );
    if (
      event.type === "submit" ||
      (link &&
        ((link.target && link.target !== "_self") ||
          link.hasAttribute("download") ||
          link.origin !== location.origin))
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  for (const name of ["click", "auxclick", "submit"])
    window.addEventListener(name, prevent, true);
}

async function protect(context, page, origin, rules) {
  await context.addInitScript(guard);
  context.on("page", (popup) => {
    if (popup !== page) popup.close().catch(() => {});
  });
  page.on("dialog", (dialog) => dialog.dismiss().catch(() => {}));
  page.on("download", (download) => download.cancel().catch(() => {}));
  let blocked = 0;
  await context.route("**/*", async (route) => {
    const request = route.request();
    const reject = () => {
      blocked++;
      return route.abort("blockedbyclient").catch(() => {});
    };
    try {
      const url = new URL(request.url());
      const frame = request.frame();
      const top = frame === page.mainFrame();
      if (frame.page() !== page) return reject();
      if (top && request.isNavigationRequest() && url.href !== origin + "/")
        return reject();
      if (url.origin === origin) {
        if (
          !top ||
          request.method() !== "GET" ||
          (url.pathname.startsWith("/api/") &&
            !url.pathname.startsWith("/api/show/"))
        )
          return reject();
        return route.fallback();
      }
      if (url.protocol !== "https:") return reject();
      if (
        request.isNavigationRequest() &&
        frame.parentFrame() === page.mainFrame() &&
        url.hostname !== "vidzee.site"
      )
        return reject();
      const kind = request.resourceType();
      const type =
        kind === "document"
          ? "sub_frame"
          : kind === "fetch" || kind === "xhr"
            ? "xmlhttprequest"
            : kind;
      const sourceUrl = request.isNavigationRequest()
        ? frame.parentFrame()?.url()
        : frame.url();
      if (
        rules.match(
          Request.fromRawDetails({
            url: url.href,
            sourceUrl: sourceUrl || origin,
            type,
          }),
        ).match
      )
        return reject();
      return route.fallback();
    } catch {
      return reject();
    }
  });
  return () => blocked;
}
let current,
  busy = false;
async function launch(origin, title, headless = false) {
  if (busy) throw Error("Player is starting");
  busy = true;
  try {
    const rules = await filters();
    if (current?.browser.isConnected() && current.title.id === title.id) {
      await current.page.bringToFront();
      return current;
    }
    if (current) await current.browser.close();
    const options = {
      headless,
      chromiumSandbox: true,
      ignoreDefaultArgs: ["--disable-popup-blocking"],
    };
    const browser = await chromium
      .launch({ ...options, channel: "chrome" })
      .catch(() => chromium.launch({ ...options, channel: "msedge" }));
    try {
      const context = await browser.newContext({
        serviceWorkers: "block",
        acceptDownloads: false,
        viewport: null,
        permissions: [],
      });
      const page = await context.newPage();
      const count = await protect(context, page, origin, rules);
      const instance = { browser, page, title, count, last: title.last };
      browser.on("disconnected", () => {
        if (current === instance) current = null;
      });
      page.on("close", () => {
        if (current === instance) current = null;
        browser.close().catch(() => {});
      });
      await page.exposeBinding("weePlayed", ({ frame }) => {
        if (
          ["https://vidzee.site", "https://vidnest.pro"].includes(
            new URL(frame.url()).origin,
          )
        )
          instance.played = true;
      });
      await page.exposeBinding("weeEpisode", ({ frame }, value) => {
        if (
          frame === page.mainFrame() &&
          typeof value === "string" &&
          /^\d{1,5}:\d{1,5}$/.test(value)
        )
          instance.last = value;
      });
      await page.addInitScript((data) => {
        if (window === top) window.weeProtected = data;
      }, title);
      await page.exposeBinding("weeClose", ({ frame }) => {
        if (frame === page.mainFrame())
          setImmediate(() => browser.close().catch(() => {}));
      });
      await page.goto(origin + "/", {
        waitUntil: "domcontentloaded",
        timeout: 12000,
      });
      await page.locator(".embed").waitFor({ timeout: 6000 });
      current = instance;
      return instance;
    } catch (error) {
      await browser.close();
      throw error;
    }
  } finally {
    busy = false;
  }
}

async function handle(req, res, port, headless = false) {
  const host = req.headers.host,
    origin = "http://" + host;
  const reply = (code, data) => {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  };
  if (
    req.method !== "POST" ||
    !["127.0.0.1:" + port, "localhost:" + port].includes(host) ||
    req.headers.origin !== origin ||
    req.headers["content-type"] !== "application/json" ||
    req.headers["sec-fetch-site"] !== "same-origin"
  )
    return reply(403, {});
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2048) return reply(413, {});
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return reply(400, {});
  }
  if (
    !data ||
    typeof data.id !== "string" ||
    !/^t?\d{1,10}$/.test(data.id) ||
    typeof data.session !== "string" ||
    !/^[-a-f0-9]{36}$/.test(data.session)
  )
    return reply(400, {});
  if (data.action === "open") {
    if (busy) return reply(409, {});
    if (typeof data.title !== "string" || data.title.length > 250)
      return reply(400, {});
    if (current && current.title.session !== data.session)
      return reply(409, {});
    await launch(
      origin,
      {
        session: data.session,
        id: data.id,
        title: data.title,
        last: /^\d{1,5}:\d{1,5}$/.test(data.last) ? data.last : "1:1",
      },
      headless,
    );
  }
  if (
    !current ||
    current.title.session !== data.session ||
    current.title.id !== data.id
  )
    return reply(200, { open: false });
  const state = {
    open: true,
    blocked: current.count(),
    played: !!current.played,
    last: current.last,
  };
  if (data.action === "close") {
    await current.browser.close();
    state.open = false;
  }
  return reply(200, state);
}
module.exports = { handle, filters, protect, launch };
