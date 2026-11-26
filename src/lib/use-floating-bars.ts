import * as React from "react";

/** Sticky app chrome that floating popups must never slide under. */
const BAR_SELECTOR = ".app-topbar, .app-icon-rail, nav[aria-label=\"Menu utama mobile\"]";
const DIALOG_SELECTOR = "[data-slot=\"dialog-content\"], [data-slot=\"sheet-content\"], [data-slot=\"drawer-content\"], [data-slot=\"alert-dialog-content\"]";

type Padding = { top: number; right: number; bottom: number; left: number };
const EDGE = 8;
const PLAIN: Padding = { top: EDGE, right: EDGE, bottom: EDGE, left: EDGE };

function barEdges(): { top: number; bottom: number } {
  const top = document.querySelector(".app-topbar")?.getBoundingClientRect();
  const nav = document.querySelector("nav[aria-label=\"Menu utama mobile\"]")?.getBoundingClientRect();
  const navVisible = nav && nav.height > 0 && getComputedStyle(document.querySelector("nav[aria-label=\"Menu utama mobile\"]")!).display !== "none";
  return { top: top && top.height > 0 ? Math.max(0, top.bottom) : 0, bottom: navVisible ? nav.top : window.innerHeight };
}

/**
 * Keeps a page popup (Select, Combobox, Popover, DatePicker) clear of the sticky topbar and mobile bottom nav:
 * - collisionPadding makes Base UI flip/shift the popup instead of drawing it over those bars;
 * - when the page scrolls its trigger under a bar, the popup closes (it would otherwise float detached).
 * Triggers inside the bars themselves or inside a dialog/sheet keep the plain 8px padding and never auto-close.
 */
export function useFloatingBars(open: boolean, close: () => void) {
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const [padding, setPadding] = React.useState<Padding>(PLAIN);
  const closeRef = React.useRef(close);
  closeRef.current = close;

  React.useLayoutEffect(() => {
    const trigger = triggerRef.current;
    if (!open || !trigger || trigger.closest(BAR_SELECTOR) || trigger.closest(DIALOG_SELECTOR)) {
      setPadding(PLAIN);
      return;
    }
    const edges = barEdges();
    setPadding({ top: edges.top + EDGE, right: EDGE, bottom: Math.max(EDGE, window.innerHeight - edges.bottom + EDGE), left: EDGE });
    const openedAt = performance.now();
    const onScroll = () => {
      // Grace period: iOS scrolls the page while the keyboard opens for a popup search field.
      if (performance.now() - openedAt < 450) return;
      const rect = trigger.getBoundingClientRect();
      const now = barEdges();
      if (rect.bottom < now.top + 4 || rect.top > now.bottom - 4) closeRef.current();
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, [open]);

  return { triggerRef, collisionPadding: padding };
}

/** Shared between a Root wrapper and its Content (Select, Popover). */
export type FloatingBarsContext = ReturnType<typeof useFloatingBars>;
export const FloatingBarsCtx = React.createContext<FloatingBarsContext | null>(null);
