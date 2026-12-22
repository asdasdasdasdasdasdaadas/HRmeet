import React, { useEffect, useState, useRef } from "react";
import { NavigationArrowIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import towns from "./towns.json";
import { MapPin } from "./Icons";

// City centres from pensnarik/russian-cities, derived from Wikipedia.
// No browser coordinates are sent to a geocoder or retained in storage.
const zones = {
  Kaliningrad: "Калининград",
  Moscow: "Москва",
  Kirov: "Киров",
  Volgograd: "Волгоград",
  Astrakhan: "Астрахань",
  Saratov: "Саратов",
  Ulyanovsk: "Ульяновск",
  Samara: "Самара",
  Yekaterinburg: "Екатеринбург",
  Omsk: "Омск",
  Novosibirsk: "Новосибирск",
  Barnaul: "Барнаул",
  Tomsk: "Томск",
  Novokuznetsk: "Новокузнецк",
  Krasnoyarsk: "Красноярск",
  Irkutsk: "Иркутск",
  Chita: "Чита",
  Yakutsk: "Якутск",
  Vladivostok: "Владивосток",
  Magadan: "Магадан",
  Sakhalin: "Южно-Сахалинск",
  Kamchatka: "Петропавловск-Камчатский",
  Anadyr: "Анадырь",
};
function estimate() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone?.split("/")[1];
  return zones[zone]
    ? { name: zones[zone], source: "По часовому поясу" }
    : { name: "Москва", source: "Город по умолчанию" };
}
function nearest({ latitude, longitude, accuracy }) {
  if (!Number.isFinite(accuracy) || accuracy > 30000) return null;
  const rad = Math.PI / 180;
  let best = 40,
    result;
  for (const [name, lat, lon] of towns) {
    const h =
      Math.sin(((lat - latitude) * rad) / 2) ** 2 +
      Math.cos(lat * rad) *
        Math.cos(latitude * rad) *
        Math.sin(((lon - longitude) * rad) / 2) ** 2;
    const distance = 12742 * Math.asin(Math.sqrt(h));
    if (distance < best) {
      best = distance;
      result = name;
    }
  }
  return result;
}
function locate(ok, fail) {
  if (!navigator.geolocation) {
    fail("Геолокация недоступна. Выберите город вручную.");
    return;
  }
  try {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const name = nearest(coords);
        if (name) ok(name);
        else
          fail(
            "Не удалось определить город достаточно точно. Выберите его из списка.",
          );
      },
      (e) =>
        fail(
          e.code === 1
            ? "Доступ к геолокации закрыт. Разрешите его в браузере или выберите город вручную."
            : e.code === 3
              ? "Время ожидания истекло. Повторите попытку или выберите город."
              : "Нет данных о местоположении. Выберите город вручную.",
        ),
      { maximumAge: 300000, timeout: 8500, enableHighAccuracy: false },
    );
  } catch {
    fail("Геолокация недоступна. Выберите город вручную.");
  }
}
export function useEstimate(account, enabled) {
  const [guess, set] = useState(estimate);
  useEffect(() => {
    let active = true;
    set(estimate());
    if (account && enabled && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((p) => {
          if (active && p.state === "granted")
            locate(
              (name) => {
                if (active) set({ name, source: "По геолокации браузера" });
              },
              () => {},
            );
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [account, enabled]);
  return guess;
}
export function LocationHint({ guess, choose, pick }) {
  return (
    <div className="locationHint">
      <div aria-live="polite">
        <MapPin size={20} />
        <span>
          <strong>Ваш город — {guess.name}?</strong>
          <small>{guess.source}</small>
        </span>
      </div>
      <div>
        <button className="confirmPlace" onClick={() => choose(guess.name)}>
          Да, верно
        </button>
        <button onClick={pick}>Изменить</button>
      </div>
    </div>
  );
}
export function Detect({ choose }) {
  const [result, set] = useState({});
  const current = useRef(0);
  useEffect(
    () => () => {
      current.current++;
    },
    [],
  );
  function request() {
    if (result.pending) {
      current.current++;
      set({});
      return;
    }
    const id = ++current.current;
    set({ pending: true });
    const finish = (state) => {
      if (id === current.current) set(state);
    };
    locate(
      (name) => finish({ name }),
      (error) => finish({ error }),
    );
  }
  return (
    <div className="detect">
      {result.name ? (
        <div className="detected">
          <span role="status">
            Ближайший город — <b>{result.name}</b>
          </span>
          <div>
            <button
              className="confirmPlace"
              onClick={() => choose(result.name)}
            >
              Выбрать
            </button>
            <button onClick={() => set({})}>Другой город</button>
          </div>
        </div>
      ) : (
        <>
          <button
            className="locate"
            aria-busy={!!result.pending}
            onClick={request}
          >
            {result.pending ? (
              <SpinnerGapIcon size={19} />
            ) : (
              <NavigationArrowIcon size={19} />
            )}
            {result.pending
              ? "Определяем… Отменить"
              : result.error
                ? "Повторить попытку"
                : "Определить точнее"}
          </button>
          <small role="status">
            {result.error || "По геолокации браузера. Координаты не сохраняем."}
          </small>
        </>
      )}
    </div>
  );
}
