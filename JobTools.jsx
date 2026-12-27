import React, { useState } from "react";
import { fit } from "./fit.js";
import "./job-tools.css";

export function Fit({ job, cvs, full }) {
  const [chosen, select] = useState("");
  const scores = cvs
    .map((c) => fit(c, job))
    .filter((s) => s.rows.length)
    .sort((a, b) => b.score - a.score);
  if (!scores.length) return null;
  const result = (full && scores.find((s) => s.cv.key === chosen)) || scores[0];
  const caption = "Совпадение " + result.score + "%";
  if (!full) return <span className="fitLabel">{caption}</span>;
  return (
    <details className="fitDetail">
      <summary>
        {caption} · {result.cv.title}
      </summary>
      {scores.length > 1 && (
        <select
          aria-label="Резюме для сравнения"
          value={chosen}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Лучшее совпадение</option>
          {scores.map(({ cv }) => (
            <option key={cv.key} value={cv.key}>
              {cv.title}
            </option>
          ))}
        </select>
      )}
      {result.rows.map((r) => (
        <div key={r.label}>
          <span>
            {r.label} {r.note && " · " + r.note}
          </span>
          <b>{Math.round(r.ratio * 100)}%</b>
        </div>
      ))}
      <small>
        Ориентир по данным резюме. Больше всего весят навыки и слова в названии
        должности. Оценку видите только вы.
      </small>
    </details>
  );
}
export function JobTools({
  db,
  update,
  openJob,
  searches,
  save,
  restore,
  history,
  guest,
  current,
  allowSave,
  cursorNow,
}) {
  const [panel, set] = useState("");
  const toggle = (k) => set(k === panel ? "" : k);
  const total = new Set(searches.flatMap((s) => s.news.map((j) => j.id))).size;
  const change = (id, change) =>
    update({
      searches: db.searches.flatMap((s) =>
        s.id !== id ? [s] : change ? [{ ...s, ...change }] : [],
      ),
    });
  const remove = (id) =>
    update({
      viewed: db.viewed.filter((i) => i !== id),
      viewTimes: Object.fromEntries(
        Object.entries(db.viewTimes || {}).filter(([i]) => Number(i) !== id),
      ),
    });
  const row = (j, date) => (
    <div className="jtRow" key={j.id}>
      <button onClick={() => openJob(j.id)}>
        {j.title}
        <small>
          {j.company} · {j.city}
          {date && db.viewTimes?.[j.id]
            ? " · " +
              new Date(db.viewTimes[j.id]).toLocaleString("ru-RU", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })
            : ""}
        </small>
      </button>
      {date && (
        <button
          aria-label={"Убрать из истории " + j.title}
          onClick={() => remove(j.id)}
        >
          ×
        </button>
      )}
    </div>
  );
  return (
    <section className="jobTools" aria-label="Мои вакансии">
      <div className="jtActions">
        {allowSave && (
          <button
            onClick={() => {
              if (!current) save();
              set("saved");
            }}
          >
            {current ? "Поиск сохранён" : "+ Сохранить поиск"}
          </button>
        )}
        <button
          aria-expanded={panel === "saved"}
          onClick={() => toggle("saved")}
        >
          Мои поиски · {searches.length}
          {!!total && <b>Новых · {total}</b>}
        </button>
        <button
          aria-expanded={panel === "history"}
          onClick={() => toggle("history")}
        >
          История просмотров · {history.length}
        </button>
      </div>
      {panel === "saved" && (
        <div className="jtPanel">
          <h2>Сохранённые поиски</h2>
          <small>
            Подписка показывает новые вакансии на сайте.
            {guest
              ? " Поиски хранятся в этом браузере."
              : " Уведомления приходят в колокольчик."}
          </small>
          {!searches.length && (
            <p>Задайте условия поиска и нажмите «Сохранить поиск».</p>
          )}
          {searches.map(({ item: s, news }) => (
            <div className="jtGroup" key={s.id}>
              <button
                onClick={() => {
                  restore(s);
                  set("");
                }}
              >
                {s.filters.q || "Все вакансии"} · {s.region}
                <small>{s.labels.join(" · ") || "Без фильтров"}</small>
              </button>
              <div className="jtActions">
                <button
                  onClick={() => {
                    restore(s);
                    set("");
                  }}
                >
                  Открыть поиск
                </button>
                <label>
                  <input
                    type="checkbox"
                    checked={s.subscribed}
                    onChange={() =>
                      change(s.id, { subscribed: !s.subscribed, ...cursorNow })
                    }
                  />{" "}
                  Подписка
                </label>
                <button onClick={() => change(s.id, null)}>Удалить</button>
              </div>
              {!!news.length && (
                <>
                  <h3>Новые вакансии · {news.length}</h3>
                  {news.map((j) => row(j, false))}
                  <button onClick={() => change(s.id, cursorNow)}>
                    Отметить прочитанными
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {panel === "history" && (
        <div className="jtPanel">
          <h2>История просмотров</h2>
          {history.length ? (
            <>
              <small>Последние 50 вакансий во всех городах</small>
              {history.map((j) => row(j, true))}
              <button onClick={() => update({ viewed: [], viewTimes: {} })}>
                Очистить историю
              </button>
            </>
          ) : (
            <p>Здесь появятся просмотренные вакансии.</p>
          )}
        </div>
      )}
    </section>
  );
}
