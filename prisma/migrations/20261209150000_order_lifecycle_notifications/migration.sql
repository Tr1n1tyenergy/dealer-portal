-- Durable order lifecycle email outbox
CREATE TABLE "OrderLifecycleEvent" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "paymentId" TEXT,
    "transportId" TEXT,
    "documentKind" TEXT,
    "source" TEXT NOT NULL,
    "payloadJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderLifecycleEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrderNotificationDelivery" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "recipientKind" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "providerMessageId" TEXT,
    "lastError" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderNotificationDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderLifecycleEvent_idempotencyKey_key" ON "OrderLifecycleEvent"("idempotencyKey");
CREATE INDEX "OrderLifecycleEvent_orderId_createdAt_idx" ON "OrderLifecycleEvent"("orderId", "createdAt");
CREATE INDEX "OrderLifecycleEvent_type_idx" ON "OrderLifecycleEvent"("type");

CREATE UNIQUE INDEX "OrderNotificationDelivery_eventId_recipientEmail_key" ON "OrderNotificationDelivery"("eventId", "recipientEmail");
CREATE INDEX "OrderNotificationDelivery_status_nextAttemptAt_idx" ON "OrderNotificationDelivery"("status", "nextAttemptAt");
CREATE INDEX "OrderNotificationDelivery_recipientEmail_idx" ON "OrderNotificationDelivery"("recipientEmail");

ALTER TABLE "OrderLifecycleEvent" ADD CONSTRAINT "OrderLifecycleEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DealerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderNotificationDelivery" ADD CONSTRAINT "OrderNotificationDelivery_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "OrderLifecycleEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
