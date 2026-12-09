#!/usr/bin/env node
// ATHX PC Agent — runs on the clinic computer next to your licensed isokinetic
// software (Fast-Twitch / Ariel CES, Biodex, Humac, Cybex, …). It watches the folder that software exports
// raw-data files into and uploads each new file to the ATHX rewards server, which
// recomputes power/work and credits the athlete's ATHX.
//
// Needs Node.js 18+ (https://nodejs.org). No other installs.
//   node athx-pc-agent.mjs                 (uses config.json next to this file)
//   node athx-pc-agent.mjs --once          (upload what's there, then exit)
//
// config.json:
// {
//   "server": "https://athx-rewards.onrender.com",
//   "stationKey": "tucson-clinic.xxxxxxxx",
//   "folder": "C:\\Biodex\\Export",
//   "defaultAthlete": "",
//   "extensions": [".csv", ".txt", ".tsv", ".dat", ".asc"]
// }
// Athlete is taken from (1) a file name like "johndoe__anything.csv" (double underscore),
// (2) the file's "Patient/Name/Subject" line (if it isn't a numeric ID), or (3) defaultAthlete.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, watch } from 'node:fs';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const cfgPath = args.includes('--config') ? args[args.indexOf('--config') + 1] : join(here, 'config.json');
if (!existsSync(cfgPath)) {
  console.error(`Missing ${cfgPath}. Copy config.example.json to config.json and fill it in.`);
  process.exit(1);
}
const cfg = { extensions: ['.csv', '.txt', '.tsv', '.dat', '.asc'], defaultAthlete: '', ...JSON.parse(readFileSync(cfgPath, 'utf8')) };
for (const k of ['server', 'stationKey', 'folder']) if (!cfg[k]) { console.error(`config.json needs "${k}"`); process.exit(1); }
const server = cfg.server.replace(/\/$/, '');
const ledgerPath = join(here, 'uploaded.json');
const done = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, 'utf8')) : {};
const save = () => writeFileSync(ledgerPath, JSON.stringify(done, null, 2));
const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

function athleteFor(file, text) {
  const f = basename(file).split('__');
  if (f.length > 1 && f[0].length >= 3) return f[0];
  const m = text.slice(0, 4000).match(/^\s*"?(patient(?: name)?|subject|athlete|name|client|user(?: name)?)"?\s*[:=,\t]\s*"?([A-Za-z0-9_.@-]{3,60})/im);
  if (m && !/^\d+$/.test(m[2])) return m[2]; // numeric patient IDs aren't usernames
  return cfg.defaultAthlete;
}

async function upload(path) {
  const st = statSync(path);
  const id = `${basename(path)}:${st.size}:${Math.round(st.mtimeMs)}`;
  if (done[id]) return;
  const text = readFileSync(path, 'utf8');
  const athlete = athleteFor(path, text);
  if (!athlete) {
    log(`SKIP ${basename(path)} — no athlete. Set "defaultAthlete" or name the file username__set.csv`);
    done[id] = { skipped: 'no athlete' };
    return save();
  }
  try {
    const res = await fetch(`${server}/stations/import`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-station-key': cfg.stationKey },
      body: JSON.stringify({ athlete, fileName: basename(path), text, startedAt: Math.floor(st.mtimeMs / 1000) }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      log(`OK   ${basename(path)} → @${body.athlete}: ${body.stats.reps} reps, ${(body.stats.workJ / 1000).toFixed(2)} kJ, peak ${Math.round(body.stats.peakPowerW)} W → +${body.entry.athx} ATHX`);
      done[id] = { athlete: body.athlete, athx: body.entry.athx, at: new Date().toISOString() };
    } else if (res.status === 409) {
      done[id] = { duplicate: true };
    } else if (res.status >= 500 || res.status === 429) {
      log(`RETRY later ${basename(path)}: ${body.error ?? res.status}`);
      return; // not marked done → retried on next scan
    } else {
      log(`FAIL ${basename(path)}: ${body.error ?? res.status}`);
      done[id] = { error: body.error ?? res.status };
    }
    save();
  } catch (e) {
    log(`OFFLINE ${basename(path)} — will retry (${e.message})`);
  }
}

const pending = new Map();
function consider(name) {
  if (!cfg.extensions.includes(extname(name).toLowerCase())) return;
  const path = join(cfg.folder, name);
  clearTimeout(pending.get(path));
  // wait until the software has finished writing the file
  pending.set(path, setTimeout(async () => {
    pending.delete(path);
    try {
      const a = statSync(path).size;
      await new Promise((r) => setTimeout(r, 1500));
      if (statSync(path).size !== a) return consider(name);
      await upload(path);
    } catch { /* file moved/deleted */ }
  }, 1500));
}

async function scan() {
  for (const n of readdirSync(cfg.folder)) consider(n);
}

const me = await fetch(`${server}/stations/me`, { headers: { 'x-station-key': cfg.stationKey } }).then((r) => r.json()).catch((e) => ({ error: e.message }));
if (!me.station) {
  console.error(`Station key rejected or server unreachable: ${me.error ?? 'unknown'}`);
  process.exit(1);
}
log(`ATHX PC Agent — station "${me.station.label}" → ${server}`);
log(`Watching ${cfg.folder}`);
await scan();
if (args.includes('--once')) {
  await new Promise((r) => setTimeout(r, 4000));
  process.exit(0);
}
watch(cfg.folder, (_evt, name) => name && consider(name.toString()));
setInterval(scan, 30_000); // safety net for network drives where watch() misses events
