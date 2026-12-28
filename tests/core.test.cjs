const test = require('node:test');
const assert = require('node:assert/strict');
require('../core.js');
const C = globalThis.ISCore;

const now = Date.parse('2027-01-05T18:00:00Z');
const source = 'https://example.org/call';
const day = {type: 'Posters', date: '2027-01-09', source};
const exact = {
  type: 'Full papers', date: '2027-01-08', time: '23:59', zone: 'AoE', offset: '-12:00', source
};
const event = {
  id: 'sample-2027', short: 'Sample', year: 2027, kind: 'Workshop', name: 'Example Workshop',
  location: 'São Paulo, Brazil', topics: ['Platforms', 'HCI'], aliases: ['Example Lab'],
  start: '2027-05-01', end: '2027-05-03', deadlines: [exact, day],
  proceedings: {status: 'Unknown'}
};

test('location sorting groups regions, countries, cities and then special locations', () => {
  const records = [
    ['Online','Online'], ['USA','Boston, MA, USA'], [null,null], ['Brazil','São Paulo, Brazil'],
    ['USA','Atlanta, GA, USA'], ['Canada','Toronto, Canada'], ['India','Belagavi, India / Online'],
    ['Greece','Chania, Greece'], ['USA','Atlanta, GA, USA','2026-02-01']
  ].map(([country,location,start=event.start])=>C.describe({
    ...event, country, location, start, end:start, year:Number(start.slice(0,4)), deadlines:[]
  },now));
  const byPlace = records.sort((a,b)=>C.compare(a,b,'location')).map(({event:e}) =>
    e.location ? e.location.split(',')[0]+' '+e.year : 'Unconfirmed');
  assert.deepEqual(byPlace,['Belagavi 2027','Chania 2027','Toronto 2027','Atlanta 2027','Atlanta 2026',
    'Boston 2027','São Paulo 2027','Online 2027','Unconfirmed']);
});

test('source times preserve the source day while UTC crosses month and year boundaries', () => {
  const d = {...exact, date: '2026-12-31'};
  assert.deepEqual(C.clock(d), {date: d.date, time: '23:59', zone: 'AoE'});
  assert.deepEqual(C.clock(d, 'utc'), {date: '2027-01-01', time: '11:59', zone: 'UTC'});
  assert.equal(C.instant(d), Date.parse('2027-01-01T11:59Z'));
  assert.deepEqual(C.clock({...d, time: '24:00'}), {date: d.date, time: 'End of day', zone: 'AoE'});
  assert.equal(C.instant({...d, time: '24:00'}), Date.parse('2027-01-01T12:00Z'));

  const india = {...d, date: '2028-03-01', time: '00:10', zone: 'IST', offset: '+05:30'};
  assert.deepEqual(C.clock(india, 'utc'), {date: '2028-02-29', time: '18:40', zone: 'UTC'});
});

test('local display follows daylight saving changes at the deadline instant', t => {
  const previous = process.env.TZ;
  t.after(() => {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  });
  process.env.TZ = 'America/New_York';
  const utc = {...day, date: '2027-03-14', zone: 'UTC', offset: '+00:00'};
  assert.equal(C.clock({...utc, time: '02:15'}, 'local').date, '2027-03-13');
  assert.equal(C.clock({...utc, time: '06:59'}, 'local').time, '01:59');
  assert.equal(C.clock({...utc, time: '07:00'}, 'local').time, '03:00');
});

test('countdown rounds up partial seconds and closes exactly at the published instant', () => {
  const at = C.instant(exact);
  assert.deepEqual(C.countdown(exact, at - 90061000), {
    days: 1, hours: '01', minutes: '01', seconds: '01'
  });
  assert.equal(C.countdown(exact, at - 1).seconds, '01');
  assert.equal(C.passed(exact, at - 1), false);
  assert.equal(C.passed(exact, at), true);
  assert.deepEqual(C.countdown(exact, at + 1000), {
    days: 0, hours: '00', minutes: '00', seconds: '00'
  });
});

test('missing time or offset keeps date-only precision and does not create a UTC instant', () => {
  const late = new Date(2027, 0, 9, 23, 59).getTime();
  for (const d of [day, {...day, time: '13:00'}, {...day, time: '13:00', zone: 'PT'}]) {
    assert.equal(C.instant(d), null);
    assert.deepEqual(C.clock(d, 'utc'), C.clock(d));
    assert.deepEqual(C.countdown(d, late), {days: 0});
    assert.equal(C.passed(d, late), false);
    assert.equal(C.passed(d, late + 60000), true);
  }
  const aoeDay = {...day, zone: 'AoE', offset: '-12:00'};
  assert.equal(C.instant(aoeDay), null);
  assert.equal(C.passed(aoeDay, Date.parse('2027-01-10T11:59Z')), false);
  assert.equal(C.passed(aoeDay, Date.parse('2027-01-10T12:00Z')), true);
});

test('the next submission advances independently of event dates and input order', () => {
  const first = {...exact, date: '2027-01-04'};
  const e = {...event, deadlines: [exact, first]};
  const row = C.describe(e, now);
  assert.equal(row.next, exact);
  assert.deepEqual(row.deadlines, [first, exact]);
  assert.deepEqual(e.deadlines, [exact, first]);
  const closed = C.describe(e, C.instant(exact));
  assert.equal(closed.next, undefined);
  assert.equal(closed.last, exact);
  assert.equal(closed.past, false);
  assert.equal(C.describe(e, new Date(2027, 4, 3, 23).getTime()).past, false);
  assert.equal(C.describe(e, new Date(2027, 4, 4).getTime()).past, true);
});

