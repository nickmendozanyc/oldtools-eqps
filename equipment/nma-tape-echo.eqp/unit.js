// NMA Tape Echo TE-1 1.0.0: an EQP for OldTools (80s Edition). Made with EQP Maker 1.0.0.
// The blocks between @maker lines are written by the Maker; the engine below them is yours.
import { EqpUnitBase, EQP_EV, EQP_PANEL } from '../../js/eqp.js';

// @maker:begin manifest (written by the Manifest tab: change it there)
const NMA_TAPE_ECHO_MANIFEST = {
  eqp: 0, id: 'com.nmaudiowerks.nma-tape-echo', name: 'Tape Echo TE-1', vendor: 'NMA', version: '1.0.0', kind: 'effect',
  form: { rack: 1 },
  jacks: [
    { id: 'IN', dir: 'in' },
    { id: 'L', dir: 'out' },
    { id: 'R', dir: 'out' },
  ],
  params: [
    { id: 'time', name: 'Time', min: 40, max: 800, default: 300, unit: 'ms', curve: 'log' },
    { id: 'repeats', name: 'Repeats', min: 0, max: 0.95, default: 0.4 },
    { id: 'tone', name: 'Tone', min: 500, max: 8000, default: 3000, unit: 'Hz', curve: 'log' },
    { id: 'wow', name: 'Wow', min: 0, max: 1, default: 0.2 },
    { id: 'mix', name: 'Mix', min: 0, max: 1, default: 0.35 },
    { id: 'bypass', name: 'Bypass', min: 0, max: 1, default: 0, curve: 'step', labels: ['IN', 'OUT'] },
  ],
  latency: 0, tail: 4,
};
// @maker:end manifest

// @maker:begin firmware (written from the Faceplate tab: keys, rotary switches, lamps and displays)
const NMA_TAPE_ECHO_PANEL = { controls: ['time', 'repeats', 'tone', 'wow', 'mix', 'bypass'], keys: { bypass: { param: 'bypass' } }, rotaries: {}, lamps: { bypass: { param: 'bypass', at: 1 }, power: { on: 'power' } }, displays: [] };
// The front panel's logic. A key bound to a param steps it (a 0/1 param toggles); any other key calls onKey(id, down).
// A rotary switch moves its state and calls onTurn(id, position). Lamps: power is lit, a param lamp is lit while
// the param is at or above its threshold, a firmware lamp asks lamp(id) for 0..1. say(text) sets the status line.
class NmaTapeEchoFirmware extends EqpUnitBase {
  constructor(host, fs, maxFrames) {
    super(NMA_TAPE_ECHO_MANIFEST, fs, maxFrames); this.host = host || {}; this.on = false;
    const P = NMA_TAPE_ECHO_PANEL; this.panelStates = Object.keys(P.rotaries).map(() => 0); this.panelLeds = {}; this.panelDisplays = { status: '' };
    for (const id of Object.keys(P.lamps)) this.panelLeds[id] = 0; for (const id of P.displays) this.panelDisplays[id] = '';
    this.panelOut = { displays: this.panelDisplays, leds: this.panelLeds, meters: [], params: this.p, states: this.panelStates };
  }
  activate(on) { this.on = !!on; }
  state(id) { const i = Object.keys(NMA_TAPE_ECHO_PANEL.rotaries).indexOf(id); return i < 0 ? 0 : this.panelStates[i]; }
  setFromPanel(id, v) {   // the firmware moves a param (the host hears it through paramChanged)
    const i = this.ids.indexOf(id); if (i < 0) return; const q = this.m.params[i];
    v = Math.min(q.max, Math.max(q.min, q.curve === 'step' ? Math.round(v) : v)); this.p[i] = v; this.pv[id] = v; this.onParam(id, v);
    if (this.host.paramChanged) this.host.paramChanged(i, v);
  }
  panelInput(ev) {
    if (!ev) return; const P = NMA_TAPE_ECHO_PANEL, id = typeof ev.id === 'number' ? P.controls[ev.id] : ev.id;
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
    const P = NMA_TAPE_ECHO_PANEL;
    for (const [id, L] of Object.entries(P.lamps)) this.panelLeds[id] = L.param ? (this.pv[L.param] >= L.at ? 1 : 0) : L.on === 'power' ? 1 : +this.lamp(id) || 0;
    return this.panelOut;
  }
}
// @maker:end firmware

