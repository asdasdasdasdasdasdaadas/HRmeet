const $ = (s) => document.querySelector(s);
const jobs = [...document.querySelectorAll("article")];
let closed = [];
function syncClosed() {
  if(window.HR_SERVER)return;
  try {
    closed =
      JSON.parse(localStorage.getItem("hrmeet-catalog") || "{}").closed || [];
  } catch {
    closed = [];
  }
}
syncClosed();
window.addEventListener("pageshow", () => {
  syncClosed();
  render(false);
});
window.addEventListener("storage", () => {
  syncClosed();
  render(false);
});
const city = $("select"),
  input = $("input"),
  more = $("#more"),
  result = $("#result-status"),
  clear = $("#clear-search");
clear.onclick = () => {
  city.value = input.value = query = "";
  $(".filters button").click();
  input.focus();
};
if (matchMedia("(max-width: 460px)").matches)
  input.placeholder = "Профессия или город";
let query = "",
  limit = 6;
const clean = (s) => s.toLowerCase().replaceAll("ё", "е");
function render(reset = true) {
  if (reset) limit = 6;
  const tag = $(".filters [aria-pressed=true]").textContent;
  const words = clean(query).split(/\s+/);
  let count = 0;
  for (const job of jobs) {
    const meta =
      job.querySelector("p").textContent +
      " " +
      job.querySelector(".jobTerms").textContent;
    const text = clean(job.textContent);
    const matches =
      meta.includes(city.value) &&
      (tag === "Все" || meta.includes(tag)) &&
      words.every((word) => text.includes(word));
    job.hidden =
      closed.includes(Number(job.dataset.id)) || !matches || ++count > limit;
    if (reset) job.querySelector("details").open = false;
  }
  more.hidden = count <= limit;
  clear.hidden = !(query || city.value || tag !== "Все");
  result.textContent = !jobs.length ? "Открытых вакансий пока нет." :
    !clear.hidden ? (query ? "«" + query + "» · " : "") +
      (count ? "Найдено вакансий — " + count :
        "В подборке нет таких вакансий. Попробуйте другой запрос.") : "";
}
function search(value) {
  input.value = query = value.trim();
  render();
  $("#jobs-heading").focus({ preventScroll: true });
  $("#jobs").scrollIntoView({ block: "start" });
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  search(input.value);
};
input.oninput = () => {
  if (!input.value) {
    query = "";
    render();
  }
};
document.querySelectorAll(".quick button").forEach(
  (button) =>
    (button.onclick = () => {
      city.value = "";
      $(".filters button").click();
      search(button.textContent);
    }),
);
document.querySelectorAll(".filters button").forEach(
  (button) =>
    (button.onclick = () => {
      $(".filters [aria-pressed=true]").setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      render();
    }),
);
city.onchange = () => render();
more.onclick = () => {
  const next = jobs.filter((j) => !j.hidden).length;
  limit += 6;
  render(false);
  jobs
    .filter((j) => !j.hidden)
    [next]?.querySelector("summary")
    .focus({ preventScroll: true });
};
render();
import "../landingAccess.js";
const outcomes = $(".outcomes");
outcomes.hidden = false;
$("#decline").hidden = true;
for (const choice of outcomes.children) {
  choice.onclick = () => {
    for (const button of outcomes.children) {
      button.setAttribute("aria-pressed", button === choice);
      document.getElementById(button.getAttribute("aria-controls")).hidden =
        button !== choice;
    }
  };
}
for (const prompt of document.querySelectorAll(".prompts details")) {
  const button = document.createElement("button");
  const message = prompt.querySelector("p");
  button.textContent = "Скопировать вопрос";
  button.setAttribute("aria-live", "polite");
  let timer;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(message.textContent.trim());
      button.textContent = "Скопировано ✓";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(message);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Скопируйте выделенный текст";
    }
    clearTimeout(timer);
    timer = setTimeout(() => (button.textContent = "Скопировать вопрос"), 2600);
  };
  prompt.append(button);
}
