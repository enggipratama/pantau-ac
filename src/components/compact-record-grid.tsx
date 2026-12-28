import type { ReactNode } from "react";

/** Repeated record cards share stable tracks and row heights even when
 * filtering/pagination changes the number of records. No measuring/masonry
 * after hydration; unlike panels, these are comparable previews. */
export function CompactRecordGrid({ children, className = "", as = "div" }: {
  children: ReactNode;
  className?: string;
  as?: "div" | "ul";
}) {
  const classes = "compact-record-grid compact-record-grid--wide " + className;
  return as === "ul"
    ? <ul className={classes}>{children}</ul>
    : <div className={classes}>{children}</div>;
}
