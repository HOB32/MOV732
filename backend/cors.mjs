const sites = new Set([
  "https://hob32.github.io",
  "https://weemovies.online",
  "https://www.weemovies.online",
]);

export function catalogCors(origin) {
  if (!sites.has(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    Vary: "Origin",
  };
}
