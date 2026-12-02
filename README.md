# oldtools-eqps

EQPs (equipment units) for **OldTools (80s Edition)** by NMAudiowerks, kept here for backup and storage. The layout follows the OldTools SDK folder, so every package's `import '../../js/eqp.js'` works.

| EQP | Kind | Jacks | Version | Validator |
| --- | --- | --- | --- | --- |
| [NMA Tape Echo TE-1](equipment/nma-tape-echo.eqp/) | effect, 1U | `IN` in; `L`, `R` out | 1.0.0 | PASS (6 of 6) |
| [NMA Undertow UB-1](equipment/nma-undertow.eqp/) | instrument (bass synth), desk 420 × 230 mm, MIDI in | `OUT` out | 1.0.0 | PASS (6 of 6) |

## Layout

```
js/eqp.js                       the EQP runtime and validator (from the SDK, unchanged)
js/eqp-wrap.js                  eqpWrap: an existing engine as a unit
schema/manifest.schema.json     the manifest schema
tools/eqp-validate.mjs          node tools/eqp-validate.mjs equipment/<pkg>/unit.js
tools/eqp-manifest-json.mjs     writes or checks each package's manifest.json (--check)
equipment/<vendor>-<model>.eqp/ one folder per EQP
```

## Adding an EQP

1. Unzip the EQP Maker export into `equipment/`.
2. `node tools/eqp-validate.mjs equipment/<pkg>/unit.js`
3. `node tools/eqp-manifest-json.mjs --check equipment/<pkg>` (manifest.json must match unit.js)
4. Add a row to the table above, commit and push.

Node 18 or newer. `package.json` sets `"type": "module"` so Node reads the `.js` files as modules.
