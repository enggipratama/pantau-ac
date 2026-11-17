import { toast } from "sonner";

/** Success toast via Sonner (one at a time, hides itself after 4 seconds). */
export function showToast(text: string) {
  toast.dismiss();
  toast.success(text);
}

export function showErrorToast(text: string) {
  toast.error(text);
}
