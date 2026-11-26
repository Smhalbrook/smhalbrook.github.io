/* =========================================================
   Field — a quiet canvas of points that read as stars and
   as data at once. Near the observer (pointer / touch) the
   points snap to a lattice and become bits: 0s and 1s.
   Section nodes are wired into the field with faint edges.
   ========================================================= */
(function () {
  'use strict';
  var GRID = 22, RADIUS = 150;

  function Field(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.nodes = (opts && opts.nodes) || [];
    this.accent = (opts && opts.accent) || '233,180,76';
    this.reduced = false; this.running = false; this.paused = false;
    this.ptr = { x: -9999, y: -9999, tx: -9999, ty: -9999, a: 0, ta: 0 };
    this.focusNode = null;
    this.t = 0;
    var self = this;
    this._frame = function (now) { self.frame(now); };
    this.resize();
    window.addEventListener('resize', function () { self.resize(); if (!self.running) self.draw(); });
    var host = canvas.parentElement;
    host.addEventListener('pointermove', function (e) { self.point(e); });
    host.addEventListener('pointerdown', function (e) { self.point(e); });
    host.addEventListener('pointerleave', function () { self.ptr.ta = 0; });
    host.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') setTimeout(function () { self.ptr.ta = 0; }, 900); });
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
    this.measureNodes();
  };

  Field.prototype.measureNodes = function () {
    var cr = this.c.getBoundingClientRect();
    this.nodePos = this.nodes.map(function (n) {
      var d = n.querySelector('.node__dot') || n, r = d.getBoundingClientRect();
      return { el: n, x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top, name: n.getAttribute('data-node') };
    });
  };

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
      if (p.a > 0.01) {
        var dx = x - p.x, dy = y - p.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < RADIUS) f = (1 - d / RADIUS) * p.a;
      }
      if (f > 0) {
        // observation quantizes: the star drifts onto the data lattice
        var gx = Math.round(x / GRID) * GRID, gy = Math.round(y / GRID) * GRID, e = Math.min(1, f * 1.6);
        x += (gx - x) * e; y += (gy - y) * e;
        observed.push({ x: x, y: y, f: f });
      }
      if (f > 0.42) {
        ctx.fillStyle = 'rgba(' + A + ',' + (0.35 + f * 0.6).toFixed(3) + ')';
        ctx.fillText(q.bit, x, y);
      } else {
        var a = (0.18 + q.z * 0.5) * tw;
        ctx.fillStyle = f > 0 ? 'rgba(' + A + ',' + (a + f).toFixed(3) + ')' : 'rgba(232,229,221,' + a.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(x, y, q.r + f * 0.8, 0, 6.2832); ctx.fill();
      }
      q.sx = x; q.sy = y;
    }

    // edges between observed points — structure appears only where you look
    ctx.lineWidth = 0.6;
    for (var a1 = 0; a1 < observed.length; a1++) for (var b = a1 + 1; b < observed.length; b++) {
      var o1 = observed[a1], o2 = observed[b], ddx = o1.x - o2.x, ddy = o1.y - o2.y, dd = ddx * ddx + ddy * ddy;
      if (dd < 2600) { ctx.strokeStyle = 'rgba(' + A + ',' + (Math.min(o1.f, o2.f) * 0.35).toFixed(3) + ')'; ctx.beginPath(); ctx.moveTo(o1.x, o1.y); ctx.lineTo(o2.x, o2.y); ctx.stroke(); }
    }

    // nodes: faint halos, wired to their nearest stars
    if (this.nodePos) for (var n = 0; n < this.nodePos.length; n++) {
      var np = this.nodePos[n], hot = this.focusNode === np.name;
      var g = ctx.createRadialGradient(np.x, np.y, 0, np.x, np.y, hot ? 90 : 60);
      g.addColorStop(0, 'rgba(' + A + ',' + (hot ? 0.16 : 0.06) + ')'); g.addColorStop(1, 'rgba(' + A + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(np.x, np.y, hot ? 90 : 60, 0, 6.2832); ctx.fill();
      var near = nearest(this.pts, np.x, np.y, hot ? 6 : 3);
      for (var k = 0; k < near.length; k++) {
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
