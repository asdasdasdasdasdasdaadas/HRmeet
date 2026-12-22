for (const block of document.querySelectorAll("[data-switch]")) {
  const group = block.querySelector("[role=group]");
  const copy = block.querySelector(".copy");
  const status = block.querySelector("[data-copy-status]");
  let current, timer;
  group.hidden = false;
  for (const button of group.children) {
    button.onclick = () => {
      for (const option of group.children) {
        const panel = document.getElementById(
          option.getAttribute("aria-controls"),
        );
        panel.hidden = option !== button;
        option.setAttribute("aria-pressed", String(!panel.hidden));
        if (!panel.hidden) current = panel;
      }
      const link = block.querySelector(".useTemplate");
      if (link) {
        link.hidden = false;
        link.href = "/#/employer/new/" + current.id;
      }
      if (copy) copy.textContent = "Скопировать текст";
      if (status) status.textContent = "";
    };
  }
  group.firstElementChild.click();
  if (copy) {
    copy.hidden = false;
    copy.onclick = async () => {
      const active = current;
      try {
        await navigator.clipboard.writeText(active.innerText.trim());
        if (active !== current) return;
        copy.textContent = "Скопировано ✓";
      } catch {
        const selection = window.getSelection();
        selection.selectAllChildren(active);
        copy.textContent = "Скопируйте выделенный текст";
      }
      if (status) status.textContent = copy.textContent;
      clearTimeout(timer);
      timer = setTimeout(() => (copy.textContent = "Скопировать текст"), 2400);
    };
  }
}
import "../landingAccess.js";
const filter = document.querySelector("#pool input");
filter.parentElement.hidden = false;
const tip = document.querySelector("#poolTip");
const full = tip.textContent;
function shortlist() {
  document.querySelector("[data-entry]").hidden = filter.checked;
  document.querySelector("#total").textContent = filter.checked
    ? "2 из 3"
    : "3 из 3";
  tip.textContent = filter.checked
    ? "Ильи больше нет в списке, хотя ему удобны утренние смены. Снимите фильтр, чтобы вернуться к его отклику."
    : full;
}
filter.onchange = shortlist;
shortlist();
const tasks = [...document.querySelectorAll(".checklist input")];
const progress = document.querySelector("progress");
const foot = document.querySelector(".checkFoot");
progress.hidden = foot.hidden = false;
function refresh() {
  progress.value = tasks.filter((el) => el.checked).length;
  foot.querySelector("span").textContent =
    progress.value === tasks.length
      ? "Всё готово!"
      : "Готово " + progress.value + " из " + tasks.length;
}
foot.querySelector("button").onclick = () => {
  tasks.forEach((el) => (el.checked = false));
  refresh();
};
tasks.forEach((el) => (el.onchange = refresh));
refresh();
