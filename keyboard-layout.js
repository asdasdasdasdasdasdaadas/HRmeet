// Keep focus usable inside scrolling controls and the non-modal chat dock.
const lanes = ".strip > .shortcuts, .jobTabs, .regionList, .filterScroll";
let revealFrame = 0;

function delta(start, end, near, far) {
  if (end - start > far - near) return start - near;
  if (start < near) return start - near;
  if (end > far) return end - far;
  return 0;
}

function revealFocus(event) {
  const target = event.target;
  cancelAnimationFrame(revealFrame);
  if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return;
  const lane = target.closest(lanes);
  if (!lane || lane === target) return;
  revealFrame = requestAnimationFrame(() => {
    if (document.activeElement !== target || !lane.contains(target)) return;
    const rect = target.getBoundingClientRect();
    const area = lane.getBoundingClientRect();
    const left = area.left + lane.clientLeft, top = area.top + lane.clientTop;
    const horizontal = lane.scrollWidth > lane.clientWidth + 1;
    const vertical = lane.scrollHeight > lane.clientHeight + 1;
    const nudgeX = horizontal ? delta(rect.left, rect.right, left, left + lane.clientWidth) : 0;
    const nudgeY = vertical ? delta(rect.top, rect.bottom, top, top + lane.clientHeight) : 0;
    if (nudgeX || nudgeY)
      lane.scrollBy({ left: Math.sign(nudgeX) * Math.ceil(Math.abs(nudgeX)), top: Math.sign(nudgeY) * Math.ceil(Math.abs(nudgeY)), behavior: "instant" });
  });
}

if (typeof document !== "undefined") document.addEventListener("focusin", revealFocus);

function covers(pane, target) {
  const p = pane.getBoundingClientRect(), t = target.getBoundingClientRect();
  const x = Math.max(0, p.left, t.left), y = Math.max(0, p.top, t.top);
  const w = Math.min(innerWidth, p.right, t.right) - x, h = Math.min(innerHeight, p.bottom, t.bottom) - y;
  if (w <= 1 || h <= 1) return false;
  return [0.25, 0.5, 0.75].some(ratio =>
    pane.contains(document.elementFromPoint(x + w * ratio, y + h * ratio))
  );
}

export function observeChatFocus(getDock, collapse) {
  let frame = 0;
  function onFocus(event) {
    cancelAnimationFrame(frame);
    const target = event.target;
    const dock = getDock();
    if (!dock || !(target instanceof HTMLElement) || dock.contains(target) || !target.matches(":focus-visible")) return;
    frame = requestAnimationFrame(() => {
      if (document.activeElement !== target) return;
      const pane = dock.querySelector(".chatPanel");
      if (pane && covers(pane, target)) collapse();
    });
  }
  document.addEventListener("focusin", onFocus);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("focusin", onFocus);
  };
}

/* Escape and the close button have an explicit return target. At short heights
   the launcher is hidden until the panel unmounts: focus it after that commit. */
export function restoreChatLauncher(getLauncher) {
  const prior = document.activeElement;
  function restore() {
    const node = getLauncher(), active = document.activeElement;
    if (!node?.isConnected || node.closest("[hidden],[inert]") ||
        (active !== prior && active !== document.body && active !== node)) return;
    if (!node.getClientRects().length || getComputedStyle(node).visibility !== "visible") return false;
    node.focus({ preventScroll: true });
    return document.activeElement === node;
  }
  requestAnimationFrame(() => {
    if (restore() === false) requestAnimationFrame(restore);
  });
}

