// Migracje bazy: każda raz, w kolejności, przy starcie. Nowe dopisujemy na końcu, istniejących nie zmieniamy.
// Tabele odpowiadają zakładkom dawnego arkusza „Żelazny Dziennik”.
const D = "DECIMAL(8,2) NULL";
const MIGRATIONS = [
  {
    id: "001_poczatek",
    sql: [
      `CREATE TABLE settings (k VARCHAR(100) PRIMARY KEY, v MEDIUMTEXT NULL)`,
      `CREATE TABLE errors (id INT AUTO_INCREMENT PRIMARY KEY, zrodlo VARCHAR(60) NOT NULL, tresc TEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE treningi (id VARCHAR(40) PRIMARY KEY, data DATE NOT NULL, dzien VARCHAR(40) NOT NULL DEFAULT '', day_id VARCHAR(40) NULL,
        start_ms BIGINT NOT NULL, end_ms BIGINT NOT NULL, wejscie_ms BIGINT NULL, wyjscie_ms BIGINT NULL, pierwsza_ms BIGINT NULL, silownia VARCHAR(60) NOT NULL DEFAULT '', KEY (data))`,
      `CREATE TABLE serie (id INT AUTO_INCREMENT PRIMARY KEY, trening_id VARCHAR(40) NOT NULL, data DATE NOT NULL, dzien VARCHAR(40) NOT NULL DEFAULT '',
        cw VARCHAR(150) NOT NULL DEFAULT '', nr INT NOT NULL DEFAULT 1, kg ${D}, powt INT NULL, ex_id VARCHAR(60) NOT NULL DEFAULT '', partia VARCHAR(40) NOT NULL DEFAULT '', KEY (trening_id), KEY (data))`,
      `CREATE TABLE waga (data DATE PRIMARY KEY, kg DECIMAL(6,2) NOT NULL)`,
      `CREATE TABLE pomiary (data DATE PRIMARY KEY, arm ${D}, forearm ${D}, chest ${D}, waist ${D}, thigh ${D}, calf ${D}, bf ${D})`,
      `CREATE TABLE catering (data DATE NOT NULL, posilek VARCHAR(60) NOT NULL, nazwa VARCHAR(400) NOT NULL DEFAULT '', kcal ${D}, p ${D}, c ${D}, f ${D},
        zjedzone TINYINT NOT NULL DEFAULT 1, dieta VARCHAR(120) NOT NULL DEFAULT '', PRIMARY KEY (data, posilek))`,
      `CREATE TABLE jedzenie (id VARCHAR(40) PRIMARY KEY, data DATE NOT NULL, czas_ms BIGINT NULL, zrodlo VARCHAR(60) NOT NULL DEFAULT '', nazwa VARCHAR(300) NOT NULL DEFAULT '',
        ilosc VARCHAR(60) NOT NULL DEFAULT '', kcal ${D}, p ${D}, c ${D}, f ${D}, ean VARCHAR(20) NOT NULL DEFAULT '', KEY (data))`,
      `CREATE TABLE codziennie (data DATE PRIMARY KEY, kroki INT NULL, sen DECIMAL(5,2) NULL, sen_zrodlo VARCHAR(20) NOT NULL DEFAULT '', ocena TINYINT NULL,
        polozyl VARCHAR(16) NOT NULL DEFAULT '', wstal VARCHAR(16) NOT NULL DEFAULT '')`,
      `CREATE TABLE cardio (id VARCHAR(40) PRIMARY KEY, data DATE NOT NULL, rodzaj VARCHAR(60) NOT NULL DEFAULT 'Inne', km ${D}, min ${D}, KEY (data))`,
      `CREATE TABLE produkty (ean VARCHAR(20) PRIMARY KEY, nazwa VARCHAR(200) NOT NULL DEFAULT '', kcal ${D}, p ${D}, c ${D}, f ${D}, opak ${D}, porcja ${D},
        zrodlo VARCHAR(60) NOT NULL DEFAULT '', updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE badania (id INT AUTO_INCREMENT PRIMARY KEY, data DATE NOT NULL, grupa VARCHAR(30) NOT NULL DEFAULT 'inne', kod VARCHAR(40) NOT NULL DEFAULT '',
        nazwa VARCHAR(200) NOT NULL DEFAULT '', wynik VARCHAR(60) NOT NULL DEFAULT '', jedn VARCHAR(40) NOT NULL DEFAULT '', lo ${D}, hi ${D}, poza TINYINT NOT NULL DEFAULT 0, plik VARCHAR(250) NOT NULL DEFAULT '', KEY (data))`,
      `CREATE TABLE badania_opis (id INT AUTO_INCREMENT PRIMARY KEY, data DATE NOT NULL, plik VARCHAR(250) NOT NULL DEFAULT '', lab VARCHAR(150) NOT NULL DEFAULT '', tekst TEXT NULL)`,
      `CREATE TABLE silownia (t_ms BIGINT PRIMARY KEY, zdarzenie ENUM('in','out') NOT NULL, nazwa VARCHAR(60) NOT NULL DEFAULT '')`,
      // usunięte w apce (waga, pomiar, posiłek, cardio): synchronizacja z arkusza ich nie przywraca
      `CREATE TABLE usuniete (rodzaj VARCHAR(20) NOT NULL, klucz VARCHAR(60) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (rodzaj, klucz))`,
      // kopia zmian do arkusza Google na czas przejścia (Raport trenera, raport niedzielny)
      `CREATE TABLE lustro (id INT AUTO_INCREMENT PRIMARY KEY, items MEDIUMTEXT NOT NULL, proby INT NOT NULL DEFAULT 0, blad VARCHAR(500) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    ],
  },
  {
    // komentarz trenera do raportu niedzielnego (dawna zakładka Raporty), zapis przez łącznik Claude /api/mcp
    id: "002_raporty",
    sql: [
      `CREATE TABLE raporty (tydzien DATE PRIMARY KEY, wpis DATETIME NULL, komentarz MEDIUMTEXT NULL, zalecenia MEDIUMTEXT NULL, wyslano DATETIME NULL)`,
    ],
  },
  {
    // oryginały wyników badań wgranych w apce (zdjęcie albo PDF)
    id: "003_badania_pliki",
    sql: [
      `CREATE TABLE badania_pliki (id INT AUTO_INCREMENT PRIMARY KEY, nazwa VARCHAR(250) NOT NULL DEFAULT '', typ VARCHAR(60) NOT NULL DEFAULT '', data DATE NULL, dane LONGBLOB NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    ],
  },
];

export async function runMigrations(pool) {
  await pool.query("CREATE TABLE IF NOT EXISTS schema_migrations (id VARCHAR(100) PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  const conn = await pool.getConnection();
  try {
    const [[lock]] = await conn.query("SELECT GET_LOCK('trening_migrations', 30) AS l");
    if (!lock.l) throw new Error("Nie udało się zablokować migracji");
    const [done] = await conn.query("SELECT id FROM schema_migrations");
    const applied = new Set(done.map((r) => r.id));
    for (const m of MIGRATIONS) {
      if (applied.has(m.id)) continue;
      for (const stmt of m.sql) await conn.query(stmt);
      if (m.run) await m.run(conn);
      await conn.query("INSERT INTO schema_migrations (id) VALUES (?)", [m.id]);
    }
  } finally {
    await conn.query("SELECT RELEASE_LOCK('trening_migrations')").catch(() => {});
    conn.release();
  }
}
