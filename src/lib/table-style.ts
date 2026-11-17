/** Table classes shared by every data table (see components/data-table.tsx). */
export const tableClass = "w-full border-separate border-spacing-0 text-left text-sm";
/** Header cell: sticks to the top of the scroll box. */
export const thClass = "sticky top-0 z-20 whitespace-nowrap border-b border-line bg-soft px-3 py-2.5 text-xs font-medium text-muted";
/** First header cell: sticks top and left. */
export const thFirstClass = `${thClass} left-0 z-30 border-r`;
/** Zebra + hover; sticky cells inherit the row background. */
export const trClass = "bg-card even:bg-[#faf7f1] hover:bg-soft";
export const tdClass = "border-b border-line px-3 py-2.5 align-top";
export const tdNumClass = `${tdClass} whitespace-nowrap text-right font-mono tabular-nums`;
/** First body cell: sticks left while the table scrolls sideways. */
export const tdFirstClass = `${tdClass} sticky left-0 z-10 whitespace-nowrap border-r bg-inherit`;
