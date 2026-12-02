// EQP JavaScript runtime, version 0: the reference host side (EqpInstance), a helper for unit authors
// (EqpUnitBase) and the validator (eqpValidate). It mirrors eqp/include/eqp.h: a JavaScript unit package is
// { manifest, create(host, sampleRate, maxFrames) } and the object create() returns has the same functions as the C
// interface: activate, process, latency, stateSave, stateLoad, panelRead, panelInput.
// Runs in Node, in the browser and in an AudioWorklet (no imports, no TextEncoder).
// SPDX-License-Identifier: MIT
export const EQP_VERSION = 1;
export const EQP_EV = { PARAM: 1, NOTE_ON: 2, NOTE_OFF: 3, BEND: 4, PROGRAM: 5, CLOCK: 6, START: 7, STOP: 8, CC: 9 };
// (v1) MIDI out: the types a unit may emit; the host gives a unit with midi.out at least this many slots a block
export const EQP_MIDI_OUT_TYPES = new Set([2, 3, 4, 5, 6, 7, 8, 9]);
// (v1, Nick Nov 28 2026) samples: separate files under the package's samples/ folder, never inside the unit's code file; loaded into unit RAM
// before playback (Option A, 9:49 PM ET): `bytes` = the decoded size = the region the unit reserves (32-bit float, interleaved)
export const EQP_MAX_SAMPLES = 256, EQP_SAMPLE_MAX_BYTES = 268435456, EQP_SAMPLE_RATES = [8000, 192000];
export const EQP_SAMPLE_ID_RE = /^[A-Za-z0-9 ._-]{1,16}$/;
export const EQP_SAMPLE_FILE_RE = /^(?!\/)(?!.*\.\.)(?!.*\/\/)(?!.*(^|\/)\.)[A-Za-z0-9 ._/-]{1,120}\.(wav|aif|aiff)$/;   // relative to samples/, same as the schema pattern
export const EQP_MIDI_OUT_CAPACITY = 512;
// (v1) the most jacks a unit may have each way: a stereo pair is 2 jacks, a sidechain is an input
export const EQP_MAX_IN = 16, EQP_MAX_OUT = 16;
export const EQP_PANEL = { KEY_DOWN: 1, KEY_UP: 2, TURN: 3, COMMAND: 4 };

