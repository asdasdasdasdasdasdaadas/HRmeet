const $ = (q) => document.querySelector(q);
const theme = $("#adminTheme");
function syncTheme() {
  theme.value = document.documentElement.dataset.preference || "light";
}
theme.onchange = () => window.applyTheme(theme.value);
window.addEventListener("themechange", syncTheme);
syncTheme();
function el(tag, text) {
  const x = document.createElement(tag);
  x.textContent = text;
  return x;
}
const tabs = {
  overview: "Обзор",
  ads: "Реклама",
  proofs: "Компании",
  cases: "Обращения",
  reports: "Жалобы",
  jobs: "Вакансии",
  audit: "Журнал действий",
};
const actions = {
  approve: "Подтвердить",
  deny: "Отклонить",
  resolve: "Завершить проверку",
  hide: "Удалить оценку",
  dismiss: "Закрыть жалобу",
  block: "Заблокировать вакансию",
  release: "Снять блокировку",
};
let site = "",
  csrf,
  tab = "proofs",
  offset = 0,
  query = "",
  current,
  timeout,
  seq = 0;
let canAdvertise = false,
  isAdmin = false,
  days = 7,
  metric = "views";
function reset(message = "", focus = false) {
  seq++;
  $("#onlineNow").hidden = true;
  clearTimeout(timeout);
  csrf = null;
  current = null;
  tab = "proofs";
  offset = 0;
  query = "";
  $("dialog").close();
  $("#jobEditor").close();
  $("#jobForm").reset();
  $("#decision").reset();
  $("#proofReply").hidden = true;
  $("#filter").reset();
  $("#signin").reset();
  $("#list").replaceChildren();
  $("nav").replaceChildren();
  $("#desk").hidden = true;
  $("#exit").hidden = true;
  $("#person").textContent = "";
  $("#auth").hidden = false;
  $("#err").textContent = message;
  $(".skipMain").href = "#auth";
  if (focus || message) $("#signin-title").focus();
}
$(".skipMain").onclick = (event) => {
  event.preventDefault();
  const heading = $("#desk").hidden ? $("#signin-title") : $("#heading");
  heading.focus();
  heading.scrollIntoView({ block: "start" });
};
async function request(path, data = {}) {
  const r = await fetch("/admin/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-HRmeet-Admin": "1" },
    body: JSON.stringify({ ...data, csrf }),
    signal: path === "presence" ? AbortSignal.timeout(7000) : undefined,
  });
  const v = await r.json();
  if (!r.ok) {
    if (r.status === 401 && path !== "login")
      reset(path === "session" ? "" : v.error);
    throw Error(v.error);
  }
  if (path !== "logout" && path !== "presence") {
    clearTimeout(timeout);
    timeout = setTimeout(
      () => reset("Сеанс завершён. Войдите заново."),
      900000,
    );
  }
  return v;
}
async function init(focus = false) {
  try {
    const u = await request("session");
    csrf = u.csrf;
    canAdvertise = u.ads === true;
    isAdmin = u.role === "admin" && u.overview === true;
    tab =
      canAdvertise && location.hash === "#ads"
        ? "ads"
        : isAdmin
          ? "overview"
          : "proofs";
    site = u.site || "";
    $("header a").href = site + "/";
    $("#person").textContent =
      (u.sandbox ? "Песочница · " : "") +
      u.login +
      " · " +
      (u.role === "admin" ? "Администратор" : "Модератор");
    $("#exit").hidden = false;
    $("#auth").hidden = true;
    $("#desk").hidden = false;
    $(".skipMain").href = "#desk";
    await load("", focus);
  } catch (e) {
    reset(e.message === "Войдите заново" ? "" : e.message);
  }
}
$("#signin").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target,
    btn = form.querySelector("button");
  btn.disabled = true;
  $("#err").textContent = "";
  try {
    await request("login", Object.fromEntries(new FormData(form)));
    form.reset();
    await init(true);
  } catch (error) {
    $("#err").textContent = error.message;
    form.elements.code.value = "";
    form.elements.code.focus();
  } finally {
    btn.disabled = false;
  }
};
$("#exit").onclick = async () => {
  try {
    await request("logout");
    reset("", true);
  } catch {
    reset("Не удалось подтвердить выход. Закройте браузер.");
  }
};
function choose(r, a) {
  current = { id: r.id, rev: r.rev, tab, action: a };
  $("#decision").reset();
  $("#proofReply").hidden = !(tab === "proofs" && a === "deny");
  $("dialog h2").textContent = actions[a];
  $("dialog p").textContent = r.title;
  $("dialog small").textContent =
    a === "hide"
      ? "Удаление оценки необратимо."
      : a === "release"
        ? "Вакансия останется закрытой до возобновления набора."
        : a === "block"
          ? "Вакансия будет скрыта, набор остановится. Переписка сохранится."
          : r.kind === "Спор"
            ? "Ответ будет виден участникам обращения."
            : "Решение сохранится в журнале.";
  $("dialog [role=alert]").textContent = "";
  $("dialog").showModal();
  $("#cancel").focus();
}
$("#cancel").onclick = () => $("dialog").close();
$("#decision").onsubmit = async (e) => {
  e.preventDefault();
  const btn = $("dialog .primary");
  btn.disabled = true;
  try {
    await request("decide", { ...current, note: $("#decision textarea").value.trim(), feedback: $("#proofReply textarea").value.trim() });
    $("dialog").close();
    await load("Решение сохранено", true);
  } catch (e) {
    $("dialog [role=alert]").textContent = e.message;
  } finally {
    btn.disabled = false;
  }
};
function show(r) {
  const x = el("article", "");
  x.append(
    el(
      "small",
      [
        r.kind,
        r.at && new Date(r.at).toLocaleString("ru"),
        r.blocked
          ? "Заблокирована"
          : r.closed
            ? "Закрыта"
            : tab === "jobs"
              ? "Открыта"
              : "",
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    el("h2", r.title),
    el("p", r.detail),
  );
  const bar = el("div", "");
  if (r.job != null && !r.blocked) {
    const a = el("a", "Вакансия №" + (1001+r.job) + " ↗");
    a.href = site + "/#/vacancy/" + (1001+r.job);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    bar.append(a);
  }
  if (tab==="jobs" && isAdmin && r.manual && !r.blocked) {
    const edit=el("button","Редактировать");
    edit.onclick=()=>openJob(r);
    const status=el("button",r.closed?"Возобновить набор":"Закрыть набор");
    status.onclick=async()=>{
      status.disabled=true;
      try {
        const result=await request("job-status",{id:r.id,revision:r.revision,closed:!r.closed});
        if(tab==="jobs")await load(result.action);
      } catch(error){$("#info").textContent=error.message}
      finally {status.disabled=false}
    };
    bar.append(edit,status);
  }
  for (const a of r.actions) {
    const b = el("button", actions[a]);
    b.className = ["hide", "block", "deny"].includes(a) ? "danger" : "soft";
    b.onclick = () => choose(r, a);
    bar.append(b);
  }
  x.append(bar);
  return x;
}
function openTab(k) {
  if (k === "ads" || location.hash === "#ads")
    history.replaceState(
      null,
      "",
      location.pathname + (k === "ads" ? "#ads" : ""),
    );
  tab = k;
  offset = 0;
  query = "";
  $("#filter").reset();
  load("", true);
  window.scrollTo(0, 0);
}
$("#period").onclick = (e) => {
  if (!e.target.dataset.days) return;
  days = +e.target.dataset.days;
  load();
};
async function load(message = "", focus = false) {
  const id = ++seq;
  $("#heading").textContent = tabs[tab];
  const dashboard = tab === "overview";
  $("#onlineNow").hidden = !dashboard;
  if (dashboard) showPresence(null);
  $("#period").hidden = !dashboard;
  $("#createJob").hidden = !isAdmin || tab !== "jobs";
  $("#filter").hidden = dashboard || tab === "ads";
  for (const b of $("#period").children)
    b.ariaPressed = String(+b.dataset.days === days);
  $("#list").replaceChildren();
  $("#info").textContent = "Загрузка…";
  $("footer").hidden = true;
  try {
    const v = dashboard
      ? await request("overview", { days })
      : tab === "ads"
        ? await request("ads")
        : await request("list", { tab, query, offset });
    if (seq !== id) return;
    if (offset && offset >= v.total) {
      offset -= 20;
      return load(message, focus);
    }
    $("nav").replaceChildren(
      ...Object.entries(
        isAdmin
          ? {
              overview: null,
              ...v.counts,
              ...(canAdvertise ? { ads: null } : {}),
            }
          : v.counts,
      ).map(([k, n]) => {
        const b = el("button", tabs[k]);
        if (n !== null) b.append(el("span", n));
        b.dataset.tab = k;
        b.ariaPressed = String(k === tab);
        if (k === tab) b.setAttribute("aria-current", "page");
        b.onclick = () => openTab(k);
        return b;
      }),
    );
    const selected = $("nav [aria-current]");
    $("nav").scrollLeft = selected.offsetLeft - $("nav").offsetLeft - 8;
    if (tab === "ads") {
      renderAd(v.ad);
      if (focus) $("#heading").focus();
      return;
    }
    if (dashboard) {
      showPresence(v.online);
      renderOverview(v);
      if (focus) $("#heading").focus();
      return;
    }
    $("#info").textContent =
      message ||
      (v.total
        ? "Найдено записей: " + v.total
        : query
          ? "Ничего не найдено"
          : "Здесь пока нет записей");
    $("#list").replaceChildren(
      ...(v.rows.length
        ? v.rows.map(show)
        : [
            el(
              "article",
              query ? "Ничего не найдено" : "Здесь пока нет записей",
            ),
          ]),
    );
    $("footer").hidden = v.total <= 20;
    $("#prev").disabled = !offset;
    $("#next").disabled = offset + 20 >= v.total;
    $("#range").textContent =
      offset + 1 + "–" + (offset + v.rows.length) + " из " + v.total;
    if (focus) $("#heading").focus();
  } catch (e) {
    if (id === seq) {
      $("#info").textContent = e.message;
      if (focus && !$("#desk").hidden) $("#heading").focus();
    }
  }
}
$("#filter").onsubmit = (e) => {
  e.preventDefault();
  offset = 0;
  query = $("#filter input").value.trim();
  load();
};
$("#refresh").onclick = () => load();
$("#prev").onclick = () => {
  offset -= 20;
  load("", true);
  scrollTo(0, 0);
};
$("#next").onclick = () => {
  offset += 20;
  load("", true);
  scrollTo(0, 0);
};
window.addEventListener("pageshow", (e) => {
  if (e.persisted) {
    reset();
    init();
  }
});
init();

function renderOverview({ traffic, series, top, totals, counts, now }) {
  const current = series.slice(days),
    previous = series.slice(0, days);
  const number = (n) => n.toLocaleString("ru-RU");
  const sum = (rows, k) => rows.reduce((n, r) => n + r[k], 0);
  const date = (d) =>
    new Date(d).toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const labels = {
    views: "Просмотры вакансий",
    applications: "Отклики",
    replies: "Первые ответы",
  };
  const time = new Date(now).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  });
  $("#info").textContent =
    date(current[0].date) +
    " — " +
    date(current.at(-1).date) +
    " · Обновлено в " +
    time +
    " МСК";
  function box(cls, title) {
    const node = el("div", "");
    node.className = cls;
    if (title) node.append(el("h2", title));
    return node;
  }
  const metrics = box("metrics");
  const chart = box("surface chart");
  const chartTitle = el("h2", "");
  const readout = el("p", "");
  const bars = box("bars");
  const axis = box("axis");
  const dates = box("dates");
  const plot = box("plot");
  plot.append(axis, bars, dates);
  const chartHead = box("chartHead");
  chartHead.append(chartTitle, readout);
  const table = el("details", "");
  table.append(el("summary", "Данные по дням"));
  const grid = el("table", "");
  const header = grid.createTHead().insertRow();
  for (const name of ["Дата", "Просмотры", "Отклики", "Ответы"])
    header.append(el("th", name));
  const body = grid.createTBody();
  for (const d of current) {
    const row = body.insertRow();
    for (const value of [date(d.date), d.views, d.applications, d.replies])
      row.insertCell().textContent = value;
  }
  table.append(grid);
  chart.append(chartHead, plot, table);
  function draw() {
    for (const b of metrics.children)
      b.ariaPressed = String(b.dataset.metric === metric);
    chartTitle.textContent = labels[metric] + " по дням";
    const peak = Math.max(1, ...current.map((d) => d[metric]));
    const unit = 10 ** Math.floor(Math.log10(peak / 4));
    const max = Math.max(4, 4 * Math.ceil(peak / 4 / unit) * unit);
    axis.replaceChildren();
    dates.replaceChildren();
    bars.replaceChildren();
    for (let i = 4; i >= 0; i--) axis.append(el("span", number((max * i) / 4)));
    function select(i) {
      const d = current[i];
      readout.textContent = date(d.date) + " · " + number(d[metric]);
      for (const bar of bars.children) bar.classList.remove("chosen");
      bars.children[i].classList.add("chosen");
    }
    const svgNS = "http://www.w3.org/2000/svg";
    current.forEach((d, i) => {
      const b = el("button", "");
      b.setAttribute(
        "aria-label",
        date(d.date) + ", " + labels[metric] + ": " + number(d[metric]),
      );
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("aria-hidden", "true");
      const rect = document.createElementNS(svgNS, "rect");
      const percent = (d[metric] / max) * 100;
      rect.setAttribute("width", "100%");
      rect.setAttribute("height", percent + "%");
      rect.setAttribute("y", 100 - percent + "%");
      rect.setAttribute("rx", "5");
      svg.append(rect);
      b.append(svg);
      b.onclick = b.onfocus = b.onmouseenter = () => select(i);
      bars.append(b);
      const tick = el("span", date(d.date));
      if (
        i !== 0 &&
        i !== days - 1 &&
        (days === 30 ? i % 5 || i === 25 : days === 14 && (i % 2 || i === 12))
      )
        tick.textContent = "";
      dates.append(tick);
    });
    select(days - 1);
  }
  for (const [key, label] of Object.entries(labels)) {
    const b = el("button", "");
    b.dataset.metric = key;
    const value = sum(current, key),
      prior = sum(previous, key),
      diff = value - prior;
    const delta = el(
      "small",
      prior
        ? (diff > 0 ? "+" : "") +
            number(Math.round((100 * diff) / prior)) +
            " %"
        : "Было " + number(prior),
    );
    b.append(el("span", label), el("b", number(value)), delta);
    b.onclick = () => {
      metric = key;
      draw();
    };
    metrics.append(b);
  }
  draw();
  const comparison = el(
    "small",
    "Сравнение с предыдущим периодом такой же длины. Сегодняшний день ещё не завершён.",
  );
  const queue = box("surface queue", "На проверке");
  for (const key of ["proofs", "reports", "cases"]) {
    const b = el("button", tabs[key]);
    b.append(el("b", counts[key] + "  →"));
    b.onclick = () => openTab(key);
    queue.append(b);
  }
  const summary = box("surface live", "Сейчас на сайте");
  for (const [label, n] of [
    ["Открытые вакансии", totals.active],
    ["Компании", totals.companies],
    ["Соискатели", totals.candidates],
  ]) {
    const r = el("p", label);
    r.append(el("b", number(n)));
    summary.append(r);
  }
  const ranking = box("surface ranking", "Вакансии по откликам");
  if (!top.length) ranking.append(el("p", "За этот период откликов пока нет."));
  for (const r of top) {
    const row = el("a", "");
    row.href = site + "/#/vacancy/" + (1001+r.id);
    row.target = "_blank";
    row.rel = "noopener noreferrer";
    const item = el("span", r.title);
    item.append(el("small", r.company));
    row.append(item, el("b", number(r.count)));
    ranking.append(row);
  }
  const speed = box("surface speed", "Ответ за 24 часа");
  const replies = sum(current, "replies"),
    fast = sum(current, "fast");
  speed.append(
    el("b", replies ? Math.round((fast / replies) * 100) + " %" : "—"),
    el(
      "p",
      replies
        ? number(fast) +
            " из " +
            number(replies) +
            " первых ответов за период пришли в течение суток после отклика."
        : "За этот период первых ответов пока нет.",
    ),
  );
  const main = box("mainStats"),
    side = box("sideStats"),
    layout = box("statsLayout");
  main.append(chart, ranking);
  side.append(queue, speed, summary);
  layout.append(main, side);
  $("#list").replaceChildren(trafficCard(traffic), metrics, comparison, layout);
}

