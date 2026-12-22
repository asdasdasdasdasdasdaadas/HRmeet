import { chatDraftKey, loadChatDraft, storeChatDraft } from "./chatDrafts.js";
import { online, remote } from "./remote";
import { Progress } from "./Standard";
import {
  decisionAt,
  firstReplyAt,
  firstReplyOutcome,
  promiseDate,
  displayDue,
} from "./fairness";
import {
  ArrowUpIcon,
  EyeIcon,
  EyeSlashIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { canReview, reputationTitle } from "./Reputation";
import { duration } from "./ResponseTime";
import { CompanyPicks } from "./Discovery";
import {
  ArrowDownIcon,
  ClockIcon,
  ChatCircleDotsIcon,
  PencilSimpleIcon,
  SidebarSimpleIcon,
  LifebuoyIcon,
} from "@phosphor-icons/react";
import { Strip } from "./Strip";
import { Select } from "./Feedback";
import { useChatWindow } from "./ChatWindow";
import { observeChatFocus, restoreChatLauncher } from "./keyboard-layout.js";
import React, { useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Search,
  ChevronDown,
  Clock3,
  Archive,
  Trash2,
  Undo2,
  MessageCircle,
  Send,
  MessageCircleMore,
  X,
  History,
  Eye,
  ChartNoAxesColumn,
  Inbox,
  Check,
  MapPin,
  BriefcaseBusiness,
  FileText,
  CalendarDays,
  Bookmark,
} from "./Icons";
import { jobs } from "./data";
export const firms = {
  Яндекс: [
    "yandex",
    "Технологии",
    "Развиваем поиск, карты и сервисы для повседневных задач. В продуктовых командах дизайнеры работают вместе с аналитиками и разработчиками.",
    "#fff1c1",
  ],
  Авито: [
    "avito",
    "Онлайн-платформа",
    "Помогаем покупать и продавать вещи, находить работу и заказывать услуги. Исследуем, как сделать сделки удобнее и безопаснее.",
    "#e6f4ff",
  ],
  "Т-Банк": [
    "tbank",
    "Финансовые технологии",
    "Создаём банковские продукты для людей и бизнеса. Работаем над мобильным банком, платежами и инструментами для предпринимателей.",
    "#fff1a4",
  ],
  Ozon: [
    "ozon",
    "Торговля и логистика",
    "Объединяем онлайн-магазин, доставку и сеть пунктов выдачи. Ищем людей в команды сервиса, логистики и разработки.",
    "#dceaff",
  ],
  Контур: [
    "kontur",
    "Программы для бизнеса",
    "Разрабатываем сервисы для предпринимателей и бухгалтеров. Помогаем вести учёт, сдавать отчётность и работать с документами.",
    "#ede8ff",
  ],
  Кофемания: [
    "coffeemania",
    "Рестораны",
    "Готовим кофе и встречаем гостей в ресторанах. В команде ценим внимание к деталям и помогаем новичкам освоиться.",
    "#faebde",
  ],
};
const plural = new Intl.PluralRules("ru");
const openings = (n) =>
  n +
  " " +
  { one: "вакансия", few: "вакансии", many: "вакансий" }[plural.select(n)];
export function Empty({ title, hint, children }) {
  return (
    <div className="blankState">
      <img
        className="objectMark"
        width="90"
        height="90"
        src={title.includes("отклик") ? "/dialogue.webp" : "/work.webp"}
        alt=""
      />
      <h3>{title}</h3>
      <p>{hint}</p>
      {children}
    </div>
  );
}
export function Companies({ link, Logo, items }) {
  const companies = [...new Set(items.map((x) => x.company))];
  return companies.length ? (
    <div className="companies">
      <div className="sectionTitle">
        <h2>Компании, которые нанимают</h2>
      </div>
      <div className="employers">
        {companies.map((name) =>
          link(
            name,
            <>
              <Logo company={name} />
              <div>
                {name}
                <small>
                  {openings(items.filter((x) => x.company === name).length)}
                </small>
              </div>
              <ArrowRight />
            </>,
          ),
        )}
      </div>
    </div>
  ) : null;
}
export function Company({
  info,
  editOnLoad,
  publishPage,
  reputation,
  open,
  featured,
  renderPick,
  savePicks,
  name,
  closed,
  Logo,
  card,
  nav,
  back,
  following,
  follow,
  hidden,
  restore,
}) {
  const [format, only] = useState("");

  const jump = (id) =>
    document.getElementById(id)?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  const [editingRequested, editPage] = useState(!!editOnLoad);
  const editing = !!savePicks && editingRequested;
  const [panel, setPanel] = useState("hero");
  function selectBlock(id) {
    setPanel(id);
    setAdding(false);
    if (matchMedia("(max-width:900px)").matches)
      requestAnimationFrame(() => jump("blockFields"));
  }
  const [adding, setAdding] = useState(false);
  const [preview, previewPage] = useState(false);
  const [draft, setDraft] = useState(info);
  const [picks, selectPicks] = useState(null);
  const pageInfo = editing ? draft : info;
  const change = (part) => setDraft({ ...draft, ...part });
  if (!name)
    return (
      <Empty
        title="Компания не найдена"
        hint="Попробуйте найти работодателя по названию."
      >
        <button className="lime" onClick={() => nav(0)}>
          Искать вакансии
        </button>
      </Empty>
    );
  const field = pageInfo.field ?? firms[name][1],
    about = pageInfo.about ?? firms[name][2];
  const team = jobs.filter((j) => j.company === name);
  const available = team.filter((j) => !closed.includes(j.id));
  const shown = available.filter((j) => savePicks || !hidden.includes(j.id));
  const selected = (
    (editing ? picks : null) ??
    featured ??
    available
      .slice(0, Math.min(2, Math.ceil(available.length / 2)))
      .map((x) => x.id)
  )
    .map((id) => shown.find((x) => x.id === id))
    .filter(Boolean);

  const lead = team[0];
  const ya = name === "Яндекс";
  const color =
    pageInfo.color || (ya ? "#ffdb54" : firms[name][3] || "#dbf98b");
  const heading =
    pageInfo.headline?.trim() ||
    {
      Яндекс: "Работа в Яндексе",
      Авито: "Работа в Авито",
      Контур: "Работа в Контуре",
      Кофемания: "Работа в Кофемании",
      "Т-Банк": "Работа в Т-Банке",
    }[name] ||
    "Работа в " + name;
  const benefits =
    pageInfo.benefits ??
    (ya
      ? "Наставник на старте — Вместе разберёте первые задачи и составите план на испытательный срок.\nРазвитие внутри компании — Можно попробовать себя в другом продукте и перейти в соседнюю команду.\nЗабота о здоровье — В программу ДМС входят стоматология и онлайн-консультации."
      : "");
  const options = [...new Set(shown.map((x) => x.format))];
  const active = options.includes(format) ? format : "";
  const rest = shown.filter((x) =>
    active ? x.format === active : !selected.includes(x),
  );
  const steps =
    pageInfo.steps ??
    (ya
      ? "Знакомство с рекрутером — Обсудим ваши проекты, ожидания по зарплате и формат работы. Расскажем, в какую команду ищем человека.\nВстреча с командой — Разберём одну задачу из вашего опыта. Обсудим, как вы подошли к задаче и какой получили результат.\nРешение и обратная связь — Напишем в чате HRmeet. Если готовы сделать предложение, обсудим условия и дату выхода. Если нет, объясним причину."
      : "");
  const art = pageInfo.art || (ya ? "ya" : "any");

  const layout = pageInfo.layout ?? [
    { id: "about", type: "text", title: "О компании", body: about },
    {
      id: "benefits",
      type: "cards",
      title: "Условия и преимущества",
      body: benefits,
    },
    { id: "steps", type: "faq", title: "Как проходит отбор", body: steps },
    { id: "jobs", title: "Вакансии" },
  ];
  const current = layout.find((x) => x.id === panel);
  function patch(block, part) {
    const changes = {
      layout: layout.map((x) => (x.id === block.id ? { ...x, ...part } : x)),
    };
    if (
      ["about", "benefits", "steps"].includes(block.id) &&
      part.body !== undefined
    )
      changes[block.id] = part.body;
    change(changes);
  }
  function move(i, delta) {
    const next = [...layout];
    next.splice(i + delta, 0, next.splice(i, 1)[0]);
    change({ layout: next });
  }
  const invalid = layout.find(
    (x) =>
      x.id !== "jobs" &&
      !x.hidden &&
      ((x.body.trim() && !x.title.trim()) ||
        (!x.body.trim() && !["about", "benefits", "steps"].includes(x.id))),
  );
  const issue = !field.trim()
    ? "Укажите сферу деятельности"
    : !about.trim()
      ? "Заполните описание компании"
      : invalid
        ? "Заполните блок «" +
          (invalid.title.trim() || "Без названия") +
          "» или скройте его"
        : "";
  return (
    <div className="companyHome">
      <button className="return" onClick={back}>
        <ArrowLeft size={17} />
        Назад
      </button>
      {editing && (
        <div className="brandBuilder">
          <div className="brandTools">
            <h2>{preview ? "Предпросмотр" : "Конструктор страницы"}</h2>
            <button
              className="soft"
              onClick={() => {
                history.replaceState(
                  { ...history.state, editBrand: false },
                  "",
                );
                setPanel("hero");
                setAdding(false);
                editPage(false);
                setDraft(info);
                selectPicks(null);
                previewPage(false);
              }}
            >
              Отмена
            </button>
            <button className="soft" onClick={() => previewPage(!preview)}>
              {preview ? "К редактору" : "Предпросмотр"}
            </button>
            <button
              className="lime"
              disabled={!!issue}
              onClick={() => {
                publishPage(
                  { ...draft, field: field.trim(), about: about.trim() },
                  selected.map((x) => x.id),
                );
                history.replaceState(
                  { ...history.state, editBrand: false },
                  "",
                );
                setPanel("hero");
                setAdding(false);
                editPage(false);
                previewPage(false);
                selectPicks(null);
              }}
            >
              Опубликовать изменения
            </button>
          </div>
          {issue && <p role="alert">{issue}</p>}
          {!preview && (
            <div className="layoutEditor">
              <div className="layoutList">
                <b>Структура страницы</b>
                <div className="blockRow" data-active={panel === "hero"}>
                  <button onClick={() => selectBlock("hero")}>Обложка</button>
                </div>
                {layout.map((x, i) => {
                  const title = x.title.trim() || "Новый блок";
                  return (
                    <div
                      key={x.id}
                      className="blockRow"
                      data-active={panel === x.id}
                    >
                      <button
                        onClick={() => selectBlock(x.id)}
                        aria-pressed={panel === x.id}
                      >
                        {title}
                      </button>
                      <button
                        aria-label={"Выше · " + title}
                        disabled={!i}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUpIcon />
                      </button>
                      <button
                        aria-label={"Ниже · " + title}
                        disabled={i === layout.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDownIcon />
                      </button>
                      {x.id !== "jobs" ? (
                        <button
                          aria-label={
                            (x.hidden ? "Показать · " : "Скрыть · ") + title
                          }
                          onClick={() => patch(x, { hidden: !x.hidden })}
                        >
                          {x.hidden ? <EyeSlashIcon /> : <EyeIcon />}
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  );
                })}
                <button
                  className="soft"
                  aria-expanded={adding}
                  onClick={() => setAdding(!adding)}
                >
                  <PlusIcon />
                  Добавить блок
                </button>
                {adding && (
                  <div className="newSections">
                    {[
                      ["text", "Текст"],
                      ["cards", "Карточки"],
                      ["faq", "Вопросы и ответы"],
                    ].map(([type, title]) => (
                      <button
                        key={type}
                        onClick={() => {
                          const id = crypto.randomUUID();
                          const next = [...layout];
                          next.splice(
                            layout.findIndex((x) => x.id === "jobs"),
                            0,
                            { id, type, title, body: "" },
                          );
                          change({ layout: next });
                          selectBlock(id);
                          setAdding(false);
                        }}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                )}
                <small>
                  Оценки и статистику ответов рассчитывает HRmeet. Они всегда
                  под обложкой.
                </small>
              </div>
              <div className="brandFields" id="blockFields" key={panel}>
                {!current ? (
                  <>
                    {" "}
                    <label>
                      Сфера деятельности
                      <input
                        maxLength={100}
                        value={field}
                        onChange={(e) => change({ field: e.target.value })}
                      />
                    </label>
                    <label>
                      Заголовок на обложке
                      <input
                        maxLength={120}
                        placeholder="Что отличает вашу команду?"
                        value={draft.headline ?? heading}
                        onChange={(e) => change({ headline: e.target.value })}
                      />
                    </label>
                    <div>
                      <b>Графика на обложке</b>
                      <div className="artChoice">
                        {[...(ya ? ["ya"] : []), "any", "type"].map((a) => (
                          <button
                            key={a}
                            style={{ background: color }}
                            aria-pressed={a === art}
                            aria-label={
                              a === "type"
                                ? "Монограмма"
                                : a === "ya"
                                  ? "Яндекс"
                                  : "Абстракция"
                            }
                            onClick={() => change({ art: a })}
                          >
                            {a === "type" ? (
                              name[0]
                            ) : (
                              <img alt="" src={"/career-" + a + ".webp"} />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <b>Цвет обложки</b>
                      <div className="swatches">
                        {[
                          "#ffdb54",
                          "#eff1f4",
                          "#dbf98b",
                          "#d8eaff",
                          "#e7dcff",
                          "#ffe4cb",
                          "#ffe1ea",
                        ].map((c, i) => (
                          <button
                            key={c}
                            style={{ background: c }}
                            aria-label={
                              [
                                "Жёлтый",
                                "Серый",
                                "Лайм",
                                "Голубой",
                                "Сиреневый",
                                "Персиковый",
                                "Розовый",
                              ][i]
                            }
                            aria-pressed={color === c}
                            onClick={() => change({ color: c })}
                          >
                            {color === c && <Check size={18} />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : current.id === "jobs" ? (
                  <>
                    {" "}
                    <div>
                      <b>Рекомендованные вакансии · {selected.length} из 3</b>
                      {available.length === 0 && <p>Сначала откройте набор.</p>}
                      {available.map((x) => (
                        <label key={x.id} className="brandPick">
                          <input
                            type="checkbox"
                            checked={selected.includes(x)}
                            disabled={
                              !selected.includes(x) && selected.length >= 3
                            }
                            onChange={() =>
                              selectPicks(
                                (selected.includes(x)
                                  ? selected.filter((v) => v !== x)
                                  : [...selected, x]
                                ).map((v) => v.id),
                              )
                            }
                          />
                          {x.title}
                        </label>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <label>
                      Заголовок блока
                      <input
                        maxLength={70}
                        value={current.title}
                        onChange={(e) =>
                          patch(current, { title: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {current.id === "about"
                        ? "О компании"
                        : current.id === "benefits"
                          ? "Условия и преимущества"
                          : current.id === "steps"
                            ? "Как проходит отбор"
                            : "Содержание"}
                      <textarea
                        maxLength={3000}
                        value={current.body}
                        onChange={(e) =>
                          patch(current, { body: e.target.value })
                        }
                        placeholder={
                          current.type === "faq"
                            ? "Как проходит встреча? — Онлайн, около 30 минут"
                            : current.type === "cards"
                              ? "Обучение — Оплачиваем профильные курсы"
                              : "Расскажите о команде и проектах"
                        }
                      />
                    </label>
                    {current.type !== "text" && (
                      <small>
                        Каждый пункт с новой строки. Отделите пояснение от
                        заголовка длинным тире ( — ).
                      </small>
                    )}
                    {current.hidden && <small>Блок скрыт от посетителей</small>}
                    {!["about", "benefits", "steps"].includes(current.id) && (
                      <button
                        className="soft"
                        onClick={() => {
                          change({
                            layout: layout.filter((x) => x.id !== panel),
                          });
                          setPanel("hero");
                        }}
                      >
                        <TrashIcon />
                        Убрать блок
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      <section className="careerHero" style={{ "--brand": color }}>
        <div className="careerIntro">
          <div className="careerName">
            <Logo company={name} />
            <b>{name}</b>
            <span>{field}</span>
          </div>
          <h1 className={heading.length > 24 ? "longTitle" : ""}>{heading}</h1>
          <div className="careerActions">
            <button onClick={() => jump("careerJobs")}>
              Вакансии · {shown.length}
              <ArrowDownIcon size={20} />
            </button>
            {savePicks ? (
              !editing && (
                <button
                  onClick={() => {
                    setDraft(info);
                    editPage(true);
                    window.scrollTo(0, 0);
                  }}
                >
                  <PencilSimpleIcon size={18} />
                  Редактировать страницу
                </button>
              )
            ) : (
              <button aria-pressed={following} onClick={follow}>
                {following ? <Check size={18} /> : <Bookmark size={18} />}
                {following ? "Сохранено" : "Сохранить"}
              </button>
            )}
          </div>
        </div>
        {art === "type" ? (
          <div className="careerArt bigLetter" aria-hidden="true">
            {name[0]}
          </div>
        ) : (
          <img className="careerArt" src={"/career-" + art + ".webp"} alt="" />
        )}
      </section>
      {lead && (
        <div className="careerFacts">
          {reputation(lead, true)}
          <button
            className="careerResponse"
            onClick={() => open("Статистика ответов", lead.id)}
          >
            <span>
              <ClockIcon size={23} />
              {lead.owner ? "Срок первого ответа" : "До первого ответа"}
              <b>{duration(lead.days)}</b>
            </span>
            <span>
              <ChatCircleDotsIcon size={23} />С первым ответом
              <b>
                {Number.isFinite(lead.rate) ? lead.rate + "%" : "Нет данных"}
              </b>
            </span>
          </button>
        </div>
      )}
      {layout.map((block) => {
        if (block.hidden) return null;
        const { title, body } = block;
        if (block.id !== "jobs" && !body.trim()) return null;
        return (
          <React.Fragment key={block.id}>
            {block.id === "jobs" ? (
              <section id="careerJobs">
                <h2>
                  Открытые вакансии <sup>{shown.length}</sup>
                </h2>
                {options.length > 1 && (
                  <div className="relatedModes">
                    {["", ...options].map((f) => (
                      <button
                        key={f}
                        aria-pressed={active === f}
                        onClick={() => only(f)}
                      >
                        {f || "Все форматы"}
                      </button>
                    ))}
                  </div>
                )}
                {!active && (
                  <CompanyPicks
                    items={available}
                    selected={selected}
                    save={editing ? null : savePicks}
                    render={renderPick}
                  />
                )}
                {!active && !!selected.length && !!rest.length && (
                  <h3>Другие вакансии</h3>
                )}
                <div className="discoveryGrid">
                  {rest.map((x) => renderPick(x))}
                </div>
                {savePicks && !available.length && (
                  <p>
                    Откройте набор в кабинете работодателя, чтобы добавить
                    вакансии в подборку.
                  </p>
                )}
                {!savePicks && (!shown.length || (active && !rest.length)) && (
                  <Empty
                    title={
                      available.length
                        ? "Нет подходящих вакансий"
                        : "Сейчас нет открытых вакансий"
                    }
                    hint={
                      active
                        ? "Попробуйте другие форматы работы."
                        : available.length
                          ? "Вы скрыли предложения этой компании."
                          : "Можно посмотреть предложения других работодателей."
                    }
                  >
                    <button
                      className="lime"
                      onClick={() =>
                        active
                          ? only("")
                          : available.length
                            ? restore()
                            : nav(0)
                      }
                    >
                      {active
                        ? "Все форматы"
                        : available.length
                          ? "Вернуть вакансии"
                          : "К поиску"}
                    </button>
                  </Empty>
                )}
              </section>
            ) : block.type === "cards" ? (
              <section className="careerBenefits" style={{ "--brand": color }}>
                <h2>{title}</h2>
                <div>
                  {body
                    .split("\n")
                    .filter((x) => x.trim())
                    .map((line, i) => {
                      const [title, ...detail] = line.split(" — ");
                      return (
                        <div key={i}>
                          <span>{String(i + 1).padStart(2, "0")}</span>
                          <h3>{title}</h3>
                          {!!detail.length && <p>{detail.join(" — ")}</p>}
                        </div>
                      );
                    })}
                </div>
              </section>
            ) : block.type === "faq" ? (
              <section className="careerStory hiringStory">
                <h2>{title}</h2>
                <div>
                  {body
                    .split("\n")
                    .filter((x) => x.trim())
                    .map((line, i) => {
                      const [title, ...detail] = line.split(" — ");
                      return detail.join("").trim() ? (
                        <details key={i}>
                          <summary>
                            {title}
                            <ChevronDown size={20} />
                          </summary>
                          <p>{detail.join(" — ")}</p>
                        </details>
                      ) : (
                        <div key={i}>{title}</div>
                      );
                    })}
                </div>
              </section>
            ) : (
              <section className="careerStory">
                <h2>{title}</h2>
                <div>
                  <p>{body}</p>
                  {block.id === "about" && !!shown.length && (
                    <div className="careerPlaces">
                      <span>
                        <MapPin size={20} />
                        {[...new Set(shown.map((x) => x.city))].join(" · ")}
                      </span>
                      <span>
                        <BriefcaseBusiness size={20} />
                        {options.join(" · ")}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            )}
          </React.Fragment>
        );
      })}
      <small className="careerDemo">
        {!window.HR_SERVER &&
          "Демонстрационная страница. Условия и статистика приведены для примера."}
      </small>
    </div>
  );
}
const demoHelp = [
  "Как работает демоверсия?",
  window.HR_SERVER
    ? "Создайте тестовый аккаунт с вымышленной почтой и отдельным паролем. На другом устройстве выберите ту же роль и войдите с этими данными. Не вводите личные данные."
    : "В этой версии данные хранятся в браузере. Вход по почте доступен на сервере HRmeet.",
];
const faq = [
  [
    "Как откликнуться на вакансию?",
    "Откройте вакансию и нажмите «Откликнуться». Выберите резюме и при желании напишите письмо. Если резюме ещё нет, после его создания вы вернётесь к отправке.",
    0,
  ],
  [
    "Как понять, что резюме просмотрели?",
    "В «Откликах» откройте историю заявки. Дата просмотра появляется, когда работодатель впервые открывает отправленное резюме.",
    1,
  ],
  [
    "Что делать, если ответа нет?",
    "Работодатель указывает срок первого личного ответа. Сообщение может прийти до решения, а пропущенный срок не означает отказ. Если ответа пока нет, можно уточнить статус в чате.",
    1,
  ],
  [
    "Как скачать или скрыть резюме?",
    "В профиле нажмите «Скачать PDF» у нужного резюме. В серверной версии резюме не публикуется: выбранное резюме открывается работодателю только с откликом. Удаление резюме убирает его копии в откликах HRmeet, но не удаляет файлы, которые кто-то сохранил вне сервиса.",
    3,
  ],
  [
    "Как сменить город?",
    "Нажмите на название региона в шапке. Введите город или регион, затем выберите его из списка. Чтобы найти ближайший город, нажмите «Определить точнее». Сохраняется только подтверждённое название.",
    0,
  ],
  [
    "Где найти сохранённые компании?",
    "В меню профиля выберите «Избранное». Здесь доступны и сохранённые вакансии, и страницы работодателей.",
    2,
  ],
  [
    "Чем архив отличается от отзыва заявки?",
    "Архив и удаление меняют только ваш список. Вернуть запись можно в соответствующей вкладке. Отзыв заявки сообщает работодателю, что вы отказались от участия.",
    1,
  ],
  demoHelp,
];
export function Help({ nav }) {
  const [q, type] = useState("");
  const rows = faq
    .filter((a) => !online || remote.sandbox || a !== demoHelp)
    .filter((a) =>
      a.slice(0, 2).join(" ").toLowerCase().includes(q.trim().toLowerCase()),
    );
  return (
    <div className="support">
      <h1>Помощь</h1>
      <label className="localSearch">
        <Search />
        <input
          placeholder="Найти ответ"
          type="search"
          value={q}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {rows.map(([t, a, n]) => (
        <details key={t}>
          <summary>
            {t}
            <ChevronDown />
          </summary>
          <p>{a}</p>
          {n != null && (
            <button className="soft" onClick={() => nav(n)}>
              {["Вакансии", "Отклики", "Избранное", "Мои резюме"][n]}
              <ArrowRight />
            </button>
          )}
        </details>
      ))}
      {!rows.length && (
        <Empty
          title="Ответ не найден"
          hint="Попробуйте одно слово, например «резюме»."
        >
          <button className="soft" onClick={() => type("")}>
            Все вопросы
          </button>
        </Empty>
      )}
    </div>
  );
}
const stamp = (at) =>
  new Date(at).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
const calendar = (at) =>
  new Date(at).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
function conversation(a) {
  return [
    ...(a.feedback || []).map((f) => ({
      ...f,
      employer: true,
      text:
        (f.kind === "deadline"
          ? "Срок первого ответа"
          : "Обратная связь по резюме") +
        "\n" +
        f.text,
    })),
    ...(a.letter ? [{ text: a.letter, employer: false, at: a.sent }] : []),
    ...(a.note
      ? [{ text: a.note, employer: true, at: a.decided || a.sent }]
      : []),
    ...(a.messages || []),
  ].sort((a, b) => a.at - b.at);
}

function dayLabel(at) {
  const date = new Date(at),
    today = new Date();
  if (date.toDateString() === today.toDateString()) return "Сегодня";
  today.setDate(today.getDate() - 1);
  return date.toDateString() === today.toDateString() ? "Вчера" : calendar(at);
}

function ChatHelp({ employer }) {
  const [query, type] = useState("");
  const topics = employer
    ? [
        [
          "Как ответить кандидату?",
          "Выберите диалог в списке или нажмите «Чат» рядом с откликом в кабинете работодателя.",
        ],
        [
          "Как посмотреть резюме?",
          "Откройте входящие отклики в кабинете работодателя и нажмите «Открыть резюме» у кандидата.",
        ],
        faq.at(-1),
      ]
    : faq;
  const matches = topics.filter(a => !online || remote.sandbox || a !== demoHelp).filter(([q, a]) =>
    (q + " " + a).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div className="chatGuide">
      <span className="guideIcon">
        <LifebuoyIcon size={28} />
      </span>
      <h3>Чем помочь?</h3>
      <label className="threadSearch">
        <Search size={18} />
        <input
          aria-label="Поиск по помощи"
          type="search"
          placeholder="Поиск по вопросам"
          value={query}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {matches.map(([q, a]) => (
        <details key={q}>
          <summary>
            {q}
            <ChevronDown size={16} />
          </summary>
          <p>{a}</p>
        </details>
      ))}
      {!matches.length && (
        <div className="chatEmpty">
          Ответ не найден
          <button className="soft" onClick={() => type("")}>
            Все вопросы
          </button>
        </div>
      )}
    </div>
  );
}

export function Chat({
  ref,
  apps,
  employer,
  draftScope,
  Logo,
  edit,
  read,
  mark,
  hidden,
  visit,
}) {
  const [unreadOnly, filterUnread] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [boundary, setBoundary] = useState(null);
  const searchField = React.useRef(null);

  const [visible, toggle] = useState(false),
    [id, select] = useState(null),
    [query, search] = useState(""),
    [, refreshDrafts] = useState(0);
  const drafts = React.useRef(new Map()), pending = React.useRef(new Set());
  const [sendErrors, setSendErrors] = useState({});
  const composerErrorId = React.useId();
  const frame = useChatWindow(visible);
  const launcher = React.useRef(null),
    log = React.useRef(null),
    field = React.useRef(null);
  const threads = apps
    .map((a) => {
      const job = jobs[a.id],
        messages = conversation(a),
        last = messages.at(-1);
      const key = (employer ? "company" : "user") + a.id + "-" + a.sent;
      return {
        a,
        job,
        key,
        messages,
        last,
        name: employer ? a.cv?.name || "Соискатель" : job.company,
        at: last?.at || a.sent,
        unread: messages.filter(
          (m) => m.employer !== employer && m.at > (read[key] || 0),
        ).length,
      };
    })
    .sort((a, b) => b.at - a.at);
  const current = threads.find(
      (t) => (employer ? (t.a.thread ?? t.a.id) : t.a.id) === id,
    ),
    total = threads.reduce((n, t) => n + t.unread, 0);
  const results = threads.filter(
    (t) =>
      (!unreadOnly || t.unread) &&
      [t.name, t.job.company, t.job.title]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function draftFor(thread) {
    const key = chatDraftKey(draftScope, employer, thread.a.thread ?? thread.key) || thread.key;
    if (!drafts.current.has(key)) drafts.current.set(key, loadChatDraft(
      chatDraftKey(draftScope, employer, thread.a.thread ?? thread.key),
    ));
    return { key, record: drafts.current.get(key) };
  }
  function putDraft(thread, record) {
    const { key } = draftFor(thread);
    drafts.current.set(key, record);
    storeChatDraft(chatDraftKey(draftScope, employer, thread.a.thread ?? thread.key), record);
    refreshDrafts((n) => n + 1);
  }
  const editing = current && draftFor(current);
  const draft = editing?.record.text || "";
  const sending = !!editing && pending.current.has(editing.key);
  const sendError = editing && sendErrors[editing.key] === editing.record.operationId && !!editing.record.operationId;
  async function sendDraft(e) {
    e.preventDefault();
    if (!current || !draft.trim() || sending) return;
    const thread = current, target = id, { key, record } = editing;
    if (pending.current.has(key)) return;
    field.current?.focus({ preventScroll: true });
    pending.current.add(key);
    setSendErrors((old) => ({ ...old, [key]: undefined }));
    let sent = false;
    try {
      sent = (await edit(target, {
        messages: [...(thread.a.messages || []), { text: record.text.trim(), employer, at: Date.now() }],
      }, { operationId: record.operationId, inlineError: true })) !== false;
    } catch {
      sent = false;
    } finally {
      pending.current.delete(key);
    }
    const matches = drafts.current.get(key)?.operationId === record.operationId;
    if (sent && matches) {
      // A newer edit or an account teardown must not be overwritten.
      const storageKey = chatDraftKey(draftScope, employer, thread.a.thread ?? thread.key);
      drafts.current.set(key, {});
      if (loadChatDraft(storageKey).operationId === record.operationId) storeChatDraft(storageKey, {});
      setBoundary(null);
    }
    if (!sent && matches) setSendErrors((old) => ({ ...old, [key]: record.operationId }));
    refreshDrafts((n) => n + 1);
  }
  function open(i) {
    if (i !== id) setBoundary(null);
    select(i);
    toggle(true);
  }
  function close() {
    setBoundary(null);
    toggle(false);
    restoreChatLauncher(() => launcher.current);
  }
  React.useLayoutEffect(() => {
    if (!visible || hidden) return;
    return observeChatFocus(() => launcher.current?.parentElement, () => {
      setBoundary(null);
      toggle(false);
    });
  }, [visible, hidden]);
  React.useImperativeHandle(ref, () => ({ open }));
  React.useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !visible) return;
    const dock = launcher.current.parentElement;
    const fit = () => {
      const lifted =
        viewport.scale === 1 && window.innerHeight - viewport.height > 100;
      dock.classList.toggle("lifted", lifted);
      if (lifted) {
        dock.style.setProperty(
          "--lift",
          Math.max(
            0,
            window.innerHeight - viewport.height - viewport.offsetTop,
          ) + "px",
        );
        dock.style.setProperty("--available", viewport.height + "px");
        if (log.current) log.current.scrollTop = log.current.scrollHeight;
      }
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      dock.classList.remove("lifted");
    };
  }, [visible]);
  React.useEffect(() => {
    if (hidden) toggle(false);
    if (!visible || hidden) return;
    const esc = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented && e.target.closest(".chatDock")) {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", esc);
    if (matchMedia("(pointer:fine)").matches)
      (current ? field : searchField).current?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", esc);
  }, [visible, hidden, id]);
  React.useLayoutEffect(() => {
    if (!visible || hidden || !current) return;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    if (current.unread) {
      setBoundary(
        current.messages.find(
          (m) => m.employer !== employer && m.at > (read[current.key] || 0),
        )?.at,
      );
      mark({ ...read, [current.key]: current.at });
    }
  }, [visible, hidden, current?.key, current?.at]);
  const badge = (n) =>
    n > 0 ? <span className="chatBadge">{n > 99 ? "99+" : n}</span> : null;
  return (
    <div className="chatDock" hidden={hidden}>
      <button
        className="chatFab"
        ref={launcher}
        aria-label={visible ? "Свернуть чат" : "Открыть чаты"}
        aria-expanded={visible}
        onClick={() => (visible ? close() : toggle(true))}
      >
        {visible ? (
          <ChevronDown size={26} />
        ) : (
          <>
            <MessageCircleMore size={27} />
            {badge(total)}
          </>
        )}
      </button>
      {visible && (
        <section {...frame.panelProps} className="chatPanel" aria-label="Чаты">
          {frame.handles}
          <div
            className={
              "messenger" +
              (id !== null ? " reading" : "") +
              (collapsed ? " focused" : "")
            }
          >
            <div className="chatTop" {...frame.topProps}>
              <div className="listTitle">
                <strong>Чаты</strong>
                <button
                  aria-label="Помощь"
                  title="Помощь"
                  onClick={() => open("help")}
                >
                  <LifebuoyIcon size={21} />
                </button>
              </div>
              <button
                className="foldList"
                aria-label={collapsed ? "Показать диалоги" : "Скрыть диалоги"}
                title={collapsed ? "Показать диалоги" : "Скрыть диалоги"}
                onClick={() => {
                  if (id === null) open("help");
                  collapse(!collapsed);
                }}
              >
                <SidebarSimpleIcon size={20} />
              </button>
              <button
                className="backToList"
                aria-label="Все диалоги"
                onClick={() => {
                  collapse(false);
                  open(null);
                }}
              >
                <ArrowLeft />
              </button>
              <div className="activeTitle">
                {current ? (
                  <>
                    <Logo company={current.job.company} />
                    <div className="threadInfo">
                      <b>{current.name}</b>
                      <small title={current.job.title}>
                        {current.job.title}
                      </small>
                    </div>
                    {!employer && (
                      <button
                        className="visitJob"
                        aria-label="Открыть вакансию"
                        title="Открыть вакансию"
                        onClick={() => {
                          close();
                          visit(id);
                        }}
                      >
                        <ArrowRight size={18} />
                      </button>
                    )}
                  </>
                ) : (
                  <b>Помощь HRmeet</b>
                )}
              </div>
              {frame.controls}
              <button aria-label="Закрыть чат" onClick={close}>
                <X size={20} />
              </button>
            </div>
            <div className="dialogList">
              <label className="threadSearch">
                <Search size={18} />
                <input
                  ref={searchField}
                  type="search"
                  aria-label="Поиск диалогов"
                  placeholder={
                    employer ? "Кандидат или вакансия" : "Компания или вакансия"
                  }
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <div className="threadFilters">
                <button
                  aria-pressed={!unreadOnly}
                  onClick={() => filterUnread(false)}
                >
                  Все
                </button>
                <button
                  aria-pressed={unreadOnly}
                  onClick={() => filterUnread(true)}
                >
                  Непрочитанные {badge(threads.filter((t) => t.unread).length)}
                </button>
              </div>
              <div className="threadList">
                {results.map((t) => (
                  <button
                    key={t.key}
                    aria-current={current?.key === t.key}
                    onClick={() =>
                      open(employer ? (t.a.thread ?? t.a.id) : t.a.id)
                    }
                  >
                    <Logo company={t.job.company} />
                    <div className="threadInfo">
                      <b title={t.job.title}>{t.job.title}</b>
                      <span>{t.name}</span>
                      <small>
                        {t.a.status === "Отозван"
                          ? "Отклик отозван"
                          : draftFor(t).record.text
                            ? "Черновик · " + draftFor(t).record.text
                            : t.last
                              ? (t.last.employer === employer ? "Вы: " : "") +
                                t.last.text
                              : "Начать диалог"}
                      </small>
                    </div>
                    <div className="threadMeta">
                      <time>
                        {dayLabel(t.at) === "Сегодня"
                          ? stamp(t.at)
                          : dayLabel(t.at)}
                      </time>
                      {badge(t.unread)}
                    </div>
                  </button>
                ))}
                {!results.length && (
                  <div className="chatEmpty">
                    <MessageCircleMore size={30} />
                    <b>
                      {query
                        ? "Ничего не найдено"
                        : unreadOnly
                          ? "Всё прочитано"
                          : "Пока нет диалогов"}
                    </b>
                    {query || unreadOnly ? (
                      <button
                        className="soft"
                        onClick={() => {
                          search("");
                          filterUnread(false);
                        }}
                      >
                        Все диалоги
                      </button>
                    ) : (
                      "Здесь появятся чаты по откликам"
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="conversation">
              {!current ? (
                <ChatHelp employer={employer} />
              ) : (
                <>
                  <div className="chatHistory" role="log" ref={log}>
                    {!window.HR_SERVER && (
                      <small>Демо-чат · Сообщения хранятся на устройстве</small>
                    )}
                    {!current.messages.length && (
                      <p>Начните переписку по вакансии</p>
                    )}
                    {current.messages.map((m, i) => (
                      <React.Fragment key={i}>
                        {(!i ||
                          calendar(m.at) !==
                            calendar(current.messages[i - 1].at)) && (
                          <small>{dayLabel(m.at)}</small>
                        )}
                        {m.at === boundary && (
                          <small className="readDivider">Новые сообщения</small>
                        )}
                        <div className={m.employer === employer ? "mine" : ""}>
                          {m.text}
                          <time>{stamp(m.at)}</time>
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                  {!employer && current.a.blind && !current.a.revealed ? (
                    <p>Для переписки откройте контакты в разделе «Отклики».</p>
                  ) : current.a.status === "Отозван" ? (
                    <div className="chatClosed">
                      Отклик отозван · Чат закрыт
                    </div>
                  ) : (
                    <>
                    {sendError && <p className="chatSendError" id={composerErrorId} role="alert">
                      Не удалось отправить. Текст остался в поле. Нажмите «Отправить», чтобы повторить.
                    </p>}
                    <form className="composer" onSubmit={sendDraft} aria-busy={sending}>
                      <textarea
                        rows={1}
                        aria-label="Сообщение"
                        aria-describedby={sendError ? composerErrorId : undefined}
                        onKeyDown={(e) => {
                          if (
                            e.key === "Enter" &&
                            !e.shiftKey &&
                            !e.nativeEvent.isComposing &&
                            matchMedia("(pointer:fine)").matches
                          ) {
                            e.preventDefault();
                            e.currentTarget.form.requestSubmit();
                          }
                        }}
                        ref={field}
                        placeholder="Сообщение"
                        maxLength={1500}
                        value={draft}
                        onChange={(e) => putDraft(current, { text: e.target.value, operationId: crypto.randomUUID() })}
                      />
                      <button
                        className="lime"
                        disabled={sending || !draft.trim()}
                        aria-label="Отправить"
                      >
                        <Send size={20} />
                      </button>
                    </form>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
export function InboxPage({
  ratings,
  undoMove,
  apps,
  update,
  head,
  status,
  date,
  open,
  nav,
  closed,
  edit,
  say,
}) {
  const target = apps.find((a) => a.id === history.state?.application);
  React.useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById("application-" + target.id)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const [tab, choose] = useState(
      target?.folder || history.state?.inboxTab || "Все",
    ),
    [query, type] = useState(""),
    [selected, select] = useState([]),
    [sort, order] = useState("Сначала новые");
  const checks = {
    Все: () => true,
    Приглашения: (a) => a.status === "Приглашение" && !a.accepted,
    Собеседования: (a) => a.accepted,
    Ожидание: (a) => !a.status && !closed.includes(a.id),
    Отказы: (a) => a.status === "Отказ",
    Завершённые: (a) => a.status === "Отозван" || closed.includes(a.id),
    Архив: () => true,
    Удалённые: () => true,
  };
  const filtered = apps.filter((a) =>
    [jobs[a.id].title, jobs[a.id].company, a.cv?.title]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const get = (k) =>
    filtered.filter(
      (a) =>
        (a.folder || "Все") ===
          (["Архив", "Удалённые"].includes(k) ? k : "Все") && checks[k](a),
    );
  const rows = get(tab).sort((a, b) =>
    sort === "Сначала новые"
      ? b.sent - a.sent
      : sort === "Сначала старые"
        ? a.sent - b.sent
        : (promiseDate(a, jobs[a.id]) ?? Infinity) -
          (promiseDate(b, jobs[b.id]) ?? Infinity),
  );
  const reset = (k) => {
    choose(k);
    select([]);
  };
  function move(folder, ids = selected) {
    update({
      apps: apps.map((a) => (ids.includes(a.id) ? { ...a, folder } : a)),
    });
    select([]);
    say(
      folder === "Все"
        ? "Возвращено в отклики"
        : "Перемещено в «" + folder + "»",
      () => undoMove(["Архив", "Удалённые"].includes(tab) ? tab : "Все", ids),
    );
  }
  const tick = (id) =>
    select(
      selected.includes(id)
        ? selected.filter((v) => v !== id)
        : [...selected, id],
    );
  return (
    <div className="inboxPage">
      <div className="sectionTitle">
        <h1>Отклики и приглашения</h1>
        <label className="localSearch">
          <Search />
          <input
            type="search"
            aria-label="Поиск по откликам"
            placeholder="Вакансия или компания"
            value={query}
            onChange={(e) => {
              type(e.target.value);
              select([]);
            }}
          />
        </label>
      </div>
      {!apps.length ? (
        <Empty
          title="У вас пока нет откликов"
          hint="Выберите вакансию и отправьте резюме. Здесь появятся этапы отбора и ответы компаний."
        >
          <button className="lime" onClick={() => nav(0)}>
            Найти работу
          </button>
        </Empty>
      ) : (
        <>
          <Strip label="Статусы откликов" active={tab}>
            {Object.keys(checks).map((k) => (
              <button key={k} aria-pressed={tab === k} onClick={() => reset(k)}>
                {k} <b>{get(k).length}</b>
              </button>
            ))}
          </Strip>
          {rows.length ? (
            <>
              <div className="inboxTools">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={selected.length === rows.length}
                    onChange={() =>
                      select(
                        selected.length === rows.length
                          ? []
                          : rows.map((a) => a.id),
                      )
                    }
                  />
                  {selected.length
                    ? "Выбрано " + selected.length
                    : "Выбрать все"}
                </label>
                {!selected.length ? (
                  <Select
                    label="Сортировка"
                    value={sort}
                    list={[
                      "Сначала новые",
                      "Сначала старые",
                      "По сроку первого ответа",
                    ]}
                    onChange={order}
                  />
                ) : (
                  <>
                    {["Архив", "Удалённые"].includes(tab) && (
                      <button onClick={() => move("Все")}>
                        <Undo2 />
                        Вернуть
                      </button>
                    )}
                    {tab !== "Архив" && (
                      <button onClick={() => move("Архив")}>
                        <Archive />В архив
                      </button>
                    )}
                    {tab !== "Удалённые" && (
                      <button onClick={() => move("Удалённые")}>
                        <Trash2 />
                        Удалить
                      </button>
                    )}
                  </>
                )}
              </div>
              {rows.map((a) => {
                const x = jobs[a.id],
                  due = promiseDate(a, x),
                  reply = firstReplyAt(a),
                  decision = decisionAt(a),
                  timing = firstReplyOutcome(a, Date.now(), due),
                  waiting = checks.Ожидание(a);
                return (
                  <article
                    className="response application"
                    id={"application-" + a.id}
                    tabIndex={-1}
                    key={a.id}
                  >
                    <div className="row stageRow">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={selected.includes(a.id)}
                          onChange={() => tick(a.id)}
                          aria-label={"Выбрать " + x.title}
                        />
                        <span
                          className={
                            "stage " +
                            (a.status === "Приглашение"
                              ? "invite"
                              : a.status === "Отказ"
                                ? "no"
                                : waiting
                                  ? "wait"
                                  : "")
                          }
                        >
                          {status(a)}
                        </span>
                      </label>
                      <small>{date(a.sent)}</small>
                    </div>
                    {head(x, true, "h2")}
                    <Progress a={a} />
                    {waiting && (
                      <div className="waitingInfo">
                        <span>
                          <Eye size={18} />
                          {a.seen
                            ? "Просмотрено " + date(a.seen)
                            : "Резюме ещё не открывали"}
                        </span>
                        <span className={timing === "overdue" ? "late" : ""}>
                          <Clock3 size={18} />
                          {reply !== null
                            ? "Первый ответ · " +
                              displayDue(reply) +
                              ". Решения пока нет."
                            : timing === "overdue"
                              ? "Срок первого ответа прошёл. Ответа пока нет."
                              : due !== null
                                ? "Срок первого ответа · " + displayDue(due)
                                : "Первого ответа пока нет"}
                        </span>
                      </div>
                    )}
                    {a.feedback?.map((f) => (
                      <div className="candidateFeedback" key={f.at}>
                        <strong>
                          {f.kind === "deadline"
                            ? "Срок первого ответа"
                            : "Обратная связь по резюме"}
                        </strong>
                        <small>{date(f.at)}</small>
                        <p>{f.text}</p>
                      </div>
                    ))}
                    {a.status === "Отказ" && a.explanation ? (
                      <div className="companyNote rejectionNote">
                        <small>Почему отказали</small>
                        <strong>{a.reason}</strong>
                        {a.criterion && (
                          <div className="listedTerms">
                            В вакансии · {a.criterion}
                          </div>
                        )}
                        <p>{a.explanation}</p>
                        {a.recommendation && (
                          <>
                            <strong>Рекомендация</strong>
                            <p>{a.recommendation}</p>
                          </>
                        )}
                        {!closed.includes(a.id) &&
                          (!a.clarify ? (
                            <button
                              className="soft"
                              onClick={() => {
                                edit(a.id, { clarify: Date.now() });
                                say("Работодателю передан запрос на пояснение");
                              }}
                            >
                              Попросить пояснить отказ
                            </button>
                          ) : (
                            <small>
                              {a.feedback?.some(
                                (f) => !f.kind && f.at > a.clarify,
                              )
                                ? "Работодатель дополнил ответ"
                                : "Запросили пояснение · " + date(a.clarify)}
                            </small>
                          ))}
                      </div>
                    ) : (
                      a.note && <p className="companyNote">{a.note}</p>
                    )}
                    {closed.includes(a.id) && a.status && <p>Набор закрыт</p>}
                    {a.accepted && (
                      <p>
                        Вы приняли приглашение. Договоритесь о времени в чате.
                      </p>
                    )}
                    <details className="timeline">
                      <summary>
                        <History />
                        История отклика
                        <ChevronDown />
                      </summary>
                      <div className="eventList">
                        <p>Отправлен · {date(a.sent)}</p>
                        {due !== null && (
                          <p>Срок первого ответа · {displayDue(due)}</p>
                        )}
                        {a.previous && a.dueAt && (
                          <p>
                            Рассмотрение возобновлено до · {displayDue(a.dueAt)}
                          </p>
                        )}
                        <p>
                          {a.seen
                            ? "Просмотрен · " + date(a.seen)
                            : "Резюме ещё не просмотрено"}
                        </p>
                        {reply !== null ? (
                          <p>
                            Первый ответ · {displayDue(reply)}
                            {timing === "onTime" && " · В срок"}
                            {timing === "late" && " · С опозданием"}
                          </p>
                        ) : waiting ? (
                          <p>
                            {timing === "overdue"
                              ? "Срок первого ответа прошёл. Ответа пока нет."
                              : "Первого ответа пока нет"}
                          </p>
                        ) : null}
                        {a.previous?.at && (
                          <p>Прежнее решение · Отказ · {date(a.previous.at)}</p>
                        )}
                        {decision !== null ? (
                          <p>
                            Решение · {a.status} · {date(decision)}
                          </p>
                        ) : a.status ? (
                          <p>
                            {a.status}
                            {a.decided && " · " + date(a.decided)}
                          </p>
                        ) : (
                          <p>
                            {closed.includes(a.id)
                              ? "Решение не сообщено"
                              : "Решения пока нет"}
                          </p>
                        )}
                        {a.accepted && (
                          <p>Приглашение принято · {date(a.accepted)}</p>
                        )}
                      </div>
                      {a.letter && <blockquote>{a.letter}</blockquote>}
                      {a.cvErased || !a.cv ? (
                        <p>Копия резюме удалена. История отклика сохранена.</p>
                      ) : (
                        <button onClick={() => open("Отправленное резюме", a.id)}>
                          <FileText />
                          {a.cv.title || "Открыть копию резюме"}
                        </button>
                      )}
                    </details>
                    <div className="replyActions">
                      {checks.Приглашения(a) && !closed.includes(a.id) && (
                        <button
                          className="lime"
                          onClick={() => edit(a.id, { accepted: Date.now() })}
                        >
                          <CalendarDays />
                          Принять приглашение
                        </button>
                      )}
                      <button
                        className="soft"
                        onClick={() => open("Чат", a.id)}
                      >
                        <MessageCircle />
                        Чат {a.messages?.length || ""}
                      </button>
                      <button
                        className="soft"
                        onClick={() => open("Статистика ответов", a.id)}
                      >
                        <ChartNoAxesColumn />
                        Статистика
                      </button>
                      {canReview(a) && (
                        <button
                          className="soft"
                          onClick={() => open(reputationTitle, x.id)}
                        >
                          {ratings?.[x.company]
                            ? "Моя оценка"
                            : "Оценить работодателя"}
                        </button>
                      )}
                      {waiting && (
                        <button
                          className="withdraw"
                          onClick={() => open("Отозвать отклик?", a.id)}
                        >
                          Отозвать
                        </button>
                      )}
                      {a.folder && a.folder !== "Все" ? (
                        <button onClick={() => move("Все", [a.id])}>
                          <Undo2 />
                          Вернуть
                        </button>
                      ) : (
                        <button
                          aria-label="В архив"
                          onClick={() => move("Архив", [a.id])}
                        >
                          <Archive />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </>
          ) : (
            <Empty
              title={query ? "Ничего не найдено" : "Здесь пока нет откликов"}
              hint={
                query
                  ? "Проверьте название компании или вакансии."
                  : "В этой категории пока нет записей."
              }
            >
              <button
                className="soft"
                onClick={() => {
                  type("");
                  reset("Все");
                }}
              >
                Сбросить фильтры
              </button>
            </Empty>
          )}
        </>
      )}
    </div>
  );
}
