/* Privacy-first aggregate web analytics. No cookies, IDs, IP collection or local history. */
(()=>{
  const TRACK_URL="https://taranga-radio.pages.dev/api/track";
  const send=(metric,extra={})=>{try{fetch(TRACK_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({platform:"web",metric,...extra}),keepalive:true}).catch(()=>{});}catch{}};
  send("visit");

  const q=document.getElementById("q"), list=document.getElementById("list"), audio=document.getElementById("audio"), now=document.getElementById("now");
  let searchTimer=null, pendingTerm="", lastCompleted="", resultTimer=null;
  function completeSearch(){
    const term=pendingTerm;
    if(!term || term===lastCompleted)return;
    pendingTerm="";
    lastCompleted=term;
    send("search",{term});
    // The app's own search debounce is 200 ms. Allow its result rendering to settle.
    resultTimer=setTimeout(()=>{
      const cards=list?list.querySelectorAll(".st").length:0;
      send(cards?"search_with_results":"search_no_result",{term});
    },650);
  }
  if(q){
    q.addEventListener("input",()=>{
      clearTimeout(searchTimer);clearTimeout(resultTimer);
      pendingTerm=q.value.trim();
      if(pendingTerm.length<2){pendingTerm="";return;}
      searchTimer=setTimeout(completeSearch,1800);
    });
    q.addEventListener("keydown",e=>{
      if(e.key==="Enter"){clearTimeout(searchTimer);clearTimeout(resultTimer);completeSearch();}
    });
    q.addEventListener("change",()=>{
      clearTimeout(searchTimer);clearTimeout(resultTimer);completeSearch();
    });
  }

  let playing=false,startedAt=0,station="";
  function flush(){
    if(!playing||!startedAt)return;
    const seconds=Math.min(3600,Math.floor((Date.now()-startedAt)/1000));
    if(seconds>0)send("listening_seconds",{value:seconds});
    playing=false;startedAt=0;
  }
  if(audio){
    audio.addEventListener("playing",()=>{
      if(!playing){playing=true;startedAt=Date.now();station=(now?.textContent||"").trim().slice(0,80);send("play_start",{station});}
    });
    ["pause","ended"].forEach(ev=>audio.addEventListener(ev,flush));
    document.addEventListener("visibilitychange",()=>{if(document.hidden)flush();});
    window.addEventListener("pagehide",flush);
    window.addEventListener("taranga:playback-error",e=>{
      const failedStation=String(e.detail?.station||station||"").slice(0,80);
      if(failedStation)send("playback_error",{station:failedStation,error:"all_stream_urls_failed"});
    });
  }
})();