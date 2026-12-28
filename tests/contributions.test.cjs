const test = require('node:test');
const assert = require('node:assert/strict');
require('../contributions.js');

test('GitHub draft links preserve source parameters and omit local submission metadata', () => {
  const record = {
    id:'private-id', createdAt:'2026-12-28T00:00:00.000Z', eventId:'local-event-id',
    kind:'proceedings', status:'Yes', source:'https://example.org/call?a=1&b=2#publication',
    details:'Papers & posters\nSee §2.'
  };
  const draft = new URL(ISContributions.issueDraft('https://github.com/example/catalog',record,'IS 2027'));
  assert.equal(draft.origin + draft.pathname, 'https://github.com/example/catalog/issues/new');
  assert.equal(draft.searchParams.get('title'),'Proceedings · IS 2027');
  assert.equal(draft.searchParams.get('body'), 'IS 2027\n\nProposed proceedings status · Yes\n\n'+record.source+'\n\n'+record.details);
  assert.deepEqual([...draft.searchParams.keys()],['title','body']);
});
