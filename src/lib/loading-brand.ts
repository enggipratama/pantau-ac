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
