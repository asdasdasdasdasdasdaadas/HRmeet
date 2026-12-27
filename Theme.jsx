import React, { useSyncExternalStore } from "react";
import {
  SunIcon,
  MoonIcon,
  DesktopIcon,
  CheckIcon,
} from "@phosphor-icons/react";

const options = [
  ["light", "Светлая", SunIcon],
  ["dark", "Тёмная", MoonIcon],
  ["system", "Как в системе", DesktopIcon],
];
const preference = () => document.documentElement.dataset.preference;
function subscribe(fn) {
  window.addEventListener("themechange", fn);
  return () => window.removeEventListener("themechange", fn);
}
export default function Theme() {
  const value = useSyncExternalStore(subscribe, preference);
  return (
    <section className="appearance">
      <h3 id="appearance-title">Тема сайта</h3>
      <div role="group" aria-labelledby="appearance-title">
        {options.map(([key, title, Icon]) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === value}
            onClick={() => window.applyTheme(key)}
          >
            <Icon size={22} aria-hidden="true" />
            {title}
            {key === value && (
              <CheckIcon size={20} weight="bold" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      <p>Выбор сохраняется в этом браузере.</p>
    </section>
  );
}
