import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useMediaQuery } from "@/lib/use-media";

export function MobileDisclosure({ title, children }: { title: string; children: ReactNode }) {
  const compact = useMediaQuery("(max-width: 767.98px)");
  if (!compact) return <>{children}</>;
  return (
    <details className="group/fold min-w-0">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 rounded-xl border border-line bg-card px-3 text-sm font-semibold text-steel [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open/fold:rotate-180" />
      </summary>
      <div className="mt-2 min-w-0 space-y-2">{children}</div>
    </details>
  );
}
