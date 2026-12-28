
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
    click('#'+key+' .trigger');
    click(`#${key} [data-option="${option}"]`);
  };
  const search = term=>{
    get('#search').value=term;
    get('#search').dispatchEvent(new Event('input'));
  };
  check(get('#amcis-2027') && !get('#icis-2026'),'initial view');
  const before = get('#amcis-2027 .digits').textContent;
  await new Promise(r=>setTimeout(r,1200));
  check(get('#amcis-2027 .digits').textContent !== before,'live clock');
  check(get('#pacis-2027 .due').textContent.includes('Time unspecified'),'date-only cutoff');
  check(get('#icis-2027 .status').textContent.includes('Unannounced'),'pending call');
  choose('zone','utc');
  check(get('#amcis-2027 .due').textContent.includes('20:00 UTC'),'UTC conversion');
  click('#amcis-2027 .details');
  check(get('#amcis-2027 .publication a') && get('#amcis-2027 .tracks a'),'evidence');
  click('#amcis-2027 .save');
  click('[data-nav=saved]');
  check(document.querySelectorAll('.card').length===1 && get('#amcis-2027'),'saved view');
  choose('location','São Paulo, Brazil');
  check(get('#amcis-2027') && !get('#icis-2027'),'starred location filter');
  click('[data-reset=location]');
  click('[data-nav=deadlines]');
  choose('subjects','Health IS');
  click('#subjects .trigger');
  check(!get('#hicss-2027') && !get('#sais-2027') && get('#chita-2027'),'health meetings');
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
  click('[data-clear]');
  click('#location .trigger');
  get('#find-location').value='sao paulo';
  get('#find-location').dispatchEvent(new Event('input'));
  check(get('.place-country[aria-label="Brazil"] .place-cities [data-option="São Paulo, Brazil"]'),'accent-insensitive city lookup');
  get('#find-location').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  check(get('#amcis-2027') && get('[data-reset=location]').textContent.includes('São Paulo, Brazil'),'Enter selects the city');
  choose('location','Seattle, WA, USA');
  check(get('#informs-2027') && get('#cist-2027') && get('#isms-2027') && !get('#icis-2027'),'one host city');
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
  check(get('[data-past]').textContent.includes('CSWIM 2026'),'CSWIM archive shortcut');
  click('[data-past]');
  choose('location','China');
  choose('subjects','General IS');
  click('#subjects .trigger');
  click('#cswim-2026 .details');
  check(get('#cswim-2026 .organizer').textContent.includes('Hainan University') &&
    get('#cswim-2026 a[href="https://cswimworkshop.org/"]') &&
    get('#cswim-2026 .policy-Yes'),'CSWIM organizer, series and proceedings');
  click('[data-clear]');
  click('#show-past');
  search('Fisher AI');
  check(get('[data-past]').textContent.includes('Fisher AI'),'hidden past match');
  click('[data-past]');
  check(get('#fisher-ai-2026'),'archive');
  search('CHITA');
  check(get('#chita-2026') && get('#chita-2027'),'CHITA editions');
  search('NYU Stern');
  check(get('#waici-2026'),'school alias');
  search('');
  choose('subjects','Business school AI');
  check(get('#aim-2027') && get('#bizai-2027') && !get('#icis-2027'),'school collection');
  click('#subjects .trigger');
  click('[data-clear]');
  choose('kind','Workshop');
  choose('proceedings','No');
  check(get('#tswim-2027') && !get('#amcis-2027') && !get('#cswim-2026'),'combined filters');
  click('[data-clear]');
  choose('sort','location');
  click('[data-view=grid]');
  check(get('#cards.grid .location-group') && get('#amcis-2026'),'grouped grid and archive');
  const haikou = get('#cswim-2026').closest('.city-group');
  check(haikou.getAttribute('aria-label')==='Haikou, China' && haikou.contains(get('#cweist-2026')),'one group for both Haikou labels');
  check(get('#cist-2027').closest('.city-group').querySelector('h4').textContent.includes('Seattle, WA'),'US city heading');
  check(!get('#miw-2027').closest('.city-group') && !get('#wise-2027').closest('.city-group'),'no artificial cities');
  check(document.querySelectorAll('.card').length===Number(get('#total').textContent),'grouped grid count');
  choose('sort','name');
  click('[data-view=list]');
  click('[data-nav=calendar]');
  choose('location','Madison, WI, USA');
  check(get('#wisconsin-ai-2027') && !get('[aria-label*="HCAIS Winter"]') && get('[data-group-location]').hidden,'calendar geography');
  click('[data-reset=location]');
  click('[aria-label="Next month"]');
  click('[data-day="2027-01-15"]');
  check(get('#bizai-2027') && !get('#amcis-2027'),'calendar selection');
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
const server = createServer({inbox});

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
  assert.deepEqual(failures,[]);
  console.log('Passed browser checks for '+count+' editions, 7 viewport sizes, time zones, star lists, offline contributions and inbox delivery.');
} finally {
  if (server.listening) { server.close(); server.closeAllConnections(); }
  child.kill();
  await Promise.race([once(child,'exit'),delay(1500)]);
  rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
