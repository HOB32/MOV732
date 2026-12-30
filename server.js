const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
if (fs.existsSync(path.join(__dirname, ".env")))
  process.loadEnvFile(path.join(__dirname, ".env"));
const key = process.env.TMDB_API_KEY,
  token = process.env.TMDB_READ_TOKEN;
const catalogAPI = import("./backend/catalog-api.mjs");
const types = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  jpg: "image/jpeg",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  txt: "text/plain",
  xml: "application/xml",
  png: "image/png",
  json: "application/json",
  webmanifest: "application/manifest+json",
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/player") {
      return await require("./shield.js").handle(
        req,
        res,
        server.address().port,
        process.env.WEE_PLAYER_TEST === "1",
      );
    }
    if (url.pathname.startsWith("/api/")) {
      const data = await (await catalogAPI).api(url, key, token);
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(data));
    }
    const file = url.pathname.slice(1) + (url.pathname.endsWith("/") ? "index.html" : "");
    const guide = /^(?:(?:movies|tv-shows)\/(?:[a-z0-9-]+\/)?|help\/)index\.html$/.test(file);
    if (
      !guide && !["assets/guides.css","assets/studio.css","assets/companion.js","assets/companion.css","robots.txt","sitemap.xml","assets/tv-player.html","assets/tv-player.js","assets/tv-navigation.js"].includes(file) &&
      !/^(assets\/sports-feeds\.json|assets\/(supabase|hls-light|sports|studio|connect|player-plus|qr|player-controls|player-overlay)\.js|manifest\.webmanifest|sw\.js|discover\.json|index\.html|style\.css|app\.js|catalog\.js|assets\/[\w-]+\.(jpg|svg|woff2|txt|png))$/.test(
        file,
      )
    ) {
      res.writeHead(404);
      return res.end();
    }
    if(guide && !fs.existsSync(path.join(__dirname,file))){
      res.writeHead(404);
      return res.end();
    }
    const body = await fs.promises.readFile(path.join(__dirname, file));
    res.setHeader("Content-Type", types[file.split(".").pop()]);
    res.end(body);
  } catch {
    res.writeHead(502);
    res.end("Unavailable");
  }
});
server.listen(Number(process.env.PORT || 3030), "127.0.0.1", () =>
  console.log("WeeMovies running at http://127.0.0.1:" + server.address().port),
);
