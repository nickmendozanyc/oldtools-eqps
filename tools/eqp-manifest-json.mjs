// Each package's manifest.json, from its unit.js (eqp 1, approved by Nick Nov 28 2026): the manifest as plain data, so a
// host can validate and place a unit (EQP import) without running its code. One manifest, or an array of them for a
// package with several models (the Lexman 4x). The validator / tests check it matches unit.js, so it can never drift.
//   node eqp/tools/eqp-manifest-json.mjs            write manifest.json in every eqp/equipment/*.eqp
//   node eqp/tools/eqp-manifest-json.mjs --check    exit 1 if any is missing or differs from its unit.js
//   node eqp/tools/eqp-manifest-json.mjs path/to/x.eqp   one package (with or without --check)
// SPDX-License-Identifier: MIT
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

/** the manifests a package's unit.js exports (every export with a manifest and a create) */
export async function packageManifests(dir) {
  const mod = await import(pathToFileURL(path.join(dir, 'unit.js')).href);
  return Object.values(mod).filter((p) => p && p.manifest && typeof p.create === 'function').map((p) => p.manifest);
}
/** the manifest.json text for a package (stable: two-space JSON, a newline at the end) */
export async function manifestJson(dir) {
  const ms = await packageManifests(dir);
  if (!ms.length) throw new Error(`${dir}: unit.js exports no unit`);
  return JSON.stringify(ms.length === 1 ? ms[0] : ms, null, 2) + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2), check = args.includes('--check'), only = args.filter((a) => !a.startsWith('--'));
  const root = fileURLToPath(new URL('../equipment/', import.meta.url));
  const dirs = only.length ? only : fs.readdirSync(root).filter((d) => d.endsWith('.eqp')).sort().map((d) => path.join(root, d));
  let bad = 0;
  for (const d of dirs) {
    const want = await manifestJson(d), file = path.join(d, 'manifest.json'), have = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (check) { if (have !== want) { bad++; console.log(`${path.basename(d)}: manifest.json ${have == null ? 'missing' : 'differs from unit.js'} (run node eqp/tools/eqp-manifest-json.mjs)`); } }
    else if (have !== want) { fs.writeFileSync(file, want); console.log(`${path.basename(d)}: manifest.json written`); }
  }
  if (check) console.log(bad ? `${bad} package(s) out of date` : `${dirs.length} manifest.json files match their unit.js`);
  process.exit(bad ? 1 : 0);
}
