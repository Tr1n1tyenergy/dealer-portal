import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageLoader } from "@/components/ui/brand-loaders";
import { canUser, canViewNavTab, type PermissionModule } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireInternal } from "@/lib/session";
import { listDealerOptions, listStationsForPricing } from "@/lib/settings/stations-pricing";
import { getOdooClient } from "@/lib/integrations/odoo/client";
import { listActivityFilterOptions, queryActivityLogs } from "@/lib/settings/activity-logs";
import { PlatformSettingsClient, type SettingsTab } from "@/components/staff/platform-settings-client";
import "@/app/intelligence/retail/staff-orders.css";
import "@/app/intelligence/retail/platform-settings.css";

const TAB_PERM: Record<SettingsTab, PermissionModule> = {
  stations: "settingsStations",
  tanks: "settingsTanks",
  trucks: "settingsTrucks",
  activity: "activity",
  system: "settingsSystem",
};

export default function PlatformSettingsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Settings" />}>
      <PlatformSettingsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PlatformSettingsContent({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireInternal();
  if (!canViewNavTab(session.user, "settings")) redirect("/intelligence/retail");

  const sp = (await searchParams) ?? {};
  const tabRaw = typeof sp.tab === "string" ? sp.tab : "stations";
  const requested = (
    ["stations", "tanks", "trucks", "activity", "system"].includes(tabRaw) ? tabRaw : "stations"
  ) as SettingsTab;

  const canSee = (tab: SettingsTab) => canUser(session.user, TAB_PERM[tab], "view");
  const canActTab = (tab: SettingsTab) => canUser(session.user, TAB_PERM[tab], "act");

  const allowedTabs = (["stations", "tanks", "trucks", "activity", "system"] as const).filter((t) => canSee(t));
  if (allowedTabs.length === 0) redirect("/intelligence/retail");

  const initialTab = (canSee(requested) ? requested : allowedTabs[0]) as SettingsTab;
  const canViewActivity = canSee("activity");
  const needStations = initialTab === "stations" || initialTab === "tanks";
  const needTrucks = initialTab === "trucks";
  const needActivity = initialTab === "activity" && canViewActivity;
  const needSystem = initialTab === "system" && canSee("system");

  const [stations, dealers, driverLoad, storedSettings, activityBundle] = await Promise.all([
    needStations ? listStationsForPricing() : Promise.resolve([]),
    needStations ? listDealerOptions() : Promise.resolve([]),
    needTrucks
      ? getOdooClient()
          .listDriverRecords()
          .then((drivers) => ({ drivers, driversError: null as string | null }))
          .catch(() => ({
            drivers: [],
            driversError: "Driver records could not be loaded from Odoo. Refresh and try again.",
          }))
      : Promise.resolve({ drivers: [], driversError: null as string | null }),
    needSystem
      ? prisma.systemSetting.findMany({ orderBy: { key: "asc" }, select: { key: true, value: true } })
      : Promise.resolve([]),
    needActivity
      ? Promise.all([
          listActivityFilterOptions(),
          queryActivityLogs({ datePreset: "7d", page: 1, pageSize: 8, sort: "desc" }),
        ]).then(([filterOptions, initial]) => ({ filterOptions, initial }))
      : Promise.resolve(null),
  ]);

  return (
    <div className="so ps">
      <header className="so-hero">
        <div className="so-hero__text">
          <div className="so-hero__eyebrow">Settings</div>
          <h1>Platform Settings</h1>
          <p>Manage stations, pricing, tanks, trucks, and system activity across the Trinity platform.</p>
        </div>
      </header>

      <div className="so-wrap">
        <PlatformSettingsClient
          stations={stations}
          dealers={dealers}
          drivers={driverLoad.drivers}
          driversError={driverLoad.driversError}
          canAct={canActTab(initialTab)}
          canViewActivity={canViewActivity}
          allowedTabs={[...allowedTabs]}
          activityFilterOptions={activityBundle?.filterOptions ?? null}
          activityInitial={activityBundle?.initial ?? null}
          initialTab={initialTab}
          system={{
            resendConfigured: Boolean(process.env.RESEND_API_KEY),
            storedSettings,
          }}
        />
      </div>
    </div>
  );
}
