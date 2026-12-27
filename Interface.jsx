import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { online } from "./remote";
import { ArrowRight } from "./Icons";

const focusSelector =
  'a[href],button,input:not([type="hidden"]),textarea,select,summary,[tabindex="0"],[contenteditable="true"]';

const shown = (el) =>
  el instanceof HTMLElement &&
  el.isConnected &&
  !el.closest("[inert],[hidden]") &&
  !el.matches(":disabled") &&
  el.getClientRects().length > 0 &&
  getComputedStyle(el).visibility === "visible";

export function focusContent(preferred) {
  const main = document.getElementById("content");
  const target = shown(preferred) ? preferred : main?.querySelector("h1") || main;
  if (!shown(target)) return;
  if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  return target;
}

export function usePageFocus(route, modal, completedBack) {
  const previous = useRef(route);
  const pending = useRef(false);
  useLayoutEffect(() => {
    if (previous.current !== route || completedBack.current) {
      previous.current = route;
      pending.current = true;
    }
    if (!pending.current || modal) return;
    pending.current = false;
    const back = completedBack.current;
    completedBack.current = null;
    const backLink = back?.link &&
      [...document.querySelectorAll("[data-route-link]")].find(
        (el) => el.dataset.routeLink === back.link && shown(el),
      );
    focusContent(backLink);
    if (back) window.scrollTo({ top: backLink ? back.y : 0, behavior: "instant" });
  }, [route, modal]);
}

export function useLayerFocus(modal, route, opener) {
  const originalRoute = useRef(null);
  const formerLayer = useRef(null);
  useLayoutEffect(() => {
    if (!modal) {
      const old = opener.current;
      const name = formerLayer.current;
      opener.current = null;
      formerLayer.current = null;
      const sameRoute = originalRoute.current === route;
      originalRoute.current = null;
      if (sameRoute) {
        const restore = () => {
          if (document.querySelector(".overlay,dialog[open],.chatPanel")) return;
          const preferred = name === "Профиль"
            ? document.querySelector("[data-profile-trigger]") : old;
          if (shown(preferred) && preferred !== document.body) {
            preferred.focus({ preventScroll: true });
            return;
          }
          focusContent();
        };
        // Finish the return after native alertdialog teardown and the DOM commit.
        restore();
        requestAnimationFrame(() => {
          if (name === "Профиль" || document.activeElement === document.body ||
            !document.activeElement?.isConnected) restore();
        });
      }
      return;
    }
    originalRoute.current ||= route;
    formerLayer.current = modal;
    const layer = document.querySelector(".overlay > .dialog");
    if (!layer) return;
    if (!layer.contains(document.activeElement))
      (layer.querySelector("#modal-heading") || layer).focus({ preventScroll: true });

    function trap(e) {
      if (e.key !== "Tab" || e.defaultPrevented || document.querySelector("dialog[open]"))
        return;
      const options = [...layer.querySelectorAll(focusSelector)].filter(
        (el) => shown(el) && el.tabIndex >= 0,
      );
      const index = options.indexOf(document.activeElement);
      if (!options.length || index === -1 ||
          (e.shiftKey ? index === 0 : index === options.length - 1)) {
        e.preventDefault();
        (options[e.shiftKey ? options.length - 1 : 0] || layer).focus();
      }
    }
    function contain(e) {
      if (!layer.contains(e.target) && !document.querySelector("dialog[open]"))
        layer.focus({ preventScroll: true });
    }
    document.addEventListener("keydown", trap);
    document.addEventListener("focusin", contain);
    return () => {
      document.removeEventListener("keydown", trap);
      document.removeEventListener("focusin", contain);
    };
  }, [modal, route]);
}

export function useObstructionGuard(headerRef) {
  useEffect(() => {
    let frame = 0;
    const focused = (event) => {
      const el = event.target;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (el !== document.activeElement || !shown(el) || !el.matches(":focus-visible") ||
          el.closest(".overlay,.geo,.chatDock,.notice,header,.recruitRail")) return;
        const r = el.getBoundingClientRect();
        // Keep keyboard focus clear of the actual sticky header and phone menu.
        const header = headerRef.current?.getBoundingClientRect().bottom || 0;
        const bars = [...document.querySelectorAll("header .bar nav,.hrTabs,.notice,.networkLost,.hrFoot")];
        let top = Math.max(0, header), bottom = window.innerHeight;
        for (const bar of bars) {
          if (!shown(bar) || bar.contains(el)) continue;
          const position = getComputedStyle(bar).position;
          if (position !== "fixed" && !(position === "sticky" && bar.matches(".hrFoot"))) continue;
          const b = bar.getBoundingClientRect();
          if (b.left >= r.right || b.right <= r.left) continue;
          if (b.top < innerHeight / 3) top = Math.max(top, b.bottom);
          else bottom = Math.min(bottom, b.top);
        }
        let offset = 0;
        if (r.top < top + 8) offset = r.top - top - 8;
        else if (r.bottom > bottom - 8) offset = r.bottom - bottom + 8;
        if (offset) window.scrollBy({ top: offset, behavior: "instant" });
      });
    };
    document.addEventListener("focusin", focused);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", focused);
    };
  }, [headerRef]);
}

export function Connection({ modal = false }) {
  const [lost, setLost] = useState(online && !navigator.onLine);
  useEffect(() => {
    if (!online) return;
    const down = () => setLost(true),
      up = () => {
        setLost(false);
        window.dispatchEvent(new Event("hrsync"));
      };
    window.addEventListener("offline", down);
    window.addEventListener("online", up);
    return () => {
      window.removeEventListener("offline", down);
      window.removeEventListener("online", up);
    };
  }, []);
  return (
    <div className={lost && !modal ? "networkLost" : "srOnly"}
      role="status" aria-atomic="true">
      {lost ? "Нет связи. Дождитесь подключения перед отправкой." : ""}
    </div>
  );
}
export function SearchEmpty({
  term,
  filtered,
  hasJobs,
  clear,
  clearText,
  pick,
  create,
  showHidden,
}) {
  return (
    <article className="empty searchEmpty">
      <img
        className="objectMark"
        alt=""
        width="90"
        height="90"
        src={hasJobs ? "/work.webp" : "/resume.webp"}
      />
      <h3>
        {!hasJobs
          ? "Открытых вакансий пока нет"
          : term
            ? "Нет совпадений по запросу «" + term + "»"
            : filtered
              ? "Нет вакансий с такими условиями"
              : "В этом регионе пока нет вакансий"}
      </h3>
      <p>
        {!hasJobs
          ? "Подготовьте резюме заранее, чтобы откликнуться, когда появится подходящая работа."
          : filtered
            ? "Попробуйте убрать часть фильтров или изменить город."
            : term
              ? "Попробуйте более короткое название должности или выберите другой город."
              : "Выберите другой город, чтобы расширить поиск."}
      </p>
      <div className="emptyActions">
        {!hasJobs ? (
          <button className="lime" onClick={create}>
            Создать резюме <ArrowRight size={17} />
          </button>
        ) : (
          <>
            {filtered ? (
              <button className="lime" onClick={clear}>
                Сбросить фильтры
              </button>
            ) : null}
            {term ? (
              <button className={filtered ? "soft" : "lime"} onClick={clearText}>
                Очистить запрос
              </button>
            ) : null}
            <button
              className={filtered || term ? "soft" : "lime"}
              onClick={pick}
            >
              Изменить город
            </button>
            {showHidden && (
              <button className="soft" onClick={showHidden}>
                Показать скрытые
              </button>
            )}
          </>
        )}
      </div>
    </article>
  );
}
