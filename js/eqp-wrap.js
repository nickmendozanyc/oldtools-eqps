// eqpWrap: an existing engine (an object with set(), process() and meters()) becomes an EQP unit from a short spec.
//   manifest          the unit's manifest
//   make(fs, host)    -> the engine
//   render(e, b, a, z, cut, ctx)   process frames a..z of block b; cut(buf) = the a..z view of a buffer
//   params[id](e, v)  how a param reaches the engine (default: e.set({ [id]: v }))
//   midi(e, ev, ctx)  note / bend / program events
//   command(e, d, ctx) the v0 firmware path: the page's own commands; return nothing, post replies with ctx.post()
//   save(e) / load(e, o)  the engine's state beyond its params (patterns, samples, patches)
//   meters(e)         what the panel shows (returned as panelRead().unit)
//   firmware: key(e, id, ctx) / keyUp / turn(e, id, detents, ctx)  the front panel's keys and rotary switches
//             panel(e, ctx) -> { leds: {id: 0..1}, displays: {id: text}, ...more for the host }
//             afterParam(e, id, v, ctx)  a param moved from outside (a knob), after it reached the engine
//   ctx.setParam(id, v) moves a param from the firmware (a recalled patch); ctx.say(text) sets the status line;
//   ctx.changed() marks the state to be saved (the host is told with a { eqpDirty } message)
// A command's { set: {...} } goes to e.set() first, and moves any params it names.
// SPDX-License-Identifier: MIT
import { EQP_PANEL, EqpUnitBase } from './eqp.js';

export function eqpWrap(spec) {
  class Wrapped extends EqpUnitBase {
    constructor(host, fs, maxFrames) {
      super(spec.manifest, fs, maxFrames); this.outbox = [];
      this.ctx = { fs, maxFrames, host, post: (m) => this.outbox.push(m), msg: '', dirty: false,
        say: (t) => { this.ctx.msg = t; }, changed: () => { this.ctx.dirty = true; },
        setParam: (id, v) => { const i = this.ids.indexOf(id); if (i < 0) return; this.p[i] = v; this.pv[id] = v; this.apply(id, v); this.ctx.dirty = true; if (host && host.paramChanged) host.paramChanged(i, v); } };
      this.ctx.pv = this.pv; this.ctx.active = false; this.e = spec.make(fs, host || {}, this.ctx);
      if (spec.init) { this.loading = true; spec.init(this.e, this.ctx); this.loading = false; this.ctx.dirty = false; }
    }
    activate(on) { this.ctx.active = !!on; }
    apply(id, v) { const f = spec.params && spec.params[id]; if (f) f(this.e, v, this.ctx); else if (spec.param) spec.param(this.e, id, v, this.ctx); else if (this.e.set) this.e.set({ [id]: v }); }   // (an engine without set() takes its params through spec.params only)
    onParam(id, v) { this.apply(id, v); if (this.loading) return; if (spec.afterParam) spec.afterParam(this.e, id, v, this.ctx); if (spec.key) this.ctx.dirty = true; }
    onMidi(ev) { if (spec.midi) spec.midi(this.e, ev, this.ctx); }
    render(b, a, z) { const whole = a === 0 && z === b.frames; spec.render(this.e, b, a, z, whole ? (x) => x : (x) => x.subarray(a, z), this.ctx); }
    panelInput(ev) {
      if (!ev) return;
      if (ev.type === EQP_PANEL.KEY_DOWN) { if (spec.key) spec.key(this.e, ev.id, this.ctx); return; }
      if (ev.type === EQP_PANEL.KEY_UP) { if (spec.keyUp) spec.keyUp(this.e, ev.id, this.ctx); return; }
      if (ev.type === EQP_PANEL.TURN) { if (spec.turn) spec.turn(this.e, ev.id, ev.value | 0 || 1, this.ctx); return; }
      if (ev.type !== EQP_PANEL.COMMAND) return;
      const d = typeof ev.text === 'string' ? JSON.parse(ev.text) : ev.text; if (!d) return;
      if (d.set && typeof d.set === 'object' && !spec.ownSet && this.e.set) { this.e.set(d.set); for (const [k, v] of Object.entries(d.set)) { const i = this.ids.indexOf(k); if (i >= 0 && typeof v === 'number') { this.p[i] = v; this.pv[k] = v; } } }
      if (spec.command) spec.command(this.e, d, this.ctx);
    }
    getState() { return { params: this.pv, unit: spec.save ? spec.save(this.e) : null }; }
    setState(s) { this.loading = true; super.setState(s); if (s && s.unit != null && spec.load) spec.load(this.e, s.unit, this.ctx); this.loading = false; }
    panelRead(now = 0) {
      const P = spec.panel ? spec.panel(this.e, this.ctx, now) : {};
      return { displays: { status: this.ctx.msg, ...(P.displays || {}) }, leds: P.leds || [], meters: [], params: this.p, unit: { ...(spec.meters ? spec.meters(this.e) : {}), ...(P.unit || {}), pv: this.pv } };
    }
    takeMessages() { if (this.ctx.dirty) { this.ctx.dirty = false; this.outbox.push({ eqpDirty: true }); } return this.outbox.length ? this.outbox.splice(0) : EQP_NONE; }
  }
  return { manifest: spec.manifest, create: (host, fs, maxFrames) => new Wrapped(host, fs, maxFrames) };
}
const EQP_NONE = [];
// manifest helpers: a continuous param, a switch, and a stepped choice
export const eqpP = (id, min, max, def, unit, name) => ({ id, name: name || id, min, max, default: def, ...(unit ? { unit } : {}) });
export const eqpStep = (id, labels, def = 0, name) => ({ id, name: name || id, min: 0, max: labels.length - 1, default: def, curve: 'step', labels });
