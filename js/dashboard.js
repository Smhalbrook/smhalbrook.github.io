/* =========================================================
   Dashboard container — a frame any chart or embed drops into.
   <figure class="dashboard" data-embed="plotly">  + JSON data
   <figure class="dashboard" data-embed="iframe" data-src="…">
   Renderers load lazily, only when the container is seen.
   The data table inside is always present as a fallback.
   Add a renderer: Dashboard.register('name', function (fig, data) {…})
   ========================================================= */
(function () {
  'use strict';
  var PLOTLY_SRC = 'https://cdn.plot.ly/plotly-2.35.2.min.js';
  var renderers = {}, plotlyPromise = null;

  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function loadPlotly() {
    if (window.Plotly) return Promise.resolve(window.Plotly);
    if (!plotlyPromise) plotlyPromise = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = PLOTLY_SRC; s.async = true;
      s.onload = function () { res(window.Plotly); }; s.onerror = function () { plotlyPromise = null; rej(new Error('Plotly failed to load')); };
      document.head.appendChild(s);
    });
    return plotlyPromise;
  }

  renderers.plotly = function (fig, data) {
    var mount = fig.querySelector('.dashboard__mount');
    return loadPlotly().then(function (Plotly) {
      var accent = css('--accent'), muted = css('--muted'), line = css('--line'), text = css('--text');
      var traces = data.series.map(function (s) {
        var isLine = s.style === 'line';
        return {
          x: data.x, y: s.y, name: s.name, type: 'scatter', mode: isLine ? 'lines' : 'markers',
          line: { color: accent, width: 2.5, shape: 'spline', smoothing: 0.6 },
          marker: { color: isLine ? accent : muted, size: 7, opacity: 0.7 },
          connectgaps: false, hovertemplate: '%{x}: %{y}<extra>' + s.name + '</extra>'
        };
      });
      fig.classList.add('is-live');
      mount.removeAttribute('aria-hidden');
      mount.setAttribute('role', 'img');
      mount.setAttribute('aria-label', (fig.querySelector('.dashboard__title') || {}).textContent + ' — chart of example data; the same values are in the table below.');
      Plotly.newPlot(mount, traces, {
        paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
        font: { family: css('--font-mono'), color: muted, size: 11 },
        margin: { l: 36, r: 8, t: 8, b: 32 },
        xaxis: { gridcolor: 'rgba(0,0,0,0)', linecolor: line, tickfont: { size: 10 } },
        yaxis: { gridcolor: line, zeroline: false, tickfont: { size: 10 } },
        legend: { orientation: 'h', y: -0.18, font: { color: text, size: 10 } },
        hoverlabel: { bgcolor: '#0d0f13', bordercolor: accent, font: { family: css('--font-mono'), color: text } },
        showlegend: true
      }, { responsive: true, displayModeBar: false });
    });
  };

  renderers.iframe = function (fig) {
    var mount = fig.querySelector('.dashboard__mount'), src = fig.getAttribute('data-src');
    if (!src) return Promise.reject(new Error('no data-src'));
    var f = document.createElement('iframe'); f.className = 'embed'; f.src = src; f.loading = 'lazy';
    f.title = (fig.querySelector('.dashboard__title') || {}).textContent || 'Embedded dashboard';
    mount.removeAttribute('aria-hidden'); mount.appendChild(f); fig.classList.add('is-live');
    return Promise.resolve();
  };

  function render(fig) {
    if (fig.__rendered) return; fig.__rendered = true;
    var type = fig.getAttribute('data-embed'), fn = renderers[type];
    var json = fig.querySelector('.dashboard__data'), data = null;
    try { data = json ? JSON.parse(json.textContent) : null; } catch (e) {}
    if (!fn) return;
    Promise.resolve().then(function () { return fn(fig, data); }).catch(function () {
      fig.classList.remove('is-live');
      var note = document.createElement('p'); note.className = 'dashboard__note';
      note.textContent = 'The live chart could not load (offline?). The data is in the table below.';
      fig.querySelector('.dashboard__mount').appendChild(note);
      var t = fig.querySelector('.dashboard__table'); if (t) t.open = true;
    });
  }

  function init(root) {
    var figs = (root || document).querySelectorAll('.dashboard[data-embed]');
    if (!('IntersectionObserver' in window)) { Array.prototype.forEach.call(figs, render); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); render(e.target); } });
    }, { rootMargin: '120px' });
    Array.prototype.forEach.call(figs, function (f) { io.observe(f); });
  }

  window.Dashboard = { init: init, register: function (n, fn) { renderers[n] = fn; }, render: render };
})();
