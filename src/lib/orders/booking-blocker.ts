/** Classify persisted `DealerOrder.fulfillmentError` for staff booking UI. */

export type BookingBlocker =
  | {
      kind: "hod";
      quotation: string;
      status: string;
      title: string;
      detail: string;
    }
  | {
      kind: "generic";
      title: string;
      detail: string;
    };

/**
 * Parse booking failures stored on the order after Book / auto-resume.
 * HOD / quotation approval is a process gate (funds intact), not a hard Odoo crash.
 */
export function parseBookingBlocker(message: string | null | undefined): BookingBlocker | null {
  const text = message?.trim();
  if (!text) return null;

  const hod = text.match(
    /Quotation\s+(\S+)\s+is\s+[“"'«]?([^”"'»]+)[”"'»]?\s+and still needs HOD approval/i
  );
  if (hod) {
    const quotation = hod[1];
    const status = hod[2].trim();
    return {
      kind: "hod",
      quotation,
      status,
      title: "Quotation approval required",
      detail: `Quotation ${quotation} is still “${status}”. Approve it in Odoo (Sales HOD), then retry booking here. Receipted funds stay on the order.`,
    };
  }

  if (/HOD approval|needs HOD|quotation approval/i.test(text)) {
    return {
      kind: "hod",
      quotation: "",
      status: "",
      title: "Quotation approval required",
      detail:
        "This quotation still needs HOD approval in Odoo before booking. Receipted funds stay on the order — approve, then retry.",
    };
  }

  return {
    kind: "generic",
    title: "Booking could not finish",
    detail: text,
  };
}
