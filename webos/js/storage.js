(function(){
  var KEY="taranga-radio-tv-v2";
  var OLD="taranga-webos-v1";
  function parse(key){try{return JSON.parse(localStorage.getItem(key)||"null");}catch(e){return null;}}
  function clean(v){
    v=v||{};
    return {
      favorites:Array.isArray(v.favorites)?v.favorites:[],
      recent:Array.isArray(v.recent)?v.recent:[],
      volume:typeof v.volume==="number"?v.volume:0.85,
      lastStation:v.lastStation||null
    };
  }
  window.Store={
    read:function(){return clean(parse(KEY)||parse(OLD));},
    write:function(v){try{localStorage.setItem(KEY,JSON.stringify(clean(v)));}catch(e){}}
  };
})();