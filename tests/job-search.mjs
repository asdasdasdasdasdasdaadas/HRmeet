import assert from "node:assert/strict";
import { jobMatcher, normalizeQuery } from "../jobSearch.js";
const job = {
  title: "HR-бизнес-партнёр",
  company: "Санкт-Петербург",
  skills: "C++",
  part: true,
};
assert.equal(normalizeQuery("  HR ‑ бизнес–партнёр  "), "hr бизнес партнер");
for (const query of [
  "HR бизнес партнер",
  "партнер hr",
  "санкт петербург",
  "C++",
  "подработка",
  "частичная занятость",
  "",
]) {
  assert(jobMatcher(query)(job), query);
}
assert(!jobMatcher("C#")(job));
assert(jobMatcher("стажировка")({ title: "Стажер" }));
