import React from "react";
import stations from "./metro.json";
import { km, coordinates } from "./workplace";
import "./commute.css";

export const MapPanel = React.lazy(() => import("./MapPanel"));
export function distance(n) {
  return n < 1
    ? Math.max(10, Math.round(n * 100) * 10) + " м"
    : n.toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " км";
}
export function Commute({ job, origin }) {
  const point = coordinates(job.point);
  if (job.format === "Удалённо" || (!job.address && !point)) return null;
  let nearest,
    limit = 10;
  if (point)
    for (const [name, a, b] of stations[job.city] || []) {
      const d = km(point, [a, b]);
      if (d < limit) {
        limit = d;
        nearest = name;
      }
    }
  return (
    <div className="commute">
      {job.address && <span>{job.address}</span>}
      {nearest && (
        <span>
          Метро {nearest} · {distance(limit)}
        </span>
      )}
      {point && origin && (
        <strong>{distance(km(origin, point))} по прямой</strong>
      )}
    </div>
  );
}
