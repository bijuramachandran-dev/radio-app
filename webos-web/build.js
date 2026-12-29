// Turns the web app (source/index.html) into a webOS app folder (app/).
const fs = require('fs'), esbuild = require('esbuild');
let html = fs.readFileSync('../index.html', 'utf8').replace(/\r\n/g, '\n');
function sub(a, b) {
  const found = typeof a === 'string' ? html.includes(a) : a.test(html);
  if (!found) throw new Error('not found in web app: ' + a);
  html = html.replace(a, () => b);
}
let js = html.match(/<script>\n([\s\S]*)<\/script>/)[1];
function jsub(a, b) {
  const found = typeof a === 'string' ? js.includes(a) : a.test(js);
  if (!found) throw new Error('not found in script: ' + a);
  js = js.replace(a, () => b);
}
// no AbortSignal in this engine
jsub('await fetch(base + path, {signal: AbortSignal.timeout(10000)})',
     'await Promise.race([fetch(base + path), new Promise((ok, fail) => setTimeout(fail, 10000))])');
// fetch() cannot read files inside an installed app, XHR can
jsub(/const r = await fetch\('stations\.json'\);\n\s*if \(!r\.ok\) throw new Error\(r\.status\);\n\s*const d = await r\.json\(\);/,
     `const d = await new Promise((ok, fail) => { const x = new XMLHttpRequest(); x.open('GET', 'stations.json');
    x.onload = () => { try { ok(JSON.parse(x.responseText)) } catch (e) { fail(e) } }; x.onerror = fail; x.send(); });`);
jsub('/[\\p{L}\\p{N}]/gu', '/[A-Za-z0-9\\u00C0-\\u024F\\u0900-\\u0D7F]/g');
jsub(/\/\/ ---- keyboard:[\s\S]*?(?=\/\/ ---- Android download button)/, '');   // replaced by remote.js
jsub(/\/\/ ---- Android download button[\s\S]*?(?=\/\/ ---- start ----)/, ''); // not needed on a TV
js = js.split('Tap any station below to start listening').join('Choose a station and press OK')
       .split('Tap play').join('Press play').split('Tap the star').join('Press the red button');
js = esbuild.transformSync(js, { target: 'chrome53', charset: 'utf8' }).code;

sub(/<script>\n[\s\S]*<\/script>/, '<script src="app.js"></script>\n<script src="remote.js"></script>');
sub(/<link rel="preconnect"[\s\S]*?rel="stylesheet">\n/, '');
sub(/<link rel="manifest"[\s\S]*?apple-touch-icon[^\n]*\n/, '');
sub(/<div class="dlcol">.*?<\/a><\/div>/, '');
sub(/<footer>[\s\S]*?<\/footer>/, '<footer>Station data from radio-browser.info. Some stations may be offline. Red: favourite · Green: favourites · Yellow: play/pause · Blue: random</footer>');
sub('Tap any station below to start listening', 'Choose a station and press OK');
sub(/content="width=device-width[^"]*"/, 'content="width=device-width, initial-scale=1"');
html = html.replace(/light-dark\([^,()]+,\s*(#[0-9a-fA-F]+)\)/g, '$1').replace('color-scheme:light dark;', '');
sub('</style>', '</style>\n<link rel="stylesheet" href="tv.css">');

fs.mkdirSync('app', { recursive: true });
fs.writeFileSync('app/index.html', html);
fs.writeFileSync('app/app.js', js);
for (const f of ['tv.css', 'remote.js']) fs.copyFileSync(f, 'app/' + f);
fs.copyFileSync('../stations.json', 'app/stations.json');
for (const f of ['icon.png', 'largeIcon.png']) fs.copyFileSync('../webos/' + f, 'app/' + f);
const info = JSON.parse(fs.readFileSync('../webos/appinfo.json', 'utf8'));
info.version = '1.2.0';
fs.writeFileSync('app/appinfo.json', JSON.stringify(info, null, 2));
console.log('built app/ version', info.version);