// ---- the manifest: the checks of eqp/schema/manifest.schema.json that matter at load time ----
export function eqpCheckManifest(m) {
  const bad = [], isNum = (x) => typeof x === 'number' && Number.isFinite(x);
  if (!m || typeof m !== 'object') return ['manifest: not an object'];
  if (!(Number.isInteger(m.eqp) && m.eqp >= 0 && m.eqp <= EQP_VERSION)) bad.push(`eqp: 0 to ${EQP_VERSION} (a unit newer than this host is refused)`);
  if (!/^[a-z0-9]+(\.[a-z0-9-]+){2,}$/.test(m.id || '')) bad.push('id: reverse-domain, lower case, like com.vendor.unit');
  if (typeof m.name !== 'string' || !m.name || m.name.length > 40) bad.push('name: 1-40 characters');
  if (typeof m.vendor !== 'string' || !m.vendor || m.vendor.length > 40) bad.push('vendor: 1-40 characters');
  if (!/^\d+\.\d+\.\d+$/.test(m.version || '')) bad.push('version: semver, like 1.0.0');
  if (!['effect', 'instrument', 'utility', 'host'].includes(m.kind)) bad.push('kind: effect, instrument, utility or host');
  const f = m.form || {};
  if (!(Number.isInteger(f.rack) && f.rack >= 1 && f.rack <= 8) && !(Array.isArray(f.desk) && (f.desk.length === 2 || f.desk.length === 3) && f.desk.every((x) => isNum(x) && x > 0))) bad.push('form: { rack: 1-8 } or { desk: [w, d] or [w, d, h] mm }');
  for (const k of Object.keys(f)) if (!['rack', 'desk', 'stackable', 'place'].includes(k)) bad.push(`form.${k}: not a field (rack, desk, stackable, place)`);
  if (f.rack !== undefined && (f.stackable !== undefined || f.place !== undefined)) bad.push('form: stackable and place are for desk units');
  if (f.stackable !== undefined && typeof f.stackable !== 'boolean') bad.push('form.stackable: true or false');
  if (f.place !== undefined && f.place !== 'keyboard') bad.push('form.place: "keyboard" (or leave it out)');
  // (eqp 1) the placement fields: a unit using them says eqp 1
  const v1 = [];
  if (Array.isArray(f.desk) && f.desk.length === 3) v1.push('form.desk height'); if (f.stackable !== undefined) v1.push('form.stackable'); if (f.place !== undefined) v1.push('form.place');
  if (m.category !== undefined) {
    v1.push('category');
    const CAT = ['synth', 'fx', 'dynamics', 'sampler', 'sequencer', 'drum-machine', 'utility'];
    if (!Array.isArray(m.category) || !m.category.length) bad.push('category: a non-empty array');
    else { for (const c of m.category) if (!CAT.includes(c)) bad.push(`category: "${c}" is not one of ${CAT.join(', ')}`); if (new Set(m.category).size !== m.category.length) bad.push('category: no repeats'); }
  }
  if (m.use !== undefined) { v1.push('use'); if (m.use !== 'send' && m.use !== 'insert') bad.push('use: "send" or "insert"'); }
  if (m.sync !== undefined) {   // (the v0 enum, now checked)
    if (!Array.isArray(m.sync)) bad.push('sync: an array');
    else for (const x of m.sync) if (!['din', 'midi-clock', 'smpte'].includes(x)) bad.push(`sync: "${x}" is not one of din, midi-clock, smpte`);
  }
  const ids = new Set();
  if (!Array.isArray(m.jacks)) bad.push('jacks: an array');
  else for (const j of m.jacks) {
    if (!/^[A-Za-z0-9 ._-]{1,16}$/.test(j.id || '')) bad.push(`jack ${j.id}: 1-16 characters, letters, digits, space . _ -`);
    if (ids.has(j.id)) bad.push(`jack ${j.id}: duplicate id`); ids.add(j.id);
    if (j.dir !== 'in' && j.dir !== 'out') bad.push(`jack ${j.id}: dir in or out`);
    if (j.normal !== undefined && (j.normal !== 'mix' || j.dir !== 'out')) bad.push(`jack ${j.id}: normal "mix" is for outputs only`);
  }
  if (Array.isArray(m.jacks)) {
    const nIn = m.jacks.filter((j) => j && j.dir === 'in').length, nOut = m.jacks.filter((j) => j && j.dir === 'out').length;
    if (nIn > EQP_MAX_IN) bad.push(`jacks: too many inputs: ${nIn} (the limit is ${EQP_MAX_IN})`);
    if (nOut > EQP_MAX_OUT) bad.push(`jacks: too many outputs: ${nOut} (the limit is ${EQP_MAX_OUT})`);
  }
  const pids = new Set();
  if (!Array.isArray(m.params)) bad.push('params: an array');
  else for (const p of m.params) {
    if (!/^[A-Za-z0-9_.]{1,32}$/.test(p.id || '')) bad.push(`param ${p.id}: 1-32 characters, letters, digits _ .`);
    if (pids.has(p.id)) bad.push(`param ${p.id}: duplicate id`); pids.add(p.id);
    if (!isNum(p.min) || !isNum(p.max) || !(p.min < p.max)) bad.push(`param ${p.id}: min < max`);
    else if (!isNum(p.default) || p.default < p.min || p.default > p.max) bad.push(`param ${p.id}: default inside min..max`);
    if (p.labels && (p.curve !== 'step' || p.labels.length !== p.max - p.min + 1)) bad.push(`param ${p.id}: labels need curve "step" and one label per value`);
  }
  if (m.latency !== undefined && !(Number.isInteger(m.latency) && m.latency >= 0)) bad.push('latency: a whole number of samples');
  if (m.midi !== undefined) {
    if (!m.midi || typeof m.midi !== 'object') bad.push('midi: an object');
    else for (const [k, v] of Object.entries(m.midi)) { if (!['in', 'out', 'cc', 'thru'].includes(k)) bad.push(`midi.${k}: not a field (in, out, cc, thru)`); else if (typeof v !== 'boolean') bad.push(`midi.${k}: true or false`); }
    if (m.midi && m.midi.cc && m.eqp < 1) bad.push('midi.cc: needs eqp 1');
    if (m.midi && m.midi.thru !== undefined) v1.push('midi.thru');
  }
  // (v1, Nick Nov 28 2026) samples: [{ id, file, bytes, rate?, channels?, sha256? }], at most 256, sound data in separate files under samples/
  if (m.samples !== undefined) {
    v1.push('samples');
    if (!Array.isArray(m.samples)) bad.push('samples: an array');
    else {
      if (m.samples.length > EQP_MAX_SAMPLES) bad.push(`samples: at most ${EQP_MAX_SAMPLES} (has ${m.samples.length})`);
      const sids = new Set();
      m.samples.forEach((x, i) => {
        const w = `samples[${i}]`;
        if (!x || typeof x !== 'object' || Array.isArray(x)) { bad.push(`${w}: an object { id, file }`); return; }
        for (const k of Object.keys(x)) if (!['id', 'file', 'rate', 'channels', 'bytes', 'sha256'].includes(k)) bad.push(`${w}.${k}: not a field (id, file, rate, channels, bytes, sha256)`);
        if (typeof x.id !== 'string' || !EQP_SAMPLE_ID_RE.test(x.id)) bad.push(`${w}.id: 1-16 characters, letters, digits, space . _ -`);
        else { if (sids.has(x.id)) bad.push(`sample ${x.id}: duplicate id`); sids.add(x.id); }
        if (typeof x.file !== 'string' || !EQP_SAMPLE_FILE_RE.test(x.file)) bad.push(`${w}.file: a relative path inside samples/ (forward slashes, no "..", no leading "/" or ".", no backslash), ending .wav, .aif or .aiff in lower case`);
        if (x.rate !== undefined && !(Number.isInteger(x.rate) && x.rate >= EQP_SAMPLE_RATES[0] && x.rate <= EQP_SAMPLE_RATES[1])) bad.push(`${w}.rate: a whole number of Hz, ${EQP_SAMPLE_RATES[0]} to ${EQP_SAMPLE_RATES[1]}`);
        if (x.channels !== undefined && x.channels !== 1 && x.channels !== 2) bad.push(`${w}.channels: 1 or 2`);
        if (x.bytes === undefined) bad.push(`${w}.bytes: required (the size of the RAM region the unit reserves = decoded size, frames x channels x 4)`);
        else if (!(Number.isInteger(x.bytes) && x.bytes >= 4 && x.bytes <= EQP_SAMPLE_MAX_BYTES && x.bytes % 4 === 0)) bad.push(`${w}.bytes: a multiple of 4, 4 to ${EQP_SAMPLE_MAX_BYTES} (decoded size: 32-bit float samples)`);
        if (x.sha256 !== undefined && !(typeof x.sha256 === 'string' && /^[0-9a-f]{64}$/.test(x.sha256))) bad.push(`${w}.sha256: 64 lower-case hex digits`);
      });
    }
  }
  if (v1.length && m.eqp < 1) bad.push(`${v1.join(', ')}: needs eqp 1`);
  return bad;
}

