
'use strict';

const C = globalThis.ISCore;
const events = globalThis.IS_EVENTS;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const paths = {
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
  star: 'm12 2 3.05 6.27 6.95 1.02-5.02 4.88 1.18 6.88L12 17.8l-6.16 3.25 1.18-6.88L2 9.29l6.95-1.02Z',
  plus: 'M12 4v16M4 12h16',
  edit: 'm15 5 4 4M3 21l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L4 16Z',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 12h20M12 2q-8 10 0 20 8-10 0-20Z',
  moon: 'M20.8 14.4A9.4 9.4 0 0 1 9.6 3.2 9.2 9.2 0 1 0 20.8 14.4Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5M18.5 18.5 20 20M4 20l1.5-1.5M18.5 5.5 20 4',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  layers: 'm12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
  tag: 'M3 3h9l9 9a1.6 1.6 0 0 1 0 2.2L14.2 21a1.6 1.6 0 0 1-2.2 0l-9-9ZM8 8h.4',
  book: 'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5Q16 3 12 6Zm0 0v15',
  down: 'm6 9 6 6 6-6',
  sort: 'M7 3v18m-4-4 4 4 4-4M12 5h9m-9 5h6m-6 5h3',
  out: 'M14 3h7v7m0-7L11 13m-1-8H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-5',
  pin: 'M19.5 10c0 5.2-7.5 12-7.5 12s-7.5-6.8-7.5-12a7.5 7.5 0 1 1 15 0Zm-5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  clock: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM12 6v6l4 2',
  info: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM12 11v5m0-9v.4',
  check: 'm4 12 5 5L20 6',
  x: 'M6 6l12 12m0-12L6 18',
  download: 'M12 3v12m-5-5 5 5 5-5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3',
  left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6'
};
const icon = name => `<svg class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
$$('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem('is-deadlines-' + key)) ?? fallback; }
  catch { return fallback; }
}
function persist(key, value) {
  try { localStorage.setItem('is-deadlines-' + key, JSON.stringify(value)); }
  catch { notify('Browser storage unavailable. Changes last for this visit.'); }
}
let messageTimer;
function notify(message) {
  $('#notice').textContent = message;
  $('#notice').hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => $('#notice').hidden = true, 2400);
}
const S = globalThis.ISStars;
const lists = S.restore(load('lists',null), load('saved',[]));
const activeList = () => S.active(lists);
const starred = e => activeList().stars.includes(S.series(e));
const expanded = new Set();
const state = {
  nav: load('focus',false) ? 'saved' : 'deadlines', onlyStars: false, layout: load('view','grid'), zone: load('zone','source'), dark: load('dark',false),
  query: '', subjects: new Set(), topTier:false, location: '', kind: '', proceedings: '', showPast: false,
  sort: 'deadline', month: '', day: ''
};
// Consume the brand link once so later reloads can still restore Starred.
if (location.search === '?view=deadlines') {
  state.nav = 'deadlines';
  persist('focus',false);
  history.replaceState(history.state, '', location.pathname + location.hash);
}
const topicColors = {
  'General IS':'blue', 'Technology & society':'rose', 'Platforms':'green', 'Digital economics':'teal',
  'HCI':'pink', 'AI & analytics':'purple', 'Business school AI':'purple', 'Operations':'orange', 'Health IS':'green',
  'Security':'red', 'Strategy':'blue', 'Design science':'teal', 'Education':'orange',
  'Marketing':'pink', 'Management':'blue', 'Computing':'teal', 'IS engineering':'blue', 'E-commerce':'green',
  'Decision support':'teal', 'Data studies':'blue', 'Machine learning':'purple',
  'Data mining':'teal', 'Web search':'blue', 'Natural language processing':'purple', 'Computer vision':'purple'
};
const unique = list => [...new Set(list)].sort((a,b) => a.localeCompare(b));
const subjects = unique(events.flatMap(C.subjectsFor));
const ratings = new Map(events.map(e=>[e.id,ISPlacement.ratingsFor(e)]));
function buildSubjects() {
  $('#subjects').innerHTML = ['',...subjects].map(t=>
    `<button data-subject="${esc(t)}" aria-pressed="false">${esc(t || 'All subjects')}</button>`).join('');
}
function buildTierGuide() {
  const seen = new Set(), vhb = [], icore = [];
  for (const e of events) {
    if (seen.has(S.series(e)) || !ratings.get(e.id).length) continue;
    seen.add(S.series(e));
    for (const rating of ratings.get(e.id)) {
      if (rating.source===ISPlacement.vhbSource) vhb.push(e.short);
      else icore.push([e.short,rating.source]);
    }
  }
  $('#vhb-link').href = ISPlacement.vhbSource;
  $('#vhb-series').textContent = vhb.sort().join(' · ');
  $('#icore-series').innerHTML = icore.sort(([a],[b])=>a.localeCompare(b,'en'))
    .map(([name,source])=>link(source,esc(name))).join('');
  $('#tier-checked').textContent = 'Ratings checked ' + fmt(ISPlacement.ratingsChecked);
}
const zones = { source: 'Source time', local: 'My time', utc: 'UTC' };
const orders = { deadline:'Nearest deadline', date:'Event date', name:'Name (A–Z)', location:'Group by location' };
const regions = unique(events.map(C.regionFor).filter(Boolean));
const formats = ['Hybrid','Online only','Location unconfirmed'];
const countryIndex = new Map();
for (const e of events.filter(C.regionFor)) {
  const country = C.countryLabel(e);
  if (!countryIndex.has(country)) countryIndex.set(country,{code:e.country, cities:new Map()});
  const city = C.cityFor(e);
  if (city) countryIndex.get(country).cities.set(city,C.cityOption(e));
}
const countries = unique([...countryIndex.keys()]);
const menus = {
  location: ['pin','Location',[]],
  kind: ['tag','Event type', unique(events.map(e=>e.kind))],
  proceedings: ['book','Proceedings',['Yes','No','Unknown']],
  sort: ['sort','', Object.keys(orders)],
  zone: ['globe','', Object.keys(zones)]
};

function isSelected(key, value) {
  return state[key] === value;
}

function locationChoices(query = '') {
  const plain = text => C.normalize(text).replaceAll('.','').replaceAll(',','').trim();
  const term = plain(query);
  const matches = label => plain(label).includes(term);
  const option = (value, label=value, context=false) =>
    `<button data-option="${esc(value)}" ${context?'data-context':''} aria-pressed="${isSelected('location',value)}">${esc(label)}${icon('check')}</button>`;
  const shortcuts = [regions,formats].map(values => {
    const buttons = values.filter(matches).map(v=>option(v)).join('');
    return buttons ? `<div class="place-shortcuts">${buttons}</div>` : '';
  }).join('');
  const places = countries.map(country => {
    const {code,cities} = countryIndex.get(country);
    const countryMatch = matches(country) || matches(code);
    const visible = unique([...cities.keys()]).filter(city =>
      countryMatch || matches(city) || matches(cities.get(city)));
    if (!countryMatch && !visible.length) return '';
    return `<div class="place-country" role="group" aria-label="${esc(country)}">
      ${option(country,country,!countryMatch)}
      <div class="place-cities">${visible.map(city=>option(cities.get(city),city)).join('')}</div>
    </div>`;
  }).join('');
  const hierarchy = places ? `<div class="menu-label">Countries &amp; cities</div>${places}` : '';
  return (shortcuts + hierarchy) || '<small>No matching locations.</small>';
}

function buildMenu(key) {
  const [symbol, placeholder, options] = menus[key];
  const el = $('#' + key);
  const value = state[key];
  const title = key === 'sort' ? orders[value] : key === 'zone' ? zones[value]
    : key === 'proceedings' || key === 'location' ? placeholder : value || placeholder;
  const choices = placeholder ? ['', ...options] : options;
  const label = placeholder || (key === 'zone' ? 'Deadline time zone' : 'Sort by');
  const selectedLabel = placeholder && value ? value : title;
  el.innerHTML = `<button class="trigger ${placeholder && !isSelected(key, '') ? 'active' : ''}" aria-expanded="false"
      aria-controls="${key}-menu" aria-label="${label === selectedLabel ? label : label+', '+esc(selectedLabel)}">
      ${icon(symbol)}<span>${esc(title)}</span>${icon('down')}</button>
    <div class="menu" id="${key}-menu" hidden role="group" aria-label="${label}">
    ${key==='location' ? `<button data-group-location aria-pressed="${state.sort==='location'}">${icon('sort')}Group by location${icon('check')}</button>` : ''}
    ${choices.map(v => {
      const caption = key === 'zone' ? zones[v] : key === 'sort' ? orders[v] : v ||
        (key === 'kind' ? 'All event types' : key === 'location' ? 'All locations' : key === 'proceedings' ? 'All policies' : placeholder);
      const selected = isSelected(key,v);
      return `<button data-option="${esc(v)}" aria-pressed="${selected}">
        ${esc(caption)}${icon('check')}</button>`;
    }).join('')}
    ${key==='location' ? `<label class="place-search">${icon('search')}<input type="search" id="find-location" aria-label="Find a city, country or region" placeholder="Find a city, country or region" autocomplete="off"></label>
      <div id="location-choices">${locationChoices()}</div>` : ''}
    ${key==='zone' ? `<small>My time uses ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. Dates without a confirmed cutoff stay as published.</small>` : ''}
    </div>`;
  if (key === 'location') {
    $('#find-location').oninput = ev => {
      $('#location-choices').innerHTML = locationChoices(ev.target.value);
      $('#location-choices').scrollTop = 0;
    };
    $('#find-location').onkeydown = ev => {
      if (ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        $('#location-choices [data-option]:not([data-context])')?.click();
      }
    };
  }
}
function closeMenus() {
  $$('.trigger[aria-expanded=true]').forEach(t => {
    t.setAttribute('aria-expanded','false');
    t.nextElementSibling.hidden = true;
  });
}
function selectOption(menu, button) {
  const key = menu.id, value = button.dataset.option;
  state[key] = value;
  if (key === 'zone') persist(key,value);
  closeMenus();
  buildMenu(key);
  menu.firstElementChild.focus({preventScroll:true});
  filtersChanged();
}

function updateSettings() {
  document.documentElement.dataset.theme = state.dark ? 'dark' : 'light';
  $('#theme').innerHTML = icon(state.dark ? 'sun' : 'moon');
  $('#theme').title = `Use ${state.dark ? 'light' : 'dark'} theme`;
  $('#theme').setAttribute('aria-label', $('#theme').title);
  $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === state.layout));
  $$('[data-nav]').forEach(b => {
    if (b.dataset.nav === state.nav) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const current = activeList();
  $('#saved-count').textContent = current.stars.length;
  $('#saved-count').hidden = !current.stars.length;
  $('#star-tools').hidden = state.nav === 'deadlines';
  $('#calendar-focus').hidden = state.nav !== 'calendar';
  $('#only-stars').checked = state.onlyStars;
  $('#list-picker').innerHTML = lists.lists.map(l =>
    `<option value="${esc(l.id)}">${esc(l.name)} (${l.stars.length})</option>`).join('');
  $('#list-picker').value = current.id;
  $('#show-past').checked = state.showPast;
  $('#top-tier').checked = state.topTier;
  for (const b of $$('#subjects button')) {
    const t = b.dataset.subject;
    b.setAttribute('aria-pressed',t ? state.subjects.has(t) : !state.subjects.size);
  }
  $('[data-group-location]').hidden = state.nav === 'calendar';
  $('[data-group-location]').setAttribute('aria-pressed', state.sort === 'location');
}

const dateFormat = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const fmt = d => dateFormat.format(Date.parse(d));
function eventDates(e) {
  if (!e.start) return 'Dates unconfirmed';
  if (!e.end || e.end === e.start) return fmt(e.start);
  if (e.start.slice(0,7) === e.end.slice(0,7)) return fmt(e.start).split(',')[0] + '–' + Number(e.end.slice(-2)) + ', ' + e.year;
  if (e.start.slice(0,4) === e.end.slice(0,4)) return fmt(e.start).split(',')[0] + ' – ' + fmt(e.end);
  return fmt(e.start) + ' – ' + fmt(e.end);
}
function due(d, mode = state.zone) {
  const parts = C.clock(d,mode);
  const time = [parts.time, parts.zone].filter(Boolean).join(' ');
  const warning = !parts.time ? 'Time unspecified' : !parts.zone ? 'Zone unspecified'
    : !d.offset ? 'Offset unverified' : '';
  return [fmt(parts.date), time, warning].filter(Boolean).map(esc).join(' · ');
}
function link(url, text, cls='') {
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="${cls}">${text}${icon('out')}</a>`;
}
function tag(topic) {
  return `<button class="topic ${topicColors[topic]}" data-topic="${esc(topic)}" title="Filter by ${esc(topic)}">${esc(topic)}</button>`;
}
function clockText(d, now) {
  const { days, hours, minutes, seconds } = C.countdown(d, now);
  if (!hours) return days === 0 ? 'Due today' : `${days} ${days === 1 ? 'day' : 'days'} left`;
  return `${days}<small>d</small> ${hours}<small>h</small> ${minutes}<small>m</small> ${seconds}<small>s</small>`;
}
function statusBlock(row,now) {
  const { event:e, next:d, pending, past, last } = row;
  if (!d) {
    if (!past && !last && e.window) return `<div class="counter muted">
      <span class="submission">Submission window</span>
      <strong class="status">${esc(e.window)}</strong>
      <span class="due">Exact deadline unannounced</span></div>`;
    const heading = past ? 'Past event' : last ? 'Deadlines passed' : (e.status || 'Unverified');
    return `<div class="counter muted">
      <span class="submission">${last ? esc(last.type) : 'Submission deadline'}</span>
      <strong class="status">${heading}</strong>
      <span class="due">${last ? due(last) : 'See organizer updates'}</span></div>`;
  }
  const left = C.countdown(d,now).days;
  return `<div class="counter ${left < 7 ? 'urgent' : left < 14 ? 'soon' : ''}">
    <div class="submission"><span>${esc(d.type)}</span>${pending.length>1 ? `<button class="extra" data-detail title="See all submissions">+${pending.length-1} more</button>` : ''}</div>
    <div class="digits" role="timer" data-time="${e.id}" aria-label="Time to submission">${clockText(d, now)}</div>
    <div class="due">${icon('clock')}${due(d)}</div>
  </div>`;
}
function starButton(e) {
  const active = starred(e);
  const title = active ? `Unstar ${e.short} in ${activeList().name}` : `Star ${e.short} in ${activeList().name} across all editions`;
  return `<button class="save icon-btn" title="${esc(title)}" aria-label="${esc(title)}" aria-pressed="${active}" data-save>${icon('star')}</button>`;
}
function card(row, now) {
  const {event:e} = row;
  const open = expanded.has(e.id);
  return `<article class="card" id="${e.id}" aria-labelledby="${e.id}-title">
    <div class="summary">
      <div class="identity">
        <div class="title-line">
          <h3 id="${e.id}-title">${link(e.site,esc(e.short)+' '+e.year)}</h3>
          <span class="kind">${esc(e.kind)}</span>
        </div>
        <p class="fullname">${esc(e.name)}</p>
        <div class="meta">
          <span>${icon('calendar')}${eventDates(e)}</span>
          <span>${icon('pin')}${esc(e.location || 'Location unconfirmed')}</span>
        </div>
        <div class="tags">
          <span class="kind">${esc(e.kind)}</span>
          ${e.topics.map(tag).join('')}
          <button class="policy" data-policy title="View proceedings evidence">${icon('book')}Proceedings · <b class="policy-${e.proceedings.status}">${e.proceedings.status}</b></button>
        </div>
      </div>
      ${statusBlock(row,now)}
      <div class="actions">${starButton(e)}
        <button data-detail class="details" aria-controls="${e.id}-detail" aria-expanded="${open}">Details ${icon('down')}</button>
      </div>
    </div>
    <div class="expanded" id="${e.id}-detail" ${open?'':'hidden'}>${open ? details(row,now) : ''}</div>
  </article>`;
}


