import { requireDepot } from "@/lib/session";
import { SupportTicketDetail } from "@/components/dealer/support-ticket-detail";
import "@/app/dealer/dealer-support.css";
import "@/app/dealer/dealer-portal-hero.css";

export default async function DepotSupportTicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireDepot();
  const { id } = await params;

  return (
    <SupportTicketDetail ticketId={id} myUserId={session.user.id} backHref="/depot/support" />
  );
}
