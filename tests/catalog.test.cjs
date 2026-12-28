const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../core.js');

const root = path.join(__dirname, '..');
const files = fs.readdirSync(path.join(root, 'data')).filter(f => f.endsWith('.js')).sort();
const catalog = [];
const topics = new Set([
  'General IS', 'Digital economics', 'Platforms', 'AI & analytics', 'HCI', 'Technology & society',
  'Operations', 'Security', 'Health IS', 'Design science', 'Education', 'Strategy',
  'Computing', 'IS engineering', 'Marketing', 'Management', 'E-commerce', 'Data studies', 'Decision support'
]);

// Parse the JSON inside the browser wrapper without running arbitrary data as code.
test('the local page loads every data file exactly once before the app', () => {
  assert.ok(files.length > 0);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const loaded = [...html.matchAll(/<script\b[^>]*\bsrc=["'](?:\.\/)?([^"']+)["']/gi)]
    .map(match => match[1]);
  const data = loaded.filter(src => src.startsWith('data/'));
  assert.deepEqual([...data].sort(), files.map(f => 'data/' + f));
  assert.ok(loaded.includes('core.js'));
  for (const src of [...data, 'core.js']) {
    assert.ok(loaded.indexOf(src) < loaded.indexOf('app.js'), src);
  }
});

function nonempty(value, label) {
  assert.equal(typeof value, 'string', label);
  assert.ok(value.trim().length > 0, label);
}

function link(value, label) {
  nonempty(value, label);
  assert.match(value, /^https?:\/\/[^\s\\]+$/, label);
  const url = new URL(value);
  assert.ok(url.hostname && !url.username && !url.password, label);
}

function date(value, label) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/, label);
  const t = Date.parse(value);
  assert.ok(Number.isFinite(t), label);
  assert.equal(ISCore.utcDay(t), value, label + ' is not a real calendar date');
}

function strings(values, label) {
  assert.ok(Array.isArray(values), label);
  for (const value of values) nonempty(value, label);
  assert.equal(new Set(values).size, values.length, label + ' contains duplicates');
}

function checkDeadline(d, e, label) {
  nonempty(d.type, label + ' type');
  link(d.source, label + ' source');
  date(d.date, label + ' date');
  if (e.start) assert.ok(d.date <= e.start, label + ' after event start');
  if ('note' in d) nonempty(d.note, label + ' note');
  if ('time' in d) assert.match(d.time, /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/, label);
  if ('zone' in d) nonempty(d.zone, label + ' zone');
  if ('offset' in d) {
    nonempty(d.zone, label + ' needs a source zone for its offset');
    assert.match(d.offset, /^(?:-(?:0\d|1[01])|\+(?:0\d|1[0-3])):[0-5]\d$|^(?:-12|\+14):00$/, label);
    if (d.zone === 'AoE') assert.equal(d.offset, '-12:00', label);
  }
  if (d.time && d.offset) assert.ok(Number.isFinite(ISCore.instant(d)), label);
  else assert.equal(ISCore.instant(d), null, label + ' must stay date-only');
}

function checkEvent(e, label) {
  assert.match(e.id, /^[a-z0-9]+(?:-[a-z0-9]+)*-\d{4}$/, label);
  assert.ok(Number.isInteger(e.year) && e.id.endsWith('-' + e.year), label);
  for (const key of ['short', 'name']) nonempty(e[key], label + ' ' + key);
  assert.ok(['Conference', 'Workshop', 'Symposium'].includes(e.kind), label + ' kind');
  strings(e.topics, label + ' topics');
  assert.ok(e.topics.length > 0, label + ' missing subjects');
  for (const topic of e.topics) assert.ok(topics.has(topic), label + ' unknown subject ' + topic);
  if ('aliases' in e) strings(e.aliases, label + ' aliases');
  if ('note' in e) nonempty(e.note, label + ' note');
  if ('city' in e && e.city !== null) {
    nonempty(e.city, label + ' city');
    assert.ok(ISCore.regionFor(e) && e.location, label + ' a city requires a host country and location');
  }
  if (e.location !== null) nonempty(e.location, label + ' location');
  if (e.location === null) assert.equal(e.country, null, label + ' unconfirmed location');
  else if (e.location === 'Online') assert.equal(e.country, 'Online', label);
  else {
    nonempty(e.country, label + ' host country');
    assert.ok(ISCore.regionFor(e), label + ' country needs a region in core.js');
    assert.ok(e.location.includes(e.country), label + ' country disagrees with display location');
    assert.equal(Boolean(e.hybrid), /online/i.test(e.location), label + ' hybrid attendance');
  }
  if ('organizer' in e) {
    nonempty(e.organizer.name, label + ' organizer');
    link(e.organizer.source, label + ' organizer source');
  }
  if ('window' in e) {
    nonempty(e.window, label + ' estimated window');
    assert.equal(e.deadlines.length, 0, label + ' replace window when a deadline is known');
  }
  if (e.start !== null) {
    date(e.start, label + ' start');
    assert.equal(Number(e.start.slice(0, 4)), e.year, label);
  }
  if (e.end !== null) {
    date(e.end, label + ' end');
    assert.ok(e.start && e.end >= e.start, label + ' event date range');
  }
  date(e.checked, label + ' checked');
  for (const key of ['site', 'call']) link(e[key], label + ' ' + key);
  if ('tracks' in e) link(e.tracks, label + ' tracks');
  if ('seriesSite' in e) link(e.seriesSite, label + ' series site');
  const p = e.proceedings;
  assert.ok(p && ['Yes', 'No', 'Unknown'].includes(p.status), label + ' proceedings');
  link(p.source, label + ' proceedings source');
  nonempty(p.note, label + ' proceedings evidence or reason for uncertainty');

  assert.ok(Array.isArray(e.deadlines), label + ' deadlines');
  if (e.deadlines.length === 0) {
    assert.ok(['Unannounced', 'Unverified'].includes(e.status), label + ' missing status');
    nonempty(e.note, label + ' explain missing deadline');
  }
  const seen = new Set();
  for (const d of e.deadlines) {
    const key = [d.type, d.date, d.time, d.zone].join(' ');
    checkDeadline(d, e, label + ' ' + key);
    assert.ok(!seen.has(key), label + ' duplicate deadline ' + key);
    seen.add(key);
  }
}

