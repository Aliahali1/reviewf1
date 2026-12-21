/* اختبار آلي لكل الأسئلة والمسارات: node tests/run-selftest.js */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { window: {}, console, sessionStorage: { getItem() {} }, document: { getElementById() { return { addEventListener() {} }; } } };
ctx.globalThis = ctx; vm.createContext(ctx);
const root = path.join(__dirname, '..');
vm.runInContext(fs.readFileSync(path.join(root, 'js/bank.js'), 'utf8').replace(/window\./g, 'globalThis.'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/hints.js'), 'utf8').replace(/window\./g, 'globalThis.'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/logic.js'), 'utf8'), ctx);
const L = ctx.TOK || ctx.window.TOK, bank = L.mergeBank(ctx.TOK_BANK, {}, ctx.TOK_META);
// استخراج runSelfTest من teacher.js وتشغيله دون واجهة
const src = fs.readFileSync(path.join(root, 'js/teacher.js'), 'utf8');
const fn = src.slice(src.indexOf('function runSelfTest'), src.indexOf('window.TOK_RUN_SELFTEST'));
const runSelfTest = vm.runInContext('(function(L){' + fn + ';return runSelfTest;})', ctx)(L);
const r = runSelfTest(bank);
const issues = L.validateBank(bank);
console.log('أسئلة:', bank.length, '| اختيار من متعدد:', bank.filter(q => q.questionType === 'mcq').length, '| صواب/خطأ:', bank.filter(q => q.questionType === 'tf').length);
console.log('فحوص:', r.total, '| فشل:', r.fail);
r.rows.filter(x => !x.ok).forEach(x => console.log('  ✗', x.id, x.check, x.msg || ''));
console.log('ملاحظات للمراجعة في البنك:', issues.length); issues.forEach(i => console.log('  •', i.id, i.msg));
// مباراة كاملة: الأزرق يصيب دائماً، الأحمر يخطئ مرتين دائماً
const s = L.newGame(bank, { winTarget: 3 }, 'SIM');
let guard = 0;
while (!s.finished && guard++ < 200) {
  const q = bank[L.currentIndex(s)], t = L.currentTeam(s);
  if (s.phase === 'main' && t === 'red') { const w = (q.correctAnswer + 1) % q.options.length; L.answer(s, q, w); L.answer(s, q, w); }
  else { const res = L.answer(s, q, q.correctAnswer); if (s.phase === 'main') L.applyPull(s, res.team, res.pull); }
  L.advance(s, bank);
}
const sum = L.summarize(s, bank);
console.log('محاكاة مباراة: أشواط الأزرق', s.teams.blue.bouts, '| أشواط الأحمر', s.teams.red.bouts, '| مكافآت إتقان الأحمر', s.teams.red.masteryBonus, '| الفائز', L.winner(s).team);
console.log('ملخص:', JSON.stringify(sum.all));
const red = s.teams.red;
const ok = r.fail === 0 && s.teams.blue.bouts === 3 && red.knowledge === 0 && red.learning === 0 && red.masteryBonus === 10 && sum.all.reviewMastered === 10 && s.rope >= 0;
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
