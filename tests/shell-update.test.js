const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

test("A controlled reload refreshes the player atomically and keeps its last complete version offline", async (t) => {
  const script = fs.readFileSync(path.join(__dirname, "../sw.js"));
  let version = 1,
    fail = false,
    stalled = false,
    offline = false;
  const gets = [];
  const server = http.createServer((req, res) => {
    gets.push(req.url);
    if (offline) return res.destroy();
    const file = req.url.slice("/MOV732/".length).split("?")[0];
    if (stalled && file === "app.js") return;
    if (fail && file === "assets/player-overlay.js") {
      res.writeHead(503);
      return res.end();
    }
    res.setHeader("Cache-Control", "max-age=3600");
    if (file === "sw.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(script);
    }
    if (file === "" || file === "index.html") {
      res.setHeader("Content-Type", "text/html");
      return res.end(`<link rel="stylesheet" href="style.css">
        <script src="assets/player-overlay.js"></script><script src="app.js"></script>
        <body data-version="${version}"></body>`);
    }
    if (file === "style.css") {
      res.setHeader("Content-Type", "text/css");
      return res.end(`body { --version: ${version} }`);
    }
    if (file === "assets/tv-player.html") {
      res.setHeader("Content-Type", "text/html");
      return res.end(`<body>Player ${version}</body>`);
    }
    if (file.endsWith(".js")) {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(`window["${file}"]=${version}`);
    }
    res.end("fixture");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/MOV732/";
  const launch = (channel) =>
    chromium.launch({ channel, chromiumSandbox: true });
  const browser = await launch("chrome").catch(() => launch("msedge"));
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.goto(base);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  async function check(expected) {
    const versions = await page.evaluate(() => [
      +document.body.dataset.version,
      +getComputedStyle(document.body).getPropertyValue("--version"),
      window["assets/player-overlay.js"],
      window["app.js"],
    ]);
    assert.deepEqual(versions, Array(4).fill(expected));
  }
  version = 2;
  await page.reload();
  await check(2);
  version = 3;
  fail = true;
  await page.goto(base + "index.html?from=update");
  await check(2);
  fail = false;
  await page.goto(base);
  await check(3);
  const before = gets.filter((x) => x.endsWith("index.html")).length;
  await page.evaluate(() => {
    const frame = document.createElement("iframe");
    frame.src = "./assets/tv-player.html?title=123";
    document.body.append(frame);
  });
  const player = page.frameLocator("iframe").locator("body");
  assert.equal(await player.innerText(), "Player 3");
  assert.equal(gets.filter((x) => x.endsWith("index.html")).length, before);
  version = 4;
  stalled = true;
  await page.reload({ timeout: 6500 });
  await check(3);
  offline = true;
  await page.reload();
  await check(3);
});
