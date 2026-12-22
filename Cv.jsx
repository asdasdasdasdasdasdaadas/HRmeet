import { renderResume } from "./resumeLayout";
import { resumeDocument } from "./resumePdf";
import { ResumeSuggest } from "./ResumeSuggest";
import { createCatalog, uniqueSkills } from "./resumeCatalog";
import { PrivacyLink } from "./Privacy";
import { Assistant } from "./Standard";
import { readDraft, writeDraft, dropDraft } from "./browserData";
import { online, writeError } from "./remote";
import { Select } from "./Feedback";
import React, { useState } from "react";
import {
  Download,
  Plus,
  Pencil,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  ArrowUpRight,
  ArrowLeft,
  Check,
  FileText,
  ArrowRight,
  CloudCheck,
  CircleAlert,
  RotateCcw,
  X,
  ChevronRight,
  Monitor,
  Building2,
  MapPin,
  Laptop,
} from "./Icons";
import { experiences, formats, jobs } from "./data";
export const demo = "79000000000";
export function seed(p) {
  const first = {
    ...p,
    key: "design",
    city: "Москва",
    phone: "+7 900 000-00-00",
    salary: "180 000 ₽",
    format: "Гибрид",
    about:
      "Проектирую цифровые продукты. Люблю работать с данными, проводить интервью и превращать сложные сценарии в простые интерфейсы.",
    history:
      "Студия «Среда» · Продуктовый дизайнер\nМарт 2023 — настоящее время\nРазработал дизайн-систему и улучшил процесс оформления заказа.\n\nБюро «Линия» · UI-дизайнер\nИюль 2021 — февраль 2023\nПроектировал мобильные приложения и личные кабинеты.",
    education: "ВШЭ, Школа дизайна · 2021",
    languages: "Русский — родной, английский — B2",
  };
  return [
    first,
    {
      ...first,
      key: "ux",
      title: "UX/UI-дизайнер",
      salary: "160 000 ₽",
      skills: "Figma, UI Kits, UX-исследования",
      format: "Удалённо",
      updated: Date.now() - 3 * 86400000,
    },
  ];
}
const fields = {
  title: "Желаемая должность",
  salary: "Зарплата на руки",
  city: "Город",
  format: "Формат работы",
  name: "Имя и фамилия",
  phone: "Телефон",
  contact: "Электронная почта",
  url: "Ссылка на портфолио",
  exp: "Стаж",
  history: "Опыт работы",
  skills: "Ключевые навыки",
  education: "Образование",
  languages: "Языки",
  courses: "Курсы и сертификаты",
  projects: "Проекты",
  about: "О себе",
};
const blocks = [
  "about",
  "history",
  "projects",
  "skills",
  "education",
  "courses",
  "languages",
];
function SkillTags({ value, limit = Infinity }) {
  const tags = [...new Set(splitSkills(value))];
  if (!tags.length) return null;
  return (
    <ul className="resumeTags" aria-label="Навыки">
      {tags.slice(0, limit).map(tag => <li key={tag}>{tag}</li>)}
      {tags.length > limit && <li>+{tags.length - limit}</li>}
    </ul>
  );
}

