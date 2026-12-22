import { jsPDF } from "jspdf";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { renderResume } from "../resumeLayout.js";
import { execFileSync } from "node:child_process";
const sections = Object.entries({
  about: "О себе",
  history: "Опыт работы",
  skills: "Ключевые навыки",
  education: "Образование",
  languages: "Языки",
});
const p = {
  name: "Анна Смирнова",
  title: "Продуктовый дизайнер",
  salary: "180 000 ₽",
  city: "Москва",
  format: "Гибрид",
  employment: "Полная занятость",
  exp: "3–6 лет",
  phone: "+7 900 000-00-00",
  contact: "anna@example.com",
  url: "https://example.com/anna",
  about:
    "Проектирую мобильные приложения и личные кабинеты. Провожу интервью с пользователями, проверяю прототипы и оцениваю результат по продуктовым метрикам.",
  history:
    "Студия «Среда» · Продуктовый дизайнер\nМарт 2023 — настоящее время\nПереработала оформление заказа. По результатам A/B-теста доля завершённых заказов выросла с 62 до 71 %. Собрала библиотеку из 80 компонентов в Figma.\n\nБюро «Линия» · UI-дизайнер\nИюль 2021 — февраль 2023\nСпроектировала личный кабинет для службы доставки. Вместе с командой поддержки сократила число обращений о статусе заказа на 18 %.",
  skills:
    "Figma, Прототипирование, UX-исследования, Дизайн-системы, CJM, A/B-тестирование, Аналитика, Мобильные интерфейсы",
  education: "ВШЭ, Школа дизайна · 2021",
  languages: "Русский — родной, английский — B2",
};
for (const [id, data] of Object.entries({
  sample: p,
  short: { name: p.name, title: p.title, contact: p.contact, skills: "Figma" },
  long: {
    ...p,
    history: Array(6).fill(p.history).join("\n\n"),
    skills: p.skills + ", " + "Я".repeat(240),
    url: p.url + "a".repeat(200),
  },
})) {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  pdf.addFileToVFS("cv.ttf", readFileSync("public/cv.ttf").toString("base64"));
  pdf.addFont("cv.ttf", "CV", "normal");
  pdf.setFont("CV");
  renderResume(
    pdf,
    data,
    sections,
    data.skills.split(", "),
    new Uint8Array(readFileSync("public/hr-print.png")),
  );
  const bytes = Buffer.from(pdf.output("arraybuffer"));
  const text = execFileSync("pdftotext", ["-", "-"], {
    input: bytes,
    encoding: "utf8",
  });
  assert(
    text.includes(p.name) && text.includes(p.title) && text.includes("Figma"),
  );
  if (data.languages) assert(text.includes(data.languages));
  if (process.env.RESUME_OUTPUT)
    writeFileSync(process.env.RESUME_OUTPUT + "/" + id + ".pdf", bytes);
  console.log(id, pdf.getNumberOfPages());
}
