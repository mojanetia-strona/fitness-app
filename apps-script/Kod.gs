/**
 * ŻELAZNY DZIENNIK · arkusz Google
 * 1. Wklej cały ten kod w Rozszerzenia > Apps Script (zastąp zawartość Kod.gs), zapisz.
 * 2. Wybierz funkcję "setup" i kliknij Uruchom (zaakceptuj uprawnienia).
 * 3. Wdróż > Nowe wdrożenie > typ: Aplikacja internetowa
 *    Wykonaj jako: Ja · Kto ma dostęp: Każdy > Wdróż. Skopiuj adres URL.
 * 4. W apce: Ustawienia > wklej adres i token (token pokaże się po setup,
 *    albo menu Fitness > Pokaż token).
 */

const TZ = 'Europe/Warsaw';
const SH = { DASH:'Dashboard', TRAIN:'Treningi', SETS:'Serie', WEIGHT:'Waga', MEAS:'Pomiary', REC:'Rekordy', WEEK:'Tygodnie', PLAN:'Plan', CAT:'Catering', FOOD:'Jedzenie', DIET:'Dieta', DAILY:'Codziennie', REP:'Raporty', LAB:'Badania', LABN:'Badania AI', CARDIO:'Cardio', PROD:'Produkty' };
const REPORT_TO = 'glowadzkilukasz@gmail.com';
const APP_URL = 'https://mojanetia-strona.github.io/fitness-app/';
const MUSCLE = { smithinc:'Klatka', chestpress:'Klatka', pecdeck:'Klatka', dbfly:'Klatka', dbohp:'Barki', machohp:'Barki', cablelat:'Barki', reardelt:'Barki', ropepush:'Triceps', dbskull:'Triceps', cgbench:'Triceps', machdip:'Triceps', dbcurl:'Biceps', preacher:'Biceps', ezcurl:'Biceps', concurl:'Biceps', tbarchest:'Plecy', dbrow:'Plecy', seatrow:'Plecy', ulat:'Plecy', pullover:'Plecy', pullup:'Plecy', rdl:'Plecy', rackpull:'Plecy', legext:'Nogi', seatcurl:'Nogi', seatcalf:'Nogi', hack:'Nogi', smithsq:'Nogi', lunge:'Nogi', bench:'Klatka', incdb:'Klatka', flatdb:'Klatka', cablefly:'Klatka', ohp:'Barki', latraise:'Barki', facepull:'Barki', cgskull:'Triceps', ohext:'Triceps', pushdown:'Triceps', dips:'Triceps', deadlift:'Plecy', wpullup:'Plecy', bbrow:'Plecy', latpull:'Plecy', csrow:'Plecy', bbcurl:'Biceps', hammer:'Biceps', inclcurl:'Biceps', cablecurl:'Biceps', squat:'Nogi', legpress:'Nogi', legcurl:'Nogi', calf:'Nogi' };
const C = {
  ink:'#1D1D1D', muted:'#5B6770', line:'#E3E7EA', band:'#F5F5F5', head:'#00283D', headTxt:'#FFFFFF',
  accent:'#0079C2', accentSoft:'#E5F2FA', good:'#0079C2', goodSoft:'#E5F2FA', warnSoft:'#FFF3DF', bad:'#D0105B', pink:'#EE1264',
  grey:'#7FA62A'
};
const DAYCOLOR = { 'Push A':'#EE1264', 'Pull A':'#0079C2', 'Push B':'#00B8C7', 'Pull B':'#764A9E', 'Nogi':'#7FA62A' };
const MEAS_COLS = ['arm','forearm','chest','waist','thigh','calf','bf'];

const PLAN_ROWS = [
  ['Push A','Wyciskanie sztangi leżąc','4','5-6','3:00'],
  ['Push A','Wyciskanie sztangi nad głową (OHP)','3','6-8','2:30'],
  ['Push A','Wyciskanie hantli na skosie dodatnim','3','8-10','2:00'],
  ['Push A','Unoszenie hantli bokiem','3','12-15','1:00'],
  ['Push A','Wyciskanie francuskie wąskim chwytem','4','8-10','1:30'],
  ['Push A','Prostowanie ramion nad głową','3','10-12','1:15'],
  ['Pull A','Martwy ciąg','3','4-5','3:30'],
  ['Pull A','Podciąganie z obciążeniem','4','6-8','2:30'],
  ['Pull A','Wiosłowanie sztangą','3','8-10','2:00'],
  ['Pull A','Uginanie ramion ze sztangą','4','8-10','1:30'],
  ['Pull A','Uginanie młotkowe','3','10-12','1:15'],
  ['Push B','Wyciskanie hantli na skosie dodatnim','4','8-10','2:00'],
  ['Push B','Wyciskanie hantli płasko','3','10-12','2:00'],
  ['Push B','Rozpiętki na wyciągu','3','12-15','1:15'],
  ['Push B','Unoszenie hantli bokiem','4','12-15','1:00'],
  ['Push B','Prostowanie ramion na wyciągu','4','12-15','1:00'],
  ['Push B','Dipy na poręczach','3','10-12','1:30'],
  ['Pull B','Ściąganie drążka wyciągu','4','10-12','1:30'],
  ['Pull B','Wiosłowanie na maszynie z podparciem','3','10-12','1:30'],
  ['Pull B','Face pull','3','15','1:00'],
  ['Pull B','Uginanie hantlami na skosie','3','10-12','1:15'],
  ['Pull B','Uginanie na wyciągu','4','12-15','1:00'],
  ['Nogi','Przysiad ze sztangą','4','5-6','3:00'],
  ['Nogi','Wyciskanie nóg na suwnicy','3','10-12','2:00'],
  ['Nogi','Uginanie nóg leżąc','2','10-12','1:15'],
  ['Nogi','Wspięcia na palce stojąc','3','12-15','1:00']
];


/* Formuły piszemy po angielsku (przecinki); przy polskich ustawieniach arkusza
   zamieniamy separatory: argumenty ";" , kolumny w {} "\\" , ułamki ",". */
let FX_COMMA_ = null;
function fx_(f) {
  if (FX_COMMA_ === null) {
    const loc = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetLocale() || 'en_US';
    FX_COMMA_ = !/^(en|ja|zh|ko|he|th)/.test(loc);
  }
  if (!FX_COMMA_) return f;
  let out = '', q = false; const st = [];
  for (let i = 0; i < f.length; i++) {
    const ch = f[i];
    if (ch === '"') { q = !q; out += ch; continue; }
    if (q) { out += ch; continue; }
    if (ch === '{' || ch === '(') st.push(ch);
    if (ch === '}' || ch === ')') st.pop();
    if (ch === ',') { out += st[st.length - 1] === '{' ? '\\' : ';'; continue; }
    if (ch === '.' && /\d/.test(f[i - 1] || '') && /\d/.test(f[i + 1] || '')) { out += ','; continue; }
    out += ch;
  }
  return out;
}

/* ================= MENU ================= */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Fitness')
    .addItem('Zbuduj / odśwież arkusz', 'setup')
    .addItem('Pokaż token', 'showToken')
    .addItem('Ustaw klucz API Claude (AI w diecie)', 'setClaudeKey')
    .addItem('Połącz folder z badaniami', 'connectLabFolder')
    .addItem('Włącz niedzielny raport mailem', 'installReportTrigger')
    .addItem('Wyślij raport teraz (test)', 'sendWeeklyReport')
    .addToUi();
}

function getToken_() {
  const p = PropertiesService.getScriptProperties();
  let t = p.getProperty('TOKEN');
  if (!t) { t = Utilities.getUuid().replace(/-/g, '').slice(0, 20); p.setProperty('TOKEN', t); }
  return t;
}

function showToken() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('Token do apki', 'Token: ' + getToken_() +
    '\n\nAdres URL weź z: Wdróż > Zarządzaj wdrożeniami (adres kończy się na /exec).', ui.ButtonSet.OK);
}

/* ================= SETUP ================= */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TZ);
  if (/bez tytułu|Untitled/i.test(ss.getName())) ss.rename('Żelazny Dziennik');
  getToken_();

  const dash = sheet_(ss, SH.DASH);
  dataSheet_(ss, SH.TRAIN, ['ID','Data','Dzień','Start','Koniec','Czas (min)','Serie','Objętość (kg)'],
    [120,100,90,70,70,90,70,110], {B:'d mmm yyyy', D:'HH:mm', E:'HH:mm', H:'#,##0'});
  dataSheet_(ss, SH.SETS, ['ID treningu','Data','Dzień','Ćwiczenie','Seria','Kg','Powt.','e1RM','Objętość','ID ćwiczenia','Partia'],
    [120,100,80,280,60,70,60,80,90,100,80], {B:'d mmm yyyy', F:'0.0#', H:'0.0', I:'#,##0'});
  dataSheet_(ss, SH.WEIGHT, ['Data','Waga (kg)','Średnia 7 dni','Zmiana tydz. (kg)'],
    [110,100,120,140], {A:'d mmm yyyy', B:'0.0', C:'0.00', D:'+0.00;-0.00;0.00'});
  dataSheet_(ss, SH.MEAS, ['Data','Ramię','Przedramię','Klatka','Talia','Udo','Łydka','Tłuszcz %'],
    [110,80,95,80,80,80,80,90], {A:'d mmm yyyy', B:'0.0', C:'0.0', D:'0.0', E:'0.0', F:'0.0', G:'0.0', H:'0.0'});
  dataSheet_(ss, SH.CAT, ['Data','Posiłek','Nazwa','kcal','Białko','Węgle','Tłuszcz','Zjedzone','Dieta'],
    [100,110,380,70,70,70,70,85,170], {A:'d mmm yyyy', D:'0', E:'0.0', F:'0.0', G:'0.0'});
  ss.getSheetByName(SH.CAT).getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  dataSheet_(ss, SH.FOOD, ['ID','Data','Godzina','Źródło','Nazwa','Ilość','kcal','Białko','Węgle','Tłuszcz','Kod EAN'],
    [110,100,70,90,280,70,70,70,70,70,120], {B:'d mmm yyyy', C:'HH:mm', G:'0', H:'0.0', I:'0.0', J:'0.0', K:'@'});
  buildDiet_(ss);
  cardioSheet_(ss); prodSheet_(ss);
  dataSheet_(ss, SH.DAILY, ['Data','Kroki','Sen (h)'], [110,90,90], {A:'d mmm yyyy', B:'#,##0', C:'0.0'});
  dataSheet_(ss, SH.REP, ['Tydzień od','Data wpisu','Komentarz trenera','Zalecenia','Wysłano'], [100,130,520,420,130], {A:'d mmm yyyy', B:'d mmm yyyy HH:mm', E:'d mmm yyyy HH:mm'});
  ss.getSheetByName(SH.REP).getRange('C2:D').setWrap(true).setVerticalAlignment('top');
  buildPlan_(ss);
  buildWeeks_(ss);
  buildRecords_(ss);
  rewriteWeightFormulas_(ss.getSheetByName(SH.WEIGHT));
  buildDashboard_(ss, dash);

  // kolejność i sprzątanie
  [SH.DASH, SH.DIET, SH.TRAIN, SH.SETS, SH.CARDIO, SH.WEIGHT, SH.MEAS, SH.DAILY, SH.CAT, SH.FOOD, SH.PROD, SH.REP, SH.REC, SH.WEEK, SH.PLAN].forEach((n, i) => {
    ss.setActiveSheet(ss.getSheetByName(n)); ss.moveActiveSheet(i + 1);
  });
  ['Arkusz1','Sheet1'].forEach(n => { const s = ss.getSheetByName(n); if (s && s.getLastRow() === 0) ss.deleteSheet(s); });
  ss.getSheetByName(SH.WEEK).setTabColor(C.grey);
  ss.setActiveSheet(dash);
  try { showToken(); } catch (e) {}
}

function sheet_(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }

function dataSheet_(ss, name, headers, widths, formats) {
  const sh = sheet_(ss, name);
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setBackground(C.head).setFontColor(C.headTxt).setFontWeight('bold').setFontFamily('Roboto Condensed')
    .setFontSize(10).setVerticalAlignment('middle');
  sh.setRowHeight(1, 32);
  sh.setFrozenRows(1);
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  const maxR = sh.getMaxRows();
  sh.getRange(2, 1, maxR - 1, headers.length).setFontFamily('Roboto').setFontSize(10).setFontColor(C.ink);
  Object.keys(formats).forEach(col => sh.getRange(col + '2:' + col).setNumberFormat(formats[col]));
  // pasy co drugi wiersz
  sh.getBandings().forEach(b => b.remove());
  sh.getRange(1, 1, maxR, headers.length).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
    .setHeaderRowColor(C.head).setFirstRowColor('#FFFFFF').setSecondRowColor(C.band);
  // usuń zbędne kolumny
  const extra = sh.getMaxColumns() - headers.length;
  if (extra > 0) sh.deleteColumns(headers.length + 1, extra);
  sh.setTabColor(C.accent);
  return sh;
}

function buildPlan_(ss) {
  const sh = sheet_(ss, SH.PLAN);
  sh.clear(); sh.getBandings().forEach(b => b.remove());
  sh.getRange(1, 1, 1, 5).setValues([['Dzień','Ćwiczenie','Serie','Powtórzenia','Przerwa']])
    .setBackground(C.head).setFontColor(C.headTxt).setFontWeight('bold');
  sh.getRange(2, 1, PLAN_ROWS.length, 5).setValues(PLAN_ROWS).setFontFamily('Roboto');
  sh.getRange(2, 3, PLAN_ROWS.length, 3).setNumberFormat('@').setHorizontalAlignment('center');
  PLAN_ROWS.forEach((r, i) => sh.getRange(i + 2, 1).setBackground(DAYCOLOR[r[0]]).setFontColor('#FFFFFF').setFontWeight('bold'));
  [90, 300, 70, 110, 80].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(1);
  sh.getRange(PLAN_ROWS.length + 3, 1).setValue('Plan edytujemy w apce (z Claude). Ta zakładka to podgląd.').setFontColor(C.muted).setFontStyle('italic');
  sh.setTabColor(C.grey);
}

function buildWeeks_(ss) {
  const sh = sheet_(ss, SH.WEEK);
  sh.clear();
  sh.getRange('A1').setFormula(fx_(
    '=IFERROR(QUERY({ARRAYFORMULA(IF(Treningi!B2:B="",,INT(Treningi!B2:B)-WEEKDAY(Treningi!B2:B,2)+1)),Treningi!G2:G,Treningi!H2:H},' +
    '"select Col1, count(Col1), sum(Col2), sum(Col3) where Col1 is not null group by Col1 order by Col1 ' +
    'label Col1 \'Tydzień od\', count(Col1) \'Treningi\', sum(Col2) \'Serie\', sum(Col3) \'Objętość (kg)\'",0),' +
    '{"Tydzień od","Treningi","Serie","Objętość (kg)"})'));
  sh.getRange('A2:A').setNumberFormat('d mmm');
  sh.getRange('D2:D').setNumberFormat('#,##0');
  sh.getRange('A1:D1').setBackground(C.head).setFontColor(C.headTxt).setFontWeight('bold');
  sh.setColumnWidths(1, 4, 110);
}