// ---- state is bytes: UTF-8 without TextEncoder (an AudioWorklet has none in some browsers) ----
export function eqpUtf8(s) {
  const out = []; for (const ch of s) { let c = ch.codePointAt(0);
    if (c < 0x80) out.push(c); else if (c < 0x800) out.push(0xc0 | c >> 6, 0x80 | c & 63);
    else if (c < 0x10000) out.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    else out.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); }
  return Uint8Array.from(out);
}
export function eqpFromUtf8(b) {
  let s = ''; for (let i = 0; i < b.length;) { const c = b[i++];
    if (c < 0x80) s += String.fromCodePoint(c); else if (c < 0xe0) s += String.fromCodePoint((c & 31) << 6 | b[i++] & 63);
    else if (c < 0xf0) { s += String.fromCodePoint((c & 15) << 12 | (b[i] & 63) << 6 | b[i + 1] & 63); i += 2; }
    else { s += String.fromCodePoint((c & 7) << 18 | (b[i] & 63) << 12 | (b[i + 1] & 63) << 6 | b[i + 2] & 63); i += 3; } }
  return s;
}

// ---- the host side: one loaded unit ----
export class EqpInstance {
  constructor(pkg, sampleRate, maxFrames = 128, host = {}) {
    const bad = eqpCheckManifest(pkg.manifest);
    if (bad.length) throw new Error(`EQP manifest of ${pkg.manifest && pkg.manifest.id}: ${bad.join('; ')}`);
    this.m = pkg.manifest; this.fs = sampleRate; this.maxFrames = maxFrames;
    this.ins = this.m.jacks.filter((j) => j.dir === 'in'); this.outs = this.m.jacks.filter((j) => j.dir === 'out');
    this.inIx = Object.fromEntries(this.ins.map((j, i) => [j.id, i])); this.outIx = Object.fromEntries(this.outs.map((j, i) => [j.id, i]));
    this.pIx = Object.fromEntries(this.m.params.map((p, i) => [p.id, i])); this.vals = Float64Array.from(this.m.params, (p) => p.default);
    this.events = []; this.on = false;
    this.silence = new Float32Array(maxFrames); this.scratch = this.outs.map(() => new Float32Array(maxFrames));
    this.block = { frames: 0, in: this.ins.map(() => this.silence), inConnected: new Uint8Array(this.ins.length), out: this.scratch.slice(), outConnected: new Uint8Array(this.outs.length), events: this.events, transport: { playing: 0, beats: 0, bpm: 120, seconds: 0 } };
    // (v1) MIDI out: a unit built for eqp 1 that declares midi.out gets a buffer the host owns, filled during process
    this.wantsCC = !!(this.m.eqp >= 1 && this.m.midi && this.m.midi.cc);
    this.block.midiOut = this.m.eqp >= 1 && this.m.midi && this.m.midi.out
      ? { events: Array.from({ length: EQP_MIDI_OUT_CAPACITY }, () => ({ frame: 0, type: 0, param: 0, note: 0, channel: 0, reserved: 0, value: 0 })), capacity: EQP_MIDI_OUT_CAPACITY, count: 0, dropped: 0 }
      : null;
    this.unit = pkg.create({ ...host, version: EQP_VERSION, latencyChanged: () => { this.latencyDirty = true; }, paramChanged: (i, v) => { this.vals[i] = v; }, log: host.log || (() => {}) }, sampleRate, maxFrames);
  }
  // wiring: the patchbay hands each jack a buffer; an input with none reads silence, an output with none writes scratch
  input(id, buf) { const i = this.inIx[id]; if (i !== undefined) { this.block.in[i] = buf || this.silence; this.block.inConnected[i] = buf ? 1 : 0; } }
  output(id, buf) { const i = this.outIx[id]; if (i === undefined) return; this.block.out[i] = buf || this.scratch[i]; this.block.outConnected[i] = buf ? 1 : 0; }
  // events for the next block (frame 0 unless given); a param that does not change sends nothing
  param(id, value, frame = 0) { const i = this.pIx[id]; if (i === undefined) return false; const P = this.m.params[i]; value = Math.min(P.max, Math.max(P.min, P.curve === 'step' ? Math.round(value) : value)); if (this.vals[i] === value) return true; this.vals[i] = value; this.events.push({ frame, type: EQP_EV.PARAM, param: i, value }); return true; }
  noteOn(note, vel = 1, frame = 0) { this.events.push({ frame, type: EQP_EV.NOTE_ON, note, value: vel }); }
  noteOff(note, frame = 0) { this.events.push({ frame, type: EQP_EV.NOTE_OFF, note, value: 0 }); }
  event(e) { if (e.type === EQP_EV.CC && !this.wantsCC) return false; this.events.push(e); return true; }   // (CC only to a unit with midi.cc)
  cc(num, value, channel = 0, frame = 0) { return this.event({ frame, type: EQP_EV.CC, note: num, channel, value }); }
  // (v1) what the unit sent in its last block: { events, count, dropped } (read count entries; the host clears dropped)
  midiOut() { return this.block.midiOut; }
  activate(on) { on = !!on; if (on !== this.on) { this.on = on; this.unit.activate(on); } }
  process(n, transport) {
    if (!this.on) return;
    const b = this.block; b.frames = n; if (transport) Object.assign(b.transport, transport);
    if (this.events.length > 1) this.events.sort((x, y) => x.frame - y.frame);
    for (const e of this.events) if (e.frame >= n) e.frame = n - 1;
    this.unit.process(b); this.events.length = 0;
  }
  latency() { return this.unit.latency(); }
  stateSave() { return this.unit.stateSave(); }
  stateLoad(bytes) { return this.unit.stateLoad(bytes); }
  panelRead() { return this.unit.panelRead(); }
  panelInput(ev) { return this.unit.panelInput(ev); }
  // messages from the unit's firmware to the page (v0 prototype path: a sample recorded, a list asked for...)
  messages() { return this.unit.takeMessages ? this.unit.takeMessages() : []; }
}