// The engine: a tape loop with one record head and two playback heads. The wow turns the two heads in opposite
// directions, so L and R drift apart a little. Repeats pass through a low-pass (TONE), a low cut and a soft tape
// saturation on the way back to the record head. Turning TIME glides the tape speed, so the echo bends in pitch.
const NMA_TAPE_ECHO_LONGEST = 0.9;   // seconds of tape: 800 ms plus the wow's swing
class NmaTapeEcho extends NmaTapeEchoFirmware {
  constructor(host, fs, maxFrames) {
    super(host, fs, maxFrames);
    let n = 1; while (n < fs * NMA_TAPE_ECHO_LONGEST + 8) n <<= 1;
    this.tape = new Float32Array(n); this.mask = n - 1; this.w = 0;
    this.glide = 1 - Math.exp(-1 / (0.06 * fs));    // the tape speed settles in about 60 ms
    this.k = 1 - Math.exp(-1 / (0.02 * fs));        // the other knobs, 20 ms
    this.hpA = 1 - Math.exp(-2 * Math.PI * 70 / fs); this.hp = 0; this.lp = 0;
    this.ph1 = 0; this.ph2 = 0; this.inc1 = 2 * Math.PI * 0.55 / fs; this.inc2 = 2 * Math.PI * 0.13 / fs;
    this.depth = 0.0018 * fs;                        // the most the heads swing: 1.8 ms
    for (const q of this.m.params) this.onParam(q.id, this.pv[q.id]);
    this.snap();
  }
  onParam(id, v) {
    switch (id) {
      case 'time': this.dT = v * this.fs / 1000; break;
      case 'repeats': this.fbT = v; break;
      case 'tone': this.lpT = 1 - Math.exp(-2 * Math.PI * v / this.fs); break;
      case 'wow': this.wowT = v; break;
      case 'mix': this.mixT = v; break;
      case 'bypass': this.bypT = v >= 0.5 ? 1 : 0; break;
    }
  }
  snap() { this.d = this.dT; this.fb = this.fbT; this.lpA = this.lpT; this.wow = this.wowT; this.mix = this.mixT; this.byp = this.bypT; }
  setState(s) { super.setState(s); this.snap(); }   // a loaded state sounds at once, without gliding to it
  head(d) {   // the tape d samples behind the record head (cubic between samples)
    const t = this.tape, m = this.mask, pos = this.w - d, i = Math.floor(pos), f = pos - i;
    const a = t[(i - 1) & m], b = t[i & m], c = t[(i + 1) & m], e = t[(i + 2) & m];
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a)));
  }
  render(b, from, to) {
    const x = b.in[0], L = b.out[0], R = b.out[1], t = this.tape, m = this.mask, k = this.k, g = this.glide, top = this.mask - 4;
    for (let i = from; i < to; i++) {
      this.d += (this.dT - this.d) * g; if (Math.abs(this.dT - this.d) < 1e-4) this.d = this.dT;
      this.fb += (this.fbT - this.fb) * k; this.lpA += (this.lpT - this.lpA) * k; this.wow += (this.wowT - this.wow) * k;
      this.mix += (this.mixT - this.mix) * k; this.byp += (this.bypT - this.byp) * k;
      if (Math.abs(this.fbT - this.fb) < 1e-7) this.fb = this.fbT; if (Math.abs(this.lpT - this.lpA) < 1e-9) this.lpA = this.lpT;
      if (Math.abs(this.wowT - this.wow) < 1e-7) this.wow = this.wowT; if (Math.abs(this.mixT - this.mix) < 1e-7) this.mix = this.mixT;
      if (Math.abs(this.bypT - this.byp) < 1e-7) this.byp = this.bypT;
      this.ph1 += this.inc1; if (this.ph1 > 6.283185307179586) this.ph1 -= 6.283185307179586;
      this.ph2 += this.inc2; if (this.ph2 > 6.283185307179586) this.ph2 -= 6.283185307179586;
      const swing = this.wow * this.depth * (0.75 * Math.sin(this.ph1) + 0.25 * Math.sin(this.ph2));
      const yL = this.head(Math.min(top, Math.max(3, this.d + swing))), yR = this.head(Math.min(top, Math.max(3, this.d - swing)));
      this.lp += (0.5 * (yL + yR) - this.lp) * this.lpA; this.hp += (this.lp - this.hp) * this.hpA;
      let r = this.fb * (this.lp - this.hp) * 1.1; r = r > 3 ? 1 : r < -3 ? -1 : r * (27 + r * r) / (27 + 9 * r * r);   // tape saturation
      const s = x[i];
      t[this.w] = s + r; this.w = (this.w + 1) & m;
      const dry = 1 - this.mix, by = this.byp;
      L[i] = (s * dry + yL * this.mix) * (1 - by) + s * by;
      R[i] = (s * dry + yR * this.mix) * (1 - by) + s * by;
    }
  }
}

export const EQP_TAPE_ECHO = { manifest: NMA_TAPE_ECHO_MANIFEST, create: (host, fs, maxFrames) => new NmaTapeEcho(host, fs, maxFrames) };
