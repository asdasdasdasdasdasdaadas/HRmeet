import React, { useState, useRef } from "react";
import { Check, Search, X, SearchX } from "./Icons";

import towns from "./towns.json";
import { Detect } from "./Location";
// Названия по ст. 65 Конституции РФ. После разделителя — поисковые подсказки.
const catalog = `Республика Адыгея|Майкоп
Республика Алтай|Горно-Алтайск
Республика Башкортостан|Уфа Башкирия
Республика Бурятия|Улан-Удэ
Республика Дагестан|Махачкала
Донецкая Народная Республика|Донецк ДНР
Республика Ингушетия|Магас Назрань
Кабардино-Балкарская Республика|Нальчик КБР
Республика Калмыкия|Элиста
Карачаево-Черкесская Республика|Черкесск КЧР
Республика Карелия|Петрозаводск
Республика Коми|Сыктывкар
Республика Крым|Симферополь
Луганская Народная Республика|Луганск ЛНР
Республика Марий Эл|Йошкар-Ола
Республика Мордовия|Саранск
Республика Саха (Якутия)|Якутск
Республика Северная Осетия — Алания|Владикавказ
Республика Татарстан|Казань Набережные Челны
Республика Тыва|Кызыл Тува
Удмуртская Республика|Ижевск Удмуртия
Республика Хакасия|Абакан
Чеченская Республика|Грозный Чечня
Чувашская Республика — Чувашия|Чебоксары
Алтайский край|Барнаул
Забайкальский край|Чита
Камчатский край|Петропавловск-Камчатский Камчатка
Краснодарский край|Краснодар Сочи Кубань Новороссийск
Красноярский край|Красноярск Норильск
Пермский край|Пермь
Приморский край|Владивосток Приморье
Ставропольский край|Ставрополь Пятигорск
Хабаровский край|Хабаровск
Амурская область|Благовещенск
Архангельская область|Архангельск
Астраханская область|Астрахань
Белгородская область|Белгород
Брянская область|Брянск
Владимирская область|Владимир
Волгоградская область|Волгоград
Вологодская область|Вологда Череповец
Воронежская область|Воронеж
Запорожская область|Запорожье Мелитополь
Ивановская область|Иваново
Иркутская область|Иркутск
Калининградская область|Калининград
Калужская область|Калуга
Кемеровская область — Кузбасс|Кемерово Новокузнецк
Кировская область|Киров
Костромская область|Кострома
Курганская область|Курган
Курская область|Курск
Ленинградская область|Гатчина Выборг
Липецкая область|Липецк
Магаданская область|Магадан
Московская область|Подмосковье Красногорск Балашиха Химки Подольск Мытищи
Мурманская область|Мурманск
Нижегородская область|Нижний Новгород НН
Новгородская область|Великий Новгород
Новосибирская область|Новосибирск НСК
Омская область|Омск
Оренбургская область|Оренбург
Орловская область|Орёл
Пензенская область|Пенза
Псковская область|Псков
Ростовская область|Ростов-на-Дону Таганрог
Рязанская область|Рязань
Самарская область|Самара Тольятти
Саратовская область|Саратов
Сахалинская область|Южно-Сахалинск
Свердловская область|Екатеринбург ЕКБ Нижний Тагил
Смоленская область|Смоленск
Тамбовская область|Тамбов
Тверская область|Тверь
Томская область|Томск
Тульская область|Тула
Тюменская область|Тюмень
Ульяновская область|Ульяновск
Херсонская область|Херсон Геническ
Челябинская область|Челябинск Магнитогорск
Ярославская область|Ярославль
Москва|МСК
Санкт-Петербург|СПБ Питер
Севастополь
Еврейская автономная область|Биробиджан ЕАО
Ненецкий автономный округ|Нарьян-Мар НАО
Ханты-Мансийский автономный округ — Югра|Ханты-Мансийск Сургут ХМАО
Чукотский автономный округ|Анадырь Чукотка
Ямало-Ненецкий автономный округ|Салехард ЯНАО Новый Уренгой`;

