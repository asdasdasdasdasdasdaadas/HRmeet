import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useId,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  X,
  TriangleAlert,
  CircleAlert,
  Undo2,
} from "./Icons";

export function Select({
  value,
  onChange,
  list,
  label,
  icon,
  className = "select",
  render = String,
  disabled = false,
}) {
  const [index, focus] = useState(-1),
    button = useRef(),
    box = useRef(),
    id = useId();
  const open = index >= 0,
    selected = Math.max(0, list.indexOf(value));
  function pick(i) {
    focus(-1);
    button.current.focus({ preventScroll: true });
    onChange(list[i]);
  }
  usePlacement(open, button, box, focus);
  useLayoutEffect(() => {
    if (open) box.current.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);
  function keys(e) {
    const k = e.key;
    if (k === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      focus(-1);
      return;
    }
    if (k === "Enter" || k === " ") {
      e.preventDefault();
      open ? pick(index) : focus(selected);
      return;
    }
    if (["Home", "End", "ArrowUp", "ArrowDown"].includes(k)) {
      e.preventDefault();
      focus(
        k === "Home"
          ? 0
          : k === "End"
            ? list.length - 1
            : !open
              ? selected
              : (index + (k === "ArrowDown" ? 1 : -1) + list.length) %
                list.length,
      );
    }
  }
  return (
    <>
      <button
        type="button"
        ref={button}
        className={"choiceButton " + className}
        role="combobox"
        aria-label={label}
        aria-describedby={id + "-value"}
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        aria-activedescendant={open ? id + index : undefined}
        disabled={disabled || list.length === 1}
        onClick={() => focus(open ? -1 : selected)}
        onBlur={() => focus(-1)}
        onKeyDown={keys}
      >
        {icon}
        <span id={id + "-value"}>{render(value)}</span>
        {list.length > 1 && <ChevronDown size={16} />}
      </button>
      {open &&
        createPortal(
          <div
            ref={box}
            id={id}
            role="listbox"
            aria-label={label}
            className="choiceList"
            onMouseDown={(e) => e.preventDefault()}
          >
            {list.map((item, i) => (
              <div
                key={i}
                id={id + i}
                role="option"
                aria-selected={item === value}
                className={index === i ? "pointed" : ""}
                onClick={() => pick(i)}
              >
                <span>{render(item)}</span>
                {item === value && <Check size={17} />}
              </div>
            ))}
          </div>,
          button.current?.closest(".overlay > .dialog") || document.body,
        )}
    </>
  );
}

export function useFeedback() {
  const [notice, set] = useState(null),
    [prompt, ask] = useState(null);
  const serial = useRef(0);
  function say(text, undo, tone = "success", actionLabel) {
    const origin = document.querySelector(".overlay > .dialog")?.dataset.activeModal;
    set(text ? { text, undo, tone, actionLabel, origin, id: ++serial.current } : null);
  }
  function confirmAction(title, detail, action, accept) {
    ask({ title, detail, action, accept });
  }
  return {
    say,
    confirmAction,
    feedback: (modal) => {
      const slot = modal && notice?.origin === modal &&
        document.getElementById("modal-notice-slot");
      const toast = notice && (
        <Toast key={notice.id} {...notice} close={() => set(null)} inline={!!slot} />
      );
      return (
      <>
        <div className="srOnly" role="status" aria-atomic="true">
          {notice?.tone !== "error" && notice?.text}
        </div>
        <div className="srOnly" role="alert" aria-atomic="true">
          {notice?.tone === "error" && notice.text}
        </div>
        {slot ? createPortal(toast, slot) : !modal ? toast : null}
        {prompt && <Confirm {...prompt} close={() => ask(null)} />}
      </>
      );
    },
  };
}
function Toast({ text, undo, tone, close, actionLabel, inline }) {
  const ref = useRef();
  const error = tone === "error";
  const persistent = !!undo || error;
  useEffect(() => {
    if (persistent) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const timer = setTimeout(close, 5000);
      return () => clearTimeout(timer);
    }
    const animation = ref.current.animate(
      [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      { duration: 5000, fill: "forwards" },
    );
    animation.onfinish = close;
    return () => animation.cancel();
  }, []);
  const pause = () => ref.current?.getAnimations()[0]?.pause();
  const resume = (e) => {
    if (!e.currentTarget.matches(":hover,:focus-within"))
      ref.current?.getAnimations()[0]?.play();
  };
  return (
    <div
      className={"notice " + tone + (inline ? " noticeInline" : "")}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      {error ? <CircleAlert size={20} /> : <Check size={18} />}
      <span aria-hidden="true">{text}</span>
      {undo && (
        <button
          onClick={() => {
            close();
            undo();
            requestAnimationFrame(() => {
              if (document.activeElement === document.body)
                document.querySelector("#content h1, #content")?.focus({ preventScroll: true });
            });
          }}
        >
          {actionLabel || (
            <>
              <Undo2 size={16} />
              Отменить
            </>
          )}
        </button>
      )}
      <button aria-label="Закрыть уведомление" onClick={() => {
        close();
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) {
            const target = document.querySelector("#content h1, #content");
            if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
          }
        });
      }}>
        <X size={17} />
      </button>
      {!persistent && <i ref={ref} aria-hidden="true" />}
    </div>
  );
}
function Confirm({ title, detail, action, accept, close }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const node = ref.current;
    node.showModal();
    node.querySelector("button").focus();
    return () => {
      if (node.open) node.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-detail"
      className="question"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <TriangleAlert size={24} />
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-detail">{detail}</p>
        <div>
          <button className="soft" onClick={close}>
            Отмена
          </button>
          <button
            className="acceptRisk"
            onClick={() => {
              close();
              accept();
            }}
          >
            {action}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function usePlacement(open, button, box, focus) {
  useLayoutEffect(() => {
    if (!open) return;
    function position() {
      const el = box.current,
        r = button.current.getBoundingClientRect();
      const v = window.visualViewport,
        w = v?.width || innerWidth,
        top = v?.offsetTop || 0,
        bottom = top + (v?.height || innerHeight);
      if (r.bottom < top || r.top > bottom) return focus(-1);
      const width = Math.min(w - 20, Math.max(244, r.width));
      const below = bottom - r.bottom - 16,
        above = r.top - top - 16;
      const up = below < Math.min(el.scrollHeight + 2, 310) && above > below;
      Object.assign(el.style, {
        width: width + "px",
        left: Math.max(10, Math.min(w - width - 10, r.right - width)) + "px",
        maxHeight: Math.max(70, Math.min(310, up ? above : below)) + "px",
        transformOrigin: up ? "bottom" : "top",
      });
      el.style.top = (up ? r.top - 6 - el.offsetHeight : r.bottom + 6) + "px";
    }
    function outside(e) {
      if (!button.current.contains(e.target) && !box.current.contains(e.target))
        focus(-1);
    }
    position();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("resize", position);
    };
  }, [open]);
}

export function ActionMenu({ children, icon }) {
  const [index, focus] = useState(-1),
    button = useRef(),
    box = useRef(),
    id = useId();
  const open = index >= 0;
  usePlacement(open, button, box, focus);
  useLayoutEffect(() => {
    if (open) box.current.children[index]?.focus({ preventScroll: true });
  }, [index]);
  function close() {
    focus(-1);
    button.current?.focus({ preventScroll: true });
  }
  function keys(e) {
    const key = e.key;
    if (key === "Escape" || key === "Tab") {
      close();
      if (key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
    e.preventDefault();
    const rows = Array.from(box.current.children),
      n = rows.indexOf(document.activeElement);
    focus(
      key === "Home"
        ? 0
        : key === "End"
          ? rows.length - 1
          : (n + rows.length + (key === "ArrowDown" ? 1 : -1)) % rows.length,
    );
  }
  return (
    <>
      <button
        aria-label="Ещё"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => focus(open ? -1 : 0)}
        ref={button}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            focus(0);
          }
        }}
      >
        {icon}
      </button>
      {open &&
        createPortal(
          <div
            className="choiceList jobMenu"
            id={id}
            role="menu"
            aria-label="Действия с вакансией"
            ref={box}
            onKeyDown={keys}
            onClick={(e) => {
              e.stopPropagation();
              if (e.target.closest("button,a")) close();
            }}
          >
            {React.Children.map(children, (child) =>
              React.cloneElement(child, { role: "menuitem", tabIndex: -1 }),
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
