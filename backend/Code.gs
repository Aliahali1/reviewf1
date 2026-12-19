/**
 * شدّي الحبل نحو التفوق – الخادم (Google Apps Script)
 * - doPost: يستقبل محاولات اللعب ويحفظها في ورقة TugOfKnowledge.
 * - doGet?action=teacherDashboard&pin=...: يتحقق من رمز المعلمة ويعيد ملخص الأداء (JSONP عبر callback).
 * رمز المعلمة يُخزَّن في: Project Settings > Script Properties باسم teacher_pin (أو TEACHER_PIN).
 * متوافق مع النسخة السابقة: الأعمدة التسعة الأولى كما هي، وتُضاف أعمدة جديدة في نهاية الصف.
 */
const SHEET_NAME = 'TugOfKnowledge';
const HEADERS = ['timestamp', 'sessionId', 'team', 'questionId', 'concept', 'attempt', 'selectedAnswer', 'isCorrect', 'masteryStatus',
                 'teamName', 'phase', 'round', 'questionType', 'hintUsed', 'choiceIndex'];

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
  } else if (sh.getLastColumn() < HEADERS.length) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);   // توسيع الترويسة القديمة
  }
  return sh;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const sh = sheet_();
    const rows = (data.events || []).slice(0, 200).map(function (x) {
      return [
        x.timestamp || new Date().toISOString(), String(x.sessionId || data.sessionId || '').slice(0, 60), x.team || '',
        x.questionId || '', String(x.concept || '').slice(0, 200), x.attempt || '', String(x.choice || x.selectedAnswer || '').slice(0, 400),
        Boolean(x.correct), x.masteryStatus || '',
        String(x.teamName || '').slice(0, 40), x.phase || '', x.round || '', x.questionType || '', Boolean(x.hintUsed), (x.choiceIndex === 0 || x.choiceIndex) ? x.choiceIndex : ''
      ];
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
    return json_({ ok: true, inserted: rows.length });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  const callback = String(p.callback || '');
  const safeCallback = /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback) ? callback : '';
  let result = { ok: false, error: 'طلب غير صالح' };

  if (p.action === 'teacherDashboard') {
    const props = PropertiesService.getScriptProperties();
    const storedPin = props.getProperty('teacher_pin') || props.getProperty('TEACHER_PIN');
    if (!storedPin || String(p.pin || '') !== String(storedPin)) {
      Utilities.sleep(600);   // إبطاء محاولات التخمين
      result = { ok: false, error: 'رمز الدخول غير صحيح أو لم يُضبط teacher_pin في Script Properties.' };
    } else {
      result = dashboard_();
    }
  } else if (p.action === 'ping') {
    result = { ok: true, service: 'tug-of-knowledge' };
  }

  const body = JSON.stringify(result);
  if (safeCallback) {
    return ContentService.createTextOutput(safeCallback + '(' + body + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function dashboard_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const values = sh && sh.getLastRow() > 1 ? sh.getDataRange().getValues() : [];
  const rows = values.length > 1 ? values.slice(1) : [];
  let independent = 0, supported = 0, review = 0, reviewMastered = 0, hints = 0;
  const concepts = {}, sessions = {};
  rows.forEach(function (r) {
    const concept = String(r[4] || 'مفهوم غير محدد');
    const status = String(r[8] || '');
    sessions[String(r[1])] = 1;
    if (r[13] === true) hints++;
    if (status === 'إتقان مستقل') independent++;
    else if (status === 'إتقان مدعوم') supported++;
    else if (status === 'إتقان بعد المراجعة') reviewMastered++;
    else if (status === 'يحتاج إلى مراجعة') {
      review++;
      concepts[concept] = (concepts[concept] || 0) + 1;
    }
  });
  return {
    ok: true,
    metrics: { independent: independent, supported: supported, reviewMastered: reviewMastered, review: review, attempts: rows.length, sessions: Object.keys(sessions).length, hints: hints },
    reviewConcepts: Object.keys(concepts).map(function (k) { return { concept: k, count: concepts[k] }; }).sort(function (a, b) { return b.count - a.count; })
  };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