// ---- a helper for unit authors: a param table, and the block split at each event so changes land on their sample ----
export class EqpUnitBase {
  constructor(manifest, sampleRate, maxFrames) {
    this.m = manifest; this.fs = sampleRate; this.maxFrames = maxFrames;
    this.ids = manifest.params.map((p) => p.id); this.p = Float64Array.from(manifest.params, (p) => p.default); this.pv = {};
    manifest.params.forEach((q, i) => { this.pv[q.id] = this.p[i]; });
  }
  activate() {}
  process(b) {
    if (b.midiOut) b.midiOut.count = 0;   // (v1: count is set every block)
    let at = 0;
    for (const e of b.events) { if (e.frame > at) { this.render(b, at, e.frame); at = e.frame; } this.onEvent(e, b); }
    if (at < b.frames) this.render(b, at, b.frames);
  }
  onEvent(e) { if (e.type === EQP_EV.PARAM) { this.p[e.param] = e.value; this.pv[this.ids[e.param]] = e.value; this.onParam(this.ids[e.param], e.value); } else if (e.type === EQP_EV.CC) this.onCC(e); else this.onMidi(e); }
  onParam() {}
  onMidi() {}
  onCC() {}
  // (v1) MIDI out at a frame of this block, in time order: false (and counted as dropped) when the host's buffer is
  // full; nothing at all when the host gave none
  emit(b, frame, type, note = 0, value = 0, channel = 0) {
    const o = b.midiOut; if (!o || !o.capacity) return false;
    if (o.count >= o.capacity) { o.dropped++; return false; }
    const e = o.events[o.count++]; e.frame = frame; e.type = type; e.param = 0; e.note = note; e.channel = channel; e.reserved = 0; e.value = value; return true;
  }
  render() {}
  latency() { return this.m.latency || 0; }
  getState() { return { params: this.pv }; }
  setState(s) { for (const [k, v] of Object.entries((s && s.params) || {})) { const i = this.ids.indexOf(k); if (i >= 0) { this.p[i] = v; this.pv[k] = v; this.onParam(k, v); } } }
  stateSave() { return eqpUtf8(JSON.stringify(this.getState())); }
  stateLoad(bytes) { try { this.setState(JSON.parse(eqpFromUtf8(bytes))); return 0; } catch (e) { return 1; } }
  panelRead() { return { displays: [], leds: [], meters: [], params: this.p }; }
  panelInput() {}
}

