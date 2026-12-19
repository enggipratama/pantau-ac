import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const file = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");

test("mobile navigation is visible below 1024px and desktop rail starts at 1024px", () => {
  const shell = file("src/components/shell.tsx");
  const styles = file("src/styles.css");
  assert.match(shell, /app-icon-rail[^\n]*lg:flex/);
  assert.match(shell, /Menu utama mobile[^\n]*lg:hidden/);
  assert.match(shell, /app-layout flex min-h-dvh flex-col lg:flex-row/);
  assert.match(styles, /@media \(max-width: 1023\.98px\)/);
  assert.match(styles, /@media \(min-width: 1024px\)/);
});

test("settings and master tabs fit narrow screens without clipped scroll-list items", () => {
  const pengaturan = file("src/routes/_app/pengaturan.tsx");
  assert.match(pengaturan, /<TabsList[^\n]*overflow-x-auto[^\n]*sm:grid-cols-5/);
  const master = file("src/routes/_app/master.tsx");
  assert.match(master, /<TabsList[^\n]*grid-cols-[23]/);
  assert.doesNotMatch(master, /<TabsList[^\n]*overflow-x-auto/);
});

test("empty filter shows readable option label not the sentinel", () => {
  const source = file("src/components/select-field.tsx");
  assert.match(source, /options\.find\(\(option\) => option\.value === value\)\?\.label/);
  assert.doesNotMatch(source, /<SelectValue\s*\/>/);
});

test("HM progress fill uses the same height as mobile track", () => {
  const source = file("src/components/part-card.tsx");
  assert.match(source, /denseMobile \? "h-1\.5 lg:h-2" : "h-2"/);
  assert.match(source, /className=\{\x60h-full rounded-md \$\{part\.status/);
  assert.doesNotMatch(source, /className=\{\x60h-2 rounded-md \$\{part\.status/);
});

test("form modal uses mobile drawer below 768px", () => {
  const source = file("src/components/ui.tsx");
  assert.match(source, /useMediaQuery\("\(min-width: 768px\)"\)/);
});
