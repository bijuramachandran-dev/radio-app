(function(){
  var $=function(id){return document.getElementById(id);};
  var INDIAN_LANGS=[
    ["all","All India"],["hindi","Hindi"],["tamil","Tamil"],["malayalam","Malayalam"],["telugu","Telugu"],
    ["kannada","Kannada"],["bengali","Bengali"],["marathi","Marathi"],["punjabi","Punjabi"],["urdu","Urdu"],
    ["gujarati","Gujarati"],["odia","Odia"],["bhojpuri","Bhojpuri"],["sanskrit","Sanskrit"],["konkani","Konkani"],
    ["assamese","Assamese"],["kashmiri","Kashmiri"],["nepali","Nepali"],["sindhi","Sindhi"],["other","Other"]
  ];
  var LANG_ALIAS={bangla:"bengali",oriya:"odia"};
  var QUICK_GENRES=["pop","rock","news","jazz","classical","dance","hits","80s","90s","talk","bollywood","lofi","chillout","country","hip hop","christmas"];
  var CATALOG=[],COUNTRIES=[],TAGS=[],LANG_COUNTS={};
  var state=Store.read(),view="discover",filters={name:"",countrycode:"",tag:"",language:""};
  var sortMode="clickcount",shownCount=30,visibleStations=[],onlineMode=false,onlineStations=[],onlineOffset=0,onlineHasMore=false,requestToken=0;
  var current=null,isPlaying=false,audio=$("radioAudio"),toastTimer=null;
  var titles={
    discover:["DISCOVER SOMETHING NEW","Find your <em>frequency.</em>","Thousands of live stations. One place to explore.","Explore stations"],
    india:["MADE FOR INDIA","Your language. <em>Your radio.</em>","Find stations from India and broadcasters in the languages you love.","India & Languages"],
    countries:["LISTEN AROUND THE WORLD","The world is <em>on air.</em>","Choose a country and discover its radio stations.","Browse countries"],
    genres:["FIND YOUR SOUND","Tune into <em>your mood.</em>","From classical and jazz to pop, news and more.","Explore genres"],
    favorites:["YOUR PERSONAL COLLECTION","Your favourite <em>stations.</em>","The stations you have saved for quick access.","Favourites"],
    recent:["PICK UP WHERE YOU LEFT OFF","Recently <em>played.</em>","Return to stations you have listened to.","Recently played"]
  };
  function text(v){return String(v===undefined||v===null?"":v);}
  function esc(v){return text(v).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function norm(v){
    var s=text(v).toLowerCase();
    try{s=s.normalize("NFD").replace(/[\u0300-\u036f]/g,"");}catch(e){}
    return s;
  }
  function decorate(s){
    s=s||{};
    s.stationuuid=s.stationuuid||s.station_uuid||s.url_resolved||s.url||s.name;
    s.name=text(s.name||"Untitled station").trim();
    s.url_resolved=s.url_resolved||s.url||"";
    s.url=s.url||s.url_resolved;
    s.country=s.country||"";
    s.countrycode=s.countrycode||"";
    s.tags=s.tags||"";
    s.language=s.language||"";
    s._name=norm(s.name);
    s._tags=","+norm(s.tags).split(",").map(function(x){return x.trim();}).filter(Boolean).join(",")+",";
    s._langs=","+norm(s.language).split(",").map(function(x){x=x.trim();return LANG_ALIAS[x]||x;}).filter(Boolean).join(",")+",";
    s._india=s.countrycode==="IN";
    if(!s._india){for(var i=0;i<INDIAN_LANGS.length;i++){var k=INDIAN_LANGS[i][0];if(k!=="all"&&k!=="other"&&s._langs.indexOf(","+k+",")>=0){s._india=true;break;}}}
    return s;
  }
  function decodeCatalog(doc){
    var fs=doc.fields||[],ix={};
    for(var i=0;i<fs.length;i++)ix[fs[i]]=i;
    return (doc.stations||[]).map(function(row){
      var o={},k;
      for(k in ix){if(ix.hasOwnProperty(k))o[k]=row[ix[k]];}
      return decorate(o);
    });
  }
  function buildIndexes(){
    var countries={},tags={},langs={},i,j,s,cc,parts,k,name;
    for(i=0;i<CATALOG.length;i++){
      s=CATALOG[i];cc=s.countrycode;
      if(cc){
        if(!countries[cc])countries[cc]={code:cc,name:s.country||cc,count:0};
        countries[cc].count++;
        if(s.country&&s.country.length>countries[cc].name.length)countries[cc].name=s.country;
      }
      parts=text(s.tags).split(",");
      for(j=0;j<parts.length;j++){
        name=norm(parts[j].trim());
        if(name&&name.length<25){tags[name]=(tags[name]||0)+1;}
      }
      if(s._india){
        parts=text(s.language).split(",");
        if(!parts.length||!text(s.language).trim())langs.other=(langs.other||0)+1;
        for(j=0;j<parts.length;j++){
          k=norm(parts[j].trim());k=LANG_ALIAS[k]||k;
          if(k)langs[k]=(langs[k]||0)+1;
        }
      }
    }
    COUNTRIES=Object.keys(countries).map(function(k){return countries[k];}).sort(function(a,b){return b.count-a.count||a.name.localeCompare(b.name);});
    TAGS=Object.keys(tags).map(function(k){return {name:k,count:tags[k]};}).sort(function(a,b){return b.count-a.count||a.name.localeCompare(b.name);});
    LANG_COUNTS=langs;
    $("stationCount").textContent=CATALOG.length.toLocaleString();
    $("favCount").textContent=state.favorites.length;
  }
  function stationMeta(s){
    var a=[];
    if(s.country)a.push(s.country);
    if(s.language)a.push(text(s.language).split(",").slice(0,2).join(", "));
    if(s.codec)a.push(s.codec+(s.bitrate?" "+s.bitrate+"k":""));
    else if(s.tags)a.push(text(s.tags).split(",").slice(0,2).join(", "));
    return a.join(" · ");
  }
  function initials(s){
    var words=text(s).replace(/[^A-Za-z0-9\u00C0-\u024F]+/g," ").trim().split(/\s+/);
    var out="";
    for(var i=0;i<words.length&&out.length<2;i++){if(words[i])out+=words[i].charAt(0);}
    return out.toUpperCase()||"♫";
  }
  function isFavourite(id){
    for(var i=0;i<state.favorites.length;i++){if(state.favorites[i].stationuuid===id)return true;}
    return false;
  }
  function persist(){state.favorites=state.favorites.slice(0,500);state.recent=state.recent.slice(0,40);Store.write(state);$("favCount").textContent=state.favorites.length;}
  function toast(message){
    $("toast").textContent=message;$("toast").className="toast show";
    if(toastTimer)clearTimeout(toastTimer);
    toastTimer=setTimeout(function(){$("toast").className="toast";},2600);
  }
  function setHeading(){
    var t=titles[view]||titles.discover;
    $("heroEyebrow").textContent=t[0];$("heroTitle").innerHTML=t[1];$("heroSubtitle").textContent=t[2];
    $("sectionTitle").textContent=t[3];
    $("sectionEyebrow").textContent=view==="favorites"||view==="recent"?"YOUR LISTENING HISTORY":view==="countries"?"SELECT A DESTINATION":view==="genres"?"BROWSE BY STYLE":view==="india"?"CHOOSE A LANGUAGE":"CURATED FOR YOU";
    $("sectionHint").textContent=view==="countries"?"Select a country":view==="genres"?"Select a genre":view==="favorites"?"Your saved stations":view==="recent"?"Your listening history":"Choose a station to start listening";
  }
  function selectChipRow(items,attribute,selected,counts){
    var html='<button class="filter-chip focusable '+(!selected?"selected":"")+'" data-clear-chip="1">All</button>';
    for(var i=0;i<items.length;i++){
      var key=items[i][0],label=items[i][1],count=counts&&counts[key]?counts[key]:0;
      html+='<button class="filter-chip focusable '+(selected===key?"selected":"")+'" data-chip-'+attribute+'="'+esc(key)+'">'+esc(label)+(count?' <small>'+count+'</small>':'')+'</button>';
    }
    $("filterRail").innerHTML=html;
  }
  function renderFilterRail(){
    var html="",i,g;
    if(view==="india"){
      html='<button class="filter-chip focusable '+(!filters.language?"selected":"")+'" data-language="">All India</button>';
      for(i=1;i<INDIAN_LANGS.length;i++){
        g=INDIAN_LANGS[i][0];
        html+='<button class="filter-chip focusable '+(filters.language===g?"selected":"")+'" data-language="'+g+'">'+INDIAN_LANGS[i][1]+(LANG_COUNTS[g]?' <small>'+LANG_COUNTS[g]+'</small>':'')+'</button>';
      }
    }else if(view==="discover"){
      html='<button class="filter-chip focusable '+(!filters.tag?"selected":"")+'" data-genre="">All genres</button>';
      for(i=0;i<QUICK_GENRES.length;i++){
        g=QUICK_GENRES[i];
        html+='<button class="filter-chip focusable '+(filters.tag===g?"selected":"")+'" data-genre="'+esc(g)+'">'+esc(g)+'</button>';
      }
    }else{
      html='<div class="filter-intro">'+(view==="countries"?"COUNTRIES WITH LIVE RADIO":view==="genres"?"POPULAR STYLES AND TOPICS":view==="favorites"?"YOUR SAVED STATIONS":view==="recent"?"YOUR RECENT LISTENING":"")+'</div>';
    }
    $("filterRail").innerHTML=html;
  }
  function matchesQuery(s,q){
    if(!q)return true;
    var words=norm(q).split(/\s+/),i;
    for(i=0;i<words.length;i++){if(words[i]&&s._name.indexOf(words[i])<0)return false;}
    return true;
  }
  function getLocalResults(){
    var arr=[],i,s,q=filters.name;
    if(view==="favorites"||view==="recent"){
      arr=(view==="favorites"?state.favorites:state.recent).slice(0);
      arr=arr.map(decorate);
      if(q)arr=arr.filter(function(x){return matchesQuery(x,q);});
      return arr;
    }else{
      for(i=0;i<CATALOG.length;i++){
        s=CATALOG[i];
        if(view==="india"&&!s._india)continue;
        if(view==="india"&&filters.language&&filters.language!=="other"&&s._langs.indexOf(","+filters.language+",")<0)continue;
        if(view==="india"&&filters.language==="other"&&s._langs!==",,")continue;
        if(filters.countrycode&&s.countrycode!==filters.countrycode)continue;
        if(filters.tag&&s._tags.indexOf(","+norm(filters.tag)+",")<0)continue;
        if(!matchesQuery(s,q))continue;
        if(!s.url_resolved)continue;
        arr.push(s);
      }
    }
    if(sortMode==="name")arr.sort(function(a,b){return a.name.localeCompare(b.name);});
    else if(sortMode==="votes")arr.sort(function(a,b){return (b.votes||0)-(a.votes||0);});
    else if(sortMode==="bitrate")arr.sort(function(a,b){return (b.bitrate||0)-(a.bitrate||0);});
    else arr.sort(function(a,b){return (b.clickcount||0)-(a.clickcount||0);});
    return arr;
  }
  function renderStations(){
    var list=onlineMode?onlineStations:getLocalResults(),html="",i,s,shown;
    visibleStations=list.slice(0,shownCount);
    for(i=0;i<visibleStations.length;i++){
      s=visibleStations[i];
      html+='<div class="station-card focusable" role="button" tabindex="0" data-station-index="'+i+'" aria-label="Play '+esc(s.name)+'">';
      html+='<div class="station-art">'+esc(initials(s.name))+'</div>';
      html+='<div class="station-copy"><div class="station-name">'+esc(s.name)+'</div><div class="station-meta">'+esc(stationMeta(s)||"Live radio")+'</div></div>';
      html+='<button class="favorite-btn focusable '+(isFavourite(s.stationuuid)?"on":"")+'" data-favorite-index="'+i+'" aria-label="'+(isFavourite(s.stationuuid)?"Remove":"Add")+' '+esc(s.name)+' '+ 'favourite">'+(isFavourite(s.stationuuid)?"★":"☆")+'</button></div>';
    }
    $("stationGrid").innerHTML=html;
    $("stationGrid").hidden=false;$("collectionGrid").hidden=true;
    $("emptyState").hidden=visibleStations.length>0;
    if(!visibleStations.length){
      $("emptyState").textContent=view==="favorites"?"No favourites saved yet. Browse stations and press the star to save one.":view==="recent"?"Stations you play will appear here.":"No stations match these filters. Clear a filter or try the live directory.";
    }
    if(onlineMode){
      $("statusText").textContent=onlineStations.length+" live-directory stations loaded";
      $("sourceText").textContent="LIVE RADIO-BROWSER DIRECTORY";
      $("loadMore").hidden=!onlineHasMore;
    }else{
      $("statusText").textContent=CATALOG.length.toLocaleString()+" station catalogue · "+list.length.toLocaleString()+" matches · showing "+visibleStations.length;
      $("sourceText").textContent="SAVED CATALOGUE · "+(view==="india"?"INDIA & LANGUAGES":"LOCAL SEARCH");
      $("loadMore").hidden=visibleStations.length>=list.length;
    }
  }
  function renderCollections(){
    var items=[],i,q=norm(filters.name),html="";
    if(view==="countries"){
      items=COUNTRIES.filter(function(c){return !q||norm(c.name).indexOf(q)>=0||norm(c.code).indexOf(q)>=0;});
      for(i=0;i<items.length;i++){
        html+='<button class="collection-card focusable" data-country="'+esc(items[i].code)+'"><span class="collection-title">'+esc(items[i].name)+'</span><span class="collection-sub">'+items[i].count.toLocaleString()+' stations · '+esc(items[i].code)+'</span></button>';
      }
      $("statusText").textContent=items.length+" countries with stations in the catalogue";
      $("sourceText").textContent="SELECT A COUNTRY";
    }else{
      var byName={},all=[],candidates=QUICK_GENRES.slice(0);
      for(i=0;i<TAGS.length;i++){byName[TAGS[i].name]=TAGS[i].count;}
      for(i=0;i<candidates.length;i++){all.push({name:candidates[i],count:byName[candidates[i]]||0});}
      for(i=0;i<TAGS.length&&all.length<60;i++){
        if(candidates.indexOf(TAGS[i].name)<0&&TAGS[i].name.length<18)all.push(TAGS[i]);
      }
      items=all.filter(function(t){return !q||norm(t.name).indexOf(q)>=0;});
      items.sort(function(a,b){return b.count-a.count||a.name.localeCompare(b.name);});
      for(i=0;i<items.length;i++){
        html+='<button class="collection-card focusable" data-genre-choice="'+esc(items[i].name)+'"><span class="collection-title">'+esc(items[i].name)+'</span><span class="collection-sub">'+items[i].count.toLocaleString()+' stations</span></button>';
      }
      $("statusText").textContent=items.length+" genres and popular tags";
      $("sourceText").textContent="SELECT A GENRE";
    }
    $("collectionGrid").innerHTML=html;
    $("collectionGrid").hidden=false;$("stationGrid").hidden=true;
    $("emptyState").hidden=items.length>0;
    if(!items.length){$("emptyState").textContent="No matching categories. Try a shorter search.";}
    $("loadMore").hidden=true;
  }
  function render(){
    setHeading();renderFilterRail();
    var nav=document.querySelectorAll(".nav-item"),i;
    for(i=0;i<nav.length;i++){nav[i].className="nav-item focusable"+(nav[i].getAttribute("data-view")===view?" active":"");}
    if(view==="countries"||view==="genres")renderCollections();else renderStations();
  }
  function resetToLocal(){
    onlineMode=false;onlineStations=[];onlineOffset=0;onlineHasMore=false;requestToken++;shownCount=30;render();
  }
  function changeView(name){
    view=name;filters.countrycode="";filters.tag="";filters.language="";
    if(name==="countries"||name==="genres"){filters.name=filters.name||"";}
    resetToLocal();
    if(name==="discover")$("searchInput").value=filters.name;
  }
  function applyFilters(){
    filters.name=$("searchInput").value.replace(/^\s+|\s+$/g,"");
    resetToLocal();
  }
  function toggleFavourite(s){
    if(!s)return;
    var active=document.activeElement,focusType="",focusIndex="";
    if(active&&active.hasAttribute("data-favorite-index")){focusType="favorite";focusIndex=active.getAttribute("data-favorite-index");}
    else if(active&&active.hasAttribute("data-station-index")){focusType="station";focusIndex=active.getAttribute("data-station-index");}
    var out=[],found=false,i;
    for(i=0;i<state.favorites.length;i++){
      if(state.favorites[i].stationuuid===s.stationuuid){found=true;}else{out.push(state.favorites[i]);}
    }
    if(!found){out.unshift(s);toast("Added to favourites");}else{toast("Removed from favourites");}
    state.favorites=out;persist();render();
    if(focusType){var restore=document.querySelector('[data-'+(focusType==="favorite"?"favorite":"station")+'-index="'+focusIndex+'"]');if(restore)restore.focus();}
    if(current&&current.stationuuid===s.stationuuid){$("nowFavorite").className="now-favorite focusable"+(isFavourite(s.stationuuid)?" on":"");$("nowFavorite").textContent=isFavourite(s.stationuuid)?"★":"☆";}
  }
  function updatePlayer(){
    if(!current){$("nowName").textContent="Choose a station";$("nowMeta").textContent="Your next discovery starts here";$("nowArt").textContent="♫";$("nowFavorite").disabled=true;$("nowFavorite").textContent="☆";return;}
    $("nowName").textContent=current.name;$("nowMeta").textContent=stationMeta(current)||"Live radio station";
    $("nowArt").textContent=initials(current.name);$("nowFavorite").disabled=false;
    $("nowFavorite").textContent=isFavourite(current.stationuuid)?"★":"☆";
    $("nowFavorite").className="now-favorite focusable"+(isFavourite(current.stationuuid)?" on":"");
  }
  function remember(s){
    var out=[s],i;
    for(i=0;i<state.recent.length;i++){if(state.recent[i].stationuuid!==s.stationuuid)out.push(state.recent[i]);}
    state.recent=out.slice(0,40);state.lastStation=s;persist();
  }
  function playStation(s){
    if(!s)return;
    var url=s.url_resolved||s.url;
    if(!url){toast("This station does not have a playable stream URL");return;}
    if(current&&current.stationuuid===s.stationuuid&&isPlaying){pausePlayback();return;}
    current=decorate(s);updatePlayer();remember(current);
    audio.pause();audio.src=url;audio.load();
    $("playState").textContent="CONNECTING";$("playerDot").className="player-live-dot";
    var p;
    try{p=audio.play();}catch(e){toast("The TV could not start this stream");return;}
    if(p&&p.then){p.then(function(){isPlaying=true;syncPlayback();}).catch(function(){isPlaying=false;syncPlayback();toast("Stream unavailable. Try another station.");});}
    var focusedIndex=-1,active=document.activeElement;
    if(active&&active.hasAttribute("data-station-index"))focusedIndex=Number(active.getAttribute("data-station-index"));
    render();
    if(focusedIndex>=0){var restore=document.querySelector('[data-station-index="'+focusedIndex+'"]');if(restore)restore.focus();}
  }
  function syncPlayback(){
    $("playButton").textContent=isPlaying?"Ⅱ":"▶";
    $("playButton").setAttribute("aria-label",isPlaying?"Pause playback":"Resume playback");
    $("playState").textContent=isPlaying?"LIVE":(current?"PAUSED":"READY");
    $("playerDot").className="player-live-dot"+(isPlaying?" active":"");
  }
  function pausePlayback(){
    if(!current){if(visibleStations.length)playStation(visibleStations[0]);return;}
    if(audio.paused){var p=audio.play();if(p&&p.catch)p.catch(function(){toast("Unable to resume this station");});}
    else audio.pause();
  }
  function stopPlayback(){
    audio.pause();audio.removeAttribute("src");audio.load();isPlaying=false;syncPlayback();toast("Playback stopped");
  }
  function onlineSearch(append){
    if(view==="countries"||view==="genres"||view==="favorites"||view==="recent"){view="discover";filters.language="";filters.countrycode="";filters.tag="";}
    if(view==="india"&&!filters.language)filters.countrycode="IN";
    if(!append){onlineMode=true;onlineStations=[];onlineOffset=0;onlineHasMore=false;}
    var token=++requestToken,params={
      name:filters.name,countrycode:filters.countrycode,tag:filters.tag,language:filters.language,sort:sortMode
    };
    if(view==="india"&&filters.language==="other"){params.language="";params.countrycode="IN";}
    $("statusText").textContent="Connecting to the live radio directory…";
    $("sourceText").textContent="SEARCHING ONLINE";
    $("loadMore").textContent="LOADING…";
    RadioAPI.search(params,onlineOffset,50,function(data){
      if(token!==requestToken)return;
      var existing={},i,s;
      for(i=0;i<onlineStations.length;i++)existing[onlineStations[i].url_resolved]=true;
      for(i=0;i<data.length;i++){
        s=decorate(data[i]);
        if(s.url_resolved&&!existing[s.url_resolved]){onlineStations.push(s);existing[s.url_resolved]=true;}
      }
      onlineOffset+=data.length;onlineHasMore=data.length===50;shownCount=onlineStations.length;render();
      $("sourceText").textContent="LIVE RADIO-BROWSER DIRECTORY";
    },function(err){
      if(token!==requestToken)return;
      onlineMode=false;render();toast("Could not reach the live directory. The saved catalogue is still available.");
      $("statusText").textContent="Live search unavailable · showing saved catalogue";
    });
  }
  function loadMore(){
    if(onlineMode){onlineSearch(true);return;}
    var oldCount=visibleStations.length;
    shownCount+=30;renderStations();
    if(visibleStations.length>oldCount){var more=document.querySelector('[data-station-index="'+oldCount+'"]');if(more)more.focus();}
  }
  function randomStation(){
    var list=onlineMode?onlineStations:getLocalResults();
    if(!list.length){toast("No stations to choose from");return;}
    playStation(list[Math.floor(Math.random()*list.length)]);
  }
  function backAction(){
    var a=document.activeElement;
    if(a===$("searchInput")||a===$("sortSelect")){a.blur();focusViewNav();return;}
    if(view!=="discover"){changeView("discover");focusViewNav();return;}
    toast("Use the TV HOME button to leave Taranga Radio");
  }
  function focusViewNav(){
    var active=document.querySelector('.nav-item[data-view="'+view+'"]');
    if(active)active.focus();
  }
  function focusables(){
    var nodes=document.querySelectorAll(".focusable"),out=[],i,n,r,style;
    for(i=0;i<nodes.length;i++){
      n=nodes[i];if(n.disabled||n.getAttribute("aria-hidden")==="true")continue;
      r=n.getBoundingClientRect();style=window.getComputedStyle(n);
      if(r.width>0&&r.height>0&&style.display!=="none"&&style.visibility!=="hidden")out.push(n);
    }
    return out;
  }
  function moveFocus(direction){
    var nodes=focusables(),from=document.activeElement,i,n,fr,nr,dx,dy,primary,secondary,score,best=null,bestScore=Infinity;
    if(!from||nodes.indexOf(from)<0){if(nodes.length)nodes[0].focus();return;}
    fr=from.getBoundingClientRect();
    var fx=fr.left+fr.width/2,fy=fr.top+fr.height/2;
    for(i=0;i<nodes.length;i++){
      n=nodes[i];if(n===from)continue;nr=n.getBoundingClientRect();
      var nx=nr.left+nr.width/2,ny=nr.top+nr.height/2;
      dx=nx-fx;dy=ny-fy;
      if(direction==="left"&&dx>=-2)continue;
      if(direction==="right"&&dx<=2)continue;
      if(direction==="up"&&dy>=-2)continue;
      if(direction==="down"&&dy<=2)continue;
      primary=(direction==="left"||direction==="right")?Math.abs(dx):Math.abs(dy);
      secondary=(direction==="left"||direction==="right")?Math.abs(dy):Math.abs(dx);
      score=primary+secondary*1.65;
      if(score<bestScore){bestScore=score;best=n;}
    }
    if(best){best.focus();try{best.scrollIntoView(false);}catch(e){}}
  }
  function remoteKey(e){
    var k=e.keyCode||e.which,tag=(document.activeElement&&document.activeElement.tagName)||"";
    if(k===461||(k===8&&tag!=="INPUT"&&tag!=="TEXTAREA")){e.preventDefault();backAction();return;}
    if(k===37||k===38||k===39||k===40){
      var el=document.activeElement;
      // Search box: left/right move the text cursor until it reaches an end. Sort menu: up/down change the option.
      if(tag==="INPUT"&&((k===37&&el.selectionStart>0)||(k===39&&el.selectionEnd<el.value.length)))return;
      if(tag==="SELECT"&&(k===38||k===40))return;
      e.preventDefault();
      moveFocus(k===37?"left":k===38?"up":k===39?"right":"down");return;
    }
    if(k===403){e.preventDefault();if(current)toggleFavourite(current);else toast("Play a station first");return;}
    if(k===404){e.preventDefault();changeView("favorites");focusViewNav();return;}
    if(k===405||k===415||k===19||k===179){e.preventDefault();pausePlayback();return;}
    if(k===406){e.preventDefault();randomStation();return;}
    if(k===413){e.preventDefault();stopPlayback();return;}
    if(k===13&&document.activeElement&&document.activeElement.classList.contains("station-card")){e.preventDefault();document.activeElement.click();}
  }
  document.addEventListener("keydown",remoteKey,false);
  var navButtons=document.querySelectorAll(".nav-item");
  for(var n=0;n<navButtons.length;n++){
    navButtons[n].addEventListener("click",function(){changeView(this.getAttribute("data-view"));});
  }
  $("filterRail").addEventListener("click",function(e){
    var t=e.target,kind="",value="";
    while(t&&t!==this){
      if(t.hasAttribute("data-language")){kind="language";value=t.getAttribute("data-language");break;}
      if(t.hasAttribute("data-genre")){kind="genre";value=t.getAttribute("data-genre");break;}
      t=t.parentNode;
    }
    if(!kind)return;
    if(kind==="language")filters.language=value;
    if(kind==="genre")filters.tag=value;
    resetToLocal();
    var chips=document.querySelectorAll("#filterRail button"),i;
    for(i=0;i<chips.length;i++){
      if((kind==="language"&&chips[i].getAttribute("data-language")===value)||(kind==="genre"&&chips[i].getAttribute("data-genre")===value)){chips[i].focus();break;}
    }
  });
  $("stationGrid").addEventListener("click",function(e){
    var t=e.target,star=null,card=null;
    while(t&&t!==this&&!star&&!card){if(t.hasAttribute("data-favorite-index"))star=t;else if(t.hasAttribute("data-station-index"))card=t;else t=t.parentNode;}
    if(star){var fi=Number(star.getAttribute("data-favorite-index"));toggleFavourite(visibleStations[fi]);return;}
    if(card){var ci=Number(card.getAttribute("data-station-index"));playStation(visibleStations[ci]);}
  });
  $("collectionGrid").addEventListener("click",function(e){
    var t=e.target;
    while(t&&t!==this&&!t.hasAttribute("data-country")&&!t.hasAttribute("data-genre-choice"))t=t.parentNode;
    if(!t||t===this)return;
    if(t.hasAttribute("data-country")){filters.countrycode=t.getAttribute("data-country");filters.tag="";view="discover";filters.language="";resetToLocal();}
    else{filters.tag=t.getAttribute("data-genre-choice");filters.countrycode="";view="discover";resetToLocal();}
  });
  $("searchInput").addEventListener("input",function(){
    filters.name=this.value.replace(/^\s+|\s+$/g,"");resetToLocal();
  });
  $("searchInput").addEventListener("keydown",function(e){if(e.keyCode===13){this.blur();applyFilters();}});
  $("clearSearch").addEventListener("click",function(){
    filters.name="";filters.countrycode="";filters.tag="";filters.language="";$("searchInput").value="";view="discover";resetToLocal();focusViewNav();
  });
  $("sortSelect").addEventListener("change",function(){sortMode=this.value;resetToLocal();});
  $("onlineSearch").addEventListener("click",function(){onlineSearch(false);});
  $("loadMore").addEventListener("click",loadMore);
  $("playButton").addEventListener("click",pausePlayback);
  $("stopButton").addEventListener("click",stopPlayback);
  $("nowFavorite").addEventListener("click",function(){if(current)toggleFavourite(current);});
  audio.addEventListener("playing",function(){isPlaying=true;syncPlayback();});
  audio.addEventListener("pause",function(){isPlaying=false;syncPlayback();});
  audio.addEventListener("error",function(){isPlaying=false;syncPlayback();if(current)toast("Stream unavailable. Try another station.");});
  if(current===null&&state.lastStation){current=decorate(state.lastStation);updatePlayer();syncPlayback();}
  RadioAPI.loadCatalog("data/stations.json",function(doc){
    CATALOG=decodeCatalog(doc);buildIndexes();$("statusText").textContent="Your station catalogue is ready";
    $("sourceText").textContent="CATALOGUE UPDATED "+text(doc.updated||"").slice(0,10);
    render();
    var start=document.querySelector('.nav-item[data-view="discover"]');if(start)start.focus();
  },function(err){
    $("statusText").textContent="Saved catalogue unavailable · live directory can still be searched";
    $("sourceText").textContent="ONLINE MODE";
    $("stationCount").textContent="LIVE";
    render();onlineSearch(false);
    var start=document.querySelector('.nav-item[data-view="discover"]');if(start)start.focus();
  });
  $("sortSelect").value=sortMode;
  $("searchInput").value=filters.name;
  syncPlayback();updatePlayer();
})();