function details(row, now) {
  const {event:e, deadlines} = row;
  const p = e.proceedings;
  const sources = ratings.get(e.id);
  const school = ISPlacement.schoolFor(e);
  const {utd} = ISPlacement;
  const items = deadlines.map(d => {
    const closed = C.passed(d,now);
    const alt = state.zone === 'source' ? 'local' : 'source';
    const altTime = C.instant(d) === null ? '' : `<small>${alt==='local'?'My time':'Source time'} · ${due(d,alt)}</small>`;
    return `<li>
      <div class="track-name"><strong>${esc(d.type)}</strong>
        ${closed? '<span class="closed">Passed</span>' : ''}
        ${d.note ? `<small>${esc(d.note)}</small>`:''}</div>
      <div class="track-date">${due(d)}${altTime}</div>
      <div class="track-links">${link(d.source,'Source')}
        <button class="export" data-export="${e.deadlines.indexOf(d)}" title="Save deadline to calendar">${icon('download')}.ics</button>
      </div>
    </li>`;
  }).join('');
  return `<section>
    <div class="detail-head"><h4>Submission deadlines</h4>
      <div>${link(e.site,'Official site')}${e.seriesSite ? link(e.seriesSite,'Series site') : ''}${e.tracks ? link(e.tracks,'Tracks') : ''}${e.call && e.call!==e.site ? link(e.call,deadlines.length?'Call for submissions':'Organizer updates') : ''}</div>
    </div>
    ${e.note ? `<p>${esc(e.note)}</p>`:''}
    ${e.organizer ? `<p class="organizer">Organizer · ${link(e.organizer.source,esc(e.organizer.name))}</p>` : ''}
    ${school ? `<p class="school-ranking">Business school · ${esc(school.name)} · ${link(utd.source, 'No. '+school.rank+' worldwide (UTD, '+utd.period+')')}</p>` : ''}
    ${sources.length ? `<p class="ratings">Conference ratings · ${sources.map(r=>link(r.source,esc(r.label))).join(' · ')}</p>` : ''}
    ${items ? `<ul class="tracks">${items}</ul>`:''}
    <div class="publication">
      <div><strong>Proceedings · ${p.status}</strong><p>${esc(p.note)} ${link(p.source,'Source')}</p></div>
      <button class="text-button" data-contribute="proceedings">${icon('book')}Verify proceedings</button>
    </div>
    <div class="contribute-row">
      <span class="verified">${icon('check')}Checked ${fmt(e.checked)}</span>
      <button class="text-button" data-contribute="fix">${icon('edit')}Suggest a fix</button>
    </div>
  </section>`;
}
function downloadDeadline(e,index) {
  const d = e.deadlines[index];
  const data = C.calendarFile(e,d,Date.now());
  const file = URL.createObjectURL(new Blob([data], {type:'text/calendar;charset=utf-8'}));
  const anchor = document.createElement('a');
  anchor.href=file;
  anchor.download=`${e.id}-${index+1}.ics`;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(file),5000);
}

