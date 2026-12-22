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

  // How many more times square (category c, type t) can be played in game S. A Taboo square is one
  // whole round. Any other square is played once, or once per option in "all three" mode.
  function squaresLeft(G, S, c, t) {
    var list = G.categories[c].questions[G.types[t].id] || [];
    var used = ((S.used || {})[c + '-' + t] || []).length;
    if (!list.length) return 0;
    if (S.mode === 'all' && G.types[t].id !== 'taboo') return Math.max(0, list.length - used);
    return used ? 0 : 1;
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

  window.CJSync = { call: call, squaresLeft: squaresLeft, esc: escapeHtml, clock: clock };
})();