function buildDiet_(ss) {
  const sh = sheet_(ss, SH.DIET);
  sh.clear(); sh.getBandings().forEach(b => b.remove());
  sh.getRange(1, 1, 1, 6).setValues([['Data','Zjedzone kcal','Białko (g)','Catering (plan kcal)','Dodatkowe kcal','Cel kcal']])
    .setBackground(C.head).setFontColor(C.headTxt).setFontWeight('bold');
  sh.getRange('A2').setFormula(fx_('=IFERROR(SORT(UNIQUE(FILTER({Catering!A2:A;Jedzenie!B2:B},{Catering!A2:A;Jedzenie!B2:B}<>""))),)'));
  sh.getRange('B2').setFormula(fx_('=MAP(A2:A,LAMBDA(d,IF(d="",,SUMIFS(Catering!D2:D,Catering!A2:A,d,Catering!H2:H,TRUE)+SUMIFS(Jedzenie!G2:G,Jedzenie!B2:B,d))))'));
  sh.getRange('C2').setFormula(fx_('=MAP(A2:A,LAMBDA(d,IF(d="",,SUMIFS(Catering!E2:E,Catering!A2:A,d,Catering!H2:H,TRUE)+SUMIFS(Jedzenie!H2:H,Jedzenie!B2:B,d))))'));
  sh.getRange('D2').setFormula(fx_('=MAP(A2:A,LAMBDA(d,IF(d="",,SUMIFS(Catering!D2:D,Catering!A2:A,d))))'));
  sh.getRange('E2').setFormula(fx_('=MAP(A2:A,LAMBDA(d,IF(d="",,SUMIFS(Jedzenie!G2:G,Jedzenie!B2:B,d))))'));
  sh.getRange('F2').setFormula(fx_('=MAP(A2:A,LAMBDA(d,IF(d="",,IF(d<DATE(2026,11,26),3300,3500))))'));
  sh.getRange('A2:A').setNumberFormat('ddd d mmm');
  sh.getRange('B2:F').setNumberFormat('0');
  sh.setColumnWidths(1, 6, 140);
  sh.setFrozenRows(1);
  sh.setTabColor(C.pink);
}

function buildRecords_(ss) {
  const sh = sheet_(ss, SH.REC);
  sh.clear();
  sh.getRange('A1').setFormula(fx_(
    '=IFERROR(QUERY(Serie!A2:J,"select D, max(H), max(F), count(D), max(B) where D is not null group by D order by max(H) desc ' +
    'label D \'Ćwiczenie\', max(H) \'Najlepszy e1RM\', max(F) \'Max ciężar\', count(D) \'Serie łącznie\', max(B) \'Ostatnio\'",0),' +
    '{"Ćwiczenie","Najlepszy e1RM","Max ciężar","Serie łącznie","Ostatnio"})'));
  sh.getRange('A1:E1').setBackground(C.head).setFontColor(C.headTxt).setFontWeight('bold');
  sh.getRange('B2:C').setNumberFormat('0.00" kg"');
  sh.getRange('E2:E').setNumberFormat('d mmm yyyy');
  sh.setColumnWidth(1, 290); sh.setColumnWidths(2, 4, 120);
  sh.setFrozenRows(1);
  sh.setTabColor(C.good);
}

/* ================= DASHBOARD ================= */
function buildDashboard_(ss, sh) {
  sh.getCharts().forEach(c => sh.removeChart(c));
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  sh.clear(); sh.getBandings().forEach(b => b.remove());
  sh.setHiddenGridlines(true);
  if (sh.getMaxColumns() < 12) sh.insertColumnsAfter(sh.getMaxColumns(), 12 - sh.getMaxColumns());
  sh.setColumnWidth(1, 24);
  sh.setColumnWidths(2, 10, 92);
  sh.getRange('A1:L80').setFontFamily('Roboto').setFontColor(C.ink).setBackground('#FFFFFF');

  // nagłówek
  sh.getRange('B2:K2').merge().setValue('ŻELAZNY DZIENNIK').setFontFamily('Roboto Condensed').setFontSize(26).setFontWeight('bold').setFontColor(C.head);
  sh.getRange('B3:K3').merge().setFormula(fx_('="Masa: "&IFERROR(TEXT(B6,"0.0"),"–")&" → cel "&TEXT(K5,"0.0")&" kg  ·  aktualizacja "&TEXT(NOW(),"d mmm yyyy, HH:mm")'))
    .setFontColor(C.muted).setFontSize(10);
  sh.setRowHeight(2, 42);

  // parametry (edytowalne)
  sh.getRange('J5').setValue('Cel wagi').setFontColor(C.muted).setFontSize(9).setHorizontalAlignment('right');
  sh.getRange('K5').setValue(90.5).setNumberFormat('0.0" kg"').setBackground(C.accentSoft).setFontWeight('bold');
  sh.getRange('J6').setValue('Waga start').setFontColor(C.muted).setFontSize(9).setHorizontalAlignment('right');
  sh.getRange('K6').setValue(85).setNumberFormat('0.0" kg"').setBackground(C.accentSoft).setFontWeight('bold');

  const WEEK0 = 'TODAY()-WEEKDAY(TODAY(),2)+1';
  const tiles = [
    // [kolumna start, wiersz, etykieta, formuła, format, podpis]
    ['B', 5, 'ŚREDNIA 7 DNI', '=IF(COUNTA(Waga!A2:A)=0,"–",INDEX(Waga!C2:C,COUNTA(Waga!A2:A)))', '0.00" kg"',
      '=IF(COUNTA(Waga!A2:A)=0,"brak wpisów","ostatni wpis: "&TEXT(INDEX(Waga!B2:B,COUNTA(Waga!A2:A)),"0.00")&" kg")'],
    ['D', 5, 'TEMPO / TYDZIEŃ', '=IF(COUNTA(Waga!A2:A)<2,"–",INDEX(Waga!D2:D,COUNTA(Waga!A2:A)))', '+0.00" kg";-0.00" kg"',
      '=IF(NOT(ISNUMBER(D6)),"cel 0,2-0,35 kg",IF(D6<0.2,"za wolno: dodaj 100-150 kcal",IF(D6<=0.35,"w celu 0,2-0,35 kg",IF(D6<=0.5,"szybko, obserwuj","za szybko: odejmij 100-150 kcal"))))'],
    ['F', 5, 'DO CELU', '=IF(ISNUMBER(B6),K5-B6,"–")', '0.0" kg"',
      '=IF(ISNUMBER(B6),"zrobione "&TEXT((B6-K6)/(K5-K6),"0%")&" masy","")'],
    ['B', 9, 'TRENINGI W TYM TYG.', '=COUNTIFS(Treningi!B2:B,">="&' + WEEK0 + ')', '0" / 5"',
      '="serie: "&SUMIFS(Treningi!G2:G,Treningi!B2:B,">="&' + WEEK0 + ')'],
    ['D', 9, 'OSTATNI TRENING', '=IFERROR(INDEX(SORT(Treningi!B2:C,1,FALSE),1,2),"–")', '@',
      '=IF(COUNT(Treningi!B2:B)=0,"brak treningów",TEXT(MAX(Treningi!B2:B),"dddd, d mmm"))'],
    ['F', 9, 'OBJĘTOŚĆ TYG.', '=SUMIFS(Treningi!H2:H,Treningi!B2:B,">="&' + WEEK0 + ')/1000', '0.0" t"',
      '=IFERROR("poprz. tydz.: "&TEXT(SUMIFS(Treningi!H2:H,Treningi!B2:B,">="&(' + WEEK0 + '-7),Treningi!B2:B,"<"&' + WEEK0 + ')/1000,"0.0")&" t","")']
  ];
  tiles.forEach(t => tile_(sh, t[0], t[1], t[2], t[3], t[4], t[5]));

  // pomiary
  sh.getRange('H8:K8').merge().setValue('OSTATNIE POMIARY (cm)').setFontSize(9).setFontColor(C.muted).setFontWeight('bold');
  const ml = [['Ramię','B'],['Klatka','D'],['Talia','E'],['Udo','F']];
  ml.forEach((m, i) => {
    sh.getRange(9 + i, 8, 1, 2).merge().setValue(m[0]).setFontColor(C.muted);
    sh.getRange(9 + i, 10).setFormula(fx_('=IF(COUNTA(Pomiary!A2:A)=0,"–",INDEX(Pomiary!' + m[1] + '2:' + m[1] + ',COUNTA(Pomiary!A2:A)))')).setNumberFormat('0.0').setFontWeight('bold').setFontSize(12);
    sh.getRange(9 + i, 11).setFormula(fx_('=IF(COUNTA(Pomiary!A2:A)<2,"",INDEX(Pomiary!' + m[1] + '2:' + m[1] + ',COUNTA(Pomiary!A2:A))-INDEX(Pomiary!' + m[1] + '2:' + m[1] + ',1))'))
      .setNumberFormat('+0.0;-0.0;0.0').setFontColor(C.good);
  });
  sh.getRange('H13:K13').merge().setFormula(fx_('=IF(COUNTA(Pomiary!A2:A)=0,"brak pomiarów","od "&TEXT(INDEX(Pomiary!A2:A,1),"d mmm")&" do "&TEXT(INDEX(Pomiary!A2:A,COUNTA(Pomiary!A2:A)),"d mmm"))')).setFontSize(9).setFontColor(C.muted);

  // wykresy
  const w = ss.getSheetByName(SH.WEIGHT), wk = ss.getSheetByName(SH.WEEK);
  sh.getRange('B15:K15').merge().setValue('WAGA I ŚREDNIA 7 DNI').setFontSize(9).setFontColor(C.muted).setFontWeight('bold');
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.LINE)
    .addRange(w.getRange('A1:C400')).setPosition(16, 2, 0, 0)
    .setOption('width', 860).setOption('height', 300).setOption('legend', { position: 'bottom' })
    .setOption('colors', ['#B7C2CA', C.accent]).setOption('lineWidth', 2)
    .setOption('series', { 0: { lineWidth: 0, pointSize: 5 }, 1: { lineWidth: 3, pointSize: 0 } })
    .setOption('vAxis', { format: '0.0', gridlines: { color: '#E6EAEF' } })
    .setOption('hAxis', { format: 'd MMM', gridlines: { color: 'transparent' } })
    .setOption('chartArea', { left: 50, top: 14, width: '88%', height: '72%' })
    .setOption('useFirstColumnAsDomain', true).build());

  sh.getRange('B32:K32').merge().setValue('OBJĘTOŚĆ TYGODNIOWA (kg)').setFontSize(9).setFontColor(C.muted).setFontWeight('bold');
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.COLUMN)
    .addRange(wk.getRange('A1:A60')).addRange(wk.getRange('D1:D60')).setPosition(33, 2, 0, 0)
    .setOption('width', 860).setOption('height', 260).setOption('legend', { position: 'none' })
    .setOption('colors', [C.accent]).setOption('vAxis', { format: '#,##0', gridlines: { color: '#E6EAEF' } })
    .setOption('hAxis', { format: 'd MMM' })
    .setOption('chartArea', { left: 60, top: 14, width: '86%', height: '74%' }).build());

  // top rekordy
  sh.getRange('B47:K47').merge().setValue('NAJLEPSZE WYNIKI').setFontSize(9).setFontColor(C.muted).setFontWeight('bold');
  sh.getRange('B48:F48').merge().setValue('Ćwiczenie');
  sh.getRange('G48').setValue('e1RM');
  sh.getRange('H48').setValue('Max kg');
  sh.getRange('I48:J48').merge().setValue('Ostatnio');
  sh.getRange('B48:J48').setFontSize(9).setFontColor(C.muted).setFontWeight('bold')
    .setBorder(null, null, true, null, null, null, C.line, SpreadsheetApp.BorderStyle.SOLID);
  for (let i = 0; i < 10; i++) {
    const r = 49 + i, src = i + 2;
    sh.getRange(r, 2, 1, 5).merge().setFormula(fx_('=IFERROR(INDEX(Rekordy!A:A,' + src + ')&"","")'));
    sh.getRange(r, 7).setFormula(fx_('=IFERROR(INDEX(Rekordy!B:B,' + src + ')/1,"")')).setNumberFormat('0.0').setFontWeight('bold');
    sh.getRange(r, 8).setFormula(fx_('=IFERROR(INDEX(Rekordy!C:C,' + src + ')/1,"")')).setNumberFormat('0.0');
    sh.getRange(r, 9, 1, 2).merge().setFormula(fx_('=IFERROR(INDEX(Rekordy!E:E,' + src + ')/1,"")')).setNumberFormat('d mmm').setFontColor(C.muted);
  }

  sh.setFrozenRows(3);
  sh.setTabColor(C.ink);
}

function tile_(sh, col, row, label, formula, fmt, sub) {
  const c = sh.getRange(col + row).getColumn();
  const box = sh.getRange(row, c, 3, 2);
  box.setBackground(C.band).setBorder(true, true, true, true, false, false, C.line, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(row, c, 1, 2).merge().setValue(label).setFontSize(8).setFontColor(C.muted).setFontWeight('bold');
  sh.getRange(row + 1, c, 1, 2).merge().setFormula(fx_(formula)).setNumberFormat(fmt)
    .setFontFamily('Roboto Condensed').setFontSize(22).setFontWeight('bold').setHorizontalAlignment('left');
  sh.getRange(row + 2, c, 1, 2).merge().setFormula(fx_(sub)).setFontSize(9).setFontColor(C.muted);
  sh.setRowHeight(row + 1, 38);
}

/* ================= API (apka → arkusz) ================= */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.code && p.state) return spotifyCallback_(p); // powrót z logowania do Spotify (state = token)
  if (p.token !== getToken_()) return json_({ ok: false, error: 'Zły token' });
  if (p.action === 'spotify') return spotifyAuthPage_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (p.action === 'pull') return json_(Object.assign({ ok: true }, pullAll_(ss), dietRange_(ss, '', '')));
  if (p.action === 'daily') return json_(dailyFromShortcut_(ss, p));
  if (p.action === 'phone') return json_(phoneEvent_(ss, p.e));
  if (p.action === 'gym') return json_(gymEvent_(ss, p.e, p.g));
  if (p.action === 'away') return json_(awayEvent_(ss, p.e));
  if (p.action === 'przebudzenie') return json_(wakeCurtain_(ss));
  if (p.action === 'budzmuzyka') return json_(wakeMusic_(ss)); // 07.12: koniec budzenia światłem, a ja nie wstałem
  if (p.action === 'wstalem') return json_({ ok: true, pobudka: scaleWake_(ss, p.src || 'lazienka') }); // 27.11: ruch w łazience w trakcie budzenia
  if (p.action === 'esp') { PropertiesService.getScriptProperties().setProperty('ESP_LAST', String(Date.now())); return json_(espSync_(ss, p)); } // strażnik: ostatnie zgłoszenie płytki
  if (p.action === 'panel') return json_(panelGet_(ss, p)); // panel domu dom.ldesk.pl (Panel.gs)
  if (p.action === 'dom') return json_(domBridge_(ss, p)); // 09.12: most dla serwera domu (Panel.gs)
  if (p.action === 'ean') return json_(eanLookup_(ss, p.code)); // test z przeglądarki
  if (p.action === 'diet') return json_(Object.assign({ ok: true }, dietRange_(ss, p.from || '', p.to || ''), { gym: gymRecent_(ss) }));
  return json_({ ok: true, name: ss.getName() });
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Złe dane' }); }
  if (body.token !== getToken_()) return json_({ ok: false, error: 'Zły token' });
  if (body.action === 'labsScan') {
    try { return json_(processLabFolder()); } catch (err) { return json_({ ok: false, error: err.message }); }
  }
  if (body.action === 'ean') {
    try { return json_(eanLookup_(SpreadsheetApp.getActiveSpreadsheet(), body.code)); } catch (err) { return json_({ ok: false, error: err.message }); }
  }
  if (body.action === 'estimate') {
    try { return json_(estimate_(body.text)); } catch (err) { return json_({ ok: false, error: err.message }); }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const done = [], errors = [];
    (body.items || []).forEach(it => {
      try { handle_(ss, it); done.push(it.qid); }
      catch (err) { errors.push(it.qid + ': ' + err.message); }
    });
    SpreadsheetApp.flush();
    return json_({ ok: true, done: done, errors: errors });
  } catch (err) {
    return json_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

/* ================= AI: posiłek opisany słownie ================= */
// Klucz API trzymany we właściwościach skryptu (ANTHROPIC_API_KEY), nigdy w apce.
// Model można zmienić właściwością CLAUDE_MODEL.
function setClaudeKey() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Klucz API Claude', 'Wklej klucz z console.anthropic.com (zaczyna się od sk-ant-):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const k = r.getResponseText().trim();
  if (!/^sk-ant-/.test(k)) { ui.alert('To nie wygląda na klucz API Claude (powinien zaczynać się od sk-ant-).'); return; }
  PropertiesService.getScriptProperties().setProperty('ANTHROPIC_API_KEY', k);
  const t = estimate_('banan 120 g');
  ui.alert(t.ok ? 'Zapisano klucz. Test działa: banan 120 g ≈ ' + t.items[0].kcal + ' kcal.\n\nTeraz: Wdróż > Zarządzaj wdrożeniami > ołówek > Wersja: Nowa wersja > Wdróż.'
    : 'Zapisano klucz, ale test nie przeszedł: ' + t.error);
}

