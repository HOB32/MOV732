const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const path = require("node:path");

test("web installation comes first on Windows and Android, with explicit native downloads", async (t) => {
  const options = { headless: true, chromiumSandbox: true };
  const browser = await chromium
    .launch({ ...options, channel: "chrome" })
    .catch(() => chromium.launch({ ...options, channel: "msedge" }));
  t.after(() => browser.close());
  const base = "https://hob32.github.io/MOV732/";
  for (const [name, agent, hint] of [
    ["Edge", "Windows NT 10.0 Edg/135", "More tools"],
    ["Chrome", "Windows NT 10.0 Chrome/135", "Cast, save"],
    ["Android", "Android 14 Chrome/135", "Add to Home screen"],
    ["iPhone", "iPhone Safari", "Share"],
    ["TV", "Android TV", "Download APK"],
  ]) {
    await t.test(name, async (t) => {
      const p = await browser.newPage({
        userAgent: "Mozilla/5.0 " + agent,
        viewport: { width: name === "Android" ? 360 : 1200, height: 800 },
        serviceWorkers: "block",
      });
      t.after(() => p.close());
      const downloads = [];
      p.setDefaultTimeout(5000);
      await p.route("**/*", (r) => {
        const url = new URL(r.request().url());
        if (url.href.startsWith(base))
          return r.fulfill({
            path: path.resolve(
              __dirname,
              "..",
              url.pathname.slice(8) || "index.html",
            ),
          });
        if (/\.apk$|\.exe$/.test(url.pathname)) downloads.push(url.pathname);
        return r.abort();
      });
      await p.goto(base + "#install");
      await p.waitForSelector("dialog .deviceOptions");
      assert.ok((await p.locator("dialog").innerText()).includes(hint));
      if (name === "TV") {
        assert.equal(await p.locator('a[href$=".apk"]').isVisible(), true);
        return;
      }
      assert.equal(await p.locator('a[href$=".apk"]').isVisible(), false);
      assert.equal(await p.locator('a[href$=".exe"]').isVisible(), false);
      assert.equal(await p.locator(".webInstall").isVisible(), true);
      assert.equal(
        await p
          .locator("dialog")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
        true,
      );
      await p.evaluate(() => {
        window.promptCount = 0;
        window.dispatchEvent(
          Object.assign(
            new Event("beforeinstallprompt", { cancelable: true }),
            {
              prompt() {
                window.promptCount++;
              },
              userChoice: Promise.resolve({ outcome: "dismissed" }),
            },
          ),
        );
      });
      await p.click("#installNow");
      assert.equal(await p.evaluate(() => window.promptCount), 1);
      assert.equal(await p.locator("#installSteps").isVisible(), true);
      await p
        .locator("details")
        .filter({ hasText: "Unsigned EXE" })
        .locator("summary")
        .click();
      assert.ok(
        (await p.locator("dialog").innerText()).includes("SmartScreen"),
      );
      await p.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
      assert.equal(await p.locator("#installNow").isVisible(), false);
      assert.equal(await p.locator("#install").isVisible(), false);
      assert.match(await p.locator("#installStatus").innerText(), /installed/);
      assert.deepEqual(downloads, []);
    });
  }
});
