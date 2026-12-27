import { overview } from "./admin-stats.mjs";
import { timingSafeEqual } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { schema, key, derive, verify } from "./staff.mjs";
const queues = {
  proofs: `SELECT p.owner id,c.name title,'Проверка компании' kind,p.inn||char(10)||p.ref detail FROM proofs p JOIN companies c ON c.owner=p.owner WHERE p.status='На проверке'`,
  cases: `SELECT c.id,c.kind,v.id job,json_extract(v.data,'$.title') title,c.opened at,c.detail||char(10)||coalesce(json_extract(a.data,'$.reason'),'')||' '||coalesce(json_extract(a.data,'$.explanation'),'')||coalesce(char(10)||'Оценка '||s.stars||'/5','') detail FROM cases c JOIN applications a ON a.id=c.thread JOIN vacancies v ON v.id=a.job LEFT JOIN votes s ON s.thread=c.thread WHERE c.resolution IS NULL`,
  reports: `SELECT r.rowid id,r.job,json_extract(v.data,'$.title') title,'Жалоба' kind,r.issue detail,json_extract(v.data,'$.revision') revision,json_extract(v.data,'$.blocked') blocked FROM reports r JOIN vacancies v ON v.id=r.job`,
  jobs: `SELECT id,id job,EXISTS(SELECT 1 FROM admin_jobs WHERE job=vacancies.id) manual,json_extract(data,'$.revision') revision,json_extract(data,'$.title') title,json_extract(data,'$.company') kind,json_extract(data,'$.city') detail,json_extract(data,'$.blocked') blocked,closed FROM vacancies`,
  audit: `SELECT id,login title,action kind,target||' '||note detail,at FROM audit`,
};
const labels = {
  approve: "Подтверждена",
  deny: "Отклонена",
  resolve: "Спор рассмотрен",
  hide: "Оценка удалена",
  dismiss: "Жалоба рассмотрена",
  block: "Вакансия заблокирована",
  release: "Блокировка снята",
};
export function panel({
  manual,
  feedAd,
  onlineCount,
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
  changed,
}) {
  db.exec(schema);
  const sessions = new Map(),
    name = sandbox ? "hm_admin" : "__Host-hm_admin";
  let busy = 0;
  const log = (login, action, target = "", note = "") =>
    run(
      "INSERT INTO audit(at,login,action,target,note) VALUES(?,?,?,?,?)",
      Date.now(),
      login,
      action,
      String(target),
      note,
    );
  const expire = () => {
    for (const [id, s] of sessions)
      if (s.until <= Date.now() || s.idle <= Date.now()) sessions.delete(id);
  };
  setInterval(expire, 60000).unref();
  function actions(tab, row, admin) {
    if (tab === "proofs") return ["approve", "deny"];
    if (tab === "cases")
      return admin && row.kind === "Спор об оценке"
        ? ["resolve", "hide"]
        : ["resolve"];
    if (tab === "reports")
      return !row.blocked ? ["block", "dismiss"] : ["dismiss"];
    if (tab === "jobs" && admin) return [row.blocked ? "release" : "block"];
    return [];
  }
  return async (req, res, url) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("X-Frame-Options", "DENY");
    if (url === "/admin") {
      res.writeHead(308, { Location: "/admin/" });
      return res.end();
    }
    const file = url.slice(7) || "admin.html";
    if (file === "theme-init.js") {
      res.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return res.end(await readFile("dist/theme-init.js"));
    }
    if (file === "hr-icon.svg") {
      res.setHeader("Content-Type", "image/svg+xml");
      return res.end(await readFile("dist/hr-icon.svg"));
    }
    if (
      [
        "onest-latin-wght-normal.woff2",
        "onest-cyrillic-wght-normal.woff2",
      ].includes(file)
    ) {
      res.setHeader("Content-Type", "font/woff2");
      const base = file.slice(0, -".woff2".length) + "-";
      const asset = (await readdir("dist/assets")).find(
        (name) => name.startsWith(base) && name.endsWith(".woff2"),
      );
      return res.end(
        await readFile(
          asset
            ? "dist/assets/" + asset
            : "node_modules/@fontsource-variable/onest/files/" + file,
        ),
      );
    }
    if (["admin.html", "admin.css", "admin.js", "feed-ad.css"].includes(file)) {
      res.setHeader(
        "Content-Type",
        {
          "admin.html": "text/html",
          "admin.css": "text/css",
          "feed-ad.css": "text/css",
          "admin.js": "text/javascript",
        }[file] + "; charset=utf-8",
      );
      return res.end(await readFile(new URL(file, import.meta.url)));
    }
    res.setHeader("Content-Type", "application/json");
    const send = (x) => res.end(JSON.stringify(x));
    const origin = req.headers.origin;
    check(
      req.method === "POST" &&
        req.headers["x-hrmeet-admin"] === "1" &&
        req.headers["content-type"] === "application/json" &&
        origin &&
        (env.ADMIN_URL || env.SITE_URL
          ? origin === new URL(env.ADMIN_URL || env.SITE_URL).origin
          : sandbox &&
            ["http://", "https://"].some(
              (p) => origin === p + req.headers.host,
            )),
      403,
      "Запрос отклонён",
    );
    const chunks = [];
    let n = 0;
    for await (const x of req) {
      n += x.length;
      check(n <= (file==="save-job" ? 98304 : 8192), 413);
      chunks.push(x);
    }
    let b;
    try {
      b = JSON.parse(Buffer.concat(chunks));
    } catch {
      check(false);
    }
    check(b && typeof b === "object");
    const sid = hash(cookie(req, name));
    const set = (val, ttl) =>
      res.setHeader(
        "Set-Cookie",
        name +
          "=" +
          val +
          "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
          ttl +
          (!sandbox || origin.startsWith("https:") ? "; Secure" : ""),
      );
    expire();
    if (file === "login") {
      const k = key(env);
      check(
        k?.length === 32 && get("SELECT 1 FROM staff WHERE active=1"),
        503,
        "Доступ пока не настроен. Обратитесь к администратору сервера.",
      );
      limit("staff-ip:" + req.socket.remoteAddress, 30, 600000);
      const login = str(b.login, 40).toLowerCase();
      check(
        /^[a-z][a-z0-9._-]{2,39}$/.test(login) &&
          typeof b.password === "string" &&
          b.password.length <= 200 &&
          typeof b.code === "string" &&
          /^\d{6}$/.test(b.code),
      );
      limit("staff-user:" + login, 6, 600000);
      check(busy < 2, 429, "Повторите через несколько секунд");
      const old = get("SELECT * FROM staff WHERE login=? AND active=1", login);
      let pw;
      busy++;
      try {
        pw = await derive(b.password, old?.salt || token());
      } finally {
        busy--;
      }
      const user = get("SELECT * FROM staff WHERE login=? AND active=1", login);
      let step;
      try {
        if (user && timingSafeEqual(pw, user.pw))
          step = verify(user, k, b.code);
      } catch {}
      if (
        !step ||
        !run(
          "UPDATE staff SET step=? WHERE login=? AND active=1 AND step<?",
          step,
          login,
          step,
        ).changes
      ) {
        log(user ? login : "—", "Неудачный вход");
        check(false, 401, "Проверьте данные или дождитесь нового кода");
      }
      for (const [id, s] of sessions)
        if (s.login === login || id === sid) sessions.delete(id);
      const t = token(),
        csrf = token();
      log(login, "Вход");
      sessions.set(hash(t), {
        login,
        csrf,
        until: Date.now() + 4 * 3600000,
        idle: Date.now() + 900000,
      });
      set(t, 14400);
      return send({ csrf });
    }
    const s = sessions.get(sid),
      u =
        s &&
        get("SELECT login,role FROM staff WHERE login=? AND active=1", s.login);
    check(u, 401, "Войдите заново");
    const admin = u.role === "admin";
    if (file === "presence") {
      check(admin && b.csrf === s.csrf, 403, "Нет прав");
      return send({ online: onlineCount() });
    }
    s.idle = Date.now() + 900000;
    if (file === "session")
      return send({
        ...u,
        csrf: s.csrf,
        overview: admin,
        ads: admin,
        sandbox,
        site: env.ADMIN_URL ? new URL(env.SITE_URL).origin : "",
      });
    check(b.csrf === s.csrf, 403, "Обновите страницу");
    if (file === "logout") {
      sessions.delete(sid);
      set("", 0);
      log(u.login, "Выход");
      return send({});
    }
    const tabs = Object.keys(queues).filter((t) => admin || t !== "audit"),
      tab = b.tab;
    const counts = () =>
      Object.fromEntries(
        tabs.map((t) => [
          t,
          get("SELECT count(*) n FROM (" + queues[t] + ")").n,
        ]),
      );
    if (["job-form","save-job","job-status"].includes(file)) {
      check(admin,403,"Нет прав");
      if(file==="job-form")return send(manual.options(b));
      const result=transaction(()=>{
        const entry=file==="save-job"?manual.save(b):manual.status(b);
        log(u.login,entry.action,"№"+(1001+entry.id),entry.title);
        return entry;
      });
      changed();
      return send(result);
    }
    if (file === "ads" || file === "save-ad") {
      check(admin,403,"Нет прав");
      if(file==="save-ad"){
        transaction(()=>{
          const ad=feedAd.save(b);
          log(u.login, ad.active ? "Реклама опубликована" : "Реклама скрыта",ad.advertiser,ad.title);
        });
        changed();
      }
      return send({counts: counts(),ad:feedAd.current()});
    }
    if (file === "overview") {
      check(admin, 403, "Нет прав");
      check([7, 14, 30].includes(b.days));
      return send({ online: onlineCount(), traffic: traffic.report(), counts: counts(), ...overview(get, all, b.days) });
    }
    check(tabs.includes(tab), 403, "Нет прав");
    const sql = " FROM (" + queues[tab] + ")";
    const rev = (r) => hash(JSON.stringify(r));
    if (file === "list") {
      const q = str(b.query || "", 120, 0).toLowerCase(),
        offset = b.offset || 0;
      check(Number.isSafeInteger(offset) && offset >= 0);
      const where = q
          ? " WHERE instr(ru_lower(title||char(10)||kind||char(10)||detail||char(10)||id),?)>0"
          : "",
        args = q ? [q] : [];
      const rows = all(
        "SELECT *" +
          sql +
          where +
          " ORDER BY " +
          (tab === "cases" ? "at" : "id DESC") +
          " LIMIT 20 OFFSET ?",
        ...args,
        offset,
      );
      return send({
        counts: counts(),
        total: get("SELECT count(*) n" + sql + where, ...args).n,
        rows: rows.map((r) => ({
          ...r,
          rev: rev(r),
          actions: actions(tab, r, admin),
        })),
      });
    }
    check(file === "decide", 404);
    const note = str(b.note, 600, 8);
    check(typeof b.id === "string" || Number.isSafeInteger(b.id));
    transaction(() => {
      const r = get("SELECT *" + sql + " WHERE id=?", b.id);
      check(r && rev(r) === b.rev, 409, "Запись изменилась. Обновите список.");
      const a = b.action;
      check(actions(tab, r, admin).includes(a), 403, "Нет прав");
      if (tab === "proofs") {
        if (a === "approve")
          check(
            !get(
              "SELECT 1 FROM proofs WHERE status='Подтверждена' AND inn=(SELECT inn FROM proofs WHERE owner=?)",
              r.id,
            ),
            409,
            "ИНН уже подтверждён для другой компании",
          );
        if (a === "deny" && b.feedback)
          run("INSERT OR REPLACE INTO proof_feedback VALUES(?,?)",r.id,str(b.feedback,400));
        run("UPDATE proofs SET status=? WHERE owner=?", labels[a], r.id);
      }
      if (tab === "cases") {
        if (a === "hide")
          check(
            run(
              "DELETE FROM votes WHERE thread=(SELECT thread FROM cases WHERE id=?)",
              r.id,
            ).changes,
            409,
            "Оценка уже удалена",
          );
        run("UPDATE cases SET resolution=? WHERE id=?", note, r.id);
      }
      // Do not retain free-text complaints after disposition; the audit records
      // the action, affected vacancy, operator, timestamp and decision rationale.
      if (tab === "reports") run("DELETE FROM reports WHERE rowid=?", r.id);
      if (a === "block" || a === "release")
        run(
          "UPDATE vacancies SET closed=1,data=json_set(data,'$.blocked',?) WHERE id=?",
          +(a === "block"),
          r.job,
        );
      log(
        u.login,
        labels[a],
        tab + " " + r.id + (r.job != null ? " · №" + r.job : ""),
        note,
      );
    });
    changed();
    return send({});
  };
}