// Test z edytora: wybierz testClaude i kliknij Uruchom, wynik w Dzienniku wykonania.
function testClaude() {
  const t = estimate_('burger wołowy 400 g plus mała porcja frytek');
  Logger.log(JSON.stringify(t));
  return t;
}

function estimate_(text) {
  text = String(text || '').trim().slice(0, 600);
  if (!text) return { ok: false, error: 'Pusty opis posiłku' };
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, error: 'Brak klucza API Claude. W arkuszu: menu Fitness > Ustaw klucz API Claude.' };
  const model = props.getProperty('CLAUDE_MODEL') || 'claude-sonnet-5-5';
  const tool = {
    name: 'zapisz_posilek',
    description: 'Zapisuje oszacowane wartości odżywcze posiłku, osobno dla każdego składnika.',
    input_schema: {
      type: 'object',
      properties: {
        items: { type: 'array', items: { type: 'object', properties: {
          name: { type: 'string', description: 'Krótka polska nazwa pozycji, np. "Burger wołowy"' },
          grams: { type: 'number', description: 'Gramatura całej porcji w gramach' },
          kcal: { type: 'number', description: 'Kalorie całej porcji' },
          protein: { type: 'number', description: 'Białko w gramach dla całej porcji' },
          carbs: { type: 'number', description: 'Węglowodany w gramach dla całej porcji' },
          fat: { type: 'number', description: 'Tłuszcz w gramach dla całej porcji' }
        }, required: ['name', 'grams', 'kcal', 'protein', 'carbs', 'fat'] } },
        note: { type: 'string', description: 'Jedno krótkie zdanie po polsku o przyjętych założeniach' }
      },
      required: ['items']
    }
  };
  const system = 'Jesteś dietetykiem. Szacujesz kalorie i makroskładniki posiłków opisanych słownie po polsku. ' +
    'Rozbij posiłek na sensowne pozycje (np. burger i frytki osobno; napój osobno). ' +
    'Gdy podano gramaturę, użyj jej dokładnie dla tej pozycji. Gdy jej brak, przyjmij typową polską porcję ' +
    '(np. frytki z fast foodu: mała ok. 80 g, średnia ok. 115 g, duża ok. 150 g). ' +
    'Dania z restauracji i fast foodu szacuj realistycznie, z tłuszczem ze smażenia i sosami. ' +
    'Wartości podawaj dla całej porcji, nie na 100 g. Zawsze odpowiadaj wyłącznie wywołaniem narzędzia zapisz_posilek.';
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: model, max_tokens: 1024, system: system, tools: [tool],
      tool_choice: { type: 'auto' }, messages: [{ role: 'user', content: text }] })
  });
  const code = res.getResponseCode();
  let j = {}; try { j = JSON.parse(res.getContentText()); } catch (err) {}
  if (code !== 200) return { ok: false, error: 'Claude API: ' + ((j.error && j.error.message) || ('błąd ' + code)) };
  let tu = (j.content || []).filter(c => c.type === 'tool_use')[0];
  if (!tu) { // zapas: model odpisał tekstem z JSON-em
    const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    const m = txt.match(/\{[\s\S]*\}/);
    try { if (m) tu = { input: JSON.parse(m[0]) }; } catch (err) {}
  }
  if (!tu || !tu.input || !tu.input.items || !tu.input.items.length) return { ok: false, error: 'Claude nie zwrócił wyniku. Opisz posiłek dokładniej.' };
  const r1 = v => Math.round((Number(v) || 0) * 10) / 10;
  const items = tu.input.items.map(x => ({ name: String(x.name || '').slice(0, 80), g: Math.round(Number(x.grams) || 0),
    kcal: Math.round(Number(x.kcal) || 0), p: r1(x.protein), c: r1(x.carbs), f: r1(x.fat) })).filter(x => x.name);
  return { ok: true, items: items, note: String(tu.input.note || '').slice(0, 200) };
}

function handle_(ss, it) {
  const d = it.data || {};
  switch (it.type) {
    case 'workout':    saveWorkout_(ss, d); break;
    case 'delWorkout': deleteWhere_(ss.getSheetByName(SH.TRAIN), 1, d.id); deleteWhere_(ss.getSheetByName(SH.SETS), 1, d.id); break;
    case 'weight':     upsertByDate_(ss.getSheetByName(SH.WEIGHT), d.date, [d.kg]); rewriteWeightFormulas_(ss.getSheetByName(SH.WEIGHT)); break;
    case 'delWeight':  deleteDate_(ss.getSheetByName(SH.WEIGHT), d.date); rewriteWeightFormulas_(ss.getSheetByName(SH.WEIGHT)); break;
    case 'measure':    upsertByDate_(ss.getSheetByName(SH.MEAS), d.date, MEAS_COLS.map(k => d[k] == null ? '' : d[k])); break;
    case 'delMeasure': deleteDate_(ss.getSheetByName(SH.MEAS), d.date); break;
    case 'catering':   saveCatering_(ss, d); break;
    case 'eat':        setEaten_(ss, d); break;
    case 'food':       saveFood_(ss, d); break;
    case 'daily':      upsertDaily_(ss, d.date, d, 'ręcznie'); break;
    case 'delFood':    deleteWhere_(ss.getSheetByName(SH.FOOD), 1, d.id); break;
    case 'cardio':     saveCardio_(ss, d); break;
    case 'delCardio':  deleteWhere_(cardioSheet_(ss), 1, d.id); break;
    default: throw new Error('Nieznany typ ' + it.type);
  }
}

function saveWorkout_(ss, w) {
  const tr = ss.getSheetByName(SH.TRAIN), st = ss.getSheetByName(SH.SETS);
  deleteWhere_(tr, 1, w.id); deleteWhere_(st, 1, w.id);
  const date = toDate_(w.date);
  const vol = w.sets.reduce((n, s) => n + s.kg * s.reps, 0);
  tr.appendRow([w.id, date, w.day, new Date(w.start), new Date(w.end), Math.round((w.end - w.start) / 60000), w.sets.length, vol]);
  gymColumns_(tr, w);
  if (st.getMaxColumns() < 11) { st.insertColumnAfter(10); }
  if (st.getRange(1, 11).getValue() === '') st.getRange(1, 11).setValue('Partia').setFontWeight('bold').setBackground(C.head).setFontColor(C.headTxt);
  const rows = w.sets.map(s => [w.id, date, w.day, s.ex, s.set, s.kg, s.reps, e1rm_(s.kg, s.reps), s.kg * s.reps, s.exId, s.m || MUSCLE[s.exId] || 'Inne']);
  if (rows.length) st.getRange(st.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  if (tr.getLastRow() > 2) tr.getRange(2, 1, tr.getLastRow() - 1, tr.getLastColumn()).sort([{ column: 2, ascending: true }, { column: 4, ascending: true }]);
  colorDays_(tr);
}

function saveCatering_(ss, d) {
  const sh = ss.getSheetByName(SH.CAT);
  // zachowaj odhaczenia "nie zjedzone" dla tego dnia
  const keep = {};
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().forEach(r => {
    if (key_(r[0]) === d.date && r[7] === false) keep[r[1]] = false;
  });
  deleteDate_(sh, d.date);
  const rows = (d.meals || []).map(m => [toDate_(d.date), m.meal, m.name, m.kcal, m.p, m.c, m.f, keep[m.meal] === false ? false : true, d.diet || '']);
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).sort({ column: 1, ascending: true });
}

function setEaten_(ss, d) {
  const sh = ss.getSheetByName(SH.CAT); const n = sh.getLastRow() - 1; if (n < 1) return;
  const vals = sh.getRange(2, 1, n, 2).getValues();
  vals.forEach((r, i) => { if (key_(r[0]) === d.date && r[1] === d.meal) sh.getRange(i + 2, 8).setValue(!!d.eaten); });
}

function saveFood_(ss, f) {
  const sh = ss.getSheetByName(SH.FOOD);
  deleteWhere_(sh, 1, f.id);
  sh.appendRow([f.id, toDate_(f.date), f.time ? new Date(f.time) : '', f.source || 'Ręcznie', f.name, f.amount || '', f.kcal || 0, f.p || 0, f.c || 0, f.f || 0, f.ean ? String(f.ean) : '']);
  if (f.ean && f.per100 && f.per100.kcal != null) prodSave_(ss, String(f.ean), { name: f.name, per100: f.per100, pkg: f.amount || '' }, 'potwierdzone w apce');
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).sort([{ column: 2, ascending: true }, { column: 3, ascending: true }]);
}

function dietRange_(ss, from, to) {
  const cat = ss.getSheetByName(SH.CAT), fd = ss.getSheetByName(SH.FOOD);
  const inR = k => (!from || k >= from) && (!to || k <= to);
  const catering = cat && cat.getLastRow() > 1 ? cat.getRange(2, 1, cat.getLastRow() - 1, 9).getValues().filter(r => r[0] && inR(key_(r[0])))
    .map(r => ({ date: key_(r[0]), meal: r[1], name: r[2], kcal: Number(r[3]) || 0, p: Number(r[4]) || 0, c: Number(r[5]) || 0, f: Number(r[6]) || 0, eaten: r[7] !== false, diet: r[8] })) : [];
  const foods = fd && fd.getLastRow() > 1 ? fd.getRange(2, 1, fd.getLastRow() - 1, 11).getValues().filter(r => r[0] && inR(key_(r[1])))
    .map(r => ({ id: String(r[0]), date: key_(r[1]), time: r[2] instanceof Date ? r[2].getTime() : null, source: r[3], name: r[4], amount: r[5], kcal: Number(r[6]) || 0, p: Number(r[7]) || 0, c: Number(r[8]) || 0, f: Number(r[9]) || 0, ean: String(r[10] || '') })) : [];
  const dl = ss.getSheetByName(SH.DAILY);
  const dc = dl ? Math.min(7, dl.getMaxColumns()) : 5;
  const daily = dl && dl.getLastRow() > 1 ? dl.getRange(2, 1, dl.getLastRow() - 1, dc).getValues().filter(r => r[0] && inR(key_(r[0])))
    .map(r => ({ date: key_(r[0]), steps: r[1] === '' ? null : Number(r[1]), sleep: r[2] === '' ? null : Number(r[2]), src: r[3] || '', q: r[4] === '' || r[4] == null ? null : Number(r[4]),
      bed: r[5] instanceof Date ? Utilities.formatDate(r[5], TZ, 'yyyy-MM-dd HH:mm') : '', wake: r[6] instanceof Date ? Utilities.formatDate(r[6], TZ, 'yyyy-MM-dd HH:mm') : '' })) : [];
  const wt = ss.getSheetByName(SH.WEIGHT);
  const weights = wt && wt.getLastRow() > 1 ? wt.getRange(2, 1, wt.getLastRow() - 1, 2).getValues().filter(r => r[0] && r[1] !== '' && inR(key_(r[0])))
    .map(r => ({ date: key_(r[0]), kg: Number(r[1]) })) : [];
  return Object.assign({ catering: catering, foods: foods, daily: daily, weights: weights }, labsData_(ss));
}

function colorDays_(tr) {
  const n = tr.getLastRow() - 1; if (n < 1) return;
  const vals = tr.getRange(2, 3, n, 1).getValues();
  tr.getRange(2, 3, n, 1).setBackgrounds(vals.map(v => [DAYCOLOR[v[0]] || null]))
    .setFontColors(vals.map(v => [DAYCOLOR[v[0]] ? '#FFFFFF' : C.ink])).setFontWeight('bold');
}

function e1rm_(kg, r) { return (!kg || !r) ? 0 : (r === 1 ? kg : Math.round(kg * (1 + r / 30) * 10) / 10); }

function toDate_(s) { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function key_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v); }

function deleteWhere_(sh, col, val) {
  const last = sh.getLastRow(); if (last < 2) return;
  const vals = sh.getRange(2, col, last - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]) === String(val)) sh.deleteRow(i + 2);
}
function deleteDate_(sh, date) {
  const last = sh.getLastRow(); if (last < 2) return;
  const vals = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (key_(vals[i][0]) === date) sh.deleteRow(i + 2);
}
function upsertByDate_(sh, date, values) {
  deleteDate_(sh, date);
  sh.appendRow([toDate_(date)].concat(values));
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).sort({ column: 1, ascending: true });
}
function rewriteWeightFormulas_(sh) {
  const n = sh.getLastRow() - 1; if (n < 1) return;
  const c = [], d = [];
  for (let i = 0; i < n; i++) {
    c.push([fx_('=IFERROR(AVERAGEIFS(C2,C1,">"&RC1-7,C1,"<="&RC1),"")')]);
    d.push([fx_('=IFERROR(RC[-1]-AVERAGEIFS(C2,C1,">"&RC1-14,C1,"<="&RC1-7),"")')]);
  }
  sh.getRange(2, 3, n, 1).setFormulasR1C1(c);
  sh.getRange(2, 4, n, 1).setFormulasR1C1(d);
  sh.getRange(2, 2, n, 2).setNumberFormat('0.00" kg"'); // waga z dokładnością wagi (0,05 kg)
}

function pullAll_(ss) {
  const tr = ss.getSheetByName(SH.TRAIN), st = ss.getSheetByName(SH.SETS);
  const byId = {};
  const dayIds = { 'Push A':'pushA', 'Pull A':'pullA', 'Push B':'pushB', 'Pull B':'pullB', 'Nogi':'legs' };
  if (tr.getLastRow() > 1) tr.getRange(2, 1, tr.getLastRow() - 1, 8).getValues().forEach(r => {
    const start = r[3] instanceof Date ? r[3].getTime() : toDate_(key_(r[1])).getTime();
    byId[r[0]] = { id: String(r[0]), dayId: dayIds[r[2]] || r[2], start: start, end: r[4] instanceof Date ? r[4].getTime() : start, ex: [] };
  });
  if (st.getLastRow() > 1) st.getRange(2, 1, st.getLastRow() - 1, Math.min(11, st.getMaxColumns())).getValues().forEach(r => {
    const w = byId[r[0]]; if (!w) return;
    let e = w.ex.find(x => x.exId === r[9]); if (!e) { e = { exId: r[9], name: r[3], m: r[10] || MUSCLE[r[9]] || 'Inne', sets: [] }; w.ex.push(e); }
    e.sets.push({ kg: Number(r[5]) || 0, reps: Number(r[6]) || 0, done: true });
  });
  const ws = ss.getSheetByName(SH.WEIGHT), ms = ss.getSheetByName(SH.MEAS);
  const weights = ws.getLastRow() > 1 ? ws.getRange(2, 1, ws.getLastRow() - 1, 2).getValues().filter(r => r[0]).map(r => ({ date: key_(r[0]), kg: Number(r[1]) })) : [];
  const measures = ms.getLastRow() > 1 ? ms.getRange(2, 1, ms.getLastRow() - 1, 8).getValues().filter(r => r[0]).map(r => {
    const o = { date: key_(r[0]) }; MEAS_COLS.forEach((k, i) => { if (r[i + 1] !== '') o[k] = Number(r[i + 1]); }); return o;
  }) : [];
  return { workouts: Object.keys(byId).map(k => byId[k]), weights: weights, measures: measures, cardio: cardioRows_(ss) };
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }


