import { seo } from "./seo.mjs";
import {workplace} from "../workplace.js";
import {adminJobs} from "./admin-jobs.mjs";
import { saveBranding } from "./branding.mjs";
import { createRecovery } from "./recovery.mjs";
import { feedAdStore } from "./feed-ad.mjs";
import { createTraffic } from "./traffic.mjs";
import { createPresence } from "./presence.mjs";
import { passwordAuth } from "./password.mjs";
import { duplicatesOpenVacancy } from "../vacancyIdentity.js";
import { panel } from "./admin.mjs";
import { openEraseJournal, digestResumeKey } from "./erase-journal.mjs";
import {
  eraseAccount, eraseResume, initializePrivacy, markCandidateSignIn,
  purgeExpiredPrivacy, readPrivacyPolicy, replayErasure,
} from "./privacy.mjs";
import { standard } from "./standard.mjs";
import { card, esc } from "./card.mjs";
import { createServer } from "node:http";
import {
  randomBytes,
  randomInt,
  randomUUID,
  createHash,
  createHmac,
} from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { accessSync, mkdirSync, mkdtempSync } from "node:fs";
import { extname, isAbsolute, resolve } from "node:path";
import { tmpdir } from "node:os";
import { formats, experiences, contracts, tests } from "../data.js";
import {
  snapshot,
  evidence,
  refusalIssue,
  makeNotice,
  noticeBlock,
} from "../fairness.js";
const env = process.env,
  sandbox = env.HR_SANDBOX === "1",
  port = Number(env.PORT || 3000);
if (sandbox && env.NODE_ENV === "production")
  throw Error("Sandbox disabled in production");
const smsEnabled = env.HR_PHONE_LOGIN === "1";
if (!sandbox && !env.SITE_URL?.startsWith("https://"))
  throw Error("Configure SITE_URL (HTTPS)");
if (smsEnabled && !sandbox && !(env.SMS_URL?.startsWith("https://") && env.SMS_TOKEN && env.OTP_SECRET?.length >= 32))
  throw Error("Configure SMS_URL (HTTPS), SMS_TOKEN, OTP_SECRET (32+ characters)");
if (!sandbox) {
  const site = new URL(env.SITE_URL);
  if (site.origin !== env.SITE_URL.replace(/\/$/, ""))
    throw Error("SITE_URL must be an HTTPS origin without a path");
  if (env.HR_TEST_MAIL_DIR || env.HR_DEMO_ADS === "1")
    throw Error("Demo settings cannot be used in production");
  if (env.ADMIN_URL && !/^[a-f0-9]{64}$/i.test(env.ADMIN_KEY || ""))
    throw Error("Configure ADMIN_KEY for ADMIN_URL");
  if ([env.SMTP_HOST,env.SMTP_USER,env.SMTP_PASS,env.SMTP_FROM].some(Boolean) &&
      !(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM))
    throw Error("Incomplete SMTP configuration");
}
const token = () => randomBytes(32).toString("hex"),
  hash = (x) => createHash("sha256").update(x).digest("hex"),
  secret = env.OTP_SECRET || token();
const otp = (id, pin) =>
  createHmac("sha256", secret)
    .update(id + ":" + pin)
    .digest("hex");
process.umask(0o077);
if (!env.DB_FILE || sandbox) mkdirSync("var", { recursive: true });
const dbFile = env.DB_FILE || "var/" + (sandbox ? "sandbox" : "hrmeet") + ".sqlite";
const policy = readPrivacyPolicy(env);
if (!sandbox && (!env.HR_ERASURE_JOURNAL_DIR || !isAbsolute(env.HR_ERASURE_JOURNAL_DIR)))
  throw Error("Set HR_ERASURE_JOURNAL_DIR to an existing absolute private journal directory");
const journalDir = env.HR_ERASURE_JOURNAL_DIR || (dbFile === ":memory:"
  ? resolve(mkdtempSync(resolve(tmpdir(), "hrmeet-erase-")), "journal")
  : resolve(dbFile + ".erasures"));
