import { MapPanel } from "./Commute";
import {coordinates} from "./workplace";
import {JobDesign, DesignEditor} from "./JobDesign";
import {remote} from "./remote";
import { PrivacyLink } from "./Privacy";
import { Assistant } from "./Standard";
import { Verification, Queue, PassportForm, Team } from "./Standard";
import {
  decisionAt,
  firstReplyAt,
  firstReplyOutcome,
  promiseDate,
  displayDue,
} from "./fairness";
import { Bulk, selectionKey } from "./Bulk";
import {
  PencilSimpleIcon,
  LinkIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  CopyIcon,
} from "@phosphor-icons/react";
import { JobMenu, useViews, ViewToggle, ViewStats } from "./VacancyViews";
import { match, Match, availability, SearchBadge } from "./Candidate";
import React, { useState } from "react";
import { Conditions } from "./Hiring";
import { formats, experiences } from "./data";
import { templates } from "./vacancyTemplates";
import { Select } from "./Feedback";
import {
  Plus,
  Search,
  MessageCircle,
  Bookmark,
  Clock3,
  ArrowLeft,
  ArrowRight,
  Inbox,
  Building2,
  BriefcaseBusiness,
  CalendarDays,
  UsersRound,
  FileText,
  X,
} from "./Icons";
import { GearIcon } from "@phosphor-icons/react";
import {
  ChartNoAxesColumn,
  LogOut,
  ArrowUpDown,
  MailOpen,
  CircleAlert,
  SlidersHorizontal,
  ChevronRight,
} from "./Icons";
import { NotePencilIcon, UserSwitchIcon } from "@phosphor-icons/react";
import { FilterBar, score, grade } from "./RecruitTools";
import { writeError } from "./remote";
import "./office.css";
import "./recruit.css";

const all = "Все компании",
  day = 86400000;
