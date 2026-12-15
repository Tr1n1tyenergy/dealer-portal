import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EPRA_TEMP_PRICES_BY_WAREHOUSE,
  epraUnitPriceForStation,
  epraUnitPriceForWarehouse,
} from "./epra-temp-prices";

describe("EPRA prices 15 Dec 2026 – 14 Jan 2027 (KSh 3.00 lower than 15 Nov – 14 Dec)", () => {
  it("stores the maximum pump prices exactly as EPRA published them (Annex I)", () => {
    const published = {
      LAKE_OIL_NRB: [223.96, 224.76],
      KPC_NAKURU: [222.73, 223.93],
      KPC_ELDORET: [223.51, 224.71],
      KPC_KISUMU: [223.51, 224.71],
    } as const;
    for (const [key, [pms, ago]] of Object.entries(published)) {
      const row = EPRA_TEMP_PRICES_BY_WAREHOUSE[key as keyof typeof published];
      assert.deepEqual([row.pms, row.ago, row.periodFrom, row.periodTo], [pms, ago, "2026-12-15", "2027-01-14"], key);
    }
  });

  it("charges dealers the EPRA price itself (the KSh 3 discount ended in October 2026)", () => {
    assert.equal(epraUnitPriceForWarehouse("KPC_NAKURU", "PMS"), 222.73);
    assert.equal(epraUnitPriceForWarehouse("KPC_NAKURU", "AGO"), 223.93);
    assert.equal(epraUnitPriceForWarehouse("LAKE_OIL_NRB", "AGO"), 224.76);
    assert.equal(epraUnitPriceForWarehouse("KPC_KISUMU", "PMS"), 223.51);
    assert.equal(epraUnitPriceForStation("nakuru", "PMS"), 222.73);
  });
});
