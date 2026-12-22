/* محرك العرض: تحجيم المسرح، المشاهد، الشخصيات، الحبل، الجسيمات، الكاميرا */
(function () {
  'use strict';
  var W = 1600, H = 900;
  var SPEED = /[?&]fast=1/.test(location.search) ? 0.08 : 1;   // وضع الاختبار السريع
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage');

  /* ---------- تحجيم المسرح ليملأ الشاشة كلعبة ---------- */
  function fit() {
    var s = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
    document.documentElement.style.setProperty('--stage-scale', s);
    var portrait = window.innerHeight > window.innerWidth * 1.15 && window.innerWidth < 900;
    $('rotate-hint').classList.toggle('show', portrait);
  }
  window.addEventListener('resize', fit); fit();

  /* ---------- المشاهد ---------- */
  var current = null;
  function show(id) {
    var next = $(id);
    if (current === next) return;
    if (current) { current.classList.remove('active'); current.classList.add('leaving'); var c = current; setTimeout(function () { c.classList.remove('leaving'); }, 650); }
    next.classList.add('active');
    current = next;
    document.body.dataset.scene = id;
  }

  /* ---------- الشخصيات ---------- */
  /* الأبعاد الأصلية لكل وضعية، وموضع الحبل المرسوم داخل الصورة عند حافتيها (نسبة من الارتفاع).
     كل الصور مرسومة والفتاة تميل إلى اليسار والحبل يخرج من يمينها نحو المنافس:
     الأحمر (يسار الساحة) يُعرض كما هو، والأزرق (يمينها) يُعكس. in = الحافة القريبة من المنتصف، out = الحافة الخارجية. */
  var SPR = {
    blue: { grip: { w: 236, h: 309, in: 0.42, out: 0.46, outX: 0.52 }, pull: { w: 251, h: 289, in: 0.335, out: 0.374 }, balance: { w: 252, h: 267, in: 0.37, out: 0.353, loose: true },
      mud: { w: 273, h: 218 }, celebrate: { w: 192, h: 306 }, stand: { w: 173, h: 312 } },
    red: { grip: { w: 236, h: 309, in: 0.418, out: 0.531 }, pull: { w: 251, h: 312, in: 0.382, out: 0.36 }, balance: { w: 252, h: 266, in: 0.37, out: 0.352, loose: true },
      mud: { w: 284, h: 282 }, celebrate: { w: 213, h: 308 }, stand: { w: 184, h: 312 } }
  };
  /* مسار الحبل داخل كل صورة (مقيس من الصور نفسها): نقاط من الحافة الخارجية إلى الداخلية، نسبةً للعرض والارتفاع */
  var ENGINE_DEBUG = {};
  var ROPE = {"blue-grip": [[0.551, 0.453], [0.712, 0.437], [0.771, 0.439], [0.831, 0.431], [0.89, 0.429], [0.949, 0.422], [0.992, 0.421]], "blue-pull": [[0.012, 0.374], [0.15, 0.372], [0.661, 0.356], [0.749, 0.339], [0.789, 0.342], [0.845, 0.341], [0.9, 0.34], [0.956, 0.337], [0.992, 0.337]], "red-grip": [[0.551, 0.443], [0.712, 0.43], [0.771, 0.441], [0.831, 0.431], [0.89, 0.427], [0.949, 0.423], [0.992, 0.419]], "red-pull": [[0.012, 0.42], [0.17, 0.414], [0.661, 0.378], [0.749, 0.391], [0.789, 0.387], [0.845, 0.387], [0.9, 0.385], [0.956, 0.384], [0.992, 0.382]]};
  var SIZE = { front: 1.12, back: 0.95 };            // مقياس الارتفاع نسبةً للأبعاد الأصلية
  var BASE = { front: 872, back: 842 };              // خط الأرض
  var ANCHOR = { blue: { front: 1000, back: 1335 }, red: { front: 600, back: 265 } };
  var crew = {};
  ['blue', 'red'].forEach(function (t) {
    crew[t] = {};
    ['front', 'back'].forEach(function (s) {
      var el = document.querySelector('.g[data-team="' + t + '"][data-slot="' + s + '"]');
      var hand = document.querySelector('.g.hand[data-hand="' + t + '"][data-slot="' + s + '"]');
      crew[t][s] = { el: el, hand: hand, pose: 'grip', dx: 0, dy: 0, rot: 0 };
    });
  });

  function setPose(team, pose, slot) {
    (slot ? [slot] : ['front', 'back']).forEach(function (s) {
      var c = crew[team][s];
      if (c.pose === pose) return;
      c.pose = pose;
      c.el.src = 'assets/sprites/' + team + '-' + pose + '.webp';
      if (c.hand) {
        var has = !!ROPE[team + '-' + pose];
        c.hand.hidden = !has;
        if (has) c.hand.src = 'assets/sprites/' + team + '-' + pose + '-hands.webp';
      }
    });
  }

  var rope = { off: 0, target: 0, from: 0, t0: 0, dur: 1, ease: 'back', tension: 0, unit: 230 / 3 };
  // شدّ مستمر: الحبل لا يسكن أبداً؛ الفريقان يتجاذبان دائماً
  var tug = { amp: 5, struggle: false, beat: 0, danger: null, lean: { blue: 0, red: 0 } };
  function struggle(on) {
    tug.struggle = !!on; tug.amp = on ? 14 : 5;
    if (!on) { ['blue', 'red'].forEach(function (t) { if (crew[t].front.pose === 'pull' || crew[t].front.pose === 'balance') setPose(t, 'grip'); }); }
    if (on) tug.beat = -1;
  }
  function setDanger(team) { tug.danger = team || null; }
  function setUnit(winTarget) { rope.unit = 235 / winTarget; }

  function ease(t, kind) {
    if (kind === 'back') { var c1 = 1.70158 * 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
    if (kind === 'in') return t * t * t;
    return 1 - Math.pow(1 - t, 3);
  }
  function moveRope(toSteps, dur, kind) {
    rope.from = rope.off; rope.target = toSteps * rope.unit; rope.t0 = performance.now(); rope.dur = (dur || 900) * SPEED; rope.ease = kind || 'back';
  }
  function snapRope(steps) { rope.off = rope.from = rope.target = steps * rope.unit; }

  function layout(now) {
    if (rope.off !== rope.target) {
      var t = Math.min(1, (now - rope.t0) / rope.dur);
      rope.off = rope.from + (rope.target - rope.from) * ease(t, rope.ease);
      if (t >= 1) rope.off = rope.target;
    }
    var jit = rope.tension ? (Math.sin(now / 28) * rope.tension) : 0;
    // تأرجح الشد المستمر (موجتان متداخلتان) + نبض «هيلا هوب» أثناء التحدي
    var sway = Math.sin(now / 610) * tug.amp + Math.sin(now / 237) * tug.amp * 0.35;
    if (tug.struggle) {
      var beat = Math.floor(now / (520 * Math.max(SPEED, 0.5)));
      if (beat !== tug.beat) {
        tug.beat = beat;
        var lead = beat % 2 ? 'blue' : 'red';
        setPose(lead, 'pull'); setPose(lead === 'blue' ? 'red' : 'blue', 'grip');
        tug.lean[lead] = 1; tug.lean[lead === 'blue' ? 'red' : 'blue'] = -0.5;
      }
      sway += (tug.beat % 2 ? 1 : -1) * 7;
    } else { tug.lean.blue *= 0.9; tug.lean.red *= 0.9; }
    jit += sway;
    var pts = {};
    ['blue', 'red'].forEach(function (t) {
      ['back', 'front'].forEach(function (s) {
        var c = crew[t][s], sp = SPR[t][c.pose], k = SIZE[s];
        var w = sp.w * k, h = sp.h * k;
        var shiver = tug.danger === t ? Math.sin(now / 35 + (s === 'back' ? 1 : 0)) * 3 : 0;
        var ax = ANCHOR[t][s] + rope.off + c.dx + (s === 'front' ? jit : jit * 0.6) + shiver;
        var left = t === 'blue' ? ax : ax - w;
        var top = BASE[s] - h + c.dy;
        var breathe = 1 + Math.sin(now / 420 + (t === 'blue' ? 0 : 1.7) + (s === 'back' ? 0.9 : 0)) * 0.008;
        c.el.style.width = w + 'px'; c.el.style.height = h + 'px';
        // الميل للخلف (بعيداً عن المنتصف) = دوران سالب في اتجاه الصورة الأصلي
        var deg = c.rot - (c.pose === 'mud' || c.pose === 'celebrate' ? 0 : tug.lean[t] * (s === 'front' ? 3 : 2));
        c.el.style.transform = 'translate(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px)' +
          (t === 'blue' ? ' scaleX(-1)' : '') + ' rotate(' + deg.toFixed(2) + 'deg) scaleY(' + breathe.toFixed(4) + ')';
        if (c.hand && !c.hand.hidden) { c.hand.style.width = c.el.style.width; c.hand.style.height = c.el.style.height; c.hand.style.transform = c.el.style.transform; }
        if (sp.in != null) {
          // نقطتا الحبل عند حافتي الصورة بعد الدوران، ليمر الحبل المرسوم في يدي الطالبة تماماً
          var rad = deg * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad), cx = w / 2, cy = h / 2;
          var edge = function (nx, fy) {
            var x0 = nx - cx, y0 = h * fy - cy, xr = x0 * cs - y0 * sn, yr = x0 * sn + y0 * cs;
            return { x: left + (t === 'blue' ? cx - xr : cx + xr), y: top + cy + yr };
          };
          var line = ROPE[t + '-' + c.pose];
          pts[t + s] = { inner: edge(w - 3, sp.in), outer: edge(sp.outX != null ? w * sp.outX : 3, sp.out), loose: !!sp.loose,
            line: line ? line.map(function (q) { return edge(q[0] * w, q[1]); }) : null };
        }
        c.box = { x: left, y: top, w: w, h: h };
      });
    });
    drawRope(pts, now);
  }

  /* ---------- الحبل ---------- */
  var rc = $('rope').getContext('2d');
  function ropePath(points) {
    rc.beginPath();
    rc.moveTo(points[0].x, points[0].y);
    for (var i = 1; i < points.length - 1; i++) {
      var mx = (points[i].x + points[i + 1].x) / 2, my = (points[i].y + points[i + 1].y) / 2;
      rc.quadraticCurveTo(points[i].x, points[i].y, mx, my);
    }
    var l = points[points.length - 1]; rc.lineTo(l.x, l.y);
  }
  function drawRope(p, now) {
    rc.clearRect(0, 0, W, H);
    if (!p.bluefront || !p.redfront) return;
    // حبل واحد متصل: من طرفه خلف الحمراء الخلفية، عبر قبضات الطالبات الأربع، إلى طرفه خلف الزرقاء الخلفية
    function girl(g, reverse) {
      if (!g) return [];
      var l = g.line ? g.line.slice() : [g.outer, g.inner];
      return reverse ? l.reverse() : l;
    }
    var red = girl(p.redback).concat(girl(p.redfront)), blue = girl(p.bluefront, true).concat(girl(p.blueback, true));
    var rf = red[red.length - 1], bf = blue[0];
    var sag = 6 - Math.min(5, rope.tension * 2) + Math.sin(now / 600) * 1.2;
    var mid = { x: (rf.x + bf.x) / 2, y: (rf.y + bf.y) / 2 + sag };
    var r0 = red[0], b1 = blue[blue.length - 1];
    var tailR = [{ x: r0.x - 300, y: r0.y + 120 }, { x: r0.x - 240, y: r0.y + 46 }, { x: r0.x - 170, y: r0.y + 6 }, { x: r0.x - 90, y: r0.y + 1 }], tailB = [{ x: b1.x + 90, y: b1.y + 1 }, { x: b1.x + 170, y: b1.y + 6 }, { x: b1.x + 240, y: b1.y + 46 }, { x: b1.x + 300, y: b1.y + 120 }];
    var all = tailR.concat(red, [mid], blue, tailB);
    strokeRope(all, 12);
    ENGINE_DEBUG.last = { path: samplePath(all), pts: p };
    flag(mid.x, mid.y, now);
  }
  /* الحبل يُرسم بنقش مأخوذ من حبل الصور نفسها (rope-tile.png) ليكون حبلاً واحداً بنمط واحد */
  var ropeTile = new Image(); ropeTile.src = 'assets/sprites/rope-tile.png';
  function samplePath(points) {
    var out = [points[0]];
    function quad(p0, c, p1) {
      var n = Math.max(2, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y) / 2));
      for (var i = 1; i <= n; i++) { var t = i / n, u = 1 - t; out.push({ x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y }); }
    }
    var cur = points[0];
    for (var i = 1; i < points.length - 1; i++) {
      var m = { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 };
      quad(cur, points[i], m); cur = m;
    }
    var l = points[points.length - 1]; quad(cur, { x: (cur.x + l.x) / 2, y: (cur.y + l.y) / 2 }, l);
    return out;
  }
  function strokeRope(pts, th) {
    th = th || 13;
    // ظل
    rc.save(); rc.translate(0, 70); rc.globalAlpha = 0.18; rc.filter = 'blur(6px)';
    rc.lineWidth = th + 4; rc.strokeStyle = '#000'; rc.lineCap = 'round'; ropePath(pts); rc.stroke(); rc.restore();
    if (!ropeTile.complete || !ropeTile.naturalWidth) {
      rc.lineCap = 'round'; rc.lineWidth = th; rc.strokeStyle = '#b07f44'; ropePath(pts); rc.stroke(); return;
    }
    var tw = ropeTile.naturalWidth, tht = ropeTile.naturalHeight, k = th / tht, sp = samplePath(pts);
    var d = -rope.off;   // يتحرك النقش مع الحبل عند الشد
    for (var i = 1; i < sp.length; i++) {
      var a = sp[i - 1], b = sp[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 0.01) continue;
      var u = ((Math.floor(d / k) % tw) + tw) % tw;
      rc.save(); rc.translate(a.x, a.y); rc.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      rc.drawImage(ropeTile, u, 0, 1, tht, -0.3, -th / 2, len + 0.8, th);
      rc.restore();
      d += len;
    }
  }
  // شريط المنتصف الأحمر
  function flag(fx, fy, now) {
    rc.save(); rc.translate(fx, fy);
    var sway = Math.sin(now / 260) * 0.08 + rope.tension * 0.02 * Math.sin(now / 40);
    rc.rotate(sway);
    var g = rc.createLinearGradient(-14, 0, 14, 0); g.addColorStop(0, '#8d0f1d'); g.addColorStop(0.5, '#e23343'); g.addColorStop(1, '#8d0f1d');
    rc.fillStyle = g;
    rc.beginPath(); rc.moveTo(-15, -12); rc.lineTo(15, -12); rc.lineTo(13, 62); rc.lineTo(0, 52); rc.lineTo(-13, 62); rc.closePath(); rc.fill();
    rc.fillStyle = '#c22232'; rc.fillRect(-17, -14, 34, 16);
    rc.restore();
  }

  /* ---------- الجسيمات ---------- */
  var fxc = $('fx').getContext('2d'), parts = [];
  function emit(kind, x, y, n, opt) {
    opt = opt || {};
    for (var i = 0; i < n; i++) {
      var a = (opt.angle != null ? opt.angle : -Math.PI / 2) + (Math.random() - 0.5) * (opt.spread || Math.PI);
      var sp = (opt.speed || 6) * (0.4 + Math.random() * 0.8);
      parts.push({
        k: kind, x: x + (Math.random() - 0.5) * (opt.w || 20), y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1, decay: opt.decay || (0.012 + Math.random() * 0.02), s: (opt.size || 8) * (0.5 + Math.random()),
        c: opt.colors ? opt.colors[(Math.random() * opt.colors.length) | 0] : '#fff', g: opt.gravity != null ? opt.gravity : 0.25,
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3
      });
    }
  }
  function drawParts() {
    fxc.clearRect(0, 0, W, H);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.life -= p.decay; p.r += p.vr;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      fxc.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
      fxc.fillStyle = p.c;
      if (p.k === 'star') {
        fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.r); star(fxc, p.s); fxc.restore();
      } else if (p.k === 'mud') {
        fxc.beginPath(); fxc.ellipse(p.x, p.y, p.s, p.s * 0.75, p.r, 0, Math.PI * 2); fxc.fill();
      } else if (p.k === 'ring') {
        fxc.strokeStyle = p.c; fxc.lineWidth = 6 * p.life; fxc.beginPath(); fxc.arc(p.x, p.y, (1 - p.life) * p.s, 0, Math.PI * 2); fxc.stroke();
      } else {
        fxc.beginPath(); fxc.arc(p.x, p.y, p.s * (1.6 - p.life * 0.6), 0, Math.PI * 2); fxc.fill();
      }
    }
    fxc.globalAlpha = 1;
  }
  function star(c, s) {
    c.beginPath();
    for (var i = 0; i < 10; i++) { var r = i % 2 ? s * 0.45 : s, a = i * Math.PI / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill();
  }

  /* ---------- قصاصات الاحتفال (فوق كل المشاهد) ---------- */
  var cfc = $('confetti').getContext('2d'), conf = [], confUntil = 0;
  function confetti(ms) {
    confUntil = performance.now() + (ms || 4000);
  }
  function drawConfetti(now) {
    if (now < confUntil && conf.length < 260) {
      for (var i = 0; i < 6; i++) conf.push({ x: Math.random() * W, y: -20, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25, w: 8 + Math.random() * 8, h: 4 + Math.random() * 6, c: ['#ffd34d', '#ff5a6e', '#4da3ff', '#5ee0a0', '#c38cff', '#ffffff'][(Math.random() * 6) | 0] });
    }
    cfc.clearRect(0, 0, W, H);
    for (var j = conf.length - 1; j >= 0; j--) {
      var p = conf[j]; p.x += p.vx + Math.sin((now + j * 50) / 300) * 0.8; p.y += p.vy; p.r += p.vr;
      if (p.y > H + 30) { conf.splice(j, 1); continue; }
      cfc.save(); cfc.translate(p.x, p.y); cfc.rotate(p.r); cfc.fillStyle = p.c; cfc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); cfc.restore();
    }
  }

  /* ---------- الكاميرا ---------- */
  var cam = $('cam'), shakeUntil = 0, shakeAmp = 0, zoom = { s: 1, x: 800, y: 600, ts: 1, tx: 800, ty: 600 };
  function shake(ms, amp) { shakeUntil = performance.now() + ms; shakeAmp = amp || 10; }
  function focus(x, y, s) { zoom.tx = x; zoom.ty = y; zoom.ts = s; }
  function camTick(now) {
    zoom.s += (zoom.ts - zoom.s) * 0.06; zoom.x += (zoom.tx - zoom.x) * 0.06; zoom.y += (zoom.ty - zoom.y) * 0.06;
    var sx = 0, sy = 0;
    if (now < shakeUntil) { var k = (shakeUntil - now) / 400; sx = (Math.random() - 0.5) * shakeAmp * Math.min(1, k); sy = (Math.random() - 0.5) * shakeAmp * Math.min(1, k); }
    cam.style.transformOrigin = zoom.x + 'px ' + zoom.y + 'px';
    cam.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) scale(' + zoom.s.toFixed(4) + ')';
  }

  /* ---------- الحلقة ---------- */
  var running = true;
  function loop(now) {
    if (document.body.dataset.scene === 'sc-arena') { layout(now); camTick(now); }
    drawParts(); drawConfetti(now);
    if (running) requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms * SPEED); }); }

  /* ---------- مقاطع الحركة ---------- */
  var feet = function (t, s) { var b = crew[t][s].box || { x: 0, y: 0, w: 0, h: 0 }; return { x: b.x + b.w / 2, y: b.y + b.h - 8 }; };

  async function pullAnim(team, toSteps, half) {
    var other = team === 'blue' ? 'red' : 'blue', dir = team === 'blue' ? 1 : -1;
    struggle(false);
    rope.tension = 3;
    SFX.play('creak');
    // «هيلا… هوب!»: شدتان قصيرتان ثم الشدة الكبرى
    var base = rope.target / rope.unit;
    for (var h = 0; h < (half ? 1 : 2); h++) {
      setPose(team, 'pull'); setPose(other, 'grip'); SFX.play('heave');
      moveRope(base + dir * 0.12 * (h + 1), 180, 'out'); tug.lean[team] = 1.4; tug.lean[other] = -1;
      await wait(220);
      setPose(team, 'grip'); setPose(other, 'grip');
      moveRope(base + dir * 0.04, 160, 'out');
      await wait(170);
    }
    setPose(team, 'pull'); setPose(other, 'grip');
    rope.tension = 1.2; tug.lean[team] = 1.8; tug.lean[other] = -1.4;
    SFX.play('pull'); SFX.swell(half ? 0.25 : 0.45, 1.8);
    moveRope(toSteps, half ? 800 : 1000, 'back');
    ['front', 'back'].forEach(function (s) {
      var f = feet(team, s);
      emit('dust', f.x, f.y, half ? 10 : 18, { colors: ['rgba(214,190,140,.9)', 'rgba(170,140,95,.8)'], speed: 3, size: 10, gravity: -0.02, decay: 0.02, w: 60 });
    });
    shake(300, half ? 4 : 8);
    if (!half) {
      // المنافسة الأمامية تتعثر وتكاد تسقط ثم تستعيد توازنها
      await wait(260);
      var of = crew[other].front;
      of.rot = 16; of.dy = 14; of.dx = dir * 18;   // تنجرّ للأمام نحو المنتصف
      SFX.play('stumble');
      var fo = feet(other, 'front');
      emit('dust', fo.x, fo.y, 22, { colors: ['rgba(214,190,140,.9)', 'rgba(150,120,80,.85)'], speed: 4, size: 12, gravity: -0.03, decay: 0.022, w: 80 });
      await wait(560);
      of.rot = 0; of.dy = 0; of.dx = 0;
      await wait(330);
    } else await wait(900);
    rope.tension = 0;
    setPose(other, 'grip');
    await wait(250);
    setPose(team, 'grip');
  }

  /* ردّ فعل الفريق لحظة الإجابة: استعداد للشد عند الاختيار، وانزلاق خفيف عند الخطأ (الحبل لا يتحرك للمنافس) */
  async function react(team, kind) {
    var f = crew[team].front, b = crew[team].back, other = team === 'blue' ? 'red' : 'blue';
    if (kind === 'ready') {
      struggle(false); setPose(team, 'pull'); setPose(other, 'grip'); tug.lean[team] = 1.2; rope.tension = 1.5; SFX.play('creak');
      await wait(380); rope.tension = 0;
    } else if (kind === 'miss') {
      setPose(team, 'grip'); f.rot = 8; f.dy = 6; b.rot = 5; tug.lean[other] = 0.8; SFX.play('stumble');
      await wait(420); f.rot = 0; f.dy = 0; b.rot = 0;
    } else if (kind === 'calm') { setPose(team, 'grip'); setPose(other, 'grip'); }
  }

  async function boutAnim(winner) {
    var loser = winner === 'blue' ? 'red' : 'blue';
    var dir = winner === 'blue' ? 1 : -1;
    setPose(winner, 'pull'); setPose(loser, 'balance');
    rope.tension = 2; SFX.play('pull');
    moveRope(rope.target / rope.unit + dir * 1.2, 700, 'out');
    await wait(650);
    // سقوط في الطين
    var lf = crew[loser].front;
    setPose(loser, 'mud', 'front');
    lf.dx = (winner === 'blue' ? 418 : -418) - rope.target; lf.dy = -18;
    rope.tension = 0; setDanger(null); struggle(false);
    SFX.play('splash'); shake(600, 18);
    var mx = 800, my = 800;
    emit('mud', mx, my, 70, { colors: ['#5b3a1c', '#6e4722', '#7f5530', '#4a2e15'], speed: 13, size: 11, gravity: 0.45, spread: Math.PI * 0.9, decay: 0.012, w: 160 });
    emit('ring', mx, my + 20, 2, { colors: ['rgba(120,80,40,.6)'], speed: 0, size: 260, gravity: 0, decay: 0.02 });
    focus(mx, 700, 1.12);
    await wait(420);
    // الزميلة الخلفية تُسحب أيضاً وتنزلق فوق الطين
    var lb = crew[loser].back;
    lb.rot = 24; lb.dx = (winner === 'blue' ? 1 : -1) * 120;
    SFX.play('stumble');
    await wait(260);
    setPose(loser, 'mud', 'back'); lb.rot = 0;
    lb.dx = (winner === 'blue' ? 565 : -565) - rope.target; lb.dy = 30;
    SFX.play('splash'); shake(400, 12);
    emit('mud', mx + (winner === 'blue' ? -60 : 60), my + 20, 45, { colors: ['#5b3a1c', '#6e4722', '#7f5530'], speed: 11, size: 10, gravity: 0.45, spread: Math.PI * 0.9, decay: 0.014, w: 120 });
    await wait(300);
    setPose(winner, 'celebrate');
    ['front', 'back'].forEach(function (sl) { crew[winner][sl].dx = -rope.target * 0.75 + (sl === 'back' ? (winner === 'blue' ? -80 : 80) : 0); });
    SFX.play('cheer');
    emit('star', crew[winner].front.box.x + 100, crew[winner].front.box.y, 24, { colors: ['#ffd34d', '#fff2a8'], speed: 8, size: 10, gravity: 0.15 });
  }
  async function boutReset() {
    focus(800, 600, 1);
    ['blue', 'red'].forEach(function (t) { ['front', 'back'].forEach(function (s) { crew[t][s].dx = 0; crew[t][s].dy = 0; crew[t][s].rot = 0; }); setPose(t, 'grip'); });
    moveRope(0, 900, 'out');
    await wait(900);
  }

  function burst(color, x, y) {
    emit('ring', x, y, 1, { colors: [color], speed: 0, size: 420, gravity: 0, decay: 0.022 });
    emit('star', x, y, 28, { colors: [color, '#ffffff', '#ffe27a'], speed: 11, size: 11, gravity: 0.18, spread: Math.PI * 2, decay: 0.016 });
  }

  /* ---------- الروبوت الحكم ---------- */
  function refPose(p) { var i = document.querySelector('#ref-robot img'); i.src = 'assets/sprites/robot-' + p + '.webp'; }

  /* ---------- كتابة متتابعة ---------- */
  function typeText(el, text, cps) {
    el.textContent = '';
    var i = 0, id = el._tw = (el._tw || 0) + 1;
    return new Promise(function (res) {
      (function step() {
        if (el._tw !== id) return res();
        i += Math.max(1, Math.round((cps || 60) / 30));
        el.textContent = text.slice(0, i);
        if (SPEED < 1) i = text.length;
        if (i < text.length) setTimeout(step, 33); else res();
      })();
    });
  }

  window.ENGINE = {
    show: show, setPose: setPose, setUnit: setUnit, moveRope: moveRope, snapRope: snapRope,
    pullAnim: pullAnim, boutAnim: boutAnim, struggle: struggle, react: react, setDanger: setDanger, boutReset: boutReset, burst: burst, emit: emit, confetti: confetti,
    shake: shake, focus: focus, refPose: refPose, typeText: typeText, wait: wait, fit: fit,
    _rope: rope, _crew: crew, _debug: ENGINE_DEBUG, _ROPE: ROPE, setRunning: function (v) { running = v; if (v) requestAnimationFrame(loop); }
  };
})();
