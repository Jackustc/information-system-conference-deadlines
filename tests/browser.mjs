
/* Optional smoke test using the installed Chrome and an isolated, ephemeral profile.
   Chrome communicates over child process pipes. No test server or packages required. */
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync, readdirSync, readFileSync} from 'node:fs';
import {createServer} from '../server.mjs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(chrome)) throw Error('Set CHROME_PATH to an existing Chrome executable.');
const profile = mkdtempSync(join(tmpdir(), 'deadline-test-'));
const child = spawn(chrome, [
  '--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
  '--disable-background-networking', '--disable-component-update', '--disable-extensions',
  '--user-data-dir='+profile,'about:blank'
], {stdio:['ignore','ignore','ignore','pipe','pipe']});

const pending = new Map();
const failures = [];
let buffer = '', seq = 0, sessionId;
child.stdio[4].setEncoding('utf8').on('data', chunk => {
  const messages = (buffer + chunk).split('\0');
  buffer = messages.pop();
  for (const message of messages) {
    const {id,method,params,result,error} = JSON.parse(message);
    if (method === 'Runtime.exceptionThrown') failures.push(params.exceptionDetails.text);
    if (!pending.has(id)) continue;
    const {resolve,reject} = pending.get(id);
    pending.delete(id);
    if (error) reject(Error(error.message));
    else resolve(result);
  }
});
function send(method,params={}) {
  return new Promise((resolve,reject)=>{
    const id = ++seq;
    const timer = setTimeout(()=>reject(Error('Timeout in '+method)),9000);
    pending.set(id,{resolve:x=>{clearTimeout(timer);resolve(x)},reject});
    child.stdio[3].write(JSON.stringify({method, params, id, sessionId})+'\0');
  });
}
async function evaluate(expression) {
  const r = await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description);
  return r.result.value;
}
async function ready() {
  for (let tries=0; tries<100; tries++) {
    if (await evaluate('document.readyState === "complete" && !!document.querySelector(".card")')) return;
    await delay(50);
  }
  throw Error('The local catalog failed to load. '+failures.join(' '));
}
async function exercisePage() {
  const get = s=>document.querySelector(s);
  const click = s=>get(s).click();
  const check = (test,label)=>{ if(!test) throw Error(label); };
  const choose = (key, option)=>{
    if (key==='subjects') return click(`#subjects [data-subject="${option}"]`);
    click('#'+key+' .trigger');
    click(`#${key} [data-option="${option}"]`);
  };
  const search = term=>{
    get('#search').value=term;
    get('#search').dispatchEvent(new Event('input'));
  };
  const checkBlocks = (first, schools, other) => {
    const groups = [first, schools, other].filter(ids=>ids.length);
    const cards = get('#cards');
    const lines = [...cards.querySelectorAll(':scope > hr.block-divider')];
    check(lines.length===Math.max(groups.length-1,0),'one divider between nonempty blocks');
    check(lines.every(hr=>!hr.textContent.trim() && hr.offsetWidth===cards.offsetWidth),'full width separators');
    check(cards.querySelectorAll(':scope > .block-note').length===
      Number(first.length>0)+Number(schools.length>0),'only visible introductions');
    for(const [index,ids] of groups.entries()) {
      const start = index===0 ? cards.firstElementChild : lines[index-1].nextElementSibling;
      if (ids===other) {
        check(start.matches('.card,.location-group'),'remaining conferences have no heading');
      } else {
        check(start.matches('.block-note') && start.offsetWidth===cards.offsetWidth &&
          start.nextElementSibling.matches('.card,.location-group'),'full width note above matching block');
        if (ids===first) {
          for (const phrase of ['Includes IS conferences','AIS or its chapters','AIS-affiliated conferences','CIST','INFORMS Annual Meeting'])
            check(start.textContent.includes(phrase),phrase+' in first introduction');
        } else {
          const ranking = start.querySelector('a');
          check(start.id==='business-schools' && start.textContent.includes('IS conferences and workshops organized by schools') &&
            start.textContent.includes('worldwide, 2021–2025'),'school introduction');
          check(ranking?.textContent.includes('UTD Top 100 Business School Research Rankings') &&
            ranking.href===ISPlacement.utd.source && ranking.target==='_blank','official school ranking');
        }
      }
      for (const id of ids) {
        const card = get('#'+id);
        check(card && lines.filter(hr=>hr.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).length===index,
          id+' in visible block '+(index+1));
      }
    }
  };
  const checkOrder = (sort, zone) => {
    const rows = IS_EVENTS.map(e=>ISCore.describe(e,Date.now())).filter(row=>!row.past)
      .sort((a,b)=>ISCore.compare(a,b,sort,zone));
    const expected = ISPlacement.blocks(rows).map(group=>group.map(row=>row.event.id).join(',')).join(',|,');
    const visible = [...document.querySelectorAll('#cards > .card,#cards > hr')].map(el=>el.id || '|').join(',');
    check(visible===expected,'card order '+sort+' '+zone);
  };
  check(get('#amcis-2027') && !get('#icis-2026'),'initial view');
  check(get('.headline p em').textContent==='upcoming submission deadlines, counting down','short subtitle');
  check(get('#coverage').textContent.endsWith('.') && get('#view-counter').hidden,'offline footer without tracking');
  check(!get('#download-stats'),'no detailed visitor download in the shared page');
  checkBlocks(['icis-2027','hicss-2027','chita-2027','cist-2027','informs-2027','scecr-2027','wise-2027'],
    ['hcais-winter-2027','wisconsin-ai-2027','bigai-mit-2027','bizai-2027','aim-2027','bu-platforms-2027'],
    ['aom-2027','www-2027','wopa-2027',
      'informs-analytics-2027','informs-ics-2027','informs-icss-2027','informs-international-2027','msom-2027']);
  checkOrder('deadline','source');
  check(get('#cards.grid') && get('[data-view=grid][aria-pressed=true]'),'cards by default');
  check(get('#subjects [data-subject="Health IS"]').offsetWidth && get('#subjects [data-subject="Web search"]').offsetWidth,
    'subjects visible without opening a menu');
  click('[data-view=list]');
  check(get('#cards.list') && get('[data-view=list][aria-pressed=true]'),'list mode');
  checkBlocks(['icis-2027'],['bizai-2027'],['isms-2027']);
  click('#bizai-2027 .details');
  check(get('#bizai-2027 .organizer a').href.includes('connect.informs.org') &&
    get('#bizai-2027 .school-ranking a').href===ISPlacement.utd.source &&
    get('#bizai-2027 .school-ranking').textContent.includes('No. 2 worldwide'),'edition organizer and school rank');
  click('#bizai-2027 .details');
  checkOrder('deadline','source');
  click('[data-view=grid]');
  click('#tier-help');
  check(get('#tier-guide').open && get('#vhb-link').href.includes('WI.pdf#page=5') &&
    get('#icore-series a[href*="/196/"]') && !get('#top-tier').checked, 'tier help and sources');
  click('#tier-guide form button');
  click('#top-tier');
  check(get('#icis-2027') && get('#ecis-2027') && get('#acl-2027') && get('#ijcai-2027') &&
    !get('#informs-2027') && !get('#wsdm-2027') && !get('#aaai-collective-2027'),'tier selection');
  checkBlocks(['icis-2027'],[],['icml-2027','kdd-2027']);
  click('#acl-2027 .details');
  check(get('#acl-2027 .ratings a').href.includes('/196/'),'per-conference rating source');
  click('#acl-2027 .details');
  choose('subjects','Machine learning');
  check(get('#icml-2027') && !get('#acl-2027') && !get('#icis-2027'),'intersect subject and tier');
  checkBlocks([],[],['icml-2027']);
  choose('subjects','Natural language processing');
  check(get('#icml-2027') && get('#acl-2027') && !get('#ijcai-2027'),'subject union');
  choose('subjects','Machine learning');
  check(!get('#icml-2027') && get('#acl-2027'),'toggle a subject off');
  choose('subjects','');
  check(get('#icml-2027') && get('#icis-2027') && !get('#wsdm-2027'),'all subjects retains tier');
  click('#show-past');
  check(get('#icis-2026') && !get('#informs-2026'),'tier applies to archive');
  click('#show-past');
  click('[data-nav=calendar]');
  check(get('#acl-2027') && !get('#bizai-2027'),'tier applies to calendar');
  click('[data-nav=deadlines]');
  click('[data-clear]');
  check(!get('#top-tier').checked && get('#wsdm-2027'),'clear tier');
  choose('sort','date');
  checkOrder('date','source');
  choose('sort','deadline');
  const before = get('#amcis-2027 .digits').textContent;
  await new Promise(r=>setTimeout(r,1200));
  check(get('#amcis-2027 .digits').textContent !== before,'live clock');
  check(get('#pacis-2027 .due').textContent.includes('Time unspecified'),'date-only cutoff');
  check(get('#icis-2027 .status').textContent.includes('Unannounced'),'pending call');
  choose('zone','utc');
  checkOrder('deadline','utc');
  check(get('#amcis-2027 .due').textContent.includes('20:00 UTC'),'UTC conversion');
  click('#amcis-2027 .details');
  check(get('#amcis-2027 .publication a') && get('#amcis-2027 .tracks a'),'evidence');
  click('#amcis-2027 .save');
  click('[data-nav=saved]');
  check(document.querySelectorAll('.card').length===1 && get('#amcis-2027'),'saved view');
  check(!get('#cards hr'),'single block in Starred');
  checkBlocks(['amcis-2027'],[],[]);
  choose('location','São Paulo, Brazil');
  check(get('#amcis-2027') && !get('#icis-2027'),'starred location filter');
  click('[data-reset=location]');
  click('[data-nav=deadlines]');
  choose('subjects','Health IS');
  check(!get('#hicss-2027') && !get('#sais-2027') && get('#chita-2027'),'health meetings');
  checkBlocks(['chita-2027'],[],['pods4h-2027']);
  check(!get('#chita-2027 [data-time]') && get('#chita-2027 .counter').textContent.includes('Late January'),'submission window');
  click('#chita-2027 .details');
  check(get('#chita-2027 .organizer a').textContent.includes('Michigan'),'organizer evidence');
  click('#location .trigger');
  get('#find-location').value='USA';
  get('#find-location').dispatchEvent(new Event('input'));
  const usa = get('.place-country[aria-label="United States"]');
  check(document.querySelectorAll('#location-choices .place-country').length===1 && usa,'country lookup');
  const annArbor = usa.querySelector('.place-cities [data-option="Ann Arbor, MI, USA"]');
  check(annArbor.getBoundingClientRect().left > usa.querySelector('button').getBoundingClientRect().left,'nested cities');
  usa.querySelector('button').click();
  check(get('#chita-2027') && !get('#pods4h-2027') && !get('#icis-2027'),'subject and country');
  check(!get('#cards hr'),'filtered results in one block');
  click('[data-clear]');
  click('#location .trigger');
  get('#find-location').value='sao paulo';
  get('#find-location').dispatchEvent(new Event('input'));
  check(get('.place-country[aria-label="Brazil"] .place-cities [data-option="São Paulo, Brazil"]'),'accent-insensitive city lookup');
  get('#find-location').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  check(get('#amcis-2027') && get('[data-reset=location]').textContent.includes('São Paulo, Brazil'),'Enter selects the city');
  choose('location','Seattle, WA, USA');
  check(get('#informs-2027') && get('#cist-2027') && get('#isms-2027') && !get('#icis-2027'),'one host city');
  checkBlocks(['cist-2027','informs-2027'],[],['cvpr-2027','isms-2027']);
  check(get('#cards > .block-divider + .card')?.id==='cvpr-2027','Seattle tutorial proposals precede ISMS');
  check(get('#cvpr-2027 .submission').textContent.includes('Tutorial proposals'),'closed main call advances to tutorials');
  choose('location','Hybrid');
  check(get('#worldcist-2027') && !get('#miw-2027'),'hybrid meetings');
  choose('location','Online only');
  check(get('#miw-2027') && !get('#worldcist-2027'),'virtual meetings');
  click('[data-reset=location]');
  click('#location .trigger');
  click('[data-group-location]');
  check(get('.location-group') && get('#sort .trigger').textContent.includes('location'),'group toggle');
  check(document.querySelectorAll('.card').length===Number(get('#total').textContent),'no duplicated cards');
  choose('location','North America');
  check(get('#hicss-2027') && !get('#amcis-2027'),'region filter');
  click('[data-clear]');
  choose('sort','deadline');
  check(!get('.location-group'),'restore normal order');
  search('CSWIM');
  check(!get('#cards hr'),'empty results have no separator');
  checkBlocks([],[],[]);
  check(get('[data-past]').textContent.includes('CSWIM 2026'),'CSWIM archive shortcut');
  click('[data-past]');
  choose('location','China');
  choose('subjects','General IS');
  click('#cswim-2026 .details');
  check(get('#cswim-2026 .organizer').textContent.includes('Hainan University') &&
    get('#cswim-2026 a[href="https://cswimworkshop.org/"]') &&
    get('#cswim-2026 .policy-Yes'),'CSWIM organizer, series and proceedings');
  click('[data-clear]');
  click('#show-past');
  search('Fisher AI');
  check(get('[data-past]').textContent.includes('Fisher AI'),'hidden past match');
  click('[data-past]');
  check(get('#fisher-ai-2026') && !get('#cards hr'),'archive with only a second block');
  checkBlocks([],['fisher-ai-2026'],[]);
  search('CHITA');
  check(get('#chita-2026') && get('#chita-2027'),'CHITA editions');
  search('NYU Stern');
  check(get('#waici-2026'),'school alias');
  search('');
  checkBlocks(['chita-2026','cswim-2026','wits-2026','wise-2026','web-2026','cist-2026','informs-2026'],
    ['fisher-ai-2026','waici-2026','code-mit-2026','bizai-2026'],
    ['www-2027','iss-isr-pdw-2026','informs-dmda-2026','informs-wds-2026']);
  check(new Set([...document.querySelectorAll('#cards .card')].map(el=>el.id)).size===IS_EVENTS.length,'all editions');
  choose('subjects','Business school AI');
  check(get('#aim-2027') && get('#bizai-2027') && !get('#icis-2027'),'school collection');
  checkBlocks([],['aim-2027','bizai-2027'],['aimor-2027','ibac-2027']);
  click('[data-clear]');
  choose('kind','Workshop');
  choose('proceedings','No');
  check(get('#tswim-2027') && !get('#amcis-2027') && !get('#cswim-2026'),'combined filters');
  click('[data-clear]');
  choose('sort','location');
  click('[data-view=grid]');
  check(get('#cards.grid .location-group') && get('#amcis-2026'),'grouped grid and archive');
  checkBlocks(['cist-2027','chita-2026'],['code-isb-2027','bizai-2027'],['isms-2027','www-2027']);
  const haikou = get('#cswim-2026').closest('.city-group');
  check(haikou.getAttribute('aria-label')==='Haikou, China' && haikou.contains(get('#cweist-2026')),'one group for both Haikou labels');
  check(get('#cist-2027').closest('.city-group').querySelector('h4').textContent.includes('Seattle, WA'),'US city heading');
  check(!get('#miw-2027').closest('.city-group') && !get('#wise-2027').closest('.city-group'),'no artificial cities');
  check(document.querySelectorAll('.card').length===Number(get('#total').textContent),'grouped grid count');
  choose('sort','name');
  checkBlocks(['cswim-2026','hicss-2027'],['aifb-2027'],['aom-2027']);
  click('[data-view=list]');
  click('[data-nav=calendar]');
  choose('location','Madison, WI, USA');
  check(get('#wisconsin-ai-2027') && !get('[aria-label*="HCAIS Winter"]') && get('[data-group-location]').hidden,'calendar geography');
  checkBlocks([],['wisconsin-ai-2027'],[]);
  click('[data-reset=location]');
  click('[aria-label="Next month"]');
  click('[data-day="2027-01-15"]');
  check(get('#fida-2027') && !get('#bizai-2027') && !get('#amcis-2027'),'date-only cutoff stays on January 15');
  click('[data-day="2027-01-16"]');
  check(get('#bizai-2027') && get('#bigai-mit-2027') && !get('#fida-2027') && !get('#amcis-2027'),
    'January 15 at 23:59 AoE falls on January 16 in the UTC calendar');
  click('[data-nav=deadlines]');
  click('#theme');
  check(document.documentElement.dataset.theme==='dark','dark theme');
  click('#about');
  check(get('#guide').open,'guide');
  get('#guide').close();

  // The archive is visible now. A star belongs to the series, even when
  // the user toggles it on an earlier edition.
  const amcisStarred = active => [2026,2027].every(year =>
    get(`#amcis-${year} .save`)?.getAttribute('aria-pressed')===String(active));
  check(amcisStarred(true),'both editions starred');
  click('#amcis-2026 .save');
  check(amcisStarred(false) && get('#saved-count').hidden,'unstar whole series');
  click('#amcis-2027 .save');
  check(amcisStarred(true) && get('#saved-count').textContent==='1','restar one series');
  click('[data-nav=saved]');
  check(amcisStarred(true) && document.querySelectorAll('.card').length===2,'both editions in Starred');
  click('#new-list');
  get('#list-name').value='AI research';
  get('#find-series').value='UT Dallas';
  get('#find-series').dispatchEvent(new Event('input'));
  click('[data-series=bizai]');
  get('#list-form').requestSubmit();
  check(get('#bizai-2027') && !get('#amcis-2027'),'create an independent list from directory');
  click('#edit-stars');
  get('#list-name').value='AI workshops';
  click('[data-series=wise]');
  get('#list-form').requestSubmit();
  check(get('#wise-2027') && get('#list-picker').selectedOptions[0].textContent.includes('AI workshops'),'rename and add stars');
  get('#list-picker').selectedIndex=0;
  get('#list-picker').dispatchEvent(new Event('change'));
  check(amcisStarred(true) && !get('#bizai-2027'),'switch active list');
  click('[data-nav=calendar]');
  const focused = () => get('#only-stars').checked && get('#amcis-2027') &&
    get('[data-day="2027-03-01"]:enabled') && document.querySelectorAll('.card').length===1;
  check(focused(),'calendar inherits Starred focus');
  click('#only-stars');
  check(!get('#only-stars').checked && document.querySelectorAll('.card').length>1,'all calendar events');
  click('#only-stars');
  check(focused(),'calendar returns to starred series');
  click('[data-nav=deadlines]');

  // These three fixtures start in the offline copy in the temporary profile.
  check(location.protocol==='file:','suggestions must stay in the isolated offline profile');
  const submit = async (kind, eventId) => {
    if (eventId && get('#'+eventId+' .expanded').hidden) click('#'+eventId+' .details');
    const scope = eventId ? '#'+eventId+' .expanded' : 'nav';
    click(`${scope} [data-contribute="${kind}"]`);
    const form = get('#suggestion-form');
    check(get('#contributions').open && !form.hidden && get('#receipt').hidden,kind+' form');
    check(get(`[data-kind="${kind}"][aria-pressed=true]`),kind+' form mode');
    const fields = form.elements;
    if (eventId) check(fields.eventId.value===eventId,kind+' targets the selected edition');
    else {
      fields.namedItem('name').value='Browser test workshop';
      fields.year.value='2027';
    }
    if (kind==='proceedings') fields.status.value='Unknown';
    fields.source.value='https://example.invalid/'+kind;
    fields.details.value='Offline browser test of '+kind;
    check(form.checkValidity(),kind+' form validation');
    form.requestSubmit();
    for (let i=0; i<40 && get('#receipt').hidden && get('#form-error').hidden; i++)
      await new Promise(resolve=>setTimeout(resolve,25));
    check(!get('#receipt').hidden && form.hidden && get('#receipt h3')?.textContent==='Saved in this browser',
      kind+' local receipt: '+get('#form-error').textContent);
    click('#contributions .dialog-heading [data-dismiss]');
    check(!get('#contributions').open,kind+' dialog dismissal');
  };
  const catalogSize = document.querySelectorAll('.card').length;
  await submit('conference');
  await submit('proceedings','icis-2027');
  await submit('fix','amcis-2027');
  click('nav [data-contribute=conference]');
  click('#contributions [data-page=history]');
  const submissions = [...document.querySelectorAll('#records .record')];
  check(!get('#history').hidden && submissions.length===3,'three suggestions');
  for (const [kind,title] of [['conference','Browser test workshop 2027'],['proceedings','ICIS 2027'],['fix','AMCIS 2027']]) {
    const record = submissions.find(el=>el.querySelector('h3').textContent===title);
    check(record?.querySelector('a').href==='https://example.invalid/'+kind,kind+' source and title');
    check(record.querySelector('.record-text').textContent==='Offline browser test of '+kind,kind+' details');
    if (kind==='proceedings') check(record.querySelector('b').textContent==='Unknown','proceedings status');
  }
  click('#contributions .dialog-heading [data-dismiss]');
  check(get('[data-nav=deadlines][aria-current=page]') && document.querySelectorAll('.card').length===catalogSize,
    'suggestions leave the catalog unchanged');
  return document.querySelectorAll('.card').length;
}
const inbox = join(profile,'review-inbox');
// At this instant New York and Los Angeles share a local date, but Tokyo is a day ahead.
const server = createServer({inbox, clock: () => new Date('2026-12-28T15:00:00Z')});

