// Christmas Jeopardy, gameplay screen: opening, rules walkthrough, team setup, the board,
// the question screens and the final scores. This screen owns the game; phones follow it.
(function () {
  'use strict';

  var G = window.CJ_GAME;
  var Sync = window.CJSync;
  var esc = Sync.esc;
  var stage = document.getElementById('stage');
  var SAVE_KEY = 'cj-host-v2';
  var ROOM_KEY = 'cj-room-v1';

  // ---------- game state ----------

  function fresh() {
    return {
      phase: 'title',      // title, slides, setup, board, question, final
      slide: 0,
      step: 1,             // how many "how to play" lines are showing
      inGame: false,       // true once a game has started (the rules can be reopened mid-game)
      teams: G.teams.map(function (name) { return { name: name, score: 0 }; }),
      turn: 0,             // whose pick it is
      mode: 'one',         // 'one' question per square, or 'all' three
      phonePick: true,     // the phone may pick squares
      used: {},            // "category-type" → options already played
      flags: {},           // "category-type" → 'double'
      heard: [],           // answers already played, so rounds don't repeat them
      q: null,             // the open question
      last: '',            // what happened on the last question
    };
  }

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function writeJson(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* private window: the game still works, it just can't be resumed */ }
  }

  var saved = readJson(SAVE_KEY);
  if (!saved || !saved.inGame || !Array.isArray(saved.teams)) saved = null;
  var S = fresh();
  var ui = { pair: false, confirmEnd: false, popKey: '' };

  var tid = function (c, t) { return c + '-' + t; };
  var type = function (c, t) { return Sync.square(G, c, t); };
  var options = function (c, t) { return Sync.options(G, c, t); };
  var left = function (c, t) { return Sync.squaresLeft(G, S, c, t); };
  var teamName = function (i) { return S.teams[i].name.trim() || 'Team ' + (i + 1); };

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  function eachSquare(fn) {
    G.categories.forEach(function (_, c) {
      G.types.forEach(function (_, t) { if (options(c, t).length) fn(c, t); });
    });
  }

  function squaresOpen() {
    var n = 0;
    eachSquare(function (c, t) { if (left(c, t)) n++; });
    return n;
  }

  function commit(opts) {
    if (S.phase !== 'title') writeJson(SAVE_KEY, S);
    pushSoon();
    if (!opts || opts.render !== false) render();
  }

  // ---------- moves ----------

  function startGame() {
    S.inGame = true;
    S.used = {};
    S.flags = {};
    S.heard = [];
    S.q = null;
    S.last = '';
    S.turn = 0;
    S.teams.forEach(function (team) { team.score = 0; });
    // Hide the daily doubles behind a few random Word Scramble squares.
    var pool = [];
    eachSquare(function (c, t) { if (type(c, t).id === 'scramble') pool.push(tid(c, t)); });
    shuffle(pool).slice(0, G.doubles).forEach(function (id) { S.flags[id] = 'double'; });
    S.phase = 'board';
    commit();
  }

  function newTimer(seconds) {
    return { len: seconds * 1000, left: seconds * 1000, running: false, endsAt: 0 };
  }

  function freeOptions(c, t) {
    var used = S.used[tid(c, t)] || [];
    return options(c, t).map(function (_, i) { return i; }).filter(function (i) { return used.indexOf(i) < 0; });
  }

  function answerKey(a) {
    return a.toLowerCase().replace(/^(the|a) /, '').replace(/[^a-z0-9]/g, '');
  }

  // Two piles of up to 40 cards for a round, one per team, as "category-option". This category's
  // cards come first, then the other categories', then (only if the bank is nearly used up)
  // answers that were already played.
  function dealRound(c, t) {
    var own = [], others = [], old = [], dealt = {};
    var id = type(c, t).id;
    G.categories.forEach(function (_, k) {
      Sync.bank(G, k, id).forEach(function (item, i) {
        var pile = S.heard.indexOf(answerKey(item.a)) >= 0 ? old : k === c ? own : others;
        pile.push({ ref: k + '-' + i, key: answerKey(item.a) });
      });
    });
    var decks = [[], []];
    var n = 0;
    [own, others, old].forEach(function (pile) {
      shuffle(pile).forEach(function (card) {
        if (dealt[card.key]) return;
        dealt[card.key] = true;
        decks[n++ % 2].push(card.ref);
      });
    });
    return decks.map(function (deck) { return deck.slice(0, 40); });
  }

  function roundCard(ref) {
    var at = ref.split('-');
    return Sync.bank(G, +at[0], type(S.q.c, S.q.t).id)[+at[1]];
  }

  function openSquare(c, t) {
    if (S.phase !== 'board' || !left(c, t)) return;
    var ty = type(c, t);
    ui.pair = false;
    ui.confirmEnd = false;
    S.q = { c: c, t: t, timer: newTimer(ty.seconds) };
    if (ty.round) {
      S.q.flag = 'allplay';
      S.q.round = { order: [S.turn, 1 - S.turn], decks: dealRound(c, t), turn: 0, pos: 0, got: [0, 0], last: '', stage: 'ready' };
    } else {
      var free = freeOptions(c, t);
      S.q.o = free[Math.floor(Math.random() * free.length)];
      S.q.flag = S.flags[tid(c, t)] || '';
      S.q.revealed = false;
      S.q.elf = false;
      S.q.steal = false;
      if (ty.id === 'pictionary') S.q.pad = newPad();
    }
    S.phase = 'question';
    var zoom = tileZoom(c, t);
    commit();
    zoom();
  }

  // What the open question is worth: to a team if one is given, otherwise to whoever is answering now.
  // Elf help halves it for the team that asked for help, not for a team that steals.
  function points(who) {
    var q = S.q;
    var p = type(q.c, q.t).points;
    if (q.flag === 'double') p *= 2;
    if (q.elf && (who === undefined ? !q.steal : who === S.turn)) p /= 2;
    return p;
  }

  // The first team missed: the other team gets one short turn before the answer is shown.
  function steal() {
    var q = S.q;
    if (!q || q.round || q.revealed || q.steal || !type(q.c, q.t).steal) return;
    q.steal = true;
    q.timer = newTimer(G.stealSeconds);
    timerStart();
    commit();
  }
  function timeUp() {
    return !S.q.timer.running && S.q.timer.left <= 0;
  }

  // Names one drawing, so a stroke that arrives late can't land on the next question's board.
  function newPad() {
    return (Math.random().toString(36) + '0000000000').slice(2, 12);
  }

  function swapQuestion() {
    var q = S.q;
    if (!q || q.round || q.revealed || q.steal) return;
    var free = freeOptions(q.c, q.t);
    if (free.length < 2) return;
    q.o = free[(free.indexOf(q.o) + 1) % free.length];
    if (q.pad) q.pad = newPad();
    timerReset();
    commit();
  }

  // who: 0 or 1 for a team, -1 for nobody, 'round' to give each team what it earned in a round.
  function award(who) {
    var q = S.q;
    if (!q) return;
    var id = tid(q.c, q.t);
    var gains = [0, 1].map(function (i) { return who === 'round' ? q.round.got[i] * points(i) : who === i ? points(i) : 0; });
    gains.forEach(function (gain, i) { S.teams[i].score += gain; });
    S.last = gains.map(function (gain, i) { return gain ? teamName(i) + ' +' + gain : ''; }).filter(Boolean).join(', ') || 'No points that time';
    if (!q.round) S.heard.push(answerKey(options(q.c, q.t)[q.o].a));
    (S.used[id] = S.used[id] || []).push(q.round ? 0 : q.o);
    delete S.flags[id];
    S.turn = 1 - S.turn;
    S.q = null;
    S.phase = squaresOpen() ? 'board' : 'final';
    commit();
  }

  function closeQuestion() {
    ui.popKey = '';
    S.q = null;
    S.phase = 'board';
    commit();
  }

  // ---------- timer ----------

  function timerLeft() {
    var tm = S.q && S.q.timer;
    if (!tm) return 0;
    return tm.running ? Math.max(0, tm.endsAt - Date.now()) : tm.left;
  }
  function timerStart() {
    var tm = S.q.timer;
    if (tm.running) return;
    if (tm.left <= 0) tm.left = tm.len;
    tm.running = true;
    tm.endsAt = Date.now() + tm.left;
    S.q.begun = true;
  }
  function timerPause() {
    var tm = S.q.timer;
    if (!tm.running) return;
    tm.left = timerLeft();
    tm.running = false;
  }
  function timerReset() {
    S.q.timer = newTimer(S.q.timer.len / 1000);
  }
  // Add or take off seconds. Before the clock starts this sets the turn's length (so in a round both
  // teams get it); once it has started, only this turn changes. Taking off stops at 10 seconds.
  function timerAdjust(seconds) {
    var q = S.q;
    if (!q || (q.round && q.round.stage === 'done')) return;
    var tm = q.timer;
    var now = timerLeft();
    var next = Math.min(600000, Math.max(Math.min(now, 10000), now + seconds * 1000));
    if (!tm.running && tm.left === tm.len) tm.len = next;
    tm.left = next;
    if (tm.running) tm.endsAt = Date.now() + next;
    showClock();
    commit({ render: false });
  }
  function showClock() {
    var el = document.getElementById('timer');
    var ms = timerLeft();
    if (!el) return;
    el.textContent = Sync.clock(ms);
    el.parentNode.classList.toggle('low', S.q.timer.running && ms <= 10000);
  }

  var audio = null;
  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.22, 0.44].forEach(function (at, i) {
        var osc = audio.createOscillator();
        var gain = audio.createGain();
        osc.type = 'sine';
        osc.frequency.value = i === 2 ? 660 : 880;
        gain.gain.setValueAtTime(0.0001, audio.currentTime + at);
        gain.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + at + (i === 2 ? 0.6 : 0.18));
        osc.connect(gain).connect(audio.destination);
        osc.start(audio.currentTime + at);
        osc.stop(audio.currentTime + at + 0.7);
      });
    } catch (e) { /* no sound on this device */ }
  }

  setInterval(function () {
    var q = S.q;
    if (!q || S.phase !== 'question') return;
    var ms = timerLeft();
    showClock();
    if (q.timer.running && ms <= 0) {
      q.timer.running = false;
      q.timer.left = 0;
      beep();
      if (q.round && q.round.stage === 'live') roundEndTurn();
      else commit();
    }
  }, 150);

  // ---------- rounds (Taboo, Bad Description) ----------
  // Each team gets one timed turn. Got it and Pass both move straight on to the next card.

  function roundStart() {
    var rd = S.q.round;
    if (rd.stage !== 'ready') return;
    rd.stage = 'live';
    rd.last = '';
    timerReset();
    timerStart();
    commit();
  }

  // The card on show has been played: remember its answer for the big screen and never deal it again.
  function roundUse(rd) {
    var ref = rd.decks[rd.turn][rd.pos];
    if (!ref) return;
    rd.last = roundCard(ref).a;
    S.heard.push(answerKey(rd.last));
  }

  // pos is the card a phone tap was for. A repeated tap for an earlier card is ignored; a tap for a
  // later one means a tap in between got lost, so catch up to it.
  function roundMark(got, pos) {
    var rd = S.q && S.q.round;
    if (!rd || rd.stage !== 'live') return;
    if (pos !== undefined && pos < rd.pos) return;
    while (pos !== undefined && rd.pos < pos && rd.pos < rd.decks[rd.turn].length) { roundUse(rd); rd.pos++; }
    roundUse(rd);
    if (got) rd.got[rd.order[rd.turn]]++;
    rd.pos++;
    if (rd.pos >= rd.decks[rd.turn].length) roundEndTurn();
    else commit();
  }

  function roundEndTurn() {
    var rd = S.q.round;
    if (rd.stage !== 'live') return;
    timerPause();
    roundUse(rd);
    if (rd.turn === 0) {
      rd.turn = 1;
      rd.pos = 0;
      rd.stage = 'ready';
      timerReset();
    } else {
      rd.stage = 'done';
    }
    commit();
  }

  // ---------- views ----------

  var ICON = {
    back: '<svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    phone: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  };

  function logo() {
    return '<div class="logo brush"><span class="logo-a">Christmas</span><span class="logo-b">Jeopardy</span></div>';
  }

  var views = {};

  views.title = function () {
    return '<section class="view v-title">' +
      '<div class="lockup">' +
        '<p class="lockup-date">' + esc(G.date) + '</p>' +
        '<h1 class="lockup-main brush">Christmas</h1>' +
        '<p class="lockup-sub">Jeopardy</p>' +
      '</div>' +
      '<div class="row title-actions">' +
        (saved
          ? '<button class="btn" data-act="resume">Resume game</button>' +
            '<button class="btn white" data-act="start">New game</button>'
          : '<button class="btn" data-act="start">Let’s play</button>') +
        '<button class="btn white" data-act="skip">Skip the rules</button>' +
      '</div>' +
    '</section>';
  };

  var slides = [
    function () {
      return '<h2 class="panel-title">Categories</h2><div class="grid3">' +
        G.categories.map(function (cat) {
          return '<div class="item"><h3>' + esc(cat.name) + '</h3><p>' + esc(cat.blurb) + '</p></div>';
        }).join('') + '</div>';
    },
    function () {
      return '<h2 class="panel-title">How to play</h2><div class="how">' +
        G.howToPlay.map(function (line, i) {
          return '<p class="' + (i < S.step ? 'on' : '') + '">' + esc(line) + '</p>';
        }).join('') + '</div>';
    },
    function () {
      return '<h2 class="panel-title">Question types</h2><div class="grid3 types">' +
        G.types.map(function (ty) {
          return '<div class="item"><p class="pts"><i>★</i> ' + ty.points + ' <i>★</i></p><h3>' + esc(ty.slide) + '</h3>' +
            '<p>' + esc(ty.blurb) + '</p></div>';
        }).join('') + '</div>';
    },
  ];

  views.slides = function () {
    return '<section class="view v-slide">' + logo() +
      '<div class="panel brush" data-act="next">' + slides[S.slide]() + '</div>' +
      '<button class="nav prev" data-act="prev" aria-label="Back">' + ICON.back + '</button>' +
      '<button class="nav next" data-act="next" aria-label="Next">' + ICON.next + '</button>' +
      '<div class="dots" aria-hidden="true">' + slides.map(function (_, i) {
        return '<i class="' + (i === S.slide ? 'on' : '') + '"></i>';
      }).join('') + '</div>' +
    '</section>';
  };

  views.setup = function () {
    return '<section class="view v-setup">' + logo() +
      '<div class="panel brush setup-teams">' +
        '<h2 class="panel-title">Teams</h2>' +
        [0, 1].map(function (i) {
          return '<label class="field"><span>Team ' + (i + 1) + '</span>' +
            '<input type="text" data-team="' + i + '" maxlength="24" autocomplete="off" value="' + esc(S.teams[i].name) + '"></label>';
        }).join('') +
        '<p class="field-label">Questions per square</p>' +
        '<div class="seg">' +
          '<button data-act="mode" data-v="one" class="' + (S.mode === 'one' ? 'on' : '') + '">One</button>' +
          '<button data-act="mode" data-v="all" class="' + (S.mode === 'all' ? 'on' : '') + '">All three</button>' +
        '</div>' +
        '<p class="note">' + (S.mode === 'one'
          ? 'Each square is played once, with one of its three options picked at random.'
          : 'A square stays open until all of its options have been played.') + '</p>' +
      '</div>' +
      '<div class="panel brush setup-pair">' +
        '<h2 class="panel-title">Player screen</h2>' +
        '<div class="pair" data-pair></div>' +
        '<button class="check ' + (S.phonePick ? 'on' : '') + '" data-act="phonepick" role="switch" aria-checked="' + S.phonePick + '">' +
          '<i></i>Players can pick a square from the phone</button>' +
      '</div>' +
      '<div class="row setup-actions">' +
        '<button class="btn white" data-act="rules">How to play</button>' +
        '<button class="btn" data-act="begin">Start the game</button>' +
      '</div>' +
    '</section>';
  };

  function scoreCard(i) {
    var up = S.turn === i;
    return '<div class="score brush' + (up ? ' up' : '') + '">' +
      '<span class="score-name' + (teamName(i).length > 10 ? ' long' : '') + '">' + esc(teamName(i)) + '</span>' +
      '<span class="score-num">' + S.teams[i].score + '</span>' +
      '<span class="score-adj">' +
        '<button data-act="adj" data-team="' + i + '" data-d="-50" aria-label="Take 50 from ' + esc(teamName(i)) + '">−</button>' +
        '<button data-act="adj" data-team="' + i + '" data-d="50" aria-label="Give 50 to ' + esc(teamName(i)) + '">+</button>' +
      '</span>' +
      (up ? '<em class="score-turn">Your pick</em>' : '') +
    '</div>';
  }

  views.board = function () {
    var html = '<section class="view v-board">' +
      '<header class="board-head">' + scoreCard(0) + logo() + scoreCard(1) + '</header>' +
      '<div class="board">';
    G.categories.forEach(function (cat) {
      html += '<div class="cat brush"><span>' + esc(cat.name) + '</span></div>';
    });
    G.types.forEach(function (ty, t) {
      G.categories.forEach(function (cat, c) {
        var n = Sync.plays(G, S, c, t);
        var l = left(c, t);
        ty = type(c, t);
        if (!n) {
          html += '<div class="tile empty" aria-hidden="true"></div>';
          return;
        }
        var pips = '';
        if (n > 1) {
          pips = '<span class="pips" aria-label="' + l + ' left">';
          for (var i = 0; i < n; i++) pips += '<i class="' + (i < l ? 'on' : '') + '"></i>';
          pips += '</span>';
        }
        html += '<button class="tile' + (l ? '' : ' done') + '" data-act="open" data-c="' + c + '" data-t="' + t + '"' +
          (l ? '' : ' disabled') + ' aria-label="' + esc(cat.name + ', ' + ty.name + ', ' + ty.points) + '">' +
          '<span class="tile-pts">' + ty.points + '</span><span class="tile-type">' + esc(ty.name) + '</span>' + pips + '</button>';
      });
    });
    html += '</div>' +
      '<footer class="board-foot">' +
        '<button class="btn sm white" data-act="rules">How to play</button>' +
        '<p class="status">' + (S.last ? '<b>' + esc(S.last) + '.</b> ' : '') + esc(teamName(S.turn)) + ', pick a square.</p>' +
        '<button class="btn sm white" data-act="pair">' + ICON.phone + 'Player screen</button>' +
        (ui.confirmEnd
          ? '<button class="btn sm red" data-act="end">Yes, end it</button><button class="btn sm white" data-act="keep">Keep playing</button>'
          : '<button class="btn sm red" data-act="askend">End game</button>') +
      '</footer>';
    if (ui.pair) {
      html += '<div class="modal" data-act="unpair"><div class="panel brush modal-box" data-stop>' +
        '<h2 class="panel-title">Player screen</h2><div class="pair" data-pair></div>' +
        '<button class="btn sm" data-act="unpair">Done</button></div></div>';
    }
    return html + '</section>';
  };

  // The ribbon pops in once, when the question opens, not on every redraw after that.
  function ribbon(q) {
    var stealing = q.steal && !q.revealed;
    if (!q.flag && !stealing) return '';
    var key = q.c + '-' + q.t + '-' + q.o + (stealing ? '-steal' : '');
    var pop = ui.popKey === key ? '' : ' pop';
    ui.popKey = key;
    if (stealing) return '<p class="ribbon green' + pop + '">Steal!</p>';
    return q.flag === 'double'
      ? '<p class="ribbon' + pop + '">Daily double!</p>'
      : '<p class="ribbon green' + pop + '">All play!</p>';
  }

  function qHead() {
    var q = S.q;
    var ty = type(q.c, q.t);
    var p = points();
    return '<header class="q-head">' +
      '<div class="q-cat brush">' + esc(G.categories[q.c].name) + '</div>' +
      '<div class="q-type"><div class="q-type-box brush"><span class="q-type-name">' + esc(ty.name) + '</span>' +
        '<span class="q-pts' + (p !== ty.points ? ' changed' : '') + '">' + p + (q.round ? '<small>each</small>' : '') + '</span></div></div>' +
      '<div class="clock">' +
        '<button class="clock-adj" data-act="time" data-d="-10" aria-label="Take off 10 seconds" title="Take off 10 seconds (-)">−10</button>' +
        '<button class="timer" id="timer" data-act="timer" title="Start or pause the timer (T)">' + Sync.clock(timerLeft()) + '</button>' +
        '<button class="clock-adj" data-act="time" data-d="10" aria-label="Add 10 seconds" title="Add 10 seconds (+)">+10</button>' +
      '</div>' +
    '</header>';
  }

  function scrambleTiles(s) {
    return '<p class="letters">' + s.split('').map(function (ch) { return '<i>' + esc(ch) + '</i>'; }).join('') + '</p>';
  }

  // The solved word, one group of tiles per word. data-from is where each letter sat in the scramble.
  function solvedTiles(item) {
    var left = item.s.toUpperCase().split('');
    var words = item.a.split(' ').map(function (word) {
      return '<span class="word">' + word.split('').map(function (ch) {
        if (!/[a-z0-9]/i.test(ch)) return '<b>' + esc(ch) + '</b>';
        var at = left.indexOf(ch.toUpperCase());
        if (at >= 0) left[at] = '';
        return '<i data-from="' + at + '">' + esc(ch.toUpperCase()) + '</i>';
      }).join('') + '</span>';
    }).join('');
    return '<p class="letters solved" role="img" aria-label="' + esc(item.a) + '">' + words + '</p>';
  }

  // ---------- motion ----------
  // Both of these read the old screen, then hand back a function to call once the new one is drawn.

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var nothing = function () {};

  // The picked square grows until it fills the screen, then opens onto its question.
  function tileZoom(c, t) {
    var board = stage.querySelector('.v-board');
    var tile = board && board.querySelector('.tile[data-c="' + c + '"][data-t="' + t + '"]');
    if (!tile || calm.matches) return nothing;
    var frame = stage.getBoundingClientRect();
    var s = frame.width / 1920;
    var box = tile.getBoundingClientRect();
    var w = window.innerWidth / s * 1.12, h = window.innerHeight / s * 1.12; // past the edges, so the torn border ends up off screen
    var fx = document.createElement('div');
    fx.className = 'zoom';
    fx.setAttribute('aria-hidden', 'true');
    fx.style.cssText = '--w:' + w + 'px;--h:' + h + 'px;--sx:' + box.width / s / w + ';--sy:' + box.height / s / h +
      ';--dx:' + ((box.left + box.width / 2 - frame.left) / s - 960) + 'px;--dy:' + ((box.top + box.height / 2 - frame.top) / s - 540) + 'px';
    fx.innerHTML = '<div class="zoom-block"></div><div class="zoom-face">' +
      '<span class="tile-pts">' + type(c, t).points + '</span><span class="tile-type">' + esc(type(c, t).name) + '</span></div>';
    return function () {
      var old = document.querySelector('.zoom');
      if (old) old.remove();
      // Keep the board in view behind the growing block until the block covers it.
      tile.style.visibility = 'hidden';
      var modal = board.querySelector('.modal');
      if (modal) modal.remove();
      fx.insertBefore(board, fx.firstChild);
      document.body.appendChild(fx);
      stage.firstElementChild.classList.add('arrive');
      setTimeout(function () { board.remove(); }, 700);
      setTimeout(function () { fx.remove(); }, 1450);
    };
  }

  // The scrambled letters hop, one at a time, to their places in the answer.
  function unscramble() {
    var from = [].map.call(stage.querySelectorAll('.letters:not(.solved) i'), function (el) {
      return { x: el.offsetLeft, y: el.offsetTop };
    });
    if (!from.length || calm.matches) return nothing;
    return function () {
      var row = stage.querySelector('.letters.solved');
      if (!row) return;
      var tiles = row.querySelectorAll('i');
      var step = Math.min(190, 2200 / tiles.length);
      [].forEach.call(tiles, function (el, n) {
        var at = from[+el.dataset.from];
        if (!at) return;
        el.style.setProperty('--dx', at.x - el.offsetLeft + 'px');
        el.style.setProperty('--dy', at.y - el.offsetTop + 'px');
        el.style.setProperty('--wait', 250 + n * step + 'ms');
      });
      row.style.setProperty('--end', 250 + tiles.length * step + 500 + 'ms');
      row.classList.add('go');
    };
  }

  function questionBody() {
    var q = S.q;
    var ty = type(q.c, q.t);
    var item = options(q.c, q.t)[q.o];
    var other = esc(teamName(1 - S.turn));
    var who = q.steal ? other + (q.revealed ? '’s steal' : ' can steal it') : esc(teamName(S.turn)) + '’s question';
    if (!q.revealed && timeUp()) who = q.steal ? 'Time’s up' : 'Time’s up' + (ty.steal ? ' · ' + other + ' can steal it' : '');
    var body = '<p class="q-kicker">' + who + (q.elf && !q.steal ? ' · buddy elf help, half points' : '') + '</p>';
    var phone = '<p class="q-phone">' + ICON.phone + 'The answer is on the player screen.</p>';
    if (ty.id === 'trivia') {
      body += '<p class="q-text' + (item.q.length > 150 ? ' long' : '') + '">' + esc(item.q) + '</p>';
    } else if (ty.id === 'scramble') {
      body += (q.revealed ? solvedTiles(item) : scrambleTiles(item.s)) + '<p class="q-hint">Hint: ' + esc(item.hint) + '</p>';
    } else if (ty.id === 'charades') {
      body += '<p class="q-text">One player acts it out.</p><p class="q-sub">Actions only. No sounds, no words.</p>' + (q.revealed ? '' : phone);
    } else if (ty.id === 'pictionary') {
      if (!q.revealed) {
        body += q.steal
          ? '<p class="q-text">What is it, ' + other + '?</p><p class="q-sub">Guess from the drawing before the clock runs out!</p>'
          : timeUp() ? '<p class="q-text">Pencils down!</p>'
          : '<p class="q-text">One player draws it.</p><p class="q-sub">No letters, no numbers, no talking. The clock starts with the first line.</p>' + phone;
      }
    }
    if (q.revealed && ty.id !== 'scramble') {
      body += '<div class="q-answer"><span>Answer</span><p class="' + (item.a.length > 60 ? 'long' : '') + '">' + esc(item.a) + '</p></div>';
    }
    if (q.pad) {
      body = '<div class="q-board"><canvas width="1800" height="1350" role="img" aria-label="The drawing"></canvas>' +
        '<p>The drawing shows up here</p></div><div class="q-side">' + body + '</div>';
    }
    return body;
  }

  function questionControls() {
    var q = S.q;
    var tm = q.timer;
    var canSteal = type(q.c, q.t).steal && !q.steal;
    var html = '<button class="btn sm white" data-act="close">Back to board</button>';
    if (!q.revealed && canSteal && timeUp()) {
      return html + '<span class="gap"></span><button class="btn" data-act="steal">' + esc(teamName(1 - S.turn)) + ' steals · ' + G.stealSeconds + ' sec</button>' +
        '<button class="btn red" data-act="reveal">Show answer</button>';
    }
    if (!q.revealed) html += '<button class="btn sm white" data-act="timer">' + (tm.running ? 'Pause timer' : 'Start timer') + '</button>';
    if (!q.revealed) {
      if (!q.steal) {
        html += '<button class="btn sm white' + (q.elf ? ' on' : '') + '" data-act="elf" aria-pressed="' + !!q.elf + '">Elf help ½</button>';
        if (freeOptions(q.c, q.t).length > 1) html += '<button class="btn sm white" data-act="swap">Different question</button>';
      }
      html += '<span class="gap"></span>' + (canSteal ? '<button class="btn" data-act="steal">Steal</button>' : '') +
        '<button class="btn red" data-act="reveal">Show answer</button>';
    } else {
      // Points are handed out once the answer is up.
      html += '<span class="gap"></span>' +
        '<button class="btn sm" data-act="award" data-who="0">+' + points(0) + ' ' + esc(teamName(0)) + '</button>' +
        '<button class="btn sm" data-act="award" data-who="1">+' + points(1) + ' ' + esc(teamName(1)) + '</button>' +
        '<button class="btn sm white" data-act="award" data-who="-1">No points</button>';
    }
    return html;
  }

  function roundBody() {
    var q = S.q;
    var rd = q.round;
    var ty = type(q.c, q.t);
    var team = rd.order[rd.turn];
    var bad = ty.id === 'bad';
    var last = rd.last ? '<p class="q-last">' + (rd.stage === 'live' ? 'That was: ' : 'Last one: ') + '<b>' + esc(rd.last) + '</b></p>' : '';
    var body;
    if (rd.stage === 'ready') {
      body = '<p class="q-kicker">Both teams get one turn</p>' +
        '<p class="q-text">' + esc(teamName(team)) + ' is up.</p>' +
        '<p class="q-sub">' + (bad
          ? 'One player holds the phone, which shows the answers. Everyone else guesses what is being badly described.'
          : 'One player holds the phone and describes each word without saying the forbidden words.') +
        ' Get as many as you can in ' + ty.seconds + ' seconds.</p>' + last;
    } else if (rd.stage === 'live') {
      body = '<p class="q-kicker">' + esc(teamName(team)) + ' · number ' + (rd.pos + 1) + '</p>';
      if (bad) {
        var item = roundCard(rd.decks[rd.turn][rd.pos]);
        body += '<p class="q-text' + (item.q.length > 110 ? ' long' : '') + '">' + esc(item.q) + '</p>';
      } else {
        body += '<p class="q-text">Guess the word!</p>';
      }
      body += last;
    } else {
      var a = rd.got[0], b = rd.got[1];
      body = '<p class="q-text">' + (a === b ? 'It’s a tie!' : esc(teamName(a > b ? 0 : 1)) + ' wins the round!') + '</p>' + last;
    }
    body += '<div class="round-score">' + [0, 1].map(function (i) {
      var done = rd.stage === 'done';
      var adj = function (d, sign, label) {
        return done ? '<button data-act="round-adj" data-team="' + i + '" data-d="' + d + '" aria-label="' + label + ' for ' + esc(teamName(i)) + '">' + sign + '</button>' : '';
      };
      return '<div class="' + (!done && team === i ? 'on' : '') + '">' + adj(-1, '−', 'One less') + '<b>' + rd.got[i] + '</b>' + adj(1, '+', 'One more') +
        '<span>' + esc(teamName(i)) + '</span></div>';
    }).join('') + '</div>';
    return body;
  }

  function roundControls() {
    var rd = S.q.round;
    var p = points();
    if (rd.stage === 'ready') {
      return (rd.turn === 0 ? '<button class="btn sm white" data-act="close">Back to board</button><span class="gap"></span>' : '') +
        '<button class="btn" data-act="round-start">Start ' + esc(teamName(rd.order[rd.turn])) + '’s turn</button>';
    }
    if (rd.stage === 'live') {
      return '<button class="btn sm white" data-act="timer">' + (S.q.timer.running ? 'Pause timer' : 'Resume timer') + '</button>' +
        '<button class="btn sm white" data-act="round-end">End turn</button><span class="gap"></span>' +
        '<button class="btn" data-act="round-got">Got it!</button>' +
        '<button class="btn red" data-act="round-pass">Pass</button>';
    }
    return '<p class="q-gains">' + [0, 1].map(function (i) {
      return esc(teamName(i)) + ' <b>+' + rd.got[i] * p + '</b>';
    }).join('<i></i>') + '</p><button class="btn" data-act="award" data-who="round">Add the points</button>';
  }

  views.question = function () {
    var q = S.q;
    var round = !!q.round;
    return '<section class="view v-q type-' + type(q.c, q.t).id + '">' + qHead() +
      '<div class="q-card brush">' + ribbon(q) + (round ? roundBody() : questionBody()) + '</div>' +
      '<footer class="q-controls">' + (round ? roundControls() : questionControls()) + '</footer>' +
    '</section>';
  };

  views.final = function () {
    var a = S.teams[0].score, b = S.teams[1].score;
    var headline = a === b ? 'It’s a tie!' : esc(teamName(a > b ? 0 : 1)) + ' wins!';
    return '<section class="view v-final">' + logo() +
      '<canvas class="confetti" width="1920" height="1080" aria-hidden="true"></canvas>' +
      '<div class="panel brush">' +
        '<p class="final-kicker">Final score</p>' +
        '<h2 class="final-title">' + headline + '</h2>' +
        '<div class="final-scores">' + [0, 1].map(function (i) {
          var win = a !== b && (i === 0 ? a > b : b > a);
          return '<div class="' + (win ? 'win' : '') + '"><b>' + S.teams[i].score + '</b><span>' + esc(teamName(i)) + '</span></div>';
        }).join('') + '</div>' +
      '</div>' +
      '<div class="row final-actions">' +
        (squaresOpen() ? '<button class="btn white" data-act="toboard">Back to the board</button>' : '') +
        '<button class="btn" data-act="again">Play again</button>' +
      '</div>' +
      '<p class="santa-says">' + G.santaSays.split(' ').map(function (word, i) {
        return '<span style="--i:' + i + '">' + esc(word) + '</span>';
      }).join(' ') + '</p>' +
      '<div class="santa-pop">' + window.CJFinale.santa() + '</div>' +
    '</section>';
  };

  function render() {
    document.body.dataset.phase = S.phase;
    stage.innerHTML = views[S.phase]();
    showDrawing();
    if (S.phase === 'final' && !calm.matches) {
      var gap = S.teams[0].score - S.teams[1].score;
      window.CJFinale.confetti(stage.querySelector('.confetti'), gap === 0 ? -1 : gap > 0 ? 0 : 1);
    }
    pairSig = '';
    fillPair();
  }

  // ---------- the Pictionary whiteboard ----------
  // The phone's strokes, read from the server a few times a second and drawn on the big screen.

  var pic = { pad: '', at: 0, board: null };

  function showDrawing() {
    var canvas = stage.querySelector('.q-board canvas');
    if (!canvas) return;
    if (pic.pad !== S.q.pad) pic = { pad: S.q.pad, at: 0, board: window.CJDraw.board() };
    pic.board.attach(canvas);
    canvas.parentNode.classList.toggle('on', pic.board.count() > 0);
  }

  function pullDrawing() {
    var q = S.phase === 'question' && S.q;
    if (!q || !q.pad || !room || pic.pad !== q.pad) return setTimeout(pullDrawing, 400);
    var now = pic;
    Sync.call('drawing', { params: { code: room.code, pad: now.pad, at: now.at } }).then(function (res) {
      if (now !== pic || !res.ops.length) return q.revealed ? 1000 : 180;
      now.at = res.at;
      now.board.apply(res.ops, !calm.matches);
      var box = stage.querySelector('.q-board');
      if (box) box.classList.add('on');
      // The first line starts the clock, unless the host already has.
      if (S.q === q && !q.begun && !q.revealed) { timerStart(); commit(); }
      return 120;
    }, function () { return 1200; }).then(function (wait) { setTimeout(pullDrawing, wait); });
  }

  // ---------- pairing box (QR code + room code) ----------

  var room = readJson(ROOM_KEY);
  if (!room || !room.code || !room.key) room = null;
  var net = { ok: false, tried: false, players: 0, since: 0, busy: false, dirty: true };
  var pairSig = '';

  function playUrl() {
    var url = new URL('play/', location.href);
    url.search = '';
    url.hash = '';
    if (room) url.searchParams.set('room', room.code);
    return url;
  }

  function fillPair() {
    var boxes = document.querySelectorAll('[data-pair]');
    var sig = (room ? room.code : '-') + '|' + net.ok + '|' + net.players + '|' + net.tried;
    if (!boxes.length || sig === pairSig) return;
    pairSig = sig;
    var html;
    if (!room) {
      html = '<p class="pair-msg">' + (net.tried
        ? 'Can’t reach the server, so the player screen is off for now. The game still works on this screen. Trying again…'
        : 'Getting a code…') + '</p>';
    } else {
      var url = playUrl();
      var qr = window.qrcode(0, 'M');
      qr.addData(url.href);
      qr.make();
      html = '<div class="qr">' + qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true }) + '</div>' +
        '<div class="pair-text">' +
          '<p>Scan with a phone, or open</p>' +
          '<p class="pair-url">' + esc(url.host + url.pathname) + '</p>' +
          '<p>and type the code</p>' +
          '<p class="pair-code">' + esc(room.code) + '</p>' +
          '<p class="pair-count ' + (net.players ? 'on' : '') + '">' + (!net.ok
            ? 'Reconnecting…'
            : net.players === 0 ? 'No phone connected yet'
            : net.players === 1 ? '1 phone connected' : net.players + ' phones connected') + '</p>' +
        '</div>';
    }
    boxes.forEach(function (box) { box.innerHTML = html; });
  }

  // ---------- talking to the server ----------

  // What the phones get: the game, plus the timer as "this much time left right now".
  function publicState() {
    var copy = JSON.parse(JSON.stringify(S));
    if (copy.q) copy.q.timerLeft = timerLeft();
    return copy;
  }

  function onPhoneTap(action) {
    if (action.type === 'pick') {
      if (S.phase === 'board' && S.phonePick && G.categories[action.c] && G.types[action.t]) openSquare(action.c, action.t);
    } else if (action.type === 'round') {
      var rd = S.q && S.q.round;
      if (rd && rd.stage === 'live' && rd.order[rd.turn] === action.team) roundMark(!!action.got, action.pos);
    }
  }

  var pushTimer = 0;
  function pushSoon() {
    net.dirty = true;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(talk, 30);
  }

  function talk() {
    if (net.busy) return;
    net.busy = true;
    var step = room ? Promise.resolve() : Sync.call('create', { body: {} }).then(function (made) {
      room = made;
      writeJson(ROOM_KEY, room);
      net.since = 0;
      net.dirty = true;
    });
    var sending = false;
    step.then(function () {
      var body = { code: room.code, key: room.key, since: net.since };
      sending = net.dirty;
      if (sending) {
        body.state = publicState();
        net.dirty = false;
      }
      return Sync.call('host', { body: body });
    }).then(function (res) {
      net.ok = true;
      net.players = res.players || 0;
      (res.actions || []).forEach(function (action) {
        net.since = Math.max(net.since, action.id);
        onPhoneTap(action);
      });
    }).catch(function (err) {
      net.ok = false;
      if (sending) net.dirty = true;
      // The room is gone (they last two days) or belongs to another screen: get a new one.
      if (room && (err.status === 404 || err.status === 403)) {
        room = null;
        writeJson(ROOM_KEY, null);
      }
    }).then(function () {
      net.busy = false;
      net.tried = true;
      fillPair();
      showNet();
    });
  }

  function showNet() {
    var el = document.getElementById('net');
    var inGame = S.phase === 'board' || S.phase === 'question';
    el.hidden = !(inGame && !net.ok);
    el.textContent = 'Player screen offline. Trying again…';
  }

  // Ask quickly during a round, so a tap on the phone shows up fast.
  setInterval(function () {
    var live = S.q && S.q.round && S.q.round.stage === 'live';
    if (document.hidden && !live) return;
    talk();
  }, 1000);
  setInterval(function () {
    if (S.q && S.q.round && S.q.round.stage === 'live') talk();
  }, 350);

  // ---------- buttons and keys ----------

  function slideNext() {
    if (S.slide === 1 && S.step < G.howToPlay.length) S.step++;
    else if (S.slide < slides.length - 1) S.slide++;
    else S.phase = S.inGame ? 'board' : 'setup';
    commit();
  }
  function slidePrev() {
    if (S.slide === 1 && S.step > 1) S.step--;
    else if (S.slide > 0) S.slide--;
    else if (S.inGame) S.phase = 'board';
    else { S.phase = 'title'; }
    commit();
  }

  var acts = {
    start: function () { saved = null; S = fresh(); S.phase = 'slides'; commit(); },
    skip: function () { saved = null; S = fresh(); S.phase = 'setup'; commit(); },
    resume: function () { S = saved; saved = null; if (S.phase === 'question' && !S.q) S.phase = 'board'; commit(); },
    next: slideNext,
    prev: slidePrev,
    rules: function () { S.phase = 'slides'; S.slide = 0; S.step = S.inGame ? G.howToPlay.length : 1; commit(); },
    mode: function (el) { S.mode = el.dataset.v; commit(); },
    phonepick: function () { S.phonePick = !S.phonePick; commit(); },
    begin: startGame,
    open: function (el) { openSquare(+el.dataset.c, +el.dataset.t); },
    adj: function (el) { S.teams[+el.dataset.team].score += +el.dataset.d; commit(); },
    pair: function () { ui.pair = true; render(); },
    unpair: function () { ui.pair = false; render(); },
    askend: function () { ui.confirmEnd = true; render(); },
    keep: function () { ui.confirmEnd = false; render(); },
    end: function () { ui.confirmEnd = false; S.phase = 'final'; commit(); },
    close: closeQuestion,
    time: function (el) { timerAdjust(+el.dataset.d); },
    timer: function () {
      var rd = S.q.round;
      if (rd && rd.stage !== 'live') return;
      if (S.q.timer.running) timerPause(); else timerStart();
      commit();
    },
    elf: function () { S.q.elf = !S.q.elf; commit(); },
    swap: swapQuestion,
    steal: steal,
    reveal: function () {
      var play = unscramble();
      S.q.revealed = true;
      timerPause();
      commit();
      play();
    },
    award: function (el) { award(el.dataset.who === 'round' ? 'round' : +el.dataset.who); },
    'round-start': roundStart,
    'round-got': function () { roundMark(true); },
    'round-pass': function () { roundMark(false); },
    'round-end': roundEndTurn,
    'round-adj': function (el) {
      var got = S.q.round.got;
      got[+el.dataset.team] = Math.max(0, got[+el.dataset.team] + +el.dataset.d);
      commit();
    },
    toboard: function () { S.phase = 'board'; commit(); },
    again: function () { S.phase = 'setup'; S.inGame = false; commit(); },
  };

  stage.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act], [data-stop]');
    if (!el || !stage.contains(el) || el.hasAttribute('data-stop') || el.disabled) return;
    acts[el.dataset.act](el);
  });

  stage.addEventListener('input', function (e) {
    var i = e.target.dataset.team;
    if (i === undefined) return;
    S.teams[+i].name = e.target.value;
    commit({ render: false });
  });

  function toggleFullscreen() {
    var doc = document;
    var root = doc.documentElement;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
    else (root.requestFullscreen || root.webkitRequestFullscreen || function () {}).call(root);
  }
  document.getElementById('fullscreen').addEventListener('click', toggleFullscreen);

  document.addEventListener('keydown', function (e) {
    if (e.target.matches('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (k === 'f' || k === 'F') return toggleFullscreen();
    if (S.phase === 'slides') {
      if (k === 'ArrowRight' || k === ' ' || k === 'PageDown') { e.preventDefault(); slideNext(); }
      if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); slidePrev(); }
    } else if (S.phase === 'question' && (k === '+' || k === '=' || k === '-')) {
      timerAdjust(k === '-' ? -10 : 10);
    } else if (S.phase === 'question' && !S.q.round) {
      if ((k === 't' || k === 'T') && !S.q.revealed) acts.timer();
      if (k === 's' || k === 'S') steal();
      if ((k === 'a' || k === 'A') && !S.q.revealed) acts.reveal();
    }
  });

  // ---------- fit the 1920 x 1080 stage to the window ----------

  function fit() {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    document.documentElement.style.setProperty('--s', s);
  }
  window.addEventListener('resize', fit);
  fit();

  render();
  talk();
  pullDrawing();
})();
