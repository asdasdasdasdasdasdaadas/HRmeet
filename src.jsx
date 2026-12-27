import {JobTools,Fit} from "./JobTools";
import {coordinates,km} from "./workplace";
import {MapPanel,Commute} from "./Commute";
import { GearIcon } from "@phosphor-icons/react";
import { normalizeQuery as normalize, jobMatcher } from "./jobSearch";
import {JobDesign} from "./JobDesign";
import { ResetPassword } from "./Recovery";
import { clearChatDrafts } from "./chatDrafts.js";
import { duplicatesOpenVacancy, normalizedSchedule } from "./vacancyIdentity.js";
import { documents } from "./legal.mjs";
import { Details, LegalLinks } from "./Legal.jsx";
import { PrivacyLink, PrivacyPage } from "./Privacy";
import { useLayerFocus, usePageFocus, useObstructionGuard, Connection, SearchEmpty } from "./Interface";
import { isFast, bySpeed } from "./replySpeed";
import { Passport } from "./Standard";
import {
  online,
  remote,
  bootstrap,
  subscribe,
  send,
  api,
  flush,
  problem,
  uncertainWrite,
  writeError,
} from "./remote";
import { readJSON, readDraft, writeDraft, dropDraft } from "./browserData";
import ApplyForm, { applyDraftPrefix } from "./ApplyForm";
import { makeNotice, noticeBlock, snapshot, refusalIssue } from "./fairness";
import { recordView } from "./VacancyViews";
import { templates } from "./vacancyTemplates";
import { Assessment } from "./RecruitTools";
import { Report } from "./Hiring";
import { ReplyBadge, ReplyMetrics, ReplyDetails } from "./ResponseTime";
import { Related, SalarySearch } from "./Discovery";
import Theme from "./Theme";
import { Strip } from "./Strip";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Check,
  Plus,
  ArrowLeft,
  Link2,
  Send,
  FileText,
  ArrowUpDown,
  Heart,
  ChevronDown,
  ChevronUp,
  Search,
  MapPin,
  SlidersHorizontal,
  BadgeCheck,
  BriefcaseBusiness,
  Monitor,
  Ellipsis,
  X,
  EyeOff,
  Building2,
  ArrowRight,
  Inbox,
  Coffee,
} from "./Icons";
import "@fontsource-variable/manrope";
import "@fontsource-variable/onest";
import {
  demo,
  seed,
  Library,
  ProfilePage,
  CreatePage,
  Preview,
  Manage,
} from "./Cv";
import { ActivityPanel, Picks, FeedAd, Dashboard, Menus, Auth } from "./Home";
import "./style.css";
import "./new.css";
import "./hub.css";
import "./wizard.css";
import "./roles.css";
import "./feedback.css";
import "./design.css";
import "./studio.css";
import "./theme.css";
import "./messenger.css";
import "./response-time.css";
import "./accessibility.css";
import {
  Reputation,
  ReputationDialog,
  matchesReputation,
  formatRating,
  reputationTitle,
  canReview,
} from "./Reputation";
import "./reputation.css";
import { ActionMenu, Select, useFeedback } from "./Feedback";
import {
  hydrate,
  publishJob,
  describeCompany,
  readThreads,
  saveThread,
} from "./localHiring";
import { demoPool } from "./demoPool";
const CompanyOffice = React.lazy(() => import("./CompanyOffice"));
import { Companies, Company, Help, InboxPage, Chat, Empty, firms } from "./Hub";

import { LocationHint, useEstimate } from "./Location";
import { RegionMenu, validRegion, inRegion } from "./Regions";
import {
  jobs,
  formats,
  experiences,
  contracts,
  tests,
  taskTerms,
} from "./data";
import {
  Recent,
  GuestActions,
  GuestNav,
  GuestTools,
  FirstSteps,
  Directory,
  Advantages,
} from "./Guest";
import "./recruitTools.css";
import "./career.css";
import "./candidate.css";
import "./filters.css";
import "./identity.css";
import "./field-focus.css";
import "./keyboard-layout.css";
import "./faq-polish.css";
import "./filter-labels.css";
import "./search-focus.css";
import "./filter-checkmarks.css";
import "./search-short-viewport.css";
import "./resume.css";
import "./vacancy-detail.css";
import "./server/feed-ad.css";
const pages = [
  "Вакансии",
  "Отклики",
  "Избранное",
  "Мои резюме",
  "Работодателю",
  "Агентству",
  "Главная",
  "Создание резюме",
  "Вакансия",
  "Компания",
  "Помощь",
  "Вход",
  "Компании",
  "Правила обработки данных",
];
function syncPages(catalog) {
  for (const [name, info] of Object.entries(catalog.pages || {})) {
    if (info.owner !== "demo" && !(name in firms))
      firms[name] = ["local-" + info.owner, info.field, info.about];
    if (firms[name]) {
      firms[name][1] = info.field;
      firms[name][2] = info.about;
    }
  }
}

const day = 86400000,
  now = Date.now();
const money = (x) => (x * 1000).toLocaleString("ru-RU");
const date = (t) =>
  new Date(t).toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
