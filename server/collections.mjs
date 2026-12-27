import { esc, amount } from "./card.mjs";

const size = 30;
const slug = (text) =>
  encodeURIComponent(
    text
      .trim()
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[\s‐‑–—-]+/g, "-")
      .replace(/[^а-яa-z0-9+#-]/g, ""),
  );
const sections = {
  city: "По городам",
  role: "По профессиям",
  format: "Условия работы",
};
export function categories(job) {
  const groups = [];
  function add(type, key, label, title) {
    if (key && key !== "-")
      groups.push({ type, path: `/jobs/${type}/${key}/`, label, title });
  }
  add("city", slug(job.city), job.city, "Работа и вакансии — " + job.city);
  const role = job.title.split(/\s+[–—|]\s+|\s+\(/)[0].trim();
  if (role.length <= 70) add("role", slug(role), role, "Вакансии — " + role);
  if (job.format === "Удалённо")
    add("format", "remote", "Удалённая работа", "Удалённая работа");
  if (job.exp === "Без опыта")
    add("format", "no-experience", "Без опыта", "Работа без опыта");
  if (job.part)
    add("format", "part-time", "Подработка", "Вакансии с частичной занятостью");
  return groups;
}
export function collections(jobs) {
  const groups = new Map();
  for (const job of jobs)
    for (const group of categories(job)) {
      if (!groups.has(group.path))
        groups.set(group.path, { ...group, items: [] });
      groups.get(group.path).items.push(job);
    }
  return groups;
}
export function collectionPage(path, groups, origin, render, link, jobPath) {
  if (path === "/jobs/") {
    const title = "Вакансии по городам и профессиям";
    const blocks = Object.entries(sections)
      .map(([type, heading]) => {
        const rows = [...groups.values()]
          .filter((g) => g.type === type)
          .sort(
            (a, b) =>
              b.items.length - a.items.length ||
              a.label.localeCompare(b.label, "ru"),
          );
        return rows.length
          ? `<h2>${heading}</h2><div class="topics">${rows.map((g) => link(g.path, g.label + " · " + g.items.length)).join("")}</div>`
          : "";
      })
      .join("");
    return render(
      path,
      title,
      "Найдите работу по городу, должности или условиям. Сравните зарплаты и требования работодателей.",
      `<h1>${title}</h1>` + (blocks || "<p>Открытых вакансий пока нет.</p>"),
      { "@type": "CollectionPage", name: title },
      !groups.size,
    );
  }
  const pageMatch = path.match(/\/page\/([1-9]\d*)\/$/);
  const page = pageMatch ? Number(pageMatch[1]) : 1;
  const group = groups.get(
    pageMatch ? path.slice(0, pageMatch.index + 1) : path,
  );
  if (!group || (pageMatch && page === 1)) return null;
  const { items, title } = group;
  const offset = (page - 1) * size;
  const rows = items.slice(offset, offset + size);
  if (!rows.length) return null;
  const address = (n) => group.path + (n === 1 ? "" : "page/" + n + "/");
  const heading = title + (page > 1 ? " · Страница " + page : "");
  const salaries = items.map((j) => j.min).sort((a, b) => a - b);
  const mid = Math.floor(items.length / 2);
  const median =
    (salaries[mid] + salaries[Math.floor((items.length - 1) / 2)]) / 2;
  const summary =
    `Открытых вакансий — ${items.length}. Работодателей — ${new Set(items.map((j) => j.company)).size}.` +
    (items.length >= 3
      ? ` Медиана нижней границы зарплаты — ${amount(median)} ₽ на руки в месяц.`
      : "");
  const cards = rows
    .map(
      (j) =>
        `<a class="result" href="${jobPath(j.id)}"><span>${esc(j.company)} · ${esc(j.city)}</span><b>${esc(j.title)}</b>${amount(j.min)} – ${amount(j.max)} ₽ на руки<span>${esc(j.format)} · ${esc(j.exp)}</span></a>`,
    )
    .join("");
  const pages = `<div class="topics">${page > 1 ? link(address(page - 1), "← Назад") : ""}${offset + size < items.length ? link(address(page + 1), "Дальше →") : ""}</div>`;
  const crumbs = [
    ["/", "HRmeet"],
    ["/jobs/", "Подборки"],
    [path, heading],
  ];
  return render(
    path,
    heading,
    summary +
      " " +
      rows
        .slice(0, 3)
        .map((j) => j.company)
        .join(", "),
    `<div class="crumbs">${link("/jobs/", "Все подборки")} / ${sections[group.type]}</div><h1>${esc(heading)}</h1><p>${esc(summary)}</p>${cards}${pages}`,
    {
      "@type": "CollectionPage",
      name: heading,
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map(([url, name], i) => ({
          "@type": "ListItem",
          position: i + 1,
          name,
          item: origin + url,
        })),
      },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: rows.map((j, i) => ({
          "@type": "ListItem",
          position: offset + i + 1,
          url: origin + jobPath(j.id),
          name: j.title,
        })),
      },
    },
    items.length < 2,
  );
}
