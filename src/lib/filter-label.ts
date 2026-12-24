/** Keep active values on one compact trigger instead of a duplicate chip strip.
 * The trigger's title (and the popup's selected fields) carries the full list. */
export function filterTriggerLabel(values: readonly string[], fallback = "Filter lainnya"): string {
  const labels = values.map(v=>v.trim()).filter(Boolean);
  if (!labels.length) return fallback;
  return labels.length === 1 ? labels[0] : `${labels[0]} +${labels.length-1}`;
}
