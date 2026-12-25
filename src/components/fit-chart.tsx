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
  placeholderClassName = "h-52",
  placeholderHeight,
}: {
  children: (width: number) => ReactNode;
  className?: string;
  label?: string;
  /** Height reserved before the first measure, matched to the chart it holds. */
  placeholderClassName?: string;
  placeholderHeight?: number;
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
    <div ref={ref} className={`min-w-0 ${className}`} role={label ? "group" : undefined} aria-label={label} aria-busy={width === 0}>
      {width > 0 ? children(width) : (
        <div style={placeholderHeight == null ? undefined : { height: placeholderHeight }} className={`${placeholderClassName} flex w-full items-end gap-2 rounded-lg bg-soft/50 p-2.5`} role="status" aria-label="Memuat grafik">
          {[35, 60, 45, 80, 55].map((height, index) => (
            <span key={index} className="w-full max-w-10 animate-pulse rounded-t-md bg-line/70 motion-reduce:animate-none" style={{ height: `${height}%` }} aria-hidden="true" />
          ))}
        </div>
      )}
    </div>
  );
}
