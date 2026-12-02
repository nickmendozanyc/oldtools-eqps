# NMA Undertow UB-1

An EQP (equipment unit) for **OldTools (80s Edition)** by NMAudiowerks. Version 1.0.0, made with EQP Maker 1.0.0.

A monophonic bass synthesizer for the desk: a saw or square wave into a four-pole ladder low-pass with resonance, an envelope that sweeps the cutoff from every new note, glide between held notes, and drive for grit. Play it from its own 25 keys, a MIDI keyboard, or the studio's sequencers; the PITCH lever bends two semitones each way, the GATE lamp lights while a key is down, and the display shows the note last played.

| | |
| --- | --- |
| id | `com.nmaudiowerks.nma-undertow` |
| kind | instrument |
| form | desk, 420 × 230 mm |
| latency | 0 samples |
| tail | 0.1 s |

## Jacks

| Jack | Direction | Role | Notes |
| --- | --- | --- | --- |
| `OUT` | out | audio |  |

## Params

| Param | Name | Range | Default | Curve |
| --- | --- | --- | --- | --- |
| `wave` | Waveform | 0 SAW, 1 SQUARE | SAW | step |
| `tune` | Tune | -12 to 12 st | 0 st | lin |
| `cutoff` | Cutoff | 40 to 8000 Hz | 500 Hz | log |
| `reso` | Resonance | 0 to 1 | 0.55 | lin |
| `envmod` | Env Mod | 0 to 1 | 0.55 | lin |
| `decay` | Decay | 0.05 to 2 s | 0.3 s | log |
| `glide` | Glide | 0 to 0.5 s | 0.06 s | lin |
| `drive` | Drive | 0 to 1 | 0.25 | lin |
| `volume` | Volume | 0 to 1 | 0.8 | lin |
| `bend` | Pitch Bend | -1 to 1 | 0 | lin |

## MIDI implementation chart

| Function | Transmitted | Recognized | Remarks |
| --- | --- | --- | --- |
| Basic channel | X | O | the channel the studio gives the unit |
| Note number | X | O | 0-127 |
| Velocity | X | O | note on |
| Pitch bend | X | O | param bend |
| Control change | X | X |  |
| Program change | X | O | |
| Clock, start, stop | X | X |  |
| THRU | | O | provided by the host |

O: yes · X: no

## Validator

```
NMA Undertow UB-1 1.0.0 (com.nmaudiowerks.nma-undertow)
  PASS  manifest
  PASS  output finite (no NaN or infinity)
  PASS  output below +24 dBFS  (peak 0.558)
  PASS  latency is a whole number of samples  (0)
  PASS  every param at min, max and default stays finite
  PASS  state saved and loaded sounds the same  (identical)
OK
```

## Import into OldTools

1. Unzip `nma-undertow.eqp.zip` into `oldtools-eqps/equipment/`. The folder is `nma-undertow.eqp`.
2. Check it: `node tools/eqp-validate.mjs equipment/nma-undertow.eqp/unit.js`.
3. In OldTools choose **File › Import EQP…** and pick the `nma-undertow.eqp` folder, then **MIDI STUDIO**.

OldTools reads `manifest.json` to check and place the unit, and draws `panel/face.svg`. The unit's code does not run on import.

## Files

| File | What it is |
| --- | --- |
| `unit.js` | exports `EQP_UNDERTOW` = { manifest, create } |
| `manifest.json` | the same manifest as plain JSON |
| `panel/face.svg` | the faceplate drawing |
| `panel/controls.json` | the controls, lamps and displays bound to the drawing |

## CHANGES

1.0.0: the first version. A saw/square oscillator with TUNE (±12 semitones) and GLIDE, CUTOFF, RESONANCE, ENV MOD and DECAY on a four-pole ladder filter, DRIVE and VOLUME, a pitch lever, a note display, GATE and POWER lamps, and 25 playable keys (C2 to C4). Last-note priority: releasing a key falls back to the one still held.
