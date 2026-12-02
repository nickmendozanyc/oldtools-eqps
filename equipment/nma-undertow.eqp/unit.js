// NMA Undertow UB-1 1.0.0: an EQP for OldTools (80s Edition). Made with EQP Maker 1.0.0.
// The blocks between @maker lines are written by the Maker; the engine below them is yours.
import { EqpUnitBase, EQP_EV, EQP_PANEL } from '../../js/eqp.js';

// @maker:begin manifest (written by the Manifest tab: change it there)
const NMA_UNDERTOW_MANIFEST = {
  eqp: 0, id: 'com.nmaudiowerks.nma-undertow', name: 'Undertow UB-1', vendor: 'NMA', version: '1.0.0', kind: 'instrument',
  form: { desk: [420, 230] },
  jacks: [
    { id: 'OUT', dir: 'out' },
  ],
  params: [
    { id: 'wave', name: 'Waveform', min: 0, max: 1, default: 0, curve: 'step', labels: ['SAW', 'SQUARE'] },
    { id: 'tune', name: 'Tune', min: -12, max: 12, default: 0, unit: 'st' },
    { id: 'cutoff', name: 'Cutoff', min: 40, max: 8000, default: 500, unit: 'Hz', curve: 'log' },
    { id: 'reso', name: 'Resonance', min: 0, max: 1, default: 0.55 },
    { id: 'envmod', name: 'Env Mod', min: 0, max: 1, default: 0.55 },
    { id: 'decay', name: 'Decay', min: 0.05, max: 2, default: 0.3, unit: 's', curve: 'log' },
    { id: 'glide', name: 'Glide', min: 0, max: 0.5, default: 0.06, unit: 's' },
    { id: 'drive', name: 'Drive', min: 0, max: 1, default: 0.25 },
    { id: 'volume', name: 'Volume', min: 0, max: 1, default: 0.8 },
    { id: 'bend', name: 'Pitch Bend', min: -1, max: 1, default: 0 },
  ],
  midi: { in: true },
  latency: 0, tail: 0.1,
};
// @maker:end manifest

// @maker:begin firmware (written from the Faceplate tab: keys, rotary switches, lamps and displays)
const NMA_UNDERTOW_PANEL = { controls: ['wave', 'tune', 'glide', 'cutoff', 'reso', 'envmod', 'decay', 'drive', 'volume', 'bend'], keys: {}, rotaries: {}, lamps: { gate: { on: 'firmware' }, power: { on: 'power' } }, displays: ['status'] };
// The front panel's logic. A key bound to a param steps it (a 0/1 param toggles); any other key calls onKey(id, down).
// A rotary switch moves its state and calls onTurn(id, position). Lamps: power is lit, a param lamp is lit while
// the param is at or above its threshold, a firmware lamp asks lamp(id) for 0..1. say(text) sets the status line.
class NmaUndertowFirmware extends EqpUnitBase {
  constructor(host, fs, maxFrames) {
    super(NMA_UNDERTOW_MANIFEST, fs, maxFrames); this.host = host || {}; this.on = false;
    const P = NMA_UNDERTOW_PANEL; this.panelStates = Object.keys(P.rotaries).map(() => 0); this.panelLeds = {}; this.panelDisplays = { status: '' };
    for (const id of Object.keys(P.lamps)) this.panelLeds[id] = 0; for (const id of P.displays) this.panelDisplays[id] = '';
    this.panelOut = { displays: this.panelDisplays, leds: this.panelLeds, meters: [], params: this.p, states: this.panelStates };
  }
  activate(on) { this.on = !!on; }
  state(id) { const i = Object.keys(NMA_UNDERTOW_PANEL.rotaries).indexOf(id); return i < 0 ? 0 : this.panelStates[i]; }
  setFromPanel(id, v) {   // the firmware moves a param (the host hears it through paramChanged)
    const i = this.ids.indexOf(id); if (i < 0) return; const q = this.m.params[i];
    v = Math.min(q.max, Math.max(q.min, q.curve === 'step' ? Math.round(v) : v)); this.p[i] = v; this.pv[id] = v; this.onParam(id, v);
    if (this.host.paramChanged) this.host.paramChanged(i, v);
  }
  panelInput(ev) {
    if (!ev) return; const P = NMA_UNDERTOW_PANEL, id = typeof ev.id === 'number' ? P.controls[ev.id] : ev.id;
    if (ev.type === EQP_PANEL.KEY_DOWN || ev.type === EQP_PANEL.KEY_UP) {
      const k = P.keys[id]; if (!k) return; const down = ev.type === EQP_PANEL.KEY_DOWN;
      if (k.param && down) { const q = this.m.params[this.ids.indexOf(k.param)]; if (q) { const v = this.pv[k.param] + 1; this.setFromPanel(k.param, v > q.max ? q.min : v); } }
      this.onKey(id, down);
    } else if (ev.type === EQP_PANEL.TURN) {
      const ix = Object.keys(P.rotaries).indexOf(id); if (ix < 0) return; const r = P.rotaries[id];
      this.panelStates[ix] = Math.max(0, Math.min(r.positions - 1, this.panelStates[ix] + (ev.value | 0 || 1))); this.onTurn(id, this.panelStates[ix]);
    } else if (ev.type === EQP_PANEL.COMMAND) this.onCommand(typeof ev.text === 'string' ? ev.text : JSON.stringify(ev.text));
  }
  onKey() {}
  onTurn() {}
  onCommand() {}
  lamp() { return 0; }
  say(text) { this.panelDisplays.status = text; }
  panelRead() {
    const P = NMA_UNDERTOW_PANEL;
    for (const [id, L] of Object.entries(P.lamps)) this.panelLeds[id] = L.param ? (this.pv[L.param] >= L.at ? 1 : 0) : L.on === 'power' ? 1 : +this.lamp(id) || 0;
    return this.panelOut;
  }
}
// @maker:end firmware

