const SHEET_NAME = 'TugOfKnowledge';
function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    const headers = ['timestamp','sessionId','team','questionId','concept','attempt','selectedAnswer','isCorrect','masteryStatus'];
    if (sh.getLastRow() === 0) sh.appendRow(headers);
    const rows = (data.events || []).map(x => [
      x.timestamp || new Date().toISOString(), data.sessionId || '', x.team || '',
      x.questionId || '', x.concept || '', x.attempt || '', x.choice || x.selectedAnswer || '',
      Boolean(x.correct), x.masteryStatus || ''
    ]);
    if (rows.length) sh.getRange(sh.getLastRow()+1,1,rows.length,headers.length).setValues(rows);
    return ContentService.createTextOutput(JSON.stringify({ok:true,inserted:rows.length})).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ok:false,error:String(err)})).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  const callback = String(p.callback || '');
  const safeCallback = /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback) ? callback : '';
  let result = {ok:false,error:'طلب غير صالح'};
  if (p.action === 'teacherDashboard') {
    const storedPin = PropertiesService.getScriptProperties().getProperty('teacher_pin');
    if (!storedPin || String(p.pin || '') !== String(storedPin)) {
      result = {ok:false,error:'رمز الدخول غير صحيح أو لم يتم ضبط teacher_pin في Script Properties.'};
    } else {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sh = ss.getSheetByName(SHEET_NAME);
      const values = sh && sh.getLastRow() > 1 ? sh.getDataRange().getValues() : [];
      const rows = values.length > 1 ? values.slice(1) : [];
      let independent = 0, supported = 0, review = 0;
      const concepts = {};
      rows.forEach(r => {
        const concept = String(r[4] || 'مفهوم غير محدد');
        const status = String(r[8] || '');
        if (status === 'إتقان مستقل') independent++;
        if (status === 'إتقان مدعوم') supported++;
        if (status === 'يحتاج إلى مراجعة') {
          review++;
          concepts[concept] = (concepts[concept] || 0) + 1;
        }
      });
      result = {
        ok:true,
        metrics:{independent:independent,supported:supported,review:review,attempts:rows.length},
        reviewConcepts:Object.keys(concepts).map(k=>({concept:k,count:concepts[k]}))
      };
    }
  }
  const body = JSON.stringify(result);
  if (safeCallback) {
    return ContentService.createTextOutput(safeCallback + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
