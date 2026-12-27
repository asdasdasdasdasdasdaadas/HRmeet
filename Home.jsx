import { normalizeQuery } from "./jobSearch";
import { RequestLink } from "./Recovery";
import { Acceptance, LegalLinks } from "./Legal.jsx";
import { isFast } from "./replySpeed";
import { online, remote, api, bootstrap, flush } from "./remote";
import "./notifications.css";
import { GearIcon } from "@phosphor-icons/react";
import { RowsIcon as Rows, CardsIcon as Cards } from "@phosphor-icons/react";
import { Strip } from "./Strip";
import { Select } from "./Feedback";
import React, { useEffect, useState } from "react";
import {
  History,
  Eye,
  SlidersHorizontal,
  ArrowUpRight,
  MapPin,
  CircleHelp,
  EyeOff,
  X,
  Send,
  MailOpen,
  Search,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  UserRound,
  LogOut,
  FileText,
  Building2,
  CheckCheck,
  Heart,
  Bell,
  Plus,
} from "./Icons";
import { jobs } from "./data";
import { demo } from "./Cv";
export function Dashboard({
  advanced,
  region,
  pickRegion,
  regionOpen,
  recent,
  forget,
  opportunities,
  search,
  children,
}) {
  const [text, write] = useState(""),
    [expanded, toggle] = useState(false),
    [active, highlight] = useState(-1);
  const inputRef = React.useRef(null);
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width: 720px)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(max-width: 720px)");
    const change = () => setCompact(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    function quick(e) {
      if (
        e.key.toLowerCase() !== "k" ||
        (!e.ctrlKey && !e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.target.closest("textarea,input,[contenteditable]") ||
        document.querySelector(".overlay,.geo,.chatPanel,.drop,.choiceList")
      )
        return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", quick);
    return () => document.removeEventListener("keydown", quick);
  }, []);
  const q = normalizeQuery(text);
  const history = recent.filter((t) => normalizeQuery(t).includes(q));
  const seen = new Set();
  const list = [];
  for (const item of [...history, ...opportunities.flatMap((x) => [x.title, x.company])]) {
    const key = normalizeQuery(item);
    if (!key || seen.has(key) || !key.includes(q)) continue;
    list.push(item);
    seen.add(key);
    if (list.length === 6) break;
  }
  const open = expanded && list.length > 0;
  React.useLayoutEffect(() => {
    if (open && active >= 0) {
      document.getElementById("sug-" + active)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, active]);
  return (
    <>
      <div className="heroWrap">
        <div className="hero">
          <div className="flight" aria-hidden="true"></div>
          <h1>Найти работу</h1>
          <p className="heroPromise">
            Смотрите зарплату до отклика <br />и следите за ответом компании.
          </p>
          <form
            role="search"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              search((open && list[active]) || text.trim());
            }}
          >
            <label className="heroQuery">
              <Search />
              <input
                type="search"
                ref={inputRef}
                aria-keyshortcuts="Control+K Meta+K"
                role="combobox"
                aria-controls={open ? "job-completions" : undefined}
                aria-expanded={open}
                aria-activedescendant={
                  open && active >= 0 && active < list.length ? "sug-" + active : undefined
                }
                autoComplete="off"
                placeholder={
                  compact ? "Профессия" : "Должность, навык или компания"
                }
                aria-label="Поиск вакансий"
                value={text}
                onFocus={() => {
                  toggle(true);
                  highlight(-1);
                }}
                onClick={() => toggle(true)}
                onChange={(e) => {
                  write(e.target.value);
                  toggle(true);
                  highlight(-1);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Escape" && open) {
                    e.preventDefault();
                    toggle(false);
                    highlight(-1);
                  }
                  if (["ArrowDown", "ArrowUp"].includes(e.key) && list.length) {
                    e.preventDefault();
                    toggle(true);
                    highlight(
                      e.key === "ArrowDown"
                        ? (active + 1) % list.length
                        : active <= 0
                          ? list.length - 1
                          : active - 1,
                    );
                  }
                }}
              />
              {!text && !expanded && <kbd aria-hidden="true">{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>}
            </label>
            <button
              type="button"
              className="homeRegion"
              aria-expanded={regionOpen}
              onClick={(e) => {
                toggle(false);
                pickRegion(e);
              }}
            >
              <MapPin size={18} />
              <span>{region}</span>
              <ChevronDown size={16} />
            </button>
            <button
              type="button"
              className="homeFilter"
              aria-label="Фильтры"
              onClick={() => {
                toggle(false);
                advanced(text.trim());
              }}
            >
              <SlidersHorizontal size={20} />
              <span>Фильтры</span>
            </button>
            <button className="runSearch">
              Найти <ArrowRight size={18} />
            </button>
            {open && (
              <div
                className="suggestions"
                onMouseDown={(e) => e.preventDefault()}
              >
                <div className="row">
                  <small>
                    {q
                      ? "Подсказки"
                      : recent.length
                        ? "Недавние запросы"
                        : "Вакансии и компании"}
                  </small>
                  {recent.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        forget();
                        highlight(-1);
                      }}
                    >
                      Очистить историю
                    </button>
                  )}
                </div>
                <div role="listbox" id="job-completions">
                  {list.map((t, i) => (
                    <React.Fragment key={t}>
                      {!q && i === history.length && i > 0 && (
                        <small>Вакансии и компании</small>
                      )}
                      <button
                        role="option"
                        tabIndex={-1}
                        aria-selected={active === i}
                        onMouseMove={() => {
                          if (active !== -1) highlight(-1);
                        }}
                        id={"sug-" + i}
                        type="button"
                        onClick={() => search(t)}
                      >
                        {history.includes(t) ? <History /> : <Search />}
                        <span>{t}</span>
                        <ArrowRight />
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
      {children}
    </>
  );
}
function notificationTime(at) {
  const minutes = Math.floor((Date.now() - at) / 60000);
  if (minutes < 1) return "Сейчас";
  if (minutes < 60) return minutes + " мин";
  if (minutes < 1440) return Math.floor(minutes / 60) + " ч";
  return new Date(at).toLocaleDateString("ru", {
    day: "numeric",
    month: "short",
  });
}

export function Menus({
  searchNews=[], readSearchNews, openJob,
  Logo,
  viewCv,
  create,
  db,
  nav,
  show,
  update,
  status,
  logout,
  account,
}) {
  const events = db.apps
    .map((a) => {
      const reply = a.feedback?.at(-1)?.at || 0;
      const changes = [
        [a.offer?.at, "Предложение о работе"],
        [a.appeal?.replied, "Ответ на пересмотр"],
        [a.forwarded?.at, "Передано коллеге"],
        [a.rescheduledAt, "Новое время встречи"],
      ];
      const at = Math.max(
        ...changes.map(([t]) => t || 0),
        reply,
        a.accepted || 0,
        a.decided || 0,
        a.seen || 0,
        a.sent,
      );
      const label =
        changes.find(([t]) => t === at)?.[1] ||
        (reply === at
          ? a.feedback?.at(-1)?.kind === "deadline"
            ? "Срок первого ответа"
            : "Обратная связь по резюме"
          : status(a));
      const key = at + "/" + label;
      const unread = db.readEvents ? db.readEvents[a.id] !== key : !db.read;
      return { id: a.id, job: jobs[a.id], at, label, key, unread };
    })
    .sort((a, b) => b.at - a.at);
  const unreadCount = events.filter((e) => e.unread).length + searchNews.length;
  function markRead(id) {
    const readEvents = Object.fromEntries(
      events
        .filter((e) => !e.unread || id == null || e.id === id)
        .map((e) => [e.id, e.key]),
    );
    update({
      ...(id==null && searchNews.length?{searches:readSearchNews()}:{}),
      readEvents,
      read: Object.keys(readEvents).length === events.length,
    });
  }
  const [menu, toggle] = useState("");
  const profileButton = React.useRef(null);
  const markMenuButton = () => profileButton.current?.focus({ preventScroll: true });
  useEffect(() => {
    const close = (e) => {
      if (
        e.key === "Escape" ||
        (e.type === "pointerdown" && !e.target.closest(".account"))
      )
        toggle("");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const avatar =
    !online && account === demo ? (
      <img src="/avatar.jpg" alt="Профиль" />
    ) : (
      <b className="initial">{db.profile.name[0]}</b>
    );
  return (
    <div
      className="account"
      onKeyDown={(e) => {
        const trigger = e.currentTarget.querySelector('[aria-expanded="true"]');
        if (!trigger) return;
        if (e.key === "Escape") {
          e.stopPropagation();
          toggle("");
          trigger.focus();
          return;
        }
        if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
        const buttons = [
          ...e.currentTarget.querySelectorAll(".drop button:not(:disabled)"),
        ];
        if (!buttons.length) return;
        e.preventDefault();
        const n = buttons.indexOf(document.activeElement);
        buttons[
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? buttons.length - 1
              : n < 0
                ? e.key === "ArrowUp"
                  ? buttons.length - 1
                  : 0
                : (n + buttons.length + (e.key === "ArrowDown" ? 1 : -1)) %
                  buttons.length
        ].focus();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          toggle("");
      }}
    >
      <button
        className="bell"
        aria-label="Поиск вакансий"
        onClick={() => {
          toggle("");
          nav(0);
          requestAnimationFrame(() =>
            document.querySelector(".search input")?.select(),
          );
        }}
      >
        <Search />
      </button>
      <button
        aria-label="Уведомления"
        aria-expanded={menu === "notes"}
        className={"bell " + (unreadCount ? "dot" : "")}
        onClick={() => {
          toggle(menu === "notes" ? "" : "notes");
        }}
      >
        <Bell />
      </button>
      <button
        className="newResume lime"
        aria-label="Создать резюме"
        onClick={() => {
          toggle("");
          create();
        }}
      >
        <Plus size={18} />
        <span>Создать резюме</span>
      </button>
      <button
        aria-label="Меню профиля"
        data-profile-trigger=""
        ref={profileButton}
        aria-expanded={menu === "me"}
        onClick={() => toggle(menu === "me" ? "" : "me")}
      >
        {avatar}
      </button>
      {menu && (
        <div
          className={"drop " + menu}
          key={menu}
          onClick={(e) => {
            if (e.target.closest("button")) toggle("");
          }}
        >
          {menu === "me" ? (
            <>
              <div className="accountTop">
                <button onClick={() => nav(3)}>
                  {avatar}
                  <div>
                    {db.profile.name}
                    <small>Перейти в профиль →</small>
                  </div>
                </button>
                <button aria-label="Закрыть меню" onClick={markMenuButton}>
                  <X />
                </button>
              </div>
              {db.cvs.length > 0 && (
                <div className="cvShort">
                  {db.cvs.slice(0, 3).map((c) => (
                    <button key={c.key} onClick={() => viewCv(c, profileButton.current)}>
                      <div>
                        {c.title}
                        <small>
                          {c.salary || "Доход не указан"} ·{" "}
                          {c.active && db.profile.mode !== "Не ищу работу"
                            ? "В поиске"
                            : "Скрыто"}
                        </small>
                      </div>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              )}
              {[
                [UserRound, "Личные данные", "Профиль"],
                [FileText, "Мои резюме", 3],
                [Heart, "Избранное", 2],
                [EyeOff, "Скрытые вакансии", "Скрытые вакансии"],
                [EyeOff, "Чёрный список", "Чёрный список"],
                [GearIcon, "Настройки", "Настройки"],
                [CircleHelp, "Помощь", 10],
              ].map(([Icon, label, action]) => (
                <button
                  key={label}
                  onClick={() => {
                    if (typeof action === "number") nav(action);
                    else show(action, profileButton.current);
                  }}
                >
                  <Icon />
                  {label}
                  <ChevronRight />
                </button>
              ))}
              <button className="danger" onClick={logout}>
                <LogOut />
                Выйти
              </button>
            </>
          ) : (
            <>
              <div className="noteHead">
                <strong>Уведомления</strong>
                {unreadCount > 0 && (
                  <b aria-label={unreadCount + " непрочитанных"}>
                    {unreadCount}
                  </b>
                )}
                <button
                  aria-label="Прочитать все"
                  title={
                    unreadCount ? "Прочитать все" : "Все уведомления прочитаны"
                  }
                  disabled={!unreadCount}
                  onClick={(e) => {
                    e.stopPropagation();
                    markRead();
                  }}
                >
                  <CheckCheck size={21} />
                </button>
              </div>
              <div className="noteList">
                {!events.length && !searchNews.length && (
                  <div className="noteEmpty">
                    <Bell size={29} />
                    <strong>Пока тихо</strong>
                    Здесь появятся просмотры резюме и ответы работодателей.
                  </div>
                )}
                {searchNews.map(job=><button className="noteItem" key={"news"+job.id} onClick={()=>{update({searches:readSearchNews(job.id)});toggle("");openJob(job.id)}}>
                <Logo company={job.company}/><div className="noteCopy"><strong>Новое по подписке</strong><div className="noteRole">{job.title}</div><small>{job.company} · {job.city}</small></div></button>)}
                {events.map(({ id, job, at, label, unread }) => {
                  const invitation = ["Приглашение", "Собеседование"].includes(
                    label,
                  );
                  const Icon =
                    invitation || label === "Обратная связь по резюме"
                      ? MailOpen
                      : label === "Отправлен"
                        ? Send
                        : label === "Резюме просмотрено"
                          ? Eye
                          : X;
                  return (
                    <button
                      className="noteItem"
                      key={id}
                      onClick={() => {
                        markRead(id);
                        nav(1, id);
                      }}
                    >
                      <div aria-hidden="true">
                        <Logo company={job.company} />
                      </div>
                      <div className="noteCopy">
                        <div className="noteMeta">
                          <strong>{job.company}</strong>
                          {unread && <i role="img" aria-label="Не прочитано" />}
                          <time
                            dateTime={new Date(at).toISOString()}
                            title={new Date(at).toLocaleString("ru")}
                          >
                            {notificationTime(at)}
                          </time>
                        </div>
                        <div className="noteRole">{job.title}</div>
                        <div
                          className={
                            invitation ? "noteStatus invitation" : "noteStatus"
                          }
                        >
                          <Icon size={16} />
                          {label === "Отправлен" ? "Отклик отправлен" : label}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <button
                className="noteAll"
                onClick={() => nav(events.length ? 1 : 0)}
              >
                {events.length ? "Все отклики" : "Найти вакансии"}
                <ArrowRight size={17} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function Auth({ login, employer = false, candidateOnly = false, employerOnly = false, initialRegister = false, onModeChange }) {
  const [business, role] = useState(employer);
  const [method, setMethod] = useState(initialRegister ? "register" : "login");
  const [person, setPerson] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const register = method === "register";
  const [visible, reveal] = useState(false);
  const [invalidPassword, markPassword] = useState(false);
  const passwordId = React.useId();
  function switchMethod(value) {
    onModeChange?.(value === "register");
    reveal(false);
    markPassword(false);
    setMethod(value);
    next(0);
    err("");
    setCode("");
    setPin("");
    setChallenge("");
  }
  const errorId = React.useId();
  const hintId = React.useId();
  const formRef = React.useRef(null);
  const focusPhone = () => requestAnimationFrame(() =>
    formRef.current?.querySelector('[type="tel"]')?.focus());
  const [step, next] = useState(0),
    [phone, setPhone] = useState(""),
    [error, err] = useState(""),
    [code, setCode] = useState("");
  const number = "7" + phone;
  const key = (business ? "company:" : "") + number;
  const [challenge, setChallenge] = useState(""),
    [pin, setPin] = useState(""),
    [busy, wait] = useState(false);
  async function run(fn) {
    if (busy) return;
    wait(true);
    err("");
    try {
      await fn();
    } catch (e) {
      err(e instanceof TypeError || e.name === "TimeoutError"
        ? "Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз."
        : e.message);
    } finally {
      wait(false);
    }
  }
  async function verify(pin, name, organization) {
    await flush();
    const result = await api("verify", {
      id: challenge,
      pin,
      name,
      organization,
    });
    if (result.register) {
      setPin(pin);
      next(2);
      return;
    }
    const data = await bootstrap();
    login(data.account);
  }
  function request(value = number) {
    if (online)
      return run(async () => {
        const v = await api("code", { phone: value, employer: business });
        setChallenge(v.id);
        setCode(v.code || "");
        next(1);
      });
    setCode(String(Math.floor(Math.random() * 9000 + 1000)));
    err("");
    next(1);
  }
  if (!online) return <p>Для входа по почте откройте серверную версию HRmeet.</p>;
  if (method === "recover") return <RequestLink employer={business} email={email} setEmail={setEmail} back={() => switchMethod("login")} />;
  return (
    <div className="auth" aria-busy={busy}>
      {employerOnly && method !== "phone" && (
        <div className="authRoles accessModes" role="group" aria-label="Доступ к кабинету">
          <button type="button" disabled={busy} aria-pressed={!register}
            onClick={() => register && switchMethod("login")}>Вход</button>
          <button type="button" disabled={busy} aria-pressed={register}
            onClick={() => !register && switchMethod("register")}>Создать аккаунт</button>
        </div>
      )}
      {!employerOnly && !candidateOnly && (
        <div className="authRoles" role="group" aria-label="Тип аккаунта">
          {[
            ["Ищу работу", UserRound],
            ["Работодатель", Building2],
          ].map(([label, Icon], i) => (
            <button
              disabled={busy}
              type="button"
              key={label}
              aria-pressed={business === !!i}
              onClick={() => {
                if (business === !!i) return;
                role(!!i);
                reveal(false);
                markPassword(false);
                next(0);
                err("");
                setCode("");
              }}
            >
              <Icon size={23} />
              {label}
            </button>
          ))}
        </div>
      )}
      {method !== "phone" ? (
        <form
          key="email"
          className="emailAuth"
          onInput={() => { err(""); markPassword(false); }}
          onSubmit={(event) => {
            event.preventDefault();
            const data = Object.fromEntries(new FormData(event.currentTarget));
            if (data.password.length < 8 || !data.password.trim()) {
              markPassword(true);
              event.currentTarget.elements.password.focus();
              return err("Введите пароль от 8 до 128 символов");
            }
            run(async () => {
              await flush();
              try {
                await api(method, { ...data, employer: business });
              } catch (e) {
                if (business && register && e.status === 409) {
                  switchMethod("login");
                  throw Error("Для этой почты уже есть кабинет работодателя. Введите пароль для входа.");
                }
                if (employerOnly && method === "login" && e.status === 401)
                  throw Error("Проверьте почту и пароль от кабинета работодателя.");
                throw e;
              }
              login((await bootstrap()).account);
            });
          }}
        >
          {register && (
            <div className={business ? "employerNames" : undefined}>
              {business && <label>Компания
                <input required name="organization" autoComplete="organization" maxLength={90}
                  pattern=".*\S.*" placeholder="Название компании" value={organizationName}
                  onChange={event => setOrganizationName(event.target.value)} />
              </label>}
              <label>{business ? "Ваше имя" : "Имя"}
                <input required name="name" autoComplete="name" maxLength={48}
                  pattern=".*\S.*" placeholder={business ? "Например, Анна" : "Как к вам обращаться"}
                  value={person} onChange={event => setPerson(event.target.value)} />
              </label>
            </div>
          )}
          <label>{business ? "Рабочая почта" : "Почта"}
            <input required type="email" name="email" autoComplete="username"
              autoCapitalize="none" spellCheck={false}
              placeholder={business ? "name@company.ru" : "name@example.ru"} maxLength={254} value={email}
              onChange={e => setEmail(e.target.value)} />
          </label>
          <div>
            <div className="passwordLabel">
              <label htmlFor={passwordId}>Пароль</label>
              {!register && <button type="button" disabled={busy}
                onClick={() => switchMethod("recover")}>Забыли пароль?</button>}
            </div>
            <div className="authPassword">
              <input key={method + business} id={passwordId} required type={visible ? "text" : "password"}
                name="password" maxLength={128} spellCheck={false} autoCapitalize="none"
                aria-invalid={invalidPassword || undefined}
                aria-describedby={invalidPassword ? errorId : undefined}
                placeholder={register ? "Минимум 8 символов" : "Введите пароль"}
                autoComplete={register ? "new-password" : "current-password"} />
              <button type="button" aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
                onClick={() => reveal(!visible)}>
                {visible ? <EyeOff size={21} /> : <Eye size={21} />}
              </button>
            </div>
          </div>
          {register && <Acceptance/>}
          <p className="danger authError" id={errorId} role="alert" aria-atomic="true">{error}</p>
          <button className="lime" disabled={busy}>
            {busy ? "Подождите…" : register ? "Зарегистрироваться" : "Войти"}
          </button>
          {!employerOnly && <div className="authSwitch">
            {register ? "Уже есть аккаунт?" : "Нет аккаунта?"}
            <button type="button" disabled={busy}
              onClick={() => switchMethod(register ? "login" : "register")}>
              {register ? "Войти" : "Создать аккаунт"}
            </button>
          </div>}
        </form>
      ) : step === 0 ? (
        <form
          key="phone"
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            if (phone.length !== 10) {
              err("Введите 10 цифр после +7");
              focusPhone();
              return;
            }
            request();
          }}
        >
          <h2>Номер телефона</h2>
          <p className="authHint" id={hintId}>
            Если вы впервые здесь, после подтверждения номера создадим профиль.
          </p>
          <label className="tel">
            +7
            <input
              required
              type="tel"
              data-focus-ring="field"
              autoComplete="tel-national"
              aria-invalid={!!error || undefined}
              aria-describedby={error ? hintId + " " + errorId : hintId}
              placeholder="900 000-00-00"
              aria-label="Номер телефона"
              value={phone}
              onChange={(e) => {
                err("");
                setPhone(
                  e.target.value
                    .replace(/\D/g, "")
                    .replace(/^[78](?=\d{10})/, "")
                    .slice(0, 10),
                );
              }}
            />
          </label>
          <button disabled={busy} className="lime">
            {busy ? "Запрашиваем код…" : "Получить код"}
          </button>
          {(!online || remote.sandbox) && (
            <button
              disabled={busy}
              type="button"
              className="soft"
              onClick={() => {
                setPhone(demo.slice(1));
                request(demo);
              }}
            >
              Использовать демономер
            </button>
          )}
        </form>
      ) : step === 1 ? (
        <form
          key="code"
          onSubmit={(e) => {
            e.preventDefault();
            const entered = e.currentTarget.elements.pin.value;
            if (online) return run(() => verify(entered));
            if (entered !== code) return err("Неверный код");
            err("");
            if (number === demo || localStorage.getItem("user" + key))
              return login(key);
            next(2);
          }}
        >
          <h2>Введите код</h2>
          <button
            disabled={busy}
            className="back"
            type="button"
            onClick={() => {
              next(0);
              err("");
              focusPhone();
            }}
          >
            +{number} · Изменить номер
          </button>
          <input
            key={challenge || code}
            required
            autoFocus
            name="pin"
            data-focus-ring="field"
            aria-label="Код подтверждения"
            aria-invalid={!!error || undefined}
            aria-describedby={error ? errorId : undefined}
            onInput={() => { err(""); markPassword(false); }}
            pattern={online ? "[0-9]{6}" : "[0-9]{4}"}
            inputMode="numeric"
            placeholder={online ? "000000" : "0000"}
            autoComplete="one-time-code"
            maxLength={online ? 6 : 4}
          />
          <button disabled={busy} className="lime">
            {busy ? "Проверяем код…" : "Продолжить"}
          </button>
          <button
            disabled={busy}
            type="button"
            className="soft"
            onClick={() => request()}
          >
            Получить новый код
          </button>
        </form>
      ) : (
        <form
          key="profile"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = e.currentTarget.elements;
            if (online)
              return run(() =>
                verify(
                  pin,
                  fields.fullname.value.trim(),
                  fields.organization?.value.trim(),
                ),
              );
            if (localStorage.getItem("user" + key)) return login(key);
            login(
              key,
              fields.fullname.value.trim(),
              fields.organization?.value.trim(),
            );
          }}
        >
          <h2>{business ? "Профиль компании" : "Как вас зовут?"}</h2>
          <button
            disabled={busy}
            type="button"
            className="back"
            onClick={() => { next(0); err(""); focusPhone(); }}
          >
            +{number} · Изменить номер
          </button>
          {business && (
            <input
              required
              autoFocus
              name="organization"
              maxLength={90}
              pattern=".*\S.*"
              autoComplete="organization"
              placeholder="Название компании"
              aria-label="Название компании"
            />
          )}
          <input
            autoFocus={!business}
            name="fullname"
            required
            pattern=".*\S.*"
            maxLength={48}
            autoComplete="name"
            aria-describedby={error ? errorId : undefined}
            placeholder="Имя и фамилия"
            aria-label="Имя и фамилия"
          />
          <button disabled={busy} className="lime">
            Создать профиль
          </button>
        </form>
      )}
      {online && remote.smsEnabled && (
        <button type="button" className="authAlternative" disabled={busy}
          onClick={() => switchMethod(method === "phone" ? "login" : "phone")}>
          {method === "phone" ? "Войти по почте" : "Войти по телефону"}
        </button>
      )}
      {method === "phone" && <p className="danger authError" id={errorId} role="alert" aria-atomic="true">{error}</p>}
      <small className="authInfo">
        {method !== "phone" ? (
          remote.sandbox ? "Для теста используйте вымышленную почту и отдельный пароль." :
          register ? "Почта при регистрации не подтверждается." : null
        ) : online && !remote.sandbox ? (
          step === 1 ? (
            "Код действует 5 минут."
          ) : (
            "Отправим код по SMS."
          )
        ) : (
          <>
            {step === 1 ? "Демокод " + code + ". " : ""}
            {online
              ? "Тестовый режим. Аккаунт привязан к браузеру. Публикации видны всем. Используйте вымышленные данные."
              : "SMS не отправляется. Данные хранятся в этом браузере. Используйте вымышленный номер."}
          </>
        )}
      </small>
      <LegalLinks newTab/>
    </div>
  );
}

export function Picks({
  compact,
  toggleDensity,
  viewed,
  shelf,
  setShelf,
  pickRegion,
  items: allItems,
  card,
  all,
}) {
  const { choice, start } = shelf;
  const select = (choice) => setShelf({ choice, start: 0 });
  const options = {
    "Для вас": () => true,
    Удалённо: (j) => j.format === "Удалённо",
    "Без опыта": (j) => j.exp === "Без опыта",
    Стажировки: (j) => j.title.startsWith("Стажёр"),
    Подработка: (j) => j.part,
    "Быстрый ответ": (j) => isFast(j),
  };
  if (viewed.length || choice === "Просмотренные")
    options["Просмотренные"] = () => true;
  const items =
    choice === "Просмотренные" ? viewed : allItems.filter(options[choice]);
  const swipe = React.useRef(null);
  const tabs = React.useRef();
  const keys = Object.keys(options);
  const count = 5 + start;
  const end = React.useRef(null);
  useEffect(() => {
    const target = end.current;
    if (!target || count >= items.length) return;
    const advance = () => setShelf(old =>
      old.choice === choice && old.start === start ? {...old, start:start+5} : old
    );
    if (!window.IntersectionObserver) {
      setShelf(old => ({...old, start:items.length}));
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if(entries.some(entry => entry.isIntersecting)) advance();
    }, {rootMargin:"0px 0px 650px"});
    observer.observe(target);
    return () => observer.disconnect();
  }, [choice,start,count,items.length,setShelf]);
  return (
    <div className={"picks" + (compact ? " dense" : "")}>
      <div className="sectionTitle">
        <h2>Вакансии для вас</h2>
        <button className="moreJobs" onClick={all}>
          Все вакансии <ArrowUpRight size={19} />
        </button>
      </div>
      <div className="pickBar">
        <Strip tabs={tabs} label="Подборки вакансий" active={choice}>
          {keys.map((k) => (
            <button
              key={k}
              aria-pressed={choice === k}
              onClick={() => select(k)}
            >
              {k === "Для вас" ? "Все" : k}
            </button>
          ))}
        </Strip>
        <button
          className="density"
          aria-label="Компактные карточки"
          aria-pressed={compact}
          title={compact ? "Показать подробности" : "Компактные карточки"}
          onClick={toggleDensity}
        >
          {compact ? <Cards size={21} /> : <Rows size={21} />}
        </button>
      </div>
      <div
        className="jobShelf"
        key={choice}
        onTouchStart={(e) => {
          const t = e.touches[0];
          swipe.current = [t.clientX, t.clientY];
        }}
        onTouchEnd={(e) => {
          if (!swipe.current) return;
          const t = e.changedTouches[0],
            dx = t.clientX - swipe.current[0],
            dy = t.clientY - swipe.current[1];
          swipe.current = null;
          const next = keys[keys.indexOf(choice) + (dx < 0 ? 1 : -1)];
          if (next && Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) {
            select(next);
            if (tabs.current.getBoundingClientRect().top < 0)
              tabs.current.scrollIntoView({ block: "start" });
          }
        }}
      >
        {items.slice(0, count).map(card)}
      </div>
      {items.length > count && <div ref={end} className="feedEnd" aria-hidden="true" />}
      {items.length > 0 && <span className="srOnly" role="status">Показано вакансий {Math.min(count,items.length)} из {items.length}</span>}
      {!items.length && (
        <div className="emptyBox">
          <h3>
            {choice === "Для вас"
              ? "Пока нет новых вакансий"
              : "В подборке пока пусто"}
          </h3>
          <p>
            {choice === "Для вас"
              ? "Попробуйте выбрать другой город."
              : "Вернитесь ко всем вакансиям или смените город."}
          </p>
          {choice !== "Для вас" && (
            <button className="soft" onClick={() => select("Для вас")}>
              Сбросить фильтр
            </button>
          )}
          <button className="soft" onClick={pickRegion}>
            Изменить город
          </button>
        </div>
      )}
    </div>
  );
}

export function ActivityPanel({
  profile,
  account,
  cvs,
  apps,
  views,
  nav,
  change,
  openCV,
  create,
}) {
  const [expanded, setExpanded] = useState(false);
  const [details, setDetails] = useState(false);
  const rows = apps.filter((a) => !a.folder || a.folder === "Все");
  const invited = rows.filter(
    (a) => a.status === "Приглашение" && !a.accepted,
  ).length;
  const mode = profile.mode || "Активно ищу работу";
  const [period, setPeriod] = useState(7);
  const periods = [7, 30, Infinity];
  const periodLabel = (days) =>
    days === Infinity ? "Всё время" : days + " дней";
  const stats = cvs
    .map((cv) => ({ cv, count: views(cv, period) }))
    .sort((a, b) => b.count - a.count);
  const total = stats.reduce((sum, item) => sum + item.count, 0);
  const countLabel = (n) => n.toLocaleString("ru-RU");
  const detailId = React.useId();
  return (
    <div className={"activityPanel" + (expanded ? " expanded" : "")}>
      <div className="identity">
        <button
          className="photoLink"
          onClick={() => nav(3)}
          aria-label="Открыть профиль"
        >
          {!online && account === demo ? (
            <img src="/avatar.jpg" alt="" />
          ) : (
            <span className="initial">{profile.name[0]}</span>
          )}
        </button>
        <div>
          <button className="profileName" onClick={() => nav(3)}>
            {profile.name}
          </button>
          <Select
            label="Статус поиска"
            className="statusChoice"
            icon={
              <i
                className={
                  mode === "Не ищу работу"
                    ? "paused"
                    : mode === "Активно ищу работу"
                      ? ""
                      : "openToOffers"
                }
              />
            }
            list={[
              "Активно ищу работу",
              "Готов работать",
              "Рассматриваю предложения",
              "Не ищу работу",
            ]}
            value={mode}
            onChange={change}
          />
        </div>
        <button
          className="expandActivity"
          aria-label="Активность"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronDown size={20} />
        </button>
      </div>
      <div className="activityLinks">
        {cvs.length ? (
          <>
            <button
              aria-expanded={details}
              aria-controls={details ? detailId : undefined}
              onClick={() => setDetails(!details)}
            >
              <Eye />
              <span>
                Просмотры резюме
                <small>За {periodLabel(period).toLowerCase()}</small>
              </span>
              <b>{countLabel(total)}</b>
              <ChevronDown />
            </button>
            {details && (
              <div id={detailId} className="viewDetails">
                <div
                  className="viewRange"
                  role="group"
                  aria-label="Период просмотров"
                >
                  {periods.map((days) => (
                    <button
                      key={days}
                      aria-pressed={period === days}
                      onClick={() => setPeriod(days)}
                    >
                      {periodLabel(days)}
                    </button>
                  ))}
                </div>
                <div className="viewsByRole">
                  {stats.map(({ cv, count }) => (
                    <button
                      key={cv.key}
                      onClick={() => openCV(cv)}
                      title={cv.title}
                    >
                      <span>{cv.title}</span>
                      <b>{countLabel(count)}</b>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <button onClick={create}>
            <FileText />
            <span>Создать резюме</span>
            <Plus />
          </button>
        )}
        <button onClick={() => nav(1)}>
          <Send />
          <span>Отклики</span>
          <b>{countLabel(rows.length)}</b>
          <ChevronRight />
        </button>
        <button onClick={() => nav(1, "Приглашения")}>
          <MailOpen />
          <span>Приглашения</span>
          <b className={invited ? "newInvites" : ""}>{countLabel(invited)}</b>
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

export function FeedAd({ad}) {
  if(!ad?.active) return null;
  const external=ad.link.startsWith("https:")||!ad.link.startsWith("/");
  return (
    <section className="feedAd" data-theme-ad={ad.theme} aria-label="Реклама">
      <small>Реклама · {ad.advertiser}</small>
      <h2>{ad.title}</h2>
      <p>{ad.description}</p>
      <a href={ad.link} target={external?"_blank":undefined} rel="sponsored noopener noreferrer">
        {ad.button} <ArrowUpRight size={18}/>
      </a>
    </section>
  );
}
