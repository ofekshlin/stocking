import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { getViewer } from "@/lib/viewer";
import { computeAlerts, getNotificationSettings } from "@/lib/alerts";
import { countPushSubscriptions, pushConfigured } from "@/lib/push";

export const metadata: Metadata = { title: "מרכז התראות" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const sp = await searchParams;
  const showHidden = sp.hidden === "1";
  const [all, settings, deviceCount] = await Promise.all([
    computeAlerts(viewer.household.id, viewer.userId, { includeHidden: true }),
    getNotificationSettings(viewer.userId),
    countPushSubscriptions(viewer.userId),
  ]);
  const hiddenCount = all.filter((a) => a.hidden).length;
  const active = all.filter((a) => !a.hidden).length;
  return (
    <AppShell title="מרכז התראות" subtitle={viewer.household.name + " · " + active + " התראות פתוחות"} showSearch={false}>
      <NotificationCenter
        alerts={showHidden ? all : all.filter((a) => !a.hidden)}
        hiddenCount={hiddenCount}
        showHidden={showHidden}
        settings={settings}
        pushConfigured={pushConfigured()}
        deviceCount={deviceCount}
      />
    </AppShell>
  );
}
