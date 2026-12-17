// Theme viewer: a live wallpaper with arrows, theme tabs, autoplay and a cross-fade between themes.
// Used full-page by /demo/ and in the landing page's lightbox.   TWViewer.mount(el, { theme, autoplay, onClose })
(() => {
  'use strict';
  const THEMES = [
    { k: 'gemm', name: 'GEMM', line: 'a kernel you can watch', d: 'A tiled matrix multiply, tile by tile, next to a clock whose dial is the next 12 hours of weather.' },
    { k: 'attn', name: 'ATTENTION', line: 'your day as tokens', d: '24 hour-tokens, four heads, a causal attention map, and arcs from now to what comes next.' },
    { k: 'die', name: 'DIE', line: 'your desk as a chip', d: 'Agenda in L2$, tasks in the register file; every second the clock edge runs down an H-tree.' },
    { k: 'descent', name: 'DESCENT', line: 'your day as a training run', d: 'The next 20 hours as a loss landscape. You are the ball; meetings are hills.' },
  ];
  const CSS = `
.twv{position:relative;width:100%;height:100%;background:#050706;overflow:hidden;font-family:JBM,ui-monospace,monospace;color:#e6eae4;user-select:none}
.twv iframe{position:absolute;inset:0;width:100%;height:100%;border:0;opacity:0;transition:opacity .7s ease}
.twv iframe.on{opacity:1}
.twv .hit{position:absolute;inset:0}
.twv .ui{position:absolute;inset:0;pointer-events:none;transition:opacity .5s}
.twv.idle .ui{opacity:0}.twv.idle{cursor:none}
.twv .ui>*{pointer-events:auto}
.twv .arr{position:absolute;top:50%;transform:translateY(-50%);width:54px;height:54px;border:1px solid #2c3a2d;background:rgba(8,11,9,.72);color:#e6eae4;font:400 22px/1 JBM,ui-monospace,monospace;cursor:pointer;border-radius:3px;backdrop-filter:blur(6px)}
.twv .arr:hover{border-color:#76b900;color:#9be000}
.twv .prev{left:22px}.twv .next{right:22px}
.twv .bar{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:12px;max-width:calc(100% - 40px)}
.twv .info{text-align:center;background:rgba(8,11,9,.78);border:1px solid #1f2a20;padding:12px 18px;border-radius:3px;backdrop-filter:blur(6px);max-width:640px}
.twv .info b{color:#9be000;font-weight:500;letter-spacing:.06em}.twv .info span{color:#e6eae4}.twv .info p{margin:6px 0 0;color:#9aa09a;font-size:13px;line-height:1.45}
.twv .tabs{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.twv .tabs button,.twv .tool{font:500 12px/1.2 JBM,ui-monospace,monospace;letter-spacing:.06em;background:rgba(8,11,9,.78);color:#cfd4cd;border:1px solid #2c3a2d;padding:8px 13px;cursor:pointer;border-radius:2px;position:relative;overflow:hidden}
.twv .tabs button.on{border-color:#76b900;color:#9be000}
.twv .tabs button i{position:absolute;left:0;bottom:0;height:2px;background:#76b900;width:0}
.twv .tools{position:absolute;top:18px;right:18px;display:flex;gap:6px}
.twv .tool:hover,.twv .tabs button:hover{border-color:#76b900}
.twv a.tool{text-decoration:none;display:inline-block}
@media (max-width:640px){.twv .arr{width:40px;height:40px}.twv .info p{display:none}}`;
  function mount(root, opt = {}) {
    if (!document.getElementById('twv-css')) { const s = document.createElement('style'); s.id = 'twv-css'; s.textContent = CSS; document.head.append(s); }
    let i = Math.max(0, THEMES.findIndex(t => t.k === opt.theme)), auto = opt.autoplay !== false, t0 = performance.now(), idleT = null, live = true;
    const PER = 12000;
    root.innerHTML = `<div class="twv"><div class="ui">
      <button class="arr prev" aria-label="previous theme">←</button><button class="arr next" aria-label="next theme">→</button>
      <div class="tools"><button class="tool play"></button><a class="tool mk" href="/setup/">make yours →</a><button class="tool fs">⛶ full screen</button>${opt.onClose ? '<button class="tool x" aria-label="close">✕</button>' : ''}</div>
      <div class="bar"><div class="info"></div><div class="tabs">${THEMES.map((t, j) => `<button data-j="${j}">${t.name}<i></i></button>`).join('')}</div></div>
    </div></div>`;
    const box = root.querySelector('.twv'), ui = box.querySelector('.ui'), q = s => box.querySelector(s);
    const hit = document.createElement('div'); hit.className = 'hit'; box.insertBefore(hit, ui);   // iframes swallow mouse moves: catch them here
    // one live wallpaper at a time: each switch makes a fresh iframe (no history entries, a clean load event),
    // fades it in over the old one, then removes the old one so only one is ever running
    let cur = null, seq = 0;
    const src = k => `/wall/#demo=1&city=bengaluru&theme=${k}`;
    function show(j, instant) {
      i = (j + THEMES.length) % THEMES.length; t0 = performance.now();
      const t = THEMES[i], my = ++seq, f = document.createElement('iframe');
      f.title = 'Tilewall live wallpaper · ' + t.name; f.src = src(t.k);
      const swap = () => {
        if (my !== seq) { f.remove(); return; }           // clicked past it while it loaded
        f.classList.add('on');
        const old = cur; cur = f;
        if (old) setTimeout(() => old.remove(), 800);         // the new one fades in on top, then the old one goes
      };
      // fade in once the wall has drawn its first frame (not just when the page loaded), at most 4 s
      f.onload = () => { const t1 = performance.now(); (function wait() {
        let ok = false; try { ok = f.contentWindow.TW_READY; } catch (e) { ok = true; }
        if (ok || performance.now() - t1 > 4000) swap(); else setTimeout(wait, 50);
      })(); };
      box.querySelectorAll('iframe:not(.on)').forEach(x => x.remove());   // drop loads that never got shown
      box.insertBefore(f, hit);
      q('.info').innerHTML = `<b>${t.name}</b> · <span>${t.line}</span><p>${t.d}</p>`;
      box.querySelectorAll('.tabs button').forEach((b, k) => b.classList.toggle('on', k === i));
      q('.mk').href = `/setup/?theme=${t.k}`;
      if (opt.onChange) opt.onChange(t.k);
    }
    const setPlay = v => { auto = v; t0 = performance.now(); q('.play').textContent = auto ? '❚❚ pause' : '▶ autoplay'; };
    q('.prev').onclick = () => { setPlay(false); show(i - 1); };
    q('.next').onclick = () => { setPlay(false); show(i + 1); };
    box.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { setPlay(false); show(+b.dataset.j); });
    q('.play').onclick = () => setPlay(!auto);
    q('.fs').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen && box.requestFullscreen(); };
    if (opt.onClose) q('.x').onclick = opt.onClose;
    const wake = () => { box.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => box.classList.add('idle'), 2600); };
    box.addEventListener('mousemove', wake); box.addEventListener('touchstart', wake, { passive: true });
    const key = e => {
      if (!live) return;
      if (e.key === 'ArrowRight') { setPlay(false); show(i + 1); }
      else if (e.key === 'ArrowLeft') { setPlay(false); show(i - 1); }
      else if (e.key >= '1' && e.key <= '4') { setPlay(false); show(+e.key - 1); }
      else if (e.key === 'f' || e.key === 'F') q('.fs').click();
      else if (e.key === ' ') { e.preventDefault(); setPlay(!auto); }
      else if (e.key === 'Escape' && opt.onClose && !document.fullscreenElement) opt.onClose();
      else return;
      wake();
    };
    document.addEventListener('keydown', key);
    (function tick() {                                   // autoplay + progress on the active tab
      if (!live) return;
      const u = Math.min(1, (performance.now() - t0) / PER);
      box.querySelectorAll('.tabs button i').forEach((b, k) => b.style.width = (k === i && auto ? u * 100 : 0) + '%');
      if (auto && u >= 1) show(i + 1);
      requestAnimationFrame(tick);
    })();
    setPlay(auto); show(i, true); wake();
    return { show: j => show(typeof j === 'string' ? THEMES.findIndex(t => t.k === j) : j), destroy() { live = false; seq++; document.removeEventListener('keydown', key); root.innerHTML = ''; } };
  }
  window.TWViewer = { mount, THEMES };
})();
