// Run with: node --test tests/filters.test.js
const test = require('node:test');
const assert = require('node:assert');
const {prepare, matches, languages, isBlocked} = require('../filters.js');
const {blocked} = require('../extra_stations.json');
const data = require('../stations.json');

const all = data.stations.map(r => prepare(Object.fromEntries(data.fields.map((k, i) => [k, r[i]]))));
const run = f => all.filter(st => matches(st, {tab: 'browse', lang: 'all', country: '', genre: '', q: '', ...f}));
const speaks = (st, l) => languages(st).includes(l);
const tagged = (st, t) => (st.tags || '').toLowerCase().split(',').map(x => x.trim()).includes(t);
const every = (list, ok) => { assert.ok(list.length > 0, 'no results'); assert.deepStrictEqual(list.filter(s => !ok(s)).map(s => s.name), []); };
const india = (lang, f = {}) => run({tab: 'india', lang, ...f});

for (const [n, lang] of [[1, 'kannada'], [2, 'malayalam'], [3, 'tamil']])
  test(`${n}: only ${lang} stations, and all of them`, () => {
    every(india(lang), s => speaks(s, lang));
    assert.strictEqual(india(lang).length, all.filter(s => speaks(s, lang)).length);
  });
test('4: Kannada + news', () => every(india('kannada', {genre: 'news'}), s => speaks(s, 'kannada') && tagged(s, 'news')));
test('5: Kannada + India', () => every(india('kannada', {country: 'IN'}), s => speaks(s, 'kannada') && s.countrycode === 'IN'));
test('6: Kannada from all countries', () => assert.ok(india('kannada').some(s => s.countrycode !== 'IN')));
test('7: Browse + news', () => every(run({genre: 'news'}), s => tagged(s, 'news')));
test('8: switching to Tamil gives Tamil only', () => { india('kannada'); every(india('tamil'), s => speaks(s, 'tamil')); });
test('9: Browse ignores the chosen language', () => assert.strictEqual(run({lang: 'kannada'}).length, all.length));
test('10: search within Kannada', () => every(india('kannada', {q: 'radio'}), s => speaks(s, 'kannada') && /radio/i.test(s.name)));
test('genre words do not make a station Kannada', () =>
  assert.ok(!matches(prepare({name: 'x', countrycode: 'AU', language: '', tags: 'bhajan,bollywood,kannada'}), {tab: 'india', lang: 'kannada', q: ''})));
test('a loose live-directory match is rejected', () =>
  assert.ok(!matches(prepare({name: 'x', language: 'kurdish', countrycode: 'TR'}), {tab: 'india', lang: 'urdu', q: ''})));
test('other spellings are recognised', () => assert.deepStrictEqual(languages({language: 'panjabi,bangla,punjabi'}), ['punjabi', 'bengali']));

test('blocked stations are recognised by ID or domain', () => {
  const st = (url, id = 'x') => ({stationuuid: id, url, url_resolved: url});
  assert.ok(isBlocked(st('https://stream.yojosuknam.com/a'), blocked));
  assert.ok(isBlocked(st('https://example.org/a', '3bf95cf7-69fd-4ae6-b30a-d833ab3ae77c'), blocked));
  assert.ok(isBlocked({stationuuid: 'x', url: 'https://cppradionet.com/a', url_resolved: 'https://ok.example/a'}, blocked));
  assert.ok(!isBlocked(st('https://notyojosuknam.com/a'), blocked));
  assert.ok(!isBlocked(st('not a url'), blocked));
});
