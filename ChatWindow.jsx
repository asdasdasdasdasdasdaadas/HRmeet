import React, { useState, useRef, useLayoutEffect } from "react";
import { Maximize2, Minimize2, RotateCcw } from "./Icons";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function limits() {
  const right = document.documentElement.clientWidth - 8,
    bottom = window.innerHeight - 8;
  return {
    right,
    bottom,
    minW: Math.min(300, right - 8),
    minH: Math.min(310, bottom - 8),
  };
}
function fit(rect) {
  const { right, bottom, minW, minH } = limits();
  const width = clamp(rect.width, minW, right - 8),
    height = clamp(rect.height, minH, bottom - 8);
  return {
    width,
    height,
    left: clamp(rect.left, 8, right - width),
    top: clamp(rect.top, 8, bottom - height),
  };
}
function change(rect, edge, x, y) {
  if (!edge) return fit({ ...rect, left: rect.left + x, top: rect.top + y });
  const { right, bottom, minW, minH } = limits();
  let { left, top, width, height } = rect;
  const endX = left + width,
    endY = top + height;
  if (edge.includes("w")) left = clamp(left + x, 8, endX - minW);
  if (edge.includes("n")) top = clamp(top + y, 8, endY - minH);
  width = edge.includes("e")
    ? clamp(width + x, minW, right - left)
    : endX - left;
  height = edge.includes("s")
    ? clamp(height + y, minH, bottom - top)
    : endY - top;
  return fit({ left, top, width, height });
}

export function useChatWindow(visible) {
  const [rect, place] = useState(null),
    [full, expand] = useState(false);
  const panel = useRef(null),
    drag = useRef(null);
  useLayoutEffect(() => {
    function resize() {
      place((old) => old && fit(old));
    }
    resize();
    window.addEventListener("resize", resize);
    return () => {
      drag.current = null;
      window.removeEventListener("resize", resize);
    };
  }, [visible]);
  function bounds() {
    const el = panel.current;
    const { left, top } = el.getBoundingClientRect();
    return { left, top, width: el.offsetWidth, height: el.offsetHeight };
  }
  function start(e, edge = "") {
    if (
      full ||
      !e.isPrimary ||
      e.button !== 0 ||
      e.target.closest("button,.lifted")
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      edge,
      rect: bounds(),
    };
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    place(change(d.rect, d.edge, e.clientX - d.x, e.clientY - d.y));
  }
  function keys(e) {
    if (full || e.target !== e.currentTarget) return;
    const delta = {
      ArrowUp: [0, -16],
      ArrowDown: [0, 16],
      ArrowLeft: [-16, 0],
      ArrowRight: [16, 0],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    place(change(bounds(), e.shiftKey ? "se" : "", ...delta));
  }
  const label = full ? "Восстановить размер" : "Развернуть чат";
  return {
    panelProps: {
      ref: panel,
      style: full
        ? { inset: 8, width: "auto", height: "auto", position: "fixed" }
        : rect
          ? { ...rect, right: "auto", bottom: "auto", position: "fixed" }
          : undefined,
      onPointerMove: move,
      onLostPointerCapture: () => {
        drag.current = null;
      },
    },
    topProps: {
      onPointerDown: (e) => start(e),
      tabIndex: 0,
      onKeyDown: keys,
      title:
        "Перетащите окно или используйте стрелки. Shift + стрелки меняют размер",
      onDoubleClick: (e) => {
        if (!e.target.closest("button")) expand(!full);
      },
    },
    controls: (
      <div className="windowControls">
        {rect && !full && (
          <button
            aria-label="Вернуть чат в угол"
            title="Вернуть чат в угол"
            onClick={() => place(null)}
          >
            <RotateCcw size={16} />
          </button>
        )}
        <button aria-label={label} title={label} onClick={() => expand(!full)}>
          {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
      </div>
    ),
    handles:
      !full &&
      ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((edge) => (
        <span
          key={edge}
          aria-hidden="true"
          className={"chatEdge edge-" + edge}
          style={{ cursor: edge + "-resize" }}
          onPointerDown={(e) => start(e, edge)}
        />
      )),
  };
}
