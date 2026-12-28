(function(){
  var servers=[
    "https://de1.api.radio-browser.info",
    "https://de2.api.radio-browser.info",
    "https://fi1.api.radio-browser.info"
  ];
  var serverIndex=0;
  function encode(params){
    var bits=[],k;
    for(k in params){if(params.hasOwnProperty(k)&&params[k]!==""&&params[k]!==null&&params[k]!==undefined){bits.push(encodeURIComponent(k)+"="+encodeURIComponent(String(params[k])));}}
    return bits.join("&");
  }
  function request(path,success,failure,attempt){
    attempt=attempt||0;
    var base=servers[(serverIndex+attempt)%servers.length];
    var xhr=new XMLHttpRequest();
    xhr.open("GET",base+path,true);
    xhr.timeout=12000;
    xhr.setRequestHeader("Accept","application/json");
    xhr.onreadystatechange=function(){
      if(xhr.readyState!==4)return;
      if(xhr.status>=200&&xhr.status<300){
        try{serverIndex=(serverIndex+attempt)%servers.length;success(JSON.parse(xhr.responseText));}
        catch(e){next(e);}
      }else{next(new Error("Radio directory returned "+xhr.status));}
    };
    xhr.onerror=function(){next(new Error("Network error"));};
    xhr.ontimeout=function(){next(new Error("Radio directory timed out"));};
    var completed=false;
    function next(err){if(completed)return;completed=true;if(attempt+1<servers.length){request(path,success,failure,attempt+1);}else if(failure){failure(err);}}
    try{xhr.send();}catch(e){next(e);}
  }
  window.RadioAPI={
    loadCatalog:function(path,success,failure){requestCatalog(path,success,failure);},
    search:function(filters,offset,limit,success,failure){
      var params={limit:limit||50,offset:offset||0,hidebroken:"true",order:filters.sort||"clickcount",reverse:filters.sort==="name"?"false":"true"};
      if(filters.name)params.name=filters.name;
      if(filters.countrycode)params.countrycode=filters.countrycode;
      if(filters.tag){params.tag=filters.tag;params.tagExact="true";}
      if(filters.language)params.language=filters.language;
      var filtered=!!(filters.name||filters.countrycode||filters.tag||filters.language);
      var path="/json/"+(filtered?"stations/search?":"stations?")+encode(params);
      request(path,success,failure,0);
    }
  };
  function requestCatalog(path,success,failure){
    var xhr=new XMLHttpRequest();
    xhr.open("GET",path,true);
    xhr.timeout=20000;
    xhr.onreadystatechange=function(){
      if(xhr.readyState!==4)return;
      if(xhr.status>=200&&xhr.status<300){
        try{success(JSON.parse(xhr.responseText));}catch(e){if(failure)failure(e);}
      }else if(failure){failure(new Error("Local station catalogue could not be read ("+xhr.status+")"));}
    };
    xhr.onerror=function(){if(failure)failure(new Error("Local station catalogue could not be loaded"));};
    xhr.ontimeout=function(){if(failure)failure(new Error("Local station catalogue timed out"));};
    try{xhr.send();}catch(e){if(failure)failure(e);}
  }
})();