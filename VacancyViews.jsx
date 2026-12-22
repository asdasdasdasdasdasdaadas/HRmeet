import { online, remote, api } from "./remote";
import { readJSON } from "./browserData";
import React from "react";
import { Eye, ChevronDown } from "./Icons";
import "./vacancyViews.css";

// Counts page openings, not people. Keep only the last 30 local calendar days.
const bucket = "hrmeet-vacancy-views";
const day = 86400000;
function today() {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / day;
}
function read() {
  if (online) return remote.views || {};
  return readJSON(localStorage, bucket, {});
}
export function recordView(id) {
  if (online) {
    api("view", { job: id }).catch(() => {});
    return;
  }
  const data = read(),
    now = today();
  for (const date in data) if (+date <= now - 30) delete data[date];
  const counts = (data[now] ??= {});
  counts[id] = (counts[id] || 0) + 1;
  localStorage.setItem(bucket, JSON.stringify(data));
}
export function useViews() {
  const [data, set] = React.useState(read);
  React.useEffect(() => {
    const sync = (e) => {
      if (!e.key || e.key === bucket) set(read());
    };
    if (online) {
      window.addEventListener("hrviews", sync);
      return () => window.removeEventListener("hrviews", sync);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const now = today();
  return (ids) =>
    Array.from({ length: 30 }, (_, i) =>
      ids.reduce((n, id) => n + (data[now - i]?.[id] || 0), 0),
    );
}
const sum = (values, n) => values.slice(0, n).reduce((a, b) => a + b, 0);
const number = (n) => n.toLocaleString("ru-RU");
export function ViewStats({ series }) {
  return (
    <div className="viewStats">
      {[
        [1, "Сегодня"],
        [7, "За 7 дней"],
        [30, "За 30 дней"],
      ].map(([n, label]) => (
        <div key={n}>
          <small>{label}</small>
          <strong>{number(sum(series, n))}</strong>
        </div>
      ))}
      <small>
        Открытия страницы гостями и соискателями за период. Повторные открытия
        учитываются.
      </small>
    </div>
  );
}
export function ViewToggle({ series, expanded, onClick }) {
  return (
    <button
      className="viewToggle"
      aria-label={"Просмотры за 30 дней · " + sum(series, 30)}
      onClick={onClick}
      aria-expanded={expanded}
    >
      <Eye size={18} />
      <span>Просмотры за 30 дней</span>
      <strong>{number(sum(series, 30))}</strong>
      <ChevronDown size={16} />
    </button>
  );
}
import { DotsThreeIcon } from "@phosphor-icons/react";
export function JobMenu({ name, children }) {
  const id = React.useId(),
    anchor = React.useRef(null);
  return (
    <>
      <button
        className="jobMore"
        aria-label={"Действия · " + name}
        popoverTarget={id}
        ref={anchor}
      >
        <DotsThreeIcon size={25} weight="bold" />
      </button>
      <div
        id={id}
        popover="auto"
        className="jobPopover"
        onToggle={(e) => {
          if (e.newState !== "open") return;
          const box = e.currentTarget,
            r = anchor.current.getBoundingClientRect();
          box.style.left = Math.max(8, r.right - box.offsetWidth) + "px";
          box.style.top =
            (r.bottom + box.offsetHeight + 12 > window.innerHeight
              ? r.top - box.offsetHeight - 6
              : r.bottom + 6) + "px";
        }}
        onClick={(e) => {
          if (e.target.closest("button")) e.currentTarget.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}