async function checkHandoff() {
  // Capture the actual export in memory so the user's Downloads folder stays untouched.
  const exported=await evaluate(`(async()=>{
    let file;
    document.addEventListener('click',function capture(event){
      if(event.target.matches('a[download]')){
        event.preventDefault();
        file=fetch(event.target.href).then(r=>r.json());
        document.removeEventListener('click',capture,true);
      }
    },true);
    document.querySelector('#records [data-download]').click();
    return await file;
  })()`);
  assert.equal(exported.kind,'fix');
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  await send('Page.navigate',{url:origin+'/'});
  await delay(200);
  await ready();
  const result=await evaluate(`(async()=>{
    const el = s => document.querySelector(s);
    const waitFor = async test => {
      for(let i=0;i<60;i++){
        if(test()) return;
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      throw Error('Timed out during local inbox test. '+el('#import-message').textContent);
    };
    el('nav [data-contribute]').click();
    await waitFor(()=>el('#destination').textContent.includes('local review inbox'));
    el('[data-page=history]').click();
    const importRecord=()=>{
      const transfer=new DataTransfer();
      transfer.items.add(new File([${JSON.stringify(JSON.stringify(exported))}],'test.json',{type:'application/json'}));
      el('#suggestion-file').files=transfer.files;
      el('#suggestion-file').dispatchEvent(new Event('change'));
    };
    importRecord();
    await waitFor(()=>el('[data-deliver]'));
    importRecord();
    await waitFor(()=>el('#import-message').textContent.includes('already'));
    el('[data-deliver]').click();
    await waitFor(()=>el('#records').textContent.includes('Sent to local inbox'));
    return document.querySelectorAll('#records .record').length;
  })()`);
  assert.equal(result,1);
  assert.deepEqual(readdirSync(inbox),[exported.id+'.json']);
  assert.deepEqual(JSON.parse(readFileSync(join(inbox,exported.id+'.json'),'utf8')),exported);
}
async function checkVisitorMap() {
  const state = async views => {
    for(let n=0;n<80;n++) {
      const values = await evaluate(`(() => {
        const read = s => document.querySelector(s)?.textContent;
        if (document.querySelector('#view-counter')?.hidden || read('#map-views')!=='${views}') return null;
        return [read('#view-total'),read('#map-visits'),document.querySelectorAll('#visit-points circle').length];
      })()`);
      if (values) return values;
      await delay(50);
    }
    throw Error('Missing page views: '+views);
  };
  assert.deepEqual(await state(1), ['1 page view','1',1]);
  assert.ok(await evaluate(`document.querySelector('#coverage').nextElementSibling.id==='view-counter'`));
  await evaluate(`document.querySelector('[data-view=list]').click();
    document.querySelector('[data-subject="Health IS"]').click();
    document.querySelector('#view-counter').click()`);
  assert.ok(await evaluate(`document.querySelector('#visitor-map').open &&
    document.querySelector('#map-rows td').textContent==='United States'`));
  assert.equal(await evaluate("document.querySelector('#map-rows td:nth-child(2)').textContent"),
    'Dec 28, 2026', 'last visit shows only the local date');
  assert.ok(await evaluate("document.querySelector('#download-daily[download]')?.offsetWidth > 0"),
    'daily CSV download is visible');
  for(const width of [1024,390,320]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:740,deviceScaleFactor:1,mobile:width<500});
    assert.ok(await evaluate(`['footer','#visitor-map'].every(s=>{
      const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth;
    })`),'map and counter fit at '+width);
  }
  await evaluate("document.querySelector('#visitor-map button').click()");
  assert.equal(await evaluate("document.querySelector('#visitor-map').open"), false);
  await send('Page.reload');
  assert.deepEqual(await state(2), ['2 page views','1',1], 'reloading counts a view within one visit');
  await send('Emulation.setTimezoneOverride',{timezoneId:'Asia/Tokyo'});
  await send('Page.reload');
  assert.deepEqual(await state(3), ['3 page views','2',2], 'separate country marker');
  assert.ok(await evaluate("document.querySelector('#map-rows').textContent.includes('Japan')"));
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    Date.now = () => Date.parse('2026-12-28T15:31:00Z');
  `});
  await send('Page.reload');
  assert.deepEqual(await state(4), ['4 page views','3',2], 'inactivity starts a new visit');
  await send('Emulation.setTimezoneOverride',{timezoneId:'America/Los_Angeles'});
  await send('Page.reload');
  assert.deepEqual(await state(5), ['5 page views','4',2], 'a third time zone adds a visit but no extra US pin');
  await evaluate("document.querySelector('#view-counter').click()");
  assert.deepEqual(await evaluate(`Object.fromEntries([...document.querySelectorAll('#map-rows tr')]
    .map(row => [row.cells[0].textContent, row.cells[1].textContent]))`), {
    'United States':'Dec 28, 2026', 'Japan':'Dec 29, 2026'
  }, 'only countries and the last local day appear on the map');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('#visitor-map a[download]')].map(a => a.id)`),
    ['download-daily'], 'the visitor map only offers daily totals');
  assert.deepEqual(await evaluate(`(() => {
    document.querySelector('[aria-controls="daily-table"]').click();
    if (!document.querySelector('#locations-table').hidden || document.querySelector('#daily-table').hidden) return [];
    return [...document.querySelectorAll('#daily-rows tr')].map(tr=>[...tr.cells].map(td=>td.textContent));
  })()`), [['Dec 29, 2026','2','2'],['Dec 28, 2026','2','3']]);
  // Read the generated CSV in memory, without visiting an external URL or saving a file.
  const csv = await evaluate(`(async () => {
    const link = document.querySelector('#download-daily[download]');
    if (link.protocol !== 'blob:') throw Error('Expected a local CSV blob');
    return (await fetch(link.href)).text();
  })()`);
  const [header, ...days] = csv.trim().split(/\r?\n/);
  assert.equal(header, 'Local date,Visits,Page views');
  assert.deepEqual(days.sort(), ['2026-12-28,2,3','2026-12-29,2,2'],
    'one CSV row per local day across all time zones, without location or time details');
  assert.ok(await evaluate(`performance.getEntriesByType('resource').every(r =>
    r.name.startsWith('blob:') || r.name.startsWith(location.origin+'/'))`), 'no external counter requests from local review');
}
try {
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setTimezoneOverride',{timezoneId:'America/New_York'});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const started = performance.now();
    Date.now = () => Date.parse('2026-12-28T15:00Z') + Math.floor(performance.now()-started);
  `});
  await send('Page.navigate',{url:new URL('../index.html', import.meta.url).href});
  await ready();
  for (const width of [1440,1280,1024,980,820,720,640,412,390,320]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<600});
    const layout = await evaluate(`(() => {
      const q = selector => document.querySelector(selector);
      const cards = [...document.querySelectorAll('#cards.grid .card')];
      const firstTop = cards[0].offsetTop;
      return {
        columns: cards.filter(card=>card.offsetTop===firstTop).length,
        overflow: cards.filter(card=>card.scrollWidth>card.clientWidth+1).map(card=>card.id),
        bodyWidth: document.body.scrollWidth,
        searchWidth:q('#search').clientWidth,
        listSwitch: q('[data-view=list]').offsetWidth>0
      };
    })()`);
    assert.equal(layout.bodyWidth,width,'grid page overflow '+width);
    assert.equal(layout.columns,width>1370?4:width>1020?3:width>665?2:1,'columns '+width);
    assert.deepEqual(layout.overflow,[],'card overflow '+width);
    assert.ok(layout.searchWidth>75 && layout.listSwitch,'grid controls '+width);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  const count = await evaluate(`(${exercisePage})()`);
  await evaluate("document.querySelector('#location .trigger').click()");
  for(const width of [1440,1024,820,640,412,390,320]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<600});
    assert.equal(await evaluate('document.body.scrollWidth'),width,'overflow at '+width);
    assert.ok(await evaluate(`(() => {
      const rect=document.querySelector('#location-menu').getBoundingClientRect();
      return rect.width>0 && rect.left>=0 && rect.right<=innerWidth;
    })()`),'location menu at '+width);
  }
  await send('Page.reload');
  await delay(220);
  await ready();
  assert.ok(await evaluate("!!document.querySelector('#cards.list')"), 'explicit list preference persists');
  assert.equal(await evaluate(`document.querySelector('#amcis-2027 .save').getAttribute('aria-pressed')`),'true');
  assert.equal(await evaluate(`document.querySelector('#show-past').click();
    document.querySelector('#amcis-2026 .save').getAttribute('aria-pressed')`),'true');
  assert.equal(await evaluate(`document.querySelector('nav [data-contribute=conference]').click();
    document.querySelector('#contributions [data-page=history]').click();
    document.querySelectorAll('#records .record').length`),3,'offline history persists after reload');
  await evaluate(`document.querySelector('#contributions .dialog-heading [data-dismiss]').click()`);
  assert.equal(await evaluate(`document.documentElement.dataset.theme`),'dark');
  assert.equal(await evaluate(`document.querySelector('#list-picker').options.length`),2);
  await evaluate(`document.querySelector('nav [data-contribute]').click();
    document.querySelector('[data-page=history]').click()`);
  await checkHandoff();
  await checkVisitorMap();
  assert.deepEqual(failures,[]);
  console.log('Passed browser checks for '+count+' editions, three blocks, UTD rankings, 10 card widths, 7 list widths, tier sources, subjects, time zones, star lists, offline contributions, inbox delivery and the local visitor map.');
} finally {
  if (server.listening) { server.close(); server.closeAllConnections(); }
  child.kill();
  await Promise.race([once(child,'exit'),delay(1500)]);
  rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
