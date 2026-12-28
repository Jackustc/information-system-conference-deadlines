const test = require('node:test');
const assert = require('node:assert/strict');
require('../stars.js');
const S = globalThis.ISStars;

test('legacy edition IDs migrate once per series, including events missing from the catalog', () => {
  const data = S.restore(null, ['icis-2026', 'icis-2027', null, '', 'former-event-2023']);
  assert.equal(S.active(data).name, 'My conferences');
  assert.deepEqual(S.active(data).stars, ['icis', 'former-event']);
  assert.equal(S.toggle(data, { id: 'icis-2028' }), false);
  assert.deepEqual(S.active(data).stars, ['former-event']);
  assert.deepEqual(S.restore(JSON.parse(JSON.stringify(data)), ['icis-2026']), data);
});

test('series uses the explicit key or only removes a trailing edition year', () => {
  assert.equal(S.series({ id: 'pre-icis-sig-dspe-2026' }), 'pre-icis-sig-dspe');
  assert.equal(S.series({ id: 'sig-dspe-2027' }), 'sig-dspe');
  assert.equal(S.series({ id: 'a-2027-workshop' }), 'a-2027-workshop');
  const data = S.restore();
  assert.equal(S.toggle(data, { id: 'old-name-2026', series: 'shared' }), true);
  assert.equal(S.toggle(data, { id: 'new-name-2027', series: 'shared' }), false);
});

test('restore repairs stale selections and ignores malformed rows and duplicate entries', () => {
  const raw = { active: 'gone', lists: [
    null, {}, { id: 'a', name: ' Work ', stars: ['x', 'x', ' ', 2, null, 'unknown'] },
    { id: 'a', name: 'Duplicate' }, { id: 'b', name: 'work' }, { id: 'c', name: 'Other', stars: {} }
  ] };
  assert.deepEqual(S.restore(raw), { active: 'a', lists: [
    { id: 'a', name: 'Work', stars: ['x', 'unknown'] }, { id: 'c', name: 'Other', stars: [] }
  ] });
  assert.deepEqual(S.restore({ lists: 'bad' }, {}), S.restore());
});

test('adding, selecting, renaming and deleting lists keeps their stars independent', () => {
  const data = S.restore(null, ['icis-2026']);
  const first = data.active;
  S.add(data, '  Workshops  ');
  const second = data.active;
  assert.notEqual(first, second);
  assert.equal(S.active(data).name, 'Workshops');
  assert.deepEqual(S.active(data).stars, []);
  S.toggle(data, { id: 'wits-2027' });
  S.rename(data, ' WORKSHOPS ');
  assert.equal(S.active(data).name, 'WORKSHOPS');
  assert.deepEqual(S.restore(JSON.parse(JSON.stringify(data))), data);
  S.select(data, first);
  assert.deepEqual(S.active(data).stars, ['icis']);
  S.remove(data);
  assert.equal(data.active, second);
  assert.deepEqual(S.active(data).stars, ['wits']);
  S.add(data, 'Fresh');
  assert.notEqual(data.active, second);
});

test('invalid changes leave selections and names intact', () => {
  const data = S.restore();
  assert.throws(() => S.remove(data), /at least one/i);
  S.add(data, 'a'.repeat(40));
  const before = JSON.stringify(data);
  for (const change of [S.add, S.rename]) {
    assert.throws(() => change(data, '  '), /name/);
    assert.throws(() => change(data, 'b'.repeat(41)), /40/);
    assert.throws(() => change(data, ' MY conferences '), /already/);
  }
  assert.throws(() => S.select(data, 'missing'), /list/);
  assert.equal(JSON.stringify(data), before);
});
