/* Privacy-first aggregate web analytics. No cookies, IDs, IP collection or local history. */
(()=>{
  const send=(metric,extra={})=>{try{fetch("/api/track",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({platform:"web",metric,...extra}),keepalive:true}).catch(()=>{});}catch{}};
  send("visit");
  const q=document.getElementById("q"), list=document.getElementById("list"), audio=document.getElementById("audio"), now=document.getElementById("now");
  let searchTimer=null, resultTimer=null, pendingTerm="", lastTerm="";
  if(q){
    q.addEventListener("input",()=>{
      clearTimeout(searchTimer); clearTimeout(resultTimer);
      searchTimer=setTimeout(()=>{
        const term=q.value.trim(); if(term.length<2||term===lastTerm)return;
        lastTerm=term; pendingTerm=term; send("search",{term});
        resultTimer=setTimeout(()=>{
          if(!pendingTerm)return;
          const cards=list?list.querySelectorAll(".st").length:0;
          send(cards?"search_with_results":"search_no_result",{term:pendingTerm});
          pendingTerm="";
        },1100);
      },650);
    });
    if(list && window.MutationObserver){
      new MutationObserver(()=>{
        if(!pendingTerm)return;
        clearTimeout(resultTimer);
        resultTimer=setTimeout(()=>{
          const cards=list.querySelectorAll(".st").length;
          send(cards?"search_with_results":"search_no_result",{term:pendingTerm});pendingTerm="";
        },700);
      }).observe(list,{childList:true,subtree:true});
    }
  }
  let playing=false, startedAt=0, station="";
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
    ["pause","ended","error"].forEach(ev=>audio.addEventListener(ev,flush));
    document.addEventListener("visibilitychange",()=>{if(document.hidden)flush();});
    window.addEventListener("pagehide",flush);
    audio.addEventListener("error",()=>send("playback_error",{station:station||"unknown",error:"stream_error"}));
  }
})();
