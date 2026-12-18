import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("createQuotation auto HOD removal", () => {
  it("does not call approveFuelQuotation from createQuotation", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/integrations/odoo/live-client.ts"), "utf8");
    const createStart = src.indexOf("async createQuotation(");
    const createEnd = src.indexOf("\n  /**", createStart + 10);
    const body = src.slice(createStart, createEnd > 0 ? createEnd : createStart + 8000);
    assert.equal(body.includes("approveFuelQuotation("), false);
    assert.match(body, /Draft only|do not auto HOD/i);
  });

  it("advanceFuelOrder refuses draft/pending_hod without approving", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/integrations/odoo/live-client.ts"), "utf8");
    const start = src.indexOf("private async advanceFuelOrder");
    const body = src.slice(start, start + 2500);
    assert.match(body, /QuotationApprovalRequiredError/);
    assert.doesNotMatch(body.slice(0, 1200), /method = "action_hod_approve_quotation"/);
    assert.doesNotMatch(body.slice(0, 1200), /method = "action_submit_for_approval"/);
  });
});
