const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const host = "https://weemovies.online/";

test("Every sitemap URL has a unique search result, visible heading and crawlable path from home", () => {
  const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => m[1],
  );
  const pages = new Set(urls);
  assert.equal(pages.size, urls.length);
  assert.ok(read("robots.txt").includes("Sitemap: " + host + "sitemap.xml"));
  const titles = new Set(),
    descriptions = new Set(),
    discovered = new Set([host]);
  for (const url of discovered) {
    assert.ok(pages.has(url), "Missing from sitemap " + url);
    const html = read(new URL(url).pathname.slice(1) + "index.html");
    assert.ok(html.includes('<link rel="canonical" href="' + url + '"'));
    assert.ok(html.includes('<meta property="og:url" content="' + url + '"'));
    assert.equal((html.match(/<h1[^>]*>/g) || []).length, 1, url);
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(
      /<meta name="description" content="([^"]+)"/,
    )?.[1];
    assert.ok(title && !titles.has(title), url);
    assert.ok(description && !descriptions.has(description), url);
    titles.add(title);
    descriptions.add(description);
    const data = JSON.parse(
      html.match(
        /<script type="application\/ld\+json">([\s\S]+?)<\/script>/,
      )[1],
    );
    assert.equal(data["@context"], "https://schema.org");
    assert.ok(
      data["@graph"].some((item) => item.url === url),
      url,
    );
    for (const [, href] of html.matchAll(/<a\s[^>]*href="([^"]+)"/g)) {
      const link = new URL(href, url);
      if (link.origin !== new URL(host).origin) continue;
      link.hash = "";
      discovered.add(link.href);
    }
  }
  assert.deepEqual(discovered, pages);
  for (const folder of ["movies/", "tv-shows/", "help/"])
    assert.ok(pages.has(host + folder));
});
