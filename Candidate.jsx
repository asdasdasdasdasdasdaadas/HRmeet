import React from "react";
import { experiences } from "./data";
import {
  CheckCircleIcon,
  MinusCircleIcon,
  CaretDownIcon,
} from "@phosphor-icons/react";

const tokens = (s) => [
  ...new Set(
    (s || "")
      .split(/[,;\n]+/)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
const norm = (s) =>
  s.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
export function availability(a) {
  const mode = a.searchMode || a.cv?.mode;
  return (
    {
      "Рассматриваю предложения": "Рассматривает предложения",
      "Активно ищу работу": "Активно ищет работу",
      "Не ищу работу": "Не ищет работу",
      "Готов работать": "Готов работать",
      "Статус не подтверждён": "Статус не подтверждён",
    }[mode] || "Статус не указан"
  );
}
export function SearchBadge({ a }) {
  const label = availability(a);
  return (
    <span
      className="searchBadge"
      title="Статус на момент отклика"
      data-tone={
        label.startsWith("Рассм")
          ? "open"
          : label.startsWith("Готов") || label.startsWith("Актив")
            ? "ready"
            : "idle"
      }
    >
      {label}
    </span>
  );
}
export function match(a, job) {
  const cv = a.cv || {},
    skills = new Set(tokens(cv.skills).map(norm));
  const checks = tokens(job.skills).map((label) => ({
    label,
    ok: skills.has(norm(label)),
  }));
  if (job.exp && job.exp !== experiences[0])
    checks.push({
      label: "Опыт · " + job.exp,
      ok:
        cv.exp === job.exp ||
        (experiences.indexOf(job.exp) > 0 &&
          experiences.indexOf(cv.exp) > experiences.indexOf(job.exp)),
    });
  if (job.format)
    checks.push({
      label: "Формат · " + job.format,
      ok: cv.format === job.format,
    });
  const count = checks.filter((x) => x.ok).length,
    total = checks.length;
  const label = !total
    ? "Нет критериев"
    : count === total
      ? "Все совпали"
      : count
        ? "Частично"
        : "Нет совпадений";
  return { checks, count, total, label };
}
export function Match({ a, job, full = false }) {
  const { checks, count, total } = match(a, job);
  const summary = (
    <div className="fitLabel" data-full={count === total} data-empty={!count}>
      <b>{total ? "Совпало " + count + " из " + total : "Нет критериев"}</b>
      {total > 0 && (
        <div className="fitTrack">
          <i style={{ width: (100 * count) / total + "%" }} />
        </div>
      )}
    </div>
  );
  if (!full || !total) return summary;
  return (
    <details className="fitDetail">
      <summary>
        {summary}
        <span>
          Требования <CaretDownIcon />
        </span>
      </summary>
      {checks.map(({ label, ok }, i) => (
        <div className="fitCheck" key={i}>
          {ok ? (
            <CheckCircleIcon className="matchedIcon" weight="fill" />
          ) : (
            <MinusCircleIcon />
          )}
          {label}
          <small>{ok ? "Совпало" : "Уточнить"}</small>
        </div>
      ))}
      <p>
        Проверяем названия навыков, минимальный опыт и формат работы. Если
        данных нет или формулировка отличается, уточните у кандидата.
      </p>
    </details>
  );
}
export function CandidateResume({ a, job, date }) {
  const cv = a.cv || {};
  return (
    <div className="candidateResume">
      <div className="cvTop">
        {cv.photo ? (
          <img src={cv.photo} alt="" />
        ) : (
          <i>{cv.name?.[0] || "?"}</i>
        )}
        <div>
          <h2>{cv.name || "Соискатель"}</h2>
          <SearchBadge a={a} />
        </div>
      </div>
      <h3>{cv.title}</h3>
      <div className="cvFacts">
        {[
          String(cv.salary || "").replaceAll(" ", "\u00a0"),
          cv.city,
          cv.exp,
          cv.format,
          cv.employment,
        ]
          .filter(Boolean)
          .join(" · ")}
      </div>
      <div className="cvJob">
        <small>Отклик · {date(a.sent)}</small>
        <b>
          {job.title} · {job.company}
        </b>
        <Match a={a} job={job} full />
      </div>
      {cv.skills && (
        <>
          <h4>Ключевые навыки</h4>
          <div className="cvTags">
            {tokens(cv.skills).map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
        </>
      )}
      {[
        [a.letter, "Сопроводительное письмо"],
        [cv.history, "Опыт работы"],
        [cv.projects, "Проекты"],
        [cv.about, "О себе"],
        [cv.education, "Образование"],
        [cv.courses, "Курсы и сертификаты"],
        [cv.languages, "Языки"],
        [[cv.phone, cv.contact, cv.url].filter(Boolean).join("\n"), "Контакты"],
      ].map(
        ([value, label]) =>
          value && (
            <React.Fragment key={label}>
              <h4>{label}</h4>
              {value.split(/\n\n+/).map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </React.Fragment>
          ),
      )}
    </div>
  );
}
