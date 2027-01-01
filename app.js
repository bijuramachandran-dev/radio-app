{
const SERVERS = ['https://de1.api.radio-browser.info','https://de2.api.radio-browser.info','https://fi1.api.radio-browser.info'];
const PAGE = 40;
// Indian languages tab: [key, label]; keys match radio-browser's language names
const LANGS = [['all','All'],['hindi','Hindi'],['tamil','Tamil'],['malayalam','Malayalam'],['telugu','Telugu'],['kannada','Kannada'],
  ['bengali','Bengali'],['marathi','Marathi'],['punjabi','Punjabi'],['urdu','Urdu'],['gujarati','Gujarati'],['odia','Odia'],
  ['bhojpuri','Bhojpuri'],['sanskrit','Sanskrit'],['konkani','Konkani'],['assamese','Assamese'],['kashmiri','Kashmiri'],
  ['nepali','Nepali'],['sindhi','Sindhi'],['other','Other Indian']];
const {INDIAN, norm, languages, prepare, inLanguage, matches, isBlocked} = Filters;
const isList = n => n === 'browse' || n === 'india';
const GENRES = ['pop','rock','news','jazz','classical','dance','hits','80s','90s','talk','bollywood','lofi','chillout','country','hip hop','christmas'];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d){ try { return JSON.parse(localStorage.getItem('radio.'+k)) ?? d } catch { return d } },
  set(k, v){ try { localStorage.setItem('radio.'+k, JSON.stringify(v)) } catch {} }
};
const ICON_PLAY = '<path d="M8 5v14l11-7z"/>', ICON_PAUSE = '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>';
const audio = $('audio');
let favs = store.get('favs', []), recent = store.get('recent', []);
let lang = store.get('lang', 'all'), langCount = {};
let tab = 'browse', offset = 0, hasMore = false, results = [], current = null, hls = null, reqId = 0;

// ---- API with server fallback ----
let server = 0;
async function api(path){
  for (let i = 0; i < SERVERS.length; i++){
    const base = SERVERS[(server + i) % SERVERS.length];
    try {
      const r = await fetch(base + path, {signal: AbortSignal.timeout(10000)});
      if (!r.ok) throw new Error(r.status);
      server = (server + i) % SERVERS.length;
      return await r.json();
    } catch (e) { /* try next server */ }
  }
  throw new Error('All radio servers unreachable');
}
const slim = s => ({stationuuid:s.stationuuid,name:s.name,url:s.url,url_resolved:s.url_resolved,favicon:s.favicon,language:s.language,country:s.country,countrycode:s.countrycode,tags:s.tags,codec:s.codec,bitrate:s.bitrate,hls:s.hls});

// ---- rendering ----
const initials = n => esc((String(n).trim().match(/[\p{L}\p{N}]/gu) || ['♪']).slice(0,2).join('').toUpperCase());
// Logos come only from our own saved copies (icons/stations), never from the address in the
// station directory, which anyone can edit. Stations without a saved copy show initials.
let LOGOS = new Set();
const logoPath = s => LOGOS.has(s.stationuuid) ? 'icons/stations/' + s.stationuuid + '.webp' : '';
const iconHtml = s => logoPath(s)
  ? `<img src="${logoPath(s)}" alt="" loading="lazy" data-i="${initials(s.name)}">` : initials(s.name);
