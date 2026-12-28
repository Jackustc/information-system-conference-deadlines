
'use strict';

(() => {
  const editor = $('#list-editor');
  const directory = new Map();
  for (const e of events) {
    const key = S.series(e);
    if (!directory.has(key)) directory.set(key, []);
    directory.get(key).push(e);
  }
  const allSeries = [...directory.entries()].map(([id,editions]) => ({
    id, editions, latest: editions.sort((a,b) => b.year-a.year)[0]
  })).sort((a,b) => a.latest.short.localeCompare(b.latest.short,'en'));

  function changeList() {
    persist('lists',lists);
    if (state.nav === 'calendar') {
      state.onlyStars = true;
      persist('focus',true);
    }
    resetFilters();
    filtersChanged();
  }
  $('#list-picker').addEventListener('change',ev => {
    S.select(lists,ev.target.value);
    changeList();
  });
  $('#only-stars').addEventListener('change',ev => {
    state.onlyStars = ev.target.checked;
    persist('focus',state.onlyStars);
    filtersChanged();
  });
  function editStars(creating) {
    const current = activeList();
    const selection = new Set(creating ? [] : current.stars);
    editor.innerHTML = `<div class="dialog-heading">
      <h2 id="editor-title">${creating ? 'New conference list' : 'Edit conference list'}</h2>
      <button class="icon-btn" data-dismiss aria-label="Close">${icon('x')}</button>
    </div>
    <p>Star a conference once to follow every edition. Lists stay in this browser.</p>
    <form id="list-form">
      <label>List name<input id="list-name" required maxlength="40" value="${creating?'':esc(current.name)}" placeholder="e.g. AI workshops"></label>
      <div class="directory-heading"><label for="find-series">Choose conferences</label>
        <span id="selected-count" aria-live="polite"></span></div>
      <input id="find-series" type="search" placeholder="Search all conferences and workshops" autocomplete="off">
      <div id="series-options"></div>
      <p role="alert" id="list-error" class="form-error" hidden></p>
      <div class="form-actions">
        ${!creating && lists.lists.length>1 ? '<button type="button" class="danger" id="delete-list">Delete list</button>':''}
        <button class="secondary" type="button" data-dismiss>Cancel</button>
        <button type="submit" class="primary">${creating?'Create list':'Save changes'}</button>
      </div>
    </form>
    <div id="confirm-delete" hidden>
      <p>Delete “${esc(current.name)}” and its ${current.stars.length} stars? Other lists will stay intact.</p>
      <div class="form-actions"><button id="keep-list" class="secondary">Keep list</button>
      <button class="primary" id="remove-list">Delete list</button></div>
    </div>`;
    const options = $('#series-options');
    const updateCount = () => $('#selected-count').textContent = `${selection.size} starred`;
    const ordered = [...allSeries].sort((a,b) => Number(selection.has(b.id))-Number(selection.has(a.id)));
    function fillOptions() {
      const query = $('#find-series').value;
      const visible = ordered.filter(s=>s.editions.some(e => C.matches(e,{query,subjects:new Set()})));
      options.innerHTML = visible.map(({id,latest:e}) =>
        `<button type="button" data-series="${esc(id)}" aria-pressed="${selection.has(id)}">
          ${icon('star')}<span><b>${esc(e.short)}</b><small>${esc(e.name)}</small></span></button>`
      ).join('') || '<p>No matching conferences. Try a name or acronym.</p>';
      options.scrollTop = 0;
    }
    options.onclick = ev => {
      const button = ev.target.closest('button');
      if (!button) return;
      const key = button.dataset.series;
      if (selection.has(key)) selection.delete(key); else selection.add(key);
      button.setAttribute('aria-pressed',selection.has(key));
      updateCount();
    };
    $('#find-series').oninput = fillOptions;
    $('#find-series').onkeydown = ev => { if (ev.key === 'Enter') ev.preventDefault(); };
    $('#list-form').onsubmit = ev => {
      ev.preventDefault();
      try {
        if (creating) S.add(lists,$('#list-name').value);
        else S.rename(lists,$('#list-name').value);
        activeList().stars = [...selection];
        editor.close();
        changeList();
      } catch (error) {
        $('#list-error').textContent = error.message;
        $('#list-error').hidden = false;
        $('#list-name').focus();
      }
    };
    if ($('#delete-list')) {
      const confirmDelete = value => {
        $('#list-form').hidden = value;
        $('#confirm-delete').hidden = !value;
        $(value?'#keep-list':'#delete-list').focus();
      };
      $('#delete-list').onclick = () => confirmDelete(true);
      $('#keep-list').onclick = () => confirmDelete(false);
      $('#remove-list').onclick = () => {
        S.remove(lists);
        editor.close();
        changeList();
      };
    }
    updateCount();
    fillOptions();
    editor.showModal();
    $(creating ? '#list-name' : '#find-series').focus();
  }

  // A suggestion is always separate from the verified event data. Only the optional
  // loopback collector accepts live posts. Opening index.html works fully offline.
  const {validate,labels} = globalThis.ISContributions;
  const dialog = $('#contributions');
  const form = $('#suggestion-form');
  const field = name => form.elements.namedItem(name);
  const eventById = new Map(events.map(e=>[e.id,e]));
  const storageKey = 'is-deadlines-suggestions';
  const repository = location.protocol === 'https:' && $('#repository')?.href;
  const history = [];
  const savedRecords = load('suggestions',[]);
  if (Array.isArray(savedRecords)) {
    for (const entry of savedRecords) {
      try {
        history.push({record:validate(entry.record,events), delivered:entry.delivered===true});
      } catch { /* A malformed record must not prevent opening the other submissions. */ }
    }
  }
  let kind, busy = false, collector = false;
  const localHost = location.protocol === 'http:' && ['127.0.0.1','localhost'].includes(location.hostname);
  const ready = localHost ? fetch('/api/suggestions/info',{redirect:'error',signal:AbortSignal.timeout(3000)})
    .then(r=>r.ok?r.json():null).then(info=>{collector = info?.version===1;})
    .catch(()=>{}) : Promise.resolve();

  function destination() {
    $('#destination').textContent = collector
      ? 'This goes to the local review inbox. The catalog changes only after review.'
      : repository ? 'Save a draft here, then review it on GitHub. Submitted GitHub issues are public. Leave out personal information.'
      : 'Saved in this browser. Export the suggestion after submitting to share it for review.';
    $('#suggestion-form [type=submit]').textContent = collector ? 'Submit for review' : repository ? 'Save draft' : 'Submit suggestion';
    if (repository) $('.history-intro p').textContent = 'Drafts stay in this browser. Review on GitHub to file a public issue.';
  }
  ready.then(destination);
  const orderedEvents = [...events].sort((a,b)=>a.short.localeCompare(b.short,'en') || b.year-a.year);
  field('eventId').innerHTML = '<option value="">Choose an event</option>' +
    orderedEvents.map(e=>`<option value="${esc(e.id)}">${esc(e.short)} ${e.year}</option>`).join('');

  function updateKind(value) {
    kind = value;
    const isNew = value==='conference', policy = value==='proceedings';
    for (const b of $$('[data-kind]')) b.setAttribute('aria-pressed',b.dataset.kind===kind);
    $('#new-fields').hidden = !isNew;
    $('#event-field').hidden = isNew;
    $('#policy-field').hidden = !policy;
    field('name').disabled = field('year').disabled = !isNew;
    field('eventId').disabled = isNew;
    field('status').disabled = !policy;
    field('details').required = kind==='fix';
    $('#source-label').textContent = isNew ? 'Official event website' : policy ? 'Source for the proceedings policy' : 'Supporting source or affected link';
    $('#details-label').textContent = isNew ? 'Call and submission details (optional)' : policy ? 'Track or publication details (optional)' : 'What should change?';
    field('details').placeholder = isNew ? 'Include relevant topics, submission types, dates and time zones if known.'
      : policy ? 'Which tracks publish papers or abstracts? Mention any opt-outs.'
      : 'Describe the issue and the correction. For deadlines, include the track and time zone.';
    $('#form-error').hidden = true;
  }
  field('eventId').onchange = () => { field('status').value = ''; };
  function page(name) {
    for (const b of $$('.dialog-tabs button')) b.setAttribute('aria-pressed',b.dataset.page===name);
    $('#submission-count').textContent = history.length || '';
    form.hidden = name!=='form';
    $('#history').hidden = name!=='history';
    $('#receipt').hidden = name!=='receipt';
    if (name==='history') {
      $('#import-message').hidden = true;
      showHistory();
    }
    dialog.scrollTop=0;
  }
  function openContribution(type,id) {
    if (busy) return;
    form.reset();
    field('eventId').value = id || '';
    updateKind(type);
    page('form');
    dialog.showModal();
    field(type==='conference' ? 'name' : type==='proceedings' ? 'status' : 'details').focus({preventScroll:true});
  }
  function title(record) {
    const e=eventById.get(record.eventId);
    return e ? `${e.short} ${e.year}` : `${record.name} ${record.year}`.trim();
  }
  function saveHistory() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(history));
      return true;
    } catch { return false; }
  }
  async function deliver(record) {
    const response = await fetch('/api/suggestions',{
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(record),
      redirect:'error',signal:AbortSignal.timeout(7000)
    });
    if (!response.ok || (await response.json()).id!==record.id) throw Error('Submission was not confirmed.');
  }
  function showHistory() {
    $('#records').innerHTML = history.map(({record:r,delivered})=>`
      <article class="record">
        <div class="record-header"><span>${labels[r.kind]} · ${fmt(r.createdAt.slice(0,10))}</span>
        <span>${delivered?'Sent to local inbox':'Local copy'}</span></div>
        <h3>${esc(title(r))}</h3>
        ${r.status?`<p>Proposed proceedings status · <b>${r.status}</b></p>`:''}
        ${r.details ? `<p class="record-text">${esc(r.details)}</p>`:''}
        <div class="record-buttons">
          ${link(r.source,'Source')}
          ${repository ? `<button data-issue="${r.id}">Review on GitHub ${icon('out')}</button>` : ''}
          ${!delivered && collector ? `<button data-deliver="${r.id}">Send to inbox</button>`:''}
          <button data-download="${r.id}">${icon('download')}Export JSON</button>
        </div>
      </article>`).join('') || '<p class="none">No submissions yet. Suggest a new event or help verify a listing.</p>';
  }
  function receipt(entry,persistent) {
    const {record,delivered}=entry;
    const message = delivered ? 'Submitted to the local review inbox' : persistent ? 'Saved in this browser' : 'Export before closing this page';
    const detail = repository ? 'Review on GitHub sends this draft to GitHub. It becomes public only after you submit the issue there.'
      : delivered ? 'The submission is pending review. The catalog is unchanged.'
      : (collector ? 'Delivery was not confirmed. ' : '') +
        (persistent ? 'Export this suggestion and share the file with a maintainer for review.' : 'Browser storage is unavailable. Export this suggestion to keep a copy.');
    $('#receipt').innerHTML = `<div class="receipt-symbol">${icon(delivered?'check':persistent?'check':'info')}</div>
      <h3 tabindex="-1">${message}</h3>
      <p>${labels[record.kind]} · ${esc(title(record))}</p><p>${detail}</p>
      <div class="form-actions"><button class="secondary" data-download="${record.id}">${icon('download')}Export JSON</button>
      ${repository ? `<button class="primary" data-issue="${record.id}">Review on GitHub ${icon('out')}</button>` :
        '<button class="primary" data-dismiss>Done</button>'}</div>`;
    page('receipt');
    $('#receipt h3').focus({preventScroll:true});
  }
  function setBusy(value) {
    busy=value;
    for(const button of dialog.querySelectorAll('button')) button.disabled=value;
    dialog.setAttribute('aria-busy',value);
    if (value) $('#destination').textContent='Saving your suggestion…';
    else destination();
  }
  dialog.oncancel = ev=>{if (busy) ev.preventDefault();};
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (busy) return;
    const value = key => field(key).disabled?'':field(key).value.trim();
    let record;
    try {
      record=validate({
        id:crypto.randomUUID(),createdAt:new Date().toISOString(),kind,
        eventId:value('eventId'),name:value('name'),year:value('year'),
        status:value('status'),source:value('source'),details:value('details')
      },events);
    } catch (err) {
      $('#form-error').textContent = err.message;
      $('#form-error').hidden = false;
      return;
    }
    setBusy(true);
    const entry={record,delivered:false};
    await ready;
    if (collector) {
      try {await deliver(record); entry.delivered=true;} catch { /* Retain a retryable local copy. */ }
    }
    history.unshift(entry);
    const persistent = saveHistory();
    setBusy(false);
    form.reset();
    updateKind('conference');
    receipt(entry,persistent);
  };

  function exportFile(record) {
    const blob = new Blob([JSON.stringify(record,null,2)+'\n'],{type:'application/json'});
    const url = URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.download=`is-${record.kind}-${record.id}.json`;
    a.href=url;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  function report(message) {
    $('#import-message').textContent=message;
    $('#import-message').hidden=false;
    dialog.scrollTop=0;
  }
  $('#suggestion-file').onchange = async ev => {
    const file=ev.target.files[0];
    ev.target.value='';
    if (!file) return;
    try {
      if (file.size>32768) throw Error('Choose a single exported suggestion under 32 KB.');
      const record=validate(JSON.parse(await file.text()),events);
      if (history.some(h=>h.record.id===record.id)) throw Error('This submission is already in the list.');
      history.unshift({record,delivered:false});
      report(saveHistory()?'Imported for review. The catalog is unchanged.':'Imported for this visit only. Browser storage is unavailable.');
      $('#submission-count').textContent=history.length;
      showHistory();
    } catch (err) {
      report(err instanceof SyntaxError?'Choose an exported JSON suggestion.':err.message);
    }
  };

  document.addEventListener('click',async ev=>{
    const btn=ev.target.closest('button');
    if (!btn) return;
    const d=btn.dataset;
    if ('dismiss' in d) btn.closest('dialog').close();
    else if (btn.id==='edit-stars' || 'editStars' in d || btn.id==='new-list') editStars(btn.id==='new-list');
    else if (d.contribute) openContribution(d.contribute,btn.closest('article')?.id);
    else if (d.kind) updateKind(d.kind);
    else if (d.page) page(d.page);
    else if (btn.id==='import') $('#suggestion-file').click();
    else if (d.issue && repository) {
      const {record} = history.find(h=>h.record.id===d.issue);
      window.open(ISContributions.issueDraft(repository,record,title(record)), '_blank', 'noopener,noreferrer');
    }
    else if (d.download) exportFile(history.find(h=>h.record.id===d.download).record);
    else if (d.deliver && collector && !busy) {
      const entry=history.find(h=>h.record.id===d.deliver);
      setBusy(true);
      try {
        await deliver(entry.record);
        entry.delivered=true;
        saveHistory();
        showHistory();
        report('Submitted to the local inbox for review.');
      } catch {report('Delivery was not confirmed. Your local copy is available to export or retry.');}
      finally {setBusy(false);}
    }
  });
})();