function filterChips() {
  const chips = [];
  if (state.kind) chips.push(`<button class="topic blue" data-reset="kind">${esc(state.kind)} ${icon('x')}</button>`);
  if (state.location) chips.push(`<button class="topic purple" data-reset="location">${icon('pin')}${esc(state.location)} ${icon('x')}</button>`);
  if (state.proceedings) chips.push(`<button class="topic teal" data-reset="proceedings">Proceedings · ${state.proceedings} ${icon('x')}</button>`);
  $('#active-filters').hidden = !chips.length && !state.subjects.size && !state.topTier;
  $('#active-filters').innerHTML = chips.join('') + '<button class="text-button" data-clear>Clear filters</button>';
}

function calendarView(rows,now) {
  const entries = new Map();
  for (const row of rows) {
    for (const d of row.deadlines) {
      const date = C.clock(d,state.zone).date;
      if (!entries.has(date)) entries.set(date, new Map());
      entries.get(date).set(row.event.id,row);
    }
  }
  const today = C.localDay(now);
  if (!state.month) {
    const dates = [...entries.keys()].sort();
    state.month = (dates.find(d=>d>=today) || dates.at(-1) || today).slice(0,7);
  }
  const first = new Date(state.month + '-01T00:00Z');
  const previous = d => new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+d,1));
  const monthName = first.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
  const offset = (first.getUTCDay()+6)%7;
  const length = new Date(previous(1)-1).getUTCDate();
  const visible = new Map();
  const cells = Array.from({length:Math.ceil((length+offset)/7)*7},(_,i) => {
    const n = i-offset+1;
    if (n < 1 || n>length) return '<div class="outside"></div>';
    const date = state.month+'-'+String(n).padStart(2,'0');
    const matches = [...(entries.get(date)?.values() || [])];
    for (const r of matches) if (!state.day || date===state.day) visible.set(r.event.id,r);
    const label = matches.map(r=>r.event.short).join(', ');
    return `<button class="cal-day${date===today?' today':''}${date<today?' before':''}" data-day="${date}"
      aria-label="${esc(fmt(date)+' '+label)}" aria-pressed="${state.day===date}" ${matches.length?'':'disabled'}>
      <span>${n}</span>${matches.slice(0,2).map(r=>`<b>${esc(r.event.short)}</b>`).join('')}
      ${matches.length>2?`<em>+${matches.length-2} more</em>`:''}
      ${matches.length?`<strong>${matches.length}</strong>`:''}
    </button>`;
  });
  $('#calendar').innerHTML = `<div class="calendar-wrap">
    <div class="month"><h3>${monthName}</h3><div>
      <button class="text-button" data-month="${today.slice(0,7)}">Today</button>
      <button aria-label="Previous month" class="icon-btn" data-month="${C.utcDay(previous(-1)).slice(0,7)}">${icon('left')}</button>
      <button aria-label="Next month" class="icon-btn" data-month="${C.utcDay(previous(1)).slice(0,7)}">${icon('right')}</button>
    </div></div>
    <div class="month-grid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=>`<div class="weekday">${day}</div>`).join('')}${cells.join('')}</div>
    </div>
    <div class="cal-caption"><h3>${state.day?fmt(state.day):'This month'} · ${visible.size} ${visible.size===1?'event':'events'}</h3>
    ${state.day?'<button class="text-button" data-day="">Show entire month</button>':''}</div>`;
  // Reflect the submission on the selected day even when another track is due sooner.
  return [...visible.values()].map(r => {
    const focus = r.deadlines.filter(d => C.clock(d,state.zone).date.startsWith(state.day || state.month));
    const pending = focus.filter(d => !C.passed(d,now));
    return {...r, next:pending[0], pending, last:focus.at(-1)};
  });
}

