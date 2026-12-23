import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { InventoryScreen } from "@/components/screens/inventory-screen";
import { InstallBanner } from "@/components/pwa/install-prompt";

export const metadata: Metadata = { title: "סקירת מלאי" };

export default function InventoryPage() {
  return (
    <AppShell title="סקירת מלאי" subtitle="מעקב חי אחר מקרר, מקפיא, מזווה ומטבח" hideTitleOnPhone>
      <InstallBanner />
      <InventoryScreen />
    </AppShell>
  );
}
