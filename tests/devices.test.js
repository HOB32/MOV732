const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");
const base = "https://hob32.github.io/MOV732/";

async function open(t, tv) {
  const launch = channel => chromium.launch({ channel, chromiumSandbox: true });
  const browser = await launch("chrome").catch(() => launch("msedge"));
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: tv ? { width: 1280, height: 720 } : { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  page.setDefaultTimeout(6000);
  await page.addInitScript(isTV => {
    if (self !== top) return;
    window.weeClient = {platform:isTV ? "tv" : "android", filtered:true, framePolicy:2,
      playApi:true, backupPlayers:true, sportPlayer:true, sportsChannels:true};
    window.messages = [];
    window.WeeMini = {postMessage: message => messages.push(message)};
  }, tv);
  if (!tv) {
    const script = fs.readFileSync(path.resolve(__dirname, "../android/pip.js"), "utf8");
    const hosts = require("../blocker/rules.json")[1].condition.initiatorDomains;
    await page.addInitScript({content:"(" + script + ")(" + JSON.stringify(hosts) + ");"});
    await page.addInitScript({path:path.resolve(__dirname, "../blocker/guard.js")});
  }
  await page.route("**/*", r => {
    const url = new URL(r.request().url());
    if (url.href.startsWith(base))
      return r.fulfill({path:path.resolve(__dirname,"..",url.pathname.slice(8) || "index.html")});
    if (url.pathname.endsWith("/catalog/weekly")) {
      const data = require("../discover.json");
      return r.fulfill({headers:{"Access-Control-Allow-Origin":new URL(base).origin},
        json:{...data.weekly,items:data.all,region:url.searchParams.get("region"),lang:url.searchParams.get("lang")}});
    }
    if (r.request().resourceType() === "document")
      return r.fulfill({contentType:"text/html",body:
        '<video id="v"></video><script>Object.defineProperty(v,"duration",{value:2400})</script>'});
    return r.abort();
  });
  await page.goto(base);
  await page.waitForSelector(".rail.ranked .card");
  return page;
}

test("TV mouse drag scrolls a row without opening a poster, click and remote still work", async t => {
  const p = await open(t, true);
  const row = p.locator(".rail.ranked").first();
  const card = row.locator(".card").nth(2);
  await card.evaluate(el => el.scrollIntoView({block:"center"}));
  const {x,y,width,height} = await card.boundingBox();
  const a = x + width / 2, b = y + height / 2;
  await p.mouse.move(a,b);
  await p.mouse.down();
  await p.mouse.move(a-235,b+4,{steps:10});
  await p.mouse.up();
  assert.ok(await row.evaluate(r => r.scrollLeft > 200), "drag should move rail");
  assert.equal(await p.locator("dialog[open]").count(),0);
  await card.click();
  await p.waitForSelector("dialog[open] .titleBody");
  await p.keyboard.press("Escape");
  await p.waitForSelector("dialog[open]",{state:"hidden"});
  assert.ok(await card.evaluate(el => document.activeElement===el));
  await p.keyboard.press("ArrowRight");
  assert.ok(await card.evaluate(el => document.activeElement===el.nextElementSibling));
  await p.keyboard.press("Enter");
  await p.waitForSelector("dialog[open] .titleBody");
});

test("TV search stays visible and the remote can enter and leave results", async t => {
  const p = await open(t, true);
  for (const width of [1920,1280,1100,960,854,821,720]) {
    await p.setViewportSize({width,height:Math.round(width*9/16)});
    const layout = await p.evaluate(() => {
      const search = document.querySelector("#search");
      const r = search.getBoundingClientRect();
      const nav = document.querySelector("nav").getBoundingClientRect();
      return [!!search.querySelector("span").offsetWidth, r.right<=innerWidth,
        nav.top >= r.bottom || nav.right <= r.left,
        document.querySelector("#profile").getBoundingClientRect().right<=innerWidth,
        !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest("#search")];
    });
    assert.deepEqual(layout,[true,true,true,true,true],"TV header at " + width);
  }
  await p.setViewportSize({width:1280,height:720});
  await p.keyboard.press("ArrowUp");
  await p.waitForSelector("#search:focus");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".query input:focus");
  await p.keyboard.type("Inception");
  await p.keyboard.press("Enter");
  await p.waitForSelector("#results .card:focus");
  await p.keyboard.press("ArrowUp");
  await p.waitForSelector(".query input:focus");
  await p.keyboard.press("Escape");
  await p.click("#search");
  await p.waitForSelector(".query input:focus");
  await p.waitForSelector("#results .card");
  await p.keyboard.press("ArrowDown");
  await p.waitForSelector("#results .card:focus");
  await p.evaluate(()=>dispatchEvent(new Event("wee:search")));
  await p.waitForSelector(".query input:focus");
});

test("Android mini player tracks only active media, keeps the frame and restores controls", async t => {
  const p = await open(t, false);
  const start = () => p.evaluate(() => embedPlayer({id:"522931",title:"Test film"}));
  await start();
  const frame = p.frameLocator("#screen iframe");
  const report = type => frame.locator("#v").evaluate((v,name)=>v.dispatchEvent(new Event(name)),type);
  const playing = () => p.waitForFunction(()=>messages.at(-1)?.startsWith("on:"));
  const off = () => p.waitForFunction(()=>messages.at(-1)==="off");
  await report("playing");
  await playing();
  await report("pause");
  await off();
  await report("playing");
  await playing();
  await p.getByLabel("Auto on Home").uncheck();
  await off();
  await p.getByRole("button",{name:"Mini player"}).click();
  assert.equal(await p.evaluate(()=>messages.at(-1)),"open");
  await frame.locator("#v").evaluate(v=>v.dataset.original="yes");
  await p.evaluate(()=>dispatchEvent(new Event("wee:mini-enter")));
  await p.setViewportSize({width:320,height:180});
  assert.deepEqual(await p.locator("#screen iframe").boundingBox(),{x:0,y:0,width:320,height:180});
  assert.equal(await p.locator(".filmhead").isVisible(),false);
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(()=>dispatchEvent(new Event("wee:mini-exit")));
  assert.equal(await frame.locator("#v").getAttribute("data-original"),"yes");
  assert.equal(await p.locator(".filmhead").isVisible(),true);
  await p.reload();
  await p.waitForSelector(".rail.ranked .card");
  await start();
  assert.equal(await p.getByLabel("Auto on Home").isChecked(),false);
  await report("playing");
  await p.getByLabel("Auto on Home").check();
  await playing();
  await p.click('[data-server="1"]');
  await off();
  await p.evaluate(()=> {
    openDialog('<article class="cinema"><div class="filmhead"></div><div id="screen"><video></video></div></article>');
  });
  await p.locator("#screen video").dispatchEvent("playing");
  await playing();
  await p.evaluate(()=>dispatchEvent(new Event("wee:mini-stop")));
  await off();
  await p.locator("#screen video").dispatchEvent("playing");
  await playing();
  await p.click("dialog .close");
  await off();
});
