var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
{
  let emptyMsg2 = function() {
    var _a;
    const f = [];
    if ($("q").value.trim()) f.push("search “" + esc($("q").value.trim()) + "”");
    if ($("country").value) f.push("country " + esc(((_a = $("country").selectedOptions[0]) == null ? void 0 : _a.text.replace(/\s*\(\d+\)$/, "")) || $("country").value));
    if ($("tag").value) f.push("genre “" + esc($("tag").value) + "”");
    if (!f.length) return LOCAL && !live ? "No stations in the saved list." : "No stations found.";
    return "No stations match " + f.join(", ") + (tab === "india" ? " in this language" : "") + '.<br><button class="more" id="clearF" style="margin-top:14px">Clear filters</button>';
  }, render2 = function() {
    const list = isList(tab) ? results : tab === "favs" ? favs : recent;
    $("list").innerHTML = list.length ? list.map((s, i) => '\n    <div class="st'.concat(current && current.stationuuid === s.stationuuid ? " playing" : "", '" data-i="').concat(i, '" role="button" tabindex="0" aria-label="Play ').concat(esc(s.name), '">\n      <div class="ic">').concat(iconHtml(s), '</div>\n      <div><div class="nm">').concat(esc(s.name.trim()), '</div><div class="sub">').concat(esc(subline(s)), '</div></div>\n      <button class="star').concat(isFav(s.stationuuid) ? " on" : "", '" data-f="').concat(i, '" aria-label="').concat(isFav(s.stationuuid) ? "Remove from" : "Add to", ' favourites">').concat(STAR, "</button>\n    </div>")).join("") : '<div class="empty">'.concat(tab === "favs" ? "No favourites yet. Press the red button on any station to save it here." : tab === "recent" ? "Stations you play will show up here." : emptyMsg2(), "</div>");
    $("list").querySelectorAll("img").forEach((img) => img.onerror = () => {
      img.parentNode.textContent = img.dataset.i;
    });
    $("list").dataset.src = tab;
  }, currentList2 = function() {
    return isList(tab) ? results : tab === "favs" ? favs : recent;
  }, reobserve2 = function() {
    moreObserver.unobserve($("more"));
    moreObserver.observe($("more"));
  }, syncOnline2 = function() {
    $("online").hidden = !(LOCAL && !live && isList(tab) && filtersOn() && !hasMore);
  }, localSearch2 = function(append) {
    if (!append) {
      const words = norm($("q").value.trim()).split(/\s+/).filter(Boolean);
      const cc = $("country").value, tg = norm($("tag").value);
      const inLang = (st) => lang === "all" ? st._india : lang === "other" ? st._india && st._l === ",," : st._l.includes("," + lang + ",");
      view = LOCAL.filter((st) => (tab !== "india" || inLang(st)) && (!cc || st.countrycode === cc) && (!tg || st._t.includes("," + tg + ",")) && words.every((w) => st._n.includes(w)));
      const k = $("sort").value;
      if (k === "name") view.sort((a, b) => a.name.localeCompare(b.name));
      else view.sort((a, b) => (b[k] || 0) - (a[k] || 0));
      results = [];
    }
    results = view.slice(0, results.length + PAGE);
    hasMore = results.length < view.length;
    $("more").hidden = !hasMore || !isList(tab);
    if (isList(tab)) render2();
    syncOnline2();
    reobserve2();
  }, newSearch2 = function() {
    live = false;
    if (!isList(tab)) showTab2("browse");
    search();
  }, setStatus2 = function(text, playing) {
    clearTimeout(slowTimer);
    const waiting = text === WAIT_MSG;
    $("status").innerHTML = (playing ? '<span class="eq"><i></i><i></i><i></i></span>' : "") + esc(text);
    $("playIcon").innerHTML = playing || waiting ? ICON_PAUSE : ICON_PLAY;
    $("play").setAttribute("aria-label", playing ? "Pause" : "Play");
    if (waiting) slowTimer = setTimeout(() => setStatus2(SLOW_MSG), 15e3);
  }, loadHlsJs2 = function() {
    if (window.Hls) return Promise.resolve();
    return new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js";
      s.onload = ok;
      s.onerror = fail;
      document.head.appendChild(s);
    });
  }, toggle2 = function() {
    if (!current) return;
    if (audio.paused || !audio.src && !hls) play(current);
    else {
      audio.pause();
    }
  }, stop2 = function() {
    audio.pause();
  }, toggleFav2 = function(s) {
    favs = isFav(s.stationuuid) ? favs.filter((f) => f.stationuuid !== s.stationuuid) : [slim(s), ...favs];
    store.set("favs", favs);
    syncFavNow2();
    render2();
  }, syncFavNow2 = function() {
    const on = current && isFav(current.stationuuid);
    $("favNow").classList.toggle("on", !!on);
    $("favNow").setAttribute("aria-label", on ? "Remove from favourites" : "Add to favourites");
  }, showTab2 = function(name) {
    tab = name;
    ["browse", "india", "favs", "recent"].forEach((n) => $("t-" + n).setAttribute("aria-selected", n === name));
    $("langs").hidden = name !== "india";
    $("chips").hidden = name === "india";
    if (name === "india") syncLangs2();
    if (isList(name) && (lastList !== name || results.length === 0)) {
      lastList = name;
      live = false;
      search();
      return;
    }
    $("more").hidden = !isList(name) || !hasMore;
    if (typeof syncOnline2 === "function") syncOnline2();
    render2();
  }, syncLangs2 = function() {
    $("langs").innerHTML = LANGS.filter(([k]) => !LOCAL || langCount[k]).map(([k, label]) => '<button data-l="'.concat(k, '" class="').concat(lang === k ? "on" : "", '">').concat(esc(label)).concat(LOCAL ? "<small>".concat(langCount[k], "</small>") : "", "</button>")).join("");
  }, syncChips2 = function() {
    $("chips").innerHTML = GENRES.map((g) => '<button data-g="'.concat(esc(g), '" class="').concat($("tag").value === g ? "on" : "", '">').concat(esc(g), "</button>")).join("");
  };
  var emptyMsg = emptyMsg2, render = render2, currentList = currentList2, reobserve = reobserve2, syncOnline = syncOnline2, localSearch = localSearch2, newSearch = newSearch2, setStatus = setStatus2, loadHlsJs = loadHlsJs2, toggle = toggle2, stop = stop2, toggleFav = toggleFav2, syncFavNow = syncFavNow2, showTab = showTab2, syncLangs = syncLangs2, syncChips = syncChips2;
  const SERVERS = ["https://de1.api.radio-browser.info", "https://de2.api.radio-browser.info", "https://fi1.api.radio-browser.info"];
  const PAGE = 40;
  const LANGS = [
    ["all", "All"],
    ["hindi", "Hindi"],
    ["tamil", "Tamil"],
    ["malayalam", "Malayalam"],
    ["telugu", "Telugu"],
    ["kannada", "Kannada"],
    ["bengali", "Bengali"],
    ["marathi", "Marathi"],
    ["punjabi", "Punjabi"],
    ["urdu", "Urdu"],
    ["gujarati", "Gujarati"],
    ["odia", "Odia"],
    ["bhojpuri", "Bhojpuri"],
    ["sanskrit", "Sanskrit"],
    ["konkani", "Konkani"],
    ["assamese", "Assamese"],
    ["kashmiri", "Kashmiri"],
    ["nepali", "Nepali"],
    ["sindhi", "Sindhi"],
    ["other", "Other Indian"]
  ];
  const LANG_ALIAS = { bangla: "bengali", oriya: "odia" };
  const INDIAN = LANGS.map((l) => l[0]).filter((k) => k !== "all" && k !== "other");
  const isList = (n) => n === "browse" || n === "india";
  const GENRES = ["pop", "rock", "news", "jazz", "classical", "dance", "hits", "80s", "90s", "talk", "bollywood", "lofi", "chillout", "country", "hip hop", "christmas"];
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s != null ? s : "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const store = {
    get(k, d) {
      var _a;
      try {
        return (_a = JSON.parse(localStorage.getItem("radio." + k))) != null ? _a : d;
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("radio." + k, JSON.stringify(v));
      } catch (e) {
      }
    }
  };
  const ICON_PLAY = '<path d="M8 5v14l11-7z"/>', ICON_PAUSE = '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>';
  const audio = $("audio");
  let favs = store.get("favs", []), recent = store.get("recent", []);
  let lang = store.get("lang", "all"), langCount = {};
  let tab = "browse", offset = 0, hasMore = false, results = [], current = null, hls = null, reqId = 0;
  let server = 0;
  function api(path) {
    return __async(this, null, function* () {
      for (let i = 0; i < SERVERS.length; i++) {
        const base = SERVERS[(server + i) % SERVERS.length];
        try {
          const r = yield Promise.race([fetch(base + path), new Promise((ok, fail) => setTimeout(fail, 1e4))]);
          if (!r.ok) throw new Error(r.status);
          server = (server + i) % SERVERS.length;
          return yield r.json();
        } catch (e) {
        }
      }
      throw new Error("All radio servers unreachable");
    });
  }
  const slim = (s) => ({ stationuuid: s.stationuuid, name: s.name, url: s.url, url_resolved: s.url_resolved, favicon: s.favicon, country: s.country, countrycode: s.countrycode, tags: s.tags, codec: s.codec, bitrate: s.bitrate, hls: s.hls });
  const initials = (n) => esc((String(n).trim().match(/[A-Za-z0-9\u00C0-\u024F\u0900-\u0D7F]/g) || ["♪"]).slice(0, 2).join("").toUpperCase());
  const iconHtml = (s) => s.favicon && /^https?:/.test(s.favicon) ? '<img src="'.concat(esc(s.favicon), '" alt="" loading="lazy" referrerpolicy="no-referrer" data-i="').concat(initials(s.name), '">') : initials(s.name);
  const subline = (s) => [s.country || s.countrycode, (s.tags || "").split(",").slice(0, 2).join(", "), s.codec && s.codec + (s.bitrate ? " " + s.bitrate + "k" : "")].filter(Boolean).join(" · ");
  const isFav = (id) => favs.some((f) => f.stationuuid === id);
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 17.3 6.2 21l1.6-6.6L2.6 10l6.8-.6L12 3l2.6 6.4 6.8.6-5.2 4.4 1.6 6.6z"/></svg>';
  const SECURE = location.protocol === "https:";
  let busy = false, LOCAL = null, localUpdated = null, view = [], live = false;
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const filtersOn = () => !!($("q").value.trim() || $("country").value || $("tag").value);
  function loadLocal() {
    return __async(this, null, function* () {
      const d = yield new Promise((ok, fail) => {
        const x = new XMLHttpRequest();
        x.open("GET", "stations.json");
        x.onload = () => {
          try {
            ok(JSON.parse(x.responseText));
          } catch (e) {
            fail(e);
          }
        };
        x.onerror = fail;
        x.send();
      });
      LOCAL = d.stations.map((row) => {
        const st = {};
        d.fields.forEach((k, i) => st[k] = row[i]);
        st._n = norm(st.name);
        st._t = "," + norm(st.tags).split(",").map((x) => x.trim()).join(",") + ",";
        st._l = "," + norm(st.language).split(",").map((x) => LANG_ALIAS[x.trim()] || x.trim()).join(",") + ",";
        st._india = st.countrycode === "IN" || INDIAN.some((k) => st._l.includes("," + k + ","));
        return st;
      });
      localUpdated = new Date(d.updated);
      langCount = { all: 0, other: 0 };
      for (const st of LOCAL) {
        if (!st._india) continue;
        langCount.all++;
        if (st._l === ",,") langCount.other++;
        for (const k of INDIAN) if (st._l.includes("," + k + ",")) langCount[k] = (langCount[k] || 0) + 1;
      }
    });
  }
  function search(append) {
    return __async(this, null, function* () {
      store.set("filters", { q: $("q").value.trim(), country: $("country").value, tag: $("tag").value, sort: $("sort").value });
      if (LOCAL && !live) return localSearch2(append);
      if (!append) {
        offset = 0;
        results = [];
        hasMore = false;
      } else if (busy || !hasMore) return;
      const q = $("q").value.trim(), cc = $("country").value, tg = $("tag").value;
      const p = new URLSearchParams({ limit: PAGE, offset, hidebroken: "true", order: $("sort").value, reverse: $("sort").value === "name" ? "false" : "true" });
      const useSearch = filtersOn() || tab === "india";
      if (useSearch) {
        if (SECURE) p.set("is_https", "true");
        if (tab === "india") {
          if (lang !== "all" && lang !== "other") p.set("language", lang);
          else if (!cc) p.set("countrycode", "IN");
        }
        if (q) p.set("name", q);
        if (cc) p.set("countrycode", cc);
        if (tg) {
          p.set("tag", tg);
          p.set("tagExact", "true");
        }
      }
      const path = (useSearch ? "/json/stations/search?" : "/json/stations?") + p;
      const my = ++reqId;
      busy = true;
      if (!append) $("list").innerHTML = '<div class="empty">Searching all stations online…</div>';
      $("more").textContent = "Loading…";
      try {
        const data = yield api(path);
        if (my !== reqId) return;
        const seen = new Set(results.map((st) => st.url_resolved));
        results = results.concat(data.filter((st) => st.url_resolved && !(SECURE && !/^https:/.test(st.url_resolved) && !/^https:/.test(st.url))).filter((st) => !seen.has(st.url_resolved) && seen.add(st.url_resolved)).map(slim));
        offset += PAGE;
        hasMore = data.length === PAGE;
        $("more").hidden = !hasMore || !isList(tab);
        if (isList(tab)) render2();
      } catch (e) {
        if (my === reqId) $("list").innerHTML = '<div class="empty">Couldn\'t reach the radio directory. Check your internet connection and try again.</div>';
      } finally {
        if (my === reqId) {
          busy = false;
          $("more").textContent = "Load more";
          syncOnline2();
          reobserve2();
        }
      }
    });
  }
  const moreObserver = new IntersectionObserver((es) => {
    if (es[0].isIntersecting && isList(tab)) search(true);
  }, { rootMargin: "400px" });
  moreObserver.observe($("more"));
  const WAIT_MSG = "Buffering… please wait a few seconds.";
  const SLOW_MSG = "Taking longer than usual. Check your internet or try another station.";
  let slowTimer = null;
  function startStream(url, isHls) {
    return __async(this, null, function* () {
      if (hls) {
        hls.destroy();
        hls = null;
      }
      if (isHls && !audio.canPlayType("application/vnd.apple.mpegurl")) {
        yield loadHlsJs2();
        hls = new Hls();
        hls.loadSource(url);
        hls.attachMedia(audio);
      } else {
        audio.src = url;
      }
      yield audio.play();
    });
  }
  function play(s) {
    return __async(this, null, function* () {
      current = s;
      $("now").textContent = s.name.trim();
      $("meta").textContent = subline(s) || "Live radio";
      $("logo").innerHTML = iconHtml(s);
      const li = $("logo").querySelector("img");
      if (li) li.onerror = () => {
        $("logo").textContent = li.dataset.i;
      };
      $("play").disabled = false;
      $("favNow").disabled = false;
      syncFavNow2();
      setStatus2(WAIT_MSG);
      render2();
      document.title = s.name.trim() + " · Taranga Radio";
      recent = [slim(s), ...recent.filter((r) => r.stationuuid !== s.stationuuid)].slice(0, 30);
      store.set("recent", recent);
      store.set("last", slim(s));
      api("/json/url/" + encodeURIComponent(s.stationuuid)).catch(() => {
      });
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: s.name.trim(), artist: subline(s) || "Live radio", artwork: s.favicon ? [{ src: s.favicon, sizes: "512x512" }] : [] });
      }
      const urls = [...new Set([s.url_resolved, s.url].filter(Boolean))];
      if (location.protocol === "https:" && urls.every((u) => u.startsWith("http:"))) {
        setStatus2("This station only streams over http, which browsers block on secure pages.");
        return;
      }
      for (const u of urls) {
        if (current !== s) return;
        try {
          yield startStream(u, s.hls == 1 || /\.m3u8(\?|$)/i.test(u));
          return;
        } catch (e) {
          if (e.name === "NotAllowedError") {
            setStatus2("Press play to start");
            return;
          }
        }
      }
      if (current === s) setStatus2("This station isn't responding. Try another one.");
    });
  }
  audio.addEventListener("playing", () => setStatus2("Live", true));
  audio.addEventListener("waiting", () => setStatus2(WAIT_MSG));
  audio.addEventListener("pause", () => setStatus2("Paused"));
  audio.addEventListener("error", () => {
    if (current && !hls) setStatus2("This station isn't responding. Try another one.");
  });
  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => current && play(current));
    navigator.mediaSession.setActionHandler("pause", stop2);
    navigator.mediaSession.setActionHandler("stop", stop2);
  }
  $("list").addEventListener("click", (e) => {
    if (e.target.id === "clearF") {
      $("q").value = "";
      $("country").value = "";
      $("tag").value = "";
      syncChips2();
      newSearch2();
      return;
    }
    const list = currentList2();
    const f = e.target.closest("[data-f]");
    if (f) {
      e.stopPropagation();
      toggleFav2(list[f.dataset.f]);
      return;
    }
    const row = e.target.closest(".st");
    if (row) play(list[row.dataset.i]);
  });
  $("list").addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("st")) {
      e.preventDefault();
      play(currentList2()[e.target.dataset.i]);
    }
  });
  $("play").onclick = toggle2;
  $("favNow").onclick = () => current && toggleFav2(current);
  $("volume").oninput = () => {
    audio.volume = +$("volume").value;
    store.set("volume", audio.volume);
  };
  $("more").onclick = () => search(true);
  $("online").onclick = () => {
    live = true;
    $("online").hidden = true;
    search();
  };
  let t;
  $("q").oninput = () => {
    clearTimeout(t);
    t = setTimeout(newSearch2, 200);
  };
  ["country", "tag", "sort"].forEach((id) => $(id).onchange = () => {
    syncChips2();
    newSearch2();
  });
  let lastList = "browse";
  ["browse", "india", "favs", "recent"].forEach((n) => $("t-" + n).onclick = () => showTab2(n));
  $("langs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-l]");
    if (!b) return;
    lang = b.dataset.l;
    store.set("lang", lang);
    syncLangs2();
    newSearch2();
  });
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]");
    if (!b) return;
    const g = b.dataset.g;
    if (![...$("tag").options].some((o) => o.value === g)) $("tag").add(new Option(g, g));
    $("tag").value = $("tag").value === g ? "" : g;
    syncChips2();
    newSearch2();
  });
  function init() {
    return __async(this, null, function* () {
      const saved = store.get("filters", {});
      $("q").value = saved.q || "";
      if (saved.sort) $("sort").value = saved.sort;
      audio.volume = $("volume").value = store.get("volume", 0.8);
      syncChips2();
      const last = store.get("last", null);
      if (last) {
        current = last;
        $("now").textContent = last.name.trim();
        $("meta").textContent = subline(last);
        $("logo").innerHTML = iconHtml(last);
        const li = $("logo").querySelector("img");
        if (li) li.onerror = () => {
          $("logo").textContent = li.dataset.i;
        };
        $("play").disabled = false;
        $("favNow").disabled = false;
        syncFavNow2();
        setStatus2("Press play to resume");
      }
      $("list").innerHTML = '<div class="empty">Loading stations…</div>';
      let countries, tags;
      try {
        yield loadLocal();
        const cmap = /* @__PURE__ */ new Map(), tmap = /* @__PURE__ */ new Map();
        for (const st of LOCAL) {
          if (st.countrycode) {
            const c = cmap.get(st.countrycode) || { name: st.country || st.countrycode, n: 0 };
            c.n++;
            cmap.set(st.countrycode, c);
          }
          for (const tg of new Set(norm(st.tags).split(",").map((x) => x.trim()).filter((x) => x && x.length < 30))) tmap.set(tg, (tmap.get(tg) || 0) + 1);
        }
        countries = [...cmap].map(([iso, c]) => ({ iso_3166_1: iso, name: c.name, stationcount: c.n })).sort((a, b) => a.name.localeCompare(b.name));
        tags = [...tmap].map(([name, n]) => ({ name, stationcount: n })).sort((a, b) => b.stationcount - a.stationcount).slice(0, 150);
        $("stats").textContent = LOCAL.length.toLocaleString() + " stations · updated " + localUpdated.toLocaleDateString(void 0, { day: "numeric", month: "short" });
      } catch (e) {
        LOCAL = null;
        const stats = yield api("/json/stats").catch(() => null);
        [countries, tags] = yield Promise.all([
          api("/json/countries?order=name&hidebroken=true").catch(() => []),
          api("/json/tags?order=stationcount&reverse=true&limit=150&hidebroken=true").catch(() => [])
        ]);
        $("stats").textContent = stats ? stats.stations.toLocaleString() + " stations" : "";
      }
      $("country").innerHTML = '<option value="">All countries</option>' + countries.filter((c) => c.iso_3166_1 && c.stationcount > 0).map((c) => '<option value="'.concat(esc(c.iso_3166_1), '">').concat(esc(c.name), " (").concat(c.stationcount, ")</option>")).join("");
      $("tag").innerHTML = '<option value="">All genres</option>' + tags.filter((x) => x.name && x.name.length < 30).map((x) => '<option value="'.concat(esc(x.name), '">').concat(esc(x.name), " (").concat(x.stationcount, ")</option>")).join("");
      if (saved.country) $("country").value = saved.country;
      if (saved.tag) {
        if (![...$("tag").options].some((o) => o.value === saved.tag)) $("tag").add(new Option(saved.tag, saved.tag));
        $("tag").value = saved.tag;
      }
      syncChips2();
      search();
    });
  }
  init();
}
