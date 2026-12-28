// Count page loads outside the catalog's render and countdown loops.
(() => {
  'use strict';
  const local = location.protocol === 'http:' && ['127.0.0.1','localhost'].includes(location.hostname);
  const live = location.origin === 'https://jackustc.github.io' &&
    /^\/information-system-conference-deadlines\/(index\.html)?$/.test(location.pathname);
  const endpoint = local ? '/api/visits' : live && document.currentScript.dataset.counter;
  if (!endpoint) return; // No counting on offline copies, forks or unrelated Pages sites.

  const byId = id => document.getElementById(id);
  const badge = byId('view-counter');
  const dialog = byId('visitor-map');
  const download = byId('download-daily');
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  const key = 'is-deadlines-last-view';
  const now = Date.now();
  let last;
  try { last = JSON.parse(localStorage.getItem(key)); } catch { /* Storage may be disabled. */ }
  const newVisit = last?.zone !== zone || !Number.isFinite(last.time) ||
    Math.abs(now - last.time) >= 30 * 60 * 1000;
  const format = number => number.toLocaleString('en-US');
  // The server already supplied a local calendar day. Keep it in that zone.
  const dateFormat = new Intl.DateTimeFormat('en-US', {dateStyle:'medium', timeZone:'UTC'});
  const day = date => date ? dateFormat.format(new Date(date + 'T00:00:00Z')) : '—';

  dialog.querySelector('.preview-label').hidden = !local;
  byId('map-privacy').hidden = local;
  const buttons = dialog.querySelectorAll('.map-switch button');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const option of buttons) {
        option.setAttribute('aria-pressed', String(option === button));
        byId(option.getAttribute('aria-controls')).hidden = option !== button;
      }
    });
  }

  function showDays(daily) {
    const body = byId('daily-rows');
    body.replaceChildren();
    const csv = ['Local date,Visits,Page views'];
    for (const {date, visits, views} of daily.sort((a,b) => b.date.localeCompare(a.date))) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(visits) || !Number.isSafeInteger(views)) continue;
      const row = body.insertRow();
      row.insertCell().textContent = day(date);
      row.insertCell().textContent = format(visits);
      row.insertCell().textContent = format(views);
      csv.push([date, visits, views].join(','));
    }
    if (download.href) URL.revokeObjectURL(download.href);
    download.href = URL.createObjectURL(new Blob([csv.join('\r\n') + '\r\n'], {type:'text/csv;charset=utf-8'}));
  }

  function showCounts({rows, daily}, pins) {
    const views = rows.reduce((sum, row) => sum + row.views, 0);
    const visits = rows.reduce((sum, row) => sum + row.visits, 0);
    const label = format(views) + (views === 1 ? ' page view' : ' page views');
    byId('view-total').textContent = label;
    badge.setAttribute('aria-label', label + '. Open visitor map');
    byId('map-views').textContent = format(views);
    byId('map-visits').textContent = format(visits);
    const points = byId('visit-points');
    const table = byId('map-rows');
    points.replaceChildren();
    table.replaceChildren();
    const countries = new Intl.DisplayNames('en', {type:'region'});
    for (const row of rows.sort((a,b) => b.visits-a.visits || b.views-a.views || String(a.country).localeCompare(String(b.country)))) {
      const place = row.country ? countries.of(row.country) : 'Unknown';
      const tr = table.insertRow();
      tr.insertCell().textContent = place;
      tr.insertCell().textContent = day(row.lastVisit);
      tr.insertCell().textContent = format(row.visits);
      tr.insertCell().textContent = format(row.views);
      if (!row.country || !Object.hasOwn(pins, row.country)) continue;
      const [lat, lon] = pins[row.country];
      const point = document.createElementNS(points.namespaceURI, 'circle');
      point.setAttribute('cx', 2 * (180 + lon));
      point.setAttribute('cy', 2 * (90 - lat));
      point.setAttribute('r', 7);
      const title = document.createElementNS(points.namespaceURI, 'title');
      title.textContent = place + ' · ' + format(row.views) + (row.views === 1 ? ' view' : ' views');
      point.append(title);
      points.append(point);
    }
    showDays(daily);
    badge.hidden = false;
  }

  async function stats(options) {
    const response = await fetch(endpoint, {
      mode:local ? 'same-origin' : 'cors', credentials:'omit', referrerPolicy:'no-referrer',
      cache:'no-store', ...options
    });
    if (!response.ok) throw new Error('View counter unavailable');
    return response.json();
  }
  // One fixed map point per country. The API never gives us the visitors’ zones.
  const pins = fetch('visitor-countries.json', {mode:'same-origin',credentials:'omit'})
    .then(response => response.json()).catch(() => ({}));
  badge.addEventListener('click', () => {
    dialog.showModal();
    Promise.all([stats(), pins]).then(([data, points]) => showCounts(data, points))
      .catch(() => {}); // Keep the last totals if the refresh fails.
  });
  // A quick reload can occur before the cross-origin response arrives.
  try { localStorage.setItem(key, JSON.stringify({zone, time:now})); } catch { /* Storage may be disabled. */ }
  Promise.all([stats({
    method:'POST', keepalive:true, headers:{'Content-Type':local ? 'application/json' : 'text/plain'},
    body:JSON.stringify({zone, newVisit})
  }), pins]).then(([data, points]) => showCounts(data, points))
    .catch(() => {}); // The catalog also works if counting is blocked.
})();
