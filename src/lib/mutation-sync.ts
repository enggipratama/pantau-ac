import { refreshSiteData, type RefreshRouter } from "@/lib/mutation-refresh";
import { showErrorToast, showToast } from "@/lib/toast";
import { toastManager } from "@/lib/toast-manager";

/** Invalidate the parent site snapshot and route-specific loaders, including
 * cached routes; await the active data, not just the revalidation trigger.
 * Local non-router lists may refresh in parallel. The write is already committed. */
export async function syncAfterMutation(router:RefreshRouter, successText?:string, localRefresh?:()=>Promise<boolean|void>):Promise<boolean>{
  const id=toastManager.add({title:"Menyinkronkan data…",type:"loading",timeout:0});
  const synced=await refreshSiteData(router,localRefresh);
  toastManager.close(id);
  if(synced){if(successText)showToast(successText);}
  else showErrorToast("Perubahan tersimpan. Tampilan belum diperbarui; muat ulang halaman, jangan simpan ulang.");
  return synced;
}
