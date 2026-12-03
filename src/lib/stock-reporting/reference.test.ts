import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildStockReportReference,
  monetarySidebarStatus,
  stationCodeForReference,
  wetResolutionLabel,
} from "./reference";

describe("buildStockReportReference", () => {
  it("matches SSR-CODE-YYYY-MM-DD", () => {
    assert.equal(stationCodeForReference("kitale"), "KITALE");
    assert.equal(
      buildStockReportReference({
        stationCode: "kitale",
        reportingDate: new Date(Date.UTC(2026, 10, 6)),
      }),
      "SSR-KITALE-2026-11-06"
    );
  });
});

describe("wetResolutionLabel", () => {
  it("maps loss and balanced outcomes", () => {
    assert.equal(wetResolutionLabel("RECORD_LOSS", "VARIANCE_RECORDED"), "Recorded as Loss");
    assert.equal(wetResolutionLabel("BALANCED", "BALANCED"), "Balanced");
  });

  it("never states an outcome before the dealer has finished the step", () => {
    assert.equal(wetResolutionLabel("NONE", "NOT_STARTED"), "Not started");
    assert.equal(wetResolutionLabel("NONE", "VARIANCE_DETECTED"), "Variance not resolved");
    assert.equal(wetResolutionLabel("RECORD_LOSS", "VARIANCE_DETECTED"), "Variance not resolved");
    assert.equal(wetResolutionLabel("REVIEW_READINGS", "READINGS_UNDER_REVIEW"), "Readings under review");
    assert.equal(wetResolutionLabel("MATCH_DELIVERY", "DELIVERY_MATCHING"), "Delivery being matched");
    assert.equal(wetResolutionLabel("NONE", "PENDING_APPROVAL"), "Pending approval");
  });
});

describe("monetarySidebarStatus", () => {
  it("words every state, including a report that is not finished", () => {
    assert.equal(monetarySidebarStatus("BALANCED"), "Balanced");
    assert.equal(monetarySidebarStatus("SHORTAGE"), "Shortage");
    assert.equal(monetarySidebarStatus("OVERAGE"), "Overage");
    assert.equal(monetarySidebarStatus("NOT_STARTED"), "Not started");
    assert.equal(monetarySidebarStatus("INCOMPLETE"), "Incomplete");
  });
});
