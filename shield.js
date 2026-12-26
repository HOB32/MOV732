const { chromium } = require("playwright-core");
const { FiltersEngine, Request } = require("@ghostery/adblocker");
const fs = require("node:fs/promises");
const path = require("node:path");
const https = require("node:https");
const cache = path.join(__dirname, "node_modules", ".weemovies-easylist.txt");
const network = require("./blocker/rules.json");
const blockedHosts = new Set(network[0].condition.requestDomains);
const scriptHosts = new Set(network[1].condition.excludedRequestDomains);
const nestedHosts = new Set(network[2].condition.excludedRequestDomains);
function listed(host, entries) {
  while (host) {
    if (entries.has(host)) return true;
    const dot = host.indexOf(".");
    if (dot < 0) return false;
    host = host.slice(dot + 1);
  }
  return false;
}
const playerOrigins = new Set([
  "https://player.vidzee.wtf",
  "https://multiembed.mov",
  "https://streamingnow.mov",
  "https://videasy.xyz",
  "https://playapi.cyou",
  "https://cinesrc.st",
  "https://embedwave.cc",
  "https://embed.vidsrc.pk",
]);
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
async function protect(context, page, origin, rules) {
  await context.addInitScript({
    path: path.join(__dirname, "blocker", "guard.js"),
  });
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
      if (url.protocol !== "https:" || listed(url.hostname, blockedHosts))
        return reject();
      if (
        request.isNavigationRequest() &&
        (frame.parentFrame() === page.mainFrame()
          ? !playerOrigins.has(url.origin)
          : !listed(url.hostname, nestedHosts))
      )
        return reject();
      const kind = request.resourceType();
      if (!top && kind === "script" && !listed(url.hostname, scriptHosts))
        return reject();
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
      await page.exposeBinding("weePlayed", ({ frame }, playing) => {
        const origin = new URL(frame.url()).origin;
        if (
          origin === "https://vidnest.pro" ||
          origin === "https://vaplayer.ru" ||
          origin === "https://web.nxsha.app" ||
          playerOrigins.has(origin)
        )
          instance.played = playing === true;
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
