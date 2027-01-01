import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { webkit } from "playwright";
import * as XLSX from "xlsx";

const widths = [320, 375, 390, 430, 768, 1280];
const output = "test-results/reconciliation-layout";
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(
  workbook,
  XLSX.utils.aoa_to_sheet([
    [
      "NO",
      "DATE",
      "SECTION",
      "TIME",
      null,
      null,
      null,
      "UNIT CODE",
      "HM",
      null,
      "ACTIVITY",
      null,
      null,
      "MECHANIC",
    ],
    [null, null, null, null, null, null, null, null, null, "LOCATION", "PROBLEM", "ACTIVITY"],
    ["Column1"],
    [
      1,
      46235,
      null,
      null,
      null,
      null,
      null,
      "DT030-0001",
      16000,
      null,
      "PS 250",
      "Maintenance Component AC",
      null,
      "A",
    ],
  ]),
  "AGS 26",
);
const file = {
  name: "MACO_HISTORY ACTIVITY 2026 - Historical-File-Name-Long.xlsx",
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  buffer: Buffer.from(XLSX.write(workbook, { bookType: "xlsx", type: "buffer" })),
};

async function assertLayout(page, selector) {
  const issues = await page.locator(selector).evaluateAll((elements) => {
    const errors = [];
    for (const el of elements) {
      const bounds = el.getBoundingClientRect();
      if (el.scrollWidth > el.clientWidth + 2) errors.push(`Overflow: ${el.textContent}`);
      const children = [...el.children].filter((child) => {
        const rect = child.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && getComputedStyle(child).visibility !== "hidden";
      });
      for (const child of children) {
        const rect = child.getBoundingClientRect();
        if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)
          errors.push(`Outside container: ${child.textContent}`);
        if (child.scrollWidth > child.clientWidth + 2)
          errors.push(`Child overflow: ${child.textContent}`);
      }
      for (let i = 0; i < children.length; i++) {
        const a = children[i].getBoundingClientRect();
        for (const child of children.slice(i + 1)) {
          const b = child.getBoundingClientRect();
          if (
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
          ) {
            errors.push(`Overlap: ${children[i].textContent} / ${child.textContent}`);
          }
        }
      }
    }
    return errors;
  });
  assert.deepEqual(issues, [], selector);
}
test(
  "Historical reconciliation layout and selection on mobile and desktop WebKit",
  { timeout: 180_000 },
  async (t) => {
    await mkdir(output, { recursive: true });
    const server = await createServer({
      configFile: fileURLToPath(
        new URL("./reconciliation-layout/vite.config.mjs", import.meta.url),
      ),
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await webkit.launch({ headless: true });
    t.after(() => browser.close());
    for (const width of widths) {
      for (const scenario of ["manual", "actionable"]) {
        await t.test(`${width}px — ${scenario}`, async () => {
          const page = await browser.newPage({
            viewport: { width, height: width < 768 ? 844 : 900 },
            isMobile: width < 768,
            hasTouch: width < 768,
            deviceScaleFactor: width < 768 ? 2 : 1,
          });
          try {
            const errors = [];
            page.on("pageerror", (error) => errors.push(error.message));
            await page.goto(
              `http://127.0.0.1:8791/e2e/reconciliation-layout/index.html?case=${scenario}`,
            );
            await page
              .getByRole("button", { name: "Rekonsiliasi Historical", exact: true })
              .click();
            await page
              .getByRole("button", { name: "Pilih file Historical", exact: true })
              .waitFor();
            await assertLayout(page, "[data-reconcile-source] > div");
            if (width === 390 && scenario === "manual")
              await page.screenshot({ path: `${output}/390-upload.png` });
            await page.locator("input[type=file]").setInputFiles(file);
            await page.getByRole("button", { name: "Ganti file", exact: true }).waitFor();
            await assertLayout(page, "[data-reconcile-source] > div");
            await page.getByRole("button", { name: "Cek kesesuaian data", exact: true }).click();
            const toolbar = page.locator("[data-reconcile-toolbar]");
            await toolbar.waitFor();
            const selection = page.locator("[data-reconcile-selection]");
            const pagination = page.locator("[data-reconcile-pagination]");
            const n = scenario === "manual" ? "996" : "27";
            assert.match(await pagination.innerText(), new RegExp(`1–15 dari ${n}`));
            for (const selector of [
              "[data-reconcile-file]",
              '[aria-label="Ringkasan unit per tanggal"]',
              '[aria-label="Ringkasan unit per tanggal"] > button',
              '[aria-label="Cakupan hasil"]',
              '[aria-label="Jenis aktivitas"]',
              '[aria-label="Jenis aktivitas"] > button',
              "[data-reconcile-toolbar]",
              "[data-reconcile-pagination]",
              "article",
              "article > div:first-child",
            ])
              await assertLayout(page, selector);
            if (scenario === "manual") {
              assert.equal(await selection.count(), 0);
              assert.equal(await page.getByRole("button", { name: /Terpilih \(/ }).count(), 0);
              assert.equal(
                await page.getByRole("button", { name: /Tinjau 0 terpilih/ }).count(),
                0,
              );
            } else {
              await selection.waitFor();
              await assertLayout(page, "[data-reconcile-selection]");
              if (width < 768) {
                const [a, b] = await Promise.all([
                  selection.boundingBox(),
                  pagination.boundingBox(),
                ]);
                assert.ok(
                  a.y + a.height <= b.y + 1,
                  "Seleksi dan halaman harus berada di baris terpisah pada HP",
                );
              }
              await page.getByRole("checkbox", { name: "Pilih halaman" }).check();
              await page.getByRole("button", { name: "Tinjau 15 terpilih" }).waitFor();
              await page.getByRole("button", { name: "Pilih semua hasil" }).click();
              await page.getByRole("button", { name: "Tinjau 24 terpilih" }).waitFor();
              await page.getByRole("button", { name: "Kosongkan" }).click();
              await page.getByRole("button", { name: "Tinjau 0 terpilih" }).waitFor();
              const activity = page.locator('[aria-label="Jenis aktivitas"]');
              await activity.getByRole("button", { name: /Replace Part/ }).click();
              assert.match(await pagination.innerText(), /1–14 dari 14/);
              await page.getByRole("button", { name: "Pilih semua hasil" }).click();
              await page.getByRole("button", { name: "Tinjau 12 terpilih" }).waitFor();
              await page.getByRole("button", { name: "Kosongkan" }).click();
              await activity.getByRole("button", { name: /Catat HM/ }).click();
              assert.match(await pagination.innerText(), /1–13 dari 13/);
              await page.getByRole("button", { name: "Pilih semua hasil" }).click();
              await page.getByRole("button", { name: "Tinjau 12 terpilih" }).waitFor();
              await page.getByRole("button", { name: "Kosongkan" }).click();
              await activity.getByRole("button", { name: /Perlu dicek/ }).click();
              assert.match(await pagination.innerText(), /1–2 dari 2/);
              assert.equal(
                await page.getByRole("button", { name: "Pilih semua hasil" }).isDisabled(),
                true,
              );
              await page.getByRole("button", { name: "Perbedaan", exact: true }).click();
              assert.match(await pagination.innerText(), /1–15 dari 27/);
            }
            if (width === 390 || width === 320)
              await page.screenshot({ path: `${output}/${width}-${scenario}.png` });
            await page.getByRole("button", { name: "Halaman berikutnya" }).click();
            assert.match(
              await pagination.innerText(),
              new RegExp(`16–${scenario === "manual" ? "30" : "27"} dari ${n}`),
            );
            await page.getByRole("button", { name: "Halaman sebelumnya" }).click();
            assert.match(await pagination.innerText(), /1–15 dari/);
            if (scenario === "manual") {
              const first = page.locator("article").first();
              await first.getByText("Konfirmasi aktivitas", { exact: true }).click();
              await assertLayout(page, 'article:first-of-type [aria-label="Jenis catatan"]');
              const kind = width === 390 || width === 1280 ? "Replace Part" : "Catat HM";
              await first.getByRole("button", { name: kind, exact: true }).click();
              if (kind === "Replace Part") {
                await first.getByLabel(/Komponen diganti: Pilih komponen/).click();
                await page.getByRole("option", { name: "RECEIVER DRIER", exact: true }).click();
                await page.getByRole("button", { name: "Selesai (1)", exact: true }).click();
              }
              await first.getByRole("button", { name: "Tinjau klasifikasi" }).click();
              await first.getByText("Klasifikasi dikonfirmasi manual.", { exact: true }).waitFor();
              await selection.waitFor();
              await assertLayout(page, "[data-reconcile-selection]");
              await first.getByRole("checkbox", { name: "Pilih DT030-0000 2026-08-01" }).check();
              await page.getByRole("button", { name: "Tinjau 1 terpilih" }).click();
              await page.getByText("1 unit/tanggal terpilih", { exact: true }).waitFor();
              assert.equal(
                await page.getByRole("button", { name: "Simpan koreksi" }).isDisabled(),
                true,
              );
            }
            assert.deepEqual(errors, []);
          } finally {
            await page.close();
          }
        });
      }
    }
  },
);
