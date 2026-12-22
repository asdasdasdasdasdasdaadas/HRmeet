import { noticeBlock, makeNotice, displayDue, originalDue } from "./fairness";
import React, { useState, useRef } from "react";
import { Bookmark, Clock3, FileText, X } from "./Icons";
import "./bulk.css";

export const selectionKey = (a) => (a.thread ?? a.id) + "-" + a.sent;
export function Bulk({
  items,
  selected,
  change,
  star,
  review,
  waiting,
  notify,
  jobs,
}) {
  const ref = useRef(null);
  const [targets, choose] = useState([]);
  const [error, warn] = useState("");
  const pending = selected.filter(waiting);
  const eligible = pending.filter((a) => !noticeBlock(a, jobs.get(a.id)));
  const allStarred = selected.every(star.is);
  const valid =
    targets.length > 0 &&
    targets.every((a) =>
      eligible.some((p) => selectionKey(p) === selectionKey(a)),
    );
  if (!items.length && !targets.length) return null;
  return (
    <div className="bulkBar">
      <label>
        <input
          type="checkbox"
          ref={(el) => {
            if (el)
              el.indeterminate =
                selected.length > 0 && selected.length < items.length;
          }}
          checked={!!items.length && selected.length === items.length}
          onChange={(e) =>
            change(e.target.checked ? items.map(selectionKey) : [])
          }
        />
        {selected.length
          ? "Выбрано · " + selected.length
          : "Выбрать все · " + items.length}
      </label>
      {!!selected.length && (
        <>
          <button onClick={() => star.set(selected, !allStarred)}>
            <Bookmark size={16} />
            {allStarred ? "Убрать из избранного" : "В избранное"}
          </button>
          <button
            disabled={!eligible.length}
            onClick={() => {
              choose(eligible);

              warn("");
              ref.current.showModal();
            }}
          >
            <Clock3 size={16} />
            Сообщить срок первого ответа · {eligible.length}
          </button>
          <button
            className="bulkReview"
            disabled={!pending.length}
            onClick={() => review(pending[0], pending, true)}
          >
            <FileText size={16} />
            Принять решения · {pending.length}
          </button>
          <button aria-label="Снять выбор" onClick={() => change([])}>
            <X size={17} />
          </button>
        </>
      )}
      {pending.length > eligible.length && (
        <small className="noticeRule">
          Исключено из рассылки · {pending.length - eligible.length}.
          Напоминание доступно, пока срок не прошёл, не сообщён ранее и первого
          ответа ещё не было.
        </small>
      )}
      <dialog
        ref={ref}
        className="deadlineBox"
        onClose={() => choose([])}
        aria-label="Срок первого ответа"
      >
        <div>
          <h2>Срок первого ответа</h2>
          <button aria-label="Закрыть" onClick={() => ref.current.close()}>
            <X />
          </button>
        </div>
        <p>
          Один раз на отклик. Срок зафиксирован при отклике. Уведомление не
          отмечает резюме просмотренным и не засчитывается как первый ответ или
          решение.
        </p>
        <strong>Получатели · {targets.length}</strong>
        <ul>
          {targets.map((a) => (
            <li key={selectionKey(a)}>
              {a.cv?.name} · {jobs.get(a.id)?.title}
              <small>
                {jobs.get(a.id)?.company} · до{" "}
                {displayDue(originalDue(a, jobs.get(a.id)))}
              </small>
              <details>
                <summary>Предпросмотр</summary>
                <p>{makeNotice(a, jobs.get(a.id), Date.now()).text}</p>
              </details>
            </li>
          ))}
        </ul>
        {!valid && <p role="alert">Список изменился. Проверьте получателей.</p>}
        {error && <p role="alert">{error}</p>}
        <button
          className="lime"
          disabled={!valid}
          onClick={() => {
            if (!notify(targets))
              return warn(
                "Список изменился. Закройте окно и проверьте получателей.",
              );
            ref.current.close();
            change([]);
          }}
        >
          Отправить · {targets.length}
        </button>
      </dialog>
    </div>
  );
}
