import { isFast, timeLabel } from "./replySpeed";
import {
  decisionAt,
  displayDue,
  firstReplyAt,
  firstReplyOutcome,
  promiseDate,
} from "./fairness";
import React from "react";
import { ClockCountdownIcon, InfoIcon } from "@phosphor-icons/react";
import { ChevronRight } from "./Icons";

const forms = new Intl.PluralRules("ru");
export function duration(days) {
  if (!Number.isFinite(days) || days < 0) return "Нет данных";
  if (days < 1) return "Менее дня";
  return (
    days +
    " " +
    ({ one: "день", few: "дня", many: "дней" }[forms.select(days)] || "дня")
  );
}
const percent = (rate) => (Number.isFinite(rate) ? rate + "%" : "Нет данных");

export function ReplyBadge({ job, open }) {
  if (job.applyTo) return <small>Отклик напрямую</small>;
  const { days, rate, company } = job;
  const actual = Number.isFinite(job.medianMinutes);
  const headline = actual
    ? timeLabel(job.medianMinutes)
    : job.owner
      ? duration(days)
      : "Обычно за " + (days === 1 ? "день" : duration(days));
  return (
    <button
      className="replyBadge"
      onClick={() => open("Статистика ответов", job.id)}
      aria-haspopup="dialog"
      aria-label={
        company +
        ". " +
        (job.owner
          ? actual
            ? "Медиана первого ответа — "
            : "Срок первого ответа — "
          : "") +
        headline +
        ". С первым ответом — " +
        percent(rate) +
        ". Статистика ответов"
      }
    >
      <i data-fast={isFast(job)}>
        <ClockCountdownIcon size={20} />
      </i>
      <span>
        <strong>{headline}</strong>
        <small>
          {job.owner
            ? actual
              ? "Медиана первого ответа"
              : "Срок первого ответа"
            : Number.isFinite(rate)
              ? "С первым ответом " + percent(rate)
              : "Нет статистики"}
        </small>
      </span>
      <ChevronRight size={14} />
    </button>
  );
}

export function ReplyMetrics({ job, open }) {
  const metrics = (
    <>
      <div>
        <strong>{duration(job.days)}</strong>
        <span>{job.owner ? "Срок первого ответа" : "До первого ответа"}</span>
      </div>
      <div>
        <strong>{percent(job.rate)}</strong>
        <span>С первым ответом</span>
      </div>
      {job.owner && (
        <>
          <div>
            <strong>{timeLabel(job.medianMinutes)}</strong>
            <span>Медиана первого ответа</span>
          </div>
          <div>
            <strong>{percent(job.onTimeRate)}</strong>
            <span>Первые ответы в срок</span>
          </div>
        </>
      )}
    </>
  );
  if (!open)
    return (
      <div className={"replyMetrics" + (job.owner ? " actualReplies" : "")}>
        {metrics}
      </div>
    );
  return (
    <button
      className="replySummary"
      aria-haspopup="dialog"
      onClick={() => open("Статистика ответов", job.id)}
    >
      <span className="replyHeading">
        Как отвечают <InfoIcon size={18} />
      </span>
      <div className={"replyMetrics" + (job.owner ? " actualReplies" : "")}>
        {metrics}
      </div>
      <small>
        {job.owner ? "По этой вакансии · 30 дней" : "За последние 30 дней"}
      </small>
    </button>
  );
}

export function ReplyDetails({ job, Logo, application, closed }) {
  const active = application && application.status !== "Отозван";
  const due = active ? promiseDate(application, job) : null;
  const reply = active ? firstReplyAt(application) : null;
  const decision = active ? decisionAt(application) : null;
  return (
    <div className="replyDetails">
      <div className="replyEmployer">
        <Logo company={job.company} />
        <div>
          <b>{job.company}</b>
          <small>
            {job.owner ? "По этой вакансии · 30 дней" : "За последние 30 дней"}
          </small>
        </div>
      </div>
      <ReplyMetrics job={job} />
      {active && (
        <div className="replyEstimate">
          <ClockCountdownIcon size={20} />
          <span>
            {due !== null && (
              <>
                Срок первого ответа · {displayDue(due)}
                <br />
              </>
            )}
            {reply !== null
              ? "Первый ответ · " + displayDue(reply)
              : closed
                ? "Первого ответа не было"
                : firstReplyOutcome(application, Date.now(), due) === "overdue"
                  ? "Срок первого ответа прошёл. Ответа пока нет."
                  : "Первого ответа пока нет"}
            <br />
            {decision !== null
              ? "Решение · " + application.status + " · " + displayDue(decision)
              : closed
                ? "Решение не сообщено"
                : "Решения пока нет"}
          </span>
        </div>
      )}
      {job.owner ? (
        <>
          <p>
            <b>Срок первого ответа</b> указывает работодатель. В показателе
            «Первые ответы в срок» учитываем первые ответы и пропущенные сроки.
            Если срок ещё не истёк и ответа пока нет, отклик в расчёт не входит.
            Отдельный срок решения не заявлен.
          </p>
          <p>
            <b>Медиана первого ответа</b> показывает, за какое время компания
            ответила на половину откликов среди получивших ответ. Каждую метрику
            показываем от пяти наблюдений.
          </p>
          <p>
            В фильтр «Первый ответ за 24 часа» попадают вакансии, где за сутки
            дали первый ответ минимум по 80% откликов. Для расчёта нужно хотя бы
            пять откликов старше суток.
          </p>
        </>
      ) : (
        <p>
          <b>До первого ответа</b> — медианное время с момента отклика до
          первого ответа компании. В вашем случае срок может отличаться.
        </p>
      )}
      <p>
        <b>Первый ответ</b> — личное сообщение, обратная связь по резюме,
        приглашение или отказ. Просмотр резюме и групповое уведомление не
        считаются первым ответом. <b>Решение</b> — приглашение или отказ.
        Просрочка не означает отказ.
      </p>
      {!window.HR_SERVER && <small>Демонстрационные данные</small>}
    </div>
  );
}
