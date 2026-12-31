import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { backlogDate } from "@/lib/backlog-rules";

/** A separate, deliberate consent for late entry of an already completed need. */
export function BacklogHistoricalConfirmation({eventDate,createdAt,confirmed,reason,onConfirmed,onReason}:{
  eventDate:string;createdAt:string;confirmed:boolean;reason:string;
  onConfirmed:(value:boolean)=>void;onReason:(value:string)=>void;
}) {
  return <div className="min-w-0 space-y-1.5 rounded-lg border border-line bg-card p-2">
    <p className="text-xs font-semibold text-prepare">Bukti sebelum backlog dibuat</p>
    <p className="text-xs text-muted">Ganti {backlogDate(eventDate)} · Backlog dibuat {backlogDate(createdAt)}. Gunakan hanya bila kebutuhan yang sama terlambat dicatat.</p>
    <label className="flex items-start gap-2 text-[13px]"><Checkbox checked={confirmed} onChange={e=>onConfirmed(e.target.checked)}/><span>Saya konfirmasi backlog ini terlambat dicatat.</span></label>
    <label className="block min-w-0 space-y-1"><span className="block text-[13px] font-medium">Alasan historis *</span><Textarea required maxLength={500} value={reason} onChange={e=>onReason(e.target.value)} aria-invalid={reason.trim().length<3||undefined} placeholder="Contoh: kebutuhan sebelum ganti belum sempat dicatat"/></label>
  </div>;
}
