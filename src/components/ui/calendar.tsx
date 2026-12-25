import * as React from "react";
import { DayPicker } from "react-day-picker";
import { id } from "react-day-picker/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

/** shadcn/ui Calendar (react-day-picker v9), Indonesian locale, Monday first, compact equal-width day cells. */
export function Calendar({ className, classNames, ...props }: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={id}
      weekStartsOn={1}
      className={cn("w-[min(16rem,calc(100vw-2rem))] max-w-full p-2.5", className)}
      classNames={{
        root: "relative",
        months: "relative flex min-w-0 flex-col",
        month: "min-w-0 space-y-1",
        month_caption: "flex h-[var(--control-h)] items-center justify-center px-10",
        caption_label: "text-[13px] font-semibold capitalize",
        nav: "pointer-events-none absolute inset-x-0 top-0 flex h-[var(--control-h)] items-center justify-between [&>button]:pointer-events-auto",
        button_previous: buttonClass("ghost", { size: "icon", className: "px-0" }),
        button_next: buttonClass("ghost", { size: "icon", className: "px-0" }),
        month_grid: "app-calendar-grid w-full table-fixed border-separate border-spacing-0",
        weekdays: "",
        weekday: "h-8 p-0 text-center align-middle text-[11px] font-semibold text-muted capitalize",
        week: "",
        day: "h-9 p-0 text-center align-middle",
        day_button:
          "app-calendar-day inline-flex h-9 w-full min-w-0 items-center justify-center rounded-lg bg-clip-content p-[1.5px] text-[13px] tabular-nums leading-none hover:bg-[var(--ui-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-steel disabled:pointer-events-none",
        selected: "[&>button]:bg-steel [&>button]:font-semibold [&>button]:text-white [&>button]:hover:bg-steel",
        today: "[&>button]:font-bold [&>button]:outline [&>button]:outline-1 [&>button]:outline-offset-[-2px] [&>button]:outline-steel",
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
