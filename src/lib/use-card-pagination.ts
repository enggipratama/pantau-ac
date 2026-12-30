import { useCallback, useRef, useState } from "react";
import { fullRowPageSize, fullRowPageSizes } from "./card-pagination";

/** Match pagination to the actual rendered CSS grid, including container widths
 * and zoom. The selected size is retained as an intent when the column count
 * changes; its displayed value is always the effective full-row size.
 * Reset the page on layout change so no records are accidentally skipped.
 * Lists/tables do not use this hook. */
export function useCardPagination(baseSizes: readonly number[], setPage: (page: number) => void) {
  const [requested,setRequested] = useState(baseSizes[0]);
  const [columns,setColumns] = useState(1);
  const lastColumns = useRef(1);
  const gridRef = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const measure = () => {
      if (!node.clientWidth) return;
      const tracks = getComputedStyle(node).gridTemplateColumns.trim();
      // All callers use grids with resolved pixel tracks (auto-fill or repeat).
      if (!tracks || tracks === "none") return;
      const count = tracks.split(/\s+/).length;
      if (count !== lastColumns.current) {
        lastColumns.current = count;
        setColumns(count);
        setPage(1);
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [setPage]);
  const sizes = fullRowPageSizes(baseSizes,columns);
  const perPage = fullRowPageSize(requested,columns);
  const setPerPage = (size: number) => setRequested(baseSizes.find(value=>fullRowPageSize(value,columns)===size)??size);
  return {gridRef,perPage,setPerPage,sizes,columns};
}