// The engine: one voice. A band-limited saw or square (polyBLEP) through a four-pole ladder low-pass with resonance
// and a soft clip in its feedback, a decaying envelope on the cutoff (ENV MOD, DECAY), a gate on the amp with a short
// release, glide between held (legato) notes, drive, and pitch bend of two semitones. Last-note priority: release a
// key and the voice falls back to the one still held. The firmware lights GATE while a key is down and shows the note.
const NMA_UNDERTOW_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function nmaUndertowBlep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }   // a polyBLEP corner
const nmaUndertowClip = (x) => (x > 3 ? 1 : x < -3 ? -1 : x * (27 + x * x) / (27 + 9 * x * x));
class NmaUndertow extends NmaUndertowFirmware {
  constructor(host, fs, maxFrames) {
    super(host, fs, maxFrames);
    this.held = new Int16Array(16); this.nHeld = 0;          // the keys down, oldest first (fixed size: no allocation)
    this.note = -1; this.vel = 0; this.gate = 0; this.lastNote = -1;
    this.ph = 0; this.lf = Math.log(110); this.lfT = this.lf;   // the pitch, in log Hz, and where it glides to
    this.amp = 0; this.env = 0; this.s1 = 0; this.s2 = 0; this.s3 = 0; this.s4 = 0; this.y4 = 0;
    this.att = 1 - Math.exp(-1 / (0.002 * fs)); this.rel = 1 - Math.exp(-1 / (0.03 * fs)); this.k = 1 - Math.exp(-1 / (0.015 * fs));
    for (const q of this.m.params) this.onParam(q.id, this.pv[q.id]);
    this.snap();
  }
  onParam(id, v) {
    switch (id) {
      case 'wave': this.square = v >= 0.5; break;
      case 'tune': this.tune = v; break;
      case 'cutoff': this.cutT = Math.log(v); break;
      case 'reso': this.resT = v; break;
      case 'envmod': this.envmod = v; break;
      case 'decay': this.dec = Math.exp(-1 / (v * this.fs)); break;
      case 'glide': this.glide = v; this.gk = v > 0.001 ? 1 - Math.exp(-1 / (v * this.fs)) : 1; break;
      case 'drive': this.driveT = v; break;
      case 'volume': this.volT = v; break;
      case 'bend': this.bend = v; break;
    }
  }
  snap() { this.cut = this.cutT; this.res = this.resT; this.drv = this.driveT; this.vol = this.volT; }
  setState(s) { super.setState(s); this.snap(); }
  play(n, legato) { this.lfT = Math.log(440) + (n - 69) * Math.LN2 / 12; if (!legato) { this.lf = this.lfT; this.env = 1; } this.note = n; this.lastNote = n; }
  onMidi(ev) {
    switch (ev.type) {
      case EQP_EV.NOTE_ON: {
        if (ev.value <= 0) { this.release(ev.note); break; }
        const legato = this.nHeld > 0; if (this.nHeld === this.held.length) { this.held.copyWithin(0, 1); this.nHeld--; }
        this.held[this.nHeld++] = ev.note; this.vel = ev.value; this.gate = 1; this.play(ev.note, legato); break;
      }
      case EQP_EV.NOTE_OFF: this.release(ev.note); break;
      case EQP_EV.BEND: this.bend = ev.value; break;
      case EQP_EV.PROGRAM: break;   // one sound, no patch memories
    }
  }
  release(n) {
    let j = 0; for (let i = 0; i < this.nHeld; i++) if (this.held[i] !== n) this.held[j++] = this.held[i]; this.nHeld = j;
    if (j) this.play(this.held[j - 1], true); else this.gate = 0;
  }
  render(b, from, to) {
    const o = b.out[0], fs = this.fs, k = this.k, sq = this.square, tuneB = (this.tune + 2 * this.bend) * Math.LN2 / 12;
    for (let i = from; i < to; i++) {
      this.cut += (this.cutT - this.cut) * k; this.res += (this.resT - this.res) * k; this.drv += (this.driveT - this.drv) * k; this.vol += (this.volT - this.vol) * k;
      if (Math.abs(this.cutT - this.cut) < 1e-7) this.cut = this.cutT; if (Math.abs(this.resT - this.res) < 1e-7) this.res = this.resT;
      if (Math.abs(this.driveT - this.drv) < 1e-7) this.drv = this.driveT; if (Math.abs(this.volT - this.vol) < 1e-7) this.vol = this.volT;
      this.lf += (this.lfT - this.lf) * this.gk;
      // envelopes: the cutoff's decays from each new (non-legato) note; the amp follows the gate
      this.env *= this.dec; this.amp += ((this.gate ? 0.6 + 0.4 * this.vel : 0) - this.amp) * (this.gate ? this.att : this.rel);
      if (!this.gate && this.amp < 1e-5) { this.amp = 0; this.s1 = this.s2 = this.s3 = this.s4 = this.y4 = 0; this.ph = 0; o[i] = 0; continue; }   // at rest: silent, the filter empty, the oscillator stopped at 0
      // the oscillator: a saw, or a square from two saws, with polyBLEP corners
      const f = Math.exp(this.lf + tuneB), dt = Math.min(0.45, f / fs);
      this.ph += dt; if (this.ph >= 1) this.ph -= 1;
      let x = 2 * this.ph - 1 - nmaUndertowBlep(this.ph, dt);
      if (sq) { const p2 = this.ph + 0.5 >= 1 ? this.ph - 0.5 : this.ph + 0.5; x = x - (2 * p2 - 1 - nmaUndertowBlep(p2, dt)); }
      // the ladder: four one-pole stages, resonance fed back from the last through a soft clip
      const fc = Math.min(fs * 0.45, Math.exp(this.cut) * Math.pow(2, this.envmod * this.env * 5)), g = 1 - Math.exp(-2 * Math.PI * fc / fs), r = this.res * 3.9;
      const u = nmaUndertowClip(x * 0.7 - r * this.y4);
      this.s1 += g * (u - this.s1); this.s2 += g * (this.s1 - this.s2); this.s3 += g * (this.s2 - this.s3); this.s4 += g * (this.s3 - this.s4); this.y4 = this.s4;
      const y = this.s4 * (1 + r * 0.5) * this.amp;
      o[i] = nmaUndertowClip(y * (1 + this.drv * 6)) / (1 + this.drv * 1.5) * this.vol;
    }
  }
  lamp(id) { return id === 'gate' ? this.gate : 0; }
  panelRead() {   // the control thread: the note last played, in the display
    const n = this.lastNote; this.panelDisplays.status = n < 0 ? 'UB-1' : `${NMA_UNDERTOW_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;
    return super.panelRead();
  }
}

export const EQP_UNDERTOW = { manifest: NMA_UNDERTOW_MANIFEST, create: (host, fs, maxFrames) => new NmaUndertow(host, fs, maxFrames) };