for (const file of files) {
  const contents = fs.readFileSync(path.join(root, 'data', file), 'utf8');
  const match = contents.match(/^\s*globalThis\.IS_EVENTS\.push\(\.\.\.(\[[\s\S]*\])\);\s*$/);
  assert.ok(match, file + ' must wrap a JSON array in globalThis.IS_EVENTS.push(...)');
  const entries = JSON.parse(match[1]);
  catalog.push(...entries);
  test(file + ' has well-formed event records and sources', () => {
    assert.ok(entries.length > 0);
    for (const e of entries) checkEvent(e, file + ' / ' + e.id);
  });
}

test('event IDs used for bookmarks and exported calendar entries are unique', () => {
  const ids = new Set();
  for (const e of catalog) {
    assert.ok(!ids.has(e.id), 'duplicate saved ID ' + e.id);
    ids.add(e.id);
  }
});

test('subjects describe the meeting rather than individual tracks or annual themes', () => {
  for (const e of catalog.filter(e => /^(?:hicss|sais|amcis|icis|pacis|ecis|cswim|tswim|cist)-\d{4}$/.test(e.id))) {
    assert.deepEqual(e.topics, ['General IS'], e.id);
  }
  const health = catalog.filter(e => ISCore.matches(e, {query:'', subjects:new Set(['Health IS'])}));
  for (const short of ['HICSS','SAIS','POMS CHOM']) assert.ok(!health.some(e => e.short === short), short);
  for (const short of ['CHITA','HITS','WISH']) assert.ok(health.some(e => e.short === short), short);
  const chita = health.find(e => e.id === 'chita-2027');
  assert.ok(ISCore.matches(chita,{query:'Michigan',subjects:new Set(),location:'United States'}));
  assert.ok(!ISCore.describe(chita, Date.parse('2026-12-28T12:00Z')).next);
  assert.equal(chita.proceedings.status,'Unknown');
  assert.equal(health.find(e => e.id === 'chita-2026').proceedings.status,'Yes');
});

test('each edition has exactly one geography, with hybrid as an extra filter', () => {
  const select = location => catalog.filter(e=>ISCore.matches(e, {query:'', subjects:new Set(), location}));
  const regions = [...new Set(catalog.map(ISCore.regionFor).filter(Boolean))];
  const ids = [...regions, 'Online only','Location unconfirmed'].flatMap(select).map(e=>e.id);
  assert.deepEqual(ids.sort(),catalog.map(e=>e.id).sort());
  assert.ok(select('South America').some(e=>e.id==='amcis-2027'));
  assert.ok(!select('South America').some(e=>e.id==='amcis-2026'));
  assert.ok(select('United States').some(e=>e.id==='amcis-2026'));
  assert.ok(select('Online only').some(e=>e.short==='MIW'));
  assert.ok(select('Hybrid').some(e=>e.id==='worldcist-2027'));
  assert.ok(select('South Africa').some(e=>e.id==='worldcist-2027'));
  assert.ok(select('Location unconfirmed').some(e=>e.id==='wise-2027'));
});

test('each city filter selects only its host city, including hybrid and archived editions', () => {
  const select = location => catalog.filter(e => ISCore.matches(e,{query:'',subjects:new Set(),location}));
  for (const value of new Set(catalog.map(ISCore.cityOption).filter(Boolean))) {
    const selected = select(value);
    assert.deepEqual(selected,catalog.filter(e=>ISCore.cityOption(e)===value),value);
    assert.equal(new Set(selected.map(e=>e.country)).size,1,value);
  }
  for (const id of ['cswim-2026','cweist-2026']) assert.ok(select('Haikou, China').some(e=>e.id===id));
  for (const id of ['worldcist-2027','waim-2027']) assert.ok(select('Cape Town, South Africa').some(e=>e.id===id));
  assert.ok(select('Singapore (city)').some(e=>e.id==='hcais-winter-2027'));
  assert.ok(select('Hybrid').some(e=>e.id==='iciser-2026'));
  for (const e of catalog.filter(e=>!ISCore.regionFor(e))) assert.equal(ISCore.cityOption(e), null, e.id);
});

test('city names keep US states and never infer a city from a country alone', () => {
  const us = {country:'USA',location:'Springfield, IL, USA / Online'};
  assert.equal(ISCore.cityOption(us),'Springfield, IL, USA');
  assert.notEqual(ISCore.cityOption(us),ISCore.cityOption({...us,location:'Springfield, MA, USA'}));
  assert.equal(ISCore.cityOption({country:'Canada',location:'Canada'}),null);
  assert.equal(ISCore.cityOption({country:'Canada',location:'Ontario, Canada',city:null}),null);
});

test('ambiguous searches can find the separate workshops and university events', () => {
  for (const [query, expected] of [
    ['SWIM', ['CSWIM', 'TSWIM']],
    ['Boston University', ['BU Platforms']],
    ['CODE', ['CODE@MIT', 'CODE@ISB']],
  ]) {
    const found = catalog.filter(e => ISCore.matches(e, {query, subjects: new Set()}));
    for (const name of expected) assert.ok(found.some(e => e.short === name), query + ' → ' + name);
  }
});