function groupedCards(rows, now) {
  const groups = new Map();
  for (const row of rows) {
    const country = C.countryLabel(row.event);
    if (!groups.has(country)) groups.set(country, []);
    groups.get(country).push(row);
  }
  return [...groups].map(([country, group]) => {
    const region = C.regionFor(group[0].event);
    const heading = `<h3 class="location-group">${icon('pin')}${esc(country)}
      ${region ? `<span>${esc(region)}</span>` : ''}
      <small>${group.length} ${group.length===1?'event':'events'}</small></h3>`;
    if (!region) return heading + group.map(row=>card(row,now)).join('');
    const cities = new Map();
    for (const row of group) {
      const city = C.cityFor(row.event) || 'City unconfirmed';
      if (!cities.has(city)) cities.set(city,[]);
      cities.get(city).push(row);
    }
    return heading + [...cities].map(([city, editions]) =>
      `<section class="city-group" aria-label="${esc(city)}, ${esc(country)}">
        <h4>${esc(city)}${editions.length>1 ? `<span>${editions.length}</span>` : ''}</h4>
        ${editions.map(row=>card(row,now)).join('')}
      </section>`).join('');
  }).join('');
}

function blockNote(event) {
  const {utd, blockFor} = ISPlacement;
  switch (blockFor(event)) {
    case 'is':
      return '<p class="block-note">Includes IS conferences organized by AIS or its chapters, AIS-affiliated conferences, and INFORMS events such as CIST and the INFORMS Annual Meeting.</p>';
    case 'schools':
      return `<p id="business-schools" class="block-note">Includes IS conferences and workshops organized by schools in the ${link(utd.source, 'UTD Top 100 Business School Research Rankings')} (worldwide, ${utd.period}).</p>`;
    default:
      return '';
  }
}

