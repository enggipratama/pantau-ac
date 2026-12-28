/** Full-row page size. Only the final page may have unfilled grid tracks. */
export function fullRowPageSize(size: number, columns: number): number {
  const cols = Math.max(1, Math.floor(columns));
  return Math.ceil(Math.max(1, size) / cols) * cols;
}

export function fullRowPageSizes(sizes: readonly number[], columns: number): number[] {
  return [...new Set(sizes.map(size => fullRowPageSize(size, columns)))].sort((a,b)=>a-b);
}
