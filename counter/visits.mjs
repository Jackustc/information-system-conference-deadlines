// Only known time zones enter the log. Never accept client-supplied timestamps.
export function localTimestamp(instant, zone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone:zone, timeZoneName:'longOffset',
    year:'numeric', month:'2-digit', day:'2-digit', hourCycle:'h23',
    hour:'2-digit', minute:'2-digit', second:'2-digit', fractionalSecondDigits:3
  }).formatToParts(instant);
  const p = Object.fromEntries(parts.map(({type,value}) => [type,value]));
  const offset = p.timeZoneName.slice(3) || '+00:00';
  return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'.'+p.fractionalSecond+offset;
}

// Shared with the hosted counter. The report contains no log entries.
export function createCounter(zones, recordVisit = () => {}, prior = {rows:[], daily:[]}) {
  const countries = new Map(prior.rows.map(row => [row.country,row]));
  const days = new Map(prior.daily.map(day => [day.date,day]));
  const known = zone => Object.prototype.hasOwnProperty.call(zones,zone);
  function add(date, zone, visit) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const country = known(zone) ? zones[zone] : null;
    const row = countries.get(country) || {country, views:0, visits:0, lastVisit:null};
    const day = days.get(date) || {date, views:0, visits:0};
    if (visit) {
      if (!row.lastVisit || date > row.lastVisit) row.lastVisit = date;
      row.visits++;
      day.visits++;
    }
    row.views++;
    day.views++;
    countries.set(country,row);
    days.set(date,day);
  }
  function record({zone, newVisit}, instant) {
    if (!known(zone) && zone !== 'UTC') zone = 'Unknown';
    let local;
    try { local = localTimestamp(instant, zone === 'Unknown' ? 'UTC' : zone); }
    catch { zone = 'Unknown'; local = localTimestamp(instant, 'UTC'); }
    const date = local.slice(0,10);
    const visit = newVisit || !countries.has(known(zone) ? zones[zone] : null);
    if (visit) recordVisit({zone, local, utc:instant.toISOString()});
    add(date, zone, visit);
    return {date, zone, visit, local};
  }
  function report() {
    return {rows:[...countries.values()], daily:[...days.values()]};
  }
  return {record, add, report};
}
