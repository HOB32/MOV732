import postgres from "npm:postgres@3.4.7";
import { api } from "./catalog-api.mjs";
const site = "https://hob32.github.io";
const database = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  max: 1,
  prepare: false,
  idle_timeout: 10,
  connect_timeout: 6,
});
// The publishable project key identifies the web client. No private credentials are accepted from browsers.
const publishable = "sb_publishable_Sj6vlCQ1oDy-f4Zr8o_OMg_k__mRP_b";
const cors = {
  "Access-Control-Allow-Origin": site,
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  Vary: "Origin",
};
let secret = "",
  refreshAt = 0;
const counters = new Map<string, number>();
let minute = 0;
Deno.serve(async (req) => {
  const respond = (value: unknown, status = 200) =>
    Response.json(value, { status, headers: cors });
  if (req.method === "OPTIONS")
    return new Response(null, { headers: cors, status: 204 });
  if (
    req.method !== "GET" ||
    req.headers.get("origin") !== site ||
    req.headers.get("apikey") !== publishable
  )
    return respond(null, 403);
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) {
    minute = now;
    counters.clear();
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";
  const count = (counters.get(ip) || 0) + 1;
  if (count > 90) return respond(null, 429);
  counters.set(ip, count);
  const reqURL = new URL(req.url);
  const endpoint = reqURL.pathname.split("/catalog/")[1];
  if (!endpoint || endpoint.length > 80 || reqURL.search.length > 1600)
    return respond(null, 400);
  try {
    if (!secret || Date.now() > refreshAt) {
      const [row] =
        await database`select decrypted_secret from vault.decrypted_secrets where name='weemovies_tmdb_v3' limit 1`;
      secret = row.decrypted_secret;
      refreshAt = Date.now() + 300000;
    }
    const url = new URL("https://local/api/" + endpoint + reqURL.search);
    const result = await api(url, secret, null);
    return result ? respond(result) : respond(null, 404);
  } catch {
    return respond(null, 502);
  }
});
