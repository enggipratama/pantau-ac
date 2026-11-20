import { toastManager, siteToastManager } from "@/components/ui/toast";

let lastSuccess: string | number | undefined;
export function showToast(text: string) {
  if (lastSuccess !== undefined) toastManager.close(lastSuccess);
  lastSuccess = toastManager.add({ title: text, type: "success", timeout: 4000 });
}
export function showErrorToast(text: string) {
  toastManager.add({ title: text, type: "error", timeout: 5000 });
}
export function showSiteSwitchToast(siteName: string) {
  siteToastManager.add({id: "site-switch", title: "Site aktif diperbarui", description: siteName, type: "success", timeout: 2700});
}
