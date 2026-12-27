import { useEffect, useRef, type ReactNode } from "react";

/**
 * A content-height bento collection. Each card occupies only the rows it needs.
 * Keep native DOM/tab order (no dense placement or CSS columns), and fall back
 * to bounded wrapping when ResizeObserver is unavailable or before hydration.
 */
export function CompactRecordGrid({ children, className = "", as = "div" }: {
  children: ReactNode;
  className?: string;
  as?: "div" | "ul";
}) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const grid = ref.current;
    if (!grid || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const cards = Array.from(grid.children).filter((node): node is HTMLElement => node instanceof HTMLElement);
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        // Read all geometry before writing any span, avoiding layout thrashing.
        const spans = cards.map(card => "span " + Math.max(1, Math.ceil((card.getBoundingClientRect().height + gap) / 4)));
        cards.forEach((card, index) => {
          if (card.style.gridRowEnd !== spans[index]) card.style.gridRowEnd = spans[index];
        });
        grid.dataset.packed = "true";
      });
    };
    const resize = new ResizeObserver(update);
    const observe = () => {
      resize.disconnect();
      resize.observe(grid);
      for (const card of grid.children) resize.observe(card);
      update();
    };
    const mutation = new MutationObserver(observe);
    mutation.observe(grid, { childList: true });
    observe();
    return () => {
      cancelAnimationFrame(frame);
      mutation.disconnect();
      resize.disconnect();
      delete grid.dataset.packed;
      for (const card of grid.children) if (card instanceof HTMLElement) card.style.removeProperty("grid-row-end");
    };
  }, []);
  const classes = "compact-record-grid compact-record-grid--wide packed-record-grid " + className;
  return as === "ul"
    ? <ul ref={node => { ref.current = node; }} className={classes}>{children}</ul>
    : <div ref={node => { ref.current = node; }} className={classes}>{children}</div>;
}
