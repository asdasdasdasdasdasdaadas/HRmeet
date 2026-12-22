import React, { useSyncExternalStore } from "react";
import { SunIcon, MoonIcon, DesktopIcon } from "@phosphor-icons/react";
const options = [
  ["system", "Как в системе", DesktopIcon],
  ["light", "Светлая", SunIcon],
  ["dark", "Тёмная", MoonIcon],
];
const root = document.documentElement;
const preference = () => root.dataset.preference;
function subscribe(fn) {
  window.addEventListener("themechange", fn);
  return () => window.removeEventListener("themechange", fn);
}
function select(mode) {
  try {
    localStorage.setItem("hrmeet-theme", mode);
  } catch {}
  window.applyTheme(mode);
}
export default function Theme({ compact = false }) {
  const value = useSyncExternalStore(subscribe, preference);
  if (compact) {
    const index = options.findIndex(([key]) => key === value);
    const [, title, Icon] = options[index],
      [next, label] = options[(index + 1) % options.length];
    const hint = "Тема «" + title + "». Переключить на «" + label + "»";
    return (
      <button
        className="themeCycle"
        aria-label={hint}
        title={hint}
        onClick={() => select(next)}
      >
        <Icon size={21} />
      </button>
    );
  }
  return (
    <div className="themeChooser" onClick={(e) => e.stopPropagation()}>
      <span>Тема</span>
      <div role="group" aria-label="Оформление">
        {options.map(([key, title, Icon]) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === value}
            aria-label={title}
            title={title}
            onClick={() => select(key)}
          >
            <Icon size={19} />
          </button>
        ))}
      </div>
    </div>
  );
}
