// The catalog owns its lists. Only an explicit save sends their combined series IDs.
(() => {
  'use strict';
  if (location.origin!=='https://jackustc.github.io' || !['/information-system-conference-deadlines/','/information-system-conference-deadlines/index.html'].includes(location.pathname)) return;
  const config = document.currentScript.dataset;
  const api = config.api.replace(/\/+$/, '');
  const mock = config.mock === 'true';
  const google = config.google === 'true';
  // Keep the local inbox confined to loopback. The public app accepts only
  // the operator's configured Apps Script web app, never a URL from a link.
  if (google && (mock ? api !== '/reminders' || location.hostname !== '127.0.0.1' :
      location.protocol !== 'https:' || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(api))) return;
  const demo = mock && new URLSearchParams(location.search).has('demo');
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const labels = new Map(events.map(e => [S.series(e), e.short]));
  const presets = [720,168,24];
  const sessionKey = 'is-reminders-session:' + (google ? 'google:' : '') + api;
  let session, account, link, messages = [], busy = false;
  try { session = sessionStorage.getItem(sessionKey); } catch { /* Tab memory still works. */ }
  function identify(token) {
    session = token;
    account = link = null;
    messages = [];
    try {
      if (session) sessionStorage.setItem(sessionKey, session);
      else sessionStorage.removeItem(sessionKey);
    } catch { /* Never fall back to persistent storage. */ }
  }

  const envelope = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/></svg>';
  const launch = id => `<button type="button" id="${id}" aria-haspopup="dialog" aria-controls="service-dialog"
    title="Email reminders" aria-label="Email reminders">${envelope}<span>Email reminders</span></button>`;
  $('.list-actions').insertAdjacentHTML('afterbegin',launch('service-open'));
  $('.list-controls').insertAdjacentHTML('afterbegin',launch('service-deadlines'));
  const dialog = document.createElement('dialog');
  dialog.id = 'service-dialog';
  dialog.setAttribute('aria-labelledby','service-title');
  dialog.innerHTML = `<div class="svc-header">
    <div class="svc-row"><span class="svc-emblem">${envelope}</span>
      <div><h2 id="service-title" tabindex="-1">Email reminders</h2>
        <small>${google && mock ? 'Local preview · Simulated Gmail and Apps Script. No email leaves this device.' :
          mock ? 'Local preview · All email goes to the mock inbox.' : 'Submission alerts for your starred conferences.'}</small></div>
      <button type="button" class="icon-btn" id="service-close" aria-label="Close reminders">${icon('x')}</button>
    </div>
    <div class="svc-tabs" role="group" aria-label="Reminder views">
      <button id="service-settings">Settings</button>
      <button id="service-schedule" hidden>Schedule</button>
      ${mock ? '<button id="service-inbox">Mock inbox</button>' : ''}
      <button id="service-logout" hidden>Sign out</button>
    </div>
  </div>
  <div id="service-note" role="status" hidden></div>
  <div id="service-error" role="alert" hidden></div>
  <div id="service-panel"></div>`;
  document.body.append(dialog);
  const panel = $('#service-panel');
  const btn = (id, text, kind='link') =>
    `<button type="button" id="service-${id}" class="svc-${kind}">${text}</button>`;
  const submit = label => `<button type="submit" id="service-submit" class="svc-primary">${label}${icon('right')}</button>`;
  const tags = stars => stars.map(key => `<span>${esc(labels.get(key) || key)}</span>`).join('');
  const lead = h => h > 24 && h%24 === 0 ? h/24+' days' : h+(h === 1 ? ' hour' : ' hours');
  const stamp = (ms, zone) => esc(new Intl.DateTimeFormat('en-US', {
    timeZone:zone, month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
  }).format(ms));

  function notice(text='', error=false) {
    const field = $(error ? '#service-error' : '#service-note');
    field.textContent = text;
    field.hidden = !text;
    if (error && text) dialog.scrollTop = 0;
  }
  function render(view, html, message) {
    $('#service-schedule').hidden = $('#service-logout').hidden = !account;
    for (const tab of $$('.svc-tabs button:not(#service-logout)')) {
      tab.setAttribute('aria-pressed',String(tab.id === 'service-'+view));
    }
    notice('',true);
    notice(message);
    panel.innerHTML = html;
    dialog.scrollTop = 0;
    if (!dialog.open && !busy) dialog.showModal();
    else if (!dialog.contains(document.activeElement)) $('#service-title').focus({preventScroll:true});
  }
  async function call(route, data) {
    let response, result;
    try {
      // ContentService redirects to Google-hosted JSON. A text/plain POST
      // avoids preflight and keeps email addresses and tokens out of URLs.
      const common = {cache:'no-store', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(google ? 30000 : 15000)};
      response = await fetch(google ? api : api+'/'+route, google ? {
        ...common, method:'POST', credentials:mock ? 'same-origin' : 'omit', redirect:'follow',
        headers:{'Content-Type':'text/plain;charset=UTF-8'}, body:JSON.stringify({route,data:data || {}})
      } : {
        ...common,
        method:data ? 'POST' : 'GET', credentials:'same-origin', redirect:'error',
        ...(data && {headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      });
      result = await response.json();
      if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error();
    } catch { throw Error('Could not reach the reminder service. Try again in a moment.'); }
    if (!response.ok || result.error || (google && result.status >= 400)) {
      if ((response.status === 401 || (google && result.status === 401)) && data?.session) {
        identify(null);
        recovery();
      }
      throw Error(result.error || 'Could not complete this request. Please try again.');
    }
    return result;
  }
  async function run(action) {
    if (busy) return;
    notice('',true);
    try {
      const result = action();
      if (!result?.then) return;
      busy = true;
      dialog.setAttribute('aria-busy','true');
      await result;
    }
    catch (error) { notice(error.message,true); }
    finally {
      dialog.removeAttribute('aria-busy');
      busy = false;
    }
  }

  function address(value) {
    return `<label class="svc-field">${mock?'Mock email address':'Email address'}
      <input type="email" id="service-email" required maxlength="254" autocomplete="off" spellcheck="false"
        value="${esc(value ?? (mock ? 'scholar@example.test' : ''))}" ${mock?'pattern=".+@example[.]test"':''}>
      ${mock?'<small>Use a fictional address ending in @example.test.</small>':''}</label>`;
  }
  function preferences(data) {
    return `<div class="svc-tags">${tags(data.stars) || 'No conferences selected'}</div>
      <p>${data.hours.map(lead).join(' · ')} before each deadline</p><small>Times in ${esc(data.zone)}</small>`;
  }
  function recovery() {
    render('settings',`<form id="service-recovery" autocomplete="off" class="svc-narrow">
      <h3>Manage an existing subscription</h3>
      <p>Request a sign-in link to review your schedule or change your reminders from this browser.</p>
      ${google ? '<p>To stop reminders, use the unsubscribe link in an earlier email. This works even when the daily sending limit is reached.</p>' : ''}
      ${address()}
      <div class="svc-actions">${btn('back','Back')}${submit('Send sign-in link')}</div>
    </form>`);
  }
  function customRow(amount=2, unit='days') {
    return `<div class="svc-extra">
      <input type="number" data-amount aria-label="Reminder interval" min="1" max="${unit==='days'?365:8760}" required
        step="1" value="${esc(amount)}">
      <select data-unit aria-label="Interval unit">
        <option value="days">days</option><option value="hours" ${unit==='hours'?'selected':''}>hours</option>
      </select>
      <button type="button" class="icon-btn" aria-label="Remove interval" data-drop>${icon('x')}</button>
    </div>`;
  }
  function settings(draft={}, message='') {
    const ids = draft.ids || [activeList().id];
    const hours = draft.hours || account?.hours || [168,24];
    const zone = draft.zone || account?.zone || localZone;
    const zones = new Set([localZone,'UTC',zone,'Asia/Kolkata',...(Intl.supportedValuesOf?.('timeZone') || [])]);
    const extra = draft.custom || hours.filter(h => !presets.includes(h)).map(h => h%24 ? [h,'hours'] : [h/24,'days']);
    const sample = demo && !activeList().stars.length;
    render('settings',`<form id="service-form" autocomplete="off">
      <div class="svc-columns">
        <div class="svc-stack">
          ${account ? `<section class="svc-synced">
            <h3>Currently synced</h3>
            <div class="svc-tags">${tags(account.stars) || 'No conferences selected'}</div>
            <p>Local edits stay in this browser until you sync. Saving a new selection replaces the conferences above.</p>
            <label class="svc-check"><input type="checkbox" id="service-sync" ${draft.sync?'checked':''}>Sync stars from this browser</label>
          </section>` : address(draft.email)}
          <section id="service-lists">
            <div class="svc-between"><h3>Starred lists</h3>${btn('edit','Edit active list')}</div>
            <div class="svc-options" role="group" aria-label="Select starred lists">
              ${lists.lists.map(l=>`<label class="svc-check">
                <input type="checkbox" data-list value="${esc(l.id)}" ${ids.includes(l.id)?'checked':''}>
                <span>${esc(l.name)}</span><small>${l.stars.length} starred</small></label>`).join('')}
            </div>
            ${sample?`<div class="svc-sample">${btn('sample','Load sample stars','secondary')}
              <small>Review ACL, TSWIM, AMCIS and ICIS in the list editor. Save changes there to keep them.</small></div>`:''}
            <div id="service-selection" aria-live="polite"></div>
          </section>
          <label class="svc-field">Time zone in emails
            <select id="service-zone">${[...zones].map(z=>`<option value="${esc(z)}" ${z===zone?'selected':''}>${esc(z.replaceAll('_',' '))}</option>`).join('')}</select>
          </label>
        </div>
        <section class="svc-times">
          <h3>Before each deadline</h3>
          <div class="svc-presets" role="group" aria-label="Reminder intervals">
            ${presets.map(h=>`<label><input type="checkbox" data-hours="${h}" ${hours.includes(h)?'checked':''}>
              <span>${icon('check')}${lead(h)}</span></label>`).join('')}
          </div>
          <div id="service-extras">${extra.map(([n,u])=>customRow(n,u)).join('')}</div>
          ${btn('add',icon('plus')+'Add custom time')}
          <small>Choose up to 10 intervals, from 1 hour to 365 days. Matching intervals count once.</small>
          <p id="service-summary" aria-live="polite"></p>
          <small>Official times take priority. For eligible date-only deadlines, we estimate 23:59 in the venue’s time zone. If we can’t verify that zone, we don’t schedule a reminder.</small>
          <small>The estimated time is unconfirmed. Check the official call because the actual deadline may be earlier.</small>
          <small>Tracks with the same cutoff share one email.</small>
          <small>If a reminder time has passed but submissions are still open, we’ll try to send one reminder immediately after confirmation or a new selection. Later reminders keep their scheduled times.</small>
        </section>
      </div>
      ${!account ? `<div class="svc-privacy">
        <label class="svc-check"><input type="checkbox" id="service-consent" required aria-describedby="service-confirm-info">
          <span>I want email reminders for these conferences.</span></label>
        <small id="service-confirm-info">New subscriptions require confirmation via an email link so others can’t sign you up without your consent.<br>
          Unsubscribe anytime${google ? ' in Settings or from any of our emails, even when sending is paused' : ''}.</small>
        ${google ? `<small>${mock ? 'This preview simulates a private Google Sheet and personal Gmail account.' :
          'The site owner stores your email, selected conference IDs, reminder times and time zone in a private Google Sheet and sends through personal Gmail.'}
          List names stay in this browser. Daily limits may delay or skip emails.</small>` :
          `<small>The service stores your email, selected conference IDs, times and time zone. List names stay in this browser.
          ${mock?'The clock and inbox are simulated.':'Resend processes the address and message for delivery, with 30-day email data retention.'}</small>`}
      </div>`:''}
      <div class="svc-actions">
        ${account ? btn('unsubscribe','Unsubscribe','danger') : btn('recover','Already subscribed?')}
        ${submit(account?'Save changes':'Subscribe')}
      </div>
    </form>`, message);
    summarize();
  }

  function readDraft() {
    const ids = $$('[data-list]:checked').map(input=>input.value);
    const sync = !account || $('#service-sync').checked;
    const stars = sync ? [...new Set(lists.lists.filter(l=>ids.includes(l.id)).flatMap(l=>l.stars))] : account.stars;
    const custom = $$('.svc-extra').map(row=>[row.querySelector('input').value,row.querySelector('select').value]);
    const selected = $$('[data-hours]:checked').map(input=>Number(input.dataset.hours));
    for (const [value,unit] of custom) selected.push(Number.isInteger(+value) ? +value*(unit==='days'?24:1) : NaN);
    return {ids,sync,stars,custom,hours:[...new Set(selected)].sort((a,b)=>b-a),
      zone:$('#service-zone').value, email:$('#service-email')?.value};
  }
  function summarize() {
    const {stars,sync,hours} = readDraft();
    $('#service-lists').hidden = !sync;
    const target = $('#service-selection');
    target.innerHTML = stars.length ? `<small>${account?'After sync':'Selected'} · ${stars.length} series</small>
      <div class="svc-tags">${tags(stars)}</div>` :
      `<small>${account?'Saving removes all synced conferences and stops future reminders.':'Select a list with stars or add conferences in the list editor.'}</small>`;
    const invalid = !hours.length || hours.length > 10 || hours.some(h=>!Number.isInteger(h) || h<1 || h>8760);
    const text = $('#service-summary');
    text.classList.toggle('svc-invalid',invalid);
    text.textContent = !hours.length ? 'Choose at least one reminder time.' :
      hours.length>10 ? 'Remove an interval to keep 10 or fewer.' :
      invalid ? 'Use whole hours or days within the allowed range.' : hours.map(lead).join(' · ');
    $('#service-submit').disabled = invalid || (!account && (!stars.length || !$('#service-consent').checked));
    if (account) $('#service-submit').firstChild.textContent = sync ? 'Save and sync' : 'Save changes';
    $('#service-add').disabled = $$('.svc-extra').length >= 10;
  }
  function edit(sample) {
    const draft = readDraft();
    dialog.close();
    $('#list-editor').addEventListener('close',()=>settings(draft),{once:true});
    $('#edit-stars').click();
    if (sample && demo && !activeList().stars.length) {
      // Select in the existing editor only. Cancel leaves the real list untouched.
      for (const key of ['acl','tswim','amcis','icis']) {
        $('#series-options [data-series="'+key+'"][aria-pressed="false"]')?.click();
      }
    }
  }

  function schedule(note) {
    const {zone,stars,hours} = account;
    if (account.catchUpRequested) note = 'Saved. An earlier reminder time has passed. Check your inbox. Sending may be delayed by quota limits.';
    if (google && account.deliveryPaused) note = 'Email delivery is paused. You can still unsubscribe.';
    else if (google && account.paused) note = 'Deadline updates are paused. These dates may be outdated. Check the official calls.';
    const jobs = [...account.jobs].sort((a,b)=>a.due-b.due);
    render('schedule',`<section class="svc-saved">
        <div class="svc-between"><h3>Currently synced</h3>${btn('back','Edit settings')}</div>
        ${preferences({zone,stars,hours})}
        <p>Use Settings to sync changes from this browser. Your starred lists stay local.</p>
      </section>
      <div class="svc-between svc-upcoming"><h3>Upcoming emails · ${jobs.length}</h3>
        ${mock && jobs.length ? btn('next',icon('clock')+'Jump to next email','secondary'):''}</div>
      ${google ? '<small>Times are estimates. Apps Script runs periodically and daily limits may delay or skip reminders. Always check the official call.</small>' : ''}
      ${mock?'<small id="service-clock"></small>':''}
      ${jobs.length ? jobs.map(job=>`<article class="svc-job">
        <div><small>${job.catchUp?'Due now · ':''}${lead(job.hours)} before</small><strong>${stamp(job.due,zone)}</strong></div>
        <div><b>${esc(job.label)}</b><p>${esc(job.tracks)}</p>
          <small>Deadline · ${stamp(job.deadline,zone)}</small></div>
      </article>`).join('') :
        google && account.deliveryPaused ? '' : '<p>No upcoming emails.</p>'}
      <div class="svc-actions">${btn('unsubscribe','Unsubscribe','danger')}${btn('refresh','Refresh schedule','secondary')}</div>`,note);
    if (mock) {
      const clock = $('#service-clock');
      call('clock').then(({now})=>{clock.textContent = 'Mock clock · '+stamp(now,zone);})
        .catch(()=>{clock.textContent = 'Mock clock unavailable';});
    }
  }
  function receipt(existing) {
    render('',`<div class="svc-narrow"><h3>Check your ${mock?'mock ':''}inbox</h3>
      ${google ? '<p>Eligible requests enter the email queue. Daily limits may delay or prevent delivery.</p>' : ''}
      ${google ? '<p>If no email arrives, check spam and try again after '+(existing?'30 minutes':'24 hours')+'.</p>' : ''}
      <p>${existing ? 'If you have a subscription, use the sign-in link within 30 minutes to manage it.' :
        'For a new subscription, follow the email link within 24 hours to review your choices and confirm. Existing subscriptions stay unchanged.'}</p>
      ${!existing ? btn('recover','Already subscribed? Request a sign-in link') : ''}
      <div class="svc-actions">${btn('back','Back to settings')}
        ${mock ? btn('read',envelope+'Open mock inbox','primary') : ''}</div></div>`);
  }
  async function review(kind, token) {
    const data = await call('inspect',{token});
    if (data.kind !== kind) throw Error('This link does not match the requested action.');
    link = {kind,token};
    const verify = kind === 'verify';
    render('',`<div class="svc-narrow"><h3>${verify?'Confirm your reminders':'Review this subscription'}</h3>
      ${preferences(data)}
      <p>${verify?'Confirm to start reminders. If a selected time has passed for an open deadline, we’ll try to send one reminder now.':'Continue to manage these reminders in this tab.'} Your local stars will stay unchanged.</p>
      <div class="svc-actions">${btn('cancel','Cancel')}
        ${btn('confirm',verify?'Confirm reminders':'Sign in','primary')}</div></div>`);
  }
  function stop(token) {
    link = token !== null ? {kind:'unsubscribe',token} : null;
    render('',`<div class="svc-narrow"><h3>Unsubscribe from all reminders?</h3>
      <p>This stops future deadline emails for this subscription. Your starred lists stay in this browser.</p>
      <div class="svc-actions">${btn('cancel','Keep reminders')}${btn('confirm-stop','Unsubscribe','stop')}</div></div>`);
  }
  function message(index) {
    const m = messages[index];
    const text = m.text.replace(/(?:https?:\/\/\S*?)?#(?:verify|access|unsubscribe)=[^\s]+/gi,'[Use the button below]')
      .replace(/\nManage reminders · [^\n]+\nUnsubscribe · [^\n]+$/,'');
    return `<article class="svc-mail"><small>To ${esc(m.to)} · ${stamp(m.at,account?.zone || localZone)}</small>
      <h3>${esc(m.subject)}</h3><p>${esc(text)}</p>
      <div class="svc-actions">
        ${m.unsubscribe ? btn('unsubscribe','Unsubscribe','danger') : ''}
        ${m.kind==='reminder' ? btn(account?'back':'recover','Manage reminders','secondary') : ''}
        ${m.action ? btn('review',m.kind==='verify'?'Review and confirm':'Review sign-in','primary'):''}
      </div></article>`;
  }
  function mailbox(index=0) {
    render('inbox',messages.length ? `<div class="svc-mailbox">
      <div class="svc-index" role="group" aria-label="Messages">${messages.map((m,i)=>
        `<button data-mail="${i}" aria-pressed="${index===i}"><b>${esc(m.subject)}</b>
          <small>${stamp(m.at,account?.zone || localZone)}</small></button>`).join('')}</div>
      ${message(index)}</div>` : '<p>Your mock inbox is empty. Request a confirmation to see the first email.</p>');
    panel.dataset.message = index;
  }
  async function inbox() {
    if (!mock) return;
    messages = (await call('inbox')).messages;
    mailbox();
  }
  async function refresh() {
    account = await call('me',{session});
    schedule();
  }
  async function confirmLink() {
    const result = await call(link.kind,{token:link.token});
    identify(result.session);
    account = result;
    schedule('Your reminders are active.');
  }
  async function advance() {
    if (!mock || !account.jobs.length) return;
    const to = Math.min(...account.jobs.map(job=>job.due));
    account = await call('advance',{session,to});
    if (google && account.expired) identify(null);
    return inbox();
  }
  async function unsubscribe() {
    await call('unsubscribe',link ? {token:link.token} : {session});
    identify(null);
    settings({},'Unsubscribed. Your starred lists are unchanged.');
  }
  async function logout() {
    const previous = session;
    identify(null);
    try { await call('logout',{session:previous}); }
    finally { settings({},'Signed out of this tab. Scheduled emails continue.'); }
  }

  function updateForm(event) {
    if (!$('#service-form')) return;
    if (event.target.matches('[data-unit]')) {
      event.target.previousElementSibling.max = event.target.value==='days' ? 365 : 8760;
    }
    summarize();
  }
  panel.addEventListener('input',updateForm);
  panel.addEventListener('change',updateForm);
  panel.addEventListener('submit',event=>{
    event.preventDefault();
    if ($('#service-submit').disabled) return;
    run(async()=>{
      const recovery = event.target.id === 'service-recovery';
      if (recovery) {
        await call('recover',{email:$('#service-email').value.trim()});
      } else {
        const {email, stars, hours, zone} = readDraft();
        if (account) {
          account = await call('update',{session,stars,hours,zone,version:account.version});
          return schedule('Saved your reminder settings.');
        }
        await call('request',{email:email.trim(),stars,hours,zone,consent:$('#service-consent').checked});
      }
      receipt(recovery);
    });
  });

  dialog.addEventListener('click',event=>{
    const button = event.target.closest('button');
    if (!button || button.type==='submit' && button.form) return;
    const {id,dataset} = button;
    if (id==='service-close') return dialog.close();
    run(()=>{
      if (dataset.mail !== undefined) return mailbox(Number(dataset.mail));
      if (dataset.drop !== undefined) {
        button.closest('.svc-extra').remove();
        summarize();
        return $('#service-add').focus();
      }
      switch (id) {
        case 'service-edit': case 'service-sample': return edit(id==='service-sample');
        case 'service-settings': case 'service-back': return settings();
        case 'service-add':
          $('#service-extras').insertAdjacentHTML('beforeend',customRow());
          summarize();
          return $('#service-extras .svc-extra:last-child input').focus();
        case 'service-recover': return recovery();
        case 'service-read': case 'service-inbox': return inbox();
        case 'service-schedule': case 'service-refresh': return refresh();
        case 'service-review': {
          const m = messages[panel.dataset.message];
          return review(m.kind==='verify'?'verify':'access',m.action);
        }
        case 'service-confirm': return confirmLink();
        case 'service-next': return advance();
        case 'service-unsubscribe':
          return stop(button.closest('.svc-mail') ? messages[panel.dataset.message].unsubscribe : null);
        case 'service-confirm-stop': return unsubscribe();
        case 'service-cancel':
          link = null;
          return account ? schedule() : settings();
        case 'service-logout': return logout();
      }
    });
  });

  function open() {
    if (busy) return dialog.showModal();
    if (!session) return settings();
    render('','<p>Loading your schedule…</p>');
    run(refresh);
  }
  $('#service-open').onclick = $('#service-deadlines').onclick = open;
  function handleLink() {
    const params = new URLSearchParams(location.hash.slice(1));
    const kind = ['verify','access','unsubscribe'].find(key=>params.has(key));
    if (kind) {
      const token = params.get(kind);
      history.replaceState(null,'',location.pathname+location.search);
      if (kind==='unsubscribe') return stop(token);
      render('',`<p>Checking this link…</p><div class="svc-actions">${btn('recover','Request a sign-in link')}</div>`);
      return run(()=>review(kind,token));
    }
    if (location.hash==='#subscribe') {
      $('[data-nav="saved"]').click();
      open();
    }
  }
  window.addEventListener('hashchange',handleLink);
  handleLink();
})();
