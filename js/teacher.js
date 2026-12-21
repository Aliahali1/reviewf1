/* لوحة المعلمة – عالية اليامي */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var L = window.TOK, G = window.GAME;
  var tp = $('tp'), tab = 'game', cloud = null, pinMem = '';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- JSONP إلى Apps Script (يتجاوز قيود CORS) ---------- */
  function jsonp(params, timeout) {
    return new Promise(function (resolve, reject) {
      var url = window.TOK_CONFIG && TOK_CONFIG.BACKEND_URL;
      if (!url) return reject(new Error('لم يُضبط رابط الخادم'));
      var cb = 'tokcb_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
      var s = document.createElement('script'), done = false;
      var t = setTimeout(function () { finish(); reject(new Error('انتهت مهلة الاتصال بالخادم')); }, timeout || 15000);
      function finish() { done = true; clearTimeout(t); delete window[cb]; s.remove(); }
      window[cb] = function (data) { if (done) return; finish(); resolve(data); };
      var qs = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
      s.src = url + (url.indexOf('?') < 0 ? '?' : '&') + qs + '&callback=' + cb;
      s.onerror = function () { if (done) return; finish(); reject(new Error('تعذّر الوصول إلى الخادم')); };
      document.head.appendChild(s);
    });
  }

  function open() {
    tp.hidden = false;
    if (sessionStorage.getItem('tok.teacher') === '1') showMain();
    else { $('tp-login').hidden = false; $('tp-main').hidden = true; $('tp-pin').value = ''; $('tp-login-err').textContent = ''; setTimeout(function () { $('tp-pin').focus(); }, 50); }
  }
  function close() { tp.hidden = true; }
  $('btn-teacher').addEventListener('click', open);
  $('tp-close').addEventListener('click', close);
  $('tp-close-1').addEventListener('click', close);
  $('tp-pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('tp-login-btn').addEventListener('click', login);

  function login() {
    var pin = $('tp-pin').value.trim();
    if (!pin) { $('tp-login-err').textContent = 'أدخلي رمز الدخول'; return; }
    var btn = $('tp-login-btn'); btn.disabled = true; $('tp-login-err').textContent = 'جارٍ التحقق من الخادم…';
    jsonp({ action: 'teacherDashboard', pin: pin }).then(function (r) {
      btn.disabled = false;
      if (r && r.ok) { sessionStorage.setItem('tok.teacher', '1'); pinMem = pin; cloud = r; showMain(); }
      else $('tp-login-err').textContent = (r && r.error) || 'رمز الدخول غير صحيح';
    }).catch(function (e) { btn.disabled = false; $('tp-login-err').textContent = e.message + '. تأكدي من نشر Apps Script ومن الاتصال بالإنترنت.'; });
  }

  function showMain() { $('tp-login').hidden = true; $('tp-main').hidden = false; render(); }
  $('tp-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    tab = b.dataset.tab;
    Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
    render();
  });

  function render() { ({ game: renderGame, reports: renderReports, misc: renderMisc, bank: renderBank, qa: renderQA })[tab](); }

  /* ---------- اللعبة والإعدادات ---------- */
  function renderGame() {
    var s = G.settings, st = G.state, ob = G.LS.get(G.KEYS.outbox, []);
    $('tp-body').innerHTML =
      '<div class="tp-grid">' +
      '<div class="tp-card"><h3>التحكم في المباراة</h3>' +
      '<p class="tp-note">' + (st ? (st.finished ? 'آخر مباراة منتهية.' : 'مباراة جارية: ' + (st.phase === 'review' ? 'جولة الإتقان ' + (st.reviewPos + 1) : 'الجولة ' + (st.pos + 1) + ' من ' + st.order.length) + '.') : 'لا توجد مباراة جارية.') + '</p>' +
      '<div class="tp-row" style="justify-content:flex-start"><button class="btn btn-gold btn-sm" id="t-start">بدء لعبة جديدة</button><button class="btn btn-glass btn-sm" id="t-reset">إعادة اللعبة</button></div>' +
      '<p class="tp-note" id="t-reset-msg"></p></div>' +
      '<div class="tp-card"><h3>أسماء الفرق</h3><label>الفريق الأزرق</label><input type="text" id="t-blue" maxlength="24" value="' + esc(s.teamNames.blue) + '">' +
      '<label>الفريق الأحمر</label><input type="text" id="t-red" maxlength="24" value="' + esc(s.teamNames.red) + '">' +
      '<label>الفريق الذي يبدأ</label><select id="t-start-team"><option value="blue"' + (s.startTeam === 'blue' ? ' selected' : '') + '>الأزرق</option><option value="red"' + (s.startTeam === 'red' ? ' selected' : '') + '>الأحمر</option></select></div>' +
      '<div class="tp-card"><h3>شرط كسب الشوط</h3><p class="tp-note">عدد الحركات الناجحة التي يحتاجها الفريق ليسحب المنافس إلى حفرة الطين.</p>' +
      '<div class="seg" id="t-target">' + [3, 5, 7].map(function (n) { return '<button data-n="' + n + '" class="' + (s.winTarget === n ? 'on' : '') + '">' + n + '</button>'; }).join('') + '</div>' +
      '<label><input type="checkbox" id="t-review"' + (s.reviewRound ? ' checked' : '') + '> جولة الإتقان بعد السؤال العشرين</label>' +
      '<label><input type="checkbox" id="t-balanced"' + (s.balanced !== false ? ' checked' : '') + '> ترتيب متوازن الصعوبة بين الفريقين (من السهل إلى الصعب)</label>' +
      '<label><input type="checkbox" id="t-sound"' + (s.sound ? ' checked' : '') + '> المؤثرات الصوتية</label>' +
      '<label><input type="checkbox" id="t-voice"' + (s.voice ? ' checked' : '') + '> صوت الروبوت (قراءة آلية' + (window.VOICE.available() ? '' : ' – لا يوجد صوت عربي في هذا المتصفح') + ')</label>' +
      '<label>مهلة قراءة السؤال قبل ظهور الخيارات</label><select id="t-delay">' + [0, 2, 3, 4, 5, 7, 10].map(function (n) { return '<option value="' + n + '"' + (+s.revealDelay === n ? ' selected' : '') + '>' + (n ? n + ' ثوانٍ' : 'بدون مهلة') + '</option>'; }).join('') + '</select>' +
      '<p class="tp-note">يُطبَّق شرط الفوز والفريق البادئ ومهلة القراءة على المباراة الجديدة.</p></div>' +
      '<div class="tp-card"><h3>الحفظ</h3><button class="btn btn-gold btn-sm" id="t-save">حفظ الإعدادات محلياً</button><p class="tp-note" id="t-save-msg"></p>' +
      '<h3 style="margin-top:14px">Google Sheets</h3><p class="tp-note">تُرسل كل محاولة تلقائياً. محاولات تنتظر الإرسال: <b>' + ob.length + '</b></p>' +
      '<button class="btn btn-glass btn-sm" id="t-flush">إرسال المعلّق الآن</button></div>' +
      '</div>';
    var target = s.winTarget;
    $('t-target').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; target = +b.dataset.n; Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); };
    $('t-save').onclick = function () {
      G.saveSettings({ teamNames: { blue: $('t-blue').value.trim() || 'الفريق الأزرق', red: $('t-red').value.trim() || 'الفريق الأحمر' }, winTarget: target, startTeam: $('t-start-team').value, reviewRound: $('t-review').checked, balanced: $('t-balanced').checked, revealDelay: +$('t-delay').value, sound: $('t-sound').checked, voice: $('t-voice').checked });
      G.renameTeams();
      $('t-save-msg').textContent = 'حُفظت الإعدادات على هذا الجهاز ✓';
    };
    $('t-start').onclick = function () { close(); G.newGame(); };
    var armed = false;
    $('t-reset').onclick = function () {
      if (!armed) { armed = true; $('t-reset-msg').textContent = 'اضغطي «إعادة اللعبة» مرة أخرى للتأكيد. ستُمسح المباراة الجارية (السجل المؤرشف يبقى).'; return; }
      G.resetGame(); close();
    };
    $('t-flush').onclick = function () { G.flush(); setTimeout(renderGame, 1500); };
  }

  /* ---------- مصادر البيانات ---------- */
  function sessions() {
    var h = G.LS.get(G.KEYS.history, []).slice();
    var st = G.state;
    if (st && !st.finished && st.events.length) h.push({ sessionId: st.sessionId, startedAt: st.startedAt, teams: st.teams, outcomes: st.outcomes, events: st.events, settings: st.settings, live: true });
    return h;
  }
  function allEvents(list) { return [].concat.apply([], list.map(function (x) { return x.events || []; })); }

  /* ---------- تقارير الأداء ---------- */
  function renderReports() {
    var list = sessions(), bank = G.bank;
    var last = list[list.length - 1];
    var html = '';
    if (!last) html += '<div class="tp-warn">لا توجد بيانات بعد على هذا الجهاز. ابدئي مباراة ليظهر التقرير.</div>';
    else {
      var sum = L.summarize(last, bank), a = sum.all;
      html += '<div class="tp-grid">' +
        card('آخر مباراة', '<p class="tp-note">' + new Date(last.startedAt).toLocaleString('ar-SA') + (last.live ? ' (جارية)' : '') + '</p>' +
          '<div class="kv"><span>صحيحة من المحاولة الأولى</span><b>' + a.independent + '</b><span>صحيحة من المحاولة الثانية/بالتلميح</span><b>' + a.supported + '</b><span>أُتقنت في جولة الإتقان</span><b>' + a.reviewMastered + '</b><span>لم تُتقن بعد</span><b>' + a.review + '</b><span>التلميحات المستخدمة</span><b>' + a.hints + '</b><span>مفاهيم صُححت بعد التغذية الراجعة</span><b>' + a.correctedAfterFeedback + '</b></div>') +
        card('نسبة الإتقان', bars([['إتقان مستقل', a.independentPct, '#2fd38a'], ['إتقان مدعوم', a.supportedPct, '#5de8d0'], ['أُتقن بعد المراجعة', a.reviewMasteredPct, '#b58cff'], ['يحتاج إلى مراجعة', a.reviewPct, '#ffb547']]) + '<p class="tp-note">لا يُدمج الإتقان المستقل مع المدعوم في نسبة واحدة.</p>') +
        card('حسب الفريق', ['blue', 'red'].map(function (t) {
          var s = sum.byTeam[t], T = last.teams[t];
          return '<p><b>' + esc(T.name) + '</b>: مستقل ' + s.independent + ' · مدعوم ' + s.supported + ' · بعد المراجعة ' + s.reviewMastered + ' · مراجعة ' + s.review + '<br><span class="tp-note">معرفة ' + T.knowledge + ' · تعلم ' + T.learning + ' · إتقان ' + T.masteryBonus + ' · أشواط ' + T.bouts + ' · تلميحات ' + T.hints + '</span></p>';
        }).join('')) +
        '</div>';
      html += '<div class="tp-card" style="margin-top:14px"><h3>نتيجة كل سؤال في آخر مباراة</h3><table class="tbl"><tr><th>السؤال</th><th>المفهوم</th><th>الفريق</th><th>الحالة</th><th>الاختيارات</th></tr>' +
        bank.map(function (q) {
          var o = last.outcomes[q.questionId]; if (!o) return '';
          return '<tr><td>' + q.questionId + '</td><td>' + esc(q.learningConcept) + '</td><td>' + esc(last.teams[o.team].name) + '</td><td>' + L.STATUS[o.status] + '</td><td>' + o.choices.map(function (c) { return (c === q.correctAnswer ? '✓ ' : '✕ ') + esc(q.options[c]); }).join('<br>') + '</td></tr>';
        }).join('') + '</table></div>';
    }
    // تجميع كل الجلسات على هذا الجهاز
    var ev = allEvents(list);
    var byQ = {};
    ev.filter(function (e) { return e.phase === 'main'; }).forEach(function (e) {
      var k = e.questionId; byQ[k] = byQ[k] || { first: 0, firstOk: 0 };
      if (e.attempt === 1) { byQ[k].first++; if (e.correct) byQ[k].firstOk++; }
    });
    html += '<div class="tp-card" style="margin-top:14px"><h3>نسبة الإجابة الصحيحة من المحاولة الأولى – كل الجلسات (' + list.length + ')</h3>' +
      bars(bank.map(function (q) { var b = byQ[q.questionId]; return [q.questionId + ' · ' + q.learningConcept, b && b.first ? Math.round(100 * b.firstOk / b.first) : 0, '#2fd38a', b ? b.first : 0]; })) + '</div>';
    // من Google Sheets
    html += '<div class="tp-card" style="margin-top:14px"><h3>ملخص Google Sheets (كل الأجهزة)</h3><div id="t-cloud">' + cloudHTML() + '</div><button class="btn btn-glass btn-sm" id="t-cloud-r">تحديث من الخادم</button></div>';
    html += '<div class="tp-row" style="margin-top:14px;justify-content:flex-start"><button class="btn btn-gold btn-sm" id="t-csv-last">تصدير آخر مباراة CSV</button><button class="btn btn-glass btn-sm" id="t-csv-all">تصدير كل الجلسات CSV</button><button class="btn btn-glass btn-sm" onclick="window.print()">طباعة</button></div>';
    $('tp-body').innerHTML = html;
    $('t-cloud-r').onclick = function () {
      $('t-cloud').textContent = 'جارٍ التحميل…';
      if (!pinMem) { $('t-cloud').innerHTML = '<p class="tp-note">أعيدي تسجيل الدخول لتحديث بيانات الخادم.</p>'; sessionStorage.removeItem('tok.teacher'); return; }
      jsonp({ action: 'teacherDashboard', pin: pinMem }).then(function (r) { cloud = r; $('t-cloud').innerHTML = cloudHTML(); }).catch(function (e) { $('t-cloud').textContent = e.message; });
    };
    $('t-csv-last').onclick = function () { if (last) G.exportCSV(last.events, 'tug-' + last.sessionId + '.csv'); };
    $('t-csv-all').onclick = function () { G.exportCSV(ev, 'tug-all-sessions.csv'); };
  }
  function cloudHTML() {
    if (!cloud || !cloud.ok) return '<p class="tp-note">لا توجد بيانات من الخادم في هذه الجلسة.</p>';
    var m = cloud.metrics || {};
    return '<div class="kv"><span>إتقان مستقل</span><b>' + (m.independent || 0) + '</b><span>إتقان مدعوم</span><b>' + (m.supported || 0) + '</b>' +
      (m.reviewMastered != null ? '<span>إتقان بعد المراجعة</span><b>' + m.reviewMastered + '</b>' : '') +
      '<span>يحتاج إلى مراجعة</span><b>' + (m.review || 0) + '</b><span>إجمالي المحاولات المسجلة</span><b>' + (m.attempts || 0) + '</b></div>' +
      ((cloud.reviewConcepts || []).length ? '<h3 style="margin-top:10px">مفاهيم تحتاج مراجعة</h3>' + bars(cloud.reviewConcepts.map(function (c) { return [c.concept, c.count, '#ffb547', c.count, true]; })) : '');
  }
  function card(t, body) { return '<div class="tp-card"><h3>' + t + '</h3>' + body + '</div>'; }
  function bars(rows) {
    var max = Math.max.apply(null, rows.map(function (r) { return r[4] ? r[1] : 100; }).concat([1]));
    return '<table class="tbl">' + rows.map(function (r) {
      var w = r[4] ? (100 * r[1] / max) : r[1];
      return '<tr><td style="width:45%">' + esc(r[0]) + '</td><td><div class="bar"><i style="width:' + w + '%;background:' + r[2] + '"></i></div></td><td style="width:70px">' + r[1] + (r[4] ? '' : '%') + (r[3] != null && !r[4] ? '<br><span class="tp-note">ن=' + r[3] + '</span>' : '') + '</td></tr>';
    }).join('') + '</table>';
  }

  /* ---------- سجل المفاهيم الخاطئة ---------- */
  function renderMisc() {
    var list = sessions(), bank = G.bank, ev = allEvents(list).filter(function (e) { return !e.correct; });
    var byId = {}; bank.forEach(function (q) { byId[q.questionId] = q; });
    var counts = {};
    allEvents(list).forEach(function (e) { if (e.correct) return; counts[e.questionId] = counts[e.questionId] || {}; counts[e.questionId][e.choiceIndex] = (counts[e.questionId][e.choiceIndex] || 0) + 1; });
    var html = '<div class="tp-card"><h3>تحليل المشتتات: أي الخيارات الخاطئة اختارتها الفرق؟</h3><table class="tbl"><tr><th>السؤال</th><th>المشتت</th><th>مرات الاختيار</th><th>التفسير التصحيحي المرتبط</th></tr>';
    var any = false;
    bank.forEach(function (q) {
      var c = counts[q.questionId]; if (!c) return;
      Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).forEach(function (k) {
        any = true;
        html += '<tr><td>' + q.questionId + '<br><span class="tp-note">' + esc(q.learningConcept) + '</span></td><td>' + esc(q.options[k]) + '</td><td><b class="big-num" style="font-size:28px">' + c[k] + '</b></td><td class="tp-note">' + esc(q.distractorFeedback[k] || '—') + '</td></tr>';
      });
    });
    if (!any) html += '<tr><td colspan="4" class="tp-note">لا توجد اختيارات خاطئة مسجلة بعد.</td></tr>';
    html += '</table></div>';
    html += '<div class="tp-card" style="margin-top:14px"><h3>السجل الزمني للأخطاء (' + ev.length + ')</h3><p class="tp-note">لا يحتوي السجل على أي بيانات شخصية للطالبات؛ يُسجَّل الفريق فقط.</p><table class="tbl"><tr><th>الوقت</th><th>الفريق</th><th>السؤال</th><th>المفهوم</th><th>المحاولة</th><th>الاختيار</th><th>الحالة</th></tr>' +
      ev.slice().reverse().slice(0, 300).map(function (e) {
        return '<tr><td>' + new Date(e.timestamp).toLocaleString('ar-SA') + '</td><td>' + esc(e.teamName || e.team) + '</td><td>' + e.questionId + '</td><td>' + esc(e.concept) + '</td><td>' + esc(e.attempt) + '</td><td>' + esc(e.choice) + '</td><td>' + esc(e.masteryStatus) + '</td></tr>';
      }).join('') + '</table></div>' +
      '<div class="tp-row" style="margin-top:12px;justify-content:flex-start"><button class="btn btn-glass btn-sm" id="t-misc-csv">تصدير السجل CSV</button><button class="btn btn-glass btn-sm" id="t-clear-h">مسح السجل المحلي</button><span class="tp-note" id="t-clear-msg"></span></div>';
    $('tp-body').innerHTML = html;
    $('t-misc-csv').onclick = function () { G.exportCSV(ev, 'tug-misconceptions.csv'); };
    var armed = false;
    $('t-clear-h').onclick = function () {
      if (!armed) { armed = true; $('t-clear-msg').textContent = 'اضغطي مرة أخرى لمسح سجل الجلسات المؤرشفة على هذا الجهاز (لا يمس Google Sheets).'; return; }
      G.LS.del(G.KEYS.history); renderMisc();
    };
  }

  /* ---------- بنك الأسئلة وتعديل التغذية الراجعة ---------- */
  function renderBank() {
    var orig = window.TOK_BANK, merged = G.reloadBank(), ov = G.LS.get(G.KEYS.overrides, {}), src = window.TOK_BANK_SOURCE || {};
    var issues = L.validateBank(merged);
    var html = (src.verified ? '<div class="tp-ok">✓ ' + esc(src.note) + ' الملف: ' + esc(src.file) + '</div>' : '<div class="tp-warn">⚠ ' + esc(src.note) + ' الملف المرجعي: ' + esc(src.file) + '</div>') +
      '<p class="tp-note">نص السؤال والخيارات ومفتاح الإجابة مقفلة ولا تُعدّل من هنا حفاظاً على المرجع. يمكنك تعديل التغذية الراجعة فقط، وتُحفظ على هذا الجهاز فوق البنك الأصلي.</p>';
    merged.forEach(function (q, idx) {
      var o = orig[idx], flags = issues.filter(function (x) { return x.id === q.questionId; });
      html += '<details class="qedit" data-id="' + q.questionId + '"><summary>' + q.questionId + ' · ' + (q.questionType === 'mcq' ? 'اختيار من متعدد' : 'صواب/خطأ') + ' · ' + esc(q.learningConcept) +
        (q.edited ? '<span class="edited">معدّل</span>' : '') + flags.map(function (f) { return '<span class="flag">' + esc(f.msg) + '</span>'; }).join('') + '<br><span style="font-weight:600">' + esc(q.questionText) + '</span></summary>' +
        (q.code ? '<pre class="q-code" dir="ltr" style="font-size:14px">' + esc(q.code) + '</pre><div>' + esc(q.questionFollow || '') + '</div>' : '') +
        (q.reference ? '<div class="tp-note">📖 ' + esc(q.reference) + '</div>' : '') +
        q.options.map(function (op, k) { return '<div class="opt' + (k === q.correctAnswer ? ' ok' : '') + '"><b>' + (k === q.correctAnswer ? '✓' : '•') + '</b> ' + esc(op) + '</div>'; }).join('') +
        field(q, o, 'correctFeedback', 'تفسير الإجابة الصحيحة (تغذية إثرائية)') +
        q.options.map(function (op, k) { if (k === q.correctAnswer) return ''; return '<label>تفسير المشتت «' + esc(op) + '»' + (ov[q.questionId] && ov[q.questionId].distractorFeedback && ov[q.questionId].distractorFeedback[k] ? ' <span class="edited">معدّل</span>' : '') + '</label><textarea data-f="d' + k + '">' + esc(q.distractorFeedback[k] || '') + '</textarea>'; }).join('') +
        '<label>مستوى الصعوبة (للموازنة بين الفريقين)</label><select data-f="difficulty">' + L.LEVELS.map(function (lv) { return '<option value="' + lv + '"' + (q.difficulty === lv ? ' selected' : '') + '>' + ({ easy: 'سهل ★', medium: 'متوسط ★★', hard: 'صعب ★★★' })[lv] + '</option>'; }).join('') + '</select>' +
        (q.hintBook && q.hintBook.lesson ? '<div class="tp-note">📖 التلميح منقول من كتاب الطالبة: ' + esc(q.hintBook.lesson) + (q.hintBook.page ? ' · ص ' + q.hintBook.page : '') + ' · المعنى المبسّط: ' + esc(q.hintBook.explain) + '</div>' : '<div class="tp-warn">التلميح من إعداد اللعبة؛ لا يوجد نص كتاب لهذا الدرس في الملفات المرفوعة.</div>') +
        field(q, o, 'hint', 'التلميح (نص من الكتاب)') + field(q, o, 'correctiveExplanation', 'تفسير التصحيح النهائي') + field(q, o, 'example', 'مثال تطبيقي قصير (اختياري – غير موجود في المرجع)') +
        '<div class="tp-row" style="justify-content:flex-start;margin-top:8px"><button class="btn btn-gold btn-sm" data-act="save">حفظ تعديلات السؤال</button><button class="btn btn-glass btn-sm" data-act="restore">استعادة نص المرجع</button><span class="tp-note" data-msg></span></div></details>';
    });
    html += '<div class="tp-row" style="justify-content:flex-start"><button class="btn btn-glass btn-sm" id="t-bank-json">تنزيل البنك بعد التعديل (JSON)</button></div>';
    $('tp-body').innerHTML = html;
    $('tp-body').querySelectorAll('.qedit').forEach(function (d) {
      d.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-act]'); if (!b) return;
        var id = d.dataset.id, all = G.LS.get(G.KEYS.overrides, {});
        if (b.dataset.act === 'restore') { delete all[id]; G.LS.set(G.KEYS.overrides, all); G.reloadBank(); renderBank(); return; }
        var o = window.TOK_BANK.filter(function (x) { return x.questionId === id; })[0], ov = { distractorFeedback: {} };
        var meta = (window.TOK_META || {})[id] || {}, dsel = d.querySelector('select[data-f="difficulty"]');
        if (dsel && dsel.value !== (meta.difficulty || 'medium')) ov.difficulty = dsel.value;
        d.querySelectorAll('textarea').forEach(function (t) {
          var f = t.dataset.f, v = t.value.trim();
          if (f[0] === 'd') { var k = f.slice(1); if (v !== (o.distractorFeedback[k] || '')) ov.distractorFeedback[k] = v; }
          else if (v !== ((f === 'hint' && meta.hint) ? meta.hint : (o[f] || ''))) ov[f] = v;
        });
        if (!Object.keys(ov.distractorFeedback).length) delete ov.distractorFeedback;
        if (Object.keys(ov).length) all[id] = ov; else delete all[id];
        G.LS.set(G.KEYS.overrides, all); G.reloadBank();
        d.querySelector('[data-msg]').textContent = 'حُفظ ✓ يُطبَّق من السؤال التالي';
      });
    });
    $('t-bank-json').onclick = function () {
      var blob = new Blob([JSON.stringify(G.bank, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'tug-question-bank.json'; a.click();
    };
  }
  function field(q, o, f, label) {
    var base = f === 'hint' && window.TOK_META && TOK_META[q.questionId] && TOK_META[q.questionId].hint ? TOK_META[q.questionId].hint : o[f];
    return '<label>' + label + (q[f] !== base ? ' <span class="edited">معدّل</span>' : '') + '</label><textarea data-f="' + f + '">' + esc(q[f] || '') + '</textarea>';
  }

  /* ---------- فحص الجودة الآلي ---------- */
  function renderQA() {
    var r = window.TOK_SELFTEST ? window.TOK_SELFTEST(G.bank) : runSelfTest(G.bank);
    var html = '<div class="' + (r.fail ? 'tp-warn' : 'tp-ok') + '">نُفّذ ' + r.total + ' فحصاً: نجح ' + (r.total - r.fail) + ' وفشل ' + r.fail + '.</div>' +
      '<table class="tbl" style="margin-top:10px"><tr><th>السؤال</th><th>الفحص</th><th>النتيجة</th></tr>' +
      r.rows.map(function (x) { return '<tr><td>' + x.id + '</td><td>' + esc(x.check) + '</td><td>' + (x.ok ? '✅' : '❌ ' + esc(x.msg || '')) + '</td></tr>'; }).join('') + '</table>';
    $('tp-body').innerHTML = html;
  }

  /* محاكاة كل المسارات لكل سؤال على نسخة منفصلة من الحالة */
  function runSelfTest(bank) {
    var rows = [], fail = 0;
    function add(id, check, ok, msg) { rows.push({ id: id, check: check, ok: !!ok, msg: msg }); if (!ok) fail++; }
    function fresh(i) { var s = L.newGame(bank, { winTarget: 7, reviewRound: true }, 'SELFTEST'); s.pos = i; return s; }
    bank.forEach(function (q, i) {
      var id = q.questionId;
      add(id, 'مفتاح الإجابة ضمن الخيارات', q.correctAnswer >= 0 && q.correctAnswer < q.options.length);
      add(id, 'عدد الخيارات حسب النوع', q.questionType === 'tf' ? q.options.length === 2 : q.options.length === 4);
      // 1) صحيحة من أول مرة
      var s = fresh(i), t = L.currentTeam(s), r = L.answer(s, q, q.correctAnswer);
      add(id, 'إجابة صحيحة أولى ⇐ نقطة معرفية + حركة كاملة', r.kind === 'correct-first' && s.teams[t].knowledge === 1 && r.pull === 1 && !!q.correctFeedback);
      var again = L.answer(s, q, q.correctAnswer);
      add(id, 'عدم تكرار احتساب النقاط', s.teams[t].knowledge === 1 && again.pull === 0);
      // 2) كل مشتت
      q.options.forEach(function (_, k) {
        if (k === q.correctAnswer) return;
        var s2 = fresh(i), t2 = L.currentTeam(s2), r1 = L.answer(s2, q, k);
        add(id, 'المشتت «' + q.options[k] + '» ⇐ تغذية تصحيحية خاصة', r1.kind === 'wrong-first' && !!q.distractorFeedback[k], 'لا يوجد تفسير لهذا المشتت');
        add(id, 'المشتت «' + q.options[k] + '» ⇐ تلميح + محاولة ثانية', !!q.hint && s2.attempt === 2);
        var before = JSON.stringify([s2.teams.blue.knowledge, s2.teams.red.knowledge, s2.rope]);
        var r2 = L.answer(s2, q, q.correctAnswer);
        add(id, 'صحيحة بعد الخطأ ⇐ نقطة تعلم + نصف حركة', r2.kind === 'correct-supported' && s2.teams[t2].learning === 1 && r2.pull === 0.5 && s2.outcomes[id].status === 'supported');
        add(id, 'لا خصم لنقاط سابقة', before === JSON.stringify([s2.teams.blue.knowledge, s2.teams.red.knowledge, s2.rope]));
        var s3 = fresh(i), t3 = L.currentTeam(s3); L.answer(s3, q, k); var r3 = L.answer(s3, q, k);
        add(id, 'خطأ في المحاولتين ⇐ قائمة المراجعة دون حركة حبل', r3.kind === 'wrong-final' && r3.pull === 0 && s3.rope === 0 && s3.teams[t3].reviewList.indexOf(q.learningConcept) >= 0 && !!(q.correctiveExplanation || q.correctFeedback));
        // جولة الإتقان
        s3.pos = s3.order.length - 1; var ph = L.advance(s3, bank);
        if (ph === 'review-start') {
          var r4 = L.answer(s3, q, q.correctAnswer);
          add(id, 'جولة الإتقان ⇐ مكافأة إتقان إضافية', r4.kind === 'review-correct' && s3.teams[t3].masteryBonus === 1 && s3.outcomes[id].status === 'reviewMastered');
        } else add(id, 'جولة الإتقان تبدأ', false, 'لم تبدأ');
      });
      // تلميح قبل الإجابة
      var s5 = fresh(i); L.useHint(s5); var r5 = L.answer(s5, q, q.correctAnswer);
      add(id, 'صحيحة بعد طلب التلميح ⇐ إتقان مدعوم', r5.kind === 'correct-supported' && r5.pull === 0.5);
    });
    // التلميحات: من نص الكتاب ولا تكشف الإجابة
    function norm(x) { return String(x || '').replace(/[\u064B-\u0652ـ«»"().،,:؛]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); }
    bank.forEach(function (q) {
      var h = norm(q.hint), hb = q.hintBook;
      add(q.questionId, 'التلميح موجود', !!h);
      if (q.questionType === 'mcq') {
        var ans = norm(q.options[q.correctAnswer]), words = ans.split(' ').filter(function (w) { return w.length > 3; });
        var hit = words.filter(function (w) { return h.indexOf(w) >= 0; }).length;
        add(q.questionId, 'التلميح لا يكشف نص الإجابة الصحيحة', h.indexOf(ans) < 0 && (!words.length || hit / words.length < 0.6), 'تطابق ' + hit + '/' + words.length);
      }
      if (hb && hb.lesson) add(q.questionId, 'تلميح الكتاب له درس ومعنى مبسّط', !!hb.explain && !!hb.art);
      add(q.questionId, 'مستوى صعوبة صالح', L.LEVELS.indexOf(q.difficulty) >= 0);
    });
    // موازنة الصعوبة بين الفريقين
    var seeds = [0.11, 0.37, 0.73, 0.91], balancedOk = true, pairsOk = true, coverOk = true;
    seeds.forEach(function (sd) {
      var x = sd; function rnd() { x = (x * 9301 + 49297) % 233280 / 233280; return x; }
      var g0 = L.newGame(bank, { balanced: true }, 'SELFTEST', rnd), load = L.difficultyLoad(g0, bank);
      if (load.blue.stars !== load.red.stars || load.blue.mcq !== load.red.mcq) balancedOk = false;
      for (var k = 0; k + 1 < g0.order.length; k += 2) { var a = bank[g0.order[k]], b = bank[g0.order[k + 1]]; if (a.difficulty !== b.difficulty || a.questionType !== b.questionType) pairsOk = false; }
      if (g0.order.slice().sort(function (a, b) { return a - b; }).join() !== bank.map(function (_, i) { return i; }).join()) coverOk = false;
    });
    add('—', 'الترتيب المتوازن: مجموع نجوم الصعوبة متساوٍ للفريقين', balancedOk);
    add('—', 'كل زوج متتالٍ من النوع والصعوبة نفسيهما', pairsOk);
    add('—', 'الترتيب المتوازن يشمل الأسئلة العشرين مرة واحدة', coverOk);
    // الحبل والأشواط
    var g = L.newGame(bank, { winTarget: 3 }, 'SELFTEST');
    var w1 = L.applyPull(g, 'blue', 1), w2 = L.applyPull(g, 'blue', 1), w3 = L.applyPull(g, 'blue', 1);
    add('—', 'ثلاث حركات كاملة تكسب الشوط عند شرط 3', !w1.boutWon && !w2.boutWon && w3.boutWon === 'blue' && g.rope === 0 && g.teams.blue.bouts === 1);
    L.applyPull(g, 'red', 0.5); add('—', 'نصف الحركة يحرك الحبل نصف خطوة', g.rope === -0.5);
    return { rows: rows, fail: fail, total: rows.length };
  }
  window.TOK_RUN_SELFTEST = runSelfTest;
})();
