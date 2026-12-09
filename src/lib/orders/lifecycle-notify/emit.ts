import type { Prisma, PrismaClient } from "@prisma/client";
import { resolveOrderNotifyRecipients } from "./recipients";
import { renderLifecycleEmail } from "./templates";
import type { EmitOrderLifecycleInput } from "./types";
import { scheduleOrderNotificationDrain } from "./drain";

type Tx = Prisma.TransactionClient;
type Db = PrismaClient | Tx;

/**
 * Persist a lifecycle event + per-recipient outbox rows (idempotent on idempotencyKey).
 * Does not send email synchronously — schedules an outbox drain.
 */
export async function emitOrderLifecycleEvent(
  db: Db,
  input: EmitOrderLifecycleInput,
  options?: { scheduleDrain?: boolean }
): Promise<{ eventId: string; created: boolean; deliveryCount: number }> {
  const existing = await db.orderLifecycleEvent.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true, _count: { select: { deliveries: true } } },
  });
  if (existing) {
    return { eventId: existing.id, created: false, deliveryCount: existing._count.deliveries };
  }

  const { recipients, warnings } = await resolveOrderNotifyRecipients(db as PrismaClient, input.orderId);
  const payload = {
    ...input.payload,
    recipientWarnings: warnings.length ? warnings : input.payload.recipientWarnings,
  };

  let eventId: string;
  try {
    const event = await db.orderLifecycleEvent.create({
      data: {
        orderId: input.orderId,
        type: input.type,
        idempotencyKey: input.idempotencyKey,
        fromStatus: input.fromStatus ?? null,
        toStatus: input.toStatus ?? null,
        paymentId: input.paymentId ?? null,
        transportId: input.transportId ?? null,
        documentKind: input.documentKind ?? null,
        source: input.source,
        payloadJson: JSON.stringify(payload),
        deliveries: {
          create: recipients.map((r) => {
            const rendered = renderLifecycleEmail({
              type: input.type,
              orderId: input.orderId,
              payload,
              kind: r.kind,
            });
            return {
              recipientEmail: r.email,
              recipientKind: r.kind,
              templateKey: rendered.templateKey,
              subject: rendered.subject,
              status: "QUEUED",
              attempts: 0,
              nextAttemptAt: new Date(),
            };
          }),
        },
      },
      select: { id: true, _count: { select: { deliveries: true } } },
    });
    eventId = event.id;

    if (warnings.length) {
      try {
        await db.activityLog.create({
          data: {
            action: "ORDER_NOTIFY_RECIPIENT_WARNINGS",
            entity: "OrderLifecycleEvent",
            entityId: eventId,
            metaJson: JSON.stringify({ orderId: input.orderId, warnings }),
          },
        });
      } catch {
        /* non-blocking */
      }
    }

    if (options?.scheduleDrain !== false) {
      scheduleOrderNotificationDrain();
    }

    return { eventId, created: true, deliveryCount: event._count.deliveries };
  } catch (error) {
    // Concurrent insert with same idempotency key
    if ((error as { code?: string }).code === "P2002") {
      const again = await db.orderLifecycleEvent.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true, _count: { select: { deliveries: true } } },
      });
      if (again) {
        return { eventId: again.id, created: false, deliveryCount: again._count.deliveries };
      }
    }
    throw error;
  }
}
