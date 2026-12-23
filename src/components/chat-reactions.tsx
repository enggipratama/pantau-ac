import { useState } from "react";
import { BubbleReactions } from "@/components/ui/bubble";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/cn";

export type ReactionEmoji = "👍" | "❤️" | "👏" | "✅" | "😂";
export type ChatReaction = { emoji: string; count: number; mine: boolean };

/** Visible pills before the rest collapses into "+N". */
const MAX_VISIBLE = 4;

function pillClass(mine: boolean) {
  return cn(
    "inline-flex min-h-8 max-w-full items-center gap-1 rounded-md border px-1.5 text-[11px] font-semibold leading-none transition-colors hover:border-steel/50 disabled:opacity-60",
    mine ? "border-steel bg-soft text-ink" : "border-line bg-card text-ink",
  );
}

function Pill({ reaction, disabled, onToggle }: { reaction: ChatReaction; disabled?: boolean; onToggle: (emoji: ReactionEmoji) => void }) {
  return (
    <button type="button" aria-label={`Reaksi ${reaction.emoji}, ${reaction.count} pengguna`} aria-pressed={reaction.mine} disabled={disabled}
      onClick={() => onToggle(reaction.emoji as ReactionEmoji)} className={pillClass(reaction.mine)}>
      <span className="text-[13px] leading-none">{reaction.emoji}</span>
      <span className="text-[11px] font-semibold tabular-nums">{reaction.count}</span>
    </button>
  );
}

/**
 * Reactions under a chat bubble: its own wrapping row (never widens the bubble), aligned to the bubble side,
 * at most 4 pills plus a "+N" pill that opens every reaction with its count.
 */
export function ReactionRow({ reactions, align, disabled, onToggle }: {
  reactions: ChatReaction[]; align: "start" | "end"; disabled?: boolean; onToggle: (emoji: ReactionEmoji) => void;
}) {
  const [open, setOpen] = useState(false);
  const visible = reactions.slice(0, MAX_VISIBLE);
  const rest = reactions.length - visible.length;
  const total = reactions.reduce((sum, reaction) => sum + reaction.count, 0);
  return (
    <BubbleReactions align={align} aria-label="Reaksi pesan" className="max-w-[min(88%,34rem)]">
      {visible.map((reaction) => <Pill key={reaction.emoji} reaction={reaction} disabled={disabled} onToggle={onToggle} />)}
      {rest > 0 ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button type="button" aria-label={`Lihat semua reaksi (${total})`} className={pillClass(false)}>
              <span className="text-[11px] font-semibold tabular-nums">+{rest}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align={align} sideOffset={6} className="w-52 max-w-[calc(100vw-2rem)] p-2">
            <p className="px-1 pb-1.5 text-[11px] font-semibold text-muted">{total.toLocaleString("id-ID")} reaksi</p>
            <ul className="space-y-1.5">
              {reactions.map((reaction) => (
                <li key={reaction.emoji}>
                  <button type="button" disabled={disabled} aria-pressed={reaction.mine}
                    onClick={() => { onToggle(reaction.emoji as ReactionEmoji); setOpen(false); }}
                    className={cn("flex min-h-9 w-full min-w-0 items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-1.5 text-left text-[13px] hover:bg-soft", reaction.mine && "border-steel/40 bg-soft")}>
                    <span className="text-base leading-none">{reaction.emoji}</span>
                    <span className="flex-1 text-xs text-muted">{reaction.mine ? "Termasuk kamu" : "Ketuk untuk ikut"}</span>
                    <span className="text-[11px] font-semibold tabular-nums text-ink">{reaction.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      ) : null}
    </BubbleReactions>
  );
}
