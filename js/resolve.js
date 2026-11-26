/* =========================================================
   Resolve — text starts as encoded noise and collapses into
   meaning when observed (hover, focus, tap, or attention).
   The real text is always in the DOM for assistive tech,
   search engines, and no-JS readers; only the visual layer
   is encoded. Once observed, it stays real.
   Usage: <h3 data-resolve>Title</h3>  ·  data-resolve="soft"
          for longer text (resolves faster, quieter noise).
   ========================================================= */
(function () {
  'use strict';
  var BITS = '01';
  var GLYPHS = '01010101<>/\\{}[]#%&*+=:;·';
  var reduced = false;

  function noiseChar() { return Math.random() < 0.55 ? BITS[(Math.random() * 2) | 0] : GLYPHS[(Math.random() * GLYPHS.length) | 0]; }
  function encode(text) {
    var out = '';
    for (var i = 0; i < text.length; i++) out += /\s/.test(text[i]) ? text[i] : noiseChar();
    return out;
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function prepare(el) {
    if (el.__rs) return el.__rs;
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    var real = document.createElement('span'); real.className = 'sr-only'; real.textContent = text;
    var vis = document.createElement('span'); vis.className = 'rs'; vis.setAttribute('aria-hidden', 'true');
    el.textContent = ''; el.appendChild(real); el.appendChild(vis);
    var st = { text: text, vis: vis, state: 'noise', soft: el.getAttribute('data-resolve') === 'soft' };
    el.__rs = st;
    if (reduced) { vis.textContent = text; st.state = 'real'; }
    else { vis.textContent = encode(text); el.classList.add('is-noise'); }
    return st;
  }

  function resolve(el, opts) {
    var st = prepare(el);
    if (st.state !== 'noise') return;
    el.classList.remove('is-noise');
    if (reduced || (opts && opts.instant)) { st.vis.textContent = st.text; st.state = 'real'; el.classList.add('is-real'); return; }
    st.state = 'resolving'; el.classList.add('is-resolving');
    var n = st.text.length;
    var dur = st.soft ? Math.min(700, 220 + n * 3) : Math.min(900, 260 + n * 30);
    var t0 = performance.now(), last = 0;
    (function frame(now) {
      if (st.state !== 'resolving') return;
      var p = Math.min(1, (now - t0) / dur);
      if (now - last > 34 || p === 1) {
        last = now;
        var front = Math.floor(easeOut(p) * n);
        var head = st.text.slice(0, front), tail = st.text.slice(front);
        st.vis.innerHTML = esc(head) + (tail ? '<span class="rs-n">' + esc(encode(tail.slice(0, 3))) + '</span>' + esc(encode(tail.slice(3))) : '');
      }
      if (p < 1) requestAnimationFrame(frame);
      else { st.vis.textContent = st.text; st.state = 'real'; el.classList.remove('is-resolving'); el.classList.add('is-real'); }
    })(t0);
  }
  function easeOut(p) { return 1 - Math.pow(1 - p, 2); }

  function resolveWithin(root, opts) {
    var els = root.querySelectorAll('[data-resolve]');
    for (var i = 0; i < els.length; i++) {
      (function (el, i) {
        if (opts && opts.stagger && !reduced) setTimeout(function () { resolve(el); }, i * opts.stagger);
        else resolve(el, opts);
      })(els[i], i);
    }
  }

  /* Idle shimmer: unobserved bits flicker slightly, so they read as live data. */
  var shimmerTimer = null;
  function shimmer() {
    clearInterval(shimmerTimer);
    if (reduced) return;
    shimmerTimer = setInterval(function () {
      if (document.hidden) return;
      var els = document.querySelectorAll('[data-resolve].is-noise');
      for (var i = 0; i < els.length; i++) {
        var st = els[i].__rs; if (!st || st.soft) continue;
        var chars = st.vis.textContent.split('');
        var k = (Math.random() * chars.length) | 0;
        if (!/\s/.test(chars[k])) { chars[k] = noiseChar(); st.vis.textContent = chars.join(''); }
      }
    }, 260);
  }

  /* An element with [data-observe] resolves its contents when observed:
     pointer enter, focus inside, tap, or remaining in view for a moment
     (so nothing ever stays hidden for someone who just reads). */
  function bindObservers(root) {
    var groups = root.querySelectorAll('[data-observe]');
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var g = e.target;
        if (e.isIntersecting && e.intersectionRatio > 0.35) {
          g.__dwell = setTimeout(function () { observe(g); }, 1400);
        } else clearTimeout(g.__dwell);
      });
    }, { threshold: [0, 0.35, 0.6] }) : null;
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      ['pointerenter', 'focusin', 'click', 'touchstart'].forEach(function (ev) {
        g.addEventListener(ev, function () { observe(this); }, { passive: true });
      });
      g.addEventListener('toggle', function () { observe(this); }, true);
      if (io) io.observe(g); else observe(g);
    }
  }
  function observe(g) {
    if (g.__observed) return;
    g.__observed = true; g.classList.add('is-observed');
    resolveWithin(g, { stagger: 140 });
  }

  function init(root) {
    root = root || document;
    var els = root.querySelectorAll('[data-resolve]');
    for (var i = 0; i < els.length; i++) prepare(els[i]);
    bindObservers(root);
    shimmer();
  }

  function setReduced(v) {
    reduced = !!v;
    if (reduced) {
      var els = document.querySelectorAll('[data-resolve]');
      for (var i = 0; i < els.length; i++) { var st = prepare(els[i]); st.state = 'noise'; resolve(els[i], { instant: true }); }
    }
    shimmer();
  }

  window.Resolve = { init: init, resolve: resolve, resolveWithin: resolveWithin, observe: observe, setReduced: setReduced };
})();
