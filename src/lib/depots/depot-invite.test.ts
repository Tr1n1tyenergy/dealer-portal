import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isOperationalDepotCode, OPERATIONAL_DEPOTS } from "./catalog";

describe("operational depot catalog", () => {
  it("lists the four loading terminals with invite-friendly names", () => {
    assert.deepEqual(
      OPERATIONAL_DEPOTS.map((d) => d.code),
      ["KPC_NAKURU", "KPC_ELDORET", "KPC_KISUMU", "LAKE_OIL_NRB"]
    );
    assert.equal(OPERATIONAL_DEPOTS.find((d) => d.code === "KPC_NAKURU")?.name, "KPC Nakuru");
    assert.equal(OPERATIONAL_DEPOTS.find((d) => d.code === "LAKE_OIL_NRB")?.name, "Lake Oil Nairobi");
  });

  it("accepts only operational codes", () => {
    assert.equal(isOperationalDepotCode("KPC_ELDORET"), true);
    assert.equal(isOperationalDepotCode("NBI-DEPOT"), false);
    assert.equal(isOperationalDepotCode("random"), false);
  });
});
