import { z } from "zod";
import { MAX_WHOLE_HM } from "./strict-numbers.ts";

/**
 * Input shapes for every server function in `api.ts`. These only check types and
 * sizes; the business rules (date in the future, HM going down, unknown unit…)
 * stay in the handlers so they can answer with a clear Indonesian message.
 */
const text = (max = 120) => z.string().max(max);
const id = z.number().int().positive();
const hm = z.number().int().min(0).max(MAX_WHOLE_HM);
const day = z.string().max(10);
const jenis = z.enum(["GANTI KOMPONEN", "UPDATE HM"]);
/** Active site kode on every site-scoped call. Access is checked on the server (requireSite). */
export const siteKode = z.string().regex(/^[a-z0-9][a-z0-9-]{1,19}$/);

export const unitSchema = z.object({
  site: siteKode,
  originalCn: text(40),
  cn: text(40),
  model: text(),
  eqType: text(),
  kategori: text(),
  section: text(),
  status: text(20),
  avgOverride: z.number().min(0).max(24).nullable(),
});

export const componentSchema = z.object({
  site: siteKode,
  id: id.nullable(),
  nama: text(),
  // Target SPO harus > 0; 0 berarti belum ada target (engine memperlakukannya begitu untuk data lama).
  spoHm: z.number().int().min(1).max(1_000_000),
  brand: text(),
  status: text(20),
});

export const problemSchema = z.object({ site: siteKode, id: id.nullable(), nama: text(), workCategoryCode:z.string().trim().min(1).max(80).nullable().optional() });

export const categorySchema = z.object({
  site: siteKode,
  id: id.nullable(),
  nama: text(),
  avgHmHari: z.number().min(0).max(24),
});

export const siteSchema = z.object({ site: siteKode });
export const idSchema = z.object({ site: siteKode, id });
export const cnSchema = z.object({ site: siteKode, cn: text(40) });

export const inputSchema = z.object({
  site: siteKode,
  jenis,
  cn: text(40),
  tanggal: day,
  hm: hm.nullable(),
  ackMissingHm: z.boolean().optional(),
  lines: z.array(z.object({ komponen: text(), problem: text() })).max(20),
  mechanicName: text().optional(),
  mechanicIds: z.array(id).max(30).optional(),
  problem: text().nullable().optional(),
  note: text(1000).optional(),
});

export const eventEditSchema = z.object({
  site: siteKode,
  id,
  tanggal: day,
  hm: hm.nullable(),
  ackMissingHm: z.boolean().optional(),
  komponen: text().nullable(),
  problem: text().nullable(),
  mechanicName: text().nullable().optional(),
  mechanicIds: z.array(id).max(30).optional(),
  note: text(1000).nullable().optional(),
});

export const importRowSchema = z.object({
  excelRow: z.number().int().min(1).max(1_048_576).optional(),
  excelSheet: z.enum(["Replace Part","Catat HM"]).optional(),
  jenis,
  cn: text(40),
  tanggal: text(20),
  hm: hm.nullable(),
  komponen: text().nullable(),
  problem: text().nullable(),
  mechanicName: text().nullable().optional(),
  note: text(1000).nullable().optional(),
});

export const MAX_IMPORT_ROWS = 8000;

export const importSchema = z.object({
  site: siteKode,
  sourceSite:siteKode.optional(),
  rows: z.array(importRowSchema).min(1).max(MAX_IMPORT_ROWS),
  updateMechanics: z.boolean().optional(),
  fillHmWork: z.boolean().optional(),
  reviewedSignature: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  selectedRows: z.array(z.number().int().min(0).max(MAX_IMPORT_ROWS-1)).min(1).max(MAX_IMPORT_ROWS).optional(),
  ackMissingHm: z.boolean().optional(),
});

export type UnitInput = z.infer<typeof unitSchema>;
export type ImportRow = z.infer<typeof importRowSchema>;
