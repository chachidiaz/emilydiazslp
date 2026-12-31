// The Pictionary whiteboard, shared by both screens. CJDraw.board() holds a drawing and paints it on a canvas.
// The phone adds strokes to its own board and sends them as small "ops"; the big screen applies the same ops to its board.
// Coordinates are whole numbers on a 1200 x 900 board, so a drawing looks the same at any size.
//   ['p', id, color, size, i, x, y, x, y, ...]   points of stroke `id`, starting at its point number i
//   ['c', id]                                    wipe the board (kept as an item, so Undo can bring the drawing back)
//   ['u', id]                                    undo: remove that stroke or wipe
// Applying an op twice changes nothing, so the phone can safely resend one after a dropped signal.
(function () {
  'use strict';

  var W = 1200, H = 900;
  var COLORS = ['#26201c', '#c22f3d', '#0e7a43', '#2563b8', '#eda71c', '#8a5430', '#ffffff']; // the last one is the eraser
  var NAMES = ['Black', 'Red', 'Green', 'Blue', 'Yellow', 'Brown', 'Eraser'];
  var ERASER = COLORS.length - 1;
  var SIZES = [7, 15, 32];

  function board() {
    var items = [];        // { id, color, size, pts, n } or { id, wipe, n }; n is how much of it has been painted
    var byId = {};
    var gone = {};
    var canvas = null, ctx = null;
    var playing = 0, last = 0;

    function paint(it, from, to) {
      if (it.wipe || to < 1 || !ctx) return;
      var p = it.pts;
      ctx.strokeStyle = ctx.fillStyle = COLORS[it.color];
      ctx.lineWidth = SIZES[it.size] * (it.color === ERASER ? 2.4 : 1);
      ctx.lineCap = ctx.lineJoin = 'round';
      if (to === 1) {
        ctx.beginPath();
        ctx.arc(p[0][0], p[0][1], ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      // Curve through the midpoints, so quick strokes come out round instead of jagged.
      var mid = function (k) { return k < 1 ? p[0] : [(p[k - 1][0] + p[k][0]) / 2, (p[k - 1][1] + p[k][1]) / 2]; };
      var k = Math.max(1, from);
      var at = mid(k - 1);
      ctx.beginPath();
      ctx.moveTo(at[0], at[1]);
      for (; k < to; k++) {
        at = mid(k);
        ctx.quadraticCurveTo(p[k - 1][0], p[k - 1][1], at[0], at[1]);
      }
      ctx.lineTo(p[to - 1][0], p[to - 1][1]);
      ctx.stroke();
    }

    function repaint() {
      if (!ctx) return;
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
      var start = 0;
      items.forEach(function (it, i) { if (it.wipe && it.n) start = i + 1; });
      for (var i = start; i < items.length; i++) paint(items[i], 0, items[i].n);
    }

    // Paint up to `budget` points that have not been painted yet, oldest first. Returns how many are left.
    function advance(budget) {
      var left = 0;
      items.forEach(function (it) {
        var total = it.wipe ? 1 : it.pts.length;
        if (it.n >= total) return;
        if (budget <= 0) { left += total - it.n; return; }
        var to = Math.min(total, it.n + budget);
        budget -= to - it.n;
        var from = it.n;
        it.n = to;
        if (it.wipe) repaint(); else paint(it, from, to);
        left += total - to;
      });
      return left;
    }

    // New strokes arrive in bunches; draw them over about a quarter of a second so the line looks hand drawn.
    function play(now) {
      var dt = Math.min(100, now - last);
      last = now;
      var waiting = items.reduce(function (sum, it) { return sum + (it.wipe ? 1 : it.pts.length) - it.n; }, 0);
      playing = advance(Math.ceil(Math.max(waiting * dt / 220, dt / 12))) ? requestAnimationFrame(play) : 0;
    }

    function add(op) {
      var id = op[1];
      if (gone[id]) return;
      if (op[0] === 'u') {
        gone[id] = true;
        if (!byId[id]) return;
        items.splice(items.indexOf(byId[id]), 1);
        delete byId[id];
        repaint();
      } else if (op[0] === 'c') {
        if (!byId[id]) items.push(byId[id] = { id: id, wipe: true, n: 0 });
      } else {
        var it = byId[id];
        if (!it) items.push(it = byId[id] = { id: id, color: op[2], size: op[3], pts: [], n: 0 });
        for (var k = 5, i = op[4]; k + 1 < op.length; k += 2, i++) {
          if (i <= it.pts.length) it.pts[i] = [op[k], op[k + 1]];
        }
      }
    }

    return {
      attach: function (el) {
        canvas = el;
        ctx = el ? el.getContext('2d') : null;
        advance(Infinity);
        repaint();
      },
      // smooth: draw it out over a moment (the big screen); otherwise paint it now (the phone).
      apply: function (ops, smooth) {
        ops.forEach(add);
        if (!smooth) advance(Infinity);
        else if (!playing) { last = performance.now(); playing = requestAnimationFrame(play); }
      },
      // Strokes saved before this phone reloaded go underneath what it has drawn since.
      restore: function (ops) {
        var mine = items;
        items = [];
        ops.forEach(add);
        items = items.concat(mine);
        advance(Infinity);
        repaint();
      },
      lastId: function () { return items.length ? items[items.length - 1].id : ''; },
      isBlank: function () { return !items.length || !!items[items.length - 1].wipe; },
      count: function () { return items.length; },
    };
  }

  window.CJDraw = { board: board, W: W, H: H, COLORS: COLORS, NAMES: NAMES, ERASER: ERASER, SIZES: SIZES };
})();
