import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { formatDayLong, fromIsoDate, toIsoDate } from "@/lib/date-iso";

describe("date-iso", () => {
  it("round-trips ISO without timezone shift", () => {
    for (const iso of ["2026-11-17", "2026-01-01", "2024-02-29", "2026-12-31"]) assert.equal(toIsoDate(fromIsoDate(iso)!), iso);
  });
  it("rejects bad input", () => {
    assert.equal(fromIsoDate(""), null);
    assert.equal(fromIsoDate("17/11/2026"), null);
  });
  it("formats Indonesian short month", () => {
    assert.equal(formatDayLong(fromIsoDate("2026-11-17")!), "17 Nov 2026");
    assert.equal(formatDayLong(fromIsoDate("2026-08-05")!), "5 Agu 2026");
    assert.equal(formatDayLong(fromIsoDate("2026-05-01")!), "1 Mei 2026");
  });
});
