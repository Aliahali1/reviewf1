/* تدفق اللعبة: يربط المشاهد العشرة بمنطق لعب واحد */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var E = window.ENGINE, L = window.TOK;
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var KEYS = { settings: 'tok.settings', overrides: 'tok.overrides', state: 'tok.state', history: 'tok.history', outbox: 'tok.outbox' };
  var LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

  var settings = Object.assign(L.clone(L.DEFAULT_SETTINGS), LS.get(KEYS.settings, {}));
  settings.teamNames = Object.assign({}, L.DEFAULT_SETTINGS.teamNames, settings.teamNames || {});
  settings.teamMembers = Object.assign({}, L.DEFAULT_SETTINGS.teamMembers, settings.teamMembers || {});
  function parseMembers(t) { return String(t || '').split(/[،,\n]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 12); }
  function membersOf(t) { return st && st.teams[t].members ? st.teams[t].members : []; }
  var BANK = [];
  var st = null;
  var busy = false;

  function reloadBank() { BANK = L.mergeBank(window.TOK_BANK, LS.get(KEYS.overrides, {}), window.TOK_META); return BANK; }
  reloadBank();

  function save() { if (st) LS.set(KEYS.state, st); }
  function teamName(t) { return (st ? st.teams[t].name : settings.teamNames[t]); }
  function q() { var i = L.currentIndex(st); return i == null ? null : BANK[i]; }

  /* ---------- مزامنة Google Sheets (إرسال تلقائي مع طابور إعادة المحاولة) ---------- */
  var dot = $('sync-dot');
  function queueEvent(ev) { var ob = LS.get(KEYS.outbox, []); ob.push(ev); LS.set(KEYS.outbox, ob); flush(); }
  var flushing = false;
  function flush() {
    var url = window.TOK_CONFIG && TOK_CONFIG.BACKEND_URL;
    var ob = LS.get(KEYS.outbox, []);
    if (!url || !ob.length || flushing) return;
    flushing = true; dot.className = 'sync-dot busy';
    var batch = ob.slice(0, 40);
    fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ sessionId: batch[0].sessionId, events: batch }) })
      .then(function () {
        var cur = LS.get(KEYS.outbox, []); LS.set(KEYS.outbox, cur.slice(batch.length));
        dot.className = 'sync-dot ok'; dot.title = 'أُرسلت المحاولات إلى Google Sheets';
        flushing = false; if (cur.length > batch.length) setTimeout(flush, 400);
      })
      .catch(function () { dot.className = 'sync-dot err'; dot.title = 'تعذّر الإرسال؛ ستُعاد المحاولة تلقائياً'; flushing = false; setTimeout(flush, 15000); });
  }
  window.addEventListener('online', flush);
  setTimeout(flush, 1500);

  /* ---------- HUD ---------- */
  function applyNames() {
    document.querySelectorAll('[data-team-name]').forEach(function (el) { el.textContent = teamName(el.dataset.teamName); });
    $('rule-target').textContent = settings.winTarget + ' حركات ناجحة تكسب الشوط وتُسقط المنافس في الطين!';
  }
  var lastStats = {};
  function hud() {
    if (!st) return;
    ['blue', 'red'].forEach(function (t) {
      var T = st.teams[t];
      var vals = { knowledge: T.knowledge, learning: T.learning, mastered: T.mastered.length, bouts: T.bouts };
      Object.keys(vals).forEach(function (k) {
        var el = document.querySelector('[data-stat="' + t + '.' + k + '"]');
        if (!el) return;
        var v = String(vals[k]);
        if (el.textContent !== v) {
          el.textContent = v;
          if (lastStats[t + k] != null) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
        }
        lastStats[t + k] = v;
      });
    });
    var team = L.currentTeam(st);
    $('hud-blue').classList.toggle('turn', team === 'blue');
    $('hud-red').classList.toggle('turn', team === 'red');
    var total = st.phase === 'review' ? st.reviewQueue.length : st.order.length;
    var n = st.phase === 'review' ? st.reviewPos + 1 : st.pos + 1;
    $('round-pill').textContent = (st.phase === 'review' ? 'جولة الإتقان ' : 'الجولة ') + Math.min(n, total) + ' / ' + total;
    meter();
  }
  function meter() {
    var T = st.settings.winTarget, ticks = $('tm-ticks');
    if (ticks.dataset.t !== String(T)) {
      ticks.innerHTML = '';
      for (var k = -T; k <= T; k++) {
        if (k === 0) continue;
        var i = document.createElement('i'); i.style.left = (50 + k / T * 46) + '%'; if (Math.abs(k) === T) i.className = 'goal'; ticks.appendChild(i);
      }
      ticks.dataset.t = T;
    }
    $('tm-flag').style.left = (50 + Math.max(-1, Math.min(1, st.rope / T)) * 46) + '%';
  }

  /* ---------- 1. البداية ---------- */
  function toTitle() {
    E.show('sc-title');
    var saved = LS.get(KEYS.state, null);
    $('btn-continue').hidden = !(saved && !saved.finished && saved.events && saved.events.length);
  }

  function newGame() {
    reloadBank();
    st = L.newGame(BANK, L.clone(settings));
    save();
    lastStats = {};
    E.setUnit(st.settings.winTarget); E.snapRope(0);
    ['blue', 'red'].forEach(function (t) { E.setPose(t, 'grip'); });
    applyNames(); hud();
    ['blue', 'red'].forEach(function (t) {
      $('in-name-' + t).value = settings.teamNames[t];
      $('in-members-' + t).value = settings.teamMembers[t] || '';
    });
    $('note-blue').textContent = st.settings.startTeam === 'blue' ? 'يبدأ الجولة الأولى' : 'يجيب في الجولة الثانية';
    $('note-red').textContent = st.settings.startTeam === 'red' ? 'يبدأ الجولة الأولى' : 'يجيب في الجولة الثانية';
    E.show('sc-teams'); SFX.play('whoosh');
    setTimeout(function () { $('in-name-blue').focus(); $('in-name-blue').select(); }, 700);
    VOICE.say('مرحباً بالفريقين في ساحة شدّ الحبل نحو التفوق');
  }

  function resume() {
    st = LS.get(KEYS.state, null);
    if (!st) return newGame();
    reloadBank();
    E.setUnit(st.settings.winTarget); E.snapRope(st.rope);
    applyNames(); hud();
    startRound(true);
  }

  /* ---------- إعلان الجولة (منصة الروبوت) ---------- */
  async function announce(kind) {
    var team = L.currentTeam(st), cq = q();
    E.show('sc-announce');
    var rb = $('announce-robot'); rb.src = 'assets/sprites/robot-' + (kind === 'review-intro' ? 'book' : 'wave') + '.webp';
    rb.style.animation = 'none'; void rb.offsetWidth; rb.style.animation = '';
    var at = $('an-team');
    if (kind === 'review-intro') {
      $('an-kicker').textContent = 'اكتملت الجولات العشرون';
      $('an-round').textContent = 'جولة الإتقان';
      at.className = 'an-team'; at.textContent = st.reviewQueue.length + ' مفاهيم تنتظر فرصة جديدة';
      $('an-members').textContent = '';
      $('an-unit').textContent = 'كل مفهوم يُتقَن الآن يمنح فريقه مكافأة إتقان إضافية';
      SFX.play('fanfare');
      await E.typeText($('announce-speech'), 'الأخطاء ليست نهاية الطريق! سنعود إلى المفاهيم التي احتاجت مراجعة.');
      VOICE.say('جولة الإتقان. سنعود إلى المفاهيم التي احتاجت مراجعة');
      await E.wait(2200);
      return;
    }
    var n = st.phase === 'review' ? st.reviewPos + 1 : st.pos + 1;
    $('an-kicker').textContent = st.phase === 'review' ? 'جولة الإتقان' : 'التحدي المعرفي';
    $('an-round').textContent = (st.phase === 'review' ? 'مراجعة ' : 'الجولة ') + n;
    at.className = 'an-team ' + team; at.textContent = 'دور ' + teamName(team);
    $('an-members').textContent = membersOf(team).join(' · ');
    $('an-unit').textContent = 'المحور: ' + cq.unit + ' · ' + (cq.questionType === 'mcq' ? 'اختيار من متعدد' : 'صواب أو خطأ');
    SFX.play('drum');
    var lines = ['استعدّي يا ' + teamName(team) + '! التحدي يبدأ الآن.', 'ركّزي جيداً… الحبل ينتظر إجابتك!', 'فكّري بهدوء، فالمعرفة هي قوة الشد!', 'هيا يا ' + teamName(team) + '، أثبتي فهمك!'];
    var line = st.phase === 'review' ? 'فرصة جديدة لإتقان هذا المفهوم يا ' + teamName(team) + '!' : lines[n % lines.length];
    VOICE.say(line);
    await E.typeText($('announce-speech'), line);
    await E.wait(1300);
  }

  async function startRound(resumed) {
    if (!q()) return finishGame();
    busy = true;
    $('result').hidden = true; $('medal').hidden = true; $('bout-banner').hidden = true;
    if (!resumed || st.attempt === 1) await announce();
    E.show('sc-arena');
    E.refPose('tablet');
    SFX.ambience(true); danger();
    hud();
    var team = L.currentTeam(st), tb = $('turn-banner');
    tb.className = 'turn-banner ' + team; $('turn-text').textContent = 'دور ' + teamName(team);
    requestAnimationFrame(function () { tb.classList.add('show'); });
    setTimeout(function () { tb.classList.remove('show'); }, 2200);
    busy = false;
    renderQuestion();
  }

  /* ---------- 4 و7. السؤال وإعادة المحاولة ---------- */
  function renderQuestion() {
    var cq = q();
    var panel = $('qpanel'); panel.classList.remove('hide');
    $('q-type').textContent = cq.questionType === 'mcq' ? 'اختيار من متعدد' : 'صواب أو خطأ';
    var qa = $('q-attempt');
    if (st.phase === 'review') { qa.textContent = 'جولة الإتقان · محاولة واحدة'; qa.className = 'q-attempt'; }
    else if (st.attempt === 2) { qa.textContent = 'المحاولة الثانية'; qa.className = 'q-attempt second'; }
    else { qa.textContent = 'المحاولة الأولى'; qa.className = 'q-attempt'; }
    $('q-text').textContent = cq.questionText;
    $('q-code').hidden = !cq.code; $('q-code').textContent = cq.code || '';
    $('q-follow').hidden = !cq.questionFollow;
    $('q-follow').innerHTML = esc(cq.questionFollow || '').replace(/[A-Za-z_]+=&quot;[^&]*&quot;/g, function (m) { return '<bdi dir="ltr" class="code-inline">' + m + '</bdi>'; });
    var dv = (window.TOK_DIFFICULTY || {})[cq.difficulty];
    $('q-diff').hidden = !dv; if (dv) { $('q-diff').className = 'q-diff ' + cq.difficulty; $('q-diff').innerHTML = '★★★'.slice(0, dv.stars) + '<i>' + '★★★'.slice(dv.stars) + '</i> ' + dv.label; }
    var hintBox = $('q-hint');
    if (st.attempt === 2 || (st.hintUsed && st.phase === 'main')) { hintBox.hidden = false; hintBox.innerHTML = hintHTML(cq, true); }
    else hintBox.hidden = true;
    var canHint = st.phase === 'main' && st.attempt === 1 && !st.hintUsed;
    var box = $('answers'); box.innerHTML = '';
    var rd = st.settings.revealDelay != null ? st.settings.revealDelay : settings.revealDelay;
    var delay = st.attempt === 1 ? Math.max(0, Math.min(10, +rd || 0)) : 0;
    var token = renderQuestion.token = (renderQuestion.token || 0) + 1;
    $('btn-hint').hidden = true; $('hint-note').hidden = true;
    if (!delay) { $('q-wait').hidden = true; buildAnswers(cq, box); $('btn-hint').hidden = !canHint; $('hint-note').hidden = !canHint; E.struggle(true); return Promise.resolve(); }
    // مهلة قراءة السؤال قبل ظهور الخيارات
    busy = true;
    var wait = $('q-wait'), num = $('q-wait-n'), ring = wait.querySelector('.q-wait-ring');
    wait.hidden = false;
    E.struggle(true); SFX.play('drumroll');
    return (async function () {
      for (var sec = delay; sec > 0; sec--) {
        if (renderQuestion.token !== token) return;
        num.textContent = sec; ring.style.setProperty('--p', (100 * sec / delay) + '%');
        num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop');
        SFX.play('tick');
        await E.wait(1000);
      }
      if (renderQuestion.token !== token) return;
      SFX.stop('drumroll', 250); SFX.play('go');
      wait.hidden = true;
      buildAnswers(cq, box);
      $('btn-hint').hidden = !canHint; $('hint-note').hidden = !canHint;
      busy = false;
    })();
  }

  function buildAnswers(cq, box) {
    box.className = 'answers' + (cq.questionType === 'tf' ? ' tf' : '');
    cq.options.forEach(function (opt, i) {
      var b = document.createElement('button');
      b.className = 'ans' + (cq.questionType === 'tf' ? (i === 0 ? ' tf-true' : ' tf-false') : '');
      b.dataset.i = i;
      var key = cq.questionType === 'tf' ? (i === 0 ? '✓' : '✕') : LETTERS[i];
      b.innerHTML = '<span class="key">' + key + '</span><span class="txt"></span>';
      b.querySelector('.txt').textContent = opt;
      // في الاختيار من متعدد يُستبعد المشتت الذي اختير سابقاً؛ في الصواب والخطأ يبقى الخياران متاحين
      if (cq.questionType === 'mcq' && st.eliminated.indexOf(i) >= 0) { b.classList.add('out'); b.disabled = true; b.setAttribute('aria-label', opt + ' (اختيار سابق)'); }
      b.addEventListener('click', function () { onAnswer(i, b); });
      box.appendChild(b);
    });
  }

  $('btn-hint').addEventListener('click', function () {
    if (busy || !st) return;
    if (L.useHint(st)) {
      save(); SFX.play('hint'); E.refPose('idea');
      var cq = q(); var hb = $('q-hint'); hb.hidden = false; hb.innerHTML = hintHTML(cq, true);
      hb.classList.remove('pop'); void hb.offsetWidth; hb.classList.add('pop');
      $('btn-hint').hidden = true; $('hint-note').hidden = true;
      VOICE.say(cq.hint);
    }
  });

  async function onAnswer(i, btn) {
    if (busy) return; busy = true;
    var cq = q();
    document.querySelectorAll('#answers .ans').forEach(function (b) { b.disabled = true; });
    btn.classList.add('picked'); SFX.play('select');
    E.struggle(false); SFX.stop('drumroll', 200);
    E.react(L.currentTeam(st), 'ready');
    await E.wait(450);
    var prevRope = st.rope;
    var res = L.answer(st, cq, i);
    save(); queueEvent(st.events[st.events.length - 1]);
    btn.classList.remove('picked');

    if (res.ok) {
      btn.classList.add('good'); SFX.play('correct');
      if (res.kind === 'correct-first') { SFX.play('applause', { vol: 0.5 }); streakUp(res.team); } else { SFX.play('applause', { vol: 0.3 }); streak = { team: null, n: 0 }; }
      var r = btn.getBoundingClientRect();
      E.burst('#2fd38a', 800, 420);
      E.refPose('party');
      await E.wait(700);
      $('qpanel').classList.add('hide');
      if (res.kind === 'review-correct') { hud(); await medal('violet', '✦', 'مكافأة إتقان إضافية', cq.learningConcept); return resultCard(res); }
      // حركة الحبل لصالح الفريق صاحب الإجابة فقط
      var pull = L.applyPull(st, res.team, res.pull); save();
      var toSteps = pull.boutWon ? (pull.boutWon === 'blue' ? 1 : -1) * st.settings.winTarget : st.rope;
      await E.pullAnim(res.team, toSteps, res.pull < 1);
      hud(); if (pull.boutWon) { meterTo(toSteps); } else danger();
      if (res.kind === 'correct-supported') await medal('', '★', 'نقطة تعلم +1', cq.learningConcept);
      else await medal('gold', '✔', 'نقطة معرفية +1', cq.learningConcept);
      if (pull.boutWon) await bout(pull.boutWon);
      return resultCard(res);
    }

    btn.classList.add('bad'); SFX.play('soft');
    E.react(res.team, 'miss');
    if (st.phase === 'main') streak = { team: null, n: 0 };
    E.refPose('think');
    if (res.kind === 'wrong-first') {
      await E.wait(1100);
      await corrective(cq, i);
      E.show('sc-arena'); E.refPose('thumbs');
      renderQuestion();
      var tb = $('turn-banner'); tb.className = 'turn-banner ' + res.team; $('turn-text').textContent = 'لديك فرصة أخرى لإثبات فهمك';
      requestAnimationFrame(function () { tb.classList.add('show'); }); setTimeout(function () { tb.classList.remove('show'); }, 2400);
      busy = false; return;
    }
    // wrong-final أو review-wrong: تظهر الإجابة الصحيحة ثم الشرح الكامل
    await E.wait(700);
    var good = document.querySelector('#answers .ans[data-i="' + cq.correctAnswer + '"]');
    if (good) { good.classList.remove('out'); good.classList.add('good'); }
    await E.wait(1300);
    hud();
    await finalTeach(cq, res);
    E.show('sc-arena');
    next();
  }

  function meterTo(steps) { $('tm-flag').style.left = (50 + Math.max(-1, Math.min(1, steps / st.settings.winTarget)) * 46) + '%'; }

  async function medal(cls, icon, label, concept) {
    var m = $('medal'); m.className = 'medal ' + cls; $('medal-icon').textContent = icon; $('medal-label').textContent = label; $('medal-concept').textContent = concept;
    m.hidden = false; SFX.play('point');
    await E.wait(1700);
    m.hidden = true;
  }

  async function bout(winner) {
    SFX.play('whistle');
    await E.boutAnim(winner);
    SFX.play('applause', { vol: 0.9 }); SFX.swell(0.5, 2.5);
    var bb = $('bout-banner'); $('bout-text').textContent = 'الشوط لـ' + teamName(winner) + '!'; bb.hidden = false;
    VOICE.say('الشوط ل' + teamName(winner));
    hud();
    await E.wait(2600);
    bb.hidden = true;
    await E.boutReset();
    meter(); danger();
    SFX.play('whistle', { vol: 0.4 });
  }

  /* ---------- الحماس: سلسلة الإجابات وحافة الطين ---------- */
  var streak = { team: null, n: 0 };
  function streakUp(team) {
    streak = streak.team === team ? { team: team, n: streak.n + 1 } : { team: team, n: 1 };
    if (streak.n < 2) return;
    var el = $('streak'); el.className = 'streak ' + team;
    $('streak-text').textContent = 'سلسلة ' + streak.n + ' إجابات متتالية لـ' + teamName(team) + '!';
    el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    E.burst(team === 'blue' ? '#4da3ff' : '#ff5a6e', team === 'blue' ? 1150 : 450, 300);
    SFX.swell(0.5, 2);
    setTimeout(function () { el.hidden = true; }, 2600);
  }
  function danger() {
    if (!st) return;
    var lim = st.settings.winTarget - 1, who = st.rope >= lim && lim > 0 ? 'red' : (st.rope <= -lim && lim > 0 ? 'blue' : null);
    E.setDanger(who);
    var el = $('danger');
    if (who) { el.className = 'danger ' + who; $('danger-text').textContent = teamName(who) + ' على حافة الطين!'; el.hidden = false; }
    else el.hidden = true;
  }

  /* ---------- 5 و8. بطاقة النتيجة ---------- */
  function chip(cls, text) { return '<span class="chip ' + cls + '">' + esc(text) + '</span>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* نص التغذية الراجعة: يحافظ على **التشديد** الوارد في المرجع */
  function rich(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  /* تلميح مصوَّر: نص من الكتاب + مصدره + المعنى ببساطة + رسم يوضح الفكرة */
  function hintHTML(cq, compact) {
    var hb = cq.hintBook || {}, fromBook = !!hb.lesson && !hb.edited;
    var art = window.HINT_ART ? HINT_ART(hb.art) : '';
    var src = fromBook ? '📖 من كتاب الطالبة · ' + esc(hb.lesson) + (hb.page ? ' · ص ' + hb.page : '') : (hb.edited ? '✎ تلميح المعلمة' : '🤖 تلميح الروبوت');
    return '<div class="hint-card' + (compact ? ' compact' : '') + '">' + (art ? '<div class="hc-art" aria-hidden="true">' + art + '</div>' : '') +
      '<div class="hc-body"><div class="hc-src' + (fromBook ? ' book' : '') + '">' + src + '</div>' +
      '<p class="hc-quote">' + (fromBook ? '«' + esc(cq.hint) + '»' : esc(cq.hint)) + '</p>' +
      (hb.explain ? '<p class="hc-mean"><b>المعنى ببساطة:</b> ' + esc(hb.explain) + '</p>' : '') + '</div></div>';
  }
  function refNote(cq) { return cq.reference ? '<p class="fb-note fb-ref">📖 المرجع: ' + esc(cq.reference) + '</p>' : ''; }

  /* في الصواب والخطأ: إذا كانت العبارة خاطئة وأجابت الطالبة «خطأ» تُعرض الصياغة الصحيحة للمفهوم */
  function tfCorrection(cq) {
    if (cq.questionType !== 'tf' || cq.correctAnswer !== 1 || !cq.correctiveExplanation) return '';
    return '<span class="sub">✎ ' + rich(cq.correctiveExplanation) + '</span>';
  }
  function resultCard(res) {
    var cq = res.q, card = document.querySelector('.result-card'), robot = $('result-robot');
    var title, chips = '', text = '';
    if (res.kind === 'correct-first') {
      card.className = 'result-card'; robot.src = 'assets/sprites/robot-party.webp';
      title = 'أحسنتِ! إجابة صحيحة';
      chips = chip('k', '+1 نقطة معرفية') + chip('p', 'حركة حبل كاملة') + chip('m', 'مفهوم متقن: ' + cq.learningConcept);
      text = rich(cq.correctFeedback) + tfCorrection(cq);
    } else if (res.kind === 'correct-supported') {
      card.className = 'result-card amber'; robot.src = 'assets/sprites/robot-thumbs.webp';
      title = res.attempt === 2 ? 'رائع! لقد صححتِ فهمك' : 'أحسنتِ! وصلتِ إليها بمساعدة التلميح';
      chips = chip('l', '+1 نقطة تعلم') + chip('p', 'نصف حركة حبل') + chip('r', 'إتقان مدعوم: ' + cq.learningConcept);
      text = rich(cq.correctFeedback) + tfCorrection(cq);
    } else {
      card.className = 'result-card violet'; robot.src = 'assets/sprites/robot-party.webp';
      title = 'أتقنتِ المفهوم في جولة المراجعة!';
      chips = chip('m', '+1 مكافأة إتقان') + chip('m', cq.learningConcept);
      text = rich(cq.correctFeedback) + tfCorrection(cq);
    }
    $('result-title').textContent = title;
    $('result-chips').innerHTML = chips;
    $('result-text').innerHTML = text;
    $('result').hidden = false;
    VOICE.say(title);
    busy = false;
    $('btn-result-next').focus();
  }
  $('btn-result-next').addEventListener('click', function () {
    if ($('result').hidden) return;
    SFX.play('tap'); $('result').hidden = true; E.refPose('thumbs'); next();
  });

  /* ---------- 6. التغذية الراجعة التصحيحية (أربع مراحل) ---------- */
  function fbStage(opts) {
    return new Promise(function (resolve) {
      E.show('sc-feedback');
      var robot = $('fb-robot');
      robot.src = 'assets/sprites/robot-' + opts.pose + '.webp'; robot.classList.remove('swap'); void robot.offsetWidth; robot.classList.add('swap');
      var steps = $('fb-steps');
      steps.classList.toggle('hide', !opts.step);
      Array.prototype.forEach.call(steps.children, function (s, k) { s.classList.toggle('on', opts.step && k < opts.step); });
      $('fb-title').textContent = opts.title;
      $('fb-content').innerHTML = opts.html;
      $('fb-content').scrollTop = 0;
      var b = $('btn-fb-next'); b.textContent = opts.button;
      VOICE.say(opts.title);
      SFX.play(opts.sfx || 'whoosh');
      b.onclick = function () { b.onclick = null; SFX.play('tap'); resolve(); };
      setTimeout(function () { b.focus(); }, 50);
    });
  }

  async function corrective(cq, choice) {
    var df = cq.distractorFeedback[choice];
    await fbStage({ step: 1, pose: 'think', title: 'ليس تماماً! دعينا نكتشف الفكرة معاً', button: 'لنحلّل اختيارك ←', sfx: 'soft',
      html: '<span class="lbl pick">اختيارك</span><span class="fb-quote bad">' + esc(cq.options[choice]) + '</span>' +
        '<p>كل اختيار يكشف طريقة تفكير. لن نكشف الإجابة الآن؛ سنفهم أولاً لماذا لم يكن هذا الاختيار دقيقاً.</p>' +
        '<p class="fb-note">المفهوم المستهدف: ' + esc(cq.learningConcept) + '</p>' });
    await fbStage({ step: 2, pose: 'book', title: 'لماذا هذا الاختيار غير دقيق؟', button: 'تلميح الروبوت ←',
      html: '<span class="lbl why">تحليل اختيارك</span>' +
        (df ? '<p>' + rich(df) + '</p>' : '<p class="fb-note">لا يوجد تفسير مسجّل لهذا الاختيار في المرجع. (أُشير إليه في لوحة المعلمة للمراجعة)</p>') + refNote(cq) });
    await fbStage({ step: 3, pose: 'idea', title: (cq.hintBook && cq.hintBook.lesson && !cq.hintBook.edited ? 'تلميح من الكتاب' : 'تلميح الروبوت'), button: 'إلى المحاولة الثانية ←', sfx: 'hint',
      html: hintHTML(cq, false) + '<p class="fb-note">التلميح يوجّه تفكيرك ولا يكشف الإجابة.</p>' });
    await fbStage({ step: 4, pose: 'thumbs', title: 'لديك فرصة أخرى لإثبات فهمك', button: 'حاولي مرة أخرى ←', sfx: 'point',
      html: '<p>عودي إلى السؤال نفسه، واستحضري التلميح، ثم اختاري من جديد.</p>' +
        '<p>إن أصبتِ يحصل فريقك على <b>نقطة تعلم</b> و<b>نصف حركة حبل</b>، ولن تُخصم أي نقطة سابقة.</p>' +
        (cq.questionType === 'mcq' ? '<p class="fb-note">سيظهر اختيارك السابق مشطوباً.</p>' : '') });
  }

  /* الحالة الرابعة: الخطأ في المحاولة الثانية (أو في جولة الإتقان) */
  async function finalTeach(cq, res) {
    // في الاختيار من متعدد: التفسير الإثرائي للمفهوم. في الصواب والخطأ: التصحيح ثم الإثراء
    var expl = cq.questionType === 'tf'
      ? rich(cq.correctiveExplanation) + '</p><p>' + rich(cq.correctFeedback)
      : rich(cq.correctFeedback);
    await fbStage({ step: 0, pose: 'book', title: 'المعرفة تتطور بالمحاولة', button: 'لماذا لم يكن اختياري صحيحاً؟ ←', sfx: 'soft',
      html: '<span class="lbl ok">الإجابة الصحيحة</span><span class="fb-quote good">' + esc(cq.options[cq.correctAnswer]) + '</span>' +
        '<span class="lbl why">التفسير</span><p>' + expl + '</p>' + refNote(cq) });
    var wrongs = (st.phase === 'review' ? [res.choice] : (st.outcomes[cq.questionId] || {}).choices || [res.choice])
      .filter(function (c, k, a) { return c !== cq.correctAnswer && a.indexOf(c) === k; });
    var html = wrongs.map(function (c) {
      var d = cq.distractorFeedback[c];
      return '<span class="lbl pick">اخترتِ</span><span class="fb-quote bad">' + esc(cq.options[c]) + '</span><p>' + (d ? rich(d) : '<span class="fb-note">لا يوجد تفسير مسجّل لهذا الاختيار في المرجع.</span>') + '</p>';
    }).join('');
    if (cq.example) html += '<span class="lbl ex">مثال تطبيقي</span><p>' + rich(cq.example) + '</p>';
    html += '<p>' + chip('r', 'حُفظ مفهوم «' + cq.learningConcept + '» في قائمة المراجعة') + '</p>' +
      '<p class="fb-note">لم تُخصم أي نقطة، ولم يتحرك الحبل لصالح أي فريق.' + (st.phase === 'main' && st.settings.reviewRound ? ' سيعود هذا المفهوم في جولة الإتقان.' : '') + '</p>';
    await fbStage({ step: 0, pose: 'thumbs', title: 'لماذا لم يكن الاختيار صحيحاً؟', button: 'متابعة ←', sfx: 'whoosh', html: html });
  }

  /* ---------- الانتقال ---------- */
  async function next() {
    busy = true;
    var r = L.advance(st, BANK); save();
    if (r === 'finished') return finishGame();
    if (r === 'review-start') { await announce('review-intro'); }
    startRound();
  }

  /* ---------- 9. الفوز ---------- */
  function finishGame() {
    st.finished = true; save();
    archive();
    var w = L.winner(st);
    var vl = $('v-left'), vr = $('v-right');
    if (w.team) {
      vl.src = vr.src = 'assets/sprites/' + w.team + '-celebrate.webp';
      vl.style.transform = 'scaleX(-1)'; vr.style.transform = '';
      $('v-title').textContent = 'فوز ' + teamName(w.team) + '!';
      var by = { bouts: 'بعدد الأشواط', knowledge: 'بنقاط المعرفة', learning: 'بنقاط التعلم', masteryBonus: 'بمكافآت الإتقان', rope: 'بتقدّم الحبل' }[w.by];
      $('v-sub').textContent = 'حُسمت المنافسة ' + by + ' · وكل الفريقين ربح معرفة جديدة';
    } else {
      vl.src = 'assets/sprites/red-celebrate.webp'; vr.src = 'assets/sprites/blue-celebrate.webp';
      vl.style.transform = 'scaleX(-1)'; vr.style.transform = '';
      $('v-title').textContent = 'تعادل مشرّف!';
      $('v-sub').textContent = 'تساوى الفريقان في الأشواط والنقاط';
    }
    var b = st.teams.blue, r = st.teams.red;
    $('v-score').innerHTML = chip('p', teamName('blue') + ': ' + b.bouts + ' أشواط · ' + b.knowledge + ' معرفة · ' + b.learning + ' تعلم') +
      chip('p', teamName('red') + ': ' + r.bouts + ' أشواط · ' + r.knowledge + ' معرفة · ' + r.learning + ' تعلم');
    E.show('sc-victory'); SFX.ambience(false); SFX.play('whistle'); SFX.play('fanfare'); setTimeout(function () { SFX.play('applause', { vol: 1 }); SFX.play('cheer', { vol: 0.8 }); }, 700); E.confetti(6000);
    VOICE.say($('v-title').textContent);
    busy = false;
  }

  function archive() {
    var h = LS.get(KEYS.history, []);
    if (h.some(function (x) { return x.sessionId === st.sessionId; })) return;
    h.push({ sessionId: st.sessionId, startedAt: st.startedAt, endedAt: new Date().toISOString(), settings: st.settings, teams: st.teams, outcomes: st.outcomes, events: st.events, boutLog: st.boutLog });
    LS.set(KEYS.history, h.slice(-30));
  }

  /* ---------- 10. التقرير النهائي ---------- */
  function stackBar(s) {
    var n = s.answered || 1;
    return '<div class="stack">' + [['c-ind', s.independent], ['c-sup', s.supported], ['c-rm', s.reviewMastered], ['c-rev', s.review]]
      .map(function (x) { return x[1] ? '<i class="' + x[0] + '" style="width:' + (100 * x[1] / n) + '%"></i>' : ''; }).join('') + '</div>';
  }
  var LEGEND = '<div class="legend"><span><i class="c-ind"></i>إتقان مستقل</span><span><i class="c-sup"></i>إتقان مدعوم</span><span><i class="c-rm"></i>أُتقن بعد المراجعة</span><span><i class="c-rev"></i>يحتاج مراجعة</span></div>';
  function donut(pctA, pctB, pctC) {
    var R = 70, C = 2 * Math.PI * R, segs = [[pctA, '#2fd38a'], [pctB, '#5de8d0'], [pctC, '#b58cff']], off = 0, out = '';
    segs.forEach(function (s) { var len = C * s[0] / 100; if (len > 0) out += '<circle r="' + R + '" cx="90" cy="90" fill="none" stroke="' + s[1] + '" stroke-width="26" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 90 90)"/>'; off += len; });
    return '<svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="نسبة الإتقان"><circle r="' + R + '" cx="90" cy="90" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="26"/>' + out +
      '<text x="90" y="88" text-anchor="middle" fill="#fff" font-size="38" font-weight="900" font-family="Tajawal">' + (pctA + pctB + pctC) + '%</text><text x="90" y="114" text-anchor="middle" fill="#b9c6e6" font-size="15" font-weight="700" font-family="Tajawal">إتقان كلي</text></svg>';
  }
  function teamCard(t, sum) {
    var T = st.teams[t], s = sum.byTeam[t], load = L.difficultyLoad(st, BANK);
    var rev = Object.keys(sum.concepts).filter(function (c) { return sum.concepts[c].team === t && sum.concepts[c].status === 'review'; });
    var mast = Object.keys(sum.concepts).filter(function (c) { return sum.concepts[c].team === t && sum.concepts[c].status !== 'review'; });
    return '<div class="rp-card ' + t + '"><h3>' + esc(teamName(t)) + '</h3>' + (T.members && T.members.length ? '<div class="rp-members">' + esc(T.members.join('، ')) + '</div>' : '') + stackBar(s) +
      '<div class="kv"><span>إتقان مستقل</span><b>' + s.independent + '</b><span>إتقان مدعوم</span><b>' + s.supported + '</b><span>أُتقن بعد المراجعة</span><b>' + s.reviewMastered + '</b><span>يحتاج إلى مراجعة</span><b>' + s.review + '</b>' +
      '<span>نقاط المعرفة · التعلم · الإتقان</span><b>' + T.knowledge + ' · ' + T.learning + ' · ' + T.masteryBonus + '</b><span>الأشواط · التلميحات</span><b>' + T.bouts + ' · ' + T.hints + '</b>' +
        '<span>نجوم صعوبة أسئلته</span><b title="' + load[t].easy + ' سهل · ' + load[t].medium + ' متوسط · ' + load[t].hard + ' صعب">' + load[t].stars + ' ★</b></div>' +
      '<h3 style="margin-top:10px">مفاهيم أتقنها الفريق</h3><ul class="clist">' + (mast.map(function (c) { return '<li>' + esc(c) + '<span class="tag" style="background:' + ({ independent: '#2fd38a', supported: '#5de8d0', reviewMastered: '#b58cff' }[sum.concepts[c].status]) + '">' + L.STATUS[sum.concepts[c].status] + '</span></li>'; }).join('') || '<li>—</li>') + '</ul>' +
      '<h3 style="margin-top:10px">قائمة المراجعة</h3><ul class="clist">' + (rev.map(function (c) { return '<li>' + esc(c) + '<span class="tag" style="background:#ffb547">مراجعة</span></li>'; }).join('') || '<li>لا توجد مفاهيم معلّقة 🎉</li>') + '</ul></div>';
  }
  function renderReport() {
    var sum = L.summarize(st, BANK), a = sum.all;
    $('report').innerHTML =
      '<div class="rp-head"><div><h2>التقرير النهائي</h2><p>' + new Date(st.startedAt).toLocaleString('ar-SA') + ' · ' + a.answered + ' سؤالاً · شرط الشوط: ' + st.settings.winTarget + ' حركات</p></div>' + LEGEND + '</div>' +
      teamCard('blue', sum) +
      '<div class="rp-card"><h3>الصف كاملاً</h3><div class="donut">' + donut(a.independentPct, a.supportedPct, a.reviewMasteredPct) +
      '<div class="kv"><span>إتقان مستقل</span><b>' + a.independentPct + '%</b><span>إتقان مدعوم</span><b>' + a.supportedPct + '%</b><span>بعد المراجعة</span><b>' + a.reviewMasteredPct + '%</b><span>يحتاج مراجعة</span><b>' + a.reviewPct + '%</b></div></div>' +
      '<p class="tp-note" style="margin:6px 0">الإتقان المستقل والمدعوم يُعرضان منفصلين ولا يُدمجان.</p>' +
      '<div class="kv"><span>صحيحة من المحاولة الأولى</span><b>' + a.independent + '</b><span>صحيحة من المحاولة الثانية/بالتلميح</span><b>' + a.supported + '</b><span>لم تُتقن بعد المحاولتين</span><b>' + (a.review + a.reviewMastered) + '</b><span>تلميحات مستخدمة</span><b>' + a.hints + '</b><span>مفاهيم صُححت بعد التغذية الراجعة</span><b>' + a.correctedAfterFeedback + '</b></div>' +
      '<h3 style="margin-top:10px">مفاهيم ظهرت فيها أخطاء</h3><ul class="clist">' + (sum.errorConcepts.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') || '<li>لا توجد أخطاء 👏</li>') + '</ul></div>' +
      teamCard('red', sum) +
      '<div class="rp-foot"><button class="btn btn-gold btn-sm" id="rp-csv">تصدير النتائج CSV</button><button class="btn btn-glass btn-sm" id="rp-print">طباعة</button><button class="btn btn-glass btn-sm" id="rp-new">مباراة جديدة</button><button class="btn btn-glass btn-sm" id="rp-home">الشاشة الرئيسية</button><span class="tp-note">«كل إجابة تقربنا من المعرفة، وحتى الخطأ يقودنا إلى التفوق»</span></div>';
    $('rp-csv').onclick = function () { exportCSV(st.events, 'tug-of-knowledge-' + st.sessionId + '.csv'); };
    $('rp-print').onclick = function () { window.print(); };
    $('rp-new').onclick = function () { newGame(); };
    $('rp-home').onclick = toTitle;
    E.show('sc-report');
  }
  $('btn-report').addEventListener('click', function () { SFX.play('tap'); renderReport(); });

  var CSV_COLS = [['timestamp', 'الوقت'], ['sessionId', 'الجلسة'], ['phase', 'المرحلة'], ['round', 'الجولة'], ['teamName', 'الفريق'], ['questionId', 'السؤال'], ['questionType', 'النوع'], ['concept', 'المفهوم'], ['attempt', 'المحاولة'], ['choice', 'الاختيار'], ['correct', 'صحيحة'], ['hintUsed', 'تلميح قبل الإجابة'], ['masteryStatus', 'حالة الإتقان']];
  function exportCSV(rows, name) {
    var blob = new Blob([L.toCSV(rows, CSV_COLS)], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- أزرار عامة ---------- */
  $('btn-play').addEventListener('click', function () { SFX.unlock(); SFX.play('tap'); newGame(); });
  $('btn-continue').addEventListener('click', function () { SFX.unlock(); resume(); });
  $('btn-to-arena').addEventListener('click', function () {
    if (!st) return;
    SFX.play('tap');
    ['blue', 'red'].forEach(function (t) {
      var nm = $('in-name-' + t).value.trim() || L.DEFAULT_SETTINGS.teamNames[t];
      var mem = $('in-members-' + t).value;
      st.teams[t].name = nm; st.teams[t].members = parseMembers(mem);
      settings.teamNames[t] = nm; settings.teamMembers[t] = mem.trim();
    });
    if (st.teams.blue.name === st.teams.red.name) st.teams.red.name += ' ٢';
    st.settings.teamNames = L.clone(settings.teamNames);
    LS.set(KEYS.settings, settings); save();
    applyNames(); hud();
    startRound();
  });
  ['in-name-blue', 'in-name-red'].forEach(function (id) { $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (id === 'in-name-blue') $('in-members-blue').focus(); else $('in-members-red').focus(); } }); });
  function soundIcon() { $('btn-sound').textContent = settings.sound ? '🔊' : '🔇'; }
  $('btn-sound').addEventListener('click', function () { settings.sound = !settings.sound; SFX.setEnabled(settings.sound); LS.set(KEYS.settings, settings); soundIcon(); });
  $('btn-full').addEventListener('click', function () {
    var d = document;
    if (!d.fullscreenElement) (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen || function () {}).call(d.documentElement);
    else (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  });
  SFX.setEnabled(settings.sound); VOICE.setEnabled(settings.voice); soundIcon();

  /* لوحة المفاتيح: 1–4 للإجابة، Enter للمتابعة */
  document.addEventListener('keydown', function (e) {
    if (!$('tp').hidden) return;
    var scene = document.body.dataset.scene;
    if (scene === 'sc-arena' && !busy && !$('qpanel').classList.contains('hide')) {
      var n = { '1': 0, '2': 1, '3': 2, '4': 3, 'أ': 0, 'ب': 1, 'ج': 2, 'د': 3 }[e.key];
      var b = n != null && document.querySelector('#answers .ans[data-i="' + n + '"]');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });

  applyNames();
  toTitle();

  window.GAME = {
    LS: LS, KEYS: KEYS,
    get state() { return st; }, get bank() { return BANK; }, get settings() { return settings; },
    saveSettings: function (s) { settings = Object.assign(settings, s); LS.set(KEYS.settings, settings); SFX.setEnabled(settings.sound); VOICE.setEnabled(settings.voice); soundIcon(); applyNames(); },
    reloadBank: reloadBank, newGame: newGame, toTitle: toTitle, exportCSV: exportCSV, CSV_COLS: CSV_COLS, flush: flush,
    resetGame: function () { LS.del(KEYS.state); st = null; toTitle(); },
    renameTeams: function () { if (st) { st.teams.blue.name = settings.teamNames.blue; st.teams.red.name = settings.teamNames.red; st.settings.teamNames = L.clone(settings.teamNames); save(); } applyNames(); hud(); }
  };
})();
