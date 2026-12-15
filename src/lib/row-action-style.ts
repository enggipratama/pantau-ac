import { buttonClass } from "@/lib/button-style";

/** Row action sizing (DESIGN.md): secondary 36px, icon + short text. RowAction uses the same classes. */
export const rowActionClass = buttonClass("secondary", { size: "sm", className: "gap-1.5 px-2.5" });
