#!/usr/bin/env node
// eqp-validate: check an EQP unit package before it is listed.
//   node tools/eqp-validate.mjs <unit.js> [export name]
// Loads the module, finds the package (the named export, or the first export with a manifest and create), and runs
// the checks in eqp/js/eqp.js: manifest, finite output, level, latency, every param at its extremes, state round trip.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { eqpValidate } from '../js/eqp.js';

const [file, name] = process.argv.slice(2);
if (!file) { console.error('usage: eqp-validate <unit.js> [export name]'); process.exit(2); }
const mod = await import(pathToFileURL(path.resolve(file)).href);
const pkg = name ? mod[name] : Object.values(mod).find((v) => v && v.manifest && typeof v.create === 'function');
if (!pkg) { console.error(`no EQP package exported by ${file}`); process.exit(2); }
const r = eqpValidate(pkg);
console.log(`${pkg.manifest.vendor} ${pkg.manifest.name} ${pkg.manifest.version} (${pkg.manifest.id})`);
for (const c of r.checks) console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? `  (${c.detail})` : ''}`);
console.log(r.ok ? 'OK' : 'FAILED'); process.exit(r.ok ? 0 : 1);