/* ================= CARDIO ================= */
function cardioSheet_(ss) {
  return ss.getSheetByName(SH.CARDIO) || dataSheet_(ss, SH.CARDIO, ['ID', 'Data', 'Rodzaj', 'Dystans (km)', 'Czas (min)', 'Śr. prędkość (km/h)'],
    [120, 100, 150, 110, 100, 140], { B: 'd mmm yyyy', D: '0.0#', E: '0', F: '0.0' });
}
function saveCardio_(ss, c) {
  const sh = cardioSheet_(ss); deleteWhere_(sh, 1, c.id);
  const km = numIn_(c.km), mn = numIn_(c.min);
  sh.appendRow([c.id, toDate_(c.date), c.type || 'Inne', km === null ? '' : km, mn === null ? '' : mn, km && mn ? Math.round(km / (mn / 60) * 10) / 10 : '']);
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, 6).sort({ column: 2, ascending: true });
}
function cardioRows_(ss) {
  const sh = ss.getSheetByName(SH.CARDIO); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().filter(r => r[0])
    .map(r => ({ id: String(r[0]), date: key_(r[1]), type: String(r[2]), km: r[3] === '' ? '' : Number(r[3]), min: Number(r[4]) || 0 }));
}

/* ================= PRODUKTY (kody kreskowe) ================= */
// Kolejność: zakładka Produkty (wspólna pamięć) → Open Food Facts → Claude z wyszukiwarką internetową.
function prodSheet_(ss) {
  return ss.getSheetByName(SH.PROD) || dataSheet_(ss, SH.PROD, ['Kod EAN', 'Nazwa', 'kcal / 100 g', 'Białko', 'Węgle', 'Tłuszcz', 'Opakowanie (g)', 'Porcja (g)', 'Źródło', 'Aktualizacja'],
    [130, 280, 90, 70, 70, 70, 110, 90, 150, 130], { A: '@', C: '0', D: '0.0', E: '0.0', F: '0.0', J: 'd mmm yyyy HH:mm' });
}
function prodGet_(ss, code) {
  const sh = prodSheet_(ss); if (sh.getLastRow() < 2) return null;
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, 9).getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]) === code && v[i][2] !== '') {
    const r = v[i]; return { name: r[1], per100: { kcal: Number(r[2]), p: Number(r[3]) || 0, c: Number(r[4]) || 0, f: Number(r[5]) || 0 }, pkg: Number(r[6]) || null, srv: Number(r[7]) || null, src: String(r[8] || 'arkusz') };
  }
  return null;
}
function prodSave_(ss, code, p, src) {
  const sh = prodSheet_(ss); deleteWhere_(sh, 1, code);
  const r1 = v => Math.round((Number(v) || 0) * 10) / 10;
  sh.appendRow([code, p.name || '', Math.round(Number(p.per100.kcal) || 0), r1(p.per100.p), r1(p.per100.c), r1(p.per100.f), p.pkg || '', p.srv || '', src, new Date()]);
  sh.getRange(sh.getLastRow(), 1).setNumberFormat('@').setValue(code);
}
function eanLookup_(ss, code) {
  code = String(code || '').replace(/\D/g, ''); if (!code) return { ok: false, error: 'Brak kodu' };
  let p = prodGet_(ss, code); if (p) return { ok: true, product: p };
  let hint = '';
  const off = offFetch_(code); if (off && off.per100) { prodSave_(ss, code, off, 'Open Food Facts'); return { ok: true, product: Object.assign(off, { src: 'Open Food Facts' }) }; }
  if (off && off.name) hint = off.name;
  const ai = aiEan_(code, hint);
  if (ai && ai.per100) { prodSave_(ss, code, ai, 'Claude (internet)'); return { ok: true, product: Object.assign(ai, { src: 'Claude (internet)' }) }; }
  return { ok: true, product: null, hint: hint, note: ai && ai.error ? ai.error : '' };
}
function offFetch_(code) {
  const hosts = ['https://world.openfoodfacts.org', 'https://pl.openfoodfacts.org'];
  for (let h = 0; h < hosts.length; h++) {
    try {
      const r = UrlFetchApp.fetch(hosts[h] + '/api/v2/product/' + code + '.json?fields=product_name,product_name_pl,brands,nutriments,serving_quantity,product_quantity',
        { muteHttpExceptions: true, headers: { 'User-Agent': 'ZelaznyDziennik/1.9 (glowadzkilukasz@gmail.com)' } });
      if (r.getResponseCode() !== 200) continue;
      const j = JSON.parse(r.getContentText()); if (j.status !== 1 || !j.product) return null;
      const P = j.product, n = P.nutriments || {};
      const name = [P.brands && String(P.brands).split(',')[0], P.product_name_pl || P.product_name].filter(Boolean).join(' ').trim();
      let kcal = n['energy-kcal_100g'] != null ? Number(n['energy-kcal_100g']) : (n['energy-kj_100g'] != null ? n['energy-kj_100g'] / 4.184 : (n['energy_100g'] != null ? n['energy_100g'] / 4.184 : null));
      if (kcal === null || isNaN(kcal)) return { name: name };
      return { name: name || ('Produkt ' + code), per100: { kcal: kcal, p: Number(n.proteins_100g) || 0, c: Number(n.carbohydrates_100g) || 0, f: Number(n.fat_100g) || 0 }, pkg: Number(P.product_quantity) || null, srv: Number(P.serving_quantity) || null };
    } catch (e) {}
  }
  return null;
}
function aiEan_(code, hint) {
  const props = PropertiesService.getScriptProperties(); const key = props.getProperty('ANTHROPIC_API_KEY');
  if (!key) return { error: 'Brak klucza API Claude' };
  const model = props.getProperty('CLAUDE_MODEL') || 'claude-sonnet-5-5';
  const tool = { name: 'zapisz_produkt', description: 'Zapisuje znaleziony produkt i jego wartości odżywcze na 100 g (lub 100 ml).',
    input_schema: { type: 'object', properties: {
      found: { type: 'boolean', description: 'true tylko gdy znaleziono ten konkretny produkt (ten kod EAN) i jego tabelę wartości odżywczych' },
      name: { type: 'string', description: 'Marka i nazwa produktu po polsku, np. "Piątnica Skyr naturalny"' },
      kcal: { type: 'number' }, protein: { type: 'number' }, carbs: { type: 'number' }, fat: { type: 'number' },
      package_g: { type: 'number', description: 'Masa lub objętość całego opakowania w g/ml, jeśli znana' } }, required: ['found'] } };
  const msgs = [{ role: 'user', content: 'Kod kreskowy EAN: ' + code + (hint ? ' (prawdopodobnie: ' + hint + ')' : '') + '. Produkt kupiony w Polsce. '
    + 'Znajdź w internecie, jaki to produkt, i jego wartości odżywcze na 100 g (dla napojów na 100 ml) z etykiety: kalorie, białko, węglowodany, tłuszcz. '
    + 'Szukaj po samym kodzie i po nazwie (sklepy internetowe, strony producentów, bazy produktów). Na koniec wywołaj zapisz_produkt. Jeśli nie masz pewności co do produktu, ustaw found=false.' }];
  const tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }, tool];
  for (let turn = 0; turn < 4; turn++) {
    const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify({ model: model, max_tokens: 2048, tools: tools, messages: msgs }) });
    let j = {}; try { j = JSON.parse(res.getContentText()); } catch (e) {}
    if (res.getResponseCode() !== 200) return { error: 'Claude API: ' + ((j.error && j.error.message) || res.getResponseCode()) };
    const tu = (j.content || []).filter(c => c.type === 'tool_use' && c.name === 'zapisz_produkt')[0];
    if (tu) { const x = tu.input || {};
      if (!x.found || x.kcal == null) return { error: 'nie znaleziono' };
      return { name: String(x.name || ('Produkt ' + code)).slice(0, 90), per100: { kcal: Number(x.kcal) || 0, p: Number(x.protein) || 0, c: Number(x.carbs) || 0, f: Number(x.fat) || 0 }, pkg: Number(x.package_g) || null, srv: null }; }
    if (j.stop_reason === 'pause_turn') { msgs.push({ role: 'assistant', content: j.content }); continue; }
    return { error: 'nie znaleziono' };
  }
  return { error: 'nie znaleziono' };
}
// Test z edytora: wybierz testEan i kliknij Uruchom, wynik w Dzienniku wykonania.
function testEan() { Logger.log(JSON.stringify(eanLookup_(SpreadsheetApp.getActiveSpreadsheet(), '5900617041685'))); }

/* ================= SEN Z TELEFONU ================= */
// Skróty iOS: ?action=phone&token=…&e=down (telefon odłożony na ładowarkę) / e=up (zdjęty z ładowarki).
// Noc dnia D: ostatnie odłożenie między D-1 18:00 a D 04:00 i pierwsze zdjęcie po nim między D 04:00 a D 13:00.
function phoneEvent_(ss, e) {
  e = String(e || '').toLowerCase(); if (e !== 'down' && e !== 'up') return { ok: false, error: 'e=down albo e=up' };
  const log = ss.getSheetByName('Telefon') || (function () { const s = ss.insertSheet('Telefon'); s.appendRow(['Czas', 'Zdarzenie']); s.setFrozenRows(1); s.getRange('A:A').setNumberFormat('d mmm yyyy HH:mm'); return s; })();
  const now = new Date(); log.appendRow([now, e === 'down' ? 'odłożony' : 'zdjęty']);
  const hr = Number(Utilities.formatDate(now, TZ, 'H'));
  if (e === 'up' && hr >= 4 && hr < 13) return Object.assign({ ok: true }, phoneNight_(ss, Utilities.formatDate(now, TZ, 'yyyy-MM-dd')));
  // noc: odłożenie po 21:00 (skrót iOS ustawia wtedy Spotify jako ostatnio grającą aplikację na poranek)
  if (e === 'down' && (hr >= 21 || hr < 4)) return { ok: true, noc: true, budziki: calendarAlarms_(now, hr) };
  return { ok: true };
}

/* Budziki z kalendarza: każde jutrzejsze wydarzenie z godziną (bez całodniowych i odrzuconych)
   dostaje budzik 2 h wcześniej. Skrót „Ładowarka ON” ustawia je w iPhonie. */
const ALARM_BEFORE_MIN = 120;
const ALARM_SKIP_CALENDARS = ['Zadania', 'Święta w Polsce', 'Sport'];
function calendarAlarms_(now, hr) {
  try {
    const day = new Date(now.getTime() + (hr < 4 ? 0 : 864e5));
    const ymd = Utilities.formatDate(day, TZ, 'yyyy-MM-dd');
    const from = new Date(ymd + 'T00:00:00' + tzOffset_(day)), to = new Date(from.getTime() + 864e5);
    const seen = {}, out = [];
    CalendarApp.getAllCalendars().forEach(cal => {
      // kalendarz „Zadania” to powtarzalne przypominajki (trafiają do Google Tasks), nie spotkania: bez budzików
      if (ALARM_SKIP_CALENDARS.indexOf(cal.getName()) >= 0) return;
      cal.getEvents(from, to).forEach(ev => {
        if (ev.isAllDayEvent()) return;
        try { if (ev.getMyStatus() === CalendarApp.GuestStatus.NO) return; } catch (x) {}
        const start = ev.getStartTime();
        if (start < from) return; // zaczęło się wcześniej (np. wielodniowe)
        const alarm = new Date(start.getTime() - ALARM_BEFORE_MIN * 6e4);
        if (alarm <= now) return;
        const title = String(ev.getTitle() || 'Wydarzenie').slice(0, 40);
        const key = start.getTime() + '|' + title;
        if (seen[key]) return; seen[key] = 1;
        out.push({ t: Utilities.formatDate(alarm, TZ, "yyyy-MM-dd'T'HH:mm:00"), n: title + ' ' + Utilities.formatDate(start, TZ, 'H:mm'), s: start.getTime() });
      });
    });
    out.sort((a, b) => a.s - b.s);
    out.forEach(a => delete a.s);
    PropertiesService.getScriptProperties().setProperty('ALARMS_NEXT', JSON.stringify(out));
    return out;
  } catch (err) {
    console.log('calendarAlarms_ ' + err);
    return [];
  }
}
function tzOffset_(d) { const z = Utilities.formatDate(d, TZ, 'Z'); return z.slice(0, 3) + ':' + z.slice(3); }
// Test z edytora: pokazuje, jakie budziki ustawiłby dziś wieczorem (i prosi o zgodę na kalendarz przy pierwszym uruchomieniu).
function testBudziki() { Logger.log(JSON.stringify(calendarAlarms_(new Date(), 22))); }
function phoneNight_(ss, date) {
  const dl = ss.getSheetByName(SH.DAILY);
  if (dl.getMaxColumns() < 7) dl.insertColumnsAfter(dl.getMaxColumns(), 7 - dl.getMaxColumns());
  if (dl.getRange(1, 6).getValue() === '') dl.getRange(1, 6, 1, 2).setValues([['Telefon odłożony', 'Telefon zdjęty']]).setFontWeight('bold');
  // nie nadpisuj, jeśli ta noc już ma godzinę wstania
  const n = dl.getLastRow() - 1;
  if (n > 0) { const v = dl.getRange(2, 1, n, 7).getValues(); for (let i = 0; i < n; i++) if (key_(v[i][0]) === date && v[i][6] instanceof Date) return { date: date, kept: true }; }
  const d0 = toDate_(date), t = (h) => d0.getTime() + h * 36e5;
  const ev = rows_(ss, 'Telefon', 2).filter(r => r[0] instanceof Date).map(r => ({ t: r[0].getTime(), e: r[1] }));
  const downs = ev.filter(x => x.e === 'odłożony' && x.t >= t(-6) && x.t < t(4));
  if (!downs.length) return { date: date, bed: null };
  const bed = downs[downs.length - 1].t;
  const up0 = ev.filter(x => x.e === 'zdjęty' && x.t > bed && x.t >= t(4) && x.t < t(13))[0];
  if (!up0) return { date: date, bed: new Date(bed) };
  // korekta 20 min: ok. 15 min zasypiania + 5 min od pobudki do wzięcia telefonu
  let up = up0, adj = 20;
  try { // 27.11: start zasłon przy budzeniu = pobudka (wcześniejszy niż telefon); wtedy korekta tylko 15 min zasypiania
    const wc = JSON.parse(PropertiesService.getScriptProperties().getProperty('WAKE_CURTAIN') || 'null');
    if (wc && wc.d === date && wc.t > bed && wc.t < up0.t) { up = { t: wc.t }; adj = 15; }
  } catch (e) {}
  const hours = Math.max(0, Math.round(((up.t - bed) / 36e5 - adj / 60) * 100) / 100);
  upsertDaily_(ss, date, { sleep: hours }, 'telefon');
  const v2 = dl.getRange(2, 1, dl.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < v2.length; i++) if (key_(v2[i][0]) === date) { dl.getRange(i + 2, 6, 1, 2).setValues([[new Date(bed), new Date(up.t)]]).setNumberFormat('HH:mm'); break; }
  // pobudka: pierwsze zdjęcie telefonu po nocy (skrót iOS włącza wtedy poranną muzykę)
  let sp = null;
  if (PropertiesService.getScriptProperties().getProperty('MUSIC_DONE') === date) sp = 'juz gra (z wagi)';
  else { try { sp = morningMusic_(ss); } catch (err) { sp = 'blad: ' + err.message; } }
  return { date: date, hours: hours, pobudka: true, spotify: sp };
}

