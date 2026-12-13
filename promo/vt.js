// Virtual time for frame-exact rendering (injected into every frame before any page script).
// One clock lives on the top window; every same-origin iframe uses it. render.py calls __VT.advance(ms)
// once per frame: due timers run in order, then each frame's requestAnimationFrame callbacks, once.
(() => {
  const EPOCH = Number(window.__VT_EPOCH__ || Date.parse('2026-12-14T10:08:41'));
  let top = window;
  try { if (window.top.__VT) top = window.top; } catch (e) {}
  if (top === window && !window.__VT) {
    const VT = window.__VT = { now: 0, epoch: EPOCH, seq: 1, timers: new Map(), rafs: new Map() };
    VT.advance = ms => {
      const end = VT.now + ms;
      for (let guard = 0; guard < 100000; guard++) {
        let next = null;
        for (const [id, t] of VT.timers) if (t.at <= end && (!next || t.at < next[1].at || (t.at === next[1].at && id < next[0]))) next = [id, t];
        if (!next) break;
        const [id, t] = next;
        VT.now = Math.max(VT.now, t.at);
        if (t.every) t.at += Math.max(1, t.every); else VT.timers.delete(id);
        try { t.fn(...t.args); } catch (e) { console.error(e); }
      }
      VT.now = end;
      const cbs = [...VT.rafs.values()]; VT.rafs.clear();
      for (const cb of cbs) { try { cb(VT.now); } catch (e) { console.error(e); } }
      return VT.now;
    };
  }
  const VT = top.__VT;
  const RealDate = Date;
  class VDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(VT.epoch + VT.now); }
    static now() { return VT.epoch + VT.now; }
  }
  window.Date = VDate;
  try { Object.defineProperty(performance, 'now', { value: () => VT.now, configurable: true }); } catch (e) {}
  const add = (fn, ms, args, every) => {
    if (typeof fn !== 'function') return 0;
    const id = VT.seq++; VT.timers.set(id, { fn, at: VT.now + Math.max(0, +ms || 0), args, every: every ? Math.max(1, +ms || 0) : 0 });
    return id;
  };
  window.setTimeout = (fn, ms, ...args) => add(fn, ms, args, false);
  window.setInterval = (fn, ms, ...args) => add(fn, ms, args, true);
  window.clearTimeout = window.clearInterval = id => { VT.timers.delete(id); };
  window.requestAnimationFrame = cb => { const id = VT.seq++; VT.rafs.set(id, cb); return id; };
  window.cancelAnimationFrame = id => { VT.rafs.delete(id); };
  Object.defineProperty(document, 'hidden', { get: () => false, configurable: true });
})();
