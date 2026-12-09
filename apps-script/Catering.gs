/* ================= CATERING KUCHNIA VIKINGA ================= */
// Osobny plik (09.12.2026, zamiast scenariusza Make 8119069): w pn i czw ok. 6:17 loguje się do panelu Kuchni Vikinga,
// czyta menu aktywnych zamówień na dziś…+7 dni i zapisuje je w zakładce cateringu (saveCatering_ z Kod.gs).
// Dane logowania tylko we właściwościach skryptu (Ustawienia projektu → Właściwości skryptu): KV_EMAIL, KV_HASLO.
// Uruchom raz z edytora: cateringUstaw (wyzwalacze pn i czw + pierwszy przebieg). Test bez zapisu: cateringPodglad.

const KV_URL = 'https://panel.kuchniavikinga.pl/api';
const KV_TO = 'glowadzkilukasz@gmail.com';

function kvKlient_() {
  const jar = {};
  const zapisz = r => {
    const h = r.getAllHeaders()['Set-Cookie'];
    [].concat(h || []).forEach(c => { const m = String(c).match(/^([^=;\s]+)=([^;]*)/); if (m) jar[m[1]] = m[2]; });
  };
  const naglowki = () => {
    const h = { 'X-Launcher-Type': 'BROWSER_PANEL', Cookie: Object.keys(jar).map(k => k + '=' + jar[k]).join('; ') };
    if (jar['XSRF-TOKEN']) h['X-XSRF-TOKEN'] = decodeURIComponent(jar['XSRF-TOKEN']);
    return h;
  };
  const wolaj = (sciezka, opcje) => {
    const r = UrlFetchApp.fetch(KV_URL + sciezka, Object.assign({ headers: naglowki(), muteHttpExceptions: true, followRedirects: false }, opcje || {}));
    zapisz(r);
    return r;
  };
  return { wolaj: wolaj };
}

function kvMenu_() {
  const p = PropertiesService.getScriptProperties();
  const email = p.getProperty('KV_EMAIL'), haslo = p.getProperty('KV_HASLO');
  if (!email || !haslo) throw new Error('Brak KV_EMAIL albo KV_HASLO we właściwościach skryptu');
  const kv = kvKlient_();
  kv.wolaj('/open/feature-flags');
  const login = kv.wolaj('/auth/login', { method: 'post', payload: { username: email, password: haslo } });
  if (login.getResponseCode() >= 400) throw new Error('Logowanie: HTTP ' + login.getResponseCode());
  const get = s => {
    const r = kv.wolaj(s);
    if (r.getResponseCode() !== 200) throw new Error(s + ': HTTP ' + r.getResponseCode());
    return JSON.parse(r.getContentText());
  };
  const dzien = d => Utilities.formatDate(new Date(d), TZ, 'yyyy-MM-dd');
  const od = dzien(new Date()), doDnia = dzien(Date.now() + 7 * 864e5);
  const r1 = v => Math.round((Number(v) || 0) * 10) / 10;
  const dni = [];
  (get('/company/customer/order/active-ids') || []).forEach(id => {
    const zam = get('/company/customer/order/' + id);
    const dieta = [zam.diet && zam.diet.dietName, zam.diet && zam.diet.calories ? zam.diet.calories + ' kcal' : ''].filter(Boolean).join(', ') || null;
    (zam.deliveries || []).forEach(dl => {
      const data = dzien(dl.date);
      if (data < od || data > doDnia || String(dl.deleted) === 'true') return;
      const menu = get('/company/general/menus/delivery/' + dl.deliveryId + '/new');
      const meals = ((menu && menu.deliveryMenuMeal) || [])
        .filter(x => (Number(x.amount) || 0) > 0)
        .sort((a, b) => (a.mealPriority || 0) - (b.mealPriority || 0))
        .map(x => { const n = x.nutrition || {}; return { meal: String(x.mealName || '').toUpperCase(), name: x.menuMealName, kcal: r1(n.calories), p: r1(n.protein), c: r1(n.carbohydrate), f: r1(n.fat) }; });
      if (meals.length) dni.push({ date: data, diet: dieta, meals: meals });
    });
  });
  return dni;
}

function cateringKV() {
  const p = PropertiesService.getScriptProperties();
  try {
    const dni = kvMenu_();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try { dni.forEach(d => saveCatering_(ss, d)); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
    p.deleteProperty('KV_BLAD');
    console.log('catering: ' + dni.map(d => d.date + ' ' + d.meals.length + ' posiłków').join(', '));
  } catch (e) {
    console.log('catering: błąd ' + e.message);
    // jeden mail na awarię (do pierwszego udanego przebiegu)
    if (!p.getProperty('KV_BLAD')) {
      p.setProperty('KV_BLAD', String(Date.now()));
      MailApp.sendEmail({ to: KV_TO, subject: 'Żelazny Dziennik: catering KV nie zaczytany', body: 'Nie udało się zaczytać menu Kuchni Vikinga.\nBłąd: ' + e.message + '\n\nNapisz do Claude: sprawdź catering KV (Apps Script, Catering.gs).', name: 'Żelazny Dziennik' });
    }
    throw e;
  }
}

// Podgląd bez zapisu (dziennik wykonania)
function cateringPodglad() {
  kvMenu_().forEach(d => console.log(d.date + ': ' + d.meals.length + ' posiłków, ' + Math.round(d.meals.reduce((a, m) => a + m.kcal, 0)) + ' kcal'));
}

function cateringUstaw() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'cateringKV').forEach(t => ScriptApp.deleteTrigger(t));
  [ScriptApp.WeekDay.MONDAY, ScriptApp.WeekDay.THURSDAY].forEach(d =>
    ScriptApp.newTrigger('cateringKV').timeBased().onWeekDay(d).atHour(6).nearMinute(17).inTimezone(TZ).create());
  cateringKV();
}
