// First-block placement applies to a series, including its archived editions.
// A series link or an earlier sponsor does not establish an edition's organizer.
globalThis.ISPlacement = (() => {
  const checked = '2026-12-28';
  const evidence = [
    {
      series: ['icis', 'amcis', 'ecis', 'pacis'],
      basis: 'AIS global and regional conferences.',
      source: 'https://aisnet.org/conferences/'
    },
    {
      series: ['bled', 'conf-irm', 'hicss', 'iceb', 'isd', 'mcis', 'ukais', 'whiceb', 'wi'],
      basis: 'AIS lists these series in its affiliated collection. HICSS is independently organized by the University of Hawaiʻi.',
      source: 'https://aisel.aisnet.org/affiliated/'
    },
    {
      series: ['acis', 'isla', 'itais', 'mwais', 'neais', 'sais'],
      basis: 'AIS chapter conference collections.',
      source: 'https://aisel.aisnet.org/chapters/'
    },
    {
      series: ['iris', 'scis'],
      basis: 'The Scandinavian chapter hosts both meetings.',
      source: 'https://communities.aisnet.org/scandinavia/events/recentcommunityeventsdashboard'
    },
    {
      series: ['incis'],
      basis: 'India chapter conference.',
      source: 'https://aisel.aisnet.org/inais/'
    },
    {
      series: ['cnais'],
      basis: 'The SESC Information Systems Engineering Technical Committee is the AIS China chapter.',
      source: 'https://cnais.sem.tsinghua.edu.cn/info/1033/2011.htm'
    },
    {
      series: ['krais-summer', 'krais-winter'],
      basis: 'Korean chapter workshops. Each edition links its organizer in the catalog.',
      source: 'https://aisnet.org/communities/chapters/'
    },
    {
      series: ['aim-france'],
      basis: 'Association Information et Management identifies itself as an AIS chapter.',
      source: 'https://aim.asso.fr/fr/association/partenaires'
    },
    {
      series: ['tswim'],
      basis: 'AIS names the Taiwan chapter as organizer in 2026.',
      source: 'https://aisnet.org/event/tswim-2026/'
    },
    {
      series: ['digit', 'hci-mis', 'hits', 'iciser', 'irwitpm', 'pre-icis-sig-dspe',
        'sig-ai', 'sig-ccris', 'sig-data', 'sig-globdev', 'sig-green', 'sig-osra',
        'sig-svc', 'sigdsa', 'wbdma', 'wisp', 'jais-theory'],
      basis: 'ICIS identifies the organizing AIS special interest groups and the separate JAIS theory workshop.',
      source: 'https://icis2026.aisconferences.org/events/ancillary-meetings-and-call-for-papers/'
    },
    {
      series: ['web'],
      basis: 'The Workshop on e-Business is organized by AIS SIGeBiz.',
      source: 'https://sites.google.com/view/ebizworkshop-2026'
    },
    {
      series: ['sig-dspe'],
      basis: 'AIS SIG DSPE also holds a standalone workshop.',
      source: 'https://communities.aisnet.org/sigdspe-thrive/dspe-conferences-and-workshops/dspeworkshop'
    },
    {
      series: ['cist', 'scecr', 'teis'],
      basis: 'INFORMS Information Systems Society sponsors CIST and supports SCECR and TEIS.',
      source: 'https://connect.informs.org/iss/conferences/iss-conferences'
    },
    {
      series: ['wise', 'wits'],
      basis: 'ISS lists these workshops as held in conjunction with ICIS. Formal AIS affiliation is unverified.',
      source: 'https://connect.informs.org/iss/conferences/iss-conferences'
    },
    {
      series: ['informs'],
      basis: 'The INFORMS Annual Meeting is specifically included alongside CIST across all editions.',
      source: 'https://meetings.informs.org/wordpress/annual/'
    },
    {
      series: ['chita'],
      basis: 'Conference on Health IT and Analytics, selected for the IS research community.',
      source: 'https://cdhai.carey.jhu.edu/cdhai-events/conference-on-health-it-and-analytics-chita/'
    },
    {
      series: ['cswim'],
      basis: 'The call explicitly invites IS scholars. Current AIS affiliation is unverified.',
      source: 'https://www.paperfox.ai/conference/cswim2026'
    },
    {
      series: ['acist', 'bis', 'cweist', 'desrist', 'drw', 'iscap', 'neurois', 'sigmis-cpr', 'worldcist'],
      basis: 'Dedicated IS research meetings selected for their disciplinary scope. See the calls in each edition.',
      useCatalogCalls: true
    }
  ];
  const first = new Set(evidence.flatMap(entry => entry.series));
  const inFirstBlock = event => first.has(globalThis.ISStars.series(event));

  // UTD ranks business schools. Match reviewed IS-related editions, since an
  // organizing school can change between years. See each edition's organizer.
  const utd = {
    period: '2021–2025',
    checked: '2027-01-01',
    source: 'https://jsom.utdallas.edu/the-utd-top-100-business-school-research-rankings/views/worldRankings/20212025.php',
    schools: [
      { name: 'Wharton', rank: 1, editions: [
        'wharton-accountable-2027', 'wharton-ai-2026', 'wharton-ai-2027', 'wharton-genai-2026'
      ] },
      { name: 'UT Dallas Jindal', rank: 2, editions: ['bizai-2026', 'bizai-2027'] },
      { name: 'NYU Stern', rank: 6, editions: ['waici-2026'] },
      { name: 'USC Marshall', rank: 7, editions: ['aim-2027'] },
      { name: 'MIT Sloan', rank: 8, editions: ['code-mit-2026', 'bigai-mit-2027'] },
      { name: 'HKU Business School', rank: 15, editions: ['aifb-2027'] },
      { name: 'Ohio State Fisher', rank: 24, editions: ['fisher-ai-2026'] },
      { name: 'Boston University Questrom', rank: 39, editions: ['bu-platforms-2026', 'bu-platforms-2027'] },
      { name: 'Wisconsin School of Business', rank: 50, editions: ['wisconsin-ai-2027'] },
      { name: 'Georgia Tech Scheller', rank: 56, editions: ['accounting-horizons-ai-2027'] },
      { name: 'Nanyang Business School', rank: 76, editions: ['hcais-winter-2027'] },
      { name: 'Indian School of Business', rank: 96, editions: ['code-isb-2027'] }
    ]
  };
  const schoolByEdition = new Map(utd.schools.flatMap(school =>
    school.editions.map(id => [id, school])));
  const schoolFor = event => schoolByEdition.get(event.id);
  const blockFor = event => inFirstBlock(event) ? 'is' : schoolFor(event) ? 'schools' : 'other';

  // Partition already ordered rows so each block inherits the selected sort
  // and readers see no separator when only one block matches their filters.
  function blocks(rows) {
    const groups = { is: [], schools: [], other: [] };
    for (const row of rows) groups[blockFor(row.event)].push(row);
    return Object.values(groups).filter(block => block.length);
  }

  // Published series ratings are independent of the editorial block order.
  // Match the main conference by stable series ID, never by substring or host.
  const ratingsChecked = '2026-12-28';
  const vhbSource = 'https://www.vhbonline.org/fileadmin/vhb/Services/vhb-rating/WI/VHB_Rating_2024_Area_rating_WI.pdf#page=5';
  const vhb = new Set(['icis','ecis','aaai','chi','icml','ijcai','neurips']); // VHB WI 2024, A
  const icore = new Map(Object.entries({ // ICORE 2026, A*
    aaai:1629, 'acm-ec':14, acl:196, chi:1053, cvpr:604, iclr:2273, icml:1121,
    ijcai:1313, kdd:26, neurips:98, www:1548
  }));
  function ratingsFor(event) {
    if (event.kind !== 'Conference') return [];
    const id = globalThis.ISStars.series(event);
    const matches = [];
    if (vhb.has(id)) matches.push({label:'VHB 2024 · A', source:vhbSource});
    if (icore.has(id)) matches.push({label:'ICORE 2026 · A*', source:'https://portal.core.edu.au/conf-ranks/'+icore.get(id)+'/'});
    return matches;
  }

  return { checked, evidence, blocks, blockFor, inFirstBlock, utd, schoolFor, ratingsFor, ratingsChecked, vhbSource };
})();
