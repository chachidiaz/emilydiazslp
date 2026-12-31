// Christmas Jeopardy, the ending: confetti for the winners, then Santa in a sombrero.
// host.js draws the final screen with CJFinale.santa() in it, then calls CJFinale.confetti(canvas, side).
// The order and timing of everything else is in game.css, under "the ending".
(function () {
  'use strict';

  var TAU = Math.PI * 2;

  // Pompoms hanging off the front of the brim, following its curve.
  function pompoms() {
    var out = '';
    var colors = ['#fbf4e6', '#a8323e', '#0e6a3b', '#e0a526'];
    for (var i = 0; i <= 12; i++) {
      var a = Math.PI * (0.04 + 0.92 * i / 12);
      out += '<circle cx="' + (360 - Math.cos(a) * 338).toFixed(1) + '" cy="' + (262 + Math.sin(a) * 78).toFixed(1) + '" r="15" fill="' + colors[i % 4] + '"/>';
    }
    return out;
  }

  function santa() {
    return '<svg class="santa" viewBox="0 0 720 960" role="img" aria-label="Santa in a sombrero, waving">' +
      // coat (it carries on well below, for screens taller than the stage)
      '<path d="M120 950 H600 V1700 H120Z" fill="#a8323e"/><path d="M120 950 H176 V1700 H120Z" fill="#84222d"/><path d="M326 950 H394 V1700 H326Z" fill="#fbf4e6"/>' +
      '<path d="M120 960 C100 760 170 610 360 600 C550 610 620 760 600 960Z" fill="#a8323e"/>' +
      '<path d="M120 960 C108 840 128 740 180 676 C158 770 160 870 176 960Z" fill="#84222d"/>' +
      '<rect x="326" y="620" width="68" height="340" rx="20" fill="#fbf4e6"/>' +
      '<path d="M112 856 C270 892 450 892 608 856 L606 920 C450 954 270 954 113 920Z" fill="#2a1a16"/>' +
      '<rect x="296" y="862" width="128" height="90" rx="14" fill="#e0a526"/><rect x="324" y="886" width="72" height="42" rx="6" fill="#2a1a16"/>' +
      // resting arm
      '<path d="M160 690 C84 730 58 820 92 892" fill="none" stroke="#a8323e" stroke-width="92" stroke-linecap="round"/>' +
      '<path d="M52 868 L136 838" stroke="#fbf4e6" stroke-width="44" stroke-linecap="round"/>' +
      '<circle cx="112" cy="908" r="46" fill="#0e6a3b"/>' +
      // waving arm
      '<g class="santa-wave">' +
        '<path d="M556 700 C632 690 668 630 662 560" fill="none" stroke="#a8323e" stroke-width="88" stroke-linecap="round"/>' +
        '<path d="M616 556 L706 548" stroke="#fbf4e6" stroke-width="44" stroke-linecap="round"/>' +
        '<path d="M626 528 C612 470 624 424 658 420 C694 418 706 470 698 526Z" fill="#0e6a3b"/>' +
        '<path d="M634 512 C604 502 592 474 602 460 C616 446 636 466 646 488Z" fill="#0e6a3b"/>' +
      '</g>' +
      '<g class="santa-head">' +
        // hair, face
        '<path d="M196 330 C176 470 200 540 250 580 L470 580 C520 540 544 470 524 330Z" fill="#fff"/>' +
        '<path d="M226 300 H494 V430 C494 520 430 560 360 560 C290 560 226 520 226 430Z" fill="#e9b48f"/>' +
        '<circle cx="262" cy="452" r="30" fill="#d98573"/><circle cx="458" cy="452" r="30" fill="#d98573"/>' +
        // beard, mouth, moustache, nose
        '<path d="M212 440 C226 500 270 492 300 484 C330 474 390 474 420 484 C450 492 494 500 508 440 C540 560 500 640 450 676 C424 700 400 696 360 740 C320 696 296 700 270 676 C220 640 180 560 212 440Z" fill="#fff"/>' +
        '<path d="M212 440 C180 560 220 640 270 676 C296 700 320 696 360 740 C330 690 300 672 276 640 C236 590 214 520 212 440Z" fill="#e7dcc6"/>' +
        '<ellipse class="santa-mouth" cx="360" cy="548" rx="40" ry="28" fill="#5e0a0d"/>' +
        '<path d="M360 488 C320 470 266 486 236 536 C286 560 340 546 360 516 C380 546 434 560 484 536 C454 486 400 470 360 488Z" fill="#fff" stroke="#e7dcc6" stroke-width="5"/>' +
        '<ellipse cx="360" cy="474" rx="34" ry="28" fill="#d98573"/>' +
        // eyes, brows
        '<g class="santa-eyes" fill="#2a1a16"><ellipse cx="306" cy="414" rx="13" ry="17"/><ellipse cx="414" cy="414" rx="13" ry="17"/></g>' +
        '<path d="M274 378 Q304 354 336 376 M384 376 Q416 354 446 378" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round"/>' +
        // sombrero: far brim, crown, band, near brim, trim
        '<g class="santa-hat">' +
          '<ellipse cx="360" cy="256" rx="346" ry="84" fill="#b97a1c"/>' +
          '<path d="M222 266 C232 150 280 26 330 18 Q360 6 390 18 C440 26 488 150 498 266 C450 300 270 300 222 266Z" fill="#e0a526"/>' +
          '<path d="M222 266 C232 150 280 26 330 18 C296 90 276 190 282 288 C254 284 232 276 222 266Z" fill="#c98d1f"/>' +
          '<path d="M233 200 C310 230 410 230 487 200 L498 262 C450 300 270 300 222 262Z" fill="#a8323e"/>' +
          '<path d="M232 246 L262 222 L290 262 L322 230 L350 268 L382 231 L412 264 L444 226 L488 246" fill="none" stroke="#fbf4e6" stroke-width="11" stroke-linejoin="round" stroke-linecap="round"/>' +
          '<path d="M14 256 C30 200 60 214 100 240 C170 290 550 290 620 240 C660 214 690 200 706 256 C690 372 30 372 14 256Z" fill="#e0a526"/>' +
          '<path d="M48 262 C130 340 590 340 672 262" fill="none" stroke="#0e6a3b" stroke-width="12" stroke-linecap="round"/>' +
          '<path d="M66 240 C150 312 570 312 654 240" fill="none" stroke="#fbf4e6" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 20"/>' +
          pompoms() +
        '</g>' +
      '</g>' +
    '</svg>';
  }

  // side: 0 or 1 for the winning team (their color leads), or -1 for a tie.
  function confetti(canvas, side) {
    var ctx = canvas.getContext('2d');
    var lead = side === 0 ? '#a8323e' : '#0e6a3b';
    var colors = ['#a8323e', '#0e6a3b', '#e0a526', '#ffffff', '#c8434f', '#1c8a50'];
    if (side >= 0) colors.push(lead, lead);
    var bits = [];
    var began = performance.now();
    var before = began;
    var bursts = [0, 700, 1500, 5300];       // the last one greets Santa
    var rainUntil = 9000;

    function bit(x, y, vx, vy) {
      bits.push({ x: x, y: y, vx: vx, vy: vy, w: 14 + Math.random() * 14, h: 9 + Math.random() * 9, turn: Math.random() * TAU,
        spin: (Math.random() - .5) * 9, flip: Math.random() * TAU, round: Math.random() < .25, color: colors[Math.floor(Math.random() * colors.length)] });
    }
    function burst() {
      for (var i = 0; i < 80; i++) {
        var up = 900 + Math.random() * 900, over = 200 + Math.random() * 900;
        bit(-10, 1000, over, -up);
        bit(1930, 1000, -over, -up);
      }
    }
    function frame(now) {
      if (!canvas.isConnected) return;       // the host left this screen
      var dt = Math.min(.04, (now - before) / 1000);
      var t = now - began;
      before = now;
      while (bursts.length && t >= bursts[0]) { bursts.shift(); burst(); }
      if (t < rainUntil && Math.random() < dt * 45) bit(Math.random() * 1920, -30, (Math.random() - .5) * 120, 120);
      ctx.clearRect(0, 0, 1920, 1080);
      bits = bits.filter(function (b) { return b.y < 1120; });
      bits.forEach(function (b) {
        b.vx *= 1 - 1.1 * dt;
        b.vy += (b.vy < 240 ? 1100 : 0) * dt;
        if (b.vy > 240) b.vy = 240;
        b.flip += 7 * dt;
        b.turn += b.spin * dt;
        b.x += (b.vx + Math.sin(b.flip * .5) * 50) * dt;
        b.y += b.vy * dt;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.turn);
        ctx.scale(1, Math.cos(b.flip));
        ctx.fillStyle = b.color;
        if (b.round) { ctx.beginPath(); ctx.arc(0, 0, b.h * .8, 0, TAU); ctx.fill(); }
        else ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      });
      if (bits.length || t < rainUntil) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  window.CJFinale = { santa: santa, confetti: confetti };
})();