// The saved list is already cleaned of blocked stations. Live directory results, favourites,
// recently played and the last station are cleaned here. Nothing is deleted from the device,
// so a station comes back if you unblock it.
let BLOCKED = [];
const allowed = s => !isBlocked(s, BLOCKED);
const blockedList = fetch('extra_stations.json').then(r => r.json()).then(d => BLOCKED = d.blocked || []).catch(() => BLOCKED);
async function loadLogos(){
  try { LOGOS = new Set(await (await fetch('icons/stations/index.json')).json()); } catch {}
}
const titleCase = w => w.replace(/^./, c => c.toUpperCase());
// the language being browsed, and how many others the station lists
function langNote(s){
  const all = languages(s);
  if (tab !== 'india' || !all.length) return '';
  const first = all.includes(lang) ? lang : all[0];
  return titleCase(first) + (all.length > 1 ? ' +' + (all.length - 1) + ' more' : '');
}
// the selected genre goes first, so a match is visible on the card
function tagNote(s){
  const tags = (s.tags||'').split(','), g = norm($('tag').value);
  return tags.sort((a, b) => (norm(b).trim() === g) - (norm(a).trim() === g)).slice(0,2).join(', ');
}
const subline = s => [langNote(s), s.country || s.countrycode, tagNote(s), s.codec && (s.codec + (s.bitrate ? ' ' + s.bitrate + 'k' : ''))].filter(Boolean).join(' · ');
const isFav = id => favs.some(f => f.stationuuid === id);
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 17.3 6.2 21l1.6-6.6L2.6 10l6.8-.6L12 3l2.6 6.4 6.8.6-5.2 4.4 1.6 6.6z"/></svg>';

// explain an empty result: name the active filters and offer to clear them
function emptyMsg(){
  const f = [];
  if ($('q').value.trim()) f.push('search “' + esc($('q').value.trim()) + '”');
  if ($('country').value) f.push('country ' + esc($('country').selectedOptions[0]?.text.replace(/\s*\(\d+\)$/, '') || $('country').value));
  if ($('tag').value) f.push('genre “' + esc($('tag').value) + '”');
  if (!f.length) return LOCAL && !live ? 'No stations in the saved list.' : 'No stations found.';
  return 'No stations match ' + f.join(', ') + (tab === 'india' ? ' in this language' : '') +
    '.<br><button class="more" id="clearF" style="margin-top:14px">Clear filters</button>';
}
function render(){
  const list = currentList();
  $('list').innerHTML = list.length ? list.map((s, i) => `
    <div class="st${current && current.stationuuid === s.stationuuid ? ' playing' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="Play ${esc(s.name)}">
      <div class="ic">${iconHtml(s)}</div>
      <div><div class="nm">${esc(s.name.trim())}</div><div class="sub">${esc(subline(s))}</div></div>
      <button class="star${isFav(s.stationuuid) ? ' on' : ''}" data-f="${i}" aria-label="${isFav(s.stationuuid) ? 'Remove from' : 'Add to'} favourites">${STAR}</button>
    </div>`).join('')
    : `<div class="empty">${tab === 'favs' ? 'No favourites yet. Tap the star on any station to save it here.' : tab === 'recent' ? 'Stations you play will show up here.' : emptyMsg()}</div>`;
  $('list').querySelectorAll('img').forEach(img => img.onerror = () => { img.parentNode.textContent = img.dataset.i });
  $('list').dataset.src = tab;
}
function currentList(){ return isList(tab) ? results : (tab === 'favs' ? favs : recent).filter(allowed) }

// ---- searching ----
// Stations come from stations.json, a copy of the most popular https stations from
// https://de1.api.radio-browser.info/json/stations that a GitHub job refreshes every week
// (scripts/build_stations.py). Searching it happens on the device, so results are instant.
// "Search all stations online" (or a missing file) falls back to the live API.
const SECURE = location.protocol === 'https:'; // browsers block http audio on https pages
let busy = false, LOCAL = null, localUpdated = null, view = [], live = false;
const activeFilters = () => ({tab, lang, country: $('country').value, genre: $('tag').value, q: $('q').value.trim()});
const filtersOn = () => !!($('q').value.trim() || $('country').value || $('tag').value);

async function loadLocal(){
  const r = await fetch('stations.json');
  if (!r.ok) throw new Error(r.status);
  const d = await r.json();
  LOCAL = d.stations.map(row => {
    const st = {}; d.fields.forEach((k, i) => st[k] = row[i]);
    prepare(st);
    return st;
  });
  localUpdated = new Date(d.updated);
  langCount = {all: 0, other: 0};
  for (const st of LOCAL){
    if (!st._india) continue;
    langCount.all++;
    if (st._l === ',,' ) langCount.other++;
    for (const k of INDIAN) if (st._l.includes(',' + k + ',')) langCount[k] = (langCount[k] || 0) + 1;
  }
}

