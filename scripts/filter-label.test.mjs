import { test } from "node:test";
import assert from "node:assert/strict";
import { filterTriggerLabel } from "../src/lib/filter-label.ts";
test("filter trigger displays selected values in one line",()=>{
  assert.equal(filterTriggerLabel([]),"Filter lainnya");
  assert.equal(filterTriggerLabel(["HAJU"]),"HAJU");
  assert.equal(filterTriggerLabel(["HAJU","PDL","WHEEL"]),"HAJU +2");
  assert.equal(filterTriggerLabel([" ","Filter AC"]),"Filter AC");
});
