import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import type { OdooClient, OdooNoteModel } from "@/lib/integrations/odoo/types";

/**
 * Internal notes on Odoo records in the name of the staff or depot person who acted in the portal.
 * Queued in the portal first and retried until Odoo accepts them: a note is never lost, and the action that
 * queued it never waits on Odoo.
 */

const CLAIM_MS = 2 * 60_000;
const LOG_AT_ATTEMPT = 3;

/** 1m → 5m → 15m → 1h → 3h, then 3h for ever (no give-up). */
export function noteBackoffMs(attempts: number): number {
  const steps = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 3 * 60 * 60_000];
  return steps[Math.min(Math.max(attempts - 1, 0), steps.length - 1)];
}

function schedule(run: () => Promise<unknown>) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { after } = require("next/server") as typeof import("next/server");
    after(() => {
      void run();
    });
  } catch {
    void run();
  }
}

export function scheduleOdooNoteDrain(limit = 20): void {
  schedule(() => drainOdooNotes({ limit }).catch((error) => console.error("[odoo-notes] drain failed", error)));
}

/**
 * Queue a note for a person's portal action. Skips dealers (not Odoo users), unknown actors and records Odoo
 * has no id for. The same `dedupeKey` is queued once. Never throws.
 */
export async function queueOdooNote(
  input: {
    orderId: string | null;
    model: OdooNoteModel;
    resId: number | null | undefined;
    actorId: string | null | undefined;
    text: (name: string) => string;
    dedupeKey: string;
  },
  deps: { schedule?: boolean } = {}
): Promise<void> {
  try {
    if (!input.actorId || input.resId == null || !Number.isFinite(input.resId)) return;
    const actor = await prisma.user.findUnique({
      where: { id: input.actorId },
      select: { firstName: true, lastName: true, email: true, accountType: true },
    });
    if (!actor || actor.accountType === "DEALER") return;
    const name = [actor.firstName, actor.lastName].filter(Boolean).join(" ") || actor.email || "Portal user";
    try {
      await prisma.odooNote.create({
        data: {
          orderId: input.orderId,
          model: input.model,
          resId: input.resId,
          authorUserId: input.actorId,
          authorEmail: actor.email,
          authorName: name,
          body: input.text(name),
          dedupeKey: input.dedupeKey,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return;
      throw error;
    }
    if (deps.schedule !== false) scheduleOdooNoteDrain();
  } catch (error) {
    console.error("[odoo-notes] could not queue note", input.dedupeKey, error);
  }
}

/** Post due notes to Odoo. A failed note stays queued with a later retry time. */
export async function drainOdooNotes(
  opts: { limit?: number } = {},
  deps: { odoo?: OdooClient; now?: Date } = {}
): Promise<{ posted: number; failed: number }> {
  const odoo = deps.odoo ?? getOdooClient();
  const now = deps.now ?? new Date();
  let posted = 0;
  let failed = 0;
  const due = await prisma.odooNote.findMany({
    where: { status: "QUEUED", nextAttemptAt: { lte: now } },
    orderBy: { createdAt: "asc" },
    take: opts.limit ?? 40,
  });
  // A long drain is late for its later notes; claims and retries count from the real clock, not the start.
  const clock = () => Math.max(now.getTime(), Date.now());
  for (const note of due) {
    // Claim by pushing the retry time out, so a second drain running now skips this note.
    const claimed = await prisma.odooNote.updateMany({
      where: { id: note.id, status: "QUEUED", nextAttemptAt: note.nextAttemptAt },
      data: { nextAttemptAt: new Date(clock() + CLAIM_MS) },
    });
    if (claimed.count === 0) continue;
    try {
      const result = await odoo.postNote({
        model: note.model as OdooNoteModel,
        resId: note.resId,
        authorEmail: note.authorEmail,
        body: note.body,
      });
      await prisma.odooNote.update({
        where: { id: note.id },
        data: { status: "POSTED", postedAt: new Date(), odooMessageId: result.messageId, authorMatched: result.authorMatched, lastError: null },
      });
      posted += 1;
    } catch (error) {
      failed += 1;
      const attempts = note.attempts + 1;
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 300);
      await prisma.odooNote.update({
        where: { id: note.id },
        data: { attempts, lastError: message, nextAttemptAt: new Date(clock() + noteBackoffMs(attempts)) },
      });
      if (attempts === LOG_AT_ATTEMPT) {
        await logActivity({
          actorId: note.authorUserId,
          action: "ODOO_NOTE_WAITING",
          entity: "DealerOrder",
          entityId: note.orderId ?? undefined,
          meta: { model: note.model, resId: note.resId, error: message, note: note.body },
        });
      }
    }
  }
  return { posted, failed };
}
