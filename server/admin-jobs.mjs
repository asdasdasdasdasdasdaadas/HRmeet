import {workplace} from "../workplace.js";
import { randomUUID } from "node:crypto";
import { formats, experiences, contracts, tests } from "../data.js";
import { duplicatesOpenVacancy } from "../vacancyIdentity.js";

export function adminJobs({
  db,
  get,
  all,
  run,
  check,
  str,
  num,
  allowed,
  publish,
  rules,
}) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS admin_jobs(job INTEGER PRIMARY KEY REFERENCES vacancies(id) ON DELETE CASCADE)",
  );
  const companies = () =>
    all(`SELECT c.owner,c.name FROM companies c JOIN proofs p ON p.owner=c.owner
    JOIN accounts a ON a.id=c.owner WHERE a.employer=1 AND p.status='Подтверждена' ORDER BY c.name`);
  function existing(id, revision) {
    check(Number.isSafeInteger(id) && id >= 0);
    const row = get(
      "SELECT v.* FROM vacancies v JOIN admin_jobs a ON a.job=v.id WHERE v.id=?",
      id,
    );
    check(row, 404, "Вакансия не найдена");
    const job = JSON.parse(row.data);
    check(
      !job.blocked && job.revision === revision,
      409,
      "Вакансия изменилась или заблокирована. Обновите список.",
    );
    return { row, job };
  }
  function options(b) {
    const entry = b.id == null ? null : existing(b.id, b.revision);
    return {
      companies: companies(),
      formats,
      experiences,
      contracts,
      tests,
      job: entry?.job,
      owner: entry?.row.owner,
    };
  }
  function unique(j, id) {
    for (const row of all(
      "SELECT data FROM vacancies WHERE closed=0 AND id<>? AND ru_lower(trim(json_extract(data,'$.company')))=ru_lower(?)",
      id,
      j.company,
    )) {
      const other = JSON.parse(row.data);
      check(
        !duplicatesOpenVacancy(other, j),
        409,
        "У этой компании уже есть такая вакансия",
      );
    }
  }
  function save(b) {
    const prev = b.id == null ? null : existing(b.id, b.revision);
    const owner = prev ? prev.row.owner : b.owner || null;
    const company = owner
      ? companies().find((c) => c.owner === owner)?.name
      : str(b.company, 90);
    check(
      company && !(company in {}) && company !== "Все компании",
      400,
      "Проверьте название и статус компании",
    );
    const min = num(b.min),
      max = num(b.max);
    check(max >= min, 400, "Верхняя граница зарплаты ниже оклада");
    const j = {
      company,
      position: prev?.row.position || randomUUID(),
      title: str(b.title, 100),
      city: str(b.city, 120),
    ...workplace(b,check,str),
      format: allowed(b.format, formats),
      exp: allowed(b.exp, experiences),
      contract: allowed(b.contract, contracts),
      test: allowed(b.test, tests),
      part: b.part === true,
      min: min / 1000,
      max: max / 1000,
      task: str(b.task, 12000),
      skills: str(b.skills, 4000),
      schedule: str(b.schedule, 240),
    };
    if (!prev?.row.closed) unique(j, b.id ?? -1);
    let id;
    if (owner) {
      check(Number.isInteger(b.trial) && b.trial >= 0 && b.trial <= 6);
      j.days = num(b.days, 30);
      j.passport = {
        schedule: j.schedule,
        base: min,
        bonus: max - min,
        places: num(b.places, 10000),
        stages: num(b.stages, 12),
        overtime: str(b.overtime, 240),
        reason: str(b.reason, 200),
        trial: b.trial,
        trialPay: b.trial ? num(b.trialPay) : min,
      };
      if (prev)
        Object.assign(j.passport, {
          blind: prev.job.passport.blind,
          optional: prev.job.passport.optional,
          manager: prev.job.passport.manager,
          reserve: prev.job.passport.reserve,
        });
      const account = get("SELECT * FROM accounts WHERE id=?", owner);
      id = publish(account, {
        job: j,
        expectedRevision: prev ? b.revision : undefined,
      }).id;
    } else {
      const contact = str(b.contact, 2048);
      if (
        /^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact) &&
        !contact.includes("%")
      ) {
        j.applyTo = "mailto:" + contact;
      } else {
        let url;
        try {
          url = new URL(contact);
        } catch {}
        check(
          url?.protocol === "https:" && !url.username && !url.password,
          400,
          "Укажите рабочую почту или HTTPS-ссылку на отклик",
        );
        j.applyTo = url.href;
      }
      check(
        !get(
          "SELECT owner FROM companies WHERE slug=?",
          company.normalize("NFKC").toLowerCase(),
        ),
        409,
        "Компания зарегистрирована. Выберите её из проверенных компаний.",
      );
      id =
        prev?.row.id ?? get("SELECT coalesce(max(id),-1)+1 n FROM vacancies").n;
      j.revision = (prev?.job.revision || 0) + 1;
      j.published = prev?.job.published || Date.now();
      j.confirmed = Date.now();
      if (prev)
        run("UPDATE vacancies SET data=? WHERE id=?", JSON.stringify(j), id);
      else
        run(
          "INSERT INTO vacancies(id,position,data) VALUES(?,?,?)",
          id,
          j.position,
          JSON.stringify(j),
        );
      rules.log(id, prev ? "Условия изменены" : "Опубликована", j);
    }
    run("INSERT OR IGNORE INTO admin_jobs VALUES(?)", id);
    return {
      id,
      title: j.title,
      action: prev ? "Вакансия изменена" : "Вакансия опубликована",
    };
  }
  function status(b) {
    const { row, job } = existing(b.id, b.revision);
    check(
      typeof b.closed === "boolean" && !!row.closed !== b.closed,
      409,
      "Обновите список вакансий",
    );
    if (!b.closed) unique(job, row.id);
    const action = b.closed ? "Набор закрыт" : "Набор возобновлён";
    if (row.owner)
      rules.status(get("SELECT * FROM accounts WHERE id=?", row.owner), {
        job: row.id,
        closed: b.closed,
      });
    else {
      if (!b.closed) job.confirmed = Date.now();
      run(
        "UPDATE vacancies SET closed=?,data=? WHERE id=?",
        +b.closed,
        JSON.stringify(job),
        row.id,
      );
      rules.log(row.id, action, job);
    }
    return { id: row.id, title: job.title, action };
  }
  return { options, save, status };
}