/* ================= SPOTIFY: poranna muzyka ================= */
// Jednorazowo: w Ustawieniach projektu > Właściwości skryptu dodaj SPOTIFY_ID i SPOTIFY_SECRET (z developer.spotify.com),
// potem otwórz ?action=spotify&token=… i zaloguj się do Spotify. Rano losuje jedną z playlist SPOTIFY_MORNING; stała playlista: właściwość SPOTIFY_PLAYLIST.
// Poranna rotacja: playlisty Spotify układane pod gust (same się zmieniają). Losowo, bez powtórki z poprzedniego dnia.
const SPOTIFY_MORNING = {
  'daylist': '37i9dQZF1EP6YuccBxUcC1', 'Odkryj w tym tygodniu': '37i9dQZEVXcNhg6nAfGp6t', 'Radar premier': '37i9dQZEVXbipVIAfjlKfh',
  'Daily Mix 1': '37i9dQZF1E35F7x5saGlIF', 'Daily Mix 2': '37i9dQZF1E37e6oaYSyTAw', 'Daily Mix 3': '37i9dQZF1E363bKnxIKmoX',
  'Daily Mix 4': '37i9dQZF1E3a56rskZfD2B', 'Daily Mix 5': '37i9dQZF1E38b6w02O3qHQ', 'Daily Mix 6': '37i9dQZF1E39n1yjGzAtNv' };
function morningPlaylist_() {
  const pr = PropertiesService.getScriptProperties(), fixed = pr.getProperty('SPOTIFY_PLAYLIST');
  if (fixed) return { name: 'stała', uri: fixed };
  const last = pr.getProperty('SPOTIFY_LAST'), names = Object.keys(SPOTIFY_MORNING).filter(n => n !== last);
  const n = names[Math.floor(Math.random() * names.length)];
  pr.setProperty('SPOTIFY_LAST', n);
  return { name: n, uri: 'spotify:playlist:' + SPOTIFY_MORNING[n] };
}
// Test z edytora: wybierz testSpotify i kliknij Uruchom (wynik w logu wykonania i w zakładce Dom).
function testSpotify() { Logger.log(morningMusic_(SpreadsheetApp.getActiveSpreadsheet())); }
function spotifyRedirect_() { return ScriptApp.getService().getUrl(); }
function spotifyAuthPage_() {
  const pr = PropertiesService.getScriptProperties(), id = pr.getProperty('SPOTIFY_ID');
  if (!id) return HtmlService.createHtmlOutput('Brak SPOTIFY_ID we właściwościach skryptu.');
  const url = 'https://accounts.spotify.com/authorize?response_type=code&client_id=' + encodeURIComponent(id) +
    '&scope=' + encodeURIComponent('user-modify-playback-state user-read-playback-state') +
    '&redirect_uri=' + encodeURIComponent(spotifyRedirect_()) + '&state=' + encodeURIComponent(getToken_());
  return HtmlService.createHtmlOutput('<p style="font:18px sans-serif">Adres przekierowania do wpisania w aplikacji Spotify:<br><code>' + spotifyRedirect_() +
    '</code></p><p style="font:20px sans-serif"><a href="' + url + '" target="_top">Zaloguj do Spotify</a></p>');
}
function spotifyCallback_(p) {
  if (p.state !== getToken_()) return HtmlService.createHtmlOutput('Zły token.');
  const pr = PropertiesService.getScriptProperties();
  const r = UrlFetchApp.fetch('https://accounts.spotify.com/api/token', { method: 'post', muteHttpExceptions: true,
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(pr.getProperty('SPOTIFY_ID') + ':' + pr.getProperty('SPOTIFY_SECRET')) },
    payload: { grant_type: 'authorization_code', code: p.code, redirect_uri: spotifyRedirect_() } });
  const j = JSON.parse(r.getContentText());
  if (!j.refresh_token) return HtmlService.createHtmlOutput('Nie udało się połączyć: ' + r.getContentText());
  pr.setProperty('SPOTIFY_REFRESH', j.refresh_token);
  return HtmlService.createHtmlOutput('<p style="font:20px sans-serif">Połączono ze Spotify. Możesz zamknąć tę stronę.</p>');
}
function spotifyToken_() {
  const pr = PropertiesService.getScriptProperties(), rt = pr.getProperty('SPOTIFY_REFRESH');
  if (!rt) return null;
  const r = UrlFetchApp.fetch('https://accounts.spotify.com/api/token', { method: 'post', muteHttpExceptions: true,
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(pr.getProperty('SPOTIFY_ID') + ':' + pr.getProperty('SPOTIFY_SECRET')) },
    payload: { grant_type: 'refresh_token', refresh_token: rt } });
  const j = JSON.parse(r.getContentText());
  if (j.refresh_token) pr.setProperty('SPOTIFY_REFRESH', j.refresh_token);
  return j.access_token || null;
}
// Poranek (30.11): soundbar Samsung przez Spotify Connect (sam się budzi z czuwania), z poranną głośnością.
// Stary sposób (Samsung + MacroDroid + głośnik ULT FIELD 1) usunięty 30.11.
// Właściwości (opcjonalne): SPOTIFY_BAR = nazwa soundbara w Spotify (wyrażenie, domyślnie „soundbar|q930”), SPOTIFY_VOL = głośność rano i po powrocie (domyślnie 10, od 1.12).
function morningMusic_(ss) {
  let r = '';
  for (let i = 0; i < 4; i++) {
    try { r = spotifyPlay_(ss, true); } catch (e) { r = 'blad spotify: ' + e.message; } // np. chwilowa blokada „Turnstile” zamiast JSON
    if (r.indexOf('gra na') === 0) return r;
    Utilities.sleep(2500);
  }
  try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([new Date(), 'spotify: ' + r]); } catch (e) {}
  return r;
}
function spotifyBarRe_() { return new RegExp(PropertiesService.getScriptProperties().getProperty('SPOTIFY_BAR') || 'soundbar|q930', 'i'); }
// Gra poranną playlistę na soundbarze (Spotify Connect). Zwraca krótki opis wyniku do logu Dom.
function spotifyPlay_(ss, quiet) {
  const at = spotifyToken_(); if (!at) return 'niepolaczony';
  const h = { Authorization: 'Bearer ' + at }, re = spotifyBarRe_();
  const dv = JSON.parse(UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/devices', { headers: h, muteHttpExceptions: true }).getContentText()).devices || [];
  const d = dv.filter(x => re.test(x.name))[0];
  let res;
  if (!d) res = 'brak soundbara (' + dv.map(x => x.name).join(', ') + ')';
  else {
    const pl = morningPlaylist_(), vol = Number(PropertiesService.getScriptProperties().getProperty('SPOTIFY_VOL') || 10);
    const setVol = () => UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/volume?volume_percent=' + vol + '&device_id=' + d.id, { method: 'put', headers: h, muteHttpExceptions: true });
    setVol(); // przed startem, żeby nie huknęło głośnością z wieczora
    UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/shuffle?state=true&device_id=' + d.id, { method: 'put', headers: h, muteHttpExceptions: true });
    const r = UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/play?device_id=' + d.id, { method: 'put', headers: h, muteHttpExceptions: true,
      contentType: 'application/json', payload: JSON.stringify({ context_uri: pl.uri }) });
    const ok = r.getResponseCode() < 300;
    if (ok) { Utilities.sleep(800); setVol(); }
    res = (ok ? 'gra na ' : 'blad startu na ') + d.name + ': ' + pl.name + ' (' + r.getResponseCode() + ')' + (ok ? ', glosnosc ' + vol : '');
    // zapamiętaj, że dziś grała poranna muzyka i na którym urządzeniu (Komputer ON → Muzyka Poranna OFF)
    if (ok) PropertiesService.getScriptProperties().setProperty('MUSIC_ON', JSON.stringify({ d: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), id: d.id }));
  }
  if (!quiet || res.indexOf('gra na') === 0) try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([new Date(), 'spotify: ' + res]); } catch (e) {}
  return res;
}
// Test z edytora: lista urządzeń Spotify (czy widać soundbar, także w czuwaniu). Wynik w logu wykonania.
function testSpotifyUrzadzenia() {
  const at = spotifyToken_(); if (!at) { Logger.log('niepolaczony'); return; }
  const dv = JSON.parse(UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/devices', { headers: { Authorization: 'Bearer ' + at }, muteHttpExceptions: true }).getContentText()).devices || [];
  Logger.log(dv.length ? dv.map(x => x.name + ' | ' + x.type + (x.is_active ? ' | aktywne' : '') + ' | glosnosc ' + x.volume_percent).join('\n') : 'brak urzadzen');
}

/* Komputer ON → Muzyka Poranna OFF. Płytka widzi, że gniazdko Shelly przy komputerze dostało prąd, i wysyła pc=on.
   Raz dziennie i tylko, gdy tego dnia grała poranna muzyka: pauza Spotify, jeśli nadal gra na soundbarze.
   Przełączenie soundbara na HDMI robi skrypt na komputerze. */
function pcOnMusicOff_(ss) {
  const pr = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  let m = null; try { m = JSON.parse(pr.getProperty('MUSIC_ON') || 'null'); } catch (e) { }
  if (!m || m.d !== today) return 'pominiete (dzis nie grala poranna muzyka)';
  pr.deleteProperty('MUSIC_ON');
  let res = 'komputer wlaczony';
  try {
    const at = spotifyToken_();
    if (at) {
      const h = { Authorization: 'Bearer ' + at };
      const r = UrlFetchApp.fetch('https://api.spotify.com/v1/me/player', { headers: h, muteHttpExceptions: true });
      const st = r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
      if (st && st.is_playing && st.device && st.device.id === m.id) {
        const pz = UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/pause?device_id=' + m.id, { method: 'put', headers: h, muteHttpExceptions: true });
        res += ', spotify pauza (' + pz.getResponseCode() + ')';
      } else res += ', spotify juz nie gra na soundbarze';
    }
  } catch (e) { res += ', spotify blad ' + e.message; }
  try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([new Date(), 'muzyka off: ' + res]); } catch (e) { }
  return res;
}
// Test z edytora: puść muzykę na soundbarze przez Spotify, wybierz testMuzykaOff i kliknij Uruchom.
function testMuzykaOff() {
  const pr = PropertiesService.getScriptProperties(), at = spotifyToken_();
  let id = '';
  try { const st = JSON.parse(UrlFetchApp.fetch('https://api.spotify.com/v1/me/player', { headers: { Authorization: 'Bearer ' + at }, muteHttpExceptions: true }).getContentText() || '{}'); id = (st.device || {}).id || ''; } catch (e) { }
  pr.setProperty('MUSIC_ON', JSON.stringify({ d: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), id: id }));
  Logger.log(pcOnMusicOff_(SpreadsheetApp.getActiveSpreadsheet()));
}

/* Powrót do domu → muzyka (30.11). Skrót iOS „Dom powrót” (albo zapasowy po Wi-Fi, albo panel) wysyła e=in.
   Tylko prawdziwy powrót (poprzednie zdarzenie to wyjście) i tylko 7:00–22:00 (sąsiedzi).
   Jeśli Spotify gra w telefonie / słuchawkach, muzyka przechodzi na soundbar (ten sam utwór); inaczej poranna rotacja playlist. */
function returnMusic_(ss, prev) {
  const hr = Number(Utilities.formatDate(new Date(), TZ, 'H'));
  let res;
  if (!prev || prev.e !== 'out') res = 'pominiete (to nie powrot po wyjsciu)';
  else if (hr < 7 || hr >= 22) res = 'pominiete (poza 7:00-22:00)';
  else {
    for (let i = 0; i < 3; i++) {
      try { res = spotifyHere_(ss); } catch (e) { res = 'blad spotify: ' + e.message; }
      if (res.indexOf('blad') !== 0 && res.indexOf('brak soundbara') !== 0) break;
      Utilities.sleep(2500);
    }
  }
  try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([new Date(), 'powrot, muzyka: ' + res]); } catch (e) {}
  return res;
}
function spotifyHere_(ss) {
  const at = spotifyToken_(); if (!at) return 'niepolaczony';
  const h = { Authorization: 'Bearer ' + at }, re = spotifyBarRe_();
  const r = UrlFetchApp.fetch('https://api.spotify.com/v1/me/player', { headers: h, muteHttpExceptions: true });
  const st = r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
  if (st && st.is_playing && st.device && re.test(st.device.name)) return 'juz gra na soundbarze';
  if (!(st && st.is_playing && st.device)) {
    const p = spotifyPlay_(ss, true);
    return p.indexOf('gra na') === 0 ? p : 'blad: ' + p;
  }
  // gra gdzie indziej (telefon, słuchawki): przenieś na soundbar
  const dv = JSON.parse(UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/devices', { headers: h, muteHttpExceptions: true }).getContentText()).devices || [];
  const d = dv.filter(x => re.test(x.name))[0];
  if (!d) return 'brak soundbara (' + dv.map(x => x.name).join(', ') + ')';
  const vol = Number(PropertiesService.getScriptProperties().getProperty('SPOTIFY_VOL') || 10);
  const setVol = () => UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/volume?volume_percent=' + vol + '&device_id=' + d.id, { method: 'put', headers: h, muteHttpExceptions: true });
  setVol();
  const t = UrlFetchApp.fetch('https://api.spotify.com/v1/me/player', { method: 'put', headers: h, muteHttpExceptions: true,
    contentType: 'application/json', payload: JSON.stringify({ device_ids: [d.id], play: true }) });
  if (t.getResponseCode() >= 300) return 'blad przeniesienia (' + t.getResponseCode() + ')';
  Utilities.sleep(800); setVol();
  PropertiesService.getScriptProperties().setProperty('MUSIC_ON', JSON.stringify({ d: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), id: d.id }));
  return 'przeniesione z ' + st.device.name + ' na ' + d.name + ', glosnosc ' + vol;
}
// Pauza Spotify, jeśli gra na soundbarze. Zwraca opis do logu.
function spotifyPauseBar_() {
  const at = spotifyToken_(); if (!at) return 'niepolaczony';
  const h = { Authorization: 'Bearer ' + at }, re = spotifyBarRe_();
  const r = UrlFetchApp.fetch('https://api.spotify.com/v1/me/player', { headers: h, muteHttpExceptions: true });
  const st = r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
  if (!(st && st.is_playing && st.device && re.test(st.device.name))) return null; // nic nie gra na soundbarze
  const pz = UrlFetchApp.fetch('https://api.spotify.com/v1/me/player/pause?device_id=' + st.device.id, { method: 'put', headers: h, muteHttpExceptions: true });
  return 'pauza (' + pz.getResponseCode() + ')';
}
/* Tryb czytania / noc → pauza muzyki (30.11). Płytka wysyła stan przy synchronizacji: nl = lampka nocna, a = sen.
   Lampka zapalona albo zgaszona 21:00–4:00 (czytanie / sen; płytka 1.0.188+ synchronizuje się wtedy od razu) albo początek snu,
   a na soundbarze gra Spotify → pauza. */
function readingMusicOff_(ss, p) {
  if (!p.st) return null;
  let nw = null, old = null;
  try { nw = JSON.parse(p.st); old = JSON.parse(PropertiesService.getScriptProperties().getProperty('ESP_STATE') || 'null'); } catch (e) { return null; }
  if (!nw || !old) return null;
  const hr = Number(Utilities.formatDate(new Date(), TZ, 'H')), eve = hr >= 21 || hr < 4;
  const why = (eve && nw.nl && !old.nl) ? 'czytanie' : ((eve && old.nl && !nw.nl) || (nw.a && !old.a)) ? 'noc' : null;
  if (!why) return null;
  let res = null;
  for (let i = 0; i < 3; i++) { try { res = spotifyPauseBar_(); break; } catch (e) { res = 'blad ' + e.message; Utilities.sleep(2000); } }
  if (res) try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([new Date(), 'muzyka (' + why + '): ' + res]); } catch (e) {}
  return res;
}

/* Pobudka z wagi: jeśli rano (4-13) ważę się, a telefon wciąż leży na ładowarce od nocy, to ważenie liczy się jak zdjęcie telefonu
   (zapis „zdjęty” ze źródłem „waga”). Liczy się to, co było pierwsze: późniejsze zdjęcie telefonu nic już nie powtarza. */
