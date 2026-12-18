/**
 * Single source of truth for Roles & Permissions: every application module, its
 * navigation tabs, and nested sub-tabs. Adding a tab here makes it appear in the
 * role matrix; route guards and nav should use the same keys.
 */
import type { PermissionModule } from "@/lib/permissions";

export type AppModuleId = "dealer" | "retail" | "depot" | "noteTaker" | "presentations";

export type AppModuleTab = {
  /** PermissionModule key used for Read/Write ticks */
  key: PermissionModule;
  label: string;
  levels: Array<"view" | "act">;
  /** Nested section tabs (e.g. Settings → Tank Management). Whole-tab grant covers all children. */
  children?: AppModuleTab[];
};

export type AppModuleDef = {
  id: AppModuleId;
  label: string;
  /** Short line under Module Access */
  accessHint: string;
  /** Module-level access PermissionModule (view = allowed) */
  accessKey: PermissionModule;
  tabs: AppModuleTab[];
};

export const APP_MODULES: AppModuleDef[] = [
  {
    id: "dealer",
    label: "Dealer Portal",
    accessHint: "Restrict or allow access to the entire Dealer Portal for this role.",
    accessKey: "accessDealer",
    tabs: [
      { key: "dealerDashboard", label: "Dashboard", levels: ["view", "act"] },
      { key: "dealerOrders", label: "Orders", levels: ["view", "act"] },
      { key: "dealerMessaging", label: "Messages", levels: ["view", "act"] },
      {
        key: "dealerSupport",
        label: "Support",
        levels: ["view", "act"],
        children: [
          { key: "dealerSupportNew", label: "Raise a New Ticket", levels: ["view", "act"] },
          { key: "dealerSupportTickets", label: "My Tickets", levels: ["view", "act"] },
          { key: "dealerSupportFaq", label: "Frequently Asked Questions", levels: ["view", "act"] },
          { key: "dealerSupportContact", label: "Contact Trinity", levels: ["view", "act"] },
        ],
      },
      {
        key: "dealerStock",
        label: "Stock Sale Reporting",
        levels: ["view", "act"],
        children: [
          { key: "dealerStockReports", label: "Stock Reporting", levels: ["view", "act"] },
          { key: "dealerStockRecords", label: "Report Records", levels: ["view", "act"] },
          { key: "dealerStockRtt", label: "RTT & Stock Receipt", levels: ["view", "act"] },
        ],
      },
    ],
  },
  {
    id: "retail",
    label: "Retail Module",
    accessHint: "Restrict or allow access to the entire Retail Module for this role.",
    accessKey: "accessRetail",
    tabs: [
      { key: "retailHome", label: "Home", levels: ["view", "act"] },
      { key: "orders", label: "Orders", levels: ["view", "act"] },
      { key: "customerCredit", label: "Customer Credit", levels: ["view", "act"] },
      { key: "analytics", label: "Analytics", levels: ["view", "act"] },
      { key: "messaging", label: "Messages", levels: ["view", "act"] },
      { key: "support", label: "Support", levels: ["view", "act"] },
      {
        key: "retailUsers",
        label: "Users",
        levels: ["view", "act"],
        children: [
          { key: "usersActive", label: "Active Users", levels: ["view", "act"] },
          { key: "usersPending", label: "Pending Invitations", levels: ["view", "act"] },
          { key: "usersRoles", label: "Roles & Permissions", levels: ["view", "act"] },
        ],
      },
      {
        key: "settings",
        label: "Settings",
        levels: ["view", "act"],
        children: [
          { key: "settingsStations", label: "Stations & Pricing", levels: ["view", "act"] },
          { key: "settingsTanks", label: "Tank Management", levels: ["view", "act"] },
          { key: "settingsTrucks", label: "Fleet & Trucks", levels: ["view", "act"] },
          { key: "activity", label: "Activity Logs", levels: ["view", "act"] },
        ],
      },
      {
        key: "stockReporting",
        label: "Stock Sale Reporting",
        levels: ["view", "act"],
        children: [
          { key: "stockReconciliation", label: "Stock Reconciliation", levels: ["view", "act"] },
          { key: "stockIntelligence", label: "Stock Intelligence", levels: ["view", "act"] },
          { key: "stockMonetary", label: "Monetary Sales", levels: ["view", "act"] },
        ],
      },
      { key: "stockInventory", label: "Stock & Inventory", levels: ["view", "act"] },
      { key: "adminUsers", label: "Admin", levels: ["view", "act"] },
    ],
  },
  {
    id: "depot",
    label: "Depot Portal",
    accessHint: "Restrict or allow access to the entire Depot Portal for this role.",
    accessKey: "accessDepot",
    tabs: [
      { key: "depotDashboard", label: "Home", levels: ["view", "act"] },
      { key: "depotOrders", label: "Orders", levels: ["view", "act"] },
      { key: "depotMessaging", label: "Messages", levels: ["view", "act"] },
      {
        key: "depotSupport",
        label: "Support",
        levels: ["view", "act"],
        children: [
          { key: "depotSupportNew", label: "Raise a New Ticket", levels: ["view", "act"] },
          { key: "depotSupportTickets", label: "My Tickets", levels: ["view", "act"] },
          { key: "depotSupportFaq", label: "Frequently Asked Questions", levels: ["view", "act"] },
          { key: "depotSupportContact", label: "Contact Trinity", levels: ["view", "act"] },
        ],
      },
    ],
  },
  {
    id: "noteTaker",
    label: "Note Taker Module",
    accessHint: "Restrict or allow access to the entire Note Taker Module for this role.",
    accessKey: "accessNoteTaker",
    tabs: [
      { key: "noteSessions", label: "Sessions", levels: ["view", "act"] },
      { key: "noteNotes", label: "Session Notes", levels: ["view", "act"] },
    ],
  },
  {
    id: "presentations",
    label: "Presentation Module",
    accessHint: "Restrict or allow access to the entire Presentation Module for this role.",
    accessKey: "accessPresentations",
    tabs: [
      { key: "presDecks", label: "Decks", levels: ["view", "act"] },
      { key: "presPresent", label: "Present Mode", levels: ["view", "act"] },
    ],
  },
];

