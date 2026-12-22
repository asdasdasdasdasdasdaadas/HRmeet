import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "./Icons";

export function Strip({ children, label, active, className = "", tabs }) {
  const local = useRef(null),
    ref = tabs || local;
  const [edges, setEdges] = useState(0);
  useEffect(() => {
    const row = ref.current;
    const measure = () =>
      setEdges(
        (row.scrollLeft > 2 ? 1 : 0) +
          (row.scrollWidth - row.clientWidth - row.scrollLeft > 2 ? 2 : 0),
      );
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    row.addEventListener("scroll", measure);
    measure();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, [children]);
  useEffect(() => {
    const row = ref.current,
      el = row.querySelector("[aria-pressed=true]");
    if (active && el)
      row.scrollLeft = el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
  }, [active]);
  const move = (dir) =>
    ref.current.scrollBy({ left: dir * ref.current.clientWidth * 0.68 });
  return (
    <div className={"strip " + className} role="group" aria-label={label}>
      <div className="shortcuts" ref={ref}>
        {children}
      </div>
      {!!(edges & 1) && (
        <button
          className="slide prev"
          aria-label="Прокрутить влево"
          onClick={() => move(-1)}
        >
          <ChevronLeft size={17} />
        </button>
      )}
      {!!(edges & 2) && (
        <button
          className="slide next"
          aria-label="Прокрутить вправо"
          onClick={() => move(1)}
        >
          <ChevronRight size={17} />
        </button>
      )}
    </div>
  );
}