function scaleWake_(ss, src) {
  const now = new Date(), hr = Number(Utilities.formatDate(now, TZ, 'H'));
  if (hr < 4 || hr >= 13) return false;
  const log = ss.getSheetByName('Telefon'); if (!log || log.getLastRow() < 2) return false;
  const last = log.getRange(log.getLastRow(), 1, 1, 2).getValues()[0];
  if (!(last[0] instanceof Date) || last[1] !== 'odłożony') return false;
  const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), d0 = toDate_(today).getTime();
  if (last[0].getTime() < d0 - 6 * 36e5 || last[0].getTime() >= d0 + 4 * 36e5) return false; // odłożony na noc (wczoraj od 18:00 do 4:00)
  log.appendRow([now, 'zdjęty', src || 'waga']);
  try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([now, 'pobudka z ' + (src === 'lazienka' ? 'lazienki (ruch w trakcie budzenia)' : 'wagi') + ' (telefon jeszcze na ladowarce)']); } catch (e) {}
  // muzyka od razu (soundbar przez Spotify), żeby ruszyła zaraz po zejściu z wagi (chyba że już gra z budzenia)
  try {
    if (PropertiesService.getScriptProperties().getProperty('MUSIC_DONE') !== today &&
        morningMusic_(ss).indexOf('gra na') >= 0) PropertiesService.getScriptProperties().setProperty('MUSIC_DONE', today);
  } catch (e) {}
  // zapis snu w osobnym przebiegu, żeby płytka nie czekała
  ScriptApp.newTrigger('pobudkaZWagi').timeBased().after(1000).create();
  return true;
}
function pobudkaZWagi() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'pobudkaZWagi').forEach(t => ScriptApp.deleteTrigger(t));
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  phoneNight_(ss, Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
}

/* Logi płytki (zakładka Dom): trzymamy 30 dni, sprzątanie raz na dobę. */
const DOM_LOG_DAYS = 30;
function domLogCleanup_(lg) {
  const pr = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (pr.getProperty('DOM_CLEAN') === today) return;
  pr.setProperty('DOM_CLEAN', today);
  const n = lg.getLastRow() - 1; if (n < 1) return;
  const limit = Date.now() - DOM_LOG_DAYS * 864e5, v = lg.getRange(2, 1, n, 1).getValues();
  let old = 0; while (old < n && v[old][0] instanceof Date && v[old][0].getTime() < limit) old++;
  if (old > 0) lg.deleteRows(2, old);
}

/* ================= ODDALENIE OD DOMU (robot sprzątający) ================= */
// Skróty iOS: ?action=away&token=…&e=out (wyjście z promienia 1,5 km od domu) / e=in (powrót w ten promień).
// Płytka przy synchronizacji dostaje ostatnie zdarzenie i uruchamia robota (raz dziennie, 7:00–21:00).
function awayEvent_(ss, e) {
  e = String(e || '').toLowerCase(); if (e !== 'out' && e !== 'in') return { ok: false, error: 'e=out albo e=in' };
  const t = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss");
  let prev = null; try { prev = JSON.parse(PropertiesService.getScriptProperties().getProperty('AWAY_LAST') || 'null'); } catch (x) {}
  PropertiesService.getScriptProperties().setProperty('AWAY_LAST', JSON.stringify({ e: e, t: t }));
  const lg = ss.getSheetByName('Dom');
  if (lg) lg.appendRow([new Date(), e === 'out' ? 'telefon: dalej niz 1,5 km od domu' : 'telefon: z powrotem blisko domu']);
  const out = { ok: true, e: e, t: t };
  if (e === 'in') { try { out.muzyka = returnMusic_(ss, prev); } catch (x) { out.muzyka = 'blad: ' + x.message; } }
  if (e === 'out') { // 1.12: wyjście z domu → pauza, jeśli na soundbarze gra Spotify
    try { const pz = spotifyPauseBar_(); out.muzyka = pz || 'nie grala'; if (pz && lg) lg.appendRow([new Date(), 'wyjscie, muzyka: ' + pz]); } catch (x) { out.muzyka = 'blad: ' + x.message; }
  }
  return out;
}

// 07.12: płytka po pełnym rozjaśnieniu (30 min budzenia), gdy wciąż nie wstałem: poranna muzyka na soundbarze.
// Głośność poranna (SPOTIFY_VOL, domyślnie 10). Późniejsze wstanie (telefon, waga) już jej nie restartuje (MUSIC_DONE).
function wakeMusic_(ss) {
  const now = new Date(), hr = Number(Utilities.formatDate(now, TZ, 'H')), today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  const pr = PropertiesService.getScriptProperties();
  let r;
  if (hr < 4 || hr >= 13) r = 'pominiete (poza porankiem)';
  else if (pr.getProperty('MUSIC_DONE') === today) r = 'juz grala dzis';
  else {
    try { r = morningMusic_(ss); } catch (e) { r = 'blad: ' + e.message; }
    if (r.indexOf('gra na') === 0) pr.setProperty('MUSIC_DONE', today);
  }
  try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([now, 'budzenie, muzyka: ' + r]); } catch (e) {}
  return { ok: true, muzyka: r };
}

// 27.11: płytka w połowie budzenia światłem otwiera zasłony; ich start = godzina pobudki w aplikacji (budzi mnie ich dźwięk).
// Zapis tylko 4:00-13:00; phoneNight_ bierze wcześniejszą z: start zasłon, pierwsze zdjęcie telefonu.
function wakeCurtain_(ss) {
  const now = new Date(), hr = Number(Utilities.formatDate(now, TZ, 'H'));
  if (hr < 4 || hr >= 13) return { ok: false, error: 'poza porankiem' };
  const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  PropertiesService.getScriptProperties().setProperty('WAKE_CURTAIN', JSON.stringify({ d: today, t: now.getTime() }));
  try { const lg = ss.getSheetByName('Dom'); if (lg) lg.appendRow([now, 'przebudzenie: zaslony ruszaja (godzina pobudki w aplikacji)']); } catch (e) {}
  return { ok: true };
}

/* ================= PŁYTKA ESP32 (automatyka domu) ================= */
// ?action=esp&token=…[&kg=82.4][&log=tekst]
// Zwraca ostatnie zdarzenie ładowarki i typową godzinę zdjęcia telefonu (dni robocze / weekend, mediana z 21 dni).
function espSync_(ss, p) {
  const out = { ok: true, now: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss") };
  const kg = numIn_(p.kg);
  if (kg !== null && kg >= 30 && kg <= 250) {
    // liczy się pierwsze ważenie dnia (rano); późniejsze tylko logujemy
    const date = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), sh = ss.getSheetByName(SH.WEIGHT);
    const has = sh.getLastRow() > 1 && sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().some(r => r[0] && key_(r[0]) === date);
    if (!has) { upsertByDate_(sh, date, [Math.round(kg * 100) / 100]); rewriteWeightFormulas_(sh); out.kg = Math.round(kg * 100) / 100; }
    else out.kg_skipped = Math.round(kg * 100) / 100;
    if (scaleWake_(ss)) out.pobudka_waga = true;
  }
  if (p.pc === 'on') out.muzyka = pcOnMusicOff_(ss); // płytka: gniazdko przy komputerze dostało prąd
  if (p.log) {
    const lg = ss.getSheetByName('Dom') || (function () { const s = ss.insertSheet('Dom'); s.appendRow(['Czas', 'Wpis']); s.setFrozenRows(1); s.getRange('A:A').setNumberFormat('d mmm yyyy HH:mm'); return s; })();
    lg.appendRow([new Date(), String(p.log).slice(0, 500)]);
    domLogCleanup_(lg);
  }
  const ev = rows_(ss, 'Telefon', 2).filter(r => r[0] instanceof Date).map(r => ({ t: r[0].getTime(), e: r[1] === 'odłożony' ? 'down' : 'up' }));
  if (ev.length) { const l = ev[ev.length - 1]; out.phone = { e: l.e, t: Utilities.formatDate(new Date(l.t), TZ, "yyyy-MM-dd'T'HH:mm:ss") }; }
  const since = Date.now() - 42 * 864e5, firstUp = {};
  ev.filter(x => x.e === 'up' && x.t >= since).forEach(x => {
    const d = new Date(x.t), h = Number(Utilities.formatDate(d, TZ, 'H')), m = Number(Utilities.formatDate(d, TZ, 'm'));
    if (h < 4 || h >= 13) return;
    const day = Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
    const dow = Number(Utilities.formatDate(d, TZ, 'u')); // 1 = poniedziałek … 7 = niedziela
    if (!(day in firstUp)) firstUp[day] = { min: h * 60 + m, dow: dow, we: dow >= 6 };
  });
  const med = a => { if (!a.length) return null; a.sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
  const vals = Object.keys(firstUp).map(k => firstUp[k]);
  // minuty od północy: osobno dla każdego dnia tygodnia (z 6 tygodni), a zapasowo dni robocze / weekend
  const days = {};
  for (let i = 1; i <= 7; i++) { const v = med(vals.filter(x => x.dow === i).map(x => x.min)); if (v !== null) days[i] = v; }
  out.wake = { wd: med(vals.filter(v => !v.we).map(v => v.min)), we: med(vals.filter(v => v.we).map(v => v.min)), days: days };
  // budziki z kalendarza ustawione wieczorem (płytka zaczyna budzenie światłem tak, żeby o budziku było jasno)
  try { out.alarms = JSON.parse(PropertiesService.getScriptProperties().getProperty('ALARMS_NEXT') || '[]').map(a => a.t); } catch (e) { out.alarms = []; }
  // ostatnie oddalenie od domu / powrót (robot sprzątający)
  try { const aw = PropertiesService.getScriptProperties().getProperty('AWAY_LAST'); if (aw) out.away = JSON.parse(aw); } catch (e) { }
  // ostatnie wejście na siłownię (robot rusza od razu, bez czekania 30 min)
  try { const g = gymRecent_(ss).filter(x => x.e === 'in').pop(); if (g) out.gym = { t: Utilities.formatDate(new Date(g.t), TZ, "yyyy-MM-dd'T'HH:mm:ss") }; } catch (e) { }
  try { const tz = outdoorTemp_(); if (tz !== null) out.tout = tz; } catch (e) { } // temperatura na zewnątrz (26.11)
  try { const mc = readingMusicOff_(ss, p); if (mc) out.muzyka_czytanie = mc; } catch (e) { } // przed espPanel_ (porównuje ze starym stanem)
  try { Object.assign(out, espPanel_(ss, p)); } catch (e) { } // panel domu: stan płytki i polecenia (Panel.gs)
  // jednorazowe polecenie dla płytki (np. z funkcji testBudzenia), oddawane przy najbliższej synchronizacji
  const pr = PropertiesService.getScriptProperties(), cmd = pr.getProperty('ESP_CMD');
  if (cmd) { out.cmd = cmd; pr.deleteProperty('ESP_CMD'); }
  return out;
}
// Temperatura na zewnątrz w Łodzi (Open-Meteo, darmowe, bez konta), pamiętana 30 min, żeby nie pytać przy każdej synchronizacji.
function outdoorTemp_() {
  const c = CacheService.getScriptCache(), hit = c.get('TOUT');
  if (hit !== null) return hit === '' ? null : Number(hit);
  let t = null;
  try {
    const r = UrlFetchApp.fetch('https://api.open-meteo.com/v1/forecast?latitude=51.79&longitude=19.44&current=temperature_2m&timezone=Europe%2FWarsaw', { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) t = Math.round(JSON.parse(r.getContentText()).current.temperature_2m * 10) / 10;
  } catch (e) { }
  c.put('TOUT', t === null ? '' : String(t), t === null ? 300 : 1800);
  return t;
}

// Uruchom z edytora: płytka przy najbliższej synchronizacji (do 2 min) odpali skrócone (3 min) budzenie światłem.
function testBudzenia() { PropertiesService.getScriptProperties().setProperty('ESP_CMD', 'wake_test'); }
// Uruchom z edytora: płytka sprawdzi, które ustawienia przyjmuje żarówka w sypialni (wynik w zakładce Dom).
function testLampki() { PropertiesService.getScriptProperties().setProperty('ESP_CMD', 'wiz_probe'); }
function testLampki2() { PropertiesService.getScriptProperties().setProperty('ESP_CMD', 'wiz_probe2'); }

/* ================= KROKI I SEN ================= */
// Skróty iOS: ?action=daily&token=…&steps=…&sleep=…&kg=…  (każdy parametr opcjonalny)
// sleep: godziny (7,5), „7 h 30 min”, albo sleep_min (minuty) / sleep_s (sekundy)
function dailyFromShortcut_(ss, p) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const sleep = sleepHours_(p);
  upsertDaily_(ss, date, { steps: p.steps, sleep: sleep }, 'auto');
  const kg = numIn_(p.kg || p.weight);
  let wOk = false;
  if (kg !== null && kg >= 30 && kg <= 250) {
    const sh = ss.getSheetByName(SH.WEIGHT);
    upsertByDate_(sh, date, [Math.round(kg * 100) / 100]); rewriteWeightFormulas_(sh); wOk = true;
  }
  return { ok: true, date: date, steps: numIn_(p.steps), sleep: sleep, kg: wOk ? Math.round(kg * 100) / 100 : null };
}
function sleepHours_(p) {
  if (numIn_(p.sleep_s) !== null) return Math.round(numIn_(p.sleep_s) / 360) / 10;
  if (numIn_(p.sleep_min) !== null) return Math.round(numIn_(p.sleep_min) / 6) / 10;
  const v = String(p.sleep == null ? '' : p.sleep).toLowerCase();
  if (!v) return null;
  const h = v.match(/([\d.,]+)\s*(h|godz)/), m = v.match(/([\d.,]+)\s*(min|m\b)/);
  let out;
  if (h || m) out = (h ? numIn_(h[1]) : 0) + (m ? numIn_(m[1]) / 60 : 0);
  else { out = numIn_(v); if (out !== null && out > 1440) out = out / 3600; else if (out !== null && out > 24) out = out / 60; }
  return out === null || out <= 0 || out > 16 ? null : Math.round(out * 10) / 10; // 0 h = brak danych w Zdrowiu, nie nadpisuje ręcznego wpisu
}

function numIn_(v) { if (v === undefined || v === null || v === '') return null; const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? null : n; }
// src: 'ręcznie' (apka) albo 'auto' (Skrót). Ręczny sen ma pierwszeństwo: Skrót go nie nadpisuje.
function upsertDaily_(ss, date, d, src) {
  const sh = ss.getSheetByName(SH.DAILY); if (!sh || !date) return;
  src = src || 'ręcznie';
  if (sh.getRange(1, 4).getValue() === '') sh.getRange(1, 4).setValue('Źródło snu').setFontWeight('bold');
  if (sh.getRange(1, 5).getValue() === '') sh.getRange(1, 5).setValue('Ocena snu (1-5)').setFontWeight('bold');
  const steps = numIn_(d.steps), sleep = numIn_(d.sleep);
  let q = numIn_(d.q); if (q !== null && (q < 1 || q > 5)) q = null;
  const n = sh.getLastRow() - 1;
  if (n > 0) {
    const vals = sh.getRange(2, 1, n, 4).getValues();
    for (let i = 0; i < n; i++) if (key_(vals[i][0]) === date) {
      if (steps !== null) sh.getRange(i + 2, 2).setValue(Math.round(steps));
      const manualKept = src !== 'ręcznie' && vals[i][3] === 'ręcznie' && vals[i][2] !== '';
      if (sleep !== null && !manualKept) sh.getRange(i + 2, 3, 1, 2).setValues([[sleep, src]]);
      if (q !== null) sh.getRange(i + 2, 5).setValue(q);
      return;
    }
  }
  sh.appendRow([toDate_(date), steps === null ? '' : Math.round(steps), sleep === null ? '' : sleep, sleep === null ? '' : src, q === null ? '' : q]);
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(5, sh.getLastColumn())).sort({ column: 1, ascending: true });
}

