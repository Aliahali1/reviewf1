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
function doGet(){ return ContentService.createTextOutput('Tug of Knowledge endpoint ready.'); }