// Christmas Jeopardy, player screen (a phone). It joins a game with the 4-letter code, reads the
// game from the server about once a second, and shows what the person playing needs: the board to
// pick from, the question, and for Taboo, Bad Description and charades the
// answer the big screen keeps hidden.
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

  function qTop(q) {
    var ty = type(q.c, q.t);
    var p = ty.points * (q.flag === 'double' ? 2 : 1) / (q.elf ? 2 : 1);
    return '<div class="p-qtop">' +
      '<div><p class="p-kicker">' + esc(G.categories[q.c].name) + '</p>' +
      '<h2>' + esc(ty.name) + ' · ' + p + (q.round ? ' each' : '') + '</h2></div>' +
      '<span class="p-timer" id="ptimer">' + Sync.clock(timeLeft()) + '</span></div>' +
      (q.flag === 'double' ? '<p class="p-flag">Daily double!</p>' : '') +
      (q.elf ? '<p class="p-flag">Buddy elf help: half points</p>' : '');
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
    if (q.revealed) {
      html += '<p class="p-kicker">The answer</p><p class="p-word answer' + (item.a.length > 60 ? ' long' : '') + '">' + esc(item.a) + '</p>';
    } else if (ty.id === 'trivia') {
      html += '<p class="p-text">' + esc(item.q) + '</p><p class="p-note">Say your answer out loud.</p>';
    } else if (ty.id === 'scramble') {
      html += '<p class="p-letters">' + item.s.split('').map(function (ch) { return '<i>' + esc(ch) + '</i>'; }).join('') + '</p>' +
        '<p class="p-note">Hint: ' + esc(item.hint) + '. Unscramble it and say it out loud.</p>';
    } else if (ty.id === 'charades') {
      html += secret('Only for the player acting it out', item.a, 'Act it out. Actions only: no sounds, no words.');
    } else if (ty.id === 'reverse') {
      html += secret('For the whole team, except the guesser', item.a, 'Everyone acts it out together. Only your guesser answers, and they can’t see this.');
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
          ? 'each bad description shows here with its answer. Read it out loud, and keep the answer to yourself.'
          : 'your word shows here with the words you can’t say. Describe it so your team guesses it.') +
        ' Tap Got it or Pass and the next one comes up.</p>';
    } else if (rd.stage === 'live' && pos < deck.length) {
      var at = deck[pos].split('-');
      var item = Sync.bank(G, +at[0], type(q.c, q.t).id)[+at[1]];
      html += '<p class="p-kicker">Number ' + (pos + 1) + (bad ? ' · read this out loud' : ' · describe this') + '</p>' +
        (bad
          ? '<p class="p-text' + (item.q.length > 110 ? ' long' : '') + '">' + esc(item.q) + '</p>' +
            '<p class="p-kicker no">Answer (don’t say it!)</p><p class="p-word answer small">' + esc(item.a) + '</p>'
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
    var key = st.phase + (st.q ? '|' + st.q.c + '-' + st.q.t + '-' + st.q.o : '');
    if (key !== ui.key) { ui.key = key; ui.shown = false; ui.confirm = null; ui.picking = 0; }
    var body;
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
