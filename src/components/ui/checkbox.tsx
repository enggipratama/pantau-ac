import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Compact native checkbox used by all forms, confirms and filters. */
export function Checkbox({className,...props}:Omit<ComponentProps<"input">,"type">){
  return <input {...props} type="checkbox" data-slot="checkbox" className={cn("size-[18px] shrink-0 cursor-pointer accent-steel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel disabled:cursor-not-allowed",className)}/>;
}
