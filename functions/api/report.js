function esc(s){return String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));}
function sheet(name, rows){
  return '<Worksheet ss:Name="'+esc(name.slice(0,31))+'"><Table>'+rows.map(row=>'<Row>'+row.map(v=>'<Cell><Data ss:Type="'+(typeof v==="number"?"Number":"String")+'">'+esc(v)+'</Data></Cell>').join('')+'</Row>').join('')+'</Table></Worksheet>';
}
// Totals per country. Countries with very few events are added together as "Other".
const COUNTRY_MIN=5;
function countryRows(results){
  const columns=["visit","app_launch","play_start","listening_seconds"];
  const rows=results.filter(r=>r.metric.startsWith("country_"));
  const events=new Map();
  for(const r of rows) if(r.metric!=="country_listening_seconds") events.set(r.dimension,(events.get(r.dimension)||0)+r.value);
  const totals=new Map();
  for(const r of rows){
    const country=(events.get(r.dimension)||0)>=COUNTRY_MIN?r.dimension:"Other";
    const key=country+"|"+r.platform, row=totals.get(key)||[country,r.platform,0,0,0,0];
    row[2+columns.indexOf(r.metric.slice("country_".length))]+=r.value;
    totals.set(key,row);
  }
  return [["Country","Platform","Visits","App launches","Play starts","Listening seconds"],...Array.from(totals.values()).sort((a,b)=>b[4]-a[4]||b[2]-a[2])];
}
export async function onRequestGet({request,env}){
  const token=env.ANALYTICS_REPORT_TOKEN;
  if(!token) return new Response("Report authentication is not configured",{status:503});
  if(request.headers.get("Authorization")!=="Bearer "+token) return new Response("Unauthorized",{status:401,headers:{"WWW-Authenticate":"Bearer"}});
  if(!env.DB) return new Response("Analytics unavailable",{status:503});
  const u=new URL(request.url), end=u.searchParams.get("to")||new Date().toISOString().slice(0,10);
  const start=u.searchParams.get("from")||end.slice(0,7)+"-01";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end) return new Response("Use valid from/to dates (YYYY-MM-DD)",{status:400});
  const {results=[]}=await env.DB.prepare("SELECT day,platform,metric,dimension,value FROM daily_metrics WHERE day BETWEEN ? AND ? ORDER BY day,platform,metric,dimension").bind(start,end).all();
  const summary=[["Metric","Platform","Total"],...["visit","app_launch","search","search_no_result","search_with_results","play_start","listening_seconds","playback_error"].flatMap(m=>["web","android"].map(p=>[m,p,results.filter(r=>r.metric===m&&r.platform===p).reduce((a,r)=>a+r.value,0)]))];
  const daily=[["Date","Platform","Metric","Value"],...results.filter(r=>!r.metric.startsWith("country_")).map(r=>[r.day,r.platform,r.metric,r.value])];
  const stations=[["Station","Platform","Play starts"],...results.filter(r=>r.metric==="play_start").sort((a,b)=>b.value-a.value).map(r=>[r.dimension,r.platform,r.value])];
  const searchesMap=new Map();
  for(const r of results.filter(r=>["search","search_no_result","search_with_results"].includes(r.metric))){
    const k=r.dimension+"|"+r.platform, x=searchesMap.get(k)||{term:r.dimension,platform:r.platform,total:0,none:0,matched:0};
    if(r.metric==="search")x.total+=r.value;if(r.metric==="search_no_result")x.none+=r.value;if(r.metric==="search_with_results")x.matched+=r.value;searchesMap.set(k,x);
  }
  const searchRows=[["Search term","Platform","Searches","No results","Results found"],...Array.from(searchesMap.values()).filter(x=>x.total>=3).sort((a,b)=>b.total-a.total).map(x=>[x.term,x.platform,x.total,x.none,x.matched])];
  const xml='<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'+sheet("Summary",summary)+sheet("Daily detail",daily)+sheet("Station popularity",stations)+sheet("Search demand",searchRows)+sheet("Countries",countryRows(results))+'</Workbook>';
  return new Response(xml,{headers:{"Content-Type":"application/vnd.ms-excel; charset=utf-8","Content-Disposition":'attachment; filename="taranga-usage-'+start+'-to-'+end+'.xls"',"Cache-Control":"private, no-store"}});
}
