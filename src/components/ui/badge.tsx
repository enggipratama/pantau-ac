import * as React from "react";
import type { VariantProps } from "class-variance-authority";
import { Eye, Globe, Shield, ShieldCheck, type LucideIcon } from "lucide-react";
import { badgeVariants, type BadgeTone } from "@/lib/button-style";
import { cn } from "@/lib/cn";

export function Badge({ className, tone, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span {...props} data-slot="badge" data-tone={tone ?? "neutral"} className={cn(badgeVariants({ tone: tone ?? "neutral" }), className)} />;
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
