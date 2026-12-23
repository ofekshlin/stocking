import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CountScreen } from "@/components/stock/count-screen";
import { getViewer } from "@/lib/viewer";
import { listLocations } from "@/lib/catalog";
import { getInventory } from "@/lib/stock";
import { toLiveItem } from "@/lib/inventory-view";

export const metadata: Metadata = { title: "ספירת מלאי" };

export default async function CountPage({ searchParams }: PageProps<"/stock/count">) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="ספירת מלאי" showSearch={false}>
        <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="fs13 sec">ספירת מלאי זמינה אחרי התחברות.</div>
          <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
        </div>
      </AppShell>
    );
  }
  const sp = await searchParams;
  const hid = viewer.household.id;
  const [items, locations] = await Promise.all([getInventory(hid), listLocations(hid)]);
  return (
    <AppShell title="ספירת מלאי" subtitle="עדכון כמויות לפי מה שיש בפועל, עם רישום ביומן ואפשרות ביטול" showSearch={false}>
      <CountScreen
        items={items.map(toLiveItem)}
        locations={locations.map((l) => ({ id: l.id, name: l.name, emoji: l.emoji, isFreezer: l.isFreezer }))}
        initialProduct={typeof sp.product === "string" ? sp.product : undefined}
      />
    </AppShell>
  );
}
