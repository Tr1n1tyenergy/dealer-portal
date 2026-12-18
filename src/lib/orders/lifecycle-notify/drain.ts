import { emailDeliveryConfigured, sendEmail } from "@/lib/email";
import { runAfterResponse } from "@/lib/after-response";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity";
import { renderLifecycleEmail } from "./templates";
import type { LifecyclePayload, OrderLifecycleEventType, RecipientKind } from "./types";
import type { PrismaClient } from "@prisma/client";

const MAX_ATTEMPTS = 6;
/** A status email this old is news nobody needs any more: mark it EXPIRED instead of sending it. */
const STALE_AFTER_MS = 6 * 60 * 60_000;
/** A PROCESSING row untouched this long lost its sender (cut off); keep it above every route's maxDuration (300 s). */
const STUCK_AFTER_MS = 10 * 60_000;

/** Exported for tests — 1m → 5m → 15m → 1h → 3h. */
export function backoffMs(attempts: number): number {
  const steps = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 3 * 60 * 60_000];
  return steps[Math.min(Math.max(attempts - 1, 0), steps.length - 1)] ?? 60 * 60_000;
}

export function scheduleOrderNotificationDrain(): void {
  runAfterResponse(async () => {
    try {
      await drainOrderNotificationOutbox({ limit: 40 });
    } catch (error) {
      console.error("[orders] notification outbox drain failed", error);
    }
  });
}

type DrainDeps = {
  send?: (message: { to: string; subject: string; html: string }) => Promise<{ id: string; skipped?: true }>;
  configured?: () => boolean;
  now?: Date;
  /** Injectable Prisma client (tests). */
  db?: PrismaClient;
};

/**
 * Claim and send queued/failed deliveries. Never throws to order processing.
 */
export async function drainOrderNotificationOutbox(
  opts: { limit?: number } = {},
  deps: DrainDeps = {}
): Promise<{ processed: number; accepted: number; failed: number; dead: number }> {
  const send = deps.send ?? sendEmail;
  const configured = deps.configured ?? emailDeliveryConfigured;
  const now = deps.now ?? new Date();
  const prisma = deps.db ?? defaultPrisma;
  const limit = opts.limit ?? 40;
  let processed = 0;
  let accepted = 0;
  let failed = 0;
  let dead = 0;

  if (!configured()) {
    return { processed, accepted, failed, dead };
  }

  await prisma.orderNotificationDelivery.updateMany({
    where: { status: { in: ["QUEUED", "FAILED", "PROCESSING"] }, createdAt: { lt: new Date(now.getTime() - STALE_AFTER_MS) } },
    data: { status: "EXPIRED", nextAttemptAt: null, lastError: "Not sent: still waiting 6 hours after the order event." },
  });
  const stuck = { status: "PROCESSING", updatedAt: { lt: new Date(now.getTime() - STUCK_AFTER_MS) } };

  const due = await prisma.orderNotificationDelivery.findMany({
    where: {
      OR: [
        { status: "QUEUED", nextAttemptAt: { lte: now } },
        { status: "FAILED", nextAttemptAt: { lte: now } },
        stuck,
      ],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    include: { event: true },
  });

  for (const row of due) {
    processed += 1;
    const claimed = await prisma.orderNotificationDelivery.updateMany({
      where: {
        id: row.id,
        OR: [
          { status: { in: ["QUEUED", "FAILED"] }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
          stuck,
        ],
      },
      data: { status: "PROCESSING", attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) continue;

    const current = await prisma.orderNotificationDelivery.findUniqueOrThrow({ where: { id: row.id } });
    try {
      let payload: LifecyclePayload;
      try {
        payload = JSON.parse(row.event.payloadJson) as LifecyclePayload;
      } catch {
        payload = {
          orderReference: row.event.orderId ?? "Advance payment",
          dealerName: "Dealer",
          stationName: "Station",
          occurredAt: row.event.createdAt.toISOString(),
        };
      }

      const rendered = renderLifecycleEmail({
        type: row.event.type as OrderLifecycleEventType,
        orderId: row.event.orderId,
        payload,
        kind: row.recipientKind as RecipientKind,
      });

      const result = await send({
        to: row.recipientEmail,
        subject: current.subject || rendered.subject,
        html: rendered.html,
      });

      await prisma.orderNotificationDelivery.update({
        where: { id: row.id },
        data: {
          status: "ACCEPTED",
          providerMessageId: result.id,
          acceptedAt: new Date(),
          lastError: null,
          nextAttemptAt: null,
          subject: rendered.subject,
          templateKey: rendered.templateKey,
        },
      });
      accepted += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const attempts = current.attempts;
      if (attempts >= MAX_ATTEMPTS) {
        await prisma.orderNotificationDelivery.update({
          where: { id: row.id },
          data: {
            status: "DEAD",
            lastError: message.slice(0, 500),
            nextAttemptAt: null,
          },
        });
        dead += 1;
        try {
          await logActivity({
            action: "ORDER_NOTIFY_DEAD",
            entity: "OrderNotificationDelivery",
            entityId: row.id,
            meta: {
              eventId: row.eventId,
              email: row.recipientEmail,
              attempts,
              error: message.slice(0, 200),
            },
          });
        } catch {
          /* non-blocking */
        }
      } else {
        await prisma.orderNotificationDelivery.update({
          where: { id: row.id },
          data: {
            status: "FAILED",
            lastError: message.slice(0, 500),
            nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)),
          },
        });
        failed += 1;
      }
    }
  }

  return { processed, accepted, failed, dead };
}
