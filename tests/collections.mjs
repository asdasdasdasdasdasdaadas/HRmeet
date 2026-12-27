import assert from "node:assert/strict";
import { seo } from "../server/seo.mjs";
const jobs = Array.from({ length: 31 }, (_, id) => ({
  id,
  data: JSON.stringify({
    city: "Москва",
    title: "C++ разработчик",
    company: "<Тест>",
    min: 50 + id,
    max: 130,
    format: "Удалённо",
    part: true,
    exp: "Без опыта",
  }),
}));
const page = seo({
  origin: "https://hrmeet.ru",
  rules: { stats: () => ({}) },
  all: (sql) => (sql.includes("FROM vacancies") ? jobs : []),
});
const url = "/jobs/format/remote/";
const first = page(url);
assert(first.includes(url + "page/2/"));
assert(!first.includes("<Тест>"));
assert(first.includes((65000).toLocaleString("ru-RU")));
const second = page(url + "page/2/");
assert(second.includes('href="' + url + '"'));
assert(second.includes('"position":31'));
assert.equal(page(url + "page/3/"), null);
assert.equal(page(url + "page/1/"), null);
assert(page("/sitemap.xml").includes("/jobs/role/c%2B%2B-"));
jobs.length = 0;
assert.equal(page(url), null);
assert(!page("/sitemap.xml").includes("/jobs/"));
