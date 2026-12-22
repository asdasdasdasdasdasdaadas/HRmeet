import { firstReplyAt, firstReplyOutcome } from "../fairness.js";
import { selectionTerms } from "../data.js";
import { replies } from "./replies.mjs";
import { randomUUID, randomBytes, createHash } from "node:crypto";
const day = 86400000;
const digest = (s) => createHash("sha256").update(s).digest("hex");
const roles = ["Рекрутер", "Руководитель", "Эксперт"];
export function validInn(n) {
  if (!/^\d{10}(\d{2})?$/.test(n) || /^0+$/.test(n)) return false;
  const test = (w) =>
    (w.reduce((t, v, i) => t + v * Number(n[i]), 0) % 11) % 10 ===
    Number(n[w.length]);
  return n.length === 10
    ? test([2, 4, 10, 3, 5, 9, 4, 6, 8])
    : test([7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) &&
        test([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]);
}
export function queueStats(rows, j, now = Date.now()) {
  const pending = rows.filter((a) => !a.status);
  const late = pending.filter(
    (a) => firstReplyOutcome(a, now) === "overdue",
  ).length;
  const n = pending.length,
    expires = (j.confirmed || j.published) + day * 7;
  const pause =
    expires <= now
      ? "Нужна проверка актуальности"
      : n >= 100
        ? "Очередь заполнена"
        : late >= 10
          ? "Просрочены первые ответы"
          : "";
  return {
    pending: n,
    late,
    expires,
    pause,
    penalty: n >= 60 || late > 0 ? 1 : 0,
    total: rows.length,
    opened: rows.filter((a) => a.seen).length,
    interviews: rows.filter((a) => a.accepted).length,
    invited: rows.filter((a) => a.invited || a.status === "Приглашение").length,
    offers: rows.filter((a) => a.offer).length,
    last: Math.max(0, ...rows.map((a) => a.lastHR || a.seen || 0)),
  };
}
export function redact(a) {
  if (!a.blind || a.revealed) return a;
  const cv = { name: "Кандидат " + a.thread.slice(0, 6) };
  for (const k of [
    "title",
    "exp",
    "salary",
    "format",
    "employment",
    "skills",
    "history",
    "projects",
  ]) {
    let text = a.cv[k] || "";
    for (const word of a.cv.name.split(/\s+/))
      if (word.length > 1)
        text = text.replaceAll(
          new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"),
          "…",
        );
    cv[k] = text.replace(
      /\S+@\S+|https?:\/\/\S+|(?:\+?\d[\s()-]*){10,}|(?:19|20)\d\d/gi,
      "…",
    );
  }
  return { ...a, cv, letter: "" };
}
export function standard({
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
}) {
  db.exec(`CREATE TABLE IF NOT EXISTS proofs(owner TEXT PRIMARY KEY,inn TEXT,ref TEXT,status TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS unique_inn ON proofs(inn) WHERE status='Подтверждена';
CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,owner TEXT,role TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS members(owner TEXT,uid TEXT,role TEXT,PRIMARY KEY(owner,uid));
CREATE TABLE IF NOT EXISTS assignments(thread TEXT,uid TEXT,role TEXT,note TEXT,PRIMARY KEY(thread,uid));
CREATE TABLE IF NOT EXISTS agents(uid TEXT PRIMARY KEY,public INTEGER);
CREATE TABLE IF NOT EXISTS votes(thread TEXT PRIMARY KEY,uid TEXT,actor TEXT,helpful INTEGER,polite INTEGER);
CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY,thread TEXT,kind TEXT,detail TEXT,opened INTEGER,resolution TEXT);
CREATE TABLE IF NOT EXISTS payments(thread TEXT PRIMARY KEY,owner TEXT,candidate TEXT,amount INTEGER,state TEXT,receipt TEXT);
CREATE TABLE IF NOT EXISTS history(job INTEGER,at INTEGER,kind TEXT,data TEXT);`);
  if (!all("PRAGMA table_info(votes)").some((c) => c.name === "stars"))
    db.exec("ALTER TABLE votes ADD COLUMN stars INTEGER");
  function proof(id) {
    return get("SELECT * FROM proofs WHERE owner=?", id);
  }
  function passport(x, j) {
    const a = x.passport;
    check(a && typeof a === "object", 400, "Заполните паспорт вакансии");
    const base = num(+a.base),
      bonus = Number(a.bonus || 0);
    check(
      Number.isSafeInteger(bonus) &&
        bonus >= 0 &&
        base === Math.round(j.min * 1000) &&
        base + bonus === Math.round(j.max * 1000),
      400,
      "Укажите гарантированный оклад и максимальную переменную часть в пределах вилки",
    );
    const trial = Number(a.trial);
    check(Number.isInteger(trial) && trial >= 0 && trial <= 6);
    return {
      base,
      bonus,
      trial,
      trialPay: trial ? num(+a.trialPay) : base,
      schedule: str(a.schedule, 240),
      overtime: str(a.overtime, 240),
      stages: num(+a.stages, 12),
      places: num(+a.places, 10000),
      reason: str(a.reason, 200),
      optional: str(a.optional || "", 2000, 0),
      reserve: !!a.reserve,
      blind: !!a.blind,
      manager: !!a.manager,
    };
  }
  function rows(id) {
    return all("SELECT data FROM applications WHERE job=?", id).map((r) =>
      JSON.parse(r.data),
    );
  }
  function stats(id, j) {
    return queueStats(rows(id), j);
  }
  function decorate({ assignment: retiredAssignment, ...j }, owner) {
    const cohort = rows(j.id),
      s = queueStats(cohort, j),
      privateView = owner === j.owner;
    const history = all(
      "SELECT * FROM history WHERE job=? ORDER BY at DESC LIMIT 50",
      j.id,
    ).map((r) => ({ kind: r.kind, at: r.at, ...JSON.parse(r.data) }));
    const funnel = privateView
      ? s
      : {
          ...s,
          last: s.last ? Math.floor(s.last / 3600000) * 3600000 : null,
          ...Object.fromEntries(
            [
              "total",
              "opened",
              "pending",
              "interviews",
              "invited",
              "offers",
              "late",
            ].map((k) => [k, s[k] < 5 ? "До 5" : Math.round(s[k] / 5) * 5]),
          ),
        };
    return {
      ...j,
      test: selectionTerms(j.test),
      ...replies(cohort),
      history,
      funnel,
      verified: proof(j.owner)?.status === "Подтверждена",
    };
  }
  function log(job, kind, j) {
    run(
      "INSERT INTO history VALUES(?,?,?,?)",
      job,
      Date.now(),
      kind,
      JSON.stringify({
        min: j.min,
        max: j.max,
        contract: j.contract,
        format: j.format,
        title: j.title,
        skills: j.skills,
        passport: j.passport,
      }),
    );
  }
  function status(u, b) {
    const row = get(
      "SELECT * FROM vacancies WHERE id=? AND owner=?",
      b.job,
      u.id,
    );
    own(row && u.employer);
    const j = JSON.parse(row.data);
    if (!b.closed) {
      conflict(!j.blocked, "Вакансия заблокирована модератором");
      conflict(
        sandbox || proof(u.id)?.status === "Подтверждена",
        "Подтвердите полномочия компании",
      );
      for (const v of all(
        "SELECT data FROM vacancies WHERE closed=0 AND owner=? AND id<>?",
        u.id,
        row.id,
      )) {
        const x = JSON.parse(v.data);
        conflict(
          !["city", "title", "format"].every(
            (k) => x[k].toLowerCase() === j[k].toLowerCase(),
          ),
          "Такая вакансия уже открыта",
        );
      }
      j.confirmed = Date.now();
    }
    log(
      row.id,
      b.closed
        ? "Набор закрыт"
        : row.closed
          ? "Набор возобновлён"
          : "Актуальность подтверждена",
      j,
    );
    run(
      "UPDATE vacancies SET data=?,closed=? WHERE id=?",
      JSON.stringify(j),
      +b.closed,
      row.id,
    );
  }
  function metrics(uid, scope = null) {
    const votes = get(
      "SELECT count(*) n,round(avg(stars),1) stars,sum(helpful) helpful,sum(polite) polite FROM votes WHERE rowid IN (SELECT max(votes.rowid) FROM votes JOIN applications a ON a.id=votes.thread JOIN vacancies v ON v.id=a.job WHERE actor=? AND (? IS NULL OR v.owner=?) GROUP BY votes.uid)",
      uid,
      scope,
      scope,
    );
    const actions = all(
      "SELECT a.data FROM applications a JOIN vacancies v ON v.id=a.job WHERE json_extract(a.data,'$.actor')=? AND (? IS NULL OR v.owner=?)",
      uid,
      scope,
      scope,
    ).map((x) => JSON.parse(x.data));
    const replies = actions.filter((a) => firstReplyAt(a) !== null);
    const timedReplies = replies
      .map((a) => firstReplyOutcome(a))
      .filter((v) => v === "onTime" || v === "late");
    return {
      ...votes,
      responses: replies.length,
      total: actions.length,
      onTime: timedReplies.filter((v) => v === "onTime").length,
      timedReplies: timedReplies.length,
      hours: replies.length
        ? Math.round(
            replies.reduce(
              (x, a) => x + (firstReplyAt(a) - a.sent) / 3600000,
              0,
            ) / replies.length,
          )
        : null,
    };
  }
  function workspace(u) {
    if (!u.employer) return { sandbox };
    const team = all(
      "SELECT m.uid,m.role,a.data FROM members m JOIN accounts a ON a.id=m.uid WHERE owner=?",
      u.id,
    ).map((x) => ({
      uid: x.uid,
      role: x.role,
      name: JSON.parse(x.data).profile.name,
      ...metrics(x.uid, u.id),
    }));
    const shared = all(
      "SELECT s.role,s.thread,s.note,a.data,v.data job,v.owner FROM assignments s JOIN applications a ON a.id=s.thread JOIN vacancies v ON v.id=a.job JOIN members m ON m.uid=s.uid AND m.owner=v.owner AND m.role=s.role WHERE s.uid=?",
      u.id,
    ).map((x) => {
      const a = redact(JSON.parse(x.data));
      return {
        thread: x.thread,
        role: x.role,
        note: x.note,
        job: JSON.parse(x.job).title,
        company: JSON.parse(x.job).company,
        cv: a.status === "Отозван" ? null : a.cv,
        status: a.status,
      };
    });
    return {
      sandbox,
      team,
      shared,
      verification: proof(u.id),
      publishScore: !!get("SELECT public FROM agents WHERE uid=?", u.id)
        ?.public,
      metrics: metrics(u.id),
      memberships: all(
        "SELECT m.owner,m.role,c.name FROM members m JOIN companies c ON c.owner=m.owner WHERE uid=?",
        u.id,
      ),
    };
  }
  function project(a, u) {
    const agent = a.actor;
    const { testWork: retiredWork, ...out } = a;
    if (out.terms) {
      const { assignment: retiredAssignment, ...terms } = out.terms;
      out.terms = terms;
    }
    delete out.actor;
    if (out.messages) out.messages = out.messages.map(({ operation, ...message }) => message);
    if (agent && get("SELECT public FROM agents WHERE uid=?", agent)?.public) {
      const info = metrics(agent);
      if (info.n >= 5) {
        out.agentScore = info;
        out.agentName = JSON.parse(
          get("SELECT data FROM accounts WHERE id=?", agent).data,
        ).profile.name;
      }
    }
    if (u.employer) {
      out.canContest = !!get(
        "SELECT actor FROM votes WHERE thread=? AND actor=?",
        a.thread,
        u.id,
      );
      out.reviews = all(
        "SELECT s.role,s.note,s.uid FROM assignments s JOIN members m ON m.uid=s.uid AND m.role=s.role JOIN vacancies v ON v.owner=m.owner WHERE s.thread=? AND v.id=?",
        a.thread,
        a.id,
      );
    } else
      out.vote = get(
        "SELECT helpful,polite FROM votes WHERE thread=?",
        a.thread,
      );
    out.cases = all(
      "SELECT kind,opened,resolution FROM cases WHERE thread=? AND kind='Спор'",
      a.thread,
    );
    return u.employer ? redact(out) : out;
  }
  function team(u, b) {
    own(u.employer);
    const role = () => allowed(b.role, roles);
    switch (b.action) {
      case "verify": {
        conflict(
          get("SELECT name FROM companies WHERE owner=?", u.id),
          "Сначала сохраните страницу компании",
        );
        const inn = str(b.inn, 12);
        check(validInn(inn), 400, "Проверьте ИНН");
        conflict(
          !proof(u.id) || proof(u.id).status === "Отклонена",
          "Заявка уже принята",
        );
        run(
          "INSERT OR REPLACE INTO proofs VALUES(?,?,?,?)",
          u.id,
          inn,
          str(b.ref, 300),
          "На проверке",
        );
        break;
      }
      case "invite": {
        const key = randomBytes(18).toString("hex");
        run(
          "INSERT INTO invites VALUES(?,?,?,?)",
          digest(key),
          u.id,
          role(),
          Date.now() + day,
        );
        return { key };
      }
      case "join": {
        const invite = get(
          "SELECT * FROM invites WHERE code=? AND expires>?",
          digest(str(b.code, 64)),
          Date.now(),
        );
        conflict(invite && invite.owner !== u.id, "Код недействителен");
        conflict(
          !get(
            "SELECT uid FROM members WHERE owner=? AND uid=?",
            invite.owner,
            u.id,
          ),
          "Вы уже в команде",
        );
        run(
          "INSERT INTO members VALUES(?,?,?)",
          invite.owner,
          u.id,
          invite.role,
        );
        run("DELETE FROM invites WHERE code=?", invite.code);
        break;
      }
      case "remove":
        run("DELETE FROM members WHERE owner=? AND uid=?", u.id, b.member);
        run(
          "DELETE FROM assignments WHERE uid=? AND thread IN (SELECT a.id FROM applications a JOIN vacancies v ON v.id=a.job WHERE owner=?)",
          b.member,
          u.id,
        );
        break;
      case "consent":
        run("INSERT OR REPLACE INTO agents VALUES(?,?)", u.id, +!!b.value);
        break;
      default:
        check(false);
    }
    return {};
  }
  function flag(a, kind, detail) {
    run(
      "INSERT INTO cases VALUES(?,?,?,?,?,NULL)",
      randomUUID(),
      a.thread,
      kind,
      detail,
      Date.now(),
    );
  }
  function before(a, u, r, b) {
    const now = Date.now(),
      act = b.action;
    const member =
      u.employer && r.owner !== u.id
        ? get(
            "SELECT m.role FROM members m JOIN assignments s ON m.uid=s.uid AND m.role=s.role WHERE m.owner=? AND m.uid=? AND s.thread=?",
            r.owner,
            u.id,
            r.id,
          )
        : null;
    own(u.employer ? r.owner === u.id || member : r.candidate === u.id);
    if (member)
      own(
        act === "review" ||
          act === "seen" ||
          (member.role === "Рекрутер" &&
            ["invite", "reject", "feedback"].includes(act)),
      );
    if (u.employer) {
      a.lastHR = now;
      if (!a.actor || ["reject", "invite"].includes(act)) a.actor = u.id;
      if (["reject", "invite", "feedback", "message"].includes(act))
        a.replyAt ??= now;
      if (["reject", "invite"].includes(act)) {
        check(
          get(
            "SELECT seq FROM events WHERE entity=? AND actor=? AND action='seen'",
            a.thread,
            u.id,
          ),
          409,
          "Откройте резюме лично",
        );
        a.decider = JSON.parse(u.data).profile.name;
        if (act === "invite") a.invited = now;
        if (act === "reject") {
          if (now - a.seen < 5000)
            flag(a, "Быстрое решение", "Менее пяти секунд после открытия");
          if (
            get(
              "SELECT count(*) n FROM events WHERE actor=? AND action='reject' AND at>?",
              u.id,
              now - 60000,
            ).n >= 5
          )
            flag(a, "Серия решений", "Более пяти отказов за минуту");
          if (b.reason === "Опыт работы" && a.cv.exp === a.terms.exp)
            flag(a, "Проверить опыт", "Диапазон стажа совпадает с заявленным");
          if (
            b.reason === "Профессиональные навыки" &&
            a.cv.skills &&
            a.terms.skills
              .split(/[,;]+/)
              .every((t) =>
                a.cv.skills.toLowerCase().includes(t.trim().toLowerCase()),
              )
          )
            flag(
              a,
              "Проверить навыки",
              "В резюме перечислены заявленные навыки",
            );
        }
      }
    }
    if (act === "message" && a.blind && !a.revealed && !u.employer)
      conflict(false, "Для отправки сообщения откройте контакты");
  }
  function extra(u, b, a, r) {
    const now = Date.now(),
      hr = !!u.employer,
      active = !r.closed && a.status !== "Отказ";
    const text = () => str(b.text, 3000);
    switch (b.action) {
      case "share": {
        own(hr && active);
        const m = get(
          "SELECT role FROM members WHERE owner=? AND uid=?",
          u.id,
          b.member,
        );
        own(m);
        run(
          "INSERT OR IGNORE INTO assignments VALUES(?,?,?,'')",
          a.thread,
          b.member,
          m.role,
        );
        a.forwarded = { at: now, role: m.role };
        break;
      }
      case "review":
        own(hr && active && u.id !== r.owner);
        run(
          "UPDATE assignments SET note=? WHERE uid=? AND thread=?",
          text(),
          u.id,
          a.thread,
        );
        break;
      case "requestManager":
        own(!hr && active && a.terms.passport?.manager);
        a.managerRequest = now;
        break;
      case "reveal":
        own(!hr && a.blind);
        a.revealed = now;
        break;
      case "appeal":
        own(!hr && a.status === "Отказ" && !a.appeal);
        a.appeal = { at: now, text: text() };
        flag(a, "Спор", a.appeal.text);
        break;
      case "reconsider":
        own(hr && a.appeal && !a.appeal.reply && !r.closed);
        a.appeal.reply = text();
        a.appeal.replied = now;
        if (b.reopen) {
          a.previous = {
            reason: a.reason,
            explanation: a.explanation,
            at: a.decided,
          };
          for (const k of [
            "status",
            "decided",
            "note",
            "reason",
            "explanation",
            "recommendation",
            "criterion",
            "clarify",
          ])
            delete a[k];
          a.firstDueAt ??= a.dueAt;
          a.dueAt = now + day * 2;
        }
        break;
      case "contestVote":
        own(
          hr &&
            get(
              "SELECT actor FROM votes WHERE thread=? AND actor=?",
              a.thread,
              u.id,
            ),
        );
        flag(a, "Спор об оценке", text());
        break;
      case "vote":
        own(!hr && a.replyAt && a.actor);
        check(typeof b.helpful === "boolean" && typeof b.polite === "boolean");
        run(
          "INSERT OR REPLACE INTO votes VALUES(?,?,?,?,?,?)",
          a.thread,
          u.id,
          a.actor,
          +b.helpful,
          +b.polite,
          num(+b.stars, 5),
        );
        break;
      case "offer":
        own(hr && active && a.accepted && !a.offer);
        a.offer = { at: now, text: text() };
        break;
      case "reschedule":
        own(!hr && active && a.status === "Приглашение");
        a.reschedule = text();
        break;
      case "meeting":
        own(hr && active && a.reschedule);
        check(Date.parse(b.date) > now);
        a.rescheduledAt = now;
        a.meeting = Date.parse(b.date);
        a.place = text();
        a.accepted = null;
        a.reschedule = null;
        break;
      default:
        return false;
    }
    return true;
  }
  return {
    passport,
    proof,
    stats,
    decorate,
    workspace,
    project,
    team,
    before,
    extra,
    log,
    status,
  };
}
