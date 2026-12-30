import { PAGE_BG } from "./site-rules.ts";

/** Independent loading branding. Before the first custom save, preserve the
 * previously displayed web name/subtitle. Blank subtitle is intentional. */
export function resolveLoadingBrand(map:ReadonlyMap<string,string>,name:string,subtitle:string){
  return {
    loadingTitle:map.get("brand.loading_title")?.trim()||name,
    loadingSubtitle:map.get("brand.loading_subtitle")??subtitle,
  };
}
export function loadingLetterDelay(index:number,length:number,duration:number){
  const step=duration===1500?60:90;
  return Math.round(index*Math.min(step,Math.max(0,(duration*.8-550)/Math.max(1,length-1))));
}

/** Match the browser tint to the full-screen loading surface, then restore the
 * page's normal tint on unmount. Do not alter the PWA manifest or app header. */
export function setLoadingThemeColor(doc: Document, background: string): () => void {
  const existing = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const meta = existing ?? doc.createElement("meta");
  const before = meta.getAttribute("content");
  // If the document already uses the loading color, preserve the page color.
  const previous = before === background ? PAGE_BG : before;
  if (!existing) {
    meta.setAttribute("name", "theme-color");
    doc.head.append(meta);
  }
  meta.setAttribute("content", background);
  return () => {
    // Do not clobber a later route's own theme color.
    if (meta.getAttribute("content") !== background) return;
    if (!existing) meta.remove();
    else if (previous === null) meta.removeAttribute("content");
    else meta.setAttribute("content", previous);
  };
}
