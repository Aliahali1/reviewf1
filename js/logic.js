/* منطق اللعب الصافي – بلا واجهة، قابل للاختبار في Node.
 * يفصل بين: نقاط المعرفة، نقاط التعلم، مكافآت الإتقان، تقدّم الحبل، والمفاهيم المتقنة.
 * لا يخصم أي نقطة سبق تحقيقها، ولا يحرك الحبل لصالح المنافس بسبب خطأ.
 */
(function (root) {
  'use strict';

  var STATUS = {
    independent: 'إتقان مستقل',
    supported: 'إتقان مدعوم',
    review: 'يحتاج إلى مراجعة',
    reviewMastered: 'إتقان بعد المراجعة',
    reviewStill: 'ما زال يحتاج مراجعة',
    pending: 'قيد المحاولة'
  };

  var DEFAULT_SETTINGS = {
    teamNames: { blue: 'الفريق الأزرق', red: 'الفريق الأحمر' },
    teamMembers: { blue: '', red: '' },   // أسماء الطالبات تبقى على الجهاز ولا تُرسل إلى Google Sheets
    revealDelay: 3,        // ثوانٍ بين ظهور السؤال وظهور الخيارات
    winTarget: 3,          // عدد الحركات الناجحة لكسب الشوط: 3 أو 5 أو 7
    startTeam: 'blue',
    reviewRound: true,     // جولة الإتقان بعد السؤال العشرين
    balanced: true,        // ترتيب متوازن: كل فريق يأخذ سؤالاً من النوع والصعوبة نفسيهما في كل زوج
    sound: true,
    voice: false
  };

  var EDITABLE_FIELDS = ['correctFeedback', 'hint', 'correctiveExplanation', 'example', 'difficulty'];
  var LEVELS = ['easy', 'medium', 'hard'];
  var STARS = { easy: 1, medium: 2, hard: 3 };

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  /** يدمج تعديلات المعلمة فوق البنك الأصلي دون المساس بالأصل. */
  function mergeBank(bank, overrides, meta) {
    overrides = overrides || {}; meta = meta || {};
    return bank.map(function (q) {
      var o = overrides[q.questionId];
      var m = clone(q), x = meta[q.questionId];
      // بيانات اللعبة: الصعوبة + تلميح من نص الكتاب ومصدره
      m.difficulty = (x && LEVELS.indexOf(x.difficulty) >= 0) ? x.difficulty : (LEVELS.indexOf(m.difficulty) >= 0 ? m.difficulty : 'medium');
      if (x && x.hint) m.hint = x.hint;
      m.hintBook = x && x.hintBook ? clone(x.hintBook) : null;
      if (!o) return m;
      EDITABLE_FIELDS.forEach(function (f) {
        if (typeof o[f] === 'string' && o[f].trim() !== '' && (f !== 'difficulty' || LEVELS.indexOf(o[f]) >= 0)) m[f] = o[f];
        if (f === 'hint' && typeof o.hint === 'string' && o.hint.trim() !== '' && m.hintBook) m.hintBook.edited = true;
      });
      if (o.distractorFeedback) {
        Object.keys(o.distractorFeedback).forEach(function (k) {
          var v = o.distractorFeedback[k];
          if (typeof v === 'string' && v.trim() !== '' && String(k) !== String(q.correctAnswer)) m.distractorFeedback[k] = v;
        });
      }
      m.edited = true;
      return m;
    });
  }

  /** يتحقق من سلامة البنك ويعيد قائمة بالملاحظات التي تحتاج مراجعة المعلمة. */
  function validateBank(bank) {
    var issues = [];
    var ids = {};
    bank.forEach(function (q) {
      var id = q.questionId;
      if (ids[id]) issues.push({ id: id, msg: 'معرّف مكرر' });
      ids[id] = 1;
      if (!q.questionText) issues.push({ id: id, msg: 'نص السؤال فارغ' });
      if (!Array.isArray(q.options) || q.options.length < 2) issues.push({ id: id, msg: 'الخيارات ناقصة' });
      if (!(q.correctAnswer >= 0 && q.correctAnswer < q.options.length)) issues.push({ id: id, msg: 'مفتاح الإجابة خارج نطاق الخيارات' });
      q.options.forEach(function (_, k) {
        if (k === q.correctAnswer) return;
        var t = q.distractorFeedback && q.distractorFeedback[k];
        if (!t || !String(t).trim()) issues.push({ id: id, msg: 'لا يوجد تفسير للمشتت (' + (k + 1) + ')' });
      });
      if (!q.hint) issues.push({ id: id, msg: 'لا يوجد تلميح' });
      if (!q.correctFeedback) issues.push({ id: id, msg: 'لا يوجد تفسير للإجابة الصحيحة' });
      (q.reviewFlags || []).forEach(function (f) { issues.push({ id: id, msg: f }); });
    });
    return issues;
  }

  function teamBlank(name) {
    return { name: name, members: [], knowledge: 0, learning: 0, masteryBonus: 0, bouts: 0, hints: 0, mastered: [], reviewList: [] };
  }

  /**
   * ترتيب متوازن: يقسم الأسئلة إلى أزواج من النوع والصعوبة نفسيهما، فيأخذ كل فريق
   * سؤالاً من كل زوج (المواقع الزوجية لفريق البداية والفردية للآخر).
   * الأزواج تتدرج من السهل إلى الصعب وتتناوب بين الاختيار من متعدد والصواب والخطأ.
   */
  function balancedOrder(bank, rand) {
    rand = rand || Math.random;
    function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    var order = [], leftovers = [];
    LEVELS.forEach(function (lv) {
      var byType = {};
      bank.forEach(function (q, i) { if ((q.difficulty || 'medium') === lv) (byType[q.questionType] = byType[q.questionType] || []).push(i); });
      var types = Object.keys(byType).sort(), pairs = {};
      types.forEach(function (t) {
        var a = shuffle(byType[t]); pairs[t] = [];
        for (var k = 0; k + 1 < a.length; k += 2) pairs[t].push([a[k], a[k + 1]]);
        if (a.length % 2) leftovers.push(a[a.length - 1]);
      });
      // تناوب أنواع الأزواج داخل المستوى
      var start = rand() < 0.5 ? 0 : 1, more = true, n = 0;
      while (more) {
        more = false;
        for (var ti = 0; ti < types.length; ti++) {
          var t = types[(ti + start + n) % types.length];
          if (pairs[t].length) { order.push.apply(order, pairs[t].shift()); more = true; }
        }
        n++;
      }
    });
    // ما لا يكتمل زوجه يُضاف آخراً في أزواج مختلطة بالترتيب الأصلي
    leftovers.sort(function (a, b) { return a - b; });
    return order.concat(leftovers);
  }

  /** مجموع نجوم الصعوبة التي واجهها كل فريق في الجولة الرئيسة. */
  function difficultyLoad(st, bank) {
    var load = { blue: { stars: 0, easy: 0, medium: 0, hard: 0, mcq: 0, tf: 0 }, red: { stars: 0, easy: 0, medium: 0, hard: 0, mcq: 0, tf: 0 } };
    st.order.forEach(function (qi, pos) {
      var q = bank[qi], t = pos % 2 === 0 ? st.settings.startTeam : other(st.settings.startTeam), d = q.difficulty || 'medium';
      load[t].stars += STARS[d]; load[t][d]++; load[t][q.questionType]++;
    });
    return load;
  }

  function newGame(bank, settings, sessionId, rand) {
    settings = Object.assign(clone(DEFAULT_SETTINGS), settings || {});
    var order = settings.balanced ? balancedOrder(bank, rand) : bank.map(function (_, i) { return i; });
    return {
      v: 2,
      sessionId: sessionId || ('TUG-' + Date.now()),
      startedAt: new Date().toISOString(),
      settings: settings,
      phase: 'main',
      order: order,
      pos: 0,
      reviewQueue: [],
      reviewPos: 0,
      teams: { blue: teamBlank(settings.teamNames.blue), red: teamBlank(settings.teamNames.red) },
      rope: 0,                // موجب = لصالح الأزرق، سالب = لصالح الأحمر
      boutLog: [],
      attempt: 1,
      hintUsed: false,
      eliminated: [],
      choices: [],
      awarded: {},            // حماية من تكرار احتساب المكافأة لنفس السؤال/المرحلة
      outcomes: {},           // questionId -> {team, status, choices, hintUsed}
      events: [],
      finished: false
    };
  }

  function other(team) { return team === 'blue' ? 'red' : 'blue'; }

  function currentTeam(st) {
    if (st.phase === 'review') {
      var qi = st.reviewQueue[st.reviewPos];
      return qi == null ? st.settings.startTeam : st.outcomes[qi.id].team;
    }
    return st.pos % 2 === 0 ? st.settings.startTeam : other(st.settings.startTeam);
  }

  function currentIndex(st) {
    if (st.phase === 'review') {
      var r = st.reviewQueue[st.reviewPos];
      return r ? r.index : null;
    }
    return st.pos < st.order.length ? st.order[st.pos] : null;
  }

  function useHint(st) {
    if (st.hintUsed || st.attempt !== 1 || st.phase !== 'main') return false;
    st.hintUsed = true;
    st.teams[currentTeam(st)].hints++;
    return true;
  }

  /**
   * يقيّم اختيار الفريق ويطبق المكافآت. يعيد كائن نتيجة يصف الحالة التعليمية:
   * kind: 'correct-first' | 'correct-supported' | 'wrong-first' | 'wrong-final' | 'review-correct' | 'review-wrong'
   */
  function answer(st, q, choice) {
    var team = currentTeam(st);
    var T = st.teams[team];
    var ok = choice === q.correctAnswer;
    var res = { team: team, ok: ok, choice: choice, attempt: st.attempt, q: q, pull: 0, kind: '', hintBefore: st.hintUsed };
    var key = st.phase + ':' + q.questionId;

    st.choices.push(choice);

    if (st.phase === 'review') {
      res.kind = ok ? 'review-correct' : 'review-wrong';
      if (ok && !st.awarded[key]) {
        st.awarded[key] = 1;
        T.masteryBonus += 1;
        if (T.mastered.indexOf(q.learningConcept) < 0) T.mastered.push(q.learningConcept);
        T.reviewList = T.reviewList.filter(function (c) { return c !== q.learningConcept; });
        st.outcomes[q.questionId].status = 'reviewMastered';
      }
      st.outcomes[q.questionId].reviewChoice = choice;
      res.status = ok ? 'reviewMastered' : 'reviewStill';
      logEvent(st, q, team, choice, ok, res.status, res.attempt, res.hintBefore);
      return res;
    }

    if (ok) {
      var supported = st.attempt === 2 || st.hintUsed;
      res.kind = supported ? 'correct-supported' : 'correct-first';
      res.status = supported ? 'supported' : 'independent';
      if (!st.awarded[key]) {
        st.awarded[key] = 1;
        if (supported) { T.learning += 1; res.pull = 0.5; } else { T.knowledge += 1; res.pull = 1; }
        if (T.mastered.indexOf(q.learningConcept) < 0) T.mastered.push(q.learningConcept);
      } else {
        res.pull = 0;
      }
      st.outcomes[q.questionId] = { team: team, status: res.status, choices: st.choices.slice(), hintUsed: st.hintUsed };
    } else if (st.attempt === 1) {
      res.kind = 'wrong-first';
      res.status = 'pending';
      st.eliminated.push(choice);
      st.attempt = 2;
      // التلميح يُعرض ضمن التغذية التصحيحية؛ يُحتسب تلميحاً مستخدماً مرة واحدة
      if (!st.hintUsed) { st.hintUsed = true; T.hints++; }
    } else {
      res.kind = 'wrong-final';
      res.status = 'review';
      if (!st.awarded[key]) {
        st.awarded[key] = 1;
        if (T.reviewList.indexOf(q.learningConcept) < 0) T.reviewList.push(q.learningConcept);
      }
      st.outcomes[q.questionId] = { team: team, status: 'review', choices: st.choices.slice(), hintUsed: true };
    }
    logEvent(st, q, team, choice, ok, res.status, res.attempt, res.hintBefore);
    return res;
  }

  function logEvent(st, q, team, choice, ok, status, attempt, hintBefore) {
    st.events.push({
      timestamp: new Date().toISOString(),
      sessionId: st.sessionId,
      phase: st.phase,
      round: st.phase === 'review' ? (st.reviewPos + 1) : (st.pos + 1),
      team: team,
      teamName: st.teams[team].name,
      questionId: q.questionId,
      questionType: q.questionType,
      concept: q.learningConcept,
      attempt: st.phase === 'review' ? 'مراجعة' : attempt,
      choiceIndex: choice,
      choice: q.options[choice],
      correct: ok,
      hintUsed: !!hintBefore,
      masteryStatus: STATUS[status] || status
    });
  }

  /** يطبق حركة الحبل ويعيد {boutWon: team|null}. الحبل لا يتحرك إلا لصالح الفريق صاحب الإجابة الصحيحة. */
  function applyPull(st, team, amount) {
    if (!amount) return { boutWon: null };
    st.rope += (team === 'blue' ? 1 : -1) * amount;
    var T = st.settings.winTarget;
    if (Math.abs(st.rope) >= T - 1e-9) {
      var w = st.rope > 0 ? 'blue' : 'red';
      st.teams[w].bouts += 1;
      st.boutLog.push({ winner: w, atRound: st.pos + 1 });
      st.rope = 0;
      return { boutWon: w };
    }
    return { boutWon: null };
  }

  /** ينتقل إلى السؤال التالي. يعيد 'question' | 'review-start' | 'finished'. */
  function advance(st, bank) {
    st.attempt = 1; st.hintUsed = false; st.eliminated = []; st.choices = [];
    if (st.phase === 'main') {
      st.pos++;
      if (st.pos < st.order.length) return 'question';
      if (st.settings.reviewRound) {
        return beginReview(st, bank);
      }
      st.finished = true; return 'finished';
    }
    st.reviewPos++;
    if (st.reviewPos < st.reviewQueue.length) return 'question';
    st.finished = true; return 'finished';
  }

  function beginReview(st, bank) {
    bank = bank || [];
    st.reviewQueue = [];
    bank.forEach(function (q, i) {
      var o = st.outcomes[q.questionId];
      if (o && o.status === 'review') st.reviewQueue.push({ id: q.questionId, index: i });
    });
    if (!st.reviewQueue.length) { st.finished = true; return 'finished'; }
    st.phase = 'review'; st.reviewPos = 0;
    return 'review-start';
  }

  /** ملخص التحليلات للجلسة. */
  function summarize(st, bank) {
    var byTeam = {};
    ['blue', 'red'].forEach(function (t) {
      byTeam[t] = { independent: 0, supported: 0, review: 0, reviewMastered: 0, answered: 0 };
    });
    var concepts = {};
    bank.forEach(function (q) {
      var o = st.outcomes[q.questionId];
      if (!o) return;
      var b = byTeam[o.team];
      b.answered++;
      b[o.status]++;
      concepts[q.learningConcept] = { concept: q.learningConcept, unit: q.unit, status: o.status, team: o.team, questionId: q.questionId };
    });
    var distractors = {};
    st.events.forEach(function (e) {
      if (e.correct) return;
      var k = e.questionId;
      distractors[k] = distractors[k] || {};
      distractors[k][e.choiceIndex] = (distractors[k][e.choiceIndex] || 0) + 1;
    });
    var all = { independent: 0, supported: 0, review: 0, reviewMastered: 0, answered: 0 };
    Object.keys(byTeam).forEach(function (t) { Object.keys(all).forEach(function (k) { all[k] += byTeam[t][k]; }); });
    function pct(n, d) { return d ? Math.round(100 * n / d) : 0; }
    all.independentPct = pct(all.independent, all.answered);
    all.supportedPct = pct(all.supported, all.answered);
    all.reviewMasteredPct = pct(all.reviewMastered, all.answered);
    all.reviewPct = pct(all.review, all.answered);
    all.masteryPct = pct(all.independent + all.supported + all.reviewMastered, all.answered);
    all.hints = st.teams.blue.hints + st.teams.red.hints;
    all.correctedAfterFeedback = all.supported + all.reviewMastered;
    return {
      byTeam: byTeam, all: all, concepts: concepts, distractors: distractors,
      errorConcepts: unique(st.events.filter(function (e) { return !e.correct; }).map(function (e) { return e.concept; })),
      correctedConcepts: Object.keys(concepts).filter(function (c) { var s = concepts[c].status; return s === 'supported' || s === 'reviewMastered'; })
    };
  }

  function winner(st) {
    var b = st.teams.blue, r = st.teams.red;
    var keys = [['bouts'], ['knowledge'], ['learning'], ['masteryBonus']];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i][0];
      if (b[k] !== r[k]) return { team: b[k] > r[k] ? 'blue' : 'red', by: k };
    }
    if (st.rope !== 0) return { team: st.rope > 0 ? 'blue' : 'red', by: 'rope' };
    return { team: null, by: 'tie' };
  }

  function unique(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

  function toCSV(rows, cols) {
    function esc(v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    return '\ufeff' + cols.map(function (c) { return esc(c[1]); }).join(',') + '\n' +
      rows.map(function (r) { return cols.map(function (c) { return esc(r[c[0]]); }).join(','); }).join('\n');
  }

  var api = {
    STATUS: STATUS, DEFAULT_SETTINGS: DEFAULT_SETTINGS, LEVELS: LEVELS, STARS: STARS, balancedOrder: balancedOrder, difficultyLoad: difficultyLoad, mergeBank: mergeBank, validateBank: validateBank,
    newGame: newGame, currentTeam: currentTeam, currentIndex: currentIndex, useHint: useHint, answer: answer,
    applyPull: applyPull, advance: advance, beginReview: beginReview, summarize: summarize, winner: winner,
    other: other, toCSV: toCSV, clone: clone
  };
  root.TOK = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
