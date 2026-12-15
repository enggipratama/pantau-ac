import * as React from "react";
import { DayPicker } from "react-day-picker";
import { id } from "react-day-picker/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

/** shadcn/ui Calendar (react-day-picker v9), Indonesian locale, Monday first, 44px day targets. */
export function Calendar({ className, classNames, ...props }: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={id}
      weekStartsOn={1}
      className={cn("p-3", className)}
      classNames={{
        root: "relative",
        months: "flex flex-col",
        month: "space-y-2",
        month_caption: "flex h-10 items-center justify-center px-12",
        caption_label: "text-sm font-semibold capitalize",
        nav: "absolute inset-x-3 top-3 flex items-center justify-between",
        button_previous: buttonClass("ghost", { className: "min-w-10 px-0" }),
        button_next: buttonClass("ghost", { className: "min-w-10 px-0" }),
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "h-9 w-10 text-center align-middle text-xs font-semibold text-muted capitalize",
        week: "flex",
        day: "h-10 w-10 p-0 text-center",
        day_button:
          "inline-flex h-10 w-10 items-center justify-center rounded-lg text-sm tabular-nums hover:bg-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-steel disabled:pointer-events-none",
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
