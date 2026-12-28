/** A successful write and its display refresh are different outcomes. Never
 * retry a committed write merely because refreshing the display failed. */
export type RefreshRouter = {
  invalidate(options:{sync:true}):Promise<unknown>;
  state?:{matches?:readonly {status:string}[]};
};
export async function refreshSiteData(router:RefreshRouter, localRefresh?:()=>Promise<boolean|void>):Promise<boolean> {
  try {
    const results=await Promise.allSettled([router.invalidate({sync:true}),...(localRefresh?[localRefresh()]:[])]);
    return results.every(r=>r.status==="fulfilled"&&r.value!==false)
      &&!router.state?.matches?.some(m=>m.status==="error"||m.status==="notFound");
  }catch{return false;}
}