function showPresence(n) {
  const badge = $("#onlineNow");
  const valid = Number.isSafeInteger(n);
  badge.querySelector("b").textContent = valid
    ? n.toLocaleString("ru-RU")
    : "—";
  badge.classList.toggle("unavailable", !valid);
  badge.title = valid
    ? "Браузеры, в которых сайт был виден за последнюю минуту"
    : "Нет свежих данных";
}
let readingPresence = false;
async function refreshPresence() {
  if (readingPresence || document.hidden || !csrf || $("#onlineNow").hidden)
    return;
  const id = seq;
  readingPresence = true;
  try {
    const result = await request("presence");
    if (id === seq) showPresence(result.online);
  } catch {
    if (id === seq) showPresence(null);
  } finally {
    readingPresence = false;
  }
}
setInterval(refreshPresence, 10000);
document.addEventListener("visibilitychange", refreshPresence);

function renderAd(ad) {
  $("#list").replaceChildren($("#adEditor").content.cloneNode(true));
  const form = $(".adForm"),
    preview = $(".adPreview .feedAd");
  const field = (name) => form.elements.namedItem(name);
  for (const name of [
    "advertiser",
    "title",
    "description",
    "button",
    "link",
    "theme",
  ])
    field(name).value = ad[name] || (name === "theme" ? "lime" : "");
  field("active").checked = ad.active;
  const status = () => (ad.active ? "Баннер показывается" : "Показ выключен");
  $("#info").textContent = status();
  function draw() {
    const data = Object.fromEntries(new FormData(form));
    preview.dataset.themeAd = data.theme;
    preview.querySelector("small").textContent =
      "Реклама · " + (data.advertiser || "Компания");
    preview.querySelector("h2").textContent = data.title || "Заголовок баннера";
    preview.querySelector("p").textContent =
      data.description || "Описание предложения";
    preview.querySelector(".adCta").textContent =
      (data.button || "Подробнее") + " ↗";
  }
  draw();
  let edits = 0;
  form.oninput = () => {
    edits++;
    form.querySelector("[role=alert]").textContent = "";
    if (!form.querySelector("button").disabled) {
      form.querySelector("button").textContent = "Сохранить";
    }
    $("#info").textContent = "Есть несохранённые изменения";
    draw();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submitted = edits;
    const submit = form.querySelector("button");
    const error = form.querySelector("[role=alert]");
    submit.disabled = true;
    submit.textContent = "Сохраняем…";
    error.textContent = "";
    try {
      const result = await request("save-ad", {
        ...Object.fromEntries(new FormData(form)),
        active: field("active").checked,
        revision: ad.revision,
      });
      if (!form.isConnected) return;
      ad = result.ad;
      if (edits === submitted) $("#info").textContent = "Сохранено · " + status();
      $("nav [data-tab=audit] span").textContent = result.counts.audit;
      submit.textContent = edits === submitted ? "Сохранено" : "Сохранить";
    } catch (e) {
      error.textContent = e.message;
      submit.textContent = "Сохранить";
    } finally {
      submit.disabled = false;
    }
  };
}