export function Preview({ p }) {
  return (
    <div className="preview resumeSheet">
      <section className="resumeIdentity">
        <h2>{p.name}</h2>
        <h3>{p.title}</h3>
        {p.salary && <strong>{p.salary}</strong>}
        <p>{[p.city,p.format,p.employment,p.exp].filter(Boolean).join(" · ")}</p>
        <p>{[p.phone,p.contact].filter(Boolean).join(" · ")}</p>
        {p.url && <p>{p.url}</p>}
      </section>
      {blocks.map(
        (k) =>
          p[k] && (
            <div key={k}>
              <h3>{fields[k]}</h3>
              {k === "skills" ? <SkillTags value={p[k]} /> : <p>{p[k]}</p>}
            </div>
          ),
      )}
    </div>
  );
}
export async function download(p, say) {
  try {
    const pdf = await resumeDocument();
    const logo = await fetch("/hr-print.png")
      .then(async r => r.ok ? new Uint8Array(await r.arrayBuffer()) : null)
      .catch(() => null);
    renderResume(pdf, p, blocks.map(k => [k, fields[k]]), uniqueSkills(splitSkills(p.skills)), logo);
    const filename = [p.title, p.name]
      .map(value => Array.from(String(value || "").replace(/[\\/:*?"<>|]/g, " ")).slice(0, 52).join("").trim())
      .filter(Boolean).join(" — ");
    await pdf.save((filename || "Резюме") + ".pdf", { returnPromise: true });
    say("PDF подготовлен");
  } catch (e) {
    console.error(e);
    say("Не удалось создать PDF. Проверьте подключение и обновите страницу.", null, "error");
  }
}
export function Library({ cvs, view, edit, create, say, views, apps, paused }) {
  const [period, range] = useState(0);
  const minDate = period ? Date.now() - period * 86400000 : 0;
  return (
    <div className="library">
      <div className="sectionTitle">
        <h2>
          Мои резюме <sup>{cvs.length}</sup>
        </h2>
        <button type="button" className="lime createLibrary" onClick={create}>
          <Plus />
          Создать резюме
        </button>
      </div>
      {cvs.length > 0 && (
        <div className="reportRange">
          Статистика{" "}
          <Select
            label="Период статистики"
            list={[0, 1, 7, 30]}
            render={(x) =>
              ({
                0: "за всё время",
                1: "за сутки",
                7: "за 7 дней",
                30: "за 30 дней",
              })[x]
            }
            value={period}
            onChange={range}
          />
        </div>
      )}
      <div className="cvgrid">
        {cvs.map((c, i) => (
          <article key={c.key} className="cvcard" onClick={() => view(c)}>
            <div className="row">
              <div className={"paper p" + (i % 3)}>
                <FileText />
              </div>
              <span
                className={
                  "visibility " + (!online && c.active && !paused ? "on" : "")
                }
              >
                {online
                  ? "Только по отклику"
                  : c.active && !paused
                    ? "В поиске"
                    : "Скрыто"}
              </span>
              <button aria-label={"Открыть резюме: " + c.title}>
                <ArrowUpRight />
              </button>
            </div>
            <h3>{c.title}</h3>
            <div className="sub">
              Обновлено{" "}
              {new Date(c.updated).toLocaleDateString("ru", {
                day: "numeric",
                month: "long",
              })}{" "}
            </div>
            <div className="cvDetail">
              <strong>{c.salary || "Зарплата не указана"}</strong>
              <span>{[c.city, c.format, c.employment].filter(Boolean).join(" · ")}</span>
            </div>
            <SkillTags value={c.skills} limit={3} />
            <div className="cvNumbers">
              <span>
                Просмотры <b>{views(c, period || Infinity)}</b>
              </span>
              <span>
                Отклики{" "}
                <b>
                  {
                    apps.filter((a) => a.cv?.key === c.key && a.sent >= minDate)
                      .length
                  }
                </b>
              </span>
              <span>
                Приглашения{" "}
                <b>
                  {
                    apps.filter(
                      (a) =>
                        a.cv?.key === c.key &&
                        a.status === "Приглашение" &&
                        (a.decided || a.sent) >= minDate,
                    ).length
                  }
                </b>
              </span>
            </div>
            <div className="cvbtn" onClick={(e) => e.stopPropagation()}>
              <button className="soft" onClick={() => edit(c)}>
                <Pencil />
                Редактировать
              </button>
              <button className="soft" onClick={() => download(c, say)}>
                <Download />
                Скачать PDF
              </button>
            </div>
          </article>
        ))}
      </div>
      {!cvs.length && (
        <div className="blankState">
          <img
            className="objectMark"
            src="/resume.webp"
            width="94"
            height="94"
            alt=""
          />
          <h3>Ваше первое резюме</h3>
          <p>
            Укажите должность, контакты и навыки. Опыт и образование можно добавить позже.
          </p>

        </div>
      )}
    </div>
  );
}
export function Manage({ c, edit, save, remove, say }) {
  return (
    <>
      <div className="actions">
        <button className="lime" onClick={() => edit(c)}>
          <Pencil size={17} />
          Изменить
        </button>
        <button className="soft" onClick={() => download(c, say)}>
          <Download size={17} />
          Скачать PDF
        </button>
      </div>
      <Preview p={c} />
      {online ? (
        <p className="cvPrivacy">
          <strong>Только по отклику.</strong> Резюме не публикуется.
          Работодатель получает копию, когда вы откликаетесь на его вакансию.{" "}
          <PrivacyLink newTab />
        </p>
      ) : (
        <button
          className="line"
          onClick={() => save({ ...c, active: !c.active })}
        >
          {c.active ? "Скрыть из поиска" : "Показать в поиске"}
          {c.active ? <EyeOff /> : <Eye />}
        </button>
      )}
      <button
        className="line"
        onClick={() =>
          edit({ ...c, key: null, title: c.title + " (копия)", active: false })
        }
      >
        Создать копию
        <Copy />
      </button>
      <button className="line danger" onClick={remove}>
        Удалить резюме
        <Trash2 />
      </button>
    </>
  );
}
export function ProfilePage({ account, profile, change, show, privacyControls, children }) {
  return (
    <div className="profileGrid">
      <div className="person">
        {account === demo ? (
          <img src="/avatar.jpg" alt="" />
        ) : (
          <b className="initial">{profile.name[0]}</b>
        )}
        <h1>{profile.name}</h1>
        {/^7\d{10}$/.test(account) && <p>+{account}</p>}
        {profile.contact && <p>{profile.contact}</p>}
        <button className="soft" onClick={() => show("Профиль")}>
          <Pencil size={16} />
          Личные данные
        </button>
        <div className="profileMode">
          <span>Статус поиска</span>
          <Select
            label="Статус поиска"
            list={[
              "Активно ищу работу",
              "Готов работать",
              "Рассматриваю предложения",
              "Не ищу работу",
            ]}
            value={profile.mode || "Активно ищу работу"}
            onChange={(mode) => change({ ...profile, mode })}
          />
        </div>
        {profile.mode === "Не ищу работу" && (
          <small>
            {online
              ? "Этот статус передаётся только в новых откликах."
              : "Резюме скрыты из поиска до смены статуса."}
          </small>
        )}
        {privacyControls}
      </div>
      {children}
    </div>
  );
}
export function ResumeChoice({ cvs, cv, choose, disabled = false }) {
  const title = (c) => {
    const same = cvs.filter((item) => item.title === c.title);
    return same.length > 1 ? c.title + " · " + (same.indexOf(c) + 1) : c.title;
  };
  return (
    <div className="cvChoice">
      <div className="cvLabel">Резюме</div>
      <Select
        label="Резюме"
        icon={<FileText size={20} />}
        className="currentCv"
        disabled={disabled}
        list={cvs}
        render={title}
        value={cv}
        onChange={choose}
      />
    </div>
  );
}

const stages = [
  "Желаемая работа",
  "Контакты",
  "Опыт работы",
  "Навыки",
  "Образование",
  "О себе",
  "Проверка",
];
const hints = [
  "Укажите одну должность, чтобы получать более точные рекомендации.",
  "Проверьте, как работодатель сможет с вами связаться.",
  "Начните с последнего места работы. Укажите, что вы сделали и как это помогло команде.",
  "Выберите подходящие навыки или впишите свои через запятую.",
  "Добавьте образование, пройденные курсы и языки, которые пригодятся в работе.",
  "В двух-трёх предложениях опишите свои сильные стороны и интересные вам задачи.",
  "Проверьте резюме глазами работодателя и выберите, кому оно будет доступно.",
];
const splitSkills = (value) =>
  (value || "")
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
const monthLabel = (value) =>
  value
    ? new Date(value + "-01T12:00:00").toLocaleDateString("ru-RU", {
        year: "numeric",
        month: "long",
      })
    : "";
function compile(p) {
  const history = [
    p.legacy,
    ...p.places.map((w) =>
      [
        [w.company, w.role].filter(Boolean).join(" · "),
        [monthLabel(w.start), w.current ? "настоящее время" : monthLabel(w.end)]
          .filter(Boolean)
          .join(" — "),
        w.results,
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    ...p,
    history,
    skills: uniqueSkills(splitSkills(p.skills)).join(", "),
    title: p.title?.trim(),
    name: p.name?.trim(),
    contact: p.contact?.trim(),
  };
}
export function CreatePage({
  guest,
  demoMode,
  confirmAction,
  say,
  initial,
  storageKey,
  save,
  back,
  paused,
  original,
}) {
  const [state, set] = useState(() => {
    const raw = readDraft(storageKey) || initial;
    return {
      ...raw,
      legacy: raw.legacy ?? raw.history ?? "",
      places: raw.places || [],
    };
  });
  const { step = 0, saveKey, ...p } = state;
  const [error, warn] = useState("");
  const [saving, wait] = useState(false);
  const inFlight = React.useRef(false);
  const [preview, peek] = useState(false);
  const panel = React.useRef(null);
  const links = React.useRef(null);
  React.useLayoutEffect(() => {
    const row = links.current;
    const item = row.children[step];
    if (item && row.scrollWidth > row.clientWidth)
      row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2;
  }, [step, preview]);
  const pendingFocus = React.useRef(null);
  const errorId = React.useId();
  const [errorField, markErrorField] = useState("");
  function focusPanel(field) {
    const form = panel.current;
    if (!form) return;
    const target = field === true ? form.querySelector("h2") :
      form.elements?.namedItem(field) || form.querySelector("[role=alert]");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }
  React.useLayoutEffect(() => {
    if (pendingFocus.current === null) return;
    focusPanel(pendingFocus.current);
    pendingFocus.current = null;
  }, [step, preview, error, errorField]);
  function viewPreview(next) {
    pendingFocus.current = true;
    peek(next);
  }
  const [stored, flag] = useState(state.step !== undefined);
  const cv = compile(p);
  const update = (patch) => {
    const next = { step, ...state, ...patch };
    set(next);
    warn("");
    markErrorField("");
    flag(writeDraft(storageKey, next) ? true : null);
  };
  React.useEffect(() => {
    if (stored !== null) return;
    const prevent = (event) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [stored]);
  function leave() {
    if (saving) return;
    if (stored === null)
      confirmAction(
        "Уйти без сохранения?",
        "Хранилище вкладки недоступно. Изменения могут исчезнуть.",
        "Уйти",
        back,
      );
    else back();
  }
  const jump = (i) => {
    pendingFocus.current = i === step && !preview ? null : true;
    update({ step: i });
    peek(false);
    window.scrollTo(0, 0);
  };
  const month = new Date().toISOString().slice(0, 7);
  const errors = [
    !cv.title && "Укажите желаемую должность",
    !cv.name
      ? "Укажите имя и фамилию"
      : !/^\S+@[^\s@]+\.[^\s@]+$/.test(cv.contact || "")
        ? "Проверьте адрес электронной почты"
        : (p.phone && !/^\+?[\d ()-]+$/.test(p.phone)) ||
            (p.phone && !/^\d{10,15}$/.test(p.phone.replace(/\D/g, "")))
          ? "Проверьте номер телефона"
          : "",
    p.exp === "Без опыта" && (p.places.length || p.legacy?.trim())
      ? "Выберите стаж или удалите сведения о местах работы."
      : p.places.some((w) => w.start > month || (!w.current && w.end > month))
        ? "Период работы не может быть в будущем."
        : p.places.some(
              (w) =>
                !w.company?.trim() ||
                !w.role?.trim() ||
                !w.start ||
                (!w.current && !w.end),
            )
          ? "Укажите компанию, должность и период работы или удалите незаполненное место работы."
          : p.places.some((w) => !w.current && w.start > w.end)
            ? "Окончание работы не может быть раньше начала."
            : "",
    !cv.skills && "Добавьте хотя бы один навык",
    false,
    p.url && !/^https?:\/\/[^\s/]+/i.test(p.url) && "Начните ссылку с https://",
  ];
  async function next(e) {
    e.preventDefault();
    if (inFlight.current) return;
    const invalid =
      step === 6 ? errors.findIndex(Boolean) : errors[step] ? step : -1;
    if (invalid >= 0) {
      if (invalid !== step) jump(invalid);
      const field = invalid === 0 ? "title" :
        invalid === 1 ? (!cv.name ? "name" :
          !/^\S+@[^\s@]+\.[^\s@]+$/.test(cv.contact || "") ? "contact" : "phone") :
        invalid === 3 ? "skills" :
        invalid === 5 ? "url" : "";
      // Repeat submissions don't cause a render. Otherwise focus once after commit.
      if (invalid === step && error === errors[invalid] && field === errorField) {
        focusPanel(field);
        return;
      }
      pendingFocus.current = field;
      markErrorField(field);
      warn(errors[invalid]);
      return;
    }
    if (step < 6) return jump(step + 1);
    const key = p.key || saveKey || crypto.randomUUID();
    if (!p.key && !saveKey) update({ saveKey: key });
    inFlight.current = true;
    wait(true);
    try {
      await save(
        {
          ...cv,
          key,
          updated: Date.now(),
          active: !online && !!p.active,
        },
        p.key ? p.updated : undefined,
      );
    } catch (e) {
      warn(
        writeError(e) +
          (stored === null ||
          !writeDraft(storageKey, { ...state, saveKey: key })
            ? " Изменения остались в форме."
            : " Черновик остался в этой вкладке."),
      );
    } finally {
      inFlight.current = false;
      wait(false);
    }
  }
  const field = (k, placeholder, label = fields[k], opts = {}) => {
    const Tag = [
      "about",
      "legacy",
      "projects",
      "education",
      "courses",
    ].includes(k)
      ? "textarea"
      : "input";
    return (
      <label className="cvField">
        {label}
        <Tag
          name={k}
          required={["title", "name", "contact", "skills"].includes(k)}
          aria-invalid={k === errorField || undefined}
          aria-describedby={k === errorField ? errorId : undefined}
          value={p[k] || ""}
          placeholder={placeholder}
          maxLength={Tag === "textarea" ? 5000 : 256}
          onChange={(e) => update({ [k]: e.target.value })}
          {...opts}
        />
      </label>
    );
  };
  const choices = (key, values, icons = []) => (
    <div className={"cvPills " + (key === "format" ? "formatOptions" : "")}>
      {values.map((v, i) => {
        const Icon = icons[i];
        return (
          <button
            key={v}
            type="button"
            aria-pressed={p[key] === v}
            onClick={() => update({ [key]: v === p[key] ? "" : v })}
          >
            {Icon && <Icon size={17} />}
            {v}
          </button>
        );
      })}
    </div>
  );
  const filled = [
    cv.title, cv.name, [cv.exp, cv.history, cv.projects].some(v => v?.trim()),
    cv.skills, [cv.education, cv.courses, cv.languages].some(v => v?.trim()),
    cv.about?.trim() || cv.url?.trim()
  ].map((value, i) => !!value && !errors[i]);
  const completed = filled.filter(Boolean).length;
  const skills = uniqueSkills(splitSkills(p.skills));
  const catalog = React.useMemo(() => createCatalog(jobs), []);
  const suggested = React.useMemo(() => catalog.forTitle(p.title), [catalog,p.title]);
  const [showAll, expandSkills] = useState(false);
  const available = suggested.filter(s => !skills.some(t => t.toLowerCase() === s.toLowerCase()));
  function suggest(name, label, placeholder) {
    return <ResumeSuggest name={name} label={label} placeholder={placeholder}
      value={p[name] || ""} change={value=>update({[name]:value})}
      catalog={catalog} suggested={suggested} invalid={errorField===name} errorId={errorId}/>;
  }
  const patchPlace = (index, patch) =>
    update({
      places: p.places.map((w, i) => (i === index ? { ...w, ...patch } : w)),
    });
  const display = (
    <Preview
      p={{
        ...cv,
        name: cv.name || "Имя и фамилия",
        title: cv.title || "Желаемая должность",
      }}
    />
  );
  return (
    <div className="wizard">
      <div className="wizHead">
        <button
          type="button"
          disabled={saving}
          onClick={() => (preview ? viewPreview(false) : leave())}
        >
          <ArrowLeft size={18} />
          {preview ? "К форме" : "Назад"}
        </button>
        <span>
          {stored === null ? <CircleAlert size={17} /> : <CloudCheck size={17} />}
          {stored === null
            ? "Не удалось сохранить черновик"
            : stored
              ? "Черновик сохранён во вкладке"
              : "Автосохранение в этой вкладке"}
        </span>
      </div>
      <div className="wizTitle">
        <h1>{p.key ? "Редактирование резюме" : "Создание резюме"}</h1>
        {step !== 6 && (
          <button
            aria-label={preview ? "К форме" : "Предпросмотр"}
            className="soft"
            onClick={() => {
              viewPreview(!preview);
              window.scrollTo(0, 0);
            }}
          >
            <Eye size={18} />
            {preview ? "К форме" : "Предпросмотр"}
          </button>
        )}
      </div>
      <div className="wizGrid">
        <div role="navigation" className="wizSteps" aria-label="Разделы резюме">
          <div className="resumeProgress">
            <span>Заполнено разделов</span>
            <strong>{completed} <small>из {filled.length}</small></strong>
            <div aria-hidden="true">{filled.map((done,i) => <i key={i} data-done={done}/>)}</div>
          </div>
          <div className="wizMeter">
            Шаг {step + 1} из {stages.length}<progress aria-label="Текущий шаг" max={stages.length} value={step + 1} />
          </div>
          <div className="wizLinks" ref={links}>
            {stages.map((s, i) => (
              <button
                key={s}
                aria-label={s}
                data-done={!!filled[i]}
                aria-current={step === i && !preview ? "step" : undefined}
                disabled={saving}
                onClick={() => jump(i)}
              >
                <span aria-hidden="true">
                  {filled[i] ? <Check size={17} /> : i + 1}
                </span>
                {s}
              </button>
            ))}
          </div>
          <button
            aria-label="Сбросить изменения"
            className="wizReset" disabled={saving}
            onClick={() => {
              confirmAction(
                "Сбросить изменения?",
                "Введённые данные черновика будут удалены. Сохранённые резюме останутся в профиле.",
                "Сбросить",
                () => {
                  const base = p.key
                    ? original || p
                    : {
                        name: initial.name,
                        phone: initial.phone,
                        contact: initial.contact,
                        active: false,
                      };
                  dropDraft(storageKey);
                  set({
                    ...base,
                    legacy: base.legacy ?? base.history ?? "",
                    places: base.places || [],
                    step: 0,
                  });
                  flag(false);
                  markErrorField("");
                  warn("");
                  peek(false);
                  requestAnimationFrame(() => panel.current?.querySelector("h2")?.focus());
                  say("Изменения сброшены");
                },
              );
            }}
          >
            <RotateCcw size={15} />
            Сбросить изменения
          </button>
        </div>
        {preview ? (
          <div className="wizPanel" ref={panel}>
            <h2 tabIndex={-1}>Предпросмотр</h2>
            {display}
            <button className="lime" onClick={() => viewPreview(false)}>
              Вернуться к форме
            </button>
          </div>
        ) : (
          <form
            noValidate
            ref={panel}
            className="wizPanel"
            onSubmit={next}
            key={step}
            aria-busy={saving}
          >
            <div className="resumeStep">Шаг {step + 1} из {stages.length}</div>
            <h2 tabIndex={-1}>{stages[step]}</h2>
            <p>
              {online && step === 6
                ? "Проверьте резюме глазами работодателя перед сохранением."
                : hints[step]}
            </p>
            {guest && (step === 0 || step === 6) && (
              <div className="resumeNotice">
                Черновик хранится до закрытия вкладки. Для сохранения в профиле понадобится вход.
                {demoMode && " В демоверсии используйте вымышленные данные."}
              </div>
            )}
            {step === 0 && (
              <>
                {suggest("title", "Должность *", "Например, продуктовый дизайнер")}
                <div className="cvPair">
                  {field("city", "Например, Москва")}
                  <label className="cvField">
                    Зарплата на руки в месяц
                    <div className="cvSalary">
                      <input
                        name="salary"
                        inputMode="numeric"
                        placeholder="По договорённости"
                        value={(p.salary || "").replace(/\s*₽$/, "")}
                        onChange={(e) => {
                          const n = e.target.value
                            .replace(/\D/g, "")
                            .slice(0, 8);
                          update({
                            salary: +n
                              ? (+n).toLocaleString("ru-RU") + " ₽"
                              : "",
                          });
                        }}
                      />
                      <span>₽</span>
                    </div>
                  </label>
                </div>
                <div className="cvField">
                  Формат работы
                  {choices("format", formats, [
                    Building2,
                    Monitor,
                    Laptop,
                    MapPin,
                  ])}
                </div>
                <div className="cvField">
                  Занятость
                  {choices("employment", [
                    "Полная",
                    "Частичная",
                    "Проектная",
                    "Стажировка",
                  ])}
                </div>
              </>
            )}
            {step === 1 && (
              <>
                {field("name", "Анна Смирнова", "Имя и фамилия *", {
                  autoComplete: "name",
                })}
                {field("contact", "name@example.ru", "Электронная почта *", {
                  type: "email", autoComplete: "email",
                })}
                {field("phone", "+7 900 000-00-00", "Телефон", { type: "tel", autoComplete: "tel" })}
              </>
            )}
            {step === 2 && (
              <>
                <div className="cvField">Стаж{choices("exp", experiences)}</div>
                {p.legacy !== undefined &&
                  (p.legacy || (initial.history && !initial.places)) &&
                  field(
                    "legacy",
                    "Должности и результаты",
                    "Ранее добавленный опыт",
                  )}
                {p.places.map((w, i) => (
                  <div className="cvPlace" key={i}>
                    <div className="row">
                      <b>Место работы {i + 1}</b>
                      <button
                        type="button"
                        aria-label="Удалить место работы"
                        onClick={() =>
                          update({ places: p.places.filter((_, n) => n !== i) })
                        }
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                    {Object.entries({
                      company: "Компания",
                      role: "Должность",
                      start: "Начало работы",
                      end: "Окончание работы",
                      results: "Задачи и достижения",
                    }).map(([k, label]) => {
                      const Tag = k === "results" ? "textarea" : "input";
                      return (
                        <label key={k} className="cvField">
                          {label}
                          <Tag
                            name={k}
                            type={
                              ["start", "end"].includes(k) ? "month" : "text"
                            }
                            disabled={k === "end" && w.current}
                            placeholder={
                              k === "results"
                                ? "Что изменилось благодаря вашей работе?"
                                : ""
                            }
                            value={w[k] || ""}
                            onChange={(e) =>
                              patchPlace(i, { [k]: e.target.value })
                            }
                          />
                        </label>
                      );
                    })}
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!!w.current}
                        onChange={(e) =>
                          patchPlace(i, { current: e.target.checked })
                        }
                      />
                      Работаю здесь сейчас
                    </label>
                  </div>
                ))}
                {p.exp === "Без опыта" || p.projects
                  ? field(
                      "projects",
                      "Опишите задачу, свою роль и результат",
                      "Учебные и личные проекты",
                    )
                  : null}
                {p.exp !== "Без опыта" && (
                  <button
                    type="button"
                    className="soft"
                    onClick={() => update({ places: [...p.places, {}] })}
                  >
                    <Plus size={18} />
                    Добавить место работы
                  </button>
                )}
              </>
            )}
            {step === 3 && (
              <>
                {suggest("skills", "Ключевые навыки *", "Начните вводить навык, например Excel")}
                {skills.length > 0 && <div className="cvField">
                  <span>Навыки в резюме · {skills.length}</span>
                  <div className="cvPills">
                    {skills.map(s => (
                      <button type="button" key={s} aria-pressed="true"
                        onClick={() => update({skills: skills.filter(t => t !== s).join(", ")})}>
                        {s}<X size={15} />
                      </button>
                    ))}
                  </div>
                </div>}
                {available.length > 0 && (
                  <div className="cvField">
                    Можно добавить
                    <div className="cvPills">
                      {available.slice(0,showAll ? available.length : 12).map(s => (
                        <button type="button" key={s} aria-pressed="false"
                          onClick={() => update({skills: [...skills, s].join(", ")})}>
                          {s}<Plus size={15} />
                        </button>
                      ))}
                    </div>
                    {available.length > 12 && <button type="button" className="moreSkills"
                      aria-expanded={showAll} onClick={()=>expandSkills(!showAll)}>
                      {showAll ? "Свернуть" : "Ещё навыки · " + (available.length - 12)}
                    </button>}
                  </div>
                )}
              </>
            )}
            {step === 4 && (
              <>
                {field(
                  "education",
                  "Учебное заведение, специальность, год окончания",
                )}
                {field("courses", "Курс, организатор, год")}
                {field("languages", "Русский — родной, английский — B2")}
              </>
            )}
            {step === 5 && (
              <>
                {field("about", "Что у вас получается лучше всего?")}
                <Assistant mode="Резюме" />
                {field("url", "https://…")}
              </>
            )}
            {step === 6 && (
              <>
                {online ? (
                  <div className="cvPrivacy">
                    <strong>Только по отклику</strong>
                    <p>
                      Резюме остаётся в профиле. Работодатель получит копию
                      только после вашего отклика.
                    </p>
                  </div>
                ) : (
                  <label className="cvVisible">
                    <input
                      type="checkbox"
                      checked={!!p.active}
                      onChange={(e) => update({ active: e.target.checked })}
                    />
                    <span>
                      Показывать в поиске работодателям
                      <small>
                        {p.active
                          ? paused
                            ? "Поиск приостановлен в профиле. Резюме станет видно после его возобновления."
                            : "Работодатели смогут найти резюме и увидеть контакты."
                          : "Резюме увидят только те, кому вы его отправите."}
                      </small>
                    </span>
                  </label>
                )}
                {errors.map(
                  (err, i) =>
                    err && (
                      <button
                        type="button"
                        className="cvIssue"
                        key={i}
                        onClick={() => jump(i)}
                      >
                        {err}
                        <ChevronRight size={18} />
                      </button>
                    ),
                )}
                {display}
              </>
            )}
            <div role="alert" aria-atomic="true" id={errorId}
              className="workflowError" tabIndex={error ? -1 : undefined}>
              {error}
            </div>
            <div className="wizFoot">
              {step > 0 ? (
                <button
                  type="button"
                  className="soft"
                  disabled={saving}
                  onClick={() => jump(step - 1)}
                >
                  <ArrowLeft size={17} />
                  Назад
                </button>
              ) : (
                <small>* Обязательное поле</small>
              )}
              {step < 6 && !errors.some(Boolean) && (
                <button className="resumeReview" type="button" onClick={() => jump(6)}>
                  К проверке
                </button>
              )}
              <button type="submit" className="lime" disabled={saving}>
                {saving
                  ? "Сохраняем резюме…"
                  : step === 6
                    ? "Сохранить резюме"
                    : "Далее"}
                {step === 6 ? <Check size={18} /> : <ArrowRight size={18} />}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
