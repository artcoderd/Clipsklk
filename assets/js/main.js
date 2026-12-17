/* ClipForja — interacciones de la landing */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------
     1. Ilustraciones SVG de los 12 estilos (sin videos externos)
     --------------------------------------------------------- */
  var M = {
    fig3d: '<rect x="30" y="58" width="30" height="30" rx="4" fill="#ffd2a8" stroke="#0F1222" stroke-width="2"/><rect x="26" y="90" width="38" height="34" rx="5" fill="#ff4d8d" stroke="#0F1222" stroke-width="2"/><circle cx="40" cy="72" r="3" fill="#0F1222"/><circle cx="51" cy="72" r="3" fill="#0F1222"/><path d="M40 80q5 4 11 0" stroke="#0F1222" stroke-width="2" fill="none"/>',
    cartoon: '<circle cx="45" cy="76" r="26" fill="#fde68a" stroke="#0F1222" stroke-width="2.5"/><circle cx="36" cy="70" r="7" fill="#fff" stroke="#0F1222" stroke-width="2"/><circle cx="54" cy="70" r="7" fill="#fff" stroke="#0F1222" stroke-width="2"/><circle cx="37" cy="71" r="3" fill="#0F1222"/><circle cx="53" cy="71" r="3" fill="#0F1222"/><path d="M34 86q11 9 22 0" stroke="#0F1222" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
    stick: '<path d="M10 30 45 140 80 30z" fill="rgba(255,255,255,.12)"/><circle cx="45" cy="74" r="8" fill="none" stroke="#fff" stroke-width="3"/><path d="M45 82v24M45 90l-12 8M45 90l12 -6M45 106l-9 16M45 106l9 16" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    lowpoly: '<path d="M0 120 25 70 45 100 65 55 90 110v50H0z" fill="#34d399"/><path d="M25 70 35 120 0 120zM65 55 60 115 90 110z" fill="#059669"/><path d="M65 55 58 72 72 70z" fill="#fff"/><circle cx="20" cy="36" r="9" fill="#fde047"/>',
    science: '<g transform="translate(45 78)" fill="none" stroke="#C8F03C" stroke-width="2.5"><ellipse rx="28" ry="10"/><ellipse rx="28" ry="10" transform="rotate(60)"/><ellipse rx="28" ry="10" transform="rotate(-60)"/></g><circle cx="45" cy="78" r="5" fill="#fff"/>',
    doc: '<rect x="12" y="40" width="66" height="70" rx="4" fill="rgba(255,255,255,.1)" stroke="#fff" stroke-width="1.5"/><circle cx="45" cy="64" r="11" fill="#0F1222"/><path d="M27 102q18-28 36 0z" fill="#0F1222"/><rect x="18" y="46" width="14" height="3" fill="#fde047"/>',
    board: '<rect x="8" y="36" width="74" height="78" rx="3" fill="#b45309" stroke="#0F1222" stroke-width="2"/><rect x="16" y="44" width="22" height="18" fill="#fff"/><rect x="52" y="50" width="22" height="18" fill="#fff"/><rect x="30" y="84" width="24" height="20" fill="#fff"/><path d="M27 52 63 58 42 94 27 52" stroke="#ef4444" stroke-width="1.5" fill="none"/><circle cx="27" cy="46" r="3" fill="#ef4444"/><circle cx="63" cy="52" r="3" fill="#ef4444"/><circle cx="42" cy="86" r="3" fill="#ef4444"/>',
    whatif: '<circle cx="45" cy="76" r="26" fill="#38bdf8" stroke="#0F1222" stroke-width="2"/><path d="M28 66q10-6 18 2t18-2M24 82q12 6 24-2t20 4" stroke="#22c55e" stroke-width="6" fill="none" stroke-linecap="round"/><text x="45" y="44" text-anchor="middle" font-family="Big Shoulders Display,Impact" font-weight="900" font-size="26" fill="#C8F03C">?</text>',
    map: '<path d="M8 40 32 32 58 40 82 32v84l-24 8-26-8-24 8z" fill="#fde7b0" stroke="#7c4a12" stroke-width="2"/><path d="M32 32v84M58 40v84" stroke="#7c4a12" stroke-width="1" opacity=".5"/><path d="M18 100q14-30 28-18t26-36" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="4 4" fill="none"/><path d="M68 42l6 6m0-6-6 6" stroke="#dc2626" stroke-width="2.5"/>',
    atlas: '<circle cx="45" cy="78" r="30" fill="#0ea5e9" stroke="#0F1222" stroke-width="2"/><path d="M24 64q8-4 12 4t10 2 4 10-8 8M54 54q10 2 14 12t-4 14-8 8" fill="#84cc16" stroke="#0F1222" stroke-width="1.2"/><path d="M15 78h60M45 48v60" stroke="#fff" stroke-width="1" opacity=".5"/>',
    horror: '<circle cx="64" cy="36" r="12" fill="#f1f5f9"/><path d="M20 120V86l22-20 22 20v34z" fill="#0b0b12"/><rect x="30" y="92" width="8" height="10" fill="#fde047"/><rect x="46" y="92" width="8" height="10" fill="#fde047"/><path d="M0 124q45-10 90 0v36H0z" fill="#0b0b12"/>',
    toon: '<path d="M22 112q-4-50 23-50t23 50z" fill="#a78bfa" stroke="#0F1222" stroke-width="2.5"/><circle cx="37" cy="84" r="5" fill="#fff" stroke="#0F1222" stroke-width="2"/><circle cx="53" cy="84" r="5" fill="#fff" stroke="#0F1222" stroke-width="2"/><circle cx="38" cy="85" r="2" fill="#0F1222"/><circle cx="54" cy="85" r="2" fill="#0F1222"/><path d="M36 98q9 7 18 0" stroke="#0F1222" stroke-width="2.5" fill="#ff4d8d"/>'
  };
  var STYLES = [
    ['fig3d', 'Figuras 3D', '#1e3a8a', '#60a5fa', 'Lo encontraron <b>en el ático</b>'],
    ['cartoon', 'Caricatura', '#f97316', '#fdba74', 'Nadie <b>se lo esperaba</b>'],
    ['stick', 'Stickman noir', '#0f172a', '#334155', 'Solo quedaba <b>una salida</b>'],
    ['lowpoly', 'Low-poly 3D', '#0c4a6e', '#38bdf8', 'La montaña <b>se movió</b>'],
    ['science', 'Pizarra científica', '#1f2937', '#111827', 'Esto pasa <b>en tu cuerpo</b>'],
    ['doc', 'Documental plano', '#7c2d12', '#c2410c', 'Archivo <b>clasificado</b>'],
    ['board', 'Tablero de pistas', '#292524', '#57534e', 'Las pistas <b>encajan</b>'],
    ['whatif', '¿Y si…?', '#312e81', '#6366f1', '¿Y si la Tierra <b>se parara?</b>'],
    ['map', 'Mapa de época', '#78350f', '#d97706', 'La ruta <b>prohibida</b>'],
    ['atlas', 'Atlas ilustrado', '#164e63', '#0891b2', 'El país <b>más pequeño</b>'],
    ['horror', 'Leyenda oscura', '#020617', '#1e1b4b', 'Nadie <b>volvió a entrar</b>'],
    ['toon', 'Comedia toon', '#be185d', '#f472b6', 'Lunes <b>otra vez</b>']
  ];
  function art(s, i) {
    var id = 'sg' + i + '_' + Math.random().toString(36).slice(2, 6);
    return '<svg class="art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s[2] + '"/><stop offset="1" stop-color="' + s[3] + '"/></linearGradient></defs>' +
      '<rect width="90" height="160" fill="url(#' + id + ')"/>' + M[s[0]] + '</svg>';
  }
  function styleCard(s, i) {
    var d = document.createElement('div');
    d.className = 'sty';
    d.setAttribute('role', 'button');
    d.setAttribute('tabindex', '0');
    d.setAttribute('aria-label', 'Estilo ' + s[1]);
    d.innerHTML = art(s, i) + '<span class="sc">' + s[4] + '</span><span class="pl"><svg class="ico"><use href="#i-play"/></svg></span><span class="nm">' + s[1] + '</span>';
    return d;
  }

  /* ---------------------------------------------------------
     2. Carruseles infinitos (estilos + reseñas)
     --------------------------------------------------------- */
  var R = [];
  var stylesBox = document.getElementById('styles');
  if (stylesBox) {
    var rows = [].slice.call(stylesBox.querySelectorAll('.reel-row'));
    var orders = [STYLES, STYLES.slice(6).concat(STYLES.slice(0, 6)).reverse()];
    rows.forEach(function (r, i) {
      var t = r.querySelector('.reel-track'), n = 0;
      do { orders[i].forEach(function (s) { t.appendChild(styleCard(s, n++)); }); } while (t.scrollWidth < innerWidth + 600 && n < 200);
      R.push(track(r, t));
    });
    // activar el "movimiento" del estilo al pasar o tocar
    stylesBox.addEventListener('mouseover', function (e) { var c = e.target.closest('.sty'); if (c) c.classList.add('playing'); });
    stylesBox.addEventListener('mouseout', function (e) { var c = e.target.closest('.sty'); if (c && !c.dataset.pin) c.classList.remove('playing'); });
    stylesBox.addEventListener('click', function (e) {
      var c = e.target.closest('.sty'); if (!c) return;
      var on = !c.dataset.pin;
      stylesBox.querySelectorAll('.sty[data-pin]').forEach(function (o) { delete o.dataset.pin; o.classList.remove('playing'); o.querySelector('.pl use').setAttribute('href', '#i-play'); });
      if (on) { c.dataset.pin = '1'; c.classList.add('playing'); c.querySelector('.pl use').setAttribute('href', '#i-volume'); }
      rows.forEach(function (r) { if (on && r.contains(c)) r.dataset.hold = '1'; else delete r.dataset.hold; });
    });
  }
  [].forEach.call(document.querySelectorAll('.tests-row'), function (r) {
    var t = r.querySelector('.reel-track'), base = [].slice.call(t.children), guard = 0;
    while (t.scrollWidth < innerWidth + 700 && guard++ < 30) {
      base.forEach(function (c) { var k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); t.appendChild(k); });
    }
    var o = track(r, t); o.speed = +r.dataset.speed || 0; R.push(o);
  });
  function track(r, t) {
    var o = { el: r, t: t, dir: +r.dataset.dir || -1, x: 0, hover: false, vis: false, speed: 0 };
    r.addEventListener('mouseenter', function () { o.hover = true; });
    r.addEventListener('mouseleave', function () { o.hover = false; });
    return o;
  }
  if (R.length) {
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { R.forEach(function (o) { if (o.el === e.target) o.vis = e.isIntersecting; }); });
    });
    R.forEach(function (o) { rio.observe(o.el); });
    if (!reduce) {
      var last = 0, SPEED = 38;
      (function step(ts) {
        var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        R.forEach(function (o) {
          if (o.hover || o.el.dataset.hold || !o.vis) return;
          var t = o.t, gap = parseFloat(getComputedStyle(t).columnGap) || 14, w, sp = o.speed || SPEED;
          if (o.dir < 0) {
            o.x -= sp * dt; w = t.firstElementChild.offsetWidth + gap;
            if (-o.x >= w) { t.appendChild(t.firstElementChild); o.x += w; }
          } else {
            if (o.x >= 0) { w = t.lastElementChild.offsetWidth + gap; t.insertBefore(t.lastElementChild, t.firstElementChild); o.x -= w; }
            o.x += sp * dt;
          }
          t.style.transform = 'translate3d(' + o.x.toFixed(2) + 'px,0,0)';
        });
        requestAnimationFrame(step);
      })(0);
    }
  }

  /* ---------------------------------------------------------
     3. Aparición al hacer scroll
     --------------------------------------------------------- */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });

  /* ---------------------------------------------------------
     4. Reel animado del hero (sustituye al video)
     --------------------------------------------------------- */
  var reel = document.getElementById('reel');
  if (reel) {
    var SCENES = [
      { words: ['¿Sabías', 'que', 'la', 'miel', 'nunca', 'caduca?'], hot: [3, 5],
        svg: '<defs><linearGradient id="hs1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f59e0b"/><stop offset="1" stop-color="#7c2d12"/></linearGradient></defs><rect width="90" height="160" fill="url(#hs1)"/><circle cx="45" cy="52" r="34" fill="#fde68a" opacity=".25"/><rect x="28" y="40" width="34" height="8" rx="2" fill="#78350f"/><path d="M26 48h38v40q0 8-8 8H34q-8 0-8-8z" fill="#fbbf24" stroke="#78350f" stroke-width="2"/><path d="M30 60h30" stroke="#fff" stroke-width="2" opacity=".6"/><path d="M58 30q8 4 4 12" stroke="#fde68a" stroke-width="3" fill="none" stroke-linecap="round"/>' },
      { words: ['Este', 'animal', 'tiene', 'tres', 'corazones'], hot: [3, 4],
        svg: '<defs><linearGradient id="hs2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e7490"/><stop offset="1" stop-color="#082f49"/></linearGradient></defs><rect width="90" height="160" fill="url(#hs2)"/><circle cx="20" cy="30" r="3" fill="#fff" opacity=".4"/><circle cx="70" cy="22" r="2" fill="#fff" opacity=".4"/><circle cx="62" cy="40" r="4" fill="#fff" opacity=".25"/><ellipse cx="45" cy="46" rx="20" ry="18" fill="#fb7185" stroke="#0F1222" stroke-width="2"/><path d="M28 58q-8 18-18 22M36 62q-4 16-10 26M54 62q4 16 10 26M62 58q8 18 18 22" stroke="#fb7185" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="38" cy="44" r="4" fill="#fff"/><circle cx="52" cy="44" r="4" fill="#fff"/><circle cx="39" cy="45" r="2" fill="#0F1222"/><circle cx="53" cy="45" r="2" fill="#0F1222"/>' },
      { words: ['¿Y', 'si', 'la', 'Luna', 'desapareciera', 'mañana?'], hot: [3, 4],
        svg: '<defs><linearGradient id="hs3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#4c1d95"/></linearGradient></defs><rect width="90" height="160" fill="url(#hs3)"/><circle cx="14" cy="20" r="1.5" fill="#fff"/><circle cx="76" cy="28" r="1.5" fill="#fff"/><circle cx="30" cy="70" r="1.2" fill="#fff"/><circle cx="66" cy="66" r="1.2" fill="#fff"/><circle cx="45" cy="44" r="20" fill="#e2e8f0" stroke="#0F1222" stroke-width="2"/><circle cx="38" cy="40" r="4" fill="#cbd5e1"/><circle cx="52" cy="50" r="3" fill="#cbd5e1"/><path d="M0 120q45-22 90 0v40H0z" fill="#0b0b20"/>' }
    ];
    var cap = document.getElementById('cap'), bars = reel.querySelectorAll('.bars b'), els = [];
    SCENES.forEach(function (s) {
      var d = document.createElement('div'); d.className = 'scene';
      d.innerHTML = '<svg viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + s.svg + '</svg>';
      reel.insertBefore(d, cap); els.push(d);
    });
    var DUR = 4200, si = 0, t0 = 0;
    function showScene(i) {
      els.forEach(function (e, k) { e.classList.toggle('on', k === i); });
      var s = SCENES[i];
      cap.innerHTML = s.words.map(function (w, k) { return '<span' + (s.hot.indexOf(k) > -1 ? ' class="hot"' : '') + '>' + w + '</span> '; }).join('');
      bars.forEach(function (b, k) { b.style.transform = 'scaleX(' + (k < i ? 1 : 0) + ')'; });
    }
    showScene(0);
    if (reduce) {
      cap.querySelectorAll('span').forEach(function (s) { s.classList.add('on'); });
    } else {
      (function loop(ts) {
        if (!t0) t0 = ts;
        var p = (ts - t0) / DUR;
        if (p >= 1) { si = (si + 1) % SCENES.length; t0 = ts; p = 0; showScene(si); }
        bars[si].style.transform = 'scaleX(' + p.toFixed(3) + ')';
        var spans = cap.children, n = spans.length, upto = Math.floor(p * 1.5 * n);
        for (var k = 0; k < n; k++) spans[k].classList.toggle('on', k <= upto);
        requestAnimationFrame(loop);
      })(performance.now());
    }
  }

  /* ---------------------------------------------------------
     5. Texto que se escribe solo en el hero
     --------------------------------------------------------- */
  var lines = [
    'crea un video sobre por qué la miel nunca caduca',
    'dame 5 temas de terror que estén funcionando esta semana',
    'analiza este video y haz uno con la misma estructura',
    'prepara los 7 videos de la semana en español e inglés'
  ];
  var typed = document.getElementById('typed');
  if (typed) {
    if (reduce) { typed.textContent = lines[0]; }
    else {
      var li = 0, ci = 0, del = false;
      (function tick() {
        var t = lines[li];
        if (!del) {
          ci++; typed.textContent = t.slice(0, ci);
          if (ci >= t.length) { del = true; return setTimeout(tick, 1800); }
          return setTimeout(tick, 38);
        }
        ci -= 2; typed.textContent = t.slice(0, Math.max(ci, 0));
        if (ci <= 0) { del = false; li = (li + 1) % lines.length; return setTimeout(tick, 300); }
        setTimeout(tick, 14);
      })();
    }
  }

  /* ---------------------------------------------------------
     6. Demostración "cómo funciona" (sustituye al video)
     --------------------------------------------------------- */
  var demo = document.getElementById('demo');
  if (demo) {
    var stage = document.getElementById('dStage'), cards = demo.querySelectorAll('.fcard'),
        checks = demo.querySelectorAll('#dChecks span'), out = document.getElementById('dOut'),
        STAGES = ['Buscando los videos más vistos del tema…', 'Analizando gancho, ritmo y giros…', 'Escribiendo y verificando el guion…', 'Animando y montando tu Reel…', 'Video terminado ✓'],
        timers = [], running = false;
    function setStage(i) {
      stage.innerHTML = (i < STAGES.length - 1 ? '<span class="spin"></span>' : '') + '<span>' + STAGES[i] + '</span>';
    }
    function countUp(el) {
      var to = parseFloat(el.dataset.to), small = el.querySelector('small').outerHTML, st = performance.now();
      (function f(ts) {
        var p = Math.min(1, (ts - st) / 900);
        el.innerHTML = (to * p).toFixed(1).replace('.', ',') + small;
        if (p < 1) requestAnimationFrame(f);
      })(st);
    }
    function reset() {
      timers.forEach(clearTimeout); timers = [];
      cards.forEach(function (c) { c.classList.remove('on'); c.querySelector('.vw').innerHTML = '0' + c.querySelector('.vw small').outerHTML; });
      checks.forEach(function (c) { c.classList.remove('on'); });
      out.classList.remove('on'); setStage(0);
    }
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function run() {
      reset();
      cards.forEach(function (c, i) { at(700 + i * 450, function () { c.classList.add('on'); countUp(c.querySelector('.vw')); }); });
      at(2600, function () { setStage(1); });
      at(3800, function () { setStage(2); checks[0].classList.add('on'); });
      at(4700, function () { checks[1].classList.add('on'); });
      at(5400, function () { setStage(3); checks[2].classList.add('on'); });
      at(6100, function () { checks[3].classList.add('on'); });
      at(6800, function () { checks[4].classList.add('on'); });
      at(7400, function () { setStage(4); out.classList.add('on'); });
      at(11500, function () { if (running) run(); });
    }
    if (reduce) {
      setStage(4); cards.forEach(function (c) { c.classList.add('on'); var v = c.querySelector('.vw'); v.innerHTML = v.dataset.to.replace('.', ',') + v.querySelector('small').outerHTML; });
      checks.forEach(function (c) { c.classList.add('on'); }); out.classList.add('on');
    } else {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting && !running) { running = true; run(); }
          else if (!e.isIntersecting && running) { running = false; reset(); }
        });
      }, { threshold: 0.3 }).observe(demo);
    }
  }

  /* ---------------------------------------------------------
     7. Barra fija de compra
     --------------------------------------------------------- */
  var st = document.getElementById('sticky'), hero = document.querySelector('.hero'), off = document.getElementById('oferta');
  if (st && hero && off) {
    var onScroll = function () {
      var y = window.scrollY, h = hero.offsetTop + hero.offsetHeight, o = off.getBoundingClientRect();
      st.classList.toggle('show', y > h && !(o.top < innerHeight && o.bottom > 0));
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }
})();