/* ================= RAPORT TYGODNIOWY ================= */
function installReportTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendWeeklyReport').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendWeeklyReport').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(21).nearMinute(0).inTimezone(TZ).create();
  try { SpreadsheetApp.getUi().alert('Raport włączony', 'Mail z podsumowaniem tygodnia pójdzie w każdą niedzielę ok. 21:00 na ' + REPORT_TO + '.', SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
}

function rows_(ss, name, cols) { const sh = ss.getSheetByName(name); return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, cols).getValues() : []; }
function avg_(a) { const b = a.filter(x => typeof x === 'number' && !isNaN(x)); return b.length ? b.reduce((x, y) => x + y, 0) / b.length : null; }
function f1_(n, d) { if (n === null || n === undefined || isNaN(n)) return '–'; return Number(n).toFixed(d === undefined ? 1 : d).replace('.', ','); }

function weekStats_(ss) {
  const now = new Date();
  const todayK = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  const t = toDate_(todayK); const dow = (t.getDay() + 6) % 7;
  const mon = new Date(t.getTime() - dow * 864e5), sun = new Date(mon.getTime() + 6 * 864e5);
  const K = d => Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
  const from = K(mon), to = K(sun), pFrom = K(new Date(mon.getTime() - 7 * 864e5)), pTo = K(new Date(mon.getTime() - 864e5));
  const inW = k => k >= from && k <= to, inP = k => k >= pFrom && k <= pTo;
  // waga
  const W = rows_(ss, SH.WEIGHT, 2).filter(r => r[0]).map(r => ({ k: key_(r[0]), kg: Number(r[1]) }));
  const wNow = avg_(W.filter(x => inW(x.k)).map(x => x.kg)), wPrev = avg_(W.filter(x => inP(x.k)).map(x => x.kg));
  const wLast = W.length ? W[W.length - 1].kg : null;
  // treningi
  const TR = rows_(ss, SH.TRAIN, 8).filter(r => r[0] && inW(key_(r[1])));
  const seSh = ss.getSheetByName(SH.SETS);
  const SE = rows_(ss, SH.SETS, Math.min(11, seSh ? seSh.getMaxColumns() : 10)).filter(r => r[0]);
  const seW = SE.filter(r => inW(key_(r[1])));
  const muscles = {}; seW.forEach(r => { const m = MUSCLE[r[9]] || r[10] || 'Inne'; muscles[m] = (muscles[m] || 0) + 1; });
  const best = {}, bestBefore = {};
  SE.forEach(r => { const k = key_(r[1]); const e = Number(r[7]) || 0; const ex = r[3];
    if (inW(k)) { if (!best[ex] || e > best[ex].e) best[ex] = { e: e, kg: r[5], reps: r[6] }; }
    else if (k < from) bestBefore[ex] = Math.max(bestBefore[ex] || 0, e); });
  const prs = Object.keys(best).filter(ex => bestBefore[ex] && best[ex].e > bestBefore[ex] + 0.01)
    .map(ex => ({ ex: ex, kg: best[ex].kg, reps: best[ex].reps, d: best[ex].e - bestBefore[ex] })).sort((a, b) => b.d - a.d);
  // dieta (tylko dni do dziś)
  const D = rows_(ss, SH.DIET, 3).filter(r => r[0] && inW(key_(r[0])) && key_(r[0]) <= todayK && Number(r[1]) > 0);
  const kcal = avg_(D.map(r => Number(r[1]))), prot = avg_(D.map(r => Number(r[2])));
  // kroki i sen
  const DL = rows_(ss, SH.DAILY, 5).filter(r => r[0] && inW(key_(r[0])));
  const sleepQ = avg_(DL.map(r => r[4] === '' ? NaN : Number(r[4])));
  const steps = avg_(DL.map(r => r[1] === '' ? NaN : Number(r[1]))), sleep = avg_(DL.map(r => r[2] === '' ? NaN : Number(r[2])));
  // pomiary
  const M = rows_(ss, SH.MEAS, 8).filter(r => r[0]);
  // komentarz trenera
  const REP = ss.getSheetByName(SH.REP); let coach = null, coachRow = null;
  if (REP && REP.getLastRow() > 1) REP.getRange(2, 1, REP.getLastRow() - 1, 5).getValues().forEach((r, i) => { if (r[0] && key_(r[0]) === from) { coach = { text: String(r[2] || ''), tips: String(r[3] || '') }; coachRow = i + 2; } });
  return { from: from, to: to, mon: mon, sun: sun, wNow: wNow, wPrev: wPrev, wLast: wLast, wDays: W.filter(x => inW(x.k)).length,
    trainings: TR.map(r => ({ day: r[2], date: key_(r[1]), sets: r[6], vol: r[7], min: r[5] })), sets: seW.length, vol: seW.reduce((a, r) => a + (Number(r[8]) || 0), 0),
    muscles: muscles, prs: prs, kcal: kcal, prot: prot, dietDays: D.length, steps: steps, sleep: sleep, sleepQ: sleepQ, dailyDays: DL.length,
    cardio: cardioRows_(ss).filter(c => inW(c.date)),
    lastMeas: M.length ? M[M.length - 1] : null, firstMeas: M.length ? M[0] : null, coach: coach, coachRow: coachRow };
}

function sendWeeklyReport() {
  return; // 09.12.2026: raport niedzielny wysyła aplikacja trening.ldesk.pl (lib/raport.js); kasowanie po tygodniu za zgodą Łukasza
  const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SSID'));
  const st = weekStats_(ss);
  st.labsDue = labsDue_(ss);
  const html = reportHtml_(st, ss.getUrl());
  const fmt = d => Utilities.formatDate(d, TZ, 'd.MM');
  MailApp.sendEmail({ to: REPORT_TO, subject: 'Żelazny Dziennik · tydzień ' + fmt(st.mon) + ' do ' + fmt(st.sun), htmlBody: html, name: 'Żelazny Dziennik' });
  if (st.coachRow) ss.getSheetByName(SH.REP).getRange(st.coachRow, 5).setValue(new Date());
}

function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function reportHtml_(st, sheetUrl) {
  const NAVY = '#00283D', BLUE = '#0079C2', PINK = '#EE1264', TEAL = '#00B8C7', MUTED = '#5B6770', LINE = '#E3E7EA', BG = '#F5F5F5';
  const font = "font-family:'Source Sans 3','Source Sans Pro',Arial,sans-serif;";
  const fmt = d => Utilities.formatDate(d, TZ, 'd MMM');
  const rate = (st.wNow !== null && st.wPrev !== null) ? st.wNow - st.wPrev : null;
  let rateTxt = 'za mało danych', rateCol = MUTED;
  if (rate !== null) { if (rate < 0.2) { rateTxt = 'za wolno'; rateCol = '#B26B00'; } else if (rate <= 0.35) { rateTxt = 'w celu'; rateCol = BLUE; } else if (rate <= 0.5) { rateTxt = 'szybko'; rateCol = '#B26B00'; } else { rateTxt = 'za szybko'; rateCol = PINK; } }
  const tile = (label, value, sub, col) => '<td width="33%" style="padding:6px;vertical-align:top"><div style="background:#fff;border:1px solid ' + LINE + ';padding:12px 12px 10px">'
    + '<div style="' + font + 'font-size:11px;color:' + MUTED + ';text-transform:uppercase;letter-spacing:.06em;font-weight:700">' + label + '</div>'
    + '<div style="' + font + 'font-size:26px;font-weight:800;color:' + (col || NAVY) + ';line-height:1.2;margin-top:2px">' + value + '</div>'
    + '<div style="' + font + 'font-size:12px;color:' + MUTED + '">' + sub + '</div></div></td>';
  const h3 = t => '<div style="' + font + 'font-size:17px;font-weight:800;color:' + NAVY + ';margin:22px 0 8px">' + t + '</div>';
  let h = '<div style="background:' + BG + ';padding:16px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:' + BG + '"><tr><td style="padding:0 10px">';
  h += '<div style="background:' + NAVY + ';padding:18px 18px 16px;border-bottom:4px solid ' + PINK + '"><div style="' + font + 'color:#B9C7D0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;font-weight:700">Raport tygodnia</div>'
    + '<div style="' + font + 'color:#fff;font-size:24px;font-weight:800;margin-top:2px">Żelazny Dziennik</div><div style="' + font + 'color:#B9C7D0;font-size:14px">' + fmt(st.mon) + ' do ' + fmt(st.sun) + '</div></div>';
  // przypomnienie o badaniach
  if (st.labsDue && st.labsDue.length) {
    const over = st.labsDue.some(x => x.over);
    h += '<div style="background:' + (over ? '#FDE7EF' : '#FFF3DF') + ';border-left:4px solid ' + (over ? PINK : '#B26B00') + ';padding:12px 14px;margin-top:10px;' + font + 'font-size:14px;color:' + NAVY + '">'
      + '<b>Czas na badania krwi.</b> ' + st.labsDue.map(x => esc_(x.n) + ' (' + (x.over ? 'po terminie od ' : 'termin ') + Utilities.formatDate(toDate_(x.due), TZ, 'd.MM') + ')').join(', ')
      + '. Wyniki wrzuć do folderu „Żelazny Dziennik - Badania” i kliknij w apce „Pobierz badania”.</div>';
  }
  // kafle
  h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px"><tr>'
    + tile('Waga śr.', f1_(st.wNow) + ' kg', st.wDays + ' wpisów' + (st.wLast ? ', ostatni ' + f1_(st.wLast) : ''))
    + tile('Tempo', rate === null ? '–' : (rate > 0 ? '+' : '') + f1_(rate, 2) + ' kg', '<span style="color:' + rateCol + ';font-weight:700">' + rateTxt + '</span> · cel 0,2 do 0,35', rateCol)
    + tile('Treningi', st.trainings.length + ' / 5', st.sets + ' serii · ' + f1_(st.vol / 1000) + ' t') + '</tr><tr>'
    + tile('Kalorie śr.', st.kcal === null ? '–' : Math.round(st.kcal), 'cel 3500-3800 · ' + st.dietDays + ' dni')
    + tile('Białko śr.', st.prot === null ? '–' : Math.round(st.prot) + ' g', 'cel 170 g', st.prot !== null && st.prot < 170 ? PINK : NAVY)
    + tile('Kroki · sen', st.steps === null ? '–' : Math.round(st.steps).toLocaleString('pl-PL'), 'sen śr. ' + (st.sleep === null ? '–' : f1_(st.sleep) + ' h')) + '</tr></table>';
  // komentarz trenera
  if (st.coach && st.coach.text) {
    h += h3('Komentarz trenera') + '<div style="background:#fff;border:1px solid ' + LINE + ';border-left:4px solid ' + BLUE + ';padding:14px 16px">'
      + st.coach.text.split(/\n+/).filter(Boolean).map(p => '<p style="' + font + 'font-size:15px;line-height:1.5;color:#1D1D1D;margin:0 0 10px">' + esc_(p) + '</p>').join('');
    const tips = st.coach.tips.split(/\n+/).map(x => x.replace(/^[-•\d.\s]+/, '').trim()).filter(Boolean);
    if (tips.length) h += '<div style="' + font + 'font-size:12px;font-weight:700;color:' + PINK + ';text-transform:uppercase;letter-spacing:.06em;margin:4px 0 6px">Na ten tydzień</div>'
      + tips.map(x => '<div style="' + font + 'font-size:15px;line-height:1.45;color:' + NAVY + ';padding:6px 0;border-top:1px solid ' + LINE + '">→ ' + esc_(x) + '</div>').join('');
    h += '</div>';
  }
  // treningi
  h += h3('Treningi');
  if (st.trainings.length) h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ' + LINE + '">'
    + st.trainings.map(t => '<tr><td style="' + font + 'padding:9px 12px;border-bottom:1px solid ' + LINE + ';font-weight:700;color:' + NAVY + '">' + esc_(t.day) + '</td><td style="' + font + 'padding:9px 12px;border-bottom:1px solid ' + LINE + ';color:' + MUTED + '">' + Utilities.formatDate(toDate_(t.date), TZ, 'EEE d.MM') + '</td><td style="' + font + 'padding:9px 12px;border-bottom:1px solid ' + LINE + ';text-align:right;color:#1D1D1D">' + t.sets + ' serii · ' + t.min + ' min</td></tr>').join('') + '</table>';
  else h += '<div style="' + font + 'color:' + MUTED + ';background:#fff;border:1px dashed ' + LINE + ';padding:12px">Brak zapisanych treningów w tym tygodniu.</div>';
  // cardio
  if (st.cardio && st.cardio.length) {
    const km = st.cardio.reduce((a, c) => a + (Number(c.km) || 0), 0), mn = st.cardio.reduce((a, c) => a + (Number(c.min) || 0), 0);
    h += h3('Cardio · ' + st.cardio.length + ' ' + (st.cardio.length === 1 ? 'sesja' : 'sesje') + (km ? ' · ' + f1_(km) + ' km' : '') + ' · ' + Math.round(mn) + ' min')
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid ' + LINE + '">'
      + st.cardio.map(c => '<tr><td style="' + font + 'padding:9px 12px;border-bottom:1px solid ' + LINE + ';font-weight:700;color:' + NAVY + '">' + esc_(c.type) + '</td><td style="' + font + 'padding:9px 12px;border-bottom:1px solid ' + LINE + ';color:' + MUTED + '">' + Utilities.formatDate(toDate_(c.date), TZ, 'EEE d.MM') + '</td><td style="' + font + 'padding:9px 12px;border-bottom:1px solid ' + LINE + ';text-align:right;color:#1D1D1D">' + (c.km ? f1_(Number(c.km)) + ' km · ' : '') + Math.round(c.min) + ' min</td></tr>').join('') + '</table>';
  }
  // partie
  const order = ['Klatka', 'Plecy', 'Barki', 'Biceps', 'Triceps', 'Nogi'];
  const maxM = Math.max(1, ...order.map(m => st.muscles[m] || 0));
  if (st.sets) h += h3('Serie na partie') + '<div style="background:#fff;border:1px solid ' + LINE + ';padding:10px 14px">' + order.map(m => { const n = st.muscles[m] || 0; const col = (m === 'Biceps' || m === 'Triceps') ? PINK : BLUE;
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:5px 0"><tr><td width="80" style="' + font + 'font-size:13px;color:' + NAVY + ';font-weight:700">' + m + '</td><td><div style="background:' + BG + ';height:10px"><div style="background:' + col + ';height:10px;width:' + Math.round(n / maxM * 100) + '%"></div></div></td><td width="36" style="' + font + 'font-size:13px;text-align:right;color:#1D1D1D">' + n + '</td></tr></table>'; }).join('')
    + '<div style="' + font + 'font-size:12px;color:' + MUTED + ';margin-top:4px">Priorytet bloku: ramiona (różowe), cel ok. 14 serii tygodniowo na biceps i triceps.</div></div>';
  // rekordy
  if (st.prs.length) h += h3('Rekordy tygodnia') + '<div style="background:#fff;border:1px solid ' + LINE + ';padding:4px 14px">' + st.prs.slice(0, 6).map(p => '<div style="' + font + 'font-size:15px;padding:8px 0;border-bottom:1px solid ' + LINE + '"><b style="color:' + NAVY + '">' + esc_(p.ex) + '</b> · ' + f1_(p.kg) + ' kg × ' + p.reps + ' <span style="color:' + TEAL + ';font-weight:700">+' + f1_(p.d) + ' kg e1RM</span></div>').join('') + '</div>';
  // pomiary
  if (st.lastMeas) { const L = st.lastMeas, F = st.firstMeas; const nm = ['Ramię', 'Przedramię', 'Klatka', 'Talia', 'Udo', 'Łydka'];
    h += h3('Ostatnie pomiary · ' + Utilities.formatDate(L[0], TZ, 'd.MM')) + '<div style="background:#fff;border:1px solid ' + LINE + ';padding:10px 14px;' + font + 'font-size:14px;color:#1D1D1D">'
      + nm.map((n, i) => L[i + 1] === '' ? '' : n + ' <b>' + f1_(Number(L[i + 1])) + '</b>' + (F && F[i + 1] !== '' && F !== L ? ' <span style="color:' + MUTED + '">(' + ((L[i + 1] - F[i + 1]) >= 0 ? '+' : '') + f1_(L[i + 1] - F[i + 1]) + ')</span>' : '')).filter(Boolean).join(' · ') + '</div>'; }
  h += '<div style="text-align:center;margin:24px 0 8px"><a href="' + APP_URL + '" style="' + font + 'display:inline-block;background:' + NAVY + ';color:#fff;text-decoration:none;font-weight:700;padding:12px 26px;border-radius:999px">Otwórz apkę</a></div>'
    + '<div style="' + font + 'text-align:center;font-size:12px;color:' + MUTED + '"><a href="' + sheetUrl + '" style="color:' + BLUE + '">Arkusz z danymi</a> · raport wysyła się w każdą niedzielę</div>';
  h += '</td></tr></table></div>';
  return h;
}

/* ================= BADANIA (wyniki z folderu na Dysku) ================= */
// Wyniki (PDF lub zdjęcie) wrzucasz do folderu, a apka przyciskiem „Pobierz badania” każe je odczytać.
const LAB_FOLDER_ID = '1dOgnkqM5IOa_v8cAQup33SJmkBnL5RYB';
const LAB_PANEL = [
  { g: 'morfologia', n: 'Morfologia', m: 6 }, { g: 'lipidogram', n: 'Lipidogram', m: 6 }, { g: 'glukoza', n: 'Glukoza', m: 6 },
  { g: 'watroba', n: 'Wątroba', m: 6 }, { g: 'nerki', n: 'Nerki', m: 6 }, { g: 'tarczyca', n: 'TSH', m: 6 },
  { g: 'witamina_d', n: 'Witamina D', m: 6 }, { g: 'zelazo', n: 'Ferrytyna', m: 6 }, { g: 'mocz', n: 'Badanie moczu', m: 6 },
  { g: 'hormony', n: 'Testosteron i wolny testosteron', m: 6 },
  { g: 'hba1c', n: 'HbA1c', m: 12 }, { g: 'crp', n: 'CRP', m: 12 }
];
const LAB_GROUPS = LAB_PANEL.map(x => x.g).concat(['inne']);

function connectLabFolder() {
  const f = DriveApp.getFolderById(LAB_FOLDER_ID);
  labSheets_(SpreadsheetApp.getActiveSpreadsheet());
  try { SpreadsheetApp.getUi().alert('Folder połączony', 'Folder „' + f.getName() + '” jest gotowy. Wrzucaj tam wyniki, a w apce klikaj „Pobierz badania”.', SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
}

function labSheets_(ss) {
  if (!ss.getSheetByName(SH.LAB)) dataSheet_(ss, SH.LAB, ['Data', 'Grupa', 'Kod', 'Parametr', 'Wynik', 'Jednostka', 'Norma od', 'Norma do', 'Poza normą', 'Plik', 'Dodano'],
    [100, 100, 90, 240, 80, 90, 80, 80, 85, 220, 130], { A: 'd mmm yyyy', K: 'd mmm yyyy HH:mm' });
  if (!ss.getSheetByName(SH.LABN)) dataSheet_(ss, SH.LABN, ['Data', 'Plik', 'Laboratorium', 'Komentarz', 'Dodano'], [100, 220, 160, 620, 130], { A: 'd mmm yyyy', E: 'd mmm yyyy HH:mm' });
  ss.getSheetByName(SH.LABN).getRange('D2:D').setWrap(true).setVerticalAlignment('top');
}

function subfolder_(parent, name) { const it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }

function processLabFolder() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { ok: false, error: 'Odczyt już trwa, spróbuj za chwilę.' };
  const t0 = Date.now(), done = [], bad = [];
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SSID'));
    labSheets_(ss);
    const folder = DriveApp.getFolderById(LAB_FOLDER_ID);
    const okF = subfolder_(folder, 'Przetworzone'), badF = subfolder_(folder, 'Nieodczytane');
    const OK_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const it = folder.getFiles();
    while (it.hasNext()) {
      if (Date.now() - t0 > 4.5 * 60000) break;
      const f = it.next(), mime = f.getMimeType(), name = f.getName();
      if (OK_TYPES.indexOf(mime) < 0) { f.moveTo(badF); bad.push(name + ': nieobsługiwany format (wrzuć PDF albo JPG)'); continue; }
      if (mime !== 'application/pdf' && f.getSize() > 5 * 1024 * 1024) { f.moveTo(badF); bad.push(name + ': zdjęcie większe niż 5 MB'); continue; }
      const r = labExtract_(ss, f.getBlob(), mime);
      if (!r.ok) { bad.push(name + ': ' + r.error); if (r.final) f.moveTo(badF); continue; }
      labSave_(ss, r, name);
      f.moveTo(okF);
      done.push({ file: name, date: r.date, n: r.results.length });
    }
    return { ok: true, done: done, bad: bad };
  } finally { lock.releaseLock(); }
}

function labExtract_(ss, blob, mime) {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, error: 'brak klucza API Claude' };
  const model = props.getProperty('CLAUDE_MODEL') || 'claude-sonnet-5-5';
  // ostatnie wartości do porównania
  const last = {};
  rows_(ss, SH.LAB, 6).forEach(r => { if (r[0] && r[2]) last[r[2]] = key_(r[0]) + ': ' + r[4] + ' ' + r[5]; });
  const prev = Object.keys(last).slice(0, 80).map(k => k + ' ' + last[k]).join('\n');
  const tool = {
    name: 'zapisz_wyniki', description: 'Zapisuje wszystkie wyniki z dokumentu badań laboratoryjnych.',
    input_schema: { type: 'object', properties: {
      date: { type: 'string', description: 'Data pobrania materiału, YYYY-MM-DD' },
      lab: { type: 'string', description: 'Nazwa laboratorium, jeśli widoczna' },
      results: { type: 'array', items: { type: 'object', properties: {
        group: { type: 'string', enum: LAB_GROUPS },
        code: { type: 'string', description: 'Krótki standardowy kod, np. WBC, HGB, PLT, CHOL, LDL, HDL, TG, GLU, ALT, AST, GGTP, KREA, EGFR, MOCZNIK, KWAS_MOCZ, TSH, FT4, WIT_D, FERR, FE, HBA1C, TESTO (całkowity), FTESTO (wolny), SHBG, CRP, CK; dla moczu prefiks MOCZ_, np. MOCZ_BIALKO' },
        name: { type: 'string', description: 'Polska nazwa parametru jak na wyniku' },
        value: { type: 'string', description: 'Wynik dokładnie jak na dokumencie, liczba z kropką albo tekst (np. ujemny)' },
        unit: { type: 'string' },
        ref_low: { type: 'number', description: 'Dolna granica normy, jeśli podana' },
        ref_high: { type: 'number', description: 'Górna granica normy, jeśli podana' },
        abnormal: { type: 'boolean', description: 'Czy wynik jest poza normą' }
      }, required: ['group', 'code', 'name', 'value', 'abnormal'] } },
      comment: { type: 'string', description: 'Komentarz po polsku, 3 do 6 zdań' }
    }, required: ['date', 'results', 'comment'] }
  };
  const system = 'Odczytujesz polskie wyniki badań laboratoryjnych. Przepisz WSZYSTKIE parametry z dokumentu, z wartościami, jednostkami i normami dokładnie jak na wyniku. ' +
    'Grupy: morfologia (pełna morfologia z rozmazem), lipidogram, glukoza, watroba (ALT, AST, GGTP, bilirubina, ALP), nerki (kreatynina, eGFR, mocznik, kwas moczowy, cystatyna), tarczyca (TSH, FT3, FT4), witamina_d, zelazo (ferrytyna, żelazo), mocz (badanie ogólne moczu), hba1c, hormony (testosteron, SHBG, estradiol, prolaktyna), crp, inne. ' +
    'Osoba: mężczyzna trenujący siłowo kilka razy w tygodniu, faza budowania masy, dieta 3500-3800 kcal (catering 3500 + dodatki) i ok. 170 g białka dziennie. ' +
    'Komentarz: krótko i rzeczowo, bez straszenia. Wymień wyniki poza normą i co mogą oznaczać w kontekście treningu i diety (np. ciężki trening 1 do 2 dni przed badaniem podnosi AST, ALT, CK i kreatyninę, dużo białka podnosi mocznik). ' +
    'Porównaj z poprzednimi wynikami, jeśli są. Napisz, z czym warto iść do lekarza. Nie stawiaj diagnoz. ' +
    'Zawsze odpowiadaj wyłącznie wywołaniem narzędzia zapisz_wyniki. Jeśli to nie są wyniki badań, zwróć pustą listę results i wyjaśnij w comment.';
  const src = { type: 'base64', media_type: mime, data: Utilities.base64Encode(blob.getBytes()) };
  const content = [mime === 'application/pdf' ? { type: 'document', source: src } : { type: 'image', source: src },
    { type: 'text', text: 'Odczytaj te wyniki.' + (prev ? '\n\nPoprzednie wyniki (kod, data, wynik):\n' + prev : '') }];
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: model, max_tokens: 8000, system: system, tools: [tool], tool_choice: { type: 'auto' }, messages: [{ role: 'user', content: content }] })
  });
  const code = res.getResponseCode();
  let j = {}; try { j = JSON.parse(res.getContentText()); } catch (err) {}
  if (code !== 200) return { ok: false, final: code === 400, error: 'Claude API: ' + ((j.error && j.error.message) || ('błąd ' + code)) };
  let tu = (j.content || []).filter(c => c.type === 'tool_use')[0];
  if (!tu) { const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n'); const m = txt.match(/\{[\s\S]*\}/); try { if (m) tu = { input: JSON.parse(m[0]) }; } catch (err) {} }
  const inp = tu && tu.input;
  if (!inp || !inp.results || !inp.results.length) return { ok: false, final: true, error: (inp && inp.comment) || 'nie znalazłem wyników badań w pliku' };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(inp.date || '') ? inp.date : Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return { ok: true, date: date, lab: String(inp.lab || ''), comment: String(inp.comment || ''), results: inp.results };
}

