// IS Deadlines • run setup once as the owner. Keep the Sheet restricted.
function setup() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('logId');
  if (id) return;
  const headers = ['Local date','Time zone','New visit','Local visit timestamp','UTC visit timestamp'];
  const book = Sheets.Spreadsheets.create({
    properties:{title:'IS Deadlines – Private visitor log'},
    sheets:[{
      properties:{title:'Visits', gridProperties:{frozenRowCount:1, columnCount:5}},
      data:[{
        columnMetadata:[130,200,100,275,240].map(pixelSize => ({pixelSize})),
        rowData:[{values:headers.map(label => ({
          userEnteredValue:{stringValue:label},
          userEnteredFormat:{textFormat:{bold:true}}
        }))}]
      }]
    }]
  });
  props.setProperty('logId',book.spreadsheetId);
  console.log(book.spreadsheetUrl);
}

function localTimestamp(instant, zone) {
  return Utilities.formatDate(instant, zone, "yyyy-MM-dd'T'HH:mm:ss.SSSZ")
    .replace(/([+-]\d\d)(\d\d)$/, '$1:$2');
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// Query parameters cannot select a sheet, a range or a detailed export.
function doGet() {
  return report_(null);
}

function doPost(e) {
  let data;
  try {
    const body = e.postData.contents;
    if (body.length <= 256) data = JSON.parse(body);
  } catch (error) { /* Invalid request. */ }
  if (!data || typeof data.zone !== 'string' || typeof data.newVisit !== 'boolean') {
    return json_({error:'Invalid view'});
  }
  return report_({zone:data.zone, newVisit:data.newVisit});
}

function report_(input) {
  const instant = new Date();
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const id = PropertiesService.getScriptProperties().getProperty('logId');
    const cache = CacheService.getScriptCache();
    const key = 'countries-v1';
    const previous = JSON.parse(cache.get(key) || 'null');
    // Read only the date, time zone and visit flag. The private timestamp
    // columns are never queried, including when restoring from a cold cache.
    function restore() {
      const counter = createCounter(ZONES);
      const rows = Sheets.Spreadsheets.Values.get(id, 'Visits!A2:C').values || [];
      for (const [date, zone, flag] of rows) counter.add(date, zone, String(flag) === '1');
      return {end:rows.length+1, totals:counter.report()};
    }
    let state = previous || restore();
    if (input) {
      let entry;
      const counter = createCounter(ZONES, row => { entry = row; }, state.totals);
      const {date, zone, visit} = counter.record(input, instant);
      const value = [date, zone, visit ? 1 : 0, entry ? entry.local : '', entry ? entry.utc : ''];
      const result = Sheets.Spreadsheets.Values.append({values:[value]}, id, 'Visits!A:E', {valueInputOption:'RAW'});
      const range = result.updates.updatedRange;
      // If a previous append succeeded but its cache write failed, resync.
      const end = state.end + 1;
      state = range.endsWith(':E'+end) ? {end, totals:counter.report()} : restore();
    }
    const snapshot = JSON.stringify(state);
    if (snapshot.length < 95000) cache.put(key,snapshot,21600);
    return json_(state.totals);
  } catch (error) {
    return json_({error:'Counter unavailable'});
  } finally {
    lock.releaseLock();
  }
}
