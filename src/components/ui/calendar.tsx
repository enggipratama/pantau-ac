import * as React from "react";
import { DayPicker } from "react-day-picker";
import { id } from "react-day-picker/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

/**
 * shadcn/ui Calendar (react-day-picker v9), Indonesian locale, Monday first.
 * Sel tanggal persegi eksplisit 2.5rem: spacing aplikasi yang kecil dan lantai
 * min-height tombol global tidak boleh membuat tombol lebih tinggi dari barisnya
 * (tanggal terpilih/hari ini bertumpuk di mobile, 21 Des 2026).
 */
export function Calendar({ className, classNames, ...props }: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={id}
      weekStartsOn={1}
      className={cn("app-calendar max-w-[calc(100vw-1rem)] p-2.5", className)}
      classNames={{
        root: "relative",
        months: "flex flex-col",
        month: "space-y-2",
        month_caption: "flex h-[2.5rem] items-center justify-center px-10",
        caption_label: "text-[13px] font-semibold capitalize",
        nav: "absolute inset-x-3 top-3 flex items-center justify-between",
        button_previous: buttonClass("ghost", { size: "icon", className: "px-0" }),
        button_next: buttonClass("ghost", { size: "icon", className: "px-0" }),
        month_grid: "w-full border-collapse",
        weekdays: "grid grid-cols-7",
        weekday: "flex h-[2rem] w-[2.5rem] items-center justify-center text-center align-middle text-xs font-semibold text-muted capitalize",
        week: "grid grid-cols-7",
        day: "flex h-[2.5rem] w-[2.5rem] items-center justify-center p-0 text-center",
        day_button:
          "app-calendar-day inline-flex h-[2.5rem] w-[2.5rem] shrink-0 items-center justify-center rounded-lg text-[13px] tabular-nums hover:bg-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-steel disabled:pointer-events-none",
        selected: "[&>button]:bg-steel [&>button]:font-semibold [&>button]:text-white [&>button]:hover:bg-steel",
        today: "[&>button]:font-bold [&>button]:ring-2 [&>button]:ring-steel [&>button]:ring-inset",
        outside: "[&>button]:text-muted",
        disabled: "[&>button]:text-muted/50",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? <ChevronLeft className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />,
      }}
      {...props}
    />
  );
}
