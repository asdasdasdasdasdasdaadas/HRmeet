import { categories, collections, collectionPage } from "./collections.mjs";
import { amount, esc } from "./card.mjs";
import { resumeExamples } from "../resumeCatalog.js";
const jobPath = (id) => "/vacancy/" + (id + 1001) + "/";
const link = (path, label) => `<a href="${esc(path)}">${esc(label)}</a>`;
const section = (label, value) =>
  value ? `<h2>${label}</h2><p>${esc(value)}</p>` : "";
const pay = (j) => amount(j.min) + " – " + amount(j.max) + " ₽";
const nav =
  '<nav><a href="/">HRmeet</a><a href="/rabota/">Вакансии</a><a href="/jobs/">Подборки</a><a href="/companies/">Компании</a><a href="/resume/">Резюме</a></nav>';
export function seo({ origin, all, hash, rules, sandbox }) {
  const companyPath = (owner) => "/company/" + hash(owner).slice(0, 24) + "/";
  function render(path, title, description, content, schema, noindex = false) {
    const url = origin + path;
    const name = esc(title + " | HRmeet"),
      desc = esc(description.replace(/\s+/g, " ").trim().slice(0, 190));
    const data = JSON.stringify({
      "@context": "https://schema.org",
      url,
      ...schema,
    }).replaceAll("<", "\\u003c");
    return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 ${noindex ? '<meta name="robots" content="noindex,follow">' : ""}<title>${name}</title><meta name="description" content="${desc}"><link rel="canonical" href="${url}">
 <meta property="og:title" content="${name}"><meta property="og:description" content="${desc}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:image" content="${origin}/share-search.png">
 <link rel="icon" href="/hr-icon.svg"><link rel="stylesheet" href="/seo.css"><script defer src="/presence.js"></script>
 <script type="application/ld+json">${data}</script></head><body>${nav}<main>${content}</main></body></html>`;
  }
  function jobs(where = "", ...args) {
    return all(
      "SELECT id,owner,data FROM vacancies WHERE closed=0 AND coalesce(json_extract(data,'$.blocked'),0)=0 " +
        where +
        " ORDER BY id DESC",
      ...args,
    )
      .map((r) => ({ ...JSON.parse(r.data), id: r.id, owner: r.owner }))
      .filter((j) => !j.passport?.reserve && !rules.stats(j.id, j).pause);
  }
  function companies() {
    return all("SELECT owner,name,page FROM companies ORDER BY name").map(
      (r) => ({
        ...r,
        page: JSON.parse(r.page) || {},
        path: companyPath(r.owner),
      }),
    );
  }
  return function page(path) {
    if (path === "/robots.txt")
      return sandbox
        ? "User-agent: *\nDisallow: /\n"
        : `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
    if (path.startsWith("/jobs/"))
      return collectionPage(
        path,
        collections(jobs()),
        origin,
        render,
        link,
        jobPath,
      );
    if (path === "/sitemap.xml") {
      const active = jobs();
      const urls = [
        "/",
        "/rabota/",
        "/rabotodatelyam/",
        "/resume/",
        "/companies/",
        ...companies().map((c) => c.path),
        ...active.map((j) => jobPath(j.id)),
        ...(active.length ? ["/jobs/"] : []),
        ...[...collections(active).values()]
          .filter((g) => g.items.length >= 2)
          .map((g) => g.path),
      ];
      return (
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        urls.map((p) => "<url><loc>" + origin + p + "</loc></url>").join("") +
        "</urlset>"
      );
    }
    if (path === "/resume/") {
      const examples = resumeExamples
        .map(
          (r) =>
            `<details><summary>${esc(r.title)}</summary><p>${esc(r.skills.join(" · "))}</p></details>`,
        )
        .join("");
      return render(
        path,
        "Создать резюме онлайн — примеры навыков по профессиям",
        "Составьте резюме на HRmeet. Подберите ключевые навыки для своей должности, опишите опыт и скачайте резюме в PDF.",
        `<h1>Создать резюме онлайн</h1><p>Укажите должность, город и желаемую зарплату. В опыте работы опишите задачу, свои действия и результат.</p><h2>Пример для менеджера по продажам</h2><p>Настроил напоминания в CRM и сократил время первого ответа с двух часов до 30 минут.</p><a class="action" href="/#/resume/new">Создать резюме</a><h2>Навыки по профессиям</h2><p>Выберите должность и добавьте только те навыки, которые можете подтвердить на собеседовании.</p>${examples}`,
        { "@type": "CollectionPage", name: "Примеры навыков для резюме" },
      );
    }
    if (path === "/companies/")
      return render(
        path,
        "Работодатели и вакансии компаний",
        "Изучите компании, условия работы и открытые вакансии на HRmeet.",
        "<h1>Компании</h1>" +
          (companies()
            .map((c) => link(c.path, c.name))
            .join("") || "<p>Пока нет компаний</p>"),
        { "@type": "CollectionPage", name: "Компании" },
      );
    if (path.startsWith("/company/")) {
      const c = companies().find((c) => c.path === path);
      if (!c) return null;
      const { about, field, benefits, steps } = c.page;
      const list = jobs("AND owner=?", c.owner);
      return render(
        path,
        c.name + " — работа и вакансии",
        [c.name, field, about].filter(Boolean).join(". "),
        `<h1>${esc(c.name)}</h1>${section("О компании", [field, about].filter(Boolean).join("\n"))}${section("Условия", benefits)}${section("Этапы отбора", steps)}<h2>Открытые вакансии · ${list.length}</h2>` +
          list
            .map((j) =>
              link(jobPath(j.id), [j.title, j.city, pay(j)].join(" · ")),
            )
            .join(""),
        { "@type": "Organization", name: c.name, description: about },
      );
    }
    const match = /^\/vacancy\/([1-9]\d*)\/$/.exec(path);
    if (!match) return null;
    const [j] = jobs("AND id=?", Number(match[1]) - 1001);
    if (!j || jobPath(j.id) !== path) return null;
    const company =
      j.owner &&
      all(
        "SELECT owner FROM companies WHERE owner=? AND name=?",
        j.owner,
        j.company,
      )[0];
    const employer = {
      "@type": "Organization",
      name: j.company,
      ...(company ? { url: origin + companyPath(j.owner) } : {}),
    };
    const conditions = [
      j.city,
      j.format,
      j.exp,
      j.contract,
      j.part ? "Частичная занятость" : "Полная занятость",
    ].join(" · ");
    const base = j.passport?.base;
    const salary =
      base > 0 && base === Math.round(j.min * 1000)
        ? "Оклад " +
          base.toLocaleString("ru-RU") +
          " ₽" +
          (j.passport.bonus
            ? " · премия до " + j.passport.bonus.toLocaleString("ru-RU") + " ₽"
            : "")
        : "";
    const schema = {
      ...(salary
        ? {
            baseSalary: {
              "@type": "MonetaryAmount",
              currency: "RUB",
              value: {
                "@type": "QuantitativeValue",
                value: base,
                unitText: "MONTH",
              },
            },
          }
        : {}),
      "@type": "JobPosting",
      title: j.title,
      description: esc([j.task, j.skills, conditions].join("\n")),
      hiringOrganization: employer,
      skills: j.skills,
      ...(j.published
        ? { datePosted: new Date(j.published).toISOString() }
        : {}),
      ...(j.format === "Удалённо"
        ? {
            jobLocationType: "TELECOMMUTE",
            applicantLocationRequirements: {
              "@type": "Country",
              name: "Россия",
            },
          }
        : {
            jobLocation: {
              "@type": "Place",
              address: {
                "@type": "PostalAddress",
                addressLocality: j.city,
                addressCountry: "RU",
              },
            },
          }),
    };
    return render(
      path,
      [j.title, j.city, j.company].join(" — "),
      [pay(j) + " на руки", conditions, j.task].join(". "),
      `<header>${company ? link(companyPath(j.owner), j.company) : esc(j.company)}</header><h1>${esc(j.title)}</h1><strong>${pay(j)} на руки в месяц</strong>${salary ? "<p>" + salary + "</p>" : ""}<p>${esc(conditions)}</p><a class="action" href="/#/vacancy/${j.id + 1001}">Открыть и откликнуться</a>${section("Задачи", j.task)}${section("Навыки", j.skills)}<h2>Другие подборки</h2><div class="topics">${categories(
        j,
      )
        .map((g) => link(g.path, g.label))
        .join("")}</div>`,
      schema,
    );
  };
}
