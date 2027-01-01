/* Privacy-first aggregate web analytics. No cookies, IDs, IP collection or local history. */
(()=>{
  const TRACK_URL="https://taranga-radio.pages.dev/api/track";
  // The Android app is this page opened by our own package. The referrer says so on the first load;
  // the flag keeps it for reloads and is forgotten when the app session ends.
  const APP_REFERRER="android-app://io.github.bijuramachandran_dev.taranga";
  let android=false, launched=false;
  try{launched=sessionStorage.getItem("taranga.app")==="1";}catch{}
  android=launched||document.referrer.startsWith(APP_REFERRER);
  if(android){try{sessionStorage.setItem("taranga.app","1");}catch{}}
  const send=(metric,extra={})=>{try{fetch(TRACK_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({platform:android?"android":"web",metric,...extra}),keepalive:true}).catch(()=>{});}catch{}};
  if(!android)send("visit"); else if(!launched)send("app_launch");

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

  // A play start is counted each time a station starts, including after a pause or a change of station.
  // Listening time runs only while sound is playing, screen on or off, and is sent in parts.
  const SEND_EVERY=300000;
  let playing=false,since=0,total=0,station="";
  const startClock=()=>{if(!since)since=Date.now();};
  const stopClock=()=>{if(since){total+=Date.now()-since;since=0;}};
  function report(){
    const running=!!since;
    stopClock();
    const seconds=Math.min(3600,Math.floor(total/1000));
    total%=1000;
    if(seconds>0)send("listening_seconds",{value:seconds});
    if(running)startClock();
  }
  function end(){stopClock();report();playing=false;}
  if(audio){
    audio.addEventListener("playing",()=>{
      startClock();
      if(!playing){playing=true;station=(now?.textContent||"").trim().slice(0,80);send("play_start",{station});}
    });
    audio.addEventListener("waiting",stopClock);
    // "emptied" is what fires when another station replaces the current one
    ["pause","ended","emptied","error"].forEach(ev=>audio.addEventListener(ev,end));
    audio.addEventListener("timeupdate",()=>{if(since&&total+Date.now()-since>=SEND_EVERY)report();});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)report();});
    window.addEventListener("pagehide",report);
    window.addEventListener("taranga:playback-error",e=>{
      const failedStation=String(e.detail?.station||station||"").slice(0,80);
      if(failedStation)send("playback_error",{station:failedStation,error:"all_stream_urls_failed"});
    });
  }
})();