function reobserve(){ moreObserver.unobserve($('more')); moreObserver.observe($('more')); }
function syncOnline(){
  // offer the full online directory when the local list has run out for a search
  $('online').hidden = !(LOCAL && !live && isList(tab) && filtersOn() && !hasMore);
}

function localSearch(append){
  if (!append){
    const f = activeFilters();
    view = LOCAL.filter(st => matches(st, f));
    updateLangCounts();
    const k = $('sort').value;
    if (k === 'name') view.sort((a, b) => a.name.localeCompare(b.name));
    else view.sort((a, b) => (b[k] || 0) - (a[k] || 0));
    results = [];
  }
  results = view.slice(0, results.length + PAGE);
  hasMore = results.length < view.length;
  $('more').hidden = !hasMore || !isList(tab);
  if (isList(tab)) render();
  syncOnline(); reobserve();
}

async function search(append){
  store.set('filters', {q: $('q').value.trim(), country: $('country').value, tag: $('tag').value, sort: $('sort').value});
  if (!append){ reqId++; busy = false; $('more').textContent = 'Load more'; } // drop replies still on their way
  if (LOCAL && !live) return localSearch(append);
  updateLangCounts();
  // ---- live search against the radio-browser API ----
  if (!append){ offset = 0; results = []; hasMore = false; }
  else if (busy || !hasMore) return;
  const q = $('q').value.trim(), cc = $('country').value, tg = $('tag').value;
  const p = new URLSearchParams({limit: PAGE, offset, hidebroken: 'true', order: $('sort').value, reverse: $('sort').value === 'name' ? 'false' : 'true'});
  const useSearch = filtersOn() || tab === 'india';
  if (useSearch){
    if (SECURE) p.set('is_https', 'true');
    if (tab === 'india'){
      if (lang !== 'all' && lang !== 'other') p.set('language', lang);
      else if (!cc) p.set('countrycode', 'IN');
    }
    if (q) p.set('name', q);
    if (cc) p.set('countrycode', cc);
    if (tg) { p.set('tag', tg); p.set('tagExact', 'true'); }
  }
  const path = (useSearch ? '/json/stations/search?' : '/json/stations?') + p;
  const my = reqId, f = activeFilters();
  busy = true;
  if (!append) $('list').innerHTML = '<div class="empty">Searching all stations online…</div>';
  $('more').textContent = 'Loading…';
  try {
    const [data] = await Promise.all([api(path), blockedList]);
    if (my !== reqId) return;
    const seen = new Set(results.map(st => st.url_resolved)); // skip duplicates of the same stream
    results = results.concat(data
      .filter(st => st.url_resolved && !(SECURE && !/^https:/.test(st.url_resolved) && !/^https:/.test(st.url)))
      .filter(st => allowed(st) && matches(prepare({...st}), f))
      .filter(st => !seen.has(st.url_resolved) && seen.add(st.url_resolved))
      .map(slim));
    offset += PAGE;
    hasMore = data.length === PAGE;
    $('more').hidden = !hasMore || !isList(tab);
    if (isList(tab)) render();
  } catch (e) {
    if (my === reqId) $('list').innerHTML = '<div class="empty">Couldn\'t reach the radio directory. Check your internet connection and try again.</div>';
  } finally {
    if (my === reqId){ busy = false; $('more').textContent = 'Load more'; syncOnline(); reobserve(); }
  }
}
function newSearch(){ live = false; if (!isList(tab)) showTab('browse'); search(); }
// load the next page automatically when the bottom of the list comes into view
const moreObserver = new IntersectionObserver(es => { if (es[0].isIntersecting && isList(tab)) search(true); }, {rootMargin: '400px'});
moreObserver.observe($('more'));

