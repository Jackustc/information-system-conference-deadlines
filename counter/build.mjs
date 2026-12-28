// Produce a single Apps Script file for the web editor. No packages or secrets.
import {createCounter} from './visits.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

export function build() {
  const zones = JSON.parse(read('zones.json'));
  return read('google.gs') + '\n' + createCounter.toString() +
    '\nconst ZONES = ' + JSON.stringify(zones, null, 2) + ';\n';
}
if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(build());
