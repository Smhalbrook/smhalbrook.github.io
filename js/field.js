/* =========================================================
   Field — a quiet canvas of points that read as stars and
   as data at once. Near the observer (pointer / touch) the
   points snap to a lattice and become bits: 0s and 1s.
   Section nodes are wired into the field with faint edges.
   Node positions are computed from the hero's real box so
   they never sit on the typography; the field redraws around
   that same reserved zone.
   ========================================================= */
(function () {
  'use strict';
  var GRID = 22, RADIUS = 150;
  var DOT = 11;           // matches transform: translate(-11px, -50%)
  var HERO_GAP = 28;      // breathing room around the intro block
  var NODE_GAP = 20;      // minimum space between node boxes
  var EDGE = 16;          // keep labels inside the field / viewport
  var DESKTOP = 760;

  function Field(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.nodes = (opts && opts.nodes) || [];
    this.accent = (opts && opts.accent) || '233,180,76';
    this.reduced = false; this.running = false; this.paused = false;
    this.ptr = { x: -9999, y: -9999, tx: -9999, ty: -9999, a: 0, ta: 0 };
    this.focusNode = null;
    this.t = 0;
    this.exclude = null;
    var self = this;
    this._frame = function (now) { self.frame(now); };
    this.resize();
    window.addEventListener('resize', function () { self.resize(); if (!self.running) self.draw(); });
    var host = canvas.parentElement;
    host.addEventListener('pointermove', function (e) { self.point(e); });
    host.addEventListener('pointerdown', function (e) { self.point(e); });
    host.addEventListener('pointerleave', function () { self.ptr.ta = 0; });
    host.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') setTimeout(function () { self.ptr.ta = 0; }, 900); });
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(function () { self.resize(); if (!self.running) self.draw(); });
      this._ro.observe(canvas);
      var intro = host.querySelector('.field__intro');
      if (intro) this._ro.observe(intro);
    }
  }

  Field.prototype.point = function (e) {
    var r = this.c.getBoundingClientRect();
    this.ptr.tx = e.clientX - r.left; this.ptr.ty = e.clientY - r.top; this.ptr.ta = 1;
    if (this.ptr.x < -999) { this.ptr.x = this.ptr.tx; this.ptr.y = this.ptr.ty; }
    if (this.reduced) { this.ptr.x = this.ptr.tx; this.ptr.y = this.ptr.ty; this.ptr.a = 1; this.draw(); }
  };

  Field.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = this.c.clientWidth, h = this.c.clientHeight;
    var sizeChanged = this.w !== w || this.h !== h || this.dpr !== dpr;
    if (sizeChanged) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.max(90, Math.min(340, Math.round(w * h / 4800)));
      // deterministic-ish seed so the field feels like the same sky each visit
      var seed = 7; var rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      this.pts = [];
      for (var i = 0; i < count; i++) {
        var z = 0.25 + rnd() * 0.75;
        this.pts.push({
          x: rnd() * w, y: rnd() * h, z: z,
          vx: (rnd() - 0.5) * 0.06 * z, vy: (rnd() - 0.35) * -0.05 * z,
          ph: rnd() * Math.PI * 2, bit: rnd() < 0.5 ? '0' : '1', r: 0.5 + z * 0.9
        });
      }
    }
    this.layoutNodes();
  };

  /* ---------- node layout ---------- */
  // Positions each section node in the free area around the hero, header,
  // and footer. Preferred percentages (the constellation seeds) are kept
  // when they already fit; otherwise the node is nudged into the nearest
  // clear spot so labels stay fully on-screen.
  Field.prototype.layoutNodes = function () {
    var fieldEl = this.c.parentElement;
    if (!fieldEl || !this.nodes.length) { this.measureNodes(); return; }
    var intro = fieldEl.querySelector('.field__intro');
    var status = fieldEl.querySelector('.field__status');
    var header = document.querySelector('.topbar');
    var footer = document.querySelector('.site-footer');
    var fr = fieldEl.getBoundingClientRect();
    var w = fr.width, h = fr.height;
    if (w < 2 || h < 2) { this.measureNodes(); return; }

    var headerBottom = header ? header.getBoundingClientRect().bottom - fr.top : 0;
    var footerTop = footer ? footer.getBoundingClientRect().top - fr.top : h;
    var statusTop = status ? status.getBoundingClientRect().top - fr.top : h;
    var safe = {
      left: EDGE,
      top: Math.max(EDGE, headerBottom + 10),
      right: Math.min(w - EDGE, window.innerWidth - fr.left - EDGE),
      bottom: Math.min(h - EDGE, footerTop - 10, statusTop - 10, window.innerHeight - fr.top - EDGE)
    };
    if (safe.right - safe.left < 80 || safe.bottom - safe.top < 80) {
      // extremely tight: loosen to the field itself so we can still place
      safe = { left: 8, top: Math.max(8, headerBottom), right: w - 8, bottom: h - 8 };
    }

    var hero = { left: 0, top: 0, right: 0, bottom: 0, ok: false };
    if (intro) {
      var ir = intro.getBoundingClientRect();
      hero = {
        left: ir.left - fr.left - HERO_GAP,
        top: ir.top - fr.top - HERO_GAP,
        right: ir.right - fr.left + HERO_GAP,
        bottom: ir.bottom - fr.top + HERO_GAP,
        ok: ir.width > 0 && ir.height > 0
      };
    }

    var desktop = w >= DESKTOP;
    var items = [];
    for (var i = 0; i < this.nodes.length; i++) {
      var el = this.nodes[i];
      var box = el.getBoundingClientRect();
      var nw = box.width, nh = box.height;
      var prefX = readPct(el, desktop ? '--x' : '--mx', desktop ? 0.5 : 0.3);
      var prefY = readPct(el, desktop ? '--y' : '--my', desktop ? 0.5 : 0.6);
      items.push({
        el: el,
        nw: nw,
        nh: nh,
        prefX: prefX * w,
        prefY: prefY * h,
        x: 0,
        y: 0
      });
    }

    // Place nodes that already fit at their preferred point first, so the
    // ones that need to move can orbit the existing constellation.
    var placed = [];
    for (var a = 0; a < items.length; a++) {
      var it = items[a];
      var clamped = clampToSafe(it.prefX, it.prefY, it.nw, it.nh, safe);
      if (!hitsHero(clamped.x, clamped.y, it.nw, it.nh, hero) &&
          !hitsAny(clamped.x, clamped.y, it.nw, it.nh, placed)) {
        it.x = clamped.x; it.y = clamped.y;
        placed.push(it);
      }
    }
    for (var b = 0; b < items.length; b++) {
      if (placed.indexOf(items[b]) >= 0) continue;
      var found = searchSpot(items[b], items[b].prefX, items[b].prefY, safe, hero, placed);
      items[b].x = found.x; items[b].y = found.y;
      placed.push(items[b]);
    }

    separate(items, safe, hero);

    for (var p = 0; p < items.length; p++) {
      items[p].el.style.left = Math.round(items[p].x) + 'px';
      items[p].el.style.top = Math.round(items[p].y) + 'px';
    }

    this.measureNodes();
    this.updateExclude(fieldEl, intro);
  };

  Field.prototype.updateExclude = function (fieldEl, intro) {
    if (!intro) { this.exclude = null; return; }
    var ir = intro.getBoundingClientRect();
    var cr = this.c.getBoundingClientRect();
    var pad = 8;
    this.exclude = {
      left: ir.left - cr.left - pad,
      top: ir.top - cr.top - pad,
      right: ir.right - cr.left + pad,
      bottom: ir.bottom - cr.top + pad
    };
  };

  Field.prototype.measureNodes = function () {
    var cr = this.c.getBoundingClientRect();
    this.nodePos = this.nodes.map(function (n) {
      var d = n.querySelector('.node__dot') || n, r = d.getBoundingClientRect();
      return { el: n, x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top, name: n.getAttribute('data-node') };
    });
  };

  function readPct(el, prop, fallback) {
    var raw = (el.style && el.style.getPropertyValue(prop)) || '';
    if (!raw) {
      try { raw = getComputedStyle(el).getPropertyValue(prop) || ''; } catch (e) { raw = ''; }
    }
    var n = parseFloat(raw);
    return isFinite(n) ? n / 100 : fallback;
  }

  function nodeRect(cx, cy, nw, nh) {
    return { left: cx - DOT, top: cy - nh / 2, right: cx - DOT + nw, bottom: cy + nh / 2 };
  }

  function overlaps(a, b, pad) {
    pad = pad || 0;
    return a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
  }

  function hitsHero(cx, cy, nw, nh, hero) {
    if (!hero || !hero.ok) return false;
    return overlaps(nodeRect(cx, cy, nw, nh), hero, 0);
  }

  function hitsAny(cx, cy, nw, nh, others) {
    var r = nodeRect(cx, cy, nw, nh);
    for (var i = 0; i < others.length; i++) {
      var o = others[i];
      if (overlaps(r, nodeRect(o.x, o.y, o.nw, o.nh), NODE_GAP)) return true;
    }
    return false;
  }

  function clampToSafe(cx, cy, nw, nh, safe) {
    var minX = safe.left + DOT;
    var maxX = safe.right - (nw - DOT);
    var minY = safe.top + nh / 2;
    var maxY = safe.bottom - nh / 2;
    if (maxX < minX) cx = (safe.left + safe.right) / 2;
    else cx = Math.max(minX, Math.min(maxX, cx));
    if (maxY < minY) cy = (safe.top + safe.bottom) / 2;
    else cy = Math.max(minY, Math.min(maxY, cy));
    return { x: cx, y: cy };
  }

  function searchSpot(item, prefX, prefY, safe, hero, others) {
    var best = clampToSafe(prefX, prefY, item.nw, item.nh, safe);
    var bestScore = -Infinity;
    var step = 16;
    var minX = safe.left + DOT;
    var maxX = safe.right - (item.nw - DOT);
    var minY = safe.top + item.nh / 2;
    var maxY = safe.bottom - item.nh / 2;
    if (maxX < minX) { minX = (safe.left + safe.right) / 2; maxX = minX; }
    if (maxY < minY) { minY = (safe.top + safe.bottom) / 2; maxY = minY; }

    function consider(x, y) {
      x = Math.max(minX, Math.min(maxX, x));
      y = Math.max(minY, Math.min(maxY, y));
      if (hitsHero(x, y, item.nw, item.nh, hero)) return;
      var dx = x - prefX, dy = y - prefY;
      var dPref = Math.sqrt(dx * dx + dy * dy);
      var minOther = 240;
      var clash = false;
      var r = nodeRect(x, y, item.nw, item.nh);
      for (var i = 0; i < others.length; i++) {
        var o = others[i];
        var or = nodeRect(o.x, o.y, o.nw, o.nh);
        var ox = o.x - x, oy = o.y - y;
        var d = Math.sqrt(ox * ox + oy * oy);
        if (d < minOther) minOther = d;
        if (overlaps(r, or, NODE_GAP)) clash = true;
      }
      var score = -dPref * 1.35 + minOther * 0.55;
      if (clash) score -= 10000;
      if (score > bestScore) { bestScore = score; best = { x: x, y: y }; }
    }

    // Bias the first candidates toward "just past the hero, same height"
    // so a blocked left-side node slides into the adjacent free column
    // and keeps the constellation's shape.
    if (hero && hero.ok) {
      consider(hero.right + DOT, prefY);
      consider(hero.right + DOT + 36, prefY);
      consider(prefX, hero.bottom + item.nh / 2);
      consider((hero.right + safe.right) / 2, prefY);
      consider((safe.left + safe.right) / 2, hero.bottom + item.nh / 2);
    }
    for (var y = minY; y <= maxY; y += step) {
      for (var x = minX; x <= maxX; x += step) consider(x, y);
    }
    // one last look at the exact preferred point, clamped
    consider(prefX, prefY);
    if (bestScore === -Infinity) {
      // everything collided with the hero (very tight); sit in the
      // largest remaining strip, even if cramped
      if (hero && hero.ok && safe.right - hero.right >= item.nw * 0.5) {
        best = clampToSafe(hero.right + DOT, prefY, item.nw, item.nh, safe);
      } else if (hero && hero.ok) {
        best = clampToSafe(prefX, hero.bottom + item.nh / 2, item.nw, item.nh, safe);
      }
    }
    return best;
  }

  function separate(items, safe, hero) {
    for (var iter = 0; iter < 48; iter++) {
      var moved = false;
      for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) {
        var a = items[i], b = items[j];
        var ra = nodeRect(a.x, a.y, a.nw, a.nh);
        var rb = nodeRect(b.x, b.y, b.nw, b.nh);
        if (!overlaps(ra, rb, NODE_GAP)) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 0.001;
        var push = 6;
        var ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        var ca = clampToSafe(a.x, a.y, a.nw, a.nh, safe);
        var cb = clampToSafe(b.x, b.y, b.nw, b.nh, safe);
        // don't push someone back onto the hero if we can help it
        if (!hitsHero(ca.x, ca.y, a.nw, a.nh, hero)) { a.x = ca.x; a.y = ca.y; }
        else { var fa = searchSpot(a, ca.x, ca.y, safe, hero, items.filter(function (o) { return o !== a; })); a.x = fa.x; a.y = fa.y; }
        if (!hitsHero(cb.x, cb.y, b.nw, b.nh, hero)) { b.x = cb.x; b.y = cb.y; }
        else { var fb = searchSpot(b, cb.x, cb.y, safe, hero, items.filter(function (o) { return o !== b; })); b.x = fb.x; b.y = fb.y; }
        moved = true;
      }
      if (!moved) break;
    }
  }

  function inExclude(ex, x, y) {
    return ex && x >= ex.left && x <= ex.right && y >= ex.top && y <= ex.bottom;
  }

  function segHitsRect(x1, y1, x2, y2, r) {
    if (!r) return false;
    if (inExclude(r, x1, y1) || inExclude(r, x2, y2)) return true;
    // Liang–Barsky against the exclude rect
    var dx = x2 - x1, dy = y2 - y1;
    var p = [-dx, dx, -dy, dy];
    var q = [x1 - r.left, r.right - x1, y1 - r.top, r.bottom - y1];
    var u1 = 0, u2 = 1;
    for (var i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; }
      else {
        var t = q[i] / p[i];
        if (p[i] < 0) { if (t > u2) return false; if (t > u1) u1 = t; }
        else { if (t < u1) return false; if (t < u2) u2 = t; }
      }
    }
    return u1 < u2 && u1 < 1 && u2 > 0;
  }

  Field.prototype.start = function () { if (this.running || this.reduced) return; this.running = true; requestAnimationFrame(this._frame); };
  Field.prototype.stop = function () { this.running = false; };
  Field.prototype.setPaused = function (p) { this.paused = p; if (!p && !this.reduced) this.start(); };
  Field.prototype.setReduced = function (v) { this.reduced = v; if (v) { this.stop(); this.draw(); } else this.start(); };
  Field.prototype.setFocusNode = function (name) { this.focusNode = name; if (!this.running) this.draw(); };

  Field.prototype.frame = function (now) {
    if (!this.running) return;
    if (this.paused || document.hidden) { this.running = false; return; }
    this.t = now / 1000;
    var p = this.ptr;
    p.x += (p.tx - p.x) * 0.12; p.y += (p.ty - p.y) * 0.12; p.a += (p.ta - p.a) * 0.06;
    for (var i = 0; i < this.pts.length; i++) {
      var q = this.pts[i];
      q.x += q.vx; q.y += q.vy;
      if (q.x < -10) q.x = this.w + 10; else if (q.x > this.w + 10) q.x = -10;
      if (q.y < -10) q.y = this.h + 10; else if (q.y > this.h + 10) q.y = -10;
    }
    this.draw();
    requestAnimationFrame(this._frame);
  };

  Field.prototype.draw = function () {
    var ctx = this.ctx, w = this.w, h = this.h, A = this.accent, p = this.ptr, t = this.t;
    var ex = this.exclude;
    ctx.clearRect(0, 0, w, h);
    if (this.nodes.length && (!this.nodePos || !this.nodePos.length || this.nodePos[0].x === 0)) this.measureNodes();
    var px = this.reduced ? 0 : (p.x - w / 2) / w, py = this.reduced ? 0 : (p.y - h / 2) / h;
    var observed = [];
    ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    for (var i = 0; i < this.pts.length; i++) {
      var q = this.pts[i];
      var x = q.x - px * 14 * q.z * p.a, y = q.y - py * 14 * q.z * p.a;   // gentle parallax toward the observer
      var tw = this.reduced ? 0.8 : 0.62 + 0.38 * Math.sin(t * (0.4 + q.z * 0.6) + q.ph);
      var f = 0;
      var reserved = inExclude(ex, x, y);
      if (!reserved && p.a > 0.01) {
        var dx = x - p.x, dy = y - p.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < RADIUS) f = (1 - d / RADIUS) * p.a;
      }
      if (f > 0) {
        // observation quantizes: the star drifts onto the data lattice
        var gx = Math.round(x / GRID) * GRID, gy = Math.round(y / GRID) * GRID, e = Math.min(1, f * 1.6);
        x += (gx - x) * e; y += (gy - y) * e;
        observed.push({ x: x, y: y, f: f });
      }
      if (reserved) {
        // keep a whisper of the field under the typography, never bits
        var ra = (0.18 + q.z * 0.5) * tw * 0.28;
        ctx.fillStyle = 'rgba(232,229,221,' + ra.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(x, y, q.r * 0.8, 0, 6.2832); ctx.fill();
      } else if (f > 0.42) {
        ctx.fillStyle = 'rgba(' + A + ',' + (0.35 + f * 0.6).toFixed(3) + ')';
        ctx.fillText(q.bit, x, y);
      } else {
        var a = (0.18 + q.z * 0.5) * tw;
        ctx.fillStyle = f > 0 ? 'rgba(' + A + ',' + (a + f).toFixed(3) + ')' : 'rgba(232,229,221,' + a.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(x, y, q.r + f * 0.8, 0, 6.2832); ctx.fill();
      }
    q.sx = x; q.sy = y;
    }

    // edges between observed points — structure appears only where you look,
    // and never cuts across the hero text
    ctx.lineWidth = 0.6;
    for (var a1 = 0; a1 < observed.length; a1++) for (var b = a1 + 1; b < observed.length; b++) {
      var o1 = observed[a1], o2 = observed[b], ddx = o1.x - o2.x, ddy = o1.y - o2.y, dd = ddx * ddx + ddy * ddy;
      if (dd < 2600 && !segHitsRect(o1.x, o1.y, o2.x, o2.y, ex)) {
        ctx.strokeStyle = 'rgba(' + A + ',' + (Math.min(o1.f, o2.f) * 0.35).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(o1.x, o1.y); ctx.lineTo(o2.x, o2.y); ctx.stroke();
      }
    }

    // nodes: faint halos, wired to their nearest stars
    if (this.nodePos) for (var n = 0; n < this.nodePos.length; n++) {
      var np = this.nodePos[n], hot = this.focusNode === np.name;
      var g = ctx.createRadialGradient(np.x, np.y, 0, np.x, np.y, hot ? 90 : 60);
      g.addColorStop(0, 'rgba(' + A + ',' + (hot ? 0.16 : 0.06) + ')'); g.addColorStop(1, 'rgba(' + A + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(np.x, np.y, hot ? 90 : 60, 0, 6.2832); ctx.fill();
      var near = nearest(this.pts, np.x, np.y, hot ? 6 : 3);
      for (var k = 0; k < near.length; k++) {
        if (segHitsRect(np.x, np.y, near[k].sx, near[k].sy, ex)) continue;
        ctx.strokeStyle = hot ? 'rgba(' + A + ',' + (0.4 - k * 0.05).toFixed(3) + ')' : 'rgba(232,229,221,0.07)';
        ctx.lineWidth = hot ? 0.8 : 0.5;
        ctx.beginPath(); ctx.moveTo(np.x, np.y); ctx.lineTo(near[k].sx, near[k].sy); ctx.stroke();
      }
    }
  };

  function nearest(pts, x, y, k) {
    var best = [];
    for (var i = 0; i < pts.length; i++) {
      var q = pts[i], dx = q.sx - x, dy = q.sy - y, d = dx * dx + dy * dy;
      if (d < 400 || d > 90000) continue;
      if (best.length < k || d < best[best.length - 1].d) {
        best.push({ d: d, sx: q.sx, sy: q.sy }); best.sort(function (a, b) { return a.d - b.d; }); if (best.length > k) best.pop();
      }
    }
    return best;
  }

  window.Field = Field;
})();
