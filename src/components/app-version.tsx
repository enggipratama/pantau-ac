import { useState } from "react";
import { Modal } from "@/components/ui";
import { appBuild } from "@/lib/app-version";
import { buildDateLabel, versionLabel } from "@/lib/build-info";
import { cn } from "@/lib/cn";

const ENV_LABEL = {
  production: "Produksi",
  development: "Pengembangan",
  preview: "Pratinjau",
  local: "Lokal / CI",
} as const;

/** Compact version indicator. Details open in the shared responsive dialog/drawer. */
export function AppVersion({ className, interactive = true }: { className?: string; interactive?: boolean }) {
  const [open, setOpen] = useState(false);
  const label = versionLabel(appBuild);
  const style = cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-md text-[11px] leading-tight tabular-nums font-medium", className);
  if (!interactive) return <span className={style}>{label}</span>;
  const rows = [
    ["Versi aplikasi", label],
    ["Lingkungan", ENV_LABEL[appBuild.environment]],
    ["Commit build", appBuild.commit || "Tidak tersedia"],
    ["Waktu build", buildDateLabel(appBuild.builtAt)],
  ];
  return <>
    <button type="button" className={cn(style, "min-h-9 cursor-pointer px-1.5 underline decoration-current/30 underline-offset-2 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2")} aria-label={"Informasi versi aplikasi " + label} aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</button>
    <Modal open={open} onClose={() => setOpen(false)} title="Informasi aplikasi" description="Identitas versi aplikasi yang sedang digunakan.">
      <dl className="min-w-0 divide-y divide-line">
        {rows.map(([name, value]) => <div key={name} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
          <dt className="text-xs text-muted">{name}</dt>
          <dd className="min-w-0 break-words text-right text-sm font-semibold text-ink">{value}</dd>
        </div>)}
      </dl>
      <p className="mt-2 rounded-xl bg-soft p-2.5 text-xs leading-relaxed text-muted">Sertakan versi dan commit ini saat melaporkan kendala. Waktu build bukan waktu perubahan data.</p>
    </Modal>
  </>;
}