let showing = new Map();
let nextChange = Infinity;
function render() {
  const now = Date.now();
  const isCalendar = state.nav === 'calendar';
  const isSaved = state.nav === 'saved' || (isCalendar && state.onlyStars);
  const eligible = events.filter(e => (!isSaved || starred(e)) &&
    (!state.topTier || ratings.get(e.id).length) && C.matches(e,state))
    .map(e=>C.describe(e,now));
  const archive = state.showPast ? [] : eligible.filter(r=>r.past);
  const hidden = archive.length;
  const pastLabel = state.query.trim() && hidden === 1
    ? 'Show past event · ' + esc(archive[0].event.short) + ' ' + archive[0].event.year
    : `Show ${hidden} past ${hidden===1?'event':'events'}`;
  const rows = eligible.filter(r=>state.showPast || !r.past).sort((a,b)=>C.compare(a,b,state.sort,state.zone));
  $('.list-controls').hidden = isCalendar;
  $('#calendar').hidden = !isCalendar;
  $('#results-title').textContent = isCalendar ? 'Submission calendar' : isSaved ? 'Starred events'
    : state.showPast ? 'All events' : 'Upcoming events';
  $('#total').textContent = rows.length;
  $('#total').hidden = isCalendar;
  const result = isCalendar ? calendarView(rows,now) : rows;
  showing = new Map(result.map(r=>[r.event.id,r]));
  const isEmpty = isSaved && !activeList().stars.length;
  const empty = `<div class="empty">${icon(isSaved?'star':isCalendar?'calendar':'search')}
    <h3>${isEmpty?'No starred conferences yet':isCalendar?'No deadlines this month':hidden?'No upcoming matches':'No matching events'}</h3>
    <p>${isEmpty?'Star conferences on the Deadlines page or choose several at once.':hidden?`${hidden} matching past ${hidden === 1?'event is':'events are'} hidden.`
      :isCalendar?'Choose another month or adjust the filters.':'Try a different search or clear your filters.'}</p>
    ${isEmpty?'<button data-edit-stars>Choose conferences</button>':hidden?`<button data-past>${pastLabel}</button>`:'<button data-clear>Clear filters</button>'}
  </div>`;
  $('#cards').className = state.layout;
  const renderBlock = block => {
    const cards = !isCalendar && state.sort === 'location'
      ? groupedCards(block,now) : block.map(r=>card(r,now)).join('');
    return blockNote(block[0].event) + cards;
  };
  $('#cards').innerHTML = result.length
    ? globalThis.ISPlacement.blocks(result).map(renderBlock).join('<hr class="block-divider">')
    : empty;
  $('#more').innerHTML = result.length && hidden ? `<button data-past>${pastLabel} ${icon('down')}</button>`:'';
  filterChips();
  updateSettings();
  // A source date can roll over before or after the viewer's midnight.
  nextChange = Math.min(C.nextCalendarDay(now),...result.map(({next:d})=>
    d ? C.instant(d) ?? C.nextCalendarDay(now,d.offset) : Infinity
  ));
}
function resetFilters() {
  state.query = $('#search').value = '';
  state.subjects.clear();
  state.topTier = false;
  state.proceedings = state.kind = state.location = '';
  ['location','kind','proceedings'].forEach(buildMenu);
}
function filtersChanged() {
  state.day = '';
  state.month = '';
  render();
}
function toggleDetails(article, forceOpen=false) {
  const row = showing.get(article.id);
  const panel = article.querySelector('.expanded');
  const open = forceOpen || panel.hidden;
  if (open) expanded.add(article.id); else expanded.delete(article.id);
  panel.hidden = !open;
  panel.innerHTML = open ? details(row,Date.now()) : '';
  article.querySelector('.details').setAttribute('aria-expanded',open);
  if (forceOpen) panel.querySelector('.publication').scrollIntoView({block:'nearest'});
}

