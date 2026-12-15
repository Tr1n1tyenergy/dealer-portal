# Odoo notes in the person's name — design (approved 15 Dec 2026)

## Why
Every Odoo action the portal takes runs through one Odoo login (Dealer-Portal, res.users 126), so Odoo's
history shows "Dealer Portal" for work that Oscar, Finance or a depot manager actually did in the portal.
Adrian wants Odoo to show who did it. He chose **"stamp the person"** (option B) over acting in Odoo as each
person (option A: per-person Odoo API keys), and a **note queue** so a note is never lost (approach A below).

## Goals
1. After each person-driven portal action that changes Odoo, the affected Odoo record carries an internal note
   in that person's name, e.g. "OSCAR OCHIENG OTIENO — Note: Payment confirmed in the dealer portal: KES 400,000,
   Equity, ref ABC123 (DO-2026-000033)."
2. A note is never lost: stored in the portal first, retried until Odoo accepts it.
3. The portal action never waits on, or fails because of, a note.

## Non-goals
- Changing Odoo's own Created by / Approved by / Last modified by (they stay Dealer-Portal).
- Per-person Odoo logins or API keys.
- Notes for automatic steps with no person behind them (quotation created + HOD-approved when a dealer
  submits). Those stay "Dealer Portal" as today.
- A settings screen for linking users.

## Anti-goals (would be a failure even if it works)
- A note that emails the dealer or any follower (must be an internal note, `mail.mt_note`).
- A slow or down Odoo delaying Confirm & Receipt, Book order or the depot's KPC submit.
- A note posted twice for one action.

## Constraints
- Odoo 17 SaaS, JSON-RPC as Dealer-Portal (API key). `mail.thread.message_post` with `author_id`, `message_type:
  "comment"`, `subtype_xmlid: "mail.mt_note"` on the target record. **Unverified:** that Odoo accepts `author_id`
  of another partner from this login — needs one test note (Adrian's OK) before building on it.
- Live data (15 Dec): 12 active staff/depot portal users; 10 match an active internal Odoo user by email
  (all 3 depot accounts included); the 2 shared admin logins don't.
- Mock Odoo mode (local/tests) must work without network.
- Vercel cron runs once a day (03:00); drains also run in `after()` after actions (same as the email outbox).

## Approaches
- **A. Note queue (picked).** New table `OdooNote`; each action inserts a row in the same request, then a drain
  posts due rows to Odoo. Survives Odoo outages and killed requests. Cost: one migration.
- B. Retry inline (3 tries in a few seconds) — no migration, but loses the note if Odoo is down longer or the
  request is killed. Rejected: breaks "never lost".
- (Earlier) Act in Odoo as the person with their own API keys — rejected by Adrian (keys to store, missing rights).

## Design
**Table `OdooNote`**: id, orderId (nullable FK, cascade), model (`sale.order` | `account.payment` |
`stock.picking` | `account.move`), resId Int, authorUserId (portal User, nullable), authorEmail, authorName,
body (plain text), dedupeKey (unique — e.g. `payment-confirmed:<paymentId>:sale.order`), status
(QUEUED | POSTED), attempts, lastError, nextAttemptAt, postedAt, odooMessageId, createdAt, updatedAt.
Index (status, nextAttemptAt).

**Queue** `queueOdooNote({ orderId, model, resId, actor, body, dedupeKey })`: insert (skip on dedupeKey
conflict), then schedule a drain in `after()`. Never throws to the caller (logs instead).

**Drain** `drainOdooNotes({ limit })`: claim due rows (QUEUED and `nextAttemptAt <= now`, claimed by bumping
`nextAttemptAt` so two drains don't post the same row); for each: find the author's Odoo partner (res.users,
internal, active, login or email = authorEmail, case-insensitive; cached for the drain run); post the note —
author = that partner, or Dealer-Portal with "by <name> (<email>)" in the text when there is no match; on
success POSTED + odooMessageId; on failure attempts+1, lastError, nextAttemptAt = now + backoff
(1m, 5m, 15m, 1h, then 3h forever). **No dead state.** Runs: after every queued note, in the existing daily cron
route (drains notes too), and on staff order-page load (cheap: only due rows).

**Visibility:** after the 3rd failed attempt the drain writes one Activity Log entry ("Odoo note waiting:
<reason>") so staff can see notes stuck behind an Odoo problem.

**Odoo client:** `postNote({ model, resId, authorEmail, body }): Promise<{ messageId: number; authorMatched: boolean }>`
on `OdooClient`; mock returns a fake id; live does the res.users lookup + message_post.

**Where notes are queued** (after the action's own work succeeded):
| Action (portal) | Person | Odoo record(s) | Text |
|---|---|---|---|
| Confirm Payment & Receipt | staff | account.payment, sale.order | Payment confirmed in the dealer portal: KES …, bank, ref …, order ref |
| Reject Payment | staff | sale.order (+ account.payment if a draft existed) | Payment rejected in the dealer portal: KES …, reason |
| Booking (Book order, booking after Confirm & Receipt, page-load resume) | *(my call)* whoever pressed Book order; otherwise the person who confirmed the final payment — never someone who only opened the page | sale.order | Order booked in the dealer portal (order ref) |
| Generate PFI / Retry sync | staff | sale.order | PFI issued / quotation re-sent from the dealer portal |
| Depot KPC submit | depot user (`submittedById`) | *(my call, two notes)* stock.picking as soon as Odoo validates the delivery; account.move once the KRA invoice number exists | "KPC details submitted in the depot portal; delivery validated" / "KRA invoice … issued from the depot portal" |

## Calls made during the build (Adrian can overrule)
- Every note names the person in its text ("… in the dealer portal by Oscar Ochieng Otieno: …"), so the name
  shows even if Odoo keeps Dealer-Portal as author. If Odoo refuses the author, the note is posted again
  without `author_id` (Dealer-Portal), text unchanged — no separate fallback text needed.
- Notes are queued only for staff and depot accounts; dealer accounts are skipped (they are not Odoo users),
  which also keeps dealer-submit quotations as plain "Dealer Portal".

## Calls made in the builder check (Adrian can overrule)
- Booking notes name the person who started the booking, not a page viewer.
- KPC gets two notes, so the delivery isn't left without a note while KRA lags.
- No back-filling of notes for orders handled before launch.
- If the test note shows Odoo refuses or rewrites another author: every note is posted as Dealer-Portal with
  "by <name> (<email>)" in the text, and the res.users lookup is dropped.

## Left to the builder
- Exact note wording per action (short, includes the portal order ref).
- Where in each action the queue call sits, as long as it is after the action's own Odoo work succeeded.
- Whether the order-page drain trigger is needed once after() + cron exist (keep only if cheap).
