// Christmas Jeopardy, player screen (a phone). It joins a game with the 4-letter code, reads the
// game from the server about once a second, and shows what the person playing needs: the board to
// pick from, the question, and for Taboo, Charades and Pictionary the answer the big
// screen keeps hidden. Trivia, Bad Description and Word Scramble never show it here. In Pictionary it is also the whiteboard.
(function () {
  'use strict';

  var G = window.CJ_GAME;
  var Sync = window.CJSync;
  var esc = Sync.esc;
  var app = document.getElementById('app');
  var CODE_KEY = 'cj-player-code';

  var code = '';
  var cid = Math.random().toString(36).slice(2, 12);
  var st = null;          // the game, as the gameplay screen last sent it
  var rev = -1;
  var offline = false;
  var joinError = '';
  var timer = null;       // { left, running, at } measured against this phone's clock
  var ui = { key: '', shown: false, confirm: null, picking: 0, tbKey: '', tbPos: 0 };

  var type = function (c, t) { return Sync.square(G, c, t); };
  var options = function (c, t) { return Sync.options(G, c, t); };
  var teamName = function (i) { return (st.teams[i].name || '').trim() || 'Team ' + (i + 1); };

  // ---------- joining ----------

  function cleanCode(v) { return String(v || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); }

  function join(next) {
    code = cleanCode(next);
    if (code.length !== 4) { joinError = 'The code is 4 letters. It’s on the big screen.'; code = ''; return render(); }
    joinError = '';
    st = null;
    rev = -1;
    try { localStorage.setItem(CODE_KEY, code); } catch (e) { /* fine */ }
    history.replaceState(null, '', '?room=' + code);
    keepAwake();
    render();
    poll();
  }

  function leave(message) {
    code = '';
    st = null;
    joinError = message || '';
    history.replaceState(null, '', location.pathname);
    render();
  }

  // Keep the phone from dimming mid-game, where the browser allows it.
  var wake = null;
  function keepAwake() {
    if (!navigator.wakeLock || wake) return;
    navigator.wakeLock.request('screen').then(function (lock) {
      wake = lock;
      lock.addEventListener('release', function () { wake = null; });
    }).catch(function () { /* not allowed right now */ });
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && code) { keepAwake(); poll(); }
  });

  // ---------- reading the game ----------

  var busy = false;
  function poll() {
    if (!code || busy) return;
    busy = true;
    var asked = code;
    Sync.call('state', { params: { code: code, rev: rev, cid: cid } }).then(function (res) {
      if (asked !== code) return;
      var changed = offline;
      offline = false;
      if ('state' in res) {
        st = res.state;
        rev = res.rev;
        changed = true;
      }
      var q = st && st.q;
      timer = q ? {
        left: q.timerLeft - (q.timer.running ? Math.max(0, res.now - res.saved) : 0),
        running: q.timer.running,
        at: performance.now(),
      } : null;
      if (changed) render();
    }).catch(function (err) {
      if (asked !== code) return;
      if (err.status === 404) return leave('That game has ended, or the code is off. Check the big screen.');
      if (!offline) { offline = true; render(); }
    }).then(function () { busy = false; });
  }

  function loop() {
    var live = st && st.q && st.q.round && st.q.round.stage === 'live';
    setTimeout(function () { poll(); loop(); }, document.hidden ? 3000 : live ? 400 : 900);
  }
  loop();

  function timeLeft() {
    if (!timer) return 0;
    return Math.max(0, timer.running ? timer.left - (performance.now() - timer.at) : timer.left);
  }
  setInterval(function () {
    var el = document.getElementById('ptimer');
    if (!el) return;
    var ms = timeLeft();
    el.textContent = Sync.clock(ms);
    el.classList.toggle('low', !!timer && timer.running && ms <= 10000);
  }, 200);

  // ---------- sending taps ----------

  // Taps go one at a time and in order, with a few retries if the signal drops.
  var queue = [];
  var sending = false;
  function send(action) {
    queue.push({ action: action, tries: 0 });
    pump();
  }
  function pump() {
    if (sending || !queue.length) return;
    sending = true;
    var item = queue[0];
    Sync.call('act', { body: { code: code, action: item.action } }).then(function () {
      queue.shift();
    }, function (err) {
      item.tries++;
      if (err.status !== 0 || item.tries > 4) queue.shift();
    }).then(function () {
      sending = false;
      if (queue.length) setTimeout(pump, 300);
    });
  }

  // ---------- the Pictionary whiteboard ----------
  // Fingers or a pencil draw on the canvas right away; the strokes go to the server in small batches
  // (see draw.js for their shape) and the big screen picks them up from there.

  var Draw = window.CJDraw;
  var pad = { id: '', board: null, color: 0, size: 1, stroke: null, count: 0, penAt: -1e9, out: [], flying: null };

  function usePad(id) {
    if (pad.id === id) return;
    pad.id = id;
    pad.board = Draw.board();
    pad.color = 0;
    pad.size = 1;
    pad.stroke = null;
    pad.out = [];
    // If this phone reloaded mid-drawing, bring back what was already sent.
    Sync.call('drawing', { params: { code: code, pad: id, at: 0 } }).then(function (res) {
      if (pad.id === id && res.ops.length) pad.board.restore(res.ops.filter(function (op) { return op[1].indexOf(cid + '-') !== 0; }));
    }, function () { /* a fresh board is fine */ });
  }

  function addOp(op) {
    pad.board.apply([op]);
    // Points of the same stroke travel together until the batch leaves.
    var last = pad.out[pad.out.length - 1];
    if (op[0] === 'p' && last && last[0] === 'p' && last[1] === op[1] && last.length < 400) last.push(op[5], op[6]);
    else pad.out.push(op.slice());
  }

  function flush() {
    if (!pad.flying) {
      if (!pad.out.length || !code) return;
      var n = 0, size = 0;
      while (n < pad.out.length && n < 40 && size < 2400) size += pad.out[n++].length;
      pad.flying = { pad: pad.id, ops: pad.out.splice(0, n), busy: false, after: 0 };
    }
    var batch = pad.flying;
    if (batch.busy || performance.now() < batch.after) return;
    batch.busy = true;
    Sync.call('draw', { body: { code: code, pad: batch.pad, ops: batch.ops } }).then(function () {
      pad.flying = null;
    }, function (err) {
      // A dropped signal or a busy server: send the same batch again in a moment. Anything else won't get better.
      if (err.status === 0 || err.status === 429 || err.status >= 500) { batch.busy = false; batch.after = performance.now() + 700; }
      else pad.flying = null;
    });
  }
  setInterval(flush, 120);

  function spot(e) {
    var box = document.getElementById('pad').getBoundingClientRect();
    var fit = function (v, max) { return Math.round(Math.max(0, Math.min(max, v * max))); };
    return [fit((e.clientX - box.left) / box.width, Draw.W), fit((e.clientY - box.top) / box.height, Draw.H)];
  }

  function strokeStart(e) {
    if (e.target.id !== 'pad' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    var pen = e.pointerType === 'pen';
    if (pen) {
      pad.penAt = performance.now();
      // The hand landed before the pencil did: take its mark back.
      if (pad.stroke && !pad.stroke.pen) { addOp(['u', pad.stroke.id]); pad.stroke = null; }
    } else if (performance.now() - pad.penAt < 4000) {
      return; // a palm resting on the glass while the pencil is in use
    }
    if (pad.stroke) return;
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    var at = spot(e);
    pad.stroke = { id: cid + '-' + (++pad.count), pointer: e.pointerId, pen: pen, i: 1, at: at };
    addOp(['p', pad.stroke.id, pad.color, pad.size, 0, at[0], at[1]]);
    drawTools();
  }
  function strokeMove(e) {
    var s = pad.stroke;
    if (!s || e.pointerId !== s.pointer) return;
    e.preventDefault();
    if (s.pen) pad.penAt = performance.now();
    if (!document.getElementById('pad')) return;
    var all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (all.length ? all : [e]).forEach(function (ev) {
      var at = spot(ev);
      if (Math.hypot(at[0] - s.at[0], at[1] - s.at[1]) < 5) return;
      s.at = at;
      addOp(['p', s.id, pad.color, pad.size, s.i++, at[0], at[1]]);
    });
  }
  function strokeEnd(e) {
    if (pad.stroke && e.pointerId === pad.stroke.pointer) pad.stroke = null;
  }
  app.addEventListener('pointerdown', strokeStart);
  app.addEventListener('pointermove', strokeMove);
  app.addEventListener('pointerup', strokeEnd);
  app.addEventListener('pointercancel', strokeEnd);
  // Older iPads still scroll or zoom from a touch unless it is stopped here too.
  ['touchstart', 'touchmove'].forEach(function (name) {
    app.addEventListener(name, function (e) { if (e.target.id === 'pad') e.preventDefault(); }, { passive: false });
  });

  // The board is as big as fits, always 4 by 3.
  function sizePad() {
    var el = document.getElementById('pad');
    if (!el) return;
    var room = el.parentNode;
    var w = Math.floor(Math.min(room.clientWidth - 8, (room.clientHeight - 8) * 4 / 3)); // less the border
    var dots = Math.min(2, window.devicePixelRatio || 1);
    el.style.width = w + 'px';
    el.style.height = Math.round(w * 3 / 4) + 'px';
    el.width = w * dots;
    el.height = Math.round(w * 3 / 4) * dots;
    pad.board.attach(el);
  }
  window.addEventListener('resize', sizePad);

  function drawTools() {
    app.querySelectorAll('[data-act=color]').forEach(function (el) { el.setAttribute('aria-pressed', +el.dataset.v === pad.color); });
    app.querySelectorAll('[data-act=size]').forEach(function (el) { el.setAttribute('aria-pressed', +el.dataset.v === pad.size); });
    var undo = app.querySelector('[data-act=undo]'), wipe = app.querySelector('[data-act=wipe]');
    if (undo) undo.disabled = !pad.board.count();
    if (wipe) wipe.disabled = pad.board.isBlank();
  }

  function drawView(item) {
    var ty = type(st.q.c, st.q.t);
    return '<section class="p-draw" data-pad="' + esc(st.q.pad) + '">' +
      '<header><div class="p-draw-word"><p class="p-kicker">Draw this <span id="ppoints"></span></p><p class="' + (item.a.length > 26 ? 'long' : '') + '">' + esc(item.a) + '</p></div>' +
        '<button class="p-tool" data-act="hide">Hide</button>' +
        '<span class="p-timer" id="ptimer">' + Sync.clock(timeLeft()) + '</span></header>' +
      '<div class="p-draw-room"><canvas id="pad" aria-label="' + esc(ty.name) + ' whiteboard"></canvas></div>' +
      '<div class="p-tools">' +
        '<div>' + Draw.COLORS.map(function (color, i) {
          return '<button class="p-ink' + (i === Draw.ERASER ? ' eraser' : '') + '" data-act="color" data-v="' + i + '" aria-label="' + Draw.NAMES[i] + '" style="--ink:' + color + '">' +
            (i === Draw.ERASER ? '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M9 20 3.5 14.5a1.5 1.5 0 0 1 0-2L12 4a1.5 1.5 0 0 1 2 0l6 6a1.5 1.5 0 0 1 0 2l-8 8zM8 8l8 8M8 20h12"/></svg>' : '') + '</button>';
        }).join('') + '</div>' +
        '<div>' + Draw.SIZES.map(function (_, i) {
          return '<button class="p-nib" data-act="size" data-v="' + i + '" aria-label="' + ['Thin', 'Medium', 'Thick'][i] + ' line"><i style="--nib:' + [6, 13, 24][i] + 'px"></i></button>';
        }).join('') +
        '<button class="p-tool" data-act="undo">Undo</button><button class="p-tool" data-act="wipe">Clear</button></div>' +
      '</div></section>';
  }

  function drawPoints() {
    var el = document.getElementById('ppoints');
    if (el) el.textContent = '· ' + worth(st.q) + ' points' + (st.q.elf ? ' · elf help' : '') + (offline ? ' · reconnecting…' : '');
  }

  // Drawing is open until the answer is up, the clock runs out or the other team is stealing.
  function outOfTime(q) { return !q.timer.running && q.timerLeft <= 0; }
  function canDraw(q) { return !!q && !!q.pad && !q.revealed && !q.steal && !outOfTime(q); }

  // ---------- views ----------

  function logo() {
    return '<div class="p-logo"><span>Christmas</span><em>Jeopardy</em></div>';
  }

  function joinView() {
    var last = '';
    try { last = cleanCode(localStorage.getItem(CODE_KEY)); } catch (e) { /* fine */ }
    return '<section class="p-join">' + logo() +
      '<form class="p-card" id="join">' +
        '<h1>Player screen</h1>' +
        '<label for="code">Type the 4-letter code from the big screen</label>' +
        '<input id="code" name="code" inputmode="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="4" placeholder="ABCD" value="' + esc(last) + '">' +
        (joinError ? '<p class="p-error" role="alert">' + esc(joinError) + '</p>' : '') +
        '<button class="p-btn" type="submit">Join the game</button>' +
      '</form></section>';
  }

  function head() {
    return '<header class="p-head">' +
      [0, 1].map(function (i) {
        return '<div class="p-score' + (st.turn === i ? ' up' : '') + '"><span>' + esc(teamName(i)) + '</span><b>' + st.teams[i].score + '</b></div>';
      }).join('') +
    '</header>';
  }

  function foot() {
    return '<footer class="p-foot">' +
      (offline ? '<span class="p-off">Reconnecting…</span>' : '<span>Game ' + esc(code) + '</span>') +
      '<button data-act="leave">Leave</button></footer>';
  }

  function waitView(title, text) {
    return '<div class="p-card p-wait"><h1>' + title + '</h1><p>' + text + '</p></div>';
  }

  function boardView() {
    if (!st.phonePick) {
      return waitView(esc(teamName(st.turn)) + '’s pick', 'Call out a category and a point value. The host opens it on the big screen.');
    }
    var html = '<p class="p-lead"><b>' + esc(teamName(st.turn)) + ',</b> pick a square.</p><div class="p-board">';
    G.categories.forEach(function (cat, c) {
      html += '<div class="p-cat"><h2>' + esc(cat.name) + '</h2><div class="p-row">';
      G.types.forEach(function (ty, t) {
        var n = options(c, t).length;
        ty = type(c, t);
        var open = Sync.squaresLeft(G, st, c, t) > 0;
        html += n
          ? '<button class="p-sq' + (open ? '' : ' done') + '" data-act="ask" data-c="' + c + '" data-t="' + t + '"' + (open ? '' : ' disabled') +
              ' aria-label="' + esc(ty.name + ', ' + ty.points) + '"><b>' + ty.points + '</b><span>' + esc(ty.short) + '</span></button>'
          : '<span class="p-sq empty" aria-hidden="true"></span>';
      });
      html += '</div></div>';
    });
    html += '</div>';
    if (ui.confirm) {
      var cc = ui.confirm.c, tt = ui.confirm.t;
      html += '<div class="p-sheet" data-act="cancel"><div class="p-card" data-stop>' +
        '<p class="p-kicker">' + esc(G.categories[cc].name) + '</p>' +
        '<h1>' + esc(type(cc, tt).name) + ' · ' + type(cc, tt).points + '</h1>' +
        (Date.now() - ui.picking < 4000
          ? '<p class="p-note">Opening on the big screen…</p>'
          : '<button class="p-btn" data-act="pick">Pick this one</button><button class="p-btn ghost" data-act="cancel">Not that one</button>') +
        '</div></div>';
    }
    return html;
  }

  // Elf help halves the points for the team that asked for it, not for a team that steals.
  function worth(q) {
    return type(q.c, q.t).points * (q.flag === 'double' ? 2 : 1) / (q.elf && !q.steal ? 2 : 1);
  }

  function qTop(q) {
    var ty = type(q.c, q.t);
    var p = worth(q);
    return '<div class="p-qtop">' +
      '<div><p class="p-kicker">' + esc(G.categories[q.c].name) + '</p>' +
      '<h2>' + esc(ty.name) + ' · ' + p + (q.round ? ' each' : '') + '</h2></div>' +
      '<span class="p-timer" id="ptimer">' + Sync.clock(timeLeft()) + '</span></div>' +
      (q.flag === 'double' ? '<p class="p-flag">Daily double!</p>' : '') +
      (q.steal && !q.revealed ? '<p class="p-flag green">Steal! ' + esc(teamName(1 - st.turn)) + ' has ' + G.stealSeconds + ' seconds</p>' : '') +
      (q.elf && !q.steal ? '<p class="p-flag">Buddy elf help: half points</p>' : '');
  }

  function secret(label, word, rule) {
    if (!ui.shown) {
      return '<button class="p-cover" data-act="show"><b>Tap to see it</b><span>' + label + '</span></button>';
    }
    return '<p class="p-kicker">' + label + '</p><p class="p-word">' + esc(word) + '</p><p class="p-note">' + rule + '</p>' +
      '<button class="p-btn ghost" data-act="hide">Hide it</button>';
  }

  function questionView() {
    var q = st.q;
    if (q.round) return roundView();
    var ty = type(q.c, q.t);
    var item = options(q.c, q.t)[q.o];
    if (!item) return waitView('One moment', 'Eyes on the big screen.');
    var html = '<div class="p-card p-q">' + qTop(q);
    if (q.revealed && (ty.id === 'trivia' || ty.id === 'scramble')) {
      html += '<h1>Eyes on the big screen</h1><p class="p-note">The answer is up there.</p>';
    } else if (q.revealed) {
      html += '<p class="p-kicker">The answer</p><p class="p-word answer' + (item.a.length > 60 ? ' long' : '') + '">' + esc(item.a) + '</p>';
    } else if (ty.id === 'trivia') {
      html += '<p class="p-text">' + esc(item.q) + '</p><p class="p-note">Say your answer out loud.</p>';
    } else if (ty.id === 'scramble') {
      html += '<p class="p-letters">' + item.s.split('').map(function (ch) { return '<i>' + esc(ch) + '</i>'; }).join('') + '</p>' +
        '<p class="p-note">Hint: ' + esc(item.hint) + '. Unscramble it and say it out loud.</p>';
    } else if (ty.id === 'charades') {
      html += secret('Only for the player acting it out', item.a, 'Act it out. Actions only: no sounds, no words.');
    } else if (ty.id === 'pictionary') {
      html += !canDraw(q)
        ? '<h1>Pencils down!</h1><p class="p-note">' + (q.steal
          ? 'The drawing stays on the big screen.'
          : 'Time’s up. Eyes on the big screen.') + '</p>'
        : secret('Only for the player drawing. Your whiteboard opens with it.', item.a, '');
    }
    return html + '</div>';
  }

  function roundView() {
    var q = st.q;
    var rd = q.round;
    var team = rd.order[rd.turn];
    var bad = type(q.c, q.t).id === 'bad';
    var deck = rd.decks[rd.turn];
    var key = q.c + '-' + q.t + '-' + rd.turn;
    if (ui.tbKey !== key) { ui.tbKey = key; ui.tbPos = 0; }
    var pos = Math.max(ui.tbPos, rd.pos);
    var html = '<div class="p-card p-q p-round">' + qTop(q);
    if (rd.stage === 'ready') {
      html += '<h1>' + esc(teamName(team)) + ' is up</h1>' +
        '<p class="p-note">One player holds this phone. When the host starts the clock, ' + (bad
          ? 'read each bad description out loud for your team to guess.'
          : 'your word shows here with the words you can’t say. Describe it so your team guesses it.') +
        ' Tap Got it or Pass and the next one comes up.</p>';
    } else if (rd.stage === 'live' && pos < deck.length) {
      var at = deck[pos].split('-');
      var item = Sync.bank(G, +at[0], type(q.c, q.t).id)[+at[1]];
      html += '<p class="p-kicker">Number ' + (pos + 1) + (bad ? ' · read this out loud' : ' · describe this') + '</p>' +
        (bad
          ? '<p class="p-text' + (item.q.length > 70 ? ' long' : '') + '">' + esc(item.q) + '</p>'
          : '<p class="p-word">' + esc(item.a) + '</p>' +
            '<p class="p-kicker no">Can’t say</p><ul class="p-no">' + item.no.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>') +
        '<div class="p-two"><button class="p-btn" data-act="got">Got it!</button><button class="p-btn red" data-act="pass">Pass</button></div>';
    } else if (rd.stage === 'live') {
      html += '<h1>That’s all your words!</h1>';
    } else {
      var a = rd.got[0], b = rd.got[1];
      html += '<h1>' + (a === b ? 'It’s a tie!' : esc(teamName(a > b ? 0 : 1)) + ' wins the round!') + '</h1>';
    }
    // Mid-turn the score stays off the phone, so Got it and Pass never slide out of reach.
    if (rd.stage !== 'live' || pos >= deck.length) {
      html += '<div class="p-tally">' + [0, 1].map(function (i) {
        return '<div><b>' + rd.got[i] + '</b><span>' + esc(teamName(i)) + '</span></div>';
      }).join('') + '</div>';
    }
    return html + '</div>';
  }

  function finalView() {
    var a = st.teams[0].score, b = st.teams[1].score;
    return waitView(a === b ? 'It’s a tie!' : esc(teamName(a > b ? 0 : 1)) + ' wins!', 'Merry Christmas!');
  }

  function render() {
    if (!code) { app.innerHTML = joinView(); return; }
    if (!st) {
      app.innerHTML = '<section class="p-game">' + logo() +
        waitView('You’re in!', offline ? 'Can’t reach the game right now. Trying again…' : 'Waiting for the big screen…') +
        '<footer class="p-foot"><span>Game ' + esc(code) + '</span><button data-act="leave">Leave</button></footer></section>';
      return;
    }
    // A new question starts covered, and the pick sheet closes once the board moves on.
    var key = st.phase + (st.q ? '|' + st.q.c + '-' + st.q.t + '-' + st.q.o + '-' + (st.q.pad || '') : '');
    if (key !== ui.key) { ui.key = key; ui.shown = false; ui.confirm = null; ui.picking = 0; }
    var body;
    // The whiteboard stays put while the game updates around it, so a line is never cut short.
    if (st.phase === 'question' && ui.shown && canDraw(st.q)) {
      var open = app.querySelector('.p-draw');
      if (!open || open.dataset.pad !== st.q.pad) {
        usePad(st.q.pad);
        app.innerHTML = drawView(options(st.q.c, st.q.t)[st.q.o]);
        sizePad();
        drawTools();
      }
      return drawPoints();
    }
    pad.stroke = null;
    if (st.phase === 'board') body = boardView();
    else if (st.phase === 'question' && st.q) body = questionView();
    else if (st.phase === 'final') body = finalView();
    else body = waitView('You’re in!', 'Eyes on the big screen. The game starts in a moment.');
    app.innerHTML = '<section class="p-game">' + head() + body + foot() + '</section>';
  }

  // ---------- taps ----------

  var acts = {
    leave: function () { leave(''); },
    ask: function (el) { ui.confirm = { c: +el.dataset.c, t: +el.dataset.t }; ui.picking = 0; render(); },
    cancel: function () { ui.confirm = null; render(); },
    pick: function () {
      send({ type: 'pick', c: ui.confirm.c, t: ui.confirm.t });
      ui.picking = Date.now();
      render();
      setTimeout(render, 4100); // if the board never opened it, offer the button again
    },
    show: function () { ui.shown = true; render(); },
    hide: function () { ui.shown = false; render(); },
    color: function (el) { pad.color = +el.dataset.v; drawTools(); },
    size: function (el) { pad.size = +el.dataset.v; drawTools(); },
    undo: function () { var id = pad.board.lastId(); if (id && !pad.stroke) addOp(['u', id]); drawTools(); },
    wipe: function () { if (!pad.board.isBlank() && !pad.stroke) addOp(['c', cid + '-' + (++pad.count)]); drawTools(); },
    got: function () { roundTap(true); },
    pass: function () { roundTap(false); },
  };

  function roundTap(got) {
    var rd = st.q && st.q.round;
    if (!rd || rd.stage !== 'live') return;
    var pos = Math.max(ui.tbPos, rd.pos);
    if (pos >= rd.decks[rd.turn].length) return;
    send({ type: 'round', team: rd.order[rd.turn], pos: pos, got: got });
    ui.tbPos = pos + 1; // show the next word right away; the big screen catches up
    render();
  }

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act], [data-stop]');
    if (!el || el.hasAttribute('data-stop') || el.disabled) return;
    acts[el.dataset.act](el);
  });
  app.addEventListener('submit', function (e) {
    e.preventDefault();
    join(document.getElementById('code').value);
  });
  app.addEventListener('input', function (e) {
    if (e.target.id === 'code') e.target.value = cleanCode(e.target.value);
  });

  var fromLink = cleanCode(new URLSearchParams(location.search).get('room'));
  if (fromLink.length === 4) join(fromLink);
  else render();
})();