function JobRequirements({ value }) {
  if (!value?.trim()) return null;
  const items = value.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
  const prose = items.some(item => item.length > 42 || /[.!?]$/.test(item));
  return (
    <>
      <h2>Обязательные требования</h2>
      {prose ? <p>{value}</p> : (
        <ul className="jobSkills">
          {items.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      )}
    </>
  );
}
const age = (m) =>
  m < 60
    ? m + " мин назад"
    : m < 1440
      ? Math.floor(m / 60) + " ч назад"
      : m < 2880
        ? "Вчера"
        : Math.floor(m / 1440) + " дн. назад";
const blank = {
  q: "",

  salary: "",
  minRating: 0,
  minCourtesy: 0,
  format: [],
  contract: [],
  test: [],
  exp: [],
  type: [],
  fast: false,
  pool: false,
};
const initial = {
  saved: [],
  hidden: [],
  closed: [],
  profile: {
    name: "Алексей Смирнов",
    title: "Продуктовый дизайнер",
    skills: "Figma, прототипирование, дизайн-системы",
    exp: "3–6 лет",
    contact: "alexey@example.com",
    active: true,
    updated: now,
  },
  apps: [
    {
      id: 17,
      sent: now - day,
      seen: now - day / 2,
      status: "Приглашение",
      decided: now - day / 4,
      note: "Давайте познакомимся! Пришлём варианты времени на вашу почту.",
    },
    { id: 14, sent: now - 2 * day, seen: now - day },
    { id: 9, sent: now - day / 3 },
  ],
  read: false,
};
function Logo({ company: c }) {
  if (firms[c]?.[0]?.startsWith("local-"))
    return <div className="logo localBrand">{c[0].toUpperCase()}</div>;
  return (
    <div className={"logo " + (c === "Кофемания" ? "coffee" : c[0])}>
      {c === "Кофемания" ? (
        <Coffee />
      ) : c === "Авито" ? (
        <svg viewBox="0 0 52 52">
          <circle cx="13" cy="33" r="11" fill="#04e061" />
          <circle cx="35" cy="15" r="14" fill="#00aaff" />
          <circle cx="12" cy="12" r="7" fill="#965eeb" />
          <circle cx="36" cy="41" r="9" fill="#ff4053" />
        </svg>
      ) : c === "Ozon" ? (
        "OZON"
      ) : (
        c[0]
      )}
    </div>
  );
}
function Group({ title, children, initial = true }) {
  const [open, set] = useState(initial);
  const controlled = React.useId();
  return (
    <section>
      <button className="group" aria-expanded={open} aria-controls={controlled}
        onClick={() => set(!open)}>
        {title}
        {open ? <ChevronUp /> : <ChevronDown />}
      </button>
      <div id={controlled} hidden={!open}>{children}</div>
    </section>
  );
}
const toggle = (a, v) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
function BrandLogo() {
  return (
    <img
      className="hrLogo"
      width="352"
      height="100"
      src="/hrmeet.svg"
      alt="HRmeet"
    />
  );
}
function App() {
  const [, tick] = useState(0);
  const headerRef = React.useRef(null);
  const dialogOpener = React.useRef(null);
  const returnFocus = React.useRef(null);
  useObstructionGuard(headerRef);
  useEffect(() => {
    let last = Math.max(scrollY, 0);
    function scroll() {
      const bar = headerRef.current;
      if (!bar) return;
      const y = Math.max(0, scrollY);
      if (
        y <= bar.offsetHeight ||
        bar.querySelector("[aria-expanded=true],:focus-visible")
      )
        bar.classList.remove("away");
      else if (Math.abs(y - last) < 5) return;
      else bar.classList.toggle("away", y > last);
      last = y;
    }
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => tick((t) => t + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  const [retired] = useState(() => {
    try { return sessionStorage.getItem("hrmeet-erasure-confirmed") === "1"; }
    catch { return false; }
  });
  const [erasing, setErasing] = useState(false);
  const [eraseError, setEraseError] = useState("");
  const eraseErrorId = React.useId();
  useEffect(() => {
    try { sessionStorage.removeItem("hrmeet-erasure-confirmed"); } catch {}
  }, []);
  const [account, identify] = useState(() => {
    if (online) return remote.account || "";
    const current = localStorage.getItem("current") || "";
    const key = current === "company:" + demo ? demo : current;
    if (!key || key === demo || readJSON(localStorage, "user" + key)?.profile)
      return current;
    localStorage.removeItem("current");
    return "";
  });
  const employer = account.startsWith("company:");
  const loginEmail = account.match(/^(?:company:)?email:(.+)$/)?.[1];
  const resumePhone = /^7\d{10}$/.test(account) ? "+" + account : "";
  const demoBusiness = !online && account === "company:" + demo;
  const storeKey = (k) => (k === "company:" + demo ? demo : k);
  const guest = !account;
  const guestStore = online ? "hrmeet-server-guest" : "hrmeet-visitor-v1";
  function load(key) {
    if (!key) {
      const visitor = readJSON(localStorage, guestStore, {});
      return {
        ...visitor,
        region: validRegion(visitor.region) ? visitor.region : undefined,
        profile: { name: "", contact: "" },
        cvs: [],
        apps: [],
        closed: [],
        saved: visitor.saved || [],
        hidden: visitor.hidden || [],
        read: true,
      };
    }
    if (online) {
      const d = remote.db;
      return {
        ...d,
        closed: [],
        apps: key.startsWith("company:")
          ? []
          : Object.values(remote.threads || {}).map((a) => ({
              ...a,
              folder: d.folders?.[a.thread],
            })),
      };
    }
    key = storeKey(key);
    const db =
      readJSON(localStorage, "user" + key, null) ||
      (key === demo && readJSON(localStorage, "smena1", null)) ||
      (key === demo
        ? initial
        : { profile: { name: "", contact: "" }, cvs: [], apps: [] });
    const cvs = db.cvs || seed(db.profile);
    return {
      ...db,
      saved: db.saved || [],
      hidden: db.hidden || [],
      closed: db.closed || [],
      region: validRegion(db.region) ? db.region : undefined,
      cvs,
      apps: (db.apps || []).map((a) => ({
        ...(key === demo
          ? { searchMode: db.profile.mode || "Активно ищу работу" }
          : {}),
        ...a,
        cv: a.cv || cvs[0] || db.profile,
      })),
    };
  }
  const [db, set] = useState(() => load(account));
  const { cvs } = db;
  const { say, confirmAction, feedback } = useFeedback();
  const dirty = React.useRef(false);
  const profileOrigin = React.useRef(null);
  const profileReplay = React.useRef(null);
  const previousFilters = React.useRef(null);
  const [applying, setApplying] = useState(false);
  const applyBusy = React.useRef(false);
  function closeDialog() {
    if (modal === "Отклик на вакансию" && applyBusy.current) return;
    if (modal === "Фильтры" && previousFilters.current) {
      filter(previousFilters.current.f);
      type(previousFilters.current.query);
    }
    if (dirty.current)
      return confirmAction(
        "Закрыть без сохранения?",
        "Введённые данные будут потеряны.",
        "Закрыть",
        () => {
          dirty.current = false;
          show("");
        },
      );
    dirty.current = false;
    show("");
  }
  const newPath = "#/resume/new";
  const [regionAnchor, anchorRegion] = useState(null);
  const jobPath = (i) => "#/vacancy/" + (1001 + i);
  const shareJob = id => new URL(online ? "/vacancy/" + (1001 + id) + "/" : jobPath(id), location.href).href;
  const jobIndex = () => jobs.findIndex((x) => x && jobPath(x.id) === location.hash);
  const newPosition = () =>
    /^#\/employer\/new(?:\/(coffee|sales|design))?$/.exec(location.hash);
  const employerEntry = () =>
    Boolean(newPosition()) ||
    ["#/login/employer", "#/register/employer", "#/employer"].includes(location.hash);
  const sections = {
    0: "#/vacancies",
    1: "#/applications",
    2: "#/favorites",
    3: "#/resumes",
    6: "",
    10: "#/help",
    11: "#/login",
    12: "#/companies",
    13: "#/privacy",
  };
  function route() {
    const hash = location.hash;
    if (Object.keys(documents).some(key => hash === "#/" + key)) return 13;
    if (hash === "#/login") return 11;
    if (employerEntry()) return employer ? 4 : 11;
    if (hash.startsWith("#/company/")) return 9;
    if (employer) {
      if (
        hash === newPath ||
        hash.startsWith("#/resume/edit/") ||
        jobIndex() >= 0
      )
        return 11;
      return 4;
    }
    if (hash.startsWith("#/vacancy/")) return 8;
    if (hash === newPath) return 7;
    if (hash.startsWith("#/resume/edit/")) {
      if (guest) return 11;
      return history.state?.owner === account &&
        cvs.some((c) => "edit-" + c.key === history.state?.draft)
        ? 7
        : 3;
    }
    return Number(Object.keys(sections).find((n) => sections[n] === hash) ?? 6);
  }
  const remember = () =>
    history.replaceState(
      {
        ...history.state,
        section: page,
        y: scrollY,
        focusLink: document.activeElement?.dataset.routeLink || "",
      },
      "",
    );
  const [shelf, setShelf] = useState({ choice: "Для вас", start: 0 });
  const draftKey = () =>
    guest
      ? "hrmeet-guest-cv"
      : "resume-draft:" + account + ":" + (history.state?.draft || "default");
  const [draft, setDraft] = useState(null);
  const [selected, selectCv] = useState(null);
  const cv = cvs.find((c) => c.key === selected?.key) || cvs[0];
  const pendingCv = React.useRef(null);
  const [continueJob, resumeJob] = useState(null);
  function clearWorkDrafts(chatScope = online ? remote.uid : account) {
    clearChatDrafts(chatScope);
    try {
      for (const key of Object.keys(sessionStorage)) {
        const draft = key.replace(/^hrmeet-recovery:\d+:/, "");
        if (
          draft.startsWith("resume-draft:" + account + ":") ||
          draft.startsWith(applyDraftPrefix(online ? remote.uid : account))
        )
          dropDraft(key);
      }
    } catch {}
  }
  function eraseCandidateAccount() {
    if (!online || guest || employer || erasing) return;
    confirmAction(
      "Удалить аккаунт соискателя?",
      "Действие необратимо. Профиль, резюме и данные в откликах этого аккаунта будут удалены из HRmeet. Для удаления нужно войти не более 15 минут назад. Файлы, которые кто-то сохранил вне платформы, это действие не удалит.",
      "Удалить аккаунт",
      async () => {
        setEraseError("");
        setErasing(true);
        try {
          const scope = remote.uid;
          const result = await send("privacy", { action: "erase-account", confirm: true }, { handled: true });
          if (result?.erased !== true) throw Error("Сервер не подтвердил удаление аккаунта.");
          clearWorkDrafts(scope);
          try { sessionStorage.setItem("hrmeet-erasure-confirmed", "1"); } catch {}
          history.replaceState(null, "", employer ? "/#/login/employer" : "/#/login");
          location.reload();
        } catch (error) {
          setErasing(false);
          setEraseError(writeError(error));
        }
      },
    );
  }
  function login(key, name, organization) {
    if (!online && !key) clearWorkDrafts();
    if (online && !key) {
      const scope = remote.uid;
      flush()
        .catch(() => {})
        .then(() => api("logout", {}))
        .then(() => {
          clearWorkDrafts(scope);
          history.replaceState(null, "", employer ? "/#/login/employer" : "/#/login");
          location.reload();
        })
        .catch(problem);
      return;
    }
    if (online) {
      lastSave.current = "";
      setThreads(readThreads());
      setCatalog(remote.catalog);
      hydrate(firms);
      syncPages(remote.catalog);
    }
    identify(key);
    setShelf({ choice: "Для вас", start: 0 });
    if (!online) localStorage.setItem("current", key);
    selectCv(null);
    if (!guest || page !== 0) reset();
    choose("Все компании");

    say("");
    const nextUser = name
      ? {
          ...initial,
          profile: {
            name,
            organization,
            contact: "",
            phone: "+" + key.replace("company:", ""),
          },
          read: true,
          cvs: [],
          apps: [],
        }
      : load(key);
    const candidate = key && !key.startsWith("company:");
    if (candidate && guest) {
      for (const field of ["saved", "viewed", "queries", "follows", "hidden", "blockedCompanies"]) {
        nextUser[field] = [
          ...new Set([...(db[field] || []), ...(nextUser[field] || [])]),
        ];
      }
      nextUser.viewed = nextUser.viewed.slice(0, 50);
      nextUser.viewTimes = {...nextUser.viewTimes,...db.viewTimes};
      nextUser.searches = [...(nextUser.searches||[]),...(db.searches||[]).filter(s=>!nextUser.searches?.some(v=>v.key===s.key))];
      nextUser.queries = nextUser.queries.slice(0, 4);
      if (db.region) nextUser.region = db.region;
      localStorage.removeItem(guestStore);
    }
    const savingGuestCv =
      candidate && guest && modal === "Сохранить резюме" && pendingCv.current;
    if (savingGuestCv && !online)
      nextUser.cvs = [pendingCv.current, ...nextUser.cvs];
    set(nextUser);
    if (candidate && guest) {
      if (modal === "Войдите для отклика") {
        resumeJob(id);
        return nav(8, id);
      }
      if (savingGuestCv && !online) {
        pendingCv.current = null;
        dropDraft(draftKey());
        setDraft(null);
        nav(3);
        say("Резюме сохранено");
        return;
      }
      if (page === 7) {
        const raw =
          readDraft(draftKey()) ||
          (savingGuestCv
            ? {
                ...pendingCv.current,
                saveKey: pendingCv.current.key,
                key: undefined,
                step: 6,
              }
            : null);
        pendingCv.current = null;
        if (raw) {
          const token = "guest-" + crypto.randomUUID();
          if (writeDraft("resume-draft:" + key + ":" + token, raw))
            dropDraft(draftKey());
          history.replaceState(
            { draft: token, owner: key, section: 7 },
            "",
            newPath,
          );
          setDraft(raw);
          show("");
          if (savingGuestCv)
            say("Вы вошли. Теперь сохраните резюме в профиль.");
          return;
        }
      }
      if (page === 1 || page === 3) return nav(page);
      if (modal === "Войти в HRmeet" && [0, 2, 9, 10, 12].includes(page)) {
        show("");
        return;
      }
    }
    if (candidate) {
      if (jobIndex() >= 0) return nav(8, jobIndex());
      if (location.hash === newPath) return nav(7);
    }
    if (key.startsWith("company:") && newPosition()) return nav(4, "new");
    nav(!key ? 11 : key.startsWith("company:") ? 4 : 6);
  }
  function editCv(c, job = null) {
    if (page === 7) {
      window.scrollTo(0, 0);
      return;
    }
    const draft = c.key
      ? "edit-" + c.key
      : job !== null
        ? "job" + job
        : c.key === null
          ? crypto.randomUUID()
          : "default";
    remember();
    history.pushState(
      { from: page, job, draft, owner: account },
      "",
      c.key ? "#/resume/edit/" + encodeURIComponent(c.key) : newPath,
    );
    const saved = readDraft(draftKey());
    if (!saved) writeDraft(draftKey(), c);
    setDraft(saved || c);
    show("");
    go(7);
    window.scrollTo(0, 0);
  }
  async function saveCv(c, expectedUpdated) {
    if (guest) {
      pendingCv.current = c;
      show("Сохранить резюме");
      return;
    }
    await persistPrivate(({ cvs }) => {
      const current = cvs.find((x) => x.key === c.key);
      if (expectedUpdated !== undefined && current?.updated !== expectedUpdated)
        throw Error(
          "Резюме изменилось в другой вкладке. Черновик остался в этой вкладке.",
        );
      return {
        cvs: current ? cvs.map((x) => (x.key === c.key ? c : x)) : [c, ...cvs],
      };
    });
    if (page === 7) {
      const pending =
        history.state?.owner === account ? history.state?.job : null;
      dropDraft(draftKey());
      setDraft(null);
      nav(
        pending != null
          ? history.state.from === 9
            ? 8
            : history.state.from
          : 3,
        pending,
      );
      if (pending != null) {
        selectCv(c);
        open("Отклик на вакансию", pending);
      }
    } else show("");
    say("Резюме сохранено");
  }
  function views(c, d = Infinity) {
    const history =
      !online && account === demo
        ? {
            design: [8, 15, 7, 12, 6, 11, 5, ...Array(23).fill(3)],
            ux: [4, 8, 3, 7, 2, 5, 3, ...Array(23).fill(2)],
          }[c.key] || []
        : [];
    const base = history.reduce(
      (s, n, i) => s + Math.round(n * Math.min(1, Math.max(0, d - i))),
      0,
    );
    return (
      base +
      apps.filter(
        (a) => a.cv?.key === c.key && a.seen && a.seen > Date.now() - day * d,
      ).length
    );
  }
  const { saved, profile } = db;
  const [mapMode,setMapMode]=useState(false);
  const [origin,setOrigin]=useState(null);
  useEffect(()=>{setOrigin(null);setMapMode(false)},[account]);
  const blockedCompanies=db.blockedCompanies||[];
  const blocked=name=>blockedCompanies.includes(name);
  function toggleCompany(name){
    update({blockedCompanies:toggle(blockedCompanies,name)});
    say(blocked(name)?"Вакансии компании снова видны":"Компания добавлена в чёрный список");
  }
  const blockLabel=name=>blocked(name)?"Убрать из чёрного списка":"В чёрный список";
  const hidden = db.hidden.filter((i) => jobs[i]);
  const [threads, setThreads] = useState(readThreads);
  const [review, reviewing] = useState(null);
  const [deciding, setDeciding] = useState(false);
  const [batch, setBatch] = useState([]);
  const owner = demoBusiness ? "demo" : db.officeId;
  const managed = employer
    ? jobs.filter((x) =>
        demoBusiness
          ? !x.owner || x.owner === "demo"
          : owner && x.owner === owner,
      )
    : [];
  const [examples] = useState(() => (online ? [] : demoPool(Date.now())));
  useEffect(() => {
    if (demoBusiness && !db.recruiterExamples)
      set((previous) => ({ ...previous, recruiterExamples: examples }));
  }, [demoBusiness, db.recruiterExamples, examples]);
  const apps = employer
    ? [
        ...(demoBusiness
          ? (db.recruiterExamples || examples).map((a) => {
              const sample = examples.find(
                (x) => a.sample && a.thread === x.thread,
              );
              return sample && !a.searchMode
                ? {
                    ...a,
                    searchMode: sample.searchMode,
                    cv: {
                      ...a.cv,
                      salary: sample.cv.salary,
                      skills: sample.cv.skills,
                    },
                  }
                : a;
            })
          : []),
        ...(demoBusiness ? db.apps.filter((a) => !a.thread) : []),
        ...Object.values(threads),
      ].filter((a) => managed.some((j) => j.id === a.id))
    : db.apps
        .filter((a) => jobs[a.id])
        .map((a) =>
          a.thread && threads[a.thread] ? { ...a, ...threads[a.thread] } : a,
        );
  const managedCompanies = [...new Set(managed.map((j) => j.company))];
  if (
    employer &&
    !demoBusiness &&
    owner &&
    firms[profile.organization]?.[0] === "local-" + owner &&
    !managedCompanies.includes(profile.organization)
  )
    managedCompanies.push(profile.organization);
  // Only the demo employer manages the sample catalogue. Never infer ownership from a typed company name.
  const [catalog, setCatalog] = useState(() =>
    online ? remote.catalog : readJSON(localStorage, "hrmeet-catalog", {}),
  );
  const closed = catalog.closed ?? db.closed;
  useEffect(() => {
    if (online)
      return subscribe((profileChanged) => {
        hydrate(firms);
        syncPages(remote.catalog);
        setCatalog(remote.catalog);
        setThreads(readThreads());
        if (account) {
          if (profileChanged) {
            lastSave.current = "";
            set(load(account));
          } else if (!employer)
            set((old) => ({
              ...old,
              apps: Object.values(readThreads()).map((a) => ({
                ...a,
                folder: old.apps.find((x) => x.thread === a.thread)?.folder,
              })),
            }));
        }
        window.dispatchEvent(new Event("hrviews"));
      });
    function sync(e) {
      if (e.key === "hrmeet-incoming") setThreads(readThreads());
      if (e.key === "hrmeet-listings") {
        hydrate(firms);
        tick((t) => t + 1);
      }
      if (e.key === "hrmeet-catalog") {
        const incoming = readJSON(localStorage, "hrmeet-catalog", {});
        syncPages(incoming);
        setCatalog(incoming);
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [account]);

  function writeCatalog(patch) {
    if (online) {
      if (patch.closed) {
        const job =
          patch.closed.find((i) => !closed.includes(i)) ??
          closed.find((i) => !patch.closed.includes(i));
        send("status", { job, closed: patch.closed.includes(job) });
      } else if (patch.pages || patch.featured) {
        const name =
          Object.keys(patch.pages || catalog.pages).find(
            (n) => (patch.pages || catalog.pages)[n].owner === owner,
          ) || firm;
        send("company", {
          name,
          page: patch.pages?.[name],
          featured: patch.featured?.[name],
        });
      } else if (patch.reports)
        send("report", { job: id, issue: patch.reports[id] });
      const next = { ...catalog, ...patch };
      syncPages(next);
      setCatalog(next);
      return;
    }
    const next = {
      ...readJSON(localStorage, "hrmeet-catalog", {}),
      ...patch,
    };
    localStorage.setItem("hrmeet-catalog", JSON.stringify(next));
    syncPages(next);
    setCatalog(next);
  }
  const lastSave = React.useRef("");
  const update = (obj) => set((old) => ({ ...old, ...obj }));
  function privateData({ apps, officeId, closed, ratings, ...data }) {
    if (!employer && apps)
      data.folders = Object.fromEntries(
        apps.filter((a) => a.folder).map((a) => [a.thread, a.folder]),
      );
    return data;
  }
  async function persistPrivate(derive) {
    if (!online) {
      const changes = derive(db);
      update(changes);
      return;
    }
    let changes;
    try {
      await send(
        "profile",
        (previous) => {
          changes = derive(previous);
          return { data: { ...privateData(previous), ...changes } };
        },
        { handled: true },
      );
    } catch (error) {
      if (!changes || !uncertainWrite(error)) throw error;
      const current = await api("state").catch(() => null);
      if (
        !current ||
        current.uid !== remote.uid ||
        !Object.entries(changes).every(
          ([key, value]) =>
            JSON.stringify(current.db[key]) === JSON.stringify(value),
        )
      )
        throw error;
      if (current.rev >= remote.rev) {
        remote.rev = current.rev;
        remote.db = current.db;
      }
    }
    const saved = load(account);
    lastSave.current = JSON.stringify(privateData(saved));
    set(saved);
  }
  useEffect(() => {
    if (online && account) {
      const data = privateData(db);
      if (JSON.stringify(data) !== lastSave.current) {
        lastSave.current = JSON.stringify(data);
        const { officeId: unused, ratings: ignore, ...prior } = remote.db;
        if (JSON.stringify(data) !== JSON.stringify(prior))
          send("profile", { data }).catch(() => {});
      }
      return;
    }
    if (account)
      localStorage.setItem("user" + storeKey(account), JSON.stringify(db));
    else {
      const { region, saved, viewed, viewTimes, searches, queries, follows, hidden, blockedCompanies, compact } = db;
      localStorage.setItem(
        guestStore,
        JSON.stringify({
          region,
          saved,
          viewed, viewTimes, searches,
          queries,
          follows,
          hidden,
          blockedCompanies,
          compact,
        }),
      );
    }
  }, [db, account]);
  const [page, go] = useState(route),
    [modal, setModal] = useState(""),
    [registering, setRegistering] = useState(false),
    [id, pick] = useState(0),
    [f, filter] = useState(blank),
    [query, type] = useState(""),
    [sort, order] = useState("По релевантности"),
    [fresh, only] = useState(true),
    [company, choose] = useState("Все компании");
  function show(next, origin) {
    if (next && !modal)
      dialogOpener.current = origin instanceof HTMLElement ? origin : document.activeElement;
    if (next === "Профиль" && modal !== "Профиль") {
      const entry = window.navigation?.currentEntry;
      profileOrigin.current = { href: location.href, state: history.state, key: entry?.key, index: entry?.index };
    } else if (next !== "Профиль") profileOrigin.current = null;
    if (next) anchorRegion(null);
    setRegistering(false);
    setModal(next);
  }
  const j = jobs[id],
    app = apps.find((a) =>
      employer ? (a.thread ?? a.id) === review : a.id === id,
    );
  const [submitted, setSubmitted] = useState([]);
  useEffect(() => setSubmitted([]), [page, account]);
  useEffect(() => {
    if (continueJob === null || guest) return;
    const target = continueJob;
    resumeJob(null);
    if (apps.some((a) => a.id === target)) return nav(1, target);
    if (!jobs[target] || closed.includes(target)) return say("Набор уже закрыт");
    if (jobs[target].funnel?.pause) return say("Приём откликов приостановлен");
    if (cvs.length) return open("Отклик на вакансию", target);
    const visitorCv = readDraft("hrmeet-guest-cv");
    editCv(
      {
        name: profile.name,
        contact: profile.contact,
        phone: resumePhone,
        title: jobs[target].title,
        ...visitorCv,
      },
      target,
    );
    if (visitorCv) dropDraft("hrmeet-guest-cv");
    say("Создайте резюме для отклика");
  }, [continueJob, account]);
  const change = (o) => filter({ ...f, ...o });
  function reset() {
    filter(blank);
    type("");
  }
  useEffect(() => {
    const back = () => {
      const here = window.navigation?.currentEntry;
      const restoring = profileReplay.current;
      if (restoring) {
        profileReplay.current = null;
        if (here?.key === restoring.key) {
          restoring.ask();
          return;
        }
      }
      const origin = profileOrigin.current;
      if (modal === "Профиль" && dirty.current && origin) {
        const ask = (distance) => confirmAction(
          "Закрыть без сохранения?",
          "Введённые данные будут потеряны.",
          "Вернуться назад",
          () => {
            dirty.current = false;
            show("");
            history.go(distance);
          },
        );
        // On current browsers restore the same history entry without creating
        // duplicates. Older browsers can restore the page with a push.
        if (here && origin.key && Number.isInteger(origin.index) &&
            origin.index >= 0 && here.index >= 0 && here.index !== origin.index) {
          const distance = here.index - origin.index;
          profileReplay.current = { key: origin.key, ask: () => ask(distance) };
          history.go(-distance);
        } else {
          history.pushState(origin.state, "", origin.href);
          ask(-1);
        }
        return;
      }
      returnFocus.current = { link: history.state?.focusLink, y: history.state?.y || 0 };
      setDraft(null);
      show("");
      anchorRegion(null);
      go(route());
      tick((t) => t + 1);
      pick(Math.max(0, jobIndex()));
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [account, cvs, modal]);
  useEffect(() => {
    if (modal !== "Профиль") return;
    const beforeUnload = (event) => {
      if (!dirty.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [modal]);
  const companyPath = (name) => "#/company/" + firms[name][0];
  const firm = Object.keys(firms).find((n) => companyPath(n) === location.hash);
  const canEditFirm = !!(
    employer &&
    owner &&
    managedCompanies.includes(firm) &&
    (!catalog.pages?.[firm]?.owner || catalog.pages[firm].owner === owner)
  );
  const follows = db.follows || [];
  const activeCount = apps.filter(
    (a) => !a.folder || a.folder === "Все",
  ).length;
  function companyLink(name, children) {
    if (employer) return <span>{children}</span>;
    return (
      <a
        className="companyLink"
        aria-label={"Компания " + name}
        key={name}
        href={companyPath(name)}
        data-route-link={companyPath(name)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          if (page === 9 && firm === name) {
            scrollTo(0, 0);
            return;
          }
          remember();
          history.pushState({ from: page }, "", companyPath(name));
          show("");
          go(9);
          tick((t) => t + 1);
          scrollTo(0, 0);
        }}
      >
        {children}
      </a>
    );
  }
  const vacancy = jobs[jobIndex()];
  useEffect(() => {
    document.title = page === 13 ? documents[location.hash.slice(2)] + " — HRmeet" :
      (guest && [1, 3, 4, 5].includes(page)) || page === 11
        ? employerEntry() ? "Кабинет работодателя — HRmeet" : "HRmeet — Вход и регистрация"
        : page === 4
          ? "HRmeet — Кабинет работодателя"
          : page === 8
            ? vacancy
              ? vacancy.title + " · " + vacancy.company + " — HRmeet"
              : "Вакансия не найдена — HRmeet"
            : page === 7
              ? (history.state?.draft?.startsWith("edit-")
                  ? "Редактирование"
                  : "Создание") + " резюме — HRmeet"
              : "HRmeet — " + (firm || pages[page]);
  }, [page, vacancy, firm, account, location.hash]);
  const [inboxVisit, refreshInbox] = useState(0);
  function nav(n, job = null) {
    if (n === 1 && page === 1) refreshInbox((v) => v + 1);
    const push =
      n !== page &&
      ![4, 7, 11].includes(page) &&
      ![4, 7, 11].includes(n) &&
      (online
        ? remote.account || ""
        : localStorage.getItem("current") || "") === account;
    if (push) remember();
    history[push ? "pushState" : "replaceState"](
      {
        section: n,
        application: n === 1 ? job : null,
        inboxTab: n === 1 && job === "Приглашения" ? job : null,
      },
      "",
      n === 4
        ? job === "new"
          ? location.hash
          : "#/employer"
        : n === 7
          ? newPath
          : n === 8
            ? jobPath(job)
            : sections[n] || location.pathname + location.search,
    );
    anchorRegion(null);
    go(n);
    show("");
    window.scrollTo(0, 0);
  }
  function rememberQuery(q) {
    const value = q.trim();
    if (value)
      update({
        queries: [
          value,
          ...(db.queries || []).filter(
            (t) => normalize(t) !== normalize(value),
          ),
        ].slice(0, 4),
      });
  }
  const lastOpening = React.useRef(null);
  useEffect(() => {
    const opened =
      page === 8 && !employer && vacancy && !closed.includes(vacancy.id)
        ? vacancy.id
        : null;
    if (opened !== null && lastOpening.current !== opened) recordView(opened);
    lastOpening.current = opened;
  }, [page, employer, vacancy?.id, closed]);
  useEffect(() => {
    if (page !== 8) return;
    const i = jobIndex();
    if (i >= 0 && !employer && !closed.includes(i))
      set(old=>{
        const viewed=[i,...(old.viewed||[]).filter(v=>v!==i)].slice(0,50);
        const times={...old.viewTimes,[i]:Date.now()};
        return {...old,viewed,viewTimes:Object.fromEntries(viewed.filter(v=>times[v]).map(v=>[v,times[v]]))};
      });
  }, [page, account, location.hash]);
  function showJob(i) {
    remember();
    history.pushState({ from: page }, "", jobPath(i));
    pick(i);
    go(8);
    tick((t) => t + 1);
    show("");
    window.scrollTo(0, 0);
  }
  function titleLink(x) {
    if (employer) return x.title;
    return (
      <a
        href={jobPath(x.id)}
        data-route-link={jobPath(x.id)}
        onClick={(e) => {
          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            showJob(x.id);
          }
        }}
      >
        {x.title}
      </a>
    );
  }
  const availableBatch = batch
    .map((key) =>
      apps.find((a) => (a.thread ?? a.id) === key && a.status !== "Отозван"),
    )
    .filter(Boolean);
  const cursor = availableBatch.indexOf(app);
  function inspect(a) {
    const key = a.thread ?? a.id;
    reviewing(key);
    if (!a.seen) edit(key, { seen: Date.now() });
    open("Резюме кандидата", a.id);
  }
  const staffKey = app ? review + "-" + app.sent : "";
  const messenger = React.useRef(null);
  function open(m, i) {
    if (m === "Отозвать отклик?")
      return confirmAction(
        m,
        "Переписка сохранится, но отправлять сообщения и повторно откликнуться на эту вакансию будет нельзя.",
        "Отозвать",
        async () => {
          if ((await edit(i, { status: "Отозван", accepted: null })) === false)
            return;
          say("Отклик отозван");
        },
      );
    if (m === "Чат" || m === "Чат работодателя")
      return messenger.current.open(i);
    pick(i);
    show(m);
  }
  useEffect(() => {
    dirty.current = false;
    document.body.style.overflow = modal ? "hidden" : "";
    const esc = (e) => {
      if (modal && !e.defaultPrevented && e.key === "Escape") {
        e.preventDefault();
        closeDialog();
      }
    };
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [modal]);
  function save(x) {
    update({ saved: toggle(saved, x) });
    say(
      saved.includes(x) ? "Удалено из избранного" : "Добавлено в избранное",
      () => set((old) => ({ ...old, saved: toggle(old.saved, x) })),
    );
  }
  function edit(i, o, { operationId, inlineError = false } = {}) {
    const target = apps.find((a) =>
      employer ? (a.thread ?? a.id) === i : a.id === i,
    );
    if (inlineError && !target) return false;
    if (target?.sample) {
      update({
        recruiterExamples: (db.recruiterExamples || examples).map((a) =>
          a.thread === i
            ? { ...a, ...o, ...(o.status ? { decided: Date.now() } : {}) }
            : a,
        ),
      });
      return;
    }
    if (target?.thread) {
      if (online) {
        const action = o.messages
          ? "message"
          : o.feedback
            ? "feedback"
            : o.seen
              ? "seen"
              : o.accepted
                ? "accept"
                : o.clarify
                  ? "clarify"
                  : o.status === "Отказ"
                    ? "reject"
                    : o.status === "Приглашение"
                      ? "invite"
                      : "withdraw";
        const { messages, feedback, ...fields } = o;
        return send(
          "application",
          {
            thread: target.thread,
            action,
            ...fields,
            text: (messages || feedback)?.at(-1)?.text,
            ...(action === "message" && operationId ? { operationId } : {}),
          },
          { handled: true },
        ).then(
          (saved) => {
            remote.threads = { ...remote.threads, [saved.thread]: saved };
            setThreads(remote.threads);
            return true;
          },
          (e) => {
            if (!inlineError) say(writeError(e), null, "error");
            return false;
          },
        );
      }
      const { folder, ...shared } = target;
      setThreads(
        saveThread({
          ...shared,
          ...o,
          ...(o.status ? { decided: Date.now() } : {}),
        }),
      );
      return;
    }
    update({
      apps: db.apps.map((a) =>
        a.id === i
          ? { ...a, ...o, ...(o.status ? { decided: Date.now() } : {}) }
          : a,
      ),
      read: false,
    });
  }
  const has = (arr, v) => !arr.length || arr.includes(v);

  const term = normalize(f.q);
  const unique = new Map();
  function vacancyKey(x) {
    return [
      x.title,
      x.owner || x.company,
      x.city,
      x.format,
      x.exp,
      x.min,
      x.max,
      x.part,
      x.task,
      x.contract,
      normalizedSchedule(x),
    ]
      .join("|")
      .normalize("NFKC")
      .toLowerCase()
      .replaceAll("ё", "е")
      .replace(/\s+/g, " ");
  }
  for (const x of jobs) {
    if (!x || closed.includes(x.id)) continue;
    const key = vacancyKey(x);
    const previous = unique.get(key);
    const publicationOrder =
      (x.published ?? 0) - (previous?.published ?? 0) ||
      (previous?.age ?? Infinity) - x.age ||
      x.id - (previous?.id ?? -1);
    if (!previous || publicationOrder > 0) unique.set(key, x);
  }
  const guess = useEstimate(
    account || "visitor",
    !employer && !db.region && (page === 6 || page === 0),
  );
  const region = db.region || guess.name;
  const pickRegion = (e) => {
    const button = e.currentTarget;
    anchorRegion((old) => (old === button ? null : button));
  };
  const chooseRegion = (r) => {
    anchorRegion(null);
    setShelf({ choice: "Для вас", start: 0 });
    update({ region: r });
    show("");
  };
  const hint = !db.region && (
    <LocationHint guess={guess} choose={chooseRegion} pick={pickRegion} />
  );
  function predicate(f,region){
    const matchesQuery=jobMatcher(f.q);
    return (x) =>
            !blocked(x.company) && !hidden.includes(x.id) &&
            (!online || !!x.passport?.reserve === f.pool) &&
            matchesQuery(x) &&
            inRegion(x.city, region) &&
            x.min * 1000 >= Number(f.salary) &&
            has(f.format, x.format) &&
            has(f.contract, x.contract) &&
            has(f.test, x.test) &&
            has(f.exp, x.exp) &&
            has(f.type, x.part ? "Частичная" : "Полная") &&
            (!f.fast || isFast(x)) &&
            matchesReputation(x.company, db.ratings?.[x.company], f.minRating, f.minCourtesy);
  }
  const available=[...unique.values()];
  const results=page===2?jobs.filter(x=>saved.includes(x.id)):available.filter(predicate(f,region));

  function distanceTo(x){
    const point=coordinates(x.point);
    return point&&origin?km(origin,point):Infinity;
  }
  results.sort(
    (a, b) =>
      Number(!!a.funnel?.pause) - Number(!!b.funnel?.pause) ||
      Number(!!a.passport?.reserve) - Number(!!b.passport?.reserve) ||
      (sort === "Ближе ко мне" && origin ? (distanceTo(a)-distanceTo(b)||a.age-b.age) : sort === "Сначала новые"
        ? a.age - b.age
        : sort === "По зарплате"
          ? b.min - a.min
          : sort === "По скорости ответа"
            ? bySpeed(a, b)
            : Number(normalize(b.title).includes(term)) -
                Number(normalize(a.title).includes(term)) ||
              (a.funnel?.penalty || 0) - (b.funnel?.penalty || 0) ||
              relevance(b) - relevance(a) ||
              a.age - b.age),
  );
  function relevance(x) {
    const words = x.title.toLowerCase().split(/[\s/-]+/);
    return Math.max(
      0,
      ...cvs.map((c) => {
        const title = c.title.toLowerCase();
        const common = words.some((w) => w.length > 3 && title.includes(w));
        const skills = c.skills
          ?.toLowerCase()
          .split(",")
          .some((w) => w.trim() && x.skills.toLowerCase().includes(w.trim()));
        return (
          (x.title.toLowerCase() === title ? 10 : common ? 4 : 0) +
          (skills ? 2 : 0) +
          (x.exp === c.exp ? 1 : 0)
        );
      }),
    );
  }
  const recommended = [...unique.values()]
    .filter(
      (x) =>
        inRegion(x.city, region) &&
        !blocked(x.company) && !hidden.includes(x.id) &&
        !closed.includes(x.id) &&
        !x.funnel?.pause &&
        !x.passport?.reserve &&
        (submitted.includes(x.id) || !apps.some((a) => a.id === x.id)),
    )
    .sort(
      (a, b) =>
        (a.funnel?.penalty || 0) - (b.funnel?.penalty || 0) ||
        relevance(b) - relevance(a) ||
        a.age - b.age,
    );
  const recentlyViewed = (db.viewed || [])
    .map((i) => jobs[i])
    .filter(
      (x) =>
        x &&
        !closed.includes(x.id) &&
        !blocked(x.company) && !hidden.includes(x.id) &&
        (guest || inRegion(x.city, region)),
    );
  const selectedFilters = [
    ...(f.salary
      ? [["salary", "От " + Number(f.salary).toLocaleString("ru-RU") + " ₽"]]
      : []),
    ...["format", "exp", "type", "contract", "test"].flatMap((k) =>
      f[k].map((v) => [k, v]),
    ),
    ...(f.minRating ? [["minRating", "Рейтинг от " + formatRating(f.minRating)]] : []),
    ...(f.minCourtesy ? [["minCourtesy", "Вежливость от " + f.minCourtesy + "%"]] : []),
    ...(f.pool ? [["pool", "Кадровый резерв"]] : []),
    ...(f.fast ? [["fast", "Первый ответ за 24 ч"]] : []),
  ];
  const allViewed=(db.viewed||[]).map(id=>jobs[id]).filter(x=>x&&!closed.includes(x.id)&&!blocked(x.company)&&!hidden.includes(x.id));
  const snapshot={...f,q:query.trim()};
  const searchKey=JSON.stringify([snapshot,region]);
  const savedSearches=db.searches||[];
  const cursorNow={cursor:jobs.reduce((max,j)=>Math.max(max,j?.id??-1),-1)};
  const subscriptions=savedSearches.map(item=>{
    const test=predicate(item.filters,item.region);
    const news=item.subscribed?available.filter(j=>j.id>item.cursor&&!item.readIds?.includes(j.id)&&!j.funnel?.pause&&test(j)).reverse():[];
    return {item,news};
  });
  const searchNews=[...new Map(subscriptions.flatMap(s=>s.news.map(j=>[j.id,j]))).values()];
  function saveSearch(){
    if(savedSearches.length>=30)return say("Можно сохранить до 30 поисков");
    change({q:snapshot.q});
    update({searches:[{id:crypto.randomUUID(),key:searchKey,filters:snapshot,labels:selectedFilters.map(([k,v])=>k==="type"?v+" занятость":v),region,subscribed:false,...cursorNow},...savedSearches]});
    say("Поиск сохранён");
  }
  function restoreSearch(s){
    update({region:s.region});
    filter(s.filters);type(s.filters.q);nav(0);
  }
  function readSearchNews(id){
    return savedSearches.map(s=>{
      if(!s.subscribed)return s;
      if(id==null)return {...s,...cursorNow,readIds:[]};
      if(!subscriptions.some(group=>group.item===s&&group.news.some(j=>j.id===id)))return s;
      return {...s,readIds:[...new Set([...(s.readIds||[]),id])]};
    });
  }
  const clearFilters = () => filter({ ...blank, q: f.q });
  const filters = (compact = false) => (
    <React.Fragment key={compact ? "filter-dialog" : "filter-aside"}>
      <div className="row">
        <h2 className="facetTitle">Фильтры</h2>
        <button
          className="muted"
          disabled={!selectedFilters.length}
          onClick={clearFilters}
        >
          Сбросить
        </button>
      </div>
      {online && (
        <label className="check">
          <input
            type="checkbox"
            checked={f.pool}
            onChange={() => change({ pool: !f.pool })}
          />
          Кадровый резерв
        </label>
      )}
      <Group title="Зарплата в месяц">
        <label className="salaryInput">
          от
          <input
            aria-label="Минимальная зарплата"
            placeholder="Например, 80 000"
            inputMode="numeric"
            value={f.salary ? Number(f.salary).toLocaleString("ru-RU") : ""}
            onChange={(e) =>
              change({ salary: e.target.value.replace(/\D/g, "").slice(0, 7) })
            }
          />
          ₽
        </label>
        <small>На руки, после вычета налогов</small>
      </Group>
      <Group title="Оценки работодателя">
        <div className="reputationFilters">
          <label>
            Рейтинг работодателя
            <select value={f.minRating} onChange={e => change({ minRating: Number(e.target.value) })}>
              <option value={0}>Любой</option>
              {[2, 2.5, 3, 3.5, 4, 4.5, 4.8, 5].map(value => (
                <option key={value} value={value}>От {formatRating(value)} из 5</option>
              ))}
            </select>
          </label>
          <label>
            Индекс вежливости
            <select value={f.minCourtesy} onChange={e => change({ minCourtesy: Number(e.target.value) })}>
              <option value={0}>Любой</option>
              {[20, 40, 50, 60, 70, 80, 90, 100].map(value => (
                <option key={value} value={value}>От {value}%</option>
              ))}
            </select>
          </label>
          {online && <small>Учитываем оценки от пяти разных кандидатов.</small>}
        </div>
      </Group>
      {[
        ["Формат работы", "format", formats],
        ["Опыт работы", "exp", experiences],
        ["Оформление", "contract", contracts],
        ["Формат отбора", "test", tests],
        ["Занятость", "type", ["Полная", "Частичная"]],
      ].map(([name, key, items]) => (
        <Group title={name} key={key} initial={!compact || key === "format"}>
          {items.map((v) => (
            <label className="check" key={v}>
              <input
                type="checkbox"
                checked={f[key].includes(v)}
                onChange={() => change({ [key]: toggle(f[key], v) })}
              />
              {v}
            </label>
          ))}
        </Group>
      ))}
      <label className="check">
        <input
          type="checkbox"
          checked={f.fast}
          onChange={() => change({ fast: !f.fast })}
        />
        Первый ответ за 24 часа
      </label>
      {online && (
        <small className="speedRule">
          За 30 дней компания дала первый ответ за сутки минимум на 80% откликов
          по вакансии. Учитываем от пяти откликов старше суток.
        </small>
      )}
      {!!hidden.length && (
        <button className="soft" onClick={() => update({ hidden: [] })}>
          Вернуть скрытые ({hidden.length})
        </button>
      )}
    </React.Fragment>
  );
  function action(x) {
    if (x.applyTo && !closed.includes(x.id)) {
      const mail = x.applyTo.startsWith("mailto:");
      return <a className="lime directApply" href={x.applyTo}
        target={mail ? undefined : "_blank"} rel="noopener noreferrer"
        onClick={e => e.stopPropagation()}>
        {mail ? "Написать на почту" : "На сайт работодателя ↗"}
      </a>;
    }
    const applied = apps.find((a) => a.id === x.id);
    return (
      <button
        disabled={!applied && (closed.includes(x.id) || !!x.funnel?.pause)}
        className={applied ? "soft submitted" : "lime"}
        title={applied ? "Открыть отклик" : undefined}
        onClick={() =>
          guest
            ? open("Войдите для отклика", x.id)
            : applied
              ? nav(1, x.id)
              : cvs.length
                ? open("Отклик на вакансию", x.id)
                : editCv(
                    {
                      title: x.title,
                      name: profile.name,
                      contact: profile.contact,
                      phone: resumePhone,
                    },
                    x.id,
                  )
        }
      >
        {applied ? (
          <>
            {applied.status || closed.includes(x.id) ? (
              <ArrowRight size={16} />
            ) : (
              <Check size={17} />
            )}
            {!applied.status && !applied.seen && !closed.includes(x.id)
              ? "Отправлен"
              : applied.seen && !applied.status && !closed.includes(x.id)
                ? "Просмотрен"
                : status(applied)}
          </>
        ) : closed.includes(x.id) ? (
          "Набор закрыт"
        ) : x.funnel?.pause ? (
          "Приём на паузе"
        ) : x.passport?.reserve ? (
          "В резерв"
        ) : (
          "Откликнуться"
        )}
      </button>
    );
  }
  function head(x, withRating = true, Heading = "h3") {
    return (
      <div className="head">
        {companyLink(x.company, <Logo company={x.company} />)}
        <div>
          <Heading>{titleLink(x)}</Heading>
          <div className="company">
            {companyLink(x.company, x.company)}
            {(!x.owner || x.verified) && (
              <BadgeCheck
                size={18}
                fill="#3983fc"
                color="white"
                aria-label="Проверенная компания"
              />
            )}
            {withRating && reputation(x)}
          </div>
        </div>
      </div>
    );
  }
  function info(x) {
    return (
      <>
        <div className="pay">
          {money(x.min)} – {money(x.max)} ₽ <span>на руки</span>
        </div>
        <div className="tags">
          <span>
            <MapPin />
            {x.city}
          </span>
          <span>
            <Monitor />
            {x.format}
          </span>
          <span>
            <BriefcaseBusiness />
            {x.exp}
          </span>
          <span>{x.part ? "Частичная занятость" : "Полная занятость"}</span>
        </div>
        <div className="jobConditions">
          {x.contract} · {taskTerms(x)}
        </div>
      </>
    );
  }
  function reputation(x, full = false) {
    return (
      <Reputation
        company={x.company}
        vote={db.ratings?.[x.company]}
        full={full}
        open={() => open(reputationTitle, x.id)}
      />
    );
  }
  function discoveryCard(x) {
    return (
      <article
        className="discoveryCard"
        key={x.id}
        onClick={(e) => {
          if (!employer && !e.target.closest("button,a")) showJob(x.id);
        }}
      >
        <div className="discoveryBrand">
          <Logo company={x.company} />
          {companyLink(x.company, x.company)}
          {!x.owner && <BadgeCheck size={16} fill="#3983fc" color="white" />}
          {reputation(x)}
          {!employer && (
            <div>
              <button
                aria-label={
                  saved.includes(x.id) ? "Убрать из избранного" : "В избранное"
                }
                aria-pressed={saved.includes(x.id)}
                onClick={() => save(x.id)}
              >
                <Heart
                  size={20}
                  fill={saved.includes(x.id) ? "#ff5466" : "none"}
                />
              </button>
            </div>
          )}
        </div>
        <h3>{titleLink(x)}</h3>
        <div className="discoveryPay">
          {money(x.min)} – {money(x.max)} ₽ <small>на руки</small>
        </div>
        <p>
          {x.city} · {x.format} · {x.exp}
          <br />
          {x.contract} · {taskTerms(x)}
        </p>
        {!employer && (
          <div className="discoveryFoot">
            <ReplyBadge job={x} open={open} />
            {action(x)}
          </div>
        )}
      </article>
    );
  }
  function card(x) {
    return (
      <article
        key={x.id}
        onClick={(e) => {
          if (!e.target.closest("button,a")) showJob(x.id);
        }}
      >
        <div className="row top">
          {page === 6 ? (
            <div className="repBrand">
              {companyLink(
                x.company,
                <div className="shelfCompany">
                  <Logo company={x.company} />
                  <div>
                    <div className="verifiedName">
                      {" "}
                      {x.company}
                      {(!x.owner || x.verified) && (
                        <BadgeCheck
                          size={18}
                          fill="#3983fc"
                          color="white"
                          aria-label="Проверенная компания"
                        />
                      )}
                    </div>
                    <small>
                      {age(x.age + Math.floor((Date.now() - now) / 60000))}
                    </small>
                  </div>
                </div>,
              )}
              {reputation(x)}
            </div>
          ) : (
            head(x)
          )}
          <div className="tools">
            <button
              aria-label={
                saved.includes(x.id) ? "Убрать из избранного" : "В избранное"
              }
              aria-pressed={saved.includes(x.id)}
              onClick={() => save(x.id)}
            >
              <Heart
                fill={saved.includes(x.id) ? "#ff5466" : "none"}
                color={saved.includes(x.id) ? "#ff5466" : undefined}
              />
            </button>
            <ActionMenu icon={<Ellipsis />}>
              {companyLink(
                x.company,
                <>
                  <Building2 size={18} />
                  Страница компании
                </>,
              )}
              <button
                onClick={() => {
                  filter({ ...blank, q: x.company });
                  type(x.company);
                  nav(0);
                }}
              >
                <BriefcaseBusiness size={18} />
                Вакансии компании
              </button>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      shareJob(x.id),
                    );
                    say("Ссылка скопирована");
                  } catch {
                    open("Ссылка на вакансию", x.id);
                  }
                }}
              >
                <Link2 size={18} />
                Скопировать ссылку
              </button>
              <button
                onClick={() => {
                  update({ hidden: toggle(hidden, x.id) });
                  say(
                    hidden.includes(x.id)
                      ? "Вакансия возвращена"
                      : "Вакансия скрыта из поиска",
                    () =>
                      set((old) => ({
                        ...old,
                        hidden: toggle(old.hidden, x.id),
                      })),
                  );
                }}
              >
                <EyeOff size={18} />
                {hidden.includes(x.id) ? "Вернуть в поиск" : "Скрыть из поиска"}
              </button>
              <button onClick={()=>toggleCompany(x.company)}><EyeOff size={18}/>{blockLabel(x.company)}</button>
            </ActionMenu>
          </div>
        </div>
        {x.passport?.reserve && (
          <small>Кадровый резерв · найма сейчас нет</small>
        )}
        {page === 6 && <h3>{titleLink(x)}</h3>}
        {info(x)}
        {!employer&&page!==6&&<Fit job={x} cvs={cvs}/>}
        <Commute job={x} origin={origin}/>
        {page === 6 && <p className="jobBrief">{x.task}</p>}
        <div className="row bottom">
          <div className="stats">
            <ReplyBadge job={x} open={open} />
            {page !== 6 && (
              <>
                <span>·</span>
                <time className="publishedAge">
                  {age(x.age + Math.floor((Date.now() - now) / 60000))}
                </time>
              </>
            )}
          </div>
          {action(x)}
        </div>
      </article>
    );
  }
  function resume(p) {
    return (
      <>
        <h3>{p.name}</h3>
        <p>{[p.title, p.exp].filter(Boolean).join(" · ")}</p>
        <p>{p.skills}</p>
        <p>{p.contact}</p>
        <small>
          {p.active ? "В поиске" : "Поиск приостановлен"} · Обновлено{" "}
          {date(p.updated)}
        </small>
      </>
    );
  }
  function status(a) {
    return (
      (a.accepted ? "Собеседование" : a.status) ||
      (closed.includes(a.id)
        ? "Набор закрыт"
        : a.seen
          ? "Резюме просмотрено"
          : "Отправлен")
    );
  }
  const paused = profile.mode === "Не ищу работу";
  const people = [
    ...(paused ? [] : cvs),
    {
      ...initial.profile,
      name: "Мария Волкова",
      title: "UX/UI-дизайнер",
      updated: now - 3 * day,
      contact: "maria@example.com",
    },
    {
      ...initial.profile,
      name: "Иван Соколов",
      title: "Frontend-разработчик",
      skills: "TypeScript, React",
      updated: now - 45 * day,
      contact: "ivan@example.com",
    },
  ];
  function createCv() {
    editCv({
      name: profile.name,
      contact: profile.contact,
      phone: resumePhone,
      active: false,
    });
  }
  const routeKey = page + ":" + location.hash + ":" + (guest ? "guest" : employer ? "employer" : "candidate");
  useLayerFocus(modal, routeKey, dialogOpener);
  usePageFocus(routeKey, modal, returnFocus);
  const library = (
    <Library
      apps={apps}
      paused={paused}
      cvs={cvs}
      view={(c) => {
        selectCv(c);
        show("Резюме");
      }}
      edit={editCv}
      create={createCv}
      views={views}
      say={say}
    />
  );

  if (page === 13)
    return <PrivacyPage doc={location.hash.slice(2)} account={account} sandbox={!!remote.sandbox} />;

  if ((guest && ![0, 2, 6, 7, 8, 9, 10, 12].includes(page)) || page === 11)
    return (
      <main className={employerEntry() ? "loginPage employerAccess" : "loginPage"} id="content" tabIndex={-1}>
        <div
          className="dialog"
          key={modal}
          onInput={(e) => {
            if (modal === "Профиль") dirty.current = true;
          }}
        >
          <div className="authBrand">
            <a href="/" aria-label="На главную HRmeet">
              <BrandLogo />
            </a>
          </div>
          <h1 className="loginHeading">{employerEntry() ? "Кабинет работодателя" : registering ? "Регистрация" : "Вход в HRmeet"}</h1>
          {retired && !account && <p className="privacyNote" role="status">Аккаунт удалён. Вы вышли из HRmeet.</p>}
          {newPosition() && (
            <p className="entryHint">
              {templates[newPosition()[1]] ? "Откроем шаблон «" + templates[newPosition()[1]].title + "»" : "Дальше откроется редактор вакансии"}
            </p>
          )}
          {jobIndex() >= 0 && (
            <p className="entryHint">
              {jobs[jobIndex()].title} · {jobs[jobIndex()].company}
            </p>
          )}
          {location.hash === newPath && (
            <p className="entryHint">
              Войдите как соискатель, чтобы создать резюме
            </p>
          )}
          <Auth key={location.hash} login={login} employer={employerEntry()}
            employerOnly={employerEntry()}
            initialRegister={location.hash === "#/register/employer" || !!newPosition()}
            onModeChange={setRegistering} />
          <footer className="publicLink">
            {employerEntry() ? <a href="/#/login">Войти как соискатель</a> : <>
              <a href="/rabota/">Работа в России</a>
              <a href="/#/login/employer">Вход для работодателей</a>
            </>}
          </footer>
          {account && (
            <button
              className="authReturn"
              onClick={() => nav(employer ? 4 : 6)}
            >
              Вернуться в кабинет
            </button>
          )}
        </div>
      </main>
    );
  return (
    <>
      <Connection modal={!!modal} />
      {!modal && (
        <a
          className="skipMain"
          href="#content"
          onClick={(e) => {
            e.preventDefault();
            const content = document.getElementById("content");
            content?.focus({ preventScroll: true });
            content?.scrollIntoView({ block: "start" });
          }}
        >
          К содержанию
        </a>
      )}
      <header ref={headerRef} inert={modal ? true : undefined}
        aria-hidden={modal ? true : undefined}>
        <div className={"wrap bar" + (guest ? " guestBar" : "")}>
          {employer ? (
            <>
              <button
                className="brand"
                title="HRmeet"
                aria-label="Кабинет работодателя"
                onClick={() => nav(4)}
              >
                <img
                  className="hrMark"
                  width="44"
                  height="44"
                  src="/hr-icon.svg"
                  alt="HRmeet"
                />
              </button>
              <div className="officeActions">
                <button className="officeSettings" aria-label="Настройки" title="Настройки" onClick={() => show("Настройки")}>
                  <GearIcon size={22} />
                </button>
                <button
                  className="soft"
                  onClick={() => show("Вход и регистрация")}
                >
                  Сменить роль
                </button>
                <button onClick={() => login("")}>Выйти</button>
              </div>
            </>
          ) : (
            <>
              <button
                className="brand"
                title="HRmeet"
                aria-label="Главная"
                onClick={() => nav(6)}
              >
                <img
                  className="hrMark"
                  width="44"
                  height="44"
                  src="/hr-icon.svg"
                  alt="HRmeet"
                />
              </button>
              {guest ? (
                <GuestNav page={page} nav={nav} create={createCv} />
              ) : (
                <nav aria-label="Основная навигация">
                  {[6, 0, 1].map((i) => (
                    <button
                      key={i}
                      aria-current={page === i ? "page" : undefined}
                      className={
                        (i === 6 ? "onlyMobile " : "") +
                        (page === i ? "active" : "")
                      }
                      onClick={() => nav(i)}
                    >
                      <span className="navIcon">
                        {i === 6 ? (
                          <House />
                        ) : i === 0 ? (
                          <BriefcaseBusiness />
                        ) : (
                          <Send />
                        )}
                      </span>
                      {pages[i]}
                      {i === 1 && activeCount > 0 && (
                        <b
                          title={String(activeCount)}
                          aria-label={String(activeCount)}
                        >
                          {activeCount > 99 ? "99+" : activeCount}
                        </b>
                      )}
                    </button>
                  ))}
                  <button
                    className={"helpNav " + (page === 10 ? "active" : "")}
                    onClick={() => nav(10)}
                  >
                    Помощь
                  </button>
                  <button
                    className={"mobileCreate mobileResumes" + (page === 3 ? " active" : "")}
                    aria-current={page === 3 ? "page" : undefined}
                    onClick={() => nav(3)}
                    aria-label="Мои резюме"
                  >
                    <span className="navIcon">
                      <FileText />
                    </span>
                    Резюме
                  </button>
                </nav>
              )}
              <button
                className="location"
                aria-expanded={!!regionAnchor?.matches(".location")}
                onClick={pickRegion}
                title={region}
                aria-label={"Регион поиска, " + region}
              >
                <MapPin size={18} />
                <span>
                  {region
                    .replace(/^Республика /, "")
                    .replace(" область", " обл.")
                    .replace(" автономный округ", " АО")}
                </span>
                <ChevronDown size={15} />
              </button>
              {guest ? (
                <GuestActions nav={nav} login={() => show("Войти в HRmeet")} />
              ) : (
                <Menus
                  Logo={Logo}
                  viewCv={(c, origin) => {
                    selectCv(c);
                    show("Резюме", origin);
                  }}
                  create={createCv}
                  db={{ ...db, apps }} searchNews={searchNews} readSearchNews={readSearchNews} openJob={showJob}
                  account={account}
                  nav={nav}
                  show={show}
                  update={update}
                  status={status}
                  logout={() => login("")}
                />
              )}
            </>
          )}
        </div>
      </header>
      {regionAnchor && (
        <RegionMenu
          anchor={regionAnchor}
          fallback={() => document.querySelector(".location:not([hidden])") || document.getElementById("content")}
          close={anchorRegion}
          value={region}
          choose={chooseRegion}
        />
      )}
      <main
        className="wrap"
        id="content"
        tabIndex={-1}
        inert={modal ? true : undefined}
        aria-hidden={modal ? true : undefined}
      >
        {page === 7 && (
          <CreatePage
            guest={guest}
            demoMode={!online || remote.sandbox}
            confirmAction={confirmAction}
            say={say}
            paused={paused}
            key={draftKey()}
            original={cvs.find((c) => "edit-" + c.key === history.state?.draft)}
            storageKey={draftKey()}
            initial={
              draft || {
                name: profile.name,
                contact: profile.contact,
                phone: resumePhone,
                active: false,
              }
            }
            save={saveCv}
            back={() =>
              history.state?.from != null ? history.back() : nav(guest ? 6 : 3)
            }
          />
        )}
        {page === 12 && (
          <Directory
            items={jobs.filter((x) => !blocked(x.company) && !closed.includes(x.id))}
            link={companyLink}
            Logo={Logo}
          />
        )}
        {page === 2 && guest && (
          <p className="guestNote">
            Избранное хранится в этом браузере. После входа оно появится в
            профиле соискателя.
          </p>
        )}
        {page === 6 && (
          <Dashboard
            region={region}
            pickRegion={pickRegion}
            regionOpen={!!regionAnchor?.matches(".homeRegion")}
            advanced={(q) => {
              previousFilters.current = { f, query };
              type(q);
              filter({ ...blank, q });
              show("Фильтры");
            }}
            recent={db.queries || []}
            forget={() => update({ queries: [] })}
            opportunities={[...unique.values()].filter(
              (x) =>
                !blocked(x.company) && !hidden.includes(x.id) &&
                !closed.includes(x.id) &&
                inRegion(x.city, region),
            )}
            search={(q) => {
              rememberQuery(q);
              type(q);
              filter({ ...blank, q });
              nav(0);
            }}
          >
            {hint}
            {guest && !recommended.length ? (
              <FirstSteps
                create={createCv}
                pick={pickRegion}
                other={Object.values(jobs).some(
                  (x) =>
                    !closed.includes(x.id) &&
                    !x.funnel?.pause &&
                    !x.passport?.reserve,
                )}
              />
            ) : (
              <div className="homeGrid">
                {guest ? (
                  <GuestTools
                    jobs={recommended}
                    create={createCv}
                    search={(q) => {
                      type(q);
                      filter({ ...blank, q });
                      nav(0);
                    }}
                  />
                ) : (
                  <ActivityPanel
                    profile={profile}
                    account={account}
                    cvs={cvs}
                    apps={apps}
                    views={views}
                    nav={nav}
                    create={createCv}
                    change={(mode) => {
                      update({ profile: { ...profile, mode } });
                      say("Статус поиска изменён");
                    }}
                    openCV={(c) => {
                      selectCv(c);
                      show("Резюме");
                    }}
                  />
                )}
                <Picks
                  compact={!!db.compact}
                  toggleDensity={() => update({ compact: !db.compact })}
                  shelf={shelf}
                  setShelf={setShelf}
                  key={region}
                  pickRegion={pickRegion}
                  viewed={guest ? [] : recentlyViewed}
                  items={recommended}
                  card={card}
                  all={() => {
                    reset();
                    nav(0);
                  }}
                />
                {guest ? (
                  <Directory
                    compact
                    items={recommended}
                    link={companyLink}
                    Logo={Logo}
                  />
                ) : (
                  <Companies
                    Logo={Logo}
                    link={companyLink}
                    items={jobs.filter(
                      (x) =>
                        !closed.includes(x.id) &&
                        !blocked(x.company) && !hidden.includes(x.id) &&
                        inRegion(x.city, region),
                    )}
                  />
                )}
                <FeedAd ad={catalog.feedAd} />
              </div>
            )}
            {guest && (
              <Recent
                items={recentlyViewed}
                Logo={Logo}
                open={showJob}
                clear={() => update({ viewed: [],viewTimes:{} })}
              />
            )}
            {!!recommended.length && (
              <SalarySearch
                key={region}
                region={region}
                pick={pickRegion}
                items={[...unique.values()].filter(
                  (x) =>
                    !closed.includes(x.id) &&
                    !blocked(x.company) && !hidden.includes(x.id) &&
                    inRegion(x.city, region),
                )}
                open={(salary) => {
                  type("");
                  filter({ ...blank, salary });
                  nav(0);
                }}
              />
            )}
            {guest && <Advantages />}
          </Dashboard>
        )}
        {page === 8 &&
          (vacancy ? (
            <div className="vacancyPage">
              <button
                className="return"
                onClick={() => (history.state?.from != null ? history.back() : nav(0))}
              >
                <ArrowLeft size={17} />
                {history.state?.from != null ? "Назад" : "К вакансиям"}
              </button>
              <div className="jobLayout" key={vacancy.id}>
                <div className="description">
                  <div className="vacancyBrand">
                    <div className="vacancyCompany">
                      {companyLink(
                        vacancy.company,
                        <div className="shelfCompany">
                          <Logo company={vacancy.company} />
                          {vacancy.company}
                          {vacancy.verified && (
                            <BadgeCheck size={18} fill="#3983fc" color="white" />
                          )}
                        </div>,
                      )}
                      <small>
                        {vacancy.verified
                          ? "Компания проверена"
                          : "Полномочия компании не подтверждены"}
                      </small>
                    </div>
                    <button
                      className="copyLink"
                      aria-label="Скопировать ссылку"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(shareJob(vacancy.id));
                          say("Ссылка скопирована");
                        } catch {
                          open("Ссылка на вакансию", vacancy.id);
                        }
                      }}
                    >
                      <Link2 size={20} />
                    </button>
                  </div>
                  <h1>{vacancy.title}</h1>
                  {!employer&&<Fit key={vacancy.id} job={vacancy} cvs={cvs} full/>}
                  <div className="vacancySalary">
                    <strong>
                      {money(vacancy.min)}
                      {vacancy.min !== vacancy.max && " – " + money(vacancy.max)} ₽
                    </strong>
                    <span>на руки в месяц</span>
                  </div>
                  {vacancy.passport && (
                    <div className="payParts">
                      Оклад{" "}
                      {(vacancy.passport.base ?? vacancy.min * 1000).toLocaleString(
                        "ru-RU",
                      )}{" "}
                      ₽
                      {vacancy.passport.bonus > 0
                        ? " + премия до " +
                          vacancy.passport.bonus.toLocaleString("ru-RU") +
                          " ₽"
                        : ""}
                    </div>
                  )}
                  <div className="jobFacts">
                    <span>
                      <MapPin size={18} />
                      {vacancy.city}
                    </span>
                    <span>
                      <Monitor size={18} />
                      {vacancy.format}
                    </span>
                    <span>
                      <BriefcaseBusiness size={18} />
                      {vacancy.exp}
                    </span>
                    <span>
                      <FileText size={18} />
                      {vacancy.part ? "Частичная занятость" : "Полная занятость"}
                    </span>
                  </div>
                  <Commute job={vacancy} origin={origin}/>
                  {vacancy.applyTo && <p>{vacancy.schedule}</p>}
                  {!vacancy.passport && (
                    <div className="jobConditions">
                      {vacancy.contract} · {taskTerms(vacancy)}
                    </div>
                  )}
                </div>
                <div className="decision">
                  <div className="jobActions">
                    <span
                      className={
                        "visibility " +
                        (closed.includes(vacancy.id) ||
                        vacancy.funnel?.pause ||
                        vacancy.passport?.reserve
                          ? ""
                          : "on")
                      }
                    >
                      {closed.includes(vacancy.id)
                        ? "Набор закрыт"
                        : vacancy.funnel?.pause
                          ? "Приём на паузе"
                          : vacancy.passport?.reserve
                            ? "Кадровый резерв · найма сейчас нет"
                            : "Набор открыт"}
                    </span>
                    {action(vacancy)}
                    <button
                      className="soft"
                      aria-label={
                        saved.includes(vacancy.id)
                          ? "Убрать из избранного"
                          : "В избранное"
                      }
                      aria-pressed={saved.includes(vacancy.id)}
                      onClick={() => save(vacancy.id)}
                    >
                      <Heart
                        size={18}
                        fill={saved.includes(vacancy.id) ? "currentColor" : "none"}
                      />
                      {saved.includes(vacancy.id)
                        ? "Убрать из избранного"
                        : "В избранное"}
                    </button>
                  </div>
                  <div className="jobTrust">
                    <h2>О работодателе</h2>
                    {!employer&&<button className="blockCompany" onClick={()=>toggleCompany(vacancy.company)}><EyeOff size={17}/>{blockLabel(vacancy.company)}</button>}
                    {reputation(vacancy, true)}
                    {vacancy.applyTo ? (
                      <div className="directInfo">
                        <strong>Отклик напрямую</strong>
                        <p>{vacancy.applyTo.startsWith("mailto:") ? vacancy.applyTo.slice(7) : new URL(vacancy.applyTo).hostname}</p>
                        <small>HRmeet не отправляет резюме автоматически. Такой отклик не появится в кабинете.</small>
                      </div>
                    ) : <div className="replyInfo">
                      <ReplyMetrics job={vacancy} open={open} />
                    </div>}
                  </div>
                </div>
                <div className="vacancyBody">
                  <JobDesign value={vacancy.branding} company={vacancy.company} title={vacancy.title}/>
                  <div className="jobText">
                    <h2>Чем предстоит заниматься</h2>
                    <p>{vacancy.task}</p>
                    <JobRequirements value={vacancy.skills} />
                    {vacancy.passport?.optional && (
                      <>
                        <h2>Будет плюсом</h2>
                        <p>{vacancy.passport.optional}</p>
                      </>
                    )}
                  </div>
                  <Passport j={vacancy} />
                  <div className="jobMeta">
                    <small>
                      Опубликовано{" "}
                      {age(vacancy.age + Math.floor((Date.now() - now) / 60000))} · №{" "}
                      {1001 + vacancy.id}
                    </small>
                    <button
                      className="reportLink"
                      onClick={() => open("Пожаловаться на вакансию", vacancy.id)}
                    >
                      Пожаловаться
                    </button>
                  </div>
                </div>
              </div>
              <Related
                key={vacancy.id}
                job={vacancy}
                relevance={relevance}
                render={discoveryCard}
                pool={[...unique.values()].filter(
                  (x) =>
                    vacancyKey(x) !== vacancyKey(vacancy) &&
                    !blocked(x.company) && !hidden.includes(x.id) &&
                    !closed.includes(x.id) &&
                    !apps.some((a) => a.id === x.id) &&
                    (x.city === vacancy.city ||
                      inRegion(x.city, region) ||
                      x.format === "Удалённо"),
                )}
                all={() => {
                  reset();
                  nav(0);
                }}
              />
            </div>
          ) : (
            <div className="empty searchEmpty">
              <img
                src="/work.webp"
                className="objectMark"
                alt=""
                width="90"
                height="90"
              />
              <h1>Вакансия не найдена</h1>
              <p>Проверьте ссылку или вернитесь к списку вакансий.</p>
              <button className="lime" onClick={() => nav(0)}>
                Все вакансии
              </button>
            </div>
          ))}
        {page === 9 && (
          <Company
            key={firm + "-" + account}
            name={firm}
            open={open}
            info={catalog.pages?.[firm] || {}}
            editOnLoad={history.state?.editBrand}
            publishPage={(info, ids) => {
              if (!canEditFirm) return;
              const pageOwner = demoBusiness ? "demo" : owner;
              if (!demoBusiness) {
                describeCompany(firms, owner, {
                  field: info.field,
                  about: info.about,
                });
                update({ companyInfo: info });
              }
              writeCatalog({
                pages: {
                  ...catalog.pages,
                  [firm]: { ...info, owner: pageOwner },
                },
                featured: { ...catalog.featured, [firm]: ids },
              });
              say("Страница компании обновлена");
            }}
            featured={catalog.featured?.[firm]}
            reputation={reputation}
            renderPick={discoveryCard}
            savePicks={
              canEditFirm
                ? (ids) => {
                    writeCatalog({
                      featured: {
                        ...catalog.featured,
                        [firm]: ids
                          .filter(
                            (i) =>
                              jobs[i]?.company === firm && !closed.includes(i),
                          )
                          .slice(0, 3),
                      },
                    });
                    say("Подборка компании сохранена");
                  }
                : null
            }
            Logo={Logo}
            card={card}
            closed={closed}
            nav={nav}
            back={() =>
              history.state?.from != null
                ? history.back()
                : nav(employer ? 4 : 6)
            }
            following={follows.includes(firm)}
            follow={() => {
              update({ follows: toggle(follows, firm) });
              say(
                follows.includes(firm)
                  ? "Компания удалена из избранного"
                  : "Компания сохранена в избранном",
                () =>
                  set((old) => ({
                    ...old,
                    follows: toggle(old.follows || [], firm),
                  })),
              );
            }}
            hidden={demoBusiness ? [] : hidden}
            restore={() =>
              update({ hidden: hidden.filter((i) => jobs[i].company !== firm) })
            }
          />
        )}
        {page === 10 && <Help nav={nav} />}
        {[0, 2, 5].includes(page) && (
          <div className="heading">
            <h1>{page === 0 ? "Поиск вакансий" : pages[page]}</h1>
          </div>
        )}
        {page === 0 && (
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              rememberQuery(query);
              change({ q: query });
            }}
          >
            <label>
              <Search />
              <input
                type="search"
                aria-label="Поиск вакансий"
                placeholder="Должность или компания"
                value={query}
                onChange={(e) => {
                  type(e.target.value);
                  if (!e.target.value) change({ q: "" });
                }}
              />
            </label>
            <button
              type="button"
              className="searchRegion"
              aria-expanded={!!regionAnchor?.matches(".searchRegion")}
              title={region}
              onClick={pickRegion}
            >
              <MapPin />
              <span>{region}</span>
              <ChevronDown size={17} />
            </button>
            <button className="lime">
              Найти <ArrowRight size={18} />
            </button>
          </form>
        )}
        {(page===0||page===2)&&!employer&&<JobTools db={db} update={update} openJob={showJob} searches={subscriptions} save={saveSearch} restore={restoreSearch} history={allViewed} guest={guest} current={savedSearches.some(s=>s.key===searchKey)} allowSave={page===0} cursorNow={cursorNow}/>}
        {page === 0 && hint}
        {page === 0 && (
          <Strip label="Быстрые фильтры" className="searchOptions">
            {selectedFilters.map(([k, v]) => (
              <button
                key={k + v}
                aria-pressed="true"
                onClick={() =>
                  change({
                    [k]: Array.isArray(f[k]) ? toggle(f[k], v) : blank[k],
                  })
                }
              >
                {k === "type" ? v + " занятость" : v}
                <X size={15} />
              </button>
            ))}
            {selectedFilters.length > 1 && (
              <button className="clearAll" onClick={clearFilters}>
                Сбросить фильтры
              </button>
            )}
            {online && !f.pool && (
              <button onClick={() => change({ pool: true })}>
                Кадровый резерв
              </button>
            )}
            {[
              ["format", "Удалённо"],
              ["format", "Гибрид"],
              ["exp", "Без опыта"],
              ["type", "Частичная"],
              ["fast", "Первый ответ за 24 ч"],
            ]
              .filter(([k, v]) => (k === "fast" ? !f.fast : !f[k].includes(v)))
              .map(([k, v]) => (
                <button
                  key={k + v}
                  aria-pressed="false"
                  onClick={() =>
                    change({ [k]: k === "fast" ? true : toggle(f[k], v) })
                  }
                >
                  <Plus size={16} />
                  {k === "type" ? v + " занятость" : v}
                </button>
              ))}
          </Strip>
        )}
        {page === 2 && !!follows.length && (
          <div className="single">
            <h2>Компании</h2>
            <div className="employers savedCompanies">
              {follows.map((n) =>
                companyLink(
                  n,
                  <>
                    <Logo company={n} />
                    {n}
                    <ArrowRight />
                  </>,
                ),
              )}
            </div>
          </div>
        )}
        {(page === 0 || page === 2) && (
          <div className={page === 0 ? "grid" : "single"}>
            {page === 0 && <aside>{filters()}</aside>}
            <div>
              {page===0&&<div className="viewTools">
                <div>{["Список","На карте"].map((v,i)=><button key={v} aria-pressed={mapMode===!!i} onClick={()=>setMapMode(!!i)}>{i===1&&<MapPin size={17}/>}{v}</button>)}</div>
                <button onClick={()=>show("Чёрный список")}>Чёрный список{blockedCompanies.length?" · "+blockedCompanies.length:""}</button>
              </div>}
              <div className="row result">
                <h2>
                  {page === 2 ? "Сохранённые" : "Вакансии"}{" "}
                  <span aria-live="polite">{results.length}</span>
                </h2>
                <button
                  className="mobile"
                  onClick={() => {
                    previousFilters.current = { f, query };
                    show("Фильтры");
                  }}
                >
                  <SlidersHorizontal />
                  Фильтры
                </button>
                <Select
                  label="Сортировка"
                  icon={<ArrowUpDown />}
                  value={sort}
                  list={[
                    "По релевантности",
                    "Сначала новые",
                    "По зарплате",
                    "По скорости ответа",
                    ...(origin?["Ближе ко мне"]:[]),
                  ]}
                  onChange={order}
                />
              </div>
              {page===0&&mapMode&&results.length>0?<React.Suspense fallback="Загружаем карту…"><MapPanel items={results} region={region} origin={origin} onOrigin={p=>{setOrigin(p);if(!p&&sort==="Ближе ко мне")order("По релевантности")}} open={showJob}/></React.Suspense>:results.map(card)}
              {!results.length &&
                (page === 0 ? (
                  <SearchEmpty
                    term={f.q.trim()}
                    filtered={selectedFilters.length > 0}
                    hasJobs={jobs.some((x) => !closed.includes(x.id))}
                    clear={clearFilters}
                    clearText={() => { type(""); change({ q: "" }); }}
                    create={createCv}
                    pick={pickRegion}
                    showHidden={
                      hidden.length ? () => update({ hidden: [] }) : null
                    }
                  />
                ) : (
                  <article className="empty searchEmpty">
                    <img
                      className="objectMark"
                      width="90"
                      height="90"
                      alt=""
                      src="/work.webp"
                    />
                    <h3>Здесь будут сохранённые вакансии</h3>
                    <p>
                      Нажмите на сердце рядом с вакансией, чтобы вернуться к ней
                      позже.
                    </p>
                    <button
                      className="lime"
                      onClick={() => {
                        reset();
                        nav(0);
                      }}
                    >
                      Найти вакансии
                    </button>
                  </article>
                ))}
            </div>
          </div>
        )}
        {page === 1 && (
          <InboxPage
            key={inboxVisit}
            undoMove={(previous, ids) =>
              set((old) => ({
                ...old,
                apps: old.apps.map((a) =>
                  ids.includes(a.id) ? { ...a, folder: previous } : a,
                ),
              }))
            }
            apps={apps}
            update={update}
            head={head}
            ratings={db.ratings}
            status={status}
            date={date}
            open={open}
            nav={nav}
            closed={closed}
            edit={edit}
            say={say}
          />
        )}
        {page === 3 && (
          <ProfilePage
            account={account}
            profile={profile}
            change={(p) => {
              update({ profile: { ...p, confirmed: Date.now() } });
              say("Статус поиска изменён");
            }}
            show={show}
            privacyControls={online && (
              <div className="privacyControls">
                <PrivacyLink />
                <button className="soft danger" type="button" disabled={erasing}
                  aria-describedby={eraseError ? eraseErrorId : undefined}
                  onClick={eraseCandidateAccount}>
                  {erasing ? "Удаляем аккаунт…" : "Удалить аккаунт"}
                </button>
                <p className={eraseError ? "workflowError" : "srOnly"}
                  id={eraseErrorId} role="alert" aria-atomic="true">{eraseError}</p>
              </div>
            )}
          >
            {library}
          </ProfilePage>
        )}
        {page === 4 && employer && (
          <React.Suspense fallback={<p role="status">Загружаем кабинет…</p>}>
            <CompanyOffice
              key={account}
              openSettings={() => show("Настройки")}
              switchRole={() => show("Вход и регистрация")}
              logout={() => login("")}
              db={db}
              update={update}
              say={say}
              demo={demoBusiness}
              initialPosition={
                newPosition() ? templates[newPosition()[1]] || {} : null
              }
              Logo={Logo}
              jobs={managed}
              companies={managedCompanies}
              company={company}
              choose={choose}
              apps={apps}
              closed={closed}
              reports={catalog.reports || {}}
              status={status}
              date={date}
              chat={(a) => open("Чат работодателя", a.thread ?? a.id)}
              notify={(targets) => {
                const sentAt = Date.now();
                const latest = readThreads();
                const stopped = online
                  ? closed
                  : readJSON(localStorage, "hrmeet-catalog", {}).closed ||
                    closed;
                const records = targets.map((a) =>
                  a.thread && !a.sample
                    ? latest[a.thread]
                    : apps.find(
                        (b) => (b.thread ?? b.id) === (a.thread ?? a.id),
                      ),
                );
                if (
                  records.some(
                    (a, i) =>
                      !a ||
                      a.status ||
                      a.sent !== targets[i].sent ||
                      stopped.includes(a.id) ||
                      !managed.some((x) => x.id === a.id) ||
                      noticeBlock(a, jobs[a.id], sentAt),
                  )
                )
                  return false;
                const append = (a) => ({
                  ...a,
                  feedback: [
                    ...(a.feedback || []),
                    makeNotice(a, jobs[a.id], sentAt),
                  ],
                });
                const ids = new Set(records.map((a) => a.thread ?? a.id));
                const apply = (a) =>
                  ids.has(a.thread ?? a.id) ? append(a) : a;
                const shared = records.filter((a) => a.thread && !a.sample);
                if (online) {
                  send("deadlines", { ids: [...ids] }).then(
                    (rows) => {
                      remote.threads = {
                        ...readThreads(),
                        ...Object.fromEntries(rows.map((a) => [a.thread, a])),
                      };
                      setThreads(remote.threads);
                      say("Отправлено уведомлений · " + rows.length);
                    },
                    () => {},
                  );
                  return true;
                }
                if (shared.length) {
                  for (const a of shared) latest[a.thread] = append(a);
                  localStorage.setItem(
                    "hrmeet-incoming",
                    JSON.stringify(latest),
                  );
                  setThreads(latest);
                }
                set((old) => ({
                  ...old,
                  apps: old.apps.map(apply),
                  ...(demoBusiness
                    ? {
                        recruiterExamples: (
                          old.recruiterExamples || examples
                        ).map(apply),
                      }
                    : {}),
                  read: false,
                }));
                say("Отправлено уведомлений · " + targets.length);
                return true;
              }}
              review={(a, rows, decisions = false) => {
                setDeciding(decisions);
                setBatch(
                  rows
                    .filter((r) => r.status !== "Отозван")
                    .map((r) => r.thread ?? r.id),
                );
                inspect(a);
              }}
              changeListing={async (x) => {
                const isClosing = !closed.includes(x.id);
                const next = toggle(closed, x.id);
                if (online) {
                  try {
                    await send(
                      "status",
                      { job: x.id, closed: isClosing },
                      { handled: true },
                    );
                  } catch (e) {
                    const state = uncertainWrite(e)
                      ? await api("state").catch(() => null)
                      : null;
                    if (
                      state?.uid !== remote.uid ||
                      state?.catalog.closed.includes(x.id) !== isClosing
                    ) {
                      say(writeError(e), null, "error");
                      return false;
                    }
                  }
                  remote.catalog = { ...remote.catalog, closed: next };
                  setCatalog(remote.catalog);
                  window.dispatchEvent(new Event("hrsync"));
                } else {
                  const reports = { ...catalog.reports };
                  delete reports[x.id];
                  update({ closed: next, read: false });
                  writeCatalog({ closed: next, reports });
                }
                say(isClosing ? "Набор закрыт" : "Набор возобновлён");
                return true;
              }}
              confirm={confirmAction}
              saveDraft={(derive) =>
                persistPrivate(({ positions = [] }) => ({
                  positions: derive(positions),
                }))
              }
              saveListing={async (p, name) => {
                if (
                  !demoBusiness &&
                  ((name in firms && firms[name]?.[0] !== "local-" + owner) ||
                    name === "Все компании" ||
                    Object.keys(firms).some(
                      (k) =>
                        k !== name && k.toLowerCase() === name.toLowerCase(),
                    ))
                )
                  return "Это название уже занято. Укажите уникальное название в профиле компании.";
                if (
                  managed.some(
                    (j) =>
                      j.position !== p.id &&
                      !closed.includes(j.id) &&
                      j.company === name &&
                      duplicatesOpenVacancy(j, p),
                  )
                )
                  return "Такая вакансия уже открыта. Проверьте должность, город и формат.";
                const officeId = owner || crypto.randomUUID();
                try {
                  await publishJob(
                    firms,
                    officeId,
                    name,
                    p,
                    db.companyInfo || {},
                  );
                } catch (e) {
                  return writeError(e);
                }
                if (online) {
                  const saved = load(account);
                  lastSave.current = JSON.stringify(privateData(saved));
                  set(saved);
                } else
                  update({
                    officeId,
                    positions: (db.positions || []).filter(
                      (v) => v.id !== p.id,
                    ),
                  });
                choose(name);
              }}
              saveCompany={(info, name) => {
                if (
                  demoBusiness ||
                  !name ||
                  name in firms ||
                  Object.keys(firms).some(
                    (k) => k.toLowerCase() === name.toLowerCase(),
                  ) ||
                  name === "Все компании"
                ) {
                  say("Укажите уникальное название компании");
                  return;
                }
                const officeId = owner || crypto.randomUUID();
                writeCatalog({
                  pages: {
                    ...catalog.pages,
                    [name]: { ...info, owner: officeId },
                  },
                });
                update({
                  officeId,
                  companyInfo: info,
                  profile: { ...profile, organization: name },
                });
                say("Страница создана");
              }}
              visit={(name, editBrand = false) => {
                remember();
                history.pushState(
                  { from: 4, editBrand },
                  "",
                  companyPath(name),
                );
                go(9);
                window.scrollTo(0, 0);
              }}
            />
          </React.Suspense>
        )}
        {page === 5 && (
          <div className="single">
            <label className="check">
              <input
                type="checkbox"
                checked={fresh}
                onChange={() => only(!fresh)}
              />
              Обновлены за последние 7 дней
            </label>
            {people
              .filter(
                (p) => p.active && (!fresh || Date.now() - p.updated < 7 * day),
              )
              .map((p, i) => (
                <article className="response" key={i}>
                  {resume(p)}
                </article>
              ))}
          </div>
        )}
      </main>
          <footer className="wrap appFooter" inert={modal ? true : undefined} aria-hidden={modal ? true : undefined}>
            <span className="signature">
              <BrandLogo />
              {!online || remote.sandbox ? "Демо" : ""}
            </span>
            {!employer && <>
            <a href="/rabota/">Работа в России</a>
            <button onClick={() => nav(10)}>Помощь</button>
            {online && guest && <><a href="/jobs/">Подборки вакансий</a><a href="/companies/">Компании</a><a href="/resume/">Как составить резюме</a></>}
            <a href="/rabotodatelyam/">Работодателям</a>
            {guest && <button onClick={() => show("Настройки")}>Настройки</button>}
            {!guest && !online && <button onClick={() => nav(5)}>Агентству</button>}
            </>}
            <div className="legalFooter"><LegalLinks/><Details/></div>
          </footer>
      {!guest && (
        <Chat
          key={account + (page === 4 ? company : "candidate")}
          ref={messenger}
          visit={(i) => nav(8, i)}
          employer={page === 4}
          draftScope={online ? remote.uid : account}
          Logo={Logo}
          hidden={!!modal || page === 7 || (employer && page === 9)}
          apps={apps.filter(
            (a) =>
              page !== 4 ||
              company === "Все компании" ||
              jobs[a.id].company === company,
          )}
          edit={edit}
          read={db.chatRead || {}}
          mark={(chatRead) => update({ chatRead })}
        />
      )}
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDialog();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-heading"
            className="dialog"
            data-active-modal={modal}
            tabIndex={-1}
            key={modal}
          >
            <div className="row">
              <h2 id="modal-heading" tabIndex={-1}>
                {modal === "Фильтры" ? "Параметры поиска"
                  : ["Войти в HRmeet", "Вход и регистрация", "Вход работодателя"].includes(modal)
                    ? registering ? "Регистрация" : "Вход в HRmeet"
                    : modal}
              </h2>
              <button
                aria-label="Закрыть"
                onClick={closeDialog}
                disabled={modal === "Отклик на вакансию" && applying}
              >
                <X />
              </button>
            </div>

            {modal !== "Фильтры" && <div id="modal-notice-slot" />}
            {modal === "Настройки" && <Theme />}
            {modal === reputationTitle && (
              <ReputationDialog
                company={j.company}
                Logo={Logo}
                employer={employer}
                vote={db.ratings?.[j.company]}
                eligible={apps.some(
                  (a) => jobs[a.id]?.company === j.company && canReview(a),
                )}
                save={(vote) => {
                  if (
                    employer ||
                    !apps.some(
                      (a) => jobs[a.id]?.company === j.company && canReview(a),
                    )
                  )
                    return;
                  if (online) send("rating", { company: j.company, ...vote });
                  update({ ratings: { ...db.ratings, [j.company]: vote } });
                  show("");
                  say("Оценка сохранена");
                }}
              />
            )}
            {modal === "Отправленное резюме" && app && (
              app.cvErased || !app.cv
                ? <p>Копия резюме удалена. История отклика сохранена.</p>
                : <Preview p={app.cv} />
            )}
            {modal==="Чёрный список"&&<>
              <p>Вакансии этих компаний скрыты в поиске, на карте и в рекомендациях. Избранное и переписка сохраняются.</p>
              {blockedCompanies.length===0?<p>Здесь пока нет компаний.</p>:blockedCompanies.map(name=><div className="blockedRow" key={name}><strong>{name}</strong><button className="soft" onClick={()=>toggleCompany(name)}>Вернуть</button></div>)}
            </>}
            {modal === "Скрытые вакансии" && (
              <>
                {!hidden.length && <p>Скрытых вакансий нет.</p>}
                {hidden.map((i) => (
                  <button
                    key={i}
                    className="line"
                    onClick={() =>
                      update({ hidden: hidden.filter((n) => n !== i) })
                    }
                  >
                    {jobs[i].title} · {jobs[i].company}
                    <span>Вернуть</span>
                  </button>
                ))}
              </>
            )}
            {modal === "Фильтры" && (
              <>
                <div className="filterScroll" role="region" aria-label="Группы фильтров" tabIndex={0}>
                  {filters(true)}
                </div>
                <button
                  className="lime applyFilters"
                  onClick={() => {
                    if (page === 6) {
                      rememberQuery(f.q);
                      nav(0);
                    } else show("");
                  }}
                >
                  Показать ({results.length})
                </button>
              </>
            )}
            {guest &&
              [
                "Войти в HRmeet",
                "Войдите для отклика",
                "Сохранить резюме",
              ].includes(modal) && (
                <>
                  {modal === "Войдите для отклика" && (
                    <p>
                      {j.title} · {j.company}
                    </p>
                  )}
                  {modal === "Сохранить резюме" && (
                    <p>
                      Войдите по почте, чтобы добавить резюме в профиль. Пока
                      вы не вошли, черновик остаётся в этой вкладке.
                    </p>
                  )}
                  <Auth
                    login={login}
                    onModeChange={setRegistering}
                    candidateOnly={modal !== "Войти в HRmeet"}
                  />
                </>
              )}
            {["Вход и регистрация", "Вход работодателя"].includes(modal) && (
              <Auth onModeChange={setRegistering} login={login} employer={modal === "Вход работодателя"} />
            )}
            {modal === "Профиль" && (
              <form
                onInput={(e) => {
                  const fields = e.currentTarget.elements;
                  dirty.current = [fields.name, fields.contact].some(
                    (field) => field.value !== field.defaultValue,
                  );
                }}
                onSubmit={(e) => {
                  e.preventDefault();
                  dirty.current = false;
                  update({
                    profile: {
                      ...profile,
                      ...Object.fromEntries(new FormData(e.target)),
                    },
                  });
                  show("");
                  say("Профиль обновлён");
                }}
              >
                <label>
                  Имя и фамилия
                  <input
                    required
                    name="name"
                    pattern=".*\S.*"
                    maxLength={48}
                    defaultValue={profile.name}
                  />
                </label>
                <label>
                  Контактная почта
                  <input
                    type="email"
                    name="contact"
                    defaultValue={profile.contact}
                  />
                </label>
                <p className="loginIdentity">{loginEmail ? "Почта для входа " + loginEmail : "Телефон для входа +" + account.replace("company:", "")}</p>
                <small>Изменения не затронут данные для входа и сохранённые резюме.</small>
                <button className="lime">Сохранить</button>
              </form>
            )}
            {modal === "Резюме" && cv && (
              <Manage
                remove={() =>
                  confirmAction(
                    "Удалить резюме?",
                    "«" +
                      selected.title +
                      (online
                        ? "» исчезнет из профиля. Его копии в отправленных откликах будут удалены. Переписка, письмо и история откликов сохранятся."
                        : "» исчезнет из профиля. В статическом деморежиме копии в отправленных откликах сохранятся."),
                    "Удалить",
                    async () => {
                      try {
                        await persistPrivate(({ cvs }) => ({
                          cvs: cvs.filter((c) => c.key !== selected.key),
                        }));
                        selectCv(null);
                        show("");
                        say("Резюме удалено");
                      } catch (error) {
                        say(writeError(error), null, "error");
                      }
                    },
                  )
                }
                c={cv}
                edit={editCv}
                save={saveCv}
                show={show}
                say={say}
              />
            )}
            {modal === "Ссылка на вакансию" && (
              <input
                className="copyInput"
                aria-label="Ссылка на вакансию"
                readOnly
                value={shareJob(id)}
                onFocus={(e) => e.target.select()}
              />
            )}
            {modal === "Статистика ответов" && (
              <ReplyDetails
                job={j}
                Logo={Logo}
                application={page === 9 ? null : app}
                closed={closed.includes(id)}
              />
            )}
            {modal === "Отклик на вакансию" && j && (
              <ApplyForm
                key={j.id}
                job={j}
                cvs={cvs}
                preferred={cv}
                head={head(j, false)}
                isClosed={closed.includes(j.id)}
                scope={online ? remote.uid : account}
                mode={profile.mode}
                busy={(value) => {
                  applyBusy.current = value;
                  setApplying(value);
                }}
                sync={(state) => {
                  remote.listings = state.listings;
                  remote.catalog = state.catalog;
                  hydrate(firms);
                  syncPages(remote.catalog);
                  setCatalog(remote.catalog);
                }}
                done={(sent, existing) => {
                  if (online) {
                    remote.threads = { ...readThreads(), [sent.thread]: sent };
                    setThreads(remote.threads);
                  } else if (
                    account !== demo ||
                    (j.owner && j.owner !== "demo")
                  ) {
                    sent.thread = crypto.randomUUID();
                    setThreads(saveThread(sent));
                  }
                  set((old) => ({
                    ...old,
                    apps: [sent, ...old.apps.filter((a) => a.id !== sent.id)],
                    read: false,
                  }));
                  if (page === 6) setSubmitted((prev) => [...prev, id]);
                  show("");
                  say(
                    existing ? "Отклик уже отправлен" : "Отклик отправлен",
                    () => nav(1, id),
                    "success",
                    "Открыть",
                  );
                }}
              />
            )}
            {modal === "Пожаловаться на вакансию" && (
              <Report
                save={(issue) => {
                  writeCatalog({
                    reports: { ...catalog.reports, [id]: issue },
                  });
                  update({ hidden: [...new Set([...hidden, id])] });
                  show("");
                  say(
                    online
                      ? "Жалоба сохранена. Вакансия скрыта из поиска"
                      : "Жалоба сохранена в деморежиме. Вакансия скрыта из поиска",
                  );
                }}
              />
            )}
            {modal === "Резюме кандидата" && app && (
              <Assessment
                mode={deciding ? "Решение" : undefined}
                key={staffKey}
                a={app}
                job={j}
                closed={closed.includes(id)}
                meta={db.staffNotes?.[staffKey] || {}}
                patch={(data) =>
                  set((old) => ({
                    ...old,
                    staffNotes: {
                      ...old.staffNotes,
                      [staffKey]: { ...old.staffNotes?.[staffKey], ...data },
                    },
                  }))
                }
                chat={() => {
                  show("");
                  open("Чат работодателя", review);
                }}
                checkExplanation={(text) =>
                  refusalIssue(
                    text,
                    apps.filter(
                      (a) => a !== app && jobs[a.id]?.company === j.company,
                    ),
                  )
                }
                respond={(data) => {
                  const latest =
                    app.thread && !app.sample ? readThreads()[app.thread] : app;
                  if (
                    !latest ||
                    latest.sent !== app.sent ||
                    latest.status !== app.status ||
                    latest.status === "Отозван" ||
                    closed.includes(app.id)
                  ) {
                    say(
                      "Отклик изменился. Проверьте его перед отправкой.",
                      null,
                      "error",
                    );
                    return false;
                  }
                  if (data.status === "Отказ") {
                    const issue = refusalIssue(
                      data.explanation,
                      apps.filter(
                        (a) => a !== app && jobs[a.id]?.company === j.company,
                      ),
                    );
                    if (issue) {
                      say(issue, null, "error");
                      return false;
                    }
                  }
                  const result = edit(review, data);
                  return online ? result : true;
                }}
                say={say}
                date={date}
                prev={
                  cursor > 0 ? () => inspect(availableBatch[cursor - 1]) : null
                }
                next={
                  cursor < availableBatch.length - 1
                    ? () => inspect(availableBatch[cursor + 1])
                    : null
                }
                index={cursor}
                total={availableBatch.length}
              />
            )}
          </div>
        </div>
      )}
      {feedback(modal)}
    </>
  );
}
function startupError(error) {
  console.error(error);
  const panel = document.getElementById("startup") || fallback;
  document.getElementById("boot")?.remove();
  panel.hidden = false;
  document.body.style.overflow = "";
  document.body.replaceChildren(panel);
}
const fallback = document.getElementById("startup").cloneNode(true);
async function start() {
  if (location.pathname === "/reset/") {
    const match = /^#(employer|candidate)\/([a-f0-9]{64})$/.exec(location.hash);
    history.replaceState(null, "", "/reset/");
    document.title = "Новый пароль — HRmeet";
    createRoot(document.getElementById("root"), {onUncaughtError: startupError})
      .render(<ResetPassword token={match?.[2]} employer={match?.[1] === "employer"} />);
    return;
  }
  if (online) {
    await bootstrap();
    jobs.splice(0);
    for (const n of Object.keys(firms)) delete firms[n];
  }
  hydrate(firms);
  syncPages(
    online ? remote.catalog : readJSON(localStorage, "hrmeet-catalog", {}),
  );
  createRoot(document.getElementById("root"), {
    onUncaughtError: startupError,
  }).render(<App />);
}
start().catch(startupError);
