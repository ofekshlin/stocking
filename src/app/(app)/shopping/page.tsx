import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { ShoppingScreen } from "@/components/screens/shopping-screen";

export const metadata: Metadata = { title: "רשימת קניות" };

export default function ShoppingPage() {
  return (
    <AppShell title="רשימת קניות משותפת" subtitle="מסודרת לפי מחלקות בסופר ומסונכרנת בזמן אמת" searchPlaceholder="הוסיפו פריט, הדביקו רשימה או הכתיבו בקול...">
      <ShoppingScreen />
    </AppShell>
  );
}
