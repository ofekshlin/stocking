import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { getViewer } from "@/lib/viewer";
import { computeAlerts, getNotificationSettings } from "@/lib/alerts";
import { countPushSubscriptions, pushConfigured } from "@/lib/push";
import { DEMO_ALERTS } from "@/lib/demo-alerts";

export const metadata: Metadata = { title: "מרכז התראות" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="מרכז התראות" subtitle="תפוגה, מלאי נמוך, מטלות וסוללות" showSearch={false}>
        <div className="card col" style={{ gap: 9 }}>
          {DEMO_ALERTS.map((a) => (
            <div className="list-row" key={a.title}>
              <span style={{ fontSize: 19 }} aria-hidden>{a.emoji}</span>
              <div style={{ flex: 1 }}>
                <div className="fs13 fw6">{a.title}</div>
                <div className="fs11 muted">{a.sub}</div>
              </div>
              <span className={"chip " + a.tone}>{a.chip}</span>
            </div>
          ))}
        </div>
        <div className="fs12 muted">מרכז ההתראות עם פעולות מהירות והתראות לטלפון זמין אחרי התחברות.</div>
      </AppShell>
    );
  }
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
