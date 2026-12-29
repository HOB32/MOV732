const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {chromium, webkit} = require("playwright-core");
const base = "https://hob32.github.io/MOV732/";

async function openLibrary(t, tv = false) {
  const launch = channel => chromium.launch({channel,chromiumSandbox:true});
  const browser = process.env.WM_WEBKIT === "1" ? await webkit.launch()
    : await launch("chrome").catch(() => launch("msedge"));
  t.after(() => browser.close());
  const errors = [];
  const p = await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:"block"});
  p.setDefaultTimeout(6500);
  p.on("pageerror", e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route("**/*", r => {
    const u = new URL(r.request().url());
    if (!u.href.startsWith(base)) return r.abort();
    return r.fulfill({path:path.join(__dirname,"..",u.pathname.slice(8) || "index.html")});
  });
  await p.goto(base + (tv ? "?tv=1" : ""));
  await p.waitForSelector("#hero .scene:not(.pending)");
  return p;
}

test("Switching features preserves focus and only the newest picture survives", async t => {
  const p = await openLibrary(t);
  assert.equal(await p.locator("#hero .featureType, #hero img[src='assets/wee.svg']").count(),0);
  assert.ok(await p.isVisible("header .brand img"));
  const next = p.getByRole("button",{name:"Next feature",exact:true});
  await next.focus();
  await p.keyboard.press("Enter");
  assert.ok(await next.evaluate(el => document.activeElement === el));
  await p.evaluate(() => {
    document.querySelector('[data-slide="4"]').click();
    document.querySelector('[data-slide="2"]').click();
  });
  await p.waitForFunction(() => {
    const el=document.querySelector(".scene");
    return el?.naturalWidth && el.src.endsWith(features[2].back) &&
      !document.querySelector(".leaving,.scene.pending");
  });
  assert.equal(await p.locator("#hero .spotTile[aria-pressed=true]").getAttribute("data-slide"),"2");
  assert.equal(await p.locator(".scene").count(),1);
  assert.equal(await p.locator("#hero .featureType, #hero img[src='assets/wee.svg']").count(),0);
  await p.locator('[data-slide="0"]').click();
  await p.locator('[data-shift="-1"]').click();
  assert.equal(await p.locator(".spotTile[aria-pressed=true]").getAttribute("data-slide"),"4");
});

test("Home controls fit narrow screens, tablet breakpoints and wide displays",async t => {
  const p = await openLibrary(t);
  await p.evaluate(() => document.fonts.ready);
  await p.locator('[data-slide="2"]').click();
  for (const width of [320,360,390,680,681,768,820,821,854,960,961,1024,1179,1180,1251,1280,1440,1920]) {
    await p.setViewportSize({width,height:800});
    const clipped = await p.evaluate(() => {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth) problems.push("page");
      for (const s of ["header nav",".brand",".tools",".stStrip","#hero .actions","#hero .spotPicker","#hero .intro"]) {
        const b=document.querySelector(s), r=b.getBoundingClientRect();
        if (r.left < -1 || r.right > innerWidth+1 || b.scrollWidth > b.clientWidth+1) problems.push(s);
      }
      const picker=document.querySelector(".spotPicker").getBoundingClientRect();
      const info=document.querySelector(".intro .info").getBoundingClientRect();
      if (info.right>picker.left && info.bottom>picker.top+1) problems.push("selector overlaps buttons");
      return problems;
    });
    assert.deepEqual(clipped,[], "Layout at "+width+"px: "+clipped.join(", "));
  }
  await p.setViewportSize({width:360,height:740});
  await p.click("#moreShortcuts");
  assert.ok(await p.isVisible(".stStrip [data-st=collections]"));
  await p.click("#genreSwitch");
  assert.equal(await p.isVisible(".stStrip [data-st=collections]"),false);
  await p.click('#homeGenres [data-page="True Story"]');
  await p.waitForSelector(".catalogPanel");
  await p.click("nav [data-page=Home]");
  await p.click("#genreSwitch");
  await p.keyboard.press("Escape");
  assert.equal(await p.isVisible("#homeGenres"),false);
  assert.ok(await p.isVisible(".stStrip [data-st=remote]"));
});

test("TV remote moves between features and genres, and Back restores the opener",async t => {
  const p=await openLibrary(t,true);
  await p.locator('.spotTile[aria-pressed="true"]').focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Enter");
  assert.ok(await p.isVisible('.spotTile[data-slide="1"]:focus[aria-pressed="true"]'));
  await p.focus("#genreSwitch");
  await p.keyboard.press("Enter");
  assert.ok(await p.isVisible("#homeGenres [data-page=Discover]:focus"));
  await p.keyboard.press("ArrowRight");
  assert.ok(await p.isVisible("#homeGenres [data-random]:focus"));
  await p.keyboard.press("Escape");
  assert.ok(await p.isVisible("#genreSwitch:focus"));
  await p.keyboard.press("ArrowRight");
  assert.ok(await p.isVisible(".stStrip [data-st=tonight]:focus"));
});

test("Reduced motion skips animated navigation, entrance and poster effects", async t => {
  const p=await openLibrary(t);
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.reload();
  await p.waitForSelector("#hero .spotTile");
  await p.locator('[data-shift="1"]').click();
  await p.waitForSelector("#hero .scene:not(.pending)");
  assert.ok(await p.evaluate(() => document.documentElement.classList.contains("lite")));
  assert.equal(await p.locator("#hero .leaving").count(),0);
  assert.equal(await p.evaluate(() => document.getAnimations().length),0);
});
