import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { portalToAccountType, sameAccessConflictMessage } from "./access-accounts";

describe("access-accounts", () => {
  it("maps portal names to account types", () => {
    assert.equal(portalToAccountType("dealer"), "DEALER");
    assert.equal(portalToAccountType("depot"), "DEPOT");
    assert.equal(portalToAccountType("staff"), "INTERNAL");
    assert.equal(portalToAccountType(undefined), "INTERNAL");
  });

  it("explains same-family conflicts clearly", () => {
    assert.match(sameAccessConflictMessage("DEPOT", { status: "ACTIVE" }), /depot manager/);
    assert.match(sameAccessConflictMessage("DEALER", { status: "PENDING" }), /pending/);
    assert.match(sameAccessConflictMessage("INTERNAL", { status: "DISABLED" }), /disabled/);
  });
});
