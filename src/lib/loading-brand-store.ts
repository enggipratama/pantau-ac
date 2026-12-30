import type { Sql } from "./db";
import { resolveLoadingBrand } from "./loading-brand";
export async function freezeLoadingBranding(tx:Sql,map:ReadonlyMap<string,string>){
  const name=map.get("brand.name")||"Pantau AC";
  const subtitle=map.get("brand.subtitle")??map.get("brand.short_name")??"Pantau AC";
  const prev=resolveLoadingBrand(map,name,subtitle);
  for(const [key,value] of [["brand.loading_title",prev.loadingTitle],["brand.loading_subtitle",prev.loadingSubtitle]] as const){
    await tx`insert into app_settings(key,value) values(${key},${value}) on conflict(key) do nothing`;
  }
}
