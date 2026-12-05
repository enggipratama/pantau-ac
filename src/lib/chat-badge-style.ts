export type ChatCustomBadge = { id: number; label: string; tone: "steel" | "blue" | "green" | "amber" | "purple" };

export const CHAT_BADGE_TONES: { value: ChatCustomBadge["tone"]; label: string }[] = [
  { value: "steel", label: "Biru industrial" },
  { value: "blue", label: "Biru" },
  { value: "green", label: "Hijau" },
  { value: "amber", label: "Emas" },
  { value: "purple", label: "Ungu" },
];

