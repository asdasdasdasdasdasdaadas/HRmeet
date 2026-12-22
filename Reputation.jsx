import { online, remote } from "./remote";
import React, { useState } from "react";
import { StarIcon, HandshakeIcon, CaretRightIcon } from "@phosphor-icons/react";

// Synthetic demo aggregates only: sum of stars, number of ratings, respectful replies.
const samples = {
  Яндекс: [568, 122, 116],
  Авито: [419, 91, 87],
  "Т-Банк": [499, 111, 102],
  Ozon: [338, 80, 70],
  Кофемания: [104, 24, 21],
  Контур: [287, 60, 59],
};
export const reputationTitle = "Оценки работодателя";
export function canReview(app) {
  return !!(
    app.note ||
    ["Отказ", "Приглашение"].includes(app.status) ||
    app.messages?.some((m) => m.employer)
  );
}
function scores(company, vote) {
  const [stars, count, yes] = (online
    ? remote.catalog.scores[company]
    : samples[company]) || [0, 0, 0];
  if (online) vote = null;
  const total = online && count < 5 ? 0 : count + (vote ? 1 : 0),
    positive = yes + (vote?.polite ? 1 : 0);
  return {
    total,
    positive,
    rating: total ? Math.round(((stars + (vote?.stars || 0)) * 10) / total) / 10 : null,
    courtesy: total ? Math.round((100 * positive) / total) : null,
  };
}
export function matchesReputation(company, vote, minRating, minCourtesy) {
  if (!minRating && !minCourtesy) return true;
  const { total, rating, courtesy } = scores(company, vote);
  return total > 0 && rating >= minRating && courtesy >= minCourtesy;
}
export const formatRating = value =>
  value.toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function summary(company, vote) {
  const values = scores(company, vote);
  return {
    ...values,
    rating: values.total ? formatRating(values.rating) : "—",
    courtesy: values.total ? values.courtesy + "%" : "—",
  };
}
export function Reputation({ company, vote, open, full = false }) {
  const { rating, courtesy, total } = summary(company, vote);
  const label =
    company +
    (total
      ? " · Рейтинг работодателя " +
        rating +
        " из 5 · Индекс вежливости " +
        courtesy
      : " · Рейтинг и вежливость: мало оценок");
  return (
    <button
      type="button"
      className={full ? "repSummary" : "repInline"}
      aria-haspopup="dialog"
      aria-label={label}
      title={label}
      onClick={open}
    >
      <span>
        <StarIcon className="ratingStar" weight="fill" size={16} />
        {full && "Рейтинг работодателя"}
        <b>{rating}</b>
      </span>
      <span>
        <HandshakeIcon className="ratingHand" size={18} />
        {full && "Индекс вежливости"}
        <b>{courtesy}</b>
      </span>
      {full && (
        <small>
          {online && !total ? "Мало оценок" : "Оценки кандидатов"}
          {!online && " · Демо"} <CaretRightIcon size={14} />
        </small>
      )}
    </button>
  );
}
export function ReputationDialog({
  company,
  vote,
  eligible,
  employer,
  save,
  Logo,
}) {
  const { rating, courtesy, total, positive } = summary(company, vote);
  const [stars, rate] = useState(vote?.stars || 0);
  const [polite, choose] = useState(vote?.polite);
  const [hover, preview] = useState(0);
  return (
    <div className="reputationDetails">
      <div className="replyEmployer">
        <Logo company={company} />
        <div>
          <b>{company}</b>
          <small>
            {online && !total ? "Мало оценок" : "Оценок кандидатов — " + total}
            {!online && " · Демо"}
          </small>
        </div>
      </div>
      <div className="repFact">
        <StarIcon className="ratingStar" weight="fill" size={21} />
        <strong>Рейтинг работодателя</strong>
        <b>
          {rating} {total > 0 && <em>/ 5</em>}
        </b>
      </div>
      <p>Средняя оценка процесса найма по пятибалльной шкале.</p>
      <div className="repFact">
        <HandshakeIcon className="ratingHand" size={23} />
        <strong>Индекс вежливости</strong>
        <b>{courtesy}</b>
      </div>
      <p>
        {total ? (
          <>
            Уважительным назвали общение {positive} из {total} кандидатов.
            Скорость ответа на индекс не влияет.
          </>
        ) : online ? (
          "Покажем рейтинг и вежливость после оценок пяти разных кандидатов."
        ) : (
          "Пока нет оценок общения."
        )}
      </p>
      {!employer &&
        (eligible || vote ? (
          <div className="repForm">
            <h3>{vote ? "Ваша оценка" : "Оцените опыт найма"}</h3>
            <div
              className="repStars"
              role="group"
              aria-label="Оценка процесса найма"
              onMouseLeave={() => preview(0)}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-label={n + " из 5"}
                  aria-pressed={stars === n}
                  className={(hover || stars) >= n ? "active" : ""}
                  onMouseEnter={() => preview(n)}
                  onClick={() => rate(n)}
                >
                  <StarIcon
                    size={30}
                    weight={(hover || stars) >= n ? "fill" : "regular"}
                  />
                </button>
              ))}
            </div>
            <div>С вами общались уважительно?</div>
            <div
              className="repChoices"
              role="group"
              aria-label="Вежливость работодателя"
            >
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  aria-pressed={polite === v}
                  onClick={() => choose(v)}
                >
                  {v ? "Да" : "Нет"}
                </button>
              ))}
            </div>
            <small>
              Одна оценка на компанию.{" "}
              {!online && "Сохраняется только в этом браузере."}
            </small>
            <button
              className="lime"
              disabled={
                !stars ||
                polite === undefined ||
                (stars === vote?.stars && polite === vote?.polite)
              }
              onClick={() => save({ stars, polite })}
            >
              {vote ? "Сохранить изменения" : "Сохранить оценку"}
            </button>
          </div>
        ) : (
          <small>
            Оценить компанию можно после приглашения, отказа или сообщения
            работодателя в чате.
          </small>
        ))}
    </div>
  );
}
