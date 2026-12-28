# Maintaining the visitor counter

The public site calls a [Google Apps Script web app](https://developers.google.com/apps-script/guides/web). Its two HTTP functions only return totals. A private spreadsheet holds the log. Google handles owner authentication for CSV downloads. There is no administrative route on the public web app.

- `visits.mjs` implements the shared date and country aggregates. The local preview uses Node’s time zone formatter. The deployed script uses Google’s date formatter.
- `zones.json` maps IANA zone identifiers to two-letter country codes. The browser uses `../visitor-countries.json` for country pins. Keep both files in sync.
- `google.gs` contains the web app, setup function, a lock to serialize writes, and a cache of aggregate counts. The cache can be rebuilt from just the first three columns of the Sheet.
- `appsscript.json` enables the Sheets v4 service with [per-file Drive authorization](https://developers.google.com/workspace/sheets/api/scopes). Do not grant full Drive or Sheets access.

## Updating the deployed script

Run these commands from the repository root using the installed Node.js runtime.

```sh
node --test
node tests/browser.mjs
mkdir -p dist
node counter/build.mjs > dist/Code.gs
```

In the private **IS Deadlines Visitor Statistics** project, update **Code.gs** with the generated file. Keep the Apps Script manifest in sync with the checked-in settings and preserve the existing deployment configuration. Use **Deploy → Manage deployments → Edit → New version** to retain the URL in `index.html`. Do not run setup again for routine updates. Verify the response to an anonymous GET and confirm the spreadsheet still says **Private to only me**.

For a fresh instance use a new standalone Apps Script project with the default Cloud project. Set the manifest before authorizing the script. Run `setup` as the intended owner. It creates a restricted spreadsheet and stores its ID in Script Properties. Deploy as a web app that executes as the owner, with public HTTP access. Only the web app URL belongs in the site’s `data-counter`. Update the exact site origin and path in `visitors.js` for an independently hosted fork.

## Keeping the log private

Leave the **Visits** tab and its header intact. Download a copy to sort or analyze the records. Each row represents a page view. **New visit** is 1 for the start of a visit and 0 for a repeat view. Each newly appended row records its own server time in local and UTC formats. Local timestamps use ISO 8601 with an explicit offset for daylight saving changes. Older repeat rows may have blank timestamps. Leave them blank because the original times are unknown. Filter to 1 for a visit-level dataset. No individual records are available from the public website. Never commit a spreadsheet export, share the log, or publish it to the web.

The counter is a best-effort measurement. The public endpoint accepts a browser-supplied time zone and a Boolean flag, so scripted requests can affect the counts. Only allowlisted zones reach the Sheet. Values are appended as raw data. The server supplies timestamps. The public site stays usable if a request fails or [Google quotas](https://developers.google.com/apps-script/guides/services/quotas) are reached.