const currency = (n) => Number(n).toLocaleString("ru-RU");
const thread = (a) => a.thread ?? a.id;
const draftOf = (t) => ({
  ...t,
  details: [t.mode, t.details].filter(Boolean).join("\n\n"),
  format:
    t.location === "Удалённо"
      ? "Удалённо"
      : formats.includes(t.mode)
        ? t.mode
        : formats[0],
  location: t.location === "Удалённо" ? "" : t.location,
});
export default function CompanyOffice({
  demo,
  switchRole,
  openSettings,
  logout,
  db,
  update,
  say,
  initialPosition,
  jobs,
  companies,
  company,
  choose,
  apps,
  closed,
  reports,
  status,
  date,
  chat,
  review,
  notify,
  changeListing,
  confirm,
  saveListing,
  saveDraft,
  saveCompany,
  visit,
  Logo,
}) {
  const { profile, positions = [], staffNotes = {} } = db;
  const [editing, edit] = useState(() =>
    initialPosition ? draftOf(initialPosition) : null,
  );
  const views = useViews();
  const [sortJobs, sortBy] = useState("Сначала с новыми откликами");
  const [detail, showDetail] = useState(null);
  const [tab, page] = useState(0),
    [filter, setFilter] = useState("Все"),
    [query, type] = useState(""),
    [filters, refine] = useState({}),
    [expanded, expand] = useState(null),
    [sort, order] = useState("Сначала новые");
  // A template link can open while the employer dashboard is already mounted.
  const templateRoute = initialPosition ? location.hash : "";
  React.useEffect(() => {
    if (templateRoute && !editing) start(draftOf(initialPosition));
  }, [templateRoute]);
  function closeEditor() {
    if (templateRoute) history.replaceState({ section: 4 }, "", "#/employer");
    edit(null);
  }
  const [picked, selectRows] = useState([]);
  const workspace = React.useRef(null);
  function focusWorkspace() {
    requestAnimationFrame(() => {
      const title = workspace.current?.querySelector("h1");
      if (title && !title.closest("[inert]")) {
        title.focus({ preventScroll: true });
        title.scrollIntoView({ block: "nearest" });
      }
    });
  }
  function reset(n) {
    selectRows([]);
    page(n);
    showDetail(null);
    setFilter("Все");
    type("");

    refine({});
    expand(null);
    closeEditor();
    focusWorkspace();
  }
  const scope = demo ? company : profile.organization;
  const active = jobs.filter((j) => scope === all || j.company === scope);
  const indexed = new Map(active.map((x) => [x.id, x]));
  const current = apps.filter((a) => indexed.has(a.id));
  const draftList = positions.filter(
    (p) => !demo || !p.company || scope === all || p.company === scope,
  );
  const waiting = (a) => !a.status && !closed.includes(a.id);
  const deadline = (a) => promiseDate(a, indexed.get(a.id));
  const timing = (a) => firstReplyOutcome(a, Date.now(), deadline(a));
  const noteKey = (a) => thread(a) + "-" + a.sent;
  const memo = (a) => staffNotes[noteKey(a)] || {};
  const patch = (a, data) =>
    update({
      staffNotes: { ...staffNotes, [noteKey(a)]: { ...memo(a), ...data } },
    });
  const stages = {
    Все: () => true,
    Новые: (a) => waiting(a) && !a.seen,
    "В работе": (a) => waiting(a) && a.seen,
    Избранные: (a) => memo(a).star,
    Приглашения: (a) => a.status === "Приглашение" || a.accepted,
    Отказы: (a) => a.status === "Отказ",
    Завершённые: (a) => a.status === "Отозван" || closed.includes(a.id),
  };
  stages["Ждут решения"] = waiting;
  stages["Ждут первого ответа"] = (a) => waiting(a) && firstReplyAt(a) === null;
  stages["Нужно пояснение"] = (a) =>
    a.clarify && !a.feedback?.some((f) => f.at > a.clarify && !f.kind);
  stages["Первый ответ просрочен"] = (a) =>
    waiting(a) && timing(a) === "overdue";
  const pending = current.filter(waiting),
    awaitingReply = current.filter(stages["Ждут первого ответа"]),
    late = current.filter(stages["Первый ответ просрочен"]),
    meetings = current.filter((a) => a.accepted || a.status === "Приглашение");
  const includes = (s) => s.toLowerCase().includes(query.trim().toLowerCase());
  const unique = (key) => [
    ...new Set(current.map((a) => a.cv?.[key]).filter(Boolean)),
  ];
  const groups = [
    {
      id: "jobs",
      title: "Вакансия",
      options: [...indexed.keys()],
      render: (id) => indexed.get(id)?.title + " · " + indexed.get(id)?.company,
      check: (a, v) => a.id === v,
    },
    ...(tab === 0
      ? [
          {
            id: "status",
            title: "Этап отклика",
            options: Object.keys(stages)
              .slice(1)
              .filter((v) => v !== "Избранные"),
            check: (a, v) => stages[v](a),
          },
        ]
      : []),
    {
      id: "availability",
      title: "Статус поиска",
      options: [...new Set(current.map(availability))],
      check: (a, v) => availability(a) === v,
    },
    {
      id: "fit",
      title: "Совпадение требований",
      options: ["Все совпали", "Частично", "Нет совпадений", "Нет критериев"],
      check: (a, v) => match(a, indexed.get(a.id)).label === v,
    },
    {
      id: "grade",
      title: "Оценка резюме",
      options: ["Без оценки", "До 3", "От 3 до 4", "4 и выше"],
      check: (a, v) => grade(memo(a)) === v,
    },
    ...[
      ["exp", "Опыт"],
      ["city", "Город кандидата"],
      ["format", "Формат работы"],
    ].map(([id, title]) => ({
      id,
      title,
      options: unique(id),
      check: (a, v) => a.cv?.[id] === v,
    })),
    {
      id: "salary",
      title: "Зарплата на руки",
      options: [
        "До 100 000 ₽",
        "100 000 – 149 999 ₽",
        "150 000 – 199 999 ₽",
        "200 000 – 249 999 ₽",
        "От 250 000 ₽",
        "Не указана",
      ],
      check(a, v) {
        const n = Number(String(a.cv?.salary || "").replace(/[^0-9]/g, ""));
        return (
          v ===
          this.options[
            !n
              ? 5
              : n < 100000
                ? 0
                : n < 150000
                  ? 1
                  : n < 200000
                    ? 2
                    : n < 250000
                      ? 3
                      : 4
          ]
        );
      },
    },
    {
      id: "period",
      title: "Дата отклика",
      options: ["За сутки", "За 7 дней", "За 30 дней"],
      single: true,
      check: (a, v) =>
        a.sent >=
        Date.now() -
          day * { "За сутки": 1, "За 7 дней": 7, "За 30 дней": 30 }[v],
    },
    {
      id: "extra",
      all: true,
      title: "Дополнительно",
      options: [
        "Избранные",
        "Опыт совпадает",
        "С письмом",
        "Без обратной связи",
        "Есть заметка",
      ],
      check: (a, v) =>
        v === "Избранные"
          ? memo(a).star
          : v === "Опыт совпадает"
            ? a.cv?.exp === indexed.get(a.id).exp
            : v === "С письмом"
              ? a.letter
              : v === "Есть заметка"
                ? memo(a).text
                : !a.feedback?.some((f) => f.kind !== "deadline"),
    },
  ].filter((g) => g.options.length);
  const normalize = (s) => s.toLowerCase().replace(/ё/g, "е");
  const words = normalize(query)
    .split(/[\s,]+/)
    .filter(Boolean);
  const searched = (tab === 2 ? meetings : current).filter((a) => {
    const text = normalize(
      [
        a.cv?.name,
        a.cv?.title,
        a.cv?.skills,
        a.cv?.city,
        indexed.get(a.id).title,
        indexed.get(a.id).company,
      ].join(" "),
    );
    return words.every((w) => text.includes(w));
  });
  const result = (values, except) =>
    searched.filter((a) =>
      groups.every((g) => {
        const list = values[g.id] || [];
        return (
          g.id === except ||
          !list.length ||
          list[g.all ? "every" : "some"]((v) => g.check(a, v))
        );
      }),
    );
  const pool = result(filters);
  const stagePool = result(filters, "status");
  const rows = pool
    .filter(stages[filter] || stages["Все"])
    .sort((a, b) =>
      tab === 2
        ? (a.meeting || Infinity) - (b.meeting || Infinity)
        : sort === "По оценке"
          ? score(memo(b)) - score(memo(a)) || b.sent - a.sent
          : sort === "Сначала новые"
            ? b.sent - a.sent
            : Number(waiting(b)) - Number(waiting(a)) ||
              deadline(a) - deadline(b),
    );
  const selectable = rows.filter((a) => a.status !== "Отозван");
  const selected = selectable.filter((a) => picked.includes(selectionKey(a)));
  React.useEffect(() => {
    if (selected.length !== picked.length)
      selectRows(selected.map(selectionKey));
  }, [selected.length, picked.length]);
  function starSelection(items, star) {
    const next = { ...staffNotes };
    for (const a of items) next[noteKey(a)] = { ...memo(a), star };
    update({ staffNotes: next });
    selectRows([]);
    say(
      (star ? "Добавлено в избранное · " : "Убрано из избранного · ") +
        items.length,
    );
  }
  const counts = new Map();
  for (const a of current) {
    const count = counts.get(a.id) || { all: 0, fresh: 0 };
    count.all++;
    if (stages.Новые(a)) count.fresh++;
    counts.set(a.id, count);
  }
  function candidates(id, fresh = false) {
    reset(0);
    refine({ jobs: [id], status: fresh ? ["Новые"] : [] });
    window.scrollTo(0, 0);
  }
  const visibleJobs =
    tab !== 1
      ? []
      : active
          .filter(
            (x) =>
              includes([x.title, x.city, x.company, 1001 + x.id].join(" ")) &&
              (filter === "Все" ||
                filter === (closed.includes(x.id) ? "Закрытые" : "Открытые")),
          )
          .map((x) => {
            const series = views([x.id]);
            return {
              x,
              series,
              total: series.reduce((a, b) => a + b, 0),
              ...counts.get(x.id),
            };
          })
          .sort((a, b) => {
            const by = {
              "Сначала с новыми откликами": "fresh",
              "Больше просмотров": "total",
              "Больше откликов": "all",
            }[sortJobs];
            return (b[by] || 0) - (a[by] || 0) || b.x.id - a.x.id;
          });
  const recent = current.filter(
    (a) => a.sent > Date.now() - 30 * day && a.status !== "Отозван",
  );
  const decisions = recent.filter((a) => decisionAt(a) !== null);
  const replied = recent.filter((a) => firstReplyAt(a) !== null);
  const timely = recent.filter((a) => timing(a) === "onTime");
  const missed = recent.filter((a) => ["late", "overdue"].includes(timing(a)));
  const live = active.filter((x) => !closed.includes(x.id));
  const tabs = [
    ["Кандидаты", UsersRound, current.filter(stages.Новые).length],
    ["Вакансии", BriefcaseBusiness, live.length],
    ["Встречи", CalendarDays, meetings.length],
    ["Компания", Building2],
    ["Аналитика", ChartNoAxesColumn],
  ];
  function empty(title, hint) {
    return (
      <div className="hrEmpty">
        <Inbox size={32} />
        <h3>{title}</h3>
        {hint}
        <button
          className="soft"
          onClick={() =>
            reset(!current.length ? 1 : tab === 2 && !meetings.length ? 0 : tab)
          }
        >
          {!current.length
            ? "К вакансиям"
            : tab === 2 && !meetings.length
              ? "К кандидатам"
              : "Сбросить фильтры"}
        </button>
      </div>
    );
  }
  function start(p = {}) {
    dirty.current = false;
    edit(p);
    focusWorkspace();
    window.scrollTo(0, 0);
  }
  const [changing, setChanging] = useState(null);
  const changingNow = React.useRef(false);
  async function changeStatus(x) {
    if (changingNow.current) return;
    changingNow.current = true;
    setChanging(x.id);
    try {
      await changeListing(x);
    } finally {
      changingNow.current = false;
      setChanging(null);
    }
  }
  function stop(x) {
    if (changingNow.current) return;
    if (closed.includes(x.id)) return changeStatus(x);
    confirm(
      "Закрыть набор?",
      x.title + " исчезнет из поиска. Кандидаты увидят статус «Набор закрыт».",
      "Закрыть набор",
      () => changeStatus(x),
    );
  }
  const dirty = React.useRef(false);
  React.useEffect(() => {
    if (!editing) return;
    function leavePage(e) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", leavePage);
    return () => window.removeEventListener("beforeunload", leavePage);
  }, [editing]);
  function leave(action) {
    if (!dirty.current) return action();
    confirm(
      "Не сохранять изменения?",
      "Введённые данные будут потеряны.",
      "Продолжить",
      action,
    );
  }
  const work=remote.catalog?.work;
  const proof=work?.verification?.status;
  const ready=proof==="Подтверждена";
  const pendingCheck=proof==="На проверке";
  const editor = editing && (
    <Editor
      key={editing.id || editing.title || "new"}
      dirty={dirty}
      leave={leave}
      draft={editing}
      scope={scope}
      demo={demo}
      companies={companies}
      start={start}
      cancel={() => {
        dirty.current = false;
        closeEditor();
        focusWorkspace();
      }}
      save={async (p, publish) => {
        let outcome;
        if (publish) {
          outcome = await saveListing(p, p.company);
          if (typeof outcome === "string") return outcome;
        } else {
          await saveDraft((positions) => [
            p,
            ...positions.filter((v) => v.id !== p.id),
          ]);
        }
        dirty.current = false;
        reset(1);
        setFilter(publish ? "Все" : "Черновики");
        say(
          outcome?.notice ||
            (publish
              ? editing.position
                ? "Изменения вакансии сохранены"
                : "Вакансия опубликована"
              : "Черновик сохранён"),
        );
        window.scrollTo(0, 0);
      }}
    />
  );
  const heading = ["Кандидаты", "Вакансии", "Встречи", "Компания", "Аналитика"][
    tab
  ];
  const metrics = [
    ["Все отклики", current.length, UsersRound, "Все"],
    ["Новые", current.filter(stages.Новые).length, Inbox, "Новые"],
    ["Ждут решения", pending.length, Clock3, "Ждут решения"],
    ["Приглашения", meetings.length, MailOpen, "Приглашения"],
  ];
  const recruiter = demo ? "Елена Волкова" : profile.name;
  return (
    <div className="recruitShell hrDesk">
      <div className="recruitRail">
        <button
          className="railMark"
          aria-label="HRmeet · Кандидаты"
          onClick={() =>
            leave(() => {
              reset(0);
              window.scrollTo(0, 0);
            })
          }
        >
          <img width="44" height="44" src="/hr-icon.svg" alt="HRmeet" />
        </button>
        <div className="hrOrg">
          {demo ? (
            <Select
              label="Компания"
              list={[all, ...companies]}
              value={company}
              onChange={(v) => {
                leave(() => {
                  dirty.current = false;
                  choose(v);
                  reset(tab);
                });
              }}
              icon={<Building2 size={20} />}
            />
          ) : (
            <>
              <Building2 size={18} />
              <span className="deskOrgLabel">{scope}
                {work&&<small>{ready?"✓ Проверена":pendingCheck?"На проверке":proof==="Отклонена"?"Нужны уточнения":"Не проверена"}</small>}
              </span>
            </>
          )}
        </div>
        <div className="railTitle">Рабочее пространство</div>
        <div className="hrTabs" role="navigation" aria-label="Кабинет работодателя">
          {tabs.map(([label, Icon, n], i) => (
            <button
              key={i}
              aria-pressed={(editing ? 1 : tab) === i}
              aria-current={(editing ? 1 : tab) === i ? "page" : undefined}
              onClick={() => {
                leave(() => {
                  dirty.current = false;
                  reset(i);
                  window.scrollTo(0, 0);
                });
              }}
            >
              <Icon size={21} />
              {label}
              {n > 0 && <b>{n}</b>}
            </button>
          ))}
        </div>
        <div className="railBottom">
          <button onClick={openSettings}>
            <GearIcon size={21} /> Настройки
          </button>
          <button onClick={() => leave(switchRole)}>
            <UserSwitchIcon size={21} />
            Сменить роль
          </button>
          <div className="recruiter">
            <i>{recruiter[0]}</i>
            <div>
              <strong>{recruiter}</strong>
              <small>Рекрутер</small>
            </div>
            <button
              aria-label="Выйти"
              title="Выйти"
              onClick={() => leave(logout)}
            >
              <LogOut size={20} />
            </button>
          </div>
        </div>
      </div>
      <div className="recruitMain" ref={workspace}>
        {editor || (
          <>
            {" "}
            <div className="hrHeading">
              <div><h1 tabIndex={-1}>{heading}</h1>
                {tab===0 && current.length>0 && <p className="deskContext">Открытых вакансий · {live.length}　 Ждут решения · {pending.length}</p>}
              </div>
              <button className="lime" onClick={() => start()}>
                <Plus size={19} />
                Создать вакансию
              </button>
            </div>
            {window.HR_SERVER && tab === 3 && (
              <>
                <Verification key={proof} company={scope} hasPage={!!companies.length}/>
                <details className="deskTeam"><summary>Команда и права доступа</summary><Team /></details>
              </>
            )}
            {work && [0,1].includes(tab) && !ready && (
              <div className="deskCheck">
                <i><Building2 size={24}/></i>
                <div><strong>{pendingCheck?"Проверяем компанию":proof==="Отклонена"?"Уточните данные компании":"Подтвердите компанию"}</strong>
                <p>{pendingCheck?"Заявка отправлена. Подготовьте вакансию в черновиках.":work.sandbox?"В тестовом режиме проверку можно пройти на вымышленных данных.":"Укажите ИНН и полномочия, чтобы открыть публикацию вакансий."}</p></div>
                <button className="soft" onClick={()=>reset(3)}>{pendingCheck?"Статус заявки":"Перейти к проверке"} <ArrowRight size={17}/></button>
              </div>)}
            {tab===0 && !current.length && (
              <section className="deskStart">
                <div><small>{scope}</small><h2>{live.length?"Ждём первые отклики":draftList.length?"Продолжите с черновика":"Начните подбор"}</h2>
                <p>{live.length?"Здесь появятся резюме, переписка и этапы отбора.":"Добавьте условия, фотографию и преимущества работы в вашей команде."}</p></div>
                <div>{[["Вакансии",live.length],["Черновики",draftList.length],["Отклики",current.length]].map(([label,n])=><button key={label} disabled={label==="Отклики"} onClick={()=>{reset(1);if(label==="Черновики")setFilter("Черновики")}}><strong>{n}</strong>{label}</button>)}</div>
                {draftList.length>0&&<button className="soft" onClick={()=>start(draftList[0])}>Продолжить редактирование</button>}
              </section>)}
            {tab === 0 && current.length>0 && (
              <div className="queueStats">
                {metrics.map(([label, , Icon, v]) => (
                  <button
                    key={v}
                    aria-pressed={
                      v === "Все"
                        ? !filters.status?.length
                        : filters.status?.includes(v) || false
                    }
                    onClick={() => {
                      refine({ ...filters, status: v === "Все" ? [] : [v] });
                    }}
                  >
                    <i>
                      <Icon size={22} />
                    </i>
                    <div>
                      {label}
                      <strong>{stagePool.filter(stages[v]).length}</strong>
                    </div>
                  </button>
                ))}
              </div>
            )}
            {tab === 4 && (
              <div className="hrRows insights">
                <div className="hrPanel viewSummary">
                  <h3>Просмотры вакансий</h3>
                  <ViewStats series={views(active.map((x) => x.id))} />
                  <button onClick={() => reset(1)}>
                    По вакансиям <ArrowRight size={17} />
                  </button>
                </div>
                <div className="hrPanel">
                  <h3>Отклики за 30 дней</h3>
                  {[
                    ["Получено", recent.length],
                    ["С первым ответом", replied.length],
                    ["Первые ответы в срок", timely.length],
                    ["Срок первого ответа нарушен", missed.length],
                    ["С решением", decisions.length],
                  ].map(([l, n]) => (
                    <div key={l}>
                      <p>
                        {l} · {n}
                      </p>
                      <div className="hrMeter">
                        <div
                          style={{
                            width: (100 * n) / (recent.length || 1) + "%",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hrPanel">
                  <h3>Открытые отклики</h3>
                  {[
                    ["Ждут первого ответа", awaitingReply.length],
                    ["Первый ответ просрочен", late.length],
                    ["Ждут решения", pending.length],
                  ].map(([l, n]) => (
                    <button
                      key={l}
                      onClick={() => {
                        reset(0);
                        refine({ status: [l] });
                      }}
                    >
                      {l}
                      <b>{n} →</b>
                    </button>
                  ))}
                  <p>
                    Срок относится к первому личному ответу. Решение —
                    приглашение или отказ — считаем отдельно.
                  </p>
                </div>
              </div>
            )}
            {active
              .filter((j) => reports[j.id])
              .map((j) => (
                <div key={j.id} className="hrIssue">
                  <strong>Жалоба · {j.title}</strong> {reports[j.id]}{" "}
                  {!closed.includes(j.id) && (
                    <button className="soft" onClick={() => stop(j)}>
                      Закрыть набор
                    </button>
                  )}
                </div>
              ))}
            {((tab === 0 && current.length>0) || tab === 2) && (
              <div className="queue">
                <FilterBar
                  result={result}
                  groups={groups}
                  filters={filters}
                  set={refine}
                  clear={() => reset(tab)}
                  count={rows.length}
                  query={{ icon: <Search size={20} />, value: query }}
                  type={type}
                  sorter={
                    tab === 0 && (
                      <Select
                        label="Сортировка"
                        icon={<ArrowUpDown size={17} />}
                        list={["Сначала новые", "По сроку ответа", "По оценке"]}
                        value={sort}
                        onChange={order}
                      />
                    )
                  }
                />
                {tab === 0 && (
                  <Bulk
                    items={selectable}
                    selected={selected}
                    change={selectRows}
                    review={review}
                    waiting={waiting}
                    jobs={indexed}
                    notify={notify}
                    star={{ is: (a) => memo(a).star, set: starSelection }}
                  />
                )}
                <div className="queueList">
                  {!rows.length &&
                    empty(
                      current.length
                        ? "Подходящих кандидатов нет"
                        : "Здесь появятся отклики",
                      tab === 2
                        ? "Здесь будут приглашения и подтверждённые встречи."
                        : current.length
                          ? "Измените запрос или условия поиска."
                          : "Опубликуйте вакансию, чтобы начать подбор.",
                    )}
                  {rows.map((a) => {
                    const x = indexed.get(a.id),
                      cv = a.cv || {},
                      name = cv.name || "Соискатель",
                      key = thread(a),
                      withdrawn = a.status === "Отозван",
                      due = deadline(a),
                      reply = firstReplyAt(a),
                      decision = decisionAt(a),
                      n = memo(a);
                    return (
                      <section
                        key={key}
                        className="queueItem"
                        data-bulk={tab === 0}
                        data-selected={picked.includes(noteKey(a))}
                      >
                        {tab === 0 && !withdrawn && (
                          <label className="pickCandidate">
                            <input
                              type="checkbox"
                              aria-label={"Выбрать · " + name + " · " + x.title}
                              checked={picked.includes(noteKey(a))}
                              onChange={(e) =>
                                selectRows(
                                  e.target.checked
                                    ? [...picked, noteKey(a)]
                                    : picked.filter((k) => k !== noteKey(a)),
                                )
                              }
                            />
                          </label>
                        )}
                        <div
                          className="queueRow talent"
                          onClick={(e) => {
                            if (!withdrawn && !e.target.closest("button"))
                              review(a, rows);
                          }}
                        >
                          <button
                            className="personCell"
                            aria-label={(a.cvErased ? "Открыть отклик · " : "Открыть резюме · ") + name}
                            title={a.cvErased ? "Открыть отклик" : "Открыть резюме"}
                            disabled={withdrawn}
                            onClick={() => review(a, rows)}
                          >
                            {cv.photo ||
                            (demo && name === "Алексей Смирнов") ? (
                              <img src={cv.photo || "/avatar.jpg"} alt="" />
                            ) : (
                              <i>
                                {name
                                  .split(" ")
                                  .slice(0, 2)
                                  .map((s) => s[0])
                                  .join("")}
                              </i>
                            )}
                            <div>
                              <strong>{name}</strong>
                              <SearchBadge a={a} />
                            </div>
                          </button>
                          <div className="roleCell">
                            <strong>{x.title}</strong>
                            <small>{x.company}</small>
                          </div>
                          <div className="matchCell">
                            {!withdrawn && <Match a={a} job={x} />}
                          </div>
                          <div className="talentFacts">
                            {[
                              cv.city,
                              cv.exp,
                              cv.format,
                              String(cv.salary || "").replaceAll(" ", "\u00a0"),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                          <div className="stageCell">
                            <span
                              data-state={
                                waiting(a)
                                  ? a.seen
                                    ? "progress"
                                    : "new"
                                  : a.accepted || a.status === "Приглашение"
                                    ? "invite"
                                    : "done"
                              }
                            >
                              {waiting(a)
                                ? a.seen
                                  ? "В работе"
                                  : "Новый"
                                : status(a)}
                            </span>
                          </div>
                          <div
                            className="dateCell"
                            title={
                              waiting(a) && reply === null && due !== null
                                ? "Срок первого ответа · " + displayDue(due)
                                : date(a.sent)
                            }
                          >
                            {tab === 2
                              ? a.meeting
                                ? date(a.meeting)
                                : "Согласовать"
                              : date(a.sent)}
                            {stages["Нужно пояснение"](a) && (
                              <small className="danger">Нужно пояснение</small>
                            )}
                            {tab === 2 ? (
                              <small>{a.place}</small>
                            ) : (
                              <>
                                {reply !== null && (
                                  <small>Первый ответ · {date(reply)}</small>
                                )}
                                {decision !== null && (
                                  <small>Решение · {date(decision)}</small>
                                )}
                                {waiting(a) && timing(a) === "overdue" && (
                                  <small className="danger">
                                    Первый ответ просрочен
                                  </small>
                                )}
                                {waiting(a) &&
                                  reply === null &&
                                  due !== null &&
                                  timing(a) !== "overdue" && (
                                    <small>
                                      Срок первого ответа · {displayDue(due)}
                                    </small>
                                  )}
                              </>
                            )}
                          </div>
                          <div className="queueActions">
                            {!withdrawn && (
                              <button
                                className="rateNow"
                                data-rated={!!score(n)}
                                title="Оценить резюме"
                                onClick={() => review(a, rows)}
                              >
                                {score(n) ? "★ " + score(n) : "Оценить"}
                              </button>
                            )}
                            <button
                              className="hrStar"
                              title="В избранное"
                              aria-label="В избранные кандидаты"
                              aria-pressed={!!n.star}
                              onClick={() => patch(a, { star: !n.star })}
                            >
                              <Bookmark
                                size={19}
                                fill={n.star ? "currentColor" : "none"}
                              />
                            </button>
                            <button
                              title={
                                n.text ? "Моя заметка" : "Добавить заметку"
                              }
                              aria-label={n.text ? "Моя заметка" : "+ Заметка"}
                              data-saved={!!n.text}
                              onClick={() =>
                                expand(expanded === key ? null : key)
                              }
                            >
                              <NotePencilIcon size={20} />
                            </button>
                            <button
                              title="Чат"
                              aria-label="Чат"
                              disabled={withdrawn}
                              onClick={() => chat(a)}
                            >
                              <MessageCircle size={20} />
                            </button>
                          </div>
                        </div>
                        {expanded === key && (
                          <form
                            className="hrMemo"
                            onSubmit={(e) => {
                              e.preventDefault();
                              patch(a, {
                                text: e.target.elements.memo.value.trim(),
                              });
                              expand(null);
                              say("Заметка сохранена");
                            }}
                          >
                            <label>
                              Внутренняя заметка · видна только в кабинете
                              <textarea
                                name="memo"
                                maxLength={1500}
                                defaultValue={n.text}
                              />
                            </label>
                            <button className="soft">Сохранить</button>
                          </form>
                        )}
                      </section>
                    );
                  })}
                </div>
              </div>
            )}
            {tab === 1 && (
              <>
                <div className="jobTools">
                  <label>
                    <Search size={19} />
                    <input
                      aria-label="Поиск вакансий"
                      placeholder="Должность, город или номер"
                      type="search"
                      value={query}
                      onChange={(e) => type(e.target.value)}
                    />
                  </label>
                  <Select
                    label="Сортировка вакансий"
                    icon={<ArrowUpDown size={17} />}
                    list={[
                      "Сначала с новыми откликами",
                      "Сначала новые вакансии",
                      "Больше откликов",
                      "Больше просмотров",
                    ]}
                    value={sortJobs}
                    onChange={sortBy}
                  />
                </div>
                <div className="jobBoard">
                  <div className="jobTabs">
                    {[
                      ["Все", active.length + draftList.length],
                      ["Открытые", live.length],
                      ["Черновики", draftList.length],
                      ["Закрытые", active.length - live.length],
                    ].map(([v, n]) => (
                      <button
                        key={v}
                        aria-pressed={v === filter}
                        onClick={() => setFilter(v)}
                      >
                        {v} <b>{n}</b>
                      </button>
                    ))}
                  </div>
                  <div className="hrRows">
                    {["Все", "Черновики"].includes(filter) &&
                      draftList
                        .filter((p) => includes(p.title + " " + p.location))
                        .map((p) => (
                          <section className="hrListing" key={p.id}>
                            <div>
                              <h3>{p.title}</h3>Черновик ·{" "}
                              {p.company || p.location}
                            </div>
                            <button className="soft" onClick={() => start(p)}>
                              Продолжить
                            </button>
                            <button
                              aria-label="Удалить черновик"
                              onClick={() =>
                                confirm(
                                  "Удалить черновик?",
                                  p.title,
                                  "Удалить",
                                  async () => {
                                    try {
                                      await saveDraft((items) =>
                                        items.filter((v) => v.id !== p.id),
                                      );
                                      say("Черновик удалён");
                                    } catch (e) {
                                      say(writeError(e), null, "error");
                                    }
                                  },
                                )
                              }
                            >
                              <X />
                            </button>
                          </section>
                        ))}
                    {visibleJobs.length > 0 && (
                      <div className="jobColumns">
                        <span>Вакансия</span>
                        <span>Статус</span>
                        <span>
                          Просмотры <small>за 30 дней</small>
                        </span>
                        <span>Отклики</span>
                      </div>
                    )}
                    {visibleJobs.map(
                      ({ x, series, all: responses = 0, fresh = 0 }) => (
                        <section key={x.id} className="hrListing jobListing">
                          <div className="positionInfo">
                            {x.branding && <small className="designBadge"><i style={{backgroundColor:x.branding.color}}/>Фирменная вакансия</small>}
                            <h3>{x.title}</h3>
                            <div>
                              {scope === all && x.company + " · "}
                              {x.city} · {x.format}
                            </div>
                            <b>
                              {currency(x.min * 1000)} –{" "}
                              {currency(x.max * 1000)} ₽
                            </b>
                          </div>
                          <div className="positionStatus">
                            <span data-live={!closed.includes(x.id)}>
                              {closed.includes(x.id) ? "Закрыта" : "Открыта"}
                            </span>
                            <small>№ {1001 + x.id}</small>
                            <Queue j={x} closed={closed.includes(x.id)} />
                          </div>
                          <ViewToggle
                            series={series}
                            expanded={detail === x.id}
                            onClick={() =>
                              showDetail(detail === x.id ? null : x.id)
                            }
                          />
                          <div className="replyCount">
                            <button
                              onClick={() => candidates(x.id)}
                              aria-label={"Все отклики · " + responses}
                            >
                              <span>Отклики</span>
                              {responses}
                              <ChevronRight size={15} />
                            </button>
                            {!!fresh && (
                              <button
                                className="newReplies"
                                onClick={() => candidates(x.id, true)}
                              >
                                +{fresh} {fresh === 1 ? "новый" : "новых"}
                              </button>
                            )}
                          </div>
                          <JobMenu name={x.title}>
                            <button
                              className="soft"
                              disabled={!!x.owner && closed.includes(x.id)}
                              title={
                                x.owner && closed.includes(x.id)
                                  ? "Сначала возобновите набор"
                                  : undefined
                              }
                              onClick={() =>
                                start({
                                  ...x,
                                  id: x.position,
                                  location: x.city,
                                  min: Math.round(x.min * 1000),
                                  max: Math.round(x.max * 1000),
                                  details: x.task,
                                })
                              }
                            >
                              {x.owner ? <PencilSimpleIcon /> : <CopyIcon />}
                              {x.owner ? "Изменить" : "По образцу"}
                            </button>
                            <button
                              onClick={async () => {
                                const link = new URL(
                                  "#/vacancy/" + (1001 + x.id),
                                  location.href,
                                ).href;
                                try {
                                  await navigator.clipboard.writeText(link);
                                  say("Ссылка скопирована");
                                } catch {
                                  window.prompt("Ссылка на вакансию", link);
                                }
                              }}
                            >
                              <LinkIcon />
                              Скопировать ссылку
                            </button>
                            <button
                              onClick={() => stop(x)}
                              disabled={changing !== null}
                            >
                              {closed.includes(x.id) ? (
                                <PlayCircleIcon className="resumeIcon" />
                              ) : (
                                <PauseCircleIcon />
                              )}
                              {changing === x.id
                                ? "Сохраняем статус…"
                                : closed.includes(x.id)
                                  ? "Возобновить"
                                  : "Закрыть набор"}
                            </button>
                          </JobMenu>
                          {detail === x.id && <ViewStats series={series} />}
                        </section>
                      ),
                    )}
                    <div className="hrEmpty">
                      <BriefcaseBusiness />
                      <h3>
                        {query
                          ? "Ничего не найдено"
                          : "В этом разделе пока нет вакансий"}
                      </h3>
                      <button className="soft" onClick={() => start()}>
                        Создать вакансию
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
            {tab === 3 && (
              <div className="hrRows brandShelf">
                {!demo && !companies.length && (
                  <form
                    className="officeBox hrProfile"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const { name, ...info } = Object.fromEntries(
                        new FormData(e.target),
                      );
                      saveCompany(info, name.trim());
                    }}
                  >
                    <h2>Страница компании</h2><p>Можно создать отдельно до отправки заявки.</p>
                    <label>
                      Название компании
                      <input
                        required
                        pattern=".*\S.*"
                        name="name"
                        readOnly={!!jobs.length}
                        defaultValue={profile.organization}
                      />
                    </label>
                    <label>
                      Сфера деятельности
                      <input
                        name="field"
                        defaultValue={db.companyInfo?.field}
                      />
                    </label>
                    <label>
                      О компании
                      <textarea
                        name="about"
                        defaultValue={db.companyInfo?.about}
                      />
                    </label>
                    <button className="lime">Создать страницу компании</button>
                  </form>
                )}
                <p className="privacyLinkRow"><PrivacyLink newTab /></p>
                {companies
                  .filter((n) => scope === all || scope === n)
                  .map((n) => (
                    <section className="hrListing" key={n}>
                      <Logo company={n} />
                      <div>
                        <h3>{n}</h3>Открытых вакансий ·{" "}
                        {live.filter((j) => j.company === n).length}
                      </div>
                      <button className="lime" onClick={() => visit(n, true)}>
                        Редактировать страницу
                      </button>
                      <button className="soft" onClick={() => visit(n)}>
                        Страница компании <ArrowRight size={17} />
                      </button>
                    </section>
                  ))}
              </div>
            )}
          </>
        )}
        <p className="hrDemo">
          {window.HR_SERVER
            ? "Статусы откликов видны кандидатам."
            : "Деморежим · Вакансии и отклики доступны только в этом браузере."}
          {!window.HR_SERVER && " Используйте вымышленные данные."}
        </p>
      </div>
    </div>
  );
}
function Editor({
  draft,
  scope,
  demo,
  companies,
  start,
  cancel,
  save,
  dirty,
  leave,
}) {
  const [error, warn] = useState(""),
    [preview, display] = useState(null),
    [working, setWorking] = useState("");
  const [place,setPlace]=useState(draft.point||"");
  const [mapCity,setMapCity]=useState(draft.location||"Москва");
  const [mapOpen,toggleMap]=useState(false);
  const [jobFormat,setJobFormat]=useState(draft.format||formats[0]);
  const [branding,setBranding]=useState(draft.branding||null);
  const designCache = React.useRef(draft.branding);
  const formRef=React.useRef(null);
  const [uploading,setUploading]=useState(false);
  const [jobTitle,setJobTitle]=useState(draft.title||"");
  const work=remote.catalog?.work;
  const locked=work&&!work.sandbox&&work.verification?.status!=="Подтверждена";
  const draftId = React.useRef(draft.id || crypto.randomUUID());
  const errorId = React.useId();
  const [salaryIssue, setSalaryIssue] = useState(false);
  const invalidField = React.useRef(null);
  function resetFieldError() {
    const field = invalidField.current;
    if (!field) return;
    field.removeAttribute("aria-invalid");
    const described = (field.getAttribute("aria-describedby") || "")
      .split(" ").filter((token) => token && token !== errorId && token !== errorId + "-salary").join(" ");
    if (described) field.setAttribute("aria-describedby", described);
    else field.removeAttribute("aria-describedby");
    invalidField.current = null;
  }
  const inFlight = React.useRef(false);
  async function submit(e) {
    e.preventDefault();
    if (inFlight.current || uploading) return;
    const mode = e.nativeEvent.submitter?.value || "preview";
    const form = e.currentTarget;
    const p = {
      id: draftId.current,
      branding,
      revision: draft.revision,
      company: demo && scope === all ? "" : scope,
      ...Object.fromEntries(new FormData(form)),
    };
    for (const k in p) if (typeof p[k] === "string") p[k] = p[k].trim();
    const invalid = (name, message) => {
      resetFieldError();
      const salary = name === "min" || name === "max";
      setSalaryIssue(salary);
      warn(message);
      const field = form.elements[name];
      if (!field) return;
      invalidField.current = field;
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby",
        [field.getAttribute("aria-describedby"), salary ? errorId + "-salary" : errorId].filter(Boolean).join(" "));
      field.focus();
    };
    if(p.point&&!coordinates(p.point))return invalid("point","Укажите широту и долготу или выберите точку на карте.");
    if (!p.title) return invalid("title", "Укажите должность.");
    if (mode !== "draft") {
      if (+p.min > +p.max && p.min && p.max)
        return invalid(
          "max",
          "Верхняя граница зарплаты не может быть ниже оклада.",
        );
      if (window.HR_SERVER && Number(p.trial) > 0 && !Number(p.trialPay))
        return invalid("trialPay", "Укажите оклад на испытательном сроке.");
      const bad = Array.from(form.elements).find((field) => field.willValidate && !field.validity.valid);
      if (bad) {
        const name = bad.labels?.[0]?.textContent?.trim().split("\n")[0];
        const problem = bad.validity.valueMissing && bad.type === "checkbox"
          ? "Подтвердите условия вакансии."
          : (name ? name + ": " : "") + bad.validationMessage;
        return invalid(bad.name, problem);
      }
      if (!p.location) return invalid("location", "Укажите город.");
      if (!p.details) return invalid("details", "Добавьте описание задач.");
      if (!p.skills)
        return invalid("skills", "Добавьте обязательные требования.");
    }
    if (mode === "preview") {
      display(p);
      requestAnimationFrame(() => {
        const card = form.querySelector(".hrPreview");
        card?.focus({ preventScroll: true });
        card?.scrollIntoView({ block: "center" });
      });
      return;
    }
    inFlight.current = true;
    setWorking(mode);
    setSalaryIssue(false);
    warn("");
    try {
      warn((await save(p, mode === "publish")) || "");
    } catch (error) {
      warn(writeError(error) + " Введённые поля остались в форме.");
    } finally {
      inFlight.current = false;
      setWorking("");
    }
  }
  return (
    <div className="hrDesk office">
      <button disabled={!!working} onClick={() => leave(cancel)}>
        <ArrowLeft size={18} />
        Назад в кабинет
      </button>
      <h1 tabIndex={-1}>{draft.position ? "Изменить вакансию" : "Новая вакансия"}</h1>
      <div className="editorJump" role="group" aria-label="Разделы вакансии">
        {["Основное","Оформление","Описание","Зарплата",...(window.HR_SERVER?["Условия"]:[])].map((label,i)=>
          <button type="button" key={label} onClick={()=>{
            const heading=formRef.current.querySelectorAll(".vacancyFields > h2")[i];
            if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:"start"})}
          }}>{label}</button>)}
      </div>
      <div className="hrGrid">
        <div className="officeBox">
          <form
            ref={formRef}
            noValidate
            aria-busy={!!working}
            onSubmit={submit}
            onChange={() => {
              dirty.current = true;
              display(null);
              resetFieldError();
              warn("");
            }}
          >
            <fieldset disabled={!!working} className="vacancyFields" aria-label="Поля вакансии">
              <h2>О вакансии</h2>
              {demo && (
                <label>
                  Компания
                  <select
                    name="company"
                    required
                    defaultValue={draft.company || (scope === all ? "" : scope)}
                  >
                    <option disabled value="">
                      Выберите компанию
                    </option>
                    {companies
                      .filter((n) => !draft.position || draft.company === n)
                      .map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                Должность
                <input
                  name="title" onChange={e=>setJobTitle(e.target.value)}
                  defaultValue={draft.title}
                  required
                  maxLength={100}
                  placeholder="Например, менеджер по продажам"
                />
              </label>
              <label>
                Город
                <input
                  name="location" onChange={e=>setMapCity(e.target.value)}
                  defaultValue={draft.location}
                  placeholder="Москва"
                  required
                />
              </label>
              <div className="payRange">
                {[
                  ["Формат", "format", formats],
                  ["Опыт", "exp", experiences],
                ].map(([l, k, list]) => (
                  <label key={k}>
                    {l}
                    <select name={k} onChange={k==="format"?e=>setJobFormat(e.target.value):undefined} defaultValue={draft[k]}>
                      {list.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <label className="pledge">
                <input
                  type="checkbox"
                  name="part"
                  defaultChecked={!!draft.part}
                />
                Подработка
              </label>
              <fieldset className="officeLocation" hidden={jobFormat==="Удалённо"} disabled={jobFormat==="Удалённо"}>
                <label>Адрес работы<input name="address" maxLength={200} defaultValue={draft.address} placeholder="Улица, дом"/></label>
                <label>Координаты<input name="point" maxLength={80} value={place} onChange={e=>setPlace(e.target.value)} placeholder="Широта, долгота"/></label>
                <button type="button" className="soft" onClick={()=>toggleMap(!mapOpen)}>{mapOpen?"Свернуть карту":"Указать на карте"}</button>
                {mapOpen&&jobFormat!=="Удалённо"&&<React.Suspense fallback="Загружаем карту…"><MapPanel pick region={mapCity} origin={coordinates(place)} onOrigin={pair=>{setPlace(pair.map(n=>n.toFixed(6)).join(", "));dirty.current=true;display(null);warn("");resetFieldError()}}/></React.Suspense>}
              </fieldset>
              <h2>Оформление вакансии</h2>
              <DesignEditor value={branding} company={scope} title={jobTitle} loading={uploading} setLoading={setUploading}
                change={next=>{
                  dirty.current=true;
                  if(branding&&!next)designCache.current=branding;
                  setBranding(!branding&&next&&designCache.current?designCache.current:next);
                  display(null)
                }}/>
              <h2>Описание и требования</h2>
              <Assistant mode="Вакансия" />
              <label>
                Задачи и условия
                <textarea
                  name="details"
                  defaultValue={draft.details}
                  required
                />
              </label>
              <label>
                Обязательные требования и навыки
                <input name="skills" defaultValue={draft.skills} required />
              </label>
              <label>
                Срок первого ответа в днях
                <input
                  name="days"
                  aria-describedby={errorId + "-deadline"}
                  type="number"
                  min="1"
                  max="30"
                  required
                  defaultValue={draft.days || 2}
                />
                <small id={errorId + "-deadline"}>
                  До первого личного ответа. Решение можно сообщить позже.
                </small>
              </label>
              <h2>Зарплата и оформление</h2>
              <Conditions draft={draft} salaryError={
                <div role="alert" aria-atomic="true" id={errorId + "-salary"}
                  className="workflowError vacancyError">{salaryIssue ? error : ""}</div>
              } />
              {window.HR_SERVER && <PassportForm draft={draft} />}
            </fieldset>
            {preview && (
              <div
                className="hrPanel hrPreview"
                tabIndex={-1}
                role="region"
                aria-labelledby={errorId + "-preview"}
              >
                <small id={errorId + "-preview"}>Предпросмотр для кандидата</small>
                <h3>{preview.title}</h3>
                <p>
                  {preview.company} · {preview.location} · {preview.format} ·{" "}
                  {preview.exp}
                </p>
                <strong>
                  {currency(preview.min)} – {currency(preview.max)} ₽ на руки
                </strong>
                <p>
                  {preview.contract} · {preview.test}
                </p>
                <JobDesign value={preview.branding} company={preview.company} title={preview.title}/>
                <p>{preview.details}</p>
                <p>{preview.skills}</p>
                <p>Срок первого ответа: {preview.days} дн.</p>
                {preview.reserve && <p>Кадровый резерв · найма сейчас нет</p>}
                {window.HR_SERVER && (
                  <p>
                    Оклад {currency(preview.min)} ₽ · премия до{" "}
                    {currency(preview.max - preview.min)} ₽<br />
                    {preview.schedule} · {preview.overtime} · этапов{" "}
                    {preview.stages} · мест {preview.places}
                  </p>
                )}
              </div>
            )}
            <div role="alert" aria-atomic="true" id={errorId}
              className="workflowError vacancyError">{salaryIssue ? "" : error}</div>
            {locked&&<p>Публикация откроется после проверки компании. Сохраните черновик и перейдите в раздел «Компания».</p>}
            <div className="hrFoot">
              <button
                className="lime"
                value={preview ? "publish" : "preview"}
                disabled={!!working||uploading||!!(preview&&locked)}
              >
                {working === "publish"
                  ? "Сохраняем вакансию…"
                  : preview
                    ? draft.position
                      ? "Сохранить изменения"
                      : "Опубликовать"
                    : "Предпросмотр"}
              </button>
              {!draft.position && (
                <button
                  className="soft"
                  formNoValidate
                  value="draft"
                  disabled={!!working||uploading}
                >
                  {working === "draft"
                    ? "Сохраняем черновик…"
                    : "Сохранить черновик"}
                </button>
              )}
              <button
                className="editorCancel" type="button"
                disabled={!!working}
                onClick={() => leave(cancel)}
              >
                Отмена
              </button>
            </div>
          </form>
        </div>
        <aside>
          {!draft.id && (
            <div className="hrPanel">
              <h3>Заполнить по образцу</h3>
              {Object.values(templates).map((t) => (
                <button
                  key={t.title}
                  disabled={!!working}
                  onClick={() => leave(() => start(draftOf(t)))}
                >
                  {t.title}
                  <ArrowRight size={17} />
                </button>
              ))}
            </div>
          )}
          <div className="hrPanel">
            <h3>{locked?"Проверка компании":"Перед публикацией"}</h3>
            {locked&&<p>Сохраните черновик. Для публикации нужна подтверждённая компания.</p>}
            <p>
              Укажите зарплату на руки, вид договора и срок первого ответа.
            </p>
            <p>
              {window.HR_SERVER
                ? "После публикации вакансия будет доступна всем."
                : "Вакансия появится в поиске только в этом браузере."}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
