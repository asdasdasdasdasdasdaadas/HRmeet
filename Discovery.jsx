import React, { useState } from "react";
import {
  ChevronUp,
  ChevronDown,
  Check,
  Plus,
  Pencil,
  ArrowRight,
  MapPin,
} from "./Icons";
import "./discovery.css";

const rub = (n) => Number(n).toLocaleString("ru-RU") + " ₽";
const words = (s) =>
  s
    .toLowerCase()
    .split(/[^а-яёa-z0-9]+/)
    .filter(
      (w) =>
        w.length > 3 &&
        !["старший", "стажёр", "менеджер", "специалист"].includes(w),
    );
function similarity(a, b) {
  const title = words(a.title),
    skills = words(a.skills);
  const commonRole = words(b.title).some((w) => title.includes(w));
  const commonSkills = words(b.skills).filter((w) => skills.includes(w)).length;
  const salaryOverlap = a.min <= b.max && b.min <= a.max;
  return (
    20 * commonRole +
    8 * commonSkills +
    3 * (a.format === b.format) +
    2 * (a.exp === b.exp) +
    2 * (a.city === b.city) +
    2 * salaryOverlap
  );
}
export function Related({ job, pool, relevance, render, all }) {
  const [personal, setPersonal] = useState(false);
  const matches = pool
    .filter((x) => x.id !== job.id)
    .map((x) => ({ x, score: similarity(job, x), fit: relevance(x) }));
  const similar = matches
    .filter((m) => m.score >= 8)
    .sort((a, b) => b.score - a.score || a.x.age - b.x.age);
  const suggestions = matches.sort(
    (a, b) => b.fit - a.fit || b.score - a.score || a.x.age - b.x.age,
  );
  const list = similar.length && !personal ? similar : suggestions;
  return (
    <section className="discovery" aria-label="Подборки вакансий">
      <div className="discoveryHead">
        <h2>
          {similar.length && !personal ? "Похожие вакансии" : "Рекомендуем вам"}
        </h2>
        <button onClick={all}>
          Все вакансии <ArrowRight size={17} />
        </button>
      </div>
      {similar.length > 0 && (
        <div className="relatedModes" role="group" aria-label="Тип подборки">
          <button aria-pressed={!personal} onClick={() => setPersonal(false)}>
            По условиям и навыкам
          </button>
          <button aria-pressed={personal} onClick={() => setPersonal(true)}>
            Для вас
          </button>
        </div>
      )}
      <div className="discoveryGrid">
        {list.slice(0, 4).map(({ x }) => render(x))}
      </div>
      {!list.length && (
        <p>
          Пока нет других открытых вакансий с такими условиями. Попробуйте
          изменить регион поиска.
        </p>
      )}
    </section>
  );
}

export function CompanyPicks({ items, selected, save, render }) {
  const [draft, setDraft] = useState(null);
  if (!items.length || (!save && !selected.length)) return null;
  const move = (i, d) => {
    const next = [...draft];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setDraft(next);
  };
  return (
    <section className="discovery featured">
      <div className="discoveryHead">
        <h2>Компания рекомендует</h2>
        {save && !draft && (
          <button onClick={() => setDraft(selected.map((x) => x.id))}>
            <Pencil size={17} />
            Изменить
          </button>
        )}
      </div>
      {draft ? (
        <div className="featureEdit">
          <p>
            Выберите до трёх вакансий и расставьте их в нужном порядке. Если
            убрать все, подборка исчезнет со страницы.
          </p>
          {[
            ...draft.map((id) => items.find((x) => x.id === id)),
            ...items.filter((x) => !draft.includes(x.id)),
          ]
            .filter(Boolean)
            .map((x) => {
              const i = draft.indexOf(x.id);
              return (
                <div key={x.id} className="featureRow">
                  <button
                    aria-pressed={i >= 0}
                    disabled={i < 0 && draft.length >= 3}
                    onClick={() =>
                      setDraft(
                        i < 0
                          ? [...draft, x.id]
                          : draft.filter((id) => id !== x.id),
                      )
                    }
                  >
                    {i >= 0 ? <Check size={18} /> : <Plus size={18} />}
                    <span>
                      {x.title}
                      <small>
                        {x.city} · {x.format}
                      </small>
                    </span>
                  </button>
                  {i >= 0 && (
                    <>
                      <button
                        aria-label={"Выше — " + x.title}
                        disabled={!i}
                        onClick={() => move(i, -1)}
                      >
                        <ChevronUp size={18} />
                      </button>
                      <button
                        aria-label={"Ниже — " + x.title}
                        disabled={i === draft.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ChevronDown size={18} />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          <div className="featureActions">
            <button
              className="lime"
              onClick={() => {
                save(draft);
                setDraft(null);
              }}
            >
              Сохранить
            </button>
            <button className="soft" onClick={() => setDraft(null)}>
              Отмена
            </button>
          </div>
        </div>
      ) : selected.length ? (
        <div className="discoveryGrid">{selected.map((x) => render(x))}</div>
      ) : (
        <p>
          Подборка скрыта. Добавьте открытые вакансии, чтобы показать их
          соискателям.
        </p>
      )}
    </section>
  );
}

export function SalarySearch({ items, region, open, pick }) {
  const levels = [...new Set(items.map((x) => x.min * 1000))].sort(
    (a, b) => a - b,
  );
  const presets = [
    ...new Set(
      [0, 0.33, 0.66, 1].map(
        (n) => levels[Math.round((levels.length - 1) * n)],
      ),
    ),
  ];
  const [amount, change] = useState(String(presets[1] || presets[0] || ""));
  const count = items.filter((x) => x.min * 1000 >= Number(amount)).length;
  return (
    <section className="salaryDiscovery">
      <div>
        <h2>Вакансии по зарплате</h2>
        <p>
          Укажите минимум на руки в месяц. Считаем по нижней границе зарплаты.
        </p>
        <button className="salaryPlace" onClick={pick}>
          <MapPin size={17} />
          {region}
          <ChevronDown size={15} />
        </button>
      </div>
      {items.length ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (count) open(amount);
          }}
        >
          <div className="salaryLine">
            <label>
              от
              <input
                inputMode="numeric"
                aria-label="Минимум на руки в месяц"
                placeholder="Любая сумма"
                value={amount ? Number(amount).toLocaleString("ru-RU") : ""}
                onChange={(e) =>
                  change(e.target.value.replace(/\D/g, "").slice(0, 7))
                }
              />
              ₽
            </label>
            <button className="lime" disabled={!count} aria-live="polite">
              {count ? "Показать · " + count : "Нет вакансий"}
            </button>
          </div>
          <div className="salaryPresets">
            {presets.map((n) => (
              <button
                type="button"
                aria-pressed={Number(amount) === n}
                key={n}
                onClick={() => change(String(n))}
              >
                {rub(n)}
              </button>
            ))}
          </div>
        </form>
      ) : (
        <button className="soft" onClick={pick}>
          Изменить регион
        </button>
      )}
    </section>
  );
}
