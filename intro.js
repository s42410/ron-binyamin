// Opening screen: robotic HUD that "scans" Ron, locks on, decodes his name, then idles until the coach presses Start.
(() => {
  const D = window.RON, POS = window.RONPOS || {};
  const $ = (id) => document.getElementById(id);
  const intro = $('intro'), cv = $('hud'), ctx = cv.getContext('2d'), ron = $('iron');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const P = {p1: 0, p2: 1.0, p3: 2.2, p4: 2.5, p5: 3.2, p6: 4.0};
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const games = D.games.map((g) => g.title).join(' · ');
  const frames = Object.values(POS).reduce((a, v) => a + v.length * 2, 0);
  const marks = D.moments.reduce((a, m) => a + m.system.length, 0);

  // ---------- callouts: [side, row, label, value, sub, target point on Ron (0..1 of his picture)] ----------
  const CO = [
    ['r', 't', 'עמדה', D.player.position || 'קשר אמצע', '', [0.63, 0.30]],
    ['l', 't', 'משחקים', games, D.games.length + ' משחקים מנותחים', [0.2, 0.36]],
    ['r', 'b', 'קבוצה', 'הפועל באר שבע', 'ילדים ג׳', [0.78, 0.62]],
    ['l', 'b', 'רגעים מנותחים', String(D.moments.length), `${marks} סימונים · וידאו מסומן`, [0.26, 0.7]],
  ];
  $('icos').innerHTML = CO.map(([sd, rw, k, v, s]) =>
    `<div class="co ${sd} ${rw}"><div class="k">${k}</div><div class="v" data-text="${v}"></div>${s ? `<div class="s">${s}</div>` : ''}</div>`).join('');
  const coEls = [...document.querySelectorAll('.co')];

  // ---------- "decode" text effect ----------
  const GLYPH = 'אבגדהוזחטיכלמנסעפצקרשת0123456789#/<>';
  function decode(el, text, redFrom = -1, step = 55) {
    const chars = [...text], t0 = performance.now();
    clearInterval(el._dc);
    const paint = (done) => {
      const el_t = performance.now() - t0;
      el.innerHTML = chars.map((c, i) => {
        if (c === ' ') return ' ';
        const show = done || el_t > 180 + i * step;
        const cls = (redFrom >= 0 && i >= redFrom ? 'red ' : '') + (show ? '' : 'scr');
        return `<i class="${cls}">${show ? c : GLYPH[(Math.random() * GLYPH.length) | 0]}</i>`;
      }).join('');
      return el_t > 180 + chars.length * step;
    };
    if (reduce) { paint(true); return; }
    el._dc = setInterval(() => { if (paint(false)) { clearInterval(el._dc); paint(true); } }, 40);
    el._finish = () => { clearInterval(el._dc); paint(true); };
  }

  // ---------- boot log + telemetry ----------
  const log = [];
  const pushLog = (t) => { log.push(t); while (log.length > 6) log.shift(); $('ilog').innerHTML = log.map((x) => `<div>${x}</div>`).join(''); };
  const BOOT = [
    [0.15, '> מפעיל מערכת ניתוח…'],
    [0.5, `> טוען וידאו · ${D.games.length} משחקים · ${D.moments.length} רגעים`],
    [0.9, `> טוען מעקב · ${frames.toLocaleString('en')} פריימים`],
    [1.4, '> סורק שחקן…'],
    [2.25, `> זוהה: ${D.player.name} #${D.player.number} ✓`],
    [3.0, '> מוכן לניתוח'],
  ];
  let bootIdx = 0, idleIdx = 0, nextIdle = 4.6;

  // ---------- timeline ----------
  let t0 = performance.now(), fired = {}, running = false, last = 0, seen = false, resetting = false;
  const HOLD = 9; // seconds the finished screen stays before the sequence plays again
  const PRE = reduce ? 0 : 2.3; // coach-logo "presents" sting before the scan starts (timeline runs from -PRE)
  const pres = $('ipres'), pimg = $('ipimg'), bgv = $('ibgv');
  function fly() { // the big centred coach logo flies into its corner slot
    const a = pimg.getBoundingClientRect(), b = document.querySelector('.i-coach img').getBoundingClientRect();
    if (!b.width || b.bottom > innerHeight || b.top < 0) { pres.classList.add('fade'); return; }
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    pres.classList.add('fly'); pimg.style.transform = `translate(${dx}px,${dy}px) scale(${b.width / a.width})`;
  }
  function resetPres() {
    pres.classList.remove('fly', 'fade'); pimg.style.transition = 'none'; pimg.style.transform = '';
    void pimg.offsetWidth; pimg.style.transition = '';
  }
  function replay() {
    resetting = true; intro.classList.add('rs');
    setTimeout(() => {
      Object.keys(P).forEach((k) => intro.classList.remove(k)); intro.classList.remove('pre'); resetPres();
      fired = {}; bootIdx = 0; nextIdle = 4.6; log.length = 0; $('ilog').innerHTML = '';
      coEls.forEach((el) => { el.classList.remove('show'); const v = el.querySelector('.v'); clearInterval(v._dc); v.innerHTML = ''; });
      clearInterval($('iname')._dc); $('iname').innerHTML = '';
      t0 = performance.now(); intro.classList.remove('rs'); resetting = false;
    }, 450);
  }
  const T = () => (performance.now() - t0) / 1000 - PRE;
  function fire(t) {
    if (!fired.pre && PRE) { fired.pre = 1; requestAnimationFrame(() => intro.classList.add('pre')); }
    if (!fired.fly && PRE && t >= -0.62) { fired.fly = 1; fly(); }
    for (const [k, at] of Object.entries(P)) if (t >= at && !fired[k]) { fired[k] = 1; intro.classList.add(k); onPhase(k); }
    if (fired.p6 && !seen) { seen = true; intro.classList.add('seen'); }
    if (!reduce && seen && !resetting && t > P.p6 + HOLD) replay();
    while (bootIdx < BOOT.length && t >= BOOT[bootIdx][0]) pushLog(BOOT[bootIdx++][1]);
    if (t >= nextIdle) {
      const m = D.moments[idleIdx++ % D.moments.length];
      pushLog(`> ${m.clock0 == null ? D.games.find((g) => g.id === m.game).title : fmt(m.clock0)} · ${m.title} ✓`);
      nextIdle = t + 1.7;
    }
  }
  function onPhase(k) {
    if (k === 'p4') decode($('iname'), `${D.player.first} ${D.player.last}`, D.player.first.length + 1, 70);
    if (k === 'p5') coEls.forEach((el, i) => setTimeout(() => { el.classList.add('show'); const v = el.querySelector('.v'); decode(v, v.dataset.text, -1, 35); }, reduce ? 0 : i * 150));
  }
  function skipToEnd() {
    if (fired.p6) return;
    t0 = performance.now() - 4500 - PRE * 1000; fired.pre = fired.fly = 1; fire(4.5);
    document.querySelectorAll('[data-text], #iname').forEach((e) => e._finish && e._finish());
    coEls.forEach((el) => el.classList.add('show'));
  }

  // ---------- HUD canvas ----------
  const parts = Array.from({length: 46}, () => ({x: Math.random(), y: Math.random(), v: 0.008 + Math.random() * 0.022, s: 0.8 + Math.random() * 1.6, a: 0.12 + Math.random() * 0.3}));
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const RED = (a) => `rgba(235,40,52,${a})`;
  const WHITE = (a) => `rgba(255,255,255,${a})`;
  const desktop = () => getComputedStyle(coEls[0]).position === 'absolute';

  function draw(t, dt) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ir = intro.getBoundingClientRect(), rr = ron.getBoundingClientRect();
    const r = {x: rr.left - ir.left, y: rr.top - ir.top, w: rr.width, h: rr.height};
    const C = {x: r.x + r.w / 2, y: r.y + r.h * 0.45}, R = r.h * 0.45;

    // background: glow, drifting grid, scan band
    ctx.clearRect(0, 0, W, H);
    let g = ctx.createRadialGradient(C.x, C.y, 0, C.x, C.y, Math.max(W, H) * 0.62);
    g.addColorStop(0, 'rgba(120,8,18,.55)'); g.addColorStop(0.5, 'rgba(60,4,9,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const gs = 46, off = (t * 7) % gs;
    ctx.strokeStyle = WHITE(0.04); ctx.lineWidth = 1; ctx.beginPath();
    for (let x = (W / 2) % gs; x < W; x += gs) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = -gs + off; y < H; y += gs) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
    const by = ((t * 110) % (H + 260)) - 130;
    g = ctx.createLinearGradient(0, by - 90, 0, by + 90); g.addColorStop(0, 'rgba(255,40,50,0)'); g.addColorStop(0.5, 'rgba(255,40,50,.05)'); g.addColorStop(1, 'rgba(255,40,50,0)');
    ctx.fillStyle = g; ctx.fillRect(0, by - 90, W, 180);

    // particles
    for (const p of parts) {
      p.y -= p.v * dt; if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
      ctx.fillStyle = RED(p.a); ctx.fillRect(p.x * W, p.y * H, p.s, p.s);
    }

    const a = ease((t - 0.15) / 1.1);
    const L = ease((t - 1.9) / 0.5); // lock progress
    // rings
    ctx.save(); ctx.translate(C.x, C.y);
    ctx.lineWidth = 2; ctx.strokeStyle = RED(0.6);
    for (let k = 0; k < 4; k++) { const s0 = t * 0.35 + (k * Math.PI) / 2; ctx.beginPath(); ctx.arc(0, 0, R * 1.06, s0, s0 + (Math.PI / 2) * 0.62 * a); ctx.stroke(); }
    ctx.strokeStyle = WHITE(0.35); ctx.lineWidth = 1.2; ctx.beginPath();
    for (let d = 0; d < 360; d += 5) {
      if (d / 360 > a) break;
      const an = (d * Math.PI) / 180 - t * 0.1, l = d % 30 === 0 ? 14 : 6;
      ctx.moveTo(Math.cos(an) * R * 1.16, Math.sin(an) * R * 1.16); ctx.lineTo(Math.cos(an) * (R * 1.16 + l), Math.sin(an) * (R * 1.16 + l));
    }
    ctx.stroke();
    ctx.setLineDash([2, 9]); ctx.lineDashOffset = -t * 24; ctx.strokeStyle = WHITE(0.16 * a); ctx.beginPath(); ctx.arc(0, 0, R * 0.94, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    if (ctx.createConicGradient) {
      const cg = ctx.createConicGradient(t * 1.1, 0, 0);
      cg.addColorStop(0, RED(0.2 * a)); cg.addColorStop(0.1, RED(0)); cg.addColorStop(1, RED(0));
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, R * 1.16, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = '600 11px ui-monospace,Menlo,monospace'; ctx.fillStyle = WHITE(0.55 * a);
    [['ID 10', -2.5], ['MID', -0.62], ['HBS', 0.9], ['SCAN', 2.25]].forEach(([s, an0]) => {
      const an = an0 + t * 0.05; ctx.fillText(s, Math.cos(an) * R * 1.27 - 12, Math.sin(an) * R * 1.27 + 4);
    });
    ctx.restore();

    // crosshair: searches, then settles on Ron
    const wx = C.x + Math.sin(t * 1.7) * W * 0.16 * (1 - L), wy = C.y + Math.cos(t * 1.3) * H * 0.1 * (1 - L);
    ctx.strokeStyle = WHITE(0.07); ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(0, wy + 0.5); ctx.lineTo(W, wy + 0.5); ctx.moveTo(wx + 0.5, 0); ctx.lineTo(wx + 0.5, H); ctx.stroke();
    ctx.strokeStyle = RED(0.9 * a); ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(wx - 9, wy); ctx.lineTo(wx + 9, wy); ctx.moveTo(wx, wy - 9); ctx.lineTo(wx, wy + 9); ctx.stroke();

    // lock brackets
    if (t > 0.6) {
      const sw = r.w * 1.5, sh = r.h * 1.1, tw = r.w * 1.08, th = r.h * 1.06;
      const bw = sw + (tw - sw) * L, bh = sh + (th - sh) * L;
      const cx = wx + (C.x - wx) * L, cy = (wy + (C.y - wy) * L) + (r.y + r.h / 2 - C.y) * L;
      const x0 = cx - bw / 2, y0 = cy - bh / 2, k = Math.min(34, bw * 0.12) * (L > 0.99 ? 1 + 0.08 * Math.sin(t * 3) : 1);
      ctx.strokeStyle = L > 0.99 ? RED(0.95) : WHITE(0.6); ctx.lineWidth = 3; ctx.beginPath();
      [[x0, y0, 1, 1], [x0 + bw, y0, -1, 1], [x0, y0 + bh, 1, -1], [x0 + bw, y0 + bh, -1, -1]].forEach(([x, y, sx, sy]) => {
        ctx.moveTo(x, y + sy * k); ctx.lineTo(x, y); ctx.lineTo(x + sx * k, y);
      });
      ctx.stroke();
      if (L > 0.99) {
        ctx.font = '700 12px ui-monospace,Menlo,monospace'; ctx.fillStyle = RED(0.95);
        ctx.fillText('LOCK  #10  ✓', x0 + 4, y0 - 10);
      }
      const fl = (t - P.p3) / 0.45; // lock flash
      if (fl > 0 && fl < 1) { ctx.strokeStyle = WHITE(0.7 * (1 - fl)); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(C.x, C.y, R * (0.3 + fl), 0, Math.PI * 2); ctx.stroke(); }
    }

    // floor ring under his feet
    const fa = ease((t - P.p3) / 0.6);
    if (fa > 0) {
      const fx = C.x, fy = r.y + r.h * 0.985, rx = r.w * 0.42;
      ctx.lineWidth = 3; ctx.strokeStyle = RED(0.85 * fa); ctx.shadowColor = RED(0.9); ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.ellipse(fx, fy, rx, rx * 0.16, 0, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
      const pu = (t * 0.6) % 1;
      ctx.lineWidth = 2; ctx.strokeStyle = RED(0.5 * (1 - pu) * fa);
      ctx.beginPath(); ctx.ellipse(fx, fy, rx * (1 + pu * 0.5), rx * 0.16 * (1 + pu * 0.5), 0, 0, Math.PI * 2); ctx.stroke();
    }

    // leader lines from the callouts to Ron
    if (fired.p5 && desktop()) {
      coEls.forEach((el, i) => {
        const p = ease((t - P.p5 - (reduce ? 0 : i * 0.15) - 0.1) / 0.55); if (p <= 0) return;
        const b = el.getBoundingClientRect(), right = el.classList.contains('r');
        const ax = (right ? b.left - 14 : b.right + 14) - ir.left, ay = b.top - ir.top + Math.min(b.height / 2, 26);
        const [nx, ny] = CO[i][5], tx = r.x + nx * r.w, ty = r.y + ny * r.h;
        const ex = ax + (tx - ax) * 0.45, pts = [[ax, ay], [ex, ay], [tx, ty]];
        const seg = [Math.hypot(ex - ax, 0), Math.hypot(tx - ex, ty - ay)], tot = seg[0] + seg[1];
        let left = tot * p;
        ctx.strokeStyle = RED(0.8); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ax, ay);
        for (let s = 0; s < 2 && left > 0; s++) {
          const f = Math.min(1, left / seg[s]), [x1, y1] = pts[s], [x2, y2] = pts[s + 1];
          ctx.lineTo(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f); left -= seg[s];
        }
        ctx.stroke();
        ctx.fillStyle = RED(0.9); ctx.beginPath(); ctx.arc(ax, ay, 3, 0, Math.PI * 2); ctx.fill();
        if (p >= 1) {
          ctx.fillStyle = WHITE(0.95); ctx.beginPath(); ctx.arc(tx, ty, 4, 0, Math.PI * 2); ctx.fill();
          const q = (t * 0.8 + i * 0.25) % 1; ctx.strokeStyle = RED(0.8 * (1 - q)); ctx.beginPath(); ctx.arc(tx, ty, 4 + q * 14, 0, Math.PI * 2); ctx.stroke();
        }
      });
    }
  }

  function tele(t) {
    const e = $('itele'); if (!e) return;
    e.innerHTML = `<div>PLAYER <b>#${D.player.number}</b> · ${fired.p3 ? '<b>LOCKED</b>' : 'SEARCHING'}</div>` +
      `<div>TRACK <b>${frames.toLocaleString('en')}</b> FR · CLIPS <b>${D.moments.length}</b> · MARKS <b>${marks}</b></div>` +
      `<div>VIDEO <b>1920×1080</b> · 30 FPS</div><div>T+ <b>${Math.max(0, t).toFixed(1).padStart(5, '0')}</b>s</div>`;
  }

  // ---------- parallax: layers drift with the mouse (and slowly on their own when it's still) ----------
  let mx = 0, my = 0, tx = 0, ty = 0, lastMove = -1e9;
  intro.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; lastMove = performance.now(); });
  function loop(now) {
    if (!running) return;
    const t = T(), dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (!reduce) {
      if (now - lastMove > 2500) { tx = Math.sin(now / 3100) * 0.45; ty = Math.cos(now / 4300) * 0.3; }
      const k = 1 - Math.pow(0.02, dt); mx += (tx - mx) * k; my += (ty - my) * k;
      intro.style.setProperty('--mx', mx.toFixed(3)); intro.style.setProperty('--my', my.toFixed(3));
    }
    fire(t); draw(reduce ? 6 : t, reduce ? 0 : dt);
    if (((now / 100) | 0) !== loop._k) { loop._k = (now / 100) | 0; tele(t); }
    requestAnimationFrame(loop);
  }

  const Intro = {
    onStart: null,
    open: () => !intro.hidden && !intro.classList.contains('out'),
    ready: () => !!fired.p6,
    show(fast) {
      intro.hidden = false;
      requestAnimationFrame(() => intro.classList.remove('out'));
      if (fast) skipToEnd();
      if (!running) { running = true; last = 0; requestAnimationFrame(loop); }
      bgv && bgv.play().catch(() => {});
    },
    start() {
      if (!Intro.open()) return;
      if (!fired.p6 && !seen) { skipToEnd(); return; }
      intro.classList.add('out');
      setTimeout(() => { intro.hidden = true; running = false; bgv && bgv.pause(); }, 560);
      Intro.onStart && Intro.onStart();
    },
  };
  $('start').onclick = (e) => { e.stopPropagation(); Intro.start(); };
  intro.addEventListener('pointerdown', (e) => { if (!e.target.closest('#start')) skipToEnd(); });
  if (reduce) skipToEnd();
  window.Intro = Intro;
  Intro.show(false);
})();
