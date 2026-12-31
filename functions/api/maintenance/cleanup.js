export async function onRequestPost({request,env}) {
  const token=env.ANALYTICS_REPORT_TOKEN;
  if(!token) return new Response("Maintenance authentication is not configured",{status:503});
  if(request.headers.get("Authorization")!=="Bearer "+token) return new Response("Unauthorized",{status:401});
  if(!env.DB) return new Response("Analytics unavailable",{status:503});
  const result=await env.DB.prepare("DELETE FROM daily_metrics WHERE day < date('now','-12 months')").run();
  return Response.json({ok:true,changes:result.meta?.changes ?? null},{headers:{"Cache-Control":"no-store"}});
}