test('unknown dates never generate a submission and fall back to the edition year', () => {
  const e = {...event, deadlines: [], start: null, end: null, status: 'Unannounced'};
  const row = C.describe(e, now);
  assert.equal(row.past, false);
  assert.equal(row.next, undefined);
  assert.equal(row.last, undefined);
  assert.deepEqual(row.pending, []);
  assert.equal(C.describe(e, new Date(2028, 0, 1).getTime()).past, true);
});

test('sort modes use deadline instants, event dates or names, with earlier editions grouped last', () => {
  const row = (short, changes) => C.describe({...event, short, ...changes}, now);
  const rows = [
    row('Closed', {deadlines: [{...day, date: '2026-12-01'}]}),
    row('Pending', {deadlines: [], start: null, end: null}),
    row('Past', {year: 2026, start: '2026-10-03', end: '2026-10-04', deadlines: []}),
    row('A', {deadlines: [exact]}),
    row('B', {start: '2027-05-02', deadlines: [{...exact, date:'2027-01-09', time:'01:00', offset:'+00:00', zone:'UTC'}]})
  ];
  const sorted = order => [...rows].sort((a, b) => C.compare(a, b, order)).map(r => r.event.short);
  assert.deepEqual(sorted('deadline'), ['B', 'A', 'Pending', 'Closed', 'Past']);
  assert.deepEqual(sorted('date'), ['A', 'Closed', 'B', 'Pending', 'Past']);
  assert.deepEqual(sorted('name'), ['A', 'B', 'Closed', 'Past', 'Pending']);
});

test('search combines aliases, normalized words and submission types with subject and policy filters', () => {
  const matches = changes => C.matches(event, {query: '', subjects: new Set(), ...changes});
  assert.ok(matches({query: '  LAB   sao posters 2027  '}));
  assert.ok(!matches({query: 'Lab Lisbon'}));
  assert.ok(matches({subjects: new Set(['General IS', 'HCI']), kind:'Workshop', proceedings:'Unknown'}));
  assert.ok(!matches({subjects: new Set(['Security'])}));
  assert.ok(!matches({proceedings:'No'}));
  assert.ok(!matches({kind:'Conference'}));
});

test('calendar export preserves stable distinct IDs, UTC instants and all-day source dates', () => {
  const file = C.calendarFile(event, exact, now);
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(file.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  assert.ok(file.includes('\r\nDTSTAMP:20270105T180000Z\r\n'));
  assert.ok(file.includes('\r\nDTSTART:20270109T115900Z\r\n'));
  assert.ok(file.includes('\r\nURL:' + source + '\r\n'));
  const allDay = C.calendarFile(event, day, now);
  assert.ok(allDay.includes('\r\nDTSTART;VALUE=DATE:20270109\r\n'));
  assert.match(allDay, /Calendar date only/);
  const uid = text => text.match(/^UID:(.+)$/m)[1];
  assert.notEqual(uid(file), uid(allDay));
  assert.equal(uid(file), uid(C.calendarFile(event, exact, now + 1000)));
});

test('calendar lines respect 75 UTF-8 octets and escape text without cutting multibyte characters', () => {
  const note = 'São Paulo 🎓 '.repeat(12);
  const d = {...exact, note: 'one;two,three\\four\n' + note};
  const file = C.calendarFile({...event, deadlines:[d]}, d, now);
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  const unfolded = file.replaceAll('\r\n ', '');
  assert.ok(unfolded.includes('one\\;two\\,three\\\\four\\n' + note));
});

test('source view groups deadlines by displayed day even across UTC rollover', () => {
  const a = C.describe({...event, deadlines:[exact]}, now);
  const b = C.describe({...event, deadlines:[day]}, now);
  assert.ok(C.compare(a,b,'deadline','source') < 0);
  assert.equal(C.clock(exact, 'utc').date, day.date);
});

test('the display can refresh on the next source-zone day without inventing an instant', () => {
  assert.equal(C.nextCalendarDay(Date.parse('2027-01-10T11:59Z'), '-12:00'), Date.parse('2027-01-10T12:00Z'));
  assert.equal(C.nextCalendarDay(Date.parse('2027-01-10T12:00Z'), '-12:00'), Date.parse('2027-01-11T12:00Z'));
  assert.equal(C.nextCalendarDay(Date.parse('2027-01-10T12:00Z'), '+05:30'), Date.parse('2027-01-10T18:30Z'));
});

test('the business school subject requires both affiliation and an AI topic', () => {
  const criteria = {query:'', subjects:new Set(['Business school AI'])};
  const affiliated = {...event, aliases:['business school']};
  assert.equal(C.matches(affiliated, criteria),false);
  assert.equal(C.matches({...affiliated, topics:['AI & analytics']}, criteria),true);
  assert.equal(C.matches({...event, topics:['AI & analytics']}, criteria),false);
  assert.equal(C.matches({...event, short:'SAIS'}, {query:'AI',subjects:new Set()}),false);
});
