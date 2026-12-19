import * as React from "react";
import type { VariantProps } from "class-variance-authority";
import { Eye, Globe, Shield, ShieldCheck, type LucideIcon } from "lucide-react";
import { badgeVariants, type BadgeTone } from "@/lib/button-style";
import { cn } from "@/lib/cn";

export function Badge({ className, tone, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), "min-h-[22px] px-2 text-[11.5px]", className)} {...props} />;
}

export type AppRole = "superadmin" | "admin" | "viewer_all" | "viewer";

/** One role badge everywhere: short coloured label, full meaning in title/aria-label. */
const ROLE_BADGE: Record<AppRole, { label: string; full: string; tone: BadgeTone; icon: LucideIcon }> = {
  superadmin: { label: "Super admin", full: "Super admin", tone: "danger", icon: ShieldCheck },
  admin: { label: "Admin site", full: "Admin site", tone: "warning", icon: Shield },
  viewer_all: { label: "Lihat semua site", full: "Lihat semua site", tone: "steel", icon: Globe },
  viewer: { label: "Lihat saja", full: "Lihat saja", tone: "info", icon: Eye },
};

export function RoleBadge({ role, className, size = "default" }: { role: AppRole | string; className?: string; size?: "default" | "sm" }) {
  const small = size === "sm" ? "min-h-[20px] px-1.5 py-0 text-[11px] leading-tight [&_svg]:h-3 [&_svg]:w-3" : undefined;
  const meta = ROLE_BADGE[role as AppRole];
  if (!meta) return <Badge tone="info" className={cn(small, className)} title={role} aria-label={role}><Eye aria-hidden="true" /><span className="truncate">{role}</span></Badge>;
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone} className={cn("max-w-full shrink", small, className)} title={meta.full} aria-label={meta.full}>
      <Icon aria-hidden="true" />
      <span className="whitespace-normal break-words">{meta.label}</span>
    </Badge>
  );
}
