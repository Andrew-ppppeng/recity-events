import { useEffect, useRef, useState } from "react";

export type PanelSize = "peek" | "normal" | "expanded";
const mobile =
  "(max-width:760px), (max-width:960px) and (orientation:portrait)";

export function useActivityPanel() {
  const panel = useRef<HTMLElement>(null);
  const [size, setSize] = useState<PanelSize>("normal");
  const compact = size === "peek";
  const expanded = size === "expanded";
  const expand = (open: boolean) => setSize(open ? "expanded" : "normal");

  useEffect(() => {
    const el = panel.current!;
    const media = matchMedia(mobile);
    let gesture:
      | {
          x: number;
          y: number;
          height: number;
          scroll: Element | null;
          dy: number;
          dragging: boolean;
        }
      | undefined;
    function cancel() {
      gesture = undefined;
      el.style.removeProperty("--drag-height");
      el.classList.remove("dragging");
    }
    function start(e: TouchEvent | PointerEvent) {
      cancel();
      const target = e.target as Element;
      if (
        !media.matches ||
        ("touches" in e && e.touches.length !== 1) ||
        target.closest("input:focus, .popup, textarea, select")
      )
        return;
      const { clientX: x, clientY: y } = "touches" in e ? e.touches[0] : e;
      gesture = {
        x,
        y,
        height: el.getBoundingClientRect().height,
        scroll: target.closest(".rows,.sheet"),
        dy: 0,
        dragging: false,
      };
    }
    function move(e: TouchEvent | PointerEvent) {
      const g = gesture;
      if (!g || ("touches" in e && e.touches.length !== 1)) return;
      const point = "touches" in e ? e.touches[0] : e;
      const dy = point.clientY - g.y;
      if (!g.dragging) {
        if (Math.abs(dy) < 6) return;
        // Leave horizontal movement and scrolling within a long list to the browser.
        if (
          Math.abs(point.clientX - g.x) > Math.abs(dy) ||
          (dy < 0 && expanded) ||
          (dy > 0 && (compact || (g.scroll?.scrollTop ?? 0) > 1))
        )
          return cancel();
        g.dragging = true;
        el.classList.add("dragging");
      }
      if (e.cancelable) e.preventDefault();
      g.dy = dy;
      el.style.setProperty("--drag-height", g.height - dy + "px");
    }
    function finish() {
      const g = gesture;
      cancel();
      if (!g?.dragging || Math.abs(g.dy) < 28) return;
      const long = Math.abs(g.dy) > window.innerHeight * 0.34;
      if (g.dy > 0) setSize(expanded && !long ? "normal" : "peek");
      else setSize(compact && !long ? "normal" : "expanded");
    }
    function reset() {
      cancel();
      setSize("normal");
    }
    const ctl = new AbortController();
    const { signal } = ctl;
    media.addEventListener("change", reset, { signal });
    el.addEventListener("touchstart", start, { signal, passive: true });
    el.addEventListener("touchmove", move, { signal, passive: false });
    el.addEventListener("touchend", finish, { signal });
    el.addEventListener("touchcancel", cancel, { signal });
    const grip = el.querySelector<HTMLButtonElement>(".panel-grip")!;
    grip.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType === "touch" || e.button !== 0) return;
        start(e);
        grip.setPointerCapture(e.pointerId);
      },
      { signal },
    );
    grip.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "touch" && grip.hasPointerCapture(e.pointerId))
          move(e);
      },
      { signal },
    );
    grip.addEventListener(
      "pointerup",
      (e) => {
        if (e.pointerType === "touch") return;
        if (gesture?.dragging) {
          // Consume only the click synthesized by this drag.
          const stop = (ev: MouseEvent) => ev.stopPropagation();
          grip.addEventListener("click", stop, { once: true, capture: true });
          setTimeout(() => grip.removeEventListener("click", stop, true), 0);
        }
        finish();
      },
      { signal },
    );
    grip.addEventListener(
      "pointercancel",
      (e) => {
        if (e.pointerType !== "touch") cancel();
      },
      { signal },
    );
    return () => {
      ctl.abort();
      cancel();
    };
  }, [expanded, compact]);
  return {
    panel,
    compact,
    expanded,
    expand,
    setSize,
    mobile: () => matchMedia(mobile).matches,
  };
}