const editor = $("#jobEditor"),
  jobForm = $("#jobForm");
const field = (name) => jobForm.elements.namedItem(name);
const jobError = $("#jobForm [role=alert]");
let editing,
  savingJob = false;
function jobMode() {
  const internal = !!field("owner").value;
  $("#directFields").disabled = $("#directFields").hidden = internal;
  $("#internalFields").disabled = $("#internalFields").hidden = !internal;
  field("trialPay").required = internal && +field("trial").value > 0;
  field("trialPay").disabled = !field("trialPay").required;
}
function jobStep(preview) {
  $("#jobFields").hidden = preview;
  $("#jobPreview").hidden = $("#jobBack").hidden = !preview;
  $("#jobSubmit").textContent = preview
    ? editing
      ? "Сохранить изменения"
      : "Опубликовать"
    : "Предпросмотр";
  editor.scrollTop = 0;
  jobError.textContent = "";
}
async function openJob(row) {
  const version = seq;
  try {
    const options = await request(
      "job-form",
      row ? { id: row.id, revision: row.revision } : {},
    );
    if (seq !== version || editor.open) return;
    editing = row;
    jobForm.reset();
    $("#jobTitle").textContent = row
      ? "Редактирование вакансии"
      : "Новая вакансия";
    for (const [name, list] of Object.entries({
      format: options.formats,
      exp: options.experiences,
      test: options.tests,
      contract: options.contracts,
    })) {
      field(name).replaceChildren(...list.map((v) => new Option(v, v)));
    }
    field("test").value = options.tests[1];
    field("owner").replaceChildren(
      new Option("Напрямую работодателю", ""),
      ...options.companies.map(
        (c) => new Option(c.name + " · HRmeet", c.owner),
      ),
    );
    field("owner").disabled = !!row;
    const j = options.job;
    if (
      options.owner &&
      !options.companies.some((c) => c.owner === options.owner)
    )
      throw Error("Сначала подтвердите компанию");
    if (j) {
      const values = {
        ...j,
        ...j.passport,
        min: Math.round(j.min * 1000),
        max: Math.round(j.max * 1000),
        part: j.part ? "yes" : "",
        contact: j.applyTo?.replace(/^mailto:/, "") || "",
        owner: options.owner || "",
      };
      for (const [key, value] of Object.entries(values)) {
        if (field(key) && value != null) field(key).value = value;
      }
    }
    jobMode();
    jobStep(false);
    editor.showModal();
    (row ? field("title") : field("company")).focus();
  } catch (error) {
    $("#info").textContent = error.message;
  }
}
$("#createJob").onclick = () => openJob(null);
$("#jobCancel").onclick = () => editor.close();
editor.oncancel = (e) => {
  if (savingJob) e.preventDefault();
};
field("owner").onchange = field("trial").oninput = jobMode;
$("#jobBack").onclick = () => {
  jobStep(false);
  field("title").focus();
};
jobForm.onsubmit = async (e) => {
  e.preventDefault();
  if (savingJob) return;
  const data = Object.fromEntries(new FormData(jobForm));
  data.owner = field("owner").value;
  data.part = !!data.part;
  for (const key of [
    "min",
    "max",
    "days",
    "stages",
    "trial",
    "trialPay",
    "places",
  ])
    if (key in data) data[key] = Number(data[key]);
  data.max ||= data.min;
  if (!$("#jobFields").hidden) {
    if (data.min > data.max) {
      jobError.textContent = "Верхняя граница зарплаты ниже оклада";
      field("max").focus();
      return;
    }
    const preview = $("#jobPreview");
    const amount = (n) => n.toLocaleString("ru-RU");
    preview.replaceChildren(
      el(
        "small",
        data.company || field("owner").selectedOptions[0].textContent,
      ),
      el("h2", data.title),
      el(
        "strong",
        amount(data.min) +
          (data.max === data.min ? "" : " – " + amount(data.max)) +
          " ₽ на руки",
      ),
      el(
        "p",
        [
          data.city,
          ...(data.format==='Удалённо'?[]:[data.address,data.point].filter(Boolean)),
          data.format,
          data.exp,
          data.part ? "Частичная занятость" : "Полная занятость",
          data.schedule,
          data.contract,
          data.test,
        ].join(" · "),
      ),
      el("h3", "Задачи и условия"),
      el("p", data.task),
      el("h3", "Требования"),
      el("p", data.skills),
      el("h3", "Отклики"),
      el(
        "p",
        data.contact ||
          "В кабинет компании · срок ответа в днях — " + data.days,
      ),
    );
    if (data.owner)
      preview.append(
        el(
          "p",
          [
            "Этапов — " + data.stages,
            "Мест — " + data.places,
            data.reason,
            "Переработки — " + data.overtime,
            data.trial
              ? "Испытание " +
                data.trial +
                " мес. · " +
                amount(data.trialPay) +
                " ₽"
              : "Без испытания",
          ].join(" · "),
        ),
      );
    jobStep(true);
    preview.focus();
    return;
  }
  savingJob =
    $("#jobCancel").disabled =
    $("#jobBack").disabled =
    $("#jobSubmit").disabled =
      true;
  try {
    const result = await request("save-job", {
      ...data,
      id: editing?.id,
      revision: editing?.revision,
    });
    editor.close();
    if (!editing) {
      offset = 0;
      query = "";
      $("#filter").reset();
    }
    await load(result.action + " · №" + (1001 + result.id), true);
  } catch (error) {
    jobError.textContent = error.message;
    jobError.scrollIntoView({ block: "nearest" });
  } finally {
    savingJob =
      $("#jobCancel").disabled =
      $("#jobBack").disabled =
      $("#jobSubmit").disabled =
        false;
  }
};

