import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { parseMasterWorkbook } from "./master-excel.ts";

function file(sheets: Record<string, unknown[][]>) {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

test("master template headers parse all four types and ignore blank rows", async () => {
  const result = await parseMasterWorkbook(file({
    UNIT: [["CN_UNIT", "EQ_MODEL", "EQ_TYPE", "KATEGORI", "SECTION", "STATUS", "AVG_HM_HARI"], ["DT001", "FMX", "DUMP TRUCK", "", "PPS", "Aktif", 12]],
    KOMPONEN: [["NAMA_KOMPONEN", "SPO_HM", "BRAND", "STATUS"], ["COMPRESSOR", 8000, "DENSO", "Aktif"]],
    KERUSAKAN: [["NAMA_KERUSAKAN"], ["RUSAK"]],
    KATEGORI: [["NAMA_KATEGORI", "AVG_HM_HARI"], ["DUMP TRUCK", 12]],
    PETUNJUK: [["Contoh, tidak diimpor"]],
  }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.count, 4);
  assert.equal(result.data.units[0].cn, "DT001");
  assert.equal(result.data.units[0].avgOverride, 12);
  assert.equal(result.data.components[0].spoHm, 8000);
  assert.equal(result.data.problems[0].nama, "RUSAK");
  assert.equal(result.data.categories[0].nama, "DUMP TRUCK");
});

test("invalid master values reject the workbook before any server write", async () => {
  const result = await parseMasterWorkbook(file({
    KOMPONEN: [["NAMA_KOMPONEN", "SPO_HM", "BRAND", "STATUS"], ["COMPRESSOR", "not-a-number", "", "Aktif"]],
  }));
  assert.equal(result.count, 1);
  assert.ok(result.errors.length);
  assert.equal(result.data.components.length, 0);
});

test("missing required columns are rejected", async () => {
  const result = await parseMasterWorkbook(file({
    UNIT: [["CN_UNIT"], ["DT001"]],
  }));
  assert.ok(result.errors.some((error) => error.includes("kolom wajib")));
});

test("master parser rejects files above 2,000 rows without writing data", async () => {
  const large = [["NAMA_KERUSAKAN"], ...Array.from({ length: 2001 }, (_, i) => [`KERUSAKAN-${i}`])];
  const result = await parseMasterWorkbook(file({ KERUSAKAN: large }));
  assert.ok(result.errors.some((msg) => msg.includes("2.000")));
  assert.equal(result.data.problems.length, 0);
});