export function appModuleById(id: AppModuleId): AppModuleDef {
  const mod = APP_MODULES.find((m) => m.id === id);
  if (!mod) throw new Error(`Unknown app module: ${id}`);
  return mod;
}

/** Depth-first walk of every tab and sub-tab in the catalog. */
export function walkAppModuleTabs(visitor: (tab: AppModuleTab, parent: AppModuleTab | null, mod: AppModuleDef) => void) {
  for (const mod of APP_MODULES) {
    for (const tab of mod.tabs) {
      visitor(tab, null, mod);
      for (const child of tab.children ?? []) visitor(child, tab, mod);
    }
  }
}

/** Which app module owns a permission tab or sub-tab (not access.* keys). */
export function appModuleIdForTab(tab: PermissionModule): AppModuleId | null {
  for (const mod of APP_MODULES) {
    if (mod.accessKey === tab) return mod.id;
    for (const t of mod.tabs) {
      if (t.key === tab) return mod.id;
      if (t.children?.some((c) => c.key === tab)) return mod.id;
    }
  }
  return null;
}

/** Parent navigation tab for a sub-tab key, if any. */
export function parentTabKey(tab: PermissionModule): PermissionModule | null {
  for (const mod of APP_MODULES) {
    for (const t of mod.tabs) {
      if (t.children?.some((c) => c.key === tab)) return t.key;
    }
  }
  return null;
}

/** Direct children of a tab (empty when the tab has no nested sections). */
export function childTabKeys(tab: PermissionModule): PermissionModule[] {
  for (const mod of APP_MODULES) {
    const found = mod.tabs.find((t) => t.key === tab);
    if (found) return (found.children ?? []).map((c) => c.key);
  }
  return [];
}

export function accessKeyForAppModule(id: AppModuleId): PermissionModule {
  return appModuleById(id).accessKey;
}

/** Every grantable PermissionModule that appears as a tab, sub-tab, or access gate. */
export function catalogPermissionModules(): PermissionModule[] {
  const keys: PermissionModule[] = [];
  for (const mod of APP_MODULES) {
    keys.push(mod.accessKey);
    walkAppModuleTabs((tab) => keys.push(tab.key));
  }
  return keys;
}
