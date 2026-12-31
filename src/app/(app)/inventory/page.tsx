import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { LiveInventoryScreen } from "@/components/stock/live-inventory-screen";
import { InstallBanner } from "@/components/pwa/install-prompt";
import { getViewer } from "@/lib/viewer";
import { listLocations } from "@/lib/catalog";
import { getInventory } from "@/lib/stock";
import { toLiveItem } from "@/lib/inventory-view";

export const metadata: Metadata = { title: "סקירת מלאי" };

export default async function InventoryPage() {
  const viewer = await getViewer();
  const hid = viewer.household.id;
  const [items, locations] = await Promise.all([getInventory(hid), listLocations(hid)]);
  return (
    <AppShell title="סקירת מלאי" subtitle={viewer.household.name + " · מעקב אחר מקרר, מקפיא, מזווה ומטבח"} hideTitleOnPhone>
      <InstallBanner />
      <LiveInventoryScreen
        items={items.map(toLiveItem)}
        locations={locations.map((l) => ({ id: l.id, name: l.name, emoji: l.emoji, isFreezer: l.isFreezer }))}
      />
    </AppShell>
  );
}
