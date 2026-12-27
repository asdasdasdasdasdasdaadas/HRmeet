import assert from "node:assert/strict";
import { fit } from "../fit.js";
const job = {
  title: "Дизайнер",
  skills: "Figma, UI",
  exp: "1–3 года",
  format: "Гибрид",
  max: 180,
};
const cv = { ...job, skills: "ui, FIGMA", exp: "3–6 лет", salary: "180 000 ₽" };
assert.equal(fit(cv, job).score, 100);
assert.equal(fit({ ...cv, skills: "UI" }, job).score, 80);
assert.equal(fit({ ...cv, skills: "UIkit", salary: "200000" }, job).score, 55);
assert.equal(fit({ ...cv, exp: "Без опыта" }, job).score, 85);
