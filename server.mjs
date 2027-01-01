// Optional local collection for the static app. Only the public files below are served.
import { createServer as httpServer } from 'node:http';
import { constants, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { execFile } from 'node:child_process';
import './contributions.js';
import {createCounter} from './counter/visits.mjs';

const entry = fileURLToPath(import.meta.url);
const root = dirname(entry);
const maxBytes = 16 * 1024;
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.json': 'application/json'
};
const dataFiles = readdirSync(join(root, 'data'), {withFileTypes: true})
  .filter(f => f.isFile() && /^[\w-]+\.js$/.test(f.name))
  .map(f => 'data/' + f.name);
const assets = new Set([
  'index.html', 'style.css', 'mark.svg', 'campus.svg', 'core.js', 'app.js',
  'community.css', 'community.js', 'contributions.js', 'stars.js', 'placement.js',
  'reminders/service/client.css', 'reminders/service/client.js',
  'visitors.js', 'visitor-map.svg', 'visitor-countries.json', ...dataFiles
]);

// Map browser zones to country codes before exposing any aggregates.
const zones = JSON.parse(readFileSync(join(root, 'counter', 'zones.json'), 'utf8'));

// The data files wrap strict JSON to support file://. Read just the array.
const events = dataFiles.flatMap(file => {
  const raw = readFileSync(join(root, file), 'utf8');
  const match = raw.match(/^\s*globalThis\.IS_EVENTS\.push\(\.\.\.(\[[\s\S]*\])\);\s*$/);
  if (!match) throw new Error('Invalid catalog wrapper in ' + file);
  return JSON.parse(match[1]);
});

function reply(res, status, data) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}

function save(inbox, record) {
  // Exclusive creation keeps concurrent retries from overwriting a prior suggestion.
  const file = join(inbox, record.id + '.json');
  mkdirSync(inbox, {recursive: true, mode: 0o700});
  if (!lstatSync(inbox).isDirectory()) throw new Error('Invalid inbox directory');
  try {
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n', {flag: 'wx', mode: 0o600});
    return 201;
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    const stored = readFileSync(file, {encoding: 'utf8', flag: constants.O_NOFOLLOW | constants.O_RDONLY});
    return isDeepStrictEqual(JSON.parse(stored), record) ? 200 : 409;
  }
}

async function readJson(req, res) {
  if (req.headers.origin !== 'http://' + req.headers.host) {
    return reply(res, 403, {error: 'Same-origin requests only.'});
  }
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '')) {
    return reply(res, 415, {error: 'Send application/json.'});
  }

  const tooLarge = () => reply(res, 413, {error: 'Request exceeds 16 KiB.'});
  if (Number(req.headers['content-length']) > maxBytes) return tooLarge();
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn: false})) {
    size += chunk.length;
    if (size > maxBytes) {
      req.resume();
      return tooLarge();
    }
    chunks.push(chunk);
  }
  try {
    const body = new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks));
    return JSON.parse(body);
  } catch {
    return reply(res, 400, {error: 'Invalid JSON.'});
  }
}

function collect(data, res, inbox) {
  let record;
  try {
    record = globalThis.ISContributions.validate(data, events);
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(record.id)) throw new Error();
  } catch {
    return reply(res, 400, {error: 'Invalid suggestion.'});
  }
  const status = save(inbox, record);
  return reply(res, status, status === 409 ? {error: 'Suggestion ID already in use.'} : {id: record.id});
}

export function createServer({inbox = join(root, 'inbox'), clock = () => new Date(), recordVisit} = {}) {
  // Preview only. A fresh server starts with no traffic, including after tests.
  const counter = createCounter(zones, recordVisit);
  return httpServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const port = req.socket.localPort;
    const suffix = port === 80 ? '' : ':' + port;
    if (!['127.0.0.1' + suffix, 'localhost' + suffix].includes(req.headers.host)) {
      return reply(res, 403, {error: 'Loopback host required.'});
    }
    const route = req.url.split('?')[0];
    try {
      if (req.method === 'POST' && (route === '/api/suggestions' || route === '/api/visits')) {
        const data = await readJson(req, res);
        if (res.writableEnded) return;
        if (route === '/api/suggestions') return collect(data, res, inbox);
        if (typeof data?.zone !== 'string' || typeof data?.newVisit !== 'boolean')
          return reply(res, 400, {error: 'Invalid page view.'});
        counter.record(data, clock());
        return reply(res, 200, counter.report());
      }
      if (req.method !== 'GET') return reply(res, 405, {error: 'Method not allowed.'});
      if (route === '/api/visits') return reply(res, 200, counter.report());
      if (route === '/api/suggestions/info') return reply(res, 200, {version: 1});
      const name = route === '/' ? 'index.html' : route.slice(1);
      if (!assets.has(name)) return reply(res, 404, {error: 'Not found.'});
      const data = await readFile(join(root, name), {flag: constants.O_NOFOLLOW | constants.O_RDONLY});
      res.writeHead(200, {'Content-Type': types[extname(name)] + '; charset=utf-8'});
      res.end(data);
    } catch (err) {
      if (err.code === 'ENOENT') return reply(res, 404, {error: 'Not found.'});
      return reply(res, 500, {error: 'Local file operation failed.'});
    }
  });
}

if (process.argv[1] === entry) {
  const port = Number(process.argv[2] ?? 8765);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');
  const url = 'http://127.0.0.1:' + port + '/';
  const app = createServer();
  app.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
      ? 'Port ' + port + ' is already in use. If the inbox is already running, open ' + url + ' or choose another port.'
      : error.message);
    process.exitCode = 1;
  });
  app.listen(port, '127.0.0.1', () => {
    console.log('Open ' + url + '\nKeep this window open while using the inbox. Press Control-C to stop.');
    if (process.platform === 'darwin' && process.argv.includes('--open')) {
      execFile('/usr/bin/open',[url],error => {
        if (error) console.error('Open the address above in your browser.');
      });
    }
  });
}
