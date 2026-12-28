import type { BadgeTone } from "@/lib/button-style";
import type { WorkCategory } from "@/lib/work-category";
import type { PermitStatus } from "@/lib/employee-biodata";
import type { EvaluationStatus } from "@/lib/post-service";
import type { PsStatus } from "@/lib/ps-planning";

export const PS_BADGE_TONE = {
  baseline:"warning", hm:"hm", overdue:"overdue", due:"urgent", upcoming:"ok", pending:"prepare",
} satisfies Record<PsStatus,BadgeTone>;

export const EVALUATION_BADGE_TONE = {
  new:"prepare", open:"progress", changed:"warning", done:"ok", cancelled:"history", invalid:"danger", scheduled:"scheduled",
} satisfies Record<EvaluationStatus,BadgeTone>;

export const PERMIT_BADGE_TONE = {
  missing:"warning", expired:"overdue", today:"urgent", mcu:"prepare", upcoming:"ok",
} satisfies Record<PermitStatus,BadgeTone>;

export const PROCUREMENT_BADGE_TONE = {
  new:"neutral", requested:"prepare", ordered:"scheduled", shipping:"progress", partial:"warning", available:"ok",
} satisfies Record<string,BadgeTone>;

export const WORK_BADGE_TONE = {
  open:"prepare", scheduled:"scheduled", done:"ok", cancelled:"history",
} satisfies Record<string,BadgeTone>;

export const PRIORITY_BADGE_TONE = {
  normal:"info", high:"urgent", critical:"overdue",
} satisfies Record<string,BadgeTone>;

const CATEGORY_TONES:Readonly<Record<string,BadgeTone>> = {
  ps250:"info", ps500:"progress", ps1000:"scheduled", ps2000:"hm",
  goh:"steel", pi:"ok", "breakdown-schedule":"prepare", "breakdown-unschedule":"danger",
};

export function workCategoryBadgeTone(category:WorkCategory|null|undefined):BadgeTone {
  if(!category)return "warning";
  return CATEGORY_TONES[category.code] ?? (category.behavior==="breakdown"?"danger":"scheduled");
}

export const activityBadgeTone = (kind:"GANTI KOMPONEN"|"UPDATE HM"):BadgeTone => kind==="UPDATE HM"?"hm":"steel";
