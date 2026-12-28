const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {once} = require('node:events');
const {request} = require('node:http');
const {randomUUID} = require('node:crypto');

const path = '/api/suggestions';
const example = {
  id: randomUUID(), createdAt: new Date().toISOString(), kind: 'conference', eventId: '',
  name: 'Example workshop', year: '2028', status: '', source: 'https://example.org/cfp', details: ''
};

// Each test gets a private scratch directory and an OS-assigned loopback port.
async function start(t, options = {}) {
  const {createServer} = await import('../server.mjs');
  const dir = fs.mkdtempSync(join(tmpdir(), 'is-deadlines-test-'));
  const inbox = join(dir, 'inbox');
  const server = createServer({inbox, ...options});
  t.after(async () => {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, {recursive: true, force: true});
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const origin = 'http://127.0.0.1:' + port;

  function send(url, method = 'GET', body, headers) {
    return new Promise((resolve, reject) => {
      const req = request({host: '127.0.0.1', port, path: url, method, headers}, res => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { text += chunk; });
        res.on('end', () => resolve({status: res.statusCode, headers: res.headers, text}));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.end(body);
    });
  }
  const post = (data, headers = {}) =>
    send(path, 'POST', JSON.stringify(data), {origin, 'content-type': 'application/json', ...headers});
  return {inbox, send, post, origin};
}

test('collector advertises its version and serves the local page and its public files', async t => {
  const {send, inbox} = await start(t);
  const info = await send(path + '/info');
  assert.equal(info.status, 200);
  assert.deepEqual(JSON.parse(info.text), {version: 1});
  assert.equal(info.headers['access-control-allow-origin'], undefined);
  const page = await send('/');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
  assert.equal(page.text, (await send('/index.html?local')).text);
  const assets = [...page.text.matchAll(/(?:src|href)="([\w./-]+\.(?:css|svg|js))"/g)];
  assert.ok(assets.some(m => m[1].startsWith('data/')));
  for (const [, src] of assets) {
    const result = await send('/' + src);
    assert.equal(result.status, 200, src);
    assert.match(result.headers['content-type'], /javascript|text\/css|image\/svg\+xml/, src);
  }
  assert.ok(!fs.existsSync(inbox));
});

test('concurrent retries create one normalized suggestion, never overwrite it or expose it by GET', async t => {
  const {send, post, inbox} = await start(t);
  const data = {...example, name: '  ' + example.name, extra: 'ignored'};
  const retries = await Promise.all([post(data), post(data)]);
  assert.deepEqual(retries.map(r => r.status).sort(), [200, 201]);
  for (const res of retries) assert.deepEqual(JSON.parse(res.text), {id: example.id});
  assert.equal((await post({...example, details: 'changed'})).status, 409);
  const file = example.id + '.json';
  assert.deepEqual(fs.readdirSync(inbox), [file]);
  assert.deepEqual(JSON.parse(fs.readFileSync(join(inbox, file), 'utf8')), example);
  for (const url of [
    path, path + '/' + example.id, '/inbox/', '/inbox/' + file, '/data/../inbox/' + file,
    '/%2e%2e/inbox/' + file, '/server.mjs', '/tests/server.test.cjs', '/README.md'
  ]) assert.equal((await send(url)).status, 404, url);
});

test('proceedings and corrections must target an existing edition', async t => {
  const {inbox, post} = await start(t);
  const fix = {...example, name: '', year: '', kind: 'fix', eventId: 'icis-2027', details: 'Updated venue'};
  assert.equal((await post({...fix, eventId: 'missing'})).status, 400);
  assert.equal((await post({...fix, details: ''})).status, 400);
  assert.equal((await post({...fix, kind: 'proceedings'})).status, 400);
  assert.equal((await post(fix)).status, 201);
  const policy = {...fix, id: randomUUID(), kind: 'proceedings', status: 'No', details: ''};
  assert.equal((await post(policy, {'content-type': 'application/json; charset=UTF-8'})).status, 201);
  assert.equal(fs.readdirSync(inbox).length, 2);
});

test('foreign origins, missing origin, unexpected host and non-JSON requests cannot write', async t => {
  const {send, post, inbox, origin} = await start(t);
  assert.equal((await post(example, {origin: 'https://example.org'})).status, 403);
  assert.equal((await post(example, {origin: origin + '1'})).status, 403);
  assert.equal((await post(example, {origin: 'http://example.org', host: 'example.org'})).status, 403);
  assert.equal((await send(path, 'POST', JSON.stringify(example), {'content-type': 'application/json'})).status, 403);
  assert.equal((await post(example, {'content-type': 'text/plain'})).status, 415);
  assert.equal((await send(path, 'OPTIONS')).status, 405);
  assert.equal((await send('/index.html', 'POST')).status, 405);
  assert.ok(!fs.existsSync(inbox));
});

test('malformed, oversized and invalid suggestions are rejected before creating any files', async t => {
  const {send, post, inbox, origin} = await start(t);
  assert.equal((await send(path, 'POST', '{', {origin, 'content-type': 'application/json'})).status, 400);
  const oversized = {...example, details: '📅'.repeat(5000)};
  assert.equal((await post(oversized)).status, 413);
  assert.equal((await post(oversized, {'transfer-encoding': 'chunked'})).status, 413);
  for (const data of [null, {}, {...example, id: '../invalid'}, {...example, source: 'file:///tmp'},
    {...example, name: ''}, {...example, details: 'x'.repeat(2001)}]) {
    assert.equal((await post(data)).status, 400);
  }
  assert.ok(!fs.existsSync(inbox));
});

test('an unavailable inbox never produces a false delivery receipt', async t => {
  const {post, inbox} = await start(t);
  fs.writeFileSync(inbox, 'Existing file');
  const result = await post(example);
  assert.equal(result.status, 500);
  assert.equal(JSON.parse(result.text).id, undefined);
  assert.equal(fs.readFileSync(inbox, 'utf8'), 'Existing file');
});

test('the preview counts page views separately from visits with only country totals and local days', async t => {
  const privateRows = [];
  const {send, origin, inbox} = await start(t, {
    clock: () => new Date('2026-12-28T15:01:02.003Z'),
    recordVisit: visit => privateRows.push(visit)
  });
  const report = async () => JSON.parse((await send('/api/visits')).text);
  const record = (data, from = origin) => send('/api/visits', 'POST', JSON.stringify(data),
    {origin: from, 'content-type': 'application/json'});
  assert.deepEqual(await report(), {rows:[], daily:[]});
  assert.equal((await record({zone:'Asia/Tokyo', newVisit:true}, 'https://example.org')).status, 403);
  assert.equal((await record({zone:'Asia/Tokyo', newVisit:1})).status, 400);
  assert.equal((await record(null)).status, 400);
  assert.deepEqual(await report(), {rows:[], daily:[]});
  for (const zone of ['America/New_York', 'Asia/Tokyo', 'UTC']) {
    assert.equal((await record({zone, newVisit:true})).status, 200);
  }
  await record({zone:'Asia/Tokyo', newVisit:false});
  await record({zone:'Asia/Tokyo', newVisit:true});
  await record({zone:'untrusted input', newVisit:true, note:'Discard this'});
  const totals = await report();
  assert.deepEqual(totals, {
    rows: [
      {country:'US', lastVisit:'2026-12-28', views:1, visits:1},
      {country:'JP', lastVisit:'2026-12-29', views:3, visits:2},
      {country:null, lastVisit:'2026-12-28', views:2, visits:2}
    ],
    daily: [
      {date:'2026-12-28', views:3, visits:3},
      {date:'2026-12-29', views:3, visits:2}
    ]
  });
  assert.equal(privateRows.length, 5);
  assert.deepEqual(privateRows[0], {zone:'America/New_York',
    local:'2026-12-28T10:01:02.003-05:00', utc:'2026-12-28T15:01:02.003Z'});
  assert.equal(privateRows.at(-1).zone, 'Unknown');
  assert.deepEqual(await report(), totals, 'reading totals never increments views');
  assert.deepEqual(JSON.parse((await send('/api/visits?details=true&format=csv')).text), totals);
  for (const url of ['/api/visits.csv','/api/visits/private','/counter/visits.mjs','/visits.csv'])
    assert.equal((await send(url)).status, 404);
  assert.equal((await send('/visitor-map.svg')).status, 200);
  assert.equal((await send('/visitor-countries.json')).status, 200);
  assert.ok(!fs.existsSync(inbox));
});
