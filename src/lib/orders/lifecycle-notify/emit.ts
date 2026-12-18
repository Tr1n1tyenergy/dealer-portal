import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { resolveDealerNotifyRecipients, resolveOrderNotifyRecipients } from "./recipients";
import { renderLifecycleEmail } from "./templates";
import type { EmitOrderLifecycleInput, LifecyclePayload, OrderLifecycleEventType } from "./types";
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

/** Advance-payment notices use the same outbox, with no order attached. */
export async function emitAdvancePaymentEvent(input: {
  dealerOrganizationId: string;
  type: Extract<
    OrderLifecycleEventType,
    "ADVANCE_PAYMENT_SUBMITTED" | "ADVANCE_PAYMENT_RECEIPTED" | "ADVANCE_PAYMENT_REJECTED"
  >;
  idempotencyKey: string;
  reference: string;
  dealerName: string;
  stationName: string;
  amount: string;
  bankReference?: string | null;
  note?: string | null;
  paymentId?: string | null;
}): Promise<void> {
  const payload: LifecyclePayload = {
    orderReference: input.reference,
    dealerName: input.dealerName,
    stationName: input.stationName,
    paymentAmount: input.amount,
    bankReference: input.bankReference ?? null,
    paymentMethod: "Manual",
    note: input.note ?? null,
    occurredAt: new Date().toISOString(),
  };
  const existing = await prisma.orderLifecycleEvent.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true },
  });
  if (existing) return;

  const { recipients } = await resolveDealerNotifyRecipients(prisma, input.dealerOrganizationId);
  try {
    await prisma.orderLifecycleEvent.create({
      data: {
        orderId: null,
        type: input.type,
        idempotencyKey: input.idempotencyKey,
        paymentId: input.paymentId ?? null,
        source: "advance-payment",
        payloadJson: JSON.stringify(payload),
        deliveries: {
          create: recipients.map((r) => {
            const rendered = renderLifecycleEmail({
              type: input.type,
              orderId: null,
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
    });
    scheduleOrderNotificationDrain();
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return;
    console.error("[advance] could not queue notice", input.idempotencyKey, error);
  }
}
