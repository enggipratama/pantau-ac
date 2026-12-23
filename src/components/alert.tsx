import type { ReactNode } from "react";
import { Alert as UiAlert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/cn";
import { CircleAlert, CircleCheck, CircleX, Info, TriangleAlert, type LucideIcon } from "lucide-react";

export type AlertTone = "info" | "success" | "warning" | "caution" | "danger";

/** Every tone: icon + bold title + one sentence, tinted background, 4px left rule. Text stays >= 4.5:1. */
const TONE: Record<AlertTone, { box: string; title: string; icon: LucideIcon; label: string }> = {
  info: { box: "border-steel bg-[#e4eef1]", title: "text-steel", icon: Info, label: "Info" },
  success: { box: "border-ok bg-ok-bg", title: "text-ok", icon: CircleCheck, label: "Berhasil" },
  warning: { box: "border-amber bg-amber-bg", title: "text-amber", icon: TriangleAlert, label: "Perhatian" },
  caution: { box: "border-prepare bg-prepare-bg", title: "text-prepare", icon: CircleAlert, label: "Segera" },
  danger: { box: "border-danger bg-danger-bg", title: "text-danger", icon: CircleX, label: "Masalah" },
};

export function Alert({
  tone,
  title,
  children,
  action,
  compact = false,
  live,
  className = "",
  id,
}: {
  tone: AlertTone;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  /** Announce: errors as alert, success as status. Static notes stay silent. */
  live?: "alert" | "status" | "off";
  className?: string;
  id?: string;
}) {
  const t = TONE[tone];
  const Icon = t.icon;
  const role = live === "off" ? undefined : (live ?? (tone === "danger" ? "alert" : tone === "success" ? "status" : undefined));
  return (
    <UiAlert id={id} role={role} className={cn("w-full max-w-full", t.box, compact && "px-2.5 py-1.5", className)}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${t.title}`} aria-hidden="true" strokeWidth={2.25} />
      <div className="min-w-0 flex-1 text-sm text-pretty">
        <AlertTitle className={t.title}>
          <span className="sr-only">{t.label}: </span>
          {title}
        </AlertTitle>
        {children ? <AlertDescription>{children}</AlertDescription> : null}
        {action ? <div className="mt-1.5">{action}</div> : null}
      </div>
    </UiAlert>
  );
}
