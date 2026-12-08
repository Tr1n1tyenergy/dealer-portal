/**
 * Support Centre section → permission keys for Dealer and Depot portals.
 * DEALER/DEPOT logins ignore these (full portal by account type); INTERNAL staff templates use them.
 */
import type { PermissionModule } from "@/lib/permissions";

export type SupportNavSection = "new" | "tickets" | "faq" | "contact";

export const DEALER_SUPPORT_SECTION_PERMS: Record<SupportNavSection, PermissionModule> = {
  new: "dealerSupportNew",
  tickets: "dealerSupportTickets",
  faq: "dealerSupportFaq",
  contact: "dealerSupportContact",
};

export const DEPOT_SUPPORT_SECTION_PERMS: Record<SupportNavSection, PermissionModule> = {
  new: "depotSupportNew",
  tickets: "depotSupportTickets",
  faq: "depotSupportFaq",
  contact: "depotSupportContact",
};

export const SUPPORT_SECTION_LABELS: Record<SupportNavSection, string> = {
  new: "Raise a New Ticket",
  tickets: "My Tickets",
  faq: "Frequently Asked Questions",
  contact: "Contact Trinity",
};
