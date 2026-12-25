import { Badge } from "@/components/ui/badge";

import type { ChatCustomBadge } from "@/lib/chat-badge-style";
export type { ChatCustomBadge } from "@/lib/chat-badge-style";


const TONE: Record<ChatCustomBadge["tone"], string> = {
  steel: "bg-soft text-steel border-line",
  blue: "bg-sky-50 text-sky-800 border-sky-200",
  green: "bg-emerald-50 text-emerald-800 border-emerald-200",
  amber: "bg-amber-50 text-amber-900 border-amber-200",
  purple: "bg-violet-50 text-violet-800 border-violet-200",
};

/** Decoration only; never implies account privileges. Warna pilihan pengguna: pengecualian eksplisit dari palet token. */
export function ChatCustomBadgeChip({ badge }: { badge: ChatCustomBadge }) {
  return <Badge title={badge.label} className={`h-[20px] max-w-[8rem] min-w-0 whitespace-nowrap rounded-md border px-1.5 py-0 text-[11px] ${TONE[badge.tone] || TONE.steel}`}><span className="truncate">{badge.label}</span></Badge>;
}
