/* Ivana v2 prototype: seam 8 -> 9 (jump arc becomes a sprint spike).
   One world drawn in viewport pixels, a camera that pans down by D,
   and render(p) as the single source of truth for every layer (0..1). */
(() => {
  gsap.registerPlugin(ScrollTrigger, Observer);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('world');
  const tA = document.getElementById('tA'), tB = document.getElementById('tB');
  const hint = document.getElementById('hint');
  const freeze = document.getElementById('freeze'), pv = document.getElementById('pv');
  const dots = [...document.querySelectorAll('.dots button')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const proxy = { p: 0 };
  let G, els, mode = 'scrub', st, tl, obs, busy = false;

  const clamp = v => Math.max(0, Math.min(1, v));
  const smooth = v => v * v * (3 - 2 * v);
  const k = (p, a, b) => smooth(clamp((p - a) / (b - a)));
  const f = n => n.toFixed(1);

  function geo() {
    const W = innerWidth, H = innerHeight, por = H > W * 1.05;
    const aw = por ? .84 * W : Math.min(.62 * W, .92 * H);
    const ah = .34 * aw, x0 = (W - aw) / 2, x1 = x0 + aw;
    const yb = por ? .70 * H : .80 * H;            // baseline at rest A
    const ybB = por ? .30 * H : .44 * H;           // baseline at rest B (on screen)
    const D = yb - ybB;
    const sh = .045 * aw, tl = .014 * aw, sw = Math.max(1.2, aw * .0022);
    const ty = yb + (por ? .16 : .24) * H;         // where the paper ends and the table starts
    const P = [[x0, yb], [x0 + .06 * aw, yb - 1.3 * ah], [x0 + .40 * aw, yb - 1.12 * ah], [x1, yb]];
    return { W, H, por, aw, ah, x0, x1, yb, D, sh, tl, sw, ty, P, Hw: H + D + 4 };
  }
  const bz = (P, t) => {
    const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]];
  };
  const nrm = (P, t) => {               // inward normal (towards the inside of the shoe)
    const e = .001, p1 = bz(P, Math.max(0, t - e)), p2 = bz(P, Math.min(1, t + e));
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  };
  const off = (P, t, d) => { const p = bz(P, t), n = nrm(P, t); return [p[0] + n[0] * d, p[1] + n[1] * d]; };

  function build() {
    G = geo();
    const { W, H, por, aw, ah, x0, x1, yb, sh, tl, sw, ty, P, Hw } = G;
    const m = aw / 7.24, cell = m / 4;
    const pt = a => `${f(a[0])},${f(a[1])}`;
    const stitch = Array.from({ length: 60 }, (_, i) => pt(off(P, .03 + i * .94 / 59, .07 * ah))).join(' ');
    const eyelets = Array.from({ length: 6 }, (_, i) => off(P, .50 + i * .06, .10 * ah));
    const lacePts = eyelets.flatMap((e, i) => i < eyelets.length - 1 ? [e, off(P, .53 + i * .06, .025 * ah)] : [e]);
    const laces = lacePts.map(pt).join(' ');
    const collar = `M${pt(off(P, .10, .05 * ah))} Q${f(x0 + .17 * aw)},${f(yb - .42 * ah)} ${pt(off(P, .36, .11 * ah))}`;
    const toe = `M${f(x0 + .79 * aw)},${f(yb)} Q${f(x0 + .85 * aw)},${f(yb - .30 * ah)} ${pt(off(P, .935, .03 * ah))}`;
    const sole = `M${f(x0)},${f(yb)} L${f(x0 + .002 * aw)},${f(yb + .8 * sh)} Q${f(x0 + .01 * aw)},${f(yb + sh)} ${f(x0 + .06 * aw)},${f(yb + sh)} L${f(x0 + .80 * aw)},${f(yb + sh)} C${f(x0 + .92 * aw)},${f(yb + sh)} ${f(x1 + .012 * aw)},${f(yb + .5 * sh)} ${f(x1)},${f(yb)}`;
    const arc = `M${pt(P[0])} C${pt(P[1])} ${pt(P[2])} ${pt(P[3])}`;
    const ticks = Array.from({ length: 8 }, (_, i) => ({ i, x: x0 + i * m, spike: i >= 3 && i <= 6 }));

    // table items
    let items = '';
    if (!por) {
      const tw = .54 * W, tx = .43 * W, tY = ty + .06 * H, th = .03 * H;
      const n = 46;
      items += `<g transform="rotate(-2.5 ${f(tx)} ${f(tY)})"><rect x="${f(tx)}" y="${f(tY)}" width="${f(tw)}" height="${f(th)}" fill="#049dc0"/>` +
        Array.from({ length: n }, (_, i) => `<line x1="${f(tx + i * tw / n)}" y1="${f(tY)}" x2="${f(tx + i * tw / n)}" y2="${f(tY + (i % 5 ? .25 : .5) * th)}" stroke="#fff" stroke-width="1"/>` + (i % 5 === 0 && i ? `<text x="${f(tx + i * tw / n)}" y="${f(tY + .86 * th)}" font-size="${f(.3 * th)}" fill="#fff" text-anchor="middle" font-family="Arial" font-weight="700">${i * 2}</text>` : '')).join('') + '</g>';
      const sx = .47 * W, sy = ty + .13 * H, swd = .085 * W, shh = .12 * H;
      items += `<rect x="${f(sx)}" y="${f(sy)}" width="${f(swd)}" height="${f(shh)}" fill="url(#knitD)" transform="rotate(-7 ${f(sx)} ${f(sy)})" filter="url(#sh)"/>`;
      items += `<rect x="${f(sx + .06 * W)}" y="${f(sy + .02 * H)}" width="${f(swd)}" height="${f(shh)}" fill="url(#knitL)" transform="rotate(5 ${f(sx)} ${f(sy)})" filter="url(#sh)"/>`;
      const pw = Math.min(.15 * W, .22 * H / 1.174), ph = pw * 1.174, px = .72 * W, py = ty + .055 * H;
      items += `<g transform="rotate(4 ${f(px + pw / 2)} ${f(py + ph / 2)})" filter="url(#sh)"><rect x="${f(px - 8)}" y="${f(py - 8)}" width="${f(pw + 16)}" height="${f(ph + 34)}" fill="#fff"/>` +
        `<image href="assets/way-lab.jpg" x="${f(px)}" y="${f(py)}" width="${f(pw)}" height="${f(ph)}" preserveAspectRatio="xMidYMid slice"/>` +
        `<text x="${f(px)}" y="${f(py + ph + 18)}" font-size="11" fill="#5d6a70" font-family="Arial">Fitting session, product lab</text></g>`;
      const qx = .56 * W, qy = ty + .27 * H;
      items += `<line x1="${f(qx)}" y1="${f(qy)}" x2="${f(qx + .12 * W)}" y2="${f(qy - .035 * H)}" stroke="#101214" stroke-width="${f(Math.max(6, .006 * W))}" stroke-linecap="round"/><line x1="${f(qx + .12 * W)}" y1="${f(qy - .035 * H)}" x2="${f(qx + .13 * W)}" y2="${f(qy - .038 * H)}" stroke="#049dc0" stroke-width="${f(Math.max(3, .003 * W))}" stroke-linecap="round"/>`;
    } else {
      const tx = .04 * W, tY = ty + .035 * H, tw = .92 * W, th = .022 * H, n = 30;
      items += `<g transform="rotate(-3 ${f(tx)} ${f(tY)})"><rect x="${f(tx)}" y="${f(tY)}" width="${f(tw)}" height="${f(th)}" fill="#049dc0"/>` + Array.from({ length: n }, (_, i) => `<line x1="${f(tx + i * tw / n)}" y1="${f(tY)}" x2="${f(tx + i * tw / n)}" y2="${f(tY + (i % 5 ? .28 : .55) * th)}" stroke="#fff"/>`).join('') + '</g>';
      items += `<rect x="${f(.66 * W)}" y="${f(ty - .01 * H)}" width="${f(.3 * W)}" height="${f(.08 * H)}" fill="url(#knitD)" transform="rotate(8 ${f(.66 * W)} ${f(ty)})" filter="url(#sh)"/>`;
    }

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs>
      <pattern id="grid" width="${f(cell)}" height="${f(cell)}" x="${f(x0)}" y="${f(yb)}" patternUnits="userSpaceOnUse"><path d="M${f(cell)},0 H0 V${f(cell)}" fill="none" stroke="#cfe6ee" stroke-width="1"/></pattern>
      <pattern id="knitD" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#1b2023"/><path d="M0,4 Q2,0 4,4 T8,4" fill="none" stroke="#3a4448" stroke-width="1.2"/></pattern>
      <pattern id="knitL" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#dcedf2"/><circle cx="4" cy="4" r="1.3" fill="#fff"/></pattern>
      <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101214" stop-opacity=".12"/><stop offset="1" stop-color="#101214" stop-opacity="0"/></linearGradient>
      <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#101214" flood-opacity=".14"/></filter>
    </defs>
    <g id="cam">
      <rect width="${W}" height="${f(Hw)}" fill="#fff"/>
      <rect id="gridR" width="${W}" height="${f(ty)}" fill="url(#grid)"/>
      <rect y="${f(ty)}" width="${W}" height="${f(Hw - ty)}" fill="#e9f2f5"/>
      <rect y="${f(ty)}" width="${W}" height="${f(.025 * H)}" fill="url(#edge)"/>
      ${items}
      <g id="axisX"><line x1="${f(x0 - .05 * aw)}" y1="${f(yb)}" x2="${f(x0)}" y2="${f(yb)}" stroke="#101214" stroke-width="${f(sw)}"/><line x1="${f(x1)}" y1="${f(yb)}" x2="${f(x1 + .05 * aw)}" y2="${f(yb)}" stroke="#101214" stroke-width="${f(sw)}"/></g>
      <line x1="${f(x0)}" y1="${f(yb)}" x2="${f(x1)}" y2="${f(yb)}" stroke="#101214" stroke-width="${f(sw)}"/>
      <g id="labels" font-family="Arial" font-size="${f(Math.max(11, .016 * aw))}" fill="#5d6a70" text-anchor="middle">${ticks.map(t => `<text x="${f(t.x)}" y="${f(yb + tl + .03 * aw)}">${t.i}</text>`).join('')}
        <text x="${f(x1 - .035 * aw)}" y="${f(yb - .035 * aw)}" fill="#049dc0" font-weight="700" text-anchor="end" font-size="${f(Math.max(12, .022 * aw))}">7.24 m</text></g>
      <g id="ticks">${ticks.map(t => `<line data-i="${t.i}" x1="${f(t.x)}" y1="${f(yb)}" x2="${f(t.x)}" y2="${f(yb + tl)}" stroke="#101214" stroke-width="${f(sw * (t.spike ? 1.6 : 1))}"/>`).join('')}</g>
      <g id="spikes" fill="#101214">${ticks.filter(t => t.spike).map(t => `<path data-x="${f(t.x)}"/>`).join('')}</g>
      <g fill="none" stroke="#101214" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round">
        <path class="draw" data-a=".20" data-b=".52" pathLength="1" d="${sole}"/>
        <line class="draw" data-a=".42" data-b=".64" pathLength="1" x1="${f(x0 + .40 * aw)}" y1="${f(yb + sh)}" x2="${f(x0 + .86 * aw)}" y2="${f(yb + sh)}" stroke-width="${f(sw * 2.6)}"/>
        <path class="draw" data-a=".30" data-b=".55" pathLength="1" d="${collar}"/>
        <path class="draw" data-a=".46" data-b=".66" pathLength="1" d="${toe}"/>
        <polyline id="stitch" points="${stitch}" stroke-dasharray="${f(sw * 3)} ${f(sw * 3)}" opacity="0"/>
        <polyline class="draw" data-a=".52" data-b=".80" pathLength="1" points="${laces}"/>
        <g id="eyelets">${eyelets.map(e => `<circle cx="${f(e[0])}" cy="${f(e[1])}" r="${f(.009 * aw)}" opacity="0" fill="#fff"/>`).join('')}</g>
      </g>
      <path id="arc" d="${arc}" fill="none" stroke="#049dc0" stroke-width="${f(sw * 2.2)}" stroke-linecap="round" pathLength="1"/>
    </g>`;
    els = {
      cam: svg.querySelector('#cam'), grid: svg.querySelector('#gridR'), labels: svg.querySelector('#labels'), axisX: svg.querySelector('#axisX'),
      ticks: [...svg.querySelectorAll('#ticks line')], spikes: [...svg.querySelectorAll('#spikes path')],
      draws: [...svg.querySelectorAll('.draw')], stitch: svg.querySelector('#stitch'),
      eyelets: [...svg.querySelectorAll('#eyelets circle')], arc: svg.querySelector('#arc')
    };
  }

  function render(p) {
    const { D, yb, sh, tl, aw } = G;
    els.cam.setAttribute('transform', `translate(0 ${f(-D * p)})`);
    els.grid.setAttribute('opacity', f(1 - k(p, .15, .6)));
    els.labels.setAttribute('opacity', f(1 - k(p, .32, .58)));
    els.axisX.setAttribute('opacity', f(1 - k(p, .3, .55)));
    els.draws.forEach(d => { const v = k(p, +d.dataset.a, +d.dataset.b); d.setAttribute('stroke-dasharray', `${v.toFixed(4)} 1`); d.setAttribute('visibility', v > .002 ? 'visible' : 'hidden'); });
    els.stitch.setAttribute('opacity', f(k(p, .32, .58)));
    els.eyelets.forEach((e, i) => e.setAttribute('opacity', f(k(p, .26 + i * .04, .36 + i * .04))));
    const g = k(p, .45, .78);
    els.ticks.forEach(t => {
      const i = +t.dataset.i, spike = i >= 3 && i <= 6;
      if (spike) t.setAttribute('y2', f(yb + tl + g * (sh - tl)));
      else t.setAttribute('opacity', f(1 - k(p, .45, .66)));
    });
    const sw = .007 * aw, sl = .032 * aw * g;
    els.spikes.forEach(s => { const x = +s.dataset.x; s.setAttribute('d', `M${f(x - sw)},${f(yb + sh)} L${f(x)},${f(yb + sh + sl)} L${f(x + sw)},${f(yb + sh)}Z`); s.setAttribute('opacity', g > .01 ? 1 : 0); });
    const a = 1 - k(p, .04, .34);
    tA.style.opacity = a; tA.style.transform = `translateY(${f(-D * p)}px)`; tA.style.visibility = a < .01 ? 'hidden' : 'visible';
    const b = k(p, .72, .98);
    tB.style.opacity = b; tB.style.transform = `translateY(${f((1 - b) * 46)}px)`; tB.style.visibility = b < .01 ? 'hidden' : 'visible';
    hint.style.opacity = 1 - k(p, 0, .08);
    dots.forEach((d, i) => d.classList.toggle('on', (p > .5) === (i === 1)));
    if (document.activeElement !== freeze) { freeze.value = Math.round(p * 100); }
    pv.value = Math.round(p * 100) + '%';
  }

  // ---------- modes
  function teardown() { if (st) { st.kill(); st = null; } if (tl) { tl.kill(); tl = null; } if (obs) { obs.kill(); obs = null; } gsap.killTweensOf(proxy); busy = false; }
  function scrubMode(start = proxy.p) {
    teardown(); mode = 'scrub'; document.body.classList.remove('jump');
    tl = gsap.timeline({ paused: true }).to(proxy, { p: 1, ease: 'none', duration: 1, onUpdate: () => render(proxy.p) });
    ScrollTrigger.refresh();
    st = ScrollTrigger.create({
      trigger: '#spacer', start: 'top top', end: 'bottom bottom', animation: tl, scrub: reduce ? true : .6,
      snap: { snapTo: [0, 1], duration: reduce ? .01 : { min: .45, max: .9 }, delay: .08, ease: 'power2.inOut' }
    });
    window.scrollTo(0, st.start + start * (st.end - st.start));
    tl.progress(start);
  }
  function jumpMode(start = proxy.p) {
    teardown(); mode = 'jump'; document.body.classList.add('jump'); window.scrollTo(0, 0);
    proxy.p = start > .5 ? 1 : 0; render(proxy.p);
    obs = Observer.create({ target: window, type: 'wheel,touch,pointer', wheelSpeed: -1, tolerance: 12, preventDefault: true,
      onUp: () => go(1), onDown: () => go(0) });
  }
  function go(t) {
    if (mode === 'scrub' && st) { window.scrollTo({ top: st.start + t * (st.end - st.start), behavior: reduce ? 'auto' : 'smooth' }); return; }
    if (mode === 'frozen') { setMode('jump'); }
    if (busy || proxy.p === t) return; busy = true;
    gsap.to(proxy, { p: t, duration: reduce ? .01 : .95, ease: 'power2.inOut', onUpdate: () => render(proxy.p), onComplete: () => { busy = false; } });
  }
  const modeBtns = [...document.querySelectorAll('[data-mode]')];
  function setMode(m, start) {
    modeBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
    (m === 'jump' ? jumpMode : scrubMode)(start);
  }
  function freezeAt(v) {         // designer freeze-frame: stops input and holds any frame
    teardown(); mode = 'frozen'; document.body.classList.add('jump');
    modeBtns.forEach(b => b.setAttribute('aria-pressed', 'false'));
    proxy.p = v; render(v);
  }
  modeBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode, mode === 'frozen' ? proxy.p : proxy.p)));
  freeze.addEventListener('input', () => freezeAt(freeze.value / 100));
  document.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => freezeAt(b.dataset.f / 100)));
  dots.forEach(d => d.addEventListener('click', () => go(+d.dataset.go)));
  addEventListener('keydown', e => {
    if (e.key === 'Escape') return closeDrawer();
    if (drawer.classList.contains('open') || mode === 'scrub' || e.target.closest('input')) return;
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(1); }
    if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(0); }
  });

  // ---------- drawer
  const drawer = document.getElementById('drawer'), scrim = document.getElementById('scrim');
  let lastFocus;
  function openDrawer() { lastFocus = document.activeElement; drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); scrim.classList.add('on'); obs && obs.disable(); document.getElementById('close').focus(); }
  function closeDrawer() { if (!drawer.classList.contains('open')) return; drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); scrim.classList.remove('on'); obs && obs.enable(); lastFocus && lastFocus.focus(); }
  document.getElementById('open').addEventListener('click', openDrawer);
  document.getElementById('close').addEventListener('click', closeDrawer);
  scrim.addEventListener('click', closeDrawer);

  // ---------- boot
  if (matchMedia('(max-width:700px)').matches) document.querySelector('.lab').open = false;
  build(); render(0);
  if (!reduce) {                     // the flight is drawn once on arrival
    els.arc.style.strokeDasharray = '1 1'; els.arc.style.strokeDashoffset = 1;
    gsap.to(els.arc, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', delay: .2 });
  }
  const startMode = new URLSearchParams(location.search).get('mode') === 'jump' ? 'jump' : 'scrub';
  const startP = parseFloat(new URLSearchParams(location.search).get('p'));
  if (!isNaN(startP)) freezeAt(clamp(startP)); else setMode(startMode, 0);
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const p = proxy.p, m = mode; build(); render(p); if (m === 'scrub') scrubMode(p); }, 150); });
})();