const names = Object.fromEntries(catalog.split("\n").map((s) => s.split("|")));
const regions = Object.keys(names).sort((a, b) =>
  a
    .replace(/^Республика /, "")
    .localeCompare(b.replace(/^Республика /, ""), "ru"),
);
const norm = (s) =>
  s
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[^а-яa-z0-9]/g, "");
export { inRegion } from "./regionMatch.js";
const popular = [
  "Москва",
  "Санкт-Петербург",
  "Владивосток",
  "Волгоград",
  "Воронеж",
  "Екатеринбург",
  "Казань",
  "Калуга",
  "Краснодар",
  "Красноярск",
  "Нижний Новгород",
  "Новосибирск",
  "Ростов-на-Дону",
  "Самара",
  "Саратов",
  "Сочи",
  "Уфа",
];
const base = [...new Set([...popular, ...regions])];
const places = [...new Set([...base, ...towns.map(([name]) => name)])];
export const validRegion = (name) => places.includes(name);
export function Regions({ value, choose }) {
  const [query, type] = useState("");
  const input = useRef(),
    list = useRef();
  const q = norm(query);
  const entries = q
    ? places
        .filter((r) => norm(r).includes(q) || norm(names[r] || "").includes(q))
        .sort((a, b) => rank(a) - rank(b))
    : base.filter((r) => r !== value);
  function rank(r) {
    const label = norm(r);
    return label === q
      ? 0
      : label.startsWith(q)
        ? 1
        : label.includes(q)
          ? 2
          : 3;
  }
  const groups = q
    ? [["", entries]]
    : [
        ["Выбрано", [value]],
        ["Популярные города", entries.filter((r) => popular.includes(r))],
        ["Регионы", entries.filter((r) => !popular.includes(r))],
      ];
  function change(s) {
    type(s);
    list.current.scrollTop = 0;
    input.current.focus();
  }
  return (
    <div
      className="regionPicker"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === input.current && entries.length) {
          e.preventDefault();
          choose(q ? entries[0] : value);
        }
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          const rows = [
            input.current,
            ...list.current.querySelectorAll("button"),
          ];
          rows[
            rows.indexOf(document.activeElement) +
              (e.key === "ArrowDown" ? 1 : -1)
          ]?.focus();
        }
      }}
    >
      <div className="regionQuery">
        <Search size={20} />
        <input
          ref={input}
          autoFocus
          aria-label="Поиск региона"
          placeholder="Город или регион"
          value={query}
          onChange={(e) => change(e.target.value)}
        />
        {query && (
          <button aria-label="Очистить запрос" onClick={() => change("")}>
            <X size={18} />
          </button>
        )}
      </div>
      <div className="regionList" ref={list}>
        {!q && <Detect choose={choose} />}
        {groups.map(
          ([label, rows]) =>
            rows.length > 0 && (
              <React.Fragment key={label}>
                {label && <h3>{label}</h3>}
                {rows.map((r) => (
                  <button
                    key={r}
                    aria-pressed={r === value}
                    onClick={() => choose(r)}
                  >
                    <span>{r}</span>
                    {value === r && <Check size={20} />}
                  </button>
                ))}
              </React.Fragment>
            ),
        )}
        {!entries.length && (
          <div className="noRegions">
            <SearchX />
            <p>Город или регион не найден</p>
            <button className="soft" onClick={() => change("")}>
              Показать весь список
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
export function RegionMenu({ anchor, close, value, choose, fallback }) {
  const ref = useRef();
  React.useLayoutEffect(() => {
    const box = ref.current;
    function position() {
      const rect = anchor.getBoundingClientRect();
      const bounds = window.visualViewport;
      const h = bounds?.height || innerHeight;
      const y = bounds?.offsetTop || 0;
      const end = y + h - (innerWidth <= 700 && h >= 500 ? 82 : 12);
      const top = Math.max(y + 8, Math.min(rect.bottom + 10, end - 365));
      box.style.left =
        Math.max(
          10,
          Math.min(
            innerWidth - box.offsetWidth - 10,
            rect.right - box.offsetWidth + 45,
          ),
        ) + "px";
      box.style.top = top + "px";
      box.style.maxHeight = Math.max(140, Math.min(570, end - top)) + "px";
    }
    function exit(e) {
      if (!box.contains(e.target) && !anchor.contains(e.target)) close(null);
    }
    position();
    if (!box.contains(document.activeElement))
      box.querySelector("input").focus({ preventScroll: true });
    document.addEventListener("pointerdown", exit);
    document.addEventListener("focusin", exit);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position);
    window.visualViewport?.addEventListener("resize", position);
    return () => {
      document.removeEventListener("pointerdown", exit);
      document.removeEventListener("focusin", exit);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position);
      window.visualViewport?.removeEventListener("resize", position);
    };
  }, [anchor, close]);
  function dismiss() {
    close(null);
    requestAnimationFrame(() => {
      const target = anchor.isConnected && anchor.getClientRects().length
        ? anchor : fallback();
      target?.focus({ preventScroll: true });
    });
  }
  return (
    <div ref={ref} className="geo" role="dialog" aria-labelledby="region-title"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <div className="row">
        <h2 id="region-title">Город или регион</h2>
        <button aria-label="Закрыть" onClick={dismiss}>
          <X size={20} />
        </button>
      </div>
      <Regions
        value={value}
        choose={(r) => {
          choose(r);
          dismiss();
        }}
      />
    </div>
  );
}
