import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Measures the available width so a chart can size its axis labels to the real
 * container (phone vs desktop) instead of squashing them. The width is rounded
 * and only stored when it actually changes, so sub-pixel resize noise cannot
 * loop the chart; the placeholder keeps the card height stable before the
 * first measure. Pass `label` to name the chart for assistive technology —
 * the bars' own labels/legends stay the visible explanation.
 */
export function FitBox({
  children,
  className = "w-full",
  label,
}: {
  children: (width: number) => ReactNode;
  className?: string;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const next = Math.round(node.clientWidth);
      setWidth((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={`min-w-0 ${className}`} role={label ? "group" : undefined} aria-label={label}>
      {width > 0 ? children(width) : <div className="h-44" aria-hidden="true" />}
    </div>
  );
}
