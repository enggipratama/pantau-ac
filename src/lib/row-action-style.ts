import { buttonClass } from "@/lib/button-style";

/** Legacy text links retain their layout until migrated to an accessible icon link. */
export const rowActionClass = buttonClass("secondary", { size: "sm", className: "gap-1.5 px-2.5" });