function labSave_(ss, r, file) {
  const sh = ss.getSheetByName(SH.LAB), now = new Date();
  const codes = {}; r.results.forEach(x => { codes[String(x.code || '').toUpperCase()] = 1; });
  if (sh.getLastRow() > 1) { const v = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
    for (let i = v.length - 1; i >= 0; i--) if (key_(v[i][0]) === r.date && codes[String(v[i][2])]) sh.deleteRow(i + 2); }
  const num = v => (v === undefined || v === null || v === '' || isNaN(Number(v))) ? '' : Number(v);
  const rows = r.results.map(x => [toDate_(r.date), LAB_GROUPS.indexOf(x.group) >= 0 ? x.group : 'inne', String(x.code || '').toUpperCase(), String(x.name || ''),
    isNaN(Number(String(x.value).replace(',', '.'))) ? String(x.value) : Number(String(x.value).replace(',', '.')), String(x.unit || ''), num(x.ref_low), num(x.ref_high), x.abnormal ? 'TAK' : '', file, now]);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, 11).sort([{ column: 1, ascending: true }, { column: 2, ascending: true }]);
  ss.getSheetByName(SH.LABN).appendRow([toDate_(r.date), file, r.lab, r.comment, now]);
}

function labsData_(ss) {
  const labs = rows_(ss, SH.LAB, 9).filter(r => r[0] && r[2]).map(r => ({ date: key_(r[0]), group: r[1], code: r[2], name: r[3], value: r[4], unit: r[5], lo: r[6] === '' ? null : r[6], hi: r[7] === '' ? null : r[7], abn: r[8] === 'TAK' }));
  const labNotes = rows_(ss, SH.LABN, 4).filter(r => r[0]).map(r => ({ date: key_(r[0]), file: r[1], lab: r[2], text: r[3] }));
  return { labs: labs, labNotes: labNotes, labFolder: 'https://drive.google.com/drive/folders/' + LAB_FOLDER_ID };
}

function labsDue_(ss) {
  const last = {}; rows_(ss, SH.LAB, 2).forEach(r => { if (r[0]) { const k = key_(r[0]); if (!last[r[1]] || k > last[r[1]]) last[r[1]] = k; } });
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), soon = Utilities.formatDate(new Date(Date.now() + 14 * 864e5), TZ, 'yyyy-MM-dd');
  return LAB_PANEL.filter(p => last[p.g]).map(p => { const d = toDate_(last[p.g]); d.setMonth(d.getMonth() + p.m); const due = Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); return { n: p.n, due: due, over: due < today }; })
    .filter(x => x.due <= soon);
}

/* ================= ZADANIA Z KALENDARZA ================= */
// Wpisy z (ukrytego) kalendarza „Zadania” trafiają o swojej godzinie na listę „zadania” w Google Tasks.
// Całodniowe wpadają rano (od 7:00). Wymaga usługi Tasks API (Usługi → Tasks). Wyzwalacz co 5 min: uruchom raz zadaniaUstaw.
const TASKS_CAL = 'Zadania', TASKS_LIST = 'zadania', TASKS_ALLDAY_HOUR = 7;
function zadaniaZKalendarza() {
  return; // 09.12.2026: wyłączone (kalendarz „Zadania” nieużywany, zadania w Notatkach). Wyzwalacz do usunięcia po tygodniu.
  const cal = CalendarApp.getCalendarsByName(TASKS_CAL)[0];
  if (!cal) return;
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty('TASKS_DONE') || '{}');
  const now = new Date(), from = new Date(now.getTime() - 864e5);
  const listId = zadaniaListaId_();
  if (!listId) return;
  cal.getEvents(from, now).concat(cal.getEventsForDay(now)).forEach(ev => {
    const allDay = ev.isAllDayEvent();
    const start = ev.getStartTime();
    if (allDay) {
      if (Utilities.formatDate(start, TZ, 'yyyy-MM-dd') !== Utilities.formatDate(now, TZ, 'yyyy-MM-dd')) return;
      if (Number(Utilities.formatDate(now, TZ, 'H')) < TASKS_ALLDAY_HOUR) return;
    } else if (start > now) return;
    const key = ev.getId() + '|' + Utilities.formatDate(start, TZ, 'yyyy-MM-dd HH:mm');
    if (done[key]) return;
    Tasks.Tasks.insert({ title: ev.getTitle(), notes: ev.getDescription() || '' }, listId);
    done[key] = now.getTime();
  });
  // porządki: pamiętamy tylko ostatnie 3 dni
  Object.keys(done).forEach(k => { if (now.getTime() - done[k] > 3 * 864e5) delete done[k]; });
  props.setProperty('TASKS_DONE', JSON.stringify(done));
}
function zadaniaListaId_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('TASKS_LIST_ID');
  if (id) return id;
  const l = (Tasks.Tasklists.list().items || []).filter(x => String(x.title).toLowerCase() === TASKS_LIST)[0];
  if (l) { props.setProperty('TASKS_LIST_ID', l.id); return l.id; }
  return null;
}
// Uruchom raz z edytora: zakłada wyzwalacz co 5 min i oznacza dzisiejsze, już minione wpisy jako obsłużone (bez dublowania).
function zadaniaUstaw() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'zadaniaZKalendarza').forEach(t => ScriptApp.deleteTrigger(t));
  const cal = CalendarApp.getCalendarsByName(TASKS_CAL)[0], now = new Date(), done = {};
  if (cal) cal.getEvents(new Date(now.getTime() - 864e5), now).forEach(ev => { done[ev.getId() + '|' + Utilities.formatDate(ev.getStartTime(), TZ, 'yyyy-MM-dd HH:mm')] = now.getTime(); });
  PropertiesService.getScriptProperties().setProperty('TASKS_DONE', JSON.stringify(done));
  ScriptApp.newTrigger('zadaniaZKalendarza').timeBased().everyMinutes(5).create();
  Logger.log('lista: ' + zadaniaListaId_() + ', obsłużone: ' + Object.keys(done).length);
}
