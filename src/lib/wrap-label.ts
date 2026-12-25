/**
 * Break a chart label into lines of at most `max` characters without dropping any text (no ellipsis).
 * Breaks at spaces first, after "/" or "-" next; a single word longer than `max` is split hard.
 */
export function wrapLabel(text: string, max: number): string[] {
  const limit = Math.max(4, Math.floor(max));
  const words = text.trim().split(/\s+/).flatMap((word) => {
    if (word.length <= limit) return [word];
    const pieces: string[] = [];
    let rest = word;
    while (rest.length > limit) {
      const soft = Math.max(rest.lastIndexOf("/", limit - 1), rest.lastIndexOf("-", limit - 1));
      const cut = soft > 0 ? soft + 1 : limit;
      pieces.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest) pieces.push(rest);
    return pieces;
  });
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last != null && last.length + 1 + word.length <= limit) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.length ? lines : [""];
}

/** Exact percentage of a positive target, including values over 100%. */
export function targetPercent(value: number | null, target: number): number | null {
  if (value == null || !Number.isFinite(value) || value < 0 || !Number.isFinite(target) || target <= 0) return null;
  const percent = (value / target) * 100;
  return Number.isFinite(percent) ? percent : null;
}

/** Share of a target as a whole percent, or null when there is nothing to compare. */
export function percentOfTarget(value: number | null, target: number): number | null {
  const percent = targetPercent(value, target);
  return percent == null ? null : Math.round(percent);
}

/**
 * Size a category Y axis for wrapped labels: ~140px on desktop, ~104px on narrow cards.
 * Returns the axis width, the characters per line, and the total wrapped line count.
 */
export function wrapAxis(width: number, names: string[], mono = false): { axis: number; maxChars: number; lines: number } {
  const axis = width < 520 ? 108 : 144;
  const maxChars = Math.floor((axis - 10) / (mono ? 6.8 : 6.4));
  const lines = names.reduce((sum, name) => sum + Math.max(1, wrapLabel(name, maxChars).length), 0);
  return { axis, maxChars, lines };
}
