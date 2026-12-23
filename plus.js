/* The second generation of the page: analysis with stops and marks, simulations, music, "what we learn". Everything that was here before stays in app.js. */
(() => {
  const A = window.APP, ST = window.RONSTOPS || {}, D = window.RON, $ = (i) => document.getElementById(i), vid = A.vid, stage = $('stage'), board = $('board'), W = 1920, H = 1080;
  const FILM = window.RONFILM || {}, film = () => FILM[A.moment().id] || {};
  const ctx = [$('bu').getContext('2d'), $('bo').getContext('2d')], list = () => ST[A.moment().id] || [], plays = {};
  let keep = {}, on = false, at = -1, t0 = 0, lastT = 0, cam = [50, 50, 1], from = cam, to = cam, camT = 0, done = -1;
  const play = () => vid.play().catch(() => {}); let opened = 0;
  const io = (x) => { x = Math.max(0, Math.min(1, x)); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

  // the board always covers exactly the picture inside the stage
  const fit = () => { const w = stage.clientWidth, h = stage.clientHeight, k = Math.min(w / W, h / H); board.style.transform = `translate(${(w - W * k) / 2}px,${(h - H * k) / 2}px) scale(${k})`; board.classList.toggle('sm', k < .36); };
  new ResizeObserver(fit).observe(stage); fit();

  // ---------- a stop ----------
  function show(i) {
    const q = list()[i]; if (!q) return; vid.pause(); A.hideCard(); if (Math.abs(vid.currentTime - q.at) > .05) A.seek(q.at);
    if (at < 0) keep = A.tools(); A.calm(); at = i; done = i; t0 = performance.now(); from = [50, 50, 1]; to = q.zoom || from; camT = t0; cam = from; ctx.forEach((c) => c.clearRect(0, 0, W, H));
    const still = !!q.img; end(0); speed(1); chase(0); $('bimg').src = q.img || ''; $('bcut').src = q.cut || ''; $('bimg').hidden = $('bcut').hidden = !q.img;
    board.className = 'show' + (still ? ' still' : '') + (q.clean ? ' clean' : '') + (board.classList.contains('sm') ? ' sm' : '');
    const v = $('bver'); v.className = q.good ? 'good' : q.answer ? 'better' : ''; v.textContent = q.good ? 'ככה עושים' : 'יותר נכון';
    $('bmin').textContent = q.min || ''; $('bmin').hidden = !q.min; $('bstp').innerHTML = list().map((_, k) => `<i class="${k < i ? 'd' : k === i ? 'c' : ''}"></i>`).join('');
    const c = $('bcap'); c.className = (q.top ? 'up ' : '') + (q.left ? 'lft' : ''); c.children[0].textContent = q.clean ? '' : q.h || ''; c.children[1].textContent = q.s || ''; c.children[2].textContent = q.learn || ''; void c.offsetWidth; c.classList.add('on');
    if (board.classList.contains('sm') && !show.told) { show.told = true; A.toast('נוגעים בתמונה וממשיכים'); }
    MUSIC.level(.45); rows();
  }
  function hide() { if (at < 0) return; at = -1; board.className = board.classList.contains('sm') ? 'sm' : ''; $('bcap').className = ''; MUSIC.level(1); rows(); }
  function next() { const L = list(), i = at, q = L[i]; if (i < 0) return; if (L[i + 1] && L[i + 1].at - q.at < .06) return show(i + 1); const r = q.res ?? q.at; if (!on) { hide(); return; } hide(); lastT = r; if (r >= (vid.duration || 1e9) - .3) return finish(); if (Math.abs(vid.currentTime - r) > .05) A.seek(r); A.use(keep); play(); }
  function back() { if (at > 0) return show(at - 1); const q = list()[0]; hide(); if (q) { lastT = Math.max(0, q.at - 5); done = -1; A.seek(lastT, on); } }
  function finish() { stop(); if (A.auto()) A.load(A.index() + 1, true); else end(2); }
  // after the whole clip: one big button to the analysis. after the analysis: on to the next moment
  let ended = 0; const end = (k) => { ended = k; const e = $('endb'); e.hidden = !k; if (k) { e.className = k > 1 ? 'nx' : ''; $('endgo').textContent = k === 1 ? 'בוא ננתח את זה' : A.last() ? 'מה לומדים מהכל' : 'לרגע הבא'; $('endre').textContent = k === 1 ? 'לראות שוב' : 'לנתח שוב'; } };
  const go = () => { const k = ended; end(0); if (k === 1) start(); else if (A.last()) learn(true); else A.load(A.index() + 1, true); };
  $('endgo').onclick = (e) => { e.stopPropagation(); go(); }; $('endre').onclick = (e) => { e.stopPropagation(); const k = ended; end(0); if (k === 1) { A.seek(0); play(); } else start(); };
  let chs = 0; const chase = (k) => { if (k !== chs && !(k && A.tools().follow)) { chs = k; A.chase(k); } };
  let sp = 1; const speed = (v) => { if (v === sp) return; sp = v; vid.playbackRate = v; $('slowtag').hidden = v === 1; };

  // ---------- analysis: straight to the clip, with stops ----------
  function start() { const L = list(); if (!L.length) return; const kp = at >= 0 ? keep : A.tools(); hide(); end(0); A.normal(); A.use(kp); vid.pause(); on = true; done = -1; $('ana').classList.add('on'); stage.classList.add('ana'); A.foe(film().opp || null); opened = performance.now(); lastT = Math.max(0, L[0].at - 6); A.seek(lastT); play(); }
  function stop() { on = false; $('peek').hidden = true; done = -1; hide(); speed(1); chase(0); A.foe(null); $('ana').classList.remove('on'); stage.classList.remove('ana'); }
  $('ana').onclick = () => (on ? stop() : start()); $('watch').onclick = () => { stop(); A.normal(); A.seek(0); play(); };
  board.addEventListener('click', (e) => { if (at < 0) return; e.stopPropagation(); next(); });
  $('bback').onclick = (e) => { e.stopPropagation(); back(); };
  A.on('load', () => { stop(); end(0); marks(); rows(); });
  A.on('auto', () => {});
  const frame = (now) => { requestAnimationFrame(frame);
    if (at >= 0) { const q = list()[at], e = io((now - camT) / 700); cam = to.map((x, i) => from[i] + (x - from[i]) * e); const [x, y, k] = cam; $('bcam').style.transform = `translate(${Math.min(0, Math.max(W * (1 - k), W / 2 - x / 100 * W * k))}px,${Math.min(0, Math.max(H * (1 - k), H / 2 - y / 100 * H * k))}px) scale(${k})`; if (q.img) MARKS.draw(ctx[0], ctx[1], q, now - t0, $('bcut')); return; }
    if (!vid.paused && ended) end(0); if (!on) return; const t = vid.currentTime, G = film(), inn = (a) => (a || []).find((x) => t >= x[0] && t < x[1]); if (!vid.paused) { const w = inn(G.slow), y = inn(G.zoom); speed(w ? w[2] : 1); chase(y ? y[2] : 0); } if (vid.paused || vid.seeking) { if (Math.abs(t - lastT) > .6) { lastT = t; done = -1; } return; }
    if (t < lastT - .3 || t - lastT > .9) { lastT = t; done = -1; return; } const i = list().findIndex((q, k) => (done < 0 ? !list().slice(0, k).some((o) => o.at > q.at + .05) : k === done + 1) && q.at > lastT - .06 && q.at <= t + .02); lastT = Math.max(lastT, t); if (i >= 0) show(i); };
  requestAnimationFrame(frame);
  vid.addEventListener('ended', () => { if (on) return finish(); if ($('loop').classList.contains('on') || A.auto() || !list().length) return; end(1); });

  const up = () => { if (innerWidth <= 1100) document.querySelector('.main').scrollIntoView({behavior: 'smooth'}); };
  // ---------- the list of stops at the side, and yellow marks on the strip ----------
  const icon = (q) => (q.clean ? 'בלי סימון' : q.good ? 'לשימור' : q.answer ? 'יותר נכון' : '');
  function rows() { const L = list(); $('anabox').hidden = !L.length; $('anarows').innerHTML = L.map((q, i) => `<button class="arow${i === at ? ' now' : ''}" data-i="${i}"><b>${i + 1}</b><span>${q.h}</span>${icon(q) ? `<em class="${q.clean ? 's' : q.good ? 'g' : 'r'}">${icon(q)}</em>` : ''}</button>`).join(''); $('ana').disabled = !L.length; }
  $('anarows').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) { show(+b.dataset.i); up(); } };
  function marks() { const d = () => { $('anas').innerHTML = list().map((q, i, L) => L.slice(0, i).some((o) => Math.abs(o.at - q.at) < .12) ? '' : `<i data-i="${i}" style="left:${q.at / (vid.duration || 1) * 100}%" title="${q.h}"></i>`).join(''); }; if (vid.duration) d(); vid.addEventListener('loadedmetadata', d, {once: true}); }
  $('anas').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-i]'); if (b) { e.stopPropagation(); show(+b.dataset.i); } });
  // the minute under the finger, on the strip
  const tip = $('stip'), scrub = $('scrub'); scrub.addEventListener('pointermove', (e) => { const r = scrub.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); tip.style.left = f * 100 + '%'; tip.textContent = A.clockAt(A.moment(), f * (vid.duration || 0)); tip.classList.add('on'); }); scrub.addEventListener('pointerleave', () => tip.classList.remove('on'));
  scrub.addEventListener('pointerdown', () => { if (at >= 0) hide(); done = -1; }, true);

  // ---------- what we learn ----------
  function learn(o) { const e = $('learn'); if (o) { stop(); vid.pause(); e.querySelector('.lr').innerHTML = ['g', 'r'].map((k) => `<section class="${k}"><h3>${k === 'g' ? 'לשימור' : 'לשיפור'}</h3>${D.moments.map((m, i) => (ST[m.id] || []).map((q, j) => (q.learn && (k === 'g') === !!q.good ? `<button data-m="${i}" data-j="${j}"><b>${q.min || ''}</b><span>${q.learn}</span></button>` : '')).join('')).join('')}</section>`).join(''); } e.hidden = !o; }
  $('learnb').onclick = () => learn(true); $('learn').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { learn(false); A.load(+b.dataset.m, false); const go = () => show(+b.dataset.j); up(); vid.readyState ? go() : vid.addEventListener('loadedmetadata', () => setTimeout(go, 60), {once: true}); } else if (e.target.closest('.lx') || e.target.id === 'learn') learn(false); };

  // ---------- music ----------
  const mus = () => { MUSIC.toggle(); paintMus(); }, paintMus = () => $('music').classList.toggle('on', MUSIC.on()); $('music').onclick = mus; paintMus(); ['pointerdown', 'keydown'].forEach((k) => addEventListener(k, () => MUSIC.wake(), true)); document.addEventListener('visibilitychange', () => MUSIC.hush(document.hidden));

  // ---------- a tool pressed while the picture is stopped in the analysis: take the board away and let it work on the same picture ----------
  const TOOLS = ['ring', 'follow', 'spot', 'near', 'ztool', 'zin', 'zout', 'zreset', 'arrow', 'circ', 'pen', 'light'], TK = {KeyO: 'ring', KeyR: 'follow', KeyS: 'spot', KeyE: 'near', KeyZ: 'ztool', KeyA: 'arrow', KeyC: 'circ', KeyD: 'pen', KeyL: 'light', Equal: 'zin', Minus: 'zout', NumpadAdd: 'zin', NumpadSubtract: 'zout'};
  const peek = (id, e) => { if (at < 0) return; hide(); lastT = vid.currentTime; if ((id === 'ring' && A.ringOn()) || (id === 'near' && A.nearOn())) { e.preventDefault(); e.stopImmediatePropagation(); A.toast(id === 'ring' ? 'סימון על רון' : 'מצלמה קרובה'); } if (on) $('peek').hidden = false; };
  TOOLS.forEach((id) => $(id).addEventListener('click', (e) => peek(id, e), true));
  $('peek').onclick = (e) => { e.stopPropagation(); $('peek').hidden = true; keep = A.tools(); if (done >= 0) { show(done); } }; vid.addEventListener('play', () => ($('peek').hidden = true)); A.on('load', () => ($('peek').hidden = true));

  // ---------- keys (before the page's own keys) ----------
  document.addEventListener('keydown', (e) => { if (e.target.tagName === 'TEXTAREA' || A.intro() || e.metaKey || e.ctrlKey || !$('help').hidden) return; const c = e.code, eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (!$('learn').hidden) { if (c === 'Escape' || c === 'KeyG') { eat(); learn(false); } return; }
    if (ended && ['Space', 'Enter', 'PageDown'].includes(c)) { eat(); return go(); }
    if (on && at < 0 && performance.now() - opened < 350 && ['Space', 'Enter', 'PageDown', 'ArrowLeft', 'ArrowRight'].includes(c)) { eat(); return; }
    if (at >= 0) { if (['Space', 'Enter', 'ArrowLeft', 'PageDown'].includes(c)) { eat(); return next(); } if (['ArrowRight', 'PageUp'].includes(c)) { eat(); return back(); } if (c === 'Escape') { eat(); return stop(); } if (['ArrowUp', 'ArrowDown'].includes(c)) return; if (TK[c]) peek(TK[c], e); if (e.defaultPrevented) return; }
    if (c === 'KeyX') { eat(); on ? stop() : start(); } else if (c === 'KeyM') { eat(); mus(); } else if (c === 'KeyG') { eat(); learn(true); } else if (c === 'Digit5') { eat(); A.setSpeed(1.5); } else if (c === 'Escape' && on) { eat(); stop(); } }, true);
  marks(); rows(); window.PLUS = {learn, start, stop, show, next, back, state: () => ({on, at, n: list().length, id: A.moment().id, ended, speed: vid.playbackRate, t: vid.currentTime, paused: vid.paused})};
})();
