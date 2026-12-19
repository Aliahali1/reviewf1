/* مؤثرات صوتية مولّدة بـ WebAudio (لا ملفات خارجية) */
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
    drum: function () { tone(80, 0, 0.18, 'sine', 0.4, 45); noise(0, 0.08, 0.1, 2000); }
  };

  window.SFX = {
    play: function (name) { if (enabled && S[name]) { try { S[name](); } catch (e) {} } },
    setEnabled: function (v) { enabled = !!v; if (v) ac(); },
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
