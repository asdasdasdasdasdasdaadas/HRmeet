import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import towns from "./towns.json";
import { coordinates } from "./workplace";
import { Commute } from "./Commute";
const centers = new Map(
  towns.map(([name, ...coords]) => [name.toLowerCase(), coords]),
);
const center = (city) =>
  centers.get(city?.trim().toLowerCase()) || centers.get("москва");
export default function MapPanel({
  items = [],
  region,
  origin,
  onOrigin,
  open,
  pick,
}) {
  const [bounds, setBounds] = useState(null);
  const handler = useRef(onOrigin);
  handler.current = onOrigin;
  const host = useRef(),
    map = useRef(),
    [selected, select] = useState(""),
    [message, notify] = useState("");
  const groups = new Map();
  for (const j of items) {
    if (j.format === "Удалённо") continue;
    const point = coordinates(j.point),
      loc = point || centers.get(j.city.toLowerCase());
    if (!loc) continue;
    const id = (point ? "pin" : "city") + loc.join(",");
    if (!groups.has(id)) groups.set(id, { loc, exact: !!point, rows: [] });
    groups.get(id).rows.push(j);
  }
  const signature = JSON.stringify([...groups.keys()].sort());
  const group = groups.get(selected);
  const visible = new Set(
    [...groups.values()]
      .filter((g) => !bounds || bounds.contains(g.loc))
      .flatMap((g) => g.rows),
  );
  const results = group?.rows || items.filter((j) => visible.has(j));
  function fit() {
    const points = [...groups.values()].map((g) => g.loc);
    select("");
    if (points.length)
      map.current.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
    else map.current.setView(center(region), 11);
    setBounds(map.current.getBounds());
  }
  useEffect(() => {
    const m = L.map(host.current, {
      scrollWheelZoom: false,
      attributionControl: true,
    }).setView(center(region), 11);
    map.current = m;
    m.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        referrerPolicy: "strict-origin-when-cross-origin",
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    ).addTo(m);
    tiles.on("tileerror", () =>
      notify("Карта не загрузилась полностью. Проверьте соединение."),
    );
    m.on("click", ({ latlng }) => {
      handler.current([latlng.lat, latlng.lng]);
      select("");
      notify("");
    });
    if (!pick) {
      m.on("moveend", () => setBounds(m.getBounds()));
      m.on("dragstart zoomstart", () => select(""));
    }
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(host.current);
    return () => {
      resize.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    if (pick && origin) map.current.setView(origin, 15);
    else fit();
  }, [signature, region]);
  useEffect(() => {
    const m = map.current,
      layer = L.layerGroup().addTo(m);
    if (origin)
      L.marker(origin, {
        icon: L.divIcon({ className: "workOrigin", iconSize: [19, 19] }),
        title: pick ? "Место работы" : "Точка отсчёта",
      }).addTo(layer);
    for (const [id, g] of groups) {
      const label = g.exact
        ? g.rows[0].title
        : g.rows[0].city + " · указан только город";
      const marker = L.marker(g.loc, {
        title: label,
        icon: L.divIcon({
          className:
            "workPin" +
            (selected === id ? " chosen" : "") +
            (!g.exact ? " approx" : ""),
          html: String(g.rows.length),
          iconSize: [38, 38],
        }),
      }).addTo(layer);
      marker
        .getElement()
        .setAttribute("aria-label", label + " · " + g.rows.length);
      marker.on("click", () => {
        select(id === selected ? "" : id);
        m.panTo(g.loc);
      });
    }
    return () => layer.remove();
  }, [items, origin, selected]);
  function locate() {
    const fail = () =>
      notify("Местоположение недоступно. Выберите точку на карте.");
    if (!navigator.geolocation) return fail();
    notify("Определяем местоположение…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!host.current) return;
        const p = [coords.latitude, coords.longitude];
        onOrigin(p);
        notify("");
        select("");
        const points = [...groups.values()].map((g) => g.loc);
        if (points.length)
          map.current.fitBounds([...points, p], {
            padding: [32, 32],
            maxZoom: 15,
          });
        else map.current.panTo(p);
      },
      fail,
      { timeout: 9000 },
    );
  }
  return (
    <div className="workMap">
      {!pick && (
        <div className="mapTools">
          <button type="button" className="soft" onClick={locate}>
            Моё местоположение
          </button>
          {origin && (
            <button type="button" onClick={() => onOrigin(null)}>
              Убрать точку
            </button>
          )}
        </div>
      )}
      <p>
        {pick
          ? "Нажмите на карту, чтобы отметить место работы."
          : "Нажмите на карту, чтобы задать точку отсчёта. Расстояния указаны по прямой."}
      </p>
      <div ref={host} className="mapSurface" aria-label="Карта вакансий" />
      <small role="status">{message}</small>
      {!pick && (
        <>
          <div className="mapTools">
            <strong>
              {group ? "В выбранной точке" : "На карте"} · {results.length}
            </strong>
            {groups.size > 0 && <button onClick={fit}>Все точки</button>}
          </div>
          {[...groups.values()].some((g) => !g.exact) && (
            <p>
              Серые отметки показывают центр города. Адрес работы может
              отличаться.
            </p>
          )}
          {items.length > 0 && !results.length && (
            <p>
              {groups.size
                ? "В этой области нет вакансий. Измените масштаб или нажмите «Все точки»."
                : "У этих вакансий нет места работы на карте. Перейдите к списку."}
            </p>
          )}
          {results.map((j) => (
            <button className="mapJob" key={j.id} onClick={() => open(j.id)}>
              <strong>{j.title}</strong>
              <span>
                {j.company} · {j.city} ·{" "}
                {(j.min * 1000).toLocaleString("ru-RU")} ₽
                {j.min !== j.max ? " и выше" : ""}
              </span>
              <Commute job={j} origin={origin} />
            </button>
          ))}
        </>
      )}
    </div>
  );
}
