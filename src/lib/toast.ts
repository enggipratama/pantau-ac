import { toast } from "sonner";

/** Success toast via Sonner (one at a time, hides itself after 4 seconds). */
export function showToast(text: string) {
  toast.dismiss();
  toast.success(text);
}

export function showErrorToast(text: string) {
  toast.error(text);
}

/** Site switch confirmation is shown at the top, away from the mobile bottom navigation/FAB. */
export function showSiteSwitchToast(siteName: string) {
  toast.dismiss();
  toast.success("Site aktif diperbarui", {
    id: "site-switch",
    description: siteName,
    position: "top-center",
    duration: 2700,
  });
}
