/**
 * Every published navigation section must appear in APP_MODULES so the Roles matrix stays complete.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APP_MODULES, catalogPermissionModules, type PermissionModule } from "@/lib/permissions";
import { STOCK_REPORTING_MODULE_NAV } from "@/lib/stock-reporting/constants";
import {
  DEALER_SUPPORT_SECTION_PERMS,
  DEPOT_SUPPORT_SECTION_PERMS,
  SUPPORT_SECTION_LABELS,
  type SupportNavSection,
} from "@/lib/permissions/support-sections";

/** Live retail shell tabs → permission keys (Home uses retailHome). */
const RETAIL_SHELL_KEYS: PermissionModule[] = [
  "retailHome",
  "orders",
  "customerCredit",
  "analytics",
  "messaging",
  "support",
  "retailUsers",
  "settings",
  "stockReporting",
  "stockInventory",
];

const SETTINGS_TAB_KEYS: PermissionModule[] = [
  "settingsStations",
  "settingsTanks",
  "settingsTrucks",
  "activity",
];

const USERS_TAB_KEYS: PermissionModule[] = ["usersActive", "usersPending", "usersRoles"];

const STOCK_SECTION_KEYS: PermissionModule[] = [
  "stockReconciliation",
  "stockIntelligence",
  "stockMonetary",
];

const DEALER_STOCK_KEYS: PermissionModule[] = [
  "dealerStockReports",
  "dealerStockRecords",
  "dealerStockRtt",
];

describe("catalog covers live navigation", () => {
  const catalog = new Set(catalogPermissionModules());

  it("includes every retail shell tab and its nested sections", () => {
    for (const key of [...RETAIL_SHELL_KEYS, ...SETTINGS_TAB_KEYS, ...USERS_TAB_KEYS, ...STOCK_SECTION_KEYS]) {
      assert.ok(catalog.has(key), `missing catalog key: ${key}`);
    }
  });

  it("includes dealer stock module nav and dealer/depot support sections", () => {
    for (const key of DEALER_STOCK_KEYS) assert.ok(catalog.has(key), `missing ${key}`);
    assert.equal(STOCK_REPORTING_MODULE_NAV.length, DEALER_STOCK_KEYS.length);

    for (const section of Object.keys(SUPPORT_SECTION_LABELS) as SupportNavSection[]) {
      assert.ok(catalog.has(DEALER_SUPPORT_SECTION_PERMS[section]), `dealer support ${section}`);
      assert.ok(catalog.has(DEPOT_SUPPORT_SECTION_PERMS[section]), `depot support ${section}`);
    }
  });

  it("lists the four Settings subtabs under the Settings parent", () => {
    const settings = APP_MODULES.find((m) => m.id === "retail")?.tabs.find((t) => t.key === "settings");
    assert.deepEqual(
      settings?.children?.map((c) => c.key),
      ["settingsStations", "settingsTanks", "settingsTrucks", "activity"]
    );
  });
});
