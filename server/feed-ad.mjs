// The demo panel and the local site may share just this slot, never their user tables.
export function feedAdStore(db, env, sandbox, check, str) {
  const shared = sandbox && env.HR_DEMO_ADS === "1";
  if (shared) db.exec("ATTACH DATABASE 'var/demo-ads.sqlite' AS demo_ads");
  const table = shared ? "demo_ads.feed_ad" : "main.feed_ad";
  db.exec(`CREATE TABLE IF NOT EXISTS ${table} (
    id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, content TEXT NOT NULL
  )`);
  if (shared)
    db.prepare(`INSERT OR IGNORE INTO ${table} VALUES(1,1,?)`).run(
      JSON.stringify({
        advertiser: "HRmeet",
        title: "Найдите работу в своём ритме",
        description: "Сравните зарплаты и условия работы в вашем городе.",
        link: "/#/vacancies",
        button: "Смотреть вакансии",
        theme: "lime",
        active: true,
      }),
    );
  const read = db.prepare(`SELECT revision,content FROM ${table} WHERE id=1`);
  function current() {
    const row = read.get();
    return row
      ? { ...JSON.parse(row.content), revision: row.revision }
      : { revision: 0, active: false };
  }
  function save(b) {
    const link = str(b.link, 1024);
    let valid = /^\/#\/(vacancies|resume\/new|companies|vacancy\/\d+)$/.test(
      link,
    );
    if (/^https:\/\//i.test(link) && URL.canParse(link)) {
      const url = new URL(link);
      valid = url.protocol === "https:" && !url.username && !url.password;
    }
    check(valid, 400, "Укажите HTTPS-ссылку или путь /#/vacancies.");
    check(
      typeof b.active === "boolean" &&
        ["lime", "dark", "sky"].includes(b.theme),
    );
    const content = {
      advertiser: str(b.advertiser, 60),
      title: str(b.title, 70),
      description: str(b.description, 160),
      button: str(b.button, 32),
      link,
      theme: b.theme,
      active: b.active,
    };
    check(
      b.revision === current().revision,
      409,
      "Баннер уже изменён. Обновите страницу.",
    );
    db.prepare(
      `INSERT INTO ${table} VALUES(1,1,?) ON CONFLICT(id) DO UPDATE SET revision=revision+1,content=excluded.content`,
    ).run(JSON.stringify(content));
    return current();
  }
  return {
    current,
    save,
    version: () =>
      shared
        ? db.prepare("PRAGMA demo_ads.data_version").get().data_version
        : 0,
  };
}
