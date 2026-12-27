import * as React from "react";
import { DayPicker, useDayPicker, type DropdownProps } from "react-day-picker";
import { id } from "react-day-picker/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "@/lib/button-style";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/cn";

function CalendarDropdown({options,value,disabled,year=false}:{options:DropdownProps["options"];value:DropdownProps["value"];disabled:DropdownProps["disabled"];year?:boolean}){
 const {months,goToMonth}=useDayPicker();
 const current=months[0]?.date;
 const selected=String(value??"");
 return <Select value={selected} onValueChange={v=>{
  if(!current||v==null)return;
  const next=Number(v);
  goToMonth(new Date(year?next:current.getFullYear(),year?current.getMonth():next,1));
 }} disabled={disabled}>
  <SelectTrigger aria-label={year?"Tahun kalender":"Bulan kalender"} className="h-[var(--control-h)] min-w-0 gap-0.5 px-1.5 text-[11px] [&_svg]:size-3"><SelectValue>{options?.find(o=>String(o.value)===selected)?.label??selected}</SelectValue></SelectTrigger>
  <SelectContent className="min-w-[7rem]">{options?.map(o=><SelectItem key={o.value} value={String(o.value)} disabled={o.disabled}>{o.label}</SelectItem>)}</SelectContent>
 </Select>;
}
function CalendarMonthsDropdown(props:DropdownProps){return <CalendarDropdown options={props.options} value={props.value} disabled={props.disabled}/>;}
function CalendarYearsDropdown(props:DropdownProps){return <CalendarDropdown options={props.options} value={props.value} disabled={props.disabled} year/>;}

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
        month_caption: "flex h-[var(--control-h)] items-center justify-center px-[var(--control-h)]",
        dropdowns: "grid w-full min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-1",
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
        MonthsDropdown: CalendarMonthsDropdown,
        YearsDropdown: CalendarYearsDropdown,
        Chevron: ({ orientation }) =>
          orientation === "left" ? <ChevronLeft className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />,
      }}
      {...props}
    />
  );
}
