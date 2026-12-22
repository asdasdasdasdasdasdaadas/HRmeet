import { chromium } from "playwright-core";
import { readFileSync as read, copyFileSync as copy } from "node:fs";
import { resolve } from "node:path";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const url = (f) =>
    "data:" +
    { woff2: "font/woff2", svg: "image/svg+xml", webp: "image/webp" }[
      f.split(".").at(-1)
    ] +
    ";base64," +
    read("brand/" + f).toString("base64");
  const style = `@font-face{font-family:Onest;src:url("${url("fonts/onest-latin-wght-normal.woff2")}");font-weight:100 900}@font-face{font-family:Onest;src:url("${url("fonts/onest-cyrillic-wght-normal.woff2")}");font-weight:100 900;unicode-range:U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}body{margin:0;font:450 30px Onest;color:#111315}*{box-sizing:border-box}`;
  for (const [file, title, img, sub] of [
    [
      "search",
      "Работа с<br>обратной<br>связью",
      "trajectory",
      "Поиск работы и сотрудников",
    ],
    [
      "candidate",
      "Работу<br>дают люди.",
      "candidate",
      "Зарплата и условия видны до отклика",
    ],
    [
      "company",
      "Найдите людей<br>в свою команду",
      "recruiter",
      "HRmeet для работодателей",
    ],
  ]) {
    await p.setContent(
      `<style>${style}body{background:${file === "search" ? "#d5fa43" : "#f6f7f8"};padding:56px 66px}h1{font-size:${file === "company" ? 80 : 104}px;line-height:1;letter-spacing:-.06em;font-weight:680;margin:55px 0 0}main{position:absolute;bottom:60px}img:last-child{position:absolute;right:${file === "search" ? "2%" : "2%"};width:${file === "search" ? "51%" : "42%"};bottom:${file === "search" ? "0%" : "5%"};z-index:-1}</style><img width="215" src="${url("logos/hrmeet.svg")}"><h1>${title}</h1><main>${sub}</main><img src="${url("media/" + img + ".webp")}">`,
    );
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: "public/share-" + file + ".png" });
    copy("public/share-" + file + ".png", "brand/media/share-" + file + ".png");
  }
  for (const name of ["hr-icon", "hr-icon-mono", "hrmeet", "hrmeet-white"]) {
    const square = name.startsWith("hr-icon");
    await p.setViewportSize(
      square ? { width: 1024, height: 1024 } : { width: 1408, height: 400 },
    );
    await p.setContent(
      '<style>body{margin:0}img{width:100%;display:block}</style><img src="' +
        url("logos/" + name + ".svg") +
        '">',
    );
    await p.screenshot({
      path: "brand/logos/" + name + ".png",
      omitBackground: true,
    });
  }
} finally {
  await b.close();
}
