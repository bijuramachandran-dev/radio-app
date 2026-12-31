const ALLOWED = new Set([
  "visit","app_launch","search","search_no_result","search_with_results",
  "play_start","listening_seconds","playback_error"
]);
const BAD = [
  /@/, /https?:\/\//i, /www\./i, /\b\d{7,}\b/,
  /\+\d[\d\s().-]{6,}/, /\b\d{3,}[- .]\d{3,}[- .]\d{3,}\b/
];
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
export async function onRequestPost({request, env}) {
  if (!env.DB) return new Response("Analytics unavailable",{status:503});
  let body; try { body=await request.json(); } catch { return new Response("Bad request",{status:400}); }
  const platform = body.platform === "android" ? "android" : body.platform === "web" ? "web" : "";
  const metric = typeof body.metric === "string" ? body.metric : "";
  if (!platform || !ALLOWED.has(metric)) return new Response("Invalid event",{status:400});
  let dimension = "";
  if (metric === "search" || metric === "search_no_result" || metric === "search_with_results") {
    dimension = cleanTerm(body.term);
    if (!dimension) return new Response(null,{status:204});
  } else if (metric === "play_start" || metric === "playback_error") {
    dimension = cleanDimension(body.station);
    if (!dimension) dimension = metric === "playback_error" ? cleanDimension(body.error) : "";
    if (!dimension) return new Response(null,{status:204});
  }
  let value = metric === "listening_seconds" ? Math.max(0,Math.min(3600,Math.floor(Number(body.value)||0))) : 1;
  if (!value) return new Response(null,{status:204});
  const day = new Date().toISOString().slice(0,10);
  await env.DB.prepare("INSERT INTO daily_metrics(day,platform,metric,dimension,value) VALUES(?,?,?,?,?) ON CONFLICT(day,platform,metric,dimension) DO UPDATE SET value=value+excluded.value")
    .bind(day,platform,metric,dimension,value).run();
  return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
}
