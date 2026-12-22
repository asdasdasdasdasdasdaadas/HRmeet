import React, { useId, useRef, useState } from "react";
import { BriefcaseBusiness, Plus } from "./Icons";
import { uniqueSkills } from "./resumeCatalog";

export function ResumeSuggest({
  name,
  value,
  label,
  placeholder,
  change,
  catalog,
  suggested,
  invalid,
  errorId,
}) {
  const title = name === "title";
  const id = useId();
  const [expanded, show] = useState(false);
  const [active, highlight] = useState(-1);
  const input = useRef(null);
  const list = useRef(null);
  const chunks = value.split(/[,;\n]/);
  const query = title ? value : chunks.pop().trim();
  const existing = chunks.map((s) => s.trim());
  const options = (
    !expanded
      ? []
      : title
        ? catalog.titles(query)
        : query
          ? catalog
              .skills(query, suggested)
              .filter(
                (s) =>
                  !existing.some((v) => v.toLowerCase() === s.toLowerCase()),
              )
          : []
  ).slice(0, 8);
  const open = options.length > 0;
  React.useLayoutEffect(() => {
    if (active >= 0)
      list.current?.children[active]?.scrollIntoView({ block: "nearest" });
    else if (list.current) list.current.scrollTop = 0;
  }, [active, value]);
  React.useEffect(() => {
    if (!open) return;
    const keepVisible = () => {
      const rect = input.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const bottom = viewport
        ? viewport.height + viewport.offsetTop
        : window.innerHeight;
      const room = bottom - rect.bottom;
      if (room < 180 && rect.top > 130)
        window.scrollBy({
          top: Math.min(rect.top - 110, 210 - room),
          behavior: "instant",
        });
    };
    keepVisible();
    window.visualViewport?.addEventListener("resize", keepVisible);
    return () =>
      window.visualViewport?.removeEventListener("resize", keepVisible);
  }, [open]);
  function close() {
    show(false);
    highlight(-1);
  }
  function choose(option) {
    input.current.focus({ preventScroll: true });
    change(
      title ? option : uniqueSkills([...existing, option]).join(", ") + ", ",
    );
    close();
  }
  function keyboard(e) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape" && expanded) {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      choose(options[active]);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (!expanded) {
      show(true);
      e.preventDefault();
      return;
    }
    if (!open) return;
    e.preventDefault();
    highlight(
      e.key === "ArrowDown"
        ? (active + 1) % options.length
        : active <= 0
          ? options.length - 1
          : active - 1,
    );
  }
  return (
    <div className="cvField resumeSuggest">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={input}
        role="combobox"
        name={name}
        required
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={title ? 256 : 5000}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? id + "-list" : undefined}
        aria-activedescendant={
          open && active >= 0 ? id + "-" + active : undefined
        }
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        onFocus={() => show(title)}
        onClick={() => show(title || !!query)}
        onChange={(e) => {
          change(e.target.value);
          highlight(-1);
          show(true);
        }}
        onBlur={close}
        onKeyDown={keyboard}
      />
      {open && (
        <div
          className="resumeOptions"
          role="listbox"
          id={id + "-list"}
          ref={list}
          aria-label={title ? "Подсказки по должности" : "Подсказки по навыкам"}
          onMouseDown={(e) => e.preventDefault()}
        >
          {options.map((option, i) => (
            <div
              key={option}
              role="option"
              aria-selected={i === active}
              id={id + "-" + i}
              onMouseMove={() => highlight(i)}
              onClick={() => choose(option)}
            >
              {title ? <BriefcaseBusiness size={18} /> : <Plus size={18} />}
              <span>{option}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
