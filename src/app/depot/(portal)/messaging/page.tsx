import { MessagingApp } from "@/components/messaging/messaging-app";
import { listConversationsForUser } from "@/lib/messaging/service";
import { requireDepot } from "@/lib/session";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/staff-messages.css";

export default async function DepotMessagingPage() {
  const session = await requireDepot();
  const conversations = await listConversationsForUser(session.user.id).catch(() => []);

  const initialConversations = conversations.map((c) => ({
    ...c,
    lastMessageAt: c.lastMessageAt ? String(c.lastMessageAt) : null,
    lastReadAt: c.lastReadAt ? String(c.lastReadAt) : null,
    lastMessage: c.lastMessage
      ? { ...c.lastMessage, createdAt: String(c.lastMessage.createdAt) }
      : null,
    peer: c.peer
      ? {
          ...c.peer,
          lastLoginAt: c.peer.lastLoginAt ? String(c.peer.lastLoginAt) : null,
          locationHint:
            c.peer.stationLabel ?? c.peer.organizationName ?? c.peer.department ?? null,
        }
      : null,
  }));

  return (
    <div className="so sm">
      <header className="so-hero">
        <div className="so-hero__text">
          <div className="so-hero__eyebrow">Messages</div>
          <h1>Messages</h1>
          <p>Communicate with the Trinity team about orders, loading, dispatch and depot operations.</p>
        </div>
      </header>
      <div className="so-wrap sm__workspace">
        <MessagingApp variant="staff" appearance="light" initialConversations={initialConversations} />
      </div>
    </div>
  );
}
