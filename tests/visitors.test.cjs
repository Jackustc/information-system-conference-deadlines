const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const zones = require('../counter/zones.json');

const script = readFileSync(join(__dirname, '..', 'visitors.js'), 'utf8');
const page = 'https://jackustc.github.io/information-system-conference-deadlines/';
function requests(url, counter) {
  const requests = [];
  const document = {
    currentScript:{dataset:{counter}},
    getElementById: () => ({querySelector: () => ({}), querySelectorAll: () => [], addEventListener() {}})
  };
  const fetch = async (url, options) => {
    requests.push({url, options});
    return {ok:false, json:async () => ({})};
  };
  vm.runInNewContext(script, {location:new URL(url), document, fetch});
  return requests;
}

test('offline files, unconfigured sites, unrelated pages and mirrors never count visits', () => {
  assert.deepEqual(requests(page), []);
  for (const url of ['file:///index.html', 'https://jackustc.github.io/', 'https://example.org/', page+'other/'])
    assert.deepEqual(requests(url, 'https://example.org/counter'), []);
});

test('only the canonical site sends a zone and new visit flag, omitting credentials and referrer', () => {
  const endpoint = 'https://example.org/counter';
  for (const url of [page, page+'index.html#site-footer']) {
    const posts = requests(url, endpoint).filter(r => r.options.method === 'POST');
    assert.equal(posts.length, 1);
    const [{url:target,options}] = posts;
    assert.equal(target, endpoint);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.deepEqual(JSON.parse(options.body), {zone:Intl.DateTimeFormat().resolvedOptions().timeZone, newVisit:true});
  }
  assert.ok(requests('http://127.0.0.1:8765/', endpoint).every(r => r.url !== endpoint));
});

test('fall-back times retain distinct offsets and UTC times and never reach public aggregates', async () => {
  const {createCounter} = await import('../counter/visits.mjs');
  const log = [];
  const counter = createCounter(zones, entry => log.push(entry));
  for (const hour of ['05','06']) {
    counter.record({zone:'America/New_York', newVisit:true}, new Date('2026-11-01T'+hour+':30:00Z'));
  }
  assert.deepEqual(log.map(v => v.local), ['2026-11-01T01:30:00.000-04:00','2026-11-01T01:30:00.000-05:00']);
  assert.ok(log.every(v => new Date(v.local).toISOString() === v.utc));
  assert.doesNotMatch(JSON.stringify(counter.report()), /T\d\d:/);
});

test('continuing visits after midnight increment only the new day’s views', async () => {
  const {createCounter} = await import('../counter/visits.mjs');
  const counter = createCounter(zones);
  const zone = 'Asia/Kathmandu';
  counter.record({zone, newVisit:true}, new Date('2026-12-31T18:14:00Z'));
  counter.record({zone, newVisit:false}, new Date('2026-12-31T18:15:00Z'));
  assert.deepEqual(counter.report(), {
    rows:[{country:'NP', views:2, visits:1, lastVisit:'2026-12-31'}],
    daily:[{date:'2026-12-31', views:1, visits:1}, {date:'2027-01-01', views:1, visits:0}]
  });
});

test('every known country has one valid map position and the pin file has no zone names', () => {
  const pins = require('../visitor-countries.json');
  assert.deepEqual(Object.keys(pins).sort(), Array.from(new Set(Object.values(zones))).sort());
  for (const [country, [latitude, longitude]] of Object.entries(pins)) {
    assert.match(country, /^[A-Z]{2}$/);
    assert.ok(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180);
  }
});

test('only the hosted counter URL is embedded in the public page', () => {
  const html = readFileSync(join(__dirname,'..','index.html'), 'utf8');
  assert.match(html, /src="visitors\.js" data-counter="https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec"/);
  assert.doesNotMatch(html + script,/docs\.google\.com\/spreadsheets|download-stats/);
});
