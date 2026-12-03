import type { FaqEntry } from "@/lib/support/faq-data";

/** Depot-operations FAQ — reuses FAQ shape without duplicating dealer payment content. */
export const DEPOT_FAQ_ENTRIES: FaqEntry[] = [
  {
    id: "depot-orders",
    order: 1,
    published: true,
    category: "Orders",
    icon: "truck",
    question: "Which orders appear in my Depot portal?",
    keywords: ["orders", "depot", "assigned", "warehouse"],
    answer:
      "You only see orders assigned to your depot after booking and depot documents are ready. Orders for other terminals are never listed, even if you change a URL.",
  },
  {
    id: "depot-docs",
    order: 2,
    published: true,
    category: "PFIs",
    icon: "document",
    question: "Where do I find Gate Pass, Loading Order and Sales Order?",
    keywords: ["gate pass", "loading order", "sales order", "documents"],
    answer:
      "Open the order from Orders. The Order Documents card lists Gate Pass, Loading Order and Sales Order when staff have attached them. Pending means the file is not available yet.",
  },
  {
    id: "depot-release",
    order: 3,
    published: true,
    category: "Orders",
    icon: "truck",
    question: "When should I use Release Truck?",
    keywords: ["release", "truck", "loading", "dispatch"],
    answer:
      "Use Release Truck only after loading is complete for that truck. For multi-truck orders, release each truck separately. When every truck is released, the order moves to On the Way for the dealer and staff portals.",
  },
  {
    id: "depot-access",
    order: 4,
    published: true,
    category: "Technical",
    icon: "settings",
    question: "I cannot sign in to Depot & Operations.",
    keywords: ["login", "activate", "invite", "password"],
    answer:
      "Depot managers sign in from Access → Depot & Operations. First-time users must open the invite email and set a password on the activation page. Staff and dealer logins will not open the Depot portal.",
  },
  {
    id: "depot-ticket",
    order: 5,
    published: true,
    category: "General",
    icon: "people",
    question: "How do I get help with loading or documents?",
    keywords: ["support", "ticket", "help"],
    answer:
      "Open Support → Raise a New Ticket. Choose the right department and describe the order reference if you have it. Trinity staff see depot tickets in the Internal Support module and reply in the same thread.",
  },
];
