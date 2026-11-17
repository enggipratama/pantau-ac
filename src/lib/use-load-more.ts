import { useEffect, useState } from "react";

/** First `step` rows, growing on demand; resets when the filter key changes. */
export function useLoadMore<T>(rows: T[], step: number, resetKey: string) {
  const [limit, setLimit] = useState(step);
  useEffect(() => setLimit(step), [resetKey, step]);
  return {
    visible: rows.slice(0, limit),
    more: () => setLimit((value) => value + step),
    shown: Math.min(limit, rows.length),
    total: rows.length,
    step,
  };
}
