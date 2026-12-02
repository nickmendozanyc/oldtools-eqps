# NMA Tape Echo TE-1

An EQP (equipment unit) for **OldTools (80s Edition)** by NMAudiowerks. Version 1.0.0, made with EQP Maker 1.0.0.

A one-rack-space tape echo: a mono input, a stereo pair of playback heads, five knobs and a BYPASS key. TONE is a low-pass in the feedback loop, so each repeat is darker than the last; WOW is a slow, gentle drift of the tape speed that pulls the two heads apart. Turning TIME while it plays glides the tape speed, and the echo bends in pitch like a real machine.

| | |
| --- | --- |
| id | `com.nmaudiowerks.nma-tape-echo` |
| kind | effect |
| form | 1U rack |
| latency | 0 samples |
| tail | 4 s |

## Jacks

| Jack | Direction | Role | Notes |
| --- | --- | --- | --- |
| `IN` | in | audio |  |
| `L` | out | audio |  |
| `R` | out | audio |  |

## Params

| Param | Name | Range | Default | Curve |
| --- | --- | --- | --- | --- |
| `time` | Time | 40 to 800 ms | 300 ms | log |
| `repeats` | Repeats | 0 to 0.95 | 0.4 | lin |
| `tone` | Tone | 500 to 8000 Hz | 3000 Hz | log |
| `wow` | Wow | 0 to 1 | 0.2 | lin |
| `mix` | Mix | 0 to 1 | 0.35 | lin |
| `bypass` | Bypass | 0 IN, 1 OUT | IN | step |

## MIDI implementation chart

| Function | Transmitted | Recognized | Remarks |
| --- | --- | --- | --- |
| Basic channel | X | X | the channel the studio gives the unit |
| Note number | X | X |  |
| Velocity | X | X |  |
| Pitch bend | X | X |  |
| Control change | X | X |  |
| Program change | X | X | |
| Clock, start, stop | X | X |  |
| THRU | | X | provided by the host |

O: yes · X: no

## Validator

```
NMA Tape Echo TE-1 1.0.0 (com.nmaudiowerks.nma-tape-echo)
  PASS  manifest
  PASS  output finite (no NaN or infinity)
  PASS  output below +24 dBFS  (peak 0.521)
  PASS  latency is a whole number of samples  (0)
  PASS  every param at min, max and default stays finite
  PASS  state saved and loaded sounds the same  (identical)
OK
```

## Import into OldTools

1. Unzip `nma-tape-echo.eqp.zip` into `oldtools-eqps/equipment/`. The folder is `nma-tape-echo.eqp`.
2. Check it: `node tools/eqp-validate.mjs equipment/nma-tape-echo.eqp/unit.js`.
3. In OldTools choose **File › Import EQP…** and pick the `nma-tape-echo.eqp` folder, then **OUTBOARD RACK**.

OldTools reads `manifest.json` to check and place the unit, and draws `panel/face.svg`. The unit's code does not run on import.

## Files

| File | What it is |
| --- | --- |
| `unit.js` | exports `EQP_TAPE_ECHO` = { manifest, create } |
| `manifest.json` | the same manifest as plain JSON |
| `panel/face.svg` | the faceplate drawing |
| `panel/controls.json` | the controls, lamps and displays bound to the drawing |

## CHANGES

1.0.0: the first version. Five knobs (TIME 40-800 ms, REPEATS, TONE, WOW, MIX), a BYPASS key with a red lamp, and a green power lamp. The bypass is a short crossfade to the dry signal; the tape keeps running underneath it, so the echoes are still there when you switch back in.
