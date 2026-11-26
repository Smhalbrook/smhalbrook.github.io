/* =========================================================
   App — wires the components together: hash routing between
   the field and its sections, focus management, keyboard,
   and the reduced-motion toggle.
   ========================================================= */
(function () {
  'use strict';
  var root = document.documentElement;
  var panels = Array.prototype.slice.call(document.querySelectorAll('[data-panel]'));
  var nodes = Array.prototype.slice.call(document.querySelectorAll('.node'));
  var fieldEl = document.getElementById('field');
  var footer = document.querySelector('.site-footer');
  var toggle = document.querySelector('.motion-toggle');
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var field = null, current = null, lastNode = null;

  function isReduced() {
    var m = root.getAttribute('data-motion');
    return m ? m === 'reduced' : mq.matches;
  }

  /* ---------- components ---------- */
  Resolve.setReduced(isReduced());
  Resolve.init(document);
  Dashboard.init(document);
  var canvas = document.querySelector('.field__canvas');
  if (canvas && canvas.getContext) {
    field = new Field(canvas, { nodes: nodes });
    field.setReduced(isReduced());
    if (!isReduced()) field.start();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { field.measureNodes(); if (isReduced()) field.draw(); });
  }
  var yr = document.querySelector('[data-year]'); if (yr) yr.textContent = new Date().getFullYear();

  /* ---------- nodes: observe to resolve ---------- */
  nodes.forEach(function (n) {
    var label = n.querySelector('[data-resolve]');
    var on = function () { Resolve.resolve(label); n.classList.add('is-observed'); if (field) field.setFocusNode(n.getAttribute('data-node')); };
    var off = function () { if (field) field.setFocusNode(null); };
    n.addEventListener('pointerenter', on); n.addEventListener('focus', on);
    n.addEventListener('pointerleave', off); n.addEventListener('blur', off);
    n.addEventListener('click', function () { lastNode = n; });
  });
  // If nobody observes them, the nodes come into being on their own — mystery, never hiddenness.
  setTimeout(function () {
    nodes.forEach(function (n, i) { setTimeout(function () { Resolve.resolve(n.querySelector('[data-resolve]')); }, i * 380); });
  }, 2600);

  /* ---------- routing ---------- */
  function setInert(el, v) { if (!el) return; if (v) { el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true'); } else { el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); } }

  function route() {
    var id = (location.hash || '').slice(1);
    var target = id && document.getElementById(id);
    var panel = target && target.hasAttribute('data-panel') ? target : null;
    // deep links like #project-signal-from-noise open their section and the card
    if (!panel && target && target.closest) panel = target.closest('[data-panel]');
    open(panel, target);
  }

  function open(panel, target) {
    if (panel === current && !target) return;
    panels.forEach(function (p) {
      var on = p === panel;
      p.classList.toggle('is-open', on);
      setInert(p, !on);
    });
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      if (panel && a.getAttribute('data-nav') === panel.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    root.classList.toggle('has-panel', !!panel);
    setInert(fieldEl, !!panel); setInert(footer, !!panel);
    if (field) field.setPaused(!!panel);

    if (panel) {
      var heading = panel.querySelector('.panel__title');
      Resolve.resolve(heading);
      if (target && target !== panel) {
        var d = target.querySelector('details'); if (d) d.open = true;
        Resolve.observe(target);
        setTimeout(function () { target.scrollIntoView({ block: 'start' }); }, 30);
      } else panel.scrollTop = 0;
      setTimeout(function () { (target && target !== panel ? target.querySelector('summary') || heading : heading).focus({ preventScroll: !!(target && target !== panel) }); }, 20);
      document.title = panel.querySelector('.panel__title .sr-only').textContent + ' — Stephanie Halbrook';
    } else if (current) {
      document.title = 'Stephanie Halbrook — it from bit';
      window.scrollTo(0, 0);
      var back = lastNode || document.querySelector('.node[data-node="' + current.id + '"]');
      if (back) back.focus({ preventScroll: true });
    }
    current = panel;
  }

  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && current) {
      e.preventDefault();
      location.hash = 'field';
    }
  });
  // field nodes: arrow keys move between nodes
  document.querySelector('.nodes').addEventListener('keydown', function (e) {
    var i = nodes.indexOf(document.activeElement); if (i < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); nodes[(i + 1) % nodes.length].focus(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); nodes[(i - 1 + nodes.length) % nodes.length].focus(); }
  });
  route();

  /* ---------- reduced-motion toggle ---------- */
  function syncToggle() {
    var r = isReduced();
    toggle.setAttribute('aria-pressed', String(r));
    toggle.querySelector('.motion-toggle__label').textContent = r ? 'Motion off' : 'Reduce motion';
    toggle.setAttribute('aria-label', r ? 'Reduced motion is on. Turn motion back on' : 'Reduce motion');
  }
  function applyMotion() {
    var r = isReduced();
    Resolve.setReduced(r);
    if (field) { field.setReduced(r); if (!r && current) field.setPaused(true); }
    syncToggle();
  }
  toggle.hidden = false;
  toggle.addEventListener('click', function () {
    var next = isReduced() ? 'full' : 'reduced';
    root.setAttribute('data-motion', next);
    try { localStorage.setItem('ifb-motion', next); } catch (e) {}
    applyMotion();
  });
  if (mq.addEventListener) mq.addEventListener('change', function () { if (!localStorage.getItem('ifb-motion')) { root.removeAttribute('data-motion'); applyMotion(); } });
  syncToggle();
})();
