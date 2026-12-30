import type { ReactNode } from "react";

/** Keep the list filter and pager together before the records, separate from
 * summary metrics. A panel or popup can be narrower than the viewport. */
export function PanelListControls({ filter, pagination, children }: {
  filter?: ReactNode;
  pagination?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div data-slot="panel-list-controls" className="min-w-0">
      {children ? <div data-slot="panel-list-context">{children}</div> : null}
      {filter ? <div data-slot="panel-list-filter">{filter}</div> : null}
      {pagination ? <div data-slot="panel-list-pagination">{pagination}</div> : null}
    </div>
  );
}
