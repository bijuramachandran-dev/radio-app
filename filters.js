// Station filtering, used for the saved list, live directory results and the language counts.
// Loaded by index.html before app.js, and by tests/filters.test.js.
(() => {
const INDIAN = ['hindi','tamil','malayalam','telugu','kannada','bengali','marathi','punjabi','urdu','gujarati','odia',
  'bhojpuri','sanskrit','konkani','assamese','kashmiri','nepali','sindhi'];
const ALIAS = {bangla: 'bengali', oriya: 'odia', panjabi: 'punjabi', gujurati: 'gujarati'}; // other spellings in the directory
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const languages = st => [...new Set(norm(st.language).split(/[,\/]/).map(x => x.trim()).filter(Boolean).map(x => ALIAS[x] || x))];

// add the lookup fields matches() needs
function prepare(st){
  const langs = languages(st);
  st._n = norm(st.name);
  st._t = ',' + norm(st.tags).split(',').map(x => x.trim()).join(',') + ',';
  st._l = ',' + langs.join(',') + ',';
  st._india = st.countrycode === 'IN' || INDIAN.some(k => langs.includes(k));
  return st;
}

// language comes only from the station's language field, never from its tags; none listed = "other"
const inLanguage = (st, lang) => lang === 'all' ? st._india : lang === 'other' ? st._india && st._l === ',,' : st._l.includes(',' + lang + ',');

// every active filter must pass; f = {tab, lang, country, genre, q}
function matches(st, f){
  return (f.tab !== 'india' || inLanguage(st, f.lang))
    && (!f.country || st.countrycode === f.country)
    && (!f.genre || st._t.includes(',' + norm(f.genre) + ','))
    && norm(f.q).split(/\s+/).filter(Boolean).every(w => st._n.includes(w));
}

const api = {INDIAN, norm, languages, prepare, inLanguage, matches};
if (typeof module !== 'undefined') module.exports = api; else window.Filters = api;
})();
