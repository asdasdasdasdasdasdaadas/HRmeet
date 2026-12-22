import { taskTerms } from "../data.js";
export const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export const amount = (n) => (n * 1000).toLocaleString("ru-RU");
export function card(j) {
  const { company, title, city, format, exp, skills, task } = j;
  return `<article data-id="${j.id}" data-part="${!!j.part}">
 <div class="brand"><i class="brand${["Яндекс", "Авито", "Т-Банк", "Ozon", "Контур", "Кофемания"].indexOf(company)}" aria-hidden="true">${company === "Авито" ? "" : company === "Ozon" ? "OZON" : esc(company[0])}</i>${esc(company)}</div>
 <h3>${esc(title)}</h3><b>${amount(j.min)} – ${amount(j.max)} ₽ <small>на руки</small></b>
 <p>${esc(city)} · ${esc(format)} · ${esc(exp)}${j.part ? " · Подработка" : ""}</p>
 <div class="jobTerms">${esc(j.contract)}<br>${esc(taskTerms(j))}</div>
 <details><summary>Подробнее</summary>
 <p>${esc(task)}</p><strong>Навыки</strong><p>${esc(skills)}</p>
 <a href="/#/vacancy/${1001 + j.id}">К вакансии в HRmeet ↗</a></details></article>`;
}
