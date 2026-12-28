import { Badge } from "@/components/ui/badge";
import type { BadgeTone } from "@/lib/button-style";

import type { ChatCustomBadge } from "@/lib/chat-badge-style";
export type { ChatCustomBadge } from "@/lib/chat-badge-style";


const TONE: Record<ChatCustomBadge["tone"], BadgeTone> = {
  steel: "steel", blue: "info", green: "ok", amber: "prepare", purple: "hm",
};

/** Decoration only; never implies account privileges. Warna pilihan pengguna: pengecualian eksplisit dari palet token. */
export function ChatCustomBadgeChip({ badge }: { badge: ChatCustomBadge }) {
  return <Badge title={badge.label} tone={TONE[badge.tone] || TONE.steel} className="max-w-[8rem] min-w-0"><span className="truncate">{badge.label}</span></Badge>;
}
