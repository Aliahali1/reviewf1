/* مؤثرات صوتية: ملفات حماسية برخص حرة (assets/audio، انظري CREDITS.md) + مؤثرات مولّدة بـ WebAudio احتياطاً */
(function () {
  'use strict';
  var ctx = null, master = null, enabled = true;

  function ac() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, t0, dur, type, vol, slideTo) {
    var c = ac(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime + t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + t0 + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, c.currentTime + t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    o.connect(g); g.connect(master);
    o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
  }

  function noise(t0, dur, vol, f1, f2, q) {
    var c = ac(); if (!c) return;
    var len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f1, c.currentTime + t0);
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, c.currentTime + t0 + dur);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, c.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol, c.currentTime + t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(c.currentTime + t0);
  }

  var S = {
    tap: function () { tone(660, 0, 0.07, 'triangle', 0.15); },
    select: function () { tone(520, 0, 0.08, 'square', 0.08); tone(780, 0.05, 0.1, 'triangle', 0.12); },
    correct: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.08, 0.28, 'triangle', 0.22); }); },
    soft: function () { tone(392, 0, 0.25, 'sine', 0.18); tone(330, 0.16, 0.35, 'sine', 0.16); },
    hint: function () { tone(880, 0, 0.12, 'sine', 0.14); tone(1320, 0.1, 0.25, 'sine', 0.12); },
    pull: function () { noise(0, 0.5, 0.35, 300, 1400, 0.8); tone(110, 0, 0.35, 'sawtooth', 0.08, 70); },
    creak: function () { tone(140, 0, 0.18, 'sawtooth', 0.05, 180); tone(170, 0.2, 0.18, 'sawtooth', 0.05, 120); },
    splash: function () { noise(0, 0.7, 0.6, 900, 120, 0.6); noise(0.05, 0.4, 0.3, 2400, 400, 2); tone(90, 0, 0.3, 'sine', 0.3, 40); },
    cheer: function () { for (var i = 0; i < 6; i++) noise(i * 0.12, 0.5, 0.12, 900 + Math.random() * 900, 1600, 1.5); },
    point: function () { tone(1046, 0, 0.12, 'triangle', 0.2); tone(1568, 0.08, 0.3, 'triangle', 0.18); },
    whoosh: function () { noise(0, 0.35, 0.18, 400, 2600, 1.2); },
    fanfare: function () {
      [[523, 0], [523, .14], [523, .28], [698, .42], [880, .7], [784, .9], [1047, 1.1]].forEach(function (n) { tone(n[0], n[1], 0.4, 'square', 0.1); tone(n[0] / 2, n[1], 0.4, 'triangle', 0.12); });
    },
    drum: function () { tone(80, 0, 0.18, 'sine', 0.4, 45); noise(0, 0.08, 0.1, 2000); },
    // إيقاع «هيلا هوب» أثناء الشد: ضربات طبل متصاعدة
    heave: function () { [0, 0.16, 0.32].forEach(function (t, i) { tone(70 + i * 12, t, 0.16, 'sine', 0.45, 40); noise(t, 0.06, 0.12 + i * 0.05, 1800); }); },
    tension: function () { tone(220, 0, 0.6, 'sawtooth', 0.04, 440); },
    stumble: function () { tone(120, 0, 0.22, 'sine', 0.45, 50); noise(0.02, 0.3, 0.25, 600, 150, 0.7); },
    tick: function () { tone(1200, 0, 0.05, 'square', 0.06); tone(90, 0, 0.12, 'sine', 0.3, 50); },
    go: function () { tone(784, 0, 0.12, 'square', 0.1); tone(1175, 0.1, 0.3, 'triangle', 0.2); }
  };

  /* ملفات صوتية حقيقية (تعمل من الموقع ومن الملف المحلي). إن تعذّر تحميلها تُستخدم المؤثرات المولّدة. */
  var FILES = {
    applause: { src: 'assets/audio/applause.mp3', vol: 0.75, fallback: 'cheer' },
    whistle: { src: 'assets/audio/whistle.mp3', vol: 0.55, fallback: 'point' },
    drumroll: { src: 'assets/audio/drumroll.mp3', vol: 0.5, fallback: 'drum' },
    cheer: { src: 'assets/audio/applause.mp3', vol: 0.7, fallback: 'cheer' }
  };
  var pool = {}, broken = {};
  function file(name) {
    var F = FILES[name]; if (!F || broken[name]) return null;
    if (!pool[name]) {
      var a = new Audio(); a.preload = 'auto'; a.src = F.src;
      a.addEventListener('error', function () { broken[name] = true; });
      pool[name] = a;
    }
    return pool[name];
  }
  var playing = {};
  function playFile(name, opts) {
    opts = opts || {};
    var base = file(name);
    if (!base) { if (FILES[name] && S[FILES[name].fallback]) S[FILES[name].fallback](); return null; }
    var a = base.cloneNode(); a.volume = Math.max(0, Math.min(1, (opts.vol != null ? opts.vol : FILES[name].vol)));
    if (opts.rate) a.playbackRate = opts.rate;
    var p = a.play(); if (p && p.catch) p.catch(function () { if (S[FILES[name].fallback]) S[FILES[name].fallback](); });
    playing[name] = a;
    return a;
  }
  function fadeOut(a, ms) {
    if (!a) return; var v0 = a.volume, t0 = Date.now();
    var id = setInterval(function () { var k = 1 - (Date.now() - t0) / (ms || 400); if (k <= 0) { clearInterval(id); a.pause(); } else a.volume = v0 * k; }, 40);
  }

  /* جمهور في الخلفية أثناء المباراة: همهمة حقيقية (ملف CC0) ترتفع مع كل شدّة؛ وإن تعذّر الملف فضجيج مولّد */
  var AMB_VOL = 0.32, amb = null, ambSynth = null, ambNode = null, swellId = 0;
  function ambience(on) {
    if (on && enabled && !amb && !ambSynth) {
      if (!broken.crowdLoop) {
        amb = new Audio('assets/audio/crowd-loop.mp3'); amb.loop = true; amb.volume = 0;
        amb.addEventListener('error', function () { broken.crowdLoop = true; amb = null; ambience(true); });
        var p = amb.play(); if (p && p.catch) p.catch(function () {});
        rampVol(amb, AMB_VOL, 1500);
        return;
      }
      var c = ac(); if (!c) return;
      var len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.6;
      var g = c.createGain(); g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.09, c.currentTime + 1.5);
      src.connect(f); f.connect(g); g.connect(master); src.start();
      ambSynth = src; ambNode = g;
    } else if (!on) {
      if (amb) { var a = amb; amb = null; rampVol(a, 0, 700, function () { a.pause(); }); }
      if (ambSynth && ctx) { try { ambNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6); ambSynth.stop(ctx.currentTime + 0.7); } catch (e) {} ambSynth = null; ambNode = null; }
    }
  }
  function rampVol(a, to, ms, done) {
    var from = a.volume, t0 = Date.now(), id = ++swellId; a._ramp = id;
    (function step() {
      if (a._ramp !== id) return;
      var k = Math.min(1, (Date.now() - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) setTimeout(step, 40); else if (done) done();
    })();
  }
  function swell(level, dur) {
    if (amb) { var a = amb; rampVol(a, Math.min(1, (level || 0.3) * 2), 250, function () { rampVol(a, AMB_VOL, (dur || 1.6) * 1000); }); return; }
    if (!ambNode || !ctx) return;
    var g = ambNode.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t);
    g.exponentialRampToValueAtTime(level || 0.3, t + 0.25); g.exponentialRampToValueAtTime(0.09, t + (dur || 1.6));
  }

  window.SFX = {
    play: function (name, opts) {
      if (!enabled) return null;
      if (FILES[name]) return playFile(name, opts);
      if (S[name]) { try { S[name](); } catch (e) {} }
      return null;
    },
    stop: function (name, ms) { if (playing[name]) { fadeOut(playing[name], ms); playing[name] = null; } },
    ambience: function (on) { ambience(on); },
    swell: swell,
    preload: function () { Object.keys(FILES).forEach(file); },
    setEnabled: function (v) { enabled = !!v; if (v) ac(); else { ambience(false); Object.keys(playing).forEach(function (k) { if (playing[k]) playing[k].pause(); }); } },
    isEnabled: function () { return enabled; },
    unlock: function () { ac(); }
  };

  /* صوت الروبوت (اختياري) عبر قارئ النصوص في المتصفح */
  var voiceOn = false, arVoice = null;
  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    var vs = speechSynthesis.getVoices();
    arVoice = vs.filter(function (v) { return /^ar/i.test(v.lang); })[0] || null;
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  window.VOICE = {
    available: function () { return 'speechSynthesis' in window && !!arVoice; },
    setEnabled: function (v) { voiceOn = !!v; if (!v && 'speechSynthesis' in window) speechSynthesis.cancel(); },
    say: function (text) {
      if (!voiceOn || !('speechSynthesis' in window) || !arVoice) return;
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text); u.voice = arVoice; u.lang = arVoice.lang; u.rate = 1; u.pitch = 1.25;
      speechSynthesis.speak(u);
    }
  };
})();
