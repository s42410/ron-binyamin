(() => {
  const D = window.RON, POS = window.RONPOS || {}, $ = (id) => document.getElementById(id);
  const vid = $('vid'), cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage'), inner = $('inner');
  const KEY = 'ron_analysis_v1';
  let store = {}; try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) {}
  if (store.ver !== 35) { store.ver = 35; store.ring = store.near = 1; } // {momentId: {notes:[{t,text}], draws:[{t, shapes:[...]}]}}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (_) {} };
  const S = (id) => (store[id] ||= {notes: [], draws: []});
  if (store.r_m9 && !store.v2) { ['notes', 'draws'].forEach((k) => (store.r_m9[k] || []).forEach((n) => (n.t += 9.7))); store.v2 = 1; save(); }  // that clip now starts 9.7 seconds earlier
  const hooks = {}, fire = (k) => (hooks[k] || []).forEach((f) => f());
  let cur = 0, tool = null, color = '#ff2a35', loop = false, auto = false, zoom = 1, pan = {x: 0, y: 0}, follow = false, followK = 2.4, spotOn = false, spotA = 0, ringOn = store.ring !== 0, opp = null, near = store.near !== 0, hand = false, chasing = false, fz = 2.4;
  const CAM = window.RONCAM || {};

  const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${String(r).padStart(2, '0')}`; };
  const fmt1 = (s) => { const m = Math.floor(s / 60), r = (s % 60); return `${m}:${r.toFixed(1).padStart(4, '0')}`; };
  const toast = (t) => { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 1100); };
  const gameOf = (m) => D.games.find((g) => g.id === m.game);

  // ---------- opening screen (intro.js) ----------
  const games = new Set(D.moments.map((m) => m.game));
  const marked = D.moments.reduce((a, m) => a + m.system.length, 0);
  const introOpen = () => window.Intro && Intro.open();
  if (window.Intro) Intro.onStart = (i) => load(i || 0, true);
  $('home').onclick = () => { vid.pause(); Intro.show(true); };

  // ---------- player card ----------
  $('photo').src = D.player.photo;
  $('pname').innerHTML = `${D.player.first} <span>${D.player.last}</span>`;
  $('pteam').textContent = D.player.team;
  $('readout').innerHTML = [
    [D.player.number, 'מספר'], [D.moments.length, 'רגעים'], [games.size, 'משחקים'], [marked, 'סימונים'],
  ].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  const tc = {};
  D.moments.forEach((m) => m.tags.forEach((t) => (tc[t] = (tc[t] || 0) + 1)));
  $('tagcloud').innerHTML = Object.entries(tc).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => `<span>${t}<i>${n}</i></span>`).join('');

  // ---------- moments list ----------
  const minuteOf = (m) => (m.clock0 == null ? '▶' : m.clk || fmt(m.clock0));
  $('list').innerHTML = D.games.map((g) => {
    const ms = D.moments.map((m, i) => [m, i]).filter(([m]) => m.game === g.id);
    return `<h3><span>${g.title}</span><span>${g.sub}</span></h3>` +
      (g.general ? `<div class="gen">הערות כלליות: ${g.general.join(' · ')}</div>` : '') +
      ms.map(([m, i]) =>
        `<button class="mom" data-i="${i}"><div class="min">${minuteOf(m)}</div><div><div class="tt">${m.title}</div><div class="tg">${m.tags.join(' · ')}</div></div></button>`).join('');
  }).join('');
  $('list').addEventListener('click', (e) => { const b = e.target.closest('.mom'); if (b) { load(+b.dataset.i, true); if (innerWidth <= 1100) document.querySelector('.main').scrollIntoView({behavior: 'smooth'}); } });

  // ---------- speed / colors ----------
  const speeds = [0.25, 0.5, 0.75, 1, 1.5];
  $('speed').innerHTML = speeds.map((s) => `<button class="btn${s === 1 ? ' on' : ''}" data-s="${s}">×${s}</button>`).join('');
  $('speed').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; setSpeed(+b.dataset.s); });
  const setSpeed = (s) => { vid.playbackRate = s; vid.defaultPlaybackRate = s; [...$('speed').children].forEach((x) => x.classList.toggle('on', +x.dataset.s === s)); toast(`מהירות ×${s}`); };
  const cols = ['#ff2a35', '#ffffff', '#ffcf33', '#5fd0ff'];
  $('colors').innerHTML = cols.map((c, i) => `<i data-c="${c}" style="background:${c}" class="${i ? '' : 'on'}"></i>`).join('');
  $('colors').addEventListener('click', (e) => { const c = e.target.dataset.c; if (!c) return; color = c; [...$('colors').children].forEach((x) => x.classList.toggle('on', x.dataset.c === c)); });

  // ---------- video source: if the server can't seek (no HTTP Range), load the clip into memory so skipping works ----------
  const blobs = {};
  let ready = false, frameT = null, spotR = null;
  ['loadeddata', 'playing', 'seeked'].forEach((e) => vid.addEventListener(e, () => { const s = vid.currentSrc; setTimeout(() => { if (!ready && vid.readyState > 1 && s === vid.currentSrc) { ready = true; redraw(); } }, vid.requestVideoFrameCallback ? 150 : 0); }));
  function ensureSeekable(m) {
    if (!location.protocol.startsWith('http') || blobs[m.id]) return;
    if (vid.seekable.length && vid.seekable.end(0) > 1) return;
    fetch(m.src).then((r) => r.blob()).then((b) => {
      blobs[m.id] = URL.createObjectURL(b);
      if (D.moments[cur].id !== m.id) return;
      const t = vid.currentTime, playing = !vid.paused, rate = vid.playbackRate;
      fresh(); vid.src = blobs[m.id];
      vid.addEventListener('loadedmetadata', () => { vid.playbackRate = rate; vid.currentTime = t; if (playing) vid.play(); }, {once: true});
    });
  }

  const hideCard = () => {};

  // ---------- load a moment ----------
  function load(i, autoplay) {
    cur = (i + D.moments.length) % D.moments.length;
    const m = D.moments[cur], g = gameOf(m);
    document.querySelectorAll('.mom').forEach((b) => b.classList.toggle('on', +b.dataset.i === cur));
    if (innerWidth > 1100) document.querySelector('.mom.on')?.scrollIntoView({block: 'nearest'});
    $('gtitle').textContent = g.title + (m.clock0 != null ? ` · דקה ${m.clk || fmt(m.clock0)}` : '');
    $('mtitle').textContent = m.title;
    $('cnt').textContent = `${cur + 1}/${D.moments.length}`;
    const rate = vid.playbackRate;
    vid.pause();
    fresh(); vid.src = blobs[m.id] || m.src; vid.playbackRate = rate; vid.defaultPlaybackRate = rate;
    setFollow(false, true); hand = false; if (nearOn()) nearStep(0); else resetZoom();
    $('genbox').hidden = !g.general;
    if (g.general) { $('genh').textContent = `הערות כלליות · ${g.title}`; $('gen').innerHTML = g.general.map((x) => `<li>${x}</li>`).join(''); }
    $('coach').textContent = m.coach || 'אין הערה נוספת לקטע הזה – אפשר לכתוב למטה.';
    $('coachbox').classList.toggle('empty', !m.coach);
    $('coachbox').hidden = !m.coach && !!g.general;
    $('tags').innerHTML = m.tags.map((t) => `<span>${t}</span>`).join('');
    $('sys').innerHTML = m.system.map((s, k) => `<div class="row" data-t="${s.t}" data-k="${k}"><b>${clockAt(m, s.t)}</b><span>${s.text}</span></div>`).join('');
    renderMine();
    $('follow').disabled = $('spot').disabled = !(POS[m.id] && POS[m.id].length);
    if (spotOn && $('spot').disabled) { spotOn = false; $('spot').classList.remove('on'); }
    vid.addEventListener('loadedmetadata', () => { drawEvents(); ensureSeekable(m); }, {once: true});
    fire('load');
    if (autoplay) vid.play().catch(() => {});
    redraw();
  }
  const clockAt = (m, t) => (m.clock0 == null ? fmt1(t) : fmt(m.clock0 + t));
  $('sys').addEventListener('click', (e) => { const r = e.target.closest('.row'); if (r) seek(+r.dataset.t - 0.6, true); });

  // ---------- my notes ----------
  function renderMine() {
    const m = D.moments[cur], st = S(m.id);
    st.notes.sort((a, b) => a.t - b.t);
    $('mynotes').innerHTML = st.notes.map((n, k) => `<div class="item" data-t="${n.t}"><b>${clockAt(m, n.t)}</b><span>${esc(n.text)}</span><button class="x" data-k="${k}" title="מחק">✕</button></div>`).join('');
    drawEvents();
  }
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
  $('addnote').onclick = () => {
    const t = $('note').value.trim(); if (!t) return;
    S(D.moments[cur].id).notes.push({t: +vid.currentTime.toFixed(2), text: t}); save();
    $('note').value = ''; renderMine(); toast('ההערה נשמרה');
  };
  $('note').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('addnote').click(); } e.stopPropagation(); });
  $('mynotes').addEventListener('click', (e) => {
    const x = e.target.closest('.x');
    if (x) { S(D.moments[cur].id).notes.splice(+x.dataset.k, 1); save(); renderMine(); return; }
    const it = e.target.closest('.item'); if (it) seek(+it.dataset.t, false);
  });

  // ---------- scrub bar ----------
  function drawEvents() {
    const m = D.moments[cur], d = vid.duration || 1, st = S(m.id);
    const ev = (t, cls, tip) => `<div class="ev ${cls}" style="left:${(t / d) * 100}%" data-t="${t}" data-tip="${esc(tip)}"></div>`;
    $('evs').innerHTML = m.system.map((s) => ev(s.t, '', s.text)).join('') +
      st.notes.map((n) => ev(n.t, 'n', n.text)).join('') + st.draws.map((g) => ev(g.t, 'd', 'ציור')).join('');
  }
  const scrub = $('scrub');
  const posToT = (x) => { const r = scrub.getBoundingClientRect(); return Math.min(1, Math.max(0, (x - r.left) / r.width)) * (vid.duration || 0); };
  let dragging = false;
  scrub.addEventListener('pointerdown', (e) => { dragging = true; try{scrub.setPointerCapture(e.pointerId)}catch(_){} const ev = e.target.closest('.ev'); seek(ev ? +ev.dataset.t : posToT(e.clientX), false); });
  scrub.addEventListener('pointermove', (e) => { if (dragging) seek(posToT(e.clientX), false); });
  scrub.addEventListener('pointerup', () => (dragging = false));
  function seek(t, play) { vid.currentTime = Math.max(0, Math.min(t, (vid.duration || 0) - 0.03)); if (play) vid.play().catch(() => {}); }
  function skip(s) {
    hideCard();
    const d = vid.duration || 0, t = Math.max(0, Math.min(vid.currentTime + s, d - 0.05));
    seek(t);
    toast(s < 0 ? `${Math.abs(s)} שניות אחורה` : `${s} שניות קדימה`);
  }

  // ---------- transport ----------
  const playIcon = () => ($('pi').innerHTML = vid.paused ? '<path d="M8 5v14l11-7z"/>' : '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>');
  const toggle = () => { hideCard(); vid.paused ? vid.play() : vid.pause(); };
  $('play').onclick = toggle;
  let justPanned = false;
  vid.addEventListener('click', () => { if (justPanned) { justPanned = false; return; } if (!tool) toggle(); });
  vid.addEventListener('play', () => { playIcon(); redraw(); });
  vid.addEventListener('pause', () => { playIcon(); redraw(); });
  vid.addEventListener('loadedmetadata', () => playIcon());
  vid.addEventListener('ended', () => { if (loop) { vid.currentTime = 0; vid.play(); } else if (auto && cur < D.moments.length - 1) load(cur + 1, true); });
  vid.addEventListener('seeked', redraw);
  document.querySelectorAll('[data-skip]').forEach((b) => (b.onclick = () => skip(+b.dataset.skip)));
  $('fstepb').onclick = () => { vid.pause(); seek(vid.currentTime - 1 / 30); };
  $('fstepf').onclick = () => { vid.pause(); seek(vid.currentTime + 1 / 30); };
  $('prev').onclick = () => load(cur - 1, true);
  $('next').onclick = () => load(cur + 1, true);
  $('loop').onclick = () => { loop = !loop; $('loop').classList.toggle('on', loop); toast(loop ? 'לולאה פועלת' : 'לולאה כבויה'); };
  $('auto').onclick = () => { auto = !auto; $('auto').classList.toggle('on', auto); toast(auto ? 'רצף: בסוף קטע עוברים לבא' : 'רצף כבוי'); };
  $('spot').onclick = () => setSpot(!spotOn);
  function setSpot(on, quiet) {
    if (on && !(POS[D.moments[cur].id] || []).length) return;
    spotOn = on; $('spot').classList.toggle('on', on); if (!quiet) toast(!on ? 'זרקור כבוי – חזרה לרגיל' : ronAt(vid.currentTime || 0) ? 'זרקור על רון' : GONE); redraw();
  }
  // back to normal: no zoom, no follow, no spotlight, no tool, speed ×1 (drawings and notes stay saved)
  function normal() {
    hideCard();
    if (tool) setTool(null);
    if (follow) setFollow(false, true);
    if (spotOn) setSpot(false, true);
    if (vid.playbackRate !== 1) setSpeed(1);
    hand = false; if (!nearOn()) smoothReset();
    toast('חזרה לרגיל');
  }
  $('normal').onclick = normal;
  const isDirty = () => (zoom > 1.01 && !nearOn()) || hand || follow || spotOn || !!tool || vid.playbackRate !== 1;
  const help = (on) => { $('help').hidden = !on; if (on) vid.pause(); };
  $('helpb').onclick = () => help(true); $('helpb2').onclick = () => help(true); $('hclose').onclick = () => help(false);
  $('help').addEventListener('click', (e) => { if (e.target.id === 'help') help(false); });
  const main = document.querySelector('.main');
  $('full').onclick = () => { try { const p = document.fullscreenElement ? document.exitFullscreen() : main.requestFullscreen(); p && p.catch && p.catch(() => document.body.classList.toggle('wide')); } catch (_) { document.body.classList.toggle('wide'); } };
  $('wide').onclick = () => { const on = document.body.classList.toggle('wide'); $('wide').classList.toggle('on', on); toast(on ? 'מצב רחב – רק וידאו' : 'הצדדים חזרו'); };

  function tick() {
    const m = D.moments[cur], t = vid.currentTime || 0, d = vid.duration || 0;
    const p = d ? (t / d) * 100 : 0;
    $('fill').style.width = p + '%'; $('head').style.left = p + '%';
    $('time').textContent = `${fmt1(t)} / ${fmt(d)}`;
    $('clock').textContent = m.clock0 == null ? fmt(t) : fmt(m.clock0 + t);
    let now = -1; m.system.forEach((s, k) => { if (t >= s.t - 0.2) now = k; });
    document.querySelectorAll('#sys .row').forEach((r) => r.classList.toggle('now', +r.dataset.k === now));
    if (follow) { if (ready) followStep(NOW()); } else if (nearOn()) nearStep(ready ? NOW() : 0);
    if (spotOn || spotA > 0.001 || ringOn || opp) redraw();
    $('normal').classList.toggle('dirty', isDirty());
    requestAnimationFrame(tick);
  }

  // ---------- zoom / pan (digital, on the paused or playing frame) ----------
  const SW = () => stage.clientWidth, SH = () => stage.clientHeight;
  function applyZoom() {
    pan.x = Math.min(0, Math.max(SW() * (1 - zoom), pan.x)); pan.y = Math.min(0, Math.max(SH() * (1 - zoom), pan.y));
    inner.style.transform = `translate(${pan.x}px,${pan.y}px) scale(${zoom})`;
    $('zoomtag').style.display = zoom > 1.01 && !nearOn() ? 'block' : 'none'; $('zoomtag').textContent = `×${zoom.toFixed(1)}`;
  }
  function zoomAt(f, cx, cy) {
    cx ??= SW() / 2; cy ??= SH() / 2;
    hand = true; const nz = Math.min(5, Math.max(1, zoom * f)); if (follow) fz = nz;
    pan.x = cx - ((cx - pan.x) * nz) / zoom; pan.y = cy - ((cy - pan.y) * nz) / zoom; zoom = nz; applyZoom();
  }
  const resetZoom = () => { zoom = 1; pan = {x: 0, y: 0}; applyZoom(); };
  function smoothReset() {
    if (zoom <= 1.01) { resetZoom(); return; }
    inner.style.transition = 'transform .38s cubic-bezier(.23,1,.32,1)'; resetZoom();
    clearTimeout(smoothReset.h); smoothReset.h = setTimeout(() => (inner.style.transition = ''), 400);
  }
  $('zin').onclick = () => zoomAt(1.25); $('zout').onclick = () => zoomAt(0.8);
  $('zreset').onclick = () => { setFollow(false, true); hand = true; smoothReset(); };
  const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.12 : 0.89, ...local(e)); }, {passive: false});
  stage.addEventListener('dblclick', () => { setFollow(false, true); hand = true; smoothReset(); });
  let panning = null;
  stage.addEventListener('pointerdown', (e) => { if (tool || zoom <= 1 || false) return; panning = {x: e.clientX - pan.x, y: e.clientY - pan.y, sx: e.clientX, sy: e.clientY}; });
  window.addEventListener('pointermove', (e) => {
    if (!panning) return;
    if (Math.hypot(e.clientX - panning.sx, e.clientY - panning.sy) < 4) return;
    if (follow) setFollow(false, true); hand = true;
    pan.x = e.clientX - panning.x; pan.y = e.clientY - panning.y; justPanned = true; applyZoom();
  });
  window.addEventListener('pointerup', () => { panning = null; setTimeout(() => (justPanned = false), 0); });

  // follow Ron: zoom stays locked on him while the clip plays (positions come from the tracking, only where he is marked)
  function ronAt(t) {
    const a = POS[D.moments[cur].id]; if (!a || !a.length) return null;
    let lo = 0, hi = a.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid][0] < t) lo = mid + 1; else hi = mid; }
    const b = a[lo], p = a[Math.max(0, lo - 1)];
    const best = Math.abs(p[0] - t) < Math.abs(b[0] - t) ? p : b;
    if (Math.abs(best[0] - t) > ((vid.duration || 0) - t < .25 ? .3 : .08)) return null;
    if (b !== p && b[0] - p[0] < 0.2 && p[0] <= t && t <= b[0]) { const k = (t - p[0]) / (b[0] - p[0]); return [p[1] + (b[1] - p[1]) * k, p[2] + (b[2] - p[2]) * k, p[3] + (b[3] - p[3]) * k]; }
    return [best[1], best[2], best[3]];
  }
  function followStep(t) {
    const r = ronAt(t), want = r ? fz : 1; if (Math.abs(zoom - want) > .01) { const z = zoom + (want - zoom) * .08, c = SW() / 2, e = SH() / 2; pan.x = c - ((c - pan.x) * z) / zoom; pan.y = e - ((e - pan.y) * z) / zoom; zoom = z; applyZoom(); } if (!r) return;  // Ron is out of the picture: back to the whole picture until he returns
    const b = vbox(), px = b.x + r[0] * b.w, py = b.y + r[1] * b.h;
    const tx = SW() / 2 - px * zoom, ty = SH() / 2 - py * zoom, k = vid.paused ? 0.35 : 0.14;
    pan.x += (tx - pan.x) * k; pan.y += (ty - pan.y) * k; applyZoom();
  }
  function setFollow(on, quiet) {
    if (on && !(POS[D.moments[cur].id] || []).length) return;
    follow = on; $('follow').classList.toggle('on', on); stage.classList.toggle('following', on);
    if (on) {
      fz = followK; zoom = fz; if (!quiet) toast(ronAt(vid.currentTime || 0) ? 'עוקב אחרי רון' : GONE);
      const r = ronAt(vid.currentTime || 0);
      if (!r) { zoom = 1; pan = {x: 0, y: 0}; } else { const b = vbox(); pan.x = SW() / 2 - (b.x + r[0] * b.w) * zoom; pan.y = SH() / 2 - (b.y + r[1] * b.h) * zoom; }
      applyZoom();
    } else if (!quiet) toast('הפסקתי לעקוב');
  }
  // the smart camera: a little closer to the play, with Ron always inside. any zoom by hand takes over until the next clip or until it is pressed again
  const GONE = 'רון לא בתמונה עכשיו – כשיחזור זה יתפוס אותו', nearOn = () => near && !hand && !follow && tool !== 'zoom' && !!(CAM[D.moments[cur].id] || []).length;
  function nearStep(t) { const a = CAM[D.moments[cur].id], f = Math.max(0, Math.min(a.length - 1, t * 5)), i = Math.floor(f), p = a[i], q = a[Math.min(a.length - 1, i + 1)], [x, y, k] = p.map((v, j) => v + (q[j] - v) * (f - i)), b = vbox(); zoom = k; pan.x = SW() / 2 - (b.x + x / 100 * b.w) * k; pan.y = SH() / 2 - (b.y + y / 100 * b.h) * k; applyZoom(); }
  const glide = () => { inner.style.transition = 'transform .4s cubic-bezier(.23,1,.32,1)'; clearTimeout(smoothReset.h); smoothReset.h = setTimeout(() => (inner.style.transition = ''), 420); };
  function setNear(on) { near = on; hand = false; store.near = on ? 1 : 0; save(); if (follow) setFollow(false, true); $('near').classList.toggle('on', on); glide(); if (!on) resetZoom(); toast(on ? 'מצלמה קרובה' : 'כל המגרש'); }
  $('near').onclick = () => setNear(!(near && !hand && !follow)); $('near').classList.toggle('on', near);
  const toggleFollow = () => { if (follow) { setFollow(false, true); hand = false; smoothReset(); toast('הפסקתי לעקוב – חזרה לרגיל'); } else setFollow(true); };
  $('follow').onclick = toggleFollow;

  // ---------- tools: draw (pen/arrow/circle) and click-to-zoom ----------
  const toolBtn = {pen: 'pen', arrow: 'arrow', circ: 'circ', spot: 'light', zoom: 'ztool'};
  const setTool = (t) => {
    const prev = tool;
    tool = tool === t ? null : t;
    if (prev === 'zoom' && tool !== 'zoom') smoothReset();
    Object.entries(toolBtn).forEach(([k, id]) => $(id).classList.toggle('on', k === tool));
    stage.classList.toggle('drawing', !!tool && tool !== 'zoom'); stage.classList.toggle('zooming', tool === 'zoom');
    cv.style.pointerEvents = tool ? 'auto' : 'none';
    if (tool && tool !== 'zoom') vid.pause();
    if (tool === 'zoom') toast('לוחצים על מקום בתמונה כדי להגדיל · Shift + לחיצה להקטין');
  };
  cv.style.pointerEvents = 'none';
  $('pen').onclick = () => setTool('pen'); $('arrow').onclick = () => setTool('arrow'); $('circ').onclick = () => setTool('circ');
  $('ztool').onclick = () => setTool('zoom'); $('light').onclick = () => setTool('spot');
  const frameNow = () => { const st = S(D.moments[cur].id); let g = st.draws.find((x) => Math.abs(x.t - vid.currentTime) < 0.05); if (!g) { g = {t: +vid.currentTime.toFixed(3), shapes: []}; st.draws.push(g); } return g; };
  const visible = () => (vid.paused ? S(D.moments[cur].id).draws.filter((g) => Math.abs(g.t - vid.currentTime) < 0.25) : []);
  $('undo').onclick = () => { const g = visible()[0]; if (g) { g.shapes.pop(); tidy(); } };
  $('clear').onclick = () => { const st = S(D.moments[cur].id); st.draws = st.draws.filter((g) => Math.abs(g.t - vid.currentTime) >= 0.25); tidy(); toast('הציורים ברגע הזה נמחקו'); };
  const tidy = () => { const st = S(D.moments[cur].id); st.draws = st.draws.filter((g) => g.shapes.length); save(); drawEvents(); redraw(); };

  // normalised coordinates over the video's displayed picture (object-fit: contain)
  function vbox() {
    const W = cv.clientWidth, H = cv.clientHeight, ar = (vid.videoWidth || 16) / (vid.videoHeight || 9);
    let w = W, h = W / ar; if (h > H) { h = H; w = H * ar; }
    return {x: (W - w) / 2, y: (H - h) / 2, w, h};
  }
  const toN = (e) => { const r = cv.getBoundingClientRect(), b = vbox(), sx = cv.clientWidth / r.width; return {x: ((e.clientX - r.left) * sx - b.x) / b.w, y: ((e.clientY - r.top) * sx - b.y) / b.h}; };
  let live = null;
  cv.addEventListener('pointerdown', (e) => {
    if (!tool) return;
    if (tool === 'zoom') { if (follow) setFollow(false, true); zoomAt(e.shiftKey || e.altKey ? 0.6 : 1.7, ...local(e)); return; }
    try{cv.setPointerCapture(e.pointerId)}catch(_){} const p = toN(e); live = {k: tool, c: color, pts: [p, p]};
  });
  cv.addEventListener('contextmenu', (e) => { if (tool === 'zoom') { e.preventDefault(); zoomAt(0.6, ...local(e)); } });
  cv.addEventListener('pointermove', (e) => { if (!live) return; const p = toN(e); if (live.k === 'pen') live.pts.push(p); else live.pts[1] = p; redraw(); });
  cv.addEventListener('pointerup', () => { if (!live) return; const d = Math.hypot(live.pts[0].x - live.pts.at(-1).x, live.pts[0].y - live.pts.at(-1).y); if (d > 0.004) { frameNow().shapes.push(live); save(); drawEvents(); } live = null; redraw(); });

  // spotlight and marks may only sit on a picture that is really on the screen: not on the last frame of the clip before, not on the target of a jump
  if (vid.requestVideoFrameCallback) { const f = (n, m) => { frameT = m.mediaTime; ready = true; vid.requestVideoFrameCallback(f); }; vid.requestVideoFrameCallback(f); }
  let late = 0; // after a jump the new picture arrives a moment later: stay on the picture that is shown (at most 0.15 s)
  function NOW() {
    const t = vid.currentTime || 0; if (frameT == null) return t;
    if (Math.abs(frameT - t) < .12) { late = 0; return vid.paused && !vid.seeking ? t : frameT; }
    const n = performance.now(); if (vid.seeking || !late) late = n;
    return n - late < 150 ? frameT : t;
  }
  function fresh() { ready = false; frameT = spotR = null; spotA = 0; }
  // a light ring that travels with a player (Ron, and in the analysis also the player he marks)
  const at = (a, t) => { if (!a) return null; let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m][0] < t) lo = m + 1; else hi = m; } const b = a[lo], p = a[Math.max(0, lo - 1)]; if (Math.min(Math.abs(b[0] - t), Math.abs(p[0] - t)) > .15) return null; const k = b === p || b[0] - p[0] > .3 ? 0 : Math.max(0, Math.min(1, (t - p[0]) / (b[0] - p[0]))); return [1, 2, 3].map((i) => p[i] + (b[i] - p[i]) * k); };
  function rings(b) { const t = NOW(), now = performance.now(), r = ringOn && ready && ronAt(t), o = opp && ready && at(opp, t); if (!r && !o) return; const d = window.devicePixelRatio || 1; ctx.save(); ctx.setTransform(d * b.w / 1920, 0, 0, d * b.h / 1080, d * b.x, d * b.y); if (o) MARKS.follow(ctx, o, 'opp', .95, now, true); if (r) MARKS.follow(ctx, [r[0] * 100, (r[1] + r[2] / 2) * 100, r[2] * 100], 'ball', .95, now); ctx.restore(); }
  $('ring').onclick = () => setRing(!ringOn);
  function setRing(on) { ringOn = on; store.ring = on ? 1 : 0; save(); $('ring').classList.toggle('on', on); toast(on ? 'סימון על רון' : 'בלי סימון'); redraw(); }
  $('ring').classList.toggle('on', ringOn);
  if (window.ResizeObserver) new ResizeObserver(() => redraw()).observe(cv);
  function redraw() {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } // the height too: a change of height alone used to push the marks onto the grass
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const b = vbox(), P = (p) => [b.x + p.x * b.w, b.y + p.y * b.h], lw = Math.max(3, b.w / 260);
    const shapes = visible().flatMap((g) => g.shapes).concat(live ? [live] : []);
    // spotlight: darken everything except holes (Ron, and any drawn spotlight areas)
    const r = spotOn && ready ? ronAt(NOW()) : null;
    spotA += ((r ? 1 : 0) - spotA) * 0.18;
    if (r) spotR = r;
    const holes = shapes.filter((s) => s.k === 'spot').map((s) => { const [a, z] = [P(s.pts[0]), P(s.pts.at(-1))]; const rx = Math.max(8, Math.abs(z[0] - a[0])); return [a[0], a[1], rx, Math.max(rx * 0.45, Math.abs(z[1] - a[1])), 1]; });
    if (spotA > 0.01 && spotR) { const hh = spotR[2] * b.h; holes.push([b.x + spotR[0] * b.w, b.y + spotR[1] * b.h + hh * 0.08, hh * 0.85, hh * 0.95, spotA]); }
    if (holes.length) {
      const dark = holes.some((h) => h[4] === 1) ? 0.62 : 0.62 * spotA;
      ctx.save(); ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.globalCompositeOperation = 'destination-out';
      for (const [x, y, rx, ry, a] of holes) {
        ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, rx * 0.72, 0, 0, rx); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      ctx.restore();
      if (r) { const [x, y, rx, ry] = holes.at(-1), z = Math.max(1, zoom); ctx.save(); ctx.strokeStyle = 'rgba(255,214,51,.95)'; ctx.lineWidth = Math.max(2, b.w / 480); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 5; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      for (const [x, y, rx, ry, a] of holes) { ctx.strokeStyle = `rgba(255,255,255,${0.35 * a})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2); ctx.stroke(); }
    }
    if (vid.videoWidth) rings(b);
    for (const s of shapes) {
      if (s.k === 'spot') continue;
      ctx.strokeStyle = s.c; ctx.fillStyle = s.c; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 6;
      const [a, z] = [P(s.pts[0]), P(s.pts.at(-1))];
      if (s.k === 'pen') { ctx.beginPath(); s.pts.forEach((p, i) => { const q = P(p); i ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.stroke(); }
      if (s.k === 'arrow') {
        const mx = (a[0] + z[0]) / 2, my = (a[1] + z[1]) / 2, dx = z[0] - a[0], dy = z[1] - a[1], L = Math.hypot(dx, dy) || 1;
        const cx = mx + (dy / L) * L * 0.15 * (dx > 0 ? -1 : 1), cy = my - Math.abs(dx / L) * L * 0.15;
        ctx.setLineDash([lw * 3, lw * 2]); ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(cx, cy, ...z); ctx.stroke(); ctx.setLineDash([]);
        const ang = Math.atan2(z[1] - cy, z[0] - cx), s2 = lw * 5;
        ctx.beginPath(); ctx.moveTo(z[0] + Math.cos(ang) * s2 * 0.3, z[1] + Math.sin(ang) * s2 * 0.3);
        ctx.lineTo(z[0] + Math.cos(ang + 2.6) * s2, z[1] + Math.sin(ang + 2.6) * s2); ctx.lineTo(z[0] + Math.cos(ang - 2.6) * s2, z[1] + Math.sin(ang - 2.6) * s2); ctx.closePath(); ctx.fill();
      }
      if (s.k === 'circ') {
        const rx = Math.abs(z[0] - a[0]), ry = Math.max(rx * 0.32, Math.abs(z[1] - a[1]));
        ctx.beginPath(); ctx.ellipse(a[0], a[1], rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  new ResizeObserver(() => { redraw(); applyZoom(); }).observe(stage);

  // ---------- keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA') return;
    const k = e.key;
    if (introOpen()) { if (k === 'Enter' || k === ' ' || k === 'PageDown' || k === 'ArrowLeft') { e.preventDefault(); Intro.start(); } return; }
    if (k === ' ') { e.preventDefault(); toggle(); }
    else if (k === 'ArrowLeft') { e.preventDefault(); skip(e.shiftKey ? -10 : -5); }
    else if (k === 'ArrowRight') { e.preventDefault(); skip(e.shiftKey ? 10 : 5); }
    else if (k === 'l' || k === 'L' || k === 'ך') setTool('spot');
    else if (k === ',' || k === 'ת') $('fstepb').click();
    else if (k === '.' || k === 'ץ') $('fstepf').click();
    else if (k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); load(cur - 1, true); }
    else if (k === 'ArrowDown' || k === 'PageDown') { e.preventDefault(); load(cur + 1, true); }
    else if ((e.metaKey || e.ctrlKey) && (k === 'z' || k === 'Z' || k === 'ז')) { e.preventDefault(); $('undo').click(); }
    else if (k === 'd' || k === 'D' || k === 'ג') setTool('pen');
    else if (k === 'a' || k === 'A' || k === 'ש') setTool('arrow');
    else if (k === 'c' || k === 'C' || k === 'ב') setTool('circ');
    else if (k === 'z' || k === 'Z' || k === 'ז') setTool('zoom');
    else if (k === 'r' || k === 'R' || k === 'ר') toggleFollow();
    else if (k === 'o' || k === 'O' || k === 'ם') setRing(!ringOn);
    else if (k === 'e' || k === 'E' || k === 'ק') $('near').click();
    else if (k === 'w' || k === 'W' || k === '\'') $('wide').click();
    else if (k === 'f' || k === 'F' || k === 'כ') $('full').click();
    else if (k === '+' || k === '=') zoomAt(1.25);
    else if (k === '-') zoomAt(0.8);
    else if (k === '0' || k === 'n' || k === 'N' || k === 'מ') normal();
    else if (k === 'Escape') { if (!$('help').hidden) { help(false); return; } normal(); }
    else if (k === '?' || k === '/') help($('help').hidden);
    else if (k === 's' || k === 'S' || k === 'ד') setSpot(!spotOn);
    else if (k === 'h' || k === 'H' || k === 'י') $('home').click();
    else if ('1234'.includes(k) && k.length === 1) setSpeed(speeds[+k - 1]);
  });

  // what plus.js needs
  window.APP = {vid, load, seek, hideCard, tools: () => ({follow: follow && !chasing, spot: spotOn}), use: (o) => { if (o.follow && !follow) setFollow(true, true); if (o.spot && !spotOn) setSpot(true, true); }, ringOn: () => ringOn, nearOn: () => near, chase: (k) => { chasing = !!k; if (k) { followK = fz = k; if (!follow) { setFollow(true, true); inner.style.transition = 'transform .4s cubic-bezier(.23,1,.32,1)'; setTimeout(() => (inner.style.transition = ''), 420); } } else { followK = 2.4; if (follow) { setFollow(false, true); smoothReset(); } } }, foe: (a) => { opp = a; redraw(); }, last: () => cur >= D.moments.length - 1, toast, normal: () => window.APP.calm(), calm: () => { if (tool) setTool(null); if (follow) setFollow(false, true); if (spotOn) setSpot(false, true); hand = false; resetZoom(); }, setSpeed, clockAt, moment: () => D.moments[cur], index: () => cur, auto: () => auto && cur < D.moments.length - 1, intro: introOpen, on: (k, f) => (hooks[k] ||= []).push(f)};
  load(0, false);
  requestAnimationFrame(tick);
})();
