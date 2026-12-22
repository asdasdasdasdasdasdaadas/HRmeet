import { isFast, bySpeed } from "./replySpeed";
import React from "react";
import {
  ArrowRight,
  FilePlus2,
  Heart,
  Building2,
  House,
  BriefcaseBusiness,
  Search,
} from "./Icons";
import { firms } from "./Hub";
import "./guest.css";

export function GuestNav({ page, nav, create }) {
  return (
    <nav className="guestNav" aria-label="Основная навигация">
      {[
        [6, House, "Главная"],
        [0, BriefcaseBusiness, "Вакансии"],
        [12, Building2, "Компании"],
        [2, Heart, "Избранное"],
        [7, FilePlus2, "Резюме"],
      ].map(([n, Icon, label]) => (
        <button
          key={n}
          className={
            (n === 6 || n === 7 ? "onlyMobile " : "") +
            (page === n ? "active" : "")
          }
          aria-current={page === n ? "page" : undefined}
          onClick={() => (n === 7 ? create() : nav(n))}
        >
          <span className="navIcon">
            <Icon />
          </span>
          {label}
        </button>
      ))}
      <button className="helpNav" onClick={() => nav(10)}>
        Помощь
      </button>
    </nav>
  );
}
export function GuestActions({ nav, login }) {
  return (
    <div className="guestActions">
      <button
        aria-label="Поиск"
        onClick={() => {
          nav(0);
          requestAnimationFrame(() =>
            document.querySelector(".search input")?.focus(),
          );
        }}
      >
        <Search size={22} />
      </button>
      <a href="/rabotodatelyam/">Работодателям</a>
      <button className="lime" onClick={login}>
        Войти
      </button>
    </div>
  );
}
export function Directory({ items, link, Logo, compact = false }) {
  const names = Object.keys(firms)
    .map((name) => ({
      name,
      list: items
        .filter((x) => x.company === name)
        .sort((a, b) => bySpeed(a, b)),
    }))
    .filter(({ list }) => !compact || list.some(isFast));
  if (compact && !names.length) return null;
  return (
    <section className={compact ? "companies fastFirms" : "directory"}>
      {compact ? <h2>Быстро отвечают</h2> : <h1>Компании</h1>}
      {!names.length && (
        <div className="blankState">
          <img
            className="objectMark"
            src="/work.webp"
            width="90"
            height="90"
            alt=""
          />
          <h3>Пока нет компаний</h3>
          <p>
            Здесь появятся работодатели, когда они создадут страницы или
            опубликуют вакансии.
          </p>
          <a className="soft" href="/#/login/employer">
            Войти как работодатель
          </a>
        </div>
      )}
      <div className={compact ? "employers" : "firmList"}>
        {names.map(({ name, list }) =>
          link(
            name,
            <>
              <Logo company={name} />
              <div>
                {name}
                <small>
                  {compact
                    ? "До 24 ч · " + list.find(isFast).title
                    : firms[name][1] +
                      " · " +
                      (list.length
                        ? "Вакансий — " + list.length
                        : "Набор закрыт")}
                </small>
              </div>
              <ArrowRight size={18} />
            </>,
          ),
        )}
      </div>
    </section>
  );
}
export function GuestTools({ jobs, create, search }) {
  const titles = [
    ...new Set(jobs.map((x) => x.title.split(" ").pop().toLowerCase())),
  ];
  const popular = [
    "Дизайнер",
    "Разработчик",
    "Менеджер",
    "Бариста",
    "Курьер",
    "Аналитик",
    "Бухгалтер",
    "Редактор",
    "Оператор",
    "Водитель",
  ].filter((q) =>
    jobs.some((x) => x.title.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div className="guestTools">
      <div className="guestCv">
        <h2>Создайте резюме</h2>
        <p>Начните без регистрации. Черновик останется в этой вкладке.</p>
        <button className="lime" onClick={create}>
          <FilePlus2 size={18} />
          Создать резюме
        </button>
      </div>
      {!!jobs.length && (
        <div className="guestRoles">
          <h2>Популярные профессии</h2>
          {(popular.length ? popular : titles).slice(0, 5).map((q) => (
            <button key={q} onClick={() => search(q)}>
              {q}
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Advantages() {
  return (
    <section className="guestIntro">
      <h2>Как устроен поиск в HRmeet</h2>
      <div>
        <div>
          <h3>Условия до отклика</h3>
          <p>
            Вилка на руки, тип договора и формат отбора указаны в карточке.
          </p>
        </div>
        <div>
          <h3>Решение за человеком</h3>
          <p>
            В «Откликах» видно, открыли ли резюме. При отказе работодатель
            объясняет причину.
          </p>
        </div>
        <div>
          <h3>Обратная связь</h3>
          <p>
            Проверьте сроки ответа и индекс вежливости компании. После ответа
            можно оставить оценку.
          </p>
        </div>
      </div>
      <a href="/rabota/">Подробнее о сервисе ↗</a>
    </section>
  );
}
export function Recent({ items, open, clear, Logo }) {
  if (!items.length) return null;
  return (
    <section className="guestRecent">
      <div className="row">
        <h2>Недавно смотрели</h2>
        <button onClick={clear}>Очистить</button>
      </div>
      <div className="recentList">
        {items.slice(0, 6).map((x) => (
          <button key={x.id} onClick={() => open(x.id)}>
            <Logo company={x.company} />
            <span>
              {x.title}
              <small>
                {x.company} · {x.city}
              </small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
import { ArrowUpRight, MapPin } from "./Icons";
export function FirstSteps({ create, pick, other }) {
  return (
    <section className="firstSteps">
      <h2>С чего начать</h2>
      <div className="startGrid">
        <button onClick={create}>
          <span>
            <img width="96" height="96" alt="" src="/resume.webp" />
          </span>
          <strong>Создать резюме</strong>
          <small>
            Начните без регистрации. Черновик останется в этой вкладке.
          </small>
          <ArrowUpRight />
        </button>
        <a href="/rabota/#response">
          <span>
            <img width="96" height="96" alt="" src="/dialogue.webp" />
          </span>
          <strong>Как работают отклики</strong>
          <small>
            Узнайте, как следить за статусом и получить обратную связь.
          </small>
          <ArrowUpRight />
        </a>
        <a href="/rabotodatelyam/">
          <span>
            <img width="96" height="96" alt="" src="/work.webp" />
          </span>
          <strong>Найти сотрудников</strong>
          <small>
            Разместите вакансию и пригласите коллег к отбору кандидатов.
          </small>
          <ArrowUpRight />
        </a>
      </div>
      <div className="startNotice">
        <MapPin />
        <span>
          {other
            ? "В этом регионе пока нет новых вакансий"
            : "Пока нет открытых вакансий"}
        </span>
        {other ? (
          <button onClick={pick}>
            Изменить город <ArrowRight size={17} />
          </button>
        ) : (
          <a href="/#/login/employer">
            Разместить вакансию <ArrowRight size={17} />
          </a>
        )}
      </div>
    </section>
  );
}
