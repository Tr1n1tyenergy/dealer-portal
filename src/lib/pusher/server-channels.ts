/** Shared channel name helpers safe for client + server imports. */
export function conversationChannel(conversationId: string) {
  return `private-conversation-${conversationId}`;
}

export function orderChannel(orderId: string) {
  return `private-order-${orderId}`;
}

export function dealerPortalChannel(dealerOrganizationId: string) {
  return `private-dealer-org-${dealerOrganizationId}`;
}

export function depotPortalChannel(depotId: string) {
  return `private-depot-${depotId}`;
}

export function staffOrdersChannel() {
  return "private-staff-orders";
}