// ---- playback ----
const WAIT_MSG = 'Buffering… please wait a few seconds.';
const SLOW_MSG = 'Taking longer than usual. Check your internet or try another station.';
let slowTimer = null;
function setStatus(text, playing){
  clearTimeout(slowTimer);                       // any new status cancels the "taking long" warning
  const waiting = text === WAIT_MSG;
  $('status').innerHTML = (playing ? '<span class="eq"><i></i><i></i><i></i></span>' : '') + esc(text);
  $('playIcon').innerHTML = playing || waiting ? ICON_PAUSE : ICON_PLAY;
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  if (waiting) slowTimer = setTimeout(() => setStatus(SLOW_MSG), 15000);
}
function loadHlsJs(){
  if (window.Hls) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js';
    s.integrity = 'sha512-bqtMkEqGSOPPb8qbYSd9gHwR7C5mgmN+Z5Uaquvhana/U9H3zppGvlLV9HOdM7eYHF/GzzhS1lOGzCMhUvYcjQ==';
    s.crossOrigin = 'anonymous';
    s.onload = ok; s.onerror = fail; document.head.appendChild(s);
  });
}
async function startStream(url, isHls){
  if (hls){ hls.destroy(); hls = null; }
  if (isHls && !audio.canPlayType('application/vnd.apple.mpegurl')){
    await loadHlsJs();
    hls = new Hls(); hls.loadSource(url); hls.attachMedia(audio);
  } else {
    audio.src = url;
  }
  await audio.play();
}
async function play(s){
  current = s;
  $('now').textContent = s.name.trim();
  $('meta').textContent = subline(s) || 'Live radio';
  $('logo').innerHTML = iconHtml(s);
  const li = $('logo').querySelector('img'); if (li) li.onerror = () => { $('logo').textContent = li.dataset.i };
  $('play').disabled = false; $('favNow').disabled = false; syncFavNow();
  setStatus(WAIT_MSG);
  render();
  document.title = s.name.trim() + ' · Taranga Radio';

  recent = [slim(s), ...recent.filter(r => r.stationuuid !== s.stationuuid)].slice(0, 30);
  store.set('recent', recent); store.set('last', slim(s));
  if (!s.stationuuid.startsWith('extra-')) // hand-added stations aren't in the directory
    api('/json/url/' + encodeURIComponent(s.stationuuid)).catch(() => {}); // counts the click, as the directory asks

  if ('mediaSession' in navigator){
    navigator.mediaSession.metadata = new MediaMetadata({title: s.name.trim(), artist: subline(s) || 'Live radio', artwork: logoPath(s) ? [{src: logoPath(s), sizes: '96x96', type: 'image/webp'}] : []});
  }
  const urls = [...new Set([s.url_resolved, s.url].filter(Boolean))];
  if (location.protocol === 'https:' && urls.every(u => u.startsWith('http:'))){
    setStatus('This station only streams over http, which browsers block on secure pages.'); return;
  }
  for (const u of urls){
    if (current !== s) return;
    try { await startStream(u, s.hls == 1 || /\.m3u8(\?|$)/i.test(u)); return; }
    catch (e) { if (e.name === 'NotAllowedError'){ setStatus('Tap play to start'); return; } }
  }
  if (current === s) {
    setStatus('This station isn\'t responding. Try another one.');
    window.dispatchEvent(new CustomEvent('taranga:playback-error', {detail:{station:s.name}}));
  }
}
function toggle(){
  if (!current) return;
  if (audio.paused || !audio.src && !hls) play(current);
  else { audio.pause(); }
}
function stop(){ audio.pause(); }

audio.addEventListener('playing', () => setStatus('Live', true));
audio.addEventListener('waiting', () => setStatus(WAIT_MSG));
audio.addEventListener('pause', () => setStatus('Paused'));
audio.addEventListener('error', () => { if (current && !hls) setStatus('This station isn\'t responding. Try another one.') });
if ('mediaSession' in navigator){
  navigator.mediaSession.setActionHandler('play', () => current && play(current));
  navigator.mediaSession.setActionHandler('pause', stop);
  navigator.mediaSession.setActionHandler('stop', stop);
}

// ---- favourites ----
function toggleFav(s){
  favs = isFav(s.stationuuid) ? favs.filter(f => f.stationuuid !== s.stationuuid) : [slim(s), ...favs];
  store.set('favs', favs); syncFavNow(); render();
}
function syncFavNow(){
  const on = current && isFav(current.stationuuid);
  $('favNow').classList.toggle('on', !!on);
  $('favNow').setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites');
}

