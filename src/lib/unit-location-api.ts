import { createServerFn } from "@tanstack/react-start";
import { signedIn } from "./app-auth";
import { requireSite, sitesFor } from "./access.server";
import { getSql } from "./db";
import { siteKode } from "./schemas";
import { z } from "zod";

export const findUnitLocations = createServerFn({method:"GET"})
  .middleware([signedIn])
  .validator(z.object({site:siteKode,cn:z.string().trim().min(1).max(40)}))
  .handler(async ({data,context}) => {
    const {setResponseHeader}=await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control","private, no-store");
    const a=await requireSite(context.userId,data.site,"read");
    const sql=await getSql();
    const found=await sql<{cn_unit:string}>`select cn_unit from units where site_id=${a.site.id} and cn_unit=${data.cn} limit 1`;
    if(found.length) return {siteCode:a.site.kode, otherSites:[] as {kode:string;nama:string}[]};
    const sites=await sitesFor(a.viewer);
    const matches=await Promise.all(sites.filter(s=>s.id!==a.site.id).map(async site=>{
      const candidate=await sql<{cn_unit:string}>`select cn_unit from units where site_id=${site.id} and cn_unit=${data.cn} limit 1`;
      return candidate.length ? {kode:site.kode,nama:site.nama} : null;
    }));
    return {siteCode:a.site.kode, otherSites:matches.filter((s):s is {kode:string;nama:string}=>s!==null)};
  });
