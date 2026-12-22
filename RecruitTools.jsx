import { Assistant } from "./Standard";
import { Progress } from "./Standard";
import React, { useState } from "react";

import {
  X,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Check,
  MessageCircle,
  Bookmark,
} from "./Icons";
import { CandidateResume } from "./Candidate";
import { FeedbackDecision } from "./Hiring";

const criteria = [
  "Опыт по вакансии",
  "Профессиональные навыки",
  "Примеры работ и результатов",
];
export function score(n) {
  const values = Object.values(n?.ratings || {}).filter(Boolean);
  return values.length === criteria.length
    ? Math.round((values.reduce((a, b) => a + b) / values.length) * 10) / 10
    : 0;
}
const grades = ["Без оценки", "До 3", "От 3 до 4", "4 и выше"];
export const grade = (n) =>
  grades[!score(n) ? 0 : score(n) < 3 ? 1 : score(n) < 4 ? 2 : 3];
function flip(values, g, v) {
  const list = values[g.id] || [];
  return {
    ...values,
    [g.id]: list.includes(v)
      ? list.filter((x) => x !== v)
      : g.single
        ? [v]
        : [...list, v],
  };
}
function FilterSection({ g, values, change, result, initial }) {
  const [q, search] = useState("");
  const [open, toggle] = useState(initial);
  const list = values[g.id] || [];
  const base = open ? result(values, g.all ? null : g.id) : [];
  const visible = (open ? g.options : [])
    .map((v) => ({
      v,
      text: g.render?.(v) || v,
      n: base.filter((a) => g.check(a, v)).length,
    }))
    .filter((x) => x.text.toLowerCase().includes(q.trim().toLowerCase()));
  if (g.id === "jobs") visible.sort((a, b) => b.n - a.n);
  return (
    <div className="facet">
      <button
        className="facetTitle"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {g.title}
        {!!list.length && <b>{list.length}</b>}
        <ChevronRight size={17} />
      </button>
      {open && (
        <div className="facetBody">
          {g.options.length > 7 && (
            <input
              className="facetQuery"
              aria-label={"Поиск · " + g.title}
              type="search"
              value={q}
              placeholder={
                g.id === "jobs" ? "Должность или компания" : "Поиск по списку"
              }
              onChange={(e) => search(e.target.value)}
            />
          )}
          {g.all && <small>Должны выполняться все выбранные условия</small>}
          <div className="facetChoices">
            {visible.map(({ v, text, n }) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={list.includes(v)}
                  onChange={() => change(flip(values, g, v))}
                />
                <span>{text}</span>
                <small>{n}</small>
              </label>
            ))}
            {!visible.length && <p>Нет совпадений</p>}
          </div>
        </div>
      )}
    </div>
  );
}
export function FilterBar({
  groups,
  filters,
  set,
  clear,
  count,
  query,
  type,
  sorter,
  result,
}) {
  const ref = React.useRef(null);
  const [draft, edit] = useState(null);
  React.useLayoutEffect(() => {
    if (draft && !ref.current.open) ref.current.showModal();
  }, [draft]);
  const picked = (values) =>
    groups.flatMap((g) => (values[g.id] || []).map((v) => ({ g, v })));
  const selected = picked(filters);
  const quick = [
    ["extra", "Избранные"],
    ["fit", "Все совпали", "Полное совпадение"],
    ["availability", "Готов работать"],
    ["extra", "Без обратной связи"],
    ["period", "За сутки"],
  ];
  function chips(values, update) {
    return picked(values)
      .filter(
        ({ g, v }) =>
          update !== set || !quick.some(([id, t]) => id === g.id && v === t),
      )
      .map(({ g, v }) => {
        const text = g.render?.(v) || v;
        return (
          <button
            key={g.id + v}
            aria-label={"Убрать · " + text}
            onClick={() => update(flip(values, g, v))}
          >
            {text}
            <X size={14} />
          </button>
        );
      });
  }
  function close() {
    ref.current.close();
    edit(null);
  }
  return (
    <div className="filterWrap">
      <div className="filterTop">
        <label>
          {query.icon}
          <input
            type="search"
            aria-label="Поиск кандидатов"
            value={query.value}
            onChange={(e) => type(e.target.value)}
            placeholder="Имя, навык, должность или город"
          />
        </label>
        <button
          className="showFilters"
          aria-haspopup="dialog"
          aria-expanded={!!draft}
          onClick={() => {
            edit(filters);
          }}
        >
          <SlidersHorizontal size={19} />
          Фильтры{!!selected.length && <b>{selected.length}</b>}
        </button>
        {sorter}
      </div>
      <div className="fastFilters">
        {quick.map(([id, v, text]) => {
          const g = groups.find((g) => g.id === id);
          if (!g?.options.includes(v)) return null;
          const active = filters[id]?.includes(v) || false;
          return (
            <button
              key={v}
              aria-pressed={active}
              onClick={() => set(flip(filters, g, v))}
            >
              {active ? <Check size={15} /> : <span>+</span>}
              {text || v}
            </button>
          );
        })}
      </div>
      {(selected.length > 0 || query.value) && (
        <div className="activeFilters">
          <strong aria-live="polite">Найдено · {count}</strong>
          {chips(filters, set)}
          <button className="clearFacets" onClick={clear}>
            Сбросить всё
          </button>
        </div>
      )}
      <dialog
        ref={ref}
        className="facetPanel"
        aria-label="Фильтры кандидатов"
        onCancel={() => edit(null)}
        onClick={(e) => {
          if (
            e.target === ref.current &&
            e.clientX < ref.current.getBoundingClientRect().left
          )
            close();
        }}
      >
        {draft && (
          <>
            <div className="facetHead">
              <h2>Фильтры</h2>
              <button aria-label="Закрыть фильтры" onClick={close}>
                <X size={21} />
              </button>
            </div>
            <div className="facetScroll">
              {query.value && <p>По запросу «{query.value}»</p>}
              {!!picked(draft).length && (
                <div className="activeFilters">{chips(draft, edit)}</div>
              )}
              {groups.map((g) => (
                <FilterSection
                  key={g.id}
                  g={g}
                  initial={
                    g.id === "availability" ||
                    g.id === "fit" ||
                    !!draft[g.id]?.length
                  }
                  values={draft}
                  change={edit}
                  result={result}
                />
              ))}
            </div>
            <div className="facetFooter">
              <button className="soft" onClick={() => edit({})}>
                Сбросить
              </button>
              <button
                className="lime"
                onClick={() => {
                  set(draft);
                  close();
                }}
                aria-live="polite"
              >
                Показать · {result(draft).length}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
export function Assessment({
  a,
  job,
  meta,
  patch,
  respond,
  checkExplanation,
  chat,
  closed,
  prev,
  next,
  index,
  total,
  date,
  mode,
  say,
}) {
  const [tab, go] = useState(mode || "Оценка");
  const [preview, show] = useState(false);
  const pane = React.useRef(null);
  React.useLayoutEffect(() => {
    pane.current.scrollTop = 0;
    pane.current.closest(".dialog").scrollTop = 0;
  }, []);
  React.useLayoutEffect(() => {
    pane.current.scrollTop = 0;
  }, [tab, preview]);
  const cv = a.cv || { name: "Соискатель" },
    ratings = meta.ratings || {};
  const feedback = [
    meta.good?.trim() && "Сильные стороны\n" + meta.good.trim(),
    meta.advice?.trim() && "Рекомендации\n" + meta.advice.trim(),
    meta.share &&
      score(meta) &&
      criteria.map((c) => c + " — " + ratings[c] + "/5").join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
  const available = !closed && a.status !== "Отозван";
  return (
    <div className="reviewWork">
      <div className="reviewNav">
        <button
          disabled={!prev}
          onClick={prev}
          aria-label="Предыдущий кандидат"
        >
          <ChevronLeft size={18} />
        </button>
        {index + 1} из {total}
        <button disabled={!next} onClick={next} aria-label="Следующий кандидат">
          <ChevronRight size={18} />
        </button>
        <button
          aria-pressed={!!meta.star}
          onClick={() => patch({ star: !meta.star })}
        >
          <Bookmark size={18} fill={meta.star ? "currentColor" : "none"} />
          {meta.star ? "В избранном" : "В избранное"}
        </button>
        <button onClick={chat}>
          <MessageCircle size={19} />
          Чат
        </button>
      </div>
      <div className="reviewPanes">
        <div className="resumePane">
          <Progress a={a} hr />
          {a.cvErased || !a.cv ? <p>Копия резюме удалена. История отклика сохранена.</p> : <CandidateResume a={a} job={job} date={date} />}
        </div>
        <div className="scorePane" ref={pane}>
          {a.clarify &&
            !a.feedback?.some((f) => !f.kind && f.at > a.clarify) && (
              <p className="listedTerms">
                Кандидат попросил пояснить отказ. Дополните ответ во вкладке
                «Обратная связь».
              </p>
            )}
          <div className="reviewTabs">
            {["Оценка", "Обратная связь", "Решение"].map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => go(t)}>
                {t}
              </button>
            ))}
          </div>
          {tab === "Оценка" && (
            <>
              <div className="scoreHeading">
                <h3>Оценка резюме</h3>
                <b>{score(meta) || "—"} / 5</b>
              </div>
              <small>
                Видно только в кабинете. Оцените три критерия, чтобы получить
                средний балл.
              </small>
              {criteria.map((c) => (
                <div className="rubric" key={c}>
                  <strong>{c}</strong>
                  <div>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <button
                        key={i}
                        aria-label={c + " · " + i}
                        aria-pressed={ratings[c] === i}
                        onClick={() =>
                          patch({
                            ratings: {
                              ...ratings,
                              [c]: ratings[c] === i ? 0 : i,
                            },
                          })
                        }
                      >
                        {i}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <label>
                Заметка для себя
                <textarea
                  value={meta.text || ""}
                  placeholder="Что уточнить на встрече?"
                  onChange={(e) => patch({ text: e.target.value })}
                />
              </label>
              <small>Изменения сохраняются автоматически</small>
              <button className="lime" onClick={() => go("Обратная связь")}>
                Дать обратную связь
              </button>
            </>
          )}
          {tab === "Обратная связь" && (
            <>
              {a.feedback
                ?.filter((f) => f.kind !== "deadline")
                .map((f) => (
                  <details key={f.at}>
                    <summary>Отправлено · {date(f.at)}</summary>
                    <p>{f.text}</p>
                  </details>
                ))}
              {!available ? (
                <p>Переписка по отклику завершена.</p>
              ) : preview ? (
                <>
                  <h3>Получатель · {cv.name}</h3>
                  <Assistant mode="Обратная связь" />
                  <p className="reviewLetter">{feedback}</p>
                  <button
                    className="lime"
                    onClick={async () => {
                      if (
                        !(await respond({
                          feedback: [
                            ...(a.feedback || []),
                            { text: feedback, at: Date.now() },
                          ],
                        }))
                      )
                        return;
                      patch({ good: "", advice: "", share: false });
                      show(false);
                      say("Обратная связь отправлена");
                    }}
                  >
                    Отправить кандидату
                  </button>
                  <button className="soft" onClick={() => show(false)}>
                    Изменить
                  </button>
                </>
              ) : (
                <>
                  <small>
                    Кандидат увидит сообщение в откликах и чате. Статус отклика
                    сохранится.
                  </small>
                  <label>
                    Сильные стороны
                    <textarea
                      value={meta.good || ""}
                      onChange={(e) => patch({ good: e.target.value })}
                      placeholder="Какие примеры из резюме особенно полезны для этой роли?"
                    />
                  </label>
                  <label>
                    Что можно улучшить
                    <textarea
                      value={meta.advice || ""}
                      onChange={(e) => patch({ advice: e.target.value })}
                      placeholder="Каких деталей или результатов не хватает?"
                    />
                  </label>
                  {!!score(meta) && (
                    <label className="shareScore">
                      <input
                        type="checkbox"
                        checked={!!meta.share}
                        onChange={(e) => patch({ share: e.target.checked })}
                      />
                      Приложить баллы по критериям
                    </label>
                  )}
                  <button
                    className="lime"
                    disabled={!meta.good?.trim() && !meta.advice?.trim()}
                    onClick={() => show(true)}
                  >
                    Предпросмотр сообщения
                  </button>
                </>
              )}
            </>
          )}
          {tab === "Решение" && (
            <>
              {mode && a.status && next && (
                <button className="lime" onClick={next}>
                  Следующий кандидат <ChevronRight size={17} />
                </button>
              )}
              {a.note && <p className="reviewLetter">{a.note}</p>}
              {!available ? (
                <p>Набор завершён или отклик отозван.</p>
              ) : !a.status ||
                (window.HR_SERVER && a.status === "Приглашение" && !a.offer) ? (
                <FeedbackDecision
                  key={a.status || "new"}
                  rejectOnly={!!a.status}
                  name={cv.name}
                  job={job}
                  terms={a.terms || job}
                  checkExplanation={checkExplanation}
                  draft={meta.decision}
                  remember={(decision) => patch({ decision })}
                  send={async (d) => {
                    if (!(await respond(d))) return;
                    patch({ decision: null });
                    say("Решение отправлено");
                  }}
                />
              ) : (
                <strong>
                  {a.accepted ? "Встреча подтверждена" : a.status}
                </strong>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