// ---- events ----
$('list').addEventListener('click', e => {
  if (e.target.id === 'clearF'){
    $('q').value = ''; $('country').value = ''; $('tag').value = '';
    syncChips(); newSearch(); return;
  }
  const list = currentList();
  const f = e.target.closest('[data-f]');
  if (f) { e.stopPropagation(); toggleFav(list[f.dataset.f]); return; }
  const row = e.target.closest('.st');
  if (row) play(list[row.dataset.i]);
});
$('list').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('st')){ e.preventDefault(); play(currentList()[e.target.dataset.i]); }
});
$('play').onclick = toggle;
$('favNow').onclick = () => current && toggleFav(current);
$('volume').oninput = () => { audio.volume = +$('volume').value; store.set('volume', audio.volume); };
$('more').onclick = () => search(true);
$('online').onclick = () => { live = true; $('online').hidden = true; search(); };
let t;
$('q').oninput = () => { clearTimeout(t); t = setTimeout(newSearch, 200); };
['country','tag','sort'].forEach(id => $(id).onchange = () => { syncChips(); newSearch(); });

let lastList = 'browse';
function showTab(name){
  tab = name;
  ['browse','india','favs','recent'].forEach(n => $('t-' + n).setAttribute('aria-selected', n === name));
  $('langs').hidden = name !== 'india'; $('chips').hidden = name === 'india';
  if (name === 'india') syncLangs();
  // Browse and Indian languages show different lists: reload when switching between them
  if (isList(name) && (lastList !== name || results.length === 0)){ lastList = name; live = false; search(); return; }
  $('more').hidden = !isList(name) || !hasMore;
  if (typeof syncOnline === 'function') syncOnline();
  render();
}
['browse','india','favs','recent'].forEach(n => $('t-' + n).onclick = () => showTab(n));
function syncLangs(){
  $('langs').innerHTML = LANGS.filter(([k]) => !LOCAL || langCount[k])
    .map(([k, label]) => `<button data-l="${k}" class="${lang === k ? 'on' : ''}">${esc(label)}<small></small></button>`).join('');
  updateLangCounts();
}
// each button shows how many stations it would list with the other filters as they are
function updateLangCounts(){
  if (tab !== 'india') return;
  const f = activeFilters();
  $('langs').querySelectorAll('[data-l]').forEach(b => {
    b.querySelector('small').textContent = LOCAL && !live ? LOCAL.filter(st => matches(st, {...f, lang: b.dataset.l})).length : '';
  });
}
$('langs').addEventListener('click', e => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  lang = b.dataset.l; store.set('lang', lang);
  syncLangs(); newSearch();
});

function syncChips(){
  $('chips').innerHTML = GENRES.map(g => `<button data-g="${esc(g)}" class="${$('tag').value === g ? 'on' : ''}">${esc(g)}</button>`).join('');
}
$('chips').addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  const g = b.dataset.g;
  if (![...$('tag').options].some(o => o.value === g)) $('tag').add(new Option(g, g));
  $('tag').value = $('tag').value === g ? '' : g;
  syncChips(); newSearch();
});

// ---- keyboard: arrow keys move between stations and along the button rows ----
function focusEl(el){
  el.focus({preventScroll: true});
  el.scrollIntoView({block: 'nearest', inline: 'nearest'});
  // keep the focused card out from under the sticky player
  const hb = document.querySelector('header').getBoundingClientRect().bottom, r = el.getBoundingClientRect();
  if (r.top < hb + 8) window.scrollBy(0, r.top - hb - 8);
}
document.addEventListener('keydown', e => {
  const k = e.key;
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k) || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target;
  if (t.matches('input, select, textarea')) return; // arrows keep their normal job in fields
  // along a row of buttons: language chips, genre chips, tabs
  const row = t.closest('.chips, .tabs');
  if (row && t.tagName === 'BUTTON' && (k === 'ArrowLeft' || k === 'ArrowRight')){
    const bs = [...row.querySelectorAll('button')], i = bs.indexOf(t);
    const next = bs[Math.max(0, Math.min(bs.length - 1, i + (k === 'ArrowRight' ? 1 : -1)))];
    e.preventDefault(); focusEl(next); return;
  }
  const cards = [...$('list').querySelectorAll('.st')];
  if (!cards.length) return;
  const card = t.closest('.st');
  if (!card){
    // nothing selected yet: start at the playing station, or the first one
    if (t === document.body || t === document.documentElement){
      e.preventDefault(); focusEl($('list').querySelector('.st.playing') || cards[0]);
    }
    return;
  }
  const cols = Math.max(1, cards.filter(c => c.offsetTop === cards[0].offsetTop).length);
  const i = cards.indexOf(card);
  const j = i + ({ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols})[k];
  e.preventDefault();
  if (j >= 0 && j < cards.length) focusEl(cards[j]);
  else if (j >= cards.length && hasMore) search(true); // at the bottom: load the next page
});

