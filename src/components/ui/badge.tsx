import * as React from "react";
import type { VariantProps } from "class-variance-authority";
import { Eye, Globe, Shield, ShieldCheck, type LucideIcon } from "lucide-react";
import { badgeVariants, type BadgeTone } from "@/lib/button-style";
import { cn } from "@/lib/cn";

export function Badge({ className, tone, children, title, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  const nodes = React.Children.toArray(children);
  const textOnly = nodes.every(node => typeof node === "string" || typeof node === "number");
  // Keep the complete label as one flex item, including adjacent number/text nodes.
  const label = textOnly ? nodes.join("") : undefined;
  return <span {...props} title={title ?? label} data-slot="badge" data-tone={tone ?? "neutral"} className={cn(badgeVariants({ tone: tone ?? "neutral" }), className)}>
    {textOnly ? <span className="min-w-0 truncate">{label}</span> : children}
  </span>;
}

/** Status labels share one baseline and wrap as complete badges, never as ragged stacks. */
export function BadgeGroup({ children, align = "start", className }: { children: React.ReactNode; align?: "start" | "end"; className?: string }) {
  return <span data-slot="badge-group" data-align={align} className={cn("flex min-w-0 max-w-full flex-wrap items-center gap-1", align === "end" ? "justify-end" : "justify-start", className)}>{children}</span>;
}

export type AppRole = "superadmin" | "admin" | "viewer_all" | "viewer";

/** One role badge everywhere: short coloured label, full meaning in title/aria-label. */
const ROLE_BADGE: Record<AppRole, { label: string; full: string; tone: BadgeTone; icon: LucideIcon }> = {
  superadmin: { label: "Super admin", full: "Super admin", tone: "privilege", icon: ShieldCheck },
  admin: { label: "Admin site", full: "Admin site", tone: "steel", icon: Shield },
  viewer_all: { label: "Lihat semua site", full: "Lihat semua site", tone: "scheduled", icon: Globe },
  viewer: { label: "Lihat saja", full: "Lihat saja", tone: "info", icon: Eye },
};

/**
 * Satu ukuran badge di mana pun: `size="sm"` dipertahankan untuk kompatibilitas
 * pemanggil, tetapi ukurannya sama persis dengan default (20px, ikon 12px).
 */
export function RoleBadge({ role, className }: { role: AppRole | string; className?: string; size?: "default" | "sm" }) {
  const meta = ROLE_BADGE[role as AppRole];
  if (!meta) return <Badge tone="info" className={className} title={role} aria-label={role}><Eye className="h-3 w-3" aria-hidden="true" /><span className="min-w-0 truncate">{role}</span></Badge>;
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone} className={cn("shrink-0", className)} title={meta.full} aria-label={meta.full}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span className="min-w-0 truncate">{meta.label}</span>
    </Badge>
  );
}
