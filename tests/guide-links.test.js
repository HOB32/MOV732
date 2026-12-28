const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require("playwright-core");

const root = "https://hob32.github.io/MOV732/";
async function visit(t, id, { init, auth } = {}) {
  const launch = (channel) =>
    chromium.launch({ channel, chromiumSandbox: true });
  const browser =
    process.env.WM_WEBKIT === "1"
      ? await webkit.launch()
      : await launch("chrome").catch(() => launch("msedge"));
  t.after(() => browser.close());
  const page = await browser.newPage({
    serviceWorkers: "block",
    locale: "en-GB",
  });
  page.setDefaultTimeout(6000);
  const requests = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("popup", () => errors.push("Unexpected popup"));
  t.after(() => assert.deepEqual(errors, []));
  if (init) await page.addInitScript(init);
  await page.route("**/*", (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (
      req.resourceType() === "media" ||
      (req.isNavigationRequest() && req.frame() !== page.mainFrame())
    )
      errors.push("Unexpected playback");
    if (auth && url.href === root + "assets/supabase.js")
      return route.fulfill({
        contentType: "application/javascript",
        body: auth,
      });
    if (url.href.startsWith(root))
      return route.fulfill({
        path: path.resolve(
          __dirname,
          "..",
          url.pathname.slice(8) || "index.html",
        ),
      });
    const headers = { "Access-Control-Allow-Origin": new URL(root).origin };
    const region = url.searchParams.get("region");
    if (url.pathname.includes("/catalog/weekly"))
      return route.fulfill({
        headers,
        json: {
          items: [],
          cinema: [],
          tv: [],
          region,
          lang: url.searchParams.get("lang"),
        },
      });
    if (url.pathname.includes("/catalog/providers/")) {
      requests.push(url.pathname.split("/providers/")[1] + "?" + region);
      if (region === "FR") return route.abort();
      return route.fulfill({
        headers,
        json: region === "GB" ? [["Stream", "Example"]] : [],
      });
    }
    return route.abort();
  });
  await page.goto(root + "#title/" + id);
  await page.waitForSelector("dialog[open] h2");
  return { page, requests };
}

test("Guide movie and TV links resolve real titles and open details without playing", async (t) => {
  const { page, requests } = await visit(t, "27205");
  assert.equal(await page.innerText(".titleBody h2"), "Inception");
  assert.equal(page.url(), root);
  await page.click(".close");
  await page.evaluate(() => (location.hash = "#title/t1396"));
  await page.waitForSelector('dialog .titleBody [data-choose="t1396"]');
  assert.equal(await page.innerText(".titleBody h2"), "Breaking Bad");
  assert.deepEqual(requests, ["movie/27205?GB", "tv/1396?GB"]);
  assert.equal(await page.locator("dialog iframe, dialog video").count(), 0);
});

test("A late availability response cannot reopen a dismissed guide", async (t) => {
  const { page } = await visit(t, "10378");
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/catalog/providers/movie/27205?*", async (route) => {
    await pending;
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": new URL(root).origin },
      json: [["Stream", "Example"]],
    });
  });
  await page.evaluate(() => {
    history.replaceState(null, "", "#title/27205");
    window.checkingGuide = sharedLink();
  });
  await page.click("dialog .close");
  release();
  await page.evaluate(() => window.checkingGuide);
  assert.equal(await page.locator("dialog[open]").count(), 0);
});

test("Malformed and invented guide IDs cannot open saved metadata or trigger a provider request", async (t) => {
  const { page, requests } = await visit(t, "t1396/1/2", {
    init: () => {
      localStorage.vantaList = JSON.stringify([
        { id: "991234567", title: "Invented", genres: ["Family"] },
      ]);
    },
  });
  assert.equal(await page.innerText("dialog h2"), "Title unavailable");
  await page.click(".close");
  await page.evaluate(() => (location.hash = "#title/991234567"));
  await page.click('dialog [data-page="Search"]');
  await page.waitForSelector(".query input");
  assert.deepEqual(requests, []);
});

test("Guide links observe market and language filters and handle an offline catalogue", async (t) => {
  const { page, requests } = await visit(t, "27205", {
    init: () => {
      localStorage.vantaRegion = "CA";
    },
  });
  assert.match(await page.innerText("dialog p"), /Canada/);
  await page.click("dialog [data-market]");
  await page.selectOption("#region", "FR");
  await page.click(".close");
  await page.evaluate(() => (location.hash = "#title/27205"));
  await page.waitForSelector("dialog[open] h2");
  assert.match(await page.innerText("dialog p"), /couldn’t check availability/);
  await page.click("dialog [data-market]");
  await page.selectOption("#catalogLanguage", "fr");
  await page.click(".close");
  await page.evaluate(() => (location.hash = "#title/27205"));
  await page.waitForSelector("dialog[open] h2");
  assert.match(await page.innerText("dialog p"), /language/);
  assert.deepEqual(requests, ["movie/27205?CA", "movie/27205?FR"]);
});

test("Guide links wait for a child profile to load and keep the built-in family films available", async (t) => {
  const { page, requests } = await visit(t, "t1396", {
    init: () =>
      localStorage.setItem(
        "vanta:user:test:active",
        "11111111-1111-1111-1111-111111111111",
      ),
    auth: `window.supabase={ createClient:()=>({
      auth:{ onAuthStateChange(cb){ setTimeout(()=>cb("INITIAL_SESSION",{user:{id:"test"}}),30) } },
      from:()=>({ select:()=>({ eq: async()=> {
        await new Promise(r=>setTimeout(r,50));
        return {data:[{item_key:"profiles",value:{data:[
          {id:"11111111-1111-1111-1111-111111111111",name:"Junior",avatar:1,kids:true}
        ]}}]};
      } }) })
    }) };`,
  });
  assert.equal(await page.innerText("dialog h2"), "Title unavailable");
  assert.equal(await page.evaluate(() => viewer.kids), true);
  await page.click(".close");
  await page.evaluate(() => (location.hash = "#title/10378"));
  assert.equal(await page.innerText(".titleBody h2"), "Big Buck Bunny");
  assert.deepEqual(requests, []);
});