// ---- Android download button: hidden on iPhone/iPad and inside the installed app ----
const INSTALLED = matchMedia('(display-mode: standalone)').matches || document.referrer.startsWith('android-app://');
const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
$('dl').hidden = IOS || INSTALLED;

// ---- installable app: register the service worker ----
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// ---- start ----
async function init(){
  const saved = store.get('filters', {});
  $('q').value = saved.q || '';
  if (saved.sort) $('sort').value = saved.sort;
  audio.volume = $('volume').value = store.get('volume', 0.8);
  syncChips();
  await Promise.all([loadLogos(), blockedList]);
  const last = store.get('last', null);
  if (last && allowed(last)){
    current = last;
    $('now').textContent = last.name.trim(); $('meta').textContent = subline(last);
    $('logo').innerHTML = iconHtml(last);
    const li = $('logo').querySelector('img'); if (li) li.onerror = () => { $('logo').textContent = li.dataset.i };
    $('play').disabled = false; $('favNow').disabled = false; syncFavNow(); setStatus('Tap play to resume');
  }
  $('list').innerHTML = '<div class="empty">Loading stations…</div>';
  let countries, tags;
  try {
    await loadLocal();
    const cmap = new Map(), tmap = new Map();
    for (const st of LOCAL){
      if (st.countrycode){ const c = cmap.get(st.countrycode) || {name: st.country || st.countrycode, n: 0}; c.n++; cmap.set(st.countrycode, c); }
      for (const tg of new Set(norm(st.tags).split(',').map(x => x.trim()).filter(x => x && x.length < 30))) tmap.set(tg, (tmap.get(tg) || 0) + 1);
    }
    countries = [...cmap].map(([iso, c]) => ({iso_3166_1: iso, name: c.name, stationcount: c.n})).sort((a, b) => a.name.localeCompare(b.name));
    tags = [...tmap].map(([name, n]) => ({name, stationcount: n})).sort((a, b) => b.stationcount - a.stationcount).slice(0, 150);
    $('stats').textContent = LOCAL.length.toLocaleString() + ' stations · updated ' + localUpdated.toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
  } catch (e) {
    // no local list (e.g. opened as a file): use the live directory instead
    LOCAL = null;
    const stats = await api('/json/stats').catch(() => null);
    [countries, tags] = await Promise.all([
      api('/json/countries?order=name&hidebroken=true').catch(() => []),
      api('/json/tags?order=stationcount&reverse=true&limit=150&hidebroken=true').catch(() => [])
    ]);
    $('stats').textContent = stats ? stats.stations.toLocaleString() + ' stations' : '';
  }
  $('country').innerHTML = '<option value="">All countries</option>' + countries
    .filter(c => c.iso_3166_1 && c.stationcount > 0)
    .map(c => `<option value="${esc(c.iso_3166_1)}">${esc(c.name)} (${c.stationcount})</option>`).join('');
  $('tag').innerHTML = '<option value="">All genres</option>' + tags
    .filter(x => x.name && x.name.length < 30)
    .map(x => `<option value="${esc(x.name)}">${esc(x.name)} (${x.stationcount})</option>`).join('');
  if (saved.country) $('country').value = saved.country;
  if (saved.tag){ if (![...$('tag').options].some(o => o.value === saved.tag)) $('tag').add(new Option(saved.tag, saved.tag)); $('tag').value = saved.tag; }
  syncChips();
  search();
}
init();
}
