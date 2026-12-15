import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";

type Call = { model: string; method: string; args: unknown[]; kwargs: Record<string, unknown> };

/** A fake Odoo: records every execute_kw call; `answer` returns a result or throws to send a JSON-RPC error. */
describe("live Odoo client: notes in a person's name", () => {
  let server: Server;
  const calls: Call[] = [];
  let answer: (call: Call) => unknown = () => null;
  const saved = { ...process.env };

  before(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        const { params } = JSON.parse(body);
        res.setHeader("content-type", "application/json");
        if (params.service === "common") return res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: 7 }));
        const [, , , model, method, args, kwargs] = params.args;
        const call = { model, method, args, kwargs };
        calls.push(call);
        try {
          res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: answer(call) }));
        } catch (error) {
          res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { message: "Odoo Server Error", data: { message: String((error as Error).message) } } }));
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    Object.assign(process.env, {
      ODOO_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      ODOO_MODE: "live",
      ODOO_USERNAME: "test@example.com",
      ODOO_API_KEY: "not-a-real-key",
    });
  });

  beforeEach(() => {
    calls.length = 0;
    answer = () => null;
  });

  after(() => {
    server.close();
    for (const key of ["ODOO_BASE_URL", "ODOO_MODE", "ODOO_USERNAME", "ODOO_API_KEY"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  async function client() {
    const { LiveOdooClient } = await import("./live-client");
    return new LiveOdooClient();
  }
  const posts = () => calls.filter((c) => c.method === "message_post");

  it("posts an internal note authored by the person's Odoo partner", async () => {
    answer = (c) => (c.method === "search_read" ? [{ id: 82, partner_id: [501, "OSCAR OCHIENG OTIENO"] }] : 9001);
    const result = await (await client()).postNote({ model: "sale.order", resId: 44, authorEmail: "Otieno@Trinityenergyltd.com", body: "Order booked" });

    assert.deepEqual(result, { messageId: 9001, authorMatched: true });
    const lookup = calls.find((c) => c.model === "res.users")!;
    assert.match(JSON.stringify(lookup.args), /otieno@trinityenergyltd\.com/);
    assert.equal(posts().length, 1);
    assert.equal(posts()[0].model, "sale.order");
    assert.deepEqual(posts()[0].args, [[44]]);
    assert.deepEqual(posts()[0].kwargs, { body: "Order booked", message_type: "comment", subtype_xmlid: "mail.mt_note", author_id: 501 });
  });

  it("matches the email literally, so _ and % are not wildcards", async () => {
    answer = (c) => (c.method === "search_read" ? [] : 9004);
    await (await client()).postNote({ model: "sale.order", resId: 1, authorEmail: "j_doe%x@trinityenergyltd.com", body: "x" });
    const lookup = calls.find((c) => c.model === "res.users")!;
    assert.match(JSON.stringify(lookup.args), /j\\\\_doe\\\\%x@trinityenergyltd\.com/);
  });

  it("posts as Dealer-Portal when the email matches no Odoo user", async () => {
    answer = (c) => (c.method === "search_read" ? [] : 9002);
    const result = await (await client()).postNote({ model: "account.payment", resId: 5, authorEmail: "admin@trinityenergyltd.com", body: "Payment confirmed" });

    assert.deepEqual(result, { messageId: 9002, authorMatched: false });
    assert.equal(posts().length, 1);
    assert.equal("author_id" in posts()[0].kwargs, false);
  });

  it("posts again without the author when Odoo refuses another author", async () => {
    answer = (c) => {
      if (c.method === "search_read") return [{ id: 82, partner_id: [501, "OSCAR"] }];
      if (c.kwargs.author_id) throw new Error("Access denied");
      return 9003;
    };
    const result = await (await client()).postNote({ model: "stock.picking", resId: 7, authorEmail: "otieno@trinityenergyltd.com", body: "Delivery validated" });

    assert.deepEqual(result, { messageId: 9003, authorMatched: false });
    assert.equal(posts().length, 2);
    assert.equal("author_id" in posts()[1].kwargs, false);
  });

  it("throws when Odoo refuses the note itself, so the queue retries it", async () => {
    answer = (c) => {
      if (c.method === "search_read") return [];
      throw new Error("Odoo is down");
    };
    await assert.rejects((await client()).postNote({ model: "account.move", resId: 3, authorEmail: null, body: "KRA invoice" }), /Odoo is down/);
  });
});
