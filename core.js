// Keep venue calendar dates separate from instants. Dates alone never imply midnight.
globalThis.ISCore = (() => {
  const dayMs = 86400000;
  const pad = n => String(n).padStart(2, '0');
  const utcDay = value => new Date(value).toISOString().slice(0, 10);

  function localDay(value) {
    const d = new Date(value);
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  }

  function offsetMinutes(offset) {
    return (offset.startsWith('-') ? -1 : 1) * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4)));
  }

  function instant(d) {
    // 24:00 is reserved for sources explicitly defining the end of the stated day.
    return d.time && d.offset ? Date.parse(d.date + 'T' + d.time + d.offset) : null;
  }

  function daysLeft(d, now) {
    const today = d.offset ? utcDay(now + offsetMinutes(d.offset) * 60000) : localDay(now);
    return (Date.parse(d.date) - Date.parse(today)) / dayMs;
  }

  function nextCalendarDay(now, offset) {
    if (offset) {
      const shift = offsetMinutes(offset) * 60000;
      return (Math.floor((now + shift) / dayMs) + 1) * dayMs - shift;
    }
    const midnight = new Date(now);
    return midnight.setHours(24,0,0,0);
  }

  function passed(d, now) {
    const at = instant(d);
    return at === null ? daysLeft(d, now) < 0 : at <= now;
  }

  function clock(d, mode = 'source') {
    const at = instant(d);
    if (at === null || mode === 'source') {
      return { date: d.date, time: d.time === '24:00' ? 'End of day' : d.time, zone: d.zone };
    }
    const dt = new Date(at);
    if (mode === 'utc') return { date: utcDay(at), time: dt.toISOString().slice(11, 16), zone: 'UTC' };
    const zone = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })
      .formatToParts(dt).find(p => p.type === 'timeZoneName').value;
    return { date: localDay(at), time: pad(dt.getHours()) + ':' + pad(dt.getMinutes()), zone };
  }

  function countdown(d, now) {
    if (instant(d) === null) return { days: daysLeft(d, now) };
    const s = Math.max(0, Math.ceil((instant(d) - now) / 1000));
    return {
      days: Math.floor(s / 86400), hours: pad(Math.floor(s / 3600) % 24),
      minutes: pad(Math.floor(s / 60) % 60), seconds: pad(s % 60)
    };
  }

  // A day-only sort key orders dates on the list. It is never a submission cutoff.
  const sortKey = d => instant(d) ?? Date.parse(d.date);

  function describe(event, now) {
    const past = (event.end || event.start) ? (event.end || event.start) < localDay(now)
      : event.year < new Date(now).getFullYear();
    const deadlines = [...event.deadlines].sort((a, b) => sortKey(a) - sortKey(b));
    const pending = past ? [] : deadlines.filter(d => !passed(d, now));
    const next = pending[0];
    return { event, past, deadlines, pending, next, last: deadlines.at(-1) };
  }

  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function subjectsFor(e) {
    return e.aliases?.includes('business school') && e.topics.includes('AI & analytics')
      ? [...e.topics, 'Business school AI'] : e.topics;
  }

  // The host country belongs to the edition. Never infer it from the organizer,
  // a time zone, a conference name or the history of the series.
  const regions = {
    Africa: ['Ghana','Morocco','Nigeria','South Africa'],
    Asia: ['China','India','Indonesia','Japan','Singapore','South Korea','Taiwan'],
    Europe: ['Austria','Denmark','Finland','France','Germany','Greece','Iceland','Ireland','Italy',
      'Luxembourg','Malta','Poland','Portugal','Slovenia','Spain','Sweden','UK'],
    'North America': ['Canada','USA'],
    Oceania: ['Australia','New Zealand'],
    'South America': ['Brazil','Colombia']
  };
  const regionByCountry = new Map(Object.entries(regions)
    .flatMap(([name, countries]) => countries.map(country => [country, name])));
  const regionFor = e => regionByCountry.get(e.country);
  const labels = { USA:'United States', UK:'United Kingdom', Online:'Online only' };
  const countryLabel = e => labels[e.country] || e.country || 'Location unconfirmed';

  // Catalog locations start with the locality. Keep US state codes to distinguish
  // namesakes. Use an explicit city for city-states or nonstandard venue labels.
  function cityFor(e) {
    if (!regionFor(e) || !e.location) return null;
    if (e.city !== undefined) return e.city;
    const parts = e.location.split(',').map(part => part.trim());
    if (parts.length < 2) return null;
    return e.country === 'USA' && parts.length > 2 ? parts.slice(0,2).join(', ') : parts[0];
  }

  function cityOption(e) {
    const city = cityFor(e);
    if (!city) return null;
    return city === e.country ? city + ' (city)' : city + ', ' + e.country;
  }

  function matches(e, { query, subjects, kind, proceedings, location }) {
    if (kind && kind !== e.kind || proceedings && proceedings !== e.proceedings.status) return false;
    if (subjects.size && !subjectsFor(e).some(topic => subjects.has(topic))) return false;
    if (location && location !== regionFor(e) && location !== countryLabel(e)
        && location !== cityOption(e) && !(location === 'Hybrid' && e.hybrid)) return false;
    if (!query.trim()) return true;
    const haystack = normalize([e.short, e.name, e.year, e.kind, e.location, ...e.topics,
      e.organizer?.name, regionFor(e), countryLabel(e), cityFor(e), e.hybrid ? 'hybrid' : '',
      ...(e.aliases || []), ...e.deadlines.map(d => d.type)].join(' '));
    return normalize(query).trim().split(/\s+/).every(word =>
      word === 'ai' ? e.topics.includes('AI & analytics') || /\bai\b/.test(haystack) : haystack.includes(word));
  }

  function compare(a, b, order, mode) {
    const byName = a.event.short.localeCompare(b.event.short, 'en') || b.event.year - a.event.year;
    if (order === 'name') return byName;
    if (order === 'location') {
      // Keep virtual events and unconfirmed hosts in separate groups after the countries.
      const x = a.event, y = b.event;
      const rank = e => !e.country ? 2 : e.country === 'Online' ? 1 : 0;
      const group = rank(x) - rank(y)
        || (regionFor(x) || '').localeCompare(regionFor(y) || '', 'en')
        || countryLabel(x).localeCompare(countryLabel(y), 'en')
        || (cityFor(x) || '').localeCompare(cityFor(y) || '', 'en');
      if (group) return group;
    }
    if (a.past !== b.past) return Number(a.past) - Number(b.past);
    const byDate = (a.event.start || '9999').localeCompare(b.event.start || '9999');
    if (a.past) return -byDate || byName;
    if (order === 'date' || order === 'location') return byDate || byName;
    if (a.next && b.next) {
      // Group by the calendar dates the reader sees. A UTC rollover can otherwise put
      // tomorrow's date-only entry before today's precise cutoff in the source zone.
      const day = mode ? clock(a.next, mode).date.localeCompare(clock(b.next, mode).date) : 0;
      return day || sortKey(a.next) - sortKey(b.next) || byName;
    }
    if (a.next || b.next) return a.next ? -1 : 1;
    return Number(!!a.last) - Number(!!b.last) || byDate || byName;
  }

  function calendarFile(e, d, now) {
    const clean = s => s.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replace(/[,;]/g, '\\$&');
    const stamp = value => new Date(value).toISOString().split('.')[0].replace(/[-:]/g, '') + 'Z';
    const at = instant(d);
    const start = at === null ? 'DTSTART;VALUE=DATE:' + d.date.replaceAll('-', '') : 'DTSTART:' + stamp(at);
    const note = at === null ? 'Calendar date only. Verify the cutoff with the organizer. ' : '';
    const description = note + [d.date, d.time, d.zone, d.note, d.source].filter(Boolean).join(' ');
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//IS Deadlines//EN','BEGIN:VEVENT',
      'UID:' + e.id + '-' + e.deadlines.indexOf(d) + '@is-deadlines.local','DTSTAMP:' + stamp(now), start,
      'SUMMARY:' + clean(e.short + ' ' + e.year + ' – ' + d.type + ' deadline'),
      'DESCRIPTION:' + clean(description), 'URL:' + d.source,'TRANSP:TRANSPARENT','END:VEVENT','END:VCALENDAR'];
    const encoder = new TextEncoder();
    return lines.map(line => {
      let result = '', length = 0;
      for (const ch of line) {
        const bytes = encoder.encode(ch).length;
        if (length + bytes > 75) { result += '\r\n '; length = 1; }
        result += ch;
        length += bytes;
      }
      return result;
    }).join('\r\n') + '\r\n';
  }
  return { describe, compare, matches, subjectsFor, regionFor, countryLabel, cityFor, cityOption, normalize,
    localDay, utcDay, nextCalendarDay, instant, passed, clock, countdown, calendarFile };
})();
