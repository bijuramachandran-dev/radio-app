const ALLOWED = new Set([
  "visit","app_launch","search","search_no_result","search_with_results",
  "play_start","listening_seconds","playback_error"
]);
const ALLOWED_ORIGINS = new Set([
  "https://taranga-radio.pages.dev",
  "https://bijuramachandran-dev.github.io"
]);
// Most distinct rows accepted per day, so made-up names cannot fill the database.
const MAX_ROWS_PER_DAY = 2000;
// Also counted by country. Never stations or search words, so a country cannot be tied to either.
const BY_COUNTRY = new Set(["visit","app_launch","play_start","listening_seconds"]);
const BAD = [
  /@/, /https?:\/\//i, /www\./i, /\b\d{7,}\b/,
  /\+\d[\d\s().-]{6,}/, /\b\d{3,}[- .]\d{3,}[- .]\d{3,}\b/
];
function corsHeaders(origin) {
  const headers = { "Vary": "Origin" };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}
function cleanTerm(value) {
  if (typeof value !== "string") return "";
  const s = value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu," ").replace(/\s+/g," ").trim();
  if (s.length < 2 || s.length > 64 || BAD.some(r=>r.test(value)) || !/[\p{L}]/u.test(s)) return "";
  return s;
}
function cleanDimension(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFKC").replace(/[^\p{L}\p{N} .&'()-]/gu,"").replace(/\s+/g," ").trim().slice(0,80);
}
export async function onRequestOptions({request}) {
  const origin = request.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return new Response(null,{status:403});
  return new Response(null,{status:204,headers:corsHeaders(origin)});
}
export async function onRequestPost({request, env}) {
  const origin = request.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return new Response("Origin not allowed",{status:403});
  const headers = {...corsHeaders(origin),"Cache-Control":"no-store"};
  if (!env.DB) return new Response("Analytics unavailable",{status:503,headers});
  let body; try { body=await request.json(); } catch { return new Response("Bad request",{status:400,headers}); }
  if (!body || typeof body !== "object") return new Response("Bad request",{status:400,headers});
  const platform = body?.platform === "android" ? "android" : body?.platform === "web" ? "web" : "";
  const metric = typeof body.metric === "string" ? body.metric : "";
  if (!platform || !ALLOWED.has(metric)) return new Response("Invalid event",{status:400,headers});
  let dimension = "";
  if (["search","search_no_result","search_with_results"].includes(metric)) {
    dimension = cleanTerm(body.term);
    if (!dimension) return new Response(null,{status:204,headers});
  } else if (metric === "play_start" || metric === "playback_error") {
    dimension = cleanDimension(body.station);
    if (!dimension) return new Response(null,{status:204,headers});
  }
  const value = metric === "listening_seconds" ? Math.max(0,Math.min(3600,Math.floor(Number(body.value)||0))) : 1;
  if (!value) return new Response(null,{status:204,headers});
  const day = new Date().toISOString().slice(0,10);
  // Existing rows are always counted; new rows only while the day is under the cap.
  const add = (metric, dimension) => env.DB.prepare(
    "INSERT INTO daily_metrics(day,platform,metric,dimension,value) SELECT ?1,?2,?3,?4,?5 " +
    "WHERE EXISTS(SELECT 1 FROM daily_metrics WHERE day=?1 AND platform=?2 AND metric=?3 AND dimension=?4) " +
    "OR (SELECT COUNT(*) FROM daily_metrics WHERE day=?1) < ?6 " +
    "ON CONFLICT(day,platform,metric,dimension) DO UPDATE SET value=value+excluded.value"
  ).bind(day,platform,metric,dimension,value,MAX_ROWS_PER_DAY).run();
  await add(metric, dimension);
  // Cloudflare works out the two-letter country from the connection. The IP address is not stored.
  const country = request.cf?.country;
  if (BY_COUNTRY.has(metric) && /^[A-Z]{2}$/.test(country || "") && country !== "XX") await add("country_" + metric, country);
  return new Response(null,{status:204,headers});
}