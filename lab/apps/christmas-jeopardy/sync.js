// Talks to api.php for both screens. Works from /apps/christmas-jeopardy/ and from /play/ below it.
(function () {
  'use strict';
  var base = new URL('api.php', document.currentScript.src).href;

  // Resolves with the server's JSON. Rejects with an Error whose .status is the HTTP code
  // (0 when the server could not be reached at all).
  function call(action, opts) {
    opts = opts || {};
    var url = new URL(base);
    url.searchParams.set('a', action);
    Object.keys(opts.params || {}).forEach(function (k) { url.searchParams.set(k, opts.params[k]); });
    var init = { method: opts.body ? 'POST' : (opts.method || 'GET'), cache: 'no-store' };
    if (opts.body) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(opts.body);
    }
    return fetch(url, init).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || 'The server had a problem.');
          err.status = res.status;
          throw err;
        }
        return data;
      });
    }, function () {
      var err = new Error('Can’t reach the server.');
      err.status = 0;
      throw err;
    });
  }

  // The question type on square (category c, row t). A category can swap a row's type for another
  // (`swap` in questions.js: the type to play, and which of its lists to use); the square keeps the
  // row's points.
  function square(G, c, t) {
    var row = G.types[t];
    var swap = (G.categories[c].swap || {})[row.id];
    if (!swap) return row;
    var ty = G.types.filter(function (x) { return x.id === swap.type; })[0];
    return Object.assign({}, ty, { points: row.points });
  }

  function options(G, c, t) {
    var row = G.types[t].id;
    var swap = (G.categories[c].swap || {})[row];
    return bank(G, c, swap ? swap.list : row);
  }

  // One of a category's question lists, by name.
  function bank(G, c, list) {
    return G.categories[c].questions[list] || [];
  }

  // How many times a square can be played: once, or up to three times in "all three" mode.
  // A round (Taboo, Bad Description) is always played once.
  function plays(G, S, c, t) {
    var n = options(G, c, t).length;
    return S.mode === 'all' && !square(G, c, t).round ? Math.min(3, n) : Math.min(1, n);
  }

  function squaresLeft(G, S, c, t) {
    return Math.max(0, plays(G, S, c, t) - ((S.used || {})[c + '-' + t] || []).length);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function clock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  window.CJSync = { call: call, square: square, options: options, bank: bank, plays: plays, squaresLeft: squaresLeft, esc: escapeHtml, clock: clock };
})();
