const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const utc = '2026-12-28T15:01:02.003Z';

async function fixture() {
  const {build} = await import('../counter/build.mjs');
  const {localTimestamp} = await import('../counter/visits.mjs');
  const script = new vm.Script(build(), {filename:'Code.gs'});
  const rows = [], cache = new Map(), properties = new Map();
  let now = utc;
  let locked = false;
  const book = {spreadsheetId:'private-sheet', spreadsheetUrl:'https://example.invalid/private-sheet'};
  const services = {
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [now])); }
      static now() { return Date.parse(now); }
    },
    Utilities: {formatDate(instant, zone, pattern) {
      assert.equal(instant.toISOString(), now);
      assert.equal(pattern, "yyyy-MM-dd'T'HH:mm:ss.SSSZ");
      // Simulate the Apps Script formatter's compact offset, e.g. -0500.
      return localTimestamp(instant, zone).replace(/:(\d\d)$/, '$1');
    }},
    LockService: {getScriptLock: () => ({
      waitLock() { assert.equal(locked, false); locked = true; },
      releaseLock() { assert.equal(locked, true); locked = false; }
    })},
    CacheService: {getScriptCache: () => ({
      get: key => cache.get(key) ?? null,
      put: (key, value) => cache.set(key, value)
    })},
    PropertiesService: {getScriptProperties: () => ({
      getProperty: key => properties.get(key) ?? null,
      setProperty: (key, value) => properties.set(key, value)
    })},
    Sheets: {Spreadsheets:{
      create(request) {
        const header = request.sheets[0].data[0].rowData[0].values;
        rows.push(Array.from(header, cell => cell.userEnteredValue.stringValue));
        return book;
      },
      Values: {
        get(id, range) {
          assert.equal(id, book.spreadsheetId);
          assert.equal(range, 'Visits!A2:C');
          return {values:rows.slice(1).map(row => row.slice(0,3))};
        },
        append({values}, id, range, options) {
          assert.equal(id, book.spreadsheetId);
          assert.equal(range, 'Visits!A:E');
          assert.equal(options.valueInputOption, 'RAW');
          assert.equal(values.length, 1);
          rows.push(Array.from(values[0]));
          return {updates:{updatedRange:'Visits!A'+rows.length+':E'+rows.length}};
        }
      }
    }},
    ContentService: {
      MimeType: {JSON:'application/json'},
      createTextOutput: text => ({text, setMimeType(type) { this.type = type; return this; }})
    }
  };
  // Each Apps Script request starts fresh. Only the mock services persist.
  function run(name, event) {
    const context = {...services};
    script.runInNewContext(context);
    const result = context[name](event);
    assert.equal(locked, false, name+' must release the script lock');
    if (name === 'setup') return;
    assert.equal(result.type, 'application/json');
    assert.doesNotMatch(result.text, /T\d\d:|private-sheet|"(?:zone|city)"\s*:/);
    return JSON.parse(result.text);
  }
  run('setup');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].length, 5);
  const get = (parameter = {}) => run('doGet', {parameter});
  const post = (data, at = utc) => {
    now = at;
    return run('doPost', {postData:{contents:typeof data === 'string' ? data : JSON.stringify(data)}});
  };
  return {get, post, rows, cache};
}

test('the Apps Script manifest requests only per-file Drive access', () => {
  const {oauthScopes} = require('../counter/appsscript.json');
  assert.deepEqual(oauthScopes, ['https://www.googleapis.com/auth/drive.file']);
});

test('the private sheet timestamps visits while public totals group time zones by country and local day', async () => {
  const {get, post, rows, cache} = await fixture();
  assert.deepEqual(get(), {rows:[], daily:[]});
  const zone = 'America/New_York';
  post({zone, newVisit:true, local:'1999-01-01', utc:'1999-01-01', timestamp:0});
  post({zone, newVisit:false});
  post({zone:'America/Los_Angeles', newVisit:true});
  const report = post({zone:'Asia/Tokyo', newVisit:true});
  assert.deepEqual(rows.slice(1), [
    ['2026-12-28',zone,1,'2026-12-28T10:01:02.003-05:00',utc],
    ['2026-12-28',zone,0,'2026-12-28T10:01:02.003-05:00',utc],
    ['2026-12-28','America/Los_Angeles',1,'2026-12-28T07:01:02.003-08:00',utc],
    ['2026-12-29','Asia/Tokyo',1,'2026-12-29T00:01:02.003+09:00',utc]
  ]);
  assert.deepEqual(report, {
    rows:[{country:'US',lastVisit:'2026-12-28',views:3,visits:2},
      {country:'JP',lastVisit:'2026-12-29',views:1,visits:1}],
    daily:[{date:'2026-12-28',views:3,visits:2}, {date:'2026-12-29',views:1,visits:1}]
  });
  assert.deepEqual(get(), report);
  cache.clear();
  assert.deepEqual(get({detailed:'true',format:'csv'}), report);
  assert.equal(rows.length, 5, 'reading totals never records another view');
});

test('each view has its own timestamp pair while a repeat after midnight stays in the same visit', async () => {
  const {post, get, rows, cache} = await fixture();
  const zone = 'America/New_York';
  const start = '2026-12-29T04:58:59.123Z';
  const repeat = '2026-12-29T05:03:04.567Z';
  post({zone, newVisit:true}, start);
  const report = post({zone, newVisit:false, local:'invalid', utc:start}, repeat);
  assert.deepEqual(rows.slice(1), [
    ['2026-12-28',zone,1,'2026-12-28T23:58:59.123-05:00',start],
    ['2026-12-29',zone,0,'2026-12-29T00:03:04.567-05:00',repeat]
  ]);
  for (const [date,,,local, universal] of rows.slice(1)) {
    assert.equal(local.slice(0,10), date);
    assert.equal(new Date(local).toISOString(), universal);
  }
  assert.deepEqual(report, {
    rows:[{country:'US',lastVisit:'2026-12-28',visits:1,views:2}],
    daily:[{date:'2026-12-28',visits:1,views:1},{date:'2026-12-29',visits:0,views:1}]
  });
  cache.clear();
  assert.deepEqual(get(), report);
});

test('a new repeat view leaves historical blank timestamps intact', async () => {
  const {post, rows} = await fixture();
  rows.push(['2026-12-28','UTC',0,'','']);
  post({zone:'UTC',newVisit:false});
  assert.deepEqual(rows.slice(1), [
    ['2026-12-28','UTC',0,'',''],
    ['2026-12-28','UTC',0,'2026-12-28T15:01:02.003+00:00',utc]
  ]);
});

test('malformed input leaves no rows and unrecognized zones cannot become sheet formulas', async () => {
  const {get, post, rows} = await fixture();
  for (const data of ['{', null, {zone:'UTC',newVisit:1}, {zone:42,newVisit:true}]) post(data);
  assert.deepEqual(get(), {rows:[], daily:[]});
  assert.equal(rows.length, 1);
  post({zone:'=1+1',newVisit:true});
  assert.deepEqual(rows[1], ['2026-12-28','Unknown',1,'2026-12-28T15:01:02.003+00:00',utc]);
  const report = post({zone:'UTC',newVisit:true});
  assert.deepEqual(rows[2], ['2026-12-28','UTC',1,'2026-12-28T15:01:02.003+00:00',utc]);
  assert.deepEqual(report, {
    rows:[{country:null,lastVisit:'2026-12-28',views:2,visits:2}],
    daily:[{date:'2026-12-28',views:2,visits:2}]
  });
});