document.addEventListener('click', ev => {
  const target = ev.target;
  const btn = target.closest('button');
  const menu = target.closest('.dropdown');
  if (!menu) closeMenus();
  if (target.closest('a')) return;
  if (menu) {
    if (btn?.classList.contains('trigger')) {
      const open = btn.getAttribute('aria-expanded') === 'true';
      closeMenus();
      if (!open) {
        if (menu.id === 'location') {
          $('#find-location').value = '';
          $('#location-choices').innerHTML = locationChoices();
          $('#location-choices').scrollTop = 0;
        }
        btn.setAttribute('aria-expanded','true');
        btn.nextElementSibling.hidden = false;
        btn.nextElementSibling.scrollTop = 0;
      }
    } else if (btn?.hasAttribute('data-group-location')) {
      state.sort = state.sort === 'location' ? 'deadline' : 'location';
      closeMenus();
      buildMenu('sort');
      menu.firstElementChild.focus({preventScroll:true});
      render();
    } else if (btn?.hasAttribute('data-option')) selectOption(menu, btn);
    return;
  }
  if (!btn) {
    const summary = target.closest('.summary');
    if (summary && !window.getSelection()?.toString()) toggleDetails(summary.closest('article'));
    return;
  }
  const d = btn.dataset;
  if (btn.id === 'theme') {
    state.dark = !state.dark;
    persist('dark',state.dark);
    updateSettings();
  } else if (btn.id === 'tier-help') {
    $('#tier-guide').showModal();
  } else if (btn.id === 'about') {
    $('#guide').showModal();
  } else if (d.nav) {
    if (d.nav === 'calendar' && state.nav !== 'calendar') state.onlyStars = state.nav === 'saved';
    if (d.nav === 'saved' && state.nav !== 'saved') resetFilters();
    state.nav = d.nav;
    persist('focus',state.nav === 'saved' || (state.nav === 'calendar' && state.onlyStars));
    filtersChanged();
  } else if (d.view) {
    state.layout = d.view;
    persist('view',d.view);
    $('#cards').className = state.layout;
    updateSettings();
  } else if (d.month) {
    state.month = d.month;
    state.day = '';
    render();
  } else if ('day' in d) {
    state.day = state.day===d.day?'':d.day;
    render();
    if (state.day) $('.cal-caption').scrollIntoView({block:'start'});
  } else if ('subject' in d) {
    if (!d.subject) state.subjects.clear();
    else if (state.subjects.has(d.subject)) state.subjects.delete(d.subject);
    else state.subjects.add(d.subject);
    filtersChanged();
  } else if (d.topic) {
    state.subjects = new Set([d.topic]);
    filtersChanged();
    $('#subjects').scrollIntoView({block:'nearest'});
  } else if (d.reset) {
    state[d.reset] = '';
    buildMenu(d.reset);
    filtersChanged();
  } else if ('clear' in d) {
    resetFilters();
    filtersChanged();
  } else if ('past' in d) {
    state.showPast = true;
    filtersChanged();
  } else {
    const article = btn.closest('article.card');
    if (!article) return;
    const e = showing.get(article.id).event;
    if ('detail' in d || 'policy' in d) toggleDetails(article,'policy' in d);
    if ('export' in d) downloadDeadline(e,Number(d.export));
    if ('save' in d) {
      const added = S.toggle(lists,e);
      notify(`${e.short} ${added ? 'added to' : 'removed from'} ${activeList().name}`);
      persist('lists',lists);
      if (state.nav === 'saved' || (state.nav === 'calendar' && state.onlyStars)) render();
      else {
        for (const card of $$('.card')) {
          const other = showing.get(card.id).event;
          if (S.series(e) === S.series(other)) card.querySelector('.save').outerHTML = starButton(other);
        }
        article.querySelector('.save').focus({preventScroll:true});
        updateSettings();
      }
    }
  }
});
document.addEventListener('keydown',ev => {
  if ($('dialog[open]')) return;
  if (ev.key === 'Escape') {
    const opened = $('.trigger[aria-expanded=true]');
    closeMenus();
    opened?.focus();
  }
  if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.target.closest('input')) {
    ev.preventDefault();
    closeMenus();
    $('#search').focus();
  }
});
document.addEventListener('focusin',ev=>{
  if (!ev.target.closest('.dropdown')) closeMenus();
});
$('#search').addEventListener('input',ev=>{
  state.query = ev.target.value;
  filtersChanged();
});
$('#top-tier').addEventListener('change',ev=>{
  state.topTier = ev.target.checked;
  filtersChanged();
});
$('#show-past').addEventListener('change',ev=>{
  state.showPast = ev.target.checked;
  filtersChanged();
});

function tick() {
  const now = Date.now();
  if (now >= nextChange) {
    const focused = document.activeElement;
    const oldCards = $('#cards');
    const position = oldCards.contains(focused) ? [...oldCards.querySelectorAll('a,button')].indexOf(focused) : -1;
    render();
    if (position!==-1) oldCards.querySelectorAll('a,button')[position]?.focus({preventScroll:true});
    return;
  }
  for (const el of $$('[data-time]')) {
    const deadline = showing.get(el.dataset.time).next;
    if (C.instant(deadline)!==null) {
      el.innerHTML = clockText(deadline,now);
      const remaining = C.instant(deadline)-now;
      el.parentElement.classList.toggle('urgent',remaining < 7*86400000);
      el.parentElement.classList.toggle('soon',remaining >= 7*86400000 && remaining < 14*86400000);
    }
  }
}
buildSubjects();
buildTierGuide();
Object.keys(menus).forEach(buildMenu);
$('#coverage').textContent = `${events.length} event editions · Last checked ${fmt(events.map(e=>e.checked).sort().at(-1))}.`;
render();
setInterval(tick,1000);
document.addEventListener('visibilitychange',()=>{ if (!document.hidden) tick(); });
