import { Badge } from "@/components/ui/badge";

export type ChatCustomBadge = { id: number; label: string; tone: "steel" | "blue" | "green" | "amber" | "purple" };

const TONE: Record<ChatCustomBadge["tone"], string> = {
  steel: "bg-soft text-steel border-line",
  blue: "bg-sky-50 text-sky-800 border-sky-200",
  green: "bg-emerald-50 text-emerald-800 border-emerald-200",
  amber: "bg-amber-50 text-amber-900 border-amber-200",
  purple: "bg-violet-50 text-violet-800 border-violet-200",
};

export const CHAT_BADGE_TONES: { value: ChatCustomBadge["tone"]; label: string }[] = [
  { value: "steel", label: "Biru industrial" },
  { value: "blue", label: "Biru" },
  { value: "green", label: "Hijau" },
  { value: "amber", label: "Emas" },
  { value: "purple", label: "Ungu" },
];

/** Decoration only; never implies account privileges. */
export function ChatCustomBadgeChip({ badge }: { badge: ChatCustomBadge }) {
  return <Badge title={badge.label} className={`max-w-[10rem] min-w-0 border ${TONE[badge.tone] || TONE.steel}`}><span className="truncate">{badge.label}</span></Badge>;
}