// ---- the validator (eqp-validate): what a package must pass before it is listed ----
export function eqpValidate(pkg, { sampleRate = 48000, maxFrames = 128, blocks = 300 } = {}) {
  const checks = [], ok = (name, pass, detail = '') => { checks.push({ name, ok: !!pass, detail }); return pass; };
  const bad = eqpCheckManifest(pkg.manifest);
  if (!ok('manifest', !bad.length, bad.join('; '))) return { ok: false, checks };
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  const make = () => { const u = new EqpInstance(pkg, sampleRate, maxFrames); const outs = u.outs.map(() => new Float32Array(maxFrames)); u.outs.forEach((j, i) => u.output(j.id, outs[i])); u.activate(true); return { u, outs }; };
  const drive = (u, outs, sink, n0 = 0) => {   // noise into every input, a note now and then, random block sizes
    const ins = u.ins.map(() => new Float32Array(maxFrames)); u.ins.forEach((j, i) => u.input(j.id, ins[i]));
    let worst = 0, finite = true;
    const mo = u.midiOut();
    for (let k = 0; k < blocks; k++) {
      const n = 1 + Math.floor((rnd() * 0.5 + 0.5) * (maxFrames - 1)); for (const b of ins) for (let i = 0; i < n; i++) b[i] = rnd() * 0.5;
      if (pkg.manifest.midi && pkg.manifest.midi.in && k % 20 === 0) u.noteOn(36 + (k / 20) % 12, 0.8, 0);
      if (u.wantsCC && k % 20 === 10) u.cc(1, ((k / 20) % 8) / 7, 0, 0);
      u.process(n, { playing: 0, beats: 0, bpm: 120, seconds: (n0 + k) * n / sampleRate });
      if (mo) {   // (v1) what it sent: within capacity, sorted, inside this block, types and channels allowed
        if (!(Number.isInteger(mo.count) && mo.count >= 0 && mo.count <= mo.capacity)) midiBad.add(`count ${mo.count} of capacity ${mo.capacity}`);
        else for (let i = 0; i < mo.count; i++) { const e = mo.events[i];
          if (!(e.frame >= 0 && e.frame < n)) midiBad.add(`frame ${e.frame} outside a block of ${n}`);
          if (i && e.frame < mo.events[i - 1].frame) midiBad.add('events not sorted by frame');
          if (!EQP_MIDI_OUT_TYPES.has(e.type)) midiBad.add(`type ${e.type} not allowed on MIDI out`);
          if (!(e.channel >= 0 && e.channel <= 15)) midiBad.add(`channel ${e.channel}`);
        }
        midiSent += mo.count || 0; mo.dropped = 0;
      }
      for (const o of outs) for (let i = 0; i < n; i++) { const v = o[i]; if (!Number.isFinite(v)) finite = false; else if (Math.abs(v) > worst) worst = Math.abs(v); if (sink) sink.push(v); }
    }
    return { worst, finite };
  };
  const midiBad = new Set(); let midiSent = 0;
  try {
    const { u, outs } = make(); const r = drive(u, outs);
    ok('output finite (no NaN or infinity)', r.finite); ok('output below +24 dBFS', r.worst < 16, `peak ${r.worst.toFixed(3)}`);
    const L = u.latency(); ok('latency is a whole number of samples', Number.isInteger(L) && L >= 0, String(L));
    for (const [i, p] of pkg.manifest.params.entries()) for (const v of [p.min, p.max, p.default]) u.param(p.id, v); const r2 = drive(u, outs);
    ok('every param at min, max and default stays finite', r2.finite);
    // state round trip: two units in the same state, fed the same, must sound the same
    const A = make(), B = make(); for (const p of pkg.manifest.params) A.u.param(p.id, p.min + (p.max - p.min) * 0.37);
    for (let k = 0; k < 375; k++) { A.u.process(maxFrames); B.u.process(maxFrames); }   // let changes settle, both units the same age
    B.u.stateLoad(A.u.stateSave());
    const sa = [], sb = []; seed = 99; drive(A.u, A.outs, sa); seed = 99; drive(B.u, B.outs, sb);
    let same = sa.length === sb.length; for (let i = 0; same && i < sa.length; i++) if (Math.abs(sa[i] - sb[i]) > 1e-6) same = false;
    // identical, or (for units with free-running LFOs and clocks, whose phases are not state) the same level
    const rms = (x) => Math.sqrt(x.reduce((q, v) => q + v * v, 0) / Math.max(1, x.length)), dDb = Math.abs(20 * Math.log10((rms(sa) + 1e-12) / (rms(sb) + 1e-12)));
    ok('state saved and loaded sounds the same', same || dDb < 0.5, same ? 'identical' : `level within ${dDb.toFixed(2)} dB (running phases differ)`);
    if (u.midiOut()) {   // (v1) MIDI out: the events it sent were well formed; with no room (capacity 0) it writes nothing
      ok('MIDI out: sorted, inside the block, allowed types, within capacity', !midiBad.size, midiBad.size ? [...midiBad].slice(0, 3).join('; ') : `${midiSent} events`);
      const Z = make(), zo = Z.u.midiOut(); zo.capacity = 0; zo.count = 0; const probe = zo.events[0]; probe.type = -1; drive(Z.u, Z.outs);
      ok('MIDI out: capacity 0 writes nothing', zo.count === 0 && probe.type === -1, `count ${zo.count}`);
    }
  } catch (e) { ok('runs without throwing', false, e.message); }
  return { ok: checks.every((c) => c.ok), checks };
}
