import {validInn} from "./inn";
import { ChevronDown } from "./Icons";
import { taskTerms } from "./data";
import React, { useState } from "react";
import { api, flush, remote, online } from "./remote";
import { decisionAt, firstReplyAt, firstReplyDeadline } from "./fairness";
import "./standard.css";
const fmt = (n) => Number(n).toLocaleString("ru-RU") + " ₽";
const date = (n) =>
  new Date(n).toLocaleString("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  });
const day = 86400000;
function Command({ path = "application", params = {}, children, label, ask }) {
  const [busy, wait] = useState(false),
    [msg, note] = useState("");
  return (
    <form
      className="fairCommand"
      onSubmit={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const form = e.currentTarget;
        if (busy) return;
        wait(true);
        note("");
        try {
          await flush();
          const result = await api(path, {
            ...params,
            ...Object.fromEntries(new FormData(form)),
            ...(params.action === "vote"
              ? {
                  helpful: form.elements.helpful.checked,
                  polite: form.elements.polite.checked,
                }
              : {}),
          });
          note(
            result.key
              ? "Одноразовый код на 24 часа · " + result.key
              : "Готово",
          );
          form.reset();
          window.dispatchEvent(new Event("hrsync"));
        } catch (err) {
          note(err.message);
        } finally {
          wait(false);
        }
      }}
    >
      {children}
      {ask && (
        <label>
          {ask}
          <textarea name="text" rows={2} maxLength={3000} required />
        </label>
      )}
      <button type="submit" className="soft" disabled={busy}>
        {busy ? "Сохраняем…" : label}
      </button>
      {msg && <output aria-live="polite">{msg}</output>}
    </form>
  );
}
const team = (action, label, params = {}, children) => (
  <Command path="team" params={{ action, ...params }} label={label}>
    {children}
  </Command>
);
function Metrics({ m }) {
  const pct = (n, d) => (d ? Math.round((n * 100) / d) + "%" : "—");
  return (
    <div className="fairGrid">
      {[
        ["Рейтинг", m.stars ? m.stars + " / 5" : "—"],
        ["С первым ответом", pct(m.responses, m.total)],
        ["В срок среди первых ответов", pct(m.onTime, m.timedReplies)],
        ["До первого ответа, среднее", m.hours == null ? "—" : m.hours + " ч"],
        ["Вежливость", pct(m.polite, m.n)],
        ["Полезные ответы", pct(m.helpful, m.n)],
        ["Оценок", m.n],
      ].map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
}
export function Team() {
  const w = remote.catalog.work;
  if (!w?.team) return null;
  return (
    <div className="fairBox">
      <h2>Команда подбора</h2>
      <p>
        Передавайте отдельные отклики коллегам. Руководитель и эксперт оставляют
        внутреннее заключение. Рекрутер также может ответить кандидату.
      </p>
      {w.team.map((m) => (
        <details key={m.uid}>
          <summary>
            {m.name} · {m.role}
          </summary>
          <Metrics m={m} />
          {team("remove", "Отозвать доступ", { member: m.uid })}
        </details>
      ))}
      <details>
        <summary>Пригласить коллегу</summary>
        {team(
          "invite",
          "Создать код",
          {},
          <label>
            Роль
            <select name="role">
              <option>Рекрутер</option>
              <option>Руководитель</option>
              <option>Эксперт</option>
            </select>
          </label>,
        )}
        <p>
          Передайте код коллеге лично. Коллега вводит его в кабинете
          работодателя.
        </p>
      </details>
      <details>
        <summary>Присоединиться по коду</summary>
        {team(
          "join",
          "Вступить в команду",
          {},
          <input name="code" placeholder="Одноразовый код" required />,
        )}
      </details>
      {w.memberships.map((m) => (
        <p key={m.owner}>
          {m.name} · {m.role}
        </p>
      ))}
      <h3>Мне передали · {w.shared.length}</h3>
      {w.shared.map((x) => (
        <details key={x.thread}>
          <summary>
            {x.company} · {x.job} · {x.cv?.name || "Отозван"}
          </summary>
          {x.cv && (
            <>
              <p>
                {[
                  x.cv.title,
                  x.cv.exp,
                  x.cv.skills,
                  x.cv.history,
                  x.cv.projects,
                ]
                  .filter(Boolean)
                  .join("\n")}
              </p>
              <Command
                params={{ thread: x.thread, action: "seen" }}
                label="Подтвердить просмотр"
              />
              {x.note && <p>{x.note}</p>}
              <Command
                params={{ thread: x.thread, action: "review" }}
                ask="Заключение для команды"
                label="Отправить коллеге"
              />
              {x.role === "Рекрутер" && !x.status && (
                <>
                  <Command
                    params={{ thread: x.thread, action: "invite" }}
                    label="Пригласить"
                  >
                    <textarea
                      name="note"
                      required
                      placeholder="Приглашение кандидату"
                    />
                  </Command>
                  <Command
                    params={{ thread: x.thread, action: "reject" }}
                    label="Отправить обоснованный отказ"
                  >
                    <select name="reason">
                      <option>Опыт работы</option>
                      <option>Профессиональные навыки</option>
                      <option>Условия оплаты</option>
                      <option>Выбрали другого кандидата</option>
                    </select>
                    <textarea
                      name="explanation"
                      minLength={15}
                      required
                      placeholder="Факт из резюме и связь с вакансией"
                    />
                  </Command>
                </>
              )}
            </>
          )}
        </details>
      ))}
      <h3>Моя репутация</h3>
      <Metrics m={w.metrics} />
      <p>
        Статистика доступна кандидатам после вашего согласия и пяти оценок.
        Обжаловать ошибочную оценку можно через обращение к модератору.
      </p>
      {team(
        "consent",
        w.publishScore ? "Скрыть показатели" : "Разрешить показ показателей",
        { value: !w.publishScore },
      )}
    </div>
  );
}
export function Verification({ company, hasPage }) {
  const w = remote.catalog?.work;
  const proof = w?.verification;
  const [inn, setInn] = useState(proof?.inn || "");
  const [role, setRole] = useState("");
  const [refs, setRefs] = useState({});
  const errorId = React.useId();
  const [bad, setBad] = useState("");
  function clearError() {
    setMessage("");
    setBad("");
  }
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  if (!w) return null;
  const status =
    sent && (!proof || proof.status === "Отклонена")
      ? "На проверке"
      : proof?.status;
  const approved = status === "Подтверждена",
    pending = status === "На проверке";
  const valid = validInn(inn);
  const ip = inn.length > 10;
  const representative = role === "Представитель";
  const doc = representative
    ? "Номер и дата доверенности"
    : ip
      ? "ОГРНИП"
      : "ОГРН или запись в ЕГРЮЛ";
  const authority = representative
    ? role
    : ip
      ? "Индивидуальный предприниматель"
      : "Руководитель";
  return (
    <section className="proofPanel" data-state={status}>
      <div className="proofTitle">
        <h2>Проверка компании</h2>
        <span>{status || "Не начата"}</span>
      </div>
      <p>
        <strong>{company}</strong>
        {(approved || pending) && " · ИНН " + (sent ? inn : proof?.inn || inn)}
      </p>
      {approved ? (
        <p>Полномочия подтверждены. Можно публиковать вакансии.</p>
      ) : pending ? (
        <p>
          Модератор сверит ИНН и полномочия. Статус обновится здесь. Пока можно
          готовить вакансии и сохранять черновики.
        </p>
      ) : (
        <>
          {status === "Отклонена" && (
            <p className="proofReason">
              {w.proofFeedback ||
                "Проверьте реквизиты и основание полномочий и отправьте заявку повторно."}
            </p>
          )}
          <p>
            Модератор сверит данные с реестром.{" "}
            {hasPage
              ? ""
              : "При отправке создадим публичную страницу с названием компании. "}
            Основание полномочий увидит только команда проверки.
          </p>
          <form
            noValidate
            aria-busy={busy}
            onChange={clearError}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const ref = e.currentTarget.elements.reference.value.trim();
              const fail = (name, text) => {
                setBad(name);
                setMessage(text);
                e.currentTarget.elements[name].focus();
              };
              if (!valid) return fail("inn", "Проверьте цифры ИНН.");
              if (!role) return fail("authority", "Выберите ваши полномочия.");
              if (!ref)
                return fail("reference", "Заполните поле «" + doc + "».");
              setBusy(true);
              setMessage("");
              try {
                await flush();
                await api("team", {
                  action: "verify",
                  inn,
                  ref: authority + " · " + ref,
                });
                setSent(true);
                window.dispatchEvent(new Event("hrsync"));
              } catch (error) {
                setMessage(error.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              ИНН
              <input
                required
                name="inn"
                disabled={busy}
                aria-invalid={bad === "inn"}
                aria-describedby={bad === "inn" ? errorId : undefined}
                inputMode="numeric"
                value={inn}
                placeholder="10 или 12 цифр"
                onChange={(e) => {
                  setInn(e.target.value.replace(/\D/g, ""));
                }}
              />
              <small>
                {valid
                  ? ip
                    ? "ИП · 12 цифр"
                    : "Организация · 10 цифр"
                  : inn.length >= 12
                    ? "Проверьте ИНН. Нужны 10 или 12 цифр"
                    : inn.length >= 10
                    ? "Проверьте ИНН или дополните до 12 цифр"
                    : "Для организации — 10 цифр, для ИП — 12"}
              </small>
            </label>
            <label>
              Ваши полномочия
              <select
                required
                disabled={busy}
                name="authority"
                aria-invalid={bad === "authority"}
                aria-describedby={bad === "authority" ? errorId : undefined}
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="">Выберите роль</option>
                <option value="owner">
                  {ip ? "Индивидуальный предприниматель" : "Руководитель"}
                </option>
                <option>Представитель</option>
              </select>
            </label>
            <label className="proofWide">
              {doc}
              <input
                disabled={busy}
                value={refs[doc] || ""}
                onChange={(e) => setRefs({ ...refs, [doc]: e.target.value })}
                aria-invalid={bad === "reference"}
                aria-describedby={bad === "reference" ? errorId : undefined}
                name="reference"
                required
                maxLength={250}
                placeholder={
                  role === "Представитель"
                    ? "Номер документа и дата выдачи"
                    : "Укажите данные из реестра"
                }
              />
            </label>
            {message && (
              <p className="proofWide" id={errorId} role="alert">
                {message}
              </p>
            )}
            <button className="lime proofWide" disabled={busy}>
              {busy ? "Отправляем…" : "Отправить на проверку"}
            </button>
          </form>
        </>
      )}
      {w.sandbox && (
        <small>Тестовый режим · публикация доступна без проверки</small>
      )}
    </section>
  );
}
export function PassportForm({ draft }) {
  const p = draft.passport || draft;
  const [hasTrial, setHasTrial] = useState(Number(p.trial) > 0);
  return (
    <>
      <h2>Условия и этапы подбора</h2>
      <small>
        Нижняя граница зарплаты — гарантированный оклад. Разница между границами
        — максимальная переменная часть.
      </small>
      <div className="payRange">
        {[
          ["trial", "Испытание, мес.", 0, 0, 6],
          [
            "trialPay",
            "На испытании, ₽",
            p.trialPay || draft.min || "",
            1,
            1e9,
          ],
          ["stages", "Этапов отбора", 2, 1, 12],
          ["places", "Мест", 1, 1, 10000],
        ].map(([k, l, v, min, max]) => (
          <label key={k}>
            {l}
            <input
              type="number"
              name={k}
              min={min}
              max={max}
              onChange={
                k === "trial"
                  ? (e) => setHasTrial(Number(e.target.value) > 0)
                  : undefined
              }
              disabled={k === "trialPay" && !hasTrial}
              required={k !== "trialPay" || hasTrial}
              placeholder={
                k === "trialPay" && !hasTrial ? "Без испытания" : undefined
              }
              defaultValue={p[k] ?? v}
            />
          </label>
        ))}
      </div>
      <label>
        График и время работы
        <input
          name="schedule"
          defaultValue={p.schedule || draft.mode}
          placeholder="Пн–пт, 10:00–19:00"
          required
          maxLength={240}
        />
      </label>
      <label>
        Переработки
        <select name="overtime" defaultValue={p.overtime || ""} required>
          <option value="" disabled>
            Выберите условие
          </option>
          <option>Не предусмотрены</option>
          <option>Оплата по ТК РФ</option>
          <option>По договору</option>
        </select>
      </label>
      <label>
        Почему открыли вакансию
        <select name="reason" defaultValue={p.reason || "Расширение команды"}>
          <option>Расширение команды</option>
          <option>Замена сотрудника</option>
          <option>Новый проект</option>
          <option>Сезонный набор</option>
        </select>
      </label>
      <label>
        Будет плюсом
        <textarea name="optional" defaultValue={p.optional} maxLength={2000} />
      </label>
      {Object.entries({
        blind: "Слепое первичное рассмотрение",
        manager: "Доступен запрос на рассмотрение руководителем",
        reserve: "Только кадровый резерв, сейчас не нанимаем",
      }).map(([k, l]) => (
        <label className="pledge" key={k}>
          <input type="checkbox" name={k} defaultChecked={!!p[k]} />
          {l}
        </label>
      ))}
    </>
  );
}
export function Passport({ j }) {
  const p = j.passport,
    s = j.funnel;
  if (!p) return null;
  return (
    <details className="vacancyPassport">
      <summary><h2>Паспорт вакансии</h2><ChevronDown size={20} /></summary>
      <dl className="jobTermsList">
        {[
          ["График", p.schedule],
          ["Оформление", j.contract],
          ["Переработки", p.overtime],
          [
            "Испытательный срок",
            p.trial ? p.trial + " мес. · " + fmt(p.trialPay) : "Нет",
          ],
          [
            "Тестовое задание",
            taskTerms(j) === "Без тестового" ? "Нет" : taskTerms(j),
          ],
          ["Этапы отбора", p.stages],
          ["Количество мест", p.places],
          ["Причина найма", p.reason],
        ].map(
          ([label, value]) =>
            value != null &&
            value !== "" && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      {p.blind && <p>Слепое первичное рассмотрение</p>}
      {p.manager && <p>Можно запросить рассмотрение руководителем</p>}
      {s?.pause && <p>{s.pause}</p>}
      {s && (
        <details>
          <summary>
            Как идёт подбор <ChevronDown size={18} />
          </summary>
          <div className="jobPipeline">
            {Object.entries({
              total: "Откликов",
              opened: "Открыто",
              pending: "В очереди",
              invited: "Приглашений",
              interviews: "Встреч согласовано",
              offers: "Предложений",
            }).map(([k, v]) => (
              <div key={k}>
                <small>{v}</small>
                <b>{s[k]}</b>
              </div>
            ))}
          </div>
          <small>Показатели округлены до пяти. «До 5» включает ноль.</small>
          <small>
            {j.confirmed ? "Подтверждено " + date(j.confirmed) : ""}
            {s.last ? " · Активность около " + date(s.last) : ""}
          </small>
        </details>
      )}
      {!!j.history?.length && (
        <details>
          <summary>
            История вакансии <ChevronDown size={18} />
          </summary>
          {j.history.map((h, i) => (
            <p key={i}>
              {date(h.at)} · {h.kind}
              <br />
              {fmt(h.min * 1000)} – {fmt(h.max * 1000)} · {h.contract} · {h.format}
              <br />
              {h.skills}
            </p>
          ))}
        </details>
      )}
    </details>
  );
}
export function Queue({ j, closed }) {
  const q = j.funnel;
  if (!q || closed) return null;
  return (
    <div className="fairQueue">
      <b>
        {q.pause ||
          (q.penalty
            ? "Показ снижен"
            : q.pending >= 30
              ? "Пора разобрать очередь"
              : "Набор активен")}
      </b>{" "}
      · {q.pending} ждут решения · {q.late} просроченных первых ответов
      <details>
        <summary>Подтвердить до {date(q.expires)}</summary>
        <Command
          path="status"
          params={{ job: j.id, closed: false }}
          label="Набор актуален"
        />
      </details>
    </div>
  );
}
export function Consent({ j, cv, disabled = false, describedBy, confirmationHintId }) {
  const mismatch = [
    cv?.format && cv.format !== j.format ? "формат" : null,
    Number(String(cv?.salary || "").replace(/\D/g, "")) > j.max * 1000
      ? "доход"
      : null,
  ].filter(Boolean);
  const [blind, choose] = useState(!!j.passport?.blind);
  return (
    <div className="fairConsent">
      {!!mismatch.length && (
        <p id={confirmationHintId}>
          Проверьте расхождения с резюме — {mismatch.join(", ")}. Можно
          продолжить.
        </p>
      )}
      <label>
        <input
          type="checkbox"
          name="blind"
          checked={blind}
          disabled={disabled || j.passport?.blind}
          onChange={(e) => choose(e.target.checked)}
        />{" "}
        Слепое рассмотрение
      </label>
      {blind && (
        <small>
          Скроем имя, контакты, фото, образование и письмо до вашего разрешения.
          Проверьте текст опыта и проектов — он может вас выдать.
        </small>
      )}
      <label>
        <input type="checkbox" name="confirmed" disabled={disabled} required
          aria-describedby={[mismatch.length && confirmationHintId, describedBy].filter(Boolean).join(" ") || undefined} />{" "}
        {j.passport?.reserve
          ? "Согласен на кадровый резерв без открытой позиции"
          : "Ознакомился с зарплатой, графиком и оформлением"}
      </label>
    </div>
  );
}
export function Progress({ a, hr = false }) {
  if (!online || !a.thread || a.status === "Отозван") return null;
  const w = remote.catalog.work,
    reply = firstReplyAt(a),
    due = firstReplyDeadline(a),
    decision = decisionAt(a);
  const cmd = (action, label, ask, params = {}, children) => (
    <Command
      label={label}
      params={{ thread: a.thread, action, ...params }}
      ask={ask}
    >
      {children}
    </Command>
  );
  return (
    <details className="fairBox fairProgress">
      <summary>
        {hr ? "Команда и этапы" : "История и действия"}
        {a.offer
          ? " · Предложение"
          : a.appeal
            ? " · Пересмотр"
            : a.forwarded
              ? " · " + a.forwarded.role
              : ""}
      </summary>
      <p>
        Получено · {date(a.sent)}
        {a.seen && (
          <>
            <br />
            Резюме открыто · {date(a.seen)}
          </>
        )}
        {a.forwarded && (
          <>
            <br />
            Передано · {a.forwarded.role} · {date(a.forwarded.at)}
          </>
        )}
        {hr && due !== null && (
          <>
            <br />
            Срок первого ответа · {date(due)}
          </>
        )}
        {reply !== null && (
          <>
            <br />
            Первый ответ · {date(reply)}
          </>
        )}
        {decision !== null && (
          <>
            <br />
            Решение · {a.status}
            {a.decider && " · " + a.decider} · {date(decision)}
          </>
        )}
      </p>
      {a.blind &&
        !a.revealed &&
        (hr ? (
          <p>Личные данные скрыты кандидатом.</p>
        ) : (
          cmd("reveal", "Открыть контакты, резюме и письмо")
        ))}
      {a.managerRequest && <p>Запрошено рассмотрение руководителем</p>}
      {!hr &&
        !a.managerRequest &&
        a.terms.passport?.manager &&
        !a.status &&
        cmd("requestManager", "Передать запрос руководителю")}
      {hr &&
        !!w.team?.length &&
        cmd(
          "share",
          "Передать отклик",
          null,
          {},
          <select name="member">
            {w.team.map((m) => (
              <option key={m.uid} value={m.uid}>
                {m.name} · {m.role}
              </option>
            ))}
          </select>,
        )}
      {a.reviews?.map((m) => (
        <p key={m.uid}>
          {m.role} · {m.note || "Передано"}
        </p>
      ))}
      {a.reschedule && <p>Перенос встречи · {a.reschedule}</p>}
      {a.status === "Приглашение" &&
        !a.offer &&
        (!hr
          ? cmd("reschedule", "Запросить перенос", "Удобная дата и время")
          : a.reschedule &&
            cmd(
              "meeting",
              "Предложить время",
              "Место встречи",
              {},
              <input required type="datetime-local" name="date" />,
            ))}
      {a.offer ? (
        <p>Предложение о работе · {a.offer.text}</p>
      ) : (
        hr &&
        a.accepted &&
        cmd("offer", "Предложить работу", "Условия и дата выхода")
      )}
      {a.appeal ? (
        <>
          <p>Просьба о пересмотре · {a.appeal.text}</p>
          {a.appeal.reply ? (
            <p>Ответ · {a.appeal.reply}</p>
          ) : (
            hr &&
            cmd(
              "reconsider",
              "Ответить на запрос",
              "Пояснение",
              {},
              <label>
                <input type="checkbox" name="reopen" /> Вернуть на рассмотрение
                на 2 дня
              </label>,
            )
          )}
        </>
      ) : (
        !hr &&
        a.status === "Отказ" &&
        cmd(
          "appeal",
          "Попросить пересмотр",
          "Укажите ошибку или дополните информацию",
        )
      )}
      {a.cases?.map((c) => (
        <p key={c.opened}>
          {c.resolution || "Обращение направлено модератору"}
        </p>
      ))}
      {hr &&
        a.canContest &&
        cmd(
          "contestVote",
          "Обжаловать оценку",
          "Что должен проверить модератор?",
        )}
      {!hr && a.agentScore && (
        <>
          <h3>{a.agentName}</h3>
          <Metrics m={a.agentScore} />
        </>
      )}
      {a.previous && (
        <p>
          Предыдущее решение · {a.previous.reason} · {a.previous.explanation}
        </p>
      )}
      {!hr &&
        a.replyAt &&
        (a.vote ? (
          <p>Вы оценили ответ рекрутера</p>
        ) : (
          cmd(
            "vote",
            "Оценить ответ",
            null,
            {},
            <>
              <label>
                <select name="stars" defaultValue="" required>
                  <option disabled value="">
                    Оцените работу рекрутера
                  </option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} из 5
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input name="helpful" type="checkbox" /> Ответ полезен
              </label>
              <label>
                <input name="polite" type="checkbox" /> Общались уважительно
              </label>
            </>,
          )
        ))}
    </details>
  );
}
export function Assistant({ mode }) {
  const [text, set] = useState(""),
    [result, display] = useState(""),
    [busy, wait] = useState(false);
  if (!online || !remote.catalog?.assistant) return null;
  return (
    <details className="fairBox">
      <summary>Улучшить текст с ИИ</summary>
      <p>
        Вставьте обезличенный фрагмент. Редактор получит только этот текст.
        Проверьте предложение перед использованием.
      </p>
      <textarea
        value={text}
        onChange={(e) => set(e.target.value)}
        maxLength={4000}
        placeholder="Черновик без личных данных"
      />
      <button
        type="button"
        className="soft"
        disabled={busy || !text.trim()}
        onClick={async () => {
          wait(true);
          try {
            display((await api("assistant", { mode, text })).text);
          } catch (e) {
            display(e.message);
          } finally {
            wait(false);
          }
        }}
      >
        {busy ? "Редактируем…" : "Предложить правки"}
      </button>
      <p>{result}</p>
    </details>
  );
}
