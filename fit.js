import { normalizeQuery } from "./jobSearch.js";
const levels = ["Без опыта", "1–3 года", "3–6 лет", "Более 6 лет"];
const clean = (v) => normalizeQuery(String(v || ""));
const skills = (v) => [
  ...new Set(
    String(v || "")
      .split(/[,;\n]/)
      .map(clean)
      .filter(Boolean),
  ),
];
export function fit(c, j) {
  const rows = [];
  function add(label, weight, ratio, note = "") {
    rows.push({ label, weight, ratio, note });
  }
  const words = clean(j.title)
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter((w) => w.length > 1);
  const role = clean(c.title).split(/[^\p{L}\p{N}+#]+/u);
  if (words.length && c.title)
    add(
      "Должность",
      30,
      words.filter((w) => role.includes(w)).length / words.length,
    );
  const required = skills(j.skills),
    known = skills(c.skills);
  if (required.length) {
    const found = required.filter((s) => known.includes(s));
    add(
      "Навыки",
      40,
      found.length / required.length,
      found.length + " из " + required.length,
    );
  }
  if (levels.includes(c.exp) && levels.includes(j.exp))
    add(
      "Опыт",
      15,
      Number(levels.indexOf(c.exp) >= levels.indexOf(j.exp)),
      j.exp,
    );
  if (c.format && j.format)
    add("Формат", 10, Number(c.format === j.format), j.format);
  const salary = Number(String(c.salary || "").replace(/\D/g, ""));
  if (salary && j.max)
    add("Зарплата", 5, Number(salary <= j.max * 1000), "по верхней границе");
  const weight = rows.reduce((s, r) => s + r.weight, 0);
  return {
    cv: c,
    rows,
    score: weight
      ? Math.round(
          (rows.reduce((s, r) => s + r.weight * r.ratio, 0) * 100) / weight,
        )
      : 0,
  };
}
