import type { ReactNode, Ref } from "react";

/** Repeated record cards share stable column tracks and natural row heights even when
 * filtering/pagination changes the number of records. No measuring/masonry
 * after hydration; unlike panels, these are comparable previews. */
export function CompactRecordGrid({ children, className = "", as = "div", gridRef }: {
  children: ReactNode;
  className?: string;
  as?: "div" | "ul";
  gridRef?: Ref<HTMLElement>;
}) {
  const classes = "compact-record-grid compact-record-grid--wide " + className;
  return as === "ul"
    ? <ul ref={gridRef as Ref<HTMLUListElement>} className={classes}>{children}</ul>
    : <div ref={gridRef as Ref<HTMLDivElement>} className={classes}>{children}</div>;
}