let trafficPeriod = "week";
function trafficCard({periods,start}) {
  const card = el("section");
  card.className = "surface traffic";
  const head = el("div"), tabs = el("div"), summary = el("div");
  head.className = summary.className = "chartHead";
  tabs.className = "visitTabs";
  head.append(el("h2","Посещения всего сайта"), tabs);
  const total = el("strong"), detail = el("span"), graph = el("div");
  graph.className = "visitGraph";
  summary.append(total, detail);
  const axis = el("div");
  axis.className = "chartHead";
  const format = (time, options) => new Date(time).toLocaleString("ru-RU",{timeZone:"UTC",...options});
  const day = {day:"numeric",month:"short"};
  const labels = {day:"24 часа",week:"7 дней",month:"30 дней",year:"12 месяцев"};
  function draw(key) {
    trafficPeriod = key;
    for (const tab of tabs.children) tab.setAttribute("aria-pressed",String(tab.dataset.period===key));
    const rows = periods[key];
    const max = Math.max(1,...rows.map(r=>r.visits));
    const sum = rows.reduce((n,r)=>n+(r.visits??0),0);
    total.textContent = sum.toLocaleString("ru-RU")+" · "+labels[key];
    const options = key==="year"?{month:"short",year:"numeric"}:
      key==="day"?{...day,hour:"2-digit",minute:"2-digit"}:day;
    graph.replaceChildren();
    rows.forEach(({time,visits},i)=>{
      const button = el("button");
      const caption = format(time,options)+" · "+(visits===null?"нет данных":"визитов "+visits);
      button.setAttribute("aria-label",caption);
      const show = () => {
        detail.textContent = caption;
        for (const bar of graph.children) bar.classList.toggle("selected",bar===button);
      };
      button.onfocus = button.onpointerenter = button.onclick = show;
      const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
      svg.setAttribute("height",visits?Math.max(4,100*visits/max)+"%":"3");
      svg.setAttribute("width","100%");
      if (!visits) button.className = visits===null?"unknown":"zero";
      button.append(svg);
      graph.append(button);
      if (i===rows.length-1) show();
    });
    axis.replaceChildren(el("span",format(rows[0].time,options)),el("span","МСК"),el("span",format(rows.at(-1).time,options)));
  }
  for (const [key,title] of Object.entries({day:"День",week:"Неделя",month:"Месяц",year:"Год"})) {
    const tab = el("button",title);
    tab.dataset.period = key;
    tab.onclick = () => draw(key);
    tabs.append(tab);
  }
  draw(trafficPeriod);
  card.append(head,summary,graph,axis,el("small","Сбор с "+format(start,{...day,year:"numeric"})+". Новый визит после 30 минут без активности. Учитываются и гости."));
  return card;
}
