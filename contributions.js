
'use strict';

// Shared by the offline form, JSON import, and optional local inbox.
globalThis.ISContributions = (() => {
  const labels = {conference:'New event', proceedings:'Proceedings', fix:'Correction'};
  const limits = {id:36,createdAt:24,kind:12,eventId:160,name:180,year:4,status:7,source:2048,details:2000};

  function validate(input, events) {
    const row = {};
    for (const [key,limit] of Object.entries(limits)) {
      const value = input?.[key];
      if (typeof value !== 'string' || value.length > limit || value.includes('\0')) {
        throw Error(`Invalid suggestion field “${key}”.`);
      }
      row[key] = value.trim();
    }
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(row.id) ||
        !Number.isFinite(Date.parse(row.createdAt)) || new Date(row.createdAt).toISOString() !== row.createdAt) {
      throw Error('The suggestion ID or timestamp is invalid.');
    }
    if (!Object.hasOwn(labels,row.kind)) throw Error('Choose a contribution type.');
    if (row.kind === 'conference') {
      if (!row.name) throw Error('Enter a conference or workshop name.');
      if (row.year && !/^[1-9]\d{3}$/.test(row.year)) throw Error('Use a four-digit year.');
      if (row.eventId) throw Error('New suggestions cannot replace a catalog entry.');
    } else {
      if (!events.some(e=>e.id === row.eventId)) throw Error('Choose an edition in this catalog.');
      if (row.name || row.year) throw Error('The event name and year must match the catalog.');
    }
    if (row.kind === 'proceedings') {
      if (!['Yes','No','Unknown'].includes(row.status)) throw Error('Select a proceedings status.');
    } else if (row.status) throw Error('Choose Proceedings to report a publication policy.');
    if (row.kind === 'fix' && !row.details) throw Error('Describe the change you recommend.');
    let url;
    try { url = new URL(row.source); } catch { /* Give the same hint for malformed links. */ }
    if (!/^https?:\/\/[^\s\\]+$/i.test(row.source) || !url?.hostname || url.username || url.password) {
      throw Error('Enter a full public source URL starting with https:// or http://.');
    }
    return row;
  }
  // Build a draft only when the visitor chooses to share. Leave browser IDs,
  // submission history and timestamps out of public issues.
  function issueDraft(repository, record, eventTitle) {
    const url = new URL(repository + '/issues/new');
    const heading = labels[record.kind] + ' · ' + eventTitle;
    const body = [
      eventTitle, record.status && 'Proposed proceedings status · ' + record.status,
      record.source, record.details
    ].filter(Boolean).join('\n\n');
    url.searchParams.set('title', heading.replace(/[\r\n]+/g,' '));
    url.searchParams.set('body', body);
    return url.href;
  }
  return {labels,validate,issueDraft};
})();
