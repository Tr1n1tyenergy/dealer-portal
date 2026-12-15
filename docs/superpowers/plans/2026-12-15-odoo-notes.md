# Odoo notes in the person's name — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After a staff or depot person's portal action changes Odoo, the Odoo record gets an internal note in that person's name; notes are queued and retried until posted.

**Architecture:** `OdooClient.postNote` (live: res.users lookup by email + `message_post` as `mail.mt_note`, retry without author on refusal); `OdooNote` table as a queue with `queueOdooNote` / `drainOdooNotes` (backoff 1m→3h, no dead state); call sites in payment review, quotation/PFI, booking and KPC delivery.

**Tech Stack:** Next.js 15, Prisma 6 (Postgres), node:test via tsx.

**Spec:** `docs/superpowers/specs/2026-12-15-odoo-notes-design.md`

## Global Constraints
- Internal note only: `message_type: "comment"`, `subtype_xmlid: "mail.mt_note"`.
- Body always names the person: "<What happened> in the <dealer|depot> portal by <Name>: <details> (<order ref>)".
- Never throw from `queueOdooNote` into the caller; the action never waits on Odoo for a note.
- Backoff 1m, 5m, 15m, 1h, then 3h forever — no give-up state.
- Notes only for accounts whose `accountType` is not DEALER.
- Branch is stacked on `fix/double-booking-activity-log` (merge that PR first). Migration must run on production before merge.

## Review Focus
1. Odoo down for hours: notes stay QUEUED, retried, never marked dead; the action still succeeds.
2. Two drains at once (after() + cron): each note posted once.
3. A dealer submitting an order: no note queued.
4. Page-view booking resume: booking note names the final payment's confirmer, not the viewer.
5. Same action retried (KPC worker retries, booking resumes): one note per action (dedupeKey).

---

### Task 1: `postNote` on the Odoo clients
**Files:** Modify `src/lib/integrations/odoo/types.ts`, `live-client.ts`, `client.ts` (Mock + Unconfigured). Test: create `src/lib/integrations/odoo/live-client.notes.test.ts` (register in `test` script).
**Interfaces — Produces:** `postNote(input: { model: OdooNoteModel; resId: number; authorEmail: string | null; body: string }): Promise<{ messageId: number; authorMatched: boolean }>`; `type OdooNoteModel = "sale.order" | "account.payment" | "stock.picking" | "account.move"`.
- [ ] Failing tests (fake Odoo server, as in live-client.payments.test.ts): matched email → `res.users.search_read` then `message_post` on `[[resId]]` with `author_id` = partner, `subtype_xmlid: "mail.mt_note"`, `message_type: "comment"`, result `{ messageId, authorMatched: true }`; no user → `message_post` without `author_id`, `authorMatched: false`; author attempt errors → second `message_post` without `author_id`; both error → throws.
- [ ] Implement; mock returns an increasing fake id; Unconfigured fails like its other methods. `npm test` green except known failures. Commit.

### Task 2: `OdooNote` queue
**Files:** `prisma/schema.prisma` (+ `DealerOrder.odooNotes`), migration `prisma/migrations/20261215120000_odoo_notes/migration.sql`, create `src/lib/orders/odoo-notes.ts`, `src/lib/orders/odoo-notes.db.test.ts`, `src/lib/orders/odoo-notes.test.ts`; modify `src/app/api/internal/order-notifications/drain/route.ts` (also drain notes).
**Interfaces — Produces:** `queueOdooNote(input: { orderId: string | null; model: OdooNoteModel; resId: number | null | undefined; actorId: string | null | undefined; text: (name: string) => string; dedupeKey: string }): Promise<void>`; `drainOdooNotes(opts?: { limit?: number }, deps?: { odoo?: OdooClient; now?: Date }): Promise<{ posted: number; failed: number }>`; `noteBackoffMs(attempts: number): number`; `scheduleOdooNoteDrain(): void`.
- [ ] Failing tests: backoff 1m/5m/15m/1h/3h and 3h at attempt 20; queue skips dealer actor, missing actor, missing resId; same dedupeKey twice → one row; drain posts and sets POSTED/odooMessageId/postedAt; failing client → QUEUED, attempts+1, nextAttemptAt in future, still QUEUED after 10 failed drains; one ActivityLog `ODOO_NOTE_WAITING` at the 3rd failure; two concurrent drains → postNote called once per row.
- [ ] Schema + migration (`prisma migrate diff` from the old schema file), `prisma db push` on tri_test, implement, green. Commit.

### Task 3: Notes at the action points
**Files:** `src/lib/orders/service.ts` (reviewPayment, syncQuotation, generatePfi, continuePaidOrder/bookClaimedOrder), `src/lib/orders/internal-order-actions.ts` (page-view flag), `src/lib/orders/kpc-delivery.ts`; tests in `src/lib/orders/odoo-notes.db.test.ts` and `booking.db.test.ts`.
**Interfaces — Consumes:** `queueOdooNote`. **Produces:** `continuePaidOrder(orderId, actorId, odoo?, noteAuthorId: string | null = actorId)`; `resumeBookingIfNeeded(orderId, actorId, opts?: { pageView?: boolean })`.
- [ ] Failing tests: staff confirm of a payment on an order with a quotation → notes for sale.order (and account.payment when `odooPaymentId`) naming the staff member; booking via continuePaidOrder → one sale.order note naming the actor; with `noteAuthorId = null` → names the confirmer of the last CONFIRMED payment.
- [ ] Wire: confirm/reject (dedupe `payment-<confirmed|rejected>:<paymentId>:<model>`), quotation created by staff (`quotation:<orderId>`), PFI by staff (`pfi:<orderId>`), booked (`booked:<orderId>`), KPC validated on stock.picking (`kpc-validated:<processId>`) and KRA invoice on account.move (`kra-invoice:<processId>`); scheduleBookingResume passes `pageView`. Green. Commit.

### Task 4: Drain on staff order page + checks
- [ ] Staff order page schedules `scheduleOdooNoteDrain()` (only due rows, limit 20).
- [ ] Migrate tri_audit, local server: confirm a payment as admin → OdooNote row POSTED via mock. tsc, lint, `npm test`, `npm run test:db`, `next build`. Commit.

### Final
Fresh whole-branch review; fixes test-first; push commands, PR page with migration warning; ask Adrian for the one live test note.
