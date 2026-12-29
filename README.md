# Information Systems Conference Deadlines

**[Browse live deadlines](https://jackustc.github.io/information-system-conference-deadlines/)** · [Download the offline app](https://github.com/Jackustc/information-system-conference-deadlines/releases/latest/download/IS-Deadlines.zip) · [Suggest an update](https://github.com/Jackustc/information-system-conference-deadlines/issues/new)

Find conferences and workshops for Information Systems research. Browse upcoming calls by subject and location, compare deadlines across time zones, and build a personal list of conferences to follow. Each edition links to sources for its deadlines and proceedings status.

Open **index.html** in a browser for offline use. Extract the entire archive first and keep the folder together. The app works without an account, a build step or package installation. The deadline data is a snapshot. Check the organizer’s call before submitting.

The deadline cards take inspiration from [Papers With Code AI Deadlines](https://github.com/paperswithcode/ai-deadlines). The interface, artwork and event catalog here are local to this project.

## Find a call

- Press **/** to search. Try an acronym, a school such as NYU Stern, a city or a submission type. Multiple words must all match.
- **Card view** is the default. Switch to **List view** beside the sort menu to compare one meeting per row. The browser remembers your choice.
- Select any visible subject button to filter the catalog. Selecting several matches any of them. Select a subject again to remove it or choose **All subjects** to clear just the subject selection. Subjects describe the whole meeting. For example, [HICSS](https://hicss.hawaii.edu/tracks-and-minitracks/) is General IS and [CHITA](https://cdhai.carey.jhu.edu/cdhai-events/conference-on-health-it-and-analytics-chita/) is Health IS. **Business school AI** combines the AI subject with a business school affiliation in the catalog.
- Combine **AI & analytics** with **Top tier only** to focus on highly rated AI conferences. Select **?** next to the switch to see the criteria, source links and verification date. Each qualifying event also lists its rating sources in **Details**.
- Open **Location** to select a country or one of the cities indented beneath it. Search for a city, country or region in the menu. For example, type `sao paulo` to find São Paulo under Brazil or `USA` to see all US cities. Turn on **Show past events** for cities with only past editions.
- You can also filter by region, hybrid attendance, online-only attendance or unconfirmed location. Each edition has its own host location. The filter works with subjects, event type, proceedings, Starred and Calendar.
- Choose **Group by location** from Location or the sort menu to arrange cards by region, then country, then city. Each country heading counts the visible editions. Hybrid meetings appear once, under their host country. Online-only meetings and events with no confirmed venue appear at the end. Choose **Nearest deadline** to return to deadline order.
- **Show past events** includes earlier editions. For example, turn it on to see both [CSWIM](https://www.paperfox.ai/conference/cswim2026) and [TSWIM](https://tswim2027.mgt.ncu.edu.tw/) when searching for SWIM. They are separate workshops. A future event can have closed submission tracks.
- The event name opens the organizer's site. **Details** shows all recorded submissions, including prior milestones, links to the sources, a proceedings explanation and the verification date. When available, the organizer name links to evidence and is searchable. Select the proceedings label for direct access to the evidence.
- **Calendar** uses submission dates. Select a day to see its events. Each **.ics** link in Details saves a single submission deadline. Import that file into your preferred calendar. Exports are snapshots and do not update if the organizer revises the call.

## How the top tier filter works

This optional filter uses two published ratings because [ICORE removed predominantly Information Systems conferences in 2020](https://www.core.edu.au/icore-portal/is-conferences/). We chose to include a main conference series when it meets either condition.

- The [VHB 2024 Information Systems proceedings table, page 5](https://www.vhbonline.org/fileadmin/vhb/Services/vhb-rating/WI/VHB_Rating_2024_Area_rating_WI.pdf#page=5) rates its proceedings A or A+ for scientific quality.
- [ICORE 2026](https://www.core.edu.au/icore-portal/icore-portal-2026-rankings-updates) rates the conference A*, its flagship designation.

The filter operates independently of the three blocks and leaves deadline order intact. Workshops do not inherit their host conference’s rating. A missing rating can reflect the scope of either source. Check the exact series and current rating before updating the series IDs, ICORE record links and verification date in [placement.js](placement.js).

## How cards are ordered

The list starts with venues that regularly serve Information Systems researchers, followed by IS-related meetings organized by top-100 business schools, then the remaining events. A divider appears between blocks with matches. Each edition appears once. **Nearest deadline** orders each block independently by its next submission. Meetings without an open deadline follow the dated calls in their block. Choosing name, event date or location changes the order within each block. The calendar keeps its dates in chronological order.

Placement is an editorial choice. The [AIS conference directory](https://aisnet.org/conferences/), [chapter collections](https://aisel.aisnet.org/chapters/), [affiliated collections](https://aisel.aisnet.org/affiliated/) and [ICIS workshop program](https://icis2026.aisconferences.org/events/ancillary-meetings-and-call-for-papers/) document different relationships. For example, AIS lists HICSS as an affiliated series. The [University of Hawaiʻi](https://hicss.hawaii.edu/) organizes it. An [AIS affiliation](https://aisnet.org/conferences/chapter-affiliated-conferences/) allows independent organization.

The [INFORMS Information Systems Society](https://connect.informs.org/iss/conferences/iss-conferences) sponsors CIST, supports SCECR and TEIS, and lists WISE and WITS alongside ICIS. [CHITA](https://cdhai.carey.jhu.edu/cdhai-events/conference-on-health-it-and-analytics-chita/) and [CSWIM](https://www.paperfox.ai/conference/cswim2026) appear before the divider because of their research communities. Their placement makes no claim about AIS affiliation.

The first block takes precedence. CIST and the [INFORMS Annual Meeting](https://meetings.informs.org/wordpress/annual/) appear there across all editions. Other INFORMS meetings, including [ISMS](https://connect.informs.org/isms/conferences/marketing-science-conference) and the [ISS–ISR workshop](https://cist2026.github.io/iss-events/#workshop), remain in the final block.

The middle block uses the [UTD Top 100 Business School Research Rankings, worldwide 2021–2025](https://jsom.utdallas.edu/the-utd-top-100-business-school-research-rankings/views/worldRankings/20212025.php), published March 13, 2026. It includes IS-related conferences, workshops and research symposia organized or co-organized by a listed school, its research centers or faculty teams. Examples include [UT Dallas BizAI](https://connect.informs.org/discussion/bizai-2027-invitation-to-join-us-at-ut-dallas), [MIT Sloan’s BIG.AI](https://ide.mit.edu/events/2027-bigaimit/) and [Boston University Questrom’s Platform Strategy Research Symposium](https://www.bu.edu/dbi/events/). The rank shown in **Details** belongs to the school. It has no effect on **Top tier only**.

Maintain placement evidence in [placement.js](placement.js). First-block selections use the same series IDs as Starred. For the middle block, check the individual edition’s research scope and institutional role. A venue, sponsorship or a chair’s affiliation alone is insufficient. Record the organizer and source in the event’s `organizer` field, then add the edition ID under the relevant school in `utd.schools`. When UTD publishes a new table, review the ranks and eligible schools together with the period, URL and check date. Unreviewed events remain in the final block. Include **placement.js** with the other scripts when packaging an offline copy.

## Focus on your conferences

Select the star on a card to follow that conference across years. Select it again to remove it from the active list. Older edition bookmarks carry over as series stars. The count in the navigation is the number of starred series, while the results count is the number of visible editions.

Open **Starred** to focus on your list. Use **New list** to create a separate collection, such as “Platform workshops”. Search the directory, select multiple stars and save. The list picker switches the active collection. **Edit list** lets you rename the list, change its stars or delete a list after confirmation. **Show past events** reveals earlier editions, including conferences with only historical entries.

Opening **Calendar** from **Starred** shows deadlines from the active list. Toggle **Starred only** to see every conference again. The calendar only shows known submission dates. Switch to **Starred** to include listings without deadlines.

Lists, preferences and submission history stay in browser storage. The public website, offline copy and local server use separate storage. Other pages on the same origin may have access to the same storage. Keep using the same browser and site to return to your lists. Use separate browser profiles for different people on a shared device.

## Visitor statistics

Select the page view count in the [footer](https://jackustc.github.io/information-system-conference-deadlines/#site-footer). **By country** shows total visits, page views and the latest local visit date. **By day** shows totals grouped by each visitor’s local calendar day. **Daily totals CSV** exports those dates, visits and page views. A visit that crosses midnight counts on the day it started. Its later page views count on the day they occur.

Each page load or refresh adds a view. Browsing filters, changing layouts and opening the map leave the count unchanged. A change of browser time zone or 30 minutes between loads starts a new visit. The browser remembers only its previous zone and page load time for this purpose. Visits are approximate. Storage restrictions, blocked requests, automated traffic and service quotas can affect the counts.

The browser sends a time zone and a new-visit flag to Google Apps Script. The script groups time zones by country before returning counts. A time zone is only an estimate of country. Unknown zones use UTC and have no pin. The public API and CSV exclude individual times, browser time zones and cities. Each map point is fixed for the country. The map uses [Natural Earth land outlines and country label positions](https://www.naturalearthdata.com/) with [IANA time zone data](https://www.iana.org/time-zones) from tzdb 2026f for country codes and fallback points.

The owner’s restricted Google Sheet records the precise local time with UTC offset and the corresponding UTC time for each new page view, including repeat views. Older repeat rows may have blank timestamps. It stores no IP addresses, names, user IDs, search terms or starred conferences. Only the owner can download the private log using **File → Download → Comma-separated values (.csv)** in Sheets. Keep the Sheet restricted. The public repository and offline archive contain no visitor logs, spreadsheet links or credentials.

Run `node server.mjs` and open the [local footer](http://127.0.0.1:8765/#site-footer) for an isolated preview. Restarting the server resets the preview. Offline files and mirrors never contact the hosted counter. See [counter maintenance](counter/README.md) for details on rebuilding the hosted script.

## Submit and review changes

Open **Contribute** for a new conference or workshop. For an existing edition, open **Details** and choose **Verify proceedings** or **Suggest a fix**. Include an official URL or the affected link. For publication evidence, choose Yes, No or Unknown and describe any track restrictions. Avoid including private information.

- **Live website.** Save a draft in your browser, then choose **Review on GitHub** to send the draft to GitHub for review in the issue editor. Check the details and submit the issue there to make it public. A GitHub account is needed to post an issue.
- **Offline file.** Submitting saves a browser copy. Use **Export JSON** on the receipt or under **Contribute → My submissions** to pass a suggestion to a maintainer. The file contains just that suggestion. Nothing is sent automatically.
- **Local inbox.** In the source repository, double-click **Open with Inbox.command** on macOS to start the installed Node.js runtime and open [the local app](http://127.0.0.1:8765/). Alternatively run `node server.mjs` in this directory. Keep the terminal open and use Control-C to stop the server. For a different port use `node server.mjs 9876`. The collector only listens on this computer. Each accepted suggestion creates one JSON file in **inbox/**. The server does not expose the inbox as a web directory.
- **Review.** Open a received JSON file directly, or use **Contribute → My submissions → Import JSON** to read it in the app. In inbox mode, **Send to inbox** files a local copy for review. Re-importing the same suggestion or retrying a delivery will not create another copy. If delivery fails, export the browser copy or retry from the history.

Suggestions never edit a verified listing automatically. Check the linked evidence, then follow the update steps below. Restart the collector after changing catalog data. Its validation uses the editions available at startup.

## Reading the data

The catalog is a manually checked selection of IS venues and related research communities. The initial review was on **December 28, 2026**. Each edition has its own check date. Calls can change, especially on sites that reuse the same URL every year. Check the linked organizer pages before submitting. Some announcements are published by chairs or institutions through professional networks and may require a login.

Cards surface the next recorded submission. A poster, doctoral application or workshop cutoff can follow a closed main paper track. A future deadline does not establish that submissions are already open. Some submissions require a prior abstract or eligibility check. Camera-ready copies, reviewer deadlines, notifications, registration and travel dates generally fall outside this catalog.

| Display | Interpretation |
| --- | --- |
| Live clock | The call gives a cutoff with a verifiable UTC offset. The site can convert it to the device time zone or UTC. |
| Day count | At least one part of the cutoff is missing. A date uses its known source zone or the device’s calendar if none is available. It stays on the original calendar day in all views. Calendar exports use an all-day reminder. |
| Unannounced | The organizer has indicated a forthcoming call or date, or the next edition has been announced without a deadline. |
| Unverified | A submission call or date could not be substantiated. |
| Proceedings · Yes | At least one submission category has proceedings evidence. Check the note for abstracts, selective inclusion, opt-outs and track-specific exclusions. |
| Proceedings · No | The organizer explicitly excludes proceedings or identifies the event as non-archival without a proceedings publication. |
| Proceedings · Unknown | There is insufficient evidence of the publication policy for the edition. The link identifies the source reviewed. A program, book of abstracts, website listing or journal invitation alone is insufficient. |

## Update the catalog

The files under **data/** are plain JSON arrays inside a small script wrapper so the browser can read everything using a local file URL. Edit an existing file and preserve the opening `globalThis.IS_EVENTS.push(...[` and closing `]);`. Use strict JSON inside, including double quotes and no trailing commas. If adding a data file, load it in **index.html** before **app.js**.

| File | Coverage |
| --- | --- |
| ais.js | ICIS, AMCIS, ECIS, PACIS and HICSS |
| ai.js | AI, machine learning, language processing, computer vision, web search and data mining conferences |
| regional.js | Regional events, AIS chapters and related meetings |
| economics.js | Digital economics, platforms, experimentation and IS workshops |
| societies.js | INFORMS, POMS, affiliated meetings and related conferences |
| business.js | Business school AI conferences and workshops |
| workshops.js | AI, web, HCI and pre-ICIS workshops and related conferences |
| research.js | IS development, design science, AOM, adjacent research, NYU and other calls |
| health.js | CHITA, HITS, WISH and digital health workshops |
| is-economics.js | Electronic commerce, digital business and INFORMS ISS workshops |
| is-scholars.js | AIS interest groups, IS education, theory and regional conferences |
| chapters.js | Korean and Chinese IS community meetings |
| specialties.js | Information security and decision support meetings |

### Editorial rules

Use the main research purpose of the meeting for `topics`. An annual theme, a keynote or a single track does not qualify the whole conference for a specialty. List a separately organized workshop under its own subjects when it has its own call. Put the host, organizers or chairs and their evidence in `organizer` with `name` and `source` fields. Sponsorship alone is insufficient.

Record a separate `country` for each edition using the names in `core.js` (including USA and UK). Add a new country to its region there. Write `location` as `City, Country` or `City, ST, USA`. The menu reads the city from the first part of the location and keeps US state codes. Set the optional `city` field for a city-state such as Singapore or a venue with a different address format. Use `"city": null` if only a province or region is known. A country alone creates no city entry.

For hybrid events, include online attendance in the displayed location and set `hybrid` to true. Use `Online` for both `location` and `country` for a virtual-only event. Use null in both fields for an unconfirmed venue. A host institution alone does not establish where an event takes place.

An organizer may announce an approximate submission window. Record the text in `window` with an empty deadline list, explain it in the note and link the announcement. It cannot produce a countdown or calendar export. Replace it with the precise deadline once available.

### Adding an edition

1. Start from a similar record. Give each edition a unique, stable lowercase `id` ending in its year. Keep past editions. Keep the ID prefix stable across years so stars follow the series. If a prefix changes, set the optional `series` field to the original prefix without the year. Store the official short and full names, `year`, `kind`, `topics`, and optional search `aliases`. The allowed kinds and subjects are in **tests/catalog.test.cjs**. Include the exact alias `business school` for affiliated AI events.
2. Check the organizer’s page for the edition, venue, dates and call. Record `site`, `call`, optional `tracks`, and `checked` in YYYY-MM-DD format. Add `seriesSite` if the organizer maintains a separate index of editions, such as [CSWIM](https://cswimworkshop.org/). Use null for an unverified location or event date. Use the same start and end date for a one-day event. Document tentative windows in `note`.
3. Use one deadline object for each distinct submission opportunity. Include `type`, `date` and a direct `source`. Record the latest confirmed extension and explain it in `note`. Do not carry a date over from a different year. For unconfirmed calls, use an empty `deadlines` array, an explicit `status` of Unannounced or Unverified, and an explanatory note.
4. Include `time` in 24-hour HH:MM form, the published `zone`, and the applicable signed UTC `offset` only when supported. AoE means UTC−12:00. Reserve 24:00 for an explicitly stated end of day. Omit missing fields. Leave out the offset when a time zone cannot be resolved reliably. Keep deadlines in a stable order because calendar identifiers include the submission index.
5. Include a `proceedings` object with `status` of Yes, No or Unknown, a `source` URL and a short evidence `note`. If the organizer is silent, record Unknown and link the call you examined. Explain any series-level evidence or conditions.
6. Run the checks below, then reload the page. For a new subject, also add its color in **app.js**. Date calculations, filtering and calendar serialization live in **core.js**.

## Tests

Use the installed Node.js runtime. There is no installation step.

```sh
node --test
node tests/browser.mjs
```

The first command checks the catalog, link structure, date rules, time zones, filtering, sorting, iCalendar output, conference lists, local collection, country aggregation, timestamp handling and the Apps Script with simulated Google services. It does not check live URL availability. The browser test uses an existing Chrome installation, an isolated temporary profile, a fixed test date and a temporary local inbox. On other systems set `CHROME_PATH` to an existing Chrome executable. It checks ten screen widths in card view and seven in list view, rating sources, subject selection, list editing, calendar focus, contribution forms, export, import, inbox delivery, the visitor map and daily CSV. Tests leave the real inbox untouched. The production app uses the device clock.