const journal = openEraseJournal(journalDir, { create: sandbox });
const deletedResumes = new Set(journal.list().map((entry) => entry.cvDigest).filter(Boolean));
const db = new DatabaseSync(dbFile);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,identity TEXT UNIQUE, employer INTEGER, data TEXT,rev INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY,uid TEXT REFERENCES accounts,expires INTEGER);
CREATE TABLE IF NOT EXISTS codes(id TEXT PRIMARY KEY,identity TEXT,digest TEXT,expires INTEGER,tries INTEGER);
CREATE TABLE IF NOT EXISTS limits(k TEXT PRIMARY KEY,n INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS companies(owner TEXT PRIMARY KEY REFERENCES accounts,name TEXT,slug TEXT UNIQUE,page TEXT,featured TEXT);
CREATE TABLE IF NOT EXISTS vacancies(id INTEGER PRIMARY KEY,owner TEXT REFERENCES accounts,position TEXT,data TEXT,closed INTEGER DEFAULT 0,UNIQUE(owner,position));
CREATE TABLE IF NOT EXISTS job_covers(job INTEGER PRIMARY KEY REFERENCES vacancies(id) ON DELETE CASCADE,image BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY,job INTEGER REFERENCES vacancies,candidate TEXT REFERENCES accounts,data TEXT,UNIQUE(job,candidate));
CREATE INDEX IF NOT EXISTS inbox ON applications(candidate);
CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,actor TEXT,entity TEXT,action TEXT,at INTEGER);
CREATE TABLE IF NOT EXISTS views(job INTEGER REFERENCES vacancies,day INTEGER,n INTEGER, PRIMARY KEY(job,day));
CREATE TABLE IF NOT EXISTS ratings(owner TEXT REFERENCES accounts, candidate TEXT REFERENCES accounts,stars INTEGER,polite INTEGER, PRIMARY KEY(owner,candidate));
CREATE TABLE IF NOT EXISTS reports(job INTEGER REFERENCES vacancies,actor TEXT,issue TEXT,PRIMARY KEY(job,actor));`);
const run = (q, ...a) => db.prepare(q).run(...a),
  get = (q, ...a) => db.prepare(q).get(...a),
  all = (q, ...a) => db.prepare(q).all(...a);
if (!all("PRAGMA table_info(accounts)").some(c => c.name === "password_hash"))
  db.exec("ALTER TABLE accounts ADD COLUMN password_hash TEXT");
if (!all("PRAGMA table_info(accounts)").some(c => c.name === "legal_receipt"))
  db.exec("ALTER TABLE accounts ADD COLUMN legal_receipt TEXT");
const json = JSON.stringify,
  parse = JSON.parse,
  day = 86400000;
function check(ok, status = 400, message = "Проверьте заполненные поля") {
  if (!ok) throw Object.assign(Error(message), { status });
}
const str = (v, max = 5000, min = 1) => {
  check(typeof v === "string" && v.trim().length >= min && v.length <= max);
  return v.trim();
};
const allowed = (v, l) => {
  check(l.includes(v));
  return v;
};
const num = (v, max = 1e9) => {
  check(Number.isSafeInteger(v) && v > 0 && v <= max);
  return v;
};
const own = (ok) => check(ok, 403, "Нет доступа");
const conflict = (ok, msg = "Данные изменились. Обновите страницу.") =>
  check(ok, 409, msg);
function limit(k, n, ms) {
  const now = Date.now();
  run("DELETE FROM limits WHERE expires<=?", now);
  run(
    "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1",
    k,
    now + ms,
  );
  check(
    get("SELECT n FROM limits WHERE k=?", k).n <= n,
    429,
    "Слишком много попыток. Попробуйте позже.",
  );
}
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const cookie = (req, k) =>
  req.headers.cookie
    ?.split(/; */)
    .find((s) => s.startsWith(k + "="))
    ?.slice(k.length + 1) || "";
function setCookie(res, k, value, seconds) {
  res.appendHeader(
    "Set-Cookie",
    k +
      "=" +
      value +
      "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
      seconds +
      (sandbox ? "" : "; Secure"),
  );
}
async function auth(path, b, req, res, sid) {
  const now = Date.now();
  if (path === "logout") {
    run("DELETE FROM sessions WHERE digest=?", sid);
    setCookie(res, "hrsid", "", 0);
    return {};
  }
  if (path === "register" || path === "login") {
    const id = await passwordAuth(path, b, req.socket.remoteAddress, { get, run, check, str, limit, hash });
    return startSession(id, b.employer, sid, res);
  }
  check(smsEnabled, 404, "Вход по телефону отключён");
  if (path === "code") {
    check(
      /^7\d{10}$/.test(str(b.phone, 11)) && typeof b.employer === "boolean",
    );
    let device = cookie(req, "hrdevice");
    if (sandbox && !/^[a-f0-9]{64}$/.test(device)) {
      device = token();
      setCookie(res, "hrdevice", device, 86400 * 30);
    }
    const identity =
      (b.employer ? "company:" : "") +
      b.phone +
      (sandbox ? ":" + hash(device) : "");
    limit("phone:" + hash(identity), 5, 600000);
    limit("ip:" + req.socket.remoteAddress, 100, 600000);
    const id = token(),
      pin = String(randomInt(100000, 1000000));
    run("DELETE FROM codes WHERE expires<=? OR identity=?", now, identity);
    run(
      "INSERT INTO codes VALUES(?,?,?,?,5)",
      id,
      identity,
      otp(id, pin),
      now + 300000,
    );
    if (!sandbox) {
      const result = await fetch(env.SMS_URL, {
        method: "POST",
        redirect: "error",
        headers: {
          Authorization: "Bearer " + env.SMS_TOKEN,
          "Content-Type": "application/json",
        },
        body: json({ phone: b.phone, code: pin }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);
      if (!result?.ok) {
        run("DELETE FROM codes WHERE id=?", id);
        check(false, 503, "Не удалось отправить SMS");
      }
    }
    return { id, code: sandbox ? pin : undefined };
  }
  check(path === "verify", 404);
  const c = get("SELECT * FROM codes WHERE id=?", str(b.id, 64));
  check(c && c.expires > now && c.tries > 0, 401, "Запросите новый код");
  if (sandbox) own(c.identity.endsWith(":" + hash(cookie(req, "hrdevice"))));
  run("UPDATE codes SET tries=tries-1 WHERE id=?", c.id);
  check(otp(c.id, str(b.pin, 6)) === c.digest, 401, "Неверный код");
  let u = get("SELECT * FROM accounts WHERE identity=?", c.identity);
  const employer = c.identity.startsWith("company:");
  if (!u && !b.name) return { register: true };
  if (!u) {
    const profile = {
      name: str(b.name, 48),
      phone: "+" + c.identity.match(/7\d{10}/)[0],
      contact: "",
    };
    if (employer) profile.organization = str(b.organization, 90);
    const id = randomUUID();
    run(
      "INSERT INTO accounts(id,identity,employer,data) VALUES(?,?,?,?)",
      id,
      c.identity,
      +employer,
      json({ profile, cvs: [], saved: [], hidden: [], read: true }),
    );
    u = { id };
  }
  run("DELETE FROM codes WHERE id=?", c.id);
  return startSession(u.id, employer, sid, res);
}
function startSession(id, employer, sid, res) {
  const now = Date.now();
  if (!employer) markCandidateSignIn(db, id, now);
  run("DELETE FROM sessions WHERE digest=? OR expires<=?", sid, now);
  const key = token();
  run("INSERT INTO sessions VALUES(?,?,?)", hash(key), id, now + day * 7);
  setCookie(res, "hrsid", key, 604800);
  return { ok: true };
}
const rules = standard({
  db,
  get,
  run,
  all,
  check,
  str,
  num,
  own,
  conflict,
  allowed,
  sandbox,
});
transaction(() => {
  initializePrivacy(db, Date.now(), journal.id);
  replayErasure(db, journal);
  purgeExpiredPrivacy(db, policy, journal);
});
const feedAd = feedAdStore(db, env, sandbox, check, str);
function state(u) {
  const ad=feedAd.current();
  const catalog = {
      ...(ad.active ? {feedAd:ad} : {}),
      assistant: !!(
        env.ASSISTANT_URL?.startsWith("https://") && env.ASSISTANT_TOKEN
      ),
      pages: {},
      featured: {},
      closed: [],
      scores: {},
    },
    threads = {},
    views = {};
  for (const c of all("SELECT * FROM companies")) {
    catalog.pages[c.name] = { ...parse(c.page), owner: c.owner };
    catalog.featured[c.name] = parse(c.featured);
  }
  for (const r of all(
    "SELECT c.name,sum(r.stars) stars,count(DISTINCT r.candidate) n,sum(r.polite) polite FROM ratings r JOIN companies c ON c.owner=r.owner GROUP BY r.owner HAVING n>=5",
  ))
    catalog.scores[r.name] = [r.stars, r.n, r.polite];
  const listings = all(
    "SELECT * FROM vacancies WHERE (coalesce(json_extract(data,'$.blocked'),0)=0 AND (closed=0 OR json_type(data,'$.blocked') IS NULL)) OR owner=? ORDER BY id",
    u?.id ?? null,
  ).map((j) => {
    if (j.closed) catalog.closed.push(j.id);
    return rules.decorate(
      {
        ...parse(j.data),
        owner: j.owner ?? "external-"+hash(parse(j.data).company).slice(0,20),
        id: j.id,
      },
      u?.id,
    );
  });
  if (!u) return { catalog, listings, sandbox, smsEnabled };
  catalog.work = rules.workspace(u);
  const rows = all(
    "SELECT a.* FROM applications a JOIN vacancies v ON v.id=a.job WHERE " +
      (u.employer ? "v.owner" : "a.candidate") +
      "=? ORDER BY a.rowid DESC",
    u.id,
  );
  for (const r of rows) threads[r.id] = rules.project(parse(r.data), u);
  if (u.employer)
    for (const v of all(
      "SELECT * FROM views JOIN vacancies ON vacancies.id=views.job WHERE owner=? AND day>=?",
      u.id,
      Math.floor(Date.now() / day) - 30,
    ))
      (views[v.day] ??= {})[v.job] = v.n;
  const ratings = Object.fromEntries(
    all(
      "SELECT c.name,r.stars,r.polite FROM ratings r JOIN companies c ON c.owner=r.owner WHERE r.candidate=?",
      u.id,
    ).map((r) => [r.name, { stars: r.stars, polite: !!r.polite }]),
  );
  return {
    catalog,
    listings,
    sandbox,
    smsEnabled,
    threads,
    views,
    uid: u.id,
    rev: u.rev,
    account: u.identity.split(/:(?=[a-f0-9]{64}$)/)[0],
    db: { ...parse(u.data), ratings, officeId: u.employer ? u.id : undefined },
  };
}
function company(u, name, page, featured) {
  name = str(name, 90);
  check(!(name in {}) && name !== "Все компании");
  const old = get("SELECT * FROM companies WHERE owner=?", u.id);
  if (rules.proof(u.id))
    conflict(old?.name === name, "Проверка привязана к названию компании");
  const slug = name.normalize("NFKC").toLowerCase();
  conflict(
    (!old || old.name === name) &&
      !get("SELECT owner FROM companies WHERE slug=? AND owner<>?", slug, u.id),
    "Название компании уже занято или изменено",
  );
  const data = old
    ? parse(old.page)
    : { field: "Работодатель", about: "Компания пока не добавила описание." };
  if (page) {
    for (const k of [
      "field",
      "about",
      "headline",
      "steps",
      "benefits",
      "color",
      "art",
      "subtitle",
    ])
      if (page[k] != null) data[k] = str(page[k], 20000, 0);
    if (page.layout) {
      check(Array.isArray(page.layout) && page.layout.length <= 30);
      data.layout = page.layout.map((block) => ({
        id: str(block.id, 100),
        title: str(block.title, 250, 0),
        body: str(block.body || "", 20000, 0),
        type: str(block.type || "text", 32),
      }));
    }
  }
  if (featured)
    check(
      Array.isArray(featured) &&
        featured.length <= 3 &&
        featured.every(
          (i) =>
            Number.isSafeInteger(i) &&
            get("SELECT id FROM vacancies WHERE id=? AND owner=?", i, u.id),
        ),
    );
  run(
    "INSERT OR REPLACE INTO companies VALUES(?,?,?,?,?)",
    u.id,
    name,
    slug,
    json(data),
    featured ? json(featured) : old?.featured || "[]",
  );
}
function publish(u, b) {
  own(u.employer);
  conflict(
    sandbox || rules.proof(u.id)?.status === "Подтверждена",
    "Подтвердите ИНН и полномочия во вкладке «Компания»",
  );
  const x = b.job;
  check(x && !x.assignment, 400, "Оплачиваемые задания недоступны");
  company(u, x.company);
  const pos = str(x.position, 100);
  const old = get(
    "SELECT * FROM vacancies WHERE owner=? AND position=?",
    u.id,
    pos,
  );
  if (b.expectedRevision !== undefined) {
    conflict(
      old && parse(old.data).revision === b.expectedRevision,
      "Вакансия изменилась в другой вкладке. Проверьте актуальные условия.",
    );
  }
  const j = {
    position: pos,
    company: str(x.company, 90),
    title: str(x.title, 180),
    city: str(x.city, 120),
    ...workplace(x,check,str),
    format: allowed(x.format, formats),
    exp: allowed(x.exp, experiences),
    min: num(Math.round(x.min * 1000)) / 1000,
    max: num(Math.round(x.max * 1000)) / 1000,
    days: num(x.days, 30),
    contract: allowed(x.contract, contracts),
    test: allowed(x.test, tests),
    task: str(x.task, 20000),
    skills: str(x.skills),
    part: !!x.part,
    published: old ? parse(old.data).published : Date.now(),
  };
  check(j.max >= j.min);
  conflict(
    !old || !parse(old.data).blocked,
    "Вакансия заблокирована модератором",
  );
  j.passport = rules.passport(x, j);
  j.confirmed = old ? parse(old.data).confirmed || j.published : Date.now();
  j.revision = (old ? parse(old.data).revision || 0 : 0) + 1;
  for (const r of all(
    "SELECT * FROM vacancies WHERE owner=? AND closed=0 AND position<>?",
    u.id,
    pos,
  )) {
    const v = parse(r.data);
    conflict(
      !duplicatesOpenVacancy(v, j),
      "Такая вакансия уже открыта",
    );
  }
  const id = old?.id ?? get("SELECT coalesce(max(id),-1)+1 n FROM vacancies").n;
  run(
    "INSERT INTO vacancies(id,owner,position,data) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
    id,
    u.id,
    pos,
    json(j),
  );
  if (x.branding !== undefined || old && parse(old.data).branding) {
    const input = x.branding === undefined ? parse(old.data).branding : x.branding;
    j.branding = saveBranding(input,id,j.revision,{run,get,str,check});
    run("UPDATE vacancies SET data=? WHERE id=?",json(j),id);
  }
  rules.log(id, old ? "Условия изменены" : "Опубликована", j);
  // Publishing and removing the saved draft are a single transaction.
  const profile = parse(u.data);
  const positions = profile.positions;
  if (Array.isArray(positions) && positions.some((v) => v?.id === pos)) {
    profile.positions = positions.filter((v) => v?.id !== pos);
    run("UPDATE accounts SET data=?,rev=rev+1 WHERE id=?", json(profile), u.id);
    return { id, job: j, profileRev: u.rev + 1 };
  }
  return { id, job: j };
}
function application(u, b) {
  const now = Date.now(),
    action = b.action;
  if (action === "apply") {
    own(!u.employer);
    const v = get("SELECT * FROM vacancies WHERE id=?", b.job);
    conflict(v && !v.closed, "Набор уже закрыт");
    const j = parse(v.data),
      d = parse(u.data),
      src = d.cvs.find((x) => x.key === b.cv);
    check(src, 400, "Сначала сохраните резюме");
    conflict(!j.applyTo,"Отклик доступен напрямую у работодателя");
    const q = rules.stats(v.id, j);
    conflict(!q.pause, q.pause);
    conflict(
      (j.revision || 0) === b.revision && b.confirmed === true,
      "Подтвердите условия актуальной версии вакансии",
    );
    const cv = {};
    for (const k of "key title name salary city exp format employment skills history projects about education courses languages phone contact url mode".split(
      " ",
    ))
      if (src[k] != null) cv[k] = str(String(src[k]), 30000, 0);
    check(cv.name && cv.title);
    const a = {
      id: v.id,
      thread: str(b.thread, 64),
      sent: now,
      cv,
      letter: str(b.letter || "", 5000, 0),
      terms: {
        ...snapshot(j),
        passport: j.passport,
        contract: j.contract,
        revision: j.revision,
      },
      blind: !!(j.passport?.blind || b.blind),
      dueAt: now + j.days * day,
      searchMode: str(
        d.profile.confirmed && now - d.profile.confirmed < 30 * day
          ? d.profile.mode || "Активно ищу работу"
          : "Статус не подтверждён",
        100,
      ),
    };
    check(/^[0-9a-f-]{36}$/.test(a.thread));
    conflict(
      !get(
        "SELECT id FROM applications WHERE (job=? AND candidate=?) OR id=?",
        v.id,
        u.id,
        a.thread,
      ),
      "Отклик уже отправлен",
    );
    run(
      "INSERT INTO applications VALUES(?,?,?,?)",
      a.thread,
      v.id,
      u.id,
      json(a),
    );
    return a;
  }
  const r = get(
    "SELECT a.*,v.owner,v.closed,v.data AS vacancy FROM applications a JOIN vacancies v ON v.id=a.job WHERE a.id=?",
    str(b.thread, 64),
  );
  own(r);
  const a = parse(r.data),
    j = parse(r.vacancy);
  rules.before(a, u, r, b);
  let messageKey;
  if (action === "message" && b.operationId !== undefined) {
    check(typeof b.operationId === "string" &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(b.operationId));
    messageKey = hash(u.id + ":" + b.operationId);
    const prior = a.messages?.find((m) => m.operation === messageKey);
    if (prior) {
      conflict(prior.text === str(b.text, 5000), "Повтор не совпадает с исходным сообщением");
      return rules.project(a, u);
    }
  }
  check(!["assign", "portfolio", "deliver", "pay", "cancelTask"].includes(action),
    410, "Оплачиваемые задания больше недоступны");
  conflict(a.status !== "Отозван", "Отклик отозван");
  if (rules.extra(u, b, a, r)) {
  } else if (action === "message") {
    a.messages = [
      ...(a.messages || []),
      { text: str(b.text), at: now, employer: !!u.employer, ...(messageKey && {operation: messageKey}) },
    ];
  } else if (u.employer) {
    if (action === "seen") a.seen ??= now;
    else if (action === "feedback")
      a.feedback = [...(a.feedback || []), { text: str(b.text), at: now }];
    else {
      conflict(
        !r.closed &&
          (!a.status ||
            (action === "reject" && a.status === "Приглашение" && !a.offer)),
      );
      if (action === "deadline") {
        conflict(!noticeBlock(a, j, now));
        a.feedback = [...(a.feedback || []), makeNotice(a, j, now)];
      } else {
        check(a.seen, 409, "Сначала откройте резюме");
        a.decided = now;
        if (action === "reject") {
          a.explanation = str(b.explanation, 4000, 15);
          const others = all(
            "SELECT a.data FROM applications a JOIN vacancies v ON v.id=a.job WHERE v.owner=? AND a.id<>?",
            r.owner,
            r.id,
          ).map((x) => parse(x.data));
          const issue = refusalIssue(a.explanation, others);
          check(!issue, 422, issue);
          a.reason = allowed(b.reason, [
            "Опыт работы",
            "Профессиональные навыки",
            "Сведения в резюме",
            "График или формат работы",
            "Условия оплаты",
            "Выбрали другого кандидата",
            "Другая причина",
          ]);
          a.criterion = evidence(a.reason, a.terms);
          a.recommendation = str(b.recommendation || "", 3000, 0);
          a.status = "Отказ";
          a.accepted = null;
          a.note = [
            "Отказ · " + a.reason,
            "В вакансии — " + a.criterion,
            a.explanation,
            a.recommendation,
          ]
            .filter(Boolean)
            .join("\n");
        } else {
          check(action === "invite");
          a.status = "Приглашение";
          a.note = str(b.note);
          if (b.meeting) {
            check(
              ["string", "number"].includes(typeof b.meeting) &&
                new Date(b.meeting).getTime() > now,
            );
            a.meeting = b.meeting;
            a.place = str(b.place, 500);
          }
        }
      }
    }
  } else if (action === "accept") {
    conflict(a.status === "Приглашение" && !r.closed && !a.accepted);
    a.accepted = now;
  } else if (action === "clarify") {
    conflict(a.status === "Отказ" && !a.clarify);
    a.clarify = now;
  } else if (action === "withdraw") {
    a.status = "Отозван";
    a.decided = now;
    a.accepted = null;
  } else own(false);
  run("UPDATE applications SET data=? WHERE id=?", json(a), r.id);
  return rules.project(a, u);
}
function mutate(path, u, b) {
  let result = {};
  switch (path) {
    case "profile": {
      const d = b.data;
      conflict(
        b.rev === u.rev,
        "Профиль изменён в другой вкладке. Обновите страницу.",
      );
      check(d?.profile && Array.isArray(d.cvs) && d.cvs.length <= 100);
      str(d.profile.name, 120);
      const oldData = parse(u.data), oldProfile = oldData.profile;
      if (d.profile.confirmed && d.profile.confirmed !== oldProfile.confirmed)
        d.profile.confirmed = Date.now();
      if (d.profile.mode) str(d.profile.mode, 100);
      if (u.employer) {
        const company = get("SELECT name FROM companies WHERE owner=?", u.id);
        if (company) d.profile.organization = company.name;
      }
      const activeKeys = new Set();
      for (const cv of d.cvs) {
        str(cv.key, 120);
        str(cv.title, 300);
        str(cv.name, 120);
        conflict(!activeKeys.has(cv.key), "У резюме должен быть отдельный идентификатор.");
        if (!u.employer) conflict(!deletedResumes.has(digestResumeKey(u.id, cv.key)),
          "Резюме удалено. Создайте новое или обновите страницу.");
        activeKeys.add(cv.key);
      }
      if (!u.employer) for (const cv of oldData.cvs || []) {
        if (typeof cv?.key !== "string" || activeKeys.has(cv.key)) continue;
        journal.record(u.id, cv.key);
        deletedResumes.add(digestResumeKey(u.id, cv.key));
        eraseResume(db, u.id, cv.key, { profile: false });
      }
      const {
        apps,
        officeId,
        closed,
        recruiterExamples,
        ratings,
        ...privateData
      } = d;
      run(
        "UPDATE accounts SET data=?,rev=rev+1 WHERE id=?",
        json(privateData),
        u.id,
      );
      result = { rev: u.rev + 1 };
      break;
    }
    case "team":
      if (b.action === "verify" && u.employer && !get("SELECT 1 FROM companies WHERE owner=?",u.id))
        company(u,parse(u.data).profile.organization);
      result = rules.team(u, b);
      break;
    case "company":
      own(u.employer);
      company(u, b.name, b.page, b.featured);
      break;
    case "jobs":
      result = publish(u, b);
      break;
    case "status":
      own(
        u.employer &&
          typeof b.closed === "boolean" &&
          get("SELECT id FROM vacancies WHERE id=? AND owner=?", b.job, u.id),
      );
      rules.status(u, b);
      break;
    case "application":
      result = application(u, b);
      break;
    case "deadlines":
      own(u.employer);
      check(Array.isArray(b.ids) && b.ids.length > 0 && b.ids.length <= 200);
      result = b.ids.map((thread) =>
        application(u, { thread, action: "deadline" }),
      );
      break;
    case "rating": {
      own(!u.employer);
      const c = get(
        "SELECT owner FROM companies WHERE name=?",
        str(b.company, 90),
      );
      own(
        c &&
          all(
            "SELECT a.data FROM applications a JOIN vacancies v ON v.id=a.job WHERE a.candidate=? AND v.owner=?",
            u.id,
            c.owner,
          ).some((row) => {
            const a = parse(row.data);
            return a.note || a.messages?.some((m) => m.employer);
          }),
      );
      check(typeof b.polite === "boolean");
      run(
        "INSERT OR REPLACE INTO ratings VALUES(?,?,?,?)",
        c.owner,
        u.id,
        num(b.stars, 5),
        +b.polite,
      );
      break;
    }
    case "report":
      check(get("SELECT id FROM vacancies WHERE id=?", b.job));
      run(
        "INSERT OR REPLACE INTO reports VALUES(?,?,?)",
        b.job,
        u.id,
        str(b.issue),
      );
      break;
    default:
      check(false, 404);
  }
  run(
    "INSERT INTO events(actor,entity,action,at) VALUES(?,?,?,?)",
    u.id,
    String(
      b.thread ??
        b.job?.position ??
        b.job ??
        b.name ??
        b.ids?.join(",") ??
        u.id,
    ),
    ["team", "application"].includes(path) ? b.action : path,
    Date.now(),
  );
  return result;
}
const operations = { transientCleanup: true, privacyCleanup: true };
function runMaintenance(kind, work) {
  try {
    work();
    operations[kind] = true;
  } catch {
    operations[kind] = false;
    console.error(json({ event: "maintenance_failed", task: kind }));
  }
}
function readiness(res) {
  let ready = operations.transientCleanup && operations.privacyCleanup;
  try {
    get("SELECT 1");
    journal.checkIdentity();
    accessSync("dist/index.html");
  } catch { ready = false; }
  if (!ready) res.statusCode = 503;
  return { ready };
}
const recover = createRecovery({env,sandbox,db,check,str,hash,token,limit,transaction,get,run});
const presence = createPresence();
const traffic = createTraffic(db);
setInterval(presence.count, 60000).unref();
async function api(req, res, path) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const sid = hash(cookie(req, "hrsid"));
  if (path === "health" && req.method === "GET") return get("SELECT 1 AS ok");
  if (path === "ready" && req.method === "GET") return readiness(res);
  if (path === "privacy" && req.method === "GET") return {
    ...policy, scope: sandbox ? "sandbox" : "server", enforced: true,
    backupPolicyVerified: false,
  };
  const read = req.method === "GET" && path === "state";
  let b = {};
  if (!read) {
    check(
      req.method === "POST" &&
        req.headers["x-hrmeet"] === "1" &&
        req.headers["content-type"] === "application/json",
      403,
    );
    if (!sandbox) own(req.headers.origin === new URL(env.SITE_URL).origin);
    const chunks = [];
    let size = 0;
    for await (const data of req) {
      size += data.length;
      check(size <= 2000000, 413);
      chunks.push(data);
    }
    try {
      b = parse(Buffer.concat(chunks).toString());
    } catch {
      check(false);
    }
    check(b && typeof b === "object");
    if (path === "forgot-password" || path === "reset-password")
      return recover(path, b, req);
    if (path === "presence") {
      const current = cookie(req, "hm_present");
      const id = /^[a-f0-9]{64}$/.test(current) ? current : token();
      if (id !== current) traffic.visit();
      setCookie(res, "hm_present", id, 1800);
      presence.touch(id);
      return {};
    }
    if (["code", "verify", "logout", "register", "login"].includes(path))
      return auth(path, b, req, res, sid);
  }
  const u = get(
    "SELECT a.*,s.expires AS session_expiry FROM sessions s JOIN accounts a ON a.id=s.uid WHERE s.digest=? AND expires>?",
    sid,
    Date.now(),
  );
  if (read) {
    const tag = hash(
      (u?.id || "guest") +
        ":" +
        version +
        Math.floor(Date.now() / 60000) +
        get("PRAGMA data_version").data_version + ":" + feedAd.version(),
    );
    res.setHeader("ETag", '"' + tag + '"');
    if (req.headers["if-none-match"] === '"' + tag + '"') {
      res.statusCode = 304;
      return null;
    }
    return state(u);
  }
  if (path === "view") {
    check(
      !u?.employer &&
        get("SELECT id FROM vacancies WHERE id=? AND closed=0", b.job),
    );
    limit("views:" + req.socket.remoteAddress, 600, 60000);
    version = token();
    run(
      "INSERT INTO views VALUES(?,?,1) ON CONFLICT(job,day) DO UPDATE SET n=n+1",
      b.job,
      Math.floor((Date.now() + 10800000) / day),
    );
    return {};
  }
  check(u, 401, "Войдите заново");
  own(b.uid === u.id);
  if (path === "privacy") {
    check(b.action === "erase-account" && b.confirm === true);
    check(!u.employer, 403, "Для кабинета работодателя нужен ручной запрос оператору.");
    check(Date.now() - (u.session_expiry - day * 7) <= 15 * 60000,
      409, "Для удаления аккаунта выйдите, войдите снова и повторите действие в течение 15 минут.");
    // On failure the durable entry must still be replayable; only acknowledge after the SQL commit.
    journal.record(u.id);
    transaction(() => eraseAccount(db, u.id));
    setCookie(res, "hrsid", "", 0);
    version = token();
    return { erased: true };
  }
  if (path === "assistant") {
    check(
      env.ASSISTANT_URL?.startsWith("https://") && env.ASSISTANT_TOKEN,
      503,
      "Редактор не подключён",
    );
    limit("assistant:" + u.id, 10, 60000);
    const mode = allowed(
      b.mode,
      u.employer ? ["Вакансия", "Обратная связь"] : ["Резюме"],
    );
    const reply = await fetch(env.ASSISTANT_URL, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + env.ASSISTANT_TOKEN,
        "Content-Type": "application/json",
      },
      body: json({
        mode,
        text: str(b.text, 4000),
        instruction:
          "Редактируй только стиль и ясность переданного текста. Сохрани факты. Не оценивай человека, не предлагай решение о найме, не выдумывай факты.",
      }),
      signal: AbortSignal.timeout(10000),
    });
    check(reply.ok, 503, "Редактор недоступен");
    return { text: str((await reply.json()).text, 8000) };
  }
  limit("write:" + u.id, 200, 60000);
  const result = transaction(() => mutate(path, u, b));
  version = token();
  return result;
}
let version = token();
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain",
  ".xml": "application/xml",
};
db.function("ru_lower", (x) => String(x).toLowerCase());
const adminPanel = panel({
  manual: adminJobs({db,get,all,run,check,str,num,allowed,publish,rules}),
  feedAd,
  onlineCount: presence.count,
  traffic,
  db,
  get,
  run,
  all,
  env,
  check,
  str,
  limit,
  transaction,
  token,
  hash,
  cookie,
  sandbox,
  changed: () => {
    version = token();
  },
});
const adminPeers = new Set((env.ADMIN_IPS || "").split(/\s+/).filter(Boolean));
const adminHost = env.ADMIN_URL && new URL(env.ADMIN_URL);
if (
  adminHost &&
  (adminHost.protocol !== "https:" ||
    !env.SITE_URL ||
    adminHost.hostname === new URL(env.SITE_URL).hostname)
)
  throw Error("Use separate HTTPS ADMIN_URL and SITE_URL hosts");
const publicOrigin = env.SITE_URL ? new URL(env.SITE_URL).origin : "http://localhost:" + (env.PORT || 3000);
const publicPage = seo({origin:publicOrigin,all,hash,rules,sandbox});
const http = createServer(async (req, res) => {
  const requestId = randomUUID();
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  if (sandbox) res.setHeader("X-Robots-Tag", "noindex");
  else
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
    );
  try {
    let url = new URL(req.url, "http://localhost").pathname;
    const isAdmin = url === "/admin" || url.startsWith("/admin/");
    if (adminHost)
      check(
        isAdmin === (req.headers.host?.toLowerCase() === adminHost.host),
        404,
        "Страница не найдена",
      );
    if (isAdmin && env.HR_ADMIN_GATE === "1" &&
        !adminPeers.has(req.headers["x-hrmeet-peer"]))
      check(false, 404, "Страница не найдена");
    if (isAdmin && !sandbox && !env.ADMIN_KEY) check(false,404,"Страница не найдена");
    if (isAdmin) return await adminPanel(req, res, url);
    if (/^\/(?:robots\.txt$|sitemap\.xml$|(?:jobs|companies|company|vacancy|resume)(?:\/|$))/.test(url)) {
      check(["GET","HEAD"].includes(req.method),404);
      const body = publicPage(url);
      check(body,404,"Страница не найдена");
      const type = url.endsWith(".xml") ? "application/xml" : url.endsWith(".txt") ? "text/plain" : "text/html";
      res.setHeader("Content-Type",type+"; charset=utf-8");
      res.setHeader("Cache-Control","no-cache");
      return res.end(body);
    }
    const cover = /^\/vacancy-cover\/(\d+)\/(\d+)$/.exec(url);
    if (cover) {
      const row = get("SELECT image FROM job_covers JOIN vacancies ON job=id WHERE job=? AND json_extract(data,'$.revision')=? AND coalesce(json_extract(data,'$.blocked'),0)=0",+cover[1],+cover[2]);
      check(row && ["GET","HEAD"].includes(req.method),404);
      res.setHeader("Content-Type","image/jpeg");
      res.setHeader("Content-Security-Policy","default-src 'none'; sandbox");
      res.setHeader("Cache-Control","private, max-age=300");
      return res.end(row.image);
    }
    if (url.startsWith("/api/"))
      return res.end(json(await api(req, res, url.slice(5))));
    if (/^\/(rabota|rabotodatelyam)$/.test(url)) {
      res.writeHead(308, { Location: url + "/" });
      return res.end();
    }
    if (url === "/reset/") {
      res.setHeader("X-Robots-Tag", "noindex");
      res.setHeader("Referrer-Policy", "no-referrer");
      url = "/index.html";
    }
    if (url.endsWith("/")) url += "index.html";
    check(
      ["GET", "HEAD"].includes(req.method) &&
        /^\/[\w./-]+$/.test(url) &&
        !url.includes("..") &&
        Object.hasOwn(mime, extname(url)),
      404,
    );
    let file = await readFile("dist" + url).catch(() => null);
    check(file, 404);
    if (url.endsWith(".html"))
      file = file
        .toString()
        .replace("<head>", "<head><script>window.HR_SERVER=true</script><script defer src='/presence.js'></script>");
    if (url === "/rabota/index.html") {
      const vacancies = all(
        "SELECT id,data FROM vacancies WHERE closed=0 AND coalesce(json_extract(data,'$.blocked'),0)=0 ORDER BY id DESC LIMIT 200",
      )
        .map((row) => ({ ...parse(row.data), id: row.id }))
        .filter((j) => !rules.stats(j.id, j).pause && !j.passport?.reserve);
      const cities = [...new Set(vacancies.map((j) => j.city))].sort((a, b) =>
        a.localeCompare(b, "ru"),
      );
      file = file
        .replace("Демо-подборка", "Открытые позиции")
        .replace(
          /<article data-id="0"[\s\S]*?<\/article>(?=\s*<\/div>\s*<button class="pill" id="more")/,
          () => vacancies.map(card).join("\n"),
        )
        .replace(
          /<select aria-label="Город">[\s\S]*?<\/select>/,
          () =>
            '<select aria-label="Город"><option value="">Все города</option>' +
            cities.map((c) => "<option>" + esc(c) + "</option>").join("") +
            "</select>",
        );
    }
    if (["/index.html","/rabota/index.html","/rabotodatelyam/index.html"].includes(url)) {
      const canonical = publicOrigin + url.slice(0,-10);
      file = file.replace(/<link rel="canonical"[^>]*>|<meta property="og:url"[^>]*>/g,"")
        .replace("</head>",()=>`<link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}"></head>`);
      if (url === "/rabota/index.html") file = file.replace("</footer>",'<a href="/jobs/">Подборки вакансий</a> · <a href="/companies/">Компании</a> · <a href="/resume/">Создать резюме</a></footer>');
    }
    res.setHeader("Content-Type", mime[extname(url)]);
    res.setHeader(
      "Cache-Control",
      url.startsWith("/assets/")
        ? "public,max-age=31536000,immutable"
        : "no-cache",
    );
    res.end(file);
  } catch (e) {
    res.statusCode = e.status || 500;
    if (res.statusCode >= 500) console.error(json({
      event: "request_failed", requestId, status: res.statusCode,
    }));
    res.end(json({ error: e.status ? e.message : "Ошибка сервера",
      ...(res.statusCode >= 500 && { requestId }) }));
  }
});
setInterval(() => runMaintenance("transientCleanup", () => {
  for (const t of ["codes", "sessions", "limits", "password_resets"])
    run("DELETE FROM " + t + " WHERE expires<=?", Date.now());
}), 600000).unref();
setInterval(() => runMaintenance("privacyCleanup", () => {
  let changed = false;
  transaction(() => {
    changed = replayErasure(db, journal);
    changed = Boolean(purgeExpiredPrivacy(db, policy, journal)) || changed;
  });
  if (changed) version = token();
}), 60 * 60000).unref();
http.listen(port, env.HOST || "127.0.0.1", () =>
  console.log("HRmeet", http.address().port, sandbox ? "SANDBOX" : smsEnabled ? "EMAIL+SMS" : "EMAIL"),
);

function shutdown() {
  const deadline = setTimeout(() => process.exit(1), 25000);
  deadline.unref();
  http.close(() => {
    db.close();
    clearTimeout(deadline);